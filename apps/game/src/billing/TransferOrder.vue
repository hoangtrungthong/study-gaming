<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { toString as qrSvg } from 'qrcode';
import { phrases, transferPhrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { apiFetch } from '../account/api';
import { openAccount } from '../account/session';
import { isOnline } from '../platform';
import { refreshEntitlement } from './entitlement';
import { POLL_LIMIT_MS, POLL_MS, countdown, money, readSavedOrder, saveOrder, type TransferOrderView } from './order';

// Luồng chuyển khoản trên web (Yêu cầu 2, design §4.2). Chỉ nạp trong bản web (`BuyAdFree.vue`, `__STORE_BUILD__`).

const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL ?? '';

const order = ref<TransferOrderView | null>(readSavedOrder());
const qr = ref('');
const busy = ref(false);
const error = ref('');
/** Đang xem đơn lưu trên máy vì mất mạng (design §6). */
const offline = ref(false);
const copied = ref(false);
const nowMs = ref(Date.now());
const pollStopped = ref(false);
let pollTimer: ReturnType<typeof setInterval> | undefined;
let tick: ReturnType<typeof setInterval> | undefined;
let pollStarted = 0;

const status = computed(() => order.value?.status ?? null);
const open = computed(() => status.value === 'pending' || status.value === 'underpaid');
const left = computed(() => (order.value ? countdown(order.value.expiresAt, nowMs.value) : ''));
const supportLink = computed(() =>
  supportEmail && order.value ? `mailto:${supportEmail}?subject=${encodeURIComponent(`Đơn ${order.value.code}`)}` : '',
);

const say = (text: string) => void speaker.say([viSegment(text)]);

/** Lời Tomo đọc khi trạng thái đơn đổi (AGENTS.md 2.2). */
const STATUS_LINE: Partial<Record<TransferOrderView['status'], string>> = {
  pending: transferPhrases.transferHint,
  underpaid: transferPhrases.transferUnderpaid,
  paid: phrases.buyUnlocked,
  expired: transferPhrases.transferExpired,
  rejected: transferPhrases.transferRejected,
};

watch(status, (next) => {
  const line = next && STATUS_LINE[next];
  if (line) say(line);
});

watch(
  () => order.value?.qrPayload ?? '',
  async (payload) => {
    qr.value = payload ? await qrSvg(payload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : '';
  },
  { immediate: true },
);

async function receive(next: TransferOrderView) {
  order.value = next;
  saveOrder(next);
  offline.value = false;
  if (next.status === 'paid') {
    stopPolling();
    await refreshEntitlement();
  } else if (!open.value) stopPolling();
}

/** Lỗi chung của các lần gọi: mất mạng / hết phiên / đã có quyền. */
async function failed(res: { kind: 'offline' } | { kind: 'http'; code: string; body: Record<string, unknown> }) {
  if (res.kind === 'offline') {
    offline.value = true;
    return;
  }
  if (res.code === 'unauthenticated') {
    openAccount({ reason: 'purchase' });
    return;
  }
  if (res.code === 'already_ad_free') {
    await refreshEntitlement();
    return;
  }
  error.value = typeof res.body.message === 'string' ? res.body.message : phrases.buyFailed;
}

/** Tạo đơn hoặc lấy lại đơn đang chờ (CC-7); giá do máy chủ tính. */
async function createOrder() {
  if (!isOnline()) {
    offline.value = true;
    return;
  }
  busy.value = true;
  error.value = '';
  const res = await apiFetch<TransferOrderView>('/billing/orders', { method: 'POST' });
  busy.value = false;
  if (!res.ok) return failed(res);
  await receive(res.data);
  startPolling();
}

async function check() {
  const code = order.value?.code;
  if (!code) return;
  const res = await apiFetch<TransferOrderView>(`/billing/orders/${code}`);
  if (res.ok) await receive(res.data);
  else await failed(res);
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = undefined;
}

function startPolling() {
  stopPolling();
  if (!open.value) return;
  pollStopped.value = false;
  pollStarted = Date.now();
  pollTimer = setInterval(() => {
    if (Date.now() - pollStarted >= POLL_LIMIT_MS) {
      stopPolling();
      pollStopped.value = true;
      return;
    }
    if (document.visibilityState === 'visible') void check();
  }, POLL_MS);
}

/** Nút "Kiểm tra lại": hỏi ngay và hỏi tiếp 30 phút nữa. */
async function recheck() {
  await check();
  startPolling();
}

async function cancel() {
  const code = order.value!.code;
  busy.value = true;
  const res = await apiFetch<TransferOrderView>(`/billing/orders/${code}/cancel`, { method: 'POST' });
  busy.value = false;
  if (!res.ok) return failed(res);
  await receive(res.data);
}

async function copy() {
  try {
    await navigator.clipboard.writeText(order.value!.code);
    copied.value = true;
    say(transferPhrases.transferCopied);
  } catch {
    // Trình duyệt chặn chép: người dùng vẫn đọc được mã trên màn
  }
}

onMounted(() => {
  tick = setInterval(() => (nowMs.value = Date.now()), 1000);
  if (order.value) say(STATUS_LINE[order.value.status]!);
  if (order.value && !isOnline()) {
    offline.value = true;
    return;
  }
  void createOrder();
});

onBeforeUnmount(() => {
  stopPolling();
  clearInterval(tick);
  speaker.stop();
});
</script>

<template>
  <section class="transfer" data-testid="transfer">
    <p v-if="offline" class="note" role="status" data-testid="transfer-offline">
      {{ order ? transferPhrases.transferOffline : phrases.buyNeedsNetwork }}
    </p>
    <p v-if="error" class="note" role="alert" data-testid="transfer-error">{{ error }}</p>
    <p v-if="!order && busy" data-testid="transfer-loading">Đang tạo đơn…</p>

    <template v-if="order">
      <p v-if="status === 'paid'" class="done" role="status" data-testid="transfer-unlocked">
        🎉 {{ phrases.buyUnlocked }}
      </p>
      <template v-else-if="open">
        <p class="status" data-testid="transfer-status">
          {{ status === 'underpaid' ? transferPhrases.transferConfirming : transferPhrases.transferWaiting }}
        </p>
        <p v-if="status === 'underpaid'" class="note" data-testid="transfer-remaining">
          Còn thiếu {{ money(order.remaining) }}
        </p>
        <!-- eslint-disable-next-line vue/no-v-html -- SVG do thư viện qrcode dựng từ chuỗi VietQR của máy chủ -->
        <div
          v-if="qr"
          class="qr"
          role="img"
          aria-label="Mã QR chuyển khoản"
          data-testid="transfer-qr"
          v-html="qr"
        ></div>
        <dl class="facts">
          <dt>Số tiền</dt>
          <dd data-testid="transfer-amount">
            <b>{{ money(order.remaining) }}</b>
            <s v-if="order.priceKind === 'launch' && status === 'pending'">{{ money(order.listPrice) }}</s>
          </dd>
          <dt>Nội dung</dt>
          <dd>
            <b data-testid="transfer-code">{{ order.code }}</b>
            <button type="button" data-testid="transfer-copy" @click="copy">{{ copied ? 'Đã chép' : 'Chép' }}</button>
          </dd>
          <template v-if="order.bank">
            <dt>Ngân hàng</dt>
            <dd>{{ order.bank.shortName }} · {{ order.bank.accountNo }} · {{ order.bank.accountName }}</dd>
          </template>
          <dt>Hạn đơn</dt>
          <dd data-testid="transfer-countdown">{{ left }}</dd>
        </dl>
        <p class="hint">{{ transferPhrases.transferHint }}</p>
        <div class="row">
          <button type="button" data-testid="transfer-recheck" :disabled="busy" @click="recheck">Kiểm tra lại</button>
          <button
            v-if="status === 'pending' && order.paidAmount === 0"
            type="button"
            data-testid="transfer-cancel"
            :disabled="busy"
            @click="cancel"
          >
            Huỷ đơn
          </button>
        </div>
        <p v-if="pollStopped" class="note" data-testid="transfer-poll-stopped">
          Đã dừng tự kiểm tra. Bấm "Kiểm tra lại" sau khi chuyển khoản.
        </p>
      </template>
      <template v-else>
        <p class="status" data-testid="transfer-closed">
          <template v-if="status === 'rejected'">
            {{ transferPhrases.transferRejected }} <span data-testid="transfer-reason">{{ order.decisionNote }}</span>
          </template>
          <template v-else-if="status === 'expired'">{{ transferPhrases.transferExpired }}</template>
          <template v-else-if="status === 'refunded'">Đơn đã được hoàn tiền.</template>
          <template v-else>Đơn đã huỷ.</template>
        </p>
        <button type="button" class="primary" data-testid="transfer-new" :disabled="busy" @click="createOrder">
          Tạo đơn mới
        </button>
      </template>
      <a v-if="supportLink" class="support" :href="supportLink" data-testid="transfer-support">Liên hệ hỗ trợ</a>
    </template>
  </section>
</template>

<style scoped>
.transfer {
  display: grid;
  gap: 12px;
  justify-items: center;
  text-align: center;
}
.qr {
  width: min(260px, 70vw);
  background: #fff;
  padding: 8px;
  border-radius: 12px;
}
.qr :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}
.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  margin: 0;
  text-align: left;
}
.facts dt {
  color: var(--ink-soft, #4a6572);
}
.facts dd {
  margin: 0;
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  justify-content: center;
}
button {
  min-height: 44px;
}
.note {
  background: var(--sun-soft, #fff3c4);
  padding: 8px 12px;
  border-radius: 12px;
  margin: 0;
}
.done {
  font-size: 1.3rem;
  font-weight: 700;
}
.support {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
</style>

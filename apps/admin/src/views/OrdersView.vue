<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi, type BankTx, type Order } from '../api';
import { money, statusName, when } from '../format';
import ConfirmDialog from '../components/ConfirmDialog.vue';

const STATUSES = ['pending', 'underpaid', 'overpaid', 'expired', 'paid', 'rejected', 'refunded', 'cancelled'];
const FINAL = ['paid', 'rejected', 'refunded', 'cancelled'];

const status = ref('');
const q = ref('');
const page = ref(1);
const items = ref<Order[]>([]);
const error = ref('');
const loading = ref(false);
const selected = ref<Order | null>(null);

type Action = 'approve' | 'reject' | 'refunded';
const action = ref<Action | null>(null);
const actionError = ref('');
const busy = ref(false);
const unmatched = ref<BankTx[]>([]);
const transactionId = ref('');

const ACTIONS: Record<Action, { title: string; label: string; button: string }> = {
  approve: { title: 'Duyệt đơn', label: 'Ghi chú (vd. "Đã đối chiếu sao kê")', button: 'Duyệt' },
  reject: { title: 'Từ chối đơn', label: 'Lý do (người mua thấy)', button: 'Từ chối' },
  refunded: { title: 'Đánh dấu đã hoàn tiền', label: 'Ghi chú hoàn tiền', button: 'Đã hoàn tiền' },
};
const current = computed(() => (action.value ? ACTIONS[action.value] : null));

async function load() {
  loading.value = true;
  const res = await adminApi.orders({
    status: status.value || undefined,
    q: q.value.trim() || undefined,
    page: page.value,
  });
  loading.value = false;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  error.value = '';
  items.value = res.data.items;
}

function search() {
  page.value = 1;
  void load();
}

function go(delta: number) {
  page.value += delta;
  void load();
}

async function open(next: Action) {
  action.value = next;
  actionError.value = '';
  transactionId.value = '';
  if (next !== 'approve') return;
  const res = await adminApi.transactions('unmatched');
  unmatched.value = res.ok ? res.data.items : [];
}

async function run(text: string) {
  const order = selected.value!;
  busy.value = true;
  const res =
    action.value === 'approve'
      ? await adminApi.approve(order.id, text, transactionId.value || undefined)
      : action.value === 'reject'
        ? await adminApi.reject(order.id, text)
        : await adminApi.refunded(order.id, text);
  busy.value = false;
  if (!res.ok) {
    actionError.value = res.message;
    return;
  }
  selected.value = { ...order, ...res.data };
  action.value = null;
  await load();
}

onMounted(load);
</script>

<template>
  <section class="panel" data-testid="orders">
    <h2>Đơn chuyển khoản</h2>
    <form class="row" @submit.prevent="search">
      <label class="field">
        Trạng thái
        <select v-model="status" data-testid="orders-status">
          <option value="">Tất cả</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ statusName(s) }}</option>
        </select>
      </label>
      <label class="field">
        Mã đơn hoặc email
        <input v-model="q" type="search" maxlength="100" data-testid="orders-q" />
      </label>
      <button type="submit" class="primary" data-testid="orders-search">Tìm</button>
    </form>
    <p v-if="error" class="error" role="alert" data-testid="orders-error">{{ error }}</p>
    <p v-else-if="!loading && items.length === 0" data-testid="orders-empty">Không có đơn nào.</p>
    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Mã đơn</th>
            <th>Email</th>
            <th>Phải trả</th>
            <th>Đã nhận</th>
            <th>Trạng thái</th>
            <th>Tạo lúc</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in items" :key="o.id" :data-testid="`order-${o.code}`">
            <td>{{ o.code }}</td>
            <td>{{ o.email ?? '(đã xoá tài khoản)' }}</td>
            <td class="num">{{ money(o.amount) }}</td>
            <td class="num">{{ money(o.paidAmount) }}</td>
            <td>{{ statusName(o.status) }}{{ o.overpaid ? ' · thừa tiền' : '' }}</td>
            <td>{{ when(o.createdAt) }}</td>
            <td><button type="button" :data-testid="`order-open-${o.code}`" @click="selected = o">Chi tiết</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="row">
      <button type="button" :disabled="page === 1" data-testid="orders-prev" @click="go(-1)">← Trang trước</button>
      <span data-testid="orders-page">Trang {{ page }}</span>
      <button type="button" :disabled="items.length < 50" data-testid="orders-next" @click="go(1)">Trang sau →</button>
    </div>

    <article v-if="selected" class="detail" data-testid="order-detail">
      <h3>Đơn {{ selected.code }}</h3>
      <p>Người mua: {{ selected.email ?? '(đã xoá tài khoản)' }}</p>
      <p>
        Phải trả {{ money(selected.amount) }} (giá gốc {{ money(selected.listPrice) }}) · đã nhận
        {{ money(selected.paidAmount) }}
      </p>
      <p data-testid="order-detail-status">
        {{ statusName(selected.status) }}{{ selected.overpaid ? ' · thừa tiền' : '' }} · hạn
        {{ when(selected.expiresAt) }}
      </p>
      <p v-if="selected.decisionNote">Ghi chú: {{ selected.decisionNote }}</p>
      <div class="row">
        <template v-if="!FINAL.includes(selected.status)">
          <button type="button" class="primary" data-testid="order-approve" @click="open('approve')">Duyệt</button>
          <button type="button" class="danger" data-testid="order-reject" @click="open('reject')">Từ chối</button>
        </template>
        <button v-if="selected.status === 'paid'" type="button" data-testid="order-refunded" @click="open('refunded')">
          Đã hoàn tiền
        </button>
        <button type="button" data-testid="order-close" @click="selected = null">Đóng</button>
      </div>
    </article>

    <ConfirmDialog
      v-if="current"
      :title="current.title"
      :label="current.label"
      :action="current.button"
      :busy="busy"
      :error="actionError"
      @confirm="run"
      @cancel="action = null"
    >
      <label v-if="action === 'approve'" class="field">
        Giao dịch khớp (không bắt buộc)
        <select v-model="transactionId" data-testid="approve-transaction">
          <option value="">Không chọn — đã đối chiếu sao kê</option>
          <option v-for="t in unmatched" :key="t.id" :value="t.id">
            {{ money(t.amount) }} · {{ when(t.transactionAt) }} · {{ t.content ?? '(không nội dung)' }}
          </option>
        </select>
      </label>
    </ConfirmDialog>
  </section>
</template>

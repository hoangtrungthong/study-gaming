<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isLittle, phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { settings } from '../settings';
import ParentGate from '../components/ParentGate.vue';
import OtpInput from '../components/OtpInput.vue';
import { readLabel } from '../components/readLabel';
import { progress } from '../progress/store';
import { googleNative } from '../account/googleNative';
import { renderGoogleButton } from '../account/googleWeb';
import { isNativeApp as isNative, isOnline } from '../platform';
import {
  account,
  clearLocalProfiles,
  deleteAccount,
  signInWithGoogle,
  signOut,
  startEmail,
  verifyEmail,
  type AuthOutcome,
  type Consent,
} from '../account/session';
import { resolveDeletedElsewhere, syncNow } from '../account/sync';

const emit = defineEmits<{ done: [] }>();

const LITTLE_LABEL_MAX_MS = 1500;
const CONFIRM_WORD = 'XOÁ';
const clientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ?? '';

type Step = 'choose' | 'email' | 'code' | 'consent' | 'signedIn' | 'deleteExplain' | 'left' | 'gate';

const youngProfile = computed(() => {
  const active = progress.profiles.find((p) => p.id === progress.activeProfileId);
  return !!active && active.ageGroup !== 'cay';
});

/** Hồ sơ đang chơi không phải Cây (Hạt / Mầm / Chồi) thì người lớn qua cổng phụ huynh trước khi đăng nhập (CC-12). */
const step = ref<Step>(account.status === 'signedIn' ? 'signedIn' : youngProfile.value ? 'gate' : 'choose');
/** Việc chờ sau khi qua cổng phụ huynh. */
let afterGate: () => void = () => (step.value = 'choose');
let gateCancel: () => void = () => emit('done');

const online = ref(isOnline());
const busy = ref(false);
const message = ref('');
const email = ref('');
const challengeId = ref('');
const code = ref('');
const agreed = ref(false);
const confirmText = ref('');
/** Đăng nhập lại để xoá tài khoản (phiên cũ hơn 15 phút, CC-16): xong thì về bước xác nhận xoá. */
const reauthForDelete = ref(false);
/** Vừa đăng xuất / xoá tài khoản: hỏi có xoá dữ liệu trên máy không (CC-15, CC-16). */
const leftReason = ref<'signedOut' | 'deleted'>('signedOut');
const googleBox = ref<HTMLElement | null>(null);
/** Lần đăng nhập chờ ô đồng ý (409 `consent_required`): gửi lại với `consent`. */
let retry: ((consent: Consent) => Promise<AuthOutcome>) | null = null;

function say(text: string) {
  message.value = text;
  void speaker.say([viSegment(text)]);
}

/** Nhóm Mầm nghe tên nút rồi mới làm (Yêu cầu 12.8). */
async function act(label: string, fn: () => unknown) {
  if (isLittle(settings.ageGroup) && !(await readLabel(() => speaker.say([viSegment(label)]), LITTLE_LABEL_MAX_MS))) {
    return;
  }
  await fn();
}

function openGate(
  pass: () => void,
  cancel: () => void = () => (step.value = account.status === 'signedIn' ? 'signedIn' : 'choose'),
) {
  afterGate = pass;
  gateCancel = cancel;
  step.value = 'gate';
}

function onGatePass() {
  afterGate();
}

const errorText: Record<string, string> = {
  offline: phrases.accountNeedsNetwork,
  otp_invalid: phrases.otpWrong,
  otp_expired: phrases.otpExpired,
  otp_rate_limited: phrases.otpWait,
  rate_limited: phrases.otpWait,
  otp_daily_cap: phrases.otpDailyCap,
};

async function handle(outcome: AuthOutcome, again: (consent: Consent) => Promise<AuthOutcome>) {
  if (outcome.ok) {
    say(phrases.accountSaved);
    if (reauthForDelete.value) {
      reauthForDelete.value = false;
      step.value = 'deleteExplain';
      return;
    }
    step.value = 'signedIn';
    return;
  }
  if (outcome.code === 'consent_required') {
    retry = again;
    agreed.value = false;
    step.value = 'consent';
    say(phrases.accountConsent);
    return;
  }
  const text = errorText[outcome.code] ?? phrases.accountError;
  say(
    outcome.code === 'otp_invalid' && outcome.attemptsLeft !== undefined
      ? `${text} Còn ${outcome.attemptsLeft} lần.`
      : text,
  );
}

async function withBusy(fn: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
  } finally {
    busy.value = false;
  }
}

function google(idToken: string) {
  void withBusy(async () => {
    const again = (consent: Consent) => signInWithGoogle(idToken, consent);
    await handle(await signInWithGoogle(idToken), again);
  });
}

async function nativeGoogle() {
  await withBusy(async () => {
    const idToken = await googleNative(clientId).signIn();
    if (!idToken) return;
    const again = (consent: Consent) => signInWithGoogle(idToken, consent);
    await handle(await signInWithGoogle(idToken), again);
  });
}

async function sendCode() {
  await withBusy(async () => {
    const res = await startEmail(email.value);
    if (!res.ok) {
      say(
        res.code === 'validation_failed'
          ? 'Email chưa đúng. Bố mẹ xem lại nhé.'
          : (errorText[res.code] ?? phrases.accountError),
      );
      return;
    }
    challengeId.value = res.challengeId;
    code.value = '';
    step.value = 'code';
    say(phrases.otpSent);
  });
}

async function submitCode() {
  await withBusy(async () => {
    const [mail, id, otp] = [email.value, challengeId.value, code.value];
    const again = (consent: Consent) => verifyEmail(mail, id, otp, consent);
    await handle(await verifyEmail(mail, id, otp), again);
  });
}

async function submitConsent() {
  if (!agreed.value || !retry) return;
  const run = retry;
  await withBusy(async () => {
    await handle(await run({ version: account.consentVersion ?? '', adult: true }), run);
  });
}

async function doSignOut() {
  await withBusy(async () => {
    await signOut();
    leftReason.value = 'signedOut';
    step.value = 'left';
    say(phrases.accountSignedOut);
  });
}

async function doDelete() {
  if (confirmText.value.trim().normalize('NFC') !== CONFIRM_WORD) return;
  await withBusy(async () => {
    const res = await deleteAccount();
    if (res.ok) {
      leftReason.value = 'deleted';
      step.value = 'left';
      say(phrases.accountDeleted);
    } else if (res.code === 'reauth_required') {
      reauthForDelete.value = true;
      step.value = 'choose';
      say('Bố mẹ đăng nhập lại rồi xoá tài khoản nhé.');
    } else {
      say(errorText[res.code] ?? phrases.accountError);
    }
  });
}

function askClearLocal() {
  openGate(
    () =>
      void withBusy(async () => {
        await clearLocalProfiles();
        emit('done');
      }),
    () => (step.value = 'left'),
  );
}

function resolveElsewhere(profileId: string, choice: 'delete' | 'keep') {
  openGate(() => {
    step.value = 'signedIn';
    void resolveDeletedElsewhere(profileId, choice);
  });
}

const lastSync = computed(() =>
  account.lastSyncAt
    ? new Date(account.lastSyncAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
    : null,
);

async function showGoogle() {
  await nextTick();
  if (isNative() || !clientId || !online.value || !googleBox.value) return;
  try {
    await renderGoogleButton(googleBox.value, clientId, google);
  } catch {
    // Không tải được script Google: còn đăng nhập email
  }
}

watch([step, online], ([s]) => {
  if (s === 'choose') void showGoogle();
});

const goOnline = () => {
  online.value = true;
};
const goOffline = () => {
  online.value = false;
};

onMounted(() => {
  window.addEventListener('online', goOnline);
  window.addEventListener('offline', goOffline);
  if (step.value === 'gate') {
    afterGate = () => (step.value = 'choose');
    gateCancel = () => emit('done');
    return;
  }
  if (step.value === 'choose') {
    say(online.value ? phrases.accountIntro : phrases.accountNeedsNetwork);
    void showGoogle();
  }
});
watch(step, (s, before) => {
  if (s === 'choose' && before === 'gate') say(online.value ? phrases.accountIntro : phrases.accountNeedsNetwork);
});
watch(online, (now) => {
  if (!now && step.value === 'choose') say(phrases.accountNeedsNetwork);
});
onBeforeUnmount(() => {
  window.removeEventListener('online', goOnline);
  window.removeEventListener('offline', goOffline);
  speaker.stop();
});
</script>

<template>
  <main class="account">
    <header class="bar">
      <button class="back" type="button" data-testid="account-back" @click="emit('done')">
        ← {{ phrases.buttonBack }}
      </button>
      <h2 tabindex="-1">Tài khoản</h2>
      <span></span>
    </header>

    <p v-if="message" class="tomo" role="status" data-testid="account-message">
      <span aria-hidden="true">🤖</span> {{ message }}
    </p>

    <section v-if="step === 'choose'" class="card" data-testid="account-choose">
      <!-- Câu giới thiệu đã ở lời Tomo phía trên thì không lặp lại trong thẻ (audit F-40) -->
      <p v-if="message !== phrases.accountIntro">{{ phrases.accountIntro }}</p>
      <p v-if="!online" class="warn" data-testid="account-offline">{{ phrases.accountNeedsNetwork }}</p>
      <div
        v-if="clientId && !isNative()"
        ref="googleBox"
        class="google"
        data-testid="account-google"
        :hidden="!online"
      ></div>
      <button
        v-if="clientId && isNative()"
        type="button"
        class="primary"
        data-testid="account-google"
        :disabled="!online || busy"
        @click="act('Đăng nhập với Google', nativeGoogle)"
      >
        Đăng nhập với Google
      </button>
      <button
        type="button"
        class="primary"
        data-testid="account-email"
        :disabled="!online || busy"
        @click="act(phrases.buttonEmailSignIn, () => (step = 'email'))"
      >
        ✉️ {{ phrases.buttonEmailSignIn }}
      </button>
      <a href="/privacy.html" target="_blank" rel="noopener" data-testid="account-privacy">Chính sách quyền riêng tư</a>
    </section>

    <form v-else-if="step === 'email'" class="card" @submit.prevent="sendCode">
      <label for="account-email-input">Email của bố mẹ</label>
      <input
        id="account-email-input"
        v-model="email"
        data-testid="account-email-input"
        type="email"
        inputmode="email"
        autocomplete="email"
        maxlength="254"
        required
      />
      <div class="row">
        <button type="submit" class="primary" data-testid="account-send-code" :disabled="!online || busy || !email">
          Gửi mã
        </button>
        <button type="button" @click="step = 'choose'">{{ phrases.buttonBack }}</button>
      </div>
    </form>

    <form v-else-if="step === 'code'" class="card" @submit.prevent="submitCode">
      <p>
        Mã đã gửi tới <b>{{ email }}</b>. Mã có hiệu lực 10 phút.
      </p>
      <OtpInput v-model="code" :disabled="busy" @complete="submitCode" />
      <div class="row">
        <button type="submit" class="primary" data-testid="account-verify" :disabled="busy || code.length < 6">
          Đăng nhập
        </button>
        <button type="button" data-testid="account-resend" :disabled="busy" @click="sendCode">Gửi lại mã</button>
      </div>
    </form>

    <section v-else-if="step === 'consent'" class="card" data-testid="account-consent-box">
      <label class="check">
        <input v-model="agreed" type="checkbox" data-testid="account-consent" />
        <span>
          Tôi là phụ huynh hoặc từ 18 tuổi, và đồng ý
          <a href="/privacy.html" target="_blank" rel="noopener">Chính sách quyền riêng tư</a>.
        </span>
      </label>
      <button
        type="button"
        class="primary"
        data-testid="account-consent-next"
        :disabled="!agreed || busy"
        @click="submitConsent"
      >
        Tiếp tục
      </button>
    </section>

    <section v-else-if="step === 'signedIn'" class="card" data-testid="account-signed-in">
      <p class="who">
        Tài khoản: <b data-testid="account-email-masked">{{ account.emailMasked }}</b>
      </p>
      <p data-testid="account-sync-status">
        <template v-if="account.syncing">Đang đồng bộ…</template>
        <template v-else-if="account.syncError === 'newer'">{{ phrases.accountUpdateGame }}</template>
        <template v-else-if="lastSync">Đã đồng bộ lúc {{ lastSync }}</template>
        <template v-else>Chưa đồng bộ</template>
      </p>
      <div v-for="id in account.deletedElsewhere" :key="id" class="elsewhere" data-testid="account-deleted-elsewhere">
        <p>{{ phrases.accountDeletedElsewhere }}</p>
        <div class="row">
          <button type="button" class="danger" data-testid="elsewhere-delete" @click="resolveElsewhere(id, 'delete')">
            Xoá trên máy này
          </button>
          <button type="button" data-testid="elsewhere-keep" @click="resolveElsewhere(id, 'keep')">
            Giữ trên máy này
          </button>
        </div>
      </div>
      <div class="row">
        <button
          type="button"
          class="primary"
          data-testid="account-sync-now"
          :disabled="!online || account.syncing"
          @click="act(phrases.buttonSyncNow, syncNow)"
        >
          🔄 {{ phrases.buttonSyncNow }}
        </button>
        <button type="button" data-testid="account-signout" :disabled="busy" @click="doSignOut">Đăng xuất</button>
        <button
          type="button"
          class="danger"
          data-testid="account-delete"
          @click="openGate(() => ((confirmText = ''), (step = 'deleteExplain')))"
        >
          Xoá tài khoản
        </button>
      </div>
      <a href="/privacy.html" target="_blank" rel="noopener">Chính sách quyền riêng tư</a>
    </section>

    <form
      v-else-if="step === 'deleteExplain'"
      class="card danger-box"
      data-testid="account-delete-box"
      @submit.prevent="doDelete"
    >
      <p>
        Xoá tài khoản sẽ xoá ngay trên máy chủ: email, mọi cách đăng nhập và tiến độ đã đồng bộ của mọi hồ sơ. Không lấy
        lại được. Tiến độ trên máy này vẫn còn cho tới khi bố mẹ xoá.
      </p>
      <label for="account-confirm"
        >Gõ chữ <b>{{ CONFIRM_WORD }}</b> để xác nhận</label
      >
      <input id="account-confirm" v-model="confirmText" data-testid="account-delete-confirm" autocomplete="off" />
      <div class="row">
        <button
          type="submit"
          class="danger"
          data-testid="account-delete-submit"
          :disabled="busy || confirmText.trim().normalize('NFC') !== CONFIRM_WORD"
        >
          Xoá tài khoản
        </button>
        <button type="button" @click="step = 'signedIn'">Không xoá</button>
      </div>
    </form>

    <section v-else-if="step === 'left'" class="card" data-testid="account-left">
      <p>{{ leftReason === 'deleted' ? phrases.accountDeleted : phrases.accountSignedOut }}</p>
      <p>Máy này dùng chung? Bố mẹ có thể xoá luôn dữ liệu trên máy.</p>
      <div class="row">
        <button type="button" class="danger" data-testid="account-clear-local" @click="askClearLocal">
          Xoá dữ liệu trên máy này
        </button>
        <button type="button" class="primary" data-testid="account-keep-local" @click="emit('done')">Giữ lại</button>
      </div>
    </section>

    <ParentGate v-if="step === 'gate'" @pass="onGatePass" @cancel="gateCancel()" />
  </main>
</template>

<style scoped>
.account {
  max-width: 560px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 16px;
}
.card {
  border: 2px solid var(--sea-200);
  border-radius: 20px;
  padding: 16px;
  background: var(--paper);
  display: grid;
  gap: 12px;
}
.tomo {
  margin: 0;
  padding: 10px 14px;
  border-radius: 16px;
  background: var(--sun-soft);
  font-weight: 700;
}
.warn {
  margin: 0;
  color: var(--error-text);
  font-weight: 700;
}
.row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
button,
input:not([type='checkbox']) {
  font: inherit;
  min-height: 48px;
  padding: 8px 14px;
  border-radius: 12px;
  border: 2px solid var(--edge);
  background: var(--surface);
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
button.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-color);
  font-weight: 700;
}
button.danger {
  border-color: var(--error-text);
  color: var(--error-text);
}
.danger-box {
  border-color: var(--error-text);
  background: var(--error-soft);
}
.check {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}
.check input {
  width: 26px;
  height: 26px;
  flex: none;
  accent-color: var(--sea);
}
.google {
  min-height: 48px;
}
a {
  color: var(--sea);
  font-weight: 600;
  text-underline-offset: 3px;
}
.elsewhere {
  border: 2px dashed var(--error-text);
  border-radius: 14px;
  padding: 10px;
}
.who,
p {
  margin: 0;
}
</style>

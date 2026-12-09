<script lang="ts">
import type { GameDoc } from '../progress/store';

/** Nhắc sau màn xong thứ mấy (CC-6). */
export const SAFARI_PROMPT_AFTER_LEVELS = 3;

/** Những gì cần biết về trình duyệt để quyết định nhắc (truyền vào để test). */
export interface BrowserEnv {
  userAgent: string;
  maxTouchPoints: number;
  /** Đang chạy từ màn hình chính (PWA đã cài). */
  standalone: boolean;
  /** Chạy trong app Capacitor (dữ liệu không bị Safari thu hồi). */
  native: boolean;
}

/** Đọc thông tin trình duyệt đang chạy. */
export function browserEnv(): BrowserEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  const capacitor = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints,
    standalone: nav.standalone === true || globalThis.matchMedia?.('(display-mode: standalone)').matches === true,
    native: capacitor?.isNativePlatform?.() === true,
  };
}

/** iPhone / iPad (iPadOS báo là Macintosh nhưng có màn cảm ứng). Mọi trình duyệt trên iOS đều dùng WebKit của Safari. */
export function isIos(env: BrowserEnv): boolean {
  return /iPhone|iPad|iPod/.test(env.userAgent) || (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
}

/** Safari trên máy Mac (Chrome, Edge, Opera, Firefox cũng ghi "Safari/" trong user agent nên phải loại ra). */
export function isSafari(env: BrowserEnv): boolean {
  return (
    /Version\/[\d.]+.*Safari\//.test(env.userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR\//.test(env.userAgent)
  );
}

/**
 * Có nên nhắc "Thêm vào màn hình chính" không (CC-6): chưa nhắc lần nào trên máy này, hồ sơ đã xong ít nhất 3 màn, đang
 * chạy trên iOS / Safari trong trình duyệt (chưa cài, không phải app). Safari xoá dữ liệu trang sau 7 ngày không mở.
 */
export function shouldShowSafariPrompt(doc: GameDoc | null, shown: boolean, env: BrowserEnv = browserEnv()): boolean {
  if (shown || !doc || Object.keys(doc.levels).length < SAFARI_PROMPT_AFTER_LEVELS) return false;
  if (env.standalone || env.native) return false;
  return isIos(env) || isSafari(env);
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { markSafariSaveShown } from '../progress/store';

const props = defineProps<{ env?: BrowserEnv }>();
const emit = defineEmits<{ close: []; account: [] }>();

const ios = computed(() => isIos(props.env ?? browserEnv()));
const root = ref<HTMLElement | null>(null);

function speak(): void {
  void speaker.say([viSegment(phrases.safariSave)]);
}

let before: HTMLElement | null = null;

/** Giữ Tab / Shift+Tab trong hộp thoại (aria-modal): từ nút cuối về nút đầu và ngược lại. */
function trapTab(event: KeyboardEvent): void {
  const items = [...root.value!.querySelectorAll<HTMLElement>('button')];
  const first = items[0]!;
  const last = items.at(-1)!;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === root.value)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// Hiện là tính đã nhắc: "không hỏi lại" kể cả khi tắt app mà chưa bấm "Để sau".
onMounted(() => {
  // Mở ngay sau khi rời màn trò (nút vừa bấm đã mất, focus ở body): không có chỗ cũ để trả, App tự đưa focus về đảo.
  const active = document.activeElement;
  before = active instanceof HTMLElement && active !== document.body ? active : null;
  root.value?.focus();
  speak();
  void markSafariSaveShown();
});
// Đóng khi focus còn trong hộp (hoặc đã rơi về body) thì trả focus về chỗ cũ, như ParentGate.
onBeforeUnmount(() => {
  speaker.stop();
  const active = document.activeElement;
  if (!active || active === document.body || root.value?.contains(active)) before?.focus();
});
</script>

<template>
  <div class="backdrop">
    <section
      ref="root"
      class="safari"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safari-title"
      tabindex="-1"
      data-testid="safari-prompt"
      @keydown.esc="emit('close')"
      @keydown.tab="trapTab"
    >
      <button type="button" class="tomo" aria-label="Tomo nói lại" @click="speak">🤖</button>
      <h2 id="safari-title">Thêm vào màn hình chính</h2>
      <p class="why">{{ phrases.safariSave }}</p>
      <ol v-if="ios" class="steps" data-testid="safari-steps-ios">
        <li>Chạm nút <strong>Chia sẻ</strong> <span aria-hidden="true">⬆️</span> ở thanh dưới hoặc trên.</li>
        <li>Chọn <strong>Thêm vào MH chính</strong>.</li>
        <li>Chạm <strong>Thêm</strong>, rồi mở game từ biểu tượng mới.</li>
      </ol>
      <ol v-else class="steps" data-testid="safari-steps-mac">
        <li>Mở menu <strong>Tệp</strong> của Safari.</li>
        <li>Chọn <strong>Thêm vào Dock</strong>, rồi chạm <strong>Thêm</strong>.</li>
        <li>Mở game từ biểu tượng trên Dock.</li>
      </ol>
      <!-- Cách thứ hai giữ tiến độ (mvp-progress CC-6): đăng nhập thì tiến độ lưu trên máy chủ, Safari xoá cũng không mất -->
      <button type="button" class="later" data-testid="safari-account" @click="emit('account')">
        🔐 {{ phrases.buttonKeepProgress }}
      </button>
      <button type="button" class="later" data-testid="safari-later" @click="emit('close')">Để sau</button>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(23, 59, 77, 0.45);
}
.safari {
  background: var(--paper);
  border: 2px solid var(--sun);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  gap: 12px;
  max-width: 520px;
  margin: 0 auto;
}
.tomo {
  justify-self: start;
  font-size: 2.4rem;
  width: 64px;
  height: 64px;
  border-radius: 20px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
h2 {
  margin: 0;
  font-size: 1.3rem;
}
.why {
  margin: 0;
  color: var(--ink-soft);
}
.steps {
  margin: 0;
  padding-left: 1.4em;
  display: grid;
  gap: 6px;
}
.later {
  justify-self: end;
  min-height: 48px;
  padding: 0 24px;
  border-radius: 24px;
  border: 2px solid var(--sea-200);
  background: var(--paper);
  font: inherit;
  cursor: pointer;
}
</style>

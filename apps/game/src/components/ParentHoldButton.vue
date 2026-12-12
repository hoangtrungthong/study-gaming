<script lang="ts">
/** Giữ nút chừng này mới mở cổng phụ huynh (ui-redesign UI-8). */
export const HOLD_MS = 2000;
/** Vòng tiến độ nhích mỗi chừng này; đếm bằng hẹn giờ nên vẫn chạy khi máy bật giảm chuyển động. */
export const HOLD_TICK_MS = 100;
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';

/**
 * Nút vào phần của bố mẹ (UI-8): phải giữ 2 giây (có vòng tiến độ) mới phát `held`, rồi màn cha mở cổng phụ huynh. Thả tay
 * sớm thì Tomo đọc "Phần này dành cho bố mẹ…", để bé chưa biết đọc biết phải nhờ bố mẹ. Bàn phím: giữ Space / Enter, đủ 2
 * giây thì nhả phím mới mở (phím còn giữ sẽ lặp vào ô trả lời của cổng). Trình đọc màn hình (nhấn đúp, `click` không kèm
 * con trỏ hay phím) mở cổng luôn: phép tính của cổng mới là chốt thật.
 */
const emit = defineEmits<{ held: [] }>();

const button = ref<HTMLButtonElement | null>(null);
const elapsed = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;
/** Lượt giữ bằng phím đã đủ 2 giây, chờ nhả phím. */
let keyReady = false;

/** Vòng tròn chu vi 100 (r ≈ 15,915) để `stroke-dashoffset` là phần trăm còn thiếu. */
const offset = computed(() => 100 - (Math.min(elapsed.value, HOLD_MS) / HOLD_MS) * 100);

function clear(): void {
  if (timer) clearInterval(timer);
  timer = null;
  keyReady = false;
  elapsed.value = 0;
}

function start(byKey: boolean): void {
  if (timer) return;
  button.value?.focus();
  timer = setInterval(() => {
    elapsed.value += HOLD_TICK_MS;
    if (elapsed.value < HOLD_MS) return;
    if (byKey) {
      keyReady = true;
      return;
    }
    clear();
    emit('held');
  }, HOLD_TICK_MS);
}

function onPointerdown(e: PointerEvent): void {
  // Chỉ ngón tay / chuột trái chính; nút chuột khác hay ngón thứ hai không tính
  if (e.button === 0 && e.isPrimary) start(false);
}

/**
 * Thả tay / nhả phím / rời nút trước 2 giây: bỏ lượt giữ, `hint` thì Tomo nhắc. Đã mở cổng hoặc chưa bấm thì không làm gì.
 * Hệ điều hành huỷ cử chỉ (cuộn trang) hay mất focus thì bỏ lặng lẽ.
 */
function cancel(hint: boolean): void {
  if (!timer) return;
  clear();
  if (hint) void speaker.say([viSegment(phrases.parentHold)]);
}

function onKeydown(e: KeyboardEvent): void {
  if (!e.repeat) start(true);
}

function onKeyup(): void {
  if (!keyReady) {
    cancel(true);
    return;
  }
  clear();
  emit('held');
}

function onClick(e: MouseEvent): void {
  if (e.detail === 0 && !timer) emit('held');
}

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <button
    ref="button"
    type="button"
    class="hold"
    :class="{ holding: elapsed > 0 }"
    data-testid="parent-hold"
    @pointerdown.prevent="onPointerdown"
    @pointerup="cancel(true)"
    @pointerleave="cancel(true)"
    @pointercancel="cancel(false)"
    @blur="cancel(false)"
    @keydown.space.prevent="onKeydown"
    @keydown.enter.prevent="onKeydown"
    @keyup.space="onKeyup"
    @keyup.enter="onKeyup"
    @click="onClick"
    @contextmenu.prevent
  >
    <span class="badge" aria-hidden="true">
      <svg class="ring" viewBox="0 0 36 36">
        <circle class="track" cx="18" cy="18" r="15.915" />
        <circle class="fill" cx="18" cy="18" r="15.915" :stroke-dashoffset="offset" data-testid="parent-hold-ring" />
      </svg>
      <span class="who">👪</span>
    </span>
    <span class="text">
      <b>Dành cho bố mẹ</b>
      <small>Giữ nút 2 giây</small>
    </span>
  </button>
</template>

<style scoped>
.hold {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: var(--touch);
  padding: var(--space-2) var(--space-4);
  border: 2px dashed var(--edge);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  /* Giữ lâu trên điện thoại không bật menu / chọn chữ; vuốt dọc vẫn cuộn trang (huỷ lượt giữ, không nhắc) */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  touch-action: pan-y;
}
.hold:active,
.hold.holding {
  border-style: solid;
  border-color: var(--sea);
  background: var(--sea-50);
}
.badge {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
}
.ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
.who {
  font-size: var(--text-lg);
}
.track,
.fill {
  fill: none;
  stroke-width: 3.5;
}
.track {
  stroke: var(--gray-200);
}
.fill {
  stroke: var(--sea);
  visibility: hidden;
  stroke-dasharray: 100 100;
  stroke-linecap: round;
}
.holding .fill {
  visibility: visible;
}
.text {
  display: grid;
}
.text small {
  color: var(--ink-soft);
}
</style>

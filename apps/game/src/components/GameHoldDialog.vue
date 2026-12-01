<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';

/**
 * Hộp thoại khi App giữ trò đứng yên. `quit`: nút Back của Android giữa ván (CC-11) — "Thoát ván này?" (Ở lại / Thoát), Tomo
 * đọc to khi mở. `resume`: app / tab vừa bị ẩn giữa ván (design §5) — không tự chơi tiếp, bé bấm "Chơi tiếp" khi sẵn sàng; App
 * đọc lời này khi app hiện lại (không đọc lúc app đang ẩn).
 */
const props = defineProps<{ kind: 'quit' | 'resume' }>();
const emit = defineEmits<{ stay: []; quit: [] }>();

const text = computed(() => (props.kind === 'quit' ? phrases.quitAsk : phrases.resumeAsk));
const first = ref<HTMLButtonElement | null>(null);

onMounted(() => {
  first.value?.focus();
  if (props.kind === 'quit') void speaker.say([viSegment(phrases.quitAsk)]);
});
</script>

<template>
  <div class="backdrop">
    <section
      class="hold"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hold-title"
      :data-testid="`game-hold-${kind}`"
      @keydown.esc="emit('stay')"
    >
      <p class="icon" aria-hidden="true">{{ kind === 'quit' ? '🚪' : '⏸️' }}</p>
      <h2 id="hold-title">{{ text }}</h2>
      <div class="actions">
        <button ref="first" type="button" class="primary" data-testid="hold-stay" @click="emit('stay')">
          {{ kind === 'quit' ? phrases.buttonStay : phrases.buttonResume }}
        </button>
        <button v-if="kind === 'quit'" type="button" class="secondary" data-testid="hold-quit" @click="emit('quit')">
          {{ phrases.buttonQuit }}
        </button>
      </div>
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
.hold {
  width: min(420px, 100%);
  background: var(--paper);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  gap: 12px;
  text-align: center;
  box-shadow: 0 12px 32px rgba(23, 59, 77, 0.25);
}
.icon {
  margin: 0;
  font-size: 3rem;
}
.hold h2 {
  margin: 0;
  font-size: 1.3rem;
  line-height: 1.4;
}
.actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
}
.secondary {
  font: inherit;
  font-weight: 700;
  min-height: 48px;
  padding: 12px 20px;
  border-radius: 16px;
  border: 2px solid var(--sea-200);
  background: var(--paper);
  cursor: pointer;
}
</style>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { useAdScreen } from '../ads/activity';
import type { Rng } from '../games/random';

// Cổng phụ huynh (CC-18, CC-19): một phép tính trẻ nhỏ chưa tự làm được. Phép tính chỉ hiện chữ, không đọc to,
// vì đọc to thì trẻ nghe được và nhờ máy tính tay; chỉ câu "Nhờ bố mẹ giúp nhé" được đọc.
// `ask: false`: không đọc câu đó khi mở cổng, để lời Tomo đang đọc (vd. lời báo hết giờ chơi, đã có "nhờ bố mẹ") đọc hết.
const props = withDefaults(defineProps<{ rng?: Rng; ask?: boolean }>(), { rng: () => Math.random(), ask: true });
const emit = defineEmits<{ pass: []; cancel: [] }>();

interface Question {
  a: number;
  b: number;
  op: '+' | '×';
  answer: number;
}

// Cổng phụ huynh là chỗ của người lớn: không bao giờ có quảng cáo (spec mvp-ads, quyết định 3).
useAdScreen('parent');
const id = useId();
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const answer = ref('');
const wrong = ref(false);

function between(min: number, max: number): number {
  return min + Math.floor(props.rng() * (max - min + 1));
}

/** Cộng hai số có hai chữ số, hoặc nhân một số có hai chữ số với một số có một chữ số (nhân hai số hai chữ số khó nhẩm). */
function makeQuestion(): Question {
  if (props.rng() < 0.5) {
    const a = between(11, 49);
    const b = between(11, 49);
    return { a, b, op: '+', answer: a + b };
  }
  const a = between(11, 19);
  const b = between(3, 9);
  return { a, b, op: '×', answer: a * b };
}

const question = ref(makeQuestion());
let before: HTMLElement | null = null;

function check() {
  if (Number(answer.value.trim()) === question.value.answer) {
    emit('pass');
    return;
  }
  wrong.value = true;
  answer.value = '';
  question.value = makeQuestion();
  void speaker.say([viSegment(phrases.gateWrong)]);
  input.value?.focus();
}

onMounted(() => {
  before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  input.value?.focus();
  if (props.ask) void speaker.say([viSegment(phrases.gateAsk)]);
});

// Đóng cổng khi focus còn trong cổng (hoặc đã rơi về body) thì trả focus về nút đã mở cổng; màn cha đặt focus chỗ khác sau đó thì vẫn được.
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
      class="gate"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`${id}-title`"
      data-testid="parent-gate"
      @keydown.esc="emit('cancel')"
    >
      <h2 :id="`${id}-title`">👪 {{ phrases.gateAsk }}</h2>
      <p class="lead">Bố mẹ trả lời phép tính để tiếp tục.</p>
      <form @submit.prevent="check">
        <label :for="`${id}-answer`" class="question" data-testid="gate-question">
          {{ question.a }} {{ question.op }} {{ question.b }} = ?
        </label>
        <input
          :id="`${id}-answer`"
          ref="input"
          v-model="answer"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          maxlength="4"
          data-testid="gate-answer"
        />
        <p v-if="wrong" class="wrong" role="alert" data-testid="gate-wrong">{{ phrases.gateWrong }}</p>
        <div class="actions">
          <button type="submit" class="primary" data-testid="gate-submit">Xong</button>
          <button type="button" class="secondary" data-testid="gate-cancel" @click="emit('cancel')">Thôi</button>
        </div>
      </form>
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
.gate {
  width: min(420px, 100%);
  background: var(--paper);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  gap: 10px;
  text-align: center;
  box-shadow: 0 12px 32px rgba(23, 59, 77, 0.25);
}
h2 {
  margin: 0;
  font-size: 1.3rem;
}
.lead {
  margin: 0;
  color: var(--ink-soft);
}
form {
  display: grid;
  gap: 12px;
}
.question {
  font-size: 2rem;
  font-weight: 700;
}
input {
  font: inherit;
  font-size: 1.6rem;
  text-align: center;
  min-height: 56px;
  border: 2px solid var(--sea-200);
  border-radius: 14px;
}
.wrong {
  margin: 0;
  color: var(--coral);
  font-weight: 700;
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

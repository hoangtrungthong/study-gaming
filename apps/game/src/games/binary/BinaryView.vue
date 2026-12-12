<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import { isLittle, numberSegments, phrases, viSegment, type Deck, type Level } from '@study/content';
import FeedbackMark from '../../components/FeedbackMark.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { BINARY_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, type LevelResult } from '../result';
import { BinaryGame, bulbValues, toBits } from './BinaryGame';

/**
 * Màn Đèn Nhị Phân (I2, phase-2 design §4.2): Tomo đọc một số, trẻ bật / tắt bóng (mỗi bóng mang 1, 2, 4, 8…) rồi bấm "Xong".
 * Số sinh trong luật nên `deck` không dùng; `finish` có `firstTry` / `wrong` rỗng (số không phải `LearnItem`, không tạo thẻ
 * ôn), như Luyện gõ.
 */
const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const config = computed(() => BINARY_CONFIG[settings.ageGroup]);
const little = computed(() => isLittle(settings.ageGroup));
const game = shallowRef(new BinaryGame(config.value));
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, lit: 0, solved: false });
const finished = ref(false);
const fb = useFeedback();

const round = computed(() => game.value.rounds[view.index]!);
const values = computed(() => bulbValues(round.value.bulbs));
const bits = computed(() => toBits(view.lit, round.value.bulbs));

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, lit: g.lit, solved: g.solved });
}

const prompt = () => [viSegment(phrases.binaryMake), ...numberSegments(round.value.target)];

/** "5 viết bằng số nhị phân là 1, 0, 1": bài học của lượt, đọc khi đúng (chữ trên màn chỉ là phụ đề). */
const answer = () => [
  ...numberSegments(round.value.target),
  viSegment(phrases.binaryAnswer),
  ...[...bits.value].map((d) => viSegment(d)),
];

function replay() {
  void speaker.say(prompt());
}

function toggle(value: number) {
  if (!game.value.toggle(value)) return;
  sync();
  // Trẻ nhỏ chưa tự cộng nhanh: Tomo đọc tổng mới sau mỗi lần bật / tắt
  if (little.value) void speaker.say(numberSegments(game.value.sum));
}

function check() {
  const result = game.value.check();
  sync();
  if (result === 'right') {
    fb.show('lamps', 'right');
    void speaker.say([viSegment(phrases.correct), ...answer()]);
  } else if (result === 'wrong') {
    fb.show('lamps', 'wrong');
    void speaker.say([viSegment(phrases.binaryNotYet), ...prompt()]);
  }
}

function hint() {
  if (!game.value.canHint || !useHint()) return;
  game.value.hint();
  sync();
  // Trẻ nhỏ nghe cả tổng mới như khi tự bật bóng (đọc lại lời Đèn Pin để không cắt ngang)
  if (little.value) void speaker.say([viSegment(phrases.hint), ...numberSegments(game.value.sum)]);
}

async function next() {
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'binary',
    stars: g.stars(),
    firstTry: [],
    wrong: [],
    usedHint: g.usedHint,
  });
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = new BinaryGame(config.value);
  fb.clear();
  finished.value = false;
  sync();
  await nextTick();
  void speaker.say([viSegment(phrases.binaryIntro), ...prompt()]);
}

onMounted(() => void speaker.say([viSegment(phrases.binaryIntro), ...prompt()]));
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="binary" :class="{ little }">
    <GameHud
      title="Đèn Nhị Phân"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished ? undefined : 'binary-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished" #hint>
        <HintButton data-testid="binary-hint" :disabled="view.solved || view.lit === round.target" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="game.stars()"
      :message="`Bạn bật đèn đúng ${game.rounds.length} số, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <section class="prompt" aria-live="polite">
        <p class="ask">{{ phrases.binaryMake }}</p>
        <p class="target" data-testid="binary-target">{{ round.target }}</p>
      </section>

      <div class="lamps" :class="fb.classOf('lamps')" role="group" aria-label="Bóng đèn" data-testid="binary-lamps">
        <button
          v-for="(value, i) in values"
          :key="`${view.index}-${value}`"
          type="button"
          class="lamp"
          :class="{ on: (view.lit & value) !== 0 }"
          :aria-pressed="(view.lit & value) !== 0"
          :aria-label="`Bóng số ${value}`"
          :disabled="view.solved"
          :data-testid="`binary-bulb-${value}`"
          @click="toggle(value)"
        >
          <span class="value">{{ value }}</span>
          <span class="bulb" aria-hidden="true"></span>
          <span class="bit" aria-hidden="true">{{ bits[i] }}</span>
        </button>
        <FeedbackMark :kind="fb.of('lamps')" />
      </div>

      <p v-if="config.showSum && !view.solved" class="sum" aria-live="polite" data-testid="binary-sum">
        Đang có: {{ view.lit }}
      </p>
      <p v-if="view.solved" class="answer" data-testid="binary-answer">
        {{ round.target }} {{ phrases.binaryAnswer }} <b>{{ bits }}</b>
      </p>

      <UiButton v-if="view.solved" variant="primary" class="act" data-testid="binary-next" @click="next"
        >Tiếp →</UiButton
      >
      <UiButton v-else variant="primary" class="act" data-testid="binary-check" @click="check">
        {{ phrases.binaryCheck }}
      </UiButton>
    </template>
  </div>
</template>

<style scoped>
.binary {
  display: grid;
  gap: var(--space-3);
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.prompt {
  display: grid;
  justify-items: center;
  gap: var(--space-1);
}
.ask {
  margin: 0;
  color: var(--ink-soft);
}
.target {
  margin: 0;
  font-family: var(--font-display);
  font-size: 3.5rem;
  font-weight: 800;
  line-height: 1;
}
/* Tám bóng (Cây) không vừa một hàng ở khổ 390 px: xuống hàng, vẫn giữ thứ tự lớn → nhỏ */
.lamps {
  position: relative;
  justify-self: center;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}
.lamp {
  display: grid;
  justify-items: center;
  gap: var(--space-1);
  min-width: var(--touch);
  min-height: var(--touch);
  padding: var(--space-2);
  border: 2px solid var(--edge);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.lamp:disabled {
  cursor: default;
}
.value {
  font-weight: 800;
}
.bulb {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-round);
  border: 2px solid var(--storm);
  background: var(--storm-soft);
  transition: background var(--dur-appear);
}
.little .bulb {
  width: 56px;
  height: 56px;
}
.lamp.on {
  background: var(--sun-soft);
}
.lamp.on .bulb {
  border-color: var(--star-edge);
  background: var(--sun);
  box-shadow: 0 0 16px var(--sun-glow);
}
.bit {
  font-family: var(--font-display);
  color: var(--ink-soft);
}
.sum,
.answer {
  margin: 0;
  text-align: center;
  font-size: var(--text-lg);
}
.act {
  justify-self: center;
}
</style>

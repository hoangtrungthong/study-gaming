<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  isLittle,
  levelItems,
  phrases,
  termSegment,
  viSegment,
  type Deck,
  type LearnItem,
  type Level,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import KnowledgeCard from '../../components/KnowledgeCard.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { LISTEN_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import type { WaveOptions } from '../wave';
import { ListenGame } from './ListenGame';

// `wave`: đợt của màn trùm (ít lượt hơn, Bóng Quên che hình: chỉ chữ, B-2).
// `rounds`: số câu cố định thay cho số của nhóm tuổi (bài Thử vượt: mỗi phần 4 câu, engagement design §5).
const props = defineProps<{ deck: Deck; level: Level; wave?: WaveOptions; rounds?: number }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const config = computed(() => LISTEN_CONFIG[settings.ageGroup]);
const mode = computed(() => (props.wave?.noPictures ? 'text' : config.value.mode));
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, disabled: [] as string[], solved: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));
const answer = computed(() => game.value.rounds[view.index]!.answer);

/**
 * Hiện gì trên lựa chọn: `picture` chỉ hình; `both` hình + nghĩa; `text` chỉ nghĩa. Nghĩa tiếng Việt là dòng dịch nên
 * khi ẩn tiếng Việt thì bỏ; lúc đó `text` quay về hình (hiện từ đang học thì lộ đáp án vì đề đọc chính từ đó).
 */
const showText = computed(() => mode.value !== 'picture' && settings.showVietnamese);
const showEmoji = computed(() => mode.value !== 'text' || !showText.value);

function newGame() {
  const pool = levelItems(props.deck.subject, props.level);
  const { options } = LISTEN_CONFIG[settings.ageGroup];
  const rounds = props.wave?.rounds ?? props.rounds ?? LISTEN_CONFIG[settings.ageGroup].rounds;
  // Màn ít từ (không đủ emoji khác nhau) thì lấy thêm lựa chọn nhiễu từ cả đảo.
  const distinct = new Set(pool.map((i) => i.emoji)).size;
  return new ListenGame(pool, { options, rounds }, Math.random, distinct >= options ? pool : props.deck.items);
}

function sync() {
  Object.assign(view, { index: game.value.index, disabled: [...game.value.disabled], solved: game.value.solved });
}

const prompt = () => termSegment(props.deck, answer.value);

function replay() {
  void speaker.say([prompt()]);
}

function choose(item: LearnItem) {
  const result = game.value.choose(item.id);
  sync();
  if (result === 'correct' || result === 'wrong') fb.show(item.id, result === 'correct' ? 'right' : 'wrong');
  // Đúng: thẻ kiến thức tự đọc; tắt tự đọc thì vẫn khen một câu.
  if (result === 'correct' && !settings.autoRead) void speaker.say([viSegment(phrases.correct)]);
  else if (result === 'wrong') void speaker.say([viSegment(phrases.wrong), prompt()]);
}

function hint() {
  if (!game.value.canEliminate || !useHint()) return;
  usedHint.value = true;
  game.value.eliminateWrong();
  sync();
}

async function next() {
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  // Chờ thẻ cũ gỡ xong (nó gọi speaker.stop() khi gỡ) rồi mới đọc đề mới.
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'listen',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  });
  if (props.wave) return;
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  await nextTick();
  void speaker.say([viSegment(phrases.listenIntro), prompt()]);
}

onMounted(() => void speaker.say([viSegment(phrases.listenIntro), prompt()]));
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="listen" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Nghe Chọn"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished ? undefined : 'listen-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished" #hint>
        <HintButton data-testid="listen-hint" :disabled="view.solved || !game.canEliminate" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn nghe đúng ${game.rounds.length} từ, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <div class="options" :class="`mode-${mode}`" aria-label="Lựa chọn">
        <AnswerTile
          v-for="(item, i) in game.rounds[view.index]!.options"
          :key="`${view.index}-${item.id}`"
          class="option"
          :feedback="fb.of(item.id)"
          :state="view.disabled.includes(item.id) ? 'out' : view.solved && item.id === answer.id ? 'right' : null"
          :disabled="view.solved || view.disabled.includes(item.id)"
          :aria-label="showText ? undefined : `Hình ${i + 1}: ${item.meaningVi}`"
          :data-testid="`listen-option-${item.id}`"
          @click="choose(item)"
        >
          <span v-if="showEmoji" class="emoji" aria-hidden="true"><EmojiIcon :char="item.emoji" /></span>
          <span v-if="showText" class="text">{{ item.meaningVi }}</span>
        </AnswerTile>
      </div>

      <template v-if="view.solved">
        <KnowledgeCard :key="view.index" :deck="deck" :item="answer" />
        <UiButton variant="primary" class="next" data-testid="listen-next" @click="next">Tiếp →</UiButton>
      </template>
    </template>
  </div>
</template>

<style scoped>
.listen {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.next {
  justify-self: center;
}
.options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  --tile-min: 88px;
}
.little .options {
  grid-template-columns: repeat(3, 1fr);
  --tile-min: 120px;
}
.emoji {
  font-size: 2.6rem;
}
.mode-picture .emoji {
  font-size: 3.6rem;
}
.text {
  font-weight: 600;
}
</style>

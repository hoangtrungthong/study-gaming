<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  hanVietName,
  isLittle,
  kanjiPartSegment,
  kanjiPartsFile,
  kanjiPromptSegments,
  kanjiSolvedSegments,
  levelKanji,
  phrases,
  viSegment,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import FeedbackMark from '../../components/FeedbackMark.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { KANJI_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { KanjiGame, type KanjiTile } from './KanjiGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const config = KANJI_CONFIG[settings.ageGroup];
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, placed: [] as number[], disabled: [] as number[], solved: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
/**
 * Lượt đọc câu ghép sau khi ghép xong. `speaker.say` cũng xong khi bị cắt (gỡ màn gọi `speaker.stop()`), nên sau khi chờ đọc
 * phải kiểm còn đúng lượt này không; gỡ màn thì tăng số để lượt đang chờ bỏ cuộc.
 */
let readBack = 0;
const round = computed(() => (finished.value ? undefined : game.value.rounds[view.index]));
const slots = computed(() => {
  void view.placed.length;
  return game.value.slots;
});
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));
const partName = (part: string) => {
  const name = kanjiPartsFile.names[part];
  return name ? hanVietName(name.hanViet) : '';
};

function newGame() {
  return new KanjiGame(levelKanji(props.level), config, Object.keys(kanjiPartsFile.names));
}

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, placed: [...g.placed], disabled: [...g.disabled], solved: g.solved });
}

function promptSegments(): SpeechSegment[] {
  return round.value ? kanjiPromptSegments(round.value.entry) : [];
}

function replay() {
  void speaker.say(promptSegments());
}

async function pick(tile: KanjiTile) {
  const result = game.value.pick(tile.id);
  if (result === 'ignored') return;
  sync();
  const key = `t${tile.id}`;
  if (result === 'wrong') {
    fb.show(key, 'wrong');
    void speaker.say([viSegment(phrases.wrong), ...promptSegments()]);
    return;
  }
  fb.show(key, 'right');
  if (result === 'part') {
    void speaker.say([kanjiPartSegment(tile.part)]);
    return;
  }
  // Ghép xong: đọc câu ghép, âm On / Kun, câu dễ nhớ rồi tự sang chữ sau.
  const token = ++readBack;
  await speaker.say(kanjiSolvedSegments(round.value!.entry));
  if (token !== readBack) return;
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  replay();
}

function hint() {
  if (!game.value.canEliminate || !useHint()) return;
  usedHint.value = true;
  game.value.eliminateWrong();
  sync();
}

function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'kanji',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  });
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  // Chờ màn kết quả gỡ xong rồi mới đọc.
  await nextTick();
  void speaker.say([viSegment(phrases.kanjiIntro), ...promptSegments()]);
}

function tileState(tile: KanjiTile) {
  if (view.placed.includes(tile.id)) return 'done';
  return view.disabled.includes(tile.id) ? 'out' : null;
}

onMounted(() => {
  // Màn không có chữ nào (bảng ghép còn draft, dữ liệu thiếu): về lại, không ghi sao cho màn chưa chơi.
  if (game.value.rounds.length === 0) return emit('exit');
  void speaker.say([viSegment(phrases.kanjiIntro), ...promptSegments()]);
});
onBeforeUnmount(() => {
  readBack++;
  speaker.stop();
});
</script>

<template>
  <div class="kanji" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Ghép Bộ Kanji"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="round ? 'kanji-replay' : undefined"
      :replay-disabled="view.solved"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="round" #hint>
        <HintButton data-testid="kanji-hint" :disabled="view.solved || !game.canEliminate" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn ghép xong ${game.rounds.length} chữ, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <div v-else-if="round" class="board">
      <div class="prompt">
        <span class="emoji" aria-hidden="true"><EmojiIcon :char="round.entry.emoji" /></span>
        <p class="hanviet" data-testid="kanji-hanviet">{{ hanVietName(round.entry.hanViet) }}</p>
        <p v-if="settings.showVietnamese" class="vi">{{ round.entry.meaningVi }}</p>
      </div>

      <p class="formula" :class="{ solved: view.solved }" aria-label="Phép ghép">
        <template v-for="(part, i) in round.entry.parts" :key="`${view.index}-${i}`">
          <span v-if="i > 0" class="op" aria-hidden="true">+</span>
          <span
            class="slot"
            :class="{ filled: slots[i] !== null }"
            :data-testid="`kanji-slot-${i}`"
            :aria-label="slots[i] === null ? 'Chỗ trống' : undefined"
          >
            <span v-if="slots[i] !== null" class="part" lang="ja">{{ part }}</span>
          </span>
        </template>
        <span class="op" aria-hidden="true">=</span>
        <span
          class="target"
          :class="{ solved: view.solved, 'fb-bounce': view.solved }"
          data-testid="kanji-target"
          :aria-label="view.solved || config.showKanji ? undefined : 'Chữ cần ghép'"
        >
          <span v-if="view.solved || config.showKanji" class="char" lang="ja">{{ round.entry.kanji }}</span>
          <span v-else class="unknown" aria-hidden="true">?</span>
          <FeedbackMark :kind="view.solved ? 'right' : null" />
        </span>
      </p>
      <p v-if="view.solved" class="reading" lang="ja" data-testid="kanji-reading">
        {{ [round.entry.on, round.entry.kun].filter(Boolean).join('・') }}
      </p>

      <div class="tiles" aria-label="Bộ phận">
        <AnswerTile
          v-for="tile in round.tiles"
          :key="`${view.index}-${tile.id}`"
          class="tile"
          :feedback="fb.of(`t${tile.id}`)"
          :state="tileState(tile)"
          :disabled="view.solved || tileState(tile) !== null"
          :data-testid="`kanji-tile-${tile.id}`"
          @click="pick(tile)"
        >
          <span class="part" lang="ja">{{ tile.part }}</span>
          <span v-if="partName(tile.part)" class="sub">{{ partName(tile.part) }}</span>
        </AnswerTile>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kanji {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  gap: 18px;
}
.prompt {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  text-align: center;
}
.emoji {
  font-size: 2.6rem;
}
.hanviet {
  margin: 0;
  font-size: 1.6rem;
  font-weight: 800;
}
.vi {
  margin: 0;
  font-size: 1.2rem;
  color: var(--ink-soft);
}
.formula {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 18px;
  background: var(--sea-50);
  border: 2px dashed var(--sea-200);
}
.formula.solved {
  background: var(--leaf-soft);
  border-color: var(--success);
}
.op {
  font-size: 1.6rem;
  font-weight: 800;
  color: var(--ink-soft);
}
.slot,
.target {
  position: relative;
  min-width: 72px;
  min-height: 72px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: var(--paper);
}
.slot {
  border: 2px dashed var(--sea);
}
.slot.filled {
  border-style: solid;
  border-color: var(--success);
}
.target {
  min-width: 96px;
  min-height: 96px;
  border: 2px solid var(--sea-200);
}
.target .char {
  font-size: 3.6rem;
  opacity: 0.35;
}
.target.solved .char {
  opacity: 1;
}
.unknown {
  font-size: 2.4rem;
  color: var(--ink-soft);
}
.part {
  font-size: 2rem;
  font-weight: 700;
}
.reading {
  margin: 0;
  text-align: center;
  font-size: 1.2rem;
  color: var(--ink-soft);
}
.sub {
  display: block;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 12px;
  --tile-min: 80px;
}
.little .tiles {
  --tile-min: 104px;
}
</style>

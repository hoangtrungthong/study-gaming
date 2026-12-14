<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  assemblies,
  isLittle,
  levelBoard,
  phrases,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type LearnItem,
  type Level,
  type SpeechSegment,
} from '@study/content';
import EmojiIcon from '../../components/EmojiIcon.vue';
import FeedbackMark from '../../components/FeedbackMark.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { ASSEMBLE_CONFIG } from '../ageConfig';
import { useDrag } from '../drag';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { AssembleGame } from './AssembleGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const board = levelBoard(props.deck.subject, props.level);
const config = ASSEMBLE_CONFIG[settings.ageGroup];
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ placed: [] as string[], mistakes: 0 });
const selected = ref<string | null>(null);
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const stars = computed(() => starsByMistakes(view.mistakes, game.value.total, usedHint.value));
/** Ô trống gợi ý bằng nghĩa tiếng Việt; ẩn tiếng Việt thì dùng hình mờ. */
const meaningClue = computed(() => config.clue === 'meaning' && settings.showVietnamese);
const trayItems = computed(() => game.value.tray.filter((i) => !view.placed.includes(i.id)));

function newGame() {
  // Nhiễu lấy từ linh kiện của các máy khác cùng file (đều là phần cứng), không lấy từ cả bộ từ.
  const others = (assemblies[props.deck.subject]?.boards ?? []).flatMap((b) => b.slots.map((s) => s.itemId));
  const pool = props.deck.items.filter((i) => others.includes(i.id));
  return new AssembleGame(board ?? { id: '', titleVi: '', emoji: '', slots: [] }, props.deck.items, pool, config);
}

function sync() {
  const g = game.value;
  Object.assign(view, { placed: [...g.placed], mistakes: g.mistakes });
}

function filled(slot: number): boolean {
  const s = game.value.slots[slot]!;
  return s.preset || view.placed.includes(s.item.id);
}

function intro(): SpeechSegment[] {
  return [viSegment(phrases.assembleIntro), viSegment(board!.titleVi)];
}

/** Từ của linh kiện rồi nghĩa (dòng dịch, ẩn tiếng Việt thì bỏ). */
function partSegments(item: LearnItem): SpeechSegment[] {
  return [termSegment(props.deck, item), translationSegment(item.meaningVi)];
}

function selectPart(id: string) {
  if (finished.value || !game.value.inTray(id)) return;
  selected.value = selected.value === id ? null : id;
  // Chạm linh kiện là nghe tên nó (trẻ chưa biết đọc vẫn chơi được).
  const item = game.value.tray.find((i) => i.id === id)!;
  if (selected.value !== null) void speaker.say(partSegments(item));
}

function place(id: string, slot: number) {
  const result = game.value.place(id, slot);
  selected.value = null;
  if (result === 'ignored') return;
  sync();
  const item = game.value.slots[slot]!.item;
  if (result === 'wrong') {
    fb.show(id, 'wrong');
    void speaker.say([viSegment(phrases.assembleWrong)]);
    return;
  }
  fb.show(`slot-${slot}`, 'right');
  // Đúng: đọc tên linh kiện và lời giải thích của thẻ (thiếu thì đọc nghĩa); lắp xong máy thì khen tiếp sau đó.
  const said = [termSegment(props.deck, item), translationSegment(item.explainVi ?? item.meaningVi)];
  if (game.value.done) finish(said);
  else void speaker.say(said);
}

function tapSlot(slot: number) {
  if (finished.value) return;
  const item = game.value.slots[slot]!.item;
  if (filled(slot)) return void speaker.say(partSegments(item));
  if (selected.value !== null) return place(selected.value, slot);
  // Ô trống, chưa chọn linh kiện: chỉ nghe nghĩa (gợi ý), không lộ tên linh kiện.
  void speaker.say([translationSegment(item.meaningVi)]);
}

const { dragging, start } = useDrag<string>({
  onDrop(id, target) {
    if (!finished.value && target.startsWith('slot-')) place(id, Number(target.slice('slot-'.length)));
  },
  onTap: selectPart,
});

function onPointerDown(event: PointerEvent, id: string) {
  if (!finished.value) start(event, id);
}

// Chạm bằng ngón tay / chuột đã do useDrag (onTap) xử lý; `click` của linh kiện chỉ còn cho bàn phím (detail = 0).
function onPartClick(event: MouseEvent, id: string) {
  if (event.detail === 0) selectPart(id);
}

function hint() {
  if (finished.value || game.value.done || !useHint()) return;
  usedHint.value = true;
  selected.value = null;
  const slot = game.value.hint();
  sync();
  fb.show(`slot-${slot}`, 'right');
  if (game.value.done) finish();
}

function finish(lead: SpeechSegment[] = []) {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'assemble',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
    hinted: [...g.hinted],
  });
  void speaker.say([...lead, viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  selected.value = null;
  usedHint.value = false;
  finished.value = false;
  sync();
  // Chờ màn kết quả gỡ xong rồi mới đọc.
  await nextTick();
  void speaker.say(intro());
}

onMounted(() => {
  // Hình máy không có (file còn draft, mã sai) hoặc không có ô nào lắp được: về lại, không ghi sao.
  if (!board || game.value.total === 0) return emit('exit');
  void speaker.say(intro());
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="assemble" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Phòng Lắp Máy"
      :progress="{ value: view.placed.length, max: game.total }"
      :replay="board && !finished ? 'assemble-replay' : undefined"
      @exit="$emit('exit')"
      @replay="speaker.say(intro())"
    >
      <template v-if="board && !finished" #hint>
        <HintButton data-testid="assemble-hint" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn lắp xong ${game.total} linh kiện, sai ${view.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <div v-else-if="board" class="board">
      <p class="title">
        <span class="title-emoji" aria-hidden="true"><EmojiIcon :char="board.emoji" /></span>{{ board.titleVi }}
      </p>

      <div class="machine" aria-label="Hình máy">
        <button
          v-for="(slot, i) in game.slots"
          :key="slot.item.id"
          type="button"
          class="slot"
          :class="[{ filled: filled(i), preset: slot.preset }, fb.classOf(`slot-${i}`)]"
          :style="{ left: `${slot.x}%`, top: `${slot.y}%` }"
          :data-drop="`slot-${i}`"
          :data-testid="`assemble-slot-${i}`"
          :aria-label="filled(i) ? `${slot.item.term}, ${slot.item.meaningVi}` : `Chỗ trống: ${slot.item.meaningVi}`"
          @click="tapSlot(i)"
        >
          <template v-if="filled(i)">
            <span class="emoji" aria-hidden="true"><EmojiIcon :char="slot.item.emoji" /></span>
            <span class="term" :lang="deck.termLang">{{ slot.item.term }}</span>
          </template>
          <span v-else-if="meaningClue" class="clue">{{ slot.item.meaningVi }}</span>
          <span v-else class="emoji ghost" aria-hidden="true"><EmojiIcon :char="slot.item.emoji" /></span>
          <FeedbackMark :kind="fb.of(`slot-${i}`)" />
        </button>
      </div>

      <div class="tray" aria-label="Khay linh kiện">
        <button
          v-for="item in trayItems"
          :key="item.id"
          type="button"
          class="part"
          :class="[{ selected: selected === item.id, wrong: fb.of(item.id) === 'wrong' }, fb.classOf(item.id)]"
          :aria-pressed="selected === item.id"
          :data-testid="`assemble-part-${item.id}`"
          @pointerdown="onPointerDown($event, item.id)"
          @click="onPartClick($event, item.id)"
        >
          <span v-if="config.partEmoji" class="emoji" aria-hidden="true"><EmojiIcon :char="item.emoji" /></span>
          <span class="term" :lang="deck.termLang">{{ item.term }}</span>
          <FeedbackMark :kind="fb.of(item.id)" />
        </button>
      </div>
    </div>

    <div
      v-if="dragging"
      class="part floating"
      aria-hidden="true"
      :style="{ left: `${dragging.x}px`, top: `${dragging.y}px` }"
    >
      <span class="term" :lang="deck.termLang">{{ game.tray.find((i) => i.id === dragging!.payload)?.term }}</span>
    </div>
  </div>
</template>

<style scoped>
.assemble {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  gap: 16px;
}
.title {
  margin: 0;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 1.3rem;
}
.title-emoji {
  font-size: 2rem;
}
.machine {
  position: relative;
  aspect-ratio: 4 / 3;
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  border-radius: 22px;
  background: var(--sea-50);
  border: 3px solid var(--sea-200);
}
/* Cỡ ô bằng ASSEMBLY_SLOT (18% × 22% khung) để ô không chồng nhau (validateAssembly kiểm). */
.slot {
  position: absolute;
  width: 18%;
  height: 22%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 4px;
  border-radius: 14px;
  border: 2px dashed var(--sea);
  background: var(--paper);
  font: inherit;
  cursor: pointer;
  overflow: hidden;
}
.slot.filled {
  border-style: solid;
  border-color: var(--success);
  background: var(--leaf-soft);
}
.slot.preset {
  border-color: var(--edge);
  background: var(--paper);
}
.emoji {
  font-size: clamp(1.4rem, 5vw, 2.2rem);
  line-height: 1;
}
.ghost {
  opacity: 0.3;
}
.clue {
  font-size: clamp(0.75rem, 2.4vw, 1rem);
  color: var(--ink-soft);
  line-height: 1.2;
}
.term {
  font-weight: 700;
  font-size: clamp(0.75rem, 2.4vw, 1rem);
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.tray {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  min-height: 80px;
}
.part {
  position: relative;
  min-width: 88px;
  min-height: 64px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 12px;
  border-radius: 14px;
  border: 2px solid var(--edge);
  background: var(--paper);
  box-shadow: 0 4px 0 var(--edge);
  font: inherit;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.little .part {
  min-width: 104px;
  min-height: 88px;
}
.part .term {
  font-size: 1.1rem;
}
.part.selected {
  border-color: var(--sea);
  background: var(--sea-50);
  box-shadow: 0 4px 0 var(--sea);
}
.part.wrong {
  border-color: var(--berry);
}
.part.floating {
  position: fixed;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 10;
  opacity: 0.9;
}
</style>

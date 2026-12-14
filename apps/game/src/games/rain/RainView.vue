<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import {
  isLittle,
  levelItems,
  phrases,
  primaryAnswer,
  romajiPreview,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import VirtualKeyboard from '../../components/VirtualKeyboard.vue';
import QwertyKeyboard from '../../components/QwertyKeyboard.vue';
import RewardOffer from '../../components/RewardOffer.vue';
import { adActivity, pushAdScreen } from '../../ads/activity';
import { adService } from '../../ads/adService';
import { newId } from '../../progress/repo';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { activeDoc } from '../../progress/store';
import { gamePaused } from '../pause';
import { RAIN_CONFIG } from '../ageConfig';
import { littleKeyboard } from '../keyboardMode';
import { useHint } from '../hints';
import { levelIdOf, type LevelResult } from '../result';
import type { RainWaveOptions } from '../wave';
import { RainGame, type Drop, type RainEvent } from './RainGame';
import { promptLabel, type PromptMode } from './labels';
import { blocksWhileComposing } from './composition';
import { canvasFontsReady, canvasSample } from '../../theme/fonts';

// `level`: màn đang chơi; không có (hoặc màn không có từ) thì dùng toàn bộ từ của đảo.
// `wave`: đợt Mưa Chữ của màn trùm: hạt luôn hiện từ gốc, trận ngắn hơn, hết chậu hoa thì phát `lose` (không mời hồi chậu).
const props = defineProps<{ deck: Deck; level?: Level; wave?: RainWaveOptions }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult]; lose: [] }>();

/** Đèn Pin làm mưa rơi chậm 5 giây (chốt 2026-11-18). */
const SLOW_SECONDS = 5;

// `revive`: hết chậu hoa, đang mời hồi 1 chậu bằng quảng cáo có thưởng (spec mvp-ads, mỗi trận 1 lần).
type Phase = 'setup' | 'playing' | 'revive' | 'over';
const phase = ref<Phase>('setup');
const mode = ref<PromptMode>(props.wave || !isLittle(settings.ageGroup) ? 'term' : 'meaning');
const typed = ref('');
const flash = ref<'ok' | 'bad' | null>(null);
const composing = ref(false);
const playArea = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const usedHint = ref(false);
// Nhóm Mầm gõ bằng bàn phím ảo chữ to, không bật bàn phím của máy [CC-19].
const virtualKeyboard = computed(() => isLittle(settings.ageGroup));
// Mầm đã xong chặng QWERTY của Luyện gõ: QWERTY đủ phím, không sáng phím cần gõ (P2-Q9 (b)); tiếng Nhật gõ romaji vào ô.
const keyboard = computed(() => littleKeyboard(activeDoc.value, settings));

const game = shallowRef<RainGame | null>(null);
// Bản sao phản ứng để vẽ HUD và danh sách đọc màn hình.
const hud = ref({ score: 0, lives: 0, timeLeft: 0, drops: [] as Drop[], slowed: false });

let stopScene: (() => void) | null = null;
let sceneApi: { burst(id: number, kind: 'hit' | 'miss'): void } | null = null;
let hudTimer: number | undefined;
let unmounted = false;
/** Mã trận cho luật "hồi chậu hoa mỗi trận 1 lần". */
let matchId = '';
/** Trận đã dừng (mời hồi chậu hoa / tổng kết): quảng cáo coi như không còn đang chơi. */
let popStopped: (() => void) | null = null;

// Đang gõ từ thì không bao giờ hiện quảng cáo (spec mvp-ads, quyết định 5).
watch(phase, (p) => (adActivity.typing = p === 'playing'), { immediate: true });

/** Từ bị lỡ, mỗi từ một lần (một từ có thể rơi nhiều lần trong một trận). */
const missedOnce = computed(() => [...new Map((game.value?.missed ?? []).map((i) => [i.id, i])).values()]);
const placeholder = computed(() =>
  phase.value === 'playing'
    ? 'Gõ từ trên hạt mưa…'
    : phase.value === 'setup'
      ? 'Gõ ở đây khi mưa bắt đầu'
      : 'Bấm Chơi lại để chơi tiếp',
);
const preview = computed(() => (props.deck.subject === 'ja' ? romajiPreview(typed.value) : ''));
/**
 * Phím của bàn phím ảo: hợp các chữ trong đáp án của MỌI hạt đang rơi, vì `RainGame.submit` so chữ gõ với
 * từng hạt (ưu tiên hạt thấp nhất) chứ không chỉ một hạt. Nhóm Mầm chỉ có 1 hạt một lúc nên thực tế là các chữ
 * của đúng từ đó. Xếp và bỏ trùng để chuỗi chỉ đổi khi tập chữ đổi, bàn phím không xáo lại vô cớ.
 */
const keyboardAnswer = computed(() =>
  [...new Set(hud.value.drops.flatMap((d) => [...primaryAnswer(d.item)]))].sort().join(''),
);
const fontScale = computed(() => (isLittle(settings.ageGroup) ? 1.3 : 1));
const result = computed(() => {
  const g = game.value;
  if (!g) return { stars: 0, message: '' };
  return {
    stars: g.stars(usedHint.value),
    message: `Bạn phá được ${g.hits.length} hạt mưa, lỡ ${g.missed.length} hạt.`,
  };
});

function refreshHud() {
  const g = game.value;
  if (!g) return;
  hud.value = {
    score: g.score,
    lives: g.lives,
    timeLeft: Math.ceil(g.timeLeft),
    drops: [...g.drops],
    slowed: g.slowed,
  };
}

/**
 * Chế độ "Chỉ nghe": hạt mưa nào cũng là 🔊, nên mỗi lần đọc gì (khen, nhắc) đều đọc nối lại
 * các từ đang rơi (hạt thấp nhất trước). Không thì câu mới cắt mất câu đọc từ và người chơi không biết gõ gì.
 */
function withPrompts(segments: SpeechSegment[]): SpeechSegment[] {
  if (mode.value !== 'audio' || !game.value) return segments;
  const falling = [...game.value.drops].sort((a, b) => b.y - a.y);
  return [...segments, ...falling.map((d) => termSegment(props.deck, d.item))];
}

/** Lời khen chờ đọc ở khung hình kế tiếp, để gộp với hạt mưa mới sinh ra ngay sau đó. */
let pendingFeedback: SpeechSegment[] = [];

/**
 * Gọi mỗi khung hình. Mọi câu cần đọc trong một khung (khen, nhắc hạt rơi, hạt mới ở chế độ nghe) gộp thành
 * một lượt đọc, dựng từ các hạt đang rơi SAU khi xử lý hết sự kiện. Đọc riêng từng câu thì câu sau cắt câu trước.
 */
function handleEvents(events: RainEvent[]) {
  const feedback = pendingFeedback;
  pendingFeedback = [];
  let speak = feedback.length > 0;
  for (const e of events) {
    if (e.type === 'over') {
      void onOver(e.reason);
      return;
    }
    if (e.type === 'miss') {
      // Bàn phím ảo đổi theo hạt mới: bỏ chữ đã gõ dở cho hạt vừa rơi.
      if (virtualKeyboard.value) typed.value = '';
      feedback.push(viSegment(phrases.missed));
      speak = true;
    }
    if (e.type === 'spawn' && mode.value === 'audio') speak = true;
  }
  if (speak) void speaker.say(withPrompts(feedback));
  if (events.length > 0) refreshHud();
}

async function start() {
  // Gọi focus ngay trong lần chạm (trước mọi await): iOS chỉ bật bàn phím khi focus nằm trong cử chỉ người dùng.
  input.value?.focus();
  speaker.stop();
  resumePlaying();
  typed.value = '';
  usedHint.value = false;
  matchId = newId();
  const items = props.level ? levelItems(props.deck.subject, props.level) : [];
  const pool = items.length > 0 ? items : props.deck.items;
  const config = RAIN_CONFIG[settings.ageGroup];
  const sized = props.wave ? { ...config, duration: props.wave.seconds } : config;
  game.value = new RainGame(props.deck.subject, pool, sized);
  refreshHud();
  await runScene();
}

function resumePlaying() {
  popStopped?.();
  popStopped = null;
  phase.value = 'playing';
}

/** Dựng cảnh Phaser cho trận đang có (lần đầu, hoặc chơi tiếp sau khi hồi chậu hoa). */
async function runScene() {
  await nextTick();
  // Phông của canvas phải có trước khi vẽ chữ (canvas không vẽ lại khi phông tới muộn).
  const [{ startRainScene }] = await Promise.all([import('./RainScene'), canvasFontsReady(canvasSample(props.deck))]);
  const g = game.value;
  // Người chơi có thể đã thoát trong lúc cảnh Phaser đang tải.
  if (unmounted || phase.value !== 'playing' || !playArea.value) return;
  const handle = startRainScene(playArea.value, {
    game: g!,
    // Lớp nghỉ / cổng phụ huynh, "Thoát ván này?", "Chơi tiếp" phủ lên trò: hạt mưa đứng yên cho tới khi chơi tiếp.
    paused: () => gamePaused.value,
    fontScale: fontScale.value,
    label: (drop) => promptLabel(drop.item, mode.value),
    onEvents: handleEvents,
    onDropTap: (drop) => void speaker.say([termSegment(props.deck, drop.item)]),
  });
  sceneApi = handle.scene;
  stopScene = handle.destroy;
  hudTimer = window.setInterval(refreshHud, 250);
  input.value?.focus();
}

function stopPlaying() {
  stopScene?.();
  stopScene = null;
  window.clearInterval(hudTimer);
  // Đặt ngay (không chờ `watch(phase)`): lời mời hồi chậu hoa hỏi bộ luật trong cùng lượt
  adActivity.typing = false;
  popStopped ??= pushAdScreen('result');
}

/** Trận kết thúc: hết chậu hoa thì mời hồi 1 chậu (nếu được mời), không thì tổng kết. Hết giờ thì không mời. */
async function onOver(reason: 'time' | 'lives') {
  stopPlaying();
  if (props.wave && reason === 'lives') {
    phase.value = 'over';
    emit('lose');
    return;
  }
  if (reason === 'lives' && game.value!.canRevive && adService.rewardOffer('revive', 'result', matchId) !== 'none') {
    phase.value = 'revive';
    return;
  }
  await finish();
}

/** Xem xong quảng cáo (hoặc người đã mua nhận ngay): thêm 1 chậu hoa, chơi tiếp từ chỗ dừng. */
async function onRevived() {
  // Người chơi đã rời màn trong lúc xem quảng cáo: không chơi tiếp, không đọc
  if (unmounted) return;
  game.value!.revive();
  refreshHud();
  resumePlaying();
  void speaker.say([viSegment(phrases.adRewardRevive)]);
  await runScene();
}

async function finish() {
  stopPlaying();
  phase.value = 'over';
  emitResult();
  // Màn trùm: `BossView` đọc lời của trận
  if (props.wave) return;
  const recap = missedOnce.value.flatMap((item) => [termSegment(props.deck, item), translationSegment(item.meaningVi)]);
  await speaker.say([viSegment(phrases.rainOver), ...recap]);
}

function emitResult() {
  const g = game.value!;
  const res: LevelResult = {
    ...levelIdOf(props.level),
    game: 'rain',
    stars: result.value.stars,
    firstTry: g.firstTry,
    wrong: g.wrong,
    usedHint: usedHint.value,
  };
  emit('finish', res);
}

function hint() {
  if (phase.value !== 'playing' || !useHint()) return;
  usedHint.value = true;
  game.value!.slowDown(SLOW_SECONDS);
  refreshHud();
}

function press(key: string) {
  typed.value += key;
  check();
}

function backspace() {
  typed.value = [...typed.value].slice(0, -1).join('');
}

/** Đang xoá ô sau khi trúng giữa lúc bộ gõ soạn chữ: chữ bộ gõ trả lại lúc kết thúc phiên soạn không được chấm lần nữa. */
let clearing = false;

/**
 * Trúng khi bộ gõ đang soạn chữ (Gboard với chữ Latin): gán `typed = ''` ngay thì bộ gõ chèn lại chữ cũ (Yêu cầu 4.4). Rời
 * ô để kết thúc phiên soạn, xoá ô và focus lại ở khung hình kế tiếp (focus lại giữ bàn phím trên điện thoại).
 */
function clearAfterComposition() {
  const el = input.value;
  clearing = true;
  composing.value = false;
  el?.blur();
  typed.value = '';
  requestAnimationFrame(() => {
    typed.value = '';
    // v-model bỏ qua cập nhật ô khi Vue còn tưởng đang soạn chữ (bộ gõ chưa báo compositionend): xoá thẳng giá trị ô
    if (el) el.value = '';
    clearing = false;
    if (phase.value === 'playing') el?.focus();
  });
}

function check() {
  const g = game.value;
  if (!g || clearing || typed.value.trim() === '') return;
  if (composing.value && blocksWhileComposing(props.deck.termLang)) return;
  const hit = g.submit(typed.value);
  if (!hit) return;
  sceneApi?.burst(hit.id, 'hit');
  if (composing.value) clearAfterComposition();
  else typed.value = '';
  flash.value = 'ok';
  setTimeout(() => (flash.value = null), 300);
  // Đọc ở khung hình kế tiếp (handleEvents), cùng lượt với hạt mới sinh ra vào chỗ trống vừa có.
  pendingFeedback = [termSegment(props.deck, hit.item), translationSegment(hit.item.meaningVi)];
  refreshHud();
}

function onEnter() {
  check();
  if (typed.value !== '') {
    flash.value = 'bad';
    setTimeout(() => (flash.value = null), 400);
  }
}

/**
 * v-model của Vue không cập nhật `typed` khi bộ gõ đang soạn chữ; Gboard soạn cả chữ Latin, nên đọc thẳng giá trị ô gõ để
 * chấm được ngay (Yêu cầu 4.3).
 */
function onInput(event: Event) {
  typed.value = (event.target as HTMLInputElement).value;
  check();
}

function onCompositionEnd() {
  composing.value = false;
  check();
}

onMounted(() => void speaker.say([viSegment(phrases.rainIntro)]));
onBeforeUnmount(() => {
  unmounted = true;
  stopScene?.();
  window.clearInterval(hudTimer);
  popStopped?.();
  adActivity.typing = false;
  speaker.stop();
});
</script>

<template>
  <div class="rain">
    <GameHud title="Mưa Chữ" @exit="$emit('exit')">
      <template v-if="phase === 'playing'" #stats>
        <span class="rain-hud" data-testid="rain-hud">
          <span aria-label="Điểm"
            >⭐ <b data-testid="rain-score">{{ hud.score }}</b></span
          >
          <span aria-label="Chậu hoa còn lại">🌼 {{ hud.lives }}</span>
          <span v-if="!isLittle(settings.ageGroup)" aria-label="Thời gian còn lại">⏱ {{ hud.timeLeft }}s</span>
        </span>
      </template>
      <template v-if="phase === 'playing'" #hint>
        <!-- Đang rơi chậm thì tắt nút: bấm thêm chỉ tốn Đèn Pin vì không cộng dồn. -->
        <HintButton data-testid="rain-hint" :disabled="hud.slowed" @use="hint" />
      </template>
    </GameHud>

    <section v-if="phase === 'setup'" class="setup">
      <p v-if="!wave">Hạt mưa sẽ hiện:</p>
      <div v-if="!wave" class="modes" role="radiogroup" aria-label="Chế độ">
        <label :class="{ on: mode === 'term' }"
          ><input v-model="mode" type="radio" name="rain-mode" value="term" /> Từ gốc</label
        >
        <label :class="{ on: mode === 'meaning' }"
          ><input v-model="mode" type="radio" name="rain-mode" value="meaning" /> Nghĩa tiếng Việt</label
        >
        <label :class="{ on: mode === 'audio' }"
          ><input v-model="mode" type="radio" name="rain-mode" value="audio" /> Chỉ nghe 🔊</label
        >
      </div>
      <p v-if="deck.subject === 'ja'" class="ime-tip">
        Gõ bằng bàn phím tiếng Nhật hoặc gõ romaji (ví dụ <code>neko</code> → ねこ).
      </p>
      <button type="button" class="primary big" data-testid="rain-start" @click="start">Bắt đầu</button>
    </section>

    <template v-else-if="phase === 'playing'">
      <div ref="playArea" class="sky" data-testid="rain-sky"></div>
      <ul class="sr-only" aria-live="polite" data-testid="rain-drops">
        <li v-for="d in hud.drops" :key="d.id" :data-item-id="d.item.id">{{ promptLabel(d.item, mode).main }}</li>
      </ul>
    </template>

    <RewardOffer
      v-else-if="phase === 'revive'"
      kind="revive"
      screen="result"
      :match-id="matchId"
      @granted="onRevived"
      @declined="finish"
    />

    <ResultPanel v-else :stars="result.stars" :message="result.message" @again="start" @exit="$emit('exit')">
      <ul v-if="missedOnce.length" class="missed">
        <li v-for="item in missedOnce" :key="item.id">
          <button type="button" @click="speaker.say([termSegment(deck, item), translationSegment(item.meaningVi)])">
            🔊 <b :lang="deck.termLang">{{ item.term }}</b> — {{ item.meaningVi }}
          </button>
        </li>
      </ul>
    </ResultPanel>

    <!-- Ô gõ luôn có sẵn ở mọi bước, để nút Bắt đầu / Chơi lại focus được ngay (iOS). -->
    <form class="typing" :class="flash" @submit.prevent="onEnter">
      <label class="sr-only" for="rain-input">Gõ từ</label>
      <input
        id="rain-input"
        ref="input"
        v-model="typed"
        data-testid="rain-input"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="done"
        :lang="deck.termLang"
        :readonly="virtualKeyboard"
        :inputmode="virtualKeyboard ? 'none' : undefined"
        :placeholder="placeholder"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
      />
      <span v-if="preview && preview !== typed" class="preview" lang="ja" aria-hidden="true">{{ preview }}</span>
      <button type="submit" class="primary">OK</button>
    </form>

    <template v-if="virtualKeyboard && phase === 'playing'">
      <QwertyKeyboard v-if="keyboard === 'qwerty'" backspace @press="press" @backspace="backspace" />
      <VirtualKeyboard v-else :answer="keyboardAnswer" :lang="deck.termLang" @press="press" @backspace="backspace" />
    </template>
  </div>
</template>

<style scoped>
.rain {
  display: flex;
  flex-direction: column;
  /* Trừ vùng an toàn mà body đã chừa (style.css), để ô gõ / giỏ không bị thanh điều hướng che */
  height: calc(100dvh - var(--safe-top) - var(--safe-bottom));
  padding: 12px 16px;
  gap: 10px;
  max-width: 980px;
  margin: 0 auto;
}
/* Không đặt tên `.hud`: thẻ gốc GameHud (`<header class="hud">`) nhận thuộc tính scoped của màn này (ít nhất ở chế độ dev)
 * nên sẽ trúng luôn. */
.rain-hud {
  display: flex;
  gap: 14px;
  align-items: center;
  font-size: 1.1rem;
  white-space: nowrap;
}
.setup {
  display: grid;
  gap: 14px;
  justify-items: center;
  text-align: center;
  padding: 24px 0;
}
.modes {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
}
.modes label {
  border: 2px solid var(--sea-200);
  border-radius: 999px;
  padding: 10px 16px;
  cursor: pointer;
  background: var(--paper);
}
.modes label.on {
  border-color: var(--sea);
  background: var(--sea-50);
}
.modes input {
  accent-color: var(--sea);
}
.ime-tip {
  color: var(--ink-soft);
}
.sky {
  flex: 1;
  min-height: 220px;
  border-radius: 24px;
  /* Dải cỏ ở đáy vẽ bằng gradient để ăn theo góc bo. */
  background: linear-gradient(
    var(--sky-200),
    var(--sky-50) 70%,
    var(--meadow) calc(100% - 12px),
    var(--leaf) calc(100% - 12px)
  );
  overflow: hidden;
}
.typing {
  display: flex;
  gap: 10px;
  align-items: center;
  position: relative;
}
.typing input {
  flex: 1;
  font: inherit;
  font-size: 1.3rem;
  padding: 12px 16px;
  border-radius: 16px;
  border: 3px solid var(--sea-200);
  min-width: 0;
}
.typing input:focus {
  outline: none;
  border-color: var(--sea);
}
.typing.ok input {
  border-color: var(--leaf);
}
.typing.bad input {
  border-color: var(--error-text);
  animation: shake 0.35s;
}
.preview {
  position: absolute;
  right: 88px;
  color: var(--ink-soft);
  font-size: 1.2rem;
  pointer-events: none;
}
.missed {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 6px;
}
.missed button {
  font: inherit;
  width: 100%;
  text-align: left;
  border: 1px solid var(--sea-200);
  background: var(--surface);
  border-radius: 12px;
  padding: 8px 12px;
  cursor: pointer;
}
@keyframes shake {
  0%,
  100% {
    transform: translateX(0);
  }
  30% {
    transform: translateX(-5px);
  }
  70% {
    transform: translateX(5px);
  }
}
</style>

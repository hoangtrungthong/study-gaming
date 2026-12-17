<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { phrases, regionsOfSubject, viSegment, type Deck, type Level } from '@study/content';
import GameHud from '../../components/GameHud.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import TomoBubble from '../../components/TomoBubble.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { BOSS_CONFIG } from '../ageConfig';
import { hintLimit } from '../hints';
import { gameInfo } from '../registry';
import { levelIdOf, type LevelResult } from '../result';
import type { RainWaveOptions, WaveOptions } from '../wave';
import { BOSS_HINTS, BossGame, bossPlan } from './BossGame';

// Màn trùm (phase-2 design §5.2): gắn lần lượt màn của các trò trong vùng (bản thu nhỏ, prop `wave`), cuối cùng Mưa Chữ.
// `level` là màn 7 `<vùng>-l7` (không có nội dung riêng): nội dung lấy từ các màn của vùng lúc chạy.
const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/**
 * `intro`: Bóng Quên xuất hiện, nút Bắt đầu; `wave`: đang chơi một đợt; `between`: xong một đợt, chờ bé bấm Tiếp (lời của
 * trận không bị trò sau cắt); `lose`: hết chậu hoa ở đợt mưa; `won`: bảng kết quả; `empty`: không có đợt nào (Hạt, vùng lạ).
 */
type Phase = 'intro' | 'wave' | 'between' | 'lose' | 'won' | 'empty';

/** Vùng của màn trùm: mã màn `<vùng>-l<số>`. */
const region = computed(() => {
  const id = props.level.id.replace(/-l\d+$/, '');
  return regionsOfSubject(props.deck.subject).find((r) => r.id === id);
});

const config = computed(() => BOSS_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
const phase = ref<Phase>(game.value.waves.length > 0 ? 'intro' : 'empty');
const index = ref(0);
/** Tăng mỗi lần chơi lại đợt mưa để màn Mưa Chữ gắn lại từ đầu. */
const attempt = ref(0);
const panel = ref<HTMLElement | null>(null);

function newGame(): BossGame {
  const r = region.value;
  return new BossGame(r ? bossPlan(r, props.level, BOSS_CONFIG[settings.ageGroup]) : []);
}

const wave = computed(() => game.value.waves[index.value]);
const waveView = computed(() => (wave.value ? gameInfo(wave.value.level.game).view : undefined));
const isRain = computed(() => wave.value?.level.game === 'rain');
/** Prop `wave` cho màn của đợt: Bóng Quên che hình ở mọi đợt (B-2); Mưa Chữ theo giây. */
const waveProps = computed<WaveOptions | RainWaveOptions>(() =>
  isRain.value ? { seconds: config.value.rainSeconds } : { rounds: config.value.rounds, noPictures: true },
);
const count = computed(() => game.value.waves.length);
const progress = computed(() => ({ value: index.value, max: count.value, text: `Đợt ${index.value}/${count.value}` }));

/** Lời Tomo / Bóng Quên ở bảng giữa các đợt: đợt sau là mưa thì báo mưa. */
const betweenLine = computed(() => (isRain.value ? phrases.bossRain : phrases.bossWaveDone));
/** Lời ở bảng kết quả (đọc lúc hiện bảng: `BossGame` không phản ứng nên không dùng `computed`). */
const message = () => `Bạn đuổi được Bóng Quên qua ${count.value} đợt, sai ${game.value.mistakes} lần.`;

async function say(text: string) {
  // Chờ màn của đợt vừa xong gỡ hẳn (nó gọi speaker.stop() khi gỡ) rồi mới đọc
  await nextTick();
  panel.value?.focus();
  void speaker.say([viSegment(text)]);
}

function begin() {
  phase.value = 'wave';
}

function onWaveFinish(result: LevelResult) {
  game.value.finishWave(result);
  index.value = game.value.index;
  if (!game.value.done) {
    phase.value = 'between';
    void say(betweenLine.value);
    return;
  }
  phase.value = 'won';
  emit('finish', { ...game.value.result(), ...levelIdOf(props.level) });
  void say(phrases.bossWin);
}

/** Thua (hết chậu hoa ở đợt mưa): không ghi kết quả, chơi lại ngay đợt đó, không mất gì (design §5.2). */
function onLose() {
  phase.value = 'lose';
  void say(phrases.bossLose);
}

function retry() {
  attempt.value++;
  phase.value = 'wave';
}

/** "Chơi lại" ở bảng kết quả: trận mới, kế hoạch mới, lại đủ 3 Đèn Pin của trận. */
function again() {
  game.value = newGame();
  index.value = 0;
  attempt.value++;
  hintLimit.value = BOSS_HINTS;
  phase.value = 'intro';
  void say(phrases.bossIntro);
}

onMounted(() => {
  hintLimit.value = BOSS_HINTS;
  void speaker.say([viSegment(phase.value === 'empty' ? phrases.bossEmpty : phrases.bossIntro)]);
});
onBeforeUnmount(() => {
  hintLimit.value = null;
  speaker.stop();
});
</script>

<template>
  <div class="boss">
    <template v-if="phase === 'wave' && wave">
      <p class="strip" data-testid="boss-strip">
        <span class="cloud" aria-hidden="true">☁️</span>
        <span>Màn Trùm · Đợt {{ index + 1 }}/{{ count }}</span>
      </p>
      <component
        :is="waveView"
        :key="`${index}-${attempt}`"
        :deck="deck"
        :level="wave.level"
        :wave="waveProps"
        @finish="onWaveFinish"
        @lose="onLose"
        @exit="emit('exit')"
      />
    </template>

    <template v-else>
      <GameHud title="Màn Trùm" :progress="count > 0 ? progress : undefined" @exit="emit('exit')" />

      <ResultPanel
        v-if="phase === 'won'"
        :stars="game.stars"
        :message="message()"
        @again="again"
        @exit="emit('exit')"
      />

      <section
        v-else
        ref="panel"
        class="panel"
        tabindex="-1"
        aria-live="polite"
        :aria-label="phase === 'lose' ? 'Thua đợt mưa' : 'Bóng Quên'"
        data-testid="boss-panel"
      >
        <span class="cloud big" :class="{ small: phase === 'between' }" aria-hidden="true">☁️</span>

        <template v-if="phase === 'intro'">
          <TomoBubble :text="phrases.bossIntro" />
          <ol class="plan" aria-label="Các đợt">
            <li v-for="(w, i) in game.waves" :key="w.level.id">
              <span aria-hidden="true">{{ gameInfo(w.level.game).icon }}</span>
              Đợt {{ i + 1 }}: {{ gameInfo(w.level.game).nameVi }}
            </li>
          </ol>
          <p class="note">🔦 Trận này dùng được tối đa {{ BOSS_HINTS }} Đèn Pin.</p>
          <UiButton variant="primary" big data-testid="boss-start" @click="begin">Bắt đầu</UiButton>
        </template>

        <template v-else-if="phase === 'between'">
          <TomoBubble :text="betweenLine" />
          <UiButton variant="primary" big data-testid="boss-next" @click="begin">Đợt tiếp →</UiButton>
        </template>

        <template v-else-if="phase === 'lose'">
          <TomoBubble :text="phrases.bossLose" />
          <div class="actions">
            <UiButton variant="primary" big data-testid="boss-retry" @click="retry">Chơi lại</UiButton>
            <UiButton variant="ghost" data-testid="boss-exit" @click="emit('exit')">Về đảo</UiButton>
          </div>
        </template>

        <template v-else>
          <TomoBubble :text="phrases.bossEmpty" />
          <UiButton variant="ghost" data-testid="boss-exit" @click="emit('exit')">Về đảo</UiButton>
        </template>
      </section>
    </template>
  </div>
</template>

<style scoped>
.boss {
  display: grid;
  gap: var(--space-3);
}
.strip {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  background: var(--gray-100);
  color: var(--ink);
  font-weight: 700;
}
.panel {
  display: grid;
  justify-items: center;
  gap: var(--space-4);
  max-width: 640px;
  margin: 0 auto;
  padding: var(--space-5) var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--e1) var(--edge);
}
.panel:focus {
  outline: none;
}
.panel:focus-visible {
  outline: 3px solid var(--sea-200);
  outline-offset: 2px;
}
.cloud.big {
  font-size: 4.5rem;
  line-height: 1;
  animation: drift 3s ease-in-out infinite alternate;
}
.cloud.small {
  font-size: 3rem;
}
@keyframes drift {
  from {
    transform: translateX(-6px);
  }
  to {
    transform: translateX(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .cloud.big {
    animation: none;
  }
}
.plan {
  margin: 0;
  padding-left: var(--space-5);
  display: grid;
  gap: var(--space-1);
  font-size: var(--text-lg);
}
.note {
  margin: 0;
  color: var(--ink-soft);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
}
</style>

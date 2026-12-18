<script setup lang="ts">
import { computed } from 'vue';
import {
  DAILY_GOALS,
  DEFAULT_DAILY_GOAL,
  REPORT_WEEK_DAYS,
  TYPING_LESSONS,
  addDays,
  dayKey,
  dayXp,
  deckOf,
  decks,
  isLittle,
  isSubject,
  islandOfLevel,
  parentReport,
  phrases,
  subjects,
  termSegment,
  type DailyGoal,
  type LearnItem,
  type Subject,
} from '@study/content';
import { speaker } from '../audio';
import { avatarOf } from '../components/avatars';
import UiCard from '../components/UiCard.vue';
import PacksCard from '../packs/PacksCard.vue';
import { entitlement } from '../billing/entitlement';
import { now } from '../progress/clock';
import { missionTaskOpens } from '../progress/map';
import { EXTRA_MINUTES, PLAY_LIMIT_MINUTES, playMinutesToday } from '../progress/playTime';
import { activeDoc, progress } from '../progress/store';
import { PLAY_EXTRA_CHOICES, PLAY_LIMIT_CHOICES, settings, type PlayExtra } from '../settings';

// Góc phụ huynh (phase-2 P2-Q29, design §8): màn của người lớn, mở từ lớp sau cổng của Cài đặt (UI-8), không quảng cáo.
// Bốn thẻ: Báo cáo (số liệu trong gói, chỉ trên máy, P2-Q30), Thời gian chơi (P2-Q31), Hồ sơ (P2-Q33; tài khoản chờ Q-5),
// Bỏ quảng cáo (mở màn mua có sẵn). Mọi số liệu là của hồ sơ đang chơi.
const emit = defineEmits<{ back: []; buy: []; account: [] }>();

const today = computed(() => dayKey(now()));
const report = computed(() => (activeDoc.value ? parentReport(activeDoc.value, today.value) : null));
const profile = computed(() => progress.profiles.find((p) => p.id === progress.activeProfileId) ?? null);
const little = computed(() => isLittle(settings.ageGroup));

/** Cột phút chơi 7 ngày: nhãn ngày / tháng, chiều cao theo ngày chơi nhiều nhất. */
const week = computed(() => {
  const minutes = report.value!.minutes7;
  const max = Math.max(1, ...minutes);
  return minutes.map((value, i) => {
    const day = addDays(today.value, i - REPORT_WEEK_DAYS + 1);
    return { day, label: `${day.slice(8)}/${day.slice(5, 7)}`, value, height: Math.round((value / max) * 100) };
  });
});

/** Từ hay sai (tối đa 10) kèm hình, nghĩa và nút nghe; từ không còn trong nội dung thì bỏ. */
const hardest = computed(() =>
  report.value!.srs.hardest.flatMap((id) => {
    const subject = islandOfLevel(id);
    if (!isSubject(subject)) return [];
    const item = deckOf(subject).items.find((i) => i.id === id);
    return item ? [{ subject, item }] : [];
  }),
);

function listen(subject: Subject, item: LearnItem) {
  void speaker.say([termSegment(deckOf(subject), item)]);
}

// Thời gian chơi (P2-Q31): ô chọn ghi thẳng vào cài đặt của hồ sơ (lưu vào gói, đồng bộ mọi máy). 'default' = bỏ trường
// (mặc định theo nhóm), 'off' = `null` (trẻ nhỏ: không giới hạn; nhóm lớn: tắt nhắc).
const limitChoices = computed(() => PLAY_LIMIT_CHOICES[settings.ageGroup]);
const defaultLimit = computed(() => PLAY_LIMIT_MINUTES[settings.ageGroup]);
const defaultLimitLabel = computed(() =>
  defaultLimit.value === null ? 'Mặc định (không nhắc)' : `Mặc định (${defaultLimit.value} phút)`,
);
const offLabel = computed(() => (little.value ? 'Không giới hạn' : 'Tắt nhắc nghỉ'));

const limitValue = computed({
  get: () =>
    settings.playLimit === undefined || (settings.playLimit === null && defaultLimit.value === null)
      ? 'default'
      : settings.playLimit === null
        ? 'off'
        : `${settings.playLimit}`,
  set: (value: string) => {
    if (value === 'default') delete settings.playLimit;
    else settings.playLimit = value === 'off' ? null : Number(value);
  },
});

// Mục tiêu ngày (engagement EN-Q4) và Đèn Năng Lượng của Cây (EN-Q8): ghi thẳng vào cài đặt của hồ sơ như giới hạn giờ.
const goalValue = computed({
  get: () => (settings.dailyGoal === undefined ? 'default' : `${settings.dailyGoal}`),
  set: (value: string) => {
    if (value === 'default') delete settings.dailyGoal;
    else settings.dailyGoal = Number(value) as DailyGoal;
  },
});
const xpToday = computed(() => (activeDoc.value ? dayXp(activeDoc.value, today.value, missionTaskOpens) : 0));
const energyOn = computed({
  get: () => settings.energyOn !== false,
  set: (on: boolean) => {
    if (on) delete settings.energyOn;
    else settings.energyOn = false;
  },
});

const extraValue = computed({
  get: () => (settings.playExtra === undefined ? 'default' : `${settings.playExtra}`),
  set: (value: string) => {
    if (value === 'default') delete settings.playExtra;
    else settings.playExtra = Number(value) as PlayExtra;
  },
});
</script>

<template>
  <main class="corner" data-testid="parent-corner">
    <header class="bar">
      <button class="back" type="button" data-testid="parent-corner-back" @click="emit('back')">← Cài đặt</button>
      <h2 tabindex="-1">Góc phụ huynh</h2>
      <span></span>
    </header>

    <UiCard data-testid="parent-report">
      <h3>📊 Báo cáo</h3>
      <p class="soft">Chỉ tính trên máy này từ tiến độ của hồ sơ, không gửi đi đâu.</p>
      <p v-if="!report" data-testid="parent-report-empty">Chưa có hồ sơ.</p>
      <template v-else>
        <section aria-labelledby="week-title">
          <h4 id="week-title">Phút chơi 7 ngày</h4>
          <ol class="week" data-testid="parent-week">
            <li v-for="d in week" :key="d.day" :aria-label="`${d.label}: ${d.value} phút`">
              <span class="value" aria-hidden="true">{{ d.value }}</span>
              <span class="bar-fill" :style="{ height: `${d.height}%` }" aria-hidden="true"></span>
              <span class="day" aria-hidden="true">{{ d.label }}</span>
            </li>
          </ol>
        </section>
        <dl class="stats">
          <div>
            <dt>30 ngày qua</dt>
            <dd data-testid="parent-minutes30">{{ report.minutes30 }} phút, {{ report.activeDays }} ngày học</dd>
          </div>
          <div>
            <dt>Chuỗi ngày</dt>
            <dd data-testid="parent-streak">
              {{ report.streak.current }} ngày (kỷ lục {{ report.streak.best }}, vé nghỉ {{ report.streak.tickets }})
            </dd>
          </div>
          <div>
            <dt>Từ vựng</dt>
            <dd data-testid="parent-srs">
              {{ report.srs.learning }} đang học, {{ report.srs.mastered }} đã thuộc,
              {{ report.srs.dueToday + report.srs.overdue }} cần ôn hôm nay
            </dd>
          </div>
          <div>
            <dt>Sao</dt>
            <dd data-testid="parent-stars">
              <span v-for="s in subjects" :key="s" class="island">
                {{ decks[s].titleVi }}: ★ {{ report.starsByIsland[s] }}
              </span>
            </dd>
          </div>
          <div v-if="settings.ageGroup !== 'hat'">
            <dt>Luyện gõ</dt>
            <dd data-testid="parent-typing">
              {{ report.typingDone }} / {{ TYPING_LESSONS.length }} bài
              <template v-if="report.typingBest">
                · kỷ lục {{ report.typingBest.wpm }} từ / phút ({{ Math.round(report.typingBest.accuracy * 100) }}%
                đúng)
              </template>
            </dd>
          </div>
          <div v-if="report.letters">
            <dt>Chữ cái</dt>
            <dd data-testid="parent-letters">{{ report.letters.learned }} chữ đã học</dd>
          </div>
        </dl>
        <p v-if="report.letters?.suggestMam" class="hint" data-testid="parent-suggest-mam">
          🎉 {{ phrases.abcParentDone }}
        </p>
        <section v-if="hardest.length" aria-labelledby="hard-title">
          <h4 id="hard-title">Từ bé hay sai</h4>
          <ul class="hard" data-testid="parent-hardest">
            <li v-for="h in hardest" :key="h.item.id">
              <span class="emoji" aria-hidden="true">{{ h.item.emoji }}</span>
              <b :lang="decks[h.subject].termLang">{{ h.item.term }}</b>
              <span class="soft">{{ h.item.meaningVi }}</span>
              <button
                type="button"
                class="listen"
                :aria-label="`Nghe ${h.item.term}`"
                :data-testid="`parent-listen-${h.item.id}`"
                @click="listen(h.subject, h.item)"
              >
                🔊
              </button>
            </li>
          </ul>
        </section>
      </template>
    </UiCard>

    <PacksCard />

    <UiCard data-testid="parent-time">
      <h3>⏰ Thời gian chơi</h3>
      <p class="soft">
        <template v-if="little">Hết giờ thì bé cần bố mẹ qua cổng để chơi thêm.</template>
        <template v-else>Tới giờ thì Tomo nhắc bé nghỉ, bé vẫn chơi tiếp được.</template>
        Hôm nay bé đã chơi <b data-testid="parent-today">{{ playMinutesToday() }}</b> phút.
      </p>
      <label class="row">
        Mỗi ngày
        <select v-model="limitValue" data-testid="parent-limit">
          <option value="default">{{ defaultLimitLabel }}</option>
          <option v-for="m in limitChoices" :key="m" :value="`${m}`">{{ m }} phút</option>
          <option v-if="defaultLimit !== null" value="off">{{ offLabel }}</option>
        </select>
      </label>
      <label v-if="little" class="row">
        Mở thêm mỗi lần
        <select v-model="extraValue" data-testid="parent-extra">
          <option value="default">Mặc định ({{ EXTRA_MINUTES[settings.ageGroup] }} phút)</option>
          <option v-for="m in PLAY_EXTRA_CHOICES" :key="m" :value="`${m}`">{{ m }} phút</option>
        </select>
      </label>
    </UiCard>

    <UiCard data-testid="parent-goal">
      <h3>🎯 Mục tiêu ngày</h3>
      <p class="soft">
        Mỗi màn, mỗi lượt ôn cho bé Hạt Sáng ✨. Hôm nay bé có <b data-testid="parent-xp-today">{{ xpToday }}</b> Hạt
        Sáng.
      </p>
      <label class="row">
        Mỗi ngày
        <select v-model="goalValue" data-testid="parent-goal-select">
          <option value="default">Mặc định ({{ DEFAULT_DAILY_GOAL }} Hạt Sáng)</option>
          <option v-for="g in DAILY_GOALS" :key="g" :value="`${g}`">{{ g }} Hạt Sáng</option>
        </select>
      </label>
      <label v-if="settings.ageGroup === 'cay'" class="row">
        <input v-model="energyOn" type="checkbox" data-testid="parent-energy" />
        Đèn Năng Lượng (sai nhiều thì nghỉ, ôn để nạp lại)
      </label>
    </UiCard>

    <UiCard data-testid="parent-profile">
      <h3>👤 Hồ sơ</h3>
      <p v-if="profile" class="who">
        <span aria-hidden="true">{{ avatarOf(profile.avatar).emoji }}</span>
        <b>{{ profile.nickname || avatarOf(profile.avatar).label }}</b>
      </p>
      <p class="soft">
        Bé nhóm Hạt, Mầm đổi sang hồ sơ nhóm Chồi, Cây phải nhờ bố mẹ qua cổng. Giới hạn giờ chơi đặt riêng cho từng hồ
        sơ: đổi hồ sơ rồi mở lại góc này.
      </p>
      <button type="button" class="action" data-testid="parent-account" @click="emit('account')">👤 Tài khoản</button>
    </UiCard>

    <UiCard data-testid="parent-ad-free">
      <h3>🚫 Bỏ quảng cáo</h3>
      <p v-if="entitlement.noAds" data-testid="parent-ad-free-done">💛 {{ phrases.buyThanks }}</p>
      <button v-else type="button" class="action" data-testid="parent-open-buy" @click="emit('buy')">
        🚫 Bỏ quảng cáo
      </button>
    </UiCard>
  </main>
</template>

<style scoped>
.corner {
  max-width: 720px;
  margin: 0 auto;
  padding: var(--space-3) var(--space-4) var(--space-7);
  display: grid;
  gap: var(--space-4);
}
h3,
h4 {
  margin: 0;
}
.soft {
  margin: 0;
  color: var(--ink-soft);
}
.week {
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: var(--space-2);
  height: 140px;
}
.week li {
  display: grid;
  grid-template-rows: auto 1fr auto;
  align-items: end;
  justify-items: center;
  gap: var(--space-1);
  min-height: 0;
}
.bar-fill {
  width: 70%;
  min-height: 2px;
  border-radius: var(--radius-chip) var(--radius-chip) 0 0;
  background: var(--sea);
  align-self: end;
}
.day,
.value {
  font-size: var(--text-xs);
  color: var(--ink-soft);
}
.stats {
  margin: 0;
  display: grid;
  gap: var(--space-2);
}
.stats div {
  display: grid;
  gap: var(--space-1);
}
.stats dt {
  font-weight: 700;
}
.stats dd {
  margin: 0;
}
.island {
  display: inline-block;
  margin-right: var(--space-3);
}
.hint {
  margin: 0;
  color: var(--success);
}
.hard {
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}
.hard li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}
.emoji {
  font-size: var(--text-xl);
}
.listen,
.action {
  min-height: var(--touch);
  min-width: var(--touch);
  font: inherit;
  border: 2px solid var(--edge);
  border-radius: var(--radius-control);
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
}
.action {
  justify-self: start;
  padding: 0 var(--space-4);
}
.row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}
select {
  min-height: var(--touch);
  font: inherit;
}
.who {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-lg);
}
</style>

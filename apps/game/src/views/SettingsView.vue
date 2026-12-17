<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  alphabetStates,
  computeStreak,
  DAILY_GOALS,
  DEFAULT_DAILY_GOAL,
  dayKey,
  goalOf,
  isLittle,
  phrases,
  speechLangs,
  voiceSamples,
  type AgeGroup,
  type DailyGoal,
  type SpeechLang,
} from '@study/content';
import { manifest, speaker } from '../audio';
import { ENGLISH_ACCENTS, type EnglishAccent } from '../audio/accent';
import { DEFAULT_RATE, assignSettings, parseSettings, settings } from '../settings';
import { ageOptions as ages } from '../components/ageOptions';
import { avatarOf } from '../components/avatars';
import ParentGate from '../components/ParentGate.vue';
import ParentHoldButton from '../components/ParentHoldButton.vue';
import { now } from '../progress/clock';
import { ageAnswers } from '../progress/ageAnswer';
import { activeDoc, deleteProfile, progress } from '../progress/store';
import { account } from '../account/session';
import { entitlement } from '../billing/entitlement';
import { adService } from '../ads/adService';

const syncLine = computed(() => {
  if (account.syncError === 'newer') return phrases.accountUpdateGame;
  if (account.syncError === 'too_large') return phrases.accountTooLarge;
  if (!account.lastSyncAt) return 'Chưa đồng bộ';
  const at = new Date(account.lastSyncAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
  return `Đã đồng bộ lúc ${at}`;
});

/**
 * Cài đặt hai lớp (ui-redesign UI-8): lớp của bé (âm thanh, giọng Anh / Mỹ) luôn hiện; phần còn lại chỉ hiện khi `unlocked`.
 * Giữ nút "Dành cho bố mẹ" 2 giây thì phát `parent`, App mở cổng phụ huynh và giữ trạng thái mở khi đi qua các màn con của
 * Cài đặt (sửa hồ sơ, Nguồn dữ liệu, Tài khoản…), về trang chủ thì khoá lại.
 */
const props = withDefaults(defineProps<{ unlocked?: boolean }>(), { unlocked: false });

// `editProfile`: mở màn sửa hình / biệt danh; `intro`: xem lại cảnh mở đầu; `deleted`: hồ sơ đang chơi vừa bị xoá
// (store đã chọn hồ sơ còn lại nếu chỉ còn một, App về màn chọn / tạo hồ sơ); `credits`: mở màn Nguồn dữ liệu (CS-Q17).
const emit = defineEmits<{
  back: [];
  editProfile: [];
  intro: [];
  deleted: [];
  credits: [];
  account: [];
  buy: [];
  parent: [];
  /** Mở Góc phụ huynh (phase-2 P2-Q29): báo cáo, thời gian chơi, hồ sơ, bỏ quảng cáo. */
  corner: [];
}>();

const parentTitle = ref<HTMLElement | null>(null);
// Vừa qua cổng: đưa focus tới đầu phần của bố mẹ (nút giữ vừa biến mất).
watch(
  () => props.unlocked,
  async (open) => {
    if (!open) return;
    await nextTick();
    parentTitle.value?.focus();
  },
);

/** Chuỗi ngày của Mầm chỉ hiện ở phần của bố mẹ, không hiện trên trang chủ của bé (UI-9). */
const littleStreak = computed(() =>
  settings.ageGroup === 'mam' && activeDoc.value ? computeStreak(activeDoc.value.activeDays, dayKey(now())) : null,
);

const profile = computed(() => progress.profiles.find((p) => p.id === progress.activeProfileId) ?? null);
/** Hạt xong hết màn chữ cái: gợi ý phụ huynh chuyển sang Mầm (AB-Q6 (a), không tự chuyển). */
const alphabetDone = computed(() => {
  const doc = activeDoc.value;
  if (settings.ageGroup !== 'hat' || !doc) return false;
  const states = alphabetStates(doc);
  return states.length > 0 && states.every((s) => s.state === 'done');
});
// Xoá hồ sơ (CC-19): cổng phụ huynh, rồi hỏi xác nhận hai lần.
const deleteStep = ref<0 | 'gate' | 1 | 2>(0);
const deleteButton = ref<HTMLButtonElement | null>(null);
const confirmBox = ref<HTMLElement | null>(null);

async function setDeleteStep(next: typeof deleteStep.value) {
  deleteStep.value = next;
  await nextTick();
  if (next === 1 || next === 2) confirmBox.value?.focus();
  else if (next === 0) deleteButton.value?.focus();
}

async function confirmDelete() {
  if (deleteStep.value === 1) {
    void setDeleteStep(2);
    return;
  }
  const id = profile.value!.id;
  deleteStep.value = 0;
  await deleteProfile(id);
  emit('deleted');
}
const langName: Record<SpeechLang, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh', ja: 'Tiếng Nhật' };
// Giọng tiếng Anh Anh / Mỹ: mọi nhóm tuổi đều thấy, không cần cổng phụ huynh (không ảnh hưởng giới hạn giờ chơi; chủ sản
// phẩm chốt 2026-12-01).
const accentName: Record<EnglishAccent, string> = { uk: 'Giọng Anh (UK)', us: 'Giọng Mỹ (US)' };

// Giọng chỉ có trong gói nội dung tải về chưa hiện ở đây (engagement CP-Q13 (a)); ghi công giọng vẫn gồm giọng đó.
const pickable = () => manifest.value.voices.filter((v) => !v.packOnly);
const hasVoices = (lang: SpeechLang) => pickable().some((v) => v.lang === lang);
// Tiếng Anh chỉ liệt kê giọng đúng accent đang chọn; giọng chưa xếp loại (VieNeu) chỉ là dự phòng, không hiện ở đây.
const voicesFor = (lang: SpeechLang) =>
  pickable().filter((v) => v.lang === lang && (lang !== 'en' || v.accent === settings.englishAccent));
const credits = computed(() => [...new Set(manifest.value.voices.map((v) => v.credit).filter(Boolean))]);

// Đổi nhóm tuổi phải qua cổng phụ huynh (CC-27): nhóm tuổi quyết định giới hạn giờ chơi, bé tự đổi thì vượt được giới hạn.
const ageGate = ref<AgeGroup | null>(null);

// Hồ sơ chép từ bản cũ chưa trả lời tuổi (mvp-ads CC-7): không nút nào bật, chọn cả nhóm đang có cũng qua cổng.
const ageUnanswered = computed(() => profile.value !== null && ageAnswers.isUnanswered(profile.value.id));

function pickAge(age: AgeGroup) {
  if (age !== settings.ageGroup || ageUnanswered.value) ageGate.value = age;
}

function applyAge() {
  const age = ageGate.value!;
  ageGate.value = null;
  if (profile.value) ageAnswers.markAnswered(profile.value.id);
  // Giờ chơi phụ huynh đặt (phase-2 §8.3): giá trị không hợp nhóm mới về mặc định; `null` đổi nghĩa giữa trẻ nhỏ
  // ("không giới hạn") và nhóm lớn ("tắt nhắc") nên cũng bỏ khi đổi giữa hai loại nhóm.
  if (isLittle(age) !== isLittle(settings.ageGroup) && settings.playLimit === null) delete settings.playLimit;
  assignSettings(settings, parseSettings({ ...settings, ageGroup: age, rate: DEFAULT_RATE[age] }));
}

// Giọng đã lưu nhưng không còn trong danh sách (vd. giọng Mỹ chọn trước khi có tuỳ chọn accent): hiện "Mặc định", đúng với
// giọng thật sự được phát (`resolveClip` bỏ qua giọng khác accent).
const selectedVoice = (lang: SpeechLang) => {
  const id = settings.voices[lang];
  return id && voicesFor(lang).some((v) => v.id === id) ? id : '';
};

function setVoice(lang: SpeechLang, id: string) {
  settings.voices = { ...settings.voices, [lang]: id || undefined };
}

// Đổi accent thì bỏ giọng tiếng Anh đã chọn (giọng đó thuộc accent cũ), quay về giọng mặc định của accent mới.
function setAccent(accent: EnglishAccent) {
  if (accent === settings.englishAccent) return;
  settings.englishAccent = accent;
  setVoice('en', '');
}

// Công tắc "QWERTY cho Mầm" (phase-2 design §2.6, A-4): thiếu trường = bật, nên ô đánh dấu đọc `!== false` và luôn ghi
// giá trị rõ ràng (true / false) khi phụ huynh bấm.
const littleQwerty = computed({
  get: () => settings.littleQwerty !== false,
  set: (on: boolean) => {
    settings.littleQwerty = on;
  },
});

// Mục tiêu ngày (engagement EN-Q4): Chồi / Cây tự đổi ở đây; nhóm nhỏ chỉ bố mẹ đổi trong Góc phụ huynh.
const ownGoal = computed(() => settings.ageGroup === 'choi' || settings.ageGroup === 'cay');
const goal = computed(() => goalOf(settings));
/** Chọn đúng mức mặc định thì bỏ trường, để Góc phụ huynh vẫn hiện "Mặc định". */
function setGoal(value: DailyGoal) {
  if (value === DEFAULT_DAILY_GOAL) delete settings.dailyGoal;
  else settings.dailyGoal = value;
}

function preview(lang: SpeechLang) {
  void speaker.say([voiceSamples[lang]]);
}
</script>

<template>
  <main class="settings">
    <header class="bar">
      <button class="back" type="button" @click="emit('back')">← Xong</button>
      <h2 tabindex="-1">Cài đặt</h2>
      <span></span>
    </header>

    <fieldset>
      <legend>Âm thanh</legend>
      <label class="row">
        <input v-model="settings.soundEffects" type="checkbox" data-testid="settings-sfx" /> Tiếng đúng, sai và sao
      </label>
    </fieldset>

    <fieldset>
      <legend>Giọng tiếng Anh</legend>
      <div class="accents" role="group" aria-label="Giọng tiếng Anh">
        <button
          v-for="a in ENGLISH_ACCENTS"
          :key="a"
          type="button"
          :class="{ on: settings.englishAccent === a }"
          :aria-pressed="settings.englishAccent === a"
          :data-testid="`accent-${a}`"
          @click="setAccent(a)"
        >
          {{ accentName[a] }}
        </button>
      </div>
    </fieldset>

    <fieldset v-if="ownGoal" data-testid="settings-goal">
      <legend>Mục tiêu mỗi ngày</legend>
      <div class="accents" role="group" aria-label="Mục tiêu Hạt Sáng mỗi ngày">
        <button
          v-for="g in DAILY_GOALS"
          :key="g"
          type="button"
          :class="{ on: goal === g }"
          :aria-pressed="goal === g"
          :data-testid="`goal-${g}`"
          @click="setGoal(g)"
        >
          {{ g }} ✨
        </button>
      </div>
    </fieldset>

    <ParentHoldButton v-if="!unlocked" @held="emit('parent')" />
    <template v-else>
      <h3 ref="parentTitle" class="parent-title" tabindex="-1" data-testid="settings-parent">
        <span aria-hidden="true">👪</span> Dành cho bố mẹ
      </h3>
      <button type="button" class="account-button" data-testid="open-parent-corner" @click="emit('corner')">
        📊 Góc phụ huynh: báo cáo, thời gian chơi
      </button>

      <fieldset v-if="profile" data-testid="settings-profile">
        <legend>Hồ sơ</legend>
        <div class="who">
          <span class="avatar" aria-hidden="true">{{ avatarOf(profile.avatar).emoji }}</span>
          <b>{{ profile.nickname || avatarOf(profile.avatar).label }}</b>
        </div>
        <div class="row profile-actions">
          <button type="button" data-testid="edit-profile" @click="emit('editProfile')">
            ✏️ Đổi hình và biệt danh
          </button>
          <button type="button" data-testid="replay-intro" @click="emit('intro')">🎬 Xem lại phim mở đầu</button>
          <button
            ref="deleteButton"
            type="button"
            class="danger"
            data-testid="delete-profile"
            @click="setDeleteStep('gate')"
          >
            🗑️ Xoá hồ sơ
          </button>
        </div>
        <div
          v-if="deleteStep === 1 || deleteStep === 2"
          ref="confirmBox"
          class="confirm"
          role="alertdialog"
          aria-labelledby="delete-question"
          tabindex="-1"
          data-testid="delete-confirm-box"
        >
          <p id="delete-question">
            {{
              deleteStep === 1
                ? 'Xoá hồ sơ này? Sao, chuỗi ngày và tiến độ của hồ sơ sẽ mất.'
                : 'Chắc chắn chưa? Xoá rồi không lấy lại được.'
            }}
          </p>
          <div class="row">
            <button type="button" class="danger" data-testid="delete-confirm" @click="confirmDelete">
              {{ deleteStep === 1 ? 'Xoá' : 'Xoá hẳn' }}
            </button>
            <button type="button" data-testid="delete-cancel" @click="setDeleteStep(0)">Không xoá</button>
          </div>
        </div>
      </fieldset>
      <ParentGate v-if="deleteStep === 'gate'" @pass="setDeleteStep(1)" @cancel="setDeleteStep(0)" />
      <ParentGate v-if="ageGate" @pass="applyAge" @cancel="ageGate = null" />

      <fieldset>
        <legend>Nhóm tuổi</legend>
        <div class="ages">
          <button
            v-for="a in ages"
            :key="a.id"
            type="button"
            :class="{ on: !ageUnanswered && settings.ageGroup === a.id }"
            :aria-pressed="!ageUnanswered && settings.ageGroup === a.id"
            :data-testid="`age-${a.id}`"
            @click="pickAge(a.id)"
          >
            <b>{{ a.icon }} {{ a.name }}</b>
            <small>{{ a.hint }}</small>
          </button>
        </div>
        <p v-if="alphabetDone" class="hint" data-testid="settings-abc-done">🎉 {{ phrases.abcParentDone }}</p>
      </fieldset>

      <fieldset v-if="littleStreak" data-testid="settings-streak">
        <legend>Chuỗi ngày học</legend>
        <p class="hint-soft">Bé nhóm Mầm không thấy chuỗi ngày trên trang chủ, chỉ bố mẹ xem ở đây.</p>
        <dl class="streak">
          <div>
            <dt>Chuỗi hiện tại</dt>
            <dd data-testid="settings-streak-current">{{ littleStreak.current }} ngày</dd>
          </div>
          <div>
            <dt>Kỷ lục</dt>
            <dd data-testid="settings-streak-best">{{ littleStreak.best }} ngày</dd>
          </div>
          <div>
            <dt>Vé nghỉ</dt>
            <dd data-testid="settings-streak-tickets">{{ littleStreak.tickets }}</dd>
          </div>
        </dl>
      </fieldset>

      <fieldset>
        <legend>Giọng đọc</legend>
        <label class="row"><input v-model="settings.autoRead" type="checkbox" /> Tự đọc giải thích</label>
        <label class="row"><input v-model="settings.showVietnamese" type="checkbox" /> Hiện và đọc tiếng Việt</label>
        <label class="row">
          Tốc độ đọc: {{ settings.rate.toFixed(2) }}×
          <input v-model.number="settings.rate" type="range" min="0.75" max="1.5" step="0.05" />
        </label>
        <div v-for="lang in speechLangs" :key="lang" class="row voice">
          <label :for="`voice-${lang}`">{{ langName[lang] }}</label>
          <select
            :id="`voice-${lang}`"
            :value="selectedVoice(lang)"
            @change="setVoice(lang, ($event.target as HTMLSelectElement).value)"
          >
            <option value="">{{ hasVoices(lang) ? 'Mặc định' : 'Giọng của máy' }}</option>
            <option v-for="v in voicesFor(lang)" :key="v.id" :value="v.id">{{ v.label }}</option>
          </select>
          <button type="button" @click="preview(lang)">🔊 Nghe thử</button>
        </div>
      </fieldset>

      <fieldset data-testid="settings-keyboard">
        <legend>Bàn phím</legend>
        <label class="row">
          <input
            v-model="littleQwerty"
            type="checkbox"
            aria-describedby="little-qwerty-hint"
            data-testid="settings-little-qwerty"
          />
          QWERTY cho Mầm
        </label>
        <p id="little-qwerty-hint" class="hint-soft">
          Bé nhóm Mầm đã xong chặng QWERTY ở Luyện gõ thì gõ Mưa Chữ và Viết Lại Từ bằng bàn phím QWERTY. Tắt thì bé
          dùng bàn phím chỉ có chữ của từ.
        </p>
      </fieldset>

      <fieldset data-testid="settings-ad-free">
        <legend>Bỏ quảng cáo</legend>
        <p v-if="entitlement.noAds" data-testid="settings-ad-free-done">💛 {{ phrases.buyThanks }}</p>
        <button v-else type="button" class="account-button" data-testid="settings-open-buy" @click="emit('buy')">
          🚫 Bỏ quảng cáo
        </button>
        <!-- UMP báo cần (CC-9, chỉ nhóm Cây trên app): người dùng đổi / rút lại đồng ý quảng cáo bất cứ lúc nào. -->
        <button
          v-if="adService.state.privacyOptions"
          type="button"
          class="account-button"
          data-testid="settings-ad-privacy"
          @click="adService.openPrivacyOptions()"
        >
          🔒 Tuỳ chọn quyền riêng tư quảng cáo
        </button>
      </fieldset>

      <fieldset data-testid="settings-account">
        <legend>Tài khoản</legend>
        <template v-if="account.status === 'signedIn'">
          <p>
            Tài khoản: <b>{{ account.emailMasked }}</b>
            <br />
            <small>{{ syncLine }}</small>
          </p>
          <button type="button" class="account-button" data-testid="settings-open-account" @click="emit('account')">
            👤 Tài khoản
          </button>
        </template>
        <button
          v-else
          type="button"
          class="account-button"
          data-testid="settings-open-account"
          @click="emit('account')"
        >
          🔐 {{ phrases.buttonSignIn }}
        </button>
      </fieldset>

      <fieldset v-if="credits.length">
        <legend>Ghi công giọng đọc</legend>
        <p v-for="c in credits" :key="c">{{ c }}</p>
      </fieldset>

      <fieldset>
        <legend>Nguồn dữ liệu</legend>
        <p>
          Từ vựng, câu ví dụ, nét chữ và âm thanh hiệu ứng trong game lấy từ các nguồn mở. Xem tên nguồn và giấy phép ở
          màn riêng.
        </p>
        <button type="button" class="account-button" data-testid="open-credits" @click="emit('credits')">
          📚 Xem nguồn dữ liệu
        </button>
      </fieldset>
    </template>
  </main>
</template>

<style scoped>
.settings {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 16px;
}
fieldset {
  border: 2px solid var(--sea-200);
  border-radius: 20px;
  padding: 14px 16px;
  background: var(--paper);
  display: grid;
  gap: 12px;
}
legend {
  font-weight: 700;
  padding: 0 6px;
}
.parent-title {
  margin: var(--space-2) 0 0;
  font-size: var(--text-lg);
}
.hint-soft {
  margin: 0;
  color: var(--ink-soft);
}
.streak {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-3);
  margin: 0;
}
.streak div {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-3);
  border-radius: var(--radius-control);
  background: var(--sun-soft);
  text-align: center;
}
.streak dt {
  color: var(--ink-soft);
  font-size: var(--text-sm);
}
.streak dd {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: 700;
}
.hint {
  margin: 10px 0 0;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--leaf-soft);
}
.ages {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.ages button {
  font: inherit;
  border: 2px solid var(--edge);
  border-radius: 16px;
  background: var(--surface);
  padding: 12px 6px;
  display: grid;
  gap: 2px;
  cursor: pointer;
}
.ages button.on {
  border-color: var(--sea);
  background: var(--sea-50);
}
.accents {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
/* Lớp bé (UI-8): vùng chạm theo nhóm tuổi (Mầm 80 px) */
.accents button {
  font: inherit;
  min-height: var(--touch);
  border: 2px solid var(--edge);
  border-radius: 16px;
  background: var(--surface);
  padding: 8px 6px;
  cursor: pointer;
}
.accents button.on {
  border-color: var(--sea);
  background: var(--sea-50);
  font-weight: 700;
}
.ages small {
  color: var(--ink-soft);
}
.row {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.voice label {
  min-width: 96px;
}
/* Mọi phần tử bấm được ≥ 44 px (audit F-38). */
select,
.voice button {
  font: inherit;
  min-height: 48px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 2px solid var(--edge);
  background: var(--surface);
}
.voice button {
  cursor: pointer;
}
label.row:has(input[type='checkbox']) {
  min-height: max(48px, var(--touch));
  cursor: pointer;
}
input[type='range'] {
  min-height: 44px;
  min-width: 160px;
  accent-color: var(--sea);
}
.who {
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: 1.2rem;
}
.who .avatar {
  font-size: 2.6rem;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--sun-soft);
  display: grid;
  place-items: center;
}
.profile-actions button,
.account-button,
.confirm button {
  font: inherit;
  min-height: 48px;
  padding: 8px 14px;
  border-radius: 12px;
  border: 2px solid var(--edge);
  background: var(--surface);
  cursor: pointer;
}
button.danger {
  border-color: var(--error-text);
  color: var(--error-text);
}
.confirm {
  border: 2px solid var(--error-text);
  border-radius: 16px;
  padding: 12px;
  background: var(--error-soft);
  display: grid;
  gap: 8px;
}
.confirm p {
  margin: 0;
  font-weight: 700;
}
input[type='checkbox'] {
  width: 28px;
  height: 28px;
  margin: 0;
  accent-color: var(--sea);
}
</style>

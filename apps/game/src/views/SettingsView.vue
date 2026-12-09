<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { phrases, speechLangs, voiceSamples, type AgeGroup, type SpeechLang } from '@study/content';
import { manifest, speaker } from '../audio';
import { ENGLISH_ACCENTS, type EnglishAccent } from '../audio/accent';
import { DEFAULT_RATE, settings } from '../settings';
import { ageOptions as ages } from '../components/ageOptions';
import { avatarOf } from '../components/avatars';
import ParentGate from '../components/ParentGate.vue';
import { ageAnswers } from '../progress/ageAnswer';
import { deleteProfile, progress } from '../progress/store';
import { account } from '../account/session';
import { entitlement } from '../billing/entitlement';

const syncLine = computed(() => {
  if (account.syncError === 'newer') return phrases.accountUpdateGame;
  if (!account.lastSyncAt) return 'Chưa đồng bộ';
  const at = new Date(account.lastSyncAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
  return `Đã đồng bộ lúc ${at}`;
});

// `editProfile`: mở màn sửa hình / biệt danh; `intro`: xem lại cảnh mở đầu; `deleted`: hồ sơ đang chơi vừa bị xoá
// (store đã chọn hồ sơ còn lại nếu chỉ còn một, App về màn chọn / tạo hồ sơ).
const emit = defineEmits<{ back: []; editProfile: []; intro: []; deleted: []; account: []; buy: [] }>();

const profile = computed(() => progress.profiles.find((p) => p.id === progress.activeProfileId) ?? null);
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

const hasVoices = (lang: SpeechLang) => manifest.value.voices.some((v) => v.lang === lang);
// Tiếng Anh chỉ liệt kê giọng đúng accent đang chọn; giọng chưa xếp loại (VieNeu) chỉ là dự phòng, không hiện ở đây.
const voicesFor = (lang: SpeechLang) =>
  manifest.value.voices.filter((v) => v.lang === lang && (lang !== 'en' || v.accent === settings.englishAccent));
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
  settings.ageGroup = age;
  settings.rate = DEFAULT_RATE[age];
}

// Giọng đã lưu nhưng không còn trong danh sách (vd. giọng Mỹ chọn trước khi có tuỳ chọn accent): hiện "Mặc định", đúng với
// giọng thật sự được phát (`resolveClip` bỏ qua giọng khác accent).
const selectedVoice = (lang: SpeechLang) => {
  const id = settings.voices[lang];
  return id && voicesFor(lang).some((v) => v.id === id) ? id : '';
};
// Link ra ngoài app (mở trình duyệt) phải qua cổng phụ huynh (CC-22, chính sách Gia đình của Google Play).
const linkGate = ref<string | null>(null);

function openLink() {
  const url = linkGate.value!;
  linkGate.value = null;
  window.open(url, '_blank', 'noopener');
}

function setVoice(lang: SpeechLang, id: string) {
  settings.voices = { ...settings.voices, [lang]: id || undefined };
}

// Đổi accent thì bỏ giọng tiếng Anh đã chọn (giọng đó thuộc accent cũ), quay về giọng mặc định của accent mới.
function setAccent(accent: EnglishAccent) {
  if (accent === settings.englishAccent) return;
  settings.englishAccent = accent;
  setVoice('en', '');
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

    <fieldset v-if="profile" data-testid="settings-profile">
      <legend>Hồ sơ</legend>
      <div class="who">
        <span class="avatar" aria-hidden="true">{{ avatarOf(profile.avatar).emoji }}</span>
        <b>{{ profile.nickname || avatarOf(profile.avatar).label }}</b>
      </div>
      <div class="row profile-actions">
        <button type="button" data-testid="edit-profile" @click="emit('editProfile')">✏️ Đổi hình và biệt danh</button>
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
    <ParentGate v-if="linkGate" @pass="openLink" @cancel="linkGate = null" />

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
    </fieldset>

    <fieldset>
      <legend>Giọng đọc</legend>
      <label class="row"><input v-model="settings.autoRead" type="checkbox" /> Tự đọc giải thích</label>
      <label class="row"><input v-model="settings.showVietnamese" type="checkbox" /> Hiện và đọc tiếng Việt</label>
      <label class="row">
        Tốc độ đọc: {{ settings.rate.toFixed(2) }}×
        <input v-model.number="settings.rate" type="range" min="0.75" max="1.5" step="0.05" />
      </label>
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

    <fieldset data-testid="settings-ad-free">
      <legend>Bỏ quảng cáo</legend>
      <p v-if="entitlement.noAds" data-testid="settings-ad-free-done">💛 {{ phrases.buyThanks }}</p>
      <button v-else type="button" class="account-button" data-testid="settings-open-buy" @click="emit('buy')">
        🚫 Bỏ quảng cáo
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
      <button v-else type="button" class="account-button" data-testid="settings-open-account" @click="emit('account')">
        🔐 {{ phrases.buttonSignIn }}
      </button>
    </fieldset>

    <fieldset v-if="credits.length">
      <legend>Ghi công giọng đọc</legend>
      <p v-for="c in credits" :key="c">{{ c }}</p>
    </fieldset>

    <fieldset>
      <legend>Nguồn dữ liệu</legend>
      <!-- Giấy phép CC BY-SA 3.0 của KanjiVG bắt buộc ghi công kèm link (packages/content/vendor/kanjivg/README.md). -->
      <p data-testid="credit-kanjivg">
        Nguồn nét chữ:
        <a
          href="https://kanjivg.tagaini.net"
          target="_blank"
          rel="noopener"
          data-testid="link-kanjivg"
          @click.prevent="linkGate = 'https://kanjivg.tagaini.net'"
          >KanjiVG</a
        >
        của Ulrich Apel, giấy phép
        <a
          href="https://creativecommons.org/licenses/by-sa/3.0/"
          target="_blank"
          rel="noopener"
          data-testid="link-cc-by-sa"
          @click.prevent="linkGate = 'https://creativecommons.org/licenses/by-sa/3.0/'"
          >CC BY-SA 3.0</a
        >
      </p>
    </fieldset>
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
.ages {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.ages button {
  font: inherit;
  border: 2px solid var(--sea-200);
  border-radius: 16px;
  background: white;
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
.accents button {
  font: inherit;
  min-height: 48px;
  border: 2px solid var(--sea-200);
  border-radius: 16px;
  background: white;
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
select,
.voice button {
  font: inherit;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--sea-200);
  background: white;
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
  border: 2px solid var(--sea-200);
  background: white;
  cursor: pointer;
}
button.danger {
  border-color: var(--coral);
  color: #9e2f23;
}
.confirm {
  border: 2px solid var(--coral);
  border-radius: 16px;
  padding: 12px;
  background: #fdecea;
  display: grid;
  gap: 8px;
}
.confirm p {
  margin: 0;
  font-weight: 700;
}
input[type='checkbox'] {
  width: 22px;
  height: 22px;
  accent-color: var(--sea);
}
</style>

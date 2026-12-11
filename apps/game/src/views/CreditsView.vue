<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  credits,
  playableDeck,
  searchCredits,
  subjects,
  tatoebaUrl,
  visibleCredits,
  type CreditsFile,
} from '@study/content';
import ParentGate from '../components/ParentGate.vue';
import { FONT_CREDITS } from '../theme/fonts';
import { SFX_CREDIT } from '../audio/sfx';

// Màn "Nguồn dữ liệu" (spec content-sources CS-Q17): nguồn có dữ liệu trong app kèm giấy phép, ghi công từng câu Tatoeba.
// Dữ liệu nằm trong gói (credits.json được precache) nên xem được khi không có mạng.
// Câu của thẻ vùng draft (chưa duyệt) chưa hiện ở đây, như thẻ đó chưa hiện trong game.
// Nguồn của file đi kèm game (âm thanh hiệu ứng, UI-10) không do `content-sources` sinh nên nối thêm ở đây.
const props = withDefaults(defineProps<{ data?: CreditsFile }>(), {
  data: () => {
    const shown = visibleCredits(
      credits,
      subjects.flatMap((s) => playableDeck(s).items),
    );
    return { ...shown, sources: [...shown.sources, SFX_CREDIT] };
  },
});
const emit = defineEmits<{ back: [] }>();

const query = ref('');
const sentences = computed(() => searchCredits(props.data.tatoeba, query.value));
const LANG_NAME: Record<string, string> = { eng: 'Anh', jpn: 'Nhật', vie: 'Việt' };

// Link ra ngoài app (mở trình duyệt) phải qua cổng phụ huynh (CC-22, chính sách Gia đình của Google Play).
const linkGate = ref<string | null>(null);

function openLink() {
  const url = linkGate.value!;
  linkGate.value = null;
  window.open(url, '_blank', 'noopener');
}
</script>

<template>
  <main class="credits" data-testid="credits-view">
    <header class="bar">
      <button class="back" type="button" data-testid="credits-back" @click="emit('back')">← Cài đặt</button>
      <h2 tabindex="-1">Nguồn dữ liệu</h2>
      <span></span>
    </header>
    <ParentGate v-if="linkGate" @pass="openLink" @cancel="linkGate = null" />

    <section v-for="s in data.sources" :key="s.name" class="card" :data-testid="`credit-${s.name}`">
      <h3>{{ s.title }}</h3>
      <p>{{ s.attribution }}</p>
      <p>
        Giấy phép:
        <a
          :href="s.licenseUrl"
          target="_blank"
          rel="noopener"
          :data-testid="`license-${s.name}`"
          @click.prevent="linkGate = s.licenseUrl"
          >{{ s.license }}</a
        >
      </p>
    </section>

    <section class="card" data-testid="credits-fonts">
      <h3>Phông chữ</h3>
      <ul>
        <li v-for="f in FONT_CREDITS" :key="f.family" :data-testid="`font-${f.family}`">
          {{ f.family }} ({{ f.use }}) · {{ f.author }} ·
          <a :href="f.licenseUrl" target="_blank" rel="noopener" @click.prevent="linkGate = f.licenseUrl">{{
            f.license
          }}</a>
        </li>
      </ul>
    </section>

    <section v-if="data.tatoeba.length" class="card" data-testid="credits-tatoeba">
      <h3>Người viết câu ví dụ trên Tatoeba</h3>
      <label class="search">
        Tìm theo người viết, câu hoặc số câu
        <input v-model="query" type="search" data-testid="credits-search" />
      </label>
      <p v-if="sentences.length === 0" data-testid="credits-empty">Không tìm thấy câu nào.</p>
      <ul>
        <li v-for="s in sentences" :key="s.id" :data-testid="`tatoeba-${s.id}`">
          <a
            :href="tatoebaUrl(s.id)"
            target="_blank"
            rel="noopener"
            :data-testid="`tatoeba-link-${s.id}`"
            @click.prevent="linkGate = tatoebaUrl(s.id)"
            >#{{ s.id }}</a
          >
          · tiếng {{ LANG_NAME[s.lang] ?? s.lang }} · {{ s.author }} · {{ s.license }}
          <br />
          <span :lang="s.lang === 'jpn' ? 'ja' : s.lang === 'eng' ? 'en' : 'vi'">{{ s.text }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.credits {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 16px;
}
.card {
  border: 2px solid var(--sea-200);
  border-radius: 20px;
  padding: 14px 16px;
  background: var(--paper);
  display: grid;
  gap: 8px;
}
h3,
p {
  margin: 0;
}
/* Vùng chạm cao 44px nhờ padding mà không giãn dòng khi link dài xuống dòng. */
a {
  padding: 12px 0;
}
.search {
  display: grid;
  gap: 6px;
}
.search input {
  font: inherit;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--sea-200);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}
li {
  overflow-wrap: anywhere;
}
</style>

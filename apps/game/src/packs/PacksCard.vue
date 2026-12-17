<script setup lang="ts">
import { computed } from 'vue';
import { decks } from '@study/content';
import UiCard from '../components/UiCard.vue';
import { MEGABYTE } from './constants';
import type { CheckResult } from './installer';
import { downloadPacksNow, packsView } from './manager';

// Góc phụ huynh (engagement CP-Q6, CP-Q12, SP-3): nội dung mới đã cài và nút tải gói chờ (ghi cỡ). Màn của người lớn, đã ở
// sau cổng phụ huynh; không gửi gì ra ngoài ngoài các yêu cầu tải gói không kèm định danh.

/** Cỡ ghi trên nút: làm tròn lên, tối thiểu 1 MB. */
const sizeMb = computed(() => Math.max(1, Math.ceil(packsView.pendingBytes / MEGABYTE)));

const installed = computed(() =>
  [...packsView.installed]
    .sort((a, b) => b.seq - a.seq)
    .map((p) => {
      const at = new Date(p.installedAt);
      const day = `${String(at.getDate()).padStart(2, '0')}/${String(at.getMonth() + 1).padStart(2, '0')}/${at.getFullYear()}`;
      return { id: p.id, day, island: decks[p.subject].titleVi, regions: p.regions.map((r) => r.titleVi).join(', ') };
    }),
);

const RESULT_TEXT: Record<CheckResult, string> = {
  installed: 'Đã cài xong nội dung mới.',
  checked: 'Chưa có nội dung mới.',
  nospace: 'Máy không đủ chỗ trống để tải.',
  offline: 'Chưa kết nối được, thử lại sau nhé.',
  failed: 'Chưa tải được, thử lại sau nhé.',
  off: 'Bản này chưa nhận nội dung mới.',
};
const resultText = computed(() => (packsView.result ? RESULT_TEXT[packsView.result] : ''));
</script>

<template>
  <UiCard data-testid="parent-packs">
    <h3>🆕 Nội dung mới</h3>
    <p class="soft">Vùng mới đã duyệt, tải về để chơi cả khi không có mạng. Khi tải không gửi thông tin nào của bé.</p>
    <section v-if="installed.length" aria-labelledby="packs-installed-title">
      <h4 id="packs-installed-title">Nội dung mới đã cài</h4>
      <ul class="list" data-testid="parent-packs-installed">
        <li v-for="p in installed" :key="p.id" :data-testid="`parent-pack-${p.id}`">
          <b>{{ p.island }}</b> <span class="soft">· {{ p.day }}</span>
          <span class="regions">{{ p.regions }}</span>
        </li>
      </ul>
    </section>
    <p v-else class="soft" data-testid="parent-packs-none">Chưa cài nội dung mới nào.</p>
    <template v-if="packsView.pendingBytes > 0">
      <p data-testid="parent-packs-pending">Có nội dung mới (≈ {{ sizeMb }} MB).</p>
      <button
        type="button"
        class="action"
        data-testid="parent-packs-download"
        :disabled="packsView.busy"
        @click="downloadPacksNow"
      >
        {{ packsView.busy ? 'Đang tải…' : `Tải (${sizeMb} MB)` }}
      </button>
    </template>
    <p v-if="resultText" class="soft" role="status" data-testid="parent-packs-result">{{ resultText }}</p>
  </UiCard>
</template>

<style scoped>
h3,
h4 {
  margin: 0;
}
.soft {
  margin: 0;
  color: var(--ink-soft);
}
.list {
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
}
.regions {
  display: block;
}
.action {
  justify-self: start;
  min-height: var(--touch);
  padding: 0 var(--space-4);
  font: inherit;
  border: 2px solid var(--edge);
  border-radius: var(--radius-control);
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
}
.action:disabled {
  cursor: progress;
}
</style>

<script setup lang="ts">
// Chỉ có trong bản xem trước bản nháp (`VITE_SHOW_DRAFTS=1`): đánh dấu nội dung chưa duyệt để ảnh chụp không bị nhầm với
// nội dung đã phát hành. Không đọc thành tiếng: nhãn cho người duyệt, không phải lời cho bé.
defineProps<{
  /** `banner`: dải ngang trên màn trò; không có thì là nhãn nhỏ cạnh tên vùng. */
  banner?: boolean;
}>();
</script>

<template>
  <p v-if="banner" class="draft-banner" role="note" data-testid="draft-banner">
    <span class="draft-badge">Bản nháp</span> Vùng chưa duyệt
  </p>
  <span v-else class="draft-badge" data-testid="draft-badge">Bản nháp</span>
</template>

<style scoped>
.draft-badge {
  display: inline-block;
  padding: 2px 8px;
  border: 2px dashed var(--error-text);
  border-radius: 999px;
  background: var(--paper);
  color: var(--error-text);
  font-size: 0.8rem;
  font-weight: 700;
  vertical-align: middle;
}
/* Nổi trên cùng, không chiếm chỗ: màn trò cao hết màn hình (Mưa Chữ, Hứng Sao) không bị đẩy xuống; không chặn bấm. */
.draft-banner {
  position: fixed;
  top: 0;
  left: 50%;
  z-index: 50;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  align-items: center;
  margin: 0;
  padding: 2px 10px 4px;
  border-radius: 0 0 12px 12px;
  background: var(--sun-soft);
  color: var(--ink);
  font-size: 0.8rem;
  font-weight: 700;
  pointer-events: none;
}
</style>

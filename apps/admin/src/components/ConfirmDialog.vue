<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';

// Hộp xác nhận hai bước (Yêu cầu 5.7): bước 1 nhập ghi chú / lý do bắt buộc, bước 2 bấm xác nhận lần nữa.
// `label` trống: thao tác không có ghi chú (máy chủ không nhận), chỉ xác nhận hai bước.
const props = defineProps<{ title: string; label?: string; action: string; busy?: boolean; error?: string }>();
const emit = defineEmits<{ confirm: [text: string]; cancel: [] }>();

const text = ref('');
const step = ref<1 | 2>(1);
const valid = computed(() => !props.label || text.value.trim().length >= 3);
const input = ref<HTMLTextAreaElement | null>(null);

onMounted(() => input.value?.focus());

async function next() {
  step.value = 2;
  await nextTick();
  document.querySelector<HTMLButtonElement>('[data-testid="confirm-yes"]')?.focus();
}

function confirm() {
  emit('confirm', text.value.trim());
}
</script>

<template>
  <div class="backdrop">
    <section
      class="dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="props.title"
      data-testid="confirm-dialog"
      @keydown.esc="emit('cancel')"
    >
      <h3>{{ props.title }}</h3>
      <slot />
      <label v-if="props.label" class="field">
        {{ props.label }} (bắt buộc)
        <textarea
          ref="input"
          v-model="text"
          rows="3"
          maxlength="500"
          :disabled="step === 2"
          data-testid="confirm-text"
        />
      </label>
      <p v-if="step === 2" class="warn" data-testid="confirm-again">
        Chắc chắn chưa? Thao tác này được ghi vào nhật ký.
      </p>
      <p v-if="props.error" class="error" role="alert" data-testid="confirm-error">{{ props.error }}</p>
      <div class="row">
        <button
          v-if="step === 1"
          type="button"
          class="primary"
          :disabled="!valid"
          data-testid="confirm-next"
          @click="next"
        >
          Tiếp
        </button>
        <button v-else type="button" class="primary" :disabled="props.busy" data-testid="confirm-yes" @click="confirm">
          {{ props.action }}
        </button>
        <button type="button" data-testid="confirm-cancel" @click="emit('cancel')">Thôi</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(23, 59, 77, 0.45);
  z-index: 10;
}
.dialog {
  width: min(480px, 100%);
  background: #fff;
  border-radius: 12px;
  padding: 16px;
  display: grid;
  gap: 12px;
}
textarea {
  width: 100%;
}
</style>

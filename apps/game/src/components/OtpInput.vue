<script setup lang="ts">
import { onMounted, ref } from 'vue';

// Ô nhập mã OTP (Yêu cầu 5.5): một ô số chữ to, bàn phím số trên điện thoại, máy tự điền mã từ thư / SMS
// (`autocomplete="one-time-code"`), dán cả mã (kể cả có khoảng trắng / gạch) vẫn nhận đúng 6 số.
const props = withDefaults(defineProps<{ length?: number; disabled?: boolean }>(), { length: 6, disabled: false });
const model = defineModel<string>({ default: '' });
const emit = defineEmits<{ complete: [code: string] }>();
const input = ref<HTMLInputElement | null>(null);

function onInput(event: Event) {
  const digits = (event.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, props.length);
  model.value = digits;
  (event.target as HTMLInputElement).value = digits;
  if (digits.length === props.length) emit('complete', digits);
}

onMounted(() => input.value?.focus());
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <input
    ref="input"
    class="otp"
    data-testid="account-otp"
    type="text"
    inputmode="numeric"
    autocomplete="one-time-code"
    pattern="[0-9]*"
    :maxlength="length + 8"
    :placeholder="'•'.repeat(length)"
    :value="model"
    :disabled="disabled"
    aria-label="Mã gồm 6 số trong email"
    @input="onInput"
  />
</template>

<style scoped>
.otp {
  font: inherit;
  font-size: 2rem;
  letter-spacing: 0.4em;
  text-align: center;
  width: min(320px, 100%);
  min-height: 56px;
  border-radius: 14px;
  border: 2px solid var(--sea-200);
  padding: 6px 12px;
  background: var(--surface);
}
.otp:focus {
  outline: 3px solid var(--sun);
  border-color: var(--sea);
}
</style>

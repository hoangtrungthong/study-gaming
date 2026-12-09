<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi } from '../api';
import { renderGoogleButton } from '../google';

const props = defineProps<{ clientId?: string }>();
const emit = defineEmits<{ signedIn: []; forbidden: [] }>();

const box = ref<HTMLElement | null>(null);
const error = ref('');

async function onCredential(idToken: string) {
  error.value = '';
  const res = await adminApi.signIn(idToken);
  if (res.ok) emit('signedIn');
  else if (res.code === 'not_admin') emit('forbidden');
  else error.value = res.message;
}

onMounted(async () => {
  if (!props.clientId) return;
  try {
    await renderGoogleButton(box.value!, props.clientId, (token) => void onCredential(token));
  } catch {
    error.value = 'Không tải được nút đăng nhập Google. Kiểm tra mạng rồi tải lại trang.';
  }
});
</script>

<template>
  <main class="login">
    <h1>Quản trị Tomo</h1>
    <p>Đăng nhập bằng tài khoản Google đã được cấp quyền quản trị.</p>
    <p v-if="!props.clientId" class="error" role="alert" data-testid="login-no-client">
      Chưa cấu hình VITE_GOOGLE_WEB_CLIENT_ID nên chưa đăng nhập được.
    </p>
    <div ref="box" data-testid="login-google"></div>
    <p v-if="error" class="error" role="alert" data-testid="login-error">{{ error }}</p>
  </main>
</template>

<style scoped>
.login {
  max-width: 420px;
  margin: 10vh auto;
  padding: 16px;
  display: grid;
  gap: 12px;
}
</style>

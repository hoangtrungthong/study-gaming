<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi, type AdminMe } from './api';
import LoginView from './views/LoginView.vue';
import OrdersView from './views/OrdersView.vue';
import TransactionsView from './views/TransactionsView.vue';
import UsersView from './views/UsersView.vue';
import RevenueView from './views/RevenueView.vue';
import AuditView from './views/AuditView.vue';

const props = withDefaults(defineProps<{ clientId?: string }>(), {
  clientId: () => import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ?? '',
});

type Tab = 'orders' | 'transactions' | 'users' | 'revenue' | 'audit';
const TABS: { id: Tab; name: string }[] = [
  { id: 'orders', name: 'Đơn' },
  { id: 'transactions', name: 'Giao dịch chưa khớp' },
  { id: 'users', name: 'Người dùng' },
  { id: 'revenue', name: 'Doanh thu' },
  { id: 'audit', name: 'Nhật ký' },
];

const state = ref<'loading' | 'login' | 'forbidden' | 'ready'>('loading');
const me = ref<AdminMe | null>(null);
const error = ref('');
const tab = ref<Tab>('orders');

/** Hỏi máy chủ phiên quản trị: 401 → đăng nhập, 403 → "Không có quyền". */
async function check() {
  const res = await adminApi.me();
  if (res.ok) {
    me.value = res.data;
    state.value = 'ready';
    return;
  }
  me.value = null;
  state.value = res.status === 403 ? 'forbidden' : 'login';
  error.value = res.status === 401 || res.status === 403 ? '' : res.message;
}

async function signOut() {
  await adminApi.signOut();
  me.value = null;
  state.value = 'login';
}

onMounted(check);
</script>

<template>
  <p v-if="state === 'loading'" class="center" data-testid="app-loading">Đang tải…</p>
  <template v-else-if="state === 'login'">
    <p v-if="error" class="error center" role="alert" data-testid="app-error">{{ error }}</p>
    <LoginView :client-id="props.clientId" @signed-in="check" @forbidden="state = 'forbidden'" />
  </template>
  <main v-else-if="state === 'forbidden'" class="center" data-testid="forbidden">
    <h1>Không có quyền</h1>
    <p>Tài khoản này không có quyền quản trị.</p>
    <button type="button" data-testid="forbidden-signout" @click="signOut">Đăng nhập tài khoản khác</button>
  </main>
  <div v-else class="shell">
    <header class="top">
      <b>Quản trị Tomo</b>
      <span data-testid="admin-email">{{ me!.emailMasked }}</span>
      <button type="button" data-testid="signout" @click="signOut">Đăng xuất</button>
    </header>
    <nav class="tabs" aria-label="Mục quản trị">
      <button
        v-for="t in TABS"
        :key="t.id"
        type="button"
        :class="{ on: tab === t.id }"
        :aria-pressed="tab === t.id"
        :data-testid="`tab-${t.id}`"
        @click="tab = t.id"
      >
        {{ t.name }}
      </button>
    </nav>
    <OrdersView v-if="tab === 'orders'" />
    <TransactionsView v-else-if="tab === 'transactions'" />
    <UsersView v-else-if="tab === 'users'" />
    <RevenueView v-else-if="tab === 'revenue'" />
    <AuditView v-else />
  </div>
</template>

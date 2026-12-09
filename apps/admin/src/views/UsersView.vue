<script setup lang="ts">
import { ref } from 'vue';
import { adminApi, type StorePurchase, type UserDetail } from '../api';
import { money, statusName, when } from '../format';
import ConfirmDialog from '../components/ConfirmDialog.vue';

const email = ref('');
const detail = ref<UserDetail | null>(null);
const error = ref('');

// Cấp quyền tay (nguồn admin) hoặc chuyển giao dịch Google Play sang tài khoản khác (CC-15)
const action = ref<'grant' | 'transfer' | null>(null);
const purchase = ref<StorePurchase | null>(null);
const toUserId = ref('');
const actionError = ref('');
const busy = ref(false);
const done = ref('');

async function search() {
  done.value = '';
  const res = await adminApi.user(email.value.trim());
  if (!res.ok) {
    detail.value = null;
    error.value = res.message;
    return;
  }
  error.value = '';
  detail.value = res.data;
}

function openGrant() {
  action.value = 'grant';
  actionError.value = '';
}

function openTransfer(p: StorePurchase) {
  purchase.value = p;
  toUserId.value = '';
  action.value = 'transfer';
  actionError.value = '';
}

async function run(note: string) {
  busy.value = true;
  const res =
    action.value === 'grant'
      ? await adminApi.grant(detail.value!.user.id, note)
      : await adminApi.transfer(purchase.value!.id, toUserId.value.trim(), note);
  busy.value = false;
  if (!res.ok) {
    actionError.value = res.message;
    return;
  }
  const message = action.value === 'grant' ? 'Đã cấp quyền bỏ quảng cáo.' : 'Đã chuyển quyền sang tài khoản khác.';
  action.value = null;
  await search();
  done.value = message;
}
</script>

<template>
  <section class="panel" data-testid="users">
    <h2>Người dùng</h2>
    <form class="row" @submit.prevent="search">
      <label class="field">
        Email
        <input v-model="email" type="email" required maxlength="320" data-testid="users-email" />
      </label>
      <button type="submit" class="primary" data-testid="users-search">Tra</button>
    </form>
    <p v-if="done" role="status" data-testid="users-done">{{ done }}</p>
    <p v-if="error" class="error" role="alert" data-testid="users-error">{{ error }}</p>
    <article v-if="detail" class="detail" data-testid="user-detail">
      <h3>{{ detail.user.email }}</h3>
      <p>
        Mã tài khoản: <code data-testid="user-id">{{ detail.user.id }}</code> · tạo {{ when(detail.user.createdAt) }}
      </p>
      <h4>Nguồn quyền bỏ quảng cáo</h4>
      <p v-if="detail.grants.length === 0">Chưa có.</p>
      <ul>
        <li v-for="g in detail.grants" :key="g.id" :data-testid="`grant-${g.id}`">
          {{ statusName(g.source) }} · {{ statusName(g.status) }} · {{ when(g.grantedAt) }}
          {{ g.revokeReason ? `· ${g.revokeReason}` : '' }}
        </li>
      </ul>
      <button type="button" data-testid="user-grant" @click="openGrant">Cấp quyền tay</button>
      <h4>Đơn chuyển khoản</h4>
      <p v-if="detail.orders.length === 0">Chưa có.</p>
      <ul>
        <li v-for="o in detail.orders" :key="o.id">
          {{ o.code }} · {{ money(o.amount) }} · {{ statusName(o.status) }} · {{ when(o.createdAt) }}
        </li>
      </ul>
      <h4>Giao dịch Google Play</h4>
      <p v-if="detail.storePurchases.length === 0">Chưa có.</p>
      <ul>
        <li v-for="p in detail.storePurchases" :key="p.id" :data-testid="`purchase-${p.id}`">
          {{ p.tokenTail }} · {{ p.orderIdStore ?? '—' }} · {{ statusName(p.state) }} · {{ when(p.purchaseTime) }}
          <button type="button" :data-testid="`purchase-transfer-${p.id}`" @click="openTransfer(p)">
            Chuyển quyền
          </button>
        </li>
      </ul>
    </article>

    <ConfirmDialog
      v-if="action"
      :title="action === 'grant' ? 'Cấp quyền bỏ quảng cáo bằng tay' : 'Chuyển quyền Google Play'"
      label="Ghi chú"
      :action="action === 'grant' ? 'Cấp quyền' : 'Chuyển'"
      :busy="busy"
      :error="actionError"
      @confirm="run"
      @cancel="action = null"
    >
      <label v-if="action === 'transfer'" class="field">
        Mã tài khoản nhận (tra người dùng đó để lấy mã)
        <input v-model="toUserId" maxlength="36" data-testid="transfer-to" />
      </label>
    </ConfirmDialog>
  </section>
</template>

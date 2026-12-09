<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi, type BankTx, type Order } from '../api';
import { money, statusName, when } from '../format';
import ConfirmDialog from '../components/ConfirmDialog.vue';

const status = ref<'' | 'unmatched' | 'extra'>('');
const items = ref<BankTx[]>([]);
const error = ref('');
const loading = ref(false);

// Gán giao dịch chưa khớp vào một đơn: tìm đơn theo mã / email, chọn, xác nhận hai bước.
const assigning = ref<BankTx | null>(null);
const q = ref('');
const found = ref<Order[]>([]);
const searchError = ref('');
const target = ref<Order | null>(null);
const actionError = ref('');
const busy = ref(false);
const done = ref('');

async function load() {
  loading.value = true;
  const res = await adminApi.transactions(status.value || undefined);
  loading.value = false;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  error.value = '';
  items.value = res.data.items;
}

function startAssign(tx: BankTx) {
  assigning.value = tx;
  q.value = tx.matchedCode ?? '';
  found.value = [];
  searchError.value = '';
  done.value = '';
}

async function searchOrders() {
  const res = await adminApi.orders({ q: q.value.trim() || undefined });
  if (!res.ok) {
    searchError.value = res.message;
    return;
  }
  searchError.value = '';
  found.value = res.data.items;
}

function pick(order: Order) {
  target.value = order;
  actionError.value = '';
}

async function assign() {
  busy.value = true;
  const res = await adminApi.assign(assigning.value!.id, target.value!.id);
  busy.value = false;
  if (!res.ok) {
    actionError.value = res.message;
    return;
  }
  done.value = `Đã gán vào đơn ${target.value!.code}: ${statusName(res.data.status)}.`;
  target.value = null;
  assigning.value = null;
  await load();
}

onMounted(load);
</script>

<template>
  <section class="panel" data-testid="transactions">
    <h2>Giao dịch chưa khớp</h2>
    <label class="field">
      Loại
      <select v-model="status" data-testid="tx-status" @change="load">
        <option value="">Chưa khớp và chuyển thừa</option>
        <option value="unmatched">Chưa khớp</option>
        <option value="extra">Chuyển thừa / trùng</option>
      </select>
    </label>
    <p v-if="done" role="status" data-testid="tx-done">{{ done }}</p>
    <p v-if="error" class="error" role="alert" data-testid="tx-error">{{ error }}</p>
    <p v-else-if="!loading && items.length === 0" data-testid="tx-empty">Không có giao dịch nào cần xử lý.</p>
    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Lúc chuyển</th>
            <th>Số tiền</th>
            <th>Nội dung</th>
            <th>Mã tìm thấy</th>
            <th>Loại</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in items" :key="t.id" :data-testid="`tx-${t.id}`">
            <td>{{ when(t.transactionAt) }}</td>
            <td class="num">{{ money(t.amount) }}</td>
            <td>{{ t.content ?? '—' }}</td>
            <td>{{ t.matchedCode ?? '—' }}</td>
            <td>{{ statusName(t.status) }}</td>
            <td>
              <button
                v-if="t.status === 'unmatched'"
                type="button"
                :data-testid="`tx-assign-${t.id}`"
                @click="startAssign(t)"
              >
                Gán vào đơn
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <article v-if="assigning" class="detail" data-testid="assign-box">
      <h3>Gán {{ money(assigning.amount) }} vào đơn</h3>
      <form class="row" @submit.prevent="searchOrders">
        <label class="field">
          Mã đơn hoặc email
          <input v-model="q" type="search" maxlength="100" data-testid="assign-q" />
        </label>
        <button type="submit" class="primary" data-testid="assign-search">Tìm đơn</button>
        <button type="button" data-testid="assign-close" @click="assigning = null">Đóng</button>
      </form>
      <p v-if="searchError" class="error" role="alert" data-testid="assign-error">{{ searchError }}</p>
      <ul>
        <li v-for="o in found" :key="o.id">
          <button type="button" :data-testid="`assign-pick-${o.code}`" @click="pick(o)">
            {{ o.code }} · {{ o.email ?? '—' }} · {{ money(o.amount) }} · {{ statusName(o.status) }}
          </button>
        </li>
      </ul>
    </article>

    <ConfirmDialog
      v-if="target"
      :title="`Gán giao dịch vào đơn ${target.code}?`"
      action="Gán"
      :busy="busy"
      :error="actionError"
      @confirm="assign"
      @cancel="target = null"
    />
  </section>
</template>

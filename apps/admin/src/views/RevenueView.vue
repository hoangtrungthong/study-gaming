<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi, type RevenueRow } from '../api';
import { money, vnDate } from '../format';

const props = withDefaults(defineProps<{ now?: () => Date }>(), { now: () => new Date() });

const today = props.now();
const from = ref(`${vnDate(today).slice(0, 8)}01`);
const to = ref(vnDate(today));
const group = ref<'day' | 'month'>('day');
const rows = ref<RevenueRow[]>([]);
const error = ref('');

const params = computed(() => ({ from: from.value, to: to.value, group: group.value }));
const csvUrl = computed(() => adminApi.revenueCsvUrl(params.value));
const total = computed(() =>
  rows.value.reduce((sum, r) => ({ web: sum.web + r.webAmount, google: sum.google + r.googleEstimate }), {
    web: 0,
    google: 0,
  }),
);

async function load() {
  const res = await adminApi.revenue(params.value);
  if (!res.ok) {
    error.value = res.message;
    rows.value = [];
    return;
  }
  error.value = '';
  rows.value = res.data.items;
}

onMounted(load);
</script>

<template>
  <section class="panel" data-testid="revenue">
    <h2>Doanh thu</h2>
    <form class="row" @submit.prevent="load">
      <label class="field">Từ ngày <input v-model="from" type="date" required data-testid="revenue-from" /></label>
      <label class="field">Đến ngày <input v-model="to" type="date" required data-testid="revenue-to" /></label>
      <label class="field">
        Xem theo
        <select v-model="group" data-testid="revenue-group">
          <option value="day">Ngày</option>
          <option value="month">Tháng</option>
        </select>
      </label>
      <button type="submit" class="primary" data-testid="revenue-load">Xem</button>
      <a :href="csvUrl" download data-testid="revenue-csv">Tải CSV</a>
    </form>
    <p>Giờ Việt Nam. Tiền web là số thật nhận. Google Play là ước tính, số chính xác xem Play Console.</p>
    <p v-if="error" class="error" role="alert" data-testid="revenue-error">{{ error }}</p>
    <p v-else-if="rows.length === 0" data-testid="revenue-empty">Chưa có doanh thu trong khoảng này.</p>
    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kỳ</th>
            <th>Đơn web</th>
            <th>Tiền web</th>
            <th>Web hoàn tiền</th>
            <th>Google Play</th>
            <th>Ước tính Google</th>
            <th>Google hoàn / huỷ</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.period" :data-testid="`revenue-${r.period}`">
            <td>{{ r.period }}</td>
            <td class="num">{{ r.webOrders }}</td>
            <td class="num">{{ money(r.webAmount) }}</td>
            <td class="num">{{ r.webRefunded }}</td>
            <td class="num">{{ r.googlePurchases }}</td>
            <td class="num">{{ money(r.googleEstimate) }}</td>
            <td class="num">{{ r.googleVoided }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr data-testid="revenue-total">
            <th>Tổng</th>
            <td></td>
            <td class="num">{{ money(total.web) }}</td>
            <td></td>
            <td></td>
            <td class="num">{{ money(total.google) }}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

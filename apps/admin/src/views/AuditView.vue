<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi, type AuditRow } from '../api';
import { when } from '../format';

const TYPES = ['', 'order', 'bank_transaction', 'entitlement_grant', 'store_purchase', 'user'];

const targetType = ref('');
const targetId = ref('');
const items = ref<AuditRow[]>([]);
const error = ref('');

const json = (value: unknown) => (value == null ? '' : JSON.stringify(value));

async function load() {
  const res = await adminApi.audit({
    targetType: targetType.value || undefined,
    targetId: targetId.value.trim() || undefined,
  });
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  error.value = '';
  items.value = res.data.items;
}

onMounted(load);
</script>

<template>
  <section class="panel" data-testid="audit">
    <h2>Nhật ký</h2>
    <form class="row" @submit.prevent="load">
      <label class="field">
        Loại đối tượng
        <select v-model="targetType" data-testid="audit-type">
          <option v-for="t in TYPES" :key="t" :value="t">{{ t || 'Tất cả' }}</option>
        </select>
      </label>
      <label class="field">
        Mã đối tượng
        <input v-model="targetId" maxlength="64" data-testid="audit-id" />
      </label>
      <button type="submit" class="primary" data-testid="audit-load">Lọc</button>
    </form>
    <p v-if="error" class="error" role="alert" data-testid="audit-error">{{ error }}</p>
    <p v-else-if="items.length === 0" data-testid="audit-empty">Chưa có dòng nhật ký nào.</p>
    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Lúc</th>
            <th>Ai</th>
            <th>Hành động</th>
            <th>Đối tượng</th>
            <th>Trước → sau</th>
            <th>Lý do</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in items" :key="a.id" :data-testid="`audit-${a.id}`">
            <td>{{ when(a.createdAt) }}</td>
            <td>{{ a.actor }}</td>
            <td>{{ a.action }}</td>
            <td>{{ a.targetType }} {{ a.targetId }}</td>
            <td>
              <code>{{ json(a.before) }}</code> → <code>{{ json(a.after) }}</code>
            </td>
            <td>{{ a.reason ?? '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

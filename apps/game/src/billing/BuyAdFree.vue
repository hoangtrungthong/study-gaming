<script setup lang="ts">
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { settings } from '../settings';
import ParentGate from '../components/ParentGate.vue';
import { entitlement } from './entitlement';
import { buyGatePassed } from './offer';

// Màn "Bỏ quảng cáo" (design §4.2, Yêu cầu 7). Mầm, Chồi qua cổng phụ huynh trước (CC-16). Luồng mua theo bản build: bản
// web chuyển khoản (`WebPurchase.vue`), bản cửa hàng Google Play — nhánh kia bị Rollup bỏ hẳn (`__STORE_BUILD__`, CC-17,
// kiểm bằng `pnpm store:check`). Màn này không được có chữ nào riêng của một luồng.

const emit = defineEmits<{ back: [] }>();

const Flow = defineAsyncComponent(() =>
  __STORE_BUILD__
    ? import('./GooglePlayPurchase.vue').then((m) => m.default)
    : import('./WebPurchase.vue').then((m) => m.default),
);

const gate = ref(settings.ageGroup !== 'cay' && !buyGatePassed.value);
/** Đã bỏ quảng cáo từ trước khi mở màn: chỉ cảm ơn. Mở khoá ngay trên màn này thì luồng mua tự báo. */
const owned = entitlement.value.noAds;
const heading = ref<HTMLElement | null>(null);

function intro() {
  if (owned) void speaker.say([viSegment(phrases.buyThanks)]);
}

async function passGate() {
  gate.value = false;
  buyGatePassed.value = true;
  await nextTick();
  heading.value?.focus();
  intro();
}

onMounted(() => {
  if (!gate.value) intro();
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <main class="buy">
    <header class="bar">
      <button class="back" type="button" data-testid="buy-back" @click="emit('back')">← Quay lại</button>
      <h2 ref="heading" tabindex="-1">Bỏ quảng cáo</h2>
      <span></span>
    </header>
    <ParentGate v-if="gate" @pass="passGate" @cancel="emit('back')" />
    <section v-else class="body">
      <p v-if="owned" class="thanks" role="status" data-testid="buy-thanks">💛 {{ phrases.buyThanks }}</p>
      <template v-else>
        <p>{{ phrases.buyIntro }}</p>
        <Flow />
      </template>
    </section>
  </main>
</template>

<style scoped>
.buy {
  max-width: 640px;
  margin: 0 auto;
  padding: 16px;
  display: grid;
  gap: 16px;
}
.bar {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
}
.bar h2 {
  margin: 0;
  text-align: center;
}
.body {
  display: grid;
  gap: 12px;
  justify-items: center;
  text-align: center;
}
.thanks {
  font-size: 1.2rem;
  font-weight: 700;
}
</style>

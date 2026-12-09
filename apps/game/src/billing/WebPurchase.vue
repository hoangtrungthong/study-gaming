<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { apiFetch } from '../account/api';
import { account, openAccount } from '../account/session';
import { isOnline } from '../platform';
import { money, readSavedOrder } from './order';
import TransferOrder from './TransferOrder.vue';

// Luồng mua trên web (Yêu cầu 2, 7.2): giá web từ máy chủ, phải đăng nhập, rồi đơn chuyển khoản. Chỉ bản web nạp file này.

interface Offer {
  web: { amount: number; listPrice: number; launchUntil: string | null };
  transfer: boolean;
}

const online = ref(isOnline());
/** Đã có đơn chờ trên máy (xem lại được cả khi mất mạng), hoặc vừa bấm mua. */
const ordering = ref(readSavedOrder() !== null);
const offer = ref<Offer | null>(null);

const launchUntil = computed(() => {
  const until = offer.value?.web.launchUntil;
  return until ? new Date(Date.parse(until) - 1).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '';
});

const say = (text: string) => void speaker.say([viSegment(text)]);

async function loadOffer() {
  if (!online.value || offer.value || account.status !== 'signedIn') return;
  const res = await apiFetch<Offer>('/billing/offer');
  if (res.ok) offer.value = res.data;
}

const onOnline = () => {
  online.value = true;
  void loadOffer();
};
const onOffline = () => (online.value = false);

watch(
  () => account.status,
  () => void loadOffer(),
);

onMounted(() => {
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  if (!ordering.value) {
    if (!online.value) say(phrases.buyNeedsNetwork);
    else if (account.status !== 'signedIn') say(phrases.buySignInFirst);
    else say(phrases.buyIntro);
  }
  void loadOffer();
});

onBeforeUnmount(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
});
</script>

<template>
  <TransferOrder v-if="ordering" />
  <section v-else class="web" data-testid="web-purchase">
    <p v-if="!online" class="note" role="status" data-testid="buy-offline">{{ phrases.buyNeedsNetwork }}</p>
    <template v-if="account.status !== 'signedIn'">
      <p data-testid="buy-sign-in">{{ phrases.buySignInFirst }}</p>
      <button
        type="button"
        class="primary"
        data-testid="buy-sign-in-open"
        :disabled="!online"
        @click="openAccount({ reason: 'purchase' })"
      >
        Đăng nhập
      </button>
    </template>
    <template v-else-if="offer">
      <p class="price" data-testid="buy-price">
        <b>{{ money(offer.web.amount) }}</b>
        <s v-if="offer.web.amount < offer.web.listPrice">{{ money(offer.web.listPrice) }}</s>
      </p>
      <p v-if="launchUntil" data-testid="buy-launch">Giá ra mắt tới ngày {{ launchUntil }}</p>
      <button
        v-if="offer.transfer"
        type="button"
        class="primary"
        data-testid="buy-transfer"
        :disabled="!online"
        @click="ordering = true"
      >
        Mua bằng chuyển khoản
      </button>
      <p v-else class="note" data-testid="buy-unavailable">Chưa mở bán. Bạn quay lại sau nhé.</p>
    </template>
  </section>
</template>

<style scoped>
.web {
  display: grid;
  gap: 12px;
  justify-items: center;
}
button {
  min-height: 44px;
}
.price {
  font-size: 1.4rem;
  display: flex;
  gap: 12px;
  align-items: baseline;
  margin: 0;
}
.note {
  background: var(--sun-soft, #fff3c4);
  padding: 8px 12px;
  border-radius: 12px;
  margin: 0;
}
</style>

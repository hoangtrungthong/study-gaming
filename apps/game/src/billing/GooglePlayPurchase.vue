<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { account, openAccount } from '../account/session';
import { isOnline } from '../platform';
import { entitlement } from './entitlement';
import { buyNoAds, play, restorePlay } from './playStore';

// Bản cửa hàng (app Android): chỉ Google Play (Yêu cầu 4, 7.3). Không chữ nào về cách mua khác (CC-17).

const restoreResult = ref<'restored' | 'none' | null>(null);
const online = ref(isOnline());
const onOnline = () => (online.value = true);
const onOffline = () => (online.value = false);
const say = (text: string) => void speaker.say([viSegment(text)]);

watch(
  () => play.pending,
  (pending) => {
    if (pending) say(phrases.buyPending);
  },
);
watch(
  () => play.ownedByOther,
  (email) => {
    if (email !== null) say(phrases.buyOwnedByOther);
  },
);
watch(
  () => play.error,
  (error) => {
    if (error) say(phrases.buyFailed);
  },
);

watch(
  () => entitlement.value.noAds,
  (noAds) => {
    if (noAds) say(phrases.buyUnlocked);
  },
);

async function restore() {
  restoreResult.value = await restorePlay();
  say(restoreResult.value === 'restored' ? phrases.buyRestored : phrases.buyNothingToRestore);
}

onMounted(() => {
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  say(online.value ? phrases.buyIntro : phrases.buyNeedsNetwork);
});

onBeforeUnmount(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  speaker.stop();
});
</script>

<template>
  <section class="play" data-testid="play-purchase">
    <p v-if="entitlement.noAds" class="done" role="status" data-testid="play-unlocked">🎉 {{ phrases.buyUnlocked }}</p>
    <p v-if="!online" class="note" role="status" data-testid="buy-offline">{{ phrases.buyNeedsNetwork }}</p>
    <p v-if="!play.ready" data-testid="play-loading">Đang kết nối Google Play…</p>
    <template v-else>
      <p class="price" data-testid="play-price">{{ play.price ?? '' }}</p>
      <button
        type="button"
        class="primary"
        data-testid="play-buy"
        :disabled="!online || play.busy || play.pending || !play.price || entitlement.noAds"
        @click="buyNoAds"
      >
        Mua
      </button>
      <button type="button" data-testid="play-restore" :disabled="play.busy" @click="restore">
        Khôi phục giao dịch
      </button>
    </template>
    <p v-if="play.pending" class="note" role="status" data-testid="play-pending">{{ phrases.buyPending }}</p>
    <p v-if="play.ownedByOther !== null" class="note" role="status" data-testid="play-owned-other">
      {{ phrases.buyOwnedByOther }}<template v-if="play.ownedByOther"> ({{ play.ownedByOther }})</template>
    </p>
    <p v-if="play.error" class="note" role="alert" data-testid="play-error">{{ phrases.buyFailed }}</p>
    <p v-if="restoreResult" role="status" data-testid="play-restore-result">
      {{ restoreResult === 'restored' ? phrases.buyRestored : phrases.buyNothingToRestore }}
    </p>
    <p v-if="account.status !== 'signedIn'" class="hint" data-testid="play-sign-in">
      {{ phrases.buySignedElsewhere }}
      <button type="button" data-testid="play-sign-in-open" @click="openAccount({ reason: 'purchase' })">
        Đăng nhập
      </button>
    </p>
  </section>
</template>

<style scoped>
.play {
  display: grid;
  gap: 12px;
  justify-items: center;
  text-align: center;
}
.done {
  font-size: 1.3rem;
  font-weight: 700;
  margin: 0;
}
.price {
  font-size: 1.4rem;
  font-weight: 700;
  margin: 0;
}
button {
  min-height: 44px;
}
.note {
  background: var(--sun-soft, #fff3c4);
  padding: 8px 12px;
  border-radius: 12px;
  margin: 0;
}
</style>

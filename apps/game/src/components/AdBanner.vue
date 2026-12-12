<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { currentAdScreen } from '../ads/activity';
import { adService } from '../ads/adService';
import type { AdScreen } from '../ads/types';

// Khối quảng cáo trong trang (spec mvp-ads): banner ở bản đồ đảo (CC-5), hoặc khối web ở màn tổng kết thay cho toàn màn
// hình (CC-10, chỉ trên web). Chỉ gắn khi bộ luật cho phép; chưa gắn thì không chiếm chỗ. Đang nghe giải thích thì chờ đọc
// xong rồi mới gắn; mất mạng hoặc vừa mua gói bỏ quảng cáo thì gỡ; rời màn thì gỡ.
const props = defineProps<{ placement: 'banner' | 'interstitial'; screen: AdScreen }>();

const el = ref<HTMLElement | null>(null);
const shown = ref(false);
let remove: (() => void) | null = null;
let mounting = false;
let alive = true;

const decision = computed(() => adService.can(props.placement, props.screen));
const wanted = computed(
  () => (props.placement === 'banner' || adService.platform === 'web') && decision.value.allowed && !blocked.value,
);
/**
 * Gỡ khối đang hiện khi không còn được phép: mất mạng, cổng phụ huynh / Cài đặt chồng lên, đã mua, cấu hình tắt… Chỉ giữ khi
 * lý do là tạm thời (`busy`: đang đọc nhãn nút) hoặc `frequency` (khối tổng kết vừa được tính là một lần toàn màn hình).
 */
const blocked = computed(
  () =>
    !adService.state.online ||
    ['parent', 'settings'].includes(currentAdScreen()) ||
    !['ok', 'busy', 'frequency'].includes(decision.value.reason),
);

function unmountAd(): void {
  remove?.();
  remove = null;
  shown.value = false;
}

async function tryMount(): Promise<void> {
  if (!wanted.value || remove || mounting) return;
  mounting = true;
  const done = await adService.mountBanner(el.value!, props.placement, props.screen);
  mounting = false;
  // Rời màn, hoặc bị chặn (Cài đặt / cổng phụ huynh chồng lên, mất mạng…) trong lúc đang tải: gỡ ngay. Banner AdMob vẽ đè
  // cả WebView nên không được để lại trên cổng phụ huynh. Không xét `wanted`: khối tổng kết vừa gắn đã tính là một lần
  // (`frequency`) nên bộ luật thôi cho phép, nhưng khối vẫn được giữ.
  if (!alive || blocked.value) {
    done?.();
    return;
  }
  remove = done;
  shown.value = done !== null;
}

// Lần đầu thử sau khi gắn (lúc đã có `el`), sau đó mỗi khi bộ luật đổi ý (vd. đọc xong lời giải thích).
onMounted(() => void tryMount());
watch(wanted, () => void tryMount());
watch(blocked, (b) => {
  if (b) unmountAd();
});
onBeforeUnmount(() => {
  alive = false;
  unmountAd();
});
</script>

<template>
  <aside
    ref="el"
    class="ad-slot"
    :class="{ shown }"
    :data-testid="shown ? `ad-slot-${placement}` : undefined"
    :aria-label="shown ? 'Quảng cáo' : undefined"
    :aria-hidden="shown ? undefined : 'true'"
  ></aside>
</template>

<style scoped>
.ad-slot.shown {
  /* Cách nút chạm gần nhất ≥ 16px (CC-5): tránh bấm nhầm vào quảng cáo. */
  margin-top: 16px;
  width: 100%;
}
</style>

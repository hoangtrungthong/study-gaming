import type { AdProvider, BannerSlot } from '../types';

const SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export interface AdsenseEnv {
  /** `VITE_ADSENSE_CLIENT` (ca-pub-…). */
  client: string | undefined;
  /** `VITE_ADSENSE_SLOT_MAP`, `VITE_ADSENSE_SLOT_RESULT`. */
  slots: Record<BannerSlot, string | undefined>;
  /** Bản dev: `data-adtest="on"` để không tính lượt thật. */
  adtest: boolean;
}

/**
 * Nhà cung cấp web (CC-10): khối hiển thị AdSense thường, không Auto ads (không kiểm soát được vị trí). Script chỉ chèn ở lần
 * đầu được phép hiện (bộ luật đã từ chối khi offline), đúng 1 lần. Web chưa có quảng cáo có thưởng ở MVP; "toàn màn hình" ở
 * tổng kết là khối trong trang (`mountBanner(…, 'result')`).
 */
export function createAdsenseProvider(env: AdsenseEnv): AdProvider {
  let script: HTMLScriptElement | null = null;

  function ensureScript(client: string): void {
    if (script) return;
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `${SCRIPT_URL}?client=${encodeURIComponent(client)}`;
    s.addEventListener('error', () => {
      // Tải lỗi (mạng chập chờn, trình chặn quảng cáo): lần được phép sau chèn lại
      console.warn('[ads] Không tải được script AdSense.');
      s.remove();
      script = null;
    });
    script = s;
    document.head.append(s);
  }

  return {
    name: 'adsense',
    init: async () => {},
    applyTreatment: async () => {},
    consent: async () => true,
    showRewarded: async () => 'failed',
    showInterstitial: async () => {},
    async mountBanner(el, treatment, slot) {
      const slotId = env.slots[slot];
      if (!env.client || !slotId) {
        console.warn('[ads] Chưa đặt mã AdSense cho vị trí', slot);
        return () => {};
      }
      ensureScript(env.client);
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.dataset.adClient = env.client;
      ins.dataset.adSlot = slotId;
      ins.dataset.adFormat = 'auto';
      ins.dataset.fullWidthResponsive = 'true';
      if (env.adtest) ins.dataset.adtest = 'on';
      if (treatment.childDirected) ins.dataset.tagForAgeTreatment = '1';
      el.append(ins);
      try {
        const queue = (window.adsbygoogle ??= []);
        // Không cá nhân hoá (CK-5: mọi nhóm, kể cả Cây): AdSense đọc cờ này trên hàng đợi trước khi xin quảng cáo
        if (treatment.npa) (queue as unknown as { requestNonPersonalizedAds?: number }).requestNonPersonalizedAds = 1;
        queue.push({});
      } catch {
        console.warn('[ads] AdSense từ chối khối quảng cáo.');
      }
      return () => ins.remove();
    },
  };
}

export const adsenseProvider = createAdsenseProvider({
  client: import.meta.env.VITE_ADSENSE_CLIENT,
  slots: { map: import.meta.env.VITE_ADSENSE_SLOT_MAP, result: import.meta.env.VITE_ADSENSE_SLOT_RESULT },
  adtest: import.meta.env.DEV,
});

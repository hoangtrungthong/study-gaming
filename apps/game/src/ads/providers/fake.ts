import type { AdProvider, AdTreatment, RewardedOutcome } from '../types';

/** Một lần gọi nhà cung cấp giả, để E2E đọc (`window.__adsLog`). */
export interface FakeAdLog {
  type: 'init' | 'treatment' | 'rewarded' | 'interstitial' | 'banner';
  treatment: AdTreatment;
  slot?: string;
}

declare global {
  interface Window {
    __adsLog?: FakeAdLog[];
    /** E2E đặt `true` để quảng cáo có thưởng "không tải được". */
    __adsFakeFail?: boolean;
  }
}

function log(entry: FakeAdLog): void {
  (window.__adsLog ??= []).push(entry);
}

/** Lớp phủ giả kiểu quảng cáo toàn màn hình; bấm một nút thì gỡ và trả kết quả của nút. */
function overlay<T>(testId: string, title: string, buttons: { testId: string; label: string; value: T }[]): Promise<T> {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.dataset.testid = testId;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title);
    box.style.cssText =
      'position:fixed;inset:0;z-index:100;display:grid;place-content:center;gap:16px;background:#222;color:#fff;';
    const heading = document.createElement('p');
    heading.textContent = title;
    box.append(heading);
    for (const b of buttons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.testid = b.testId;
      button.textContent = b.label;
      button.style.cssText = 'min-height:48px;padding:0 24px;font:inherit;';
      button.addEventListener('click', () => {
        box.remove();
        resolve(b.value);
      });
      box.append(button);
    }
    document.body.append(box);
    box.querySelector('button')!.focus();
  });
}

/**
 * Nhà cung cấp giả, chỉ có trong bản build `ADS_PROVIDER=fake` (E2E): vẽ lớp phủ có `data-testid` thay cho quảng cáo thật.
 * Không bao giờ vào bản phát hành (nhánh hằng `__ADS_FAKE__`, `pnpm ads:check`).
 */
export const fakeProvider: AdProvider = {
  name: 'fake',
  init: async (treatment) => log({ type: 'init', treatment }),
  applyTreatment: async (treatment) => log({ type: 'treatment', treatment }),
  consent: async () => true,
  async showRewarded(treatment) {
    log({ type: 'rewarded', treatment });
    if (window.__adsFakeFail) return 'failed';
    return overlay<RewardedOutcome>('ad-fake-rewarded', 'Quảng cáo thử (có thưởng)', [
      { testId: 'ad-fake-rewarded-done', label: 'Xem xong', value: 'rewarded' },
      { testId: 'ad-fake-rewarded-close', label: 'Đóng sớm', value: 'closed' },
    ]);
  },
  async showInterstitial(treatment) {
    log({ type: 'interstitial', treatment });
    await overlay('ad-fake-interstitial', 'Quảng cáo thử (toàn màn hình)', [
      { testId: 'ad-fake-close', label: 'Đóng', value: undefined },
    ]);
  },
  async mountBanner(el, treatment, slot) {
    log({ type: 'banner', treatment, slot });
    const banner = document.createElement('div');
    banner.dataset.testid = 'ad-fake-banner';
    banner.dataset.slot = slot;
    banner.textContent = 'Quảng cáo thử';
    banner.style.cssText = 'min-height:50px;display:grid;place-items:center;background:#ddd;color:#333;';
    el.append(banner);
    return () => banner.remove();
  },
};

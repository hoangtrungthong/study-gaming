import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultConfig } from './remoteConfig';

// Bản app khi build với ADS_ENABLED=true ADS_PROVIDER=fake (như bản E2E): kiểm cách `adService` nối với cài đặt, hồ sơ,
// giọng đọc, mạng và kho Đèn Pin thật.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock('../platform');
  vi.resetModules();
  document.body.innerHTML = '';
});

describe('adService bật quảng cáo', () => {
  it('đọc cấu hình từ địa chỉ build, nhóm tuổi của hồ sơ; xem xong quảng cáo thì cộng thưởng', async () => {
    vi.stubGlobal('__ADS_ENABLED__', true);
    vi.stubGlobal('__ADS_FAKE__', true);
    vi.doMock('../platform', () => ({ isNativeApp: () => true, appPlatform: () => 'android' }));
    vi.stubEnv('VITE_ADS_CONFIG_URL', 'https://game.example/ads-config.json');
    const fetch = vi.fn(async () => new Response(JSON.stringify(defaultConfig())));
    vi.stubGlobal('fetch', fetch);
    vi.resetModules();
    const { adService } = await import('./adService');
    const { progress } = await import('../progress/store');
    const { settings } = await import('../settings');
    const { speaker } = await import('../audio');

    await adService.init();
    await vi.waitFor(() => expect(adService.can('rewarded', 'result', 'revive', 'm1').reason).toBe('age'));
    expect(fetch).toHaveBeenCalledWith('https://game.example/ads-config.json', expect.anything());

    progress.activeProfileId = 'p1';
    settings.ageGroup = 'choi';
    speaker.speaking.value = true;
    expect(adService.can('rewarded', 'result', 'revive', 'm1').reason).toBe('busy');
    // Lời mời không phải quảng cáo: lời đang đọc không chặn lời mời
    expect(adService.rewardOffer('revive', 'result', 'm1')).toBe('watch');
    speaker.speaking.value = false;

    const shown = adService.showRewarded('revive', 'result', 'm1');
    await vi.waitFor(() => expect(document.querySelector('[data-testid="ad-fake-rewarded-done"]')).not.toBeNull());
    document.querySelector<HTMLButtonElement>('[data-testid="ad-fake-rewarded-done"]')!.click();
    expect(await shown).toBe('granted');
    expect(adService.rewardOffer('revive', 'result', 'm1')).toBe('none');

    // Hồ sơ chép từ bản cũ, chưa chọn lại nhóm tuổi: coi như Mầm (CC-7)
    const { ageAnswers } = await import('../progress/ageAnswer');
    ageAnswers.markUnanswered('p1');
    expect(adService.can('rewarded', 'result', 'revive', 'm2').reason).toBe('age');
    ageAnswers.markAnswered('p1');
    expect(adService.can('rewarded', 'result', 'revive', 'm2').allowed).toBe(true);
    progress.activeProfileId = null;
    adService.dispose();
  });
});

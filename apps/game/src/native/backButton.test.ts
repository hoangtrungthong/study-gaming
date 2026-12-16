import { describe, expect, it } from 'vitest';
import { backAction, type AppScreen, type BackState } from './backButton';

const state = (screen: AppScreen, extra: Partial<BackState> = {}): BackState => ({
  screen,
  dialogOpen: false,
  inGame: false,
  hasScreenBack: false,
  ...extra,
});

describe('backAction (CC-11)', () => {
  it('hộp thoại đang mở thì đóng hộp thoại trước, ở mọi màn', () => {
    for (const screen of [
      'home',
      'island',
      'game',
      'settings',
      'picker',
      'profileForm',
      'intro',
      'credits',
      'account',
    ] as const) {
      expect(backAction(state(screen, { dialogOpen: true, inGame: true }))).toEqual({ action: 'close-dialog' });
    }
  });

  it('đang chơi thì tạm dừng và hỏi "Thoát ván này?"', () => {
    expect(backAction(state('game', { inGame: true }))).toEqual({ action: 'confirm-quit-game' });
  });

  it('ván đã xong thì về đảo', () => {
    expect(backAction(state('game'))).toEqual({ action: 'go', to: 'island' });
  });

  it('Đảo, Cài đặt về trang chủ', () => {
    expect(backAction(state('island'))).toEqual({ action: 'go', to: 'home' });
    expect(backAction(state('settings'))).toEqual({ action: 'go', to: 'home' });
  });

  it('góc Luyện Gõ về trang chủ (phase-2 design §2.1)', () => {
    expect(backAction(state('typing'))).toEqual({ action: 'go', to: 'home' });
    expect(backAction(state('typing', { dialogOpen: true }))).toEqual({ action: 'close-dialog' });
  });

  it('Nhà của Tomo về trang chủ; màn nhận đồ như nút "Để sau" của màn (phase-2 design §7.2)', () => {
    expect(backAction(state('house'))).toEqual({ action: 'go', to: 'home' });
    expect(backAction(state('house', { dialogOpen: true }))).toEqual({ action: 'close-dialog' });
    expect(backAction(state('decorReward', { hasScreenBack: true }))).toEqual({ action: 'screen-back' });
  });

  it('kết quả bài Thử vượt như nút "Bản đồ" của màn (engagement design §5)', () => {
    expect(backAction(state('skipResult', { hasScreenBack: true }))).toEqual({ action: 'screen-back' });
  });

  it('Bảng tuần về trang chủ (engagement design §7; Hạt: App đưa tiếp vào góc chữ cái)', () => {
    expect(backAction(state('weekBoard'))).toEqual({ action: 'go', to: 'home' });
  });

  it('trang chủ (và góc chữ cái của Hạt) thoát app, không hỏi', () => {
    expect(backAction(state('home'))).toEqual({ action: 'exit-app' });
    expect(backAction(state('abc'))).toEqual({ action: 'exit-app' });
  });

  it('màn hồ sơ / cảnh mở đầu: có nút quay lại thì làm như nút đó, không có thì thoát app', () => {
    for (const screen of ['picker', 'profileForm', 'intro', 'credits', 'account', 'parent', 'islandEnd'] as const) {
      expect(backAction(state(screen, { hasScreenBack: true }))).toEqual({ action: 'screen-back' });
      expect(backAction(state(screen))).toEqual({ action: 'exit-app' });
    }
  });
});

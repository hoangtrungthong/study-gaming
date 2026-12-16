/** Các màn của App.vue. */
export type AppScreen =
  | 'home'
  /** Góc chữ cái: trang chủ của hồ sơ Hạt (spec alphabet, design §8.1). */
  | 'abc'
  /** Góc Luyện Gõ (phase-2 design §2.1): dải bài, mở từ trang chủ (không phải Hạt). */
  | 'typing'
  | 'island'
  | 'game'
  | 'settings'
  | 'picker'
  | 'profileForm'
  | 'intro'
  | 'credits'
  | 'account'
  | 'buy'
  /** Góc phụ huynh (phase-2 design §8.1): mở từ lớp sau cổng của Cài đặt, luôn có nút quay lại Cài đặt. */
  | 'parent'
  /** Cảnh kết đảo "Bóng Quên làm bạn" (phase-2 P2-Q20, design §5.4): Back như nút Bỏ qua (về đảo). */
  | 'islandEnd'
  /** Nhà của Tomo (phase-2 design §7.2): mở từ trang chủ (không phải Hạt), Back về trang chủ. */
  | 'house'
  /** Màn nhận đồ cuối vùng (phase-2 design §7.2): Back như nút "Để sau" (về đảo). */
  | 'decorReward'
  /** Kết quả bài Thử vượt (engagement design §5): Back như nút "Bản đồ" (về đảo). */
  | 'skipResult'
  /** Bảng tuần (engagement design §7): mở từ trang chủ / góc chữ cái, Back về trang chủ (Hạt: góc chữ cái). */
  | 'weekBoard';

export interface BackState {
  screen: AppScreen;
  /** Đang mở hộp thoại / lớp phủ (lớp nghỉ, cổng phụ huynh, "Thoát ván này?", "Chơi tiếp", nhắc Safari). */
  dialogOpen: boolean;
  /** Đang ở giữa một lượt chơi (chưa có kết quả). */
  inGame: boolean;
  /** Màn đang hiện có nút quay lại / huỷ của riêng nó (chọn hồ sơ mở từ trang chủ, sửa hồ sơ, cảnh mở đầu xem lại). */
  hasScreenBack: boolean;
}

export type BackAction =
  | { action: 'close-dialog' }
  | { action: 'confirm-quit-game' }
  | { action: 'go'; to: 'home' | 'island' }
  | { action: 'screen-back' }
  | { action: 'exit-app' };

/**
 * Luật nút Back của Android (CC-11, design §7). Hộp thoại đóng trước; đang chơi thì hỏi "Thoát ván này?" (trẻ hay bấm nhầm,
 * không mất ván); ván xong thì về đảo (bài Luyện gõ: về góc Luyện Gõ, App lo); Đảo, Cài đặt về trang chủ; trang chủ thoát app. Màn chọn / tạo hồ sơ và cảnh mở đầu
 * (thêm sau CC-11), màn Tài khoản (mvp-accounts, luôn có nút quay lại): làm như nút quay lại của chính màn đó, không có nút thì
 * thoát app như trang chủ (CC-21). Màn Nguồn dữ liệu (CS-Q17) luôn có nút quay lại Cài đặt.
 */
export function backAction(state: BackState): BackAction {
  if (state.dialogOpen) return { action: 'close-dialog' };
  switch (state.screen) {
    case 'game':
      return state.inGame ? { action: 'confirm-quit-game' } : { action: 'go', to: 'island' };
    case 'island':
    case 'settings':
    // Góc Luyện Gõ mở từ trang chủ (phase-2 design §2.1)
    case 'typing':
    // Nhà của Tomo mở từ trang chủ hoặc từ màn nhận đồ (phase-2 design §7.2)
    case 'house':
    // Bảng tuần mở từ trang chủ hoặc góc chữ cái (engagement design §7)
    case 'weekBoard':
      return { action: 'go', to: 'home' };
    // Góc chữ cái của Hạt là trang chủ của hồ sơ đó (mvp-android CC-21)
    case 'home':
    case 'abc':
      return { action: 'exit-app' };
    default:
      return state.hasScreenBack ? { action: 'screen-back' } : { action: 'exit-app' };
  }
}

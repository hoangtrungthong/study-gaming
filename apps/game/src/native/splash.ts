/** Phần của plugin SplashScreen dùng ở đây; test truyền bản giả. */
export interface SplashLike {
  hide(): Promise<void>;
}

/**
 * Ẩn splash khi màn đầu đã vẽ (CC-13, Yêu cầu 8.2): chờ hai khung hình sau khi Vue gắn app (khung đầu tính bố cục, khung sau
 * đã lên màn), để không chớp màn trắng giữa splash và trang chủ. Lỗi ẩn thì thôi (splash của plugin vẫn tự tắt khi app chạy
 * tiếp), không chặn khởi động.
 */
export async function hideSplashAfterPaint(
  splash: SplashLike,
  frame: (cb: () => void) => void = (cb) => requestAnimationFrame(() => cb()),
): Promise<void> {
  await new Promise<void>((resolve) => frame(() => frame(resolve)));
  try {
    await splash.hide();
  } catch {
    // Không ẩn được splash: không ảnh hưởng việc chơi
  }
}

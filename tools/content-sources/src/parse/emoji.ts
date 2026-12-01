/** Bỏ ký tự chọn kiểu (VS15 / VS16) để so emoji có và không có U+FE0F như nhau. */
export function emojiKey(emoji: string): string {
  return emoji.replace(/[︎️]/g, '').trim();
}

/**
 * Đọc `emoji-test.txt` của Unicode: dòng `1F600 ; fully-qualified # 😀 E1.0 grinning face` → emoji → phiên bản emoji
 * (E1.0 → 1). Dùng để tìm emoji mới hơn Unicode 12 (máy cũ không hiện được).
 */
export function parseEmojiTest(text: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const [, emoji, version] of text.matchAll(/^[0-9A-F ]+;\s*[a-z-]+\s*#\s*(\S+)\s+E(\d+(?:\.\d+)?)\s/gm)) {
    const key = emojiKey(emoji!);
    if (!result.has(key)) result.set(key, Number(version));
  }
  return result;
}

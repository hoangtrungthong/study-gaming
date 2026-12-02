/**
 * Đọc trường `kVietnamese` trong `Unihan_Readings.txt`: dòng `U+6C34<TAB>kVietnamese<TAB>thuỷ`, nhiều âm ngăn bằng
 * khoảng trắng. Unihan không tách Hán Việt với Nôm nên chỉ dùng để kiểm chéo (CS-4).
 */
export function parseUnihanVietnamese(text: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    const [code, field, value] = line.trim().split('\t');
    if (field !== 'kVietnamese' || !code?.startsWith('U+') || !value) continue;
    result.set(String.fromCodePoint(parseInt(code.slice(2), 16)), value.split(' ').filter(Boolean));
  }
  return result;
}

// Kiểm dung lượng gói app (AAB / APK) so với ngưỡng (spec mvp-android, Yêu cầu 2.5, CC-7). Vượt ngưỡng thì báo lỗi: lúc đó
// cân nhắc chuyển âm thanh sang Play Asset Delivery (docs/mobile-app.md, mục "Dung lượng").
//
// Dùng: node scripts/check-app-size.mjs <đường dẫn .aab|.apk> [ngưỡng MB]   (mặc định 150 MB)
// Thoát 0 khi dưới ngưỡng, 1 khi vượt, 2 khi thiếu / sai đầu vào.

import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DEFAULT_LIMIT_MB = 150;
const MB = 1024 * 1024;

/**
 * @param {string[]} args tham số dòng lệnh (sau tên script)
 * @param {(path: string) => { size: number }} stat
 * @returns {{ code: 0 | 1 | 2, message: string }}
 */
export function checkAppSize(args, stat = statSync) {
  const [file, limitArg] = args;
  if (!file) return { code: 2, message: 'Thiếu đường dẫn file .aab / .apk.' };
  const limitMb = limitArg === undefined ? DEFAULT_LIMIT_MB : Number(limitArg);
  if (!Number.isFinite(limitMb) || limitMb <= 0) return { code: 2, message: `Ngưỡng không hợp lệ: ${limitArg}` };
  let size;
  try {
    size = stat(file).size;
  } catch {
    return { code: 2, message: `Không đọc được file: ${file}` };
  }
  const sizeMb = (size / MB).toFixed(1);
  if (size > limitMb * MB) {
    return {
      code: 1,
      message: `${file}: ${sizeMb} MB, vượt ngưỡng ${limitMb} MB. Xem docs/mobile-app.md (Play Asset Delivery).`,
    };
  }
  return { code: 0, message: `${file}: ${sizeMb} MB (ngưỡng ${limitMb} MB).` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { code, message } = checkAppSize(process.argv.slice(2));
  (code === 0 ? console.log : console.error)(message);
  process.exit(code);
}

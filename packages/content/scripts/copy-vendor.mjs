// Chép mã thư viện chép về (vendor/xiangqi) vào dist/ sau `tsc` (lệnh `build`). tsc chỉ dịch src/ và không bật allowJs,
// nên dist/src/board/rules/xiangqi.js nhập `../../../vendor/xiangqi/xiangqi.js` mà không có file đó (VENDOR.md, "Bản
// build cho Node"). Chép nguyên văn kèm LICENSE (BSD-2 đòi giữ giấy phép khi phát lại mã nguồn).
// Game / Vitest đọc nguồn qua điều kiện `source` nên Vite tự gói file này, không cần bước chép.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'vendor', 'xiangqi');
mkdirSync(out, { recursive: true });
for (const file of ['xiangqi.js', 'LICENSE']) {
  copyFileSync(join(root, 'vendor', 'xiangqi', file), join(out, file));
}

// Bản build cửa hàng (spec mvp-purchases, CC-17, design §4.3): app Android / iOS không được chứa chữ, mã hay đường dẫn nào của
// luồng chuyển khoản / VietQR / mã đơn (quy định Payments của Google Play, mục 3.1.1 của App Store). `__STORE_BUILD__` làm
// Rollup bỏ các nhánh đó.
//
// Dùng (ở gốc repo):
//   pnpm --filter @study/game exec vite build --mode capacitor --outDir dist-store
//   pnpm store:check [thư mục build]   (mặc định apps/game/dist-store)
// Bản iOS (phase-2 việc 20.5, Yêu cầu 10.3): sau `build:ios` (`cap sync ios` chép bản build vào project Xcode)
//   pnpm store:check --ios [thư mục]   (mặc định apps/game/ios/App/App/public)
// Thoát 0 khi sạch, 1 khi thấy chuỗi bị cấm, 2 khi không có thư mục build.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const ios = args.includes('--ios');
const dir = args.find((a) => a !== '--ios') ?? (ios ? 'apps/game/ios/App/App/public' : 'apps/game/dist-store');
const label = ios ? 'Bản iOS' : 'Bản build cửa hàng';

/** Chuỗi nhận diện luồng chuyển khoản: chữ giao diện (cả khoá âm thanh trong manifest), VietQR (GUID NAPAS), API đơn, khoá lưu đơn. */
const MARKERS = [
  /chuyển khoản/i,
  /VietQR/i,
  /A000000727/,
  /QRIBFTTA/,
  /qrPayload/,
  /billing\/orders/,
  /tomo\.order\.v1/,
];

if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(
    `Không thấy thư mục build '${dir}'. Build ${ios ? 'bản iOS (build:ios)' : 'bản cửa hàng'} trước (xem đầu file).`,
  );
  process.exit(2);
}

function* codeFiles(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* codeFiles(path);
    else if (/\.(m?js|html|json)$/.test(entry.name)) yield path;
  }
}

const found = [];
let scanned = 0;
for (const file of codeFiles(dir)) {
  scanned++;
  const raw = readFileSync(file, 'utf8');
  // HTML: chỉ xét thẻ <script>; trang tĩnh (chính sách quyền riêng tư) được nói về cách mua trên web
  const text = file.endsWith('.html') ? (raw.match(/<script\b[\s\S]*?<\/script>/gi) ?? []).join('\n') : raw;
  for (const marker of MARKERS) if (marker.test(text)) found.push(`${relative(dir, file)}: ${marker}`);
}

if (found.length > 0) {
  console.error(`${label} có mã chuyển khoản (CC-17):\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`Đạt (${ios ? 'bản iOS' : 'bản build cửa hàng'}): ${scanned} file trong ${dir} không có mã chuyển khoản.`);

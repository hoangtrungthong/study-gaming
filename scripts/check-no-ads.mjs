// Tầng 1 của quảng cáo (spec mvp-ads, Yêu cầu 1.4, CC-17): bản build tắt quảng cáo (ADS_ENABLED không đặt / khác `true`)
// không được chứa thư viện hay mã quảng cáo nào, kể cả nhà cung cấp giả của E2E.
//
// Dùng (ở gốc repo, sau `pnpm build`):  pnpm ads:check [thư mục build]   (mặc định apps/game/dist)
// Thoát 0 khi sạch, 1 khi thấy chuỗi quảng cáo, 2 khi không có thư mục build.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = process.argv[2] ?? 'apps/game/dist';

/** Chuỗi nhận diện: script AdSense, plugin AdMob của Capacitor, nhà cung cấp giả. */
const MARKERS = ['adsbygoogle', 'googlesyndication', 'AdMob', 'capacitor-community/admob', 'ad-fake-'];

if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(`Không thấy thư mục build '${dir}'. Chạy \`pnpm build\` trước.`);
  process.exit(2);
}

/** Mọi file mã trong bản build (JS, HTML, service worker). */
function* codeFiles(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* codeFiles(path);
    else if (/\.(m?js|html)$/.test(entry.name)) yield path;
  }
}

const found = [];
let scanned = 0;
for (const file of codeFiles(dir)) {
  scanned++;
  const raw = readFileSync(file, 'utf8');
  // HTML: chỉ xét thẻ <script> (mã); chữ của trang tĩnh như privacy.html được nhắc tên dịch vụ quảng cáo (mvp-accounts)
  const text = file.endsWith('.html') ? (raw.match(/<script\b[\s\S]*?<\/script>/gi) ?? []).join('\n') : raw;
  for (const marker of MARKERS) if (text.includes(marker)) found.push(`${relative(dir, file)}: ${marker}`);
}

if (found.length > 0) {
  console.error(`Bản build có mã quảng cáo (ADS_ENABLED phải khác "true"):\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`Đạt: ${scanned} file trong ${dir} không có mã quảng cáo.`);

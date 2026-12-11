// Đóng gói Twemoji cho emoji của bài học (ui-redesign Yêu cầu 5, UI-15): `pnpm twemoji`.
// Tải SVG còn thiếu từ bản Twemoji đã ghim vào một thư mục tạm mới (ngoài repo), kiểm từng file là SVG thuần rồi mới chép
// vào apps/game/public/emoji; xoá SVG không còn dùng. Không chạy gì từ file tải về.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EMOJI_PUBLIC_DIR,
  TWEMOJI_VERSION,
  planTwemoji,
  playerEmoji,
  svgProblem,
  twemojiCode,
  twemojiUrl,
} from '../src/emoji';

const dest = fileURLToPath(new URL(`../../../apps/game/${EMOJI_PUBLIC_DIR}/`, import.meta.url));
mkdirSync(dest, { recursive: true });

const byCode = new Map(playerEmoji().map((e) => [twemojiCode(e), e]));
const existing = readdirSync(dest)
  .filter((f) => f.endsWith('.svg'))
  .map((f) => f.slice(0, -4));
const plan = planTwemoji([...byCode.keys()], existing);

const errors: string[] = [];
if (plan.fetch.length) {
  const tmp = mkdtempSync(join(tmpdir(), 'twemoji-'));
  for (const code of plan.fetch) {
    const res = await fetch(twemojiUrl(code));
    if (!res.ok) {
      errors.push(`${byCode.get(code)} (${code}): Twemoji ${TWEMOJI_VERSION} không có (HTTP ${res.status})`);
      continue;
    }
    const text = await res.text();
    const problem = svgProblem(text);
    if (problem) {
      errors.push(`${byCode.get(code)} (${code}): ${problem}`);
      continue;
    }
    writeFileSync(join(tmp, `${code}.svg`), text, 'utf8');
  }
  for (const file of readdirSync(tmp)) copyFileSync(join(tmp, file), join(dest, file));
  rmSync(tmp, { recursive: true, force: true });
}
for (const code of plan.remove) rmSync(join(dest, `${code}.svg`));

const files = readdirSync(dest).filter((f) => f.endsWith('.svg'));
const bytes = files.reduce((sum, f) => sum + statSync(join(dest, f)).size, 0);
console.log(
  `Twemoji ${TWEMOJI_VERSION}: tải ${plan.fetch.length - errors.length}, xoá ${plan.remove.length}, ` +
    `đang có ${files.length} file, ${(bytes / 1024).toFixed(1)} KB ở ${dest}`,
);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

// Phông đóng gói sẵn (UI-5): Vite chép file .woff2 vào bản build, Workbox precache (`globPatterns` có woff2) nên chơi được
// khi không có mạng. Chỉ nạp những cỡ và bộ chữ giao diện dùng để giữ nhỏ bộ nhớ offline.
// Phông Latin: bộ `latin` + `vietnamese` (đủ dấu tiếng Việt: ă â đ ê ô ơ ư và năm dấu thanh).
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/vietnamese-600.css';
import '@fontsource/nunito/vietnamese-800.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/vietnamese-700.css';
import '@fontsource/baloo-2/vietnamese-800.css';
// Andika chỉ cho chữ tiếng Anh của trẻ nhỏ (chữ a, g một tầng như chữ viết tay), không cần dấu tiếng Việt.
import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/latin-700.css';
// Tiếng Nhật: bản chia theo `unicode-range` (đủ kana + kanji của phông); trình duyệt online chỉ tải phần cần.
import '@fontsource/m-plus-rounded-1c/500.css';
import '@fontsource/m-plus-rounded-1c/800.css';
// Ký hiệu quân cờ vua ♔…♟ (CH-Q34): nạp nguyên phần `symbols` (382 KB), không cắt, để không phụ thuộc phông của máy.
import '@fontsource/noto-sans-symbols-2/symbols-400.css';

/** Phông chữ Hán của quân cờ tướng (CH-Q32), đứng đầu `font-family` của quân. */
export const XIANGQI_FONT_FAMILY = 'Tomo Xiangqi';
/**
 * Đúng 18 chữ có trong file cắt `public/fonts/tomo-xiangqi.woff2` (cách cắt: `docs/ui-ux/board-fonts.md`): 14 chữ quân bộ
 * truyền thống (Đỏ 帥 仕 相 俥 傌 炮 兵, Đen 將 士 象 車 馬 砲 卒) và 楚 河 漢 界 của sông. Thêm chữ thì phải cắt lại file.
 */
export const XIANGQI_CHARS = '帥仕相俥傌炮兵將士象車馬砲卒楚河漢界';
/** Đường dẫn file phông (tính từ `BASE_URL`). File nằm trong `public/` nên precache theo `globPatterns` (woff2). */
export const XIANGQI_FONT_FILE = 'fonts/tomo-xiangqi.woff2';
const XIANGQI_STYLE_ID = 'tomo-xiangqi-font';

/**
 * Khối `@font-face` của phông chữ Hán cờ tướng. File cắt từ bản Bold nên khai nét 700. `unicode-range` chỉ gồm 18 chữ:
 * chữ khác rơi về phông kế tiếp. `font-display: block` vì phông dự phòng của máy có thể thiếu 傌, hiện ô trống còn hơn.
 */
export function xiangqiFontFace(base: string): string {
  const range = [...XIANGQI_CHARS].map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase()}`).join(',');
  return (
    `@font-face{font-family:"${XIANGQI_FONT_FAMILY}";font-style:normal;font-weight:700;font-display:block;` +
    `src:url("${base}${XIANGQI_FONT_FILE}") format("woff2");unicode-range:${range}}`
  );
}

/** Gắn `@font-face` của phông cờ tướng vào trang một lần (file ở `public/` nên đường dẫn phải theo `BASE_URL`). */
export function installXiangqiFont(doc: Document, base: string): void {
  if (doc.getElementById(XIANGQI_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = XIANGQI_STYLE_ID;
  style.textContent = xiangqiFontFace(base);
  doc.head.append(style);
}

// Môi trường không có DOM (Node, dựng sẵn trang) thì bỏ qua.
if (typeof document !== 'undefined') installXiangqiFont(document, import.meta.env.BASE_URL);

/** Chờ phông của canvas tối đa chừng này (mạng chậm lần đầu): quá giờ thì vẫn dựng cảnh bằng phông dự phòng. */
export const CANVAS_FONT_WAIT_MS = 1500;

/**
 * Chờ phông mà cảnh Phaser dùng (FONT.canvas) nạp xong trước khi dựng cảnh: canvas không vẽ lại chữ khi phông tới muộn,
 * và cỡ hạt mưa / ngôi sao tính theo bề rộng chữ lúc vẽ. Nạp cả nét đậm (chữ chính) lẫn nét thường (dòng phụ). Không có
 * `document.fonts`, nạp lỗi hay quá `CANVAS_FONT_WAIT_MS` thì vẫn chơi bằng phông dự phòng.
 */
export async function canvasFontsReady(
  sample: string,
  fonts: FontFaceSet | null = document.fonts ?? null,
  waitMs = CANVAS_FONT_WAIT_MS,
): Promise<void> {
  if (!fonts) return;
  const faces = [
    '700 24px "Nunito"',
    '400 24px "Nunito"',
    '700 24px "M PLUS Rounded 1c"',
    '400 24px "M PLUS Rounded 1c"',
  ];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, waitMs)));
  const loaded = Promise.all(faces.map((font) => fonts.load(font, sample))).then(() => undefined);
  await Promise.race([loaded, timeout]).catch(() => undefined);
  clearTimeout(timer);
}

/** Đoạn chữ mẫu để nạp đúng phần phông của đảo (lát kana / kanji, dấu tiếng Việt của dòng nghĩa). */
export function canvasSample(deck: { items: readonly { term: string; reading?: string }[] }): string {
  return `${deck.items.map((i) => `${i.term}${i.reading ?? ''}`).join('')} Tiếng Việt`;
}

export interface FontCredit {
  family: string;
  /** Dùng cho phần nào của giao diện. */
  use: string;
  author: string;
  license: string;
  licenseUrl: string;
}

const OFL = { license: 'SIL Open Font License 1.1', licenseUrl: 'https://openfontlicense.org' } as const;

/** Ghi công phông ở màn "Nguồn dữ liệu" (giấy phép OFL: giữ tên tác giả và giấy phép khi phân phối lại phông). */
export const FONT_CREDITS: readonly FontCredit[] = [
  { family: 'Nunito', use: 'chữ thân', author: 'The Nunito Project Authors', ...OFL },
  { family: 'Baloo 2', use: 'tiêu đề', author: 'The Baloo 2 Project Authors (Ek Type)', ...OFL },
  { family: 'Andika', use: 'chữ tiếng Anh cho Hạt, Mầm', author: 'SIL International', ...OFL },
  { family: 'M PLUS Rounded 1c', use: 'chữ tiếng Nhật', author: 'The Rounded M+ Project Authors', ...OFL },
  { family: 'Noto Sans Symbols 2', use: 'quân cờ vua', author: 'The Noto Project Authors', ...OFL },
  { family: 'Noto Sans TC', use: 'chữ quân cờ tướng (bản cắt 18 chữ)', author: 'Adobe', ...OFL },
];

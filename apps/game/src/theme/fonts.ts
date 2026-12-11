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
];

import type { AgeGroup } from '@study/content';

/**
 * Token giao diện theo hướng A "Đảo Giấy Thủ Công" (spec ui-redesign UI-1, audit 2026-12-10 §5). Bản CSS ở `tokens.css`
 * (biến `--<tên-kebab>`); test `tokens.test.ts` giữ hai bản khớp nhau. Cảnh Phaser không đọc được biến CSS nên lấy màu ở đây.
 *
 * Tỉ lệ tương phản (đã tính): `ink` trên `bg` 12,2:1, trên `paper` 13,5:1; `inkSoft` trên `paper` 6,96:1; chữ trắng trên
 * `primary` 5,39:1, trên `berry` 4,54:1, trên `sea` 5,6:1; `edge` và `starEdge` ≥ 3:1 trên nền sáng (ranh giới thành phần).
 */
export const COLOR = {
  /** Nền trời của trang. */
  bg: '#ddf1f7',
  /** Bề mặt giấy (thẻ, bảng). */
  paper: '#fff8ec',
  /** Bề mặt trắng (ô nhập, khung vẽ). */
  surface: '#ffffff',
  /** Chữ / biểu tượng trên nền màu đậm (`primary`, `sea`, `success`, `berry`). */
  onColor: '#ffffff',
  ink: '#1f2a44',
  inkSoft: '#4a5670',
  /** Nút chính (lá đậm) và mép dưới của nó. */
  primary: '#187a41',
  primaryLip: '#0f5a2f',
  /** Biển: phần tử đang chọn, nút phụ. */
  sea: '#2f6f8f',
  sea50: '#e8f3f8',
  sea200: '#bcd9e6',
  sand: '#f6ecd5',
  sun: '#ffc83d',
  sunSoft: '#fdeec3',
  leaf: '#5aa469',
  leafSoft: '#e1f2e3',
  success: '#187a41',
  berry: '#d2405a',
  /** Chữ báo sai / cảnh báo (≥ 4,5:1 trên mọi nền sáng, kể cả `errorSoft` và `bg`). */
  errorText: '#b23a28',
  errorSoft: '#fdecea',
  /** Mép giấy / viền thẻ. */
  edge: '#8c7650',
  starEdge: '#9a5b00',
  starOff: '#6f8793',
  /** Xám cho phần bị khoá / tắt. */
  gray50: '#eef1f3',
  gray100: '#e4e8ea',
  gray200: '#d5dde1',
  gray300: '#b8c4cc',
  /** Màu ba đảo (ink trên cả ba ≥ 7,28:1) và bản nhạt cho chuyển màu. */
  islandEn: '#ffb547',
  islandEnSoft: '#ffe2b0',
  islandJa: '#ff9db3',
  islandJaSoft: '#ffd9e2',
  islandIt: '#5ccfb8',
  islandItSoft: '#c6f0e7',
  /** Trời của Mưa Chữ (trên xuống) và hạt mưa. */
  sky200: '#cfe7f3',
  sky50: '#eef7fb',
  sky400: '#7fb7d6',
  meadow: '#e6f2df',
  /** Trời đêm của Hứng Sao (trên xuống). */
  night900: '#1f3b63',
  night700: '#3d5f8f',
  night500: '#6b8fbf',
  /** Cảnh bão của phần mở đầu. */
  storm: '#8a9aa6',
  stormSoft: '#c9d2d8',
} as const;

export type ColorToken = keyof typeof COLOR;

/** Đổi `#rrggbb` sang số `0xrrggbb` mà Phaser dùng cho hình. */
export function phaserColor(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}

/** Thời lượng chuyển động (ms) và đường cong, theo audit §5 hướng A. */
export const MOTION = {
  press: 90,
  appear: 180,
  correct: 320,
  star: 260,
  starStagger: 180,
  screen: 240,
  /** `prefers-reduced-motion`: chỉ đổi độ mờ trong thời lượng này. */
  reduced: 120,
} as const;

/** Phông chữ (UI-5), đóng gói ở `fonts.ts`. Chữ Nhật lẫn trong dòng tiếng Việt rơi xuống M PLUS Rounded 1c. */
export const FONT = {
  body: "'Nunito', 'M PLUS Rounded 1c', system-ui, sans-serif",
  display: "'Baloo 2', 'Nunito', 'M PLUS Rounded 1c', system-ui, sans-serif",
  ja: "'M PLUS Rounded 1c', 'Nunito', sans-serif",
  /** Chữ tiếng Anh của Hạt, Mầm. */
  littleEn: "'Andika', 'Nunito', sans-serif",
  /** Cảnh Phaser vẽ cả chữ Nhật lẫn chữ Việt trên cùng một canvas. */
  canvas: '"Nunito", "M PLUS Rounded 1c", sans-serif',
} as const;

export interface Density {
  /** Vùng chạm tối thiểu của nút chính, px. */
  touch: number;
  /** Hệ số cỡ chữ so với Chồi. */
  typeScale: number;
}

/** Ba mật độ theo nhóm tuổi (UI-7): Hạt, Mầm dùng mật độ trẻ nhỏ; Chồi là gốc; Cây gọn. */
export const DENSITY: Record<AgeGroup, Density> = {
  hat: { touch: 80, typeScale: 1.25 },
  mam: { touch: 80, typeScale: 1.25 },
  choi: { touch: 64, typeScale: 1 },
  cay: { touch: 48, typeScale: 0.95 },
};

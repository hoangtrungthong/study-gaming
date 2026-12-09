// Khai kiểu cho phần dùng của thư viện `qrcode` (MIT, CC-4) — không thêm gói @types.
declare module 'qrcode' {
  export function toString(
    text: string,
    options: { type: 'svg'; margin?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' },
  ): Promise<string>;
}

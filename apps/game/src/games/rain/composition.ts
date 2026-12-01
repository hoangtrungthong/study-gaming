import type { SpeechLang } from '@study/content';

/**
 * Bộ gõ đang soạn chữ (gạch chân) có nên chặn chấm không (Yêu cầu 4.2, 4.3). Chỉ tiếng Nhật: chữ đang soạn còn có thể đổi
 * (かな → 漢字), chấm sớm sẽ sai. Gboard soạn cả chữ Latin bằng composition, nên với tiếng Anh / IT phải chấm ngay khi gõ xong
 * chữ cuối, không chờ dấu cách hay OK. Mọi chế độ của Mưa Chữ đều gõ từ bằng ngôn ngữ của bộ bài (`RainGame.submit`), nên
 * chỉ cần ngôn ngữ đó.
 */
export function blocksWhileComposing(termLang: SpeechLang): boolean {
  return termLang === 'ja';
}

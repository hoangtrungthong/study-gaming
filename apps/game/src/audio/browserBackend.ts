import type { SpeechLang } from '@study/content';
import { ACCENT_TAG, DEFAULT_ENGLISH_ACCENT, type EnglishAccent } from './accent';
import type { SpeakerBackend } from './speaker';

const BCP47: Record<SpeechLang, string> = { vi: 'vi-VN', en: 'en-US', ja: 'ja-JP' };

/**
 * Phát file bằng <audio>, dự phòng bằng giọng đọc của trình duyệt/hệ điều hành. `getEnglishAccent`: giọng tiếng Anh đang
 * chọn trong cài đặt, để giọng máy tiếng Anh ưu tiên `en-GB` hoặc `en-US`.
 */
export function createBrowserBackend(
  getEnglishAccent: () => EnglishAccent = () => DEFAULT_ENGLISH_ACCENT,
): SpeakerBackend {
  let audio: HTMLAudioElement | null = null;
  let finishCurrent: (() => void) | null = null;

  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  // Chrome trả danh sách rỗng ở lần gọi đầu; gọi sớm để danh sách sẵn sàng khi cần đọc.
  synth?.getVoices();

  function pickVoice(lang: SpeechLang, localOnly: boolean): SpeechSynthesisVoice | undefined {
    const tag = (lang === 'en' ? ACCENT_TAG[getEnglishAccent()] : BCP47[lang]).toLowerCase();
    const voices = synth?.getVoices() ?? [];
    const code = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
    const exact = (v: SpeechSynthesisVoice) => code(v) === tag;
    const sameLang = (v: SpeechSynthesisVoice) => exact(v) || code(v).startsWith(`${lang}-`);
    // Giọng online chỉ dùng khi đang có mạng và chữ không riêng tư: giọng online gửi chữ lên máy chủ của hãng (biệt danh
    // không được rời máy, CC-3).
    const online = (v: SpeechSynthesisVoice) => navigator.onLine && !localOnly && !v.localService;
    // Thứ tự ưu tiên: giọng chạy trên máy (không cần mạng) đứng trước đúng accent (en-GB / en-US), rồi tới giọng online.
    const order = [
      (v: SpeechSynthesisVoice) => v.localService && exact(v),
      (v: SpeechSynthesisVoice) => v.localService && sameLang(v),
      (v: SpeechSynthesisVoice) => online(v) && exact(v),
      (v: SpeechSynthesisVoice) => online(v) && sameLang(v),
    ];
    for (const test of order) {
      const found = voices.find(test);
      if (found) return found;
    }
    return undefined;
  }

  return {
    playFile(url, rate) {
      return new Promise<boolean>((resolve) => {
        audio = new Audio(url);
        audio.playbackRate = rate;
        // Bị dừng giữa chừng vẫn tính là đã phát, để không đọc lại bằng giọng máy.
        finishCurrent = () => resolve(true);
        audio.onended = () => resolve(true);
        audio.onerror = () => resolve(false);
        audio.play().catch(() => resolve(false));
      });
    },
    speakSystem(segment, rate, localOnly = false) {
      const voice = pickVoice(segment.lang, localOnly);
      if (!synth || !voice) return Promise.resolve(false);
      return new Promise<boolean>((resolve) => {
        const u = new SpeechSynthesisUtterance(segment.text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = rate;
        finishCurrent = () => resolve(true);
        u.onend = () => resolve(true);
        u.onerror = () => resolve(true);
        synth.speak(u);
      });
    },
    stop() {
      if (audio) {
        audio.onended = null;
        audio.pause();
        audio = null;
      }
      synth?.cancel();
      finishCurrent?.();
      finishCurrent = null;
    },
  };
}

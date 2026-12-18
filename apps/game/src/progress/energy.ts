import { computed, ref } from 'vue';
import {
  ENERGY_MAX,
  energyActive,
  energyLevel,
  findLevel,
  islandOf,
  lampsNow,
  minutesToNextLamp,
  numberSegments,
  parseReviewId,
  phrases,
  viSegment,
  type SpeechSegment,
} from '@study/content';
import type { EnergyNote } from '../components/nextStep';
import { settings } from '../settings';
import { now } from './clock';
import { islandStates } from './map';
import { activeDoc } from './store';

/**
 * Đèn Năng Lượng trên app (engagement Yêu cầu 4, design §6). Luật đèn nằm ở `@study/content` (`progress/energy.ts`); file
 * này nối luật với hồ sơ đang chơi: đèn có bật không, còn mấy đèn, màn nào bị chặn, lời Tomo đọc.
 */

/**
 * Mốc để đèn tự sáng lại theo giờ: `EnergyLamps` (luôn hiện cùng lời nhắc hết đèn) gọi `tickEnergy` mỗi lúc khi còn trên màn.
 * Chỉ đổi khi số đèn thật sự đổi, để màn đang hiện (bảng kết quả, "Màn tiếp") không tính lại vô ích.
 */
const clock = ref(0);
let ticked = -1;
export function tickEnergy(): void {
  const n = lampsNow(activeDoc.value?.energy, now());
  if (n === ticked) return;
  ticked = n;
  clock.value = now().getTime();
}

/** Hồ sơ đang chơi có Đèn Năng Lượng không (chỉ Cây, bố mẹ chưa tắt). */
export const energyOn = computed(() => activeDoc.value !== null && energyActive(settings.ageGroup, settings));

/** Đang chơi màn có tính đèn: thanh đầu trò hiện đèn. App đặt khi mở lượt chơi. */
export const playingLamps = ref(false);

/** Số đèn còn bây giờ. Gọi trong `computed` / template thì cập nhật theo hồ sơ và theo `tickEnergy`. */
export function lampsLeft(): number {
  void clock.value;
  return lampsNow(activeDoc.value?.energy, now());
}

/** Cây đang hết đèn: trang chủ và bản đồ hiện lời nhắc ôn. */
export const lampsEmpty = computed(() => energyOn.value && lampsLeft() === 0);

/**
 * Hết đèn thì chỉ chặn màn chưa xong (chốt 2026-12-15): màn đang mở, màn đã vượt, màn trùm chưa thắng. Màn đã xong chơi lại
 * được; ôn tập, Chơi tự do, Luyện gõ, Thử vượt không bị chặn (mã của chúng không phải màn của vùng).
 */
export function energyBlocks(levelId: string): boolean {
  if (!energyOn.value || !energyLevel(levelId) || lampsLeft() > 0) return false;
  const { region } = findLevel(levelId)!;
  return islandStates(islandOf(region)).levels[levelId]?.state !== 'done';
}

/** Lời Tomo khi chạm đèn: còn mấy đèn, bao lâu nữa có đèn mới, cách nạp đầy. */
export function lampsSpeech(): SpeechSegment[] {
  const n = lampsLeft();
  if (n >= ENERGY_MAX) return [viSegment(phrases.energyFull), viSegment(phrases.energyExplain)];
  const minutes = minutesToNextLamp(activeDoc.value?.energy, now())!;
  const next = [viSegment(phrases.energyNext), ...numberSegments(minutes), viSegment(phrases.energyMinutes)];
  if (n === 0) return [viSegment(phrases.energyEmpty), ...next];
  return [
    viSegment(phrases.energyHave),
    ...numberSegments(n),
    viSegment(phrases.energyUnit),
    ...next,
    viSegment(phrases.energyExplain),
  ];
}

export type { EnergyNote };

/** So số đèn trước / sau khi ghi lượt `levelId`. Đèn không đổi thì không có lời báo. */
export function energyChange(levelId: string, before: number, after: number): EnergyNote | null {
  if (after < before) return { kind: 'lost', lost: before - after, left: after };
  if (after > before && parseReviewId(levelId)?.part === 1) return { kind: 'refilled' };
  return null;
}

/** Chữ trên bảng kết quả, cùng lời với `energyNoteSpeech`. */
export function energyNoteText(note: EnergyNote): string {
  if (note.kind === 'refilled') return phrases.energyRefilled;
  const lost = `${phrases.energyLost} ${note.lost} ${phrases.energyUnit}`;
  // Hết đèn thì báo luôn lời nhắc, không đọc "còn không đèn"
  return note.left === 0
    ? `${lost} ${phrases.energyEmpty}`
    : `${lost} ${phrases.energyHave} ${note.left} ${phrases.energyUnit}`;
}

/** Lời Tomo đọc lời báo đèn trên bảng kết quả. */
export function energyNoteSpeech(note: EnergyNote): SpeechSegment[] {
  if (note.kind === 'refilled') return [viSegment(phrases.energyRefilled)];
  const lost = [viSegment(phrases.energyLost), ...numberSegments(note.lost), viSegment(phrases.energyUnit)];
  if (note.left === 0) return [...lost, viSegment(phrases.energyEmpty)];
  return [...lost, viSegment(phrases.energyHave), ...numberSegments(note.left), viSegment(phrases.energyUnit)];
}

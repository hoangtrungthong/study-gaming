import { computed, readonly, ref } from 'vue';
import { playPaused } from '../progress/playTime';

const held = ref(false);

/** App giữ trò đứng yên: đang hỏi "Thoát ván này?" (nút Back, CC-11) hoặc chờ "Chơi tiếp" sau khi app bị ẩn (design §5). */
export const gameHeld = readonly(held);

export function holdGame(value: boolean): void {
  held.value = value;
}

/**
 * Trò có vòng lặp thời gian (Mưa Chữ, Hứng Sao) đọc cờ này để dừng rơi: lớp nghỉ / cổng phụ huynh (`playPaused`) hoặc App
 * đang giữ trò (`gameHeld`).
 */
export const gamePaused = computed(() => playPaused.value || held.value);

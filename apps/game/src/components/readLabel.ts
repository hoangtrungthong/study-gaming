import { speaker } from '../audio';

/**
 * Nhóm Mầm "đọc tên rồi mới làm" (Yêu cầu 11.2): gọi `say` (đọc tên nút / tên hồ sơ), chờ đọc xong, tối đa `maxMs` để giọng
 * hỏng không giữ bé chờ. Trả `false` khi lời đó bị một lời khác cắt (bé bấm một nút biết nói khác, hoặc màn bị rời và dừng
 * đọc): khi đó lần bấm sau cùng thắng, người gọi bỏ việc đang chờ thay vì làm luôn.
 */
export async function readLabel(say: () => Promise<void>, maxMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const said = say();
  const turn = speaker.turn;
  await Promise.race([said, new Promise((resolve) => (timer = setTimeout(resolve, maxMs)))]);
  clearTimeout(timer);
  return speaker.turn === turn;
}

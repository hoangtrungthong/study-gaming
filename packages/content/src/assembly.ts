import itAssembly from '../data/assembly/it.json' with { type: 'json' };
import { draftRegionsShown } from './regions.js';
import type { AssemblyBoard, AssemblyFile, Level, Subject } from './types.js';

/** Hình máy của Phòng Lắp Máy theo môn (phase-2 design §4.2, I4): chỉ IT. */
export const assemblies: Partial<Record<Subject, AssemblyFile>> = { it: itAssembly as AssemblyFile };

/**
 * Cỡ một ô trên hình máy, % của khung (màn vẽ ô đúng cỡ này): tâm ô phải cách mép ít nhất nửa ô, hai ô không chồng nhau.
 * Mỗi hình máy cần ít nhất `minSlots` ô (Mầm lắp 3 linh kiện).
 */
export const ASSEMBLY_SLOT = { width: 18, height: 22, minSlots: 3 } as const;

/** Người chơi thấy file hình máy: đã duyệt (thiếu `status` là `reviewed`), hoặc đang xem trước bản nháp. */
export function assemblyShown(file: AssemblyFile): boolean {
  return draftRegionsShown() || (file.status ?? 'reviewed') === 'reviewed';
}

/** Hình máy của màn Phòng Lắp Máy; file còn `draft` (trừ xem trước) hoặc mã không có thì `undefined`. */
export function levelBoard(
  subject: Subject,
  level: Level,
  files: Partial<Record<Subject, AssemblyFile>> = assemblies,
): AssemblyBoard | undefined {
  const file = files[subject];
  if (!file || !assemblyShown(file)) return undefined;
  return file.boards.find((b) => b.id === level.board);
}

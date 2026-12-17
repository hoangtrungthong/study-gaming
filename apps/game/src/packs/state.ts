import type { CatalogEntry, DayKey, Iso, Subject } from '@study/content';
import { PACKS_BOOTING_KEY, PACKS_STATE_KEY } from './constants';

/**
 * Trạng thái một gói trên máy: `active` đang bật; `disabled` máy đã tắt vì làm app lỗi lúc khởi động (không tải lại);
 * `bundled` app đã đóng gói mọi vùng của gói, tệp đã xoá (không tải lại).
 */
export type PackStatus = 'active' | 'disabled' | 'bundled';

/** Một gói đã cài (design §8.6 bước 6). */
export interface InstalledPack {
  id: string;
  seq: number;
  subject: Subject;
  installedAt: Iso;
  /** Vùng của gói (tên tiếng Việt cho danh sách ở Góc phụ huynh). */
  regions: { id: string; titleVi: string }[];
  requires: string[];
  status: PackStatus;
  /** Tomo đã báo nội dung mới ở trang chủ (mỗi gói một lần, CP-Q12). */
  announced: boolean;
}

/**
 * Gói máy đã từ chối (không hợp với bản app, ký sai, tệp sai, nội dung sai): không tải lại chừng nào dòng danh mục (`id`, `seq`,
 * `size`) và bản app (`app`, `appContentKey`) chưa đổi. Sửa gói = xuất gói mới (mã gói mới, đợt mới: lệnh `pack` không cho dùng
 * lại mã đợt), máy tải gói mới như mọi gói khác; bản app mới thì máy thử lại gói đã từ chối.
 */
export interface RejectedPack {
  id: string;
  seq: number;
  size: number;
  app: string;
}

/** Lần tải tự động gần nhất của một gói bị mất mạng / lỗi bộ nhớ giữa chừng: lượt tự động thử lại gói đó tối đa một lần mỗi ngày. */
export interface TriedPack {
  id: string;
  day: DayKey;
}

/** `tomo.packs.v1`. */
export interface PacksState {
  v: 1;
  packs: InstalledPack[];
  /** Gói có trong danh mục mà máy chưa tải (Góc phụ huynh ghi cỡ, SP-3). */
  pending: CatalogEntry[];
  /** Ngày kiểm danh mục gần nhất: tối đa một lần mỗi ngày (design §8.6 bước 1). */
  lastCheck?: DayKey;
  /** `issuedAt` của danh mục đã nhận gần nhất: danh mục cũ hơn bị bỏ (chống phát lại để gỡ lệnh thu hồi). */
  catalogIssuedAt?: Iso;
  /** `keyId` của danh mục đó: danh mục ký bằng khoá khác và cho khoá này thôi dùng thì được nhận dù `issuedAt` cũ hơn. */
  catalogKeyId?: string;
  /** Khoá đã thôi tin (`retiredKeys` của các danh mục đã nhận, CP-Q3). */
  retiredKeys: string[];
  /** Gói đã từ chối, không tải lại (xem `RejectedPack`). */
  rejected: RejectedPack[];
  /** Gói tải dở vì mất mạng (xem `TriedPack`). */
  tried: TriedPack[];
}

export const emptyPacksState = (): PacksState => ({
  v: 1,
  packs: [],
  pending: [],
  retiredKeys: [],
  rejected: [],
  tried: [],
});

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const STATUSES: readonly string[] = ['active', 'disabled', 'bundled'] satisfies PackStatus[];
const SUBJECTS: readonly string[] = ['en', 'ja', 'it'] satisfies Subject[];

function readPack(raw: unknown): InstalledPack | null {
  if (!isObj(raw) || !isStr(raw.id) || typeof raw.seq !== 'number' || !isStr(raw.subject)) return null;
  if (
    !SUBJECTS.includes(raw.subject) ||
    !isStr(raw.installedAt) ||
    !isStr(raw.status) ||
    !STATUSES.includes(raw.status)
  )
    return null;
  const regions = Array.isArray(raw.regions)
    ? raw.regions.filter((r): r is { id: string; titleVi: string } => isObj(r) && isStr(r.id) && isStr(r.titleVi))
    : [];
  const requires = Array.isArray(raw.requires) ? raw.requires.filter(isStr) : [];
  return {
    id: raw.id,
    seq: raw.seq,
    subject: raw.subject as Subject,
    installedAt: raw.installedAt,
    regions: regions.map((r) => ({ id: r.id, titleVi: r.titleVi })),
    requires,
    status: raw.status as PackStatus,
    announced: raw.announced === true,
  };
}

function readEntry(raw: unknown): CatalogEntry | null {
  if (!isObj(raw) || !isStr(raw.id) || typeof raw.seq !== 'number' || typeof raw.size !== 'number') return null;
  if (!isStr(raw.subject) || !SUBJECTS.includes(raw.subject) || !Array.isArray(raw.requires)) return null;
  return {
    id: raw.id,
    seq: raw.seq,
    subject: raw.subject as Subject,
    size: raw.size,
    requires: raw.requires.filter(isStr),
  };
}

function readRejected(raw: unknown): RejectedPack | null {
  if (!isObj(raw) || !isStr(raw.id) || typeof raw.seq !== 'number' || typeof raw.size !== 'number' || !isStr(raw.app))
    return null;
  return { id: raw.id, seq: raw.seq, size: raw.size, app: raw.app };
}

function readTried(raw: unknown): TriedPack | null {
  return isObj(raw) && isStr(raw.id) && isStr(raw.day) ? { id: raw.id, day: raw.day } : null;
}

/** Dòng danh mục `entry` là đúng gói đã từ chối `r` (cùng mã, `seq`, cỡ). */
export const sameEntry = (r: RejectedPack, entry: CatalogEntry): boolean =>
  r.id === entry.id && r.seq === entry.seq && r.size === entry.size;

/** Đọc `tomo.packs.v1`; thiếu / hỏng thì trạng thái rỗng (lần kiểm sau tải lại, tiến độ không mất gì). */
export function readPacksState(storage: Storage | null): PacksState {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(PACKS_STATE_KEY) ?? 'null');
    if (!isObj(raw) || raw.v !== 1) return emptyPacksState();
    const list = <T>(value: unknown, read: (v: unknown) => T | null): T[] =>
      Array.isArray(value) ? value.flatMap((v) => read(v) ?? []) : [];
    return {
      v: 1,
      packs: list(raw.packs, readPack),
      pending: list(raw.pending, readEntry),
      ...(isStr(raw.lastCheck) ? { lastCheck: raw.lastCheck } : {}),
      ...(isStr(raw.catalogIssuedAt) ? { catalogIssuedAt: raw.catalogIssuedAt } : {}),
      ...(isStr(raw.catalogKeyId) ? { catalogKeyId: raw.catalogKeyId } : {}),
      retiredKeys: Array.isArray(raw.retiredKeys) ? raw.retiredKeys.filter(isStr) : [],
      rejected: list(raw.rejected, readRejected),
      tried: list(raw.tried, readTried),
    };
  } catch {
    return emptyPacksState();
  }
}

/** Ghi `tomo.packs.v1`; bộ nhớ đầy / bị chặn thì bỏ qua (lần sau kiểm lại). */
export function writePacksState(state: PacksState, storage: Storage | null): void {
  try {
    storage?.setItem(PACKS_STATE_KEY, JSON.stringify(state));
  } catch {
    // Không ghi được: gói vừa cài chưa bật ở lần mở sau, lần kiểm sau cài lại
  }
}

/** `seq` trong cờ `tomo.packs.booting`; không có / hỏng thì `null`. */
export function readBootingFlag(storage: Storage | null): number | null {
  try {
    const value = Number(storage?.getItem(PACKS_BOOTING_KEY) ?? 'x');
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function setBootingFlag(storage: Storage | null, seq: number | null): void {
  try {
    if (seq === null) storage?.removeItem(PACKS_BOOTING_KEY);
    else storage?.setItem(PACKS_BOOTING_KEY, String(seq));
  } catch {
    // Không ghi được cờ: không quay lui được lần này, gói vẫn chạy như thường
  }
}

/** Các gói phụ thuộc (trực tiếp hay gián tiếp) vào `id` trong `packs`, kể cả chính nó. */
export function dependents(packs: readonly InstalledPack[], id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of packs) {
      if (!out.has(p.id) && p.requires.some((r) => out.has(r))) {
        out.add(p.id);
        grew = true;
      }
    }
  }
  return out;
}

/**
 * Phát hành một lô vùng đã được chủ sản phẩm duyệt (phase-2 P2-C, C-1, design §6): đổi `status: 'reviewed'` và nối mã màn theo
 * thứ tự vào cuối `released-level-ids.json`. Lệnh chỉ chạy khi người duyệt gọi với đúng các vùng của lô; trước khi đổi gì thì
 * kiểm hết, có lỗi thì không đổi gì.
 */
import {
  validateBakeryLevels,
  validateDeck,
  validateDialogueLevels,
  validateKanjiLevels,
  validateRegions,
  validateRegionShape,
  validateSentence,
  type AssemblyFile,
  type BugFile,
  type Deck,
  type MazeLevel,
  type Region,
  type SentenceDeck,
  type Subject,
} from '@study/content';

export interface TierFile {
  tier: string;
  regions: Region[];
}

export interface ReleaseInput {
  subject: Subject;
  /** Số vùng (`<môn>-r<số>`) của lô. */
  numbers: readonly number[];
  /** Các file tầng của đảo theo thứ tự `TIERS`. */
  tiers: TierFile[];
  /** Danh sách `levelIds` hiện có của `released-level-ids.json`. */
  released: readonly string[];
  deck: Deck;
  sentences?: SentenceDeck;
  mazes: MazeLevel[];
  kanaChars: Set<string>;
  /** File hình máy của môn (`data/assembly/<môn>.json`), khi có. */
  assembly?: AssemblyFile;
  /** File đoạn code Săn Bọ: vùng của lô không được dùng đoạn của file còn `draft` (đoạn mẫu, P2-Q17). */
  bugs?: BugFile;
}

export interface ReleasePlan {
  errors: string[];
  /** File tầng sau khi đổi (chỉ file có vùng của lô); rỗng khi có lỗi. */
  changed: TierFile[];
  released: string[];
  regionIds: string[];
  levelIds: string[];
}

/** Mã (vùng hoặc màn) của một dòng lỗi dạng `<môn>/<mã>: …`; không đúng dạng thì chuỗi rỗng. */
const idOfError = (error: string) => /^[a-z]+\/([^:\s]+):/.exec(error)?.[1] ?? '';

/** Lên kế hoạch phát hành; không đụng file. */
export function planRelease(input: ReleaseInput): ReleasePlan {
  const { subject, numbers } = input;
  const island = input.tiers.flatMap((t) => t.regions);
  const byId = new Map(island.map((r) => [r.id, r]));
  const errors: string[] = [];

  const batch: Region[] = [];
  for (const n of numbers) {
    const id = `${subject}-r${n}`;
    const region = byId.get(id);
    if (!region) errors.push(`${id}: không có vùng này`);
    else if (region.status !== 'draft') errors.push(`${id}: đã duyệt rồi, không phát hành lại`);
    else batch.push(region);
  }
  batch.sort((a, b) => a.order - b.order);
  const batchIds = new Set(batch.map((r) => r.id));

  // Phát hành theo thứ tự: không để vùng draft nằm trước vùng đã duyệt (bản đồ mở vùng theo `order`)
  const last = batch.at(-1)?.order ?? 0;
  for (const r of island) {
    if (r.status === 'draft' && r.order < last && !batchIds.has(r.id)) {
      errors.push(`${r.id}: còn draft mà đứng trước vùng của lô; phát hành theo thứ tự vùng`);
    }
  }

  const levelIds = batch.flatMap((r) => r.levels.map((l) => l.id));
  const already = new Set(input.released);
  for (const id of levelIds) if (already.has(id)) errors.push(`${id}: đã có trong released-level-ids.json`);

  // Kiểm nội dung của lô như khi chơi (đảo sau khi đổi trạng thái); lỗi của vùng ngoài lô không chặn lô này
  const after = island.map((r) => (batchIds.has(r.id) ? { ...r, status: 'reviewed' as const } : r));
  const regionErrors = [
    ...validateRegions(subject, after, {
      decks: { [subject]: input.deck } as Record<Subject, Deck>,
      sentenceDecks: input.sentences ? { [subject]: input.sentences } : {},
      mazes: input.mazes,
      kanaChars: input.kanaChars,
      ...(input.assembly ? { assembly: input.assembly } : {}),
      ...(input.bugs ? { bugs: input.bugs } : {}),
    }),
    ...validateRegionShape(subject, after),
    // Ai Nói Gì: vùng của lô không được dùng lời thoại của file còn `draft` (phase-2 G6)
    ...validateDialogueLevels(subject, after),
    // Ghép Bộ Kanji (phase-2 J3): bảng ghép còn `draft` thì lô có màn Ghép Bộ Kanji không phát hành được
    ...validateKanjiLevels(subject, after),
    // Tiệm Bánh (phase-2 J2): thực đơn còn `draft` thì lô có màn Tiệm Bánh không phát hành được
    ...validateBakeryLevels(subject, after),
  ];
  // Lỗi thuộc lô: theo mã vùng, mã màn kiểu `<vùng>-l<số>`, hoặc mã màn nằm trong vùng của lô (kể cả màn đặt sai mã)
  const batchLevels = new Set(batch.flatMap((r) => r.levels.map((l) => l.id)));
  errors.push(
    ...regionErrors.filter((e) => {
      const id = idOfError(e);
      return batchIds.has(id) || batchIds.has(id.replace(/-l\d+$/, '')) || batchLevels.has(id);
    }),
  );

  const used = (pick: (l: Region['levels'][number]) => string[] | undefined) =>
    new Set(batch.flatMap((r) => r.levels.flatMap((l) => pick(l) ?? [])));
  const itemIds = used((l) => [...(l.items ?? []), ...(l.newWords ?? [])]);
  const cards = input.deck.items.filter((i) => itemIds.has(i.id));
  // Bỏ lỗi "bộ quá ít từ" (dạng `<môn>: …`): chỉ xét từng thẻ của lô
  errors.push(...validateDeck({ ...input.deck, items: cards }).filter((e) => e.startsWith(`${subject}/`)));
  const sentenceIds = used((l) => l.sentences);
  for (const s of input.sentences?.sentences ?? []) {
    if (sentenceIds.has(s.id)) errors.push(...validateSentence(subject, s));
  }

  if (errors.length) return { errors, changed: [], released: [...input.released], regionIds: [], levelIds: [] };
  const changed = input.tiers
    .filter((t) => t.regions.some((r) => batchIds.has(r.id)))
    .map((t) => ({
      tier: t.tier,
      regions: t.regions.map((r) => (batchIds.has(r.id) ? { ...r, status: 'reviewed' as const } : r)),
    }));
  return {
    errors,
    changed,
    released: [...input.released, ...levelIds],
    regionIds: batch.map((r) => r.id),
    levelIds,
  };
}

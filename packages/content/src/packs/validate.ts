import { assemblies } from '../assembly.js';
import { validateBakeryLevels } from '../bakery.js';
import { bugFile } from '../bugs.js';
import { validateDialogueLevels } from '../dialogue.js';
import { validateKanjiLevels } from '../kanjiParts.js';
import { subjects } from '../decks.js';
import { TIERS, gameAllowed, mazes } from '../regions.js';
import { gameNamesVi } from '../speech.js';
import type { MazeLevel } from '../types.js';
import { validateDeck, validateRegionShape, validateRegions, validateSentence } from '../validate.js';
import { bundledContent, mergePacks, type ContentBase } from './install.js';
import type { PackContent, PackIndex } from './types.js';

export interface PackCheckOptions {
  /** Nội dung gói đang bật (và gói vừa cài trước gói này trong cùng lượt), xếp theo `seq`. */
  active: readonly PackContent[];
  /** `seq` của từng gói trong `active` (cùng thứ tự): có thì gộp thử đặt gói đang kiểm đúng chỗ theo `seq` như lúc bật. */
  activeSeqs?: readonly number[];
  /** Mã các gói đang bật hoặc đã đóng gói vào app (để kiểm `requires`). */
  installed: ReadonlySet<string>;
  /** Dữ liệu đóng gói trong app; mặc định `bundledContent()`. */
  bundled?: ContentBase;
  mazes?: MazeLevel[];
}

/** Mã (vùng hoặc màn) của một dòng lỗi dạng `<môn>/<mã>: …`; không đúng dạng thì chuỗi rỗng. */
const idOfError = (error: string) => /^[a-z]+\/([^:\s]+):/.exec(error)?.[1] ?? '';

/**
 * Dấu của bản app cho việc nhận gói: số mã màn phát hành đóng gói, các trò app biết, các tầng của mỗi đảo. Đổi khi bản app mới
 * có thể nhận gói mà bản cũ đã từ chối (`minContent`, trò, tầng): máy thử lại gói đã từ chối khi dấu đổi.
 */
export function appContentKey(bundled: ContentBase = bundledContent()): string {
  const tiers = subjects.map((s) => `${s}:${TIERS[s].join(',')}`).join(';');
  return `${bundled.releasedLevelIds.length}|${Object.keys(gameNamesVi).sort().join(',')}|${tiers}`;
}

/**
 * Kiểm gói hợp với app chỉ từ `pack.json` (đã kiểm chữ ký), trước khi tải tệp nào (engagement design §8.6 bước 2): `requires`
 * đủ, `minContent` không quá số mã màn hiệu lực, mọi trò dùng được cho môn. Trả các dòng lỗi; rỗng là hợp.
 */
export function packCompatible(index: PackIndex, options: PackCheckOptions): string[] {
  const { subject } = index;
  const errors: string[] = [];
  for (const id of index.requires) if (!options.installed.has(id)) errors.push(`${index.id}: thiếu gói ${id}`);
  const current = mergePacks(options.bundled ?? bundledContent(), options.active);
  if (Number(index.minContent) > current.releasedLevelIds.length)
    errors.push(`${index.id}: cần nội dung mới hơn (minContent ${index.minContent})`);
  for (const game of index.games) {
    if (!gameAllowed(game, subject)) errors.push(`${index.id}: trò ${game} không dùng cho môn ${subject}`);
  }
  return errors;
}

/**
 * Kiểm một gói trên máy trước khi bật (engagement design §8.6 bước 2 và 5) bằng chính luật nội dung của app: gói hợp với app
 * (`packCompatible`, tầng), nội dung đúng (`validateDeck`, `validateSentence`, `validateRegions`…) khi gộp thử như
 * `installPacks`: dữ liệu đóng gói + gói đang bật + gói này, theo `seq`. Trả các dòng lỗi; rỗng là nhận được. Lỗi của vùng
 * ngoài gói (vd. vùng `draft` đóng gói) không chặn gói.
 */
export function validatePack(index: PackIndex, content: PackContent, options: PackCheckOptions): string[] {
  const { subject } = index;
  const errors = packCompatible(index, options);
  const bundled = options.bundled ?? bundledContent();

  const levelIds = content.regions.flatMap((r) => r.levels.map((l) => l.id));
  const listed = new Set(content.levelIds);
  if (listed.size !== content.levelIds.length) errors.push(`${index.id}: levelIds có mã trùng`);
  if (levelIds.length !== listed.size || levelIds.some((id) => !listed.has(id)))
    errors.push(`${index.id}: levelIds phải đúng các màn của vùng trong gói`);
  for (const region of content.regions) {
    const where = `${subject}/${region.id}`;
    if (!(TIERS[subject] as readonly string[]).includes(region.tier ?? TIERS[subject][0]!))
      errors.push(`${where}: tầng "${region.tier}" app chưa có`);
    for (const level of region.levels) {
      if (!index.games.includes(level.game))
        errors.push(`${subject}/${level.id}: trò ${level.game} không có trong games`);
    }
  }
  for (const item of content.items) {
    if (!item.id.startsWith(`${subject}-`)) errors.push(`${index.id}: từ ${item.id} không thuộc môn ${subject}`);
  }
  for (const sentence of content.sentences ?? []) {
    if (!sentence.id.startsWith(`${subject}-`))
      errors.push(`${index.id}: câu ${sentence.id} không thuộc môn ${subject}`);
    errors.push(...validateSentence(subject, sentence));
  }
  // Chỉ xét từng thẻ của gói (bỏ lỗi "bộ quá ít từ" dạng `<môn>: …`)
  const seqs = options.activeSeqs;
  const trial = seqs
    ? [...options.active.map((pack, i) => ({ pack, seq: seqs[i]! })), { pack: content, seq: index.seq }]
        .sort((a, b) => a.seq - b.seq)
        .map((p) => p.pack)
    : [...options.active, content];
  const merged = mergePacks(bundled, trial);
  errors.push(
    ...validateDeck({ ...merged.decks[subject], items: content.items }).filter((e) => e.startsWith(`${subject}/`)),
  );

  const island = merged.regions[subject];
  const regionErrors = [
    ...validateRegions(subject, island, {
      decks: merged.decks,
      sentenceDecks: merged.sentenceDecks,
      mazes: options.mazes ?? mazes,
      ...(assemblies[subject] ? { assembly: assemblies[subject] } : {}),
      ...(subject === 'it' ? { bugs: bugFile } : {}),
    }),
    ...validateRegionShape(subject, island),
    ...validateDialogueLevels(subject, island),
    ...validateKanjiLevels(subject, island),
    ...validateBakeryLevels(subject, island),
  ];
  const packRegions = new Set(content.regions.map((r) => r.id));
  const packLevels = new Set(levelIds);
  errors.push(
    ...regionErrors.filter((e) => {
      const id = idOfError(e);
      return packRegions.has(id) || packRegions.has(id.replace(/-l\d+$/, '')) || packLevels.has(id);
    }),
  );
  return errors;
}

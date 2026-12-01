import type { JlptLevel } from '@study/content';
import type { CheckSources } from './check';
import { indexCefrj, parseCefrj } from './parse/cefrj';
import { parseEmojiTest } from './parse/emoji';
import { JmdictIndex, parseJmdict } from './parse/jmdict';
import { parseKanjidic2 } from './parse/kanjidic2';
import { parseNgsl } from './parse/ngsl';
import { parseUnihanVietnamese } from './parse/unihan';
import { parseWallerVocab } from './parse/waller';
import { parseGlossaryTerms } from './parse/wikipediaGlossary';
import type { WallerWord } from './types';

/** Đọc chữ của một nguồn theo tên; chưa tải thì `undefined`. */
export type SourceReader = (name: string) => string | undefined;

/** Đọc các nguồn đã tải thành chỉ mục cho `runChecks`; nguồn chưa tải thì bỏ trống. */
export function loadCheckSources(read: SourceReader): CheckSources {
  const sources: CheckSources = {};

  const cefrj = read('cefrj');
  if (cefrj) sources.cefrj = indexCefrj(parseCefrj(cefrj));

  const ngsl = read('ngsl');
  if (ngsl) sources.ngsl = new Set(parseNgsl(ngsl).map((e) => e.lemma.toLowerCase()));

  const waller: WallerWord[] = [];
  for (const level of ['N5', 'N4', 'N3'] as JlptLevel[]) {
    const html = read(`waller-${level.toLowerCase()}-vocab`);
    if (html) waller.push(...parseWallerVocab(html, level));
  }
  if (waller.length > 0) sources.waller = waller;

  const jmdict = read('jmdict');
  if (jmdict) sources.jmdict = new JmdictIndex(parseJmdict(jmdict));

  const kanjidic = read('kanjidic2');
  if (kanjidic) sources.kanjidic = parseKanjidic2(kanjidic);

  const unihan = read('unihan');
  if (unihan) sources.unihan = parseUnihanVietnamese(unihan);

  const emoji = read('emoji-test');
  if (emoji) sources.emoji = parseEmojiTest(emoji);

  const glossary = read('wikipedia-cs-glossary');
  if (glossary) sources.itGlossary = parseGlossaryTerms(glossary);

  return sources;
}

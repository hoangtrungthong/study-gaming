import { describe, expect, it } from 'vitest';
import { loadCheckSources } from './load';
import { fixture } from './test/fixtures';

const FILES: Record<string, string> = {
  cefrj: 'cefrj.csv',
  ngsl: 'ngsl-stats.csv',
  'waller-n5-vocab': 'waller-vocab.html',
  jmdict: 'jmdict.xml',
  kanjidic2: 'kanjidic2.xml',
  unihan: 'unihan-readings.txt',
  'emoji-test': 'emoji-test.txt',
  'wikipedia-cs-glossary': 'wikipedia-glossary.wiki',
};

describe('loadCheckSources', () => {
  it('đọc mọi nguồn đã có thành chỉ mục', () => {
    const sources = loadCheckSources((name) => (FILES[name] ? fixture(FILES[name]) : undefined));
    expect(sources.cefrj?.get('apple')?.[0]?.cefr).toBe('A1');
    expect(sources.ngsl?.has('the')).toBe(true);
    expect(sources.waller?.map((w) => w.kana)).toEqual(['みず', 'たべる', 'ねこ', 'あう']);
    expect(sources.jmdict?.readingsOf('水')).toEqual(['みず']);
    expect(sources.kanjidic?.get('水')?.vietnam).toEqual(['Thủy']);
    expect(sources.unihan?.get('水')).toEqual(['thuỷ']);
    expect(sources.emoji?.get('😀')).toBe(1);
    expect(sources.itGlossary).toContain('algorithm');
  });

  it('chưa tải nguồn nào thì không có chỉ mục nào', () => {
    expect(loadCheckSources(() => undefined)).toEqual({});
  });
});

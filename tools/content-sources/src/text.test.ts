import { describe, expect, it } from 'vitest';
import { decodeEntities, isKana, KANJI, stripTags } from './text';

describe('chữ HTML / XML', () => {
  it('giải thực thể có tên, số thập phân, số hex; thực thể lạ giữ nguyên', () => {
    expect(decodeEntities('&amp; &lt;a&gt; &quot;x&quot; &apos; &#26085;&#x672C;&#X6C34; &v5u;')).toBe(
      `& <a> "x" ' 日本水 &v5u;`,
    );
  });

  it('bỏ thẻ và gộp khoảng trắng', () => {
    expect(stripTags('<td><a href="x"> 日 </a>\n<b>day</b>&nbsp;</td>')).toBe('日 day');
  });
});

describe('chữ Nhật', () => {
  it('nhận ra kanji và chữ chỉ gồm かな', () => {
    expect(KANJI.test('食べます')).toBe(true);
    expect(KANJI.test('たべます')).toBe(false);
    expect(isKana('コーヒー')).toBe(true);
    expect(isKana('ねこ')).toBe(true);
    expect(isKana('水')).toBe(false);
  });
});

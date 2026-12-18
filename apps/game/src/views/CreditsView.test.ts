import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { SRS_CREDIT, credits, playableDeck, subjects, visibleCredits, type CreditsFile } from '@study/content';
import CreditsView from './CreditsView.vue';
import { SFX_CREDIT } from '../audio/sfx';

const data: CreditsFile = {
  note: '',
  sources: [
    {
      name: 'kanjivg',
      title: 'KanjiVG (nét chữ kana)',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
      attribution: 'Dữ liệu nét chữ từ KanjiVG của Ulrich Apel, https://kanjivg.tagaini.net',
    },
  ],
  tatoeba: [
    { id: 12, lang: 'jpn', text: '水をのみます。', author: 'ken', license: 'CC BY 2.0 FR' },
    { id: 34, lang: 'vie', text: 'Tôi uống nước.', author: 'lan', license: 'CC0' },
    { id: 56, lang: 'eng', text: 'I like dogs.', author: 'tom', license: 'CC BY 2.0 FR' },
    { id: 78, lang: 'kor', text: '물', author: 'min', license: 'CC0' },
  ],
};

afterEach(() => vi.restoreAllMocks());

describe('CreditsView', () => {
  it('mặc định đọc credits.json của gói, bỏ câu Tatoeba của thẻ vùng draft: đủ nguồn, KanjiVG và Twemoji kèm giấy phép', () => {
    const w = mount(CreditsView);
    const shown = visibleCredits(
      credits,
      subjects.flatMap((s) => playableDeck(s).items),
    );
    for (const s of shown.sources) expect(w.get(`[data-testid="credit-${s.name}"]`).text()).toContain(s.title);
    expect(w.findAll('[data-testid^="tatoeba-link-"]')).toHaveLength(shown.tatoeba.length);
    for (const name of ['cefrj', 'waller-n5-vocab', 'gdpt-informatics', 'kanjivg', 'twemoji']) {
      expect(w.find(`[data-testid="credit-${name}"]`).exists()).toBe(true);
    }
    const kanjivg = w.get('[data-testid="credit-kanjivg"]');
    expect(kanjivg.text()).toContain('KanjiVG của Ulrich Apel');
    expect(kanjivg.get('[data-testid="license-kanjivg"]').attributes('href')).toBe(
      'https://creativecommons.org/licenses/by-sa/3.0/',
    );
    const twemoji = w.get('[data-testid="credit-twemoji"]');
    expect(twemoji.text()).toContain('CC-BY 4.0');
    expect(twemoji.text()).toContain('Twitter, Inc and other contributors');
    expect(twemoji.get('[data-testid="license-twemoji"]').attributes('href')).toBe(
      'https://creativecommons.org/licenses/by/4.0/',
    );
  });

  it('mặc định ghi cả nguồn âm thanh hiệu ứng (Kenney, CC0) ở cuối danh sách', () => {
    const w = mount(CreditsView);
    const cards = w.findAll('[data-testid^="credit-"]');
    expect(cards.at(-1)!.attributes('data-testid')).toBe(`credit-${SFX_CREDIT.name}`);
    expect(cards.at(-1)!.text()).toContain('Kenney');
    expect(w.get(`[data-testid="license-${SFX_CREDIT.name}"]`).text()).toBe('CC0 1.0');
  });

  it('mặc định ghi chú bản quyền SM-2 của lịch ôn (learning-loop LL-Q1, SR-Q1) ngay trước âm thanh hiệu ứng', () => {
    const w = mount(CreditsView);
    const cards = w.findAll('[data-testid^="credit-"]');
    expect(cards.at(-2)!.attributes('data-testid')).toBe('credit-supermemo-sm2');
    const sm2 = w.get('[data-testid="credit-supermemo-sm2"]');
    expect(sm2.text()).toContain('Thuật toán SM-2');
    expect(sm2.text()).toContain('Algorithm SM-2, (C) Copyright SuperMemo World, 1991');
    expect(sm2.get('[data-testid="license-supermemo-sm2"]').attributes('href')).toBe(SRS_CREDIT.licenseUrl);
  });

  it('ghi công từng câu Tatoeba (số câu, ngôn ngữ, người viết, giấy phép), ô tìm lọc danh sách', async () => {
    const w = mount(CreditsView, { props: { data } });
    const items = () => w.findAll('[data-testid="credits-tatoeba"] li');
    expect(items()).toHaveLength(4);
    expect(w.get('[data-testid="tatoeba-12"]').text()).toContain('#12 · tiếng Nhật · ken · CC BY 2.0 FR');
    expect(w.get('[data-testid="tatoeba-12"] span').attributes('lang')).toBe('ja');
    expect(w.get('[data-testid="tatoeba-34"] span').attributes('lang')).toBe('vi');
    expect(w.get('[data-testid="tatoeba-56"] span').attributes('lang')).toBe('en');
    expect(w.get('[data-testid="tatoeba-78"]').text()).toContain('tiếng kor');
    await w.get('[data-testid="credits-search"]').setValue('lan');
    expect(items().map((l) => l.attributes('data-testid'))).toEqual(['tatoeba-34']);
    await w.get('[data-testid="credits-search"]').setValue('không có');
    expect(w.find('[data-testid="credits-empty"]').exists()).toBe(true);
  });

  it('chưa có câu Tatoeba thì không hiện mục ghi công câu', () => {
    const w = mount(CreditsView, { props: { data: { ...data, tatoeba: [] } } });
    expect(w.find('[data-testid="credits-tatoeba"]').exists()).toBe(false);
  });

  it('link ra ngoài app (giấy phép, trang câu) phải qua cổng phụ huynh (CC-22)', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const w = mount(CreditsView, { props: { data }, attachTo: document.body });
    // Bé bấm link: không mở trình duyệt, hiện cổng; "Thôi" thì đóng, không mở gì.
    await w.get('[data-testid="license-kanjivg"]').trigger('click');
    expect(open).not.toHaveBeenCalled();
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    // Bố mẹ qua cổng: mở đúng link vừa bấm.
    await w.get('[data-testid="tatoeba-link-12"]').trigger('click');
    const [, x, op, y] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +x! + +y! : +x! * +y!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    expect(open).toHaveBeenCalledWith('https://tatoeba.org/sentences/show/12', '_blank', 'noopener');
    w.unmount();
  });

  it('ghi công sáu phông đóng gói (OFL), link giấy phép qua cổng phụ huynh', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const w = mount(CreditsView, { props: { data }, attachTo: document.body });
    const fonts = w.get('[data-testid="credits-fonts"]');
    for (const family of ['Nunito', 'Baloo 2', 'Andika', 'M PLUS Rounded 1c', 'Noto Sans Symbols 2', 'Noto Sans TC']) {
      expect(fonts.get(`[data-testid="font-${family}"]`).text()).toContain('SIL Open Font License 1.1');
    }
    await fonts.get('[data-testid="font-Nunito"] a').trigger('click');
    expect(open).not.toHaveBeenCalled();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    const [, x, op, y] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +x! + +y! : +x! * +y!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    expect(open).toHaveBeenCalledWith('https://openfontlicense.org', '_blank', 'noopener');
    w.unmount();
  });

  it('nút quay lại về Cài đặt', async () => {
    const w = mount(CreditsView, { props: { data } });
    await w.get('[data-testid="credits-back"]').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
  });
});

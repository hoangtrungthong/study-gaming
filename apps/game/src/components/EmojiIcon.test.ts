import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import EmojiIcon from './EmojiIcon.vue';

describe('EmojiIcon', () => {
  it('vẽ SVG Twemoji đóng gói, chỉ để trang trí khi không có tên', () => {
    const w = mount(EmojiIcon, { props: { char: '☀️' } });
    const img = w.get('img');
    expect(img.attributes('src')).toBe('/emoji/2600.svg');
    expect(img.attributes('alt')).toBe('');
    expect(img.attributes('aria-hidden')).toBe('true');
    expect(img.attributes('data-emoji')).toBe('☀️');
  });

  it('có tên tiếng Việt thì là hình có tên cho trình đọc màn hình', () => {
    const img = mount(EmojiIcon, { props: { char: '🍎', label: 'quả táo' } }).get('img');
    expect(img.attributes('alt')).toBe('quả táo');
    expect(img.attributes('aria-hidden')).toBeUndefined();
  });

  it('thiếu file thì hiện emoji của máy, đổi emoji thì thử SVG lại', async () => {
    const w = mount(EmojiIcon, { props: { char: '🍎', label: 'quả táo' } });
    await w.get('img').trigger('error');
    const span = w.get('span');
    expect(span.text()).toBe('🍎');
    expect(span.attributes('role')).toBe('img');
    expect(span.attributes('aria-label')).toBe('quả táo');
    expect(span.attributes('aria-hidden')).toBeUndefined();

    await w.setProps({ char: '🐱', label: undefined });
    expect(w.get('img').attributes('src')).toBe('/emoji/1f431.svg');
    await w.get('img').trigger('error');
    expect(w.get('span').attributes('aria-hidden')).toBe('true');
    expect(w.get('span').attributes('role')).toBeUndefined();
  });
});

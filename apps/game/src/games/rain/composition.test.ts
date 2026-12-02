import { describe, expect, it } from 'vitest';
import { blocksWhileComposing } from './composition';

describe('blocksWhileComposing', () => {
  it('tiếng Nhật: chờ bộ gõ soạn xong mới chấm', () => {
    expect(blocksWhileComposing('ja')).toBe(true);
  });

  it('tiếng Anh / IT (Gboard soạn chữ Latin bằng composition): chấm ngay', () => {
    expect(blocksWhileComposing('en')).toBe(false);
    expect(blocksWhileComposing('vi')).toBe(false);
  });
});

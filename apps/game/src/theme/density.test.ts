import { describe, expect, it } from 'vitest';
import { nextTick, reactive } from 'vue';
import type { AgeGroup } from '@study/content';
import { applyAgeDensity, syncAgeDensity } from './density';

describe('mật độ theo nhóm tuổi', () => {
  it('đặt nhóm tuổi lên <html data-age> mặc định', () => {
    applyAgeDensity('cay');
    expect(document.documentElement.dataset.age).toBe('cay');
  });

  it('theo dõi nhóm tuổi của hồ sơ: đặt ngay, đổi tuổi thì đổi theo, dừng thì thôi', async () => {
    const root = document.createElement('div');
    const source = reactive<{ ageGroup: AgeGroup }>({ ageGroup: 'hat' });
    const stop = syncAgeDensity(source, root);
    expect(root.dataset.age).toBe('hat');
    source.ageGroup = 'choi';
    await nextTick();
    expect(root.dataset.age).toBe('choi');
    stop();
    source.ageGroup = 'mam';
    await nextTick();
    expect(root.dataset.age).toBe('choi');
  });
});

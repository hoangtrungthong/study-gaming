import { expect, test } from '@playwright/test';
import { examples2Files } from '@study/content';
import { muteSpeech, openMasteredMatch, playMatch, shot } from './helpers';

// Câu ví dụ thứ hai (spec engagement, Yêu cầu 2.4) ở bản xem trước bản nháp (`VITE_SHOW_DRAFTS=1`, cổng 4176): file câu còn
// `draft`, chủ sản phẩm xem câu trên thẻ kiến thức trước khi duyệt. Bản thường không hiện: `second-example.spec.ts`.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

test('từ đã thuộc: thẻ kiến thức hiện câu ví dụ thứ hai kèm dòng dịch', async ({ page }, info) => {
  await openMasteredMatch(page, 'tomo-draft-preview');
  await playMatch(page, {
    afterFirst: async (id) => {
      const entry = examples2Files['en-r1']!.examples.find((e) => e.itemId === id)!;
      const box = page.getByTestId('knowledge-card').getByTestId('second-example');
      await expect(box).toContainText(entry.text);
      await expect(box).toContainText(entry.textVi);
      await shot(page, info, 'second-example');
    },
  });
});

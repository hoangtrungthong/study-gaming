import { expect, test } from '@playwright/test';
import { examples2Files } from '@study/content';
import { muteSpeech, openMasteredMatch, playMatch } from './helpers';

// Câu ví dụ thứ hai (spec engagement, Yêu cầu 2.4): file câu còn `draft` (chờ chủ sản phẩm duyệt) nên bản thường không hiện câu,
// kể cả khi từ đã thuộc. Bản xem trước hiện câu: `second-example-draft.spec.ts`.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

test('file còn draft: từ đã thuộc vẫn chưa có câu ví dụ thứ hai trên thẻ kiến thức', async ({ page }) => {
  expect(examples2Files['en-r1']!.status).toBe('draft');
  await openMasteredMatch(page);
  await playMatch(page, {
    afterFirst: async () => {
      await expect(page.getByTestId('knowledge-card')).toBeVisible();
      await expect(page.getByTestId('second-example')).toHaveCount(0);
    },
  });
});

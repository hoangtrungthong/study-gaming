import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emailOtps, progressDocs, sessions } from '../src/db/schema.js';
import { MaintenanceService } from '../src/maintenance/maintenance.service.js';
import { PROFILE_A, PROFILE_B, signInGoogle, startApp, type TestApp } from './app.js';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const DAY = 24 * 3600_000;

describe('MaintenanceService (CC-17)', () => {
  it('dọn OTP quá 24 giờ, phiên hết hạn / thu hồi quá 30 ngày, bản ghi xoá quá 180 ngày; giữ phần còn hạn', async () => {
    const service = t.app.get(MaintenanceService);
    const { token, userId } = await signInGoogle(t, 'don@example.com', 'android');
    await t.http.post('/api/auth/email/start').send({ email: 'don@example.com' }).expect(202);
    await t.http.delete(`/api/sync/profiles/${PROFILE_A}`).set('Authorization', `Bearer ${token}`).expect(204);
    await t.http.post('/api/auth/logout').set('Authorization', `Bearer ${token}`).expect(204);
    expect(await service.cleanup()).toEqual({ otps: 0, sessions: 0, tombstones: 0 });

    t.clock.advance(DAY + 1);
    expect(await service.cleanup()).toEqual({ otps: 1, sessions: 0, tombstones: 0 });
    t.clock.advance(30 * DAY);
    expect(await service.cleanup()).toEqual({ otps: 0, sessions: 1, tombstones: 0 });
    await t.db.insert(progressDocs).values({
      userId,
      profileId: PROFILE_B,
      schema: 1,
      doc: null,
      updatedAt: t.clock.now(),
      deletedAt: t.clock.now(),
    });
    t.clock.advance(150 * DAY);
    expect(await service.cleanup()).toEqual({ otps: 0, sessions: 0, tombstones: 1 });
    expect((await t.db.select().from(progressDocs)).map((row) => row.profileId)).toEqual([PROFILE_B]);
    expect(await t.db.select().from(emailOtps)).toHaveLength(0);
    expect(await t.db.select().from(sessions)).toHaveLength(0);
  });

  it('việc hằng ngày ghi log, lỗi không làm sập máy chủ', async () => {
    const service = t.app.get(MaintenanceService);
    await service.daily();
    expect(t.logs.some((line) => line.includes('Đã dọn dữ liệu hết hạn'))).toBe(true);
    const broken = new MaintenanceService(
      {
        delete: () => {
          throw new Error('DB hỏng');
        },
      } as never,
      t.clock,
    );
    await expect(broken.daily()).resolves.toBeUndefined();
  });
});

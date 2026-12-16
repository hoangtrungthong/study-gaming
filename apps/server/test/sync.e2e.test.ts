import { eq } from 'drizzle-orm';
import { shiftOwnStamps } from '@study/content';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auditLogs, progressDocs } from '../src/db/schema.js';
import { ORIGIN, PROFILE_A, PROFILE_B, progressDoc, signInGoogle, startApp, type TestApp } from './app.js';

let t: TestApp;
let bearer: string;
beforeEach(async () => {
  t = await startApp();
  bearer = `Bearer ${(await signInGoogle(t, 'sync@example.com', 'android')).token}`;
});
afterEach(async () => {
  await t.close();
});

const sync = (docs: unknown[], auth = bearer, deviceId = 'dev-1') =>
  t.http.post('/api/sync/progress').set('Authorization', auth).send({ schema: 1, deviceId, docs });

describe('POST /api/sync/progress', () => {
  it('cần đăng nhập', async () => {
    await t.http.post('/api/sync/progress').send({ schema: 1, deviceId: 'd', docs: [] }).expect(401);
  });

  it('lưu gói, trả mọi hồ sơ của tài khoản; gửi lại cùng yêu cầu cho cùng kết quả', async () => {
    const doc = progressDoc(PROFILE_A, 'dev-1', 2);
    const first = await sync([doc]).expect(200);
    expect(first.body).toEqual({
      schema: 1,
      docs: [doc],
      deletedProfileIds: [],
      serverNow: t.clock.now().toISOString(),
    });
    const again = await sync([doc]).expect(200);
    expect(again.body).toEqual(first.body);
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.docBytes).toBe(Buffer.byteLength(JSON.stringify(doc)));
  });

  it('gộp bằng mergeProgress: hai máy cùng hồ sơ giữ cả hai màn, sao cao nhất', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1', 2, 'en-r1-l1')]).expect(200);
    const res = await sync([progressDoc(PROFILE_A, 'dev-2', 3, 'en-r1-l2')], bearer, 'dev-2').expect(200);
    expect(Object.keys(res.body.docs[0].levels).sort()).toEqual(['en-r1-l1', 'en-r1-l2']);
    const higher = await sync([progressDoc(PROFILE_A, 'dev-1', 3, 'en-r1-l1')]).expect(200);
    expect(higher.body.docs[0].levels['en-r1-l1'].bestStars).toBe(3);
  });

  it('hồ sơ từ máy khác được trả về (gộp khách khi đăng nhập lần đầu)', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1')]).expect(200);
    const res = await sync([progressDoc(PROFILE_B, 'dev-2')], bearer, 'dev-2').expect(200);
    expect(res.body.docs.map((d: { profileId: string }) => d.profileId)).toEqual([PROFILE_A, PROFILE_B]);
  });

  it('hai yêu cầu song song cùng hồ sơ không mất dữ liệu của máy nào', async () => {
    const results = await Promise.all([
      sync([progressDoc(PROFILE_A, 'dev-1', 1, 'en-r1-l1')]),
      sync([progressDoc(PROFILE_A, 'dev-2', 2, 'en-r1-l2')], bearer, 'dev-2'),
      sync([progressDoc(PROFILE_A, 'dev-3', 3, 'en-r1-l3')], bearer, 'dev-3'),
    ]);
    for (const res of results) expect(res.status).toBe(200);
    const final = await sync([]).expect(200);
    expect(Object.keys(final.body.docs[0].levels).sort()).toEqual(['en-r1-l1', 'en-r1-l2', 'en-r1-l3']);
  });

  it('gói invalid / newer / mã hồ sơ không phải UUID bị bỏ qua, không ghi đè; log chỉ có mã hồ sơ', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1', 3)]).expect(200);
    const res = await sync([
      { ...progressDoc(PROFILE_A, 'dev-1', 1), schema: 99 },
      { schema: 1, profileId: PROFILE_A },
      progressDoc('khong-phai-uuid', 'dev-1'),
      null,
    ]).expect(200);
    expect(res.body.docs).toHaveLength(1);
    expect(res.body.docs[0].levels['en-r1-l1'].bestStars).toBe(3);
    const warns = t.logs.filter((line) => line.includes('Gói'));
    expect(warns.length).toBe(4);
    expect(warns.join('')).not.toContain('levels');
  });

  it('gói hồ sơ Hạt (schema 3 của bản trước) được nâng lên 5 khi lưu; đổi sang Mầm vẫn là 5 (phase-2 P2-Q28)', async () => {
    const base = progressDoc(PROFILE_A, 'dev-1', 2);
    const hat = { ...base, schema: 3, profile: { ...base.profile, ageGroup: 'hat' } };
    const saved = await sync([hat]).expect(200);
    expect(saved.body.docs[0]).toMatchObject({ schema: 6, profile: { ageGroup: 'hat' } });
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);

    const mam = { ...base, profile: { ...base.profile, ageGroup: 'mam', updatedAt: '2026-11-20T01:00:00.000Z' } };
    const merged = await sync([mam], bearer, 'dev-2').expect(200);
    expect(merged.body.docs[0]).toMatchObject({ schema: 6, profile: { ageGroup: 'mam' } });
    const [afterMam] = await t.db.select().from(progressDocs);
    expect(afterMam!.schema).toBe(6);
  });

  it('dòng máy chủ cũ đã lưu (gói 3) được trả về là gói 5 mà không ghi lại; gói cũ gửi lên thì dòng thành gói 5', async () => {
    const base = progressDoc(PROFILE_A, 'dev-1', 2);
    await sync([base]).expect(200);
    const v3 = { ...base, schema: 3, profile: { ...base.profile, ageGroup: 'hat' } };
    await t.db.update(progressDocs).set({ doc: v3, schema: 3 });
    const snapshot = await sync([]).expect(200);
    expect(snapshot.body.docs[0]).toMatchObject({ schema: 6, profile: { ageGroup: 'hat' } });
    const [kept] = await t.db.select().from(progressDocs);
    expect(kept!.schema).toBe(3);
    await sync([v3]).expect(200);
    const [rewritten] = await t.db.select().from(progressDocs);
    expect(rewritten!.schema).toBe(6);
  });

  it('gói 5 lưu được kèm typingBest, decor và cài đặt mới; hai máy gộp theo luật gói 4 (phase-2 design §3.2)', async () => {
    const base = progressDoc(PROFILE_A, 'dev-1', 2);
    const one = {
      ...base,
      // Cài đặt sửa sau gói của máy 2 nên khối cài đặt của máy 1 thắng khi gộp
      settings: { ...base.settings, playLimit: 30, littleQwerty: false, updatedAt: '2026-11-19T02:00:00.000Z' },
      typingBest: { wpm: 28, accuracy: 0.9, at: '2026-11-19T02:00:00.000Z' },
      decor: {
        bonus: { 'en-r1-bonus': '2026-11-19T02:00:00.000Z' },
        room: { floor: 'en-r1-region', updatedAt: '2026-11-19T02:00:00.000Z', updatedBy: 'dev-1' },
      },
    };
    const first = await sync([one]).expect(200);
    expect(first.body.docs).toEqual([one]);
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);
    expect(row!.doc).toEqual(one);

    const two = {
      ...progressDoc(PROFILE_A, 'dev-2', 2),
      typingBest: { wpm: 35, accuracy: 0.8, at: '2026-11-19T03:00:00.000Z' },
      decor: {
        bonus: { 'en-r2-bonus': '2026-11-19T03:00:00.000Z' },
        room: { updatedAt: base.createdAt, updatedBy: 'dev-2' },
      },
    };
    const res = await sync([two], bearer, 'dev-2').expect(200);
    expect(res.body.docs[0]).toMatchObject({
      schema: 6,
      settings: { playLimit: 30, littleQwerty: false },
      typingBest: two.typingBest,
      decor: { bonus: { ...one.decor.bonus, ...two.decor.bonus }, room: one.decor.room },
    });
  });

  it('app trước gói 4 sửa cài đặt sau cũng không xoá playLimit / playExtra / littleQwerty đã đặt (phase-2 P2-4)', async () => {
    const base = progressDoc(PROFILE_A, 'dev-new', 2);
    const parental = { playLimit: 20, playExtra: 15, littleQwerty: false };
    const set = { ...base, settings: { ...base.settings, ...parental, updatedAt: '2026-11-19T02:00:00.000Z' } };
    await sync([set], bearer, 'dev-new').expect(200);

    // App cũ (gói 2) sửa tốc độ đọc sau đó; nó không biết trường mới nên khối cài đặt không có chúng
    const oldSettings = { rate: 0.8, updatedAt: '2026-11-19T03:00:00.000Z', updatedBy: 'dev-old' };
    const old = { ...progressDoc(PROFILE_A, 'dev-old', 3, 'en-r1-l2'), schema: 2, settings: oldSettings };
    const res = await sync([old], bearer, 'dev-old').expect(200);
    expect(res.body.docs[0].settings).toEqual({ ...oldSettings, ...parental });
    expect(Object.keys(res.body.docs[0].levels).sort()).toEqual(['en-r1-l1', 'en-r1-l2']);
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);
    expect((row!.doc as { settings: unknown }).settings).toEqual({ ...oldSettings, ...parental });

    // Gói 4 bỏ giới hạn (thiếu trường = mặc định) thì vẫn bỏ được, không bị giữ lại
    const cleared = { ...base, settings: { ...base.settings, updatedAt: '2026-11-19T04:00:00.000Z' } };
    const after = await sync([cleared], bearer, 'dev-new').expect(200);
    expect(after.body.docs[0].settings).toEqual(cleared.settings);
  });

  it('app gói 5 sửa cài đặt sau cũng không xoá dailyGoal / energyOn đã đặt (engagement design §2)', async () => {
    const base = progressDoc(PROFILE_A, 'dev-new', 2);
    const parental = { playLimit: 20, dailyGoal: 60, energyOn: false };
    const set = { ...base, settings: { ...base.settings, ...parental, updatedAt: '2026-11-19T02:00:00.000Z' } };
    await sync([set], bearer, 'dev-new').expect(200);

    // App gói 5 biết playLimit nhưng không biết trường gói 6: nó đổi playLimit thì thắng, mục tiêu / đèn ở lại
    const oldSettings = { rate: 0.8, playLimit: 30, updatedAt: '2026-11-19T03:00:00.000Z', updatedBy: 'dev-old' };
    const old = { ...progressDoc(PROFILE_A, 'dev-old', 2), schema: 5, settings: oldSettings };
    const res = await sync([old], bearer, 'dev-old').expect(200);
    expect(res.body.docs[0].settings).toEqual({ ...oldSettings, dailyGoal: 60, energyOn: false });
  });

  it('gói 7 (bản game mới hơn) bị bỏ, không gộp, dòng gói 6 giữ nguyên', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1', 2)]).expect(200);
    const [before] = await t.db.select().from(progressDocs);
    const base = progressDoc(PROFILE_A, 'dev-1', 3, 'en-r1-l9');
    const later = { ...base.profile, updatedAt: '2026-11-22T01:00:00.000Z' };
    const res = await sync([{ ...base, schema: 7, profile: later, future: true }]).expect(200);
    expect(res.body.docs[0]).toMatchObject({ schema: 6 });
    expect(Object.keys(res.body.docs[0].levels)).toEqual(['en-r1-l1']);
    const [row] = await t.db.select().from(progressDocs);
    expect(row).toEqual(before);
    expect(t.logs.some((line) => line.includes('Gói của bản game mới hơn máy chủ'))).toBe(true);
  });

  it('dòng đã lưu mang gói bản mới hơn máy chủ (máy chủ bị hạ bản): giữ nguyên, không ghi đè', async () => {
    const doc = progressDoc(PROFILE_A, 'dev-1', 3);
    await sync([doc]).expect(200);
    const future = { ...doc, schema: 9, extra: 'trường của bản mới' };
    await t.db.update(progressDocs).set({ doc: future, schema: 9 });
    const res = await sync([progressDoc(PROFILE_A, 'dev-2', 1, 'en-r1-l2')], bearer, 'dev-2').expect(200);
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.doc).toEqual(future);
    expect(row!.schema).toBe(9);
    expect(res.body.docs).toEqual([]);
    expect(t.logs.some((line) => line.includes('Dòng của bản game mới hơn máy chủ'))).toBe(true);
  });

  it('gói 5 lưu được: thẻ ivl / ease, việc nhiệm vụ mới, claims; gửi lại cùng kết quả (learning-loop §3.4)', async () => {
    const at = '2026-11-19T02:00:00.000Z';
    const doc = {
      ...progressDoc(PROFILE_A, 'dev-1', 2),
      missions: {
        '2026-11-19': {
          createdAt: at,
          tasks: [
            { id: 'level:en-r1-l1', kind: 'level', levelId: 'en-r1-l1' },
            { id: 'stars:en-r1-l2', kind: 'stars', levelId: 'en-r1-l2' },
            { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
            { id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' },
          ],
          done: ['free:en-match'],
        },
      },
      srs: { 'en-cat': { due: '2026-12-02', ivl: 13, ease: 265, lapses: 1, updatedAt: at, updatedBy: 'dev-1' } },
      claims: {
        'day:2026-11-18': { at, hints: 1 },
        'week:2026-11-16': { at, hints: 3 },
      },
    };
    const first = await sync([doc]).expect(200);
    expect(first.body.docs).toEqual([doc]);
    const [row] = await t.db.select().from(progressDocs);
    expect(row).toMatchObject({ schema: 6, doc });
    expect((await sync([doc]).expect(200)).body).toEqual(first.body);

    // Máy thứ hai cùng nhận rương ngày đó lúc khác: gộp còn một rương, giữ lần nhận sớm
    const later = { at: '2026-11-19T05:00:00.000Z', hints: 1 };
    const two = { ...progressDoc(PROFILE_A, 'dev-2', 2), claims: { 'day:2026-11-18': later } };
    const merged = await sync([two], bearer, 'dev-2').expect(200);
    expect(merged.body.docs[0].claims).toEqual(doc.claims);
  });

  it('gói 4 của app cũ gộp vào dòng gói 5: không mất claims; thẻ app cũ vừa ôn thắng, ease suy từ số lần quên', async () => {
    const at = '2026-11-19T02:00:00.000Z';
    const stored = {
      ...progressDoc(PROFILE_A, 'dev-new', 2),
      srs: {
        'en-cat': { due: '2026-12-02', ivl: 13, ease: 265, lapses: 1, updatedAt: at, updatedBy: 'dev-new' },
        'en-dog': { due: '2026-12-10', ivl: 34, ease: 270, lapses: 0, updatedAt: at, updatedBy: 'dev-new' },
      },
      claims: { 'day:2026-11-18': { at, hints: 1 } },
    };
    await sync([stored], bearer, 'dev-new').expect(200);

    // App cũ (gói 4) ôn en-cat sau đó (bậc 2), thẻ en-dog vẫn mang dấu sửa cũ hơn; không biết claims
    const old = {
      ...progressDoc(PROFILE_A, 'dev-old', 3, 'en-r1-l2'),
      schema: 4,
      srs: {
        'en-cat': {
          step: 2,
          due: '2026-11-27',
          lapses: 2,
          updatedAt: '2026-11-20T02:00:00.000Z',
          updatedBy: 'dev-old',
        },
        'en-dog': {
          step: 1,
          due: '2026-11-22',
          lapses: 0,
          updatedAt: '2026-11-18T02:00:00.000Z',
          updatedBy: 'dev-old',
        },
      },
    };
    const res = await sync([old], bearer, 'dev-old').expect(200);
    const doc = res.body.docs[0];
    expect(doc.schema).toBe(6);
    expect(doc.claims).toEqual(stored.claims);
    expect(doc.srs).toEqual({
      'en-cat': {
        due: '2026-11-27',
        ivl: 7,
        ease: 210,
        lapses: 2,
        updatedAt: '2026-11-20T02:00:00.000Z',
        updatedBy: 'dev-old',
      },
      'en-dog': stored.srs['en-dog'],
    });
    expect(Object.keys(doc.levels).sort()).toEqual(['en-r1-l1', 'en-r1-l2']);
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);
    expect((row!.doc as { claims: unknown }).claims).toEqual(stored.claims);
  });

  it('gói 5 gộp vào dòng máy chủ cũ đã lưu (gói 4): thẻ cũ chuyển sang gói 5 rồi gộp, dòng thành gói 5', async () => {
    const at = '2026-11-19T02:00:00.000Z';
    const v4 = {
      ...progressDoc(PROFILE_A, 'dev-1', 2),
      schema: 4,
      srs: { 'en-cat': { step: 4, due: '2026-12-19', lapses: 3, updatedAt: at, updatedBy: 'dev-1' } },
    };
    await sync([v4]).expect(200);
    await t.db.update(progressDocs).set({ doc: v4, schema: 4 });
    const snapshot = await sync([]).expect(200);
    expect(snapshot.body.docs[0].srs['en-cat']).toEqual({
      due: '2026-12-19',
      ivl: 30,
      ease: 190,
      lapses: 3,
      updatedAt: at,
      updatedBy: 'dev-1',
    });
    const [kept] = await t.db.select().from(progressDocs);
    expect(kept!.schema).toBe(4);

    const v5 = { ...progressDoc(PROFILE_A, 'dev-2', 3), claims: { 'day:2026-11-19': { at, hints: 1 } } };
    const res = await sync([v5], bearer, 'dev-2').expect(200);
    expect(res.body.docs[0]).toMatchObject({ schema: 6, srs: snapshot.body.docs[0].srs, claims: v5.claims });
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);
  });

  it('gói quá 512 KB → 413 doc_too_large; quá 20 gói / thiếu trường → 400; thân quá 2 MB → 413', async () => {
    const big = { ...progressDoc(PROFILE_A, 'dev-1'), pad: 'x'.repeat(600_000) };
    expect((await sync([big]).expect(413)).body.code).toBe('doc_too_large');
    const many = Array.from({ length: 21 }, () => progressDoc(PROFILE_A, 'dev-1'));
    expect((await sync(many).expect(400)).body).toMatchObject({ code: 'validation_failed', fields: ['docs'] });
    await t.http.post('/api/sync/progress').set('Authorization', bearer).send({ docs: [] }).expect(400);
    const huge = Array.from({ length: 5 }, () => ({ pad: 'x'.repeat(500_000) }));
    const res = await t.http
      .post('/api/sync/progress')
      .set('Authorization', bearer)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ schema: 1, deviceId: 'd', docs: huge }))
      .expect(413);
    expect(res.body.code).toBe('payload_too_large');
  });

  it('gói bản 2 (review-srs): thẻ ôn của hai máy gộp theo bản sửa sau cùng (đã chuyển sang thẻ gói 5); dòng lưu schema 5', async () => {
    const card = (step: number, due: string, updatedAt: string, updatedBy: string) => ({
      step,
      due,
      lapses: 0,
      updatedAt,
      updatedBy,
    });
    const one = {
      ...progressDoc(PROFILE_A, 'dev-1'),
      srs: {
        'en-cat': card(1, '2026-11-22', '2026-11-19T02:00:00.000Z', 'dev-1'),
        'en-dog': card(0, '2026-11-20', '2026-11-19T02:00:00.000Z', 'dev-1'),
      },
    };
    const two = {
      ...progressDoc(PROFILE_A, 'dev-2'),
      srs: { 'en-cat': card(0, '2026-11-21', '2026-11-20T02:00:00.000Z', 'dev-2') },
    };
    await sync([one]).expect(200);
    const res = await sync([two], bearer, 'dev-2').expect(200);
    expect(res.body.docs[0].schema).toBe(6);
    const v5 = (ivl: number, due: string, updatedAt: string, updatedBy: string) => ({
      due,
      ivl,
      ease: 250,
      lapses: 0,
      updatedAt,
      updatedBy,
    });
    expect(res.body.docs[0].srs).toEqual({
      'en-cat': v5(1, '2026-11-21', '2026-11-20T02:00:00.000Z', 'dev-2'),
      'en-dog': v5(1, '2026-11-20', '2026-11-19T02:00:00.000Z', 'dev-1'),
    });
    const [row] = await t.db.select().from(progressDocs);
    expect(row!.schema).toBe(6);
  });

  it('gói bản 1 của app cũ được nâng lên bản 5, có thẻ ôn từ bộ đếm từng từ', async () => {
    const v1: Record<string, unknown> = {
      ...progressDoc(PROFILE_A, 'dev-1'),
      schema: 1,
      byDevice: {
        'dev-1': {
          plays: {},
          items: { 'en-cat': { seen: 2, wrong: 1, lastDay: '2026-11-18' } },
          minutes: {},
          hintsUsed: 0,
          adHints: 0,
        },
      },
    };
    delete v1.srs;
    const res = await sync([v1]).expect(200);
    expect(res.body.docs[0]).toMatchObject({ schema: 6, srs: { 'en-cat': { ivl: 1, ease: 250, due: '2026-11-19' } } });
    expect(res.body.docs[0].byDevice['dev-1'].review).toEqual({ runs: 0, cards: {} });
  });

  it('dấu sửa ở tương lai (máy chạy giờ trước) kẹp về giờ máy chủ: bản sửa thật sau đó vẫn thắng (chốt 2026-12-15)', async () => {
    const base = progressDoc(PROFILE_A, 'dev-ahead');
    const ahead = { updatedAt: '2027-06-01T00:00:00.000Z', updatedBy: 'dev-ahead' };
    const fast = {
      ...base,
      settings: { rate: 0.5, ...ahead },
      energy: { lamps: 1, at: ahead.updatedAt, ...ahead },
    };
    const first = await sync([fast], bearer, 'dev-ahead').expect(200);
    const serverNow = t.clock.now().toISOString();
    expect(first.body.docs[0].settings).toEqual({ rate: 0.5, updatedAt: serverNow, updatedBy: 'dev-ahead' });
    expect(first.body.docs[0].energy).toEqual({
      lamps: 1,
      at: ahead.updatedAt,
      updatedAt: serverNow,
      updatedBy: 'dev-ahead',
    });
    const [row] = await t.db.select().from(progressDocs);
    expect((row!.doc as typeof fast).settings.updatedAt).toBe(serverNow);

    t.clock.advance(60 * 60_000);
    const real = { updatedAt: t.clock.now().toISOString(), updatedBy: 'dev-2' };
    const later = { ...base, settings: { rate: 1.2, ...real }, energy: { lamps: 4, at: real.updatedAt, ...real } };
    const res = await sync([later], bearer, 'dev-2').expect(200);
    expect(res.body.docs[0].settings).toEqual({ rate: 1.2, ...real });
    expect(res.body.docs[0].energy).toMatchObject({ lamps: 4, updatedBy: 'dev-2' });

    // Máy chạy giờ trước đã dời gói của mình theo độ lệch với serverNow lần 1 (cách (a)), gửi lại gói không đổi một giờ sau: bản của dev-2 giữ
    expect(first.body.serverNow).toBe(serverNow);
    t.clock.advance(60 * 60_000);
    // Máy gửi lần 1 lúc giờ máy = `ahead.updatedAt`: độ lệch = giờ máy lúc gửi − serverNow
    const offset = Date.parse(ahead.updatedAt) - Date.parse(first.body.serverNow);
    const mine = shiftOwnStamps(fast, 'dev-ahead', {}, offset);
    const again = await sync([mine], bearer, 'dev-ahead').expect(200);
    expect(again.body.docs[0].settings).toEqual({ rate: 1.2, ...real });
    expect(again.body.docs[0].energy).toMatchObject({ lamps: 4, updatedBy: 'dev-2' });
  });

  it('dòng đang lưu mang dấu tương lai (trước bản sửa) coi như cũ hơn mọi bản gửi lên (chốt 2026-12-16)', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1')]).expect(200);
    const [row] = await t.db.select().from(progressDocs);
    const old = row!.doc as ReturnType<typeof progressDoc>;
    const ahead = { updatedAt: '2027-06-01T00:00:00.000Z', updatedBy: 'dev-ahead' };
    await t.db
      .update(progressDocs)
      .set({ doc: { ...old, settings: { rate: 0.5, ...ahead } } })
      .where(eq(progressDocs.profileId, PROFILE_A));
    // Lấy về: dấu tương lai thành sớm nhất, không phải "bây giờ"
    const pulled = await sync([]).expect(200);
    expect(pulled.body.docs[0].settings).toEqual({
      rate: 0.5,
      updatedAt: '1970-01-01T00:00:00.000Z',
      updatedBy: 'dev-ahead',
    });
    // Bản sửa thật cũ hơn giờ máy chủ vẫn thắng
    const edit = { updatedAt: new Date(t.clock.now().getTime() - 60 * 60_000).toISOString(), updatedBy: 'dev-2' };
    const res = await sync([{ ...old, settings: { rate: 1.2, ...edit } }], bearer, 'dev-2').expect(200);
    expect(res.body.docs[0].settings).toEqual({ rate: 1.2, ...edit });
  });

  it('gói sau gộp quá trần byte → 413 doc_too_large, dòng đang lưu không đổi', async () => {
    const levels = (prefix: string) =>
      Object.fromEntries(
        Array.from({ length: 40 }, (_, i) => [
          `${prefix}-l${i}`,
          { bestStars: 3, firstDoneAt: '2026-11-19T01:05:00.000Z' },
        ]),
      );
    const a = { ...progressDoc(PROFILE_A, 'dev-1'), levels: levels('en-r1') };
    const b = { ...progressDoc(PROFILE_A, 'dev-2'), levels: levels('en-r2') };
    const limit = Math.max(Buffer.byteLength(JSON.stringify(a)), Buffer.byteLength(JSON.stringify(b))) + 100;
    await t.close();
    t = await startApp({ SYNC_MAX_DOC_BYTES: String(limit) });
    bearer = `Bearer ${(await signInGoogle(t, 'merged@example.com', 'android')).token}`;
    await sync([a]).expect(200);
    expect((await sync([b], bearer, 'dev-2').expect(413)).body.code).toBe('doc_too_large');
    const [row] = await t.db.select().from(progressDocs);
    expect(Object.keys((row!.doc as typeof a).levels)).toHaveLength(40);
  });

  it('gói sau gộp quá số thẻ ôn → 413 doc_too_large', async () => {
    await t.close();
    t = await startApp({ SYNC_MAX_SRS_CARDS: '2' });
    bearer = `Bearer ${(await signInGoogle(t, 'merged-cards@example.com', 'android')).token}`;
    const card = {
      due: '2026-11-20',
      ivl: 1,
      ease: 250,
      lapses: 0,
      updatedAt: '2026-11-19T02:00:00.000Z',
      updatedBy: 'd',
    };
    await sync([{ ...progressDoc(PROFILE_A, 'dev-1'), srs: { a: card, b: card } }]).expect(200);
    const more = { ...progressDoc(PROFILE_A, 'dev-2'), srs: { c: card } };
    expect((await sync([more], bearer, 'dev-2').expect(413)).body.code).toBe('doc_too_large');
    const [row] = await t.db.select().from(progressDocs);
    expect(Object.keys((row!.doc as typeof more).srs).sort()).toEqual(['a', 'b']);
  });

  it('quá số thẻ ôn mỗi gói (SYNC_MAX_SRS_CARDS) → 413 doc_too_large, không lưu gì', async () => {
    await t.close();
    t = await startApp({ SYNC_MAX_SRS_CARDS: '2' });
    bearer = `Bearer ${(await signInGoogle(t, 'cards@example.com', 'android')).token}`;
    const card = {
      due: '2026-11-20',
      ivl: 1,
      ease: 250,
      lapses: 0,
      updatedAt: '2026-11-19T02:00:00.000Z',
      updatedBy: 'dev-1',
    };
    const ok = { ...progressDoc(PROFILE_A, 'dev-1'), srs: { a: card, b: card } };
    await sync([ok]).expect(200);
    const tooMany = { ...progressDoc(PROFILE_B, 'dev-1'), srs: { a: card, b: card, c: card } };
    expect((await sync([tooMany]).expect(413)).body.code).toBe('doc_too_large');
    expect(await t.db.select().from(progressDocs)).toHaveLength(1);
  });

  it('quá 20 hồ sơ mỗi tài khoản → 422 too_many_profiles (hồ sơ đã xoá không tính)', async () => {
    await t.close();
    t = await startApp({ SYNC_MAX_PROFILES: '1' });
    bearer = `Bearer ${(await signInGoogle(t, 'sync@example.com', 'android')).token}`;
    await sync([progressDoc(PROFILE_A, 'dev-1')]).expect(200);
    const res = await sync([progressDoc(PROFILE_B, 'dev-1')]).expect(422);
    expect(res.body).toMatchObject({ code: 'too_many_profiles', maxProfiles: 1 });
    await t.http.delete(`/api/sync/profiles/${PROFILE_A}`).set('Authorization', bearer).expect(204);
    await sync([progressDoc(PROFILE_B, 'dev-1')]).expect(200);
  });

  it('hai lần đồng bộ song song mang hồ sơ mới khác nhau không vượt giới hạn số hồ sơ', async () => {
    await t.close();
    t = await startApp({ SYNC_MAX_PROFILES: '1' });
    bearer = `Bearer ${(await signInGoogle(t, 'song@example.com', 'android')).token}`;
    const results = await Promise.all([
      sync([progressDoc(PROFILE_A, 'dev-1')]),
      sync([progressDoc(PROFILE_B, 'dev-2')]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(await t.db.select().from(progressDocs)).toHaveLength(1);
  });

  it('quá 30 lần / 10 phút / tài khoản → 429 sync_rate_limited', async () => {
    for (let i = 0; i < 30; i++) await sync([]).expect(200);
    const res = await sync([]).expect(429);
    expect(res.body.code).toBe('sync_rate_limited');
    t.clock.advance(10 * 60_000 + 1);
    await sync([]).expect(200);
  });

  it('web dùng cookie phải có Origin đúng (CSRF)', async () => {
    const { cookie } = await signInGoogle(t, 'web@example.com');
    const body = { schema: 1, deviceId: 'd', docs: [] };
    await t.http.post('/api/sync/progress').set('Cookie', cookie).send(body).expect(403);
    await t.http.post('/api/sync/progress').set('Cookie', cookie).set('Origin', ORIGIN).send(body).expect(200);
  });
});

describe('DELETE /api/sync/profiles/:profileId', () => {
  it('xoá gói, giữ bản ghi xoá, ghi audit; gói gửi lên sau không làm hồ sơ sống lại', async () => {
    await sync([progressDoc(PROFILE_A, 'dev-1'), progressDoc(PROFILE_B, 'dev-1')]).expect(200);
    await t.http.delete(`/api/sync/profiles/${PROFILE_A}`).set('Authorization', bearer).expect(204);
    await t.http.delete(`/api/sync/profiles/${PROFILE_A}`).set('Authorization', bearer).expect(204);
    const res = await sync([progressDoc(PROFILE_A, 'dev-2', 3)], bearer, 'dev-2').expect(200);
    expect(res.body.docs.map((d: { profileId: string }) => d.profileId)).toEqual([PROFILE_B]);
    expect(res.body.deletedProfileIds).toEqual([PROFILE_A]);
    const [row] = await t.db.select().from(progressDocs).where(eq(progressDocs.profileId, PROFILE_A));
    expect(row).toMatchObject({ doc: null, docBytes: 0 });
    const audits = await t.db.select().from(auditLogs);
    expect(audits[0]).toMatchObject({ action: 'sync.profile.delete', targetType: 'profile', targetId: PROFILE_A });
    expect(audits[0]!.actor).toMatch(/^user:/);
  });

  it('xoá hồ sơ chưa từng đồng bộ cũng để lại bản ghi xoá; mã không phải UUID → 400', async () => {
    await t.http.delete(`/api/sync/profiles/${PROFILE_B}`).set('Authorization', bearer).expect(204);
    expect((await sync([progressDoc(PROFILE_B, 'dev-1')]).expect(200)).body.docs).toEqual([]);
    await t.http.delete('/api/sync/profiles/abc').set('Authorization', bearer).expect(400);
  });
});

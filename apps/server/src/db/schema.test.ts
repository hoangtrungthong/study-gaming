import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { authIdentities, progressDocs, sessions, users } from './schema.js';

describe('lược đồ', () => {
  it('bảng con trỏ về users và xoá theo tài khoản (CC-16)', () => {
    for (const table of [authIdentities, sessions, progressDocs]) {
      const [fk] = getTableConfig(table).foreignKeys;
      expect(fk!.onDelete).toBe('cascade');
      expect(getTableConfig(fk!.reference().foreignTable).name).toBe(getTableConfig(users).name);
    }
  });
});

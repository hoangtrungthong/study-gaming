import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSET_PACKS, AUDIO_PACK, isAudioFile } from './asset-packs.mjs';

const android = join(process.cwd(), 'android');
const read = (...parts: string[]) => readFileSync(join(android, ...parts), 'utf8');

describe('asset-packs', () => {
  it('hằng pack khớp module Gradle: tên, kiểu giao, include và assetPacks của app', () => {
    expect(ASSET_PACKS).toEqual({ audio_bundled: 'install-time' });
    expect(AUDIO_PACK in ASSET_PACKS).toBe(true);
    const settings = read('settings.gradle');
    const app = read('app', 'build.gradle');
    const assetPacks = /assetPacks\s*=\s*\[([^\]]*)\]/.exec(app)?.[1] ?? '';
    for (const [name, delivery] of Object.entries(ASSET_PACKS)) {
      const pack = read(name, 'build.gradle');
      expect(pack).toContain("id 'com.android.asset-pack'");
      expect(/packName\s*=\s*"([^"]+)"/.exec(pack)?.[1]).toBe(name);
      expect(/deliveryType\s*=\s*"([^"]+)"/.exec(pack)?.[1]).toBe(delivery);
      expect(settings).toContain(`include ':${name}'`);
      expect(assetPacks).toContain(`":${name}"`);
    }
  });

  it('nhận đúng đuôi file âm thanh, không phân biệt hoa thường', () => {
    for (const name of ['a.m4a', 'b.OGG', 'c.mp3', 'd.wav']) expect(isAudioFile(name)).toBe(true);
    for (const name of ['manifest.json', 'a.m4a.txt', 'm4a']) expect(isAudioFile(name)).toBe(false);
  });
});

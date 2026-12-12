import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config, { ADMOB_PLUGIN, NATIVE_PLUGINS, nativePlugins } from '../capacitor.config';

const root = process.cwd();
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };

/** Gói có khoá `capacitor` trong package.json là plugin native mà `cap sync` đưa vào dự án Android. */
function capacitorPlugins(): string[] {
  return Object.keys(pkg.dependencies).filter((name) => {
    const meta = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')) as {
      capacitor?: unknown;
    };
    return meta.capacitor !== undefined && name !== '@capacitor/android';
  });
}

describe('capacitor.config includePlugins (mvp-ads 7.1)', () => {
  it('liệt kê đủ mọi plugin native đã cài, AdMob tách riêng', () => {
    expect([...NATIVE_PLUGINS, ADMOB_PLUGIN].sort()).toEqual(capacitorPlugins().sort());
    expect(NATIVE_PLUGINS).not.toContain(ADMOB_PLUGIN);
  });

  it('tắt quảng cáo (không đặt / khác "true") thì bỏ plugin AdMob; bật thì có', () => {
    expect(nativePlugins({})).toEqual(NATIVE_PLUGINS);
    expect(nativePlugins({ ADS_ENABLED: '1' })).not.toContain(ADMOB_PLUGIN);
    expect(nativePlugins({ ADS_ENABLED: 'true' })).toEqual([...NATIVE_PLUGINS, ADMOB_PLUGIN]);
  });

  it('cấu hình đọc ADS_ENABLED của môi trường lúc cap sync', () => {
    expect(config.includePlugins).toEqual(nativePlugins(process.env));
  });

  it('Gradle chỉ khai APPLICATION_ID / bỏ AD_ID khi cap sync đã đưa AdMob vào', () => {
    const gradle = readFileSync(join(root, 'android', 'app', 'build.gradle'), 'utf8');
    expect(gradle).toContain("findProject(':capacitor-community-admob')");
    const manifest = readFileSync(join(root, 'android', 'app', 'src', 'ads', 'AndroidManifest.xml'), 'utf8');
    expect(manifest).toContain('com.google.android.gms.ads.APPLICATION_ID');
    expect(manifest).toContain('${admobAppId}');
    expect(manifest).toMatch(/com\.google\.android\.gms\.permission\.AD_ID"\s+tools:node="remove"/);
    const main = readFileSync(join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    expect(main).not.toContain('APPLICATION_ID');
  });
});

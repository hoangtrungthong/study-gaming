import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { appPlatform, isNativeApp } from './platform';

afterEach(() => vi.restoreAllMocks());

describe('isNativeApp', () => {
  it('trên trình duyệt (test) là bản web', () => {
    expect(isNativeApp()).toBe(false);
  });

  it('trong app Capacitor thì là bản app', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(isNativeApp()).toBe(true);
  });
});

describe('appPlatform', () => {
  it('trên trình duyệt là web', () => {
    expect(appPlatform()).toBe('web');
  });

  it('trong app trả android / ios; tên lạ coi là web', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const getPlatform = vi.spyOn(Capacitor, 'getPlatform');
    getPlatform.mockReturnValue('android');
    expect(appPlatform()).toBe('android');
    getPlatform.mockReturnValue('ios');
    expect(appPlatform()).toBe('ios');
    getPlatform.mockReturnValue('electron');
    expect(appPlatform()).toBe('web');
  });
});

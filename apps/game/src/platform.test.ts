import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { isNativeApp } from './platform';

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

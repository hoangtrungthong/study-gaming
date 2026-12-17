import { describe, expect, it, vi } from 'vitest';
import { connectionKind, type NetworkPlugin } from './network';

const plugin =
  (status: { connected: boolean; connectionType: string }): (() => Promise<NetworkPlugin>) =>
  async () => ({
    getStatus: async () => status,
  });

describe('connectionKind', () => {
  it('bản app: Wi-Fi theo @capacitor/network; di động / mất mạng là mạng khác; không rõ hay lỗi plugin là không biết', async () => {
    expect(await connectionKind(true, plugin({ connected: true, connectionType: 'wifi' }))).toBe('wifi');
    expect(await connectionKind(true, plugin({ connected: true, connectionType: 'cellular' }))).toBe('other');
    expect(await connectionKind(true, plugin({ connected: false, connectionType: 'wifi' }))).toBe('other');
    expect(await connectionKind(true, plugin({ connected: true, connectionType: 'unknown' }))).toBe('unknown');
    expect(await connectionKind(true, async () => Promise.reject(new Error('không có plugin')))).toBe('unknown');
  });

  it('bản web: navigator.connection.type khi trình duyệt có; không có API là không biết', async () => {
    const load = vi.fn();
    expect(await connectionKind(false, load, { connection: { type: 'wifi' } })).toBe('wifi');
    expect(await connectionKind(false, load, { connection: { type: 'cellular' } })).toBe('other');
    expect(await connectionKind(false, load, { connection: {} })).toBe('unknown');
    expect(await connectionKind(false, load, {})).toBe('unknown');
    expect(await connectionKind(false, load, undefined)).toBe('unknown');
    expect(await connectionKind(false, load)).toBe('unknown');
    expect(load).not.toHaveBeenCalled();
  });
});

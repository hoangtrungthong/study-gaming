import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AGE_GROUPS } from '@study/content';
import { COLOR, DENSITY, FONT, MOTION, phaserColor } from './tokens';

// Vitest bỏ nội dung file CSS khi import (kể cả `?raw`) nên đọc thẳng từ đĩa.
const css = readFileSync(`${import.meta.dirname}/tokens.css`, 'utf8');

/** `sea50` → `sea-50`, `inkSoft` → `ink-soft`: tên biến CSS của một token TS. */
function cssName(key: string): string {
  return `--${key.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()}`;
}

/** Giá trị các biến trong một khối CSS. */
function vars(block: string): Map<string, string> {
  return new Map([...block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
}

const root = vars(block(':root'));

describe('token giao diện', () => {
  it('mỗi màu trong tokens.ts có biến CSS cùng giá trị', () => {
    for (const [key, hex] of Object.entries(COLOR)) expect(root.get(cssName(key)), key).toBe(hex);
  });

  it('màu viết dạng #rrggbb chữ thường để Phaser đọc được', () => {
    for (const hex of Object.values(COLOR)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('thời lượng chuyển động khớp bản CSS', () => {
    expect(root.get('--dur-press')).toBe(`${MOTION.press}ms`);
    expect(root.get('--dur-appear')).toBe(`${MOTION.appear}ms`);
    expect(root.get('--dur-correct')).toBe(`${MOTION.correct}ms`);
    expect(root.get('--dur-star')).toBe(`${MOTION.star}ms`);
    expect(root.get('--dur-star-stagger')).toBe(`${MOTION.starStagger}ms`);
    expect(root.get('--dur-screen')).toBe(`${MOTION.screen}ms`);
    expect(root.get('--dur-reduced')).toBe(`${MOTION.reduced}ms`);
  });

  it('ba mật độ theo tuổi khớp bản CSS: Hạt, Mầm 80 px, Chồi 64 px, Cây 48 px', () => {
    const little = vars(block(":root[data-age='mam']"));
    const cay = vars(block(":root[data-age='cay']"));
    const cssOf = { hat: little, mam: little, choi: root, cay };
    expect(css).toContain(":root[data-age='hat'],\n:root[data-age='mam']");
    for (const age of AGE_GROUPS) {
      expect(cssOf[age].get('--touch'), age).toBe(`${DENSITY[age].touch}px`);
      expect(cssOf[age].get('--type-scale'), age).toBe(String(DENSITY[age].typeScale));
    }
    expect(AGE_GROUPS.map((age) => DENSITY[age].touch)).toEqual([80, 80, 64, 48]);
  });

  it('tương phản WCAG: chữ ≥ 4,5:1 trên nền nó nằm, viền / sao ≥ 3:1', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const c = COLOR;
    const text: [string, string][] = [
      ...[c.bg, c.paper, c.surface, c.sea50, c.sunSoft, c.islandEn, c.islandJa, c.islandIt].map(
        (bg) => [c.ink, bg] as [string, string],
      ),
      ...[c.bg, c.paper, c.surface, c.sea50, c.sunSoft, c.gray100].map((bg) => [c.inkSoft, bg] as [string, string]),
      ...[c.primary, c.sea, c.berry, c.success].map((bg) => [c.onColor, bg] as [string, string]),
      ...[c.bg, c.paper, c.surface, c.errorSoft].map((bg) => [c.errorText, bg] as [string, string]),
    ];
    for (const [fg, bg] of text) expect(ratio(fg, bg), `${fg} / ${bg}`).toBeGreaterThanOrEqual(4.5);
    const edges: [string, string][] = [c.edge, c.starEdge, c.starOff].flatMap((fg) => [
      [fg, c.bg] as [string, string],
      [fg, c.paper] as [string, string],
    ]);
    for (const [fg, bg] of edges) expect(ratio(fg, bg), `${fg} / ${bg}`).toBeGreaterThanOrEqual(3);
  });

  it('phông khớp bản CSS', () => {
    expect(root.get('--font-body')).toBe(FONT.body);
    expect(root.get('--font-display')).toBe(FONT.display);
    expect(root.get('--font-ja')).toBe(FONT.ja);
    expect(root.get('--font-little-en')).toBe(FONT.littleEn);
  });

  it('phaserColor đổi #rrggbb sang số', () => {
    expect(phaserColor('#2f6f8f')).toBe(0x2f6f8f);
    expect(phaserColor(COLOR.surface)).toBe(0xffffff);
  });

  // Đọc cả trăm file: trên ổ gắn vào Docker (Windows) mất vài giây nên nới thời gian chờ
  it('màn Vue và cảnh Phaser không viết mã màu cứng, chỉ dùng token', () => {
    const src = `${import.meta.dirname}/..`;
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.vue') || f.endsWith('Scene.ts'),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const text = readFileSync(`${src}/${file}`, 'utf8');
      expect(text.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|0x[0-9a-fA-F]{6}|:\s*(white|black);/g), file).toBeNull();
    }
  }, 30_000);
});

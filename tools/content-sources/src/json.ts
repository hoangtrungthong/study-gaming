const WIDTH = 120;

/**
 * Ghi JSON giống Prettier (2 dấu cách, 120 cột) để file dữ liệu sửa bằng công cụ không lệch `pnpm format:check`:
 * object không rỗng luôn xuống dòng; mảng không chứa object (chuỗi, số, mảng lồng) nằm trên một dòng nếu vừa 120 cột.
 */
export function formatJson(value: unknown): string {
  return `${format(value, '', 0)}\n`;
}

function format(value: unknown, indent: string, prefix: number): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const inline = inlineArray(value);
    if (inline && indent.length + prefix + inline.length + 1 <= WIDTH) return inline;
    const inner = `${indent}  `;
    return `[\n${value.map((v) => `${inner}${format(v, inner, 0)}`).join(',\n')}\n${indent}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    const inner = `${indent}  `;
    const lines = entries.map(([k, v]) => {
      const key = `${JSON.stringify(k)}: `;
      return `${inner}${key}${format(v, inner, key.length)}`;
    });
    return `{\n${lines.join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/** Mảng viết trên một dòng; `undefined` khi mảng có object (Prettier luôn để object xuống dòng). */
function inlineArray(value: unknown[]): string | undefined {
  const parts: string[] = [];
  for (const v of value) {
    if (Array.isArray(v)) {
      const inner = inlineArray(v);
      if (!inner) return undefined;
      parts.push(inner);
    } else if (v !== null && typeof v === 'object') return undefined;
    else parts.push(JSON.stringify(v));
  }
  return `[${parts.join(', ')}]`;
}

// Reading frontmatter values leniently, and comparing them. Pure.

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A number, or a string that is one; undefined otherwise. */
export function numeric(v: unknown): number | undefined {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

/** A whole number of at least 0; undefined otherwise. */
export function count(v: unknown): number | undefined {
  const n = numeric(v);
  return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** A yes or no: a boolean, or `yes`, `true`, `no`, `false` as text (any case); else undefined. */
export function flag(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return s === 'yes' || s === 'true' ? true : s === 'no' || s === 'false' ? false : undefined;
}

/** A whole number other than 0 typed into a field (a true minus sign allowed), else null. */
export function typedWhole(raw: string): number | null {
  const s = raw.trim().replace('−', '-');
  const n = /^[+-]?\d+$/.test(s) ? Number(s) : 0;
  return n === 0 ? null : n;
}

/** Deep equality of frontmatter values. */
export function same(a: unknown, b: unknown): boolean {
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => same(a[k], b[k]));
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  return a === b;
}

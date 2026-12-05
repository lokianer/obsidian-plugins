// Whether a note changed in a way the faction world can see: its path, its frontmatter (by value,
// key order aside) or whether that frontmatter is broken. A body edit changes none of these. Pure.

import type { NoteInput } from '../types';

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return Number.isNaN(a) && Number.isNaN(b);
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameValue(item, b[i]))
    );
  }
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(y, key) && sameValue(x[key], y[key]))
  );
}

/** True when the note appeared, went away, moved, or its frontmatter (or its brokenness) changed. */
export function noteInputChanged(
  before: NoteInput | undefined,
  after: NoteInput | undefined,
): boolean {
  if (before === undefined || after === undefined) return before !== after;
  return (
    before.path !== after.path ||
    (before.frontmatterBroken ?? false) !== (after.frontmatterBroken ?? false) ||
    !sameValue(before.frontmatter, after.frontmatter)
  );
}

// Loot carries over: a new session note starts with the "## Loot" of the session before it, each
// table row and list item marked with where it came from:
//   | Mira's calling card, silver edge (from [[Session 14 – Bell Square]]) | Orrin |
// A line marked earlier keeps its first origin, so the newest note is the only one to look at.

import { appendAtEnd, contentEnd, fromLines, section, type Section, toLines } from './text';

const LOOT_HEADING = /^##\s+loot\s*$/i;
/** An origin marker at the end of a cell or item: `(from [[…]])` or `(from [...](...))`. */
const ORIGIN = /\(from \[\[[^\]]*\]\]\)\s*$|\(from \[[^\]]*\]\([^)]*\)\)\s*$/;
const LIST_ITEM = /^\s*[-*+]\s+\S/;

export interface Loot {
  /** The header and separator of the first table, to start a table where the new note has none. */
  header: string[];
  rows: string[];
  items: string[];
}

const isRow = (line: string) => line.trimStart().startsWith('|');
const isSeparator = (line: string) => isRow(line) && /^[\s|:-]+$/.test(line) && line.includes('-');
const isBlankRow = (line: string) => isRow(line) && line.replace(/[|\s]/g, '') === '';

/** A table row with the origin added to its first cell, unless that cell has one already. */
function markRow(row: string, origin: string): string {
  const match = /^(\s*\|)((?:[^|\\]|\\.)*?)(\s*\|.*)$/.exec(row);
  if (match === null) return row;
  const [, lead = '', cell = '', rest = ''] = match;
  if (ORIGIN.test(cell)) return row;
  // A pipe inside a table cell ends the cell; links with an alias need it escaped.
  return `${lead}${cell} (from ${origin.replace(/\|/g, '\\|')})${rest}`;
}

/** The loot of a session note's "## Loot" section, each line marked with `origin` (a link). */
export function carriedLoot(text: string, origin: string): Loot {
  const { lines } = toLines(text);
  const loot: Loot = { header: [], rows: [], items: [] };
  const at = section(lines, LOOT_HEADING);
  if (at === null) return loot;
  for (let i = at.heading + 1; i < at.end; i++) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';
    if (isRow(line) && isSeparator(next)) {
      if (loot.header.length === 0) loot.header = [line, next];
      i++;
    } else if (isRow(line)) {
      if (!isSeparator(line) && !isBlankRow(line)) loot.rows.push(markRow(line, origin));
    } else if (LIST_ITEM.test(line)) {
      loot.items.push(ORIGIN.test(line) ? line : `${line.trimEnd()} (from ${origin})`);
    }
  }
  return loot;
}

/**
 * A new session note with carried loot in its "## Loot" section: rows join the section's table
 * (its empty placeholder rows dropped), items follow the section's content. Without a table the
 * previous note's header starts one; without a "## Loot" heading, one is appended.
 */
export function withLoot(text: string, loot: Loot): string {
  if (loot.rows.length === 0 && loot.items.length === 0) return text;
  const note = toLines(text);
  const { lines } = note;
  const header = loot.header.length > 0 ? loot.header : ['| Item | Who has it |', '| --- | --- |'];
  const found = ensureLootSection(lines);
  if (found === null) return text;
  let at = dropBlankRows(lines, found);
  if (loot.rows.length > 0) at = insertRows(lines, at, loot.rows, header);
  if (loot.items.length > 0) insertItems(lines, at, loot.items);
  return fromLines(note);
}

/** The "## Loot" section, appended (after a blank line) at the end of the note when it has none. */
function ensureLootSection(lines: string[]): Section | null {
  const at = section(lines, LOOT_HEADING);
  if (at !== null) return at;
  appendAtEnd(lines, ['## Loot']);
  return section(lines, LOOT_HEADING);
}

/** The section without the template's empty table rows. */
function dropBlankRows(lines: string[], at: Section): Section {
  let end = at.end;
  for (let i = at.end - 1; i > at.heading; i--) {
    if (isBlankRow(lines[i] ?? '')) {
      lines.splice(i, 1);
      end--;
    }
  }
  return { ...at, end };
}

/**
 * The rows after the last row of the section's table; without a table, a new one with `header`
 * after the section's content.
 */
function insertRows(lines: string[], at: Section, rows: string[], header: string[]): Section {
  let separator = -1;
  for (let i = at.heading + 1; i < at.end && separator === -1; i++) {
    if (isSeparator(lines[i] ?? '')) separator = i;
  }
  if (separator === -1) {
    // A blank line after the heading or before the table either way.
    const block = ['', ...header, ...rows];
    lines.splice(contentEnd(lines, at), 0, ...block);
    return { ...at, end: at.end + block.length };
  }
  let last = separator;
  while (last + 1 < at.end && isRow(lines[last + 1] ?? '')) last++;
  lines.splice(last + 1, 0, ...rows);
  return { ...at, end: at.end + rows.length };
}

/** The items after the section's content, a blank line between them and a heading or a table. */
function insertItems(lines: string[], at: Section, items: string[]): void {
  const end = contentEnd(lines, at);
  const gap = end === at.heading + 1 || isRow(lines[end - 1] ?? '') ? [''] : [];
  lines.splice(end, 0, ...gap, ...items);
}

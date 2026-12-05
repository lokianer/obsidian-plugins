// Splitting a note into lines and back, keeping its line endings and a BOM.

const BOM = '\uFEFF';

export interface NoteLines {
  lines: string[];
  eol: '\n' | '\r\n';
  bom: boolean;
}

export function toLines(text: string): NoteLines {
  const bom = text.startsWith(BOM);
  const body = bom ? text.slice(1) : text;
  return { lines: body.split(/\r?\n/), eol: body.includes('\r\n') ? '\r\n' : '\n', bom };
}

export function fromLines({ lines, eol, bom }: NoteLines): string {
  return (bom ? BOM : '') + lines.join(eol);
}

/** The index of the first line after the frontmatter block (0 when there is none). */
export function bodyStart(lines: readonly string[]): number {
  if (lines[0]?.trimEnd() !== '---') return 0;
  const close = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  return close === -1 ? 0 : close + 1;
}

const HEADING = /^#{1,6}\s/;
const LOG_HEADING = /^##\s+log\s*$/i;

/** A section of a note: its heading line and the line after its end (next heading or end). */
export interface Section {
  heading: number;
  end: number;
}

/** A section by its heading. */
export function section(lines: readonly string[], heading: RegExp): Section | null {
  for (let i = bodyStart(lines); i < lines.length; i++) {
    if (heading.test(lines[i]?.trim() ?? '')) {
      let end = i + 1;
      while (end < lines.length && !HEADING.test(lines[end] ?? '')) end++;
      return { heading: i, end };
    }
  }
  return null;
}

/** The `## Log` section. */
export function logSection(lines: readonly string[]): Section | null {
  return section(lines, LOG_HEADING);
}

/** The line after a section's last non-empty line (right after the heading when it is empty). */
export function contentEnd(lines: readonly string[], at: Section): number {
  let last = at.end - 1;
  while (last > at.heading && (lines[last]?.trim() ?? '') === '') last--;
  return last + 1;
}

/**
 * Appends `block` (a heading and what follows it) at the end of the note, after a blank line
 * unless the note ends in one. A final newline stays final: the block goes before the empty last
 * element it leaves.
 */
export function appendAtEnd(lines: string[], block: readonly string[]): void {
  const at = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
  const lead = at > 0 && lines[at - 1]?.trim() !== '' ? [''] : [];
  lines.splice(at, 0, ...lead, ...block);
}

/** Whether line `i` lies in a `> [!gm]` callout (it and the lines above it start with `>`). */
export function inGmCallout(lines: readonly string[], i: number): boolean {
  for (let j = i; j >= 0; j--) {
    const line = lines[j]?.trimStart() ?? '';
    if (!line.startsWith('>')) return false;
    if (/^>\s*\[!gm\]/i.test(line)) return true;
  }
  return false;
}

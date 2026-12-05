// One history line per change, written under "## Log" of tonight's session note:
//   - 20:31 Order of the Lantern → The Gutter Court: −2 → −3
// A secret change goes into a "> [!gm]" callout. The line is inserted; nothing else is touched.

import {
  appendAtEnd,
  contentEnd,
  fromLines,
  inGmCallout,
  logSection,
  type Section,
  toLines,
} from './text';

export interface LogChange {
  /** `HH:MM`, local time. */
  time: string;
  from: string;
  to: string;
  /** Null for "no value" (an added or removed entry), written as an em dash. */
  before: number | null;
  after: number | null;
}

/** A value as the log writes it: `+3`, `0`, `−3` (typographic minus) or `—` for none. */
export function formatValue(value: number | null): string {
  if (value === null) return '—';
  return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';
}

export function formatLogLine(change: LogChange): string {
  const { time, from, to, before, after } = change;
  return `- ${time} ${from} → ${to}: ${formatValue(before)} → ${formatValue(after)}`;
}

/** `HH:MM` of a date, local time. */
export function clockTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * The note with `line` added to its "## Log" section: after the section's last content, before the
 * next heading; a secret line joins a `[!gm]` callout ending the section, or opens one. Without a
 * "## Log" heading, the heading and the line are appended at the end of the note.
 */
export function appendToLog(
  text: string,
  line: string,
  options: { secret?: boolean } = {},
): string {
  const note = toLines(text);
  const { lines } = note;
  const secret = options.secret === true;
  const section = logSection(lines);
  if (section === null) {
    appendAtEnd(lines, ['## Log', '', ...(secret ? ['> [!gm]', `> ${line}`] : [line])]);
  } else {
    const at = logInsertAt(lines, section);
    lines.splice(at.after, 0, ...logBlock(line, secret, at));
  }
  return fromLines(note);
}

/** Where a line joins the log: after its last content, which may be a quote or a `[!gm]` callout. */
interface LogInsert {
  after: number;
  /** The section has nothing but blank lines. */
  empty: boolean;
  quote: boolean;
  callout: boolean;
}

function logInsertAt(lines: readonly string[], section: Section): LogInsert {
  const last = contentEnd(lines, section) - 1;
  const quote = (lines[last] ?? '').trimStart().startsWith('>');
  const empty = last === section.heading;
  return { after: last + 1, empty, quote, callout: !empty && quote && inGmCallout(lines, last) };
}

/** The lines to insert: a secret line joins the callout or opens one. */
function logBlock(line: string, secret: boolean, at: LogInsert): string[] {
  if (secret) return at.callout ? [`> ${line}`] : ['', '> [!gm]', `> ${line}`];
  // A list item right under a quote would read as part of it in some renderers: leave a gap.
  return at.empty || at.quote ? ['', line] : [line];
}

const LOG_LINE = /^- \d{1,2}:\d{2} (.*)$/;

/**
 * Tonight's `## Log` without the plain lines `- HH:MM …` whose text `drop` picks (lines inside a
 * `> [!gm]` callout and anything else stay); a blank line left doubled is dropped too. Returns the
 * text and how many lines went.
 */
export function removeFromLog(
  text: string,
  drop: (line: string) => boolean,
): { text: string; removed: number } {
  const note = toLines(text);
  const section = logSection(note.lines);
  if (section === null) return { text, removed: 0 };
  const body = note.lines.slice(section.heading + 1, section.end);
  const kept = body.filter((line) => {
    const m = LOG_LINE.exec(line);
    return m === null || !drop(m[1] ?? '');
  });
  const removed = body.length - kept.length;
  if (removed === 0) return { text, removed: 0 };
  const tidy = kept.filter((line, i) => line.trim() !== '' || (kept[i - 1] ?? 'x').trim() !== '');
  note.lines.splice(section.heading + 1, body.length, ...tidy);
  return { text: fromLines(note), removed };
}

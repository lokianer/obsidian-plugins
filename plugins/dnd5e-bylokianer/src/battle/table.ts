// The running fight as a `## Combat` section of the encounter note: a line with the round and whose
// turn it is, then a Markdown table — initiative, combatant, hit points, armour class, conditions.
// Written from the fight, read back into it; only this section of the note ever changes. Pure.

import { tableCells } from '../markdown/table';
import type { Combatant, Condition, Fight, Fighter } from './fight';

export const HEADING = '## Combat';

export interface Row {
  init: number | null;
  id: string;
  hp: number;
  maxHp: number;
  temp: number;
  ac: number | null;
  conditions: Condition[];
  concentration: boolean;
  saves: { ok: number; fail: number };
}

export interface Table {
  round: number;
  turn: string | null;
  ended: boolean;
  rows: Row[];
}

const cell = (s: string) => s.replace(/\|/g, '\\|');

/** The combatant's cell: its note linked (`[[Sable]] 2`), else its id. */
function who(c: Combatant): string {
  if (c.path === null) return cell(c.id);
  return `[[${c.name}]]${c.id.slice(c.name.length)}`;
}

function marks(c: Combatant): string {
  const parts = c.conditions.map((k) => (k.rounds === null ? k.name : `${k.name} (${k.rounds})`));
  if (c.concentration) parts.push('concentration');
  if (!c.pc && c.hp <= 0) parts.push('defeated');
  if (c.pc && c.saves.fail >= 3) parts.push('dead');
  else if (c.pc && c.hp <= 0) {
    parts.push(`down ${'✓'.repeat(c.saves.ok)}${'✗'.repeat(c.saves.fail)}`.trim());
  }
  return cell(parts.join(', '));
}

const rowLine = (c: Combatant) =>
  `| ${c.init ?? '—'} | ${who(c)} | ${c.hp}/${c.maxHp}${c.temp > 0 ? ` +${c.temp}` : ''} | ${c.ac ?? '—'} | ${marks(c)} |`;

/**
 * The section's lines (without the heading) for a fight; `ended` after End combat. `kept` are
 * table lines placed after the row of a combatant (by id), or first when the id is null.
 */
export function combatLines(
  f: Fight,
  ended = false,
  kept: ReadonlyMap<string | null, readonly string[]> = new Map(),
): string[] {
  const status = ended
    ? `Ended after ${f.round} ${f.round === 1 ? 'round' : 'rounds'}`
    : f.round === 0
      ? 'Rolling initiative'
      : `Round ${f.round} · Turn: ${f.turn ?? '—'}`;
  return [
    '',
    status,
    '',
    '| Init | Combatant | HP | AC | Conditions |',
    '| ---: | --- | ---: | ---: | --- |',
    ...(kept.get(null) ?? []),
    ...f.combatants.flatMap((c) => [rowLine(c), ...(kept.get(c.id) ?? [])]),
    '',
  ];
}

/** Where the section is: the heading's line and the line after its last one, or null. */
function section(lines: readonly string[]): { start: number; end: number } | null {
  const start = lines.findIndex((l) => l.trim() === HEADING);
  if (start === -1) return null;
  let end = start + 1;
  while (end < lines.length && !/^#{1,2}\s/.test(lines[end] ?? '')) end++;
  return { start, end };
}

/** The note with its `## Combat` section set to these lines (added at the end if missing). */
export function withCombat(text: string, body: readonly string[]): string {
  const lines = text.split('\n');
  const at = section(lines);
  if (at === null) {
    const trimmed = text.replace(/\s*$/, '');
    return `${trimmed}\n\n${HEADING}\n${body.join('\n')}`.replace(/\n*$/, '\n');
  }
  lines.splice(at.start + 1, at.end - at.start - 1, ...body);
  return lines.join('\n');
}

interface Conditions {
  conditions: Condition[];
  concentration: boolean;
  saves: { ok: number; fail: number };
}

/** The conditions cell: names with optional rounds, `concentration`, `defeated`, `dead`, `down ✓✗`. */
function readConditions(cell: string): Conditions {
  const out: Conditions = { conditions: [], concentration: false, saves: { ok: 0, fail: 0 } };
  for (const part of cell
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)) {
    if (part === 'concentration') out.concentration = true;
    else if (part === 'defeated') continue;
    else if (part === 'dead') out.saves = { ok: 0, fail: 3 };
    else if (part.startsWith('down')) {
      out.saves = { ok: (part.match(/✓/g) ?? []).length, fail: (part.match(/✗/g) ?? []).length };
    } else {
      const m = /^(.*?)\s*\((\d+)\)$/.exec(part);
      out.conditions.push(
        m === null ? { name: part, rounds: null } : { name: m[1] ?? part, rounds: Number(m[2]) },
      );
    }
  }
  return out;
}

/** The hit points cell `5/20 +3`, or null when it is none. */
function readHp(cell: string): { hp: number; maxHp: number; temp: number } | null {
  const m = /^(-?\d+)\s*\/\s*(\d+)(?:\s*\+\s*(\d+))?/.exec(cell);
  if (m === null) return null;
  return { hp: Number(m[1]), maxHp: Number(m[2]), temp: m[3] === undefined ? 0 : Number(m[3]) };
}

function readInit(cell: string): number | null {
  const n = Number(cell);
  return cell === '' || cell === '—' || !Number.isFinite(n) ? null : n;
}

function readRow(line: string): Row | null {
  const [init = '', name = '', hp = '', ac = '', conds = ''] = tableCells(line);
  const points = readHp(hp);
  if (points === null) return null;
  return {
    init: readInit(init),
    id: name.replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/, '$1').trim(),
    ...points,
    ac: ac === '—' || ac === '' ? null : Number(ac),
    ...readConditions(conds),
  };
}

/** The line with the round and whose turn it is. */
const STATUS = /^(Round \d+|Rolling initiative|Ended after)/;

const isPipe = (line: string) => line.trim().startsWith('|');

/**
 * Where the combat table is in the section's lines: its first table line, and the line after its
 * last one. The table ends at its first line that is no table line, so a table the GM keeps further
 * down (under a subheading) is never the fight's.
 */
function tableAt(body: readonly string[]): { first: number; end: number } | null {
  const first = body.findIndex(isPipe);
  if (first === -1) return null;
  let end = first;
  while (end < body.length && isPipe(body[end] ?? '')) end++;
  return { first, end };
}

/** The combat table's lines after its header and separator. */
function tableRows(body: readonly string[]): string[] {
  const at = tableAt(body);
  return at === null ? [] : body.slice(at.first, at.end).slice(2);
}

/** The `## Combat` section read back, or null when the note has none. */
export function readCombat(text: string): Table | null {
  const lines = text.split('\n');
  const at = section(lines);
  if (at === null) return null;
  const body = lines.slice(at.start + 1, at.end);
  const status = body.find((l) => STATUS.test(l.trim()))?.trim() ?? '';
  const round = Number(
    /^Round (\d+)/.exec(status)?.[1] ?? /^Ended after (\d+)/.exec(status)?.[1] ?? 0,
  );
  const turn = /Turn: (.+)$/.exec(status)?.[1]?.trim() ?? null;
  const rows = tableRows(body)
    .map(readRow)
    .filter((r): r is Row => r !== null);
  return { round, turn: turn === '—' ? null : turn, ended: status.startsWith('Ended'), rows };
}

/** The `## Combat` table's lines after header and separator, each with its row if it reads. */
function sectionRows(text: string): { line: string; row: Row | null }[] {
  const lines = text.split('\n');
  const at = section(lines);
  if (at === null) return [];
  return tableRows(lines.slice(at.start + 1, at.end)).map((line) => ({ line, row: readRow(line) }));
}

/** The `## Combat` table lines after header and separator that no row can be read from. */
export function unreadRows(text: string): string[] {
  return sectionRows(text)
    .filter((r) => r.row === null)
    .map((r) => r.line);
}

/** A table as a comparable string (null for no section). */
export function tableKey(table: Table | null): string {
  return table === null ? 'none' : JSON.stringify(table);
}

/** The key of what `combatLines(f, ended)` reads back as. */
export function fightKey(f: Fight, ended: boolean): string {
  return tableKey(readCombat(withCombat('', combatLines(f, ended))));
}

const isStatus = (line: string) => STATUS.test(line.trim());

/**
 * The combat table's rows no row reads from (typed by hand, half done), each placed after the row
 * it follows (the nearest one the fight still has), or first.
 */
function keptLines(rows: readonly string[], f: Fight): Map<string | null, string[]> {
  const ids = new Set(f.combatants.map((c) => c.id));
  const kept = new Map<string | null, string[]>();
  let after: string | null = null;
  for (const line of rows) {
    const row = readRow(line);
    if (row === null) kept.set(after, [...(kept.get(after) ?? []), line]);
    else if (ids.has(row.id)) after = row.id;
  }
  return kept;
}

/** The section's lines with its status line and table set to the fight; every other line kept. */
function fightBody(body: readonly string[], f: Fight, ended: boolean): string[] {
  const table = tableAt(body);
  if (table === null) {
    // No table yet: the fight first, then what the section held, its old status line aside.
    const fresh = combatLines(f, ended);
    const at = body.findIndex(isStatus);
    const rest = body.filter((_, i) => i !== at);
    return rest.some((l) => l.trim() !== '') ? [...fresh.slice(0, -1), ...rest] : fresh;
  }
  const fresh = combatLines(f, ended, keptLines(tableRows(body), f));
  const status = fresh[1] ?? '';
  const before = body.slice(0, table.first);
  const after = body.slice(table.end);
  const at = before.findIndex(isStatus);
  const below = after.findIndex(isStatus);
  if (at !== -1) before[at] = status;
  else if (below !== -1) after[below] = status;
  else before.push(status, '');
  return [...before, ...fresh.slice(3, -1), ...after];
}

/**
 * The note with its `## Combat` section set to the fight: only its status line and its table's
 * rows change. A row no row reads from (typed by hand, half done) stays as it is, after the row it
 * follows in the note, and every other line of the section stays too, so the tab never writes over
 * or drops what it cannot read.
 */
export function withFight(text: string, f: Fight, ended: boolean): string {
  const lines = text.split('\n');
  const at = section(lines);
  if (at === null) return withCombat(text, combatLines(f, ended));
  return withCombat(text, fightBody(lines.slice(at.start + 1, at.end), f, ended));
}

/** A combatant's name without its member number: `Owlbear 3` → `Owlbear`, `Sable (2)` → `Sable`. */
export function baseName(id: string): string {
  return id.replace(/\s+(?:\d+|\(\d+\))$/, '');
}

/**
 * The fight a table holds, its combatants matched to the fighters the note lists now (by id);
 * a row the note does not list (added mid-fight) takes its fighter from `extras`, by id, and
 * otherwise still fights as a plain combatant.
 */
export function restore(
  table: Table,
  fresh: Fight,
  extras: ReadonlyMap<string, Fighter> = new Map(),
): Fight {
  const byId = new Map(fresh.combatants.map((c) => [c.id, c]));
  const extra = (id: string): (Fighter & { id: string }) | undefined => {
    const f = extras.get(id);
    return f === undefined ? undefined : { ...f, id, group: id === f.name ? f.group : f.name };
  };
  const combatants = table.rows.map((row): Combatant => {
    const base: Fighter & { id: string } = byId.get(row.id) ??
      extra(row.id) ?? {
        id: row.id,
        name: row.id,
        side: 'enemy',
        pc: false,
        ac: row.ac,
        maxHp: row.maxHp,
        initBonus: 0,
        dex: 10,
        path: null,
        monster: null,
        xp: null,
        group: null,
      };
    return {
      ...base,
      ac: row.ac ?? base.ac,
      maxHp: row.maxHp,
      init: row.init,
      hp: row.hp,
      temp: row.temp,
      conditions: row.conditions,
      concentration: row.concentration,
      saves: row.saves,
    };
  });
  return { round: table.round, turn: table.turn, combatants };
}

/** The note without its `## Combat` section (the heading, its lines and the blank line before). */
export function withoutCombat(text: string): string {
  const lines = text.split('\n');
  const at = section(lines);
  if (at === null) return text;
  // The last section takes the blank lines before it along; between sections one blank stays.
  let start = at.start;
  if (at.end === lines.length) {
    while (start > 0 && (lines[start - 1] ?? '').trim() === '') start--;
  }
  lines.splice(start, at.end - start);
  return lines.join('\n').replace(/\n*$/, '\n');
}

// A character's play state in its note: read leniently from the frontmatter, written back key by
// key (only what changed, neutral values taken out), and mapped to and from a combatant of the
// Battle tab. Pure; every writer calls `playChange` inside `processFrontMatter`.

import { type PlayState, vitalsOf } from '@obsidian-plugins/rules';

import type { Condition } from '../battle/fight';
import { isRecord, same } from './note';

/** A number, or a string that is one; undefined otherwise. */
function numeric(v: unknown): number | undefined {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

/** A whole number of at least 0; undefined otherwise. */
function count(v: unknown): number | undefined {
  const n = numeric(v);
  return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The note's keys inside `spent` that are not resource ids. */
const SPENT_KEYS = new Set(['slots', 'pact', 'hit_dice']);

/**
 * The play state of a note. A missing key is its neutral value; a key (or an entry of `spent` or
 * `death_saves`) that cannot be read is neutral too and reported by its dotted key.
 */
export function readPlay(fm: Record<string, unknown> | undefined): {
  state: PlayState;
  problems: string[];
} {
  const problems: string[] = [];
  const report = (key: string) => {
    if (!problems.includes(key)) problems.push(key);
  };
  const read = <T>(key: string, v: unknown, as: (v: unknown) => T | undefined, neutral: T): T => {
    if (v === undefined || v === null) return neutral;
    const out = as(v);
    if (out === undefined) report(key);
    return out ?? neutral;
  };
  const note = fm ?? {};

  const hp = read<number | null>('hp_current', note.hp_current, count, null);
  const temp = read('hp_temp', note.hp_temp, count, 0);

  const spent: PlayState['spent'] = { slots: [], pact: 0, hitDice: {}, resources: {} };
  const raw = read('spent', note.spent, (v) => (isRecord(v) ? v : undefined), {});
  /** The entries of a map in `spent`, each read as a count; a bad key or value is reported. */
  const entries = (key: string, v: unknown, id: (k: string) => number | undefined) => {
    const out: [number, number][] = [];
    const map = read(`spent.${key}`, v, (x) => (isRecord(x) ? x : undefined), {});
    for (const [k, value] of Object.entries(map)) {
      const at = id(k);
      const n = count(value);
      if (at === undefined || n === undefined) report(`spent.${key}`);
      else out.push([at, n]);
    }
    return out;
  };
  for (const [level, n] of entries('slots', raw.slots, (k) => {
    const level = count(k);
    return level !== undefined && level >= 1 && level <= 9 ? level : undefined;
  })) {
    while (spent.slots.length < level) spent.slots.push(0);
    spent.slots[level - 1] = n;
  }
  spent.pact = read('spent.pact', raw.pact, count, 0);
  for (const [die, n] of entries('hit_dice', raw.hit_dice, (k) =>
    /^d\d+$/.test(k) ? Number(k.slice(1)) : undefined,
  )) {
    spent.hitDice[die] = n;
  }
  for (const [id, value] of Object.entries(raw)) {
    if (SPENT_KEYS.has(id) || value === undefined || value === null) continue;
    const n = count(value);
    if (n === undefined) report(`spent.${id}`);
    else spent.resources[id] = n;
  }

  const conditions = read(
    'conditions',
    note.conditions,
    (v) => {
      const list = Array.isArray(v) ? v : [v];
      return list.every((x) => typeof x === 'string')
        ? list.map((x) => x.trim()).filter((x) => x !== '')
        : undefined;
    },
    [] as string[],
  );

  const saves = read('death_saves', note.death_saves, (v) => (isRecord(v) ? v : undefined), {});
  const save = (key: 'success' | 'failure') =>
    clamp(read(`death_saves.${key}`, saves[key], count, 0), 0, 3);
  const deathSaves = { success: save('success'), failure: save('failure') };

  const exhaustion = clamp(read('exhaustion', note.exhaustion, count, 0), 0, 6);
  const inspiration = read(
    'heroic_inspiration',
    note.heroic_inspiration,
    (v) => (typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : undefined),
    false,
  );

  return {
    state: { hp, temp, spent, conditions, deathSaves, exhaustion, inspiration },
    problems,
  };
}

/** The note's play keys of a state, neutral values left out. */
function noteKeys(state: PlayState): Record<string, unknown> {
  const nonZero = (entries: [string, number][]) =>
    Object.fromEntries(entries.filter(([, n]) => n !== 0));
  const slots = nonZero(state.spent.slots.map((n, i) => [String(i + 1), n]));
  const hitDice = nonZero(Object.entries(state.spent.hitDice).map(([d, n]) => [`d${d}`, n]));
  const spent: Record<string, unknown> = {
    ...(Object.keys(slots).length > 0 ? { slots } : {}),
    ...(state.spent.pact !== 0 ? { pact: state.spent.pact } : {}),
    ...(Object.keys(hitDice).length > 0 ? { hit_dice: hitDice } : {}),
    ...nonZero(Object.entries(state.spent.resources).filter(([id]) => !SPENT_KEYS.has(id))),
  };
  const { success, failure } = state.deathSaves;
  return {
    ...(state.hp !== null ? { hp_current: state.hp } : {}),
    ...(state.temp !== 0 ? { hp_temp: state.temp } : {}),
    ...(Object.keys(spent).length > 0 ? { spent } : {}),
    ...(state.conditions.length > 0 ? { conditions: [...state.conditions] } : {}),
    ...(success !== 0 || failure !== 0 ? { death_saves: { success, failure } } : {}),
    ...(state.exhaustion !== 0 ? { exhaustion: state.exhaustion } : {}),
    ...(state.inspiration ? { heroic_inspiration: true } : {}),
  };
}

/**
 * Writes into `target` each key whose value differs between `before` (what the note reads as) and
 * `after`; inside a map the note already has, entry by entry, so entries that did not change stay
 * as written. A map left empty is removed. Returns whether anything changed.
 */
function patch(
  target: Record<string, unknown>,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): boolean {
  let changed = false;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const was = before[key];
    const now = after[key];
    if (same(was, now)) continue;
    const own = target[key];
    if (
      isRecord(own) &&
      (isRecord(was) || was === undefined) &&
      (isRecord(now) || now === undefined)
    ) {
      patch(own, isRecord(was) ? was : {}, isRecord(now) ? now : {});
      if (Object.keys(own).length === 0) delete target[key];
    } else if (now === undefined) {
      delete target[key];
    } else {
      target[key] = structuredClone(now);
    }
    changed = true;
  }
  return changed;
}

/**
 * Writes the keys whose value differs from what the note reads as; a key that could not be read
 * stays as written unless its value changed. Neutral values leave the note; `hp_current` stays
 * once written. Returns whether anything changed.
 */
export function applyPlay(fm: Record<string, unknown>, state: PlayState): boolean {
  return patch(fm, noteKeys(readPlay(fm).state), noteKeys(state));
}

/** The one write every play change goes through, inside `processFrontMatter`. */
export function playChange(
  fm: Record<string, unknown>,
  change: (s: PlayState) => PlayState,
): boolean {
  return applyPlay(fm, change(readPlay(fm).state));
}

/** Long-rest changes as snapshots: `rest_choices[<key>] = { level, values }`. */
export function applyRestChoices(
  fm: Record<string, unknown>,
  values: Record<string, string[]>,
  level: number,
): void {
  const choices = isRecord(fm.rest_choices) ? fm.rest_choices : {};
  for (const [key, list] of Object.entries(values)) choices[key] = { level, values: [...list] };
  fm.rest_choices = choices;
}

/** What the Battle tab keeps of a player character. */
export interface FightValues {
  hp: number;
  temp: number;
  conditions: Condition[];
  saves: { ok: number; fail: number };
}

const EXHAUSTION = /^exhaustion (\d+)$/;

/** A fighter's start from the note: hit points at most the maximum, exhaustion as a condition. */
export function fighterStart(state: PlayState, max: number): FightValues {
  const names = [
    ...state.conditions,
    ...(state.exhaustion > 0 ? [`exhaustion ${state.exhaustion}`] : []),
  ];
  return {
    hp: vitalsOf(state, max).hp,
    temp: state.temp,
    conditions: names.map((name) => ({ name, rounds: null })),
    saves: { ok: state.deathSaves.success, fail: state.deathSaves.failure },
  };
}

/** The fight's values in the note's state: conditions without rounds, `exhaustion <n>` apart. */
export function combatantPlay(state: PlayState, c: FightValues): PlayState {
  let exhaustion = 0;
  const conditions: string[] = [];
  for (const { name } of c.conditions) {
    const match = EXHAUSTION.exec(name);
    if (match !== null) exhaustion = clamp(Number(match[1]), 0, 6);
    else if (!conditions.includes(name)) conditions.push(name);
  }
  return {
    ...state,
    hp: c.hp,
    temp: c.temp,
    conditions,
    deathSaves: { success: c.saves.ok, failure: c.saves.fail },
    exhaustion,
  };
}

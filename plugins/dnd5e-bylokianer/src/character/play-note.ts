// A character's play state in its note: read leniently from the frontmatter, written back key by
// key (only what changed, neutral values taken out), and mapped to and from a combatant of the
// Battle tab. Pure; every writer calls `playChange` inside `processFrontMatter`.

import {
  canRest,
  derive,
  type PlayState,
  type Rules,
  type Sheet,
  vitalsOf,
} from '@obsidian-plugins/rules';

import { srdCondition } from '../battle/conditions';
import type { Condition } from '../battle/fight';
import { typeOf } from '../campaign/scope';
import { isRecord, readCharacter, readSnapshot, same } from './note';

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

/** The note's `conditions` as a list: one value as a one-item list. */
const conditionList = (v: unknown): unknown[] =>
  v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];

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

  const listed = conditionList(note.conditions);
  const conditions = listed.flatMap((x) =>
    typeof x === 'string' && x.trim() !== '' ? [x.trim()] : [],
  );
  if (listed.some((x) => typeof x !== 'string')) report('conditions');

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
  const deathSaves = nonZero([
    ['success', state.deathSaves.success],
    ['failure', state.deathSaves.failure],
  ]);
  return {
    ...(state.hp !== null ? { hp_current: state.hp } : {}),
    ...(state.temp !== 0 ? { hp_temp: state.temp } : {}),
    ...(Object.keys(spent).length > 0 ? { spent } : {}),
    ...(state.conditions.length > 0 ? { conditions: [...state.conditions] } : {}),
    ...(Object.keys(deathSaves).length > 0 ? { death_saves: deathSaves } : {}),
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
  // Conditions that are not text stay in the list whenever the readable ones change.
  const unread = conditionList(fm.conditions).filter((x) => typeof x !== 'string');
  const before = fm.conditions;
  const changed = patch(fm, noteKeys(readPlay(fm).state), noteKeys(state));
  if (unread.length > 0 && fm.conditions !== before) {
    fm.conditions = [...conditionList(fm.conditions), ...unread];
  }
  return changed;
}

/** The one write every play change goes through, inside `processFrontMatter`. */
export function playChange(
  fm: Record<string, unknown>,
  change: (s: PlayState) => PlayState,
): boolean {
  return applyPlay(fm, change(readPlay(fm).state));
}

/**
 * Long-rest changes as snapshots: `rest_choices[<key>] = { level, values }`, an empty list removing
 * its key and an empty map `rest_choices`. Changes nothing when `rest_choices` is not a map or a
 * snapshot it would replace is malformed (both reported on the sheet), so neither is lost. Returns
 * whether anything changed.
 */
export function applyRestChoices(
  fm: Record<string, unknown>,
  values: Record<string, string[]>,
  level: number,
): boolean {
  const keys = Object.keys(values);
  if (!restChoicesWritable(fm, keys)) return false;
  const own = fm.rest_choices;
  const choices = isRecord(own) ? own : {};
  let changed = false;
  for (const key of keys) {
    const list = values[key]!;
    const next = list.length > 0 ? { level, values: [...list] } : undefined;
    if (same(choices[key], next)) continue;
    if (next === undefined) delete choices[key];
    else choices[key] = next;
    changed = true;
  }
  if (Object.keys(choices).length > 0) fm.rest_choices = choices;
  else if (own !== undefined) {
    delete fm.rest_choices;
    changed = true;
  }
  return changed;
}

/**
 * Whether `applyRestChoices` may write these keys: `rest_choices` is a map or missing, and no
 * snapshot it would replace is malformed.
 */
export function restChoicesWritable(fm: Record<string, unknown>, keys: string[]): boolean {
  const own = fm.rest_choices;
  if (own === undefined || own === null) return true;
  if (!isRecord(own)) return false;
  return !keys.some((k) => own[k] !== undefined && readSnapshot(own[k]) === null);
}

/**
 * A rest in a built character's note, inside one `processFrontMatter`: the rest against the
 * character as the note stands now (a level added while the dialog was open counts), then the
 * changed Long Rest choices as snapshots at the note's current level. `not-built` and `refused`
 * (the character cannot rest now: 0 hit points or dead) write nothing; `unreadable` wrote the rest
 * but kept `rest_choices` as it was.
 */
export function writeRest(
  fm: Record<string, unknown>,
  rules: Rules,
  rest: (s: PlayState, sheet: Sheet) => PlayState,
  choices: Record<string, string[]>,
): 'ok' | 'not-built' | 'refused' | 'unreadable' {
  const character = readCharacter(fm);
  if (character === null) return 'not-built';
  if (!canRest(readPlay(fm).state)) return 'refused';
  const sheet = derive(character, rules);
  playChange(fm, (s) => rest(s, sheet));
  const keys = Object.keys(choices);
  if (keys.length === 0) return 'ok';
  if (!restChoicesWritable(fm, keys)) return 'unreadable';
  applyRestChoices(fm, choices, character.levels.length);
  return 'ok';
}

/** What the Battle tab keeps of a player character. */
export interface FightValues {
  hp: number;
  temp: number;
  conditions: Condition[];
  saves: { ok: number; fail: number };
}

const EXHAUSTION = /^exhaustion (\d+)$/i;

/** The exhaustion level among a combatant's conditions (`exhaustion 2`), the last one counting. */
export function exhaustionOf(conditions: readonly Condition[]): number {
  let level = 0;
  for (const { name } of conditions) {
    const match = EXHAUSTION.exec(name);
    if (match !== null) level = clamp(Number(match[1]), 0, 6);
  }
  return level;
}

/**
 * A fighter's start from the note: hit points at most the maximum, exhaustion as a condition, an
 * SRD condition by its id whatever its case, each once.
 */
export function fighterStart(state: PlayState, max: number): FightValues {
  const names: string[] = [];
  for (const name of state.conditions) {
    if (EXHAUSTION.test(name)) continue;
    const id = srdCondition(name) ?? name;
    if (!names.includes(id)) names.push(id);
  }
  if (state.exhaustion > 0) names.push(`exhaustion ${state.exhaustion}`);
  return {
    hp: vitalsOf(state, max).hp,
    temp: state.temp,
    conditions: names.map((name) => ({ name, rounds: null })),
    saves: { ok: state.deathSaves.success, fail: state.deathSaves.failure },
  };
}

/** The fight's values in the note's state: conditions without rounds, `exhaustion <n>` apart. */
export function combatantPlay(state: PlayState, c: FightValues): PlayState {
  const conditions: string[] = [];
  for (const { name } of c.conditions) {
    if (!EXHAUSTION.test(name) && !conditions.includes(name)) conditions.push(name);
  }
  return {
    ...state,
    hp: c.hp,
    temp: c.temp,
    conditions,
    deathSaves: { success: clamp(c.saves.ok, 0, 3), failure: clamp(c.saves.fail, 0, 3) },
    exhaustion: exhaustionOf(c.conditions),
  };
}

/**
 * A fight's change to a character as a change of the note's state: only the values that differ
 * between `before` and `after` (as the note keeps them) are set, a condition added or removed one
 * by one (SRD ones in any case); everything else stays as the note has it now.
 */
export function fightChange(state: PlayState, before: FightValues, after: FightValues): PlayState {
  const was = combatantPlay(state, before);
  const now = combatantPlay(state, after);
  const id = (name: string) => srdCondition(name) ?? name;
  const has = (list: readonly string[], name: string) => list.some((x) => id(x) === id(name));
  const conditions = [
    ...state.conditions.filter((name) => !has(was.conditions, name) || has(now.conditions, name)),
    ...now.conditions.filter((name) => !has(was.conditions, name) && !has(state.conditions, name)),
  ];
  const pick = <T>(of: (s: PlayState) => T): T => (of(was) === of(now) ? of(state) : of(now));
  return {
    ...state,
    hp: pick((s) => s.hp),
    temp: pick((s) => s.temp),
    conditions,
    deathSaves: {
      success: pick((s) => s.deathSaves.success),
      failure: pick((s) => s.deathSaves.failure),
    },
    exhaustion: pick((s) => s.exhaustion),
  };
}

/** A character note's start in a fight (`type: character`); undefined for any other note. */
export function characterStart(
  fm: Record<string, unknown> | undefined,
  max: number,
): FightValues | undefined {
  return typeOf(fm) === 'character' ? fighterStart(readPlay(fm).state, max) : undefined;
}

/** The note's keys a fight writes. */
const FIGHT_KEYS = ['hp_current', 'hp_temp', 'conditions', 'death_saves', 'exhaustion'];

/**
 * Whether a character note holds any value a fight keeps: written by a fight or the sheet since
 * C4, so the note is at least as current as a fight table saved with it.
 */
export function hasPlay(fm: Record<string, unknown> | undefined): boolean {
  return typeOf(fm) === 'character' && FIGHT_KEYS.some((k) => fm?.[k] != null);
}

/**
 * The values as the note keeps them (through `combatantPlay` and back), as one string: two values
 * with the same key read the same from the note.
 */
export function noteKey(v: FightValues, max: number): string {
  const back = fighterStart(combatantPlay(readPlay(undefined).state, v), max);
  const names = back.conditions.map((k) => k.name).sort();
  return JSON.stringify([back.hp, back.temp, back.saves.ok, back.saves.fail, names]);
}

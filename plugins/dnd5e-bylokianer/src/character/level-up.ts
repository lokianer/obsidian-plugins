// The level model of the character builder: one level entry of a built character taken as a draft
// (a new level, or an earlier one chosen again), what is wrong with it, what it changes on the
// sheet, and how it is written into the note's `levels`; the book filter of its subclass and feat
// options. Also the helpers the level-1 draft shares: the prune loop and the check of a slot's
// values. Pure.

import {
  type Character,
  type ChoiceSlot,
  derive,
  type LevelEntry,
  levelOptions,
  local,
  multiclassBlockers,
  type Rules,
  type Sheet,
  SRD,
} from '@obsidian-plugins/rules';

import { BOOKS, isBookKey } from '../catalogue/books';
import type { StringKey } from '../i18n/strings';
import { isRecord } from './lenient';
import { readCharacter } from './note';
import { playChange } from './play-note';

// ── shared with the level-1 draft ───────────────────────────────────────────────────────────

/** A choice can open another (a feat's own); a handful of passes reaches every depth there is. */
const MAX_PASSES = 8;

const sameKeys = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b);
};

/** The wanted choices of the keys the slots have. */
function pick(wanted: Record<string, string[]>, slots: ChoiceSlot[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const s of slots) {
    const ids = wanted[s.key];
    if (ids !== undefined) out[s.key] = [...ids];
  }
  return out;
}

/**
 * The character `build` makes from the wanted choices of each scope (`levelOptions`' `at`: null for
 * creation, or a character level), keeping only the keys a slot of that scope has. A slot that
 * only appears after another choice (a feat's own) is found by building again until the kept keys
 * stop changing, at most `MAX_PASSES` times.
 */
export function settle(
  wanted: Record<string, string[]>[],
  scopes: (number | null)[],
  build: (kept: Record<string, string[]>[]) => Character,
  rules: Rules,
): Character {
  let kept = scopes.map((): Record<string, string[]> => ({}));
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const c = build(kept);
    const next = scopes.map((at, i) => pick(wanted[i]!, levelOptions(c, rules, at)));
    const stable = next.every((n, i) => sameKeys(n, kept[i]!));
    kept = next;
    if (stable) break;
  }
  return build(kept);
}

/** The character with the choices of a scope (null: creation, or a character level) replaced. */
function withChoices(
  character: Character,
  at: number | null,
  choices: Record<string, string[]>,
): Character {
  if (at === null) return { ...character, choices };
  return {
    ...character,
    levels: character.levels.map((e, i) => (i === at - 1 ? { ...e, choices } : e)),
  };
}

const slotAt = (c: Character, rules: Rules, at: number | null, key: string) =>
  levelOptions(c, rules, at).find((s) => s.key === key);

/**
 * The values slot `key` of a scope holds that the character also has from elsewhere (a background
 * that grants the same skill, a non-repeatable feat twice), or that it does not qualify for: those
 * the slot would not offer were that value not chosen. A prerequisite chosen in the same entry
 * counts. Spells and ability points are not checked.
 */
export function unqualified(
  character: Character,
  rules: Rules,
  at: number | null,
  key: string,
): string[] {
  const own = at === null ? character.choices : (character.levels[at - 1]?.choices ?? {});
  const values = own[key] ?? [];
  const bad: string[] = [];
  for (const value of new Set(values)) {
    const i = values.indexOf(value);
    const rest = [...values.slice(0, i), ...values.slice(i + 1)];
    const slot = slotAt(withChoices(character, at, { ...own, [key]: rest }), rules, at, key);
    if (slot === undefined || slot.spells !== undefined || slot.choice.gives === 'ability') {
      return [];
    }
    if (!slot.options.some((o) => o.id === value)) bad.push(value);
  }
  return bad;
}

/** Whether a slot is not right: too few, too many of one ability, outside its spellbook or unqualified. */
export function slotBroken(character: Character, rules: Rules, slot: ChoiceSlot): boolean {
  const tooMany =
    slot.each !== undefined &&
    slot.chosen.some((id) => slot.chosen.filter((x) => x === id).length > slot.each!);
  const from = slot.spells?.from;
  return (
    slot.chosen.length < slot.wanted ||
    tooMany ||
    (from !== undefined && slot.chosen.some((id) => !from.includes(id))) ||
    unqualified(character, rules, slot.at, slot.key).length > 0
  );
}

// ── the book filter ─────────────────────────────────────────────────────────────────────────

/**
 * A slot whose options are records (subclasses, feats) with their own book; every other option
 * carries the SRD as a technical default and is never filtered or labelled by book.
 */
export const isRecordSlot = (slot: ChoiceSlot): boolean =>
  'subclasses' in slot.choice.from || 'feats' in slot.choice.from;

/** The books the record slots offer options from: the SRD first, then in `BOOKS` order. */
export function booksOffered(slots: ChoiceSlot[]): string[] {
  const found = new Set(slots.filter(isRecordSlot).flatMap((s) => s.options.map((o) => o.source)));
  const rank = (source: string) =>
    source === SRD ? -1 : isBookKey(source) ? BOOK_ORDER.indexOf(source) : BOOK_ORDER.length;
  // `sort` is stable: books it does not know keep the order they were found in, last.
  return [...found].sort((a, b) => rank(a) - rank(b));
}

/** The slots with the record options of books not in `on` taken out; a chosen one always stays. */
export function bookFilter(slots: ChoiceSlot[], on: ReadonlySet<string>): ChoiceSlot[] {
  return slots.map((slot) =>
    isRecordSlot(slot)
      ? {
          ...slot,
          options: slot.options.filter((o) => on.has(o.source) || slot.chosen.includes(o.id)),
        }
      : slot,
  );
}

const BOOK_ORDER = Object.keys(BOOKS);

// ── the level draft ─────────────────────────────────────────────────────────────────────────

export interface LevelDraft {
  class: string;
  hp: 'average' | number;
  choices: Record<string, string[]>;
  replace: Record<string, [string, string]>;
  /**
   * Only for the first entry chosen again: the creation choices the character has not made (a
   * choice the data gained after the note was built), what the draft picks for them.
   */
  creation?: Record<string, string[]>;
}

/** The keys of the creation choices that hold fewer values than they ask for. */
export function openCreation(character: Character, rules: Rules): string[] {
  return levelOptions(character, rules, null)
    .filter((s) => s.chosen.length < s.wanted)
    .map((s) => s.key);
}

/** The character with the draft's creation choices, if it has any. */
const withCreation = (character: Character, draft: LevelDraft): Character =>
  draft.creation === undefined
    ? character
    : { ...character, choices: { ...character.choices, ...draft.creation } };

/**
 * The entry at character level `at` as a draft, or, for the level after the last, a new one in
 * the class of the last entry. The first level's `max` hit points read as `average`; `withLevel`
 * writes `max` there again. With `rules`, the first entry also takes the creation choices not
 * made yet (`creation`).
 */
export function levelDraft(character: Character, at: number, rules?: Rules): LevelDraft {
  const entry = character.levels[at - 1];
  if (entry === undefined) {
    return {
      class: character.levels[character.levels.length - 1]?.class ?? '',
      hp: 'average',
      choices: {},
      replace: {},
    };
  }
  const open = at === 1 && rules !== undefined ? openCreation(character, rules) : [];
  return {
    class: entry.class,
    hp: entry.hp === 'max' ? 'average' : entry.hp,
    choices: Object.fromEntries(Object.entries(entry.choices).map(([k, v]) => [k, [...v]])),
    replace: Object.fromEntries(
      Object.entries(entry.replace ?? {}).map(([k, v]) => [k, [...v] as [string, string]]),
    ),
    ...(open.length === 0
      ? {}
      : { creation: Object.fromEntries(open.map((k) => [k, [...(character.choices[k] ?? [])]])) }),
  };
}

/**
 * The character with the entry at `at` replaced by the draft (appended for the level after the
 * last), and the draft's creation choices. Choices and replacements of slots the entry no longer
 * has are dropped from that entry only; the other entries stay as they are.
 */
export function withLevel(
  original: Character,
  draft: LevelDraft,
  at: number,
  rules: Rules,
): Character {
  const character = withCreation(original, draft);
  const build = (choices: Record<string, string[]>, replace: LevelDraft['replace']) => {
    const levels = character.levels.slice();
    levels[at - 1] = {
      class: draft.class,
      hp: at === 1 ? 'max' : draft.hp,
      choices,
      ...(Object.keys(replace).length > 0 ? { replace } : {}),
    };
    return { ...character, levels };
  };
  const settled = settle([draft.choices], [at], ([kept]) => build(kept!, draft.replace), rules);
  const swaps = new Set(
    levelOptions(settled, rules, at)
      .filter((s) => s.replace !== undefined)
      .map((s) => s.key),
  );
  const replace = Object.fromEntries(
    Object.entries(draft.replace)
      .filter(([key]) => swaps.has(key))
      .map(([k, v]) => [k, [...v] as [string, string]]),
  );
  return build(settled.levels[at - 1]!.choices, replace);
}

/** Whether a slot's own swap takes a value the slot would not offer without it. */
function swapBroken(character: Character, rules: Rules, slot: ChoiceSlot): boolean {
  const swap = slot.replace?.chosen;
  if (swap === undefined || swap === null || slot.at === null) return false;
  const entry = character.levels[slot.at - 1]!;
  const { [slot.key]: _own, ...replace } = entry.replace ?? {};
  const levels = character.levels.slice();
  levels[slot.at - 1] = { ...entry, replace };
  const bare = slotAt({ ...character, levels }, rules, slot.at, slot.key);
  if (bare === undefined) return true;
  const value = swap[1];
  if (bare.spells !== undefined) {
    return (
      bare.spells.taken.includes(value) ||
      (bare.spells.from !== undefined && !bare.spells.from.includes(value))
    );
  }
  return bare.choice.gives !== 'ability' && !bare.options.some((o) => o.id === value);
}

/** The `choice:` and `replace:` codes of one entry's slots. */
function entryProblems(character: Character, rules: Rules, at: number): string[] {
  const problems: string[] = [];
  for (const slot of levelOptions(character, rules, at)) {
    if (slotBroken(character, rules, slot)) problems.push(`choice:${slot.key}`);
    if (swapBroken(character, rules, slot)) problems.push(`replace:${slot.key}`);
  }
  return problems;
}

/** Appends a code unless the list has it. */
function addCode(problems: string[], code: string): void {
  if (!problems.includes(code)) problems.push(code);
}

/** `class`, `level-20` and `hp`: what is wrong with the draft before any choice is looked at. */
function classProblems(
  character: Character,
  draft: LevelDraft,
  at: number,
  rules: Rules,
): string[] {
  const problems: string[] = [];
  const before = { ...character, levels: character.levels.slice(0, at - 1) };
  const cls = rules.class(draft.class);
  const isNew = !before.levels.some((l) => l.class === draft.class);
  const changed = at < character.levels.length && character.levels[at - 1]!.class !== draft.class;
  if (
    cls === undefined ||
    changed ||
    (isNew && multiclassBlockers(before, rules, draft.class).length > 0)
  ) {
    addCode(problems, 'class');
  }
  if (at > 20) addCode(problems, 'level-20');
  if (
    typeof draft.hp === 'number' &&
    (!Number.isInteger(draft.hp) || draft.hp < 1 || draft.hp > (cls?.hitDie ?? Infinity))
  ) {
    addCode(problems, 'hp');
  }
  return problems;
}

/** How a `level <n>: …` entry of `derive`'s `missing` list reads as a code, by its leading words. */
const MISSING_CODES: readonly (readonly [string, (rest: string) => string])[] = [
  ['replace ', (rest) => `replace:${rest}`],
  ['multiclass ', () => 'class'],
];

/** The codes of `derive`'s missing entries at level `at`, and the later levels it names. */
function deriveProblems(
  c: Character,
  at: number,
  rules: Rules,
): { codes: string[]; later: Set<number> } {
  const codes: string[] = [];
  const later = new Set<number>();
  for (const m of derive(c, rules).missing) {
    const match = /^level (\d+): (.*)$/.exec(m);
    if (match === null) continue;
    const n = Number(match[1]);
    const what = match[2]!;
    if (n > at) later.add(n);
    else if (n < at) continue;
    else {
      const made = MISSING_CODES.find(([prefix]) => what.startsWith(prefix));
      codes.push(made === undefined ? `choice:${what}` : made[1](what.slice(made[0].length)));
    }
  }
  return { codes, later };
}

/**
 * Stable codes: `class` (a class the character may not take, or a class change of an entry that is
 * not the last), `level-20`, `hp` (a number outside 1 … the hit die), `choice:<key>`,
 * `replace:<key>`, and `later:<n>` for an entry after `at` that this draft leaves with a problem.
 */
export function levelProblems(
  character: Character,
  draft: LevelDraft,
  at: number,
  rules: Rules,
): string[] {
  const problems = classProblems(character, draft, at, rules);
  if (rules.class(draft.class) === undefined) return problems;

  const c = withLevel(character, draft, at, rules);
  for (const code of entryProblems(c, rules, at)) addCode(problems, code);
  for (const slot of levelOptions(c, rules, null)) {
    if (slot.key in (draft.creation ?? {}) && slotBroken(c, rules, slot)) {
      addCode(problems, `choice:${slot.key}`);
    }
  }
  const { codes, later } = deriveProblems(c, at, rules);
  for (const code of codes) addCode(problems, code);
  for (let n = at + 1; n <= c.levels.length; n++) {
    if (entryProblems(c, rules, n).length > 0) later.add(n);
  }
  for (const n of [...later].sort((a, b) => a - b)) addCode(problems, `later:${n}`);
  return problems;
}

// ── what changes ────────────────────────────────────────────────────────────────────────────

export interface LevelChange {
  key: StringKey;
  /** The label's placeholders: a spell level, a resource's name. */
  vars?: Record<string, string | number>;
  before: string;
  after: string;
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** The numbers that differ between two sheets, and every feature the second one adds. */
export function levelChanges(before: Sheet, after: Sheet, lang: 'en' | 'de' = 'en'): LevelChange[] {
  const changes: LevelChange[] = [];
  const row = (key: StringKey, a: string, b: string, vars?: LevelChange['vars']) => {
    if (a !== b) changes.push({ key, ...(vars ? { vars } : {}), before: a, after: b });
  };
  row('levelUp.change.level', String(before.level), String(after.level));
  row('levelUp.change.hp', String(before.hp.total), String(after.hp.total));
  row('levelUp.change.ac', String(before.ac.total), String(after.ac.total));
  row('levelUp.change.proficiency', signed(before.proficiency), signed(after.proficiency));
  row('levelUp.change.initiative', signed(before.initiative.total), signed(after.initiative.total));
  const levels = Math.max(before.slots.length, after.slots.length);
  for (let i = 0; i < levels; i++) {
    row('levelUp.change.slots', String(before.slots[i] ?? 0), String(after.slots[i] ?? 0), {
      level: i + 1,
    });
  }
  row('levelUp.change.pactSlots', String(before.pact?.count ?? 0), String(after.pact?.count ?? 0));
  row(
    'levelUp.change.pactLevel',
    String(before.pact?.level ?? '—'),
    String(after.pact?.level ?? '—'),
  );
  const uses = (s: Sheet, id: string) => s.resources.find((r) => r.id === id)?.uses ?? '—';
  const ids = new Set([...before.resources, ...after.resources].map((r) => r.id));
  for (const id of ids) {
    const r =
      after.resources.find((x) => x.id === id) ?? before.resources.find((x) => x.id === id)!;
    row('levelUp.change.resource', String(uses(before, id)), String(uses(after, id)), {
      name: local(r.name, lang),
    });
  }
  const had = new Set(before.features.map((f) => f.id));
  for (const f of after.features) {
    if (had.has(f.id)) continue;
    had.add(f.id);
    changes.push({ key: 'levelUp.change.feature', before: '', after: local(f.name, lang) });
  }
  return changes;
}

// ── the note ────────────────────────────────────────────────────────────────────────────────

/** An entry in the shape the note stores: no empty `choices`, no empty `replace`. */
function written(entry: LevelEntry): Record<string, unknown> {
  const out: Record<string, unknown> = { class: entry.class, hp: entry.hp };
  if (Object.keys(entry.choices).length > 0) {
    out.choices = Object.fromEntries(Object.entries(entry.choices).map(([k, v]) => [k, [...v]]));
  }
  if (entry.replace !== undefined && Object.keys(entry.replace).length > 0) {
    out.replace = Object.fromEntries(Object.entries(entry.replace).map(([k, v]) => [k, [...v]]));
  }
  return out;
}

/**
 * A change of the note's levels that keeps its hit points in step: a level added raises
 * `hp_current` by what the maximum rises (gaining a level does not wound), and `hp_current` never
 * stays above the new maximum. A note without `hp_current` is full and stays so.
 */
function keepingHitPoints(
  fm: Record<string, unknown>,
  rules: Rules,
  added: boolean,
  write: () => boolean,
): boolean {
  const max = () => {
    const character = readCharacter(fm);
    return character === null ? null : derive(character, rules).hp.total;
  };
  const before = max();
  if (!write()) return false;
  const after = max();
  if (before !== null && after !== null) {
    playChange(fm, (s) =>
      s.hp === null
        ? s
        : { ...s, hp: Math.min(after, s.hp + (added ? Math.max(0, after - before) : 0)) },
    );
  }
  return true;
}

/**
 * Writes the entry at `at` into the frontmatter's `levels` (appends it at `expected + 1`), and the
 * draft's creation choices into `choices`, its hit points kept in step. False, changing nothing,
 * when `levels` is not a list of `expected` entries: the note changed meanwhile.
 */
export function applyLevel(
  fm: Record<string, unknown>,
  entry: LevelEntry,
  at: number,
  expected: number,
  rules: Rules,
  creation: Record<string, string[]> = {},
): boolean {
  return keepingHitPoints(fm, rules, at === expected + 1, () => {
    const levels = fm.levels;
    if (!Array.isArray(levels) || levels.length !== expected || at < 1 || at > expected + 1) {
      return false;
    }
    levels[at - 1] = written(entry);
    const picked = Object.entries(creation).filter(([, v]) => v.length > 0);
    if (picked.length > 0) {
      const choices: Record<string, unknown> = isRecord(fm.choices) ? fm.choices : {};
      fm.choices = choices;
      for (const [key, values] of picked) choices[key] = [...values];
    }
    return true;
  });
}

/**
 * Takes the last entry out of `levels`, never the only one, and the long-rest snapshots
 * (`rest_choices`) of the level it removes (the key when none is left); `hp_current` at most the
 * new maximum; same guard as `applyLevel`.
 */
export function removeLastLevel(
  fm: Record<string, unknown>,
  expected: number,
  rules: Rules,
): boolean {
  return keepingHitPoints(fm, rules, false, () => {
    const levels = fm.levels;
    if (!Array.isArray(levels) || levels.length !== expected || expected < 2) return false;
    levels.pop();
    const rested = fm.rest_choices;
    if (isRecord(rested)) {
      for (const [key, value] of Object.entries(rested)) {
        if (isRecord(value) && typeof value.level === 'number' && value.level > levels.length) {
          delete rested[key];
        }
      }
      if (Object.keys(rested).length === 0) delete fm.rest_choices;
    }
    return true;
  });
}

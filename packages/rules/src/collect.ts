// Which features a character has, and where each one's choices are stored: the species', the
// background's, the creation features' and its origin feat's in the creation choices; a class feature's in the level at
// which the class reached the feature's level; a feat's or an option's where it was chosen.
// Unknown ids are collected, never thrown. Pure.

import type { Character } from './character';
import type { Rules } from './data';
import type { Choice, Feature } from './model';

export interface Placed {
  feature: Feature;
  /** The class, subclass, species, background or feat it comes from. */
  from: string;
  /** Where its choices are stored. */
  choices: Record<string, string[]>;
  /** The character level of the level entry holding its choices; null for creation. */
  at: number | null;
  /** The class whose level its level tables follow; null for the character level. */
  owner: string | null;
}

export interface Collected {
  placed: Placed[];
  classes: { id: string; level: number; subclass: string | null }[];
  unknown: string[];
}

const key = (feature: Feature, choiceId: string) => `${feature.id}/${choiceId}`;

/** One level entry's share of a growing choice. */
export interface Increment {
  /** The class level of the entry. */
  classLevel: number;
  /** The character level of the entry. */
  at: number;
  /** What the entry holds for the choice. */
  values: string[];
  /** The entry's choices, where an option chosen here keeps its own. */
  choices: Record<string, string[]>;
  /** What the entry swaps for the choice, as written: `[old, new]`. */
  replaced?: [string, string];
}

/** A replacement as the note may write it: two ids; an empty one is not a replacement. */
export const isPair = (v: unknown): v is [string, string] =>
  Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'string' && x !== '');

/**
 * A choice whose count grows with the class level is stored per level as the increment: the
 * entries of the owning class at or above the feature's level, in order. Null for any other
 * choice.
 */
export function growingValues(
  character: Character,
  owner: string | null,
  feature: Feature,
  choice: Choice,
): Increment[] | null {
  if (owner === null || typeof choice.count !== 'object' || !('byLevel' in choice.count)) {
    return null;
  }
  const id = key(feature, choice.id);
  const result: Increment[] = [];
  let classLevel = 0;
  character.levels.forEach((entry, i) => {
    if (entry.class !== owner) return;
    classLevel++;
    if (classLevel < feature.level) return;
    const swap = entry.replace?.[id];
    result.push({
      classLevel,
      at: i + 1,
      values: entry.choices[id] ?? [],
      choices: entry.choices,
      ...(isPair(swap) ? { replaced: swap } : {}),
    });
  });
  return result;
}

/** A value a choice holds and the level entry it was taken in (null for creation). */
export interface Held {
  value: string;
  entry: { at: number | null; choices: Record<string, string[]> };
}

/** What a choice holds after one level entry of its class. */
export interface HeldStep {
  classLevel: number;
  at: number | null;
  held: Held[];
}

/**
 * What a choice holds after each level entry of its owning class, replacements applied: at each
 * entry first `old` leaves and `new` comes, then the entry's own values join. A replacement is
 * valid when the choice has `replace: 'level'`, the entry is of the owning class and above the
 * level the choice was made (growing choices: the feature's level), `old` is held before the
 * entry and `new` is neither held nor chosen in the entry; an invalid one changes nothing.
 * `at` is the character level of the entry a non-growing choice is stored in, null for creation.
 * `applied` lists the character levels of the valid replacements.
 *
 * For a choice marked `rest`, the character's snapshot `rested[key]` replaces what the choice
 * holds after the last step at or below the snapshot's level; later entries apply on top as
 * before. It is applied (`rested` true) only when its level is a level the character has, a step
 * lies at or below it and it holds no more values than the count at that step.
 */
export function heldSteps(
  character: Character,
  owner: string | null,
  feature: Feature,
  choice: Choice,
  at: number | null,
): { steps: HeldStep[]; applied: number[]; rested: boolean } {
  const id = key(feature, choice.id);
  const growing = growingValues(character, owner, feature, choice);
  const held: Held[] = [];
  const steps: HeldStep[] = [];
  const applied: number[] = [];
  const snapshot = choice.rest === undefined ? undefined : character.rested?.[id];
  let rested = false;
  /** Puts the snapshot in place once the last step at or below its level is known (`next` the following step's level). */
  const settle = (next: number | null) => {
    if (snapshot === undefined || rested) return;
    const { level, values } = snapshot;
    const last = steps[steps.length - 1];
    if (last === undefined || (last.at ?? 0) > level) return;
    if (next !== null && next <= level) return;
    if (level < 1 || level > character.levels.length) return;
    const count = choice.count;
    const max =
      typeof count === 'number'
        ? count
        : 'byLevel' in count
          ? (count.byLevel[last.classLevel - 1] ?? 0)
          : Infinity;
    const unique = [...new Set(values)];
    if (unique.length > max) return;
    const entry = {
      at: last.at,
      choices:
        (last.at === null ? character.choices : character.levels[last.at - 1]?.choices) ?? {},
    };
    held.splice(0, held.length, ...unique.map((value) => ({ value, entry })));
    last.held = held.slice();
    rested = true;
  };
  const swapIn = (entry: Held['entry'], swap: unknown) => {
    if (choice.replace !== 'level' || !isPair(swap)) return;
    const [from, to] = swap;
    if (!held.some((h) => h.value === from) || held.some((h) => h.value === to)) return;
    if (entry.choices[id]?.includes(to)) return;
    held[held.findIndex((h) => h.value === from)] = { value: to, entry };
    applied.push(entry.at!);
  };
  /** A growing choice holds each value once; a fixed one keeps what its entry lists (an ability once per point). */
  const join = (entry: Held['entry'], values: string[]) => {
    for (const value of values) {
      if (growing === null || !held.some((h) => h.value === value)) held.push({ value, entry });
    }
  };

  if (growing !== null) {
    for (const g of growing) {
      settle(g.at);
      const entry = { at: g.at, choices: g.choices };
      if (g.classLevel > feature.level) swapIn(entry, g.replaced);
      join(entry, g.values);
      steps.push({ classLevel: g.classLevel, at: g.at, held: held.slice() });
    }
    settle(null);
    return { steps, applied, rested };
  }

  const own = at === null ? character.choices : character.levels[at - 1]?.choices;
  const base = { at, choices: own ?? {} };
  join(base, own?.[id] ?? []);
  if (owner === null || at === null) {
    steps.push({ classLevel: 0, at, held });
    settle(null);
    return { steps, applied, rested };
  }
  const baseLevel = character.levels.slice(0, at).filter((e) => e.class === owner).length;
  steps.push({ classLevel: baseLevel, at, held: held.slice() });
  let classLevel = 0;
  character.levels.forEach((entry, i) => {
    if (entry.class !== owner) return;
    classLevel++;
    if (classLevel <= baseLevel) return;
    settle(i + 1);
    swapIn({ at: i + 1, choices: entry.choices }, entry.replace?.[id]);
    steps.push({ classLevel, at: i + 1, held: held.slice() });
  });
  settle(null);
  return { steps, applied, rested };
}

/**
 * The values a choice holds after the last level entry, replacements applied: the single place
 * that turns the per-level increments and the replacements into the held set. `at` is the
 * character level of the entry a non-growing choice is stored in, null for creation; growing
 * choices ignore it.
 */
export function heldValues(
  character: Character,
  owner: string | null,
  feature: Feature,
  choice: Choice,
  at: number | null,
): string[] {
  const { steps } = heldSteps(character, owner, feature, choice, at);
  return (steps[steps.length - 1]?.held ?? []).map((h) => h.value);
}

/**
 * The spells a class's spellbook choice (`book`, `<feature id>/<choice id>`) holds after the level
 * entry `at`, replacements applied; empty if the class has no such choice.
 */
export function bookValues(
  character: Character,
  placed: readonly Placed[],
  owner: string,
  book: string,
  at: number,
): string[] {
  for (const p of placed) {
    if (p.owner !== owner) continue;
    for (const choice of p.feature.choices) {
      if (key(p.feature, choice.id) !== book) continue;
      const { steps } = heldSteps(character, owner, p.feature, choice, p.at);
      const step = steps.filter((s) => s.at !== null && s.at <= at).pop();
      return (step?.held ?? []).map((h) => h.value);
    }
  }
  return [];
}

export function collect(character: Character, rules: Rules): Collected {
  const placed: Placed[] = [];
  const unknown: string[] = [];
  const miss = (id: string) => {
    if (!unknown.includes(id)) unknown.push(id);
  };

  /** Places a feature and, through its choices, the feats and options chosen in it. */
  const place = (p: Placed) => {
    placed.push(p);
    for (const choice of p.feature.choices) {
      const from = choice.from;
      const { steps } = heldSteps(character, p.owner, p.feature, choice, p.at);
      const held = steps[steps.length - 1]?.held ?? [];
      for (const { value, entry } of held) {
        const q: Placed = { ...p, choices: entry.choices, at: entry.at };
        if (choice.gives === 'feat') {
          const feat = rules.feat(value);
          if (feat === undefined) miss(value);
          else for (const f of feat.features) place({ ...q, feature: f, from: feat.id });
        } else if (choice.gives === 'option' && 'options' in from) {
          const option = from.options.find((o) => o.id === value);
          if (option === undefined) miss(value);
          else place({ ...q, feature: option });
        }
      }
    }
  };

  const level = character.levels.length;
  const species = rules.species(character.species);
  if (species === undefined) miss(character.species);
  for (const f of species?.features ?? []) {
    if (f.level <= Math.max(1, level)) {
      place({ feature: f, from: species!.id, choices: character.choices, at: null, owner: null });
    }
  }
  for (const f of rules.data.creation) {
    place({ feature: f, from: 'creation', choices: character.choices, at: null, owner: null });
  }
  const background = rules.background(character.background);
  if (background === undefined) miss(character.background);
  for (const f of background?.features ?? []) {
    place({ feature: f, from: background!.id, choices: character.choices, at: null, owner: null });
  }
  if (background !== undefined && background.feat !== '') {
    const feat = rules.feat(background.feat);
    if (feat === undefined) miss(background.feat);
    for (const f of feat?.features ?? []) {
      place({ feature: f, from: feat!.id, choices: character.choices, at: null, owner: null });
    }
  }

  // Classes, level by level; where each class reached each of its levels.
  const reached = new Map<string, number[]>();
  character.levels.forEach((entry, i) => {
    const cls = rules.class(entry.class);
    if (cls === undefined) {
      miss(entry.class);
      return;
    }
    const levels = reached.get(cls.id) ?? [];
    levels.push(i);
    reached.set(cls.id, levels);
    const classLevel = levels.length;
    const first = i === 0;
    for (const f of cls.features) {
      if (f.level !== classLevel) continue;
      const feature: Feature =
        f.id === `${cls.id}-core` && !first
          ? {
              ...f,
              id: `${cls.id}-multiclass`,
              grants: cls.multiclass.grants,
              choices: cls.multiclass.choices ?? [],
            }
          : f;
      place({ feature, from: cls.id, choices: entry.choices, at: i + 1, owner: cls.id });
    }
  });

  // Subclasses: chosen in a class feature; their features at the levels the class reached.
  const classes: Collected['classes'] = [];
  for (const [id, levels] of reached) {
    let subclass: string | null = null;
    for (const p of placed) {
      if (p.owner !== id) continue;
      for (const choice of p.feature.choices) {
        if (choice.gives !== 'subclass') continue;
        const value = p.choices[key(p.feature, choice.id)]?.[0];
        if (value === undefined) continue;
        if (rules.subclass(value)?.class === id) subclass = value;
        else miss(value);
      }
    }
    classes.push({ id, level: levels.length, subclass });
    const def = subclass === null ? undefined : rules.subclass(subclass);
    for (const f of def?.features ?? []) {
      const index = levels[f.level - 1];
      if (index === undefined) continue;
      const entry = character.levels[index]!;
      place({ feature: f, from: def!.id, choices: entry.choices, at: index + 1, owner: id });
    }
  }
  return { placed, classes, unknown };
}

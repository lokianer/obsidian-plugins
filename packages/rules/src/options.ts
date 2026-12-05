// Every open choice of a level (or of creation) with all its allowed options: what the dialog of the
// character builder offers. Values the character already has from elsewhere are left out; a slot's
// own values stay, so the dialog can show them as chosen. Pure.

import { ABILITIES, type Ability } from './basics';
import type { Character, Sheet } from './character';
import {
  bookValues,
  collect,
  growingValues,
  heldSteps,
  type HeldStep,
  heldValues,
  type Increment,
  isPair,
  type Placed,
} from './collect';
import type { Rules } from './data';
import { derive, resolveAmount } from './derive';
import { classLevelAt, spellLists } from './lists';
import {
  type Amount,
  type Choice,
  type FeatDef,
  type OptionSource,
  sourceOf,
  SRD,
  type Text,
} from './model';
import { maxSpellLevel } from './spellcasting';

export interface ChoiceSlot {
  /** `<feature id>/<choice id>`, the key in `choices`. */
  key: string;
  /** The character level of the entry it is stored in; null for creation (`character.choices`). */
  at: number | null;
  feature: { id: string; name: Text };
  choice: Choice;
  /**
   * How many this level adds: count(k) − count(k−1) for growing choices, at most as many as there
   * are options (a slot with none to offer is left out). 0 with `replace` set is a
   * slot that only offers the swap of one held value (the entry adds nothing new for the choice);
   * every other slot has `wanted` above 0, and level 1 and creation never have `replace`.
   */
  wanted: number;
  /** What the entry holds for it now. */
  chosen: string[];
  /**
   * Every allowed value with its name and book (`srd-5.2.1` for values that are no record); a
   * subclass or feat with its record's summary. Empty for spells (the plugin lists them).
   */
  options: { id: string; name: Text; source: string; summary?: Text }[];
  /**
   * For choices with `replace: 'level'` at an entry that may replace: the values held before the
   * entry (earlier replacements applied) and the entry's current swap `[old, new]`, null if none.
   */
  replace?: { held: string[]; chosen: [string, string] | null };
  /**
   * For spell choices: the class lists (every one for `any`), the highest level (0 for cantrips),
   * the schools when the choice names them, and the ids of those lists the character holds
   * elsewhere, replacements applied, which the dialog hides; the slot's own `chosen` are not in
   * `taken`.
   */
  spells?: {
    lists: string[];
    maxLevel: number;
    taken: string[];
    from?: string[];
    school?: string[];
  };
  /** For ability points: the most points one ability may take. */
  each?: number;
  /**
   * Set on the slots of `restOptions`: what a Long Rest lets the character change, `any` the whole
   * list (`wanted` the count now), `one` a single value (`replace`, `wanted` 0).
   */
  rest?: 'any' | 'one';
}

const ABILITY_NAMES: Record<Ability, Text> = {
  str: { en: 'Strength', de: 'Stärke' },
  dex: { en: 'Dexterity', de: 'Geschicklichkeit' },
  con: { en: 'Constitution', de: 'Konstitution' },
  int: { en: 'Intelligence', de: 'Intelligenz' },
  wis: { en: 'Wisdom', de: 'Weisheit' },
  cha: { en: 'Charisma', de: 'Charisma' },
};

type Option = ChoiceSlot['options'][number];

export function levelOptions(character: Character, rules: Rules, at: number | null): ChoiceSlot[] {
  return slotsAt(character, rules, at, false);
}

/**
 * Every choice the character has that a Long Rest lets it change, as of its current level: what it
 * holds now, and for spells the class's highest slot level and a wizard's book now.
 */
export function restOptions(character: Character, rules: Rules): ChoiceSlot[] {
  return slotsAt(character, rules, character.levels.length, true);
}

/** What `slotsAt` reads for every slot: the character, its sheet and what it holds. */
interface SlotCtx {
  character: Character;
  rules: Rules;
  sheet: Sheet;
  placed: readonly Placed[];
  /** The entry the slots are for; null for creation. */
  at: number | null;
  /** Slots of a Long Rest (`restOptions`), not of a level. */
  rest: boolean;
  /** The character level. */
  level: number;
  /** Where the placed features come from: the feats taken. */
  feats: Set<string>;
  /** The ids of the placed features: the options taken. */
  options: Set<string>;
  /** The options taken at creation, in an earlier entry than `at` or in `at` itself: what a prerequisite may rest on. */
  earlier: Set<string>;
  amount(a: Amount, owner: string | null): number;
}

/** How many a slot asks for, what it holds and the swap it offers, before its options. */
interface Wanted {
  wanted: number;
  chosen: string[];
  replace?: ChoiceSlot['replace'];
}

function slotCtx(character: Character, rules: Rules, at: number | null, rest: boolean): SlotCtx {
  const { placed } = collect(character, rules);
  const sheet = derive(character, rules);
  const level = character.levels.length;
  const mod = Object.fromEntries(ABILITIES.map((a) => [a, sheet.abilities[a].modifier])) as Record<
    Ability,
    number
  >;
  return {
    character,
    rules,
    sheet,
    placed,
    at,
    rest,
    level,
    feats: new Set(placed.map((p) => p.from)),
    options: new Set(placed.map((p) => p.feature.id)),
    earlier: new Set(
      placed.filter((p) => at !== null && (p.at === null || p.at <= at)).map((p) => p.feature.id),
    ),
    amount: (a, owner) =>
      resolveAmount(
        a,
        mod,
        sheet.proficiency,
        sheet.classes.find((c) => c.id === owner)?.level ?? level,
      ),
  };
}

function slotsAt(
  character: Character,
  rules: Rules,
  at: number | null,
  rest: boolean,
): ChoiceSlot[] {
  const ctx = slotCtx(character, rules, at, rest);
  const slots: ChoiceSlot[] = [];
  for (const p of ctx.placed) {
    for (const choice of p.feature.choices) {
      const slot = slotFor(ctx, p, choice);
      if (slot !== null) slots.push(slot);
    }
  }
  return slots;
}

/** The slot of one choice of a placed feature, or null when it asks nothing at `at`. */
function slotFor(ctx: SlotCtx, p: Placed, choice: Choice): ChoiceSlot | null {
  if (ctx.rest && choice.rest === undefined) return null;
  const key = `${p.feature.id}/${choice.id}`;
  const asked = ctx.rest ? restSlot(ctx, p, choice) : levelSlot(ctx, p, choice, key);
  if (asked === null) return null;
  const { wanted, chosen, replace } = asked;
  if (wanted <= 0 && replace === undefined) return null;
  const slot: ChoiceSlot = {
    key,
    at: ctx.at,
    feature: { id: p.feature.id, name: p.feature.name },
    choice,
    wanted,
    chosen,
    options: [],
    ...(replace === undefined ? {} : { replace }),
    ...(ctx.rest ? { rest: choice.rest } : {}),
  };
  return withOptions(ctx, slot, p);
}

/** A Long Rest changes what the choice holds now: the whole list, or one value of it. */
function restSlot(ctx: SlotCtx, p: Placed, choice: Choice): Wanted {
  const chosen = heldValues(ctx.character, p.owner, p.feature, choice, p.at);
  if (choice.rest === 'any') return { wanted: ctx.amount(choice.count, p.owner), chosen };
  return { wanted: 0, chosen, replace: { held: chosen, chosen: null } };
}

function levelSlot(ctx: SlotCtx, p: Placed, choice: Choice, key: string): Wanted | null {
  const growing = growingValues(ctx.character, p.owner, p.feature, choice);
  const steps =
    choice.replace === 'level' && ctx.at !== null
      ? heldSteps(ctx.character, p.owner, p.feature, choice, p.at).steps
      : [];
  return growing === null
    ? fixedSlot(ctx, p, choice, key, steps)
    : growingSlot(ctx, p, choice, growing, steps);
}

/** The values held before step `i`. */
const heldBefore = (steps: readonly HeldStep[], i: number): string[] =>
  (steps[i - 1]?.held ?? []).map((h) => h.value);

/** A choice of a fixed count: all of it in its own entry, a swap in a later one. */
function fixedSlot(
  ctx: SlotCtx,
  p: Placed,
  choice: Choice,
  key: string,
  steps: readonly HeldStep[],
): Wanted | null {
  if (p.at === ctx.at) {
    return { wanted: ctx.amount(choice.count, p.owner), chosen: p.choices[key] ?? [] };
  }
  // A later entry of the owning class, which may swap a value but adds none.
  const i = steps.findIndex((s) => s.at === ctx.at);
  if (i < 1) return null;
  const swap = ctx.character.levels[ctx.at! - 1]?.replace?.[key];
  const pair = isPair(swap) ? swap : null;
  return {
    wanted: 0,
    chosen: [],
    replace: { held: replaceable(choice, heldBefore(steps, i), [], pair), chosen: pair },
  };
}

/** A choice growing with the class level: this entry's increment, and a swap after the first. */
function growingSlot(
  ctx: SlotCtx,
  p: Placed,
  choice: Choice,
  growing: readonly Increment[],
  steps: readonly HeldStep[],
): Wanted | null {
  const i = growing.findIndex((g) => g.at === ctx.at);
  if (i < 0) return null;
  const entry = growing[i]!;
  let replace: ChoiceSlot['replace'];
  if (steps.length > 0 && entry.classLevel > p.feature.level) {
    const pair = entry.replaced ?? null;
    replace = { held: replaceable(choice, heldBefore(steps, i), entry.values, pair), chosen: pair };
  }
  const byLevel = (choice.count as { byLevel: number[] }).byLevel;
  const now = byLevel[entry.classLevel - 1] ?? 0;
  const before = entry.classLevel <= p.feature.level ? 0 : (byLevel[entry.classLevel - 2] ?? 0);
  return {
    wanted: now - before,
    chosen: entry.values,
    ...(replace === undefined ? {} : { replace }),
  };
}

/** The slot with what it offers: spells to pick, or its allowed options; null if none is left. */
function withOptions(ctx: SlotCtx, slot: ChoiceSlot, p: Placed): ChoiceSlot | null {
  const { choice, chosen, replace } = slot;
  const from = choice.from;
  if ('abilities' in from && from.each !== undefined) slot.each = from.each;
  if ('spells' in from) {
    const lists = spellLists(ctx.rules, from.spells);
    slot.spells = {
      lists,
      maxLevel: spellLevel(ctx, from.level, p),
      taken: taken(ctx, p.owner, lists, chosen, replace?.chosen ?? null),
      ...(from.school === undefined ? {} : { school: from.school }),
    };
  } else if ('book' in from) {
    // Prepared from a spellbook: its spells as of the entry, within the class's slot levels.
    const { character, placed, at, level } = ctx;
    slot.spells = {
      lists: bookLists(ctx, from.book, p.owner),
      maxLevel: spellLevel(ctx, 'leveled', p),
      taken: heldValues(character, p.owner, p.feature, choice, p.at).filter(
        (id) => !chosen.includes(id),
      ),
      from: bookValues(character, placed, p.owner ?? '', from.book, at ?? level),
    };
  } else {
    const swapped: string[] = replace?.chosen ? [replace.chosen[1]] : [];
    slot.options = offered(ctx, choice).filter(
      (o) =>
        chosen.includes(o.id) ||
        swapped.includes(o.id) ||
        (!has(ctx, choice, o.id) &&
          !replace?.held.includes(o.id) &&
          meets(ctx, from, o.id, p.owner)),
    );
    // No more is asked than can be chosen: a Scholar without a skill for it asks nothing.
    if (!('abilities' in from)) slot.wanted = Math.min(slot.wanted, slot.options.length);
    if (slot.wanted === 0 && replace === undefined) return null;
  }
  return slot;
}

/**
 * The ids held in any spell slot of the character sharing a list with `lists`, replacements
 * applied, and the always-prepared spells (a class's or subclass's only for the slots of that
 * class `owner`), minus `own`.
 */
function taken(
  ctx: SlotCtx,
  owner: string | null,
  lists: readonly string[],
  own: string[],
  swap: [string, string] | null,
): string[] {
  const all = new Set<string>();
  for (const p of ctx.placed) {
    for (const choice of p.feature.choices) {
      const from = choice.from;
      if (!('spells' in from)) continue;
      if (!spellLists(ctx.rules, from.spells).some((l) => lists.includes(l))) continue;
      for (const id of heldValues(ctx.character, p.owner, p.feature, choice, p.at)) all.add(id);
    }
  }
  // Always-prepared spells are not chosen again for the class that has them.
  for (const { id, from } of ctx.sheet.granted) {
    const cls = ctx.rules.class(from)?.id ?? ctx.rules.subclass(from)?.class ?? null;
    if (cls === null || cls === owner) all.add(id);
  }
  // The entry's own swap: its new value is its own, the value it gives up is not offered again.
  if (swap !== null) {
    all.delete(swap[1]);
    all.add(swap[0]);
  }
  return [...all].filter((id) => !own.includes(id));
}

/** The spell lists of a class's spellbook choice. */
function bookLists(ctx: SlotCtx, book: string, owner: string | null): string[] {
  for (const p of ctx.placed) {
    if (p.owner !== owner) continue;
    for (const choice of p.feature.choices) {
      if (`${p.feature.id}/${choice.id}` === book && 'spells' in choice.from) {
        return spellLists(ctx.rules, choice.from.spells);
      }
    }
  }
  return [];
}

/** The class's level when the entry `at` was taken; 0 for no class (creation). */
const ownerLevel = (ctx: SlotCtx, classId: string | null): number =>
  classId === null ? 0 : classLevelAt(ctx.character.levels, classId, ctx.at ?? ctx.level);

/** The highest spell level of a spell choice: a number, or the class's table. */
function spellLevel(ctx: SlotCtx, kind: 'cantrip' | 'leveled' | number, p: Placed): number {
  if (typeof kind === 'number') return kind;
  if (kind === 'cantrip') return 0;
  const classId = p.owner;
  const casting = ctx.placed
    .filter((o) => o.owner === classId)
    .flatMap((o) => o.feature.grants)
    .find((g) => g.kind === 'spellcasting');
  if (casting === undefined) return 0;
  return maxSpellLevel(casting.progression, ownerLevel(ctx, classId));
}

/** Whether the character meets an option's prerequisite: its owner class's level at `at`, an earlier option. */
function meets(ctx: SlotCtx, from: OptionSource, id: string, owner: string | null): boolean {
  if (!('options' in from)) return true;
  const need = from.options.find((o) => o.id === id)?.requires;
  if (need === undefined) return true;
  if (need.level !== undefined && ownerLevel(ctx, owner) < need.level) return false;
  return need.option === undefined || ctx.earlier.has(need.option);
}

/**
 * The held values an entry may give up: not one another held or chosen option rests on (Pact of
 * the Blade under Thirsting Blade), unless the entry's own swap already gives it up.
 */
function replaceable(
  choice: Choice,
  held: string[],
  own: string[],
  swap: [string, string] | null,
): string[] {
  const from = choice.from;
  if (!('options' in from)) return held;
  const ground = new Set(
    [...held, ...own].map((id) => from.options.find((o) => o.id === id)?.requires?.option),
  );
  return held.filter((id) => !ground.has(id) || swap?.[0] === id);
}

/**
 * By what a choice gives: whether the character already has this value from somewhere. A Map, so
 * that a `gives` from the data that names none of these is false, never `Object.prototype`'s.
 */
const HAS = new Map<Choice['gives'], (ctx: SlotCtx, id: string) => boolean>([
  ['skill', ({ sheet }, id) => (sheet.skills[id]?.rank ?? 0) >= 1],
  ['expertise', ({ sheet }, id) => sheet.skills[id]?.rank === 2],
  ['tool', ({ sheet }, id) => sheet.proficiencies.tool.includes(id)],
  [
    'skill-or-tool',
    ({ sheet }, id) => (sheet.skills[id]?.rank ?? 0) >= 1 || sheet.proficiencies.tool.includes(id),
  ],
  ['language', ({ sheet }, id) => sheet.proficiencies.language.includes(id)],
  ['mastery', ({ sheet }, id) => sheet.masteries.includes(id)],
  ['option', ({ options }, id) => options.has(id)],
  ['feat', ({ feats, rules }, id) => feats.has(id) && rules.feat(id)?.repeatable !== true],
]);

const has = (ctx: SlotCtx, choice: Choice, id: string): boolean =>
  HAS.get(choice.gives)?.(ctx, id) ?? false;

const named = (id: string, name: Text | undefined): Option => ({
  id,
  name: name ?? { en: id },
  source: SRD,
});

/** A subclass or feat as an option: its name, book and summary. */
const record = (r: { id: string; name: Text; source?: string; summary?: Text }): Option => ({
  id: r.id,
  name: r.name,
  source: sourceOf(r),
  ...(r.summary === undefined ? {} : { summary: r.summary }),
});

function offered(ctx: SlotCtx, choice: Choice): Option[] {
  const { rules, sheet } = ctx;
  const from = choice.from;
  if ('skills' in from) {
    const listed = Array.isArray(from.skills) ? from.skills : rules.data.skills.map((s) => s.id);
    // Expertise needs the proficiency first.
    const ids =
      choice.gives === 'expertise' || from.skills === 'proficient'
        ? listed.filter((id) => (sheet.skills[id]?.rank ?? 0) >= 1)
        : listed;
    return ids.map((id) => named(id, rules.skill(id)?.name));
  }
  if ('abilities' in from) {
    return from.abilities.map((id) => named(id, ABILITY_NAMES[id]));
  }
  if ('feats' in from) return feat(ctx, from.feats);
  if ('subclasses' in from) {
    return rules.data.subclasses.filter((s) => s.class === from.subclasses).map(record);
  }
  if ('skillsOrTools' in from) {
    return [
      ...rules.data.skills.map((s) => named(s.id, s.name)),
      ...rules.data.tools.map((t) => named(t.id, t.name)),
    ];
  }
  if ('options' in from) return from.options.map((o) => named(o.id, o.name));
  if ('list' in from) return list(rules, choice, from.list);
  return [];
}

function feat(ctx: SlotCtx, category: string): Option[] {
  return ctx.rules.data.feats
    .filter((f) => f.category === category && qualifies(ctx, f.requires))
    .map(record);
}

/**
 * Whether the character meets a feat's prerequisites: the level of the entry, its scores, training
 * in the armour category, a spellcasting or Pact Magic feature.
 */
function qualifies(ctx: SlotCtx, need: FeatDef['requires']): boolean {
  if (need === undefined) return true;
  const { sheet } = ctx;
  if (need.level !== undefined && (ctx.at ?? ctx.level) < need.level) return false;
  if (ABILITIES.some((a) => sheet.abilities[a].score < (need.ability?.[a] ?? 0))) return false;
  if (need.armor !== undefined && !sheet.proficiencies.armor.includes(need.armor)) return false;
  return need.spellcasting !== true || sheet.spellcasting.length > 0;
}

function list(rules: Rules, choice: Choice, ids: string[]): Option[] {
  if (choice.gives === 'language') {
    const wanted =
      ids.length === 0
        ? rules.data.languages.filter((l) => !l.rare)
        : ids.map((id) => rules.language(id) ?? { id, name: { en: id } });
    return wanted.map((l) => named(l.id, l.name));
  }
  if (choice.gives === 'mastery') {
    return rules.data.weapons
      .filter((w) => w.mastery !== undefined && ids.includes(w.category))
      .map((w) => named(w.id, w.name));
  }
  if (choice.gives === 'tool') {
    const expanded = ids.flatMap((id) => {
      const category = rules.data.tools.filter((t) => t.category === id);
      return category.length > 0 ? category.map((t) => t.id) : [id];
    });
    return [...new Set(expanded)].map((id) => named(id, rules.tool(id)?.name));
  }
  return ids.map((id) => named(id, undefined));
}

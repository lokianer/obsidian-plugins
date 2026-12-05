// A character's choices in, its sheet out: every number with the sources it is made of. Missing
// choices and unknown ids are reported on the sheet, never thrown. Pure.

import { type Ability, ABILITIES, modifier, proficiencyBonus } from './basics';
import type { Bonus, Character, Sheet, Value } from './character';
import {
  bookValues,
  collect,
  givesOf,
  growingValues,
  type Held,
  type HeldStep,
  heldSteps,
  type Placed,
} from './collect';
import { armorClass, attacks } from './combat';
import type { Rules } from './data';
import {
  activeBonuses,
  BONUS_TARGETS,
  type InventoryEffects,
  inventoryEffects,
  recordOf,
} from './items';
import { classLevelAt, pushNew } from './lists';
import { type Amount, type Choice, type Feature, type Grant, sourceOf, SRD } from './model';
import { multiclassBlockers } from './multiclass';
import { grantedSpells, resources, spellcasting } from './spellcasting';

const sum = (sources: Value['sources']): Value => ({
  total: sources.reduce((n, s) => n + s.value, 0),
  sources,
});

const key = (p: Placed, choiceId: string) => `${p.feature.id}/${choiceId}`;

/**
 * The scores after every increase, in the order they were gained (features, then items), each
 * capped by its maximum; then the items that set a score; then the manual bonuses, at most 30.
 */
function scores(
  character: Character,
  placed: readonly Placed[],
  items: readonly { grant: Grant }[],
  bonuses: readonly Bonus[],
): Record<Ability, number> {
  const score = { ...character.abilities };
  const raise = (ability: Ability, value: number, max = 20) => {
    if (score[ability] < max) score[ability] = Math.min(max, score[ability] + value);
  };
  for (const p of placed) {
    for (const g of p.feature.grants) if (g.kind === 'ability') raise(g.ability, g.value, g.max);
    for (const choice of p.feature.choices) {
      if (choice.gives !== 'ability' || !('abilities' in choice.from)) continue;
      const allowed = choice.from.abilities;
      for (const value of p.choices[key(p, choice.id)] ?? []) {
        if ((allowed as string[]).includes(value)) raise(value as Ability, 1, choice.from.max);
      }
    }
  }
  for (const { grant } of items) {
    if (grant.kind === 'ability') raise(grant.ability, grant.value, grant.max);
  }
  for (const { grant } of items) {
    if (grant.kind === 'ability-set') {
      score[grant.ability] = Math.max(score[grant.ability], grant.value);
    }
  }
  for (const b of bonuses) {
    const a = ABILITIES.find((x) => x === b.to);
    if (a !== undefined) score[a] = Math.min(30, score[a] + b.value);
  }
  return score;
}

/** An amount's value: `level` is the class level (or character level) a `byLevel` table follows. */
export function resolveAmount(
  a: Amount,
  mod: Record<Ability, number>,
  proficiency: number,
  level: number,
): number {
  if (typeof a === 'number') return a;
  if ('ability' in a) return mod[a.ability];
  if ('proficiency' in a) return proficiency;
  return a.byLevel[Math.max(1, level) - 1] ?? 0;
}

/** What a character's features, choices and items add up to, gathered before the sheet is built. */
interface Tally {
  saves: Set<string>;
  skills: Set<string>;
  expertise: Set<string>;
  lists: Sheet['proficiencies'];
  masteries: string[];
  half: boolean;
  initiative: Value['sources'];
  hpGrants: Value['sources'];
  senses: Map<string, number>;
  resistances: Set<string>;
  grants: { grant: Grant; p: Placed }[];
  missing: string[];
  known: Map<string, string[]>;
  book: Map<string, string[]>;
  /** `<character level>|<key>` of every replacement that was applied. */
  replaced: Set<string>;
  /** The keys of the Long Rest snapshots that were applied. */
  rested: Set<string>;
  /** Where each skill, tool and language comes from: the code of a choice, or null for a grant. */
  proficient: Map<string, (string | null)[]>;
  /** Expertise choices, checked once every proficiency is known. */
  expertiseChoices: { p: Placed; choice: Choice; listed: string[] | null; held: Held[] }[];
}

function newTally(mod: Record<Ability, number>): Tally {
  return {
    saves: new Set(),
    skills: new Set(),
    expertise: new Set(),
    lists: { armor: [], weapon: [], tool: [], language: [] },
    masteries: [],
    half: false,
    initiative: [{ label: 'dex', value: mod.dex }],
    hpGrants: [],
    senses: new Map(),
    resistances: new Set(),
    grants: [],
    missing: [],
    known: new Map(),
    book: new Map(),
    replaced: new Set(),
    rested: new Set(),
    proficient: new Map(),
    expertiseChoices: [],
  };
}

/** What the steps of `derive` share. */
interface DeriveCtx {
  character: Character;
  rules: Rules;
  placed: readonly Placed[];
  level: number;
  amount(a: Amount, owner: string | null): number;
  classLevel(owner: string | null): number;
}

const addAll = (list: string[], ids: readonly string[]) => {
  for (const id of ids) pushNew(list, id);
};

/** A choice's code at an entry: `level <n>: <key>`, or the bare key for creation. */
const codeAt = (at: number | null, k: string) => (at === null ? k : `level ${at}: ${k}`);

/** Reports a choice at an entry, once. */
function report(t: Tally, at: number | null, k: string): void {
  pushNew(t.missing, codeAt(at, k));
}

/** Records where a skill, tool or language comes from. */
function from(t: Tally, what: string, id: string, code: string | null): void {
  const k = `${what}|${id}`;
  t.proficient.set(k, [...(t.proficient.get(k) ?? []), code]);
}

type Taker<K extends Grant['kind']> = (
  t: Tally,
  g: Extract<Grant, { kind: K }>,
  p: Placed,
  ctx: DeriveCtx,
) => void;

/** What each kind of grant adds to the tally; the other kinds are read from `grants` later. */
const TAKERS_BY_KIND: { [K in Grant['kind']]?: Taker<K> } = {
  proficiency: (t, g) => {
    for (const id of g.ids) from(t, g.what, id, null);
    if (g.what === 'save') for (const id of g.ids) t.saves.add(id);
    else if (g.what === 'skill') for (const id of g.ids) t.skills.add(id);
    else addAll(t.lists[g.what], g.ids);
  },
  expertise: (t, g) => {
    for (const id of g.ids) t.expertise.add(id);
  },
  'half-proficiency': (t) => {
    t.half = true;
  },
  initiative: (t, g, p, ctx) => {
    t.initiative.push({ label: p.from, value: ctx.amount(g.add, p.owner) });
  },
  hp: (t, g, p, ctx) => {
    t.hpGrants.push({ label: p.feature.id, value: g.perLevel * ctx.classLevel(p.owner) });
  },
  sense: (t, g) => {
    t.senses.set(g.id, Math.max(t.senses.get(g.id) ?? 0, g.range));
  },
  resistance: (t, g) => {
    for (const id of g.ids) t.resistances.add(id);
  },
};

/**
 * The takers by kind, in a Map so that a kind from the data never meets `Object.prototype`. The
 * cast is sound: each entry of the table above is typed for its own kind, and `takeGrant` only
 * hands an entry a grant of that kind.
 */
const GRANT_TAKERS = new Map(Object.entries(TAKERS_BY_KIND)) as Map<
  Grant['kind'],
  Taker<Grant['kind']>
>;

/** A feature's or an item's grant. */
function takeGrant(t: Tally, grant: Grant, p: Placed, ctx: DeriveCtx): void {
  t.grants.push({ grant, p });
  GRANT_TAKERS.get(grant.kind)?.(t, grant, p, ctx);
}

/** Where the values a choice holds go, by what it gives (a Map: `gives` comes from the data). */
const CHOICE_TARGETS = new Map<
  Choice['gives'],
  (t: Tally, values: string[], owner: string | null) => void
>([
  [
    'skill',
    (t, values) => {
      for (const v of values) t.skills.add(v);
    },
  ],
  [
    'expertise',
    (t, values) => {
      for (const v of values) t.expertise.add(v);
    },
  ],
  ['tool', (t, values) => addAll(t.lists.tool, values)],
  ['language', (t, values) => addAll(t.lists.language, values)],
  ['mastery', (t, values) => addAll(t.masteries, values)],
  [
    'spell',
    (t, values, owner) => {
      if (owner !== null) t.known.set(owner, [...(t.known.get(owner) ?? []), ...values]);
    },
  ],
  [
    'spellbook',
    (t, values, owner) => {
      if (owner !== null) t.book.set(owner, [...(t.book.get(owner) ?? []), ...values]);
    },
  ],
]);

/**
 * Whether each option held after an entry has its class level where it was taken, and the option
 * it rests on held after that entry.
 */
function optionsGrounded(
  step: HeldStep,
  options: readonly Feature[],
  owner: string | null,
  ctx: DeriveCtx,
): boolean {
  return step.held.every((h) => {
    const need = options.find((o) => o.id === h.value)?.requires;
    if (need === undefined) return true;
    // The owner class's level (any class for null) after the entry; null: the character level.
    const level = classLevelAt(ctx.character.levels, owner, h.entry.at ?? ctx.level);
    if (need.level !== undefined && level < need.level) return false;
    return need.option === undefined || step.held.some((x) => x.value === need.option);
  });
}

/** Reports a choice whose values held after an entry are not all in the book as of that entry. */
function bookProblem(
  t: Tally,
  p: Placed,
  choice: Choice,
  steps: readonly HeldStep[],
  book: string,
  ctx: DeriveCtx,
): void {
  const owner = p.owner;
  if (owner === null) return;
  const bad = steps.find((s) => {
    const inBook = bookValues(ctx.character, ctx.placed, owner, book, s.at ?? 0);
    return s.held.some((h) => !inBook.includes(h.value));
  });
  if (bad !== undefined) report(t, bad.at ?? 1, key(p, choice.id));
}

/** Reports a choice that holds fewer values than its count; expertise waits for the proficiencies. */
function countProblem(
  t: Tally,
  p: Placed,
  choice: Choice,
  steps: readonly HeldStep[],
  ctx: DeriveCtx,
): void {
  const growing = growingValues(ctx.character, p.owner, p.feature, choice);
  const last = steps[steps.length - 1]?.held ?? [];
  const source = choice.from;
  if (choice.gives === 'expertise' && 'skills' in source && growing === null) {
    // Checked after every grant and choice, against every proficiency.
    const listed = Array.isArray(source.skills) ? source.skills : null;
    t.expertiseChoices.push({ p, choice, listed, held: last });
  } else if (growing === null) {
    if (last.length < ctx.amount(choice.count, p.owner)) report(t, p.at, key(p, choice.id));
  } else {
    // The values held after each class level must reach that level's count.
    const byLevel = (choice.count as { byLevel: number[] }).byLevel;
    const short = steps.find((s) => s.held.length < (byLevel[s.classLevel - 1] ?? 0));
    if (short !== undefined) report(t, short.at, key(p, choice.id));
  }
}

/** A choice of a placed feature: what it holds, where that goes, and what is wrong with it. */
function takeChoice(t: Tally, p: Placed, choice: Choice, ctx: DeriveCtx): void {
  const k = key(p, choice.id);
  const { steps, applied, rested } = heldSteps(ctx.character, p.owner, p.feature, choice, p.at);
  for (const at of applied) t.replaced.add(`${at}|${k}`);
  if (rested) t.rested.add(k);
  const last = steps[steps.length - 1]?.held ?? [];
  const source = choice.from;
  countProblem(t, p, choice, steps, ctx);
  // Each value where it goes; a skill-or-tool choice splits into skills and tools by id.
  const byGives = new Map<Choice['gives'], string[]>([[choice.gives, []]]);
  for (const h of last) {
    const gives = givesOf(ctx.rules, choice, h.value);
    if (gives === 'skill' || gives === 'tool' || gives === 'language') {
      from(t, gives, h.value, codeAt(h.entry.at, k));
    }
    byGives.set(gives, [...(byGives.get(gives) ?? []), h.value]);
  }
  if (choice.gives === 'option' && 'options' in source) {
    const lost = steps.find((s) => !optionsGrounded(s, source.options, p.owner, ctx));
    if (lost !== undefined) report(t, lost.at, k);
  }
  for (const [gives, values] of byGives) CHOICE_TARGETS.get(gives)?.(t, values, p.owner);
  if ('book' in source) bookProblem(t, p, choice, steps, source.book, ctx);
}

/**
 * The problems found once everything is taken, in this order: expertise without proficiency,
 * proficiencies chosen twice, replacements and Long Rest snapshots no choice applied, multiclass
 * prerequisites.
 */
function sheetProblems(t: Tally, ctx: DeriveCtx): void {
  const { character, rules } = ctx;
  // Expertise needs proficiency; no more is asked than there are proficient skills for it.
  for (const { p, choice, listed, held } of t.expertiseChoices) {
    const values = held.map((h) => h.value);
    const allowed = (id: string) => t.skills.has(id) && (listed === null || listed.includes(id));
    const open = (listed ?? rules.data.skills.map((s) => s.id)).filter(
      (id) => allowed(id) && (values.includes(id) || !t.expertise.has(id)),
    );
    const wanted = Math.min(ctx.amount(choice.count, p.owner), open.length);
    if (values.length < wanted || !values.every(allowed)) report(t, p.at, key(p, choice.id));
  }

  // A skill, tool or language chosen that the character also has from elsewhere.
  for (const codes of t.proficient.values()) {
    if (codes.length < 2) continue;
    for (const code of codes) if (code !== null && !t.missing.includes(code)) t.missing.push(code);
  }

  // A replacement that no choice applied: not allowed there, not held, or no such choice.
  character.levels.forEach((entry, i) => {
    for (const id of Object.keys(entry.replace ?? {})) {
      if (!t.replaced.has(`${i + 1}|${id}`)) t.missing.push(`level ${i + 1}: replace ${id}`);
    }
  });

  // A Long Rest snapshot that no choice applied: no such choice, or not one it fits.
  for (const id of Object.keys(character.rested ?? {})) {
    if (!t.rested.has(id)) t.missing.push(`rest ${id}`);
  }

  // A class first taken after level 1 needs the prerequisites the character had just before.
  character.levels.forEach((entry, i) => {
    if (i === 0 || character.levels.slice(0, i).some((l) => l.class === entry.class)) return;
    const before = { ...character, levels: character.levels.slice(0, i) };
    if (multiclassBlockers(before, rules, entry.class).length > 0) {
      t.missing.push(`level ${i + 1}: multiclass ${entry.class}`);
    }
  });
}

function saveValues(
  t: Tally,
  mod: Record<Ability, number>,
  proficiency: number,
  bonuses: readonly Bonus[],
): Sheet['saves'] {
  return Object.fromEntries(
    ABILITIES.map((a) => {
      const proficient = t.saves.has(a);
      const sources: Value['sources'] = [{ label: a, value: mod[a] }];
      if (proficient) sources.push({ label: 'proficiency', value: proficiency });
      for (const { grant, p } of t.grants) {
        if (grant.kind === 'save-bonus') sources.push({ label: p.feature.id, value: grant.value });
      }
      for (const b of bonuses) {
        if (b.to === 'saves' || b.to === `${a}-save`)
          sources.push({ label: 'bonus', value: b.value });
      }
      return [a, { ...sum(sources), proficient }];
    }),
  ) as Sheet['saves'];
}

function skillValues(
  t: Tally,
  rules: Rules,
  mod: Record<Ability, number>,
  proficiency: number,
): Sheet['skills'] {
  const values: Sheet['skills'] = {};
  for (const skill of rules.data.skills) {
    const rank = t.skills.has(skill.id) ? (t.expertise.has(skill.id) ? 2 : 1) : t.half ? 0.5 : 0;
    const sources: Value['sources'] = [{ label: skill.ability, value: mod[skill.ability] }];
    if (rank === 2) sources.push({ label: 'expertise', value: 2 * proficiency });
    if (rank === 1) sources.push({ label: 'proficiency', value: proficiency });
    if (rank === 0.5) {
      sources.push({ label: 'half-proficiency', value: Math.floor(proficiency / 2) });
    }
    values[skill.id] = { ...sum(sources), rank };
  }
  return values;
}

/**
 * Hit points: the first level's die in full, then the average or the roll, plus Constitution and
 * the grants; and the hit dice, largest first.
 */
function hitPoints(
  t: Tally,
  ctx: DeriveCtx,
  mod: Record<Ability, number>,
): { hp: Value['sources']; hitDice: Sheet['hitDice'] } {
  const { character, rules, level } = ctx;
  const hp: Value['sources'] = [];
  character.levels.forEach((entry, i) => {
    const die = rules.class(entry.class)?.hitDie;
    if (die === undefined) return;
    const rolled =
      entry.hp === 'max' || i === 0 ? die : entry.hp === 'average' ? die / 2 + 1 : entry.hp;
    hp.push({ label: `level-${i + 1}`, value: rolled });
  });
  const pools = new Map<number, number>();
  for (const entry of character.levels) {
    const die = rules.class(entry.class)?.hitDie;
    if (die !== undefined) pools.set(die, (pools.get(die) ?? 0) + 1);
  }
  const hitDice = [...pools].map(([die, count]) => ({ die, count })).sort((a, b) => b.die - a.die);
  if (level > 0) hp.push({ label: 'con', value: mod.con * level });
  hp.push(...t.hpGrants);
  return { hp, hitDice };
}

/** The species' speed and the speed grants whose armour condition holds. */
function speedOf(t: Tally, ctx: DeriveCtx, inventory: InventoryEffects): number {
  let speed = ctx.rules.species(ctx.character.species)?.speed ?? 30;
  for (const { grant, p } of t.grants) {
    if (grant.kind !== 'speed') continue;
    if (grant.when === 'no-armor' && (inventory.body !== null || inventory.shield !== null)) {
      continue;
    }
    if (grant.when === 'no-heavy-armor' && inventory.body?.def.category === 'heavy') continue;
    speed += ctx.amount(grant.value, p.owner);
  }
  return speed;
}

/**
 * The manual bonuses to initiative, hit points and speed; a bonus to no known target is reported.
 * Returns the speed with its bonuses.
 */
function applyBonuses(
  t: Tally,
  bonuses: readonly Bonus[],
  hp: Value['sources'],
  speed: number,
): number {
  for (const bonus of bonuses) {
    if (bonus.to === 'initiative') t.initiative.push({ label: 'bonus', value: bonus.value });
    if (bonus.to === 'hp') hp.push({ label: 'bonus', value: bonus.value });
    if (bonus.to === 'speed') speed += bonus.value;
    if (!BONUS_TARGETS.includes(bonus.to)) pushNew(t.missing, `bonus ${bonus.to}`);
  }
  return speed;
}

/** The book of the record a feature comes from; classes, creation and items are the SRD's. */
function sourceFrom(rules: Rules, from: string): string {
  if (rules.class(from) !== undefined) return SRD;
  const record =
    rules.subclass(from) ?? rules.species(from) ?? rules.background(from) ?? rules.feat(from);
  return record === undefined ? SRD : sourceOf(record);
}

export function derive(character: Character, rules: Rules): Sheet {
  const { placed, classes, unknown } = collect(character, rules);
  const level = character.levels.length;
  const proficiency = proficiencyBonus(level);
  const featureGrants = placed.flatMap((p) => p.feature.grants.map((grant) => ({ grant })));
  const bonuses = activeBonuses(character, rules, featureGrants);
  // The body armour is picked with Dexterity: first the Dexterity without item grants; again if
  // the items that count change it (no SRD armour does, but another item may).
  const dexWith = (items: readonly { grant: Grant }[]) =>
    modifier(scores(character, placed, items, bonuses).dex);
  const before = dexWith([]);
  let inventory = inventoryEffects(character, rules, featureGrants, before);
  const after = dexWith(inventory.grants);
  if (after !== before) inventory = inventoryEffects(character, rules, featureGrants, after);
  const score = scores(character, placed, inventory.grants, bonuses);
  const mod = Object.fromEntries(ABILITIES.map((a) => [a, modifier(score[a])])) as Record<
    Ability,
    number
  >;
  const classLevel = (owner: string | null) =>
    owner === null ? level : (classes.find((c) => c.id === owner)?.level ?? 0);
  const amount = (a: Amount, owner: string | null): number =>
    resolveAmount(a, mod, proficiency, classLevel(owner));
  const ctx: DeriveCtx = { character, rules, placed, level, amount, classLevel };

  const t = newTally(mod);
  for (const p of placed) {
    for (const grant of p.feature.grants) takeGrant(t, grant, p, ctx);
    for (const choice of p.feature.choices) takeChoice(t, p, choice, ctx);
  }
  for (const { grant, p } of inventory.grants) takeGrant(t, grant, p, ctx);
  sheetProblems(t, ctx);

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [a, { score: score[a], modifier: mod[a] }]),
  ) as Sheet['abilities'];
  const skills = skillValues(t, rules, mod, proficiency);
  const passive = (skill: string, ability: Ability) => 10 + (skills[skill]?.total ?? mod[ability]);
  const { hp, hitDice } = hitPoints(t, ctx, mod);
  const speed = applyBonuses(t, bonuses, hp, speedOf(t, ctx, inventory));
  t.missing.push(...inventory.problems);
  for (const { item: id } of character.inventory) {
    if (id === undefined || unknown.includes(id)) continue;
    if (recordOf(id, rules) === undefined) unknown.push(id);
  }

  const { grants, lists, known, book } = t;
  const context = {
    character,
    rules,
    mod,
    proficiency,
    amount,
    classLevel,
    grants,
    bonuses,
    lists,
    known,
    book,
  };
  const casting = spellcasting(context, classes);
  return {
    rules: character.rules,
    level,
    classes,
    abilities,
    proficiency,
    saves: saveValues(t, mod, proficiency, bonuses),
    skills,
    passive: {
      perception: passive('perception', 'wis'),
      insight: passive('insight', 'wis'),
      investigation: passive('investigation', 'int'),
    },
    initiative: sum(t.initiative),
    speed,
    senses: [...t.senses].map(([id, range]) => ({ id, range })),
    resistances: [...t.resistances],
    hp: sum(hp),
    ac: armorClass(context, inventory),
    attacks: attacks(context, inventory.weapons),
    spellcasting: casting.spellcasting,
    slots: casting.slots,
    pact: casting.pact,
    granted: grantedSpells(context, casting.spellcasting),
    resources: resources(context),
    hitDice,
    scales: grants.flatMap(({ grant, p }) =>
      grant.kind === 'scale'
        ? [
            {
              id: grant.id,
              name: grant.name,
              value: grant.values[Math.max(1, classLevel(p.owner)) - 1] ?? 0,
            },
          ]
        : [],
    ),
    features: placed.map((p) => ({
      id: p.feature.id,
      name: p.feature.name,
      text: p.feature.text,
      level: p.feature.level,
      from: p.from,
      partial: p.feature.partial === true,
      source: sourceFrom(rules, p.from),
    })),
    proficiencies: lists,
    masteries: t.masteries,
    items: inventory.items,
    attunement: inventory.attunement,
    missing: t.missing,
    unknown,
  };
}

/** What the combat and spellcasting parts read. */
export interface Context {
  character: Character;
  rules: Rules;
  mod: Record<Ability, number>;
  proficiency: number;
  amount: (a: Amount, owner: string | null) => number;
  /** The owning class's level, or the character level for null. */
  classLevel: (owner: string | null) => number;
  grants: { grant: Grant; p: Placed }[];
  /** The manual bonuses and those of the equipped own items. */
  bonuses: Bonus[];
  lists: Sheet['proficiencies'];
  /** The spell ids chosen, by class. */
  known: Map<string, string[]>;
  /** The spellbook spells, by class. */
  book: Map<string, string[]>;
}

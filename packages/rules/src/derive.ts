// A character's choices in, its sheet out: every number with the sources it is made of. Missing
// choices and unknown ids are reported on the sheet, never thrown. Pure.

import { type Ability, ABILITIES, modifier, proficiencyBonus } from './basics';
import type { Bonus, Character, Sheet, SheetFeature, Value } from './character';
import { bookValues, collect, growingValues, type Held, heldSteps, type Placed } from './collect';
import { armorClass, attacks } from './combat';
import type { Rules } from './data';
import { activeBonuses, BONUS_TARGETS, inventoryEffects } from './items';
import type { Amount, Choice, Grant } from './model';
import { multiclassBlockers } from './multiclass';
import { resources, spellcasting } from './spellcasting';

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

export function derive(character: Character, rules: Rules): Sheet {
  const { placed, classes, unknown } = collect(character, rules);
  const level = character.levels.length;
  const proficiency = proficiencyBonus(level);
  const featureGrants = placed.flatMap((p) => p.feature.grants.map((grant) => ({ grant })));
  const bonuses = activeBonuses(character);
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

  const saves = new Set<string>();
  const skills = new Set<string>();
  const expertise = new Set<string>();
  const lists: Sheet['proficiencies'] = { armor: [], weapon: [], tool: [], language: [] };
  const masteries: string[] = [];
  let half = false;
  const initiative: Value['sources'] = [{ label: 'dex', value: mod.dex }];
  const hpGrants: Value['sources'] = [];
  const senses = new Map<string, number>();
  const resistances = new Set<string>();
  const grants: { grant: Grant; p: Placed }[] = [];
  const missing: string[] = [];
  const known = new Map<string, string[]>();
  const book = new Map<string, string[]>();
  /** `<character level>|<key>` of every replacement that was applied. */
  const replaced = new Set<string>();
  /** The keys of the Long Rest snapshots that were applied. */
  const rested = new Set<string>();
  const add = (list: string[], ids: readonly string[]) => {
    for (const id of ids) if (!list.includes(id)) list.push(id);
  };
  /** A choice's code at an entry: `level <n>: <key>`, or the bare key for creation. */
  const codeAt = (at: number | null, k: string) => (at === null ? k : `level ${at}: ${k}`);
  /** Reports a choice at an entry, once. */
  const report = (at: number | null, k: string) => {
    const code = codeAt(at, k);
    if (!missing.includes(code)) missing.push(code);
  };
  /** The owner class's level (any class for null) after the entry at `at`; null: the character level. */
  const levelAt = (owner: string | null, at: number | null) =>
    character.levels.slice(0, at ?? level).filter((e) => owner === null || e.class === owner)
      .length;
  /** Where each skill, tool and language comes from: the code of a choice, or null for a grant. */
  const proficient = new Map<string, (string | null)[]>();
  const from = (what: string, id: string, code: string | null) => {
    const k = `${what}|${id}`;
    proficient.set(k, [...(proficient.get(k) ?? []), code]);
  };
  /** Expertise choices, checked once every proficiency is known. */
  const expertiseChoices: { p: Placed; choice: Choice; listed: string[] | null; held: Held[] }[] =
    [];

  /** A feature's or an item's grant. */
  const take = (grant: Grant, p: Placed) => {
    grants.push({ grant, p });
    if (grant.kind === 'proficiency') {
      for (const id of grant.ids) from(grant.what, id, null);
      if (grant.what === 'save') for (const id of grant.ids) saves.add(id);
      else if (grant.what === 'skill') for (const id of grant.ids) skills.add(id);
      else add(lists[grant.what], grant.ids);
    } else if (grant.kind === 'expertise') for (const id of grant.ids) expertise.add(id);
    else if (grant.kind === 'half-proficiency') half = true;
    else if (grant.kind === 'initiative') {
      initiative.push({ label: p.from, value: amount(grant.add, p.owner) });
    } else if (grant.kind === 'hp') {
      hpGrants.push({ label: p.feature.id, value: grant.perLevel * classLevel(p.owner) });
    } else if (grant.kind === 'sense') {
      senses.set(grant.id, Math.max(senses.get(grant.id) ?? 0, grant.range));
    } else if (grant.kind === 'resistance') for (const id of grant.ids) resistances.add(id);
  };

  for (const p of placed) {
    for (const grant of p.feature.grants) take(grant, p);
    for (const choice of p.feature.choices) {
      const growing = growingValues(character, p.owner, p.feature, choice);
      const held = heldSteps(character, p.owner, p.feature, choice, p.at);
      const { steps, applied } = held;
      for (const at of applied) replaced.add(`${at}|${key(p, choice.id)}`);
      if (held.rested) rested.add(key(p, choice.id));
      const last = steps[steps.length - 1]?.held ?? [];
      const values = last.map((h) => h.value);
      const source = choice.from;
      if (choice.gives === 'expertise' && 'skills' in source && growing === null) {
        // Checked after the loop, against every proficiency.
        const listed = Array.isArray(source.skills) ? source.skills : null;
        expertiseChoices.push({ p, choice, listed, held: last });
      } else if (growing === null) {
        if (values.length < amount(choice.count, p.owner)) report(p.at, key(p, choice.id));
      } else {
        // The values held after each class level must reach that level's count.
        const byLevel = (choice.count as { byLevel: number[] }).byLevel;
        const short = steps.find((s) => s.held.length < (byLevel[s.classLevel - 1] ?? 0));
        if (short !== undefined) report(short.at, key(p, choice.id));
      }
      if (choice.gives === 'skill' || choice.gives === 'tool' || choice.gives === 'language') {
        for (const h of last) from(choice.gives, h.value, codeAt(h.entry.at, key(p, choice.id)));
      }
      if (choice.gives === 'option' && 'options' in source) {
        // Each option held after an entry needs its class level where it was taken, and the option
        // it rests on held after that entry.
        const options = source.options;
        const grounded = (h: Held, held: Held[]) => {
          const need = options.find((o) => o.id === h.value)?.requires;
          if (need === undefined) return true;
          if (need.level !== undefined && levelAt(p.owner, h.entry.at) < need.level) return false;
          return need.option === undefined || held.some((x) => x.value === need.option);
        };
        const lost = steps.find((s) => s.held.some((h) => !grounded(h, s.held)));
        if (lost !== undefined) report(lost.at, key(p, choice.id));
      }
      if (choice.gives === 'skill') for (const v of values) skills.add(v);
      else if (choice.gives === 'expertise') for (const v of values) expertise.add(v);
      else if (choice.gives === 'tool') add(lists.tool, values);
      else if (choice.gives === 'language') add(lists.language, values);
      else if (choice.gives === 'mastery') add(masteries, values);
      else if (choice.gives === 'spell' && p.owner !== null) {
        known.set(p.owner, [...(known.get(p.owner) ?? []), ...values]);
      } else if (choice.gives === 'spellbook' && p.owner !== null) {
        book.set(p.owner, [...(book.get(p.owner) ?? []), ...values]);
      }
      if ('book' in source && p.owner !== null) {
        // What is held after each entry must be in the book as of that entry.
        const owner = p.owner;
        const bad = steps.find((s) => {
          const inBook = bookValues(character, placed, owner, source.book, s.at ?? 0);
          return s.held.some((h) => !inBook.includes(h.value));
        });
        if (bad !== undefined) report(bad.at ?? 1, key(p, choice.id));
      }
    }
  }

  for (const { grant, p } of inventory.grants) take(grant, p);

  // Expertise needs proficiency; no more is asked than there are proficient skills for it.
  for (const { p, choice, listed, held } of expertiseChoices) {
    const values = held.map((h) => h.value);
    const allowed = (id: string) => skills.has(id) && (listed === null || listed.includes(id));
    const open = (listed ?? rules.data.skills.map((s) => s.id)).filter(
      (id) => allowed(id) && (values.includes(id) || !expertise.has(id)),
    );
    const wanted = Math.min(amount(choice.count, p.owner), open.length);
    if (values.length < wanted || !values.every(allowed)) report(p.at, key(p, choice.id));
  }

  // A skill, tool or language chosen that the character also has from elsewhere.
  for (const codes of proficient.values()) {
    if (codes.length < 2) continue;
    for (const code of codes) if (code !== null && !missing.includes(code)) missing.push(code);
  }

  // A replacement that no choice applied: not allowed there, not held, or no such choice.
  character.levels.forEach((entry, i) => {
    for (const id of Object.keys(entry.replace ?? {})) {
      if (!replaced.has(`${i + 1}|${id}`)) missing.push(`level ${i + 1}: replace ${id}`);
    }
  });

  // A Long Rest snapshot that no choice applied: no such choice, or not one it fits.
  for (const id of Object.keys(character.rested ?? {})) {
    if (!rested.has(id)) missing.push(`rest ${id}`);
  }

  // A class first taken after level 1 needs the prerequisites the character had just before.
  character.levels.forEach((entry, i) => {
    if (i === 0 || character.levels.slice(0, i).some((l) => l.class === entry.class)) return;
    const before = { ...character, levels: character.levels.slice(0, i) };
    if (multiclassBlockers(before, rules, entry.class).length > 0) {
      missing.push(`level ${i + 1}: multiclass ${entry.class}`);
    }
  });

  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [a, { score: score[a], modifier: mod[a] }]),
  ) as Sheet['abilities'];
  const saveValues = Object.fromEntries(
    ABILITIES.map((a) => {
      const proficient = saves.has(a);
      const sources: Value['sources'] = [{ label: a, value: mod[a] }];
      if (proficient) sources.push({ label: 'proficiency', value: proficiency });
      for (const { grant, p } of grants) {
        if (grant.kind === 'save-bonus') sources.push({ label: p.feature.id, value: grant.value });
      }
      for (const b of bonuses) {
        if (b.to === 'saves' || b.to === `${a}-save`)
          sources.push({ label: 'bonus', value: b.value });
      }
      return [a, { ...sum(sources), proficient }];
    }),
  ) as Sheet['saves'];
  const skillValues: Sheet['skills'] = {};
  for (const skill of rules.data.skills) {
    const rank = skills.has(skill.id) ? (expertise.has(skill.id) ? 2 : 1) : half ? 0.5 : 0;
    const sources: Value['sources'] = [{ label: skill.ability, value: mod[skill.ability] }];
    if (rank === 2) sources.push({ label: 'expertise', value: 2 * proficiency });
    if (rank === 1) sources.push({ label: 'proficiency', value: proficiency });
    if (rank === 0.5) {
      sources.push({ label: 'half-proficiency', value: Math.floor(proficiency / 2) });
    }
    skillValues[skill.id] = { ...sum(sources), rank };
  }
  const passive = (skill: string, ability: Ability) =>
    10 + (skillValues[skill]?.total ?? mod[ability]);

  // Hit points: the first level's die in full, then the average or the roll, plus Constitution.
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
  hp.push(...hpGrants);

  const species = rules.species(character.species);
  let speed = species?.speed ?? 30;
  for (const { grant, p } of grants) {
    if (grant.kind !== 'speed') continue;
    if (grant.when === 'no-armor' && (inventory.body !== null || inventory.shield !== null)) {
      continue;
    }
    if (grant.when === 'no-heavy-armor' && inventory.body?.def.category === 'heavy') continue;
    speed += amount(grant.value, p.owner);
  }

  const features: SheetFeature[] = placed.map((p) => ({
    id: p.feature.id,
    name: p.feature.name,
    text: p.feature.text,
    level: p.feature.level,
    from: p.from,
  }));
  for (const bonus of bonuses) {
    if (bonus.to === 'initiative') initiative.push({ label: 'bonus', value: bonus.value });
    if (bonus.to === 'hp') hp.push({ label: 'bonus', value: bonus.value });
    if (bonus.to === 'speed') speed += bonus.value;
    if (!BONUS_TARGETS.includes(bonus.to) && !missing.includes(`bonus ${bonus.to}`)) {
      missing.push(`bonus ${bonus.to}`);
    }
  }
  missing.push(...inventory.problems);
  for (const { item: id } of character.inventory) {
    if (id === undefined || unknown.includes(id)) continue;
    const def = rules.item(id) ?? rules.armor(id) ?? rules.weapon(id) ?? rules.tool(id);
    if (def === undefined) unknown.push(id);
  }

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
    saves: saveValues,
    skills: skillValues,
    passive: {
      perception: passive('perception', 'wis'),
      insight: passive('insight', 'wis'),
      investigation: passive('investigation', 'int'),
    },
    initiative: sum(initiative),
    speed,
    senses: [...senses].map(([id, range]) => ({ id, range })),
    resistances: [...resistances],
    hp: sum(hp),
    ac: armorClass(context, inventory),
    attacks: attacks(context, inventory.weapons),
    spellcasting: casting.spellcasting,
    slots: casting.slots,
    pact: casting.pact,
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
    features,
    proficiencies: lists,
    masteries,
    items: inventory.items,
    attunement: inventory.attunement,
    missing,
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

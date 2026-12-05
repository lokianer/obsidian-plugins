// Every open choice of a level (or of creation) with all its allowed options: what the dialog of the
// character builder offers. Values the character already has from elsewhere are left out; a slot's
// own values stay, so the dialog can show them as chosen. Pure.

import { ABILITIES, type Ability } from './basics';
import type { Character } from './character';
import {
  bookValues,
  collect,
  growingValues,
  heldSteps,
  heldValues,
  isPair,
  type Placed,
} from './collect';
import type { Rules } from './data';
import { derive, resolveAmount } from './derive';
import type { Amount, Choice, OptionSource, Text } from './model';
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
  /** Every allowed value with its name; empty for spells (the plugin lists them). */
  options: { id: string; name: Text }[];
  /**
   * For choices with `replace: 'level'` at an entry that may replace: the values held before the
   * entry (earlier replacements applied) and the entry's current swap `[old, new]`, null if none.
   */
  replace?: { held: string[]; chosen: [string, string] | null };
  /**
   * For spell choices: the class list, the highest level (0 for cantrips) and the ids of that list
   * the character holds elsewhere, replacements applied, which the dialog hides; the slot's own
   * `chosen` are not in `taken`.
   */
  spells?: { list: string; maxLevel: number; taken: string[]; from?: string[] };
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

function slotsAt(
  character: Character,
  rules: Rules,
  at: number | null,
  rest: boolean,
): ChoiceSlot[] {
  const { placed } = collect(character, rules);
  const sheet = derive(character, rules);
  const level = character.levels.length;
  const feats = new Set(placed.map((p) => p.from));
  const options = new Set(placed.map((p) => p.feature.id));
  /** The options taken at creation, in an earlier entry than `at` or in `at` itself: what a prerequisite may rest on. */
  const earlier = new Set(
    placed.filter((p) => at !== null && (p.at === null || p.at <= at)).map((p) => p.feature.id),
  );

  const mod = Object.fromEntries(ABILITIES.map((a) => [a, sheet.abilities[a].modifier])) as Record<
    Ability,
    number
  >;
  const amount = (a: Amount, owner: string | null): number =>
    resolveAmount(
      a,
      mod,
      sheet.proficiency,
      sheet.classes.find((c) => c.id === owner)?.level ?? level,
    );

  const named = (id: string, name: Text | undefined): Option => ({ id, name: name ?? { en: id } });

  const slots: ChoiceSlot[] = [];
  for (const p of placed) {
    for (const choice of p.feature.choices) {
      const key = `${p.feature.id}/${choice.id}`;
      if (rest && choice.rest === undefined) continue;
      const growing = growingValues(character, p.owner, p.feature, choice);
      const steps =
        choice.replace === 'level' && at !== null
          ? heldSteps(character, p.owner, p.feature, choice, p.at).steps
          : [];
      const heldBefore = (i: number) => (steps[i - 1]?.held ?? []).map((h) => h.value);
      let wanted: number;
      let chosen: string[];
      let replace: ChoiceSlot['replace'];
      if (rest) {
        chosen = heldValues(character, p.owner, p.feature, choice, p.at);
        if (choice.rest === 'any') wanted = amount(choice.count, p.owner);
        else {
          wanted = 0;
          replace = { held: chosen, chosen: null };
        }
      } else if (growing === null) {
        if (p.at === at) {
          wanted = amount(choice.count, p.owner);
          chosen = p.choices[key] ?? [];
        } else {
          // A later entry of the owning class, which may swap a value but adds none.
          const i = steps.findIndex((s) => s.at === at);
          if (i < 1) continue;
          const swap = character.levels[at! - 1]?.replace?.[key];
          wanted = 0;
          chosen = [];
          const pair = isPair(swap) ? swap : null;
          replace = { held: replaceable(choice, heldBefore(i), [], pair), chosen: pair };
        }
      } else {
        const i = growing.findIndex((g) => g.at === at);
        if (i < 0) continue;
        const entry = growing[i]!;
        if (steps.length > 0 && entry.classLevel > p.feature.level) {
          const pair = entry.replaced ?? null;
          replace = { held: replaceable(choice, heldBefore(i), entry.values, pair), chosen: pair };
        }
        const byLevel = (choice.count as { byLevel: number[] }).byLevel;
        const now = byLevel[entry.classLevel - 1] ?? 0;
        const before =
          entry.classLevel <= p.feature.level ? 0 : (byLevel[entry.classLevel - 2] ?? 0);
        wanted = now - before;
        chosen = entry.values;
      }
      if (wanted <= 0 && replace === undefined) continue;
      const slot: ChoiceSlot = {
        key,
        at,
        feature: { id: p.feature.id, name: p.feature.name },
        choice,
        wanted,
        chosen,
        options: [],
        ...(replace === undefined ? {} : { replace }),
        ...(rest ? { rest: choice.rest } : {}),
      };
      const from = choice.from;
      if ('abilities' in from && from.each !== undefined) slot.each = from.each;
      if ('spells' in from) {
        const maxLevel = spellLevel(from.level, p);
        slot.spells = {
          list: from.spells,
          maxLevel,
          taken: taken(from.spells, chosen, replace?.chosen ?? null),
        };
      } else if ('book' in from) {
        // Prepared from a spellbook: its spells as of the entry, within the class's slot levels.
        slot.spells = {
          list: bookList(from.book, p.owner),
          maxLevel: spellLevel('leveled', p),
          taken: heldValues(character, p.owner, p.feature, choice, p.at).filter(
            (id) => !chosen.includes(id),
          ),
          from: bookValues(character, placed, p.owner ?? '', from.book, at ?? level),
        };
      } else {
        const qualified = (id: string) => meets(from, id, p.owner);
        const swapped: string[] = replace?.chosen ? [replace.chosen[1]] : [];
        slot.options = offered(choice).filter(
          (o) =>
            chosen.includes(o.id) ||
            swapped.includes(o.id) ||
            (!has(choice, o.id) && !replace?.held.includes(o.id) && qualified(o.id)),
        );
        // No more is asked than can be chosen: a Scholar without a skill for it asks nothing.
        if (!('abilities' in from)) slot.wanted = Math.min(slot.wanted, slot.options.length);
        if (slot.wanted === 0 && replace === undefined) continue;
      }
      slots.push(slot);
    }
  }
  return slots;

  /** The ids of a spell list held in any slot of the character, replacements applied, minus `own`. */
  function taken(list: string, own: string[], swap: [string, string] | null): string[] {
    const all = new Set<string>();
    for (const p of placed) {
      for (const choice of p.feature.choices) {
        if (!('spells' in choice.from) || choice.from.spells !== list) continue;
        for (const id of heldValues(character, p.owner, p.feature, choice, p.at)) all.add(id);
      }
    }
    // The entry's own swap: its new value is its own, the value it gives up is not offered again.
    if (swap !== null) {
      all.delete(swap[1]);
      all.add(swap[0]);
    }
    return [...all].filter((id) => !own.includes(id));
  }

  /** The spell list of a class's spellbook choice. */
  function bookList(book: string, owner: string | null): string {
    for (const p of placed) {
      if (p.owner !== owner) continue;
      for (const choice of p.feature.choices) {
        if (`${p.feature.id}/${choice.id}` === book && 'spells' in choice.from) {
          return choice.from.spells;
        }
      }
    }
    return '';
  }

  /** The highest spell level of a spell choice: a number, or the class's table. */
  function spellLevel(kind: 'cantrip' | 'leveled' | number, p: Placed): number {
    if (typeof kind === 'number') return kind;
    if (kind === 'cantrip') return 0;
    const classId = p.owner;
    const casting = placed
      .filter((o) => o.owner === classId)
      .flatMap((o) => o.feature.grants)
      .find((g) => g.kind === 'spellcasting');
    if (casting === undefined) return 0;
    // The class's level when this entry was taken.
    const upTo = character.levels.slice(0, at ?? level).filter((e) => e.class === classId).length;
    return maxSpellLevel(casting.progression, upTo);
  }

  /** Whether the character meets an option's prerequisite: its owner class's level at `at`, an earlier option. */
  function meets(from: OptionSource, id: string, owner: string | null): boolean {
    if (!('options' in from)) return true;
    const need = from.options.find((o) => o.id === id)?.requires;
    if (need === undefined) return true;
    if (need.level !== undefined) {
      const upTo = character.levels.slice(0, at ?? level).filter((e) => e.class === owner).length;
      if (upTo < need.level) return false;
    }
    return need.option === undefined || earlier.has(need.option);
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

  /** Whether the character already has this value from somewhere. */
  function has(choice: Choice, id: string): boolean {
    switch (choice.gives) {
      case 'skill':
        return (sheet.skills[id]?.rank ?? 0) >= 1;
      case 'expertise':
        return sheet.skills[id]?.rank === 2;
      case 'tool':
        return sheet.proficiencies.tool.includes(id);
      case 'language':
        return sheet.proficiencies.language.includes(id);
      case 'mastery':
        return sheet.masteries.includes(id);
      case 'option':
        return options.has(id);
      case 'feat':
        return feats.has(id) && rules.feat(id)?.repeatable !== true;
      default:
        return false;
    }
  }

  function offered(choice: Choice): Option[] {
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
    if ('feats' in from) return feat(from.feats);
    if ('subclasses' in from) {
      return rules.data.subclasses
        .filter((s) => s.class === from.subclasses)
        .map((s) => named(s.id, s.name));
    }
    if ('options' in from) return from.options.map((o) => named(o.id, o.name));
    if ('list' in from) return list(choice, from.list);
    return [];
  }

  function feat(category: string): Option[] {
    const score = (a: Ability) => sheet.abilities[a].score;
    return rules.data.feats
      .filter((f) => f.category === category)
      .filter((f) => {
        const need = f.requires;
        if (need?.level !== undefined && (at ?? level) < need.level) return false;
        for (const a of ABILITIES) {
          const min = need?.ability?.[a];
          if (min !== undefined && score(a) < min) return false;
        }
        return true;
      })
      .map((f) => named(f.id, f.name));
  }

  function list(choice: Choice, ids: string[]): Option[] {
    if (choice.gives === 'language') {
      const wanted = ids.length === 0 ? rules.data.languages.filter((l) => !l.rare) : ids.map(lang);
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

  function lang(id: string) {
    return rules.language(id) ?? { id, name: { en: id } };
  }
}

// The character builder's draft: a new level-1 character being put together, turned into a
// `Character` and written out as a `type: character` note that `readCharacter` reads back. Pure.

import {
  ABILITIES,
  type Ability,
  type Character,
  type InventoryEntry,
  levelOptions,
  type Rules,
  type StartingChoose,
  type StartingOption,
} from '@obsidian-plugins/rules';

import { isPlainSafe } from '../yaml/scalar';
import { settle, slotBroken, unqualified } from './level-up';
import { computedKeys } from './note';

export type AbilityMethod = 'standard' | 'point-buy' | 'rolled' | 'typed';

export interface CharacterDraft {
  name: string;
  player: string;
  species: string;
  background: string;
  class: string;
  method: AbilityMethod;
  abilities: Record<Ability, number>;
  /** The six rolled sums of the rolled method. */
  rolled: number[];
  /** By slot key; creation slots and the first level's slots together. */
  choices: Record<string, string[]>;
  /**
   * The starting equipment: the option (A = 0, B = 1, …) taken of the class's and of the
   * background's, and the "of your choice" items by `<class|background>/<position in the option>`.
   */
  equipment: {
    class: number | null;
    background: number | null;
    picks: Record<string, string>;
  };
}

export type EquipmentSide = 'class' | 'background';
const SIDES: readonly EquipmentSide[] = ['class', 'background'];

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
export const POINT_BUDGET = 27;

export function emptyDraft(): CharacterDraft {
  return {
    name: '',
    player: '',
    species: '',
    background: '',
    class: '',
    method: 'standard',
    abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    rolled: [],
    choices: {},
    equipment: { class: null, background: null, picks: {} },
  };
}

/** Six scores of 4d6 without the lowest die; `roll()` gives 1–6. */
export function rollAbilities(roll: () => number): number[] {
  return Array.from({ length: 6 }, () => {
    const dice = Array.from({ length: 4 }, roll);
    return dice.reduce((a, b) => a + b, 0) - Math.min(...dice);
  });
}

// ── the starting equipment ───────────────────────────────────────────────────────────────────

/** The starting equipment options of the draft's class or background; none while it has none. */
export function startingOptions(
  draft: CharacterDraft,
  rules: Rules,
  side: EquipmentSide,
): StartingOption[] {
  const def = side === 'class' ? rules.class(draft.class) : rules.background(draft.background);
  return def?.equipment ?? [];
}

/** The option taken of a side; undefined when none is, or the index is not one of its options. */
function taken(draft: CharacterDraft, rules: Rules, side: EquipmentSide) {
  const at = draft.equipment[side];
  return at === null ? undefined : startingOptions(draft, rules, side)[at];
}

/** The ids an "of your choice" item offers: the tools of its categories, or the holy symbols. */
export function pickOptions(choose: StartingChoose | StartingChoose[], rules: Rules): string[] {
  return (Array.isArray(choose) ? choose : [choose]).flatMap((kind) =>
    kind === 'holy-symbol'
      ? rules.data.items.filter((i) => i.id.startsWith('holy-symbol-')).map((i) => i.id)
      : rules.data.tools.filter((t) => t.category === kind).map((t) => t.id),
  );
}

/** The id an option's item stands for: its own, or the pick when that is one it offers. */
function itemId(
  draft: CharacterDraft,
  rules: Rules,
  side: EquipmentSide,
  entry: StartingOption['items'][number],
  position: number,
): string | undefined {
  if (entry.choose === undefined) return entry.item;
  const pick = draft.equipment.picks[`${side}/${position}`];
  return pick !== undefined && pickOptions(entry.choose, rules).includes(pick) ? pick : undefined;
}

/**
 * What the taken options give: the inventory, with armour, shields and weapons (a staff focus,
 * which is also a Quarterstaff, among them) equipped, packs
 * unpacked and the same item stacked (equipped onto equipped), and the gold. An item not yet picked
 * is left out.
 */
export function startingEquipment(
  draft: CharacterDraft,
  rules: Rules,
): { items: InventoryEntry[]; gp: number } {
  const items: InventoryEntry[] = [];
  const add = (item: string, quantity: number) => {
    const equipped =
      rules.armor(item) !== undefined ||
      rules.weapon(item) !== undefined ||
      rules.item(item)?.weapon !== undefined;
    const same = items.find((e) => e.item === item && (e.equipped === true) === equipped);
    if (same !== undefined) same.quantity = (same.quantity ?? 1) + quantity;
    else {
      items.push({
        item,
        ...(quantity === 1 ? {} : { quantity }),
        ...(equipped ? { equipped: true } : {}),
      });
    }
  };
  let gp = 0;
  for (const side of SIDES) {
    const option = taken(draft, rules, side);
    if (option === undefined) continue;
    gp += option.gp;
    option.items.forEach((entry, i) => {
      const id = itemId(draft, rules, side, entry, i);
      if (id === undefined) return;
      const contents = rules.item(id)?.contents;
      if (contents === undefined) add(id, entry.quantity);
      else for (const c of contents) add(c.item, c.quantity * entry.quantity);
    });
  }
  return { items, gp };
}

// ── the character ────────────────────────────────────────────────────────────────────────────

function build(
  draft: CharacterDraft,
  inventory: InventoryEntry[],
  creation: Record<string, string[]>,
  first: Record<string, string[]>,
): Character {
  return {
    rules: '2024',
    species: draft.species,
    background: draft.background,
    abilities: { ...draft.abilities },
    levels: [{ class: draft.class, hp: 'max', choices: first }],
    choices: creation,
    inventory,
    bonuses: [],
  };
}

/**
 * The character the draft describes. A choice of a slot that no longer exists (an elf's choice
 * after the species became human) is dropped; a slot that only appears after another choice (a
 * feat's own) is found by building again (`settle`).
 */
export function toCharacter(draft: CharacterDraft, rules: Rules): Character {
  return characterOf(draft, rules, startingEquipment(draft, rules).items);
}

function characterOf(draft: CharacterDraft, rules: Rules, items: InventoryEntry[]): Character {
  return settle(
    [draft.choices, draft.choices],
    [null, 1],
    ([creation, first]) => build(draft, items, creation!, first!),
    rules,
  );
}

// ── problems ─────────────────────────────────────────────────────────────────────────────────

const sameMultiset = (a: number[], b: number[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

function abilitiesBroken(d: CharacterDraft): boolean {
  const scores = ABILITIES.map((a) => d.abilities[a]);
  switch (d.method) {
    case 'standard':
      return !sameMultiset(scores, STANDARD_ARRAY);
    case 'rolled':
      return !sameMultiset(scores, d.rolled);
    case 'point-buy':
      return (
        scores.some((s) => POINT_COSTS[s] === undefined) ||
        scores.reduce((sum, s) => sum + (POINT_COSTS[s] ?? 0), 0) > POINT_BUDGET
      );
    case 'typed':
      return scores.some((s) => !Number.isInteger(s) || s < 3 || s > 18);
  }
}

/**
 * The values a slot holds that the character also has from elsewhere (a background that grants the
 * same skill, a non-repeatable feat twice), or that it does not qualify for: those the slot would not
 * offer if that value were not chosen. Spells and ability points are not checked.
 */
export function heldElsewhere(draft: CharacterDraft, rules: Rules, key: string): string[] {
  const c = toCharacter(draft, rules);
  return unqualified(c, rules, key in c.choices ? null : 1, key);
}

/**
 * Stable codes: `name`, `species`, `background`, `class`, `equipment:<side>` (no option taken),
 * `equipment:<side>/<position>` (an item not picked), `abilities`, `choice:<key>`.
 */
export function draftProblems(draft: CharacterDraft, rules: Rules): string[] {
  const problems: string[] = [];
  if (draft.name.trim() === '') problems.push('name');
  if (draft.species === '') problems.push('species');
  if (draft.background === '') problems.push('background');
  if (draft.class === '') problems.push('class');
  for (const side of SIDES) {
    const options = startingOptions(draft, rules, side);
    const option = taken(draft, rules, side);
    if (options.length > 0 && option === undefined) problems.push(`equipment:${side}`);
    option?.items.forEach((entry, i) => {
      if (entry.choose !== undefined && itemId(draft, rules, side, entry, i) === undefined) {
        problems.push(`equipment:${side}/${i}`);
      }
    });
  }
  if (abilitiesBroken(draft)) problems.push('abilities');
  const c = toCharacter(draft, rules);
  for (const slot of [...levelOptions(c, rules, null), ...levelOptions(c, rules, 1)]) {
    if (slotBroken(c, rules, slot)) problems.push(`choice:${slot.key}`);
  }
  return problems;
}

// ── the note ─────────────────────────────────────────────────────────────────────────────────

/** Plain where YAML reads it back unchanged (ids, with `/` inside), double-quoted otherwise. */
const scalar = (s: string) => (isPlainSafe(s.replace(/\//g, '-')) ? s : JSON.stringify(s));

function flow(v: unknown): string {
  if (typeof v === 'string') return scalar(v);
  if (typeof v === 'object' && v !== null) {
    const entries = Object.entries(v);
    return entries.length === 0
      ? '{}'
      : `{ ${entries.map(([k, x]) => `${scalar(k)}: ${flow(x)}`).join(', ')} }`;
  }
  return String(v);
}

function choiceLines(choices: Record<string, string[]>, indent: string): string[] {
  return Object.entries(choices).map(
    ([key, ids]) => `${indent}${scalar(key)}: [${ids.map(scalar).join(', ')}]`,
  );
}

/** The note a drafted character is written as; `readCharacter` reads it back. */
export function characterNoteText(draft: CharacterDraft, rules: Rules): string {
  const { items, gp } = startingEquipment(draft, rules);
  const c = characterOf(draft, rules, items);
  const level = c.levels[0]!;
  const lines = ['---', 'type: character'];
  if (draft.player.trim() !== '') lines.push(`player: ${JSON.stringify(draft.player.trim())}`);
  lines.push(
    `rules: '${c.rules}'`,
    `species: ${scalar(c.species)}`,
    `background: ${scalar(c.background)}`,
    `abilities: ${flow(c.abilities)}`,
  );
  if (Object.keys(c.choices).length > 0) lines.push('choices:', ...choiceLines(c.choices, '  '));
  lines.push('levels:', `  - class: ${scalar(level.class)}`, `    hp: ${level.hp}`);
  if (Object.keys(level.choices).length > 0) {
    lines.push('    choices:', ...choiceLines(level.choices, '      '));
  }
  if (c.inventory.length > 0) {
    lines.push('inventory:');
    for (const i of c.inventory) lines.push(`  - ${flow(i)}`);
  }
  if (gp > 0) lines.push(`coins: ${flow({ gp })}`);
  for (const [key, value] of Object.entries(computedKeys(c, rules) ?? {})) {
    lines.push(`${key}: ${flow(value)}`);
  }
  lines.push(
    'tags: [pc]',
    '---',
    '',
    `# ${draft.name.trim()}`,
    '',
    'Built with the character builder.',
  );
  return `${lines.join('\n')}\n`;
}

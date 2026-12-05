// A character as its note stores it (the choices), and its sheet as the engine computes it.

import type { Ability, RuleSet } from './basics';
import type { ArmorDef, ItemDef, Recharge, Text, ToolDef, WeaponDef } from './model';

/**
 * A bonus the engine does not model, by target (`BONUS_TARGETS`): `{ to: 'ac', value: 1, why:
 * 'Blessing' }`.
 */
export interface Bonus {
  to: string;
  value: number;
  why: string;
}

/**
 * One inventory entry: a rules item (`item`, with `of` the armour or weapon a magic item is made
 * of) or an own item (`name`, `text`, `bonuses`). Defaults: quantity 1, not equipped, not attuned.
 */
export interface InventoryEntry {
  item?: string;
  name?: string;
  of?: string;
  quantity?: number;
  equipped?: boolean;
  attuned?: boolean;
  text?: string;
  bonuses?: Bonus[];
}

/** One level: the class it was taken in, its hit points, and every choice made at it. */
export interface LevelEntry {
  class: string;
  /** `max` (the first level), `average`, or the rolled number. */
  hp: 'max' | 'average' | number;
  /** By `<feature id>/<choice id>`: the chosen ids (an ability once per point). */
  choices: Record<string, string[]>;
  /**
   * Values swapped at this level: by `<feature id>/<choice id>`, `[old, new]`, at most one per
   * choice. Allowed for the choices marked `replace: 'level'` of the entry's own class.
   */
  replace?: Record<string, [string, string]>;
}

export interface Character {
  rules: RuleSet;
  species: string;
  background: string;
  /** Base scores, before any increase. */
  abilities: Record<Ability, number>;
  levels: LevelEntry[];
  /** The species', background's and origin feat's choices, by `<feature id>/<choice id>`. */
  choices: Record<string, string[]>;
  inventory: InventoryEntry[];
  /** What the engine does not model. */
  bonuses: Bonus[];
  /**
   * What a choice marked `rest` holds after the last Long Rest, by `<feature id>/<choice id>`:
   * the character level it was taken at and the whole list it holds from then on.
   */
  rested?: Record<string, { level: number; values: string[] }>;
}

/**
 * A number and where it comes from. A source's label is an ability (`dex`), `proficiency`,
 * `expertise`, `half-proficiency`, `base`, `bonus` or the id of the feature, feat or item.
 */
export interface Value {
  total: number;
  sources: { label: string; value: number }[];
}

export interface Attack {
  id: string;
  name: Text;
  toHit: Value;
  damage: string;
  type: string;
  properties: string[];
  mastery: string | null;
  proficient: boolean;
}

export interface Spellcasting {
  class: string;
  ability: Ability;
  dc: number;
  attack: number;
  prepared: number;
  cantrips: number;
  list: string;
  /** The cantrip and spell ids chosen for this class, in order. */
  known: string[];
  /** The spells in the class's spellbook (a wizard's); empty for a class without one. */
  book: string[];
}

export interface Resource {
  id: string;
  name: Text;
  uses: number;
  die: string | null;
  recharge: Recharge;
  /** Uses regained on a Short Rest while `recharge` is `long`; 0 when none. */
  shortRegain: number;
}

export interface SheetFeature {
  id: string;
  name: Text;
  text: Text;
  level: number;
  /** The class, subclass, species, background or feat id it comes from. */
  from: string;
  /** Its effect changes a number the grants do not cover: the sheet says it is not calculated. */
  partial: boolean;
  /** The book of the record it comes from (`srd-5.2.1`, `phb24`, …). */
  source: string;
}

/** A spell always prepared, outside the prepared number. */
export interface GrantedSpell {
  id: string;
  /** The class, subclass, species, background or feat id that grants it (the first one). */
  from: string;
  /** The ability it is cast with; null when none is known yet (a choice not made). */
  ability: Ability | null;
  /** Its save DC and attack bonus; null without an ability. */
  dc: number | null;
  attack: number | null;
}

/** One inventory entry on the sheet. */
export interface SheetItem {
  /** Its position in the inventory. */
  index: number;
  name: Text;
  quantity: number;
  equipped: boolean;
  attuned: boolean;
  needsAttunement: boolean;
  /** Its effect is on the sheet now. */
  counted: boolean;
  /** Its effect changes a number only partly: the rest is its text. */
  partial: boolean;
  /** The rules record; null for an own item or an unknown id. */
  def: ItemDef | ArmorDef | WeaponDef | ToolDef | null;
}

export interface Sheet {
  /** The rule set the character is built under. */
  rules: RuleSet;
  level: number;
  classes: { id: string; level: number; subclass: string | null }[];
  abilities: Record<Ability, { score: number; modifier: number }>;
  proficiency: number;
  saves: Record<Ability, Value & { proficient: boolean }>;
  /** Every skill the rules know, by id; rank 0.5 is half proficiency. */
  skills: Record<string, Value & { rank: 0 | 0.5 | 1 | 2 }>;
  passive: { perception: number; insight: number; investigation: number };
  initiative: Value;
  speed: number;
  senses: { id: string; range: number }[];
  resistances: string[];
  hp: Value;
  ac: Value;
  attacks: Attack[];
  spellcasting: Spellcasting[];
  /** Spell slots by spell level (index 0 = level 1). */
  slots: number[];
  pact: { level: number; count: number } | null;
  /** Every always-prepared spell once, in the order its grants are met (first source wins). */
  granted: GrantedSpell[];
  resources: Resource[];
  /** Hit point dice: one pool per die size, largest first. */
  hitDice: { die: number; count: number }[];
  /** Scaling values of the class tables: Sneak Attack, Martial Arts … */
  scales: { id: string; name: Text; value: number | string }[];
  features: SheetFeature[];
  proficiencies: Record<'armor' | 'weapon' | 'tool' | 'language', string[]>;
  masteries: string[];
  items: SheetItem[];
  /** Distinct magic items attuned to, and the most allowed. */
  attunement: { used: number; max: number };
  /**
   * Choices not made yet: `level 3: bard-subclass/subclass`, or `<key>` for creation; and what the
   * inventory gets wrong: `item <id>: of` (no usable base), `attunement` (too many),
   * `attunement <id>` (a second copy), `bonus <to>` (an unknown target), `item <id>: extra <field>`
   * (a `name`, `bonuses` or, on a non-magic id, `of` that only own or magic items use).
   */
  missing: string[];
  /** Ids the rules do not know: a class, subclass, feat, option or item. */
  unknown: string[];
}

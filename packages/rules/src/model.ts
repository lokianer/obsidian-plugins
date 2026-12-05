// The rules as data: what classes, subclasses, species, backgrounds and feats grant level by level,
// and which choices they ask with which options. Only what changes a number or a list on the sheet
// is a grant; everything else is a feature's text. Pure types.

import type { Ability, RuleSet } from './basics';

/** A text in English, with German once translated: the SRD's full text or a summary. */
export interface Text {
  en: string;
  de?: string;
}

/** The text in the language asked for; the English one when the German is missing or empty. */
export function local(text: Text, lang: 'en' | 'de'): string {
  return lang === 'de' && text.de !== undefined && text.de.trim() !== '' ? text.de : text.en;
}

/** The SRD the records without a `source` come from. */
export const SRD = 'srd-5.2.1';

/** The book a record comes from: its `source`, the SRD when it names none. */
export const sourceOf = (record: { source?: string }): string => record.source ?? SRD;

/**
 * A number that may depend on the character: fixed, an ability's modifier, the proficiency bonus,
 * or by class level (index 0 = level 1; 20 entries).
 */
export type Amount = number | { ability: Ability } | { proficiency: true } | { byLevel: number[] };

export type Recharge = 'short' | 'long';

export type Grant =
  | {
      kind: 'proficiency';
      what: 'save' | 'skill' | 'armor' | 'weapon' | 'tool' | 'language';
      ids: string[];
    }
  | { kind: 'expertise'; ids: string[] }
  /** An increase; the score never goes past `max` (20 when not given). */
  | { kind: 'ability'; ability: Ability; value: number; max?: number }
  /** Walking speed added; `when` limits it (Fast Movement, Unarmored Movement). */
  | { kind: 'speed'; value: Amount; when?: 'no-armor' | 'no-heavy-armor' }
  /**
   * A flat bonus to AC; `armored` only while wearing armour (Defense), `unarmored` only without
   * armour and shield (Bracers of Defense).
   */
  | { kind: 'ac-bonus'; value: number; when?: 'armored' | 'unarmored' }
  /** The score becomes `value` when it is lower (Gauntlets of Ogre Power). */
  | { kind: 'ability-set'; ability: Ability; value: number }
  /** A bonus to every saving throw (Ring of Protection). */
  | { kind: 'save-bonus'; value: number }
  /** A bonus to the spell attack bonus and the spell save DC (Robe of the Archmagi). */
  | { kind: 'spell-bonus'; attack: number; dc: number }
  /** The most magic items the character can be attuned to (Use Magic Device). */
  | { kind: 'attunement'; max: number }
  /** A bonus to attack rolls with ranged or melee weapons (Archery). */
  | { kind: 'attack-bonus'; value: number; ranged: boolean }
  /**
   * A bonus to the damage of attacks with weapons that have `property` and are ranged (or melee)
   * as `ranged` says; a part left out matches every weapon.
   */
  | { kind: 'damage-bonus'; value: Amount; weapon: { property?: string; ranged?: boolean } }
  /** Medium armour adds Dexterity up to `value` instead of its own cap. */
  | { kind: 'armor-dex-max'; value: number }
  /**
   * Spells always prepared, outside the prepared number: from the owner's level `level` on (the
   * class level for class and subclass features, the character level otherwise). Cast with
   * `ability`, else the record's `spell-ability`, else the owning class's spellcasting ability.
   */
  | { kind: 'spells'; at: { level: number; ids: string[] }[]; ability?: Ability }
  /** The ability the `spells` grants of the same record are cast with, when they name none. */
  | { kind: 'spell-ability'; ability: Ability }
  | { kind: 'resistance'; ids: string[] }
  /** A number or die the class table scales by level: Sneak Attack, Martial Arts, Rage Damage. */
  | { kind: 'scale'; id: string; name: Text; values: (number | string)[] }
  | { kind: 'sense'; id: string; range: number }
  | { kind: 'initiative'; add: Amount }
  /** Hit points per character level (Dwarven Toughness). */
  | { kind: 'hp'; perLevel: number }
  /** An armour class formula without armour: base + modifiers, with a shield or not. */
  | { kind: 'ac'; id: string; base: number; add: Ability[]; shield: boolean }
  | {
      kind: 'resource';
      id: string;
      name: Text;
      uses: Amount;
      /** The fewest uses, whatever the ability ("minimum of once"). */
      min?: number;
      die?: string | { byLevel: string[] };
      recharge: Recharge | { byLevel: Recharge[] };
      /** Uses regained on a Short Rest, when the resource recharges on a Long Rest (Rage: 1). */
      shortRegain?: number;
    }
  /** Half the proficiency bonus (rounded down) on ability checks without proficiency. */
  | { kind: 'half-proficiency'; to: 'checks' }
  | {
      kind: 'spellcasting';
      ability: Ability;
      progression: 'full' | 'half' | 'third' | 'pact';
      prepared: Amount;
      cantrips: Amount;
      /** The spell list: a class id. */
      list: string;
    };

/** Where a choice's options come from. */
export type OptionSource =
  /** Skills: any, these, or (for expertise) the ones the character is proficient in. */
  | { skills: 'any' | 'proficient' | string[] }
  /** Any skill or any tool (a `skill-or-tool` choice). */
  | { skillsOrTools: 'any' }
  /** One ability per point; `count` is the number of points; `each` is the most points one ability may take. */
  | { abilities: Ability[]; max?: number; each?: number }
  | { feats: FeatCategory }
  | { subclasses: string }
  /**
   * Spells of a class list, of several, or of every one (the string `any`): their cantrips, their
   * leveled spells, or spells of exactly one level; of the schools in `school` only, when given.
   */
  | { spells: string | string[]; level: 'cantrip' | 'leveled' | number; school?: string[] }
  /**
   * The spells in a spellbook: the key (`<feature id>/<choice id>`) of a `spellbook` choice of the
   * same class. Only what the book holds as of the entry may be chosen.
   */
  | { book: string }
  /**
   * Plain ids: tools, languages, armour or weapon kinds. A tool category id stands for every tool of
   * it; an empty list for a language choice means any standard language.
   */
  | { list: string[] }
  /** Options with their own grants: a fighting style, an invocation, a draconic ancestry. */
  | { options: Feature[] };

export interface Choice {
  id: string;
  name: Text;
  count: Amount;
  /** What a chosen value becomes. */
  gives:
    | 'skill'
    | 'expertise'
    | 'tool'
    /** A skill or a tool, told apart by its id. */
    | 'skill-or-tool'
    | 'language'
    | 'ability'
    | 'feat'
    | 'subclass'
    | 'spell'
    | 'spellbook'
    | 'mastery'
    | 'option';
  from: OptionSource;
  /**
   * `level` when the class lets the character replace one value of this choice whenever it gains a
   * level in that class. Choices changed on a rest are not marked.
   */
  replace?: 'level';
  /**
   * After a Long Rest the character may change this choice: `any` the whole list, `one` a single
   * value.
   */
  rest?: 'any' | 'one';
}

export interface Feature {
  id: string;
  name: Text;
  /** The class level (or character level, for species) it comes at; 1 when it has none. */
  level: number;
  text: Text;
  /**
   * For an option of a choice (an invocation): what the character needs before it may take it, the
   * class level and the id of another option it must already hold.
   */
  requires?: { level?: number; option?: string };
  grants: Grant[];
  choices: Choice[];
  /** Its effect changes a number the grants do not cover: the sheet says it is not calculated. */
  partial?: boolean;
}

export type FeatCategory = 'origin' | 'general' | 'fighting-style' | 'epic-boon';

/** What an item of a starting option lets the player choose: a tool of a category, or a holy symbol's form. */
export type StartingChoose = ToolDef['category'] | 'holy-symbol';

/**
 * One option of a class's or background's starting equipment (A, B, …), as printed: its items (a
 * fixed armour, weapon, tool or item id, or one the player chooses) and its gold.
 */
export interface StartingOption {
  items: { item?: string; choose?: StartingChoose | StartingChoose[]; quantity: number }[];
  gp: number;
}

export interface ClassDef {
  id: string;
  rules: RuleSet;
  name: Text;
  hitDie: number;
  primary: Ability[];
  saves: Ability[];
  /** Every feature, levels 1–20, including the first level's proficiencies and choices. */
  features: Feature[];
  subclassLevel: number;
  /** What a later class level grants instead of the core proficiencies, and asks for. */
  multiclass: {
    requires: Partial<Record<Ability, number>>;
    /** One listed ability reaching its number is enough (the fighter: Strength or Dexterity). */
    anyOf?: boolean;
    grants: Grant[];
    choices?: Choice[];
  };
  /** Its starting equipment options (2024). */
  equipment?: StartingOption[];
}

export interface SubclassDef {
  id: string;
  class: string;
  rules: RuleSet;
  name: Text;
  /** The book: `srd-5.2.1`, `phb24`, … */
  source: string;
  /** A book record's own-words summary; absent for SRD records. */
  summary?: Text;
  features: Feature[];
}

export interface SpeciesDef {
  id: string;
  rules: RuleSet;
  name: Text;
  size: string[];
  speed: number;
  /** The book; absent for the SRD (`sourceOf`). */
  source?: string;
  /** A book record's own-words summary; absent for SRD records. */
  summary?: Text;
  features: Feature[];
}

export interface BackgroundDef {
  id: string;
  rules: RuleSet;
  name: Text;
  /** The abilities its increase may go to (2024). */
  abilities: Ability[];
  /** Its origin feat (2024), or '' . */
  feat: string;
  /** The book; absent for the SRD (`sourceOf`). */
  source?: string;
  /** A book record's own-words summary; absent for SRD records. */
  summary?: Text;
  features: Feature[];
  /** Its starting equipment options (2024). */
  equipment?: StartingOption[];
}

export interface FeatDef {
  id: string;
  rules: RuleSet;
  name: Text;
  category: FeatCategory;
  repeatable: boolean;
  /**
   * Its prerequisites: a character level, ability scores, training in an armour category, any
   * spellcasting or Pact Magic feature.
   */
  requires?: {
    level?: number;
    ability?: Partial<Record<Ability, number>>;
    armor?: ArmorDef['category'];
    spellcasting?: true;
  };
  /** The book; absent for the SRD (`sourceOf`). */
  source?: string;
  /** A book record's own-words summary; absent for SRD records. */
  summary?: Text;
  features: Feature[];
}

export interface ArmorDef {
  id: string;
  name: Text;
  category: 'light' | 'medium' | 'heavy' | 'shield';
  ac: number;
  /** The most Dexterity adds: null for no limit, 0 for none. */
  dexMax: number | null;
  strength?: number;
  stealth: boolean;
  /** Pounds; absent where the SRD prints "—". */
  weight?: number;
  cost?: Cost;
}

export interface WeaponDef {
  id: string;
  name: Text;
  category: 'simple' | 'martial';
  ranged: boolean;
  damage: string;
  type: string;
  properties: string[];
  mastery?: string;
  range?: [number, number];
  weight?: number;
  cost?: Cost;
}

export interface SkillDef {
  id: string;
  ability: Ability;
  name: Text;
}

export interface ToolDef {
  id: string;
  name: Text;
  category: 'artisans-tools' | 'musical-instrument' | 'gaming-set' | 'other';
  weight?: number;
  cost?: Cost;
}

export type Coin = 'cp' | 'sp' | 'ep' | 'gp' | 'pp';

/** A price; `amount` may be a fraction of the coin for one piece of ammunition bought in bundles. */
export interface Cost {
  amount: number;
  coin: Coin;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact';

/** What makes an item magic: rarity, attunement, the armour or weapon it is made of, its effects. */
export interface MagicDef {
  rarity: Rarity;
  attunement: boolean;
  /** Who may attune to it ("by a Wizard"). */
  attuneBy?: Text;
  /** The armour or weapon it is made of: ids or categories; without `of`, only a single id is used. */
  base?: { kind: 'armor' | 'weapon'; ids: string[] };
  /** The bonus to AC (armour) or to attack and damage rolls (weapon). */
  plus?: number;
  grants: Grant[];
  /** Its effect changes a number only partly: the rest is its text. */
  partial?: boolean;
}

/**
 * Adventuring gear, ammunition, a spellcasting focus, a pack or a magic item; armour, weapons and
 * tools keep their own records. Weight in pounds, absent where the SRD prints "—".
 */
export interface ItemDef {
  id: string;
  name: Text;
  category:
    | 'gear'
    | 'ammunition'
    | 'focus'
    | 'pack'
    | 'armor'
    | 'potion'
    | 'ring'
    | 'rod'
    | 'scroll'
    | 'staff'
    | 'wand'
    | 'weapon'
    | 'wondrous';
  weight?: number;
  cost?: Cost;
  /** The weapon it also is, attacking as that weapon while equipped (a staff focus: `quarterstaff`). */
  weapon?: string;
  /** What a pack holds: armour, weapon, tool or item ids. */
  contents?: { item: string; quantity: number }[];
  text?: Text;
  magic?: MagicDef;
}

export interface LanguageDef {
  id: string;
  name: Text;
  /** Not in the Standard Languages table: secret or from another plane. */
  rare: boolean;
}

/** One rule set's (or one book's) records. */
export interface RulesData {
  classes: ClassDef[];
  subclasses: SubclassDef[];
  species: SpeciesDef[];
  backgrounds: BackgroundDef[];
  feats: FeatDef[];
  armor: ArmorDef[];
  weapons: WeaponDef[];
  skills: SkillDef[];
  tools: ToolDef[];
  languages: LanguageDef[];
  items: ItemDef[];
  /** What every new character gets, whatever the class, species or background (2024). */
  creation: Feature[];
}

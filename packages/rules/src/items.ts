// The inventory: item names, which items count (equipped, attuned within the limit, a usable
// base), the armour, shield and weapons they make, their grants, weight and coins. Pure.

import { ABILITIES } from './basics';
import type { Bonus, Character, InventoryEntry, SheetItem } from './character';
import type { Placed } from './collect';
import type { Rules } from './data';
import { pushNew } from './lists';
import type { ArmorDef, Coin, Grant, ItemDef, Text, ToolDef, WeaponDef } from './model';

/** What a manual bonus may go to; any other target is reported as `bonus <to>`. */
export const BONUS_TARGETS: readonly string[] = [
  'ac',
  'initiative',
  'hp',
  'speed',
  'attack',
  'damage',
  'saves',
  ...ABILITIES.map((a) => `${a}-save`),
  ...ABILITIES,
  'spell-attack',
  'spell-dc',
];

/** The generic magic items named after their base: `weapon-plus-1` of a longsword is `Longsword +1`. */
const GENERIC = /^(?:armor|shield|weapon|ammunition)-plus-(\d)$/;

type Base = ArmorDef | WeaponDef | ItemDef;

/**
 * The armour, weapon or ammunition a magic item is made of: its `of`, or the only one its record
 * allows. Undefined when it has none (a ring); null when it needs one and `of` is missing or does
 * not fit (`weapon-plus-1` of plate).
 */
function baseOf(
  entry: InventoryEntry,
  def: ItemDef,
  rules: Rules,
): { armor: ArmorDef } | { weapon: WeaponDef } | { ammunition: ItemDef } | null | undefined {
  const base = def.magic?.base;
  if (base === undefined) {
    if (entry.of === undefined) return undefined;
    const ammunition = def.id.startsWith('ammunition-') ? rules.item(entry.of) : undefined;
    return ammunition?.category === 'ammunition' ? { ammunition } : null;
  }
  const id = entry.of ?? (base.ids.length === 1 ? base.ids[0] : undefined);
  if (id === undefined) return null;
  if (base.kind === 'armor') {
    const armor = rules.armor(id);
    return armor !== undefined && (base.ids.includes(armor.id) || base.ids.includes(armor.category))
      ? { armor }
      : null;
  }
  const weapon = rules.weapon(id);
  return weapon !== undefined &&
    (base.ids.includes('any') || base.ids.includes(weapon.id) || base.ids.includes(weapon.category))
    ? { weapon }
    : null;
}

const baseDef = (base: ReturnType<typeof baseOf>): Base | undefined =>
  base == null
    ? undefined
    : 'armor' in base
      ? base.armor
      : 'weapon' in base
        ? base.weapon
        : base.ammunition;

/** The armour, weapon, tool or item record of an id. */
export const recordOf = (id: string, rules: Rules) =>
  rules.item(id) ?? rules.armor(id) ?? rules.weapon(id) ?? rules.tool(id);

/**
 * Whether an entry is worn or wielded (has Equip): armour, a weapon, an item that is also a weapon
 * (a staff focus), a magic item or an own item. Gear is only carried.
 */
export function equippable(entry: InventoryEntry, rules: Rules): boolean {
  const id = entry.item;
  if (id === undefined) return true;
  const item = rules.item(id);
  return (
    rules.armor(id) !== undefined ||
    rules.weapon(id) !== undefined ||
    item?.weapon !== undefined ||
    item?.magic !== undefined
  );
}

/**
 * An entry's name: an own item's name; `Longsword +1` for a generic `+N` with its base; `Flame
 * Tongue (Longsword)` for a named item with its base; else the record's name, or the raw id.
 */
export function itemName(entry: InventoryEntry, rules: Rules): Text {
  if (entry.item === undefined) return { en: entry.name ?? '' };
  const def = rules.item(entry.item);
  const base =
    def === undefined || entry.of === undefined ? undefined : baseDef(baseOf(entry, def, rules));
  if (def === undefined || base === undefined) {
    return recordOf(entry.item, rules)?.name ?? { en: entry.item };
  }
  const plus = GENERIC.exec(def.id)?.[1];
  const join = (item: string, of: string) =>
    plus === undefined ? `${item} (${of})` : `${of} +${plus}`;
  const name: Text = { en: join(def.name.en, base.name.en) };
  if (def.name.de !== undefined && base.name.de !== undefined) {
    name.de = join(def.name.de, base.name.de);
  }
  return name;
}

/**
 * What Dexterity adds to an armour: all to light, at most its limit to medium (or the highest
 * `armor-dex-max` grant, when above it), nothing to heavy (not even a penalty).
 */
export function dexPart(
  armor: ArmorDef,
  dex: number,
  grants: readonly { grant: Grant }[] = [],
): number {
  if (armor.category === 'heavy') return 0;
  if (armor.dexMax === null) return dex;
  const max = grants.reduce(
    (n, { grant }) =>
      grant.kind === 'armor-dex-max' && armor.category === 'medium' ? Math.max(n, grant.value) : n,
    armor.dexMax,
  );
  return Math.min(dex, max);
}

/** The most magic items the character can attune to: 3, or the highest `attunement` grant. */
export function attunementLimit(grants: readonly { grant: Grant }[]): number {
  return grants.reduce(
    (n, { grant }) => (grant.kind === 'attunement' ? Math.max(n, grant.max) : n),
    3,
  );
}

/**
 * Whether an entry takes an attunement slot while attuned: a magic item that requires attunement,
 * or an own item (marked attuned by the player, so meant to need it). Any other item never does,
 * even with `attuned: true`.
 */
export function needsAttunement(entry: InventoryEntry, rules: Rules): boolean {
  if (entry.item === undefined) return true;
  return rules.item(entry.item)?.magic?.attunement === true;
}

/**
 * Which entries are attuned within the limit: the first `max` distinct keys (`item`, or
 * `own:<name>`) in note order, one copy each, of the entries that need attunement and are marked
 * attuned. With the keys counted and the codes `attunement` and `attunement <key>`.
 */
function attunements(
  inventory: readonly InventoryEntry[],
  rules: Rules,
  max: number,
): { bound: boolean[]; keys: string[]; problems: string[] } {
  const keys: string[] = [];
  const problems: string[] = [];
  const bound = inventory.map((entry) => {
    if (entry.attuned !== true || !needsAttunement(entry, rules)) return false;
    const key = entry.item ?? `own:${entry.name ?? ''}`;
    if (keys.includes(key)) {
      pushNew(problems, `attunement ${key}`);
      return false;
    }
    keys.push(key);
    if (keys.length <= max) return true;
    pushNew(problems, 'attunement');
    return false;
  });
  return { bound, keys, problems };
}

/** Whether an own item's bonuses count: equipped and, when attuned, within the limit. */
const ownCounts = (entry: InventoryEntry, bound: boolean) =>
  entry.item === undefined && entry.equipped === true && (entry.attuned !== true || bound);

export interface InventoryEffects {
  /** The body armour counted for AC: the best total of the equipped ones. */
  body: { def: ArmorDef; plus: number; label: string } | null;
  /** The shield counted for AC: the best of the equipped ones. */
  shield: { plus: number; label: string } | null;
  /** One per equipped weapon, magic or not. */
  weapons: { def: WeaponDef; plus: number; label: string; name: Text }[];
  /** The grants of the magic items that count, each placed as a feature with the item's id. */
  grants: { grant: Grant; p: Placed }[];
  /**
   * `item <id>: of`, `attunement`, `attunement <id>`, and `item <id>: extra <field>` for a `name`,
   * `bonuses` or (on a non-magic id) `of` that only an own or a magic item uses.
   */
  problems: string[];
  attunement: { used: number; max: number };
  items: SheetItem[];
}

/** Kept in the note, but only an own item has a name and bonuses, only a magic item a base. */
function entryProblems(
  entry: InventoryEntry,
  magic: ItemDef['magic'],
  report: (code: string) => void,
): void {
  if (entry.item === undefined) return;
  if (entry.name !== undefined) report(`item ${entry.item}: extra name`);
  if (entry.bonuses !== undefined) report(`item ${entry.item}: extra bonuses`);
  if (entry.of !== undefined && magic === undefined) report(`item ${entry.item}: extra of`);
}

/** The armour and the weapon an entry is: by a plain id, by a magic item's usable base, or both. */
function gearOf(
  entry: InventoryEntry,
  def: ItemDef | undefined,
  base: ReturnType<typeof baseOf>,
  rules: Rules,
): { armor: ArmorDef | undefined; weapon: WeaponDef | undefined } {
  // A plain armour or weapon id, or a magic item's usable base.
  const plain = def === undefined ? entry.item : undefined;
  const armor =
    plain !== undefined
      ? rules.armor(plain)
      : base != null && 'armor' in base
        ? base.armor
        : undefined;
  // A plain weapon id, a magic weapon's usable base, or the weapon an item also is (a staff).
  const also = def?.weapon === undefined ? undefined : rules.weapon(def.weapon);
  const weapon =
    plain !== undefined
      ? rules.weapon(plain)
      : base != null && 'weapon' in base
        ? base.weapon
        : also;
  return { armor, weapon };
}

/** One inventory entry as `inventoryEffects` reads it; `bound` whether it is attuned within the limit. */
function rowOf(
  entry: InventoryEntry,
  bound: boolean,
  rules: Rules,
  report: (code: string) => void,
) {
  const def = entry.item === undefined ? undefined : rules.item(entry.item);
  const magic = def?.magic;
  const needs = needsAttunement(entry, rules);
  entryProblems(entry, magic, report);
  const base = def === undefined ? undefined : baseOf(entry, def, rules);
  if (def?.magic !== undefined && base === null) report(`item ${def.id}: of`);
  const { armor, weapon } = gearOf(entry, def, base, rules);
  const equipped = entry.equipped === true;
  // Its magic counts: equipped, attuned when it must be, made of something usable.
  const active = magic !== undefined && equipped && base !== null && (!needs || bound);
  const plus = active ? (magic.plus ?? 0) : 0;
  const ownAc = active
    ? magic.grants.reduce(
        (n, g) => (g.kind === 'ac-bonus' && g.when !== 'unarmored' ? n + g.value : n),
        0,
      )
    : 0;
  return { entry, def, magic, needs, bound, armor, weapon, equipped, active, plus, ownAc };
}

type Row = ReturnType<typeof rowOf>;

/**
 * What the inventory puts on the sheet. A magic item counts while equipped and, when it requires
 * attunement, attuned within the limit (the first distinct ids in note order, one copy each; an
 * own item attuned takes a slot too, as `own:<name>`);
 * armour and weapons count as their base whenever equipped, attuned or not. A magic armour's or
 * shield's grants count only while it is the one counted for AC: the body armour with the best
 * total, `dex` (the Dexterity modifier) included.
 */
export function inventoryEffects(
  character: Pick<Character, 'inventory'>,
  rules: Rules,
  grants: readonly { grant: Grant }[],
  dex = 0,
): InventoryEffects {
  const max = attunementLimit(grants);
  const attuned = attunements(character.inventory, rules, max);
  const problems: string[] = [];
  const report = (code: string) => pushNew(problems, code);
  const rows = character.inventory.map((entry, index) =>
    rowOf(entry, attuned.bound[index] === true, rules, report),
  );

  const best = (shield: boolean) =>
    rows.reduce<{ row: Row; total: number } | null>((top, row) => {
      if (!row.equipped || row.armor === undefined) return top;
      if ((row.armor.category === 'shield') !== shield) return top;
      const total =
        (shield ? 2 : row.armor.ac + dexPart(row.armor, dex, grants)) + row.plus + row.ownAc;
      return top === null || total > top.total ? { row, total } : top;
    }, null)?.row;
  const body = best(false);
  const shield = best(true);
  const label = (row: Row) => row.entry.item ?? '';

  const itemGrants: { grant: Grant; p: Placed }[] = [];
  for (const row of rows) {
    const { def, magic } = row;
    if (!row.active || def === undefined || magic === undefined) continue;
    if (row.armor !== undefined && row !== body && row !== shield) continue;
    const feature = {
      id: def.id,
      name: def.name,
      level: 1,
      text: def.text ?? def.name,
      grants: magic.grants,
      choices: [],
    };
    const p: Placed = { feature, from: 'item', choices: {}, at: null, owner: null };
    for (const grant of feature.grants) itemGrants.push({ grant, p });
  }

  const items = rows.map((row, index): SheetItem => {
    const { entry } = row;
    // A magic armour or weapon whose magic does not count (not attuned) is not counted, though
    // its base is.
    const magicCounts = row.magic === undefined || row.active;
    const counted =
      entry.item === undefined
        ? ownCounts(entry, row.bound) && (entry.bonuses?.length ?? 0) > 0
        : row.armor !== undefined
          ? (row === body || row === shield) && magicCounts
          : row.weapon !== undefined
            ? row.equipped && magicCounts
            : row.active && (row.magic?.grants.length ?? 0) > 0;
    return {
      index,
      name: itemName(entry, rules),
      quantity: entry.quantity ?? 1,
      equipped: row.equipped,
      attuned: entry.attuned === true,
      needsAttunement: row.needs,
      counted,
      partial: row.magic?.partial === true,
      def: entry.item === undefined ? null : (recordOf(entry.item, rules) ?? null),
    };
  });

  return {
    body:
      body?.armor === undefined ? null : { def: body.armor, plus: body.plus, label: label(body) },
    shield: shield === undefined ? null : { plus: shield.plus, label: label(shield) },
    weapons: rows.flatMap((row) =>
      row.equipped && row.weapon !== undefined
        ? [
            {
              def: row.weapon,
              plus: row.plus,
              label: label(row),
              // An item that is also a weapon attacks under the weapon's name.
              name: row.def?.weapon === undefined ? itemName(row.entry, rules) : row.weapon.name,
            },
          ]
        : [],
    ),
    grants: itemGrants,
    problems: [...problems, ...attuned.problems],
    attunement: { used: attuned.keys.length, max },
    items,
  };
}

/**
 * The character's manual bonuses and those of its own items that count: equipped and, when
 * attuned, within the attunement limit of `grants` (an own item over the limit adds nothing).
 */
export function activeBonuses(
  character: Character,
  rules: Rules,
  grants: readonly { grant: Grant }[],
): Bonus[] {
  const { bound } = attunements(character.inventory, rules, attunementLimit(grants));
  return [
    ...character.bonuses,
    ...character.inventory.flatMap((entry, i) =>
      ownCounts(entry, bound[i] === true) ? (entry.bonuses ?? []) : [],
    ),
  ];
}

/** The coins, from copper to platinum. */
export const COINS: readonly Coin[] = ['cp', 'sp', 'ep', 'gp', 'pp'];

/** Copper pieces per coin. */
const IN_CP: Record<Coin, number> = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };

/** What the coins are worth, in gold pieces. */
export function coinValue(coins: Partial<Record<Coin, number>>): number {
  const cp = COINS.reduce((n, c) => n + (coins[c] ?? 0) * IN_CP[c], 0);
  return cp / 100;
}

/**
 * The weight carried, in pounds: each entry's weight (a magic item's base when it has none) times
 * its quantity, and the coins at 50 to the pound; against the carrying capacity, Strength × 15.
 */
export function carried(
  character: Pick<Character, 'inventory'>,
  rules: Rules,
  coins: Partial<Record<Coin, number>>,
  strength: number,
): { weight: number; capacity: number } {
  let weight = 0;
  for (const entry of character.inventory) {
    if (entry.item === undefined) continue;
    const def = rules.item(entry.item);
    const each =
      recordOf(entry.item, rules)?.weight ??
      (def === undefined ? undefined : baseDef(baseOf(entry, def, rules))?.weight);
    weight += (each ?? 0) * (entry.quantity ?? 1);
  }
  for (const c of COINS) weight += (coins[c] ?? 0) / 50;
  return { weight: Math.round(weight * 1000) / 1000, capacity: strength * 15 };
}

/** A catalogue entry's kind: the Add item dialog's filters. */
export type ItemKind = 'weapon' | 'armor' | 'gear' | 'tool' | 'magic';

export interface CatalogueEntry {
  id: string;
  name: Text;
  kind: ItemKind;
  def: ItemDef | ArmorDef | WeaponDef | ToolDef;
  /** What a magic item with a `base` may be made of, as `baseOf` accepts it, in data order. */
  bases?: { id: string; name: Text }[];
}

/** The armour or weapons a magic item's `base` allows. */
function basesOf(def: ItemDef, rules: Rules): { id: string; name: Text }[] | undefined {
  const base = def.magic?.base;
  if (base === undefined) return undefined;
  const { ids } = base;
  const list: (ArmorDef | WeaponDef)[] =
    base.kind === 'armor'
      ? rules.data.armor.filter((a) => ids.includes(a.id) || ids.includes(a.category))
      : rules.data.weapons.filter(
          (w) => ids.includes('any') || ids.includes(w.id) || ids.includes(w.category),
        );
  return list.map((d) => ({ id: d.id, name: d.name }));
}

/** Every armour, weapon, tool and item once (the first record of an id), sorted by English name. */
export function catalogue(rules: Rules): CatalogueEntry[] {
  const seen = new Set<string>();
  const out: CatalogueEntry[] = [];
  const add = (def: CatalogueEntry['def'], kind: ItemKind, bases?: CatalogueEntry['bases']) => {
    if (seen.has(def.id)) return;
    seen.add(def.id);
    out.push({ id: def.id, name: def.name, kind, def, ...(bases === undefined ? {} : { bases }) });
  };
  for (const def of rules.data.items) {
    add(def, def.magic === undefined ? 'gear' : 'magic', basesOf(def, rules));
  }
  for (const def of rules.data.armor) add(def, 'armor');
  for (const def of rules.data.weapons) add(def, 'weapon');
  for (const def of rules.data.tools) add(def, 'tool');
  return out.sort((a, b) => a.name.en.localeCompare(b.name.en, 'en'));
}

/** Lower case, without accents and apostrophes: `Explorer’s` is `explorers`, `Rüstung` `rustung`. */
const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '').toLowerCase();

/** The query's words, folded. */
const queryWords = (query: string) =>
  fold(query)
    .split(/\s+/)
    .filter((w) => w !== '');

/** A name in English and German, folded, to search in. */
const folded = (t: Text) => fold(`${t.en} ${t.de ?? ''}`);

/**
 * The base a query asks for: the first (in data order) whose name holds every query word the
 * item's own name does not (`longsword +1` of Weapon, +1 is `longsword`); undefined when the item's
 * own name holds them all, or no base does.
 */
export function matchingBase(entry: CatalogueEntry, query: string): string | undefined {
  const own = folded(entry.name);
  const rest = queryWords(query).filter((w) => !own.includes(w));
  if (rest.length === 0) return undefined;
  return entry.bases?.find((b) => {
    const name = folded(b.name);
    return rest.every((w) => name.includes(w));
  })?.id;
}

/**
 * The entries of `kind` whose English or German name holds every word of the query, then the magic
 * items that match with their base's name (`longsword +1`); in German each part sorted by the
 * German name.
 */
export function searchCatalogue(
  list: readonly CatalogueEntry[],
  query: string,
  kind: ItemKind | 'all',
  lang: 'en' | 'de',
): CatalogueEntry[] {
  const words = queryWords(query);
  const holds = (text: string) => words.every((w) => text.includes(w));
  const named: CatalogueEntry[] = [];
  const byBase: CatalogueEntry[] = [];
  for (const e of list) {
    if (kind !== 'all' && e.kind !== kind) continue;
    const own = folded(e.name);
    if (holds(own)) named.push(e);
    else if ((e.bases ?? []).some((b) => holds(`${own} ${folded(b.name)}`))) byBase.push(e);
  }
  if (lang === 'en') return [...named, ...byBase];
  const de = (a: CatalogueEntry, b: CatalogueEntry) =>
    (a.name.de ?? a.name.en).localeCompare(b.name.de ?? b.name.en, 'de');
  return [...named.sort(de), ...byBase.sort(de)];
}

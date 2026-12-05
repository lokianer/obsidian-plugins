// A character's belongings in its note: `inventory`, `coins` and `bonuses`, read leniently from the
// frontmatter and written back list by list (only what changed; an entry that did not change keeps
// what it was written as). Pure; every writer calls `inventoryChange` inside `processFrontMatter`
// with one of the operations below, so two quick clicks compose.

import {
  type Bonus,
  type Coin,
  COINS,
  type InventoryEntry,
  needsAttunement,
  type Rules,
} from '@obsidian-plugins/rules';

import { count, flag, isRecord, numeric, same } from './lenient';

export interface Belongings {
  items: InventoryEntry[];
  coins: Partial<Record<Coin, number>>;
  bonuses: Bonus[];
}

/** An inventory entry as the sheet saw it: its position, checked by its key. */
export interface EntryRef {
  index: number;
  key: string;
}

/** The typed fields of an entry, in the order a new entry is written. */
const FIELDS = [
  'item',
  'name',
  'of',
  'quantity',
  'equipped',
  'attuned',
  'text',
  'bonuses',
] as const;
type Field = (typeof FIELDS)[number];

/** An entry's key: its item id, or `own:<name>` for an own item. */
export const entryKey = (e: InventoryEntry): string => e.item ?? `own:${e.name ?? ''}`;

/** A non-empty string, trimmed; undefined otherwise. */
const id = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;

const present = (v: unknown) => v !== undefined && v !== null;

function readBonus(v: unknown): Bonus | undefined {
  if (!isRecord(v)) return undefined;
  const to = id(v.to);
  const value = numeric(v.value);
  if (to === undefined || value === undefined) return undefined;
  return { to, value, why: typeof v.why === 'string' ? v.why : '' };
}

/** An entry without its defaults: quantity 1, not equipped, not attuned, no text, no bonuses. */
function tidy(e: InventoryEntry): InventoryEntry {
  const out: InventoryEntry = {};
  if (e.item !== undefined) out.item = e.item;
  if (e.name !== undefined) out.name = e.name;
  if (e.of !== undefined) out.of = e.of;
  if (e.quantity !== undefined && e.quantity !== 1) out.quantity = e.quantity;
  if (e.equipped === true) out.equipped = true;
  if (e.attuned === true) out.attuned = true;
  if (e.text !== undefined && e.text !== '') out.text = e.text;
  if (e.bonuses !== undefined && e.bonuses.length > 0) out.bonuses = e.bonuses;
  return out;
}

/**
 * One entry: a string is `{ item }`; a map needs an `item` or a `name`. `odd` lists the fields
 * that are there but cannot be read (a quantity `many`); the entry reads without them.
 */
function readEntry(v: unknown): { entry: InventoryEntry; odd: Field[] } | undefined {
  if (typeof v === 'string') {
    const item = id(v);
    return item === undefined ? undefined : { entry: { item }, odd: [] };
  }
  if (!isRecord(v) || (id(v.item) === undefined && id(v.name) === undefined)) return undefined;
  const n = count(v.quantity);
  const quantity = n !== undefined && n >= 1 ? n : undefined;
  const text = typeof v.text === 'string' ? v.text : undefined;
  const list = Array.isArray(v.bonuses) ? v.bonuses : [];
  const bonuses = list.flatMap((b) => readBonus(b) ?? []);
  const read: Record<Field, boolean> = {
    item: id(v.item) !== undefined,
    name: id(v.name) !== undefined,
    of: id(v.of) !== undefined,
    quantity: quantity !== undefined,
    equipped: flag(v.equipped) !== undefined,
    attuned: flag(v.attuned) !== undefined,
    text: text !== undefined,
    bonuses: Array.isArray(v.bonuses) && bonuses.length === list.length,
  };
  const entry = tidy({
    item: id(v.item),
    name: id(v.name),
    of: id(v.of),
    quantity,
    equipped: flag(v.equipped) === true,
    attuned: flag(v.attuned) === true,
    text,
    bonuses,
  });
  return { entry, odd: FIELDS.filter((f) => present(v[f]) && !read[f]) };
}

/** A list in the note: its readable values, the raw value each was read from, and the rest. */
interface Listed<T> {
  values: T[];
  raws: unknown[];
  unread: unknown[];
  /** The note holds something that is not a list. */
  bad: boolean;
}

function readList<T>(
  v: unknown,
  key: string,
  read: (x: unknown) => { value: T; ok: boolean } | undefined,
  report: (problem: string) => void,
): Listed<T> {
  const out: Listed<T> = { values: [], raws: [], unread: [], bad: false };
  if (!present(v)) return out;
  if (!Array.isArray(v)) {
    report(key);
    return { ...out, bad: true };
  }
  v.forEach((x, i) => {
    const got = read(x);
    if (got === undefined || !got.ok) report(`${key} ${i + 1}`);
    if (got === undefined) out.unread.push(x);
    else {
      out.values.push(got.value);
      out.raws.push(x);
    }
  });
  return out;
}

/** The note's belongings, with what the writer needs to keep what it cannot read. */
function parse(fm: Record<string, unknown> | undefined) {
  const note = fm ?? {};
  const problems: string[] = [];
  const report = (p: string) => {
    if (!problems.includes(p)) problems.push(p);
  };
  const odd: Field[][] = [];
  const inventory = readList(
    note.inventory,
    'inventory',
    (x) => {
      const got = readEntry(x);
      if (got === undefined) return undefined;
      odd.push(got.odd);
      return { value: got.entry, ok: got.odd.length === 0 };
    },
    report,
  );

  const coins: Belongings['coins'] = {};
  const coinsBad = present(note.coins) && !isRecord(note.coins);
  if (coinsBad) report('coins');
  for (const [key, value] of Object.entries(isRecord(note.coins) ? note.coins : {})) {
    if (!present(value)) continue;
    const n = count(value);
    if (!(COINS as readonly string[]).includes(key) || n === undefined) report(`coins.${key}`);
    else if (n > 0) coins[key as Coin] = n;
  }

  const bonuses = readList(
    note.bonuses,
    'bonuses',
    (x) => {
      const value = readBonus(x);
      return value === undefined ? undefined : { value, ok: true };
    },
    report,
  );

  return {
    state: { items: inventory.values, coins, bonuses: bonuses.values } satisfies Belongings,
    problems,
    inventory,
    odd,
    coinsBad,
    bonuses,
  };
}

/**
 * The belongings of a note. Numbers may be numeric strings; `equipped` and `attuned` may be `yes`
 * or `no` as text (kept as written until the entry changes). What cannot be read is left out and
 * reported: `inventory` (not a list), `inventory <n>` (the entry at position n, or a field of it),
 * `coins`, `coins.<key>`, `bonuses`, `bonuses <n>`.
 */
export function readInventory(fm: Record<string, unknown> | undefined): {
  state: Belongings;
  problems: string[];
} {
  const { state, problems } = parse(fm);
  return { state, problems };
}

/**
 * The note's list for `next`. An entry equal to one read keeps its raw value (the one at the same
 * position first); a changed entry is built on the raw value of a remaining read entry with the
 * same key, a new one from nothing; the unreadable entries follow.
 */
function writeList<T>(
  read: Listed<T>,
  next: readonly T[],
  key: (t: T) => string,
  build: (t: T, from: number | undefined) => unknown,
): unknown[] {
  const used = read.values.map(() => false);
  const match: (number | undefined)[] = next.map(() => undefined);
  const take = (j: number, fits: (k: number) => boolean) => {
    const k = read.values.findIndex((_, k) => !used[k] && fits(k));
    if (k < 0) return;
    used[k] = true;
    match[j] = k;
  };
  next.forEach((t, j) => {
    if (j < read.values.length && same(t, read.values[j])) take(j, (k) => k === j);
  });
  next.forEach((t, j) => {
    if (match[j] === undefined) take(j, (k) => same(t, read.values[k]));
  });
  const equal = match.map((k) => k !== undefined);
  next.forEach((t, j) => {
    if (match[j] === undefined) take(j, (k) => key(read.values[k]!) === key(t));
  });
  return [
    ...next.map((t, j) => (equal[j] ? read.raws[match[j]!] : build(t, match[j]))),
    ...read.unread,
  ];
}

/** The raw map to build on: a copy of the raw value when it is a map, else a new map. */
const base = (raw: unknown): Record<string, unknown> => (isRecord(raw) ? structuredClone(raw) : {});

const bonusRaw = (b: Bonus, raw?: unknown): Record<string, unknown> => {
  const out = base(raw);
  out.to = b.to;
  out.value = b.value;
  if (b.why !== '') out.why = b.why;
  else delete out.why;
  return out;
};

function setOrDelete(fm: Record<string, unknown>, key: string, list: unknown[]): void {
  if (list.length > 0) fm[key] = list;
  else delete fm[key];
}

/** The note's `coins` map with the denominations that differ set; all-zero coins leave the note. */
function writeCoins(
  fm: Record<string, unknown>,
  was: Belongings['coins'],
  coins: Belongings['coins'],
): void {
  const out = base(fm.coins);
  for (const c of COINS) {
    if ((was[c] ?? 0) === (coins[c] ?? 0)) continue;
    if (coins[c] === undefined) delete out[c];
    else out[c] = coins[c];
  }
  for (const c of COINS) if (count(out[c]) === 0) delete out[c];
  if (Object.keys(out).length > 0) fm.coins = out;
  else delete fm.coins;
}

/**
 * Writes the belongings into the note, only the lists and coins that changed. An unchanged entry
 * keeps its raw value; a changed one is its raw value with the typed fields replaced and defaults
 * removed (a field that could not be read stays while its value does not change); unreadable
 * entries stay, after the readable ones. An empty `inventory` or `bonuses` and all-zero `coins`
 * leave the note. Refuses (writes nothing) when `inventory` is not a list, or when `coins` or
 * `bonuses` would change but are not a map or a list. Returns whether anything changed.
 */
export function applyInventory(fm: Record<string, unknown>, next: Belongings): boolean {
  const read = parse(fm);
  if (read.inventory.bad) return false;
  const entries = next.items.map(tidy);
  const coins = Object.fromEntries(Object.entries(next.coins).filter(([, n]) => n !== 0));
  const items = !same(read.state.items, entries);
  const money = !same(read.state.coins, coins);
  const bonuses = !same(read.state.bonuses, next.bonuses);
  if ((money && read.coinsBad) || (bonuses && read.bonuses.bad)) return false;

  if (items) {
    const list = writeList(read.inventory, entries, entryKey, (clean, from) => {
      const out = base(from === undefined ? undefined : read.inventory.raws[from]);
      const was = from === undefined ? undefined : read.inventory.values[from];
      const odd = from === undefined ? [] : read.odd[from]!;
      for (const f of FIELDS) {
        if (odd.includes(f) && same(was?.[f], clean[f])) continue;
        const value = f === 'bonuses' ? clean.bonuses?.map((b) => bonusRaw(b)) : clean[f];
        if (value === undefined) delete out[f];
        else out[f] = value;
      }
      return out;
    });
    setOrDelete(fm, 'inventory', list);
  }

  if (money) writeCoins(fm, read.state.coins, coins);

  if (bonuses) {
    const list = writeList(
      read.bonuses,
      next.bonuses,
      (b) => b.to,
      (b, from) => bonusRaw(b, from === undefined ? undefined : read.bonuses.raws[from]),
    );
    setOrDelete(fm, 'bonuses', list);
  }
  return items || money || bonuses;
}

/** The one write every inventory change goes through, inside `processFrontMatter`. */
export function inventoryChange(
  fm: Record<string, unknown>,
  change: (b: Belongings) => Belongings,
): boolean {
  return applyInventory(fm, change(readInventory(fm).state));
}

type Change = (b: Belongings) => Belongings;

/** The entry a ref points at: one with its key, the nearest to its index (a later one on a tie). */
function find(b: Belongings, ref: EntryRef): number | undefined {
  let at: number | undefined;
  b.items.forEach((e, i) => {
    if (entryKey(e) !== ref.key) return;
    if (at === undefined || Math.abs(i - ref.index) <= Math.abs(at - ref.index)) at = i;
  });
  return at;
}

/** Changes the entry a ref points at; `b` itself when it is gone or does not change. */
const update =
  (ref: EntryRef, change: (e: InventoryEntry, b: Belongings, at: number) => InventoryEntry) =>
  (b: Belongings): Belongings => {
    const at = find(b, ref);
    if (at === undefined) return b;
    const was = b.items[at]!;
    const now = tidy(change(was, b, at));
    if (same(was, now)) return b;
    return { ...b, items: b.items.map((e, i) => (i === at ? now : e)) };
  };

const plain = (e: InventoryEntry) =>
  e.equipped !== true && e.attuned !== true && e.text === undefined && e.bonuses === undefined;

/**
 * Adds an entry; a plain one (neither equipped nor attuned, no text or bonuses) stacks onto a
 * plain entry with the same `item`, `of` and `name`.
 */
export const addEntry =
  (entry: InventoryEntry): Change =>
  (b) => {
    const add = tidy(entry);
    const at = plain(add)
      ? b.items.findIndex(
          (e) => plain(e) && e.item === add.item && e.of === add.of && e.name === add.name,
        )
      : -1;
    if (at < 0) return { ...b, items: [...b.items, add] };
    return update({ index: at, key: entryKey(add) }, (e) => ({
      ...e,
      quantity: (e.quantity ?? 1) + (add.quantity ?? 1),
    }))(b);
  };

/** Adds several entries in one operation (a pack's contents): all of them, or none when not written. */
export const addEntries =
  (entries: readonly InventoryEntry[]): Change =>
  (b) =>
    entries.reduce((state, entry) => addEntry(entry)(state), b);

/** Steps an entry's quantity by `delta`, to at least 1. */
export const stepQuantity = (ref: EntryRef, delta: number): Change =>
  update(ref, (e) => ({ ...e, quantity: Math.max(1, (e.quantity ?? 1) + delta) }));

export const setEquipped = (ref: EntryRef, on: boolean): Change =>
  update(ref, (e) => ({ ...e, equipped: on }));

/**
 * Attunes an entry, or ends it; refused when `max` distinct items take attunement slots already or
 * another copy of the item is attuned. Only entries that need attunement count (`needsAttunement`:
 * magic items that require it, own items), as on the sheet.
 */
export const setAttuned = (ref: EntryRef, on: boolean, max: number, rules: Rules): Change =>
  update(ref, (e, b, at) => {
    if (!on || e.attuned === true || !needsAttunement(e, rules)) return { ...e, attuned: on };
    const key = entryKey(e);
    const others = b.items
      .filter((x, i) => i !== at && x.attuned === true && needsAttunement(x, rules))
      .map(entryKey);
    return others.includes(key) || new Set(others).size >= max ? e : { ...e, attuned: true };
  });

export const removeEntry =
  (ref: EntryRef): Change =>
  (b) => {
    const at = find(b, ref);
    return at === undefined ? b : { ...b, items: b.items.filter((_, i) => i !== at) };
  };

/** Adds `delta` to the coins; refused when a coin would go below 0. */
export const stepCoins =
  (delta: Partial<Record<Coin, number>>): Change =>
  (b) => {
    const coins = { ...b.coins };
    for (const [c, d] of Object.entries(delta) as [Coin, number][]) {
      const n = (coins[c] ?? 0) + d;
      if (n < 0) return b;
      if (n === 0) delete coins[c];
      else coins[c] = n;
    }
    return same(coins, b.coins) ? b : { ...b, coins };
  };

export const addBonus =
  (bonus: Bonus): Change =>
  (b) => ({ ...b, bonuses: [...b.bonuses, bonus] });

/** A bonus as the sheet saw it: its position, checked by its `to`, `value` and `why`. */
export interface BonusRef {
  index: number;
  bonus: Bonus;
}

/** Removes the bonus a ref points at (the equal one nearest its index); `b` itself when none is. */
export const removeBonus =
  (ref: BonusRef): Change =>
  (b) => {
    let at: number | undefined;
    b.bonuses.forEach((x, i) => {
      if (!same(x, ref.bonus)) return;
      if (at === undefined || Math.abs(i - ref.index) < Math.abs(at - ref.index)) at = i;
    });
    return at === undefined ? b : { ...b, bonuses: b.bonuses.filter((_, i) => i !== at) };
  };

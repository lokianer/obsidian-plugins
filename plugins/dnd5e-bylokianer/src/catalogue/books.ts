// The books the catalogues draw on: their keys, rule sets and titles. Facts only. Pure.

export type Rules = '2014' | '2024';

/** Which rule set the GM plays by: which version a spell name in a stat block means. */
export type RulesSetting = 'both' | Rules;

export type BookKey =
  | 'phb14'
  | 'dmg14'
  | 'mm14'
  | 'eepc'
  | 'scag'
  | 'vgm'
  | 'xge'
  | 'mtf'
  | 'ggr'
  | 'ai'
  | 'egw'
  | 'tce'
  | 'ftd'
  | 'mpmm'
  | 'bgg'
  | 'bmt'
  | 'phb24'
  | 'mm25'
  | 'frhof'
  | 'fraif';

export interface Book {
  rules: Rules;
  en: string;
  de: string;
}

export const BOOKS: Readonly<Record<BookKey, Book>> = {
  phb14: { rules: '2014', en: "Player's Handbook (2014)", de: 'Spielerhandbuch (2014)' },
  dmg14: { rules: '2014', en: "Dungeon Master's Guide (2014)", de: 'Spielleiterhandbuch (2014)' },
  mm14: { rules: '2014', en: 'Monster Manual (2014)', de: 'Monsterhandbuch (2014)' },
  eepc: {
    rules: '2014',
    en: "Elemental Evil Player's Companion",
    de: 'Elemental Evil Player’s Companion',
  },
  scag: {
    rules: '2014',
    en: "Sword Coast Adventurer's Guide",
    de: 'Sword Coast Adventurer’s Guide',
  },
  vgm: {
    rules: '2014',
    en: "Volo's Guide to Monsters",
    de: 'Volos Almanach der Monster',
  },
  xge: { rules: '2014', en: "Xanathar's Guide to Everything", de: 'Xanathars Ratgeber für alles' },
  mtf: {
    rules: '2014',
    en: "Mordenkainen's Tome of Foes",
    de: 'Mordenkainens Foliant der Feinde',
  },
  ggr: {
    rules: '2014',
    en: "Guildmasters' Guide to Ravnica",
    de: 'Guildmasters’ Guide to Ravnica',
  },
  ai: {
    rules: '2014',
    en: 'Acquisitions Incorporated',
    de: 'Acquisitions Incorporated',
  },
  egw: {
    rules: '2014',
    en: "Explorer's Guide to Wildemount",
    de: 'Explorer’s Guide to Wildemount',
  },
  tce: { rules: '2014', en: "Tasha's Cauldron of Everything", de: 'Tashas Kessel für alles' },
  ftd: {
    rules: '2014',
    en: "Fizban's Treasury of Dragons",
    de: 'Fizbans Schatzkammer der Drachen',
  },
  mpmm: {
    rules: '2014',
    en: 'Mordenkainen Presents: Monsters of the Multiverse',
    de: 'Mordenkainen präsentiert: Monster des Multiversums',
  },
  bgg: {
    rules: '2014',
    en: 'Bigby Presents: Glory of the Giants',
    de: 'Bigby präsentiert: Ruhm der Riesen',
  },
  bmt: { rules: '2014', en: 'The Book of Many Things', de: 'Das Buch der vielen Dinge' },
  phb24: { rules: '2024', en: "Player's Handbook (2024)", de: 'Spielerhandbuch (2024)' },
  mm25: { rules: '2024', en: 'Monster Manual (2025)', de: 'Monsterhandbuch (2025)' },
  frhof: {
    rules: '2024',
    en: 'Forgotten Realms: Heroes of Faerûn',
    de: 'Forgotten Realms: Helden von Faerûn',
  },
  fraif: {
    rules: '2024',
    en: 'Forgotten Realms: Adventures in Faerûn',
    de: 'Forgotten Realms: Abenteuer in Faerûn',
  },
};

export const isBookKey = (v: unknown): v is BookKey =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(BOOKS, v);

/** An entry's own book and the older books it was reprinted from, as titles joined by `or`. */
export function booksOfEntry(
  source: BookKey,
  reprints: readonly BookKey[] | undefined,
  lang: 'en' | 'de',
  or: string,
): string {
  return [source, ...(reprints ?? [])].map((b) => BOOKS[b][lang]).join(` ${or} `);
}

/** The title of a record's book: the SRD 5.2.1, a known book, or the key made readable. */
export function bookTitle(source: string, lang: 'en' | 'de'): string {
  if (source === 'srd-5.2.1') return 'SRD 5.2.1';
  return isBookKey(source) ? BOOKS[source][lang] : readableId(source);
}

const SMALL_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'from',
  'in',
  'of',
  'on',
  'the',
  'to',
]);

/**
 * An id no data names, as words: `phb24/ray-of-sickness` → `Ray of Sickness` (a book prefix
 * dropped, small words lower case after the first).
 */
export function readableId(id: string): string {
  return id
    .slice(id.lastIndexOf('/') + 1)
    .split('-')
    .filter((w) => w !== '')
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

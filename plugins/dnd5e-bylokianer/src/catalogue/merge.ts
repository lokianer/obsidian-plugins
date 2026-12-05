// Putting the spell lists together: library texts onto catalogue entries, and the order in which a
// name in a stat block finds its spell. Pure.

import type { SrdMonster } from '../monsters/model';
import type { SrdSpell } from '../spells/model';
import { phb24KeysOf } from '../spells/twins';
import type { BookKey, Rules, RulesSetting } from './books';

/** A book's full text for one entry, from a library note. */
export interface LibrarySection {
  text: string;
  higher: string;
}

/**
 * Catalogue entries with their library section attached; an SRD 5.2.1 spell takes the section of
 * the Player's Handbook (2024) entry it replaced. SRD 5.1 and own spells stay as they are.
 */
export function withLibrary(
  spells: readonly SrdSpell[],
  sections: ReadonlyMap<string, LibrarySection>,
): SrdSpell[] {
  return spells.map((spell) => {
    const found =
      spell.source === undefined
        ? undefined
        : spell.source === 'srd52'
          ? phb24SectionOf(spell.index, sections)
          : sectionOf(spell, sections);
    if (found === undefined) return spell;
    const library = { text: found.section.text, higher: found.section.higher };
    return {
      ...spell,
      library: found.from === undefined ? library : { ...library, from: found.from },
    };
  });
}

/**
 * The section under the entry's own key, else under the key of a book it was reprinted from; `from`
 * names that older book.
 */
function sectionOf(
  entry: { index: string; reprints?: readonly BookKey[] },
  sections: ReadonlyMap<string, LibrarySection>,
): { section: LibrarySection; from?: BookKey } | undefined {
  const own = sections.get(entry.index);
  if (own !== undefined) return { section: own };
  const slug = entry.index.slice(entry.index.indexOf('/') + 1);
  for (const from of entry.reprints ?? []) {
    const section = sections.get(`${from}/${slug}`);
    if (section !== undefined) return { section, from };
  }
  return undefined;
}

/** The section under a `phb24` key an SRD 5.2.1 spell had (its slug or the book's name for it). */
function phb24SectionOf(
  index: string,
  sections: ReadonlyMap<string, LibrarySection>,
): { section: LibrarySection; from?: BookKey } | undefined {
  for (const key of phb24KeysOf(index)) {
    const section = sections.get(key);
    if (section !== undefined) return { section };
  }
  return undefined;
}

/** What `byPreference` ranks by. */
interface Ranked {
  path?: string;
  source?: string;
  rules?: string;
}

/** The rule set a setting prefers: `both` leans to 2024. */
const preferredOf = (rules: RulesSetting): Rules => (rules === '2014' ? '2014' : '2024');

/**
 * Entries in the order a name is looked up: own; the SRD of the preferred rule set, then its books;
 * the SRD of the other rule set, then its books. SRD 5.1 (no source, or `srd`) is 2014, the SRD
 * 5.2.1 (`srd52`) 2024.
 */
export function byPreference<E extends Ranked>(entries: readonly E[], rules: RulesSetting): E[] {
  const preferred = preferredOf(rules);
  const rank = (s: E): number => {
    if (s.path !== undefined) return 0;
    const srd = s.source === undefined || s.source === 'srd' || s.source === 'srd52';
    return (srd ? 1 : 2) + ((s.rules ?? '2014') === preferred ? 0 : 2);
  };
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

/**
 * Entries in the order a picker lists twins of one name: own, the preferred rule set (the SRD's
 * entries are 2014), the other one.
 */
export function byRuleSet<E extends Ranked>(entries: readonly E[], rules: RulesSetting): E[] {
  const preferred = preferredOf(rules);
  const rank = (s: E): number => {
    if (s.path !== undefined) return 0;
    return (s.rules ?? '2014') === preferred ? 1 : 2;
  };
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

/** The YAML of the first stat block (`dnd5e-statblock` or `statblock`) in a library section. */
function statblockOf(text: string): string | null {
  const m = /^```(?:dnd5e-)?statblock[^\n]*\n([\s\S]*?)\n```/m.exec(text);
  return m?.[1] ?? null;
}

/**
 * Catalogue monsters with the full stat block of their library section; others stay as they are.
 * A block `parses` rejects (a YAML slip in a GM's note) leaves the short block in place.
 */
export function withMonsterLibrary(
  monsters: readonly SrdMonster[],
  sections: ReadonlyMap<string, LibrarySection>,
  parses: (yaml: string) => boolean,
): SrdMonster[] {
  return monsters.map((m) => {
    if (m.source === undefined) return m;
    const found = sectionOf(m, sections);
    const yaml = found === undefined ? null : statblockOf(found.section.text);
    if (yaml === null || !parses(yaml)) return m;
    return found?.from === undefined
      ? { ...m, yaml, fromLibrary: true }
      : { ...m, yaml, fromLibrary: true, libraryFrom: found.from };
  });
}

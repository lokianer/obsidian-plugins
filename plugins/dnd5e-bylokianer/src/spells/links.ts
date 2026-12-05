// Spell names in a stat block's Spellcasting trait: where in a text the names of known spells are,
// in English or German, whole words only, the longest name first ("greater invisibility" before
// "invisibility"), and the book's name of an SRD 5.2.1 spell the SRD renamed ("Melf's Acid Arrow"
// links Acid Arrow as a whole). A typographic apostrophe matches a straight one. Pure.

import { spellName } from './meta';
import type { SrdSpell } from './model';
import { bookNamesOf } from './twins';

export interface SpellMatch {
  start: number;
  end: number;
  index: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
const keyOf = (name: string) => name.toLowerCase().replace(/’/g, "'");

/** A finder of spell names in a text, built once for a list of spells. */
export function spellFinder(spells: readonly SrdSpell[]): (text: string) => SpellMatch[] {
  const byName = new Map<string, string>();
  for (const spell of spells) {
    for (const name of [spell.name, spellName(spell, 'de')]) {
      const key = keyOf(name);
      if (!byName.has(key)) byName.set(key, spell.index);
    }
  }
  // After every entry's own names, so an entry named so keeps it.
  for (const spell of spells) {
    for (const name of bookNamesOf(spell.index)) {
      if (!byName.has(keyOf(name))) byName.set(keyOf(name), spell.index);
    }
  }
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return () => [];
  const pattern = new RegExp(
    // The character before is matched, not looked behind: iOS before 16.4 has no lookbehind.
    `(^|[^\\p{L}\\p{N}])(${names.map(escape).join('|')})(?![\\p{L}\\p{N}])`,
    'giu',
  );
  return (text) =>
    [...text.matchAll(pattern)].map((m) => {
      const [, before = '', name = ''] = m;
      const start = m.index + before.length;
      return { start, end: start + name.length, index: byName.get(keyOf(name)) ?? '' };
    });
}

/** Whether an entry of a stat block lists spells: its name says Spellcasting (or Zauber…). */
export const listsSpells = (name: string): boolean => /spellcasting|zauber/i.test(name);

// Finding the spell a character note names: the SRD index first, then a catalogue key, then a
// catalogue spell with the same slug (an SRD 5.2.1 spell the SRD 5.1 index lacks, such as Hex),
// the 2024 print before an older one. Pure; the indexes are built on the first call.

import { BOOKS, isBookKey } from '../catalogue/books';
import type { SrdSpell } from './model';

const slugOf = (id: string) => id.slice(id.lastIndexOf('/') + 1);

/** Ranks a catalogue key's book: a 2024 book first, then the later one in `BOOKS`. */
function rank(index: string): number {
  const book = index.slice(0, index.indexOf('/'));
  if (!isBookKey(book)) return -1;
  const order = Object.keys(BOOKS).indexOf(book);
  return (BOOKS[book].rules === '2024' ? 1000 : 0) + order;
}

/** Looks a spell id up: exact (SRD index or catalogue key), else by its slug in the catalogue. */
export function spellResolver(
  srd: () => readonly SrdSpell[],
  catalogue: () => readonly SrdSpell[],
): (id: string) => SrdSpell | undefined {
  let index: { byId: Map<string, SrdSpell>; bySlug: Map<string, SrdSpell> } | null = null;
  const build = () => {
    const byId = new Map([...srd(), ...catalogue()].map((s) => [s.index, s]));
    const bySlug = new Map<string, SrdSpell>();
    for (const s of catalogue()) {
      const held = bySlug.get(slugOf(s.index));
      if (held === undefined || rank(s.index) > rank(held.index)) bySlug.set(slugOf(s.index), s);
    }
    return { byId, bySlug };
  };
  return (id) => {
    index ??= build();
    return index.byId.get(id) ?? index.bySlug.get(slugOf(id));
  };
}

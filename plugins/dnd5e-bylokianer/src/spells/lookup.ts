// Finding the spell a character note names. Notes and the rules data name the SRD 5.2.1 spells by
// their bare slug (`hex`), older notes a `phb24` key the SRD 5.2.1 replaced (`phb24/hex`, under the
// book's name too: `phb24/melfs-acid-arrow`). The order: a prefixed id as it is (`srd52/…`,
// `<book>/…`); the SRD 5.2.1 spell of the id's slug; the SRD 5.1 spell of that id (Branding Smite,
// which the SRD 5.2.1 lacks); the catalogue's spell of that slug, the 2024 print before an older
// one. Pure; the indexes are built on the first call, and again when the SRD 5.2.1 list changes
// (the GM's library texts attach to it).

import { BOOKS, isBookKey } from '../catalogue/books';
import type { SrdSpell } from './model';
import { srd52IndexOf } from './twins';

const slugOf = (id: string) => id.slice(id.lastIndexOf('/') + 1);

/** Ranks a catalogue key's book: a 2024 book first, then the later one in `BOOKS`. */
function rank(index: string): number {
  const book = index.slice(0, index.indexOf('/'));
  if (!isBookKey(book)) return -1;
  const order = Object.keys(BOOKS).indexOf(book);
  return (BOOKS[book].rules === '2024' ? 1000 : 0) + order;
}

interface Index {
  /** The SRD 5.2.1 list the index was built from. */
  from: readonly SrdSpell[];
  byId: Map<string, SrdSpell>;
  srd: Map<string, SrdSpell>;
  bySlug: Map<string, SrdSpell>;
}

function build(
  srd52: readonly SrdSpell[],
  srd: readonly SrdSpell[],
  catalogue: readonly SrdSpell[],
): Index {
  const bySlug = new Map<string, SrdSpell>();
  for (const s of catalogue) {
    const held = bySlug.get(slugOf(s.index));
    if (held === undefined || rank(s.index) > rank(held.index)) bySlug.set(slugOf(s.index), s);
  }
  return {
    from: srd52,
    byId: new Map([...srd52, ...catalogue].map((s) => [s.index, s])),
    srd: new Map(srd.map((s) => [s.index, s])),
    bySlug,
  };
}

/** Looks a spell id up: as it is, else the SRD 5.2.1's, the SRD 5.1's, the catalogue's by slug. */
export function spellResolver(
  srd52: () => readonly SrdSpell[],
  srd: () => readonly SrdSpell[],
  catalogue: () => readonly SrdSpell[],
): (id: string) => SrdSpell | undefined {
  let index: Index | null = null;
  return (id) => {
    const list = srd52();
    if (index?.from !== list) index = build(list, srd(), catalogue());
    return (
      index.byId.get(id) ??
      index.byId.get(srd52IndexOf(id) ?? `srd52/${slugOf(id)}`) ??
      index.srd.get(id) ??
      index.bySlug.get(slugOf(id))
    );
  };
}

/**
 * The spell a character's held id names, keyed as `characterSpells()` keys the spells the dialogs
 * offer: an SRD 5.2.1 spell under its bare slug (`phb24/hex`, `srd52/hex` and `hex` are all `hex`),
 * another spell under its own index (`branding-smite`). One resolver for the sheet and the dialogs.
 */
export function heldSpell(
  find: (id: string) => SrdSpell | undefined,
): (id: string) => SrdSpell | undefined {
  return (id) => {
    const spell = find(id);
    return spell?.source === 'srd52' ? { ...spell, index: slugOf(spell.index) } : spell;
  };
}

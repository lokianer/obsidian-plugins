// The Player's Handbook (2024) spells the SRD 5.2.1 holds: the catalogue drops their `phb24`
// entries, so a key such as `phb24/fireball` (in a character note, a saved spellbook selection or a
// library note's section) names the SRD 5.2.1 spell instead. 19 of them carry another name in the
// book (`melfs-acid-arrow` is `acid-arrow`); `phb24-srd52.json` maps those slugs, and
// scripts/catalogue/build-spells.mjs reads the same file. Pure.

import aliasText from './phb24-srd52.json?raw';

let aliases: { toSrd52: Map<string, string>; toPhb24: Map<string, string[]> } | null = null;

function table() {
  if (aliases !== null) return aliases;
  const pairs = Object.entries(JSON.parse(aliasText) as Record<string, string>);
  const toPhb24 = new Map<string, string[]>();
  for (const [book, srd] of pairs) toPhb24.set(srd, [...(toPhb24.get(srd) ?? []), book]);
  aliases = { toSrd52: new Map(pairs), toPhb24 };
  return aliases;
}

/**
 * `phb24/<slug>` → the key it has in the SRD 5.2.1, `srd52/<slug, or its SRD name>` (the caller
 * checks the spell is there); other keys name no twin.
 */
export function srd52IndexOf(index: string): string | undefined {
  if (!index.startsWith('phb24/')) return undefined;
  const slug = index.slice('phb24/'.length);
  return `srd52/${table().toSrd52.get(slug) ?? slug}`;
}

/**
 * The book's English name of an SRD 5.2.1 spell the SRD renamed after its wizard, from the slug:
 * `srd52/acid-arrow` → `Melf's Acid Arrow`. Other renames (Feeblemind, Imprison) are words of their
 * own or SRD 5.1 names, so they give none.
 */
export function bookNamesOf(index: string): string[] {
  return phb24KeysOf(index)
    .slice(1)
    .map((key) => key.slice('phb24/'.length).split('-'))
    .filter(([owner, ...rest]) => rest.length > 0 && owner!.endsWith('s'))
    .map(([owner, ...rest]) =>
      [`${owner!.slice(0, -1)}'s`, ...rest]
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' '),
    );
}

/** The `phb24` keys an SRD 5.2.1 spell had: its own slug, then the book's name for it. */
export function phb24KeysOf(index: string): string[] {
  if (!index.startsWith('srd52/')) return [];
  const slug = index.slice('srd52/'.length);
  return [slug, ...(table().toPhb24.get(slug) ?? [])].map((s) => `phb24/${s}`);
}

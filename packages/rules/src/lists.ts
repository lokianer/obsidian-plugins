// Small helpers the engine shares for lists and lookup tables. Pure.

import type { Rules } from './data';

/** Pushes `value` unless the list holds it already: a problem or an id is reported once. */
export function pushNew<T>(list: T[], value: T): void {
  if (!list.includes(value)) list.push(value);
}

/**
 * How many of the level entries up to `at` (the first `at`) are of class `owner`; of any class for
 * null.
 */
export function classLevelAt(
  levels: readonly { class: string }[],
  owner: string | null,
  at: number,
): number {
  return levels.slice(0, at).filter((e) => owner === null || e.class === owner).length;
}

/** Every class spell list: the lists of the classes' and subclasses' spellcasting, in data order. */
export function everyList(rules: Rules): string[] {
  const features = [...rules.data.classes, ...rules.data.subclasses].flatMap((r) => r.features);
  const lists = features.flatMap((f) =>
    f.grants.flatMap((g) => (g.kind === 'spellcasting' ? [g.list] : [])),
  );
  return [...new Set(lists)];
}

/** The class lists a spell choice draws from: one, several, or every one. */
export function spellLists(rules: Rules, spells: string | string[]): string[] {
  if (spells === 'any') return everyList(rules);
  return Array.isArray(spells) ? spells : [spells];
}

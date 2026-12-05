// Small helpers the engine shares for lists and lookup tables. Pure.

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

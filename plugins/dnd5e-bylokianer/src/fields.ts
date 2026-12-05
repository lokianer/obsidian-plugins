// Reading an imported record field by field: one reader per field, a table row is the whole rule
// for that field. Pure.

/** A reader per field of `T`, each given the same arguments. */
export type FieldReaders<T, A extends unknown[]> = { [K in keyof T]?: (...args: A) => T[K] };

/** Writes into `into` every field the table has a reader for, in the table's order. */
export function fillFields<T extends object, A extends unknown[]>(
  into: T,
  fields: FieldReaders<T, A>,
  ...args: A
): T {
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const read = fields[key];
    if (read !== undefined) into[key] = read(...args);
  }
  return into;
}

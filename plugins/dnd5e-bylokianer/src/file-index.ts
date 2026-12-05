// One value per note path, for the caches derived from the vault: a change to one note touches only
// its entry, and a change is reported only when a value really differs. The values come in path
// order as one array that stays the same until the next change, so views can compare by identity.

export class FileIndex<T> {
  private readonly entries = new Map<string, T>();
  private sorted: readonly T[] | null = null;

  constructor(
    private readonly equal: (a: T, b: T) => boolean = (a, b) =>
      JSON.stringify(a) === JSON.stringify(b),
  ) {}

  /** Sets or (value null) removes the path's entry; true when anything changed. */
  set(path: string, value: T | null): boolean {
    if (value === null) return this.delete(path);
    const old = this.entries.get(path);
    if (old !== undefined && this.equal(old, value)) return false;
    this.entries.set(path, value);
    this.sorted = null;
    return true;
  }

  delete(path: string): boolean {
    if (!this.entries.delete(path)) return false;
    this.sorted = null;
    return true;
  }

  /** Moves an entry; true when the old path had one. */
  rename(oldPath: string, newPath: string): boolean {
    const value = this.entries.get(oldPath);
    if (value === undefined) return false;
    this.entries.delete(oldPath);
    this.entries.set(newPath, value);
    this.sorted = null;
    return true;
  }

  has(path: string): boolean {
    return this.entries.has(path);
  }

  /** Entries in path order, stable across calls until the next change. */
  values(): readonly T[] {
    this.sorted ??= [...this.entries.keys()].sort().map((path) => this.entries.get(path) as T);
    return this.sorted;
  }

  /** Replaces everything (the first full scan); true when anything changed. */
  reset(entries: Iterable<readonly [string, T]>): boolean {
    const next = new Map(entries);
    const same =
      next.size === this.entries.size &&
      [...next].every(([path, value]) => {
        const old = this.entries.get(path);
        return old !== undefined && this.equal(old, value);
      });
    if (same) return false;
    this.entries.clear();
    for (const [path, value] of next) this.entries.set(path, value);
    this.sorted = null;
    return true;
  }
}

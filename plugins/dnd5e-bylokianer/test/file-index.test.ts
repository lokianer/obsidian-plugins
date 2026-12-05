// The per-file index behind the vault caches: one value per note path, a change reported only when
// something really changed, and the values in path order as one array until the next change.

import { describe, expect, it } from 'vitest';

import { FileIndex } from '../src/file-index';

describe('FileIndex', () => {
  it('reports a set only when the value is new or different', () => {
    const index = new FileIndex<{ name: string }>();
    expect(index.set('a.md', { name: 'Fireball' })).toBe(true);
    expect(index.set('a.md', { name: 'Fireball' })).toBe(false);
    expect(index.set('a.md', { name: 'Fire Bolt' })).toBe(true);
    expect(index.values()).toEqual([{ name: 'Fire Bolt' }]);
  });

  it('removes an entry set to null, and a null for a missing path changes nothing', () => {
    const index = new FileIndex<string>();
    expect(index.set('missing.md', null)).toBe(false);
    index.set('a.md', 'A');
    expect(index.set('a.md', null)).toBe(true);
    expect(index.has('a.md')).toBe(false);
    expect(index.values()).toEqual([]);
  });

  it('deletes an entry once', () => {
    const index = new FileIndex<string>();
    index.set('a.md', 'A');
    expect(index.delete('a.md')).toBe(true);
    expect(index.delete('a.md')).toBe(false);
    expect(index.has('a.md')).toBe(false);
  });

  it('moves an entry on rename, and the values follow the new path order', () => {
    const index = new FileIndex<string>();
    index.set('b.md', 'B');
    index.set('c.md', 'C');
    expect(index.values()).toEqual(['B', 'C']);
    expect(index.rename('c.md', 'Spells/a.md')).toBe(true);
    expect(index.has('c.md')).toBe(false);
    expect(index.has('Spells/a.md')).toBe(true);
    expect(index.values()).toEqual(['C', 'B']);
  });

  it('does not rename an unknown path', () => {
    const index = new FileIndex<string>();
    index.set('a.md', 'A');
    expect(index.rename('x.md', 'y.md')).toBe(false);
    expect(index.has('y.md')).toBe(false);
    expect(index.values()).toEqual(['A']);
  });

  it('reports a reset only when the entries differ', () => {
    const index = new FileIndex<string>();
    expect(index.reset([])).toBe(false);
    expect(
      index.reset([
        ['b.md', 'B'],
        ['a.md', 'A'],
      ]),
    ).toBe(true);
    expect(index.values()).toEqual(['A', 'B']);
    expect(
      index.reset([
        ['a.md', 'A'],
        ['b.md', 'B'],
      ]),
    ).toBe(false);
    expect(index.reset([['a.md', 'A']])).toBe(true);
    expect(index.values()).toEqual(['A']);
    expect(index.reset([['a.md', 'A2']])).toBe(true);
  });

  it('keeps the same values array until something changes', () => {
    const index = new FileIndex<string>();
    index.set('a.md', 'A');
    const first = index.values();
    expect(index.values()).toBe(first);
    index.set('a.md', 'A');
    expect(index.values()).toBe(first);
    index.set('b.md', 'B');
    const second = index.values();
    expect(second).not.toBe(first);
    expect(second).toEqual(['A', 'B']);
    expect(index.values()).toBe(second);
  });

  it('compares with the given equality', () => {
    const index = new FileIndex<Map<string, number>>(
      (a, b) => JSON.stringify([...a]) === JSON.stringify([...b]),
    );
    index.set('a.md', new Map([['x', 1]]));
    expect(index.set('a.md', new Map([['x', 1]]))).toBe(false);
    expect(index.set('a.md', new Map([['x', 2]]))).toBe(true);
  });
});

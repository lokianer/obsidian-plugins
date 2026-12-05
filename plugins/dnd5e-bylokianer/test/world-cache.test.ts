// @vitest-environment happy-dom
// The faction world is rebuilt only when a note's frontmatter changed or a note came, went or moved:
// `noteInputChanged` decides that per note, and the cache, against a stand-in app holding the example
// vault, rebuilds for a relation edit, a rename or a delete but not for a body edit.

import type { Plugin } from 'obsidian';
import { TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FactionWorld } from '../src/factions/model';
import { noteInputChanged } from '../src/factions/note-inputs';
import { buildWorld } from '../src/factions/world';
import { WorldCache } from '../src/obsidian/world-cache';
import type { NoteInput } from '../src/types';
import { loadExampleVault, readExampleNote } from './fixture';

describe('noteInputChanged', () => {
  const note = (frontmatter: Record<string, unknown> | undefined, broken?: boolean): NoteInput =>
    broken === undefined
      ? { path: 'F/factions.md', frontmatter }
      : { path: 'F/factions.md', frontmatter, frontmatterBroken: broken };

  it('is false for the same frontmatter in a new object', () => {
    const fm = () => ({ type: 'faction', relations: { A: 1, B: { value: -2, why: 'x' } } });
    expect(noteInputChanged(note(fm()), note(fm()))).toBe(false);
  });

  it('is true when a relation value changed', () => {
    expect(
      noteInputChanged(
        note({ type: 'faction', relations: { A: 1 } }),
        note({ type: 'faction', relations: { A: 2 } }),
      ),
    ).toBe(true);
    expect(
      noteInputChanged(
        note({ type: 'faction', relations: { A: { value: 1, why: 'x' } } }),
        note({ type: 'faction', relations: { A: { value: 1 } } }),
      ),
    ).toBe(true);
    expect(noteInputChanged(note({ tags: ['a', 'b'] }), note({ tags: ['b', 'a'] }))).toBe(true);
  });

  it('is true when the frontmatter breaks or mends', () => {
    expect(noteInputChanged(note(undefined), note(undefined, true))).toBe(true);
    expect(noteInputChanged(note(undefined, true), note({ type: 'faction' }))).toBe(true);
    expect(noteInputChanged(note(undefined), note(undefined, false))).toBe(false);
  });

  it('is true when the note appeared or went away', () => {
    expect(noteInputChanged(undefined, note({ type: 'faction' }))).toBe(true);
    expect(noteInputChanged(note({ type: 'faction' }), undefined)).toBe(true);
    expect(noteInputChanged(undefined, undefined)).toBe(false);
  });

  it('is false when only the key order changed', () => {
    expect(
      noteInputChanged(
        note({ type: 'faction', relations: { A: 1, B: { why: 'x', value: 2 } } }),
        note({ relations: { B: { value: 2, why: 'x' }, A: 1 }, type: 'faction' }),
      ),
    ).toBe(false);
  });

  it('is true when the path differs (a moved note)', () => {
    expect(
      noteInputChanged(
        { path: 'a.md', frontmatter: undefined },
        { path: 'b.md', frontmatter: undefined },
      ),
    ).toBe(true);
  });
});

type Handler = (...args: unknown[]) => void;

/** The example vault as a stand-in app: frontmatter by path, bodies from disk, events by hand. */
function stand() {
  const vault = new Map(loadExampleVault().map((n) => [n.path, n]));
  const handlers = new Map<string, Handler[]>();
  const reads: string[] = [];
  const file = (path: string) => {
    const f = new TFile() as TFile & { path: string; basename: string; extension: string };
    f.path = path;
    f.basename = path.replace(/^.*\//, '').replace(/\.md$/, '');
    f.extension = 'md';
    return f;
  };
  const on = (name: string, handler: Handler) => {
    handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    return {};
  };
  const app = {
    vault: {
      on,
      getMarkdownFiles: () => [...vault.keys()].map(file),
      getFileByPath: (path: string) => (vault.has(path) ? file(path) : null),
      cachedRead: (f: { path: string }) => {
        reads.push(f.path);
        return Promise.resolve(readExampleNote(f.path));
      },
    },
    metadataCache: {
      on,
      // A broken block: the cache knows where it is but holds no values.
      getFileCache: (f: { path: string }) => {
        const note = vault.get(f.path);
        return note?.frontmatterBroken === true
          ? { frontmatterPosition: {} }
          : { frontmatter: note?.frontmatter };
      },
    },
  };
  const plugin = { app, registerEvent: () => undefined } as unknown as Plugin;
  const fire = (name: string, ...args: unknown[]) => {
    for (const handler of handlers.get(name) ?? []) handler(...args);
  };
  return { plugin, vault, reads, file, fire };
}

const ORDER_NOTE = 'Silverstadt/Factions/Order of the Lantern/factions.md';
const ORDER = 'Silverstadt/Factions/Order of the Lantern';
const ARCHIVISTS = 'Silverstadt/Factions/The Archivists';

describe('WorldCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Lets the debounced rebuild and every pending read land. */
  const settle = () => vi.advanceTimersByTimeAsync(1000);

  it('builds the same world the pure core builds from the example vault', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    expect(cache.current).toBeNull();
    const world = await cache.get();
    expect(world).toEqual(buildWorld(loadExampleVault()));
    expect(cache.current).toBe(world);
    expect(await cache.get()).toBe(world);
  });

  it('does not rebuild for a body edit, but does for a relation edit', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    const first = await cache.get();
    const heard: FactionWorld[] = [];
    cache.onChange((w) => heard.push(w));
    // A body edit: Obsidian hands over a new frontmatter object with the same values.
    const order = s.vault.get(ORDER_NOTE);
    if (order === undefined) throw new Error('missing fixture note');
    s.vault.set(ORDER_NOTE, { ...order, frontmatter: structuredClone(order.frontmatter) });
    s.fire('changed', s.file(ORDER_NOTE));
    s.fire('resolved');
    await settle();
    s.fire('changed', s.file(ORDER_NOTE));
    s.fire('resolved');
    await settle();
    expect(heard).toEqual([]);
    expect(cache.current).toBe(first);

    const fm = structuredClone(order.frontmatter) as { relations: Record<string, unknown> };
    fm.relations['The Archivists'] = 3;
    s.vault.set(ORDER_NOTE, { ...order, frontmatter: fm });
    s.fire('changed', s.file(ORDER_NOTE));
    await settle();
    expect(heard).toHaveLength(1);
    expect(cache.current).toBe(heard[0]);
    expect(cache.current?.entities.get(ORDER)?.relations.get(ARCHIVISTS)?.value).toBe(3);
  });

  it('moves a renamed faction and drops a deleted one', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    await cache.get();
    // Moving a folder: Obsidian fires a rename for each note in it.
    const renamed = [...s.vault.keys()].filter((p) => p.startsWith(`${ORDER}/`));
    for (const old of renamed) {
      const now = old.replace(`${ORDER}/`, 'Silverstadt/Lanterns/');
      const note = s.vault.get(old);
      s.vault.delete(old);
      if (note !== undefined) s.vault.set(now, { ...note, path: now });
      s.fire('rename', s.file(now), old);
    }
    await settle();
    const expected = buildWorld([...s.vault.values()]);
    expect(cache.current).toEqual(expected);
    expect(cache.current?.entities.has(ORDER)).toBe(false);
    expect(cache.current?.entities.get('Silverstadt/Lanterns')?.notePath).toBe(
      'Silverstadt/Lanterns/factions.md',
    );

    const gone = 'Silverstadt/Lanterns/factions.md';
    s.vault.delete(gone);
    s.fire('deleted', s.file(gone));
    await settle();
    expect(cache.current).toEqual(buildWorld([...s.vault.values()]));
    expect(cache.current?.entities.has('Silverstadt/Lanterns')).toBe(false);
  });

  it('rescans when a folder holding a faction is deleted', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    await cache.get();
    // Only the folder's own delete arrives, no event per note in it.
    for (const path of [...s.vault.keys()].filter((p) => p.startsWith(`${ORDER}/`))) {
      s.vault.delete(path);
    }
    s.fire('delete', { path: ORDER, children: [] });
    await settle();
    expect(cache.current?.entities.has(ORDER)).toBe(false);
    expect(cache.current).toEqual(buildWorld([...s.vault.values()]));
  });

  it('rescans once when the metadata cache resolves after the first build', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    // Before the cache resolved, the Order's note had no frontmatter yet.
    const order = s.vault.get(ORDER_NOTE);
    if (order === undefined) throw new Error('missing fixture note');
    s.vault.set(ORDER_NOTE, { ...order, frontmatter: undefined });
    await cache.get();
    expect(cache.current?.entities.get(ORDER)?.relations.has(ARCHIVISTS)).toBe(false);
    s.vault.set(ORDER_NOTE, order);
    s.fire('resolved');
    await settle();
    expect(cache.current).toEqual(buildWorld(loadExampleVault()));
    // Later resolves follow every edit and rescan nothing.
    s.reads.length = 0;
    const scans = vi.spyOn(s.plugin.app.vault, 'getMarkdownFiles');
    s.fire('resolved');
    await settle();
    expect(scans).not.toHaveBeenCalled();
  });

  it('reads only the touched note on a change', async () => {
    const s = stand();
    const cache = new WorldCache(s.plugin);
    await cache.get();
    const scans = vi.spyOn(s.plugin.app.vault, 'getMarkdownFiles');
    s.fire('changed', s.file(ORDER_NOTE));
    await settle();
    expect(scans).not.toHaveBeenCalled();
  });
});

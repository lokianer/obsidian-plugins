// The vault caches against a stand-in app: the first scan runs on first use and sees notes made
// before it, afterwards only the touched note is read again, and a note that changes its type, is
// deleted or renamed leaves or moves its entry.

import type { Plugin } from 'obsidian';
import { TFile } from 'obsidian';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Library } from '../src/obsidian/library';
import { OwnSpells } from '../src/obsidian/own-spells';
import { settle } from './settle';

type Handler = (...args: unknown[]) => void;

/** A vault of notes by path (frontmatter and body) whose events the test fires by hand. */
function stand(notes: Record<string, { fm: Record<string, unknown>; body?: string }>) {
  const vault = new Map(Object.entries(notes));
  const handlers = new Map<string, Handler>();
  const reads: string[] = [];
  /** Paths whose next read fails, and how many full listings of the vault fail. */
  const failing = new Set<string>();
  const broken = { listings: 0 };
  const file = (path: string) => {
    const f = new TFile() as TFile & { path: string; basename: string; extension: string };
    f.path = path;
    f.basename = path.replace(/^.*\//, '').replace(/\.md$/, '');
    f.extension = 'md';
    return f;
  };
  const on = (name: string, handler: Handler) => {
    handlers.set(name, handler);
    return {};
  };
  const app = {
    vault: {
      on,
      getMarkdownFiles: () => {
        if (broken.listings > 0) {
          broken.listings--;
          throw new Error('vault not ready');
        }
        return [...vault.keys()].map(file);
      },
      getFileByPath: (path: string) => (vault.has(path) ? file(path) : null),
      cachedRead: (f: { path: string }) => {
        reads.push(f.path);
        if (failing.delete(f.path)) return Promise.reject(new Error(`cannot read ${f.path}`));
        return Promise.resolve(vault.get(f.path)?.body ?? '');
      },
    },
    metadataCache: {
      on,
      getFileCache: (f: { path: string }) => ({ frontmatter: vault.get(f.path)?.fm }),
    },
  };
  const plugin = { app, registerEvent: () => undefined } as unknown as Plugin;
  const fire = (name: string, ...args: unknown[]) => handlers.get(name)?.(...args);
  return { plugin, vault, reads, failing, broken, file, fire, settle };
}

const spell = (level: number) => ({ fm: { type: 'spell', level, school: 'abjuration' } });

describe('OwnSpells', () => {
  it('scans on first use, and sees a note made before it', async () => {
    const s = stand({ 'Spells/Lantern Ward.md': spell(2) });
    const own = new OwnSpells(s.plugin);
    s.vault.set('Spells/Ember Veil.md', spell(1));
    s.fire('changed', s.file('Spells/Ember Veil.md'));
    await s.settle();
    expect(s.reads).toEqual([]);
    let heard = 0;
    own.onChange(() => heard++);
    expect(own.list).toEqual([]);
    await own.ensureLoaded();
    expect(own.list.map((x) => x.name)).toEqual(['Ember Veil', 'Lantern Ward']);
    expect(heard).toBe(1);
  });

  it('reads only the touched note again, and is quiet when nothing changed', async () => {
    const s = stand({ 'a.md': spell(1), 'b.md': spell(2), 'c.md': { fm: { type: 'npc' } } });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    const before = own.list;
    let heard = 0;
    own.onChange(() => heard++);
    s.reads.length = 0;
    s.fire('changed', s.file('a.md'));
    s.fire('changed', s.file('c.md'));
    await s.settle();
    expect(s.reads).toEqual(['a.md']);
    expect(heard).toBe(0);
    expect(own.list).toBe(before);
    s.vault.set('a.md', spell(3));
    s.fire('changed', s.file('a.md'));
    await s.settle();
    expect(heard).toBe(1);
    expect(own.list.map((x) => x.level)).toEqual([3, 2]);
  });

  it('drops a note whose type changes away, and one that is deleted', async () => {
    const s = stand({ 'a.md': spell(1), 'b.md': spell(2) });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    s.vault.set('a.md', { fm: { type: 'npc' } });
    s.fire('changed', s.file('a.md'));
    s.vault.delete('b.md');
    s.fire('deleted', s.file('b.md'));
    await s.settle();
    expect(own.list).toEqual([]);
  });

  it('moves a renamed note to its new path', async () => {
    const s = stand({ 'Spells/a.md': spell(1) });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    const moved = s.vault.get('Spells/a.md');
    s.vault.delete('Spells/a.md');
    if (moved !== undefined) s.vault.set('Archive/a.md', moved);
    s.fire('rename', s.file('Archive/a.md'), 'Spells/a.md');
    await s.settle();
    expect(own.list.map((x) => [x.path, x.index])).toEqual([['Archive/a.md', 'own:Archive/a.md']]);
  });

  it('scans again when a folder holding notes is renamed', async () => {
    const s = stand({ 'Spells/a.md': spell(1) });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    const moved = s.vault.get('Spells/a.md');
    s.vault.delete('Spells/a.md');
    if (moved !== undefined) s.vault.set('Magic/a.md', moved);
    s.fire('rename', { path: 'Magic', children: [] }, 'Spells');
    await s.settle();
    expect(own.list.map((x) => x.path)).toEqual(['Magic/a.md']);
  });

  it('scans again when a folder holding notes is deleted', async () => {
    const s = stand({ 'Spells/a.md': spell(1), 'Spells/b.md': spell(2), 'c.md': spell(3) });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    s.vault.delete('Spells/a.md');
    s.vault.delete('Spells/b.md');
    s.fire('delete', { path: 'Spells', children: [] });
    await s.settle();
    expect(own.list.map((x) => x.path)).toEqual(['c.md']);
  });

  it('reads a note touched during the scan again once the scan lands', async () => {
    const s = stand({ 'a.md': spell(1) });
    const own = new OwnSpells(s.plugin);
    const scan = own.ensureLoaded();
    s.vault.set('b.md', spell(2));
    s.fire('changed', s.file('b.md'));
    await scan;
    expect(own.list.map((x) => x.path)).toEqual(['a.md', 'b.md']);
  });
});

describe('Library', () => {
  const library = (body: string) => ({ fm: { type: 'library', source: 'phb14' }, body });

  it('merges the sections of every library note and keeps them per note', async () => {
    const s = stand({
      'Books/a.md': library('## Fireball\nText A\n'),
      'Books/b.md': library('## Shield\nText B\n'),
    });
    const lib = new Library(s.plugin);
    await lib.ensureLoaded();
    const first = lib.sections;
    expect([...first.keys()]).toEqual(['phb14/fireball', 'phb14/shield']);
    expect(lib.sections).toBe(first);
    s.vault.delete('Books/b.md');
    s.fire('deleted', s.file('Books/b.md'));
    await s.settle();
    expect([...lib.sections.keys()]).toEqual(['phb14/fireball']);
  });
});

describe('a failing read', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports unreadable notes in one console error per scan', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn');
    const s = stand({ 'a.md': spell(1), 'b.md': spell(2), 'c.md': spell(3) });
    s.failing.add('a.md');
    s.failing.add('b.md');
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toBe('dnd5e: could not read 2 notes');
    expect(warn).not.toHaveBeenCalled();
  });

  it('skips the note that cannot be read and lists the others', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = stand({ 'a.md': spell(1), 'b.md': spell(2) });
    s.failing.add('a.md');
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    expect(own.list.map((x) => x.path)).toEqual(['b.md']);
    expect(JSON.stringify(error.mock.calls[0])).toContain('a.md');
    // Later changes still arrive.
    s.fire('changed', s.file('a.md'));
    await s.settle();
    expect(own.list.map((x) => x.path)).toEqual(['a.md', 'b.md']);
  });

  it('keeps the entry when a later read fails, and reads the note again next time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = stand({ 'a.md': spell(1) });
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    s.failing.add('a.md');
    s.vault.set('a.md', spell(4));
    s.fire('changed', s.file('a.md'));
    await s.settle();
    expect(own.list.map((x) => x.level)).toEqual([1]);
    s.fire('changed', s.file('a.md'));
    await s.settle();
    expect(own.list.map((x) => x.level)).toEqual([4]);
  });

  it('retries a scan that failed on the next use', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = stand({ 'a.md': spell(1) });
    s.broken.listings = 1;
    const own = new OwnSpells(s.plugin);
    await own.ensureLoaded();
    expect(own.list).toEqual([]);
    await own.ensureLoaded();
    expect(own.list.map((x) => x.path)).toEqual(['a.md']);
  });
});

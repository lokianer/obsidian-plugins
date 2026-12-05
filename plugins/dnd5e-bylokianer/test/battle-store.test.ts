// The Battle tab's store against a stand-in app: which notes start from their play state, and how a
// combatant's values reach its character note.

import type { Plugin } from 'obsidian';
import { TFile } from 'obsidian';
import { describe, expect, it } from 'vitest';

import type { Combatant } from '../src/battle/fight';
import { BattleStore } from '../src/obsidian/battle-store';
import type { WorldCache } from '../src/obsidian/world-cache';

/** A vault of notes by path: the frontmatter on disk, and the (possibly stale) cached copy. */
function stand(notes: Record<string, Record<string, unknown>>) {
  const disk = new Map(Object.entries(notes).map(([p, fm]) => [p, structuredClone(fm)]));
  const cached = new Map(Object.entries(notes).map(([p, fm]) => [p, structuredClone(fm)]));
  const file = (path: string) => {
    if (!disk.has(path)) return null;
    const f = new TFile() as TFile & { path: string; basename: string; extension: string };
    f.path = path;
    f.basename = path.replace(/^.*\//, '').replace(/\.md$/, '');
    f.extension = 'md';
    return f;
  };
  const writes: string[] = [];
  const app = {
    vault: { getFileByPath: file, cachedRead: () => Promise.resolve('') },
    metadataCache: {
      getFileCache: (f: { path: string }) => ({ frontmatter: cached.get(f.path) }),
      getFirstLinkpathDest: (name: string) => file(`${name}.md`),
    },
    fileManager: {
      processFrontMatter: (f: { path: string }, edit: (fm: Record<string, unknown>) => void) => {
        writes.push(f.path);
        const fm = disk.get(f.path) ?? {};
        edit(fm);
        disk.set(f.path, fm);
        return Promise.resolve();
      },
    },
  };
  const store = new BattleStore({ app } as unknown as Plugin, {} as WorldCache, () => []);
  return { store, disk, cached, writes };
}

const combatant = (path: string, hp: number): Combatant => ({
  name: 'Wren Ashdown',
  side: 'party',
  pc: true,
  ac: 12,
  maxHp: 39,
  initBonus: 0,
  dex: 10,
  path,
  monster: null,
  xp: null,
  group: null,
  id: 'Wren Ashdown',
  init: 10,
  hp,
  temp: 0,
  conditions: [],
  concentration: false,
  saves: { ok: 0, fail: 0 },
});

describe('the battle store and character notes (C4)', () => {
  it('starts a character note from its play state, decided by the note, not by pc', async () => {
    const { store } = stand({
      'Wren.md': { type: 'character', hp: 39, hp_current: 20 },
      'Mira.md': { type: 'npc', hp: 20, hp_current: 3, tags: ['pc'] },
    });
    const wren = await store.fighter('Wren', 'Ambush.md');
    expect(wren).toMatchObject({ pc: false, start: { hp: 20 } });
    const mira = await store.fighter('Mira', 'Ambush.md');
    expect(mira?.pc).toBe(true);
    expect(mira?.start).toBeUndefined();
  });

  it('writes the note even when its cached copy already shows the value', async () => {
    const { store, disk, cached, writes } = stand({
      'Wren.md': { type: 'character', hp: 39, hp_current: 31 },
    });
    // The note on disk moved on; the cache still shows what is about to be written.
    disk.set('Wren.md', { type: 'character', hp: 39, hp_current: 25 });
    expect(cached.get('Wren.md')?.hp_current).toBe(31);
    expect(await store.writePlayers([combatant('Wren.md', 31)])).toEqual([]);
    expect(writes).toEqual(['Wren.md']);
    expect(disk.get('Wren.md')?.hp_current).toBe(31);
    // Writing what the note holds changes nothing and says so.
    expect(await store.writePlayers([combatant('Wren.md', 31)])).toEqual(['Wren.md']);
  });

  it("reads a character note's values, its maximum the combatant's without hp", () => {
    const { store } = stand({
      'Wren.md': { type: 'character', hp_current: 50 },
      'Mira.md': { type: 'npc', hp: 20, hp_current: 3 },
    });
    expect(store.play('Wren.md', 39)?.hp).toBe(39);
    expect(store.play('Mira.md', 20)).toBeNull();
    expect(store.play('Gone.md', 20)).toBeNull();
  });
});

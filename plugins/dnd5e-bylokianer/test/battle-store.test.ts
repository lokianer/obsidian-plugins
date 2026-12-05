// The Battle tab's store against a stand-in app: which notes start from their play state, and how a
// combatant's values reach its character note.

import type { Plugin } from 'obsidian';
import { TFile } from 'obsidian';
import { describe, expect, it } from 'vitest';

import type { Combatant, Fight } from '../src/battle/fight';
import { readCombat, tableKey, withCombat } from '../src/battle/table';
import { BattleStore } from '../src/obsidian/battle-store';
import type { WorldCache } from '../src/obsidian/world-cache';
import { loadFrozenVault, readFrozenNote } from './fixture';

/** A vault of notes by path: the frontmatter on disk, and the (possibly stale) cached copy. */
function stand(notes: Record<string, Record<string, unknown>>, texts: Record<string, string> = {}) {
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
    vault: {
      getFileByPath: file,
      cachedRead: (f: { path: string }) => Promise.resolve(texts[f.path] ?? ''),
      process: (f: { path: string }, edit: (text: string) => string) => {
        texts[f.path] = edit(texts[f.path] ?? '');
        return Promise.resolve(texts[f.path]);
      },
    },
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
  const store = new BattleStore({ app } as unknown as Plugin, {} as WorldCache, () =>
    Promise.resolve([]),
  );
  return { store, disk, cached, writes };
}

const combatant = (path: string, hp: number, more: Partial<Combatant> = {}): Combatant => ({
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
  ...more,
});

/** A change of one combatant: its values before and after. */
const change = (before: Combatant, after: Combatant) => ({ before, after });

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
    const hit = change(combatant('Wren.md', 39), combatant('Wren.md', 31));
    const done = await store.writePlayers([hit]);
    expect(done.get('Wren.md')?.changed).toBe(true);
    expect(writes).toEqual(['Wren.md']);
    expect(disk.get('Wren.md')?.hp_current).toBe(31);
    // Writing what the note holds changes nothing and says so.
    expect((await store.writePlayers([hit])).get('Wren.md')?.changed).toBe(false);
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

  it('writes only the fields the fight changed, against the note as it is (final review M4)', async () => {
    const { store, disk } = stand({
      'Wren.md': { type: 'character', hp: 39, hp_current: 31 },
    });
    // The sheet laid Wren prone and gave her 5 temporary hit points; the fight has not seen it.
    disk.set('Wren.md', {
      type: 'character',
      hp: 39,
      hp_current: 31,
      hp_temp: 5,
      conditions: ['prone'],
    });
    const done = await store.writePlayers([
      change(combatant('Wren.md', 31), combatant('Wren.md', 26)),
    ]);
    expect(disk.get('Wren.md')).toMatchObject({
      hp_current: 26,
      hp_temp: 5,
      conditions: ['prone'],
    });
    // The key of what the note holds now, so the view knows it differs from what it sent.
    expect(done.get('Wren.md')).toEqual({
      changed: true,
      key: JSON.stringify([26, 5, 0, 0, ['prone']]),
    });
    // A condition the fight removed leaves the note; one it never had stays.
    const poisoned = combatant('Wren.md', 26, { conditions: [{ name: 'poisoned', rounds: 2 }] });
    disk.set('Wren.md', { type: 'character', hp: 39, conditions: ['poisoned', 'prone'] });
    await store.writePlayers([change(poisoned, combatant('Wren.md', 26))]);
    expect(disk.get('Wren.md')).toEqual({ type: 'character', hp: 39, conditions: ['prone'] });
  });

  it('tells whether a character note holds play values (a fight after C4)', () => {
    const { store } = stand({
      'Wren.md': { type: 'character', hp: 39, conditions: ['prone'] },
      'Dagny.md': { type: 'character', hp: 71 },
      'Mira.md': { type: 'npc', hp: 20, hp_current: 3 },
    });
    expect(store.played('Wren.md')).toBe(true);
    expect(store.played('Dagny.md')).toBe(false);
    expect(store.played('Mira.md')).toBe(false);
  });
});

describe('the battle store and a fight edited by hand (E1)', () => {
  const thug = (id: string, hp: number): Combatant =>
    combatant('', hp, { name: 'Thug', id, path: null, pc: false, side: 'enemy', maxHp: 32 });
  const fight = (hp: number): Fight => ({
    round: 1,
    turn: 'Thug 1',
    combatants: [thug('Thug 1', hp)],
  });
  const broken = '| 10 | Thug 2 | twelve/32 | 12 |  |';
  const note = (hp: number) =>
    withCombat('# Ambush\n', [
      '',
      'Round 1 · Turn: Thug 1',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      `| 10 | Thug 1 | ${hp}/32 | 12 |  |`,
      broken,
      '',
    ]);

  it('reads the rows it cannot read along with the fight', async () => {
    const { store } = stand({ 'Ambush.md': { party: false } }, { 'Ambush.md': note(32) });
    const { table, unread } = await store.load('Ambush.md');
    expect(table?.rows.map((r) => r.id)).toEqual(['Thug 1']);
    expect(unread).toEqual([broken]);
    expect((await store.load('Gone.md')).unread).toEqual([]);
  });

  it('keeps an unreadable row as typed and writes only over what the tab knew', async () => {
    const texts = { 'Ambush.md': note(32) };
    const { store } = stand({ 'Ambush.md': { party: false } }, texts);
    const known = tableKey(readCombat(note(32)));
    expect(await store.save('Ambush.md', fight(20), false, known)).toBe('written');
    expect(texts['Ambush.md']).toContain(`| 10 | Thug 1 | 20/32 | 12 |  |\n${broken}\n`);
    const written = tableKey(readCombat(texts['Ambush.md']));
    expect(await store.save('Ambush.md', fight(20), false, written)).toBe('same');
    // A hand edit the tab has not seen yet is not written over.
    texts['Ambush.md'] = note(5);
    expect(await store.save('Ambush.md', fight(15), false, written)).toBe('changed');
    expect(texts['Ambush.md']).toBe(note(5));
    // Without a known table it writes.
    expect(await store.save('Ambush.md', fight(15), false)).toBe('written');
    expect(texts['Ambush.md']).toContain('| Thug 1 | 15/32 |');
  });
});

describe('the battle store reads a note as a fighter (characterisation, Q2)', () => {
  // Every note of the frozen example notes a fight can take in: characters, NPCs, monsters, stat
  // blocks. A frozen copy, so that editing the example vault changes nothing here.
  const combatantNotes = loadFrozenVault().filter(
    (n) =>
      ['character', 'npc', 'monster'].includes(String(n.frontmatter?.type)) ||
      readFrozenNote(n.path).includes('```dnd5e-statblock'),
  );

  it('reads every combatant note of the frozen example notes', async () => {
    const { store } = stand(
      Object.fromEntries(combatantNotes.map((n) => [n.path, n.frontmatter ?? {}])),
      Object.fromEntries(combatantNotes.map((n) => [n.path, readFrozenNote(n.path)])),
    );
    const read: Record<string, unknown> = {};
    for (const n of combatantNotes) {
      read[n.path] = await store.fighter(n.path.replace(/\.md$/, ''), 'Fight.md');
    }
    expect(combatantNotes.length).toBeGreaterThan(15);
    expect(read).toMatchSnapshot();
  });

  it('falls back field by field: frontmatter, stat block, defaults', async () => {
    const block = (yaml: string) => `\`\`\`dnd5e-statblock\n${yaml}\n\`\`\`\n`;
    const { store } = stand(
      {
        'Bare.md': {},
        'Strings.md': { hp: ' 12 ', ac: '14', initiative: '-1', tags: ['pc'] },
        'Junk.md': { hp: 'many', ac: true, initiative: null, tags: 'pc' },
        'Zero.md': { type: 'character', hp: 0 },
        'Block.md': { type: 'npc' },
        'Broken.md': { type: 'npc' },
        'NoCr.md': { type: 'npc', hp: 5 },
      },
      {
        'Block.md': block('name: Block\nac: 11\nhp: 9\nstats: [10, 7, 10, 10, 10, 10]\ncr: 2'),
        'Broken.md': block('name: [unclosed'),
        'NoCr.md': block('name: NoCr\nac: 10'),
      },
    );
    const read: Record<string, unknown> = {};
    for (const name of ['Bare', 'Strings', 'Junk', 'Zero', 'Block', 'Broken', 'NoCr']) {
      read[name] = await store.fighter(name, 'Fight.md');
    }
    expect(read).toMatchSnapshot();
  });
});

describe('the battle store and stat block notes (final review K5 M8)', () => {
  it('takes the initiative a stat block carries over the Dexterity modifier', async () => {
    const block = 'name: Mire Hound\nac: 13\nhp: 22\nstats: [12, 18, 12, 3, 12, 6]\ncr: "1/2"';
    const note = (yaml: string) => `# Mire Hound\n\n\`\`\`dnd5e-statblock\n${yaml}\n\`\`\`\n`;
    const { store } = stand(
      { 'Mire Hound.md': { type: 'monster' }, 'Bog Wisp.md': { type: 'monster' } },
      { 'Mire Hound.md': note(`${block}\ninitiative: 7`), 'Bog Wisp.md': note(block) },
    );
    expect((await store.fighter('Mire Hound', 'Fight.md'))?.initBonus).toBe(7);
    expect((await store.fighter('Bog Wisp', 'Fight.md'))?.initBonus).toBe(4);
  });
});

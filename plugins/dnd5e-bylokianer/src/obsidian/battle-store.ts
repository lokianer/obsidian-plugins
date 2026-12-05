// The Battle tab's adapter to the vault: lists the campaign's encounter notes, turns an encounter's
// combatants into fighters — the party from the campaign, notes by their frontmatter or stat block,
// monsters from the Monster Manual, inline ones as written — and keeps the running fight in the
// note's `## Combat` section through vault.process.

import { parseYaml, type Plugin, TFile } from 'obsidian';

import { addMonsterEntry, type CombatantSpec, readEncounter, type Side } from '../battle/encounter';
import type { Fight, Fighter, PlayerChange } from '../battle/fight';
import {
  readCombat,
  type Table,
  tableKey,
  unreadRows,
  withFight,
  withoutCombat,
} from '../battle/table';
import { inCampaign, typeOf } from '../campaign/scope';
import { characterStart, fightChange, hasPlay, noteKey, playChange } from '../character/play-note';
import { PARTY } from '../factions/discover';
import { monsterName } from '../monsters/meta';
import type { SrdMonster } from '../monsters/model';
import {
  experience,
  findStatblocks,
  modifier,
  parseStatblock,
  type Statblock,
} from '../npc/statblock';
import type { WorldCache } from './world-cache';

/** What a write of the fight did to the encounter note. */
export type Saved = 'written' | 'same' | 'changed';

export interface EncounterInfo {
  path: string;
  title: string;
}

/** A character of the campaign's party, for the encounter builder; level null when unwritten. */
export interface PartyMember {
  name: string;
  level: number | null;
}

/** What the Battle tab needs from the vault. */
export interface BattleSource {
  encounters(): Promise<EncounterInfo[]>;
  /**
   * The fighters an encounter lists (with the party), the fight its note holds, if any, and the
   * table lines of that fight no row reads from.
   */
  load(path: string): Promise<{ fighters: Fighter[]; table: Table | null; unread: string[] }>;
  /**
   * Writes the fight to the note's `## Combat`, around the rows it cannot read. With `known` (the
   * `tableKey` the tab last knew the note to hold), a note whose table is another (a hand edit the
   * tab has not seen yet) is left as it is: `changed`. `same` when the note held it already.
   */
  save(path: string, fight: Fight, ended: boolean, known?: string): Promise<Saved>;
  /** Removes the fight (its `## Combat` section) from the encounter note. */
  clear(path: string): Promise<void>;
  /** The stat block shown on a combatant's card: its monster's, or its note's first. */
  statblock(fighter: Fighter): Promise<Statblock | null>;
  /**
   * A combatant by name, joining mid-fight: a monster of the Monster Manual (English or German
   * name), else a note linked from the encounter; null when the name is neither.
   */
  fighter(name: string, encounter: string): Promise<Fighter | null>;
  /**
   * Writes what a change did to combatants into their character notes: only the values that
   * differ between before and after, against the note as it is when written. Resolves with each
   * written note's `noteKey` afterwards and whether the write changed it.
   */
  writePlayers(changes: PlayerChange[]): Promise<Map<string, { key: string; changed: boolean }>>;
  /**
   * A character note's values now, for a running fight, its `hp` the maximum (else `max`); null
   * for a missing note or one that is not a character note.
   */
  play(path: string, max: number): NonNullable<Fighter['start']> | null;
  /** Whether a character note holds any value a fight keeps (it played since C4). */
  played(path: string): boolean;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
  return Number.isFinite(n) ? n : null;
};

export class BattleStore implements BattleSource {
  constructor(
    private readonly plugin: Plugin,
    private readonly cache: WorldCache,
    private readonly monsters: () => Promise<readonly SrdMonster[]>,
  ) {}

  async encounters(): Promise<EncounterInfo[]> {
    const { vault, metadataCache } = this.plugin.app;
    const { campaign } = await this.cache.get();
    return vault
      .getMarkdownFiles()
      .filter((f) => campaign === null || inCampaign(campaign, f.path))
      .filter((f) => typeOf(metadataCache.getFileCache(f)?.frontmatter) === 'encounter')
      .map((f) => ({ path: f.path, title: f.basename }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** The campaign's party with the `level` of each character's note. */
  async party(): Promise<PartyMember[]> {
    const { vault, metadataCache } = this.plugin.app;
    const world = await this.cache.get();
    const members: PartyMember[] = [];
    for (const e of world.entities.values()) {
      if (e.kind !== 'character' || e.parent !== PARTY || e.notePath === null) continue;
      const file = vault.getFileByPath(e.notePath);
      if (file === null) continue;
      const level = num(metadataCache.getFileCache(file)?.frontmatter?.level);
      members.push({ name: file.basename, level });
    }
    return members.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** One more of a monster in an encounter note's `combatants`. */
  async addToEncounter(path: string, monster: string): Promise<void> {
    const file = this.plugin.app.vault.getFileByPath(path);
    if (file === null) return;
    await this.plugin.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      fm.combatants = addMonsterEntry(fm.combatants, monster);
    });
  }

  async load(
    path: string,
  ): Promise<{ fighters: Fighter[]; table: Table | null; unread: string[] }> {
    const { vault, metadataCache } = this.plugin.app;
    const file = vault.getFileByPath(path);
    if (file === null) return { fighters: [], table: null, unread: [] };
    const spec = readEncounter(metadataCache.getFileCache(file)?.frontmatter);
    const fighters: Fighter[] = [];
    const party = new Set<string>();
    if (spec.party) {
      const world = await this.cache.get();
      for (const e of world.entities.values()) {
        if (e.kind !== 'character' || e.parent !== PARTY || e.notePath === null) continue;
        const pc = vault.getFileByPath(e.notePath);
        if (pc === null) continue;
        party.add(pc.path);
        fighters.push({ ...(await this.fromNote(pc, 'party')), pc: true });
      }
    }
    for (const s of spec.combatants) {
      for (const f of await this.resolve(s, file, party)) fighters.push(f);
    }
    const text = await vault.cachedRead(file);
    return { fighters, table: readCombat(text), unread: unreadRows(text) };
  }

  async save(path: string, fight: Fight, ended: boolean, known?: string): Promise<Saved> {
    const file = this.plugin.app.vault.getFileByPath(path);
    if (file === null) return 'same';
    let saved: Saved = 'same';
    await this.plugin.app.vault.process(file, (text) => {
      if (known !== undefined && tableKey(readCombat(text)) !== known) {
        saved = 'changed';
        return text;
      }
      const next = withFight(text, fight, ended);
      if (next !== text) saved = 'written';
      return next;
    });
    return saved;
  }

  async clear(path: string): Promise<void> {
    const file = this.plugin.app.vault.getFileByPath(path);
    if (file !== null) await this.plugin.app.vault.process(file, withoutCombat);
  }

  async statblock(fighter: Fighter): Promise<Statblock | null> {
    if (fighter.monster !== null) {
      const m = (await this.monsters()).find((x) => x.index === fighter.monster);
      return m === undefined ? null : parseStatblock(parseYaml(m.yaml));
    }
    if (fighter.path === null) return null;
    const file = this.plugin.app.vault.getFileByPath(fighter.path);
    if (file === null) return null;
    const found = findStatblocks(await this.plugin.app.vault.cachedRead(file))[0];
    if (found === undefined) return null;
    try {
      return parseStatblock(parseYaml(found.source));
    } catch {
      return null;
    }
  }

  async fighter(name: string, encounter: string): Promise<Fighter | null> {
    const m = await this.monster(name);
    if (m !== undefined) return fromMonster(m, null, 'enemy');
    const file = this.plugin.app.metadataCache.getFirstLinkpathDest(name.trim(), encounter);
    if (!(file instanceof TFile) || file.extension !== 'md') return null;
    const tags: unknown = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter?.tags;
    const pc = Array.isArray(tags) && tags.map(String).includes('pc');
    return this.fromNote(file, pc ? 'party' : 'enemy');
  }

  async writePlayers(
    changes: PlayerChange[],
  ): Promise<Map<string, { key: string; changed: boolean }>> {
    const { vault, fileManager } = this.plugin.app;
    const done = new Map<string, { key: string; changed: boolean }>();
    for (const { before, after } of changes) {
      const file = after.path === null ? null : vault.getFileByPath(after.path);
      if (file === null) continue;
      await fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        const changed = playChange(fm, (s) => fightChange(s, before, after));
        const now = values(fm, after.maxHp);
        if (now !== undefined) done.set(file.path, { key: noteKey(now, after.maxHp), changed });
      });
    }
    return done;
  }

  play(path: string, max: number): NonNullable<Fighter['start']> | null {
    const file = this.plugin.app.vault.getFileByPath(path);
    if (file === null) return null;
    return values(this.plugin.app.metadataCache.getFileCache(file)?.frontmatter, max) ?? null;
  }

  played(path: string): boolean {
    const file = this.plugin.app.vault.getFileByPath(path);
    return file !== null && hasPlay(this.plugin.app.metadataCache.getFileCache(file)?.frontmatter);
  }

  private async monster(name: string): Promise<SrdMonster | undefined> {
    const key = name.trim().toLowerCase();
    return (await this.monsters()).find(
      (x) =>
        x.name.toLowerCase() === key ||
        monsterName(x, 'de').toLowerCase() === key ||
        // `fraif/drow-priestess-of-lolth`: the encounter builder's key for a name in both rule sets
        (x.source !== undefined && x.index === key),
    );
  }

  /** One encounter entry as fighters, `count` of them in a group. */
  private async resolve(s: CombatantSpec, from: TFile, party: Set<string>): Promise<Fighter[]> {
    const { metadataCache } = this.plugin.app;
    let one: Fighter;
    if (s.kind === 'note') {
      const file = metadataCache.getFirstLinkpathDest(s.link, from.path);
      if (file instanceof TFile) {
        // The party joined already.
        if (party.has(file.path)) return [];
        one = await this.fromNote(file, s.side ?? 'enemy');
      } else {
        one = plain(s.link, s.side ?? 'enemy');
      }
    } else if (s.kind === 'monster') {
      const m = await this.monster(s.monster);
      one =
        m === undefined
          ? plain(s.name ?? s.monster, s.side ?? 'enemy')
          : fromMonster(m, s.name, s.side ?? 'enemy');
    } else {
      one = {
        ...plain(s.name, s.side ?? 'enemy'),
        ac: s.ac,
        maxHp: Math.max(1, s.hp ?? 1),
        initBonus: s.initiative ?? 0,
      };
    }
    const group = s.count > 1 ? one.name : one.group;
    return Array.from({ length: s.count }, () => ({ ...one, group }));
  }

  /** A character or NPC note: its frontmatter's ac / hp / initiative, else its stat block's. */
  private async fromNote(file: TFile, side: Side): Promise<Fighter> {
    const fm = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
    const block = await this.statblock({ ...plain(file.basename, side), path: file.path });
    const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
    const { ac, maxHp, initBonus, dex, xp } = noteNumbers(fm, block);
    const start = characterStart(fm, maxHp);
    return {
      name: file.basename,
      side,
      pc: side === 'party' || tags.includes('pc'),
      ac,
      maxHp,
      initBonus,
      dex,
      path: file.path,
      monster: null,
      xp,
      group: null,
      // A character note starts where it left off; an NPC note never has a start.
      ...(start === undefined ? {} : { start }),
    };
  }
}

/** A note's numbers in a fight: its frontmatter's, else its stat block's, else the defaults. */
function noteNumbers(fm: Record<string, unknown>, block: Statblock | null) {
  const dex = block?.stats?.[1] ?? 10;
  return {
    ac: num(fm.ac) ?? block?.ac ?? null,
    maxHp: Math.max(1, num(fm.hp) ?? block?.hp ?? 1),
    initBonus: num(fm.initiative) ?? block?.initiative ?? modifier(dex),
    dex,
    xp: block?.cr == null ? null : experience(block.cr),
  };
}

/** A character note's values in a fight, its `hp` the maximum (else `max`). */
const values = (fm: Record<string, unknown> | undefined, max: number) =>
  characterStart(fm, Math.max(1, num(fm?.hp) ?? max));

const plain = (name: string, side: Side): Fighter => ({
  name,
  side,
  pc: false,
  ac: null,
  maxHp: 1,
  initBonus: 0,
  dex: 10,
  path: null,
  monster: null,
  xp: null,
  group: null,
});

/** A monster of the Monster Manual as a fighter; its name groups the ones added one by one. */
export function fromMonster(m: SrdMonster, name: string | null, side: Side): Fighter {
  const block = parseStatblock(parseYaml(m.yaml));
  const dex = block.stats?.[1] ?? 10;
  return {
    name: name ?? m.name,
    side,
    pc: false,
    ac: m.ac,
    maxHp: Math.max(1, m.hp),
    initBonus: m.initiative ?? modifier(dex),
    dex,
    path: m.path ?? null,
    monster: m.index,
    xp: experience(m.cr),
    group: name ?? m.name,
  };
}

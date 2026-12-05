import { readFileSync } from 'node:fs';

import { parseYaml } from 'obsidian';
import { describe, expect, it } from 'vitest';

import { BOOKS, type BookKey, isBookKey } from '../src/catalogue/books';
import { catalogueSlug } from '../src/catalogue/library';
import { withMonsterLibrary } from '../src/catalogue/merge';
import { catalogueMonsters } from '../src/catalogue/data';
import { srdMonsters } from '../src/monsters/data';
import { filterMonsters, NO_FILTERS, readFilters } from '../src/monsters/filter';
import { encounterName, monsterName } from '../src/monsters/meta';
import type { SrdMonster } from '../src/monsters/model';
import { fromMonster } from '../src/obsidian/battle-store';
import { modifier, parseStatblock, proficiencyBonus } from '../src/npc/statblock';

/** The SRD 5.2.1 monsters' official names, English and German. */
const srd52Names = (): { en: string; de: string }[] =>
  JSON.parse(
    readFileSync(
      new URL('../scripts/catalogue/data/srd52-monster-names.json', import.meta.url),
      'utf8',
    ),
  ) as { en: string; de: string }[];

/** A stat block is YAML that reads as a mapping with a name. */
const parses = (yaml: string): boolean => {
  try {
    const v: unknown = parseYaml(yaml);
    return typeof v === 'object' && v !== null && 'name' in v;
  } catch {
    return false;
  }
};

// Invented monsters: no text from any book.
const gloom: SrdMonster = {
  index: 'mm14/gloom-lantern',
  name: 'Gloom Lantern',
  nameDe: 'Düsterlaterne',
  cr: '3',
  type: 'aberration',
  size: 'Medium',
  ac: 15,
  hp: 45,
  moves: ['fly'],
  legendary: false,
  spellcaster: false,
  rules: '2014',
  source: 'mm14',
  summary: {
    en: 'A floating lamp that drinks light.',
    de: 'Eine schwebende Lampe, die Licht trinkt.',
  },
  yaml: 'name: "Gloom Lantern"\nsize: Medium\ntype: "aberration"\nac: 15\nhp: 45\nstats: [10, 14, 16, 8, 12, 6]\ncr: "3"',
};
const ember: SrdMonster = {
  ...gloom,
  index: 'fraif/ember-moth',
  name: 'Ember Moth',
  nameDe: 'Glutmotte',
  rules: '2024',
  source: 'fraif',
};
const srd: SrdMonster = {
  ...gloom,
  index: 'gloom-hound',
  name: 'Gloom Hound',
  rules: undefined,
  source: undefined,
  nameDe: undefined,
  summary: undefined,
};
const own: SrdMonster = {
  ...srd,
  index: 'own:Monsters/Gloom.md',
  name: 'Gloom',
  path: 'Monsters/Gloom.md',
};

describe('catalogue monsters', () => {
  it('names a catalogue monster in German by its nameDe and finds it by that name', () => {
    expect(monsterName(gloom, 'de')).toBe('Düsterlaterne');
    expect(monsterName(gloom, 'en')).toBe('Gloom Lantern');
    const found = filterMonsters([gloom, ember], { ...NO_FILTERS, query: 'düster' }, (m) => m.name);
    expect(found.map((m) => m.index)).toEqual(['mm14/gloom-lantern']);
  });

  it('filters by rule set and book; own monsters pass every rule set', () => {
    const all = [gloom, ember, srd, own];
    const names = (f: Partial<typeof NO_FILTERS>) =>
      filterMonsters(all, { ...NO_FILTERS, ...f }, (m) => m.name).map((m) => m.index);
    expect(names({ rules: ['2024'] })).toEqual(['fraif/ember-moth', 'own:Monsters/Gloom.md']);
    expect(names({ rules: ['2014'] })).toEqual([
      'own:Monsters/Gloom.md',
      'gloom-hound',
      'mm14/gloom-lantern',
    ]);
    expect(names({ sources: ['srd'] })).toEqual(['gloom-hound']);
    expect(names({ sources: ['fraif'] })).toEqual(['fraif/ember-moth']);
  });

  it('finds a reprint under every book that printed it', () => {
    const reprint: SrdMonster = { ...gloom, reprints: ['vgm'] };
    const names = (f: Partial<typeof NO_FILTERS>) =>
      filterMonsters([srd, reprint], { ...NO_FILTERS, ...f }, (m) => m.name).map((m) => m.index);
    expect(names({ sources: ['vgm'] })).toEqual(['mm14/gloom-lantern']);
    expect(names({ sources: ['mm14'] })).toEqual(['mm14/gloom-lantern']);
    expect(names({ sources: ['ggr'] })).toEqual([]);
  });

  it('reads old filters without rule set or book, and drops unknown values', () => {
    expect(readFilters({ query: 'x' }).rules).toEqual([]);
    const read = readFilters({
      rules: ['2024', '1999'],
      sources: ['mpmm', 'toString', 'xge', 'srd'],
    });
    expect(read.rules).toEqual(['2024']);
    expect(read.sources).toEqual(['mpmm', 'srd']);
  });

  it('takes the full stat block from a library section, only for catalogue monsters', () => {
    const block =
      'name: "Gloom Lantern"\nac: 15\nhp: 45\nactions:\n  - name: "Dim"\n    desc: "It dims."';
    const sections = new Map([
      ['mm14/gloom-lantern', { text: `Lore.\n\n\`\`\`statblock\n${block}\n\`\`\`\n`, higher: '' }],
      ['gloom-hound', { text: '```statblock\nname: x\n```', higher: '' }],
      ['fraif/ember-moth', { text: 'No block here.', higher: '' }],
    ]);
    const [g, e, s] = withMonsterLibrary([gloom, ember, srd], sections, parses);
    expect(g?.yaml).toBe(block);
    expect(g?.fromLibrary).toBe(true);
    expect(e).toBe(ember);
    expect(s).toBe(srd);
    expect((parseYaml(g?.yaml ?? '') as { actions: unknown[] }).actions).toHaveLength(1);
  });

  it('takes the full block from an older book a reprint replaced', () => {
    const reprint: SrdMonster = {
      ...gloom,
      index: 'mpmm/gloom-lantern',
      source: 'mpmm',
      reprints: ['mm14'],
    };
    const sections = new Map([
      [
        'mm14/gloom-lantern',
        { text: ['```statblock', 'name: "Gloom Lantern"', '```'].join('\n'), higher: '' },
      ],
    ]);
    const [r] = withMonsterLibrary([reprint], sections, parses);
    expect(r?.fromLibrary).toBe(true);
    expect(r?.libraryFrom).toBe('mm14');
    const own = new Map([...sections].map(([, v]) => ['mpmm/gloom-lantern', v] as const));
    expect(withMonsterLibrary([reprint], own, parses)[0]?.libraryFrom).toBeUndefined();
  });

  it('writes a monster into an encounter by name, by key only when two share the name', () => {
    const twin: SrdMonster = { ...ember, index: 'fraif/gloom-lantern', name: 'Gloom Lantern' };
    expect(encounterName(ember, [gloom, ember, srd])).toBe('Ember Moth');
    expect(encounterName(twin, [gloom, twin])).toBe('fraif/gloom-lantern');
  });

  it('keeps the short block when the library block is not a stat block', () => {
    const sections = new Map([
      ['mm14/gloom-lantern', { text: '```statblock\nname: "x\n  - [\n```', higher: '' }],
      ['fraif/ember-moth', { text: '```statblock\njust a line\n```', higher: '' }],
    ]);
    const [g, e] = withMonsterLibrary([gloom, ember], sections, parses);
    expect(g).toBe(gloom);
    expect(e).toBe(ember);
  });
});

describe('the monster catalogue', () => {
  it('has unique keys, a book and rule set, two summaries and a stat block that parses', () => {
    const keys = new Set(catalogueMonsters().map((m) => m.index));
    expect(keys.size).toBe(catalogueMonsters().length);
    for (const m of catalogueMonsters()) {
      expect(m.index).toBe(`${m.source}/${catalogueSlug(m.name)}`);
      expect(m.source !== undefined && isBookKey(m.source)).toBe(true);
      expect(m.rules).toBe(BOOKS[m.source as BookKey].rules);
      expect(m.summary?.en.length).toBeGreaterThan(20);
      expect(m.summary?.de.length).toBeGreaterThan(20);
      const block = parseStatblock(parseYaml(m.yaml));
      // A summoned block prints no challenge rating and may scale its hit points.
      const cr = m.cr === '—' ? null : m.cr;
      const hp = m.hp === 0 ? null : m.hp;
      expect([block.name, block.ac, block.hp, block.cr]).toEqual([m.name, m.ac, hp, cr]);
      expect(block.actions).toEqual([]);
    }
  });

  it('holds no SRD monster in a 2014 book and no German name of another SRD monster', () => {
    const srd51 = new Map(srdMonsters().map((m) => [m.name.toLowerCase(), monsterName(m, 'de')]));
    const srd51De = new Set([...srd51.values()].map((de) => de.toLowerCase()));
    const wrong = catalogueMonsters()
      .filter((m) => m.rules === '2014')
      .filter((m) => {
        if (srd51.has(m.name.toLowerCase())) return true;
        return srd51De.has((m.nameDe ?? '').toLowerCase());
      });
    expect(wrong.map((m) => `${m.index}: ${m.nameDe}`)).toEqual([]);
  });

  it('names a 2024 monster in SRD 5.2.1 by its official German name', () => {
    const srd52 = new Map(srd52Names().map(({ en, de }) => [en.toLowerCase(), de] as const));
    const srd52De = new Set([...srd52.values()].map((de) => de.toLowerCase()));
    const wrong = catalogueMonsters()
      .filter((m) => m.rules === '2024')
      .filter((m) => {
        const official = srd52.get(m.name.toLowerCase());
        if (official !== undefined) return m.nameDe !== official;
        return srd52De.has((m.nameDe ?? '').toLowerCase());
      });
    expect(wrong.map((m) => `${m.index}: ${m.nameDe}`)).toEqual([]);
  });

  it('gives no 2024 monster the German name of a different SRD 5.1 monster (final review K5 m3)', () => {
    // SRD 5.2.1 renamed these (poisonous to venomous, sea horse to seahorse); their German name
    // is the one of their SRD 5.1 self, so a German line finds that one, by design.
    const renamed = new Set([
      'mm25/giant-seahorse',
      'mm25/giant-venomous-snake',
      'mm25/seahorse',
      'mm25/swarm-of-venomous-snakes',
      'mm25/venomous-snake',
    ]);
    const srd51 = new Map(srdMonsters().map((m) => [monsterName(m, 'de').toLowerCase(), m]));
    const clash = catalogueMonsters()
      .filter((m) => m.rules === '2024' && !renamed.has(m.index))
      .map((m) => [m, srd51.get(monsterName(m, 'de').toLowerCase())] as const)
      .filter(
        ([m, other]) => other !== undefined && other.name.toLowerCase() !== m.name.toLowerCase(),
      )
      .map(([m, other]) => `${m.index} = ${other?.index}: ${monsterName(m, 'de')}`);
    expect(clash).toEqual([]);
  });

  it('lists no name twice within a rule set, in English or in German', () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const m of catalogueMonsters()) {
      for (const [lang, name] of [
        ['en', m.name],
        ['de', m.nameDe ?? m.name],
      ] as const) {
        const key = `${m.rules}:${lang}:${name.toLowerCase()}`;
        const other = seen.get(key);
        if (other !== undefined) clash.push(`${other} / ${m.index}: ${name}`);
        else seen.set(key, m.index);
      }
    }
    expect(clash).toEqual([]);
  });

  it('joins a fight with its printed initiative, else its Dexterity modifier', () => {
    expect(fromMonster({ ...ember, initiative: 7 }, null, 'enemy').initBonus).toBe(7);
    expect(fromMonster(gloom, null, 'enemy').initBonus).toBe(2);
  });

  it('prints an initiative for every 2025 monster that is its Dexterity modifier plus 0, PB or 2 x PB', () => {
    // The book prints these so; each was checked against its page image.
    const printedSo: Record<string, number> = {
      'mm25/archmage': 7,
      'mm25/performer-legend': 10,
      'mm25/performer-maestro': 8,
      'mm25/swarm-of-lemures': -2,
      'mm25/thri-kreen-psion': 6,
    };
    const mm25 = catalogueMonsters().filter((m) => m.source === 'mm25');
    expect(mm25.filter((m) => !Number.isInteger(m.initiative))).toEqual([]);
    const wrong = mm25.filter((m) => {
      const pinned = printedSo[m.index];
      if (pinned !== undefined) return m.initiative !== pinned;
      const block = parseStatblock(parseYaml(m.yaml));
      const pb = proficiencyBonus(m.cr) ?? 0;
      const diff = (m.initiative ?? NaN) - modifier(block.stats?.[1] ?? 10);
      return ![0, pb, 2 * pb].includes(diff);
    });
    expect(wrong.map((m) => `${m.index}: ${m.initiative}`)).toEqual([]);
    expect(Object.keys(printedSo).every((k) => mm25.some((m) => m.index === k))).toBe(true);
  });
});

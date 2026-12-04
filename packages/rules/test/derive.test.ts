import { describe, expect, it } from 'vitest';

import fixture from '../data/fixture/fixture.json';
import { type Character, derive, loadRules, type RulesData, SRD_52 } from '../src/index';
import { heldValues } from '../src/collect';

const rules = loadRules([fixture as RulesData]);

/** A level-4 tester: background +2 str +1 con, athletics expertise, ASI str +2, no subclass yet. */
function tester(): Character {
  return {
    rules: '2024',
    species: 'fixture-folk',
    background: 'fixture-bg',
    abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    choices: { 'fixture-bg-abilities/abilities': ['str', 'str', 'con'] },
    levels: [
      {
        class: 'tester',
        hp: 'max',
        choices: { 'tester-core/skills': ['athletics', 'perception'] },
      },
      { class: 'tester', hp: 'average', choices: { 'tester-expertise/skills': ['athletics'] } },
      { class: 'tester', hp: 'average', choices: {} },
      {
        class: 'tester',
        hp: 'average',
        choices: {
          'tester-asi/feat': ['ability-score-improvement'],
          'asi/abilities': ['str', 'str'],
        },
      },
    ],
    inventory: [],
    bonuses: [],
  };
}

describe('derive', () => {
  it('adds the background and the ASI to the scores', () => {
    const sheet = derive(tester(), rules);
    expect(sheet.abilities.str).toEqual({ score: 19, modifier: 4 });
    expect(sheet.abilities.con).toEqual({ score: 14, modifier: 2 });
    expect(sheet.level).toBe(4);
    expect(sheet.classes).toEqual([{ id: 'tester', level: 4, subclass: null }]);
  });

  it('never raises a score past 20', () => {
    const c = tester();
    c.abilities.str = 18;
    expect(derive(c, rules).abilities.str.score).toBe(20);
  });

  it('gives saves with their sources', () => {
    const sheet = derive(tester(), rules);
    expect(sheet.proficiency).toBe(2);
    expect(sheet.saves.str).toEqual({
      total: 6,
      proficient: true,
      sources: [
        { label: 'str', value: 4 },
        { label: 'proficiency', value: 2 },
      ],
    });
    expect(sheet.saves.dex.total).toBe(2);
  });

  it('counts hit points by level, and per-level grants', () => {
    expect(derive(tester(), rules).hp.total).toBe(12 + 3 * 8);
    const c = tester();
    c.levels[2]!.choices = { 'tester-subclass/subclass': ['tester/tough'] };
    const sheet = derive(c, rules);
    expect(sheet.hp.total).toBe(12 + 3 * 8 + 4);
    expect(sheet.classes[0]!.subclass).toBe('tester/tough');
  });

  it('ranks skills: proficiency, expertise, half proficiency elsewhere', () => {
    const sheet = derive(tester(), rules);
    expect(sheet.skills.athletics).toMatchObject({ total: 8, rank: 2 });
    expect(sheet.skills.perception).toMatchObject({ total: 2, rank: 1 });
    expect(sheet.skills.insight).toMatchObject({ total: 2, rank: 1 });
    expect(sheet.skills.arcana).toMatchObject({ total: 3, rank: 1 });
    expect(sheet.skills.stealth).toMatchObject({ total: 3, rank: 0.5 });
    expect(sheet.passive.perception).toBe(12);
  });

  it('adds a feat to initiative, the species to speed and senses', () => {
    const sheet = derive(tester(), rules);
    expect(sheet.initiative.total).toBe(4);
    expect(sheet.speed).toBe(30);
    expect(sheet.senses).toEqual([{ id: 'darkvision', range: 60 }]);
  });

  it('names what is not chosen yet and what it does not know, without throwing', () => {
    expect(derive(tester(), rules).missing).toEqual(['level 3: tester-subclass/subclass']);
    const c = tester();
    c.levels[2]!.choices = { 'tester-subclass/subclass': ['tester/nope'] };
    c.levels.push({ class: 'wizard', hp: 'average', choices: {} });
    const sheet = derive(c, rules);
    expect([...sheet.unknown].sort()).toEqual(['tester/nope', 'wizard']);
    expect(sheet.abilities.str.score).toBe(19);
  });
});

describe('growing choices stored per level as the increment', () => {
  const srd = loadRules([SRD_52]);
  const INV = 'warlock-eldritch-invocations/invocations';
  const inv = (n: number) =>
    ['agonizing-blast', 'armor-of-shadows', 'ascendant-step', 'devils-sight', 'devouring-blade']
      .slice(0, n)
      .map((o) => `warlock-invocation-${o}`);
  const hero = (cls: string, count: number, choices: Record<string, string[]>[]): Character => ({
    rules: '2024',
    species: 'human',
    background: 'soldier',
    abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 },
    choices: {},
    levels: Array.from({ length: count }, (_, i) => ({
      class: cls,
      hp: i === 0 ? 'max' : 'average',
      choices: choices[i] ?? {},
    })),
    inventory: [],
    bonuses: [],
  });
  const options = (c: Character) =>
    derive(c, srd).features.filter((f) => f.id.startsWith('warlock-invocation-'));
  const short = (c: Character) => derive(c, srd).missing.filter((m) => m.includes('invocations'));
  const all = inv(5);

  it('reads growing choices spread over the levels', () => {
    const c = hero('warlock', 5, [
      { [INV]: all.slice(0, 1) },
      { [INV]: all.slice(1, 3) },
      {},
      {},
      { [INV]: all.slice(3, 5) },
    ]);
    expect(options(c)).toHaveLength(5);
    expect(short(c)).toEqual([]);
  });

  it('reports a short increment at its level', () => {
    const c = hero('warlock', 5, [{ [INV]: all.slice(0, 1) }, { [INV]: all.slice(1, 3) }]);
    expect(short(c)).toEqual([`level 5: ${INV}`]);
  });

  it('accepts all growing choices at the first level', () => {
    const c = hero('warlock', 5, [{ [INV]: all }]);
    expect(options(c)).toHaveLength(5);
    expect(short(c)).toEqual([]);
  });

  it('reads weapon mastery spread over levels', () => {
    const M = 'fighter-weapon-mastery/mastery';
    const c = hero('fighter', 4, [
      { [M]: ['club', 'dagger', 'greatclub'] },
      {},
      {},
      { [M]: ['longsword'] },
    ]);
    expect(derive(c, srd).missing.filter((m) => m.includes('mastery'))).toEqual([]);
    expect(derive(c, srd).masteries).toEqual(['club', 'dagger', 'greatclub', 'longsword']);
  });
});

describe('the languages of a new character', () => {
  const srd = loadRules([SRD_52]);
  const wren = (languages: string[]): Character => ({
    rules: '2024',
    species: 'halfling',
    background: 'criminal',
    abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 },
    choices: {
      'criminal-ability-scores/abilities': ['dex', 'dex', 'con'],
      ...(languages.length > 0 ? { 'origin-languages/languages': languages } : {}),
    },
    levels: [{ class: 'bard', hp: 'max', choices: {} }],
    inventory: [],
    bonuses: [],
  });
  const missing = (c: Character) =>
    derive(c, srd).missing.filter((m) => m.includes('origin-languages'));

  it('asks for two languages until they are chosen', () => {
    expect(missing(wren([]))).toEqual(['origin-languages/languages']);
    expect(missing(wren(['elvish']))).toEqual(['origin-languages/languages']);
    expect(missing(wren(['elvish', 'halfling']))).toEqual([]);
  });
});

describe('replacing a choice on level-up', () => {
  const srd = loadRules([SRD_52]);
  const INV = 'warlock-eldritch-invocations/invocations';
  const CANTRIPS = 'warlock-pact-magic/cantrips';
  const FIGHTING = 'fighter-fighting-style/fighting-style';
  const inv = (...ids: string[]) => ids.map((o) => `warlock-invocation-${o}`);
  const perLevel: Record<string, string[]>[] = [
    {
      [INV]: inv('agonizing-blast', 'armor-of-shadows'),
      [CANTRIPS]: ['eldritch-blast', 'chill-touch'],
    },
    { [INV]: inv('ascendant-step') },
    {},
    {},
    { [INV]: inv('eldritch-mind', 'lifedrinker'), [CANTRIPS]: ['mind-sliver'] },
  ];
  const warlock = (replace: Record<string, [string, string]> | undefined): Character => {
    const c: Character = {
      rules: '2024',
      species: 'human',
      background: 'soldier',
      abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 14 },
      choices: {},
      levels: perLevel.map((choices, i) => ({
        class: 'warlock',
        hp: i === 0 ? ('max' as const) : ('average' as const),
        choices,
      })),
      inventory: [],
      bonuses: [],
    };
    if (replace !== undefined) c.levels[4]!.replace = replace;
    return c;
  };
  const ids = (c: Character) =>
    derive(c, srd)
      .features.filter((f) => f.id.startsWith('warlock-invocation-'))
      .map((f) => f.id);
  const replaced = (c: Character) => derive(c, srd).missing.filter((m) => m.includes('replace'));
  const swap: Record<string, [string, string]> = {
    [INV]: ['warlock-invocation-armor-of-shadows', 'warlock-invocation-devils-sight'],
  };

  it('places the new invocation instead of the old one', () => {
    const c = warlock(swap);
    expect(ids(c)).toContain('warlock-invocation-devils-sight');
    expect(ids(c)).not.toContain('warlock-invocation-armor-of-shadows');
    expect(replaced(c)).toEqual([]);
    expect(derive(c, srd).missing.filter((m) => m.includes('invocations'))).toEqual([]);
    expect(ids(c)).toHaveLength(5);
  });

  it('reports a value not held and keeps the values', () => {
    const c = warlock({
      [INV]: ['warlock-invocation-pact-of-the-tome', 'warlock-invocation-devils-sight'],
    });
    expect(replaced(c)).toEqual([`level 5: replace ${INV}`]);
    expect(ids(c)).toContain('warlock-invocation-armor-of-shadows');
    expect(ids(c)).not.toContain('warlock-invocation-devils-sight');
  });

  it('reports a new value that is held already', () => {
    const c = warlock({
      [INV]: ['warlock-invocation-armor-of-shadows', 'warlock-invocation-lifedrinker'],
    });
    expect(replaced(c)).toEqual([`level 5: replace ${INV}`]);
    expect(ids(c)).toContain('warlock-invocation-armor-of-shadows');
  });

  it('reports a replacement with an empty value and keeps the old one', () => {
    for (const pair of [
      ['chill-touch', ''],
      ['', 'vicious-mockery'],
    ] as [string, string][]) {
      const c = warlock({ [CANTRIPS]: pair });
      expect(replaced(c)).toEqual([`level 5: replace ${CANTRIPS}`]);
      expect(derive(c, srd).spellcasting[0]?.known).toContain('chill-touch');
      expect(derive(c, srd).spellcasting[0]?.known).not.toContain('');
    }
  });

  it('ignores a replacement on a choice that does not allow one', () => {
    const c = warlock({ 'origin-skills/skills': ['insight', 'arcana'] });
    expect(replaced(c)).toEqual([`level 5: replace origin-skills/skills`]);
    expect(derive(c, srd).skills.arcana?.rank).toBe(0);
  });

  it('lets a replaced cantrip leave the known spells', () => {
    const c = warlock({ [CANTRIPS]: ['chill-touch', 'vicious-mockery'] });
    expect(replaced(c)).toEqual([]);
    const known = derive(c, srd).spellcasting[0]?.known ?? [];
    expect(known).toContain('vicious-mockery');
    expect(known).not.toContain('chill-touch');
    expect(known).toContain('eldritch-blast');
  });

  const fighter = (replace: Record<string, [string, string]> | undefined): Character => ({
    ...warlock(undefined),
    levels: [
      { class: 'fighter', hp: 'max', choices: { [FIGHTING]: ['archery'] } },
      { class: 'fighter', hp: 'average', choices: {}, ...(replace ? { replace } : {}) },
    ],
  });
  const style = (c: Character) =>
    derive(c, srd)
      .features.map((f) => f.id)
      .filter((id) => ['archery', 'defense'].includes(id));

  it('replaces a fixed-count choice at a later level of its class, feat features included', () => {
    expect(style(fighter(undefined))).toEqual(['archery']);
    const c = fighter({ [FIGHTING]: ['archery', 'defense'] });
    expect(style(c)).toEqual(['defense']);
    expect(replaced(c)).toEqual([]);
  });

  it('does not allow it at the level the choice was made', () => {
    const c = fighter(undefined);
    c.levels[0]!.replace = { [FIGHTING]: ['archery', 'defense'] };
    expect(replaced(c)).toEqual([`level 1: replace ${FIGHTING}`]);
    expect(style(c)).toEqual(['archery']);
  });

  it('does not allow it in an entry of another class', () => {
    const c = fighter(undefined);
    c.levels.push({
      class: 'warlock',
      hp: 'average',
      choices: {},
      replace: { [FIGHTING]: ['archery', 'defense'] },
    });
    expect(replaced(c)).toEqual([`level 3: replace ${FIGHTING}`]);
  });
});

describe('heldValues', () => {
  const srd = loadRules([SRD_52]);
  it('is what a growing choice holds after the last entry, replacements applied', () => {
    const c: Character = {
      rules: '2024',
      species: 'human',
      background: 'soldier',
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      choices: {},
      levels: [
        {
          class: 'sorcerer',
          hp: 'max',
          choices: { 'sorcerer-spellcasting/cantrips': ['a', 'b', 'c', 'd'] },
        },
        {
          class: 'sorcerer',
          hp: 'average',
          choices: {},
          replace: { 'sorcerer-spellcasting/cantrips': ['b', 'e'] },
        },
      ],
      inventory: [],
      bonuses: [],
    };
    const feature = srd.class('sorcerer')!.features.find((f) => f.id === 'sorcerer-spellcasting')!;
    const choice = feature.choices.find((x) => x.id === 'cantrips')!;
    expect(heldValues(c, 'sorcerer', feature, choice, 1)).toEqual(['a', 'e', 'c', 'd']);
  });
});

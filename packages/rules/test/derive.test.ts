import { describe, expect, it } from 'vitest';

import fixture from '../data/fixture/fixture.json';
import {
  type Ability,
  type Character,
  derive,
  type Feature,
  type Grant,
  levelOptions,
  loadRules,
  type RulesData,
  srd52,
  type Text,
} from '../src/index';
import { collect, heldValues } from '../src/collect';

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
  it('derives the fixture tester unchanged', () =>
    expect(derive(tester(), rules)).toMatchSnapshot());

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
  const srd = loadRules([srd52()]);
  const INV = 'warlock-eldritch-invocations/invocations';
  const inv = (n: number) =>
    // None needs a level or another invocation, so any of them may come at level 1.
    [
      'armor-of-shadows',
      'eldritch-mind',
      'pact-of-the-blade',
      'pact-of-the-chain',
      'pact-of-the-tome',
    ]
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
  const srd = loadRules([srd52()]);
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
  const srd = loadRules([srd52()]);
  const INV = 'warlock-eldritch-invocations/invocations';
  const CANTRIPS = 'warlock-pact-magic/cantrips';
  const FIGHTING = 'fighter-fighting-style/fighting-style';
  const inv = (...ids: string[]) => ids.map((o) => `warlock-invocation-${o}`);
  const perLevel: Record<string, string[]>[] = [
    {
      [INV]: inv('pact-of-the-chain', 'armor-of-shadows'),
      [CANTRIPS]: ['eldritch-blast', 'chill-touch'],
    },
    { [INV]: inv('agonizing-blast') },
    {},
    {},
    { [INV]: inv('eldritch-mind', 'one-with-shadows'), [CANTRIPS]: ['mind-sliver'] },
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
      [INV]: ['warlock-invocation-armor-of-shadows', 'warlock-invocation-one-with-shadows'],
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
  const srd = loadRules([srd52()]);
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

describe('derive, choices that lost their ground', () => {
  const srd = loadRules([srd52()]);
  const INV = 'warlock-eldritch-invocations/invocations';
  const inv = (n: string) => `warlock-invocation-${n}`;
  const hero = (
    background: string,
    levels: { class: string; choices?: Record<string, string[]> }[],
  ): Character => ({
    rules: '2024',
    species: 'human',
    background,
    abilities: { str: 15, dex: 14, con: 13, int: 13, wis: 10, cha: 13 },
    choices: {},
    levels: levels.map((l, i) => ({
      class: l.class,
      hp: i === 0 ? 'max' : 'average',
      choices: l.choices ?? {},
    })),
    inventory: [],
    bonuses: [],
  });
  /** Pact of the Blade at level 1, Thirsting Blade at level 5, six levels. */
  const blade = (first = 'pact-of-the-blade') =>
    hero('soldier', [
      { class: 'warlock', choices: { [INV]: [inv(first)] } },
      { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
      { class: 'warlock' },
      { class: 'warlock' },
      { class: 'warlock', choices: { [INV]: [inv('thirsting-blade'), inv('fiendish-vigor')] } },
      { class: 'warlock' },
    ]);

  it('reports an invocation whose prerequisite was replaced, and keeps it', () => {
    expect(derive(blade(), srd).missing.filter((m) => m.endsWith(INV))).toEqual([]);
    const c = blade();
    c.levels[5]!.replace = { [INV]: [inv('pact-of-the-blade'), inv('eldritch-mind')] };
    const sheet = derive(c, srd);
    expect(sheet.missing).toContain(`level 6: ${INV}`);
    expect(sheet.missing).not.toContain(`level 6: replace ${INV}`);
    expect(sheet.features.map((f) => f.id)).toContain(inv('thirsting-blade'));
  });

  it('reports an invocation whose prerequisite was never held', () => {
    expect(derive(blade('pact-of-the-tome'), srd).missing).toContain(`level 5: ${INV}`);
  });

  it('reports an invocation taken below its level', () => {
    const c = blade();
    c.levels[1]!.choices[INV] = [inv('armor-of-shadows'), inv('thirsting-blade')];
    c.levels[4]!.choices[INV] = [inv('devils-sight'), inv('fiendish-vigor')];
    expect(derive(c, srd).missing).toContain(`level 2: ${INV}`);
  });

  it('counts expertise only on a proficient skill', () => {
    const c = hero('criminal', [
      { class: 'bard', choices: { 'bard-core/skills': ['performance', 'persuasion', 'history'] } },
      { class: 'bard', choices: { 'bard-expertise/expertise': ['persuasion', 'deception'] } },
    ]);
    const sheet = derive(c, srd);
    expect(sheet.skills.persuasion?.rank).toBe(2);
    expect(sheet.skills.deception?.rank).not.toBe(2);
    expect(sheet.missing).toContain('level 2: bard-expertise/expertise');
  });

  it('does not ask for more expertise than there are skills for it', () => {
    const fighterWizard = (skills: string[]) =>
      hero('soldier', [
        { class: 'fighter', choices: { 'fighter-core/skills': skills } },
        { class: 'fighter' },
        { class: 'wizard' },
        { class: 'wizard' },
      ]);
    const SCHOLAR = 'level 4: wizard-scholar/expertise';
    expect(derive(fighterWizard(['perception', 'survival']), srd).missing).not.toContain(SCHOLAR);
    expect(derive(fighterWizard(['history', 'survival']), srd).missing).toContain(SCHOLAR);
  });

  it('reports a skill picked that the background already grants', () => {
    const fighter = (skills: string[]) =>
      hero('soldier', [{ class: 'fighter', choices: { 'fighter-core/skills': skills } }]);
    const CODE = 'level 1: fighter-core/skills';
    expect(derive(fighter(['athletics', 'perception']), srd).missing).toContain(CODE);
    expect(derive(fighter(['history', 'perception']), srd).missing).not.toContain(CODE);
  });
});

describe('hit point dice and short rest uses', () => {
  const srd = loadRules([srd52()]);
  const hero = (levels: Character['levels']): Character => ({
    rules: '2024',
    species: 'halfling',
    background: 'criminal',
    abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 },
    choices: {},
    levels,
    inventory: [],
    bonuses: [],
  });
  const lv = (cls: string, n: number): Character['levels'] =>
    Array.from({ length: n }, () => ({ class: cls, hp: 'max' as const, choices: {} }));

  it('gives one pool per die size, largest first', () => {
    expect(derive(hero(lv('bard', 6)), srd).hitDice).toEqual([{ die: 8, count: 6 }]);
    expect(derive(hero([...lv('fighter', 2), ...lv('wizard', 1)]), srd).hitDice).toEqual([
      { die: 10, count: 2 },
      { die: 6, count: 1 },
    ]);
    expect(derive(hero([...lv('wizard', 1), ...lv('fighter', 2)]), srd).hitDice[0]).toEqual({
      die: 10,
      count: 2,
    });
  });

  it('knows which resources regain a use on a Short Rest', () => {
    const resources = derive(hero(lv('fighter', 2)), srd).resources;
    expect(resources.find((r) => r.id === 'second-wind')?.shortRegain).toBe(1);
    expect(resources.find((r) => r.id === 'action-surge')?.shortRegain).toBe(0);
  });
});

describe('changes after a long rest', () => {
  const srd = loadRules([srd52()]);
  const SPELLS = 'cleric-spellcasting/spells';
  const CANTRIPS = ['guidance', 'light', 'sacred-flame'];
  const SIX = ['bless', 'command', 'aid', 'spiritual-weapon', 'prayer-of-healing', 'sanctuary'];
  const creation = {
    'human-skillful/skill': ['acrobatics'],
    'human-versatile/feat': ['alert'],
    'origin-languages/languages': ['elvish', 'dwarvish'],
    'soldier-ability-scores/abilities': ['wis', 'wis', 'con'],
    'soldier-proficiencies/tool': ['dice-set'],
  };
  const hero = (levels: Character['levels'], rested: Character['rested']): Character => ({
    rules: '2024',
    species: 'human',
    background: 'soldier',
    abilities: { str: 14, dex: 10, con: 14, int: 13, wis: 15, cha: 8 },
    choices: creation,
    levels,
    inventory: [],
    bonuses: [],
    ...(rested === undefined ? {} : { rested }),
  });
  const cleric = (n: 3 | 4, rested?: Character['rested']): Character => {
    const levels: Character['levels'] = [
      {
        class: 'cleric',
        hp: 'max',
        choices: {
          'cleric-core/skills': ['insight', 'medicine'],
          'cleric-spellcasting/cantrips': CANTRIPS,
          [SPELLS]: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
          'cleric-divine-order/divine-order': ['cleric-divine-order-protector'],
        },
      },
      { class: 'cleric', hp: 'average', choices: { [SPELLS]: ['shield-of-faith'] } },
      {
        class: 'cleric',
        hp: 'average',
        choices: {
          [SPELLS]: ['lesser-restoration'],
          'cleric-subclass/subclass': ['cleric/life-domain'],
        },
      },
    ];
    if (n === 4) {
      levels.push({
        class: 'cleric',
        hp: 'average',
        choices: {
          'cleric-spellcasting/cantrips': ['thaumaturgy'],
          [SPELLS]: ['calm-emotions'],
          'cleric-asi-4/feat': ['ability-score-improvement'],
          'asi/abilities': ['wis', 'wis'],
        },
      });
    }
    return hero(levels, rested);
  };
  const known = (c: Character) => derive(c, srd).spellcasting[0]?.known;
  const rest = (c: Character) => derive(c, srd).missing.filter((m) => m.startsWith('rest '));

  it('holds the spells prepared after a long rest', () => {
    const sheet = derive(cleric(3, { [SPELLS]: { level: 3, values: SIX } }), srd);
    expect(sheet.spellcasting[0]?.known).toEqual([...CANTRIPS, ...SIX]);
    expect(sheet.missing).toEqual([]);
  });

  it('adds a later level on top of the snapshot', () => {
    const c = cleric(4, { [SPELLS]: { level: 3, values: SIX } });
    expect(known(c)).toEqual([...CANTRIPS, 'thaumaturgy', ...SIX, 'calm-emotions']);
    expect(rest(c)).toEqual([]);
  });

  it('reports a snapshot it cannot apply, once', () => {
    const above = cleric(4, { [SPELLS]: { level: 5, values: SIX } });
    expect(rest(above)).toEqual([`rest ${SPELLS}`]);
    expect(known(above)).not.toContain('command');
    expect(rest(cleric(3, { [SPELLS]: { level: 0, values: SIX } }))).toEqual([`rest ${SPELLS}`]);
    const seven = [...SIX, 'cure-wounds'];
    expect(rest(cleric(3, { [SPELLS]: { level: 3, values: seven } }))).toEqual([`rest ${SPELLS}`]);
    const skills = cleric(3, { 'bard-core/skills': { level: 3, values: ['history'] } });
    expect(rest(skills)).toEqual(['rest bard-core/skills']);
  });

  it('checks a wizard snapshot against the spellbook', () => {
    const PREP = 'wizard-spellcasting/spells';
    const corin = (values: string[]) =>
      hero(
        [
          {
            class: 'fighter',
            hp: 'max',
            choices: {
              'fighter-core/skills': ['history', 'perception'],
              'fighter-fighting-style/fighting-style': ['defense'],
              'fighter-weapon-mastery/mastery': ['longsword', 'greatsword', 'handaxe'],
            },
          },
          { class: 'fighter', hp: 'average', choices: {} },
          {
            class: 'wizard',
            hp: 'average',
            choices: {
              'wizard-spellcasting/cantrips': ['fire-bolt', 'mage-hand', 'light'],
              'wizard-spellcasting/spellbook': [
                'magic-missile',
                'shield',
                'sleep',
                'detect-magic',
                'mage-armor',
                'find-familiar',
              ],
              [PREP]: ['magic-missile', 'shield', 'sleep', 'mage-armor'],
            },
          },
        ],
        { [PREP]: { level: 3, values } },
      );
    const inBook = derive(corin(['detect-magic', 'shield', 'sleep', 'find-familiar']), srd);
    expect(inBook.missing).not.toContain(`level 3: ${PREP}`);
    expect(inBook.spellcasting.find((s) => s.class === 'wizard')?.known).toContain('find-familiar');
    const missing = derive(corin(['magic-missile', 'shield', 'sleep', 'web']), srd).missing;
    expect(missing).toContain(`level 3: ${PREP}`);
    expect(missing).not.toContain(`rest ${PREP}`);
  });
});

describe('speed, manual bonuses and unknown ids (pinned in code quality Q2)', () => {
  const srd = loadRules([srd52()]);
  const levels = (cls: string, n: number): Character['levels'] =>
    Array.from({ length: n }, (_, i) => ({
      class: cls,
      hp: i === 0 ? ('max' as const) : ('average' as const),
      choices: {},
    }));
  const human = (cls: string, n: number, inventory: Character['inventory'] = []): Character => ({
    rules: '2024',
    species: 'human',
    background: 'soldier',
    abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    choices: {},
    levels: levels(cls, n),
    inventory,
    bonuses: [],
  });
  const wearing = (item: string) => [{ item, equipped: true }];
  const speed = (c: Character) => derive(c, srd).speed;

  it('adds a no-armor speed grant only without body armour and shield', () => {
    expect(speed(human('monk', 1))).toBe(30);
    expect(speed(human('monk', 2))).toBe(40);
    expect(speed(human('monk', 2, wearing('shield')))).toBe(30);
    expect(speed(human('monk', 2, wearing('leather')))).toBe(30);
  });

  it('adds a no-heavy-armor speed grant in light or medium armour, not in heavy', () => {
    expect(speed(human('barbarian', 4))).toBe(30);
    expect(speed(human('barbarian', 5))).toBe(40);
    expect(speed(human('barbarian', 5, wearing('shield')))).toBe(40);
    expect(speed(human('barbarian', 5, wearing('scale-mail')))).toBe(40);
    expect(speed(human('barbarian', 5, wearing('chain-mail')))).toBe(30);
  });

  it('adds manual bonuses to initiative, hit points and speed, and reports an unknown target once', () => {
    const plain = derive(human('fighter', 1), srd);
    const c = human('fighter', 1);
    c.bonuses = [
      { to: 'initiative', value: 2, why: 'x' },
      { to: 'hp', value: 5, why: 'y' },
      { to: 'speed', value: 5, why: 'z' },
      { to: 'nowhere', value: 1, why: '' },
      { to: 'nowhere', value: 2, why: '' },
    ];
    const sheet = derive(c, srd);
    expect(sheet.initiative.total).toBe(plain.initiative.total + 2);
    expect(sheet.initiative.sources).toEqual([
      ...plain.initiative.sources,
      { label: 'bonus', value: 2 },
    ]);
    expect(sheet.hp.total).toBe(plain.hp.total + 5);
    expect(sheet.hp.sources).toEqual([...plain.hp.sources, { label: 'bonus', value: 5 }]);
    expect(sheet.speed).toBe(plain.speed + 5);
    expect(sheet.missing.filter((m) => m.startsWith('bonus '))).toEqual(['bonus nowhere']);
  });

  it('lists unknown ids in the order it meets them: origin, classes, subclasses', () => {
    const c: Character = {
      ...human('nope-class', 1),
      species: 'nope-species',
      background: 'nope-background',
    };
    c.levels.push(...levels('fighter', 4));
    c.levels[3]!.choices = { 'fighter-subclass/subclass': ['wizard/evoker'] };
    c.levels[4]!.choices = { 'fighter-asi-4/feat': ['nope-feat'] };
    expect(collect(c, srd).unknown).toEqual([
      'nope-species',
      'nope-background',
      'nope-class',
      'nope-feat',
      'wizard/evoker',
    ]);
  });
});

describe('book grants (C6)', () => {
  const text = (en: string): Text => ({ en, de: en });
  const feature = (id: string, level: number, grants: Grant[], extra: Partial<Feature> = {}) => ({
    id,
    name: text(id),
    level,
    text: text(`${id} text`),
    grants,
    choices: [],
    ...extra,
  });
  const abilityOption = (ability: Ability): Feature =>
    feature(`ember-folk-${ability}`, 1, [{ kind: 'spell-ability', ability }]);
  // An invented book: a paladin subclass and a species with chosen spellcasting ability.
  const book: RulesData = {
    ...(Object.fromEntries(Object.keys(fixture).map((k) => [k, []])) as unknown as RulesData),
    subclasses: [
      {
        id: 'paladin/order-of-the-gloom-lantern',
        class: 'paladin',
        rules: '2024',
        name: { en: 'Order of the Gloom Lantern' },
        source: 'fixture-book',
        summary: text('A made-up order.'),
        features: [
          feature('gloom-lantern-spells', 3, [
            {
              kind: 'spells',
              at: [
                { level: 3, ids: ['bless'] },
                { level: 5, ids: ['ember-thread'] },
              ],
            },
          ]),
          feature('gloom-lantern-glow', 3, [], { partial: true }),
        ],
      },
    ],
    species: [
      {
        id: 'ember-folk',
        rules: '2024',
        name: { en: 'Ember folk' },
        size: ['medium'],
        speed: 30,
        source: 'fixture-book',
        summary: text('Made-up folk.'),
        features: [
          feature('ember-folk-spark', 1, [{ kind: 'spells', at: [{ level: 1, ids: ['light'] }] }], {
            choices: [
              {
                id: 'ability',
                name: text('Spellcasting Ability'),
                count: 1,
                gives: 'option',
                from: { options: (['int', 'wis', 'cha'] as const).map(abilityOption) },
              },
            ],
          }),
        ],
      },
    ],
  };
  const rules = loadRules([srd52(), book]);
  const paladin = (n: number, spells: string[] = []): Character => ({
    rules: '2024',
    species: 'ember-folk',
    background: 'acolyte',
    abilities: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 16 },
    choices: {},
    levels: Array.from({ length: n }, (_, i): Character['levels'][number] => ({
      class: 'paladin',
      hp: i === 0 ? 'max' : 'average',
      choices:
        i === 0
          ? { 'paladin-spellcasting/spells': spells }
          : i === 2
            ? { 'paladin-subclass/subclass': ['paladin/order-of-the-gloom-lantern'] }
            : {},
    })),
    inventory: [],
    bonuses: [],
  });
  const fromLantern = (c: Character) =>
    derive(c, rules).granted.filter((g) => g.from === 'paladin/order-of-the-gloom-lantern');

  it('prepares the subclass spells by the class level, cast with the class ability', () => {
    expect(fromLantern(paladin(4))).toEqual([
      {
        id: 'bless',
        from: 'paladin/order-of-the-gloom-lantern',
        ability: 'cha',
        dc: 8 + 2 + 3,
        attack: 2 + 3,
      },
    ]);
    expect(fromLantern(paladin(5)).map((g) => [g.id, g.dc])).toEqual([
      ['bless', 8 + 3 + 3],
      ['ember-thread', 8 + 3 + 3],
    ]);
  });

  it('casts a species spell with the ability chosen, and reports it unchosen', () => {
    const c = paladin(1);
    c.choices['ember-folk-spark/ability'] = ['ember-folk-wis'];
    expect(derive(c, rules).granted).toEqual([
      { id: 'light', from: 'ember-folk', ability: 'wis', dc: 8 + 2 + 1, attack: 2 + 1 },
    ]);
    const unchosen = derive(paladin(1), rules);
    expect(unchosen.missing).toContain('ember-folk-spark/ability');
    expect(unchosen.granted).toEqual([
      { id: 'light', from: 'ember-folk', ability: null, dc: null, attack: null },
    ]);
  });

  it('lists a granted spell chosen as a class spell once, outside the prepared number', () => {
    const chosen = paladin(5, ['bless', 'heroism']);
    const sheet = derive(chosen, rules);
    expect(sheet.granted.filter((g) => g.id === 'bless')).toHaveLength(1);
    const spellSlot = (c: Character, at: number) =>
      levelOptions(c, rules, at).find((s) => s.key === 'paladin-spellcasting/spells');
    // Without the subclass nothing is granted: the slots ask for as many and hold the same.
    const plain = paladin(5, ['bless', 'heroism']);
    delete plain.levels[2]!.choices['paladin-subclass/subclass'];
    for (const at of [1, 5]) {
      const [own, bare] = [spellSlot(chosen, at), spellSlot(plain, at)];
      expect([own?.wanted, own?.chosen]).toEqual([bare?.wanted, bare?.chosen]);
    }
    expect(spellSlot(chosen, 1)?.chosen).toEqual(['bless', 'heroism']);
    expect(spellSlot(chosen, 5)?.spells?.taken).toEqual(
      expect.arrayContaining(['bless', 'ember-thread', 'light']),
    );
  });

  it('marks a partial feature and names the book of every feature', () => {
    const features = derive(paladin(3), rules).features;
    const glow = features.find((f) => f.id === 'gloom-lantern-glow');
    expect(glow).toMatchObject({ partial: true, source: 'fixture-book' });
    const core = features.find((f) => f.id === 'paladin-core');
    expect(core).toMatchObject({ partial: false, source: 'srd-5.2.1' });
    expect(features.find((f) => f.id === 'ember-folk-spark')?.source).toBe('fixture-book');
  });

  it('keeps the spellcasting ability of each copy of a repeatable feat', () => {
    const pick = (id: string, choices: Feature[]) => ({
      id,
      name: text(id),
      count: 1,
      gives: 'option' as const,
      from: { options: choices },
    });
    const spark = (spell: string) =>
      feature(`spark-${spell}`, 1, [{ kind: 'spells', at: [{ level: 1, ids: [spell] }] }]);
    const twice: RulesData = {
      ...book,
      subclasses: [],
      species: [],
      feats: [
        {
          id: 'lantern-spark',
          rules: '2024',
          name: { en: 'Lantern Spark' },
          source: 'fixture-book',
          summary: text('A made-up feat.'),
          category: 'general',
          repeatable: true,
          features: [
            feature('lantern-spark', 1, [], {
              choices: [
                pick('ability', (['int', 'wis'] as const).map(abilityOption)),
                pick('spark', [spark('guidance'), spark('mage-hand')]),
              ],
            }),
          ],
        },
      ],
    };
    const c = paladin(8);
    c.levels[3]!.choices = {
      'paladin-asi-4/feat': ['lantern-spark'],
      'lantern-spark/ability': ['ember-folk-int'],
      'lantern-spark/spark': ['spark-guidance'],
    };
    c.levels[7]!.choices = {
      'paladin-asi-8/feat': ['lantern-spark'],
      'lantern-spark/ability': ['ember-folk-wis'],
      'lantern-spark/spark': ['spark-mage-hand'],
    };
    const granted = derive(c, loadRules([srd52(), book, twice])).granted;
    expect(granted.filter((g) => g.from === 'lantern-spark').map((g) => [g.id, g.ability])).toEqual(
      [
        ['guidance', 'int'],
        ['mage-hand', 'wis'],
      ],
    );
  });
});

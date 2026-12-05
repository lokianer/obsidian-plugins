import { describe, expect, it } from 'vitest';

import fixture from '../data/fixture/fixture.json';
import {
  type Character,
  derive,
  levelOptions,
  loadRules,
  restOptions,
  type RulesData,
  srd52,
} from '../src/index';

const rules = loadRules([srd52()]);

const hero = (
  species: string,
  background: string,
  levels: { class: string; choices?: Record<string, string[]> }[],
  choices: Record<string, string[]> = {},
): Character => ({
  rules: '2024',
  species,
  background,
  abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
  choices,
  levels: levels.map((l, i) => ({
    class: l.class,
    hp: i === 0 ? 'max' : 'average',
    choices: l.choices ?? {},
  })),
  inventory: [],
  bonuses: [],
});

const find = (slots: ReturnType<typeof levelOptions>, key: string) =>
  slots.find((s) => s.key === key);
const ids = (slot: { options: { id: string }[] } | undefined) => slot?.options.map((o) => o.id);

describe('levelOptions', () => {
  const fighter = hero('human', 'soldier', [{ class: 'fighter' }]);

  it('lists the creation choices with their options', () => {
    const slots = levelOptions(fighter, rules, null);
    const abilities = find(slots, 'soldier-ability-scores/abilities');
    expect(abilities).toMatchObject({ at: null, wanted: 3, each: 2 });
    expect(ids(abilities)).toEqual(['str', 'dex', 'con']);
    const languages = find(slots, 'origin-languages/languages');
    expect(languages?.wanted).toBe(2);
    expect(ids(languages)).toContain('common-sign-language');
    expect(ids(languages)).not.toContain('druidic');
    expect(ids(find(slots, 'human-skillful/skill'))).not.toContain('athletics');
    const feat = ids(find(slots, 'human-versatile/feat'));
    expect(feat).toContain('alert');
    expect(feat).not.toContain('savage-attacker');
    expect(slots.some((s) => s.key.startsWith('fighter-'))).toBe(false);
  });

  it('lists the first level with its growing mastery', () => {
    const slots = levelOptions(fighter, rules, 1);
    expect(find(slots, 'fighter-core/skills')?.wanted).toBe(2);
    expect(find(slots, 'fighter-fighting-style/fighting-style')?.wanted).toBe(1);
    const mastery = find(slots, 'fighter-weapon-mastery/mastery');
    expect(mastery?.wanted).toBe(3);
    expect(ids(mastery)).toContain('longsword');
    expect(ids(find(slots, 'fighter-core/skills'))).not.toContain('athletics');
  });

  it('adds only the increment of a growing choice at a later level', () => {
    const c = hero('human', 'soldier', [
      {
        class: 'fighter',
        choices: { 'fighter-weapon-mastery/mastery': ['club', 'dagger', 'longsword'] },
      },
      { class: 'fighter' },
      { class: 'fighter' },
      { class: 'fighter' },
    ]);
    expect(find(levelOptions(c, rules, 2), 'fighter-weapon-mastery/mastery')).toBeUndefined();
    const four = find(levelOptions(c, rules, 4), 'fighter-weapon-mastery/mastery');
    expect(four?.wanted).toBe(1);
    expect(ids(four)).not.toContain('longsword');
  });

  it('keeps a slot own values among its options', () => {
    const c = hero('human', 'soldier', [
      { class: 'fighter', choices: { 'fighter-weapon-mastery/mastery': ['longsword'] } },
    ]);
    const mastery = find(levelOptions(c, rules, 1), 'fighter-weapon-mastery/mastery');
    expect(mastery?.chosen).toEqual(['longsword']);
    expect(ids(mastery)).toContain('longsword');
  });

  it('gives spell slots with their class list and highest level', () => {
    const wizard = hero('human', 'soldier', [{ class: 'wizard' }]);
    const slots = levelOptions(wizard, rules, 1);
    const cantrips = find(slots, 'wizard-spellcasting/cantrips');
    const spells = find(slots, 'wizard-spellcasting/spells');
    expect(cantrips).toMatchObject({
      wanted: 3,
      spells: { lists: ['wizard'], maxLevel: 0 },
      options: [],
    });
    expect(spells).toMatchObject({ wanted: 4, spells: { lists: ['wizard'], maxLevel: 1 } });
    expect(find(slots, 'wizard-spellcasting/spellbook')).toMatchObject({
      wanted: 6,
      spells: { lists: ['wizard'], maxLevel: 1 },
    });
  });

  it('does not offer a wizard again what an earlier level prepared', () => {
    const BOOK = 'wizard-spellcasting/spellbook';
    const PREP = 'wizard-spellcasting/spells';
    const wizard = hero('human', 'soldier', [
      { class: 'wizard', choices: { [BOOK]: ['a1', 'a2'], [PREP]: ['a1'] } },
      { class: 'wizard', choices: { [BOOK]: ['b1'], [PREP]: ['b1'] } },
      { class: 'wizard' },
    ]);
    const slot = find(levelOptions(wizard, rules, 3), PREP);
    expect(slot?.spells?.taken.sort()).toEqual(['a1', 'b1']);
    expect(find(levelOptions(wizard, rules, 3), BOOK)?.spells?.taken).toEqual(
      expect.arrayContaining(['a1', 'a2', 'b1']),
    );
    expect(find(levelOptions(wizard, rules, 2), PREP)?.spells?.taken).toEqual(['a1']);
  });

  it('limits the prepared spells to the spellbook as of the entry', () => {
    const BOOK = 'wizard-spellcasting/spellbook';
    const six = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
    const wizard = hero('human', 'soldier', [
      { class: 'wizard', choices: { [BOOK]: six } },
      { class: 'wizard', choices: { [BOOK]: ['b1', 'b2'] } },
    ]);
    const at = (n: number) =>
      find(levelOptions(wizard, rules, n), 'wizard-spellcasting/spells')?.spells?.from;
    expect(at(1)).toEqual(six);
    expect(at(2)).toEqual([...six, 'b1', 'b2']);
    expect(find(levelOptions(wizard, rules, 1), BOOK)?.spells?.from).toBeUndefined();
    expect(find(levelOptions(wizard, rules, 2), BOOK)?.spells?.taken).toEqual(six);
  });

  it('asks a warlock at level 5 for two more invocations, without the chosen ones', () => {
    const inv = (n: string) => `warlock-invocation-${n}`;
    const INV = 'warlock-eldritch-invocations/invocations';
    const c = hero('human', 'soldier', [
      { class: 'warlock', choices: { [INV]: [inv('pact-of-the-tome')] } },
      { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
      { class: 'warlock' },
      { class: 'warlock' },
      { class: 'warlock' },
    ]);
    const slot = find(levelOptions(c, rules, 5), INV);
    expect(slot?.wanted).toBe(2);
    expect(ids(slot)).not.toContain(inv('pact-of-the-tome'));
    expect(ids(slot)).not.toContain(inv('devils-sight'));
    expect(ids(slot)).toContain(inv('ascendant-step'));
    expect(find(levelOptions(c, rules, 3), INV)?.wanted).toBe(0);
  });

  describe('invocation prerequisites', () => {
    const inv = (n: string) => `warlock-invocation-${n}`;
    const INV = 'warlock-eldritch-invocations/invocations';
    const warlock = (first: string, levels = 5) =>
      hero(
        'human',
        'soldier',
        Array.from({ length: levels }, (_, i) =>
          i === 0 ? { class: 'warlock', choices: { [INV]: [inv(first)] } } : { class: 'warlock' },
        ),
      );

    it('offers a level-1 warlock only invocations without a level or invocation prerequisite', () => {
      const offered = ids(find(levelOptions(warlock('pact-of-the-blade', 1), rules, 1), INV)) ?? [];
      expect(offered).toContain(inv('armor-of-shadows'));
      for (const n of ['agonizing-blast', 'thirsting-blade', 'witch-sight', 'devouring-blade']) {
        expect(offered).not.toContain(inv(n));
      }
    });

    it('offers Thirsting Blade at level 5 with Pact of the Blade, and not without it', () => {
      const withBlade = ids(find(levelOptions(warlock('pact-of-the-blade'), rules, 5), INV));
      expect(withBlade).toContain(inv('thirsting-blade'));
      expect(withBlade).not.toContain(inv('devouring-blade'));
      const withTome = ids(find(levelOptions(warlock('pact-of-the-tome'), rules, 5), INV));
      expect(withTome).not.toContain(inv('thirsting-blade'));
      expect(withTome).toContain(inv('agonizing-blast'));
    });

    it('counts an invocation taken in the same entry', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-blade')] } },
        { class: 'warlock' },
        { class: 'warlock' },
        { class: 'warlock' },
        {
          class: 'warlock',
          choices: { [INV]: [inv('pact-of-the-chain'), inv('armor-of-shadows')] },
        },
      ]);
      const offered = ids(find(levelOptions(c, rules, 5), INV));
      expect(offered).toContain(inv('thirsting-blade'));
      expect(offered).toContain(inv('investment-of-the-chain-master'));
    });

    it('offers Thirsting Blade when the entry itself holds Pact of the Blade', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-chain')] } },
        { class: 'warlock' },
        { class: 'warlock' },
        { class: 'warlock' },
        {
          class: 'warlock',
          choices: { [INV]: [inv('pact-of-the-blade'), inv('armor-of-shadows')] },
        },
      ]);
      expect(ids(find(levelOptions(c, rules, 5), INV))).toContain(inv('thirsting-blade'));
      const without = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-chain')] } },
        { class: 'warlock' },
        { class: 'warlock' },
        { class: 'warlock' },
        { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows')] } },
      ]);
      expect(ids(find(levelOptions(without, rules, 5), INV))).not.toContain(inv('thirsting-blade'));
    });

    it('lists what is held before a later entry as the replaceable values', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-blade')] } },
        { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
        { class: 'warlock' },
        { class: 'warlock' },
        { class: 'warlock', choices: { [INV]: [inv('agonizing-blast'), inv('fiendish-vigor')] } },
      ]);
      expect(find(levelOptions(c, rules, 1), INV)?.replace).toBeUndefined();
      const five = find(levelOptions(c, rules, 5), INV);
      expect(five?.wanted).toBe(2);
      expect(five?.replace).toEqual({
        held: [inv('pact-of-the-blade'), inv('armor-of-shadows'), inv('devils-sight')],
        chosen: null,
      });
      // Level 4 adds no invocation but may still swap one.
      const four = find(levelOptions(c, rules, 4), INV);
      expect(four).toMatchObject({ wanted: 0, chosen: [] });
      expect(four?.replace?.held).toHaveLength(3);
      expect(ids(four)).not.toContain(inv('armor-of-shadows'));
    });

    it('shows the swap an entry holds and the held values after earlier swaps', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-blade')] } },
        { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
        { class: 'warlock' },
        { class: 'warlock' },
      ]);
      c.levels[3]!.replace = { [INV]: [inv('devils-sight'), inv('fiendish-vigor')] };
      c.levels.push({ class: 'warlock', hp: 'average', choices: {} });
      expect(find(levelOptions(c, rules, 4), INV)?.replace?.chosen).toEqual([
        inv('devils-sight'),
        inv('fiendish-vigor'),
      ]);
      expect(find(levelOptions(c, rules, 4), INV)?.options.map((o) => o.id)).toContain(
        inv('fiendish-vigor'),
      );
      expect(find(levelOptions(c, rules, 5), INV)?.replace?.held).toEqual([
        inv('pact-of-the-blade'),
        inv('armor-of-shadows'),
        inv('fiendish-vigor'),
      ]);
    });

    it('keeps only the new value of a swap among the options, not the old', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-blade')] } },
        { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
        { class: 'warlock' },
      ]);
      c.levels[2]!.replace = { [INV]: [inv('devils-sight'), inv('fiendish-vigor')] };
      const offered = ids(find(levelOptions(c, rules, 3), INV));
      expect(offered).toContain(inv('fiendish-vigor'));
      expect(offered).not.toContain(inv('devils-sight'));
    });

    it('does not offer to replace an invocation another held invocation requires', () => {
      const c = hero('human', 'soldier', [
        { class: 'warlock', choices: { [INV]: [inv('pact-of-the-blade')] } },
        { class: 'warlock', choices: { [INV]: [inv('armor-of-shadows'), inv('devils-sight')] } },
        { class: 'warlock' },
        { class: 'warlock' },
        {
          class: 'warlock',
          choices: { [INV]: [inv('thirsting-blade'), inv('fiendish-vigor')] },
        },
        { class: 'warlock' },
      ]);
      const six = find(levelOptions(c, rules, 6), INV)?.replace?.held;
      expect(six).toContain(inv('thirsting-blade'));
      expect(six).toContain(inv('armor-of-shadows'));
      expect(six).not.toContain(inv('pact-of-the-blade'));
      // Level 5 takes Thirsting Blade itself, so it may not give up its ground either.
      expect(find(levelOptions(c, rules, 5), INV)?.replace?.held).not.toContain(
        inv('pact-of-the-blade'),
      );
      // A swap the note already holds stays shown, so it can be taken back.
      c.levels[5]!.replace = { [INV]: [inv('pact-of-the-blade'), inv('devils-sight')] };
      expect(find(levelOptions(c, rules, 6), INV)?.replace?.held).toContain(
        inv('pact-of-the-blade'),
      );
    });

    it('offers a fighter the swap of the fighting style at a later level', () => {
      const c = hero('human', 'soldier', [
        { class: 'fighter', choices: { 'fighter-fighting-style/fighting-style': ['archery'] } },
        { class: 'fighter' },
      ]);
      const two = find(levelOptions(c, rules, 2), 'fighter-fighting-style/fighting-style');
      expect(two).toMatchObject({ wanted: 0, replace: { held: ['archery'], chosen: null } });
      expect(ids(two)).not.toContain('archery');
      expect(ids(two)).toContain('defense');
    });
  });

  it('offers a skill again that only a later expertise holds', () => {
    // Wren without Deception at level 1: level 2's expertise in it does not make it held.
    const c = hero('human', 'criminal', [
      { class: 'bard', choices: { 'bard-core/skills': ['performance', 'persuasion'] } },
      { class: 'bard', choices: { 'bard-expertise/expertise': ['persuasion', 'deception'] } },
    ]);
    expect(ids(find(levelOptions(c, rules, 1), 'bard-core/skills'))).toContain('deception');
    expect(ids(find(levelOptions(c, rules, 2), 'bard-expertise/expertise'))).not.toContain(
      'deception',
    );
  });

  it('asks for no more options than are possible', () => {
    // A fighter/wizard with none of the Scholar skills: wizard 2 has nothing to choose there.
    const fighterWizard = (skills: string[]) =>
      hero('human', 'soldier', [
        { class: 'fighter', choices: { 'fighter-core/skills': skills } },
        { class: 'fighter' },
        { class: 'wizard' },
        { class: 'wizard' },
      ]);
    const SCHOLAR = 'wizard-scholar/expertise';
    expect(find(levelOptions(fighterWizard(['perception', 'survival']), rules, 4), SCHOLAR)).toBe(
      undefined,
    );
    const history = find(levelOptions(fighterWizard(['history', 'survival']), rules, 4), SCHOLAR);
    expect(history).toMatchObject({ wanted: 1 });
    expect(ids(history)).toEqual(['history']);
  });

  it('compares a feat level requirement with the level of the entry', () => {
    const data = structuredClone(srd52());
    data.feats.find((f) => f.id === 'grappler')!.requires = { level: 6 };
    const custom = loadRules([data]);
    const c = hero(
      'human',
      'soldier',
      Array.from({ length: 8 }, () => ({ class: 'fighter' })),
    );
    expect(ids(find(levelOptions(c, custom, 4), 'fighter-asi-4/feat'))).not.toContain('grappler');
    expect(ids(find(levelOptions(c, custom, 8), 'fighter-asi-8/feat'))).toContain('grappler');
    expect(ids(find(levelOptions(c, rules, 4), 'fighter-asi-4/feat'))).toContain('grappler');
  });

  it('lists the spells held elsewhere as taken, without the slot own', () => {
    const SP = 'bard-spellcasting/spells';
    const c = hero('human', 'soldier', [
      { class: 'bard', choices: { [SP]: ['a', 'b', 'c', 'd'] } },
      { class: 'bard', choices: { [SP]: ['e'] } },
      { class: 'bard', choices: { [SP]: ['f'] } },
    ]);
    const three = find(levelOptions(c, rules, 3), SP);
    expect(three?.chosen).toEqual(['f']);
    expect(three?.spells?.taken.slice().sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(find(levelOptions(c, rules, 1), SP)?.spells?.taken).toEqual(['e', 'f']);
  });

  it('treats the swap of the entry itself as its own: new is not taken, old is', () => {
    const SP = 'bard-spellcasting/spells';
    const c = hero('human', 'soldier', [
      { class: 'bard', choices: { [SP]: ['a', 'b', 'c', 'd'] } },
      { class: 'bard', choices: { [SP]: ['e'] } },
      { class: 'bard', choices: { [SP]: ['f'] } },
    ]);
    c.levels[2]!.replace = { [SP]: ['a', 'z'] };
    const taken = find(levelOptions(c, rules, 3), SP)?.spells?.taken ?? [];
    expect(taken).toContain('a');
    expect(taken).not.toContain('z');
  });

  it('counts a replaced spell as taken in its place', () => {
    const SP = 'bard-spellcasting/spells';
    const c = hero('human', 'soldier', [
      { class: 'bard', choices: { [SP]: ['a', 'b', 'c', 'd'] } },
      { class: 'bard', choices: { [SP]: ['e'] } },
      { class: 'bard' },
    ]);
    c.levels[2]!.replace = { [SP]: ['a', 'z'] };
    const taken = find(levelOptions(c, rules, 2), SP)?.spells?.taken ?? [];
    expect(taken).toContain('z');
    expect(taken).not.toContain('a');
  });

  it('offers a feat only when its requirements are met and it is not held', () => {
    const asi = (n: number) => `fighter-asi-${n}/feat`;
    const c = hero('human', 'soldier', [
      { class: 'fighter' },
      { class: 'fighter' },
      { class: 'fighter' },
      { class: 'fighter', choices: { [asi(4)]: ['grappler'] } },
      { class: 'fighter' },
      { class: 'fighter' },
    ]);
    const four = ids(find(levelOptions(c, rules, 4), asi(4)));
    expect(four).toContain('grappler');
    expect(four).toContain('ability-score-improvement');
    const six = ids(find(levelOptions(c, rules, 6), asi(6)));
    expect(six).not.toContain('grappler');
    expect(six).toContain('ability-score-improvement');
    const style = find(levelOptions(c, rules, 1), 'fighter-fighting-style/fighting-style');
    expect(ids(style)).toContain('archery');
  });

  it('gives a Mystic Arcanum choice exactly its spell level', () => {
    const c = hero(
      'human',
      'soldier',
      Array.from({ length: 11 }, () => ({ class: 'warlock' })),
    );
    const slot = find(levelOptions(c, rules, 11), 'warlock-mystic-arcanum/arcanum-6');
    expect(slot).toMatchObject({
      wanted: 1,
      spells: { lists: ['warlock'], maxLevel: 6 },
      options: [],
    });
  });
});

describe('restOptions', () => {
  const corin = hero('human', 'soldier', [
    {
      class: 'fighter',
      choices: {
        'fighter-core/skills': ['history', 'perception'],
        'fighter-weapon-mastery/mastery': ['longsword', 'greatsword', 'handaxe'],
      },
    },
    { class: 'fighter' },
    {
      class: 'wizard',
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
        'wizard-spellcasting/spells': ['magic-missile', 'shield', 'sleep', 'mage-armor'],
      },
    },
  ]);

  it('offers what a long rest lets the character change', () => {
    const slots = restOptions(corin, rules);
    expect(slots.map((s) => s.key).sort()).toEqual([
      'fighter-weapon-mastery/mastery',
      'wizard-spellcasting/cantrips',
      'wizard-spellcasting/spells',
    ]);
    expect(find(slots, 'wizard-spellcasting/spells')).toMatchObject({
      at: 3,
      rest: 'any',
      wanted: 4,
      chosen: ['magic-missile', 'shield', 'sleep', 'mage-armor'],
      spells: {
        lists: ['wizard'],
        maxLevel: 1,
        from: ['magic-missile', 'shield', 'sleep', 'detect-magic', 'mage-armor', 'find-familiar'],
      },
    });
    expect(find(slots, 'wizard-spellcasting/cantrips')).toMatchObject({
      at: 3,
      rest: 'one',
      wanted: 0,
      chosen: ['fire-bolt', 'mage-hand', 'light'],
      replace: { held: ['fire-bolt', 'mage-hand', 'light'], chosen: null },
      spells: { lists: ['wizard'], maxLevel: 0 },
    });
    const mastery = find(slots, 'fighter-weapon-mastery/mastery');
    expect(mastery).toMatchObject({
      rest: 'one',
      wanted: 0,
      replace: { held: ['longsword', 'greatsword', 'handaxe'], chosen: null },
    });
    expect(ids(mastery)).toContain('longsword');
    expect(ids(mastery)).toContain('rapier');
  });

  it('offers a bard nothing', () => {
    expect(restOptions(hero('human', 'soldier', [{ class: 'bard' }]), rules)).toEqual([]);
  });
});

describe('book choices (C6)', () => {
  const BOOK = 'fixture-book';
  const data = fixture as RulesData;
  /** The fixture's book records beside the SRD: its feats (the fixture's subclasses are the tester's). */
  const withBook = loadRules([
    srd52(),
    {
      ...data,
      classes: [],
      subclasses: [],
      species: [],
      backgrounds: [],
      armor: [],
      weapons: [],
      skills: [],
      tools: [],
      languages: [],
      items: [],
      creation: [],
      feats: data.feats.filter((f) => f.source === BOOK),
    },
  ]);
  const four = (cls: string, feat?: string) =>
    hero(
      'human',
      'soldier',
      Array.from({ length: 4 }, (_, i) => ({
        class: cls,
        choices: i === 3 && feat !== undefined ? { [`${cls}-asi-4/feat`]: [feat] } : {},
      })),
    );

  it('offers a feat by armour training and by spellcasting', () => {
    const fighter = ids(find(levelOptions(four('fighter'), withBook, 4), 'fighter-asi-4/feat'));
    expect(fighter).toContain('gloom-adept');
    expect(fighter).not.toContain('ember-scholar');
    const wizard = ids(find(levelOptions(four('wizard'), withBook, 4), 'wizard-asi-4/feat'));
    expect(wizard).toContain('ember-scholar');
    expect(wizard).not.toContain('gloom-adept');
  });

  it('widens a spell choice to every class list, filtered by school', () => {
    const slot = find(
      levelOptions(four('wizard', 'ember-scholar'), withBook, 4),
      'ember-scholar/spell',
    );
    const lists = withBook.data.classes.flatMap((c) =>
      c.features.flatMap((f) =>
        f.grants.flatMap((g) => (g.kind === 'spellcasting' ? [g.list] : [])),
      ),
    );
    expect(lists).toHaveLength(8);
    expect(slot?.spells?.lists).toEqual(lists);
    expect(slot?.spells).toMatchObject({ maxLevel: 1, school: ['divination', 'enchantment'] });
  });

  it('offers every skill and tool not held, and derives the chosen ones by id', () => {
    const c = four('fighter', 'gloom-adept');
    const sheet = derive(c, withBook);
    const slot = find(levelOptions(c, withBook, 4), 'gloom-adept/picks');
    const free = [
      ...withBook.data.skills.map((s) => s.id).filter((id) => sheet.skills[id]?.rank === 0),
      ...withBook.data.tools
        .map((t) => t.id)
        .filter((id) => !sheet.proficiencies.tool.includes(id)),
    ];
    expect(slot?.wanted).toBe(3);
    expect(ids(slot)).toEqual(free);
    expect(ids(slot)).toContain('thieves-tools');
    expect(ids(slot)).not.toContain('athletics');
    c.levels[3]!.choices['gloom-adept/picks'] = ['stealth', 'thieves-tools'];
    const after = derive(c, withBook);
    expect(after.skills.stealth?.rank).toBe(1);
    expect(after.proficiencies.tool).toContain('thieves-tools');
    expect(after.proficiencies.tool).not.toContain('stealth');
  });

  it('names the book and summary of subclass and feat options', () => {
    const three = (cls: string) => Array.from({ length: 3 }, () => ({ class: cls }));
    const tester = hero('fixture-folk', 'fixture-bg', three('tester'));
    const slot = find(levelOptions(tester, loadRules([data]), 3), 'tester-subclass/subclass');
    const book = data.subclasses.find((s) => s.source === BOOK)!;
    expect(slot?.options).toEqual([
      { id: 'tester/tough', name: { en: 'Path of the Tough' }, source: 'srd-5.2.1' },
      { id: book.id, name: book.name, source: BOOK, summary: book.summary },
    ]);
    const feats = find(levelOptions(four('fighter'), withBook, 4), 'fighter-asi-4/feat');
    expect(feats?.options.find((o) => o.id === 'gloom-adept')).toMatchObject({ source: BOOK });
    expect(feats?.options.find((o) => o.id === 'grappler')?.source).toBe('srd-5.2.1');
    const fighter = hero('human', 'soldier', three('fighter'));
    const srd = find(levelOptions(fighter, rules, 3), 'fighter-subclass/subclass');
    expect(srd?.options.every((o) => o.source === 'srd-5.2.1')).toBe(true);
  });
});

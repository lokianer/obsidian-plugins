import { describe, expect, it } from 'vitest';

import {
  type Ability,
  type Character,
  derive,
  loadRules,
  multiclassBlockers,
  SRD_52,
} from '../src/index';

const rules = loadRules([SRD_52]);

const hero = (
  classes: string[],
  abilities: Partial<Record<Ability, number>> = {},
  extra: Partial<Character> = {},
): Character => ({
  rules: '2024',
  species: 'human',
  background: 'soldier',
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 16, ...abilities },
  choices: {},
  levels: classes.map((c, i) => ({ class: c, hp: i === 0 ? 'max' : 'average', choices: {} })),
  inventory: [],
  bonuses: [],
  ...extra,
});

describe('multiclassBlockers', () => {
  it('names the ability the new class asks for', () => {
    expect(multiclassBlockers(hero(['bard'], { int: 12 }), rules, 'wizard')).toEqual(['int']);
    expect(multiclassBlockers(hero(['bard'], { int: 13 }), rules, 'wizard')).toEqual([]);
  });

  it('also asks for the current class', () => {
    expect(multiclassBlockers(hero(['bard'], { cha: 12, int: 14 }), rules, 'wizard')).toEqual([
      'cha',
    ]);
  });

  it('meets a fighter with Strength or Dexterity', () => {
    const c = (abilities: Partial<Record<Ability, number>>) =>
      multiclassBlockers(hero(['bard'], { cha: 16, ...abilities }), rules, 'fighter');
    expect(c({ str: 8, dex: 14 })).toEqual([]);
    expect(c({ str: 8, dex: 12 })).toEqual(['str', 'dex']);
  });

  it('needs every listed ability for a monk', () => {
    const c = hero(['bard'], { dex: 14, wis: 12 });
    expect(multiclassBlockers(c, rules, 'monk')).toEqual(['wis']);
  });

  it('counts the background and an earlier ability feat', () => {
    const background = hero(
      ['bard'],
      { dex: 11, wis: 13 },
      {
        choices: { 'soldier-ability-scores/abilities': ['dex', 'dex', 'str'] },
      },
    );
    expect(multiclassBlockers(background, rules, 'monk')).toEqual([]);
    const feat = hero(['bard', 'bard', 'bard', 'bard'], { cha: 11, int: 13 });
    feat.levels[3]!.choices = {
      'bard-asi-4/feat': ['ability-score-improvement'],
      'ability-score-improvement/abilities': ['cha', 'cha'],
    };
    expect(multiclassBlockers(feat, rules, 'wizard')).toEqual([]);
    feat.levels[3]!.choices = {};
    expect(multiclassBlockers(feat, rules, 'wizard')).toEqual(['cha']);
  });

  it('never blocks the only class', () => {
    expect(multiclassBlockers(hero(['bard'], { cha: 3 }), rules, 'bard')).toEqual([]);
  });
});

describe('derive: multiclass prerequisites', () => {
  it('reports a class taken without them', () => {
    const missing = (int: number) =>
      derive(hero(['bard', 'wizard'], { int }), rules).missing.filter((m) =>
        m.includes('multiclass'),
      );
    expect(missing(10)).toEqual(['level 2: multiclass wizard']);
    expect(missing(13)).toEqual([]);
  });

  it('checks a class only where it first appears', () => {
    const sheet = derive(hero(['bard', 'wizard', 'wizard'], { int: 10 }), rules);
    expect(sheet.missing.filter((m) => m.includes('multiclass'))).toEqual([
      'level 2: multiclass wizard',
    ]);
  });
});

describe('derive: an increase before the new class', () => {
  const wizardAfter = (asi: boolean, sameEntry: boolean): string[] => {
    const c = hero(['bard', 'bard', 'bard', 'bard', 'wizard'], { cha: 16, int: 12 });
    const increase = {
      'bard-asi-4/feat': ['ability-score-improvement'],
      'ability-score-improvement/abilities': ['int'],
    };
    if (asi) c.levels[sameEntry ? 4 : 3]!.choices = increase;
    return derive(c, rules).missing.filter((m) => m.includes('multiclass'));
  };

  it('counts an increase taken at an earlier entry', () => {
    expect(wizardAfter(false, false)).toEqual(['level 5: multiclass wizard']);
    expect(wizardAfter(true, false)).toEqual([]);
  });

  // Ability increases come from class features with a level of 4 or more, so the entry that first
  // takes a class (class level 1) never holds one of its own: a stray key in it is not read.
  it('does not count an increase written into the entry that takes the class', () => {
    expect(wizardAfter(true, true)).toEqual(['level 5: multiclass wizard']);
  });
});

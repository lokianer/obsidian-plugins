import {
  derive,
  FRESH,
  loadRules,
  longRest,
  type PlayState,
  SRD_52,
} from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import { readCharacter } from '../src/character/note';
import {
  applyPlay,
  applyRestChoices,
  combatantPlay,
  fighterStart,
  playChange,
  readPlay,
} from '../src/character/play-note';
import { loadExampleVault } from './fixture';

const rules = loadRules([SRD_52]);

function wren(): Record<string, unknown> {
  const fm = loadExampleVault().find((n) => n.path.endsWith('Party/Wren Ashdown.md'))?.frontmatter;
  if (fm === undefined) throw new Error('no Wren in the example vault');
  return structuredClone(fm);
}

describe('readPlay', () => {
  it("reads Wren's example note: 31 hit points, nothing else", () => {
    expect(readPlay(wren())).toEqual({ state: { ...FRESH, hp: 31 }, problems: [] });
  });

  it('reads a note without play keys as fresh, at full hit points', () => {
    expect(readPlay({})).toEqual({ state: FRESH, problems: [] });
    expect(readPlay(undefined)).toEqual({ state: FRESH, problems: [] });
  });

  it('reads every key, numbers also as numeric strings', () => {
    const { state, problems } = readPlay({
      hp_current: '12',
      hp_temp: 4,
      spent: { slots: { 1: 2, 3: '1' }, pact: 1, hit_dice: { d8: 2 }, 'bardic-inspiration': 1 },
      conditions: ['prone', 'poisoned'],
      death_saves: { success: 1, failure: '2' },
      exhaustion: 2,
      heroic_inspiration: true,
    });
    expect(problems).toEqual([]);
    expect(state).toEqual({
      hp: 12,
      temp: 4,
      spent: {
        slots: [2, 0, 1],
        pact: 1,
        hitDice: { 8: 2 },
        resources: { 'bardic-inspiration': 1 },
      },
      conditions: ['prone', 'poisoned'],
      deathSaves: { success: 1, failure: 2 },
      exhaustion: 2,
      inspiration: true,
    } satisfies PlayState);
  });

  it('reads hand-edited keys leniently and reports the unreadable ones (Review Focus 3)', () => {
    const { state, problems } = readPlay({
      hp_current: 'lots',
      spent: 3,
      conditions: 'poisoned',
      exhaustion: 9,
    });
    expect(state).toEqual({ ...FRESH, conditions: ['poisoned'], exhaustion: 6 });
    expect(problems).toEqual(['hp_current', 'spent']);
  });

  it('reports unreadable entries inside spent and death_saves by their dotted key', () => {
    const { state, problems } = readPlay({
      spent: { slots: { 1: 'x', 2: 1 }, hit_dice: 'd8', rage: -1 },
      death_saves: { success: 'two' },
      heroic_inspiration: 'maybe',
    });
    expect(state.spent).toEqual({ slots: [0, 1], pact: 0, hitDice: {}, resources: {} });
    expect(problems).toEqual([
      'spent.slots',
      'spent.hit_dice',
      'spent.rage',
      'death_saves.success',
      'heroic_inspiration',
    ]);
  });
});

describe('applyPlay and playChange', () => {
  it('leaves unreadable keys as written when only conditions change (Review Focus 3)', () => {
    const fm: Record<string, unknown> = {
      hp_current: 'lots',
      spent: 3,
      conditions: 'poisoned',
      exhaustion: 9,
    };
    const { state } = readPlay(fm);
    expect(applyPlay(fm, { ...state, conditions: ['poisoned', 'prone'] })).toBe(true);
    expect(fm).toEqual({
      hp_current: 'lots',
      spent: 3,
      conditions: ['poisoned', 'prone'],
      exhaustion: 9,
    });
  });

  it('writes what is spent and a long rest takes the neutral keys out again', () => {
    const fm = wren();
    const changed = playChange(fm, (s) => ({
      ...s,
      temp: 4,
      deathSaves: { success: 1, failure: 0 },
      exhaustion: 1,
      spent: { ...s.spent, slots: [1], resources: { 'bardic-inspiration': 1 } },
    }));
    expect(changed).toBe(true);
    expect(fm.spent).toEqual({ slots: { 1: 1 }, 'bardic-inspiration': 1 });
    expect(fm.hp_temp).toBe(4);
    expect(fm.death_saves).toEqual({ success: 1, failure: 0 });
    expect(fm.exhaustion).toBe(1);

    const sheet = derive(readCharacter(fm)!, rules);
    expect(playChange(fm, (s) => longRest(s, sheet))).toBe(true);
    expect(fm.hp_current).toBe(39);
    for (const key of ['spent', 'hp_temp', 'death_saves', 'exhaustion']) {
      expect(fm).not.toHaveProperty(key);
    }
  });

  it('changes nothing for an operation that changes nothing (Review Focus 1)', () => {
    const fm = { ...wren(), conditions: 'poisoned', spent: { slots: { 1: '2' } }, exhaustion: 9 };
    const before = structuredClone(fm);
    expect(playChange(fm, (s) => s)).toBe(false);
    expect(fm).toEqual(before);
  });

  it('changes one entry inside spent and keeps the others as written', () => {
    const fm: Record<string, unknown> = { spent: { slots: { 1: 1, 2: 'x' }, rage: 1 } };
    expect(
      playChange(fm, (s) => ({ ...s, spent: { ...s.spent, slots: [0], resources: { rage: 2 } } })),
    ).toBe(true);
    expect(fm.spent).toEqual({ slots: { 2: 'x' }, rage: 2 });
  });

  it('keeps hp_current once written, as a number at full', () => {
    const fm: Record<string, unknown> = {};
    expect(playChange(fm, (s) => ({ ...s, hp: 39 }))).toBe(true);
    expect(fm).toEqual({ hp_current: 39 });
  });

  it('writes Hit Point Dice, pact slots, inspiration and a partial death_saves', () => {
    const fm: Record<string, unknown> = { death_saves: { failure: 3 } };
    playChange(fm, (s) => ({
      ...s,
      spent: { ...s.spent, pact: 1, hitDice: { 10: 2 } },
      inspiration: true,
    }));
    expect(fm).toEqual({
      death_saves: { failure: 3 },
      spent: { pact: 1, hit_dice: { d10: 2 } },
      heroic_inspiration: true,
    });
  });
});

describe('applyRestChoices', () => {
  it('stores each choice as a snapshot at the level and readCharacter keeps it', () => {
    const fm = wren();
    applyRestChoices(fm, { 'bard-spellcasting/spells': ['sleep', 'fear'] }, 6);
    expect(fm.rest_choices).toEqual({
      'bard-spellcasting/spells': { level: 6, values: ['sleep', 'fear'] },
    });
    expect(readCharacter(fm)!.rested).toEqual({
      'bard-spellcasting/spells': { level: 6, values: ['sleep', 'fear'] },
    });
  });

  it('keeps a malformed snapshot as level 0, so it is reported', () => {
    const fm = { ...wren(), rest_choices: { a: 'sleep', b: { level: 3, values: ['x'] } } };
    expect(readCharacter(fm)!.rested).toEqual({
      a: { level: 0, values: [] },
      b: { level: 3, values: ['x'] },
    });
    expect(readCharacter(wren())!).not.toHaveProperty('rested');
  });
});

describe('the fight and the note', () => {
  const state: PlayState = { ...FRESH, hp: 50, exhaustion: 2, conditions: ['prone'] };

  it('starts a fighter from the note, at most at the maximum', () => {
    expect(fighterStart(state, 39)).toEqual({
      hp: 39,
      temp: 0,
      conditions: [
        { name: 'prone', rounds: null },
        { name: 'exhaustion 2', rounds: null },
      ],
      saves: { ok: 0, fail: 0 },
    });
    expect(fighterStart(FRESH, 39).hp).toBe(39);
  });

  it("maps the fight's values back, rounds dropped", () => {
    const back = combatantPlay(state, {
      hp: 12,
      temp: 3,
      conditions: [
        { name: 'prone', rounds: null },
        { name: 'poisoned', rounds: 2 },
        { name: 'exhaustion 3', rounds: null },
      ],
      saves: { ok: 1, fail: 2 },
    });
    expect(back).toEqual({
      ...state,
      hp: 12,
      temp: 3,
      conditions: ['prone', 'poisoned'],
      exhaustion: 3,
      deathSaves: { success: 1, failure: 2 },
    });
    expect(
      combatantPlay(state, { hp: 1, temp: 0, conditions: [], saves: { ok: 0, fail: 0 } })
        .exhaustion,
    ).toBe(0);
  });
});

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
  writeRest,
} from '../src/character/play-note';
import { loadExampleVault } from './fixture';

const rules = loadRules([SRD_52]);

function party(name: string): Record<string, unknown> {
  const fm = loadExampleVault().find((n) => n.path.endsWith(`Party/${name}.md`))?.frontmatter;
  if (fm === undefined) throw new Error(`no ${name} in the example vault`);
  return structuredClone(fm);
}

const wren = () => party('Wren Ashdown');

describe('readPlay', () => {
  it("reads Wren's example note: 31 hit points, 4 temporary, a slot and an inspiration spent", () => {
    expect(readPlay(wren())).toEqual({
      state: {
        ...FRESH,
        hp: 31,
        temp: 4,
        spent: { ...FRESH.spent, slots: [1], resources: { 'bardic-inspiration': 1 } },
      },
      problems: [],
    });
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
    expect(fm.death_saves).toEqual({ success: 1 });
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

  it('takes a death save count back to 0 out of the note, and both with the key', () => {
    const fm: Record<string, unknown> = { death_saves: { success: 1, failure: 3 } };
    expect(playChange(fm, (s) => ({ ...s, deathSaves: { success: 0, failure: 3 } }))).toBe(true);
    expect(fm).toEqual({ death_saves: { failure: 3 } });
    expect(playChange(fm, (s) => ({ ...s, deathSaves: { success: 0, failure: 0 } }))).toBe(true);
    expect(fm).toEqual({});
  });

  it('reads hp_current 0 and "0" as 0, not as full', () => {
    expect(readPlay({ hp_current: 0 }).state.hp).toBe(0);
    expect(readPlay({ hp_current: '0' }).state.hp).toBe(0);
  });

  it('reads the conditions it can and keeps the others on a write', () => {
    const fm: Record<string, unknown> = { conditions: ['prone', 5, { x: 1 }] };
    expect(readPlay(fm)).toMatchObject({
      state: { conditions: ['prone'] },
      problems: ['conditions'],
    });
    expect(playChange(fm, (s) => ({ ...s, conditions: ['prone', 'poisoned'] }))).toBe(true);
    expect(fm.conditions).toEqual(['prone', 'poisoned', 5, { x: 1 }]);
    expect(playChange(fm, (s) => ({ ...s, conditions: [] }))).toBe(true);
    expect(fm.conditions).toEqual([5, { x: 1 }]);
    expect(playChange(fm, (s) => s)).toBe(false);
  });
});

describe('applyRestChoices', () => {
  it('stores each choice as a snapshot at the level and readCharacter keeps it', () => {
    const fm = wren();
    expect(applyRestChoices(fm, { 'bard-spellcasting/spells': ['sleep', 'fear'] }, 6)).toBe(true);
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

  it('reports a rest_choices that is not a map', () => {
    const fm = { ...wren(), rest_choices: 'sleep' };
    expect(readCharacter(fm)!.rested).toEqual({ rest_choices: { level: 0, values: [] } });
    expect(derive(readCharacter(fm)!, rules).missing).toContain('rest rest_choices');
  });

  it('merges with the snapshots there are, an empty list removing its key', () => {
    const fm: Record<string, unknown> = {
      rest_choices: { a: { level: 3, values: ['x'] }, b: { level: 4, values: ['y'] } },
    };
    expect(applyRestChoices(fm, { a: [], c: ['z'] }, 6)).toBe(true);
    expect(fm.rest_choices).toEqual({
      b: { level: 4, values: ['y'] },
      c: { level: 6, values: ['z'] },
    });
    expect(applyRestChoices(fm, { b: [], c: [] }, 6)).toBe(true);
    expect(fm).toEqual({});
    expect(applyRestChoices(fm, { a: [] }, 6)).toBe(false);
    expect(fm).toEqual({});
    expect(applyRestChoices(fm, { a: ['x'] }, 6)).toBe(true);
    expect(applyRestChoices(fm, { a: ['x'] }, 6)).toBe(false);
  });

  it('never writes over a malformed rest_choices or entry', () => {
    for (const rest of ['sleep', { a: 'sleep' }, { a: { level: 'x', values: [] } }]) {
      const fm: Record<string, unknown> = { rest_choices: structuredClone(rest) };
      expect(applyRestChoices(fm, { a: ['fear'], b: ['z'] }, 6)).toBe(false);
      expect(fm).toEqual({ rest_choices: rest });
    }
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
    expect(
      fighterStart({ ...state, conditions: ['Exhaustion 2', 'prone'] }, 39).conditions,
    ).toEqual([
      { name: 'prone', rounds: null },
      { name: 'exhaustion 2', rounds: null },
    ]);
  });

  it("maps the fight's values back, rounds dropped", () => {
    const back = combatantPlay(state, {
      hp: 12,
      temp: 3,
      conditions: [
        { name: 'prone', rounds: null },
        { name: 'poisoned', rounds: 2 },
        { name: 'Exhaustion 3', rounds: null },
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
    expect(
      combatantPlay(state, { hp: 0, temp: 0, conditions: [], saves: { ok: 5, fail: -1 } })
        .deathSaves,
    ).toEqual({ success: 3, failure: 0 });
  });
});

describe('writeRest', () => {
  const long = (s: PlayState, sheet: Parameters<typeof longRest>[1]) => longRest(s, sheet);
  const SPELLS = 'wizard-spellcasting/spells';

  it('writes the rest against the note as it stands now, a level added meanwhile included', () => {
    const fm = party('Corin Vale');
    fm.hp_current = 5;
    const levels = fm.levels as unknown[];
    levels.push({ class: 'fighter', hp: 'average', choices: {} });
    const max = derive(readCharacter(fm)!, rules).hp.total;
    expect(max).toBeGreaterThan(26);
    expect(writeRest(fm, rules, long, { [SPELLS]: ['shield'] })).toBe('ok');
    expect(fm.hp_current).toBe(max);
    expect(fm.rest_choices).toEqual({ [SPELLS]: { level: 4, values: ['shield'] } });
  });

  it('is ok when the choices are already stored as they are', () => {
    const fm = party('Corin Vale');
    fm.rest_choices = { [SPELLS]: { level: 3, values: ['shield'] } };
    expect(writeRest(fm, rules, long, { [SPELLS]: ['shield'] })).toBe('ok');
    expect(writeRest(fm, rules, long, {})).toBe('ok');
  });

  it('writes the rest but not the choices over an unreadable rest_choices', () => {
    const fm = party('Corin Vale');
    fm.hp_current = 5;
    fm.rest_choices = { [SPELLS]: 'shield' };
    expect(writeRest(fm, rules, long, { [SPELLS]: ['shield'] })).toBe('unreadable');
    expect(fm.hp_current).toBe(26);
    expect(fm.rest_choices).toEqual({ [SPELLS]: 'shield' });
  });

  it('writes nothing, no spell swap either, when the rest is refused at write time (M2)', () => {
    const fm = party('Corin Vale');
    // Down to 0 by the Battle tab while the dialog was open.
    fm.hp_current = 0;
    const before = structuredClone(fm);
    expect(writeRest(fm, rules, long, { [SPELLS]: ['shield'] })).toBe('refused');
    expect(fm).toEqual(before);
  });

  it('writes nothing into a note that is not a built character', () => {
    const fm: Record<string, unknown> = { type: 'character', hp_current: 3 };
    expect(writeRest(fm, rules, long, {})).toBe('not-built');
    expect(fm).toEqual({ type: 'character', hp_current: 3 });
  });
});

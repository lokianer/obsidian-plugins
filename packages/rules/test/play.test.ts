import { describe, expect, it } from 'vitest';

import {
  canRest,
  type Character,
  derive,
  exhaustionPenalty,
  FRESH,
  gainTemp,
  healVitals,
  hitDieHealing,
  isDead,
  loadRules,
  logDeathSave,
  longRest,
  type PlayState,
  shortRest,
  srd52,
  takeDamage,
  type Vitals,
  vitalsOf,
  withVitals,
} from '../src/index';

const srd = loadRules([srd52()]);

const vitals = (over: Partial<Vitals> = {}): Vitals => ({
  hp: 10,
  max: 20,
  temp: 0,
  deathSaves: { success: 0, failure: 0 },
  ...over,
});

const hero = (species: string, background: string, classes: [string, number][]): Character => ({
  rules: '2024',
  species,
  background,
  abilities: { str: 10, dex: 14, con: 14, int: 12, wis: 10, cha: 16 },
  choices: {},
  levels: classes.flatMap(([cls, n]) =>
    Array.from({ length: n }, () => ({ class: cls, hp: 'average' as const, choices: {} })),
  ),
  inventory: [],
  bonuses: [],
});

/** Corin Vale: human soldier, fighter 2 / wizard 1. */
const corin = derive(
  hero('human', 'soldier', [
    ['fighter', 2],
    ['wizard', 1],
  ]),
  srd,
);
/** Wren Ashdown: halfling bard 6. */
const wren = derive(hero('halfling', 'criminal', [['bard', 6]]), srd);
/** Sable Thorn: tiefling warlock. */
const sable = derive(hero('tiefling', 'sage', [['warlock', 5]]), srd);
const fighter = derive(hero('halfling', 'soldier', [['fighter', 2]]), srd);

const state = (over: Partial<PlayState> = {}): PlayState => ({ ...FRESH, ...over });

describe('takeDamage', () => {
  it('takes temporary hit points first', () => {
    expect(takeDamage(vitals({ temp: 5 }), 7)).toMatchObject({ hp: 8, temp: 0 });
  });

  it('counts a hit at 0 as a failed death save', () => {
    const down = vitals({ hp: 0, deathSaves: { success: 1, failure: 0 } });
    expect(takeDamage(down, 3).deathSaves).toEqual({ success: 1, failure: 1 });
  });

  it('starts a stable character over', () => {
    const stable = vitals({ hp: 0, deathSaves: { success: 3, failure: 0 } });
    expect(takeDamage(stable, 3).deathSaves).toEqual({ success: 0, failure: 1 });
  });

  it('starts a character stabilised with earlier failures over at one failure', () => {
    const stable = vitals({ hp: 0, deathSaves: { success: 3, failure: 2 } });
    const v = takeDamage(stable, 3);
    expect(v.deathSaves).toEqual({ success: 0, failure: 1 });
  });

  it('counts a critical hit at 0 as two failures', () => {
    const down = vitals({ hp: 0, deathSaves: { success: 1, failure: 0 } });
    expect(takeDamage(down, 3, true).deathSaves).toEqual({ success: 1, failure: 2 });
    const close = vitals({ hp: 0, deathSaves: { success: 0, failure: 2 } });
    expect(takeDamage(close, 3, true).deathSaves.failure).toBe(3);
  });

  it('ignores a critical hit for death saves above 0', () => {
    expect(takeDamage(vitals({ hp: 10 }), 3, true).deathSaves).toEqual({ success: 0, failure: 0 });
  });

  it('kills a character already at 0 when the damage reaches the maximum', () => {
    const down = vitals({ hp: 0, max: 20, deathSaves: { success: 2, failure: 0 } });
    expect(takeDamage(down, 20).deathSaves).toEqual({ success: 0, failure: 3 });
    expect(takeDamage(down, 19).deathSaves).toEqual({ success: 2, failure: 1 });
  });

  it('kills at once when the damage left over reaches the maximum', () => {
    const v = takeDamage(vitals({ hp: 5, max: 20 }), 25);
    expect(v.hp).toBe(0);
    expect(v.deathSaves.failure).toBe(3);
  });

  it('only drops to 0 when the damage left over stays below the maximum', () => {
    expect(takeDamage(vitals({ hp: 5, max: 20 }), 24)).toMatchObject({
      hp: 0,
      deathSaves: { success: 0, failure: 0 },
    });
  });
});

describe('logDeathSave', () => {
  const down = (success: number, failure: number) =>
    vitals({ hp: 0, deathSaves: { success, failure } });

  it('counts successes and failures up to 3', () => {
    expect(logDeathSave(down(1, 1), true).deathSaves).toEqual({ success: 2, failure: 1 });
    expect(logDeathSave(down(1, 1), false).deathSaves).toEqual({ success: 1, failure: 2 });
    expect(logDeathSave(down(0, 3), false).deathSaves).toEqual({ success: 0, failure: 3 });
  });

  it('clears the failures when the third success makes the character stable', () => {
    expect(logDeathSave(down(2, 2), true).deathSaves).toEqual({ success: 3, failure: 0 });
  });

  it('changes nothing above 0 hit points, when stable or when dead', () => {
    expect(logDeathSave(vitals(), true)).toEqual(vitals());
    expect(logDeathSave(down(3, 0), false)).toEqual(down(3, 0));
    expect(logDeathSave(down(1, 3), true)).toEqual(down(1, 3));
  });
});

describe('healVitals', () => {
  it('brings a downed character back with fresh death saves', () => {
    const down = vitals({ hp: 0, deathSaves: { success: 1, failure: 2 } });
    expect(healVitals(down, 3)).toMatchObject({ hp: 3, deathSaves: { success: 0, failure: 0 } });
  });

  it('leaves the dead dead', () => {
    const dead = vitals({ hp: 0, deathSaves: { success: 0, failure: 3 } });
    expect(healVitals(dead, 3)).toEqual(dead);
  });

  it('heals up to the maximum', () => {
    expect(healVitals(vitals({ hp: 18 }), 5).hp).toBe(20);
  });
});

describe('gainTemp', () => {
  it('keeps the higher amount', () => {
    expect(gainTemp(vitals({ temp: 10 }), 12).temp).toBe(12);
    expect(gainTemp(vitals({ temp: 12 }), 10).temp).toBe(12);
  });
});

describe('vitalsOf and withVitals', () => {
  it('reads null hit points as full and clamps the rest', () => {
    expect(vitalsOf(FRESH, 20).hp).toBe(20);
    expect(vitalsOf(state({ hp: 30 }), 20).hp).toBe(20);
    expect(vitalsOf(state({ hp: -4 }), 20).hp).toBe(0);
  });

  it('writes hit points, temporary hit points and death saves back', () => {
    const next = withVitals(
      state({ exhaustion: 1 }),
      vitals({ hp: 0, temp: 2, deathSaves: { success: 1, failure: 1 } }),
    );
    expect(next).toMatchObject({
      hp: 0,
      temp: 2,
      deathSaves: { success: 1, failure: 1 },
      exhaustion: 1,
    });
  });
});

describe('rests', () => {
  it('needs at least 1 hit point, no third failure and exhaustion below 6', () => {
    expect(canRest(FRESH)).toBe(true);
    expect(canRest(state({ hp: 1 }))).toBe(true);
    expect(canRest(state({ hp: 0 }))).toBe(false);
    expect(canRest(state({ deathSaves: { success: 0, failure: 3 } }))).toBe(false);
    expect(canRest(state({ exhaustion: 6 }))).toBe(false);
  });

  it('is dead at three failed death saves or exhaustion 6, the one predicate (final review M5)', () => {
    expect(isDead(FRESH)).toBe(false);
    expect(isDead(state({ deathSaves: { success: 0, failure: 2 }, exhaustion: 5 }))).toBe(false);
    expect(isDead(state({ deathSaves: { success: 0, failure: 3 } }))).toBe(true);
    expect(isDead(state({ exhaustion: 6 }))).toBe(true);
  });

  it('does nothing at 0 hit points', () => {
    const down = state({ hp: 0, spent: { ...FRESH.spent, pact: 2 } });
    expect(shortRest(down, corin, [{ die: 10, healing: 7 }])).toBe(down);
    expect(longRest(down, corin)).toBe(down);
  });

  it('spends each hit point die from its pool, ignoring dice without one left', () => {
    const next = shortRest(state({ hp: 1 }), corin, [
      { die: 10, healing: 7 },
      { die: 6, healing: 3 },
      { die: 6, healing: 3 },
    ]);
    expect(next.spent.hitDice).toEqual({ 10: 1, 6: 1 });
    expect(next.hp).toBe(11);
  });

  it('heals no further than the maximum', () => {
    const max = corin.hp.total;
    const next = shortRest(state({ hp: max - 2 }), corin, [{ die: 10, healing: 7 }]);
    expect(next.hp).toBe(max);
  });

  it('gives short-rest resources back in full and others their short-rest uses', () => {
    const spent = (resources: Record<string, number>) => ({ ...FRESH.spent, resources });
    expect(
      shortRest(state({ spent: spent({ 'bardic-inspiration': 3 }) }), wren, []).spent.resources,
    ).toEqual({});
    expect(
      shortRest(state({ spent: spent({ 'second-wind': 2 }) }), fighter, []).spent.resources,
    ).toEqual({ 'second-wind': 1 });
  });

  it("gives a warlock's pact slots back on a short rest", () => {
    const next = shortRest(state({ spent: { ...FRESH.spent, pact: 2 } }), sable, []);
    expect(next.spent.pact).toBe(0);
  });

  it('restores everything but the conditions on a long rest', () => {
    const tired = state({
      hp: 3,
      temp: 5,
      exhaustion: 2,
      conditions: ['poisoned'],
      deathSaves: { success: 1, failure: 1 },
      spent: { slots: [2, 1], pact: 1, hitDice: { 10: 2 }, resources: { 'second-wind': 2 } },
    });
    const next = longRest(tired, corin);
    expect(next).toMatchObject({
      hp: corin.hp.total,
      temp: 0,
      exhaustion: 1,
      conditions: ['poisoned'],
      deathSaves: { success: 0, failure: 0 },
      spent: FRESH.spent,
    });
    expect(longRest(state({ exhaustion: 0 }), corin).exhaustion).toBe(0);
  });

  it('gives a human Heroic Inspiration on a long rest; others keep theirs as it was', () => {
    expect(longRest(FRESH, corin).inspiration).toBe(true);
    expect(longRest(FRESH, wren).inspiration).toBe(false);
    expect(longRest(state({ inspiration: true }), wren).inspiration).toBe(true);
  });

  it('gives Heroic Inspiration to a 2024 human only, not a 2014 one (final review M7)', () => {
    const old = derive({ ...hero('human', 'soldier', [['fighter', 1]]), rules: '2014' }, srd);
    expect(old.rules).toBe('2014');
    expect(longRest(FRESH, old).inspiration).toBe(false);
    expect(longRest(state({ inspiration: true }), old).inspiration).toBe(true);
  });
});

describe('hitDieHealing and exhaustionPenalty', () => {
  it('heals at least 1 per die', () => {
    expect(hitDieHealing(1, -2)).toBe(1);
    expect(hitDieHealing(6, 2)).toBe(8);
  });

  it('takes 2 per level from d20 tests and 5 feet from speed', () => {
    expect(exhaustionPenalty(3)).toEqual({ d20: -6, speed: -15 });
  });
});

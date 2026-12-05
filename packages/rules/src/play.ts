// A character in play: hit points, death saves, what is spent, conditions, exhaustion and Heroic
// Inspiration, and how damage, healing and rests change them. Pure functions; every one returns a
// new value.

import type { Sheet } from './character';

export interface DeathSaves {
  success: number;
  failure: number;
}

/** Hit points as damage and healing see them: current, maximum, temporary, and death saves. */
export interface Vitals {
  hp: number;
  max: number;
  temp: number;
  deathSaves: DeathSaves;
}

export interface PlayState {
  /** Current hit points; null is full. */
  hp: number | null;
  temp: number;
  spent: {
    /** Spell slots by spell level (index 0 = level 1). */
    slots: number[];
    pact: number;
    /** Hit point dice by die size. */
    hitDice: Record<number, number>;
    /** By resource id. */
    resources: Record<string, number>;
  };
  conditions: string[];
  deathSaves: DeathSaves;
  exhaustion: number;
  inspiration: boolean;
}

export const FRESH: PlayState = {
  hp: null,
  temp: 0,
  spent: { slots: [], pact: 0, hitDice: {}, resources: {} },
  conditions: [],
  deathSaves: { success: 0, failure: 0 },
  exhaustion: 0,
  inspiration: false,
};

/**
 * Damage: temporary hit points first. Damage at 0 hit points is a failed death save, a critical
 * hit two (a stable character starts its saves again); damage left over at 0 that reaches the
 * maximum kills at once.
 */
export function takeDamage(v: Vitals, amount: number, critical = false): Vitals {
  if (amount <= 0) return v;
  const fromTemp = Math.min(v.temp, amount);
  const rest = amount - fromTemp;
  let deathSaves = v.deathSaves;
  if (rest - v.hp >= v.max) deathSaves = { success: 0, failure: 3 };
  else if (v.hp <= 0) {
    const { success, failure } =
      v.deathSaves.success >= 3 ? { success: 0, failure: 0 } : v.deathSaves;
    deathSaves = { success, failure: Math.min(3, failure + (critical ? 2 : 1)) };
  }
  return { ...v, temp: v.temp - fromTemp, hp: Math.max(0, v.hp - rest), deathSaves };
}

/**
 * A death save at 0 hit points, up to three each; the third success makes the character stable
 * and clears the failures. Above 0, stable or dead, nothing changes.
 */
export function logDeathSave(v: Vitals, success: boolean): Vitals {
  const saves = v.deathSaves;
  if (v.hp > 0 || saves.success >= 3 || saves.failure >= 3) return v;
  if (!success) return { ...v, deathSaves: { ...saves, failure: saves.failure + 1 } };
  const ok = saves.success + 1;
  return { ...v, deathSaves: { success: ok, failure: ok >= 3 ? 0 : saves.failure } };
}

/** Healing up to the maximum; from 0 the death saves start again; the dead stay dead. */
export function healVitals(v: Vitals, amount: number): Vitals {
  if (amount <= 0 || v.deathSaves.failure >= 3) return v;
  return {
    ...v,
    hp: Math.min(v.max, v.hp + amount),
    deathSaves: v.hp <= 0 ? { success: 0, failure: 0 } : v.deathSaves,
  };
}

/** Temporary hit points don't stack: the higher amount stays. */
export function gainTemp(v: Vitals, amount: number): Vitals {
  return { ...v, temp: Math.max(v.temp, amount) };
}

export function vitalsOf(state: PlayState, max: number): Vitals {
  return {
    hp: Math.min(max, Math.max(0, state.hp ?? max)),
    max,
    temp: state.temp,
    deathSaves: state.deathSaves,
  };
}

export function withVitals(state: PlayState, v: Vitals): PlayState {
  return { ...state, hp: v.hp, temp: v.temp, deathSaves: v.deathSaves };
}

/** Dead after three failed death saves or at exhaustion 6. */
export function isDead(state: Pick<PlayState, 'deathSaves' | 'exhaustion'>): boolean {
  return state.deathSaves.failure >= 3 || state.exhaustion >= 6;
}

/** A rest needs at least 1 hit point and a character that is not dead. */
export function canRest(state: PlayState): boolean {
  return (state.hp === null || state.hp >= 1) && !isDead(state);
}

/** One hit point die on a Short Rest: the roll plus the Constitution modifier, at least 1. */
export function hitDieHealing(roll: number, con: number): number {
  return Math.max(1, roll + con);
}

/**
 * A Short Rest: each hit point die rolled is spent from its pool (a die without one left is
 * ignored) and heals; short-rest resources come back in full, others regain their short-rest
 * uses; pact slots come back.
 */
export function shortRest(
  state: PlayState,
  sheet: Sheet,
  dice: { die: number; healing: number }[],
): PlayState {
  if (!canRest(state)) return state;
  const hitDice = { ...state.spent.hitDice };
  let healing = 0;
  for (const { die, healing: h } of dice) {
    const pool = sheet.hitDice.find((p) => p.die === die)?.count ?? 0;
    const used = hitDice[die] ?? 0;
    if (used >= pool) continue;
    hitDice[die] = used + 1;
    healing += h;
  }
  const resources = { ...state.spent.resources };
  for (const r of sheet.resources) {
    const used = resources[r.id];
    if (used === undefined) continue;
    const left = r.recharge === 'short' ? 0 : Math.max(0, used - r.shortRegain);
    if (left === 0) delete resources[r.id];
    else resources[r.id] = left;
  }
  const healed =
    healing > 0 ? withVitals(state, healVitals(vitalsOf(state, sheet.hp.total), healing)) : state;
  return { ...healed, spent: { ...state.spent, hitDice, resources, pact: 0 } };
}

/**
 * A Long Rest: full hit points, no temporary ones, nothing spent, fresh death saves, one level of
 * exhaustion less; a 2024 human (Resourceful) gains Heroic Inspiration. Conditions stay.
 */
export function longRest(state: PlayState, sheet: Sheet): PlayState {
  if (!canRest(state)) return state;
  return {
    ...state,
    hp: sheet.hp.total,
    temp: 0,
    spent: { slots: [], pact: 0, hitDice: {}, resources: {} },
    deathSaves: { success: 0, failure: 0 },
    exhaustion: Math.max(0, state.exhaustion - 1),
    inspiration:
      state.inspiration ||
      (sheet.rules === '2024' && sheet.features.some((f) => f.id === 'human-resourceful')),
  };
}

/** Exhaustion: −2 per level on every D20 Test, −5 feet of speed per level. */
export function exhaustionPenalty(level: number): { d20: number; speed: number } {
  return { d20: -2 * level, speed: -5 * level };
}

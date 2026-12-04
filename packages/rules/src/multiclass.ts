// The ability scores a class must have before a character may take a level in it. Pure.

import { type Ability, ABILITIES } from './basics';
import type { Character } from './character';
import type { Rules } from './data';
import { derive } from './derive';

/**
 * The abilities holding back a new level in `classId`: those below the prerequisite of that class
 * or of any class the character already has. Empty when it may take the class, and for the only
 * class it has.
 */
export function multiclassBlockers(character: Character, rules: Rules, classId: string): Ability[] {
  const have = new Set(character.levels.map((l) => l.class));
  if ([...have].every((c) => c === classId)) return [];
  const { abilities } = derive(character, rules);
  const blockers = new Set<Ability>();
  for (const id of new Set([...have, classId])) {
    const cls = rules.class(id);
    if (!cls) continue;
    const { requires, anyOf } = cls.multiclass;
    const listed = ABILITIES.filter((a) => requires[a] !== undefined);
    const met = (a: Ability) => abilities[a].score >= (requires[a] ?? 0);
    if (anyOf ? listed.some(met) : listed.every(met)) continue;
    for (const a of listed) if (anyOf || !met(a)) blockers.add(a);
  }
  return ABILITIES.filter((a) => blockers.has(a));
}

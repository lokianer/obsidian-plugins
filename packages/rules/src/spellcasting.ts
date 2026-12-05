// Spellcasting, spell slots (single class, multiclass, pact) and resources. Pure.

import type { Resource, Sheet, Spellcasting } from './character';
import type { Context } from './derive';
import type { Grant } from './model';

/** Spell slots by caster level (index 0 = level 1), from the multiclass spellcaster table. */
const SLOTS: readonly (readonly number[])[] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** Pact Magic by warlock level: how many slots, of which level. */
function pactSlots(level: number): Sheet['pact'] {
  if (level < 1) return null;
  const count = level === 1 ? 1 : level < 11 ? 2 : level < 17 ? 3 : 4;
  return { level: Math.min(5, Math.ceil(level / 2)), count };
}

type Progression = Extract<Grant, { kind: 'spellcasting' }>['progression'];

/** What a class level adds to the caster level; pact casters have their own slots. */
function casterShare(
  progression: Progression,
  level: number,
  round: (n: number) => number,
): number {
  return progression === 'full'
    ? level
    : progression === 'half'
      ? round(level / 2)
      : progression === 'third'
        ? round(level / 3)
        : 0;
}

/**
 * The highest spell level a single-class character of `progression` has a slot for at
 * `classLevel` (2024 rounding): 0 for none.
 */
export function maxSpellLevel(progression: Progression, classLevel: number): number {
  if (progression === 'pact') return pactSlots(classLevel)?.level ?? 0;
  const level = Math.min(20, casterShare(progression, classLevel, Math.ceil));
  return level > 0 ? (SLOTS[level - 1]?.length ?? 0) : 0;
}

export function spellcasting(
  ctx: Context,
  classes: Sheet['classes'],
): { spellcasting: Spellcasting[]; slots: number[]; pact: Sheet['pact'] } {
  const { mod, proficiency } = ctx;
  const casting = ctx.grants.flatMap(({ grant, p }) =>
    grant.kind === 'spellcasting' && p.owner !== null ? [{ grant, owner: p.owner }] : [],
  );
  const levelOf = (owner: string) => classes.find((c) => c.id === owner)?.level ?? 0;
  // Items (Robe of the Archmagi) and manual bonuses add to every class's attack and DC.
  let attack = 0;
  let dc = 0;
  for (const { grant } of ctx.grants) {
    if (grant.kind !== 'spell-bonus') continue;
    attack += grant.attack;
    dc += grant.dc;
  }
  for (const b of ctx.bonuses) {
    if (b.to === 'spell-attack') attack += b.value;
    if (b.to === 'spell-dc') dc += b.value;
  }
  const spellcasting = casting.map(({ grant, owner }): Spellcasting => ({
    class: owner,
    ability: grant.ability,
    dc: 8 + proficiency + mod[grant.ability] + dc,
    attack: proficiency + mod[grant.ability] + attack,
    prepared: ctx.amount(grant.prepared, owner),
    cantrips: ctx.amount(grant.cantrips, owner),
    list: grant.list,
    known: ctx.known.get(owner) ?? [],
    book: ctx.book.get(owner) ?? [],
  }));

  // Half and third casters round up in 2024 and down in 2014; a 2014 single-class half caster
  // has no slots at level 1.
  const round = ctx.character.rules === '2024' ? Math.ceil : Math.floor;
  const casterLevel = casting.reduce(
    (n, { grant, owner }) => n + casterShare(grant.progression, levelOf(owner), round),
    0,
  );
  const pact = casting.find(({ grant }) => grant.progression === 'pact');
  return {
    spellcasting,
    slots: casterLevel > 0 ? [...(SLOTS[Math.min(20, casterLevel) - 1] ?? [])] : [],
    pact: pact === undefined ? null : pactSlots(levelOf(pact.owner)),
  };
}

export function resources(ctx: Context): Resource[] {
  return ctx.grants.flatMap(({ grant, p }): Resource[] => {
    if (grant.kind !== 'resource') return [];
    const index = Math.max(1, ctx.classLevel(p.owner)) - 1;
    const die =
      grant.die === undefined
        ? null
        : typeof grant.die === 'string'
          ? grant.die
          : (grant.die.byLevel[index] ?? null);
    const recharge =
      typeof grant.recharge === 'string'
        ? grant.recharge
        : (grant.recharge.byLevel[index] ?? 'long');
    return [
      {
        id: grant.id,
        name: grant.name,
        uses: Math.max(grant.min ?? 0, ctx.amount(grant.uses, p.owner)),
        die,
        recharge,
        shortRegain: grant.shortRegain ?? 0,
      },
    ];
  });
}

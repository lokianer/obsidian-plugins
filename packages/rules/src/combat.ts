// Armour class and weapon attacks. Pure.

import type { Attack, Value } from './character';
import type { Context } from './derive';
import { dexPart, type InventoryEffects } from './items';
import type { WeaponDef } from './model';

const sum = (sources: Value['sources']): Value => ({
  total: sources.reduce((n, s) => n + s.value, 0),
  sources,
});

/**
 * The best of: the worn armour, each unarmoured formula, and 10 + Dexterity; then the shield,
 * AC bonuses and manual bonuses.
 */
export function armorClass(ctx: Context, armor: InventoryEffects): Value {
  const { mod } = ctx;
  const candidates: { sources: Value['sources']; shield: boolean }[] = [];
  if (armor.body !== null) {
    const body = armor.body.def;
    const dex = dexPart(body, mod.dex, ctx.grants);
    const sources = [{ label: armor.body.label, value: body.ac + armor.body.plus }];
    if (dex !== 0) sources.push({ label: 'dex', value: dex });
    candidates.push({ sources, shield: true });
  } else {
    candidates.push({
      sources: [
        { label: 'base', value: 10 },
        { label: 'dex', value: mod.dex },
      ],
      shield: true,
    });
    for (const { grant } of ctx.grants) {
      if (grant.kind !== 'ac' || (armor.shield !== null && !grant.shield)) continue;
      candidates.push({
        sources: [
          { label: grant.id, value: grant.base },
          ...grant.add.map((a) => ({ label: a, value: mod[a] })),
        ],
        shield: grant.shield,
      });
    }
  }
  const best = candidates.reduce((a, b) => (sum(b.sources).total > sum(a.sources).total ? b : a));
  const sources = [...best.sources];
  if (armor.shield !== null && best.shield) {
    sources.push({ label: armor.shield.label, value: 2 + armor.shield.plus });
  }
  for (const { grant, p } of ctx.grants) {
    if (grant.kind !== 'ac-bonus') continue;
    if (grant.when === 'armored' && armor.body === null) continue;
    if (grant.when === 'unarmored' && (armor.body !== null || armor.shield !== null)) continue;
    sources.push({ label: p.feature.id, value: grant.value });
  }
  for (const bonus of ctx.bonuses) {
    if (bonus.to === 'ac') sources.push({ label: 'bonus', value: bonus.value });
  }
  return sum(sources);
}

/** The `damage-bonus` grants that match a weapon: its property, ranged or melee. */
function damageBonus(ctx: Context, weapon: WeaponDef): number {
  let total = 0;
  for (const { grant, p } of ctx.grants) {
    if (grant.kind !== 'damage-bonus') continue;
    const { property, ranged } = grant.weapon;
    if (property !== undefined && !weapon.properties.includes(property)) continue;
    if (ranged !== undefined && ranged !== weapon.ranged) continue;
    total += ctx.amount(grant.value, p.owner);
  }
  return total;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? String(n) : '');

/** One attack per equipped weapon, with its +N and the manual attack and damage bonuses. */
export function attacks(ctx: Context, weapons: InventoryEffects['weapons']): Attack[] {
  const { mod } = ctx;
  const manual = (to: string) => ctx.bonuses.filter((b) => b.to === to);
  return weapons.map(({ def: weapon, plus, label, name }) => {
    const finesse = weapon.properties.includes('finesse');
    const ability = weapon.ranged ? 'dex' : finesse && mod.dex > mod.str ? 'dex' : 'str';
    // Trained by category (`martial`), by weapon (`longsword`) or by category with a property
    // (`martial-finesse`: the rogue's martial weapons that have Finesse).
    const trained = [
      weapon.category,
      weapon.id,
      ...weapon.properties.map((p) => `${weapon.category}-${p}`),
    ];
    const proficient = trained.some((id) => ctx.lists.weapon.includes(id));
    const toHit = [{ label: ability as string, value: mod[ability] }];
    if (proficient) toHit.push({ label: 'proficiency', value: ctx.proficiency });
    if (plus !== 0) toHit.push({ label, value: plus });
    for (const { grant, p } of ctx.grants) {
      if (grant.kind === 'attack-bonus' && grant.ranged === weapon.ranged) {
        toHit.push({ label: p.feature.id, value: grant.value });
      }
    }
    for (const b of manual('attack')) toHit.push({ label: 'bonus', value: b.value });
    const damage = manual('damage').reduce(
      (n, b) => n + b.value,
      mod[ability] + plus + damageBonus(ctx, weapon),
    );
    return {
      id: weapon.id,
      name,
      toHit: sum(toHit),
      damage: `${weapon.damage}${signed(damage)}`,
      type: weapon.type,
      properties: weapon.properties,
      mastery: weapon.mastery ?? null,
      proficient,
    };
  });
}

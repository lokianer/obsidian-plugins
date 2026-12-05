import { describe, expect, it } from 'vitest';
import { catalogueMonsters, catalogueSpells } from '../src/catalogue/data';
import { deMonsterTexts, srdMonsters } from '../src/monsters/data';
import type { DeEntry, SrdMonster } from '../src/monsters/model';
import { deSpellTexts, srd52DeTexts, srd52Spells, srdSpells } from '../src/spells/data';
import type { SrdSpell } from '../src/spells/model';

// The data sets are JSON strings parsed on first use. Every accessor is called here, so a malformed
// file fails the tests (and the build), not the plugin when a view first asks for it.

const isEntry = (e: DeEntry) =>
  Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && typeof e[1] === 'string';
const isEntries = (list: readonly DeEntry[] | undefined) =>
  list === undefined || (Array.isArray(list) && list.every(isEntry));

function monsterShape(m: SrdMonster): boolean {
  return (
    typeof m.cr === 'string' &&
    typeof m.type === 'string' &&
    typeof m.size === 'string' &&
    typeof m.ac === 'number' &&
    typeof m.hp === 'number' &&
    Array.isArray(m.moves) &&
    m.moves.every((x) => typeof x === 'string') &&
    typeof m.legendary === 'boolean' &&
    typeof m.spellcaster === 'boolean' &&
    typeof m.yaml === 'string'
  );
}

function spellShape(s: SrdSpell): boolean {
  const strings = (list: readonly string[]) =>
    Array.isArray(list) && list.every((x) => typeof x === 'string');
  return (
    typeof s.level === 'number' &&
    typeof s.school === 'string' &&
    typeof s.casting === 'string' &&
    typeof s.range === 'string' &&
    strings(s.components) &&
    typeof s.material === 'string' &&
    typeof s.duration === 'string' &&
    typeof s.concentration === 'boolean' &&
    typeof s.ritual === 'boolean' &&
    strings(s.classes) &&
    strings(s.damage) &&
    (s.save === null || typeof s.save === 'string') &&
    (s.attack === null || typeof s.attack === 'string') &&
    typeof s.text === 'string' &&
    typeof s.higher === 'string'
  );
}

describe('data sets parsed on first use', () => {
  it.each([
    ['srdMonsters', srdMonsters, 334],
    ['srdSpells', srdSpells, 319],
    ['srd52Spells', srd52Spells, 339],
    ['catalogueMonsters', catalogueMonsters, 1209],
    ['catalogueSpells', catalogueSpells, 260],
  ] as const)('%s parses once and keeps every record', (_name, load, count) => {
    const list = load();
    expect(load()).toBe(list);
    expect(list).toHaveLength(count);
    for (const x of list)
      expect(typeof x.index === 'string' && typeof x.name === 'string').toBe(true);
  });

  it('keeps the shape of every monster', () => {
    for (const m of [...srdMonsters(), ...catalogueMonsters()])
      expect(monsterShape(m), m.index).toBe(true);
    for (const m of catalogueMonsters()) {
      expect(typeof m.nameDe, m.index).toBe('string');
      expect(typeof m.summary?.en === 'string' && typeof m.summary.de === 'string', m.index).toBe(
        true,
      );
    }
  });

  it('keeps the shape of every spell', () => {
    for (const s of [...srdSpells(), ...srd52Spells(), ...catalogueSpells()])
      expect(spellShape(s), s.index).toBe(true);
    for (const s of catalogueSpells()) expect(typeof s.nameDe, s.index).toBe('string');
  });

  it('has a German text for every SRD monster and spell that had one', () => {
    const monsters = deMonsterTexts();
    const spells = deSpellTexts();
    const spells52 = srd52DeTexts();
    expect(deMonsterTexts()).toBe(monsters);
    expect(deSpellTexts()).toBe(spells);
    expect(srd52DeTexts()).toBe(spells52);
    expect(Object.keys(spells52).length).toBe(339);
    expect(Object.keys(monsters).length).toBe(334);
    expect(Object.keys(spells).length).toBe(319);
    for (const [index, de] of Object.entries(monsters)) {
      const ok =
        isEntries(de.traits) &&
        isEntries(de.actions) &&
        isEntries(de.bonusActions) &&
        isEntries(de.reactions) &&
        isEntries(de.legendaryActions) &&
        (de.legendary === undefined || typeof de.legendary === 'string');
      expect(ok, index).toBe(true);
    }
    const optional = (value: unknown) => value === undefined || typeof value === 'string';
    for (const [index, de] of [...Object.entries(spells), ...Object.entries(spells52)]) {
      const ok =
        typeof de.text === 'string' &&
        [de.higher, de.material, de.casting, de.range, de.duration].every(optional);
      expect(ok, index).toBe(true);
    }
  });
});

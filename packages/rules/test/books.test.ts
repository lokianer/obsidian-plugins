// The book data sets (C6): parsed on first use, merged after the SRD, an SRD id always winning.
// Every record here is invented; the repository holds no book text.

import { describe, expect, it } from 'vitest';

import {
  type Character,
  checkRules,
  derive,
  frhof,
  loadRules,
  phb24,
  type RulesData,
  srd52,
  type Text,
} from '../src/index';

const text = (en: string): Text => ({ en, de: en });
const empty = (): RulesData =>
  Object.fromEntries(Object.keys(srd52()).map((k) => [k, []])) as unknown as RulesData;

/** An invented book whose only subclass takes the SRD Life Domain's id. */
const clash: RulesData = {
  ...empty(),
  subclasses: [
    {
      id: 'cleric/life-domain',
      class: 'cleric',
      rules: '2024',
      name: { en: 'Domain of the Pale Lantern' },
      source: 'fixture-book',
      summary: text('A made-up domain.'),
      features: [],
    },
  ],
};

const cleric = (subclass: string): Character => ({
  rules: '2024',
  species: 'human',
  background: 'acolyte',
  abilities: { str: 10, dex: 12, con: 14, int: 8, wis: 16, cha: 13 },
  choices: {},
  levels: Array.from({ length: 3 }, (_, i): Character['levels'][number] => ({
    class: 'cleric',
    hp: i === 0 ? 'max' : 'average',
    choices: i === 2 ? { 'cleric-subclass/subclass': [subclass] } : {},
  })),
  inventory: [],
  bonuses: [],
});

describe('the book data sets', () => {
  it('parses each book once, on first use, with only the four record lists', () => {
    for (const book of [phb24, frhof]) {
      const a = book();
      expect(book()).toBe(a);
      expect(Object.keys(a).sort()).toEqual(Object.keys(srd52()).sort());
      for (const [key, list] of Object.entries(a)) {
        if (!['subclasses', 'species', 'backgrounds', 'feats'].includes(key)) {
          expect(list, key).toEqual([]);
        }
      }
    }
  });

  it('resolves every SRD id as before when the books are merged in', () => {
    const srd = loadRules([srd52()]);
    const all = loadRules([srd52(), phb24(), frhof()]);
    const kinds = [
      ['classes', 'class'],
      ['subclasses', 'subclass'],
      ['species', 'species'],
      ['backgrounds', 'background'],
      ['feats', 'feat'],
      ['items', 'item'],
    ] as const;
    for (const [list, lookup] of kinds) {
      for (const { id } of srd.data[list]) expect(all[lookup](id), id).toBe(srd[lookup](id));
    }
    expect(checkRules(all)).toEqual([]);
  });

  it('keeps the SRD record when a book takes its id, and reports the duplicate', () => {
    const rules = loadRules([srd52(), clash]);
    expect(rules.subclass('cleric/life-domain')?.source).toBe('srd-5.2.1');
    expect(checkRules(rules)).toContain('duplicate id cleric/life-domain (subclasses)');
  });

  it('lists a subclass id that does not resolve as unknown and derives the rest', () => {
    const rules = loadRules([srd52(), phb24(), frhof()]);
    const sheet = derive(cleric('cleric/knowledge-domian'), rules);
    expect(sheet.unknown).toContain('cleric/knowledge-domian');
    expect(sheet.classes).toEqual([
      expect.objectContaining({ id: 'cleric', level: 3, subclass: null }),
    ]);
  });
});

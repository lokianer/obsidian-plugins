import { describe, expect, it } from 'vitest';

import { BOOKS, type BookKey } from '../src/catalogue/books';
import { withLibrary } from '../src/catalogue/merge';
import { readFilters as readMonsterFilters } from '../src/monsters/filter';
import type { SrdSpell } from '../src/spells/model';
import { readFilters as readSpellFilters } from '../src/spells/filter';
import { keepNewest, ORDER, RULES } from '../scripts/catalogue/books.mjs';

const NEW_BOOKS: BookKey[] = [
  'eepc',
  'scag',
  'vgm',
  'mtf',
  'ggr',
  'ai',
  'egw',
  'ftd',
  'bgg',
  'bmt',
];

describe('the books of K4', () => {
  it('knows every new book as a 2014 book with both titles', () => {
    for (const key of NEW_BOOKS) {
      expect(BOOKS[key].rules).toBe('2014');
      expect(BOOKS[key].en.length).toBeGreaterThan(0);
      expect(BOOKS[key].de.length).toBeGreaterThan(0);
    }
  });

  it('lists every book once in the builders order, with its rule set', () => {
    expect([...ORDER].sort()).toEqual(Object.keys(BOOKS).sort());
    expect(new Set(ORDER).size).toBe(ORDER.length);
    for (const key of Object.keys(BOOKS) as BookKey[]) {
      expect(RULES[key]).toBe(BOOKS[key].rules);
    }
    // The publication order for 2014 reprints, newest last.
    const at = (k: string) => ORDER.indexOf(k);
    expect(at('eepc')).toBeLessThan(at('xge'));
    expect(at('xge')).toBeLessThan(at('tce'));
    expect(at('vgm')).toBeLessThan(at('mpmm'));
    expect(at('mpmm')).toBeLessThan(at('bmt'));
  });

  it('keeps the newest of a reprinted spell and names the older books', () => {
    const entry = (book: string, slug: string) => ({
      index: `${book}/${slug}`,
      name: slug,
    });
    const all = keepNewest(
      {
        xge: [entry('xge', 'ember-thread'), entry('xge', 'only-xge')],
        eepc: [entry('eepc', 'ember-thread')],
        phb24: [entry('phb24', 'ember-thread')],
      },
      (e: { name: string }) => e.name,
    );
    const byIndex = new Map(all.map((e: { index: string }) => [e.index, e]));
    expect(byIndex.get('xge/ember-thread')).toMatchObject({ source: 'xge', reprints: ['eepc'] });
    expect(byIndex.has('eepc/ember-thread')).toBe(false);
    expect(byIndex.get('xge/only-xge')).toMatchObject({ reprints: [] });
    // Another rule set is another entry.
    expect(byIndex.get('phb24/ember-thread')).toMatchObject({ reprints: [] });
  });

  it('applies a library section of an older book to a reprinted spell', () => {
    const spell = {
      index: 'xge/ember-thread',
      name: 'Ember Thread',
      source: 'xge',
      reprints: ['eepc'],
      text: '',
      higher: '',
    } as unknown as SrdSpell;
    const sections = new Map([['eepc/ember-thread', { text: 'Full words.', higher: '' }]]);
    expect(withLibrary([spell], sections)[0]?.library?.text).toBe('Full words.');
    // The text of an older print says which book it is from.
    expect(withLibrary([spell], sections)[0]?.library?.from).toBe('eepc');
    // The newest book's own section wins and names no other book.
    sections.set('xge/ember-thread', { text: 'Newer.', higher: '' });
    expect(withLibrary([spell], sections)[0]?.library?.text).toBe('Newer.');
    expect(withLibrary([spell], sections)[0]?.library?.from).toBeUndefined();
  });

  it('reads saved filters naming the new books and drops unknown ones', () => {
    expect(readSpellFilters({ sources: ['vgm', 'nope'] }).sources).toEqual(['vgm']);
    expect(readMonsterFilters({ sources: ['vgm', 'nope'] }).sources).toEqual(['vgm']);
    expect(readMonsterFilters({ sources: ['bmt', 'xge', 'eepc'] }).sources).toEqual(['bmt']);
  });
});

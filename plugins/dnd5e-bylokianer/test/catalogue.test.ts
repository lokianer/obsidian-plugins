import { describe, expect, it } from 'vitest';

import { BOOKS, type BookKey, isBookKey, type RulesSetting } from '../src/catalogue/books';
import { catalogueSlug, librarySections } from '../src/catalogue/library';
import { byPreference, withLibrary } from '../src/catalogue/merge';
import { catalogueSpells } from '../src/catalogue/data';
import { srdSpells } from '../src/spells/data';
import { filterSpells, NO_FILTERS, readFilters } from '../src/spells/filter';
import { spellFinder } from '../src/spells/links';
import { spellName, spellText } from '../src/spells/meta';
import type { SrdSpell } from '../src/spells/model';

// Invented spells: no text from any book.
const base: SrdSpell = {
  index: 'ember-thread',
  name: 'Ember Thread',
  level: 1,
  school: 'evocation',
  casting: '1 action',
  range: '30 feet',
  components: ['V', 'S'],
  material: '',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  classes: ['wizard'],
  damage: ['fire'],
  save: null,
  attack: 'ranged',
  text: '',
  higher: '',
};

const of = (patch: Partial<SrdSpell>): SrdSpell => ({ ...base, ...patch });

const old = of({
  index: 'phb14/ember-thread',
  rules: '2014',
  source: 'phb14',
  nameDe: 'Glutfaden',
  summary: { en: 'A thread of fire.', de: 'Ein Faden aus Feuer.' },
});
const fresh = of({
  index: 'phb24/ember-thread',
  rules: '2024',
  source: 'phb24',
  nameDe: 'Glutfaden',
  summary: { en: 'A brighter thread.', de: 'Ein hellerer Faden.' },
});
const lantern = of({
  index: 'xge/gloom-lantern',
  name: 'Gloom Lantern',
  level: 2,
  rules: '2014',
  source: 'xge',
  nameDe: 'Düsterlaterne',
  summary: { en: 'Dims the light.', de: 'Dämpft das Licht.' },
});
const srd = of({ index: 'srd-spark', name: 'Spark', text: 'SRD text.' });

describe('catalogue spells', () => {
  it('names a catalogue spell by its German name in German', () => {
    expect(spellName(old, 'de')).toBe('Glutfaden');
    expect(spellName(old, 'en')).toBe('Ember Thread');
  });

  it('shows the summary without a library text, the library text with one', () => {
    expect(spellText(old, 'de')).toEqual({
      text: 'Ein Faden aus Feuer.',
      higher: '',
      material: '',
    });
    const full = { ...old, library: { text: 'Full words.', higher: 'More dice.' } };
    expect(spellText(full, 'en')).toMatchObject({ text: 'Full words.', higher: 'More dice.' });
    expect(spellText(full, 'de')).toMatchObject({ text: 'Full words.', higher: 'More dice.' });
  });

  it('filters by rule set and by book, and finds German names', () => {
    const all = [srd, old, fresh, lantern];
    const name = (s: SrdSpell) => s.name;
    const ids = (f: Partial<typeof NO_FILTERS>) =>
      filterSpells(all, { ...NO_FILTERS, ...f }, name).map((s) => s.index);
    expect(ids({ rules: ['2024'] })).toEqual(['phb24/ember-thread']);
    expect(ids({ rules: ['2014'] })).toEqual([
      'phb14/ember-thread',
      'srd-spark',
      'xge/gloom-lantern',
    ]);
    expect(ids({ sources: ['xge'] })).toEqual(['xge/gloom-lantern']);
    expect(ids({ sources: ['srd'] })).toEqual(['srd-spark']);
    expect(ids({ query: 'düster' })).toEqual(['xge/gloom-lantern']);
  });

  it('finds a reprint under every book that printed it', () => {
    const reprint: SrdSpell = { ...lantern, reprints: ['eepc'] };
    const ids = (f: Partial<typeof NO_FILTERS>) =>
      filterSpells([srd, reprint], { ...NO_FILTERS, ...f }, (s) => s.name).map((s) => s.index);
    expect(ids({ sources: ['eepc'] })).toEqual(['xge/gloom-lantern']);
    expect(ids({ sources: ['xge'] })).toEqual(['xge/gloom-lantern']);
    expect(ids({ sources: ['scag'] })).toEqual([]);
  });

  it('reads the rule and book filters back', () => {
    const read = readFilters({ rules: ['2024', 'x'], sources: ['xge', 7] });
    expect(read.rules).toEqual(['2024']);
    expect(read.sources).toEqual(['xge']);
  });

  it('attaches library sections to catalogue entries only', () => {
    const sections = new Map([
      ['phb24/ember-thread', { text: 'Full.', higher: '' }],
      ['srd-spark', { text: 'Other.', higher: '' }],
    ]);
    const [s, f] = withLibrary([srd, fresh], sections);
    expect(s).toBe(srd);
    expect(f?.library).toEqual({ text: 'Full.', higher: '' });
  });

  it('links a name in a stat block to own, then SRD, then the preferred rule set', () => {
    const find = (text: string, list: SrdSpell[], rules: RulesSetting) =>
      spellFinder(byPreference(list, rules))(text)[0]?.index;
    const all = [old, fresh, lantern];
    expect(find('Ember Thread', all, '2024')).toBe('phb24/ember-thread');
    expect(find('ember thread', all, '2014')).toBe('phb14/ember-thread');
    expect(find('Ember Thread', all, 'both')).toBe('phb24/ember-thread');
    expect(find('Glutfaden', all, '2014')).toBe('phb14/ember-thread');
    const own = of({ index: 'own', path: 'Spells/Ember Thread.md' });
    expect(find('Ember Thread', [...all, own], '2024')).toBe('own');
    const srdEmber = of({ index: 'ember-thread' });
    expect(find('Ember Thread', [...all, srdEmber], '2024')).toBe('ember-thread');
    expect(find('Nothing', all, '2024')).toBeUndefined();
  });
});

describe('library notes', () => {
  const note = [
    '---',
    'type: library',
    'source: xge',
    '---',
    '',
    '# A book',
    '',
    'Intro text.',
    '',
    '## Ember Thread ',
    '',
    'First paragraph.',
    '',
    'Second paragraph.',
    '',
    '**At Higher Levels.** More threads.',
    '',
    '## Tasha’s Gloom Lantern',
    '',
    'Dims.',
  ].join('\n');

  it('cuts a note into sections keyed by book and slugged heading', () => {
    const sections = librarySections('xge', note);
    expect([...sections.keys()]).toEqual(['xge/ember-thread', 'xge/tashas-gloom-lantern']);
    expect(sections.get('xge/ember-thread')).toEqual({
      text: 'First paragraph.\n\nSecond paragraph.',
      higher: 'More threads.',
    });
    expect(sections.get('xge/tashas-gloom-lantern')).toEqual({ text: 'Dims.', higher: '' });
  });

  it('slugs names the way catalogue indexes are made', () => {
    expect(catalogueSlug("Tasha's Hideous Laughter")).toBe('tashas-hideous-laughter');
    expect(catalogueSlug('Antipathy/Sympathy')).toBe('antipathy-sympathy');
    expect(catalogueSlug('Melf’s Minute Meteors')).toBe('melfs-minute-meteors');
  });
});

describe('the spell catalogue', () => {
  it('has unique keys, a book and rule set, two summaries and no book text on every entry', () => {
    const keys = new Set(catalogueSpells().map((s) => s.index));
    expect(keys.size).toBe(catalogueSpells().length);
    for (const spell of catalogueSpells()) {
      expect(spell.index).toBe(`${spell.source}/${catalogueSlug(spell.name)}`);
      expect(isBookKey(spell.source)).toBe(true);
      expect(spell.rules).toBe(BOOKS[spell.source as BookKey].rules);
      expect(spell.nameDe).not.toBe('');
      expect(spell.summary?.en.length).toBeGreaterThan(20);
      expect(spell.summary?.de.length).toBeGreaterThan(20);
      expect(spell.summary!.en.length).toBeLessThanOrEqual(400);
      expect(spell.text).toBe('');
      expect(spell.higher).toBe('');
    }
  });

  it('holds no SRD spell of the same rule set', () => {
    const srd = new Set(srdSpells().map((s) => s.name.toLowerCase()));
    const clash = catalogueSpells().filter(
      (s) => s.rules === '2014' && srd.has(s.name.toLowerCase()),
    );
    expect(clash.map((s) => s.index)).toEqual([]);
  });
});

describe('catalogue names', () => {
  it('accepts only real book keys', () => {
    expect(isBookKey('xge')).toBe(true);
    expect(isBookKey('toString')).toBe(false);
    expect(isBookKey('constructor')).toBe(false);
  });

  it('gives no entry the German name of a different SRD spell, and a 2024 version the SRD’s', () => {
    const deOf = new Map(srdSpells().map((s) => [s.name.toLowerCase(), spellName(s, 'de')]));
    const srdByDe = new Map(srdSpells().map((s) => [spellName(s, 'de').toLowerCase(), s.name]));
    const wrong = catalogueSpells()
      .filter((s) => {
        const same = deOf.get(s.name.toLowerCase());
        if (same !== undefined) return s.nameDe !== same;
        return srdByDe.has((s.nameDe ?? '').toLowerCase());
      })
      .map((s) => `${s.index}: ${s.nameDe}`);
    expect(wrong).toEqual([]);
  });

  it('lists no spell name twice within a rule set, in English or in German', () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const s of catalogueSpells()) {
      for (const [lang, name] of [
        ['en', s.name],
        ['de', s.nameDe ?? s.name],
      ] as const) {
        const key = `${s.rules}:${lang}:${name.toLowerCase()}`;
        const other = seen.get(key);
        if (other !== undefined) clash.push(`${other} / ${s.index}: ${name}`);
        else seen.set(key, s.index);
      }
    }
    expect(clash).toEqual([]);
  });
});

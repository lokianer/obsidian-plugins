import { describe, expect, it } from 'vitest';

import { BOOKS, type BookKey, isBookKey, type RulesSetting } from '../src/catalogue/books';
import { catalogueSlug, librarySections } from '../src/catalogue/library';
import { byPreference, withLibrary } from '../src/catalogue/merge';
import { catalogueSpells } from '../src/catalogue/data';
import { srd52Spells, srdSpells } from '../src/spells/data';
import { filterSpells, NO_FILTERS, readFilters } from '../src/spells/filter';
import { spellFinder } from '../src/spells/links';
import { spellName, spellText } from '../src/spells/meta';
import type { SrdSpell } from '../src/spells/model';
import { phb24KeysOf, srd52IndexOf } from '../src/spells/twins';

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
    // SRD 5.1 is 2014: under 2024 the 2024 book comes first, under 2014 the SRD.
    const srdEmber = of({ index: 'ember-thread' });
    expect(find('Ember Thread', [...all, srdEmber], '2024')).toBe('phb24/ember-thread');
    expect(find('Ember Thread', [...all, srdEmber], '2014')).toBe('ember-thread');
    const srd52Ember = of({ index: 'srd52/ember-thread', rules: '2024', source: 'srd52' });
    expect(find('Ember Thread', [...all, srdEmber, srd52Ember], '2024')).toBe('srd52/ember-thread');
    expect(find('Ember Thread', [...all, srd52Ember], '2014')).toBe('phb14/ember-thread');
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

  it('holds no phb24 copy of an SRD 5.2.1 spell', () => {
    const srd = new Set(srd52Spells().map((s) => s.index.slice(6)));
    const phb = catalogueSpells().filter((s) => s.source === 'phb24');
    expect(phb).toHaveLength(52);
    expect(phb.some((s) => srd.has(s.index.slice(6)))).toBe(false);
    expect(phb.map((s) => s.index)).not.toContain('phb24/melfs-acid-arrow');
    expect(catalogueSpells()).toHaveLength(260);
    expect(catalogueSpells().map((s) => s.index)).toContain('phb14/hex');
  });

  it('links a stat block name to the preferred rule set', () => {
    const all = [...srdSpells(), ...srd52Spells(), ...catalogueSpells()];
    const at = (rules: RulesSetting) =>
      spellFinder(byPreference(all, rules))('casts Fireball')[0]?.index;
    expect(at('2014')).toBe('fireball');
    expect(at('2024')).toBe('srd52/fireball');
    expect(at('both')).toBe('srd52/fireball');
    expect(spellFinder(byPreference(all, '2014'))('Hex')[0]?.index).toBe('phb14/hex');
  });

  it('links a German name two SRDs give two spells by the preferred rule set', () => {
    // "Botschaft" is Sending in SRD 5.1 (the plugin's German) and Message in SRD 5.2.1.
    const all = [...srdSpells(), ...srd52Spells(), ...catalogueSpells()];
    const at = (rules: RulesSetting, text: string) =>
      spellFinder(byPreference(all, rules))(text)[0]?.index;
    expect(at('2014', 'Botschaft')).toBe('sending');
    expect(at('2024', 'Botschaft')).toBe('srd52/message');
    expect(at('2024', 'Verständigung')).toBe('srd52/sending');
    expect(at('2014', 'Nachricht')).toBe('message');
  });

  it('filters by the SRD 5.2.1 and reads old filters', () => {
    expect(readFilters({ sources: ['srd52', 'phb24'] }).sources).toEqual(['srd52', 'phb24']);
    const only = filterSpells(
      [...srdSpells(), ...srd52Spells()],
      { ...NO_FILTERS, sources: ['srd52'] },
      (s) => s.name,
    );
    expect(only).toHaveLength(339);
  });

  it('names the SRD 5.2.1 twin of a dropped phb24 key, and the phb24 keys of an SRD 5.2.1 spell', () => {
    expect(srd52IndexOf('phb24/fireball')).toBe('srd52/fireball');
    expect(srd52IndexOf('phb24/melfs-acid-arrow')).toBe('srd52/acid-arrow');
    expect(srd52IndexOf('phb24/feeblemind')).toBe('srd52/befuddlement');
    expect(srd52IndexOf('phb14/hex')).toBeUndefined();
    expect(srd52IndexOf('fireball')).toBeUndefined();
    expect(phb24KeysOf('srd52/acid-arrow')).toEqual(['phb24/acid-arrow', 'phb24/melfs-acid-arrow']);
    expect(phb24KeysOf('srd52/hex')).toEqual(['phb24/hex']);
    expect(phb24KeysOf('hex')).toEqual([]);
    // Every alias names an SRD 5.2.1 spell, and the catalogue holds none of the book's names.
    const srd52 = new Set(srd52Spells().map((s) => s.index));
    const kept = new Set(catalogueSpells().map((s) => s.index));
    for (const s of srd52Spells()) {
      for (const key of phb24KeysOf(s.index)) {
        expect(srd52IndexOf(key)).toBe(s.index);
        expect(kept.has(key)).toBe(false);
      }
    }
    expect(srd52.size).toBe(339);
  });

  it('attaches a phb24 library section to the SRD 5.2.1 spell it became', () => {
    const acid = srd52Spells().find((s) => s.index === 'srd52/acid-arrow')!;
    const fire = srd52Spells().find((s) => s.index === 'srd52/fireball')!;
    const sections = new Map([
      ['phb24/melfs-acid-arrow', { text: 'Library words.', higher: 'More.' }],
    ]);
    const [a, f] = withLibrary([acid, fire], sections);
    expect(a?.library).toEqual({ text: 'Library words.', higher: 'More.' });
    expect(f).toBe(fire);
    // English shows the GM's library text; German keeps the official German SRD text.
    expect(spellText(a!, 'en').text).toBe('Library words.');
    expect(spellText(a!, 'de').text).toBe(spellText(acid, 'de').text);
    expect(spellText(acid, 'de').text).not.toBe(acid.text);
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

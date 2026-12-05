import { checkRules, frhof, loadRules, phb24, srd52 } from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { readableId } from '../src/catalogue/books';
import { catalogueSpells } from '../src/catalogue/data';

import { DE_NAMES } from '../src/spells/de';
import { deSpellTexts, srdSpells } from '../src/spells/data';
import { filterSpells, levelCounts, NO_FILTERS, readFilters } from '../src/spells/filter';
import { castingTime, components, duration, levelLine, range } from '../src/spells/meta';
import { listsSpells, spellFinder } from '../src/spells/links';
import { spellResolver } from '../src/spells/lookup';
import type { SrdSpell } from '../src/spells/model';
import { draftFromSpell, emptyDraft, parseSpellJson, spellNoteText } from '../src/spells/draft';
import { ownIndex, parseOwnSpell } from '../src/spells/own';

const spell = (index: string) => srdSpells().find((s) => s.index === index);

describe('spells the rules grant', () => {
  it('names only spells the plugin resolves: SRD indexes and catalogue keys', () => {
    const known = new Set([...srdSpells(), ...catalogueSpells()].map((s) => s.index));
    expect(checkRules(loadRules([srd52(), phb24(), frhof()]), known)).toEqual([]);
  });
});

describe('SRD spells', () => {
  it('holds the 319 spells of the SRD 5.1: 24 cantrips, 295 of levels 1–9', () => {
    expect(srdSpells()).toHaveLength(319);
    expect(srdSpells().filter((s) => s.level === 0)).toHaveLength(24);
    expect(new Set(srdSpells().map((s) => s.index)).size).toBe(319);
  });

  it('matches the SRD on sample spells', () => {
    expect(spell('fireball')).toMatchObject({
      level: 3,
      school: 'evocation',
      casting: '1 action',
      range: '150 feet',
      components: ['V', 'S', 'M'],
      duration: 'Instantaneous',
      concentration: false,
      classes: ['sorcerer', 'wizard'],
      damage: ['fire'],
      save: 'dex',
    });
    expect(spell('fireball')?.text).toContain('8d6 fire damage');
    expect(spell('fireball')?.text).toContain('Dexterity saving throw');
    expect(spell('shield')).toMatchObject({
      level: 1,
      school: 'abjuration',
      casting: '1 reaction',
      duration: '1 round',
    });
    expect(spell('wish')).toMatchObject({ level: 9, school: 'conjuration', range: 'Self' });
    expect(spell('guidance')).toMatchObject({
      level: 0,
      school: 'divination',
      range: 'Touch',
      concentration: true,
      classes: ['cleric', 'druid'],
    });
    expect(spell('burning-hands')?.range).toBe('Self (15-foot cone)');
    expect(spell('detect-magic')).toMatchObject({ ritual: true, concentration: true });
  });

  it('keeps tables in the text as Markdown tables', () => {
    const text = spell('animate-objects')?.text ?? '';
    expect(text).toMatch(/\n\| Size \| HP \| AC .*\|\n\|/);
  });
});

describe('German names and meta', () => {
  it('names every spell in German, none twice', () => {
    const names = srdSpells().map((s) => DE_NAMES[s.index]);
    expect(names.every((n) => typeof n === 'string' && n !== '')).toBe(true);
    expect(new Set(names).size).toBe(srdSpells().length);
    expect(Object.keys(DE_NAMES)).toHaveLength(srdSpells().length);
  });

  it('writes the level line in both languages', () => {
    const fireball = spell('fireball');
    const guidance = spell('guidance');
    const alarm = spell('alarm');
    if (!fireball || !guidance || !alarm) throw new Error('missing');
    expect(levelLine(fireball, 'en')).toBe('3rd-level evocation');
    expect(levelLine(fireball, 'de')).toBe('Hervorrufung des 3. Grades');
    expect(levelLine(guidance, 'en')).toBe('Divination cantrip');
    expect(levelLine(guidance, 'de')).toBe('Zaubertrick der Erkenntnismagie');
    expect(levelLine(alarm, 'de')).toBe('Bannmagie des 1. Grades (Ritual)');
  });

  it('gives German distances in metres and translates every phrase', () => {
    const at = (index: string) => {
      const s = spell(index);
      if (!s) throw new Error(index);
      return s;
    };
    expect(range(at('fireball'), 'de')).toBe('45 m');
    expect(range(at('burning-hands'), 'de')).toBe('Selbst (4,5-m-Kegel)');
    expect(range(at('sending'), 'de')).toBe('Unbegrenzt');
    expect(castingTime(at('shield'), 'de')).toBe('1 Reaktion');
    expect(duration(at('guidance'), 'de')).toBe('Konzentration, bis zu 1 Minute');
    expect(duration(at('guidance'), 'en')).toBe('Concentration, up to 1 minute');
    expect(duration(at('fireball'), 'de')).toBe('Unmittelbar');
    expect(components(at('fireball'), 'de')).toBe('V, G, M');
    const english =
      /\b(feet|foot|mile|miles|action|minute|minutes|hour|hours|round|day|days|Self|Touch|Instantaneous|Up to|Concentration|Until)\b/;
    for (const s of srdSpells()) {
      for (const phrase of [range(s, 'de'), castingTime(s, 'de'), duration(s, 'de')]) {
        expect(phrase, `${s.index}: ${phrase}`).not.toMatch(english);
      }
    }
  });
});

describe('filters', () => {
  const name = (s: SrdSpell) => s.name;

  it('combines groups with AND and values in a group with OR', () => {
    const wizard12 = filterSpells(
      srdSpells(),
      { ...NO_FILTERS, levels: [1, 2], classes: ['wizard'] },
      name,
    );
    expect(wizard12.length).toBeGreaterThan(0);
    expect(
      wizard12.every((s) => (s.level === 1 || s.level === 2) && s.classes.includes('wizard')),
    ).toBe(true);
    expect(wizard12.some((s) => s.level === 1) && wizard12.some((s) => s.level === 2)).toBe(true);
    const fire = filterSpells(
      srdSpells(),
      { ...NO_FILTERS, damage: ['fire'], saves: ['dex'] },
      name,
    );
    expect(fire.map((s) => s.index)).toContain('fireball');
    expect(fire.every((s) => s.damage.includes('fire') && s.save === 'dex')).toBe(true);
    const rituals = filterSpells(
      srdSpells(),
      { ...NO_FILTERS, ritual: true, concentration: 'none' },
      name,
    );
    expect(rituals.every((s) => s.ritual && !s.concentration)).toBe(true);
    expect(
      filterSpells(srdSpells(), { ...NO_FILTERS, casting: ['reaction'] }, name).map((s) => s.index),
    ).toContain('shield');
  });

  it('finds English and German names, ignoring case and accents', () => {
    const find = (query: string) =>
      filterSpells(srdSpells(), { ...NO_FILTERS, query }, name).map((s) => s.index);
    expect(find('fireb')).toContain('fireball');
    expect(find('feuerball')).toEqual(['fireball', 'delayed-blast-fireball']);
    expect(find('saurepfeil')).toEqual(['acid-arrow']);
    expect(find('MAGISCHES geschoss')).toEqual(['magic-missile']);
  });

  it('counts each level given the other filters, and orders by level then name', () => {
    const counts = levelCounts(srdSpells(), NO_FILTERS);
    expect(counts[0]).toBe(24);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(319);
    const all = filterSpells(srdSpells(), NO_FILTERS, name);
    expect(all[0]?.level).toBe(0);
    expect(all[all.length - 1]?.level).toBe(9);
  });

  it('reads stored filters back, dropping what it does not know', () => {
    expect(readFilters({ levels: [1, 12, 'x'], ritual: true, concentration: 'maybe' })).toEqual({
      ...NO_FILTERS,
      levels: [1],
      ritual: true,
    });
    expect(readFilters(null)).toEqual(NO_FILTERS);
  });
});

describe('German texts', () => {
  /** Numbered dice (`8d6`, German `8W6`) as a sorted list, to compare a text with its translation. */
  const dice = (text: string, die: 'd' | 'W') =>
    [...text.matchAll(new RegExp(`\\b(\\d+)${die}(\\d+)\\b`, 'g'))]
      .map((m) => `${m[1]}d${m[2]}`)
      .sort();

  it('translates every spell: description, At Higher Levels and material where the SRD has them', () => {
    expect(Object.keys(deSpellTexts()).sort()).toEqual(
      srdSpells()
        .map((s) => s.index)
        .sort(),
    );
    for (const spell of srdSpells()) {
      const de = deSpellTexts()[spell.index];
      expect(de?.text, spell.index).toBeTruthy();
      expect(Boolean(de?.higher), `${spell.index} higher`).toBe(spell.higher !== '');
      expect(Boolean(de?.material), `${spell.index} material`).toBe(spell.material !== '');
    }
  });

  it('keeps every numbered die of the English text, in German notation', () => {
    for (const spell of srdSpells()) {
      const de = deSpellTexts()[spell.index];
      expect(dice(`${de?.text ?? ''} ${de?.higher ?? ''}`, 'W'), spell.index).toEqual(
        dice(`${spell.text} ${spell.higher}`, 'd'),
      );
    }
  });

  it('leaves no feet, miles or pounds in the German texts', () => {
    const imperial =
      /(?<!\p{L})(feet|foot|(?<!zu )Fuß|miles?|Meilen?|pounds?|Pfund|inch(es)?|Zoll)(?!\p{L})/u;
    for (const spell of srdSpells()) {
      const de = deSpellTexts()[spell.index];
      expect(`${de?.text} ${de?.higher ?? ''} ${de?.material ?? ''}`, spell.index).not.toMatch(
        imperial,
      );
    }
  });
});

describe('own spells', () => {
  const note = (frontmatter: Record<string, unknown>, body = '') =>
    parseOwnSpell({ path: 'Spells/Ember Lance.md', basename: 'Ember Lance', frontmatter, body });

  it('reads a spell note with English or German words', () => {
    const own = note(
      {
        type: 'spell',
        level: 2,
        school: 'Hervorrufung',
        casting_time: '1 bonus action',
        range: '60 feet',
        components: 'V, G, M',
        material: 'a burnt twig',
        duration: 'Up to 1 minute',
        concentration: true,
        classes: ['Wizard', 'Zauberer', 'Bäcker'],
        damage: 'fire',
        save: 'Geschicklichkeit',
      },
      '# Ember Lance\n\nA lance of embers, *2d6* fire damage.\n\n## At Higher Levels\n\n+1d6 per slot level above 2nd.\n',
    );
    expect(own).toMatchObject({
      index: ownIndex('Spells/Ember Lance.md'),
      name: 'Ember Lance',
      level: 2,
      school: 'evocation',
      casting: '1 bonus action',
      components: ['V', 'S', 'M'],
      concentration: true,
      ritual: false,
      classes: ['wizard', 'sorcerer'],
      damage: ['fire'],
      save: 'dex',
      text: 'A lance of embers, *2d6* fire damage.',
      higher: '+1d6 per slot level above 2nd.',
      path: 'Spells/Ember Lance.md',
    });
    // Its German meta still translates, as the SRD's does.
    expect(range(own as SrdSpell, 'de')).toBe('18 m');
  });

  it('takes "cantrip" and the frontmatter name; refuses a note without level or school', () => {
    expect(note({ level: 'Zaubertrick', school: 'illusion', name: 'Glimmer' })?.level).toBe(0);
    expect(note({ level: 'cantrip', school: 'illusion', name: 'Glimmer' })?.name).toBe('Glimmer');
    expect(note({ school: 'illusion' })).toBeNull();
    expect(note({ level: 3, school: 'cooking' })).toBeNull();
    expect(note({ level: 12, school: 'illusion' })).toBeNull();
  });
});

describe('spell names in stat blocks', () => {
  const find = spellFinder(srdSpells());
  const names = (text: string) => find(text).map((m) => [text.slice(m.start, m.end), m.index]);

  it('finds English and German names as whole words, longest first', () => {
    expect(names('- 4th level (3 slots): greater invisibility, ice storm')).toEqual([
      ['greater invisibility', 'greater-invisibility'],
      ['ice storm', 'ice-storm'],
    ]);
    expect(names('Zaubertricks: Feuerpfeil, Licht')).toEqual([
      ['Feuerpfeil', 'fire-bolt'],
      ['Licht', 'light'],
    ]);
    expect(names('mage armor*, delight, flyer')).toEqual([['mage armor', 'mage-armor']]);
  });

  it('knows which entries list spells', () => {
    expect(listsSpells('Spellcasting')).toBe(true);
    expect(listsSpells('Innate Spellcasting')).toBe(true);
    expect(listsSpells('Zauberwirken')).toBe(true);
    expect(listsSpells('Multiattack')).toBe(false);
  });
});

describe('spell builder drafts', () => {
  const readBack = (text: string) => {
    const [, yaml = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
    return parseOwnSpell({
      path: 'Spells/Fireball.md',
      basename: 'Fireball',
      frontmatter: parse(yaml) as Record<string, unknown>,
      body,
    });
  };

  it('writes a note that reads back as the same spell', () => {
    const fireball = spell('fireball');
    if (fireball === undefined) throw new Error('no fireball');
    const draft = draftFromSpell(fireball, 'en');
    const back = readBack(spellNoteText(draft));
    expect(back).toMatchObject({
      name: 'Fireball',
      level: 3,
      school: 'evocation',
      casting: '1 action',
      range: '150 feet',
      components: ['V', 'S', 'M'],
      material: fireball.material,
      duration: 'Instantaneous',
      classes: fireball.classes,
      damage: ['fire'],
      save: 'dex',
      higher: fireball.higher,
    });
    expect(back?.text).toBe(fireball.text);
  });

  it('copies a spell in German, concentration apart from the duration', () => {
    const hold = spell('hold-person');
    if (hold === undefined) throw new Error('no spell');
    const draft = draftFromSpell(hold, 'de');
    expect(draft.name).toBe('Person festhalten');
    expect(draft.range).toBe('18 m');
    expect(draft.duration).toBe('Up to 1 minute');
    expect(duration({ ...hold, concentration: false }, 'de')).toBe('Bis zu 1 Minute');
    expect(draft.concentration).toBe(true);
    expect(draft.text).toContain('Weisheitsrettungswurf');
  });

  it('reads a spell from 5e-bits, Open5e or its own JSON, and refuses the rest', () => {
    const bits = parseSpellJson(
      JSON.stringify({
        name: 'Frost Needle',
        level: 1,
        school: { name: 'Evocation' },
        classes: [{ name: 'Wizard' }, { name: 'Sorcerer' }],
        desc: ['One.', 'Two.'],
        higher_level: ['More.'],
        dc: { dc_type: { name: 'CON' } },
        concentration: false,
      }),
    );
    expect(bits.ok && bits.draft).toMatchObject({
      name: 'Frost Needle',
      school: 'evocation',
      classes: ['wizard', 'sorcerer'],
      text: 'One.\n\nTwo.',
      higher: 'More.',
      save: 'con',
    });
    const open5e = parseSpellJson(
      JSON.stringify({
        name: 'Glow',
        level_int: 0,
        school: 'Illusion',
        dnd_class: 'Bard, Wizard',
        desc: 'Light.',
        components: 'V, S',
        concentration: 'yes',
        ritual: 'no',
      }),
    );
    expect(open5e.ok && open5e.draft).toMatchObject({
      level: 0,
      school: 'illusion',
      classes: ['bard', 'wizard'],
      components: ['V', 'S'],
      concentration: true,
      ritual: false,
    });
    expect(parseSpellJson('{')).toEqual({ ok: false, reason: 'syntax' });
    expect(parseSpellJson('{"level": 2}')).toEqual({ ok: false, reason: 'shape' });
    expect(emptyDraft().components).toEqual(['V', 'S']);
  });
});

describe('parseSpellJson characterisation', () => {
  const read = (o: unknown) => parseSpellJson(JSON.stringify(o));

  it.each([
    [
      '5e-bits',
      {
        name: 'Frost Needle',
        level: 1,
        school: { name: 'Evocation' },
        casting_time: '1 action',
        range: '60 feet',
        components: ['V', 'S', 'M'],
        material: 'a needle',
        duration: 'Concentration, up to 1 minute',
        classes: [{ name: 'Wizard' }],
        damage: { damage_type: { name: 'Cold' } },
        attack_type: 'ranged',
        desc: ['One.', 'Two.'],
        higher_level: ['More.'],
      },
    ],
    [
      'Open5e',
      {
        name: 'Glow',
        level_int: 2,
        school: 'Illusion',
        dnd_class: 'Bard, Wizard',
        components: 'V, S, M',
        concentration: 'yes',
        ritual: 'no',
        desc: 'Light.',
        higher_level: 'Brighter.',
      },
    ],
    [
      'own shape',
      {
        name: 'Spark',
        level: 0,
        school: 'Evokation',
        casting: 'x',
        components: 'v g',
        damage: 'fire, cold',
        save: 'Dexterity',
        attack: 'Melee',
        text: 'Zap.',
        ritual: true,
        classes: 'cleric',
      },
    ],
    ['wrong types', { name: 5, level: 'x' }],
    ['partial', { name: ['A'], level: null, components: 7, classes: {}, desc: 3 }],
    ['level string', { name: 'N', level: 'x' }],
    ['level null', { name: 'N', level: null }],
    ['level out of range and fraction', { name: 'N', level: 2.5, level_int: 12 }],
    ['components number', { name: 'N', components: 7 }],
    ['components object', { name: 'N', components: { a: 1 } }],
    ['classes object', { name: 'N', classes: {} }],
    ['desc number', { name: 'N', desc: 3 }],
    ['school number', { name: 'N', school: 5 }],
    ['school unknown', { name: 'N', school: 'Chronomancy' }],
    ['save number', { name: 'N', save: 4 }],
    ['save object', { name: 'N', dc: { dc_type: 'Wisdom' } }],
    ['attack number', { name: 'N', attack_type: 3 }],
    ['attack unknown', { name: 'N', attack: 'touch' }],
    ['damage number', { name: 'N', damage: 4 }],
    ['concentration and ritual wrong', { name: 'N', concentration: 1, ritual: [], duration: 5 }],
    ['extra fields', { name: 'E', level: 3, other: { a: 1 }, damage: 4, dc: 'x' }],
  ])('reads %s unchanged', (_, o) => {
    expect(read(o)).toMatchSnapshot();
  });

  it('falls back to the base level and maps G to S', () => {
    const r = read({ name: 'X', level: 12, components: 'G' });
    expect(r.ok && r.draft.level).toBe(emptyDraft().level);
    expect(r.ok && r.draft.components).toEqual(['S']);
  });
});

describe('naming a spell id the sheet holds', () => {
  const find = spellResolver(srdSpells, catalogueSpells);

  it('takes the SRD spell first, then the catalogue key, then the same slug in the 2024 print', () => {
    expect(find('fire-bolt')?.index).toBe('fire-bolt');
    expect(find('phb14/hex')?.index).toBe('phb14/hex');
    // Hex is no SRD 5.1 spell: the catalogue names it, the 2024 print first.
    expect(find('hex')).toMatchObject({ index: 'phb24/hex', name: 'Hex', nameDe: 'Verhexen' });
    expect(find('gloam-whisper')).toBeUndefined();
  });

  it('makes an unknown id readable', () => {
    expect(readableId('gloam-whisper')).toBe('Gloam Whisper');
    expect(readableId('fixture-book')).toBe('Fixture Book');
    expect(readableId('phb24/ray-of-sickness')).toBe('Ray of Sickness');
  });
});

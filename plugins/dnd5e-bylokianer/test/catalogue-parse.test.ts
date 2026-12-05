import { describe, expect, it } from 'vitest';

// @ts-expect-error -- a plain script module without types
import { segmentSpells } from '../scripts/catalogue/parse-spells.mjs';
// @ts-expect-error -- a plain script module without types
import { monsterWindows, pageAt } from '../scripts/catalogue/extract-monsters.mjs';
// @ts-expect-error -- a plain script module without types
import { averageHp, problems, proficiency } from '../scripts/catalogue/check-monsters.mjs';

// Invented entries in the books' layouts, with the OCR noise of scanned pages.
const english = [
  'EMBER THREAD',
  '1st-level evo cation',
  'Casting Time: 1 action Range: 30 feet Components: V, S, M (a red thread) Duration: Instantaneous',
  'A thread of fire leaps out.',
  'At Higher Levels. More fire.',
  '',
  'GLOOM LANTERN 2nd-level illusion (ritual)',
  'Casting Time: 1 minute Range: Self',
  '',
  'Components: V Duration: Concentration, up to 1 hour',
  'The light dims.',
  'SPARK',
  'Evocation cantrip',
  'Casting Time: 1 action Range: Touch Components: S Duration: 1 round',
  'A spark.',
].join('\n');

const italian = [
  'FILO DI BRACE Invocazione di 1° livello (mago, stregone)',
  'Tempo di lancio: azione Gittata: 9 metri',
  'Componenti: V, S',
  'Durata: istantanea',
  'Un filo di fuoco.',
  'SCINTILLA',
  'Trucchetto di Invocazione (mago)',
  'Tempo di lancio: azione',
  'Gittata: contatto',
  'Componenti: S',
  'Durata: concentrazione, fino a 1 minuto',
  'Una scintilla.',
].join('\n');

describe('segmentSpells', () => {
  it('cuts English entries with OCR noise', () => {
    const spells = segmentSpells(english, 'en');
    expect(spells.map((s: { name: string }) => s.name)).toEqual([
      'EMBER THREAD',
      'GLOOM LANTERN',
      'SPARK',
    ]);
    expect(spells[0]).toMatchObject({
      levelLine: '1st-level evo cation',
      casting: '1 action',
      range: '30 feet',
      components: 'V, S, M (a red thread)',
      duration: 'Instantaneous',
      body: 'A thread of fire leaps out.\nAt Higher Levels. More fire.',
    });
    expect(spells[1]).toMatchObject({
      levelLine: '2nd-level illusion (ritual)',
      casting: '1 minute',
      range: 'Self',
      components: 'V',
      duration: 'Concentration, up to 1 hour',
      body: 'The light dims.',
    });
    expect(spells[2]).toMatchObject({ levelLine: 'Evocation cantrip', body: 'A spark.' });
  });

  it('cuts Italian entries', () => {
    const spells = segmentSpells(italian, 'it');
    expect(spells).toHaveLength(2);
    expect(spells[0]).toMatchObject({
      name: 'FILO DI BRACE',
      levelLine: 'Invocazione di 1° livello (mago, stregone)',
      casting: 'azione',
      range: '9 metri',
      components: 'V, S',
      duration: 'istantanea',
      body: 'Un filo di fuoco.',
    });
    expect(spells[1]).toMatchObject({
      name: 'SCINTILLA',
      levelLine: 'Trucchetto di Invocazione (mago)',
      range: 'contatto',
      duration: 'concentrazione, fino a 1 minuto',
    });
  });
});

describe('monsterWindows (2024)', () => {
  // Invented blocks; each window starts a little before its initiative line.
  const lines = (...rows: string[]) => rows.join('\n');

  it('finds the strict pattern mid-line', () => {
    const text = lines('Gloom Imp', 'Small Fiend', 'AC 13 Initiative +2 (12)');
    expect(monsterWindows(text, '2024')).toHaveLength(1);
  });

  it('finds OCR-garbled initiative lines at a line start', () => {
    for (const row of [
      'lnitiative +5 (15)',
      '  1nitiative +a (la)',
      'Initiative+3',
      '|nitiative –1 (9)',
    ]) {
      expect(monsterWindows(lines('Bog Wisp', 'AC 12', row, 'HP 7 (2d6)'), '2024')).toHaveLength(1);
    }
  });

  it('counts a line that both patterns find once', () => {
    expect(monsterWindows(lines('Ash Hound', 'Initiative +4 (14)'), '2024')).toHaveLength(1);
  });

  it('skips prose about initiative', () => {
    const text = lines(
      'Initiative modifier. A creature adds it.',
      'Initiative entry gives the score.',
      'roll Initiative to begin.',
    );
    expect(monsterWindows(text, '2024')).toHaveLength(0);
    expect(monsterWindows(lines('Initiative entry', 'Initiative +1 (11)'), '2024')).toHaveLength(1);
  });
});

describe('pageAt', () => {
  it('counts the form feeds before an index', () => {
    expect(pageAt('a\fb\fc', 4)).toBe(3);
    expect(pageAt('a\fb\fc', 0)).toBe(1);
  });
});

describe('averageHp', () => {
  it('averages hit dice and adds the modifier', () => {
    expect(averageHp('10d8 + 20')).toBe(65);
    expect(averageHp('2d6')).toBe(7);
    expect(averageHp('3d6 − 3')).toBe(7);
    expect(averageHp('garbled')).toBeNull();
  });
});

describe('proficiency', () => {
  it('follows the challenge rating', () => {
    expect(proficiency('1/4')).toBe(2);
    expect(proficiency('0')).toBe(2);
    expect(proficiency('4')).toBe(2);
    expect(proficiency('5')).toBe(3);
    expect(proficiency('13')).toBe(5);
    expect(proficiency('30')).toBe(9);
  });
});

describe('problems: consistency', () => {
  const yaml = (hp: number) =>
    [
      'name: Gloom Imp',
      'ac: 13',
      `hp: ${hp}`,
      'cr: "2"',
      'stats: [8, 16, 12, 10, 10, 8]',
      'actions:',
      '  - name: Claw',
      '    desc: A scratch.',
    ].join('\n');
  const entry = (over: Record<string, unknown> = {}) => ({
    id: 'mm25-m1',
    name: 'Gloom Imp',
    nameDe: 'Düsterwicht',
    size: 'Small',
    type: 'fiend',
    ac: 13,
    hp: 65,
    hitDice: '10d8 + 20',
    stats: [8, 16, 12, 10, 10, 8],
    cr: '2',
    initiative: 5,
    legendary: false,
    spellcaster: false,
    summary: {
      en: 'A small invented fiend that scratches at travellers.',
      de: 'Ein kleiner erfundener Unhold, der Reisende kratzt.',
    },
    yaml: yaml(Number(over.hp ?? 65)),
    ...over,
  });
  const has = (e: object, start: string) =>
    problems(e, '').some((p: string) => p.startsWith(start));

  it('accepts a consistent block', () => {
    expect(problems(entry(), '')).toEqual([]);
  });

  it('reports hit points that are not the hit dice average', () => {
    expect(has(entry({ hp: 66 }), 'hp ≠ hit dice average')).toBe(true);
  });

  it('reports an initiative that is not Dex plus 0, 1 or 2 times the proficiency bonus', () => {
    expect(has(entry({ initiative: 9 }), 'initiative not Dex + 0/1/2 × PB')).toBe(true);
    for (const initiative of [3, 5, 7]) expect(problems(entry({ initiative }), '')).toEqual([]);
  });

  it('requires an integer initiative on a 2024 Monster Manual entry only', () => {
    expect(problems(entry({ initiative: undefined }), '')).toContain('initiative');
    expect(problems(entry({ initiative: '+5' }), '')).toContain('initiative');
    expect(problems(entry({ id: 'fraif-m1', initiative: undefined }), '')).toEqual([]);
  });

  it('runs the initiative check on any entry that carries one', () => {
    expect(has(entry({ id: 'fraif-m1', initiative: 9 }), 'initiative not')).toBe(true);
  });

  it('drops both consistency problems for a number printed so', () => {
    const e = entry({ hp: 66, initiative: 9, note: 'HP and initiative printed so (page 42)' });
    expect(problems(e, '')).toEqual([]);
  });

  it('accepts a block whose only action-like section is its reactions', () => {
    const reactionsOnly = [
      ...yaml(65).split('\n').slice(0, 5),
      'reactions:',
      '  - name: Hiss',
      '    desc: It hisses at a creature nearby.',
    ].join('\n');
    expect(problems(entry({ yaml: reactionsOnly }), '')).toEqual([]);
    expect(problems(entry({ yaml: yaml(65).split('\n').slice(0, 5).join('\n') }), '')).toContain(
      'yaml has no actions',
    );
  });
});

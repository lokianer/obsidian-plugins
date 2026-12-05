import { describe, expect, it } from 'vitest';

import fixture from '../data/fixture/fixture.json';
import {
  checkRules,
  type Feature,
  germanProblems,
  type Grant,
  loadRules,
  local,
  type RulesData,
  srd52,
} from '../src/index';

const base = fixture as RulesData;
const copy = (): RulesData => structuredClone(base);

const option = (id: string, requires?: { level?: number; option?: string }): Feature => ({
  id,
  name: { en: id },
  level: 1,
  text: { en: id },
  ...(requires === undefined ? {} : { requires }),
  grants: [],
  choices: [],
});

const nineteen = <T>(value: T): { byLevel: T[] } => ({ byLevel: Array<T>(19).fill(value) });

/** The fixture with every problem the check knows, at least once per kind of record. */
function broken(): RulesData {
  const data = copy();
  const tester = data.classes[0]!;
  // Duplicates of every kind.
  data.classes.push({ ...structuredClone(tester), subclassLevel: 5 });
  data.subclasses.push(structuredClone(data.subclasses[0]!));
  data.species.push(structuredClone(data.species[0]!));
  data.backgrounds.push(structuredClone(data.backgrounds[0]!));
  data.feats.push(structuredClone(data.feats[0]!));
  data.armor.push(structuredClone(data.armor[0]!));
  data.weapons.push(structuredClone(data.weapons[0]!));
  data.skills.push(structuredClone(data.skills[0]!));
  data.tools.push(
    { id: 'kit', name: { en: 'Kit' }, category: 'other' },
    { id: 'kit', name: { en: 'Kit' }, category: 'other' },
  );
  data.languages.push(
    { id: 'elvish', name: { en: 'Elvish' }, rare: false },
    { id: 'elvish', name: { en: 'Elvish' }, rare: false },
  );
  // Items: ids shared with armour, a weapon and a tool, unknown contents and bases, bad pluses,
  // grants with problems, German text with problems.
  data.items.push(
    structuredClone(data.items[0]!),
    { id: 'leather', name: { en: 'Leather' }, category: 'gear' },
    { id: 'dagger', name: { en: 'Dagger' }, category: 'gear' },
    { id: 'kit', name: { en: 'Kit' }, category: 'gear' },
    {
      id: 'odd-staff',
      name: { en: 'Odd Staff' },
      category: 'focus',
      weapon: 'nope',
      contents: [
        { item: 'nope', quantity: 1 },
        { item: 'dagger', quantity: 1 },
      ],
    },
    {
      id: 'bad-blade',
      name: { en: 'Bad Blade' },
      category: 'weapon',
      magic: {
        rarity: 'rare',
        attunement: false,
        base: { kind: 'weapon', ids: ['dagger', 'heavy', 'any'] },
        plus: 1.5,
        grants: [{ kind: 'speed', value: nineteen(5) }, { kind: 'flight' } as unknown as Grant],
      },
      text: { en: 'Deal 2d6 damage within 30 feet.', de: 'K leriker 30 Fuß Scha-\nden' },
    },
    {
      id: 'bad-mail',
      name: { en: 'Bad Mail' },
      category: 'armor',
      magic: {
        rarity: 'rare',
        attunement: true,
        base: { kind: 'armor', ids: ['medium', 'longsword'] },
        plus: 0,
        grants: [],
      },
      text: { en: 'Mail.', de: '' },
    },
    {
      id: 'good-mail',
      name: { en: 'Good Mail' },
      category: 'armor',
      magic: { rarity: 'rare', attunement: false, plus: 4, grants: [] },
      text: { en: 'Mail.', de: 'Rüstung.' },
    },
  );
  // A class: equipment with problems, every grant with a short table, every choice problem.
  tester.equipment = [
    { items: [{ item: 'dagger', quantity: 1 }], gp: 0 },
    {
      items: [
        { quantity: 1 },
        { item: 'nope', quantity: 1.5 },
        { choose: 'holy-symbol', quantity: 0 },
      ],
      gp: -2,
    },
  ];
  const core = tester.features[0]!;
  core.text = { en: '  ' };
  core.grants.push(
    { kind: 'proficiency', what: 'weapon', ids: ['simple', 'martial-light', 'nope'] },
    {
      kind: 'resource',
      id: 'grit',
      name: { en: 'Grit' },
      uses: nineteen(1),
      die: nineteen('d6'),
      recharge: nineteen('long' as const),
    },
    {
      kind: 'spellcasting',
      ability: 'int',
      progression: 'full',
      prepared: nineteen(1),
      cantrips: nineteen(1),
      list: 'tester',
    },
    { kind: 'initiative', add: nineteen(1) },
    { kind: 'scale', id: 'die', name: { en: 'Die' }, values: [1, 2] },
  );
  core.choices.push(
    {
      id: 'growing',
      name: { en: 'Growing' },
      count: nineteen(1),
      gives: 'skill',
      from: { skills: 'any' },
    },
    { id: 'sub', name: { en: 'Sub' }, count: 1, gives: 'subclass', from: { subclasses: 'nope' } },
    {
      id: 'book',
      name: { en: 'Book' },
      count: 1,
      gives: 'spell',
      from: { book: 'tester-core/nope' },
    },
    {
      id: 'skills2',
      name: { en: 'Skills' },
      count: 1,
      gives: 'skill',
      from: { skills: ['stealth', 'nope'] },
    },
    {
      id: 'picks',
      name: { en: 'Picks' },
      count: 1,
      gives: 'option',
      from: {
        options: [
          option('a'),
          option('b', { option: 'b' }),
          option('c', { option: 'zzz' }),
          { ...option('d'), text: { en: '' }, grants: [{ kind: 'speed', value: nineteen(5) }] },
        ],
      },
    },
  );
  tester.multiclass.grants.push({ kind: 'proficiency', what: 'weapon', ids: ['nope-mc'] });
  // The duplicate class asks for its subclass too late.
  // A subclass of an unknown class, with a feature without text.
  data.subclasses.push({
    ...structuredClone(data.subclasses[0]!),
    id: 'nope/odd',
    class: 'nope',
    features: [{ ...option('odd-sub'), text: { en: '' } }],
  });
  data.species[0]!.features[0]!.text = { en: '' };
  data.backgrounds[0]!.feat = 'nope';
  data.backgrounds[0]!.equipment = [{ items: [{ item: 'nope', quantity: 1 }], gp: -1 }];
  data.backgrounds[0]!.features = [{ ...option('bg-odd'), text: { en: '' } }];
  data.backgrounds.push({
    ...structuredClone(data.backgrounds[0]!),
    id: 'no-feat',
    feat: '',
    features: [],
  });
  data.creation.push({ ...option('creation-odd'), text: { en: '' } });
  data.feats[0]!.features[0]!.text = { en: 'Quick', de: ' ' };
  data.feats[1]!.features[0]!.text = { en: '' };
  return data;
}

describe('the data check', () => {
  it('finds nothing wrong with the fixture', () => {
    expect(checkRules(loadRules([base]))).toEqual([]);
  });

  it('looks records up by id', () => {
    const rules = loadRules([base]);
    expect(rules.class('tester')?.hitDie).toBe(10);
    expect(rules.feat('fixture-feat')?.category).toBe('origin');
    expect(rules.weapon('nope')).toBeUndefined();
  });

  it('reports a background whose feat is missing', () => {
    const data = copy();
    data.backgrounds[0]!.feat = 'nope';
    expect(checkRules(loadRules([data]))).toEqual(["background fixture-bg: unknown feat 'nope'"]);
  });

  it('reports a duplicated id', () => {
    const data = copy();
    data.classes.push(structuredClone(data.classes[0]!));
    expect(checkRules(loadRules([data]))).toContain('duplicate id tester (classes)');
  });

  it('reports a duplicated tool or language id', () => {
    const data = copy();
    data.tools.push({ id: 'kit', name: { en: 'Kit' }, category: 'other' });
    data.tools.push({ id: 'kit', name: { en: 'Kit' }, category: 'other' });
    data.languages.push({ id: 'elvish', name: { en: 'Elvish' }, rare: false });
    data.languages.push({ id: 'elvish', name: { en: 'Elvish' }, rare: false });
    expect(checkRules(loadRules([data]))).toEqual([
      'duplicate id kit (tools)',
      'duplicate id elvish (languages)',
    ]);
  });

  it('looks items up by id', () => {
    const rules = loadRules([base]);
    expect(rules.item('fixture-pack')?.category).toBe('pack');
    expect(rules.item('dagger')).toBeUndefined();
  });

  it('reports an item id that armour, a weapon or a tool already has', () => {
    const data = copy();
    data.items.push({ id: 'dagger', name: { en: 'Dagger' }, category: 'gear' });
    data.items.push({ id: 'rope', name: { en: 'Rope' }, category: 'gear' });
    data.items.push({ id: 'rope', name: { en: 'Rope' }, category: 'gear' });
    expect(checkRules(loadRules([data]))).toEqual([
      'duplicate id rope (items)',
      "item id 'dagger' is also a weapon id",
    ]);
  });

  it('reports a pack holding an unknown item', () => {
    const data = copy();
    data.items[0]!.contents!.push({ item: 'nope', quantity: 2 });
    expect(checkRules(loadRules([data]))).toEqual(["item fixture-pack: unknown content 'nope'"]);
  });

  it('reports an item that is also an unknown weapon', () => {
    const data = copy();
    data.items.push({
      id: 'odd-staff',
      name: { en: 'Odd Staff' },
      category: 'focus',
      weapon: 'nope',
    });
    expect(checkRules(loadRules([data]))).toEqual(["item odd-staff: unknown weapon 'nope'"]);
  });

  it('reports starting equipment naming an unknown item or a count below one', () => {
    const data = copy();
    data.classes[0]!.equipment = [
      {
        items: [
          { item: 'nope', quantity: 1 },
          { choose: 'musical-instrument', quantity: 0 },
        ],
        gp: 5,
      },
    ];
    data.backgrounds[0]!.equipment = [{ items: [{ quantity: 1 }], gp: -1 }];
    expect(checkRules(loadRules([data]))).toEqual([
      "class tester equipment A: unknown item 'nope'",
      'class tester equipment A: quantity 0',
      'background fixture-bg equipment A: neither item nor choose',
      'background fixture-bg equipment A: gp -1',
    ]);
  });

  it('reports a magic item with an unknown base, a plus out of range or an unknown grant', () => {
    const data = copy();
    data.items.push(
      {
        id: 'good-blade',
        name: { en: 'Good Blade' },
        category: 'weapon',
        magic: {
          rarity: 'rare',
          attunement: false,
          base: { kind: 'weapon', ids: ['dagger', 'martial', 'any'] },
          plus: 2,
          grants: [{ kind: 'save-bonus', value: 1 }],
        },
      },
      {
        id: 'bad-mail',
        name: { en: 'Bad Mail' },
        category: 'armor',
        magic: {
          rarity: 'rare',
          attunement: true,
          base: { kind: 'armor', ids: ['dagger', 'heavy'] },
          plus: 4,
          grants: [{ kind: 'flight' } as unknown as Grant],
        },
      },
    );
    expect(checkRules(loadRules([data]))).toEqual([
      "item bad-mail: unknown armor base 'dagger'",
      'item bad-mail: plus 4 is not 1 to 3',
      "item bad-mail: unknown grant kind 'flight'",
    ]);
  });

  it('checks the German of an item text', () => {
    const data = copy();
    data.items.push({
      id: 'charm',
      name: { en: 'Charm', de: 'Zauber' },
      category: 'wondrous',
      text: { en: 'You regain 1d6 Hit Points.', de: 'Du erhältst Trefferpunkte zurück.' },
    });
    expect(checkRules(loadRules([data]))).toEqual([
      'item charm: die 1W6 missing in the German text',
    ]);
  });

  it('reports a level table that is not 20 long', () => {
    const data = copy();
    data.classes[0]!.features[0]!.grants.push({
      kind: 'resource',
      id: 'grit',
      name: { en: 'Grit' },
      uses: { byLevel: Array<number>(19).fill(1) },
      recharge: 'long',
    });
    expect(checkRules(loadRules([data]))).toEqual([
      'class tester tester-core: byLevel has 19 entries, not 20',
    ]);
  });
  it('names a weapon proficiency that is no category, weapon or category with a property', () => {
    const data = structuredClone(fixture) as RulesData;
    data.classes[0]!.features[0]!.grants.push({
      kind: 'proficiency',
      what: 'weapon',
      ids: ['martial-finesse', 'longsword', 'martial-lite'],
    });
    expect(checkRules(loadRules([data]))).toEqual([
      "class tester tester-core: unknown weapon proficiency 'martial-lite'",
    ]);
  });

  it('reports an option whose prerequisite names an option that is not there', () => {
    const data = copy();
    const option = (id: string, requires?: { level?: number; option?: string }) => ({
      id,
      name: { en: id },
      level: 1,
      text: { en: id },
      requires,
      grants: [],
      choices: [],
    });
    data.classes[0]!.features[0]!.choices.push({
      id: 'picks',
      name: { en: 'Picks' },
      count: 1,
      gives: 'option',
      from: {
        options: [
          option('a'),
          option('b', { level: 5, option: 'a' }),
          option('c', { option: 'zzz' }),
        ],
      },
    });
    expect(checkRules(loadRules([data]))).toEqual([
      "class tester tester-core/picks c: requires unknown option 'zzz'",
    ]);
  });

  it('reports a spell choice whose book is no spellbook choice of the class', () => {
    const data = copy();
    data.classes[0]!.features[0]!.choices.push({
      id: 'prepared',
      name: { en: 'Prepared' },
      count: 1,
      gives: 'spell',
      from: { book: 'tester-core/nope' },
    });
    expect(checkRules(loadRules([data]))).toEqual([
      "class tester tester-core/prepared: unknown spellbook 'tester-core/nope'",
    ]);
  });

  it('finds nothing wrong with the SRD data', () => {
    expect(checkRules(loadRules([srd52()]))).toEqual([]);
  });

  it('reports the same problems for a broken fixture', () => {
    expect(checkRules(loadRules([broken()]))).toMatchSnapshot();
  });

  it('reports an empty German text', () => {
    const data = copy();
    data.classes[0]!.features[0]!.text.de = '';
    expect(checkRules(loadRules([data]))).toEqual([
      'classes[0].features[0].text: empty German text',
    ]);
  });
});

describe('the German text check', () => {
  const problems = (en: string, de: string) => germanProblems({ en, de });

  it('accepts a sound translation, dice written with W', () => {
    expect(problems('Deal 2d6 + 1d8 damage.', 'Verursache 2W6 + 1W8 Schaden.')).toEqual([]);
    expect(problems('Roll a d20.', 'Wirf einen W20.')).toEqual([]);
  });

  it('reports an empty or missing translation', () => {
    expect(germanProblems({ en: 'Rage' })).toEqual(['no German text']);
    expect(problems('Rage', '  ')).toEqual(['no German text']);
  });

  it('reports dice that differ', () => {
    expect(problems('Deal 1d8 damage.', 'Verursache 1d8 Schaden.')).toHaveLength(1);
  });

  it('needs every English die in the German text, extra German dice allowed', () => {
    expect(problems('D8 per Bard level', 'W8 pro Bardenstufe')).toEqual([]);
    expect(problems('roll a d20', 'würfle einen W20 und addiere den W20')).toEqual([]);
    expect(problems('Roll.', 'Wirf einen W20.')).toEqual([]);
    expect(problems('2d6 damage', '1W6 Schaden')).toHaveLength(1);
  });

  it('does not need the d20 of a natural 20 in the German text', () => {
    expect(problems('roll a 20 on the d20', 'eine 20 würfelst')).toEqual([]);
    expect(problems('roll a 20 on the d20 and 1d6', 'eine 20 würfelst')).toHaveLength(1);
  });

  it('does not mistake German words for units', () => {
    expect(problems('Strength. Poison. Half.', 'Die Kraft. Das Gift. Halb.')).toEqual([]);
    expect(problems('30 feet', '9 m (30 ft.)')).not.toEqual([]);
    expect(problems('5 feet', '5 Fuß')).not.toEqual([]);
    expect(problems('5 pounds', '5 pounds')).not.toEqual([]);
  });

  it('keeps single capitals that the English text has too', () => {
    expect(problems('Option A or B', 'Option A oder B')).toEqual([]);
    expect(problems('Cleric', 'K leriker')).not.toEqual([]);
  });

  it('treats a blank German text as empty everywhere', () => {
    expect(local({ en: 'Rage', de: '  ' }, 'de')).toBe('Rage');
    const data = copy();
    data.classes[0]!.features[0]!.text.de = ' ';
    expect(checkRules(loadRules([data]))).toEqual([
      'classes[0].features[0].text: empty German text',
    ]);
  });

  it('reports imperial units', () => {
    expect(problems('30 feet.', '30 feet.')).not.toEqual([]);
    expect(problems('5 lb.', '5 lb. schwer')).not.toEqual([]);
    expect(problems('30 feet', '9 Meter')).toEqual([]);
  });

  it('reports a split word fragment but not ordinary German', () => {
    expect(problems('Cleric', 'K leriker')).not.toEqual([]);
    expect(problems('A', 'Der Kleriker wirkt einen Zauber auf sich selbst.')).toEqual([]);
    expect(problems('A', 'Ein Hieb, a und (A) Lederrüstung')).toEqual([]);
  });

  it('reports a hyphen at a line break', () => {
    expect(problems('A', 'Zau-\nber')).not.toEqual([]);
  });
});

describe('the data check of book records (C6)', () => {
  const book = (data: RulesData) => data.feats.find((f) => f.id === 'gloom-adept')!;

  it('reports a book record without a summary and a book feature without German text', () => {
    const data = copy();
    const feat = book(data);
    feat.summary = { en: ' ' };
    feat.features[0]!.text = { en: 'Choose three skills or tools.' };
    const subclass = data.subclasses.find((s) => s.source === 'fixture-book')!;
    delete subclass.summary;
    expect(checkRules(loadRules([data]))).toEqual([
      'subclass tester/test-subclass: no summary',
      'feat gloom-adept: no summary',
      'feat gloom-adept gloom-adept: no German text',
    ]);
  });

  it('reports an unknown armour requirement', () => {
    const data = copy();
    book(data).requires = { armor: 'robes' as 'light' };
    expect(checkRules(loadRules([data]))).toEqual([
      "feat gloom-adept: unknown armor requirement 'robes'",
    ]);
  });

  it('reports a skill-or-tool choice that does not choose from skills or tools', () => {
    const data = copy();
    book(data).features[0]!.choices[0]!.from = { skills: 'any' };
    expect(checkRules(loadRules([data]))).toEqual([
      'feat gloom-adept gloom-adept/picks: skill-or-tool choice not from skillsOrTools',
    ]);
  });

  /** An invented book holding one feat with these grants and choices. */
  const adept = (grants: Grant[], choices: Feature['choices'] = []): RulesData => {
    const data = Object.fromEntries(Object.keys(base).map((k) => [k, []])) as unknown as RulesData;
    data.feats.push({
      id: 'ember-thread-adept',
      rules: '2024',
      name: { en: 'Ember Thread Adept' },
      source: 'fixture-book',
      summary: { en: 'Made up.', de: 'Erfunden.' },
      category: 'general',
      repeatable: false,
      features: [{ ...option('ember-thread-adept'), text: { en: 'A', de: 'A' }, grants, choices }],
    });
    return data;
  };

  it('reports a spell list a choice names that no spellcasting has', () => {
    const data = adept(
      [],
      [
        {
          id: 'spell',
          name: { en: 'Spell' },
          count: 1,
          gives: 'spell',
          from: { spells: ['cleric', 'clerik'], level: 1 },
        },
        {
          id: 'cantrip',
          name: { en: 'Cantrip' },
          count: 1,
          gives: 'spell',
          from: { spells: 'wizzard', level: 'cantrip' },
        },
        {
          id: 'any',
          name: { en: 'Any' },
          count: 1,
          gives: 'spell',
          from: { spells: 'any', level: 1 },
        },
      ],
    );
    expect(checkRules(loadRules([srd52(), data]))).toEqual([
      "feat ember-thread-adept ember-thread-adept/spell: unknown spell list 'clerik'",
      "feat ember-thread-adept ember-thread-adept/cantrip: unknown spell list 'wizzard'",
    ]);
  });

  it('reports a granted spell id outside the spells given, and checks none without them', () => {
    const data = adept([
      {
        kind: 'spells',
        at: [
          { level: 1, ids: ['bless', 'blesss'] },
          { level: 3, ids: ['aid'] },
        ],
      },
    ]);
    const rules = loadRules([base, data]);
    expect(checkRules(rules, new Set(['bless', 'aid']))).toEqual([
      "feat ember-thread-adept: unknown spell 'blesss'",
    ]);
    expect(checkRules(rules)).toEqual([]);
  });
});

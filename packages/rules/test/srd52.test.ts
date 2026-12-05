import { describe, expect, it } from 'vitest';

import {
  type Character,
  checkRules,
  derive,
  germanProblems,
  type Feature,
  type Grant,
  loadRules,
  srd52,
  type StartingOption,
  type Text,
} from '../src/index';

/** Every `{ en, de? }` text in a value, with its path. */
const texts = (value: unknown, path: string): [string, Text][] => {
  if (Array.isArray(value)) return value.flatMap((v, i) => texts(v, `${path}[${i}]`));
  if (typeof value !== 'object' || value === null) return [];
  if ('en' in value && typeof value.en === 'string') return [[path, value as Text]];
  return Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`));
};

const srd = srd52();
const rules = loadRules([srd]);
const grants = (classId: string): Grant[] =>
  rules.class(classId)?.features.flatMap((f) => f.grants) ?? [];

describe('SRD 5.2.1 data', () => {
  it('parses the SRD 5.2.1 once, on first use', () => {
    const a = srd52();
    expect(srd52()).toBe(a);
    // Counts copied from `SRD_52` before the change (items includes the 328 magic items).
    expect(a.items.length).toBe(420);
    expect(a.classes.length).toBe(12);
  });
});

describe('SRD 5.2.1 classes and subclasses', () => {
  it('passes the data check', () => {
    expect(checkRules(rules)).toEqual([]);
  });

  it('has the 12 classes with their subclass at level 3', () => {
    expect(srd.classes.map((c) => c.id).sort()).toEqual(
      [
        'barbarian',
        'bard',
        'cleric',
        'druid',
        'fighter',
        'monk',
        'paladin',
        'ranger',
        'rogue',
        'sorcerer',
        'warlock',
        'wizard',
      ].sort(),
    );
    expect(srd.subclasses).toHaveLength(12);
    for (const c of srd.classes) expect(c.subclassLevel).toBe(3);
  });

  it('gives the bard its hit die, saves and Bardic Inspiration', () => {
    const bard = rules.class('bard')!;
    expect(bard.hitDie).toBe(8);
    expect([...bard.saves].sort()).toEqual(['cha', 'dex']);
    const inspiration = grants('bard').find(
      (g) => g.kind === 'resource' && g.id === 'bardic-inspiration',
    );
    expect(inspiration).toMatchObject({ uses: { ability: 'cha' }, min: 1 });
    if (inspiration?.kind !== 'resource' || typeof inspiration.die !== 'object') {
      throw new Error('Bardic Inspiration has no die table');
    }
    const dice = inspiration.die.byLevel;
    expect([1, 5, 10, 15].map((l) => dice[l - 1])).toEqual(['d6', 'd8', 'd10', 'd12']);
    if (typeof inspiration.recharge !== 'object') throw new Error('no recharge table');
    const recharge = inspiration.recharge.byLevel;
    expect([4, 5].map((l) => recharge[l - 1])).toEqual(['long', 'short']);
  });

  it('names each class progression, outside the core feature', () => {
    const progression = (id: string) =>
      grants(id).flatMap((g) => (g.kind === 'spellcasting' ? [g.progression] : []));
    expect(progression('warlock')).toEqual(['pact']);
    expect(progression('paladin')).toEqual(['half']);
    expect(progression('ranger')).toEqual(['half']);
    expect(progression('wizard')).toEqual(['full']);
    expect(progression('fighter')).toEqual([]);
    for (const c of srd.classes) {
      const core = c.features.find((f) => f.id === `${c.id}-core`);
      expect(core?.grants.some((g) => g.kind === 'spellcasting')).toBe(false);
    }
  });

  it('gives every feature a text', () => {
    const features = [
      ...srd.classes.flatMap((c) => c.features),
      ...srd.subclasses.flatMap((s) => s.features),
    ];
    expect(features.filter((f) => f.text.en.trim() === '').map((f) => f.id)).toEqual([]);
  });
});

describe('SRD 5.2.1 weapon training and multiclassing', () => {
  const hero = (levels: string[], items: string[]): Character => ({
    rules: '2024',
    species: 'human',
    background: 'soldier',
    abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 },
    choices: {},
    levels: levels.map((c, i) => ({ class: c, hp: i === 0 ? 'max' : 'average', choices: {} })),
    inventory: items.map((item) => ({ item, equipped: true })),
    bonuses: [],
  });
  const trained = (c: Character) =>
    Object.fromEntries(derive(c, rules).attacks.map((a) => [a.id, a.proficient]));

  it('trains a rogue in martial finesse and light weapons, a monk in martial light ones', () => {
    expect(trained(hero(['rogue'], ['rapier', 'shortsword', 'longsword']))).toEqual({
      rapier: true,
      shortsword: true,
      longsword: false,
    });
    expect(trained(hero(['monk'], ['shortsword', 'rapier']))).toEqual({
      shortsword: true,
      rapier: false,
    });
  });

  it('asks a multiclass rogue for its skill', () => {
    const sheet = derive(hero(['fighter', 'rogue'], []), rules);
    expect(sheet.missing).toContain('level 2: rogue-multiclass/skills');
  });
});

describe('SRD 5.2.1 German texts', () => {
  it('every rules text has its German', () => {
    const problems = texts(srd, 'srd').flatMap(([path, text]) =>
      germanProblems(text).map((p) => `${path}: ${p}`),
    );
    expect(problems).toEqual([]);
  });

  it('keeps no spell list glued onto an English text', () => {
    const glued = texts(srd, 'srd')
      .filter(([, text]) => text.en.includes('Spell List'))
      .map(([path]) => path);
    expect(glued).toEqual([]);
  });
});

describe('SRD 5.2.1 German names from the official German SRD', () => {
  const de = (list: readonly { id: string; name: Text }[]) =>
    Object.fromEntries(list.map((e) => [e.id, e.name.de]));
  const features = (list: readonly { id: string; features: readonly Feature[] }[]) =>
    Object.fromEntries(list.flatMap((e) => e.features.map((f) => [f.id, f.name.de])));

  it('names the armour', () => {
    expect(de(srd.armor)).toMatchObject({
      leather: 'Lederrüstung',
      shield: 'Schild',
      'chain-mail': 'Kettenpanzer',
      'chain-shirt': 'Kettenhemd',
      'half-plate': 'Plattenpanzer',
      plate: 'Ritterrüstung',
    });
  });

  it('names the weapons', () => {
    expect(de(srd.weapons)).toMatchObject({
      dagger: 'Dolch',
      longsword: 'Langschwert',
      mace: 'Streitkolben',
      battleaxe: 'Streitaxt',
      scimitar: 'Krummsäbel',
      quarterstaff: 'Kampfstab',
      handaxe: 'Beil',
    });
  });

  it('names the skills', () => {
    expect(de(srd.skills)).toMatchObject({
      acrobatics: 'Akrobatik',
      arcana: 'Arkane Kunde',
      athletics: 'Athletik',
      stealth: 'Heimlichkeit',
      'sleight-of-hand': 'Fingerfertigkeit',
      performance: 'Auftreten',
    });
  });

  it('names species, backgrounds, feats and their features', () => {
    expect(de(srd.species)).toMatchObject({ dwarf: 'Zwerg', gnome: 'Gnom' });
    expect(features(srd.species)).toMatchObject({
      'dwarf-darkvision': 'Dunkelsicht',
      'dwarf-dwarven-toughness': 'Zwergische Zähigkeit',
      'dwarf-dwarven-resilience': 'Zwergische Unverwüstlichkeit',
    });
    expect(de(srd.backgrounds)).toMatchObject({ acolyte: 'Akolyth', soldier: 'Soldat' });
    expect(de(srd.feats)).toMatchObject({
      alert: 'Wachsam',
      'magic-initiate': 'Eingeweihter der Magie',
      'savage-attacker': 'Wilder Angreifer',
      skilled: 'Begabt',
    });
    expect(features(srd.feats)).toMatchObject({
      'alert-initiative-proficiency': 'Initiative-Übung',
      'alert-initiative-swap': 'Initiativetausch',
    });
  });

  it('names the classes, their first features and the subclasses', () => {
    expect(de(srd.classes)).toEqual({
      barbarian: 'Barbar',
      bard: 'Barde',
      cleric: 'Kleriker',
      druid: 'Druide',
      fighter: 'Kämpfer',
      monk: 'Mönch',
      paladin: 'Paladin',
      ranger: 'Waldläufer',
      rogue: 'Schurke',
      sorcerer: 'Zauberer',
      warlock: 'Hexenmeister',
      wizard: 'Magier',
    });
    expect(features(srd.classes)).toMatchObject({
      'barbarian-core': 'Hauptmerkmale des Barbaren',
      'barbarian-rage': 'Kampfrausch',
      'barbarian-unarmored-defense': 'Ungerüstete Verteidigung',
      'barbarian-weapon-mastery': 'Waffenbeherrschung',
      'barbarian-danger-sense': 'Gefahrengespür',
      'barbarian-reckless-attack': 'Rücksichtsloser Angriff',
      'bard-core': 'Hauptmerkmale des Barden',
      'bard-bardic-inspiration': 'Bardische Inspiration',
      'bard-spellcasting': 'Zauberwirken',
      'bard-expertise': 'Expertise',
      'bard-jack-of-all-trades': 'Alleskönner',
      'cleric-core': 'Hauptmerkmale des Klerikers',
      'cleric-spellcasting': 'Zauberwirken',
      'cleric-divine-order': 'Göttliche Ordnung',
      'cleric-channel-divinity': 'Göttliche Macht fokussieren',
      'druid-core': 'Hauptmerkmale des Druiden',
      'druid-spellcasting': 'Zauberwirken',
      'druid-druidic': 'Druidisch',
      'druid-primal-order': 'Urtümliche Ordnung',
      'druid-wild-shape': 'Tiergestalt',
      'druid-wild-companion': 'Wilder Gefährte',
      'fighter-core': 'Hauptmerkmale des Kämpfers',
      'fighter-fighting-style': 'Kampfstil',
      'fighter-second-wind': 'Durchschnaufen',
      'fighter-weapon-mastery': 'Waffenbeherrschung',
      'fighter-action-surge': 'Tatendrang',
      'fighter-tactical-mind': 'Taktisches Verständnis',
      'monk-core': 'Hauptmerkmale des Mönchs',
      'monk-martial-arts': 'Kampfkünste',
      'monk-unarmored-defense': 'Ungerüstete Verteidigung',
      'monk-monks-focus': 'Mönchsfokus',
      'monk-unarmored-movement': 'Ungerüstete Bewegung',
      'monk-uncanny-metabolism': 'Unglaublicher Stoffwechsel',
      'paladin-core': 'Hauptmerkmale des Paladins',
      'paladin-lay-on-hands': 'Handauflegen',
      'paladin-spellcasting': 'Zauberwirken',
      'paladin-weapon-mastery': 'Waffenbeherrschung',
      'paladin-fighting-style': 'Kampfstil',
      'paladin-paladins-smite': 'Paladin-Niederstrecken',
      'ranger-core': 'Hauptmerkmale des Waldläufers',
      'ranger-spellcasting': 'Zauberwirken',
      'ranger-favored-enemy': 'Erzfeind',
      'ranger-weapon-mastery': 'Waffenbeherrschung',
      'ranger-deft-explorer': 'Geschickte Erkundung',
      'ranger-fighting-style': 'Kampfstil',
      'rogue-core': 'Hauptmerkmale des Schurken',
      'rogue-expertise': 'Expertise',
      'rogue-sneak-attack': 'Hinterhältiger Angriff',
      'rogue-thieves-cant': 'Diebessprache',
      'rogue-weapon-mastery': 'Waffenbeherrschung',
      'rogue-cunning-action': 'Raffinierte Aktion',
      'sorcerer-core': 'Hauptmerkmale des Zauberers',
      'sorcerer-spellcasting': 'Zauberwirken',
      'sorcerer-innate-sorcery': 'Intuitive Zauberei',
      'sorcerer-font-of-magic': 'Quelle der Magie',
      'sorcerer-metamagic': 'Metamagie',
      'warlock-core': 'Hauptmerkmale des Hexenmeisters',
      'warlock-eldritch-invocations': 'Schauerliche Anrufungen',
      'warlock-pact-magic': 'Paktmagie',
      'warlock-magical-cunning': 'Magische Raffinesse',
      'wizard-core': 'Hauptmerkmale des Magiers',
      'wizard-spellcasting': 'Zauberwirken',
      'wizard-ritual-adept': 'Ritual-Adept',
      'wizard-arcane-recovery': 'Arkane Erholung',
      'wizard-scholar': 'Gelehrter',
    });
    expect(de(srd.subclasses)).toEqual({
      'barbarian/path-of-the-berserker': 'Pfad des Berserkers',
      'bard/college-of-lore': 'Schule des Wissens',
      'cleric/life-domain': 'Domäne des Lebens',
      'druid/circle-of-the-land': 'Zirkel des Landes',
      'fighter/champion': 'Champion',
      'monk/warrior-of-the-open-hand': 'Krieger der Offenen Hand',
      'paladin/oath-of-devotion': 'Schwur der Hingabe',
      'ranger/hunter': 'Jäger',
      'rogue/thief': 'Dieb',
      'sorcerer/draconic-sorcery': 'Drakonische Zauberei',
      'warlock/fiend-patron': 'Unhold-Schutzherr',
      'wizard/evoker': 'Hervorrufer',
    });
  });
});

describe('SRD 5.2.1 tools and languages', () => {
  const toolDe = (id: string) => rules.tool(id)?.name.de;
  const languageDe = (id: string) => rules.language(id)?.name.de;

  it('names tools as the German SRD does', () => {
    expect(toolDe('thieves-tools')).toBe('Diebeswerkzeug');
    expect(toolDe('lute')).toBe('Laute');
    expect(toolDe('calligraphers-supplies')).toBe('Kalligrafiewerkzeug');
    expect(toolDe('herbalism-kit')).toBe('Kräuterkundeausrüstung');
    expect(toolDe('dragonchess-set')).toBe('Drachenschach');
    expect(rules.tool('lute')?.category).toBe('musical-instrument');
    expect(rules.tool('smiths-tools')?.category).toBe('artisans-tools');
  });

  it('names languages as the German SRD does, rare ones marked', () => {
    expect(languageDe('common')).toBe('Gemeinsprache');
    expect(languageDe('dwarvish')).toBe('Zwergisch');
    expect(languageDe('thieves-cant')).toBe('Diebessprache');
    expect(languageDe('undercommon')).toBe('Gemeinsprache der Unterreiche');
    expect(rules.language('elvish')?.rare).toBe(false);
    expect(rules.language('druidic')?.rare).toBe(true);
  });

  it('knows every tool and language the data grants or offers', () => {
    const categories = new Set(['musical-instrument', 'artisans-tools', 'gaming-set']);
    const unknown: string[] = [];
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) return value.forEach(walk);
      if (typeof value !== 'object' || value === null) return;
      const o = value as Record<string, unknown>;
      if (o.kind === 'proficiency' && (o.what === 'tool' || o.what === 'language')) {
        for (const id of o.ids as string[]) {
          const known = o.what === 'tool' ? rules.tool(id) : rules.language(id);
          if (known === undefined) unknown.push(`${o.what} ${id}`);
        }
      }
      if ((o.gives === 'tool' || o.gives === 'language') && typeof o.from === 'object') {
        const from = o.from as { list?: string[] };
        for (const id of from.list ?? []) {
          const known = o.gives === 'tool' ? rules.tool(id) : rules.language(id);
          if (known === undefined && !categories.has(id)) unknown.push(`${o.gives} ${id}`);
        }
      }
      Object.values(o).forEach(walk);
    };
    walk(srd);
    expect(unknown).toEqual([]);
  });

  it('gives every new character Common and two standard languages to choose', () => {
    const [origin] = srd.creation;
    expect(origin).toMatchObject({
      id: 'origin-languages',
      name: { en: 'Languages', de: 'Sprachen' },
      grants: [{ kind: 'proficiency', what: 'language', ids: ['common'] }],
      choices: [{ id: 'languages', count: 2, gives: 'language', from: { list: [] } }],
    });
  });

  it('limits each background increase to two points on one ability', () => {
    for (const b of srd.backgrounds) {
      const choice = b.features.flatMap((f) => f.choices).find((c) => c.gives === 'ability');
      expect(choice?.from).toMatchObject({ each: 2 });
    }
  });
});

describe('option prerequisites', () => {
  it('carries every prerequisite its text names as `requires`', () => {
    const options = rules.data.classes
      .flatMap((c) => c.features)
      .flatMap((f) => f.choices)
      .flatMap((ch) => ('options' in ch.from ? ch.from.options : []));
    const stated = options.filter((o) => o.text.en.startsWith('Prerequisite:'));
    expect(stated.length).toBeGreaterThan(20);
    for (const o of stated) {
      const first = o.text.en.split('\n')[0]!;
      const level = /Level (\d+)\+/.exec(first)?.[1];
      expect(o.requires?.level, o.id).toBe(level === undefined ? undefined : Number(level));
      expect(o.requires?.option !== undefined, o.id).toBe(/ Invocation$/.test(first));
    }
    expect(options.filter((o) => !o.text.en.startsWith('Prerequisite:') && o.requires)).toEqual([]);
  });
});

describe('choices replaced on a level-up', () => {
  /** Every class feature and the features of the options nested in it, with its own choices. */
  const all = (f: Feature): Feature[] => [
    f,
    ...f.choices.flatMap((c) => ('options' in c.from ? c.from.options.flatMap(all) : [])),
  ];
  const features = rules.data.classes.flatMap((c) => c.features.flatMap(all));
  const says = /gain a \w+ level, you can replace/i;
  /** The warlock's later arcana share the sentence of the first one. */
  const arcanum = (f: Feature) => f.id.startsWith('warlock-mystic-arcanum');

  it('marks only choices whose feature says they can be replaced on a level', () => {
    const marked = features.filter((f) => f.choices.some((c) => c.replace === 'level'));
    expect(marked.length).toBeGreaterThan(10);
    for (const f of marked) expect(says.test(f.text.en) || arcanum(f), f.id).toBe(true);
  });

  it('marks a choice for every class feature that says so', () => {
    const owner = (f: Feature): Feature[] => all(f);
    const topLevel = rules.data.classes.flatMap((c) => c.features);
    for (const f of topLevel.filter((t) => says.test(t.text.en))) {
      expect(
        owner(f).some((o) => o.choices.some((c) => c.replace === 'level')),
        f.id,
      ).toBe(true);
    }
  });
});

describe('the wizard spellbook', () => {
  const feature = rules.class('wizard')!.features.find((f) => f.id === 'wizard-spellcasting')!;
  const choice = (id: string) => feature.choices.find((c) => c.id === id)!;

  it('starts with six spells and adds two per level', () => {
    const book = choice('spellbook');
    expect(book.gives).toBe('spellbook');
    expect(book.from).toEqual({ spells: 'wizard', level: 'leveled' });
    expect(book.count).toEqual({
      byLevel: Array.from({ length: 20 }, (_, i) => 6 + 2 * i),
    });
    expect(book.replace).toBeUndefined();
  });

  it('prepares from the book', () => {
    expect(choice('spells').from).toEqual({ book: 'wizard-spellcasting/spellbook' });
  });
});

describe('rest data', () => {
  const features = srd.classes.flatMap((c) => c.features);
  const SHORT = /regain one (?:of its )?expended uses? when you finish a Short Rest/;
  const LONG = /Whenever you finish a Long Rest, you can (?:change|replace|practice)/;

  it('marks the resources that regain one use on a Short Rest', () => {
    const marked = features.flatMap((f) =>
      f.grants.flatMap((g) => (g.kind === 'resource' && g.shortRegain === 1 ? [g.id] : [])),
    );
    const expected = features.flatMap((f) =>
      SHORT.test(f.text.en) ? f.grants.flatMap((g) => (g.kind === 'resource' ? [g.id] : [])) : [],
    );
    expect(marked.sort()).toEqual(expected.sort());
    expect(marked.sort()).toEqual(
      ['channel-divinity', 'channel-divinity', 'rage', 'second-wind', 'wild-shape'].sort(),
    );
    const others = features.flatMap((f) =>
      f.grants.filter((g) => g.kind === 'resource' && g.shortRegain !== undefined),
    );
    expect(others).toHaveLength(marked.length);
  });

  it('marks the choices that change after a Long Rest', () => {
    const withRest = features.flatMap((f) =>
      f.choices.flatMap((c) => (c.rest === undefined ? [] : [{ f, key: `${f.id}/${c.id}` }])),
    );
    for (const { f } of withRest) expect(f.text.en).toMatch(LONG);
    const rest = Object.fromEntries(
      withRest.map(({ f, key }) => [key, f.choices.find((c) => `${f.id}/${c.id}` === key)!.rest]),
    );
    expect(rest).toEqual({
      'cleric-spellcasting/spells': 'any',
      'druid-spellcasting/spells': 'any',
      'wizard-spellcasting/spells': 'any',
      'wizard-spellcasting/cantrips': 'one',
      'paladin-spellcasting/spells': 'one',
      'ranger-spellcasting/spells': 'one',
      'paladin-weapon-mastery/mastery': 'any',
      'ranger-weapon-mastery/mastery': 'any',
      'rogue-weapon-mastery/mastery': 'any',
      'barbarian-weapon-mastery/mastery': 'one',
      'fighter-weapon-mastery/mastery': 'one',
    });
    // Every class feature with that sentence has a marked choice, but Wild Shape's known forms.
    const without = features.filter((f) => LONG.test(f.text.en) && !f.choices.some((c) => c.rest));
    expect(without.map((f) => f.id)).toEqual(['druid-wild-shape']);
  });

  it('keeps the shared pools out of the resources', () => {
    const ids = features.flatMap((f) =>
      f.grants.flatMap((g) => (g.kind === 'resource' ? [g.id] : [])),
    );
    for (const id of ['slots', 'pact', 'hit_dice']) expect(ids).not.toContain(id);
  });
});

describe('equipment (C5)', () => {
  /** Armour, weapons, tools and items: everything a character may carry, by id. */
  const carried = () => [...srd.armor, ...srd.weapons, ...srd.tools, ...srd.items];
  const weightOf = (id: string) => carried().find((e) => e.id === id)?.weight ?? 0;

  it('lists what a pack holds and what it costs', () => {
    const pack = rules.item('explorers-pack');
    expect(pack?.category).toBe('pack');
    expect(pack?.cost).toEqual({ amount: 10, coin: 'gp' });
    expect(pack?.weight).toBe(55);
    expect(pack?.contents).toContainEqual({ item: 'rope', quantity: 1 });
    expect(pack?.contents).toContainEqual({ item: 'rations', quantity: 10 });
  });

  it('knows every item of every pack, and a pack weighs what its contents weigh', () => {
    const packs = srd.items.filter((i) => i.category === 'pack');
    expect(packs.map((p) => p.id).sort()).toEqual([
      'burglars-pack',
      'diplomats-pack',
      'dungeoneers-pack',
      'entertainers-pack',
      'explorers-pack',
      'priests-pack',
      'scholars-pack',
    ]);
    const ids = new Set(carried().map((e) => e.id));
    for (const pack of packs) {
      for (const { item } of pack.contents ?? []) expect(ids.has(item), item).toBe(true);
      const sum = (pack.contents ?? []).reduce((s, c) => s + weightOf(c.item) * c.quantity, 0);
      expect(sum, pack.id).toBe(pack.weight);
    }
  });

  it('gives every armour, weapon and tool its cost and weight, but where the SRD prints —', () => {
    const noWeight = [...srd.armor, ...srd.weapons, ...srd.tools]
      .filter((e) => e.weight === undefined)
      .map((e) => e.id);
    expect(noWeight).toEqual([
      'sling',
      'dice-set',
      'dragonchess-set',
      'playing-cards-set',
      'three-dragon-ante-set',
    ]);
    for (const e of [...srd.armor, ...srd.weapons, ...srd.tools]) {
      expect(e.cost?.amount, e.id).toBeGreaterThan(0);
    }
    const of = (id: string) => carried().find((e) => e.id === id);
    expect(of('chain-mail')).toMatchObject({ weight: 55, cost: { amount: 75, coin: 'gp' } });
    expect(of('longsword')).toMatchObject({ weight: 3, cost: { amount: 15, coin: 'gp' } });
    expect(of('plate')).toMatchObject({ weight: 65, cost: { amount: 1500, coin: 'gp' } });
    expect(of('dart')).toMatchObject({ weight: 0.25, cost: { amount: 5, coin: 'cp' } });
    expect(of('lute')).toMatchObject({ weight: 2, cost: { amount: 35, coin: 'gp' } });
    expect(of('thieves-tools')).toMatchObject({ weight: 1, cost: { amount: 25, coin: 'gp' } });
  });

  it('reads gear, ammunition and focuses from the SRD tables', () => {
    expect(rules.item('spyglass')).toMatchObject({
      category: 'gear',
      weight: 1,
      cost: { amount: 1000, coin: 'gp' },
      name: { en: 'Spyglass', de: 'Fernrohr' },
    });
    expect(rules.item('antitoxin')?.weight).toBeUndefined();
    expect(rules.item('rations')).toMatchObject({ weight: 2, cost: { amount: 5, coin: 'sp' } });
    // Ammunition is one piece: the table's 20 Arrows for 1 GP weighing 1 lb.
    expect(rules.item('arrows')).toMatchObject({
      category: 'ammunition',
      weight: 0.05,
      cost: { amount: 5, coin: 'cp' },
    });
    expect(rules.item('arcane-focus-crystal')).toMatchObject({
      category: 'focus',
      weight: 1,
      cost: { amount: 10, coin: 'gp' },
      name: { de: 'Arkaner Fokus (Kristall)' },
    });
    expect(rules.item('druidic-focus-wooden-staff')?.weight).toBe(4);
    expect(rules.item('holy-symbol-emblem')?.weight).toBeUndefined();
  });

  it('reads every number, and has every name and text in German', () => {
    expect(JSON.stringify(srd.items)).not.toContain('TODO');
    for (const item of srd.items) {
      expect(item.name.de, item.id).toBeTruthy();
      expect(item.text?.de, item.id).toBeTruthy();
    }
  });

  it('gives every carried thing its own id', () => {
    const ids = carried().map((e) => e.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

describe('magic items (C5)', () => {
  const magic = srd.items.filter((i) => i.magic !== undefined);
  const item = (id: string) => {
    const found = rules.item(id);
    if (found?.magic === undefined) throw new Error(`no magic item ${id}`);
    return { ...found, magic: found.magic };
  };

  it('has one record per magic item and per variant of the SRD', () => {
    // 258 headings in "Magic Items A–Z"; variants as records of their own (call 3): +1/+2/+3 of
    // ammunition, armor, shield, weapon and the Wand of the War Mage, six giants for the belt and the
    // potion, four Potions of Healing and four Horns of Valhalla, ten Spell Scrolls, ten Rings of
    // Resistance, six Feather Tokens, nine Figurines of Wondrous Power and fourteen Ioun Stones.
    expect(magic.length).toBe(328);
  });

  it('reads the protections and the scores set by an item', () => {
    expect(item('ring-of-protection').magic).toMatchObject({
      rarity: 'rare',
      attunement: true,
      grants: [
        { kind: 'ac-bonus', value: 1 },
        { kind: 'save-bonus', value: 1 },
      ],
    });
    expect(item('cloak-of-protection').magic).toMatchObject({
      rarity: 'uncommon',
      attunement: true,
      grants: [
        { kind: 'ac-bonus', value: 1 },
        { kind: 'save-bonus', value: 1 },
      ],
    });
    expect(item('bracers-of-defense').magic.grants).toEqual([
      { kind: 'ac-bonus', value: 2, when: 'unarmored' },
    ]);
    const sets = (id: string) => item(id).magic.grants.filter((g) => g.kind === 'ability-set');
    expect(sets('gauntlets-of-ogre-power')).toEqual([
      { kind: 'ability-set', ability: 'str', value: 19 },
    ]);
    expect(sets('amulet-of-health')).toEqual([{ kind: 'ability-set', ability: 'con', value: 19 }]);
    expect(sets('headband-of-intellect')).toEqual([
      { kind: 'ability-set', ability: 'int', value: 19 },
    ]);
    const belts = Object.fromEntries(
      ['hill', 'frost', 'stone', 'fire', 'cloud', 'storm'].map((giant) => [
        giant,
        sets(`belt-of-giant-strength-${giant}`)[0]?.value,
      ]),
    );
    expect(belts).toEqual({ hill: 21, frost: 23, stone: 23, fire: 25, cloud: 27, storm: 29 });
    expect(item('belt-of-giant-strength-storm').name.de).toBe('Gürtel der Riesenstärke (Sturm)');
  });

  it('makes +1, +2 and +3 weapons, armour and shields of any base', () => {
    const rarities = ['uncommon', 'rare', 'very-rare'];
    for (const n of [1, 2, 3]) {
      expect(item(`weapon-plus-${n}`).magic).toMatchObject({
        rarity: rarities[n - 1],
        attunement: false,
        base: { kind: 'weapon', ids: ['any'] },
        plus: n,
      });
    }
    expect(item('armor-plus-1').magic).toMatchObject({
      rarity: 'rare',
      attunement: false,
      base: { kind: 'armor', ids: ['light', 'medium', 'heavy'] },
      plus: 1,
    });
    expect(item('shield-plus-1').magic).toMatchObject({
      rarity: 'uncommon',
      attunement: false,
      base: { kind: 'armor', ids: ['shield'] },
      plus: 1,
    });
    expect(item('berserker-axe').magic.base?.ids).toEqual(['battleaxe', 'greataxe', 'halberd']);
  });

  it('reads spell bonuses, senses and what it does not calculate', () => {
    expect(item('wand-of-the-war-mage-plus-1').magic.grants).toEqual([
      { kind: 'spell-bonus', attack: 1, dc: 0 },
    ]);
    expect(item('robe-of-the-archmagi').magic.grants).toContainEqual({
      kind: 'spell-bonus',
      attack: 2,
      dc: 2,
    });
    expect(item('staff-of-power').magic).toMatchObject({
      base: { kind: 'weapon', ids: ['quarterstaff'] },
      plus: 2,
      grants: [
        { kind: 'ac-bonus', value: 2 },
        { kind: 'save-bonus', value: 2 },
        { kind: 'spell-bonus', attack: 2, dc: 0 },
      ],
    });
    expect(item('goggles-of-night').magic.grants).toEqual([
      { kind: 'sense', id: 'darkvision', range: 60 },
    ]);
    expect(item('ammunition-plus-1').magic).toMatchObject({ plus: 1, partial: true });
  });

  it('prices the Potion of Healing and the first Spell Scrolls as the gear table does', () => {
    expect(item('potion-of-healing')).toMatchObject({
      category: 'potion',
      weight: 0.5,
      cost: { amount: 50, coin: 'gp' },
      magic: { rarity: 'common' },
    });
    expect(item('spell-scroll-cantrip').cost).toEqual({ amount: 30, coin: 'gp' });
    expect(item('spell-scroll-1').cost).toEqual({ amount: 50, coin: 'gp' });
    expect(item('spell-scroll-9').magic.rarity).toBe('legendary');
  });

  it('requires attunement exactly where the type line says so', () => {
    for (const i of magic) {
      const typeLine = (text = '') => text.split('\n')[0]!;
      expect(/Requires Attunement/.test(typeLine(i.text?.en)), i.id).toBe(i.magic!.attunement);
      expect(/erfordert Einstimmung/.test(typeLine(i.text?.de)), i.id).toBe(i.magic!.attunement);
    }
    expect(item('hat-of-many-spells').magic.attuneBy).toEqual({
      en: 'by a Wizard',
      de: 'durch einen Magier',
    });
  });

  it('has every name and text in German and reads every number', () => {
    expect(JSON.stringify(magic)).not.toContain('TODO');
    for (const i of magic) {
      expect(i.name.de, i.id).toBeTruthy();
      expect(i.text?.de, i.id).toBeTruthy();
    }
    const problems = magic.flatMap((i) => germanProblems(i.text!).map((p) => `${i.id}: ${p}`));
    expect(problems).toEqual([]);
  });

  it('lets the Thief attune to four items', () => {
    const thief = rules.subclass('rogue/thief');
    const device = thief?.features.find((f) => f.id === 'thief-use-magic-device');
    expect(device?.grants).toContainEqual({ kind: 'attunement', max: 4 });
  });
});

describe('starting equipment (C5)', () => {
  type Expected = StartingOption['items'][number];
  /** Lower case, without apostrophes. */
  const fold = (s: string) => s.replace(/[’']/g, '').toLowerCase();
  /** Names printed differently from the record they stand for. */
  const ALIAS: Record<string, string> = {
    'druidic focus (quarterstaff)': 'druidic-focus-wooden-staff',
    'arcane focus (quarterstaff)': 'arcane-focus-staff',
    'travelers clothes': 'clothes-travelers',
  };
  /** The "of your choice" items: the record's `choose`. */
  const CHOOSE: [RegExp, StartingOption['items'][number]['choose']][] = [
    [/^musical instrument of your choice$/, 'musical-instrument'],
    [/^gaming set \(same as above\)$/, 'gaming-set'],
    [/^artisans tools or musical instrument chosen/, ['artisans-tools', 'musical-instrument']],
    [/^holy symbol$/, 'holy-symbol'],
  ];
  const records = () => [...srd.armor, ...srd.weapons, ...srd.tools, ...srd.items];
  /** The id of a printed name: as printed, singular, or without its parenthesis (`Book (prayers)`). */
  const idOf = (name: string): string | undefined => {
    const wanted = [
      name,
      name.replace(/es$/, ''),
      name.replace(/s$/, ''),
      name.replace(/ \(.*\)$/, ''),
    ];
    for (const w of wanted) {
      const found = ALIAS[w] ?? records().find((r) => fold(r.name.en) === w)?.id;
      if (found !== undefined) return found;
    }
    return undefined;
  };
  /** The options a "Choose A or B: (A) …; or (B) …" text prints, item by item. */
  const printed = (text: string): StartingOption[] =>
    text
      .replace(/^.*?Choose A[^:]*:\s*/, '')
      .replace(/\s*\|\s*$/, '')
      .split(/;\s*(?:or\s+)?(?=\([A-C]\))/)
      .map((option) => {
        const out: StartingOption = { items: [], gp: 0 };
        for (const raw of option.replace(/^\([A-C]\)\s*/, '').split(/,\s*(?:and\s+)?/)) {
          const part = fold(raw.trim());
          const gp = /^(\d+) gp$/.exec(part);
          if (gp !== null) {
            out.gp = Number(gp[1]);
            continue;
          }
          const sheets = /^(.*) \((\d+) sheets\)$/.exec(part);
          const counted = /^(\d+) (.*)$/.exec(part);
          const [name, quantity] =
            sheets !== null
              ? [sheets[1]!, Number(sheets[2])]
              : counted !== null
                ? [counted[2]!, Number(counted[1])]
                : [part, 1];
          const choose = CHOOSE.find(([re]) => re.test(name))?.[1];
          const entry: Expected =
            choose !== undefined
              ? { choose, quantity }
              : { item: idOf(name) ?? `?${name}`, quantity };
          out.items.push(entry);
        }
        return out;
      });
  const startingText = (classId: string) => {
    const core = rules.class(classId)?.features.find((f) => f.id === `${classId}-core`);
    const row = core?.text.en.split('\n').find((l) => l.includes('Starting Equipment')) ?? '';
    return row.slice(row.indexOf('Choose'));
  };

  it('gives every class and background its options as printed', () => {
    for (const c of srd.classes) {
      expect(c.equipment, c.id).toEqual(printed(startingText(c.id)));
    }
    for (const b of srd.backgrounds) {
      const text = b.features.find((f) => f.id === `${b.id}-equipment`)?.text.en ?? '';
      expect(b.equipment, b.id).toEqual(printed(text));
    }
  });

  it('gives the barbarian a greataxe, four handaxes, a pack and 15 GP, or 75 GP', () => {
    expect(rules.class('barbarian')?.equipment).toEqual([
      {
        items: [
          { item: 'greataxe', quantity: 1 },
          { item: 'handaxe', quantity: 4 },
          { item: 'explorers-pack', quantity: 1 },
        ],
        gp: 15,
      },
      { items: [], gp: 75 },
    ]);
    expect(rules.class('bard')?.equipment?.[0]?.items).toContainEqual({
      choose: 'musical-instrument',
      quantity: 1,
    });
    expect(rules.class('fighter')?.equipment?.map((o) => o.gp)).toEqual([4, 11, 155]);
  });

  it('has the wizard’s spellbook as an item', () => {
    expect(rules.item('spellbook')).toMatchObject({
      category: 'gear',
      weight: 3,
      name: { en: 'Spellbook', de: 'Zauberbuch' },
    });
  });
});

describe('always-prepared spells of the SRD records (C6)', () => {
  const spellsOf = (feature: Feature | undefined) =>
    feature?.grants.flatMap((g) => (g.kind === 'spells' ? g.at : []));
  const subclassFeature = (subclass: string, id: string) =>
    rules.subclass(subclass)?.features.find((f) => f.id === id);
  const tiefling = rules.species('tiefling');
  const legacy = tiefling?.features.find((f) => f.id === 'tiefling-fiendish-legacy');
  const optionsOf = (id: string) => {
    const from = legacy?.choices.find((c) => c.id === id)?.from;
    return from !== undefined && 'options' in from ? from.options : [];
  };

  it('prepares the Life Domain spells by cleric level', () => {
    expect(spellsOf(subclassFeature('cleric/life-domain', 'life-domain-spells'))).toEqual([
      { level: 3, ids: ['aid', 'bless', 'cure-wounds', 'lesser-restoration'] },
      { level: 5, ids: ['mass-healing-word', 'revivify'] },
      { level: 7, ids: ['phb24/aura-of-life', 'death-ward'] },
      { level: 9, ids: ['greater-restoration', 'mass-cure-wounds'] },
    ]);
  });

  it('prepares the Fiend spells by warlock level', () => {
    expect(spellsOf(subclassFeature('warlock/fiend-patron', 'fiend-spells'))).toEqual([
      { level: 3, ids: ['burning-hands', 'command', 'scorching-ray', 'suggestion'] },
      { level: 5, ids: ['fireball', 'stinking-cloud'] },
      { level: 7, ids: ['fire-shield', 'wall-of-fire'] },
      { level: 9, ids: ['geas', 'insect-plague'] },
    ]);
  });

  it('prepares the Oath of Devotion spells by paladin level', () => {
    expect(spellsOf(subclassFeature('paladin/oath-of-devotion', 'devotion-oath-spells'))).toEqual([
      { level: 3, ids: ['protection-from-evil-and-good', 'shield-of-faith'] },
      { level: 5, ids: ['aid', 'zone-of-truth'] },
      { level: 9, ids: ['beacon-of-hope', 'dispel-magic'] },
      { level: 13, ids: ['freedom-of-movement', 'guardian-of-faith'] },
      { level: 17, ids: ['commune', 'flame-strike'] },
    ]);
  });

  it('gives each Tiefling legacy its spells and lets the legacy choose their ability', () => {
    expect(optionsOf('legacy').map((o) => [o.id, spellsOf(o)])).toEqual([
      [
        'tiefling-legacy-abyssal',
        [
          { level: 1, ids: ['poison-spray'] },
          { level: 3, ids: ['phb24/ray-of-sickness'] },
          { level: 5, ids: ['hold-person'] },
        ],
      ],
      [
        'tiefling-legacy-chthonic',
        [
          { level: 1, ids: ['chill-touch'] },
          { level: 3, ids: ['false-life'] },
          { level: 5, ids: ['ray-of-enfeeblement'] },
        ],
      ],
      [
        'tiefling-legacy-infernal',
        [
          { level: 1, ids: ['fire-bolt'] },
          { level: 3, ids: ['hellish-rebuke'] },
          { level: 5, ids: ['darkness'] },
        ],
      ],
    ]);
    expect(
      optionsOf('ability').map((o) => o.grants.find((g) => g.kind === 'spell-ability')),
    ).toEqual(['int', 'wis', 'cha'].map((ability) => ({ kind: 'spell-ability', ability })));
    const presence = tiefling?.features.find((f) => f.id === 'tiefling-otherworldly-presence');
    expect(spellsOf(presence)).toEqual([{ level: 1, ids: ['thaumaturgy'] }]);
  });

  it('casts an infernal tiefling wizard 5 spells with the chosen ability', () => {
    const c: Character = {
      rules: '2024',
      species: 'tiefling',
      background: 'sage',
      abilities: { str: 8, dex: 14, con: 13, int: 16, wis: 10, cha: 12 },
      choices: {
        'tiefling-fiendish-legacy/legacy': ['tiefling-legacy-infernal'],
        'tiefling-fiendish-legacy/ability': ['tiefling-ability-cha'],
      },
      levels: Array.from({ length: 5 }, (_, i) => ({
        class: 'wizard',
        hp: i === 0 ? ('max' as const) : ('average' as const),
        choices: {},
      })),
      inventory: [],
      bonuses: [],
    };
    expect(derive(c, rules).granted).toEqual(
      ['fire-bolt', 'hellish-rebuke', 'darkness', 'thaumaturgy'].map((id) => ({
        id,
        from: 'tiefling',
        ability: 'cha',
        dc: 8 + 3 + 1,
        attack: 3 + 1,
      })),
    );
  });
});

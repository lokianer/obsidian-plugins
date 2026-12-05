import { describe, expect, it } from 'vitest';

import {
  attunementLimit,
  type Bonus,
  BONUS_TARGETS,
  carried,
  catalogue,
  type Character,
  COINS,
  coinValue,
  derive,
  equippable,
  type InventoryEntry,
  itemName,
  loadRules,
  needsAttunement,
  matchingBase,
  searchCatalogue,
  srd52,
} from '../src/index';

const srd = loadRules([srd52()]);

/** Wren Ashdown (reference.test.ts): halfling bard 6, Dex 16, with leather and a dagger. */
function wren(...extra: InventoryEntry[]): Character {
  return {
    rules: '2024',
    species: 'halfling',
    background: 'criminal',
    abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 },
    choices: {
      'criminal-ability-scores/abilities': ['dex', 'dex', 'con'],
      'origin-languages/languages': ['elvish', 'halfling'],
    },
    levels: [
      {
        class: 'bard',
        hp: 'max',
        choices: {
          'bard-core/skills': ['deception', 'performance', 'persuasion'],
          'bard-core/tools': ['lute', 'flute', 'drum'],
          'bard-spellcasting/cantrips': ['vicious-mockery', 'minor-illusion'],
          'bard-spellcasting/spells': ['healing-word', 'charm-person', 'thunderwave', 'sleep'],
        },
      },
      {
        class: 'bard',
        hp: 'average',
        choices: {
          'bard-expertise/expertise': ['persuasion', 'deception'],
          'bard-spellcasting/spells': ['detect-magic'],
        },
      },
      {
        class: 'bard',
        hp: 'average',
        choices: {
          'bard-subclass/subclass': ['bard/college-of-lore'],
          'lore-bonus-proficiencies/skills': ['arcana', 'insight', 'perception'],
          'bard-spellcasting/spells': ['shatter'],
        },
      },
      {
        class: 'bard',
        hp: 'average',
        choices: {
          'bard-asi-4/feat': ['ability-score-improvement'],
          'ability-score-improvement/abilities': ['cha', 'cha'],
          'bard-spellcasting/cantrips': ['mage-hand'],
          'bard-spellcasting/spells': ['invisibility'],
        },
      },
      {
        class: 'bard',
        hp: 'average',
        choices: { 'bard-spellcasting/spells': ['hypnotic-pattern', 'dispel-magic'] },
      },
      { class: 'bard', hp: 'average', choices: { 'bard-spellcasting/spells': ['sending'] } },
    ],
    inventory: [{ item: 'leather', equipped: true }, { item: 'dagger', equipped: true }, ...extra],
    bonuses: [],
  };
}

const hero = (
  species: string,
  background: string,
  classes: [string, number][],
  inventory: InventoryEntry[],
  abilities: Partial<Character['abilities']> = {},
): Character => ({
  rules: '2024',
  species,
  background,
  abilities: { str: 16, dex: 14, con: 14, int: 12, wis: 10, cha: 16, ...abilities },
  choices: {},
  levels: classes.flatMap(([cls, n]) =>
    Array.from({ length: n }, () => ({ class: cls, hp: 'average' as const, choices: {} })),
  ),
  inventory,
  bonuses: [],
});

/** Corin Vale: human soldier, fighter 2 / wizard 1, Str 16. */
const corin = (inventory: InventoryEntry[]) =>
  hero(
    'human',
    'soldier',
    [
      ['fighter', 2],
      ['wizard', 1],
    ],
    inventory,
  );

/** Sable Thorn: tiefling sage, warlock 5, Cha 16. */
const sable = (inventory: InventoryEntry[]) =>
  hero('tiefling', 'sage', [['warlock', 5]], inventory);

const worn = (item: string, more: Partial<InventoryEntry> = {}): InventoryEntry => ({
  item,
  equipped: true,
  attuned: true,
  ...more,
});

describe('itemName', () => {
  it('names a generic +N by its base, a named item with its base, an own item by its name', () => {
    expect(itemName({ item: 'weapon-plus-1', of: 'longsword' }, srd)).toEqual({
      en: 'Longsword +1',
      de: 'Langschwert +1',
    });
    expect(itemName({ item: 'armor-plus-2', of: 'chain-mail' }, srd).en).toBe('Chain Mail +2');
    expect(itemName({ item: 'flame-tongue', of: 'longsword' }, srd)).toEqual({
      en: 'Flame Tongue (Longsword)',
      de: 'Flammenzunge (Langschwert)',
    });
    expect(itemName({ name: 'Silver locket' }, srd)).toEqual({ en: 'Silver locket' });
    expect(itemName({ item: 'weapon-plus-1' }, srd).en).toBe('Weapon, +1');
    expect(itemName({ item: 'rope' }, srd).en).toBe(srd.item('rope')?.name.en);
    expect(itemName({ item: 'leather' }, srd).en).toBe('Leather Armor');
    expect(itemName({ item: 'no-such-thing' }, srd)).toEqual({ en: 'no-such-thing' });
  });
});

describe('attunement', () => {
  it('is 3, or the highest attunement grant', () => {
    expect(attunementLimit([])).toBe(3);
    expect(attunementLimit([{ grant: { kind: 'attunement', max: 4 } }])).toBe(4);
  });

  it('counts an item that needs attunement only while equipped and attuned', () => {
    const plain = derive(wren(), srd);
    const ring = derive(wren(worn('ring-of-protection')), srd);
    expect(ring.ac.total).toBe(plain.ac.total + 1);
    expect(ring.ac.sources).toContainEqual({ label: 'ring-of-protection', value: 1 });
    for (const a of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
      expect(ring.saves[a].total).toBe(plain.saves[a].total + 1);
    }
    expect(ring.attunement).toEqual({ used: 1, max: 3 });
    const notAttuned = derive(wren(worn('ring-of-protection', { attuned: false })), srd);
    expect(notAttuned.ac.total).toBe(plain.ac.total);
    expect(notAttuned.saves.dex.total).toBe(plain.saves.dex.total);
    const notEquipped = derive(wren(worn('ring-of-protection', { equipped: false })), srd);
    expect(notEquipped.ac.total).toBe(plain.ac.total);
    expect(notEquipped.attunement).toEqual({ used: 1, max: 3 });
  });

  it('counts the first three attuned items in note order and reports a fourth', () => {
    const rings = ['ring-of-evasion', 'ring-of-free-action', 'ring-of-warmth'].map((id) =>
      worn(id),
    );
    const sheet = derive(wren(...rings, worn('ring-of-protection')), srd);
    expect(sheet.resistances).toContain('cold');
    expect(sheet.ac.total).toBe(14);
    expect(sheet.missing).toEqual(['attunement']);
    expect(sheet.attunement).toEqual({ used: 4, max: 3 });
    expect(sheet.items.map((i) => i.counted)).toEqual([true, true, false, false, true, false]);
  });

  it('counts an attuned own item, never a magic item that needs no attunement', () => {
    const coin: InventoryEntry = { name: 'Lucky coin', attuned: true };
    const sheet = derive(wren(worn('weapon-plus-1', { of: 'dagger' }), coin), srd);
    expect(sheet.attunement).toEqual({ used: 1, max: 3 });
    expect(sheet.missing).not.toContain('attunement');
    expect(sheet.items.map((i) => i.needsAttunement).slice(-2)).toEqual([false, true]);
    expect(needsAttunement({ item: 'ring-of-protection' }, srd)).toBe(true);
    expect(needsAttunement({ item: 'bag-of-holding' }, srd)).toBe(false);
    expect(needsAttunement({ name: 'Lucky coin' }, srd)).toBe(true);
  });

  it('reports a fourth attunement written by hand, an own item included', () => {
    const rings = ['ring-of-evasion', 'ring-of-free-action', 'ring-of-warmth'].map((id) =>
      worn(id),
    );
    const sheet = derive(wren({ name: 'Lucky coin', attuned: true }, ...rings), srd);
    expect(sheet.attunement).toEqual({ used: 4, max: 3 });
    expect(sheet.missing).toContain('attunement');
  });

  it('attunes to one copy of an item only', () => {
    const sheet = derive(wren(worn('ring-of-protection'), worn('ring-of-protection')), srd);
    expect(sheet.ac.total).toBe(15);
    expect(sheet.missing).toEqual(['attunement ring-of-protection']);
  });

  it('lets a Thief 13 attune to four', () => {
    const thief = hero(
      'human',
      'criminal',
      [['rogue', 13]],
      ['ring-of-evasion', 'ring-of-free-action', 'ring-of-warmth', 'ring-of-protection'].map((id) =>
        worn(id),
      ),
    );
    thief.levels[2]!.choices = { 'rogue-subclass/subclass': ['rogue/thief'] };
    const sheet = derive(thief, srd);
    expect(sheet.missing).not.toContain('attunement');
    expect(sheet.attunement).toEqual({ used: 4, max: 4 });
    expect(sheet.ac.sources).toContainEqual({ label: 'ring-of-protection', value: 1 });
  });
});

describe('magic weapons and armour', () => {
  it('adds +N to a weapon attack and its damage, proficient as the base weapon', () => {
    const plain = derive(corin([{ item: 'longsword', equipped: true }]), srd).attacks[0]!;
    expect(plain.damage).toBe('1d8+3');
    const [sword] = derive(
      corin([{ item: 'weapon-plus-1', of: 'longsword', equipped: true }]),
      srd,
    ).attacks;
    expect(sword).toMatchObject({
      id: 'longsword',
      name: { en: 'Longsword +1' },
      damage: '1d8+4',
      proficient: true,
    });
    expect(sword?.toHit.total).toBe(plain.toHit.total + 1);
    expect(sword?.toHit.sources).toContainEqual({ label: 'weapon-plus-1', value: 1 });
  });

  it('uses the only base without an `of` (Staff of Power) and reports an unusable one', () => {
    const staff = derive(sable([worn('staff-of-power')]), srd);
    expect(staff.attacks[0]).toMatchObject({ id: 'quarterstaff', damage: '1d6+5' });
    for (const of of [undefined, 'plate', 'lute']) {
      const entry: InventoryEntry = { item: 'weapon-plus-1', equipped: true };
      if (of !== undefined) entry.of = of;
      const sheet = derive(wren(entry), srd);
      expect(sheet.attacks.map((a) => a.id)).toEqual(['dagger']);
      expect(sheet.missing).toEqual(['item weapon-plus-1: of']);
      expect(sheet.items[2]).toMatchObject({ counted: false, name: { en: 'Weapon, +1' } });
    }
    const armour = derive(wren({ item: 'armor-plus-1', of: 'longsword', equipped: true }), srd);
    expect(armour.ac.total).toBe(14);
    expect(armour.missing).toEqual(['item armor-plus-1: of']);
  });

  it('wears the best body armour, each with its own +N', () => {
    const sheet = derive(
      wren(
        { item: 'chain-mail', equipped: true },
        { item: 'armor-plus-1', of: 'leather', equipped: true },
      ),
      srd,
    );
    expect(sheet.ac.total).toBe(16);
    expect(sheet.ac.sources).toEqual([{ label: 'chain-mail', value: 16 }]);
    const studded = derive(
      wren({ item: 'armor-plus-3', of: 'studded-leather', equipped: true }),
      srd,
    );
    expect(studded.ac.sources).toEqual([
      { label: 'armor-plus-3', value: 15 },
      { label: 'dex', value: 3 },
    ]);
  });

  it('counts Dexterity when it picks the best body armour', () => {
    const dex = (value: number, ...items: InventoryEntry[]) => {
      const c = wren(...items);
      c.bonuses = [{ to: 'dex', value, why: '' }];
      return derive(c, srd).ac;
    };
    const chain = { item: 'chain-mail', equipped: true };
    // Dex 18 (+4): studded leather +2 is 12 + 2 + 4.
    const studded = dex(2, chain, { item: 'armor-plus-2', of: 'studded-leather', equipped: true });
    expect(studded.total).toBe(18);
    expect(studded.sources[0]).toEqual({ label: 'armor-plus-2', value: 14 });
    // Dex 20 (+5): leather +3 is 11 + 3 + 5.
    expect(dex(4, chain, { item: 'armor-plus-3', of: 'leather', equipped: true }).total).toBe(19);
    // Medium armour adds at most 2: half plate 15 + 2 beats chain mail 16.
    expect(dex(4, { item: 'half-plate', equipped: true }, chain).total).toBe(17);
  });

  it('counts a magic weapon or armour whose magic does not count as not counted', () => {
    const sheet = derive(wren({ item: 'flame-tongue', of: 'longsword', equipped: true }), srd);
    expect(sheet.attacks.map((a) => a.id)).toContain('longsword');
    expect(sheet.items[2]?.counted).toBe(false);
  });

  it("adds a magic armour's own AC bonus only while it is the armour counted", () => {
    const alone = derive(wren(worn('dwarven-plate', { of: 'plate' })), srd);
    expect(alone.ac.total).toBe(20);
    expect(alone.ac.sources).toContainEqual({ label: 'dwarven-plate', value: 2 });
    // Dwarven half plate is 15 + 2 (Dex) + 2 = 19; plate +2 is 20 and wins, without the +2.
    const beside = derive(
      wren(worn('dwarven-plate', { of: 'half-plate' }), {
        item: 'armor-plus-2',
        of: 'plate',
        equipped: true,
      }),
      srd,
    );
    expect(beside.ac.total).toBe(20);
    expect(beside.ac.sources).toEqual([{ label: 'armor-plus-2', value: 20 }]);
    const chosen = derive(
      wren(worn('dwarven-plate', { of: 'half-plate' }), { item: 'plate', equipped: true }),
      srd,
    );
    expect(chosen.ac.total).toBe(19);
  });

  it('counts one shield, the best', () => {
    const sheet = derive(
      wren({ item: 'shield', equipped: true }, { item: 'shield-plus-2', equipped: true }),
      srd,
    );
    expect(sheet.ac.total).toBe(18);
    expect(sheet.ac.sources).toContainEqual({ label: 'shield-plus-2', value: 4 });
    expect(sheet.items.map((i) => i.counted)).toEqual([true, true, false, true]);
  });

  it('adds Bracers of Defense only without armour and shield', () => {
    const bare = (...items: InventoryEntry[]) => {
      const c = wren(...items);
      c.inventory = c.inventory.filter((i) => i.item !== 'leather');
      return derive(c, srd).ac.total;
    };
    expect(bare()).toBe(13);
    expect(bare(worn('bracers-of-defense'))).toBe(15);
    expect(bare(worn('bracers-of-defense'), { item: 'shield', equipped: true })).toBe(15);
    expect(derive(wren(worn('bracers-of-defense')), srd).ac.total).toBe(14);
  });
});

describe('ability and spell items', () => {
  it('sets a lower score (Gauntlets of Ogre Power), never lowers one', () => {
    expect(derive(wren(worn('gauntlets-of-ogre-power')), srd).abilities.str.score).toBe(19);
    const strong = wren(worn('gauntlets-of-ogre-power'));
    strong.abilities.str = 20;
    expect(derive(strong, srd).abilities.str.score).toBe(20);
  });

  it('adds a spell bonus to every spellcasting class (Robe of the Archmagi)', () => {
    const plain = derive(sable([]), srd).spellcasting[0]!;
    const robed = derive(sable([worn('robe-of-the-archmagi')]), srd).spellcasting[0]!;
    expect([robed.dc, robed.attack]).toEqual([plain.dc + 2, plain.attack + 2]);
  });
});

describe('manual bonuses', () => {
  const withBonuses = (...bonuses: Omit<Bonus, 'why'>[]) => {
    const c = wren();
    c.bonuses = bonuses.map((b) => ({ ...b, why: '' }));
    return derive(c, srd);
  };
  const plain = derive(wren(), srd);

  it('knows its targets', () => {
    expect(BONUS_TARGETS).toEqual(
      expect.arrayContaining(['ac', 'attack', 'damage', 'saves', 'dex-save', 'dex', 'spell-dc']),
    );
  });

  it('raises a score (at most 30), and what follows it', () => {
    const sheet = withBonuses({ to: 'dex', value: 2 });
    expect(sheet.abilities.dex.score).toBe(18);
    expect(sheet.saves.dex.total).toBe(plain.saves.dex.total + 1);
    expect(sheet.skills.stealth?.total).toBe((plain.skills.stealth?.total ?? 0) + 1);
    expect(sheet.ac.total).toBe(plain.ac.total + 1);
    expect(withBonuses({ to: 'dex', value: 20 }).abilities.dex.score).toBe(30);
  });

  it('adds to attacks, damage, saves, a save and spellcasting', () => {
    const sheet = withBonuses(
      { to: 'attack', value: 1 },
      { to: 'damage', value: 2 },
      { to: 'saves', value: 1 },
      { to: 'wis-save', value: 1 },
      { to: 'spell-attack', value: 1 },
      { to: 'spell-dc', value: 2 },
    );
    expect(sheet.attacks[0]?.toHit.total).toBe(plain.attacks[0]!.toHit.total + 1);
    expect(sheet.attacks[0]?.damage).toBe('1d4+5');
    expect(sheet.saves.str.total).toBe(plain.saves.str.total + 1);
    expect(sheet.saves.wis.total).toBe(plain.saves.wis.total + 2);
    expect(sheet.spellcasting[0]).toMatchObject({
      attack: plain.spellcasting[0]!.attack + 1,
      dc: plain.spellcasting[0]!.dc + 2,
    });
    expect(sheet.missing).toEqual([]);
  });

  it('reports an unknown target', () => {
    const sheet = withBonuses({ to: 'armour', value: 1 });
    expect(sheet.missing).toEqual(['bonus armour']);
    expect(sheet.ac.total).toBe(plain.ac.total);
  });

  it("counts an own item's bonuses while it is equipped", () => {
    const own = (equipped: boolean) =>
      derive(
        wren({ name: 'Lucky charm', equipped, bonuses: [{ to: 'ac', value: 1, why: '' }] }),
        srd,
      );
    expect(own(true).ac.total).toBe(plain.ac.total + 1);
    expect(own(false).ac.total).toBe(plain.ac.total);
    expect(own(true).items[2]).toMatchObject({ counted: true, def: null });
  });
});

describe('the inventory on the sheet', () => {
  it('lists every entry with what counts', () => {
    const sheet = derive(
      wren({ item: 'rope', quantity: 2 }, { item: 'ammunition-plus-1', of: 'arrows' }),
      srd,
    );
    expect(sheet.items.map((i) => [i.index, i.name.en, i.quantity, i.counted, i.partial])).toEqual([
      [0, 'Leather Armor', 1, true, false],
      [1, 'Dagger', 1, true, false],
      [2, srd.item('rope')?.name.en, 2, false, false],
      [3, 'Arrows +1', 1, false, true],
    ]);
    expect(sheet.items[0]?.def).toBe(srd.armor('leather'));
    expect(sheet.unknown).toEqual([]);
  });

  it('reports an id the rules do not know', () => {
    expect(derive(wren({ item: 'no-such-thing' }), srd).unknown).toEqual(['no-such-thing']);
  });
});

describe('weight and coins', () => {
  it('adds the weights and the coins against Strength × 15', () => {
    const c = corin([
      { item: 'chain-mail', equipped: true },
      { item: 'longsword', equipped: true },
    ]);
    expect(carried(c, srd, { gp: 50 }, 16)).toEqual({ weight: 59, capacity: 240 });
    expect(carried(corin([{ item: 'arrows', quantity: 20 }]), srd, {}, 10).weight).toBe(1);
  });

  it('knows the coins from copper to platinum', () => {
    expect(COINS).toEqual(['cp', 'sp', 'ep', 'gp', 'pp']);
  });

  it('values coins in gold', () => {
    expect(coinValue({ gp: 1, sp: 5, cp: 50, pp: 1 })).toBe(12);
    expect(coinValue({ ep: 3 })).toBe(1.5);
  });
});

describe('the catalogue', () => {
  const list = catalogue(srd);
  const ids = (found: typeof list) => found.map((e) => e.id);

  it('lists every armour, weapon, tool and item once, sorted by English name', () => {
    const all = [...srd.data.armor, ...srd.data.weapons, ...srd.data.tools, ...srd.data.items];
    expect(list).toHaveLength(new Set(all.map((d) => d.id)).size);
    expect(new Set(ids(list)).size).toBe(list.length);
    const names = list.map((e) => e.name.en);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    const kind = (id: string) => list.find((e) => e.id === id)?.kind;
    expect([kind('longsword'), kind('chain-mail'), kind('thieves-tools'), kind('rope')]).toEqual([
      'weapon',
      'armor',
      'tool',
      'gear',
    ]);
    expect(kind('ring-of-protection')).toBe('magic');
    expect(list.find((e) => e.id === 'rope')?.def).toBe(srd.item('rope'));
  });

  it('knows what a magic item may be made of', () => {
    const bases = (id: string) => list.find((e) => e.id === id)?.bases?.map((b) => b.id);
    expect(bases('weapon-plus-1')).toEqual(srd.data.weapons.map((w) => w.id));
    expect(bases('armor-plus-1')).toEqual(
      srd.data.armor.filter((a) => a.category !== 'shield').map((a) => a.id),
    );
    expect(bases('staff-of-power')).toEqual(['quarterstaff']);
    expect(bases('ring-of-protection')).toBeUndefined();
  });

  it('finds every word of the query in the English or German name, case and accents folded', () => {
    expect(ids(searchCatalogue(list, 'ring prot', 'all', 'en'))).toContain('ring-of-protection');
    expect(ids(searchCatalogue(list, 'schutz', 'all', 'de'))).toContain('ring-of-protection');
    expect(ids(searchCatalogue(list, 'RUSTUNG gepolst', 'armor', 'de'))).toEqual(['padded']);
    expect(ids(searchCatalogue(list, 'explorers', 'all', 'en'))).toEqual(['explorers-pack']);
    expect(ids(searchCatalogue(list, 'long', 'magic', 'en'))).not.toContain('longsword');
    expect(ids(searchCatalogue(list, 'long', 'weapon', 'en'))).toContain('longsword');
    expect(searchCatalogue(list, '', 'tool', 'en')).toHaveLength(srd.data.tools.length);
  });

  it("finds a magic item by its base's name (Longsword +1)", () => {
    const found = ids(searchCatalogue(list, 'longsword +1', 'all', 'en'));
    expect(found).toContain('weapon-plus-1');
    expect(found).not.toContain('armor-plus-1');
    expect(ids(searchCatalogue(list, 'flammenzunge langschwert', 'all', 'de'))).toEqual([
      'flame-tongue',
    ]);
    expect(ids(searchCatalogue(list, 'langschwert', 'all', 'de'))[0]).toBe('longsword');
  });

  it('names the base a query asks for, and none when the query names only the item', () => {
    const entry = (id: string) => list.find((e) => e.id === id)!;
    expect(matchingBase(entry('weapon-plus-1'), 'longsword +1')).toBe('longsword');
    expect(matchingBase(entry('weapon-plus-1'), 'LANGSCHWERT')).toBe('longsword');
    expect(matchingBase(entry('flame-tongue'), 'flame tongue scimitar')).toBe('scimitar');
    expect(matchingBase(entry('weapon-plus-1'), 'weapon +1')).toBeUndefined();
    expect(matchingBase(entry('weapon-plus-1'), '')).toBeUndefined();
    expect(matchingBase(entry('armor-plus-1'), 'longsword')).toBeUndefined();
    expect(matchingBase(entry('ring-of-protection'), 'ring')).toBeUndefined();
  });

  it('sorts by the German name in German', () => {
    const names = searchCatalogue(list, '', 'armor', 'de').map((e) => e.name.de ?? e.name.en);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'de')));
  });
});

describe('a staff focus that is also a Quarterstaff', () => {
  const staffs = ['druidic-focus-wooden-staff', 'arcane-focus-staff'];

  it('marks the two staff focuses as the quarterstaff', () => {
    for (const id of staffs) expect(srd.item(id)?.weapon, id).toBe('quarterstaff');
    const marked = srd52()
      .items.filter((i) => i.weapon !== undefined)
      .map((i) => i.id);
    expect(marked.sort()).toEqual([...staffs].sort());
  });

  it('attacks as a Quarterstaff while equipped, and not otherwise', () => {
    const quarterstaff = derive(wren({ item: 'quarterstaff', equipped: true }), srd).attacks;
    for (const id of staffs) {
      const equipped = derive(wren({ item: id, equipped: true }), srd).attacks;
      const attack = equipped.find((a) => a.id === 'quarterstaff');
      expect(attack, id).toEqual(quarterstaff.find((a) => a.id === 'quarterstaff'));
      expect(attack?.name.en).toBe('Quarterstaff');
      expect(attack?.mastery).toBe('topple');
      const carriedOnly = derive(wren({ item: id }), srd).attacks;
      expect(
        carriedOnly.some((a) => a.id === 'quarterstaff'),
        id,
      ).toBe(false);
    }
  });

  it('weighs once, as the focus', () => {
    const one = carried(
      { inventory: [{ item: 'arcane-focus-staff', equipped: true }] },
      srd,
      {},
      10,
    );
    expect(one.weight).toBe(4);
  });
});

describe('what can be equipped', () => {
  it('is armour, a weapon, an item that is also a weapon, a magic item or an own item', () => {
    const yes = [
      'chain-mail',
      'shield',
      'longsword',
      'arcane-focus-staff',
      'druidic-focus-wooden-staff',
      'ring-of-protection',
    ];
    for (const item of yes) expect(equippable({ item }, srd), item).toBe(true);
    expect(equippable({ name: 'Lucky coin' }, srd)).toBe(true);
    for (const item of ['rope', 'arcane-focus-orb', 'thieves-tools', 'no-such-thing']) {
      expect(equippable({ item }, srd), item).toBe(false);
    }
  });
});

describe('an own item marked attuned', () => {
  const rings = ['ring-of-evasion', 'ring-of-free-action', 'ring-of-warmth'].map((id) => worn(id));
  const charm = (attuned: boolean): InventoryEntry => ({
    name: 'Homebrew charm',
    equipped: true,
    ...(attuned ? { attuned: true } : {}),
    bonuses: [{ to: 'ac', value: 1, why: '' }],
  });

  it('adds its bonuses within the attunement limit, and nothing over it', () => {
    const plain = derive(wren(...rings), srd).ac.total;
    expect(derive(wren(charm(true)), srd).ac.total).toBe(derive(wren(), srd).ac.total + 1);
    const over = derive(wren(...rings, charm(true)), srd);
    expect(over.missing).toEqual(['attunement']);
    expect(over.ac.total).toBe(plain);
    expect(over.items[5]?.counted).toBe(false);
  });

  it('adds its bonuses while equipped when it is not attuned, whatever the limit', () => {
    const sheet = derive(wren(...rings, charm(false)), srd);
    expect(sheet.ac.total).toBe(derive(wren(...rings), srd).ac.total + 1);
    expect(sheet.items[5]?.counted).toBe(true);
  });
});

describe('hand-written fields an item from the rules does not use', () => {
  it('reports a name, bonuses and `of` on a non-magic id, and counts none of them', () => {
    const sheet = derive(
      wren(
        { item: 'dagger', name: "Grandpa's dagger", bonuses: [{ to: 'ac', value: 1, why: '' }] },
        { item: 'longsword', of: 'dagger' },
        { item: 'rope', of: 'dagger' },
      ),
      srd,
    );
    expect(sheet.missing).toEqual([
      'item dagger: extra name',
      'item dagger: extra bonuses',
      'item longsword: extra of',
      'item rope: extra of',
    ]);
    expect(sheet.ac.total).toBe(derive(wren(), srd).ac.total);
    expect(sheet.items[2]?.name.en).toBe('Dagger');
  });

  it('still reports a magic item without its base as `of`', () => {
    expect(derive(wren({ item: 'weapon-plus-1' }), srd).missing).toEqual([
      'item weapon-plus-1: of',
    ]);
  });
});

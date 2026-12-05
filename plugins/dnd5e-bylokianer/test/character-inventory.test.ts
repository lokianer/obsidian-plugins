import { loadRules, srd52 } from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import {
  addBonus,
  addEntry,
  applyInventory,
  type Belongings,
  entryKey,
  inventoryChange,
  readInventory,
  removeBonus,
  removeEntry,
  setAttuned,
  setEquipped,
  stepCoins,
  stepQuantity,
} from '../src/character/inventory-note';
import { readCharacter } from '../src/character/note';
import { loadExampleVault } from './fixture';

function party(name: string): Record<string, unknown> {
  const fm = loadExampleVault().find((n) => n.path.endsWith(`Party/${name}.md`))?.frontmatter;
  if (fm === undefined) throw new Error(`no ${name} in the example vault`);
  return structuredClone(fm);
}

/** The hand-edited note of Review Focus 2. */
const handEdited = (): Record<string, unknown> => ({
  inventory: ['rope', { item: 'dagger', quantity: '3', equipped: 'yes' }, 5],
  coins: { gp: -5, gold: 3 },
  bonuses: [{ to: 'ac' }],
});

const ref = (index: number, key: string) => ({ index, key });
const rules = loadRules([srd52()]);

describe('readInventory', () => {
  it("reads Corin's example note: four entries, coins", () => {
    const { state, problems } = readInventory(party('Corin Vale'));
    expect(state.items).toEqual([
      { item: 'chain-mail', equipped: true },
      { item: 'weapon-plus-1', of: 'longsword', equipped: true },
      { item: 'ring-of-protection', equipped: true, attuned: true },
      { item: 'rope' },
    ]);
    expect(state.coins).toEqual({ gp: 37, sp: 8 });
    expect(state.bonuses).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('reads an empty note as empty belongings', () => {
    expect(readInventory({})).toEqual({
      state: { items: [], coins: {}, bonuses: [] },
      problems: [],
    });
    expect(readInventory(undefined).problems).toEqual([]);
  });

  it('reads a hand-edited inventory leniently and reports what it cannot read', () => {
    const { state, problems } = readInventory(handEdited());
    // `equipped: yes` reads as true: a player who wrote yes means it (final review ruling).
    expect(state.items).toEqual([
      { item: 'rope' },
      { item: 'dagger', quantity: 3, equipped: true },
    ]);
    expect(state.coins).toEqual({});
    expect(state.bonuses).toEqual([]);
    expect(problems).toEqual(['inventory 3', 'coins.gp', 'coins.gold', 'bonuses 1']);
  });

  it('reads own items, numeric strings and bonuses', () => {
    const { state, problems } = readInventory({
      inventory: [
        {
          name: 'Lucky coin',
          text: 'A gift.',
          equipped: true,
          bonuses: [{ to: 'saves', value: '1' }],
        },
        { item: 'weapon-plus-1', of: 'longsword', attuned: true, quantity: 1 },
      ],
      coins: { gp: '12', sp: 0 },
      bonuses: [{ to: 'ac', value: 1, why: 'Blessing' }],
    });
    expect(state.items).toEqual([
      {
        name: 'Lucky coin',
        text: 'A gift.',
        equipped: true,
        bonuses: [{ to: 'saves', value: 1, why: '' }],
      },
      { item: 'weapon-plus-1', of: 'longsword', attuned: true },
    ]);
    expect(state.coins).toEqual({ gp: 12 });
    expect(state.bonuses).toEqual([{ to: 'ac', value: 1, why: 'Blessing' }]);
    expect(problems).toEqual([]);
  });

  it('reads yes and true as true, keeps them until the entry changes, reports other words', () => {
    const fm = {
      inventory: [
        { item: 'dagger', equipped: 'yes' },
        { item: 'ring-of-protection', equipped: 'True', attuned: 'true' },
        { item: 'shield', equipped: 'no' },
        { item: 'club', equipped: 'maybe' },
      ],
    };
    const { state, problems } = readInventory(fm);
    expect(state.items).toEqual([
      { item: 'dagger', equipped: true },
      { item: 'ring-of-protection', equipped: true, attuned: true },
      { item: 'shield' },
      { item: 'club' },
    ]);
    expect(problems).toEqual(['inventory 4']);
    expect(inventoryChange(fm, stepQuantity(ref(1, 'ring-of-protection'), 1))).toBe(true);
    expect(fm.inventory.slice(0, 2)).toEqual([
      { item: 'dagger', equipped: 'yes' },
      { item: 'ring-of-protection', equipped: true, attuned: true, quantity: 2 },
    ]);
    expect(fm.inventory[3]).toEqual({ item: 'club', equipped: 'maybe' });
  });

  it('reports a quantity it cannot read and keeps it while another field changes', () => {
    const fm = { inventory: [{ item: 'arrow', quantity: 'many' }] };
    const { state, problems } = readInventory(fm);
    expect(state.items).toEqual([{ item: 'arrow' }]);
    expect(problems).toEqual(['inventory 1']);
    expect(inventoryChange(fm, setEquipped(ref(0, 'arrow'), true))).toBe(true);
    expect(fm.inventory).toEqual([{ item: 'arrow', quantity: 'many', equipped: true }]);
  });

  it('reads an explicit default as readable', () => {
    const fm = { inventory: [{ item: 'torch', quantity: 1, text: '', bonuses: [] }] };
    expect(readInventory(fm)).toEqual({
      state: { items: [{ item: 'torch' }], coins: {}, bonuses: [] },
      problems: [],
    });
  });

  it('reports an inventory, coins or bonuses of the wrong shape', () => {
    expect(readInventory({ inventory: 'rope', coins: 120, bonuses: 'ac' }).problems).toEqual([
      'inventory',
      'coins',
      'bonuses',
    ]);
  });

  it('gives readCharacter the same inventory and bonuses', () => {
    const fm = {
      ...party('Corin Vale'),
      ...handEdited(),
      bonuses: [{ to: 'ac', value: 1, why: 'Blessing' }, 'x'],
    };
    const { state } = readInventory(fm);
    const character = readCharacter(fm);
    expect(character?.inventory).toEqual(state.items);
    expect(character?.bonuses).toEqual(state.bonuses);
  });
});

describe('writing a hand-edited inventory (Review Focus 2)', () => {
  it('writes one entry and keeps everything it could not read as written', () => {
    const fm = handEdited();
    expect(inventoryChange(fm, stepQuantity(ref(0, 'rope'), 1))).toBe(true);
    expect(fm).toEqual({
      inventory: [
        { item: 'rope', quantity: 2 },
        { item: 'dagger', quantity: '3', equipped: 'yes' },
        5,
      ],
      coins: { gp: -5, gold: 3 },
      bonuses: [{ to: 'ac' }],
    });
  });

  it('refuses every change when inventory is not a list', () => {
    const fm = { inventory: 'rope' };
    expect(readInventory(fm).problems).toEqual(['inventory']);
    const changes = [
      addEntry({ item: 'rope' }),
      stepCoins({ gp: 5 }),
      addBonus({ to: 'ac', value: 1, why: '' }),
    ];
    for (const change of changes) {
      expect(inventoryChange(fm, change)).toBe(false);
      expect(fm).toEqual({ inventory: 'rope' });
    }
  });

  it('keeps unreadable coins and bonuses of the wrong shape unless they change', () => {
    const fm: Record<string, unknown> = { inventory: ['rope'], coins: 120, bonuses: 'ac' };
    expect(inventoryChange(fm, stepQuantity(ref(0, 'rope'), 1))).toBe(true);
    expect(fm).toEqual({ inventory: [{ item: 'rope', quantity: 2 }], coins: 120, bonuses: 'ac' });
    expect(inventoryChange(fm, stepCoins({ gp: 5 }))).toBe(false);
    expect(inventoryChange(fm, addBonus({ to: 'ac', value: 1, why: '' }))).toBe(false);
    expect(fm.coins).toBe(120);
    expect(fm.bonuses).toBe('ac');
  });

  it('keeps extra keys of an entry it changes', () => {
    const fm = { inventory: [{ item: 'dagger', note: 'heirloom' }] };
    expect(inventoryChange(fm, setEquipped(ref(0, 'dagger'), true))).toBe(true);
    expect(fm.inventory).toEqual([{ item: 'dagger', note: 'heirloom', equipped: true }]);
  });

  it('takes defaults out of an entry it changes', () => {
    const fm = { inventory: [{ item: 'dagger', quantity: 2, equipped: true }] };
    inventoryChange(fm, stepQuantity(ref(0, 'dagger'), -1));
    inventoryChange(fm, setEquipped(ref(0, 'dagger'), false));
    expect(fm.inventory).toEqual([{ item: 'dagger' }]);
  });

  it('keeps an unreadable entry after the readable ones when the list changes', () => {
    const fm = { inventory: [5, 'rope'] };
    expect(inventoryChange(fm, addEntry({ item: 'torch' }))).toBe(true);
    expect(fm.inventory).toEqual(['rope', { item: 'torch' }, 5]);
  });

  it('removes an empty inventory and empty bonuses from the note', () => {
    const fm: Record<string, unknown> = {
      inventory: ['rope'],
      bonuses: [{ to: 'ac', value: 1, why: 'Blessing' }],
    };
    inventoryChange(fm, removeEntry(ref(0, 'rope')));
    inventoryChange(fm, removeBonus({ index: 0, bonus: { to: 'ac', value: 1, why: 'Blessing' } }));
    expect(fm).toEqual({});
  });
});

describe('two writers on one inventory (Review Focus 1)', () => {
  it('adds two quick steps up', () => {
    const fm = { inventory: ['rope'] };
    const step = stepQuantity(ref(0, 'rope'), 1);
    expect(inventoryChange(fm, step)).toBe(true);
    expect(inventoryChange(fm, step)).toBe(true);
    expect(fm.inventory).toEqual([{ item: 'rope', quantity: 3 }]);
  });

  it('keeps a boolean set to the clicked value', () => {
    const fm = { inventory: ['dagger'] };
    const equip = setEquipped(ref(0, 'dagger'), true);
    expect(inventoryChange(fm, equip)).toBe(true);
    expect(inventoryChange(fm, equip)).toBe(false);
    expect(fm.inventory).toEqual([{ item: 'dagger', equipped: true }]);
  });

  it('checks the attunement limit again on every write', () => {
    const fm = {
      inventory: [
        { item: 'ring-of-protection', equipped: true, attuned: true },
        { item: 'cloak-of-protection', equipped: true, attuned: true },
        { item: 'wand-of-the-war-mage-plus-1', equipped: true },
        { item: 'amulet-of-health', equipped: true },
      ],
    };
    const first = setAttuned(ref(2, 'wand-of-the-war-mage-plus-1'), true, 3, rules);
    const second = setAttuned(ref(3, 'amulet-of-health'), true, 3, rules);
    expect(inventoryChange(fm, first)).toBe(true);
    const b = readInventory(fm).state;
    expect(second(b)).toBe(b);
    expect(inventoryChange(fm, second)).toBe(false);
    expect(readInventory(fm).state.items.filter((e) => e.attuned === true)).toHaveLength(3);
  });

  it('removes a bonus once, however often the click comes', () => {
    const fm = {
      bonuses: [
        { to: 'ac', value: 1, why: 'Blessing' },
        { to: 'ac', value: 1, why: 'Shrine' },
        { to: 'speed', value: 10 },
      ],
    };
    const remove = removeBonus({ index: 0, bonus: { to: 'ac', value: 1, why: 'Blessing' } });
    expect(inventoryChange(fm, remove)).toBe(true);
    expect(inventoryChange(fm, remove)).toBe(false);
    expect(fm.bonuses).toEqual([
      { to: 'ac', value: 1, why: 'Shrine' },
      { to: 'speed', value: 10 },
    ]);
  });

  it('counts only items that need attunement toward the limit', () => {
    const b: Belongings = {
      items: [
        { item: 'ring-of-protection', attuned: true },
        { item: 'cloak-of-protection', attuned: true },
        { item: 'weapon-plus-1', of: 'dagger', attuned: true },
        { name: 'Lucky coin', attuned: true },
        { item: 'amulet-of-health' },
      ],
      coins: {},
      bonuses: [],
    };
    // Ring, cloak and the own coin: three; the +1 weapon needs no attunement.
    expect(setAttuned(ref(4, 'amulet-of-health'), true, 3, rules)(b)).toBe(b);
    const lighter = { ...b, items: b.items.filter((e) => e.name === undefined) };
    expect(setAttuned(ref(3, 'amulet-of-health'), true, 3, rules)(lighter).items[3]?.attuned).toBe(
      true,
    );
  });

  it('refuses to attune a second copy of an item', () => {
    const b: Belongings = {
      items: [{ item: 'ring-of-protection', attuned: true }, { item: 'ring-of-protection' }],
      coins: {},
      bonuses: [],
    };
    expect(setAttuned(ref(1, 'ring-of-protection'), true, 3, rules)(b)).toBe(b);
    expect(setAttuned(ref(0, 'ring-of-protection'), false, 3, rules)(b).items[0]).toEqual({
      item: 'ring-of-protection',
    });
  });

  it('writes nothing for a change that changes nothing', () => {
    const fm = handEdited();
    const before = structuredClone(fm);
    expect(inventoryChange(fm, (b) => b)).toBe(false);
    expect(fm).toEqual(before);
    const corin = party('Corin Vale');
    const was = structuredClone(corin);
    expect(applyInventory(corin, readInventory(corin).state)).toBe(false);
    expect(corin).toEqual(was);
    const rope = { inventory: ['rope'] };
    const defaults = { items: [{ item: 'rope', quantity: 1, equipped: false }], coins: { gp: 0 } };
    expect(applyInventory(rope, { ...defaults, bonuses: [] })).toBe(false);
    expect(rope).toEqual({ inventory: ['rope'] });
  });
});

describe('references and operations', () => {
  it('finds an entry by its key when its index moved', () => {
    const fm = { inventory: ['torch', 'rope'] };
    const rope = ref(0, 'rope');
    expect(inventoryChange(fm, stepQuantity(rope, 1))).toBe(true);
    expect(fm.inventory).toEqual(['torch', { item: 'rope', quantity: 2 }]);
  });

  it('changes nothing for a key that is gone', () => {
    const b = readInventory({ inventory: ['torch'] }).state;
    const gone = ref(0, 'rope');
    for (const change of [
      stepQuantity(gone, 1),
      setEquipped(gone, true),
      setAttuned(gone, true, 3, rules),
      removeEntry(gone),
    ]) {
      expect(change(b)).toBe(b);
    }
  });

  it('keys an own item by its name', () => {
    expect(entryKey({ item: 'rope' })).toBe('rope');
    expect(entryKey({ name: 'Lucky coin' })).toBe('own:Lucky coin');
  });

  it('keeps the quantity at least 1', () => {
    const b = readInventory({ inventory: ['rope'] }).state;
    expect(stepQuantity(ref(0, 'rope'), -1)(b)).toBe(b);
  });

  it('stacks a plain item onto a plain entry', () => {
    const fm = {};
    inventoryChange(fm, addEntry({ item: 'potion-of-healing' }));
    inventoryChange(fm, addEntry({ item: 'potion-of-healing' }));
    expect(readInventory(fm).state.items).toEqual([{ item: 'potion-of-healing', quantity: 2 }]);
  });

  it('does not stack onto an equipped entry', () => {
    const b = readInventory({ inventory: [{ item: 'dagger', equipped: true }] }).state;
    expect(addEntry({ item: 'dagger' })(b).items).toEqual([
      { item: 'dagger', equipped: true },
      { item: 'dagger' },
    ]);
  });

  it('does not stack an item of another base or an own item with text', () => {
    const b = readInventory({
      inventory: [
        { item: 'weapon-plus-1', of: 'longsword' },
        { name: 'Gem', text: 'Red.' },
      ],
    }).state;
    expect(addEntry({ item: 'weapon-plus-1', of: 'dagger' })(b).items).toHaveLength(3);
    expect(addEntry({ name: 'Gem' })(b).items).toHaveLength(3);
  });

  it('steps coins, refusing to go below 0', () => {
    const fm: Record<string, unknown> = { coins: { gp: 10 } };
    const b = readInventory(fm).state;
    expect(stepCoins({ gp: -20 })(b)).toBe(b);
    expect(inventoryChange(fm, stepCoins({ gp: -20 }))).toBe(false);
    expect(inventoryChange(fm, stepCoins({ gp: -2, sp: 5 }))).toBe(true);
    expect(fm.coins).toEqual({ gp: 8, sp: 5 });
  });

  it('takes coins out of the note when they all reach 0', () => {
    const fm: Record<string, unknown> = { coins: { sp: 0, gp: 3 } };
    expect(inventoryChange(fm, stepCoins({ gp: -3 }))).toBe(true);
    expect(fm).toEqual({});
  });

  it('adds and removes bonuses', () => {
    const fm: Record<string, unknown> = { bonuses: [5] };
    inventoryChange(fm, addBonus({ to: 'ac', value: 1, why: 'Blessing' }));
    inventoryChange(fm, addBonus({ to: 'speed', value: 10, why: '' }));
    expect(fm.bonuses).toEqual([
      { to: 'ac', value: 1, why: 'Blessing' },
      { to: 'speed', value: 10 },
      5,
    ]);
    const blessing = { index: 0, bonus: { to: 'ac', value: 1, why: 'Blessing' } };
    inventoryChange(fm, removeBonus(blessing));
    expect(fm.bonuses).toEqual([{ to: 'speed', value: 10 }, 5]);
    const b = readInventory(fm).state;
    expect(
      removeBonus({ index: 4, bonus: { to: 'speed', value: 10, why: '' } })(b).bonuses,
    ).toEqual([]);
    expect(removeBonus(blessing)(b)).toBe(b);
  });
});

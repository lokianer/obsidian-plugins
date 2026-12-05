import { derive, levelOptions, loadRules, SRD_52 } from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import {
  type CharacterDraft,
  characterNoteText,
  draftProblems,
  emptyDraft,
  heldElsewhere,
  pickOptions,
  rollAbilities,
  startingEquipment,
  toCharacter,
} from '../src/character/draft';
import { readInventory } from '../src/character/inventory-note';
import { computedKeys, differs, readCharacter } from '../src/character/note';

const rules = loadRules([SRD_52]);

/** Fills every open slot of the draft, one after the other, with its first allowed options (ability points spread). */
function fill(draft: CharacterDraft): CharacterDraft {
  for (let round = 0; round < 40; round++) {
    let filled = false;
    const c = toCharacter(draft, rules);
    const slots = [...levelOptions(c, rules, null), ...levelOptions(c, rules, 1)];
    for (const slot of slots) {
      if (slot.chosen.length >= slot.wanted) continue;
      if (slot.choice.gives === 'ability') {
        const each = slot.each ?? slot.wanted;
        const ids = slot.options.map((o) => o.id);
        const out: string[] = [];
        for (let i = 0; i < slot.wanted; i++) {
          out.push(
            ids.find((id) => out.filter((x) => x === id).length < each && !out.includes(id)) ??
              ids[i % ids.length]!,
          );
        }
        draft.choices[slot.key] = out;
        filled = true;
      } else if (slot.options.length > 0) {
        draft.choices[slot.key] = slot.options.slice(0, slot.wanted).map((o) => o.id);
        filled = true;
      }
      // One slot at a time: what it took is no longer offered to the next.
      if (filled) break;
    }
    if (!filled) break;
  }
  // The starting equipment, where none is chosen: the gold only (the last option).
  const gold = (options: readonly unknown[] = []) =>
    options.length === 0 ? null : options.length - 1;
  draft.equipment.class ??= gold(rules.class(draft.class)?.equipment);
  draft.equipment.background ??= gold(rules.background(draft.background)?.equipment);
  return draft;
}

function humanFighter(): CharacterDraft {
  const d = emptyDraft();
  d.name = 'Brin Holt';
  d.player = 'Ana';
  d.species = 'human';
  d.background = 'soldier';
  d.class = 'fighter';
  d.method = 'standard';
  d.abilities = { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 12 };
  // Fighter A (chain mail, greatsword, flail, 8 javelins, pack, 4 GP), soldier B (50 GP).
  d.equipment = { class: 0, background: 1, picks: {} };
  return fill(d);
}

describe('toCharacter', () => {
  it('builds a human fighter with no missing ids', () => {
    const d = humanFighter();
    expect(draftProblems(d, rules)).toEqual([]);
    const c = toCharacter(d, rules);
    expect(c.rules).toBe('2024');
    expect(c.levels).toHaveLength(1);
    expect(c.levels[0]).toMatchObject({ class: 'fighter', hp: 'max' });
    expect(c.inventory.filter((i) => i.equipped === true).map((i) => i.item)).toEqual([
      'chain-mail',
      'greatsword',
      'flail',
      'javelin',
    ]);
    expect(derive(c, rules).missing).toEqual([]);
  });

  it('drops the keys of a species no longer chosen', () => {
    const d = emptyDraft();
    d.species = 'elf';
    d.background = 'soldier';
    d.class = 'fighter';
    fill(d);
    const elfKeys = Object.keys(d.choices).filter((k) => k.startsWith('elf-'));
    expect(elfKeys.length).toBeGreaterThan(0);
    d.species = 'human';
    const c = toCharacter(d, rules);
    const all = [...Object.keys(c.choices), ...Object.keys(c.levels[0]!.choices)];
    expect(all.some((k) => k.startsWith('elf-'))).toBe(false);
  });
});

describe('toCharacter, the class changed', () => {
  it('drops the fighter-* keys once the class is a wizard', () => {
    const d = humanFighter();
    const before = toCharacter(d, rules);
    expect(Object.keys(before.levels[0]!.choices).some((k) => k.startsWith('fighter-'))).toBe(true);
    d.class = 'wizard';
    const c = toCharacter(d, rules);
    const all = [...Object.keys(c.choices), ...Object.keys(c.levels[0]!.choices)];
    expect(all.some((k) => k.startsWith('fighter-'))).toBe(false);
  });
});

describe('draftProblems, a value kept across a background change', () => {
  function humanSage(): CharacterDraft {
    const d = emptyDraft();
    d.name = 'Brin Holt';
    d.species = 'human';
    d.background = 'sage';
    d.class = 'fighter';
    fill(d);
    d.choices['human-versatile/feat'] = ['savage-attacker'];
    d.choices['human-skillful/skill'] = ['athletics'];
    d.choices['fighter-core/skills'] = ['acrobatics', 'perception'];
    return d;
  }

  it('is sound while nothing else grants the values', () => {
    expect(draftProblems(humanSage(), rules)).toEqual([]);
  });

  it('reports the slots whose kept value the new background grants as well', () => {
    const d = humanSage();
    d.background = 'soldier';
    const problems = draftProblems(d, rules);
    expect(problems).toContain('choice:human-versatile/feat');
    expect(problems).toContain('choice:human-skillful/skill');
    expect(heldElsewhere(d, rules, 'human-skillful/skill')).toEqual(['athletics']);
  });
});

describe('draftProblems, a prepared spell outside the spellbook', () => {
  it('reports a prepared pick whose book spell was taken out', () => {
    const d = emptyDraft();
    d.name = 'Brin Holt';
    d.species = 'human';
    d.background = 'sage';
    d.class = 'wizard';
    fill(d);
    const prepared = 'wizard-spellcasting/spells';
    const book = ['sleep', 'shield', 'identify', 'bless', 'fog-cloud', 'detect-magic'];
    d.choices['wizard-spellcasting/spellbook'] = book;
    d.choices[prepared] = book.slice(0, 4);
    expect(draftProblems(d, rules)).not.toContain(`choice:${prepared}`);
    d.choices['wizard-spellcasting/spellbook'] = book.slice(1);
    expect(draftProblems(d, rules)).toContain(`choice:${prepared}`);
  });
});

describe('draftProblems', () => {
  const abilitiesOf = (d: CharacterDraft) => draftProblems(d, rules).includes('abilities');
  it('checks the point buy', () => {
    const d = humanFighter();
    d.method = 'point-buy';
    d.abilities = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 };
    expect(abilitiesOf(d)).toBe(false);
    d.abilities = { str: 15, dex: 15, con: 15, int: 15, wis: 8, cha: 8 };
    expect(abilitiesOf(d)).toBe(true);
    d.abilities = { str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
    expect(abilitiesOf(d)).toBe(true);
  });

  it('checks the standard array, rolled and typed scores', () => {
    const d = humanFighter();
    d.abilities = { str: 15, dex: 15, con: 13, int: 12, wis: 10, cha: 8 };
    expect(abilitiesOf(d)).toBe(true);
    d.method = 'rolled';
    d.rolled = [15, 15, 13, 12, 10, 8];
    expect(abilitiesOf(d)).toBe(false);
    d.rolled = [16, 15, 13, 12, 10, 8];
    expect(abilitiesOf(d)).toBe(true);
    d.method = 'typed';
    d.abilities = { str: 18, dex: 3, con: 10, int: 10, wis: 10, cha: 10 };
    expect(abilitiesOf(d)).toBe(false);
    d.abilities.str = 19;
    expect(abilitiesOf(d)).toBe(true);
  });

  it('reports empty basics', () => {
    expect(draftProblems(emptyDraft(), rules)).toEqual(
      expect.arrayContaining(['name', 'species', 'background', 'class']),
    );
  });

  it('reports ability points over the limit per ability', () => {
    const d = humanFighter();
    d.choices['soldier-ability-scores/abilities'] = ['dex', 'dex', 'dex'];
    expect(draftProblems(d, rules)).toContain('choice:soldier-ability-scores/abilities');
  });

  it('lets a new rogue take Expertise in two of its own skills', () => {
    const d = emptyDraft();
    d.name = 'Brin Holt';
    d.species = 'human';
    d.background = 'sage';
    d.class = 'rogue';
    d.method = 'standard';
    d.abilities = { str: 8, dex: 15, con: 14, int: 12, wis: 13, cha: 10 };
    fill(d);
    d.choices['human-skillful/skill'] = ['survival'];
    d.choices['rogue-core/skills'] = ['stealth', 'deception', 'acrobatics', 'perception'];
    d.choices['rogue-expertise/expertise'] = ['stealth', 'deception'];
    expect(draftProblems(d, rules)).toEqual([]);
  });

  it('reports a short choice', () => {
    const d = humanFighter();
    d.choices['origin-languages/languages'] = [];
    expect(draftProblems(d, rules)).toContain('choice:origin-languages/languages');
  });
});

describe('rollAbilities', () => {
  it('drops the lowest of each four dice', () => {
    const seq = [
      ...[6, 5, 4, 1],
      ...[3, 3, 3, 3],
      ...[1, 1, 1, 1],
      ...[6, 6, 6, 6],
      ...[2, 4, 4, 6],
      ...[5, 1, 2, 3],
    ];
    let i = 0;
    expect(rollAbilities(() => seq[i++]!)).toEqual([15, 9, 3, 18, 14, 10]);
    expect(i).toBe(24);
  });
});

describe('characterNoteText', () => {
  it('reads back as the same character with matching computed keys', () => {
    const d = humanFighter();
    const text = characterNoteText(d, rules);
    const fm = parse(text.split('---')[1]!) as Record<string, unknown>;
    const c = toCharacter(d, rules);
    expect(fm.type).toBe('character');
    expect(fm.tags).toEqual(['pc']);
    expect(readCharacter(fm)).toEqual(c);
    const keys = computedKeys(c, rules);
    expect(keys).not.toBeNull();
    expect(differs(fm, keys!)).toBe(false);
    expect(text).toContain('# Brin Holt');
    expect(text).toMatch(/abilities: \{ str: 15,/);
  });
});

describe('starting equipment', () => {
  const equipment = (d: CharacterDraft) =>
    draftProblems(d, rules).filter((p) => p.startsWith('equipment'));
  function draft(cls: string, background: string): CharacterDraft {
    const d = emptyDraft();
    d.name = 'Brin Holt';
    d.species = 'human';
    d.class = cls;
    d.background = background;
    d.abilities = { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 12 };
    d.equipment = { class: 0, background: 0, picks: {} };
    return fill(d);
  }

  it('equips the weapons, unpacks the pack and adds both options’ gold', () => {
    const d = draft('barbarian', 'acolyte');
    d.equipment.picks['background/2'] = 'holy-symbol-amulet';
    expect(draftProblems(d, rules)).toEqual([]);
    const { items, gp } = startingEquipment(d, rules);
    expect(gp).toBe(15 + 8);
    expect(items).toEqual([
      { item: 'greataxe', equipped: true },
      { item: 'handaxe', quantity: 4, equipped: true },
      { item: 'backpack' },
      { item: 'bedroll' },
      { item: 'oil', quantity: 2 },
      { item: 'rations', quantity: 10 },
      { item: 'rope' },
      { item: 'tinderbox' },
      { item: 'torch', quantity: 10 },
      { item: 'waterskin' },
      { item: 'calligraphers-supplies' },
      { item: 'book' },
      { item: 'holy-symbol-amulet' },
      { item: 'parchment', quantity: 10 },
      { item: 'robe' },
    ]);
    expect(toCharacter(d, rules).inventory).toEqual(items);
    expect(derive(toCharacter(d, rules), rules).missing).toEqual([]);
  });

  it('writes the gold as coins and the items as the inventory, read back the same', () => {
    const d = draft('barbarian', 'acolyte');
    d.equipment.picks['background/2'] = 'holy-symbol-reliquary';
    const text = characterNoteText(d, rules);
    const fm = parse(text.split('---')[1]!) as Record<string, unknown>;
    expect(text).toContain('coins: { gp: 23 }');
    expect(text).toContain('  - { item: handaxe, quantity: 4, equipped: true }');
    expect(readInventory(fm)).toEqual({
      state: { items: startingEquipment(d, rules).items, coins: { gp: 23 }, bonuses: [] },
      problems: [],
    });
    expect(readCharacter(fm)).toEqual(toCharacter(d, rules));
  });

  it('gives only gold for B and B, and no coins key without gold', () => {
    const d = draft('barbarian', 'acolyte');
    d.equipment = { class: 1, background: 1, picks: {} };
    expect(startingEquipment(d, rules)).toEqual({ items: [], gp: 75 + 50 });
    const fm = parse(characterNoteText(d, rules).split('---')[1]!) as Record<string, unknown>;
    expect(fm.coins).toEqual({ gp: 125 });
    expect(fm.inventory).toBeUndefined();
  });

  it('stacks what both options hold, equipped with equipped', () => {
    const d = draft('rogue', 'criminal');
    const { items } = startingEquipment(d, rules);
    expect(items.filter((i) => i.item === 'dagger')).toEqual([
      { item: 'dagger', quantity: 4, equipped: true },
    ]);
    expect(items.filter((i) => i.item === 'thieves-tools')).toEqual([
      { item: 'thieves-tools', quantity: 2 },
    ]);
  });

  it('reports an option not chosen and an instrument not picked', () => {
    // The bard's spells are not filled here (no spell list in the rules data): only these codes.
    const d = draft('bard', 'sage');
    d.equipment = { class: null, background: null, picks: {} };
    expect(equipment(d)).toEqual(['equipment:class', 'equipment:background']);
    d.equipment.class = 0;
    d.equipment.background = 1;
    expect(equipment(d)).toEqual(['equipment:class/2']);
    expect(startingEquipment(d, rules).items.map((i) => i.item)).not.toContain(undefined);
    d.equipment.picks['class/2'] = 'flute';
    expect(equipment(d)).toEqual([]);
    expect(startingEquipment(d, rules).items).toContainEqual({ item: 'flute' });
  });

  it('ignores a pick the item does not offer, and an option the class does not have', () => {
    const d = draft('bard', 'sage');
    d.equipment.picks['class/2'] = 'dice-set';
    expect(equipment(d)).toContain('equipment:class/2');
    expect(startingEquipment(d, rules).items).not.toContainEqual({ item: 'dice-set' });
    d.equipment.class = 2;
    expect(equipment(d)).toContain('equipment:class');
  });

  it('equips the druid’s staff focus, which attacks as a Quarterstaff and weighs once', () => {
    const d = draft('druid', 'sage');
    d.equipment.background = 1;
    const { items } = startingEquipment(d, rules);
    expect(items).toContainEqual({ item: 'druidic-focus-wooden-staff', equipped: true });
    expect(items.some((i) => i.item === 'quarterstaff')).toBe(false);
    const sheet = derive(toCharacter(d, rules), rules);
    expect(sheet.attacks.map((a) => a.name.en)).toEqual(['Sickle', 'Quarterstaff']);
  });

  it('offers the tools of a category, both for the monk, and the forms of a holy symbol', () => {
    expect(pickOptions('musical-instrument', rules)).toHaveLength(10);
    expect(pickOptions(['artisans-tools', 'musical-instrument'], rules)).toHaveLength(17 + 10);
    expect(pickOptions('holy-symbol', rules)).toEqual([
      'holy-symbol-amulet',
      'holy-symbol-emblem',
      'holy-symbol-reliquary',
    ]);
  });
});

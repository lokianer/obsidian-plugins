import { derive, loadRules, restOptions, shortRest, srd52 } from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import { computedKeys, differs, readCharacter } from '../src/character/note';
import { readInventory } from '../src/character/inventory-note';
import { readPlay } from '../src/character/play-note';
import { loadExampleVault } from './fixture';

const rules = loadRules([srd52()]);

/** Wren Ashdown's frontmatter as Obsidian parses it (the example vault's note). */
function wren(): Record<string, unknown> {
  return {
    type: 'character',
    player: 'Ana',
    rules: '2024',
    species: 'halfling',
    background: 'criminal',
    abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 },
    choices: { 'criminal-ability-scores/abilities': ['dex', 'dex', 'con'] },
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
          'bard-subclass/subclass': 'bard/college-of-lore',
          'lore-bonus-proficiencies/skills': ['arcana', 'insight', 'perception'],
          'bard-spellcasting/spells': ['shatter'],
        },
      },
      {
        class: 'bard',
        hp: 'average',
        choices: {
          'bard-asi-4/feat': 'ability-score-improvement',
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
    inventory: [{ item: 'leather', equipped: true }, { item: 'dagger', equipped: true }, 'rope'],
  };
}

const keys = (fm: Record<string, unknown>) => {
  const character = readCharacter(fm);
  if (character === null) throw new Error('not a built character');
  const computed = computedKeys(character, rules);
  if (computed === null) throw new Error('nothing to write');
  return computed;
};

describe('the character note', () => {
  it('reads replacements as pairs and keeps a malformed one as an invalid pair', () => {
    const level = (replace: unknown) =>
      readCharacter({ levels: [{ class: 'warlock', hp: 'max', replace }] })!.levels[0]!;
    expect(level({ 'a/b': ['x', 'y'] }).replace).toEqual({ 'a/b': ['x', 'y'] });
    expect(level({ 'a/b': 'x' }).replace).toEqual({ 'a/b': ['', ''] });
    expect(level({ 'a/b': ['x', 3] }).replace).toEqual({ 'a/b': ['', ''] });
    expect(level({ 'a/b': ['x', 'y', 'z'] }).replace).toEqual({ 'a/b': ['', ''] });
    expect(level('nonsense').replace).toBeUndefined();
  });

  it('reports a malformed replacement in the sheet instead of dropping it', () => {
    const c = readCharacter({
      levels: [
        { class: 'warlock', hp: 'max' },
        { class: 'warlock', hp: 'average', replace: { 'warlock-pact-magic/cantrips': 'x' } },
      ],
    })!;
    expect(derive(c, rules).missing).toContain('level 2: replace warlock-pact-magic/cantrips');
  });

  it('computes the keys the other modules read', () => {
    expect(keys(wren())).toEqual({
      class: 'bard',
      subclass: 'college of lore',
      level: 6,
      ac: 14,
      hp: 39,
      initiative: 6,
      passive_perception: 14,
      race: 'halfling',
      saves: { dex: 6, cha: 6 },
      skills: {
        arcana: 3,
        deception: 9,
        insight: 4,
        perception: 4,
        performance: 6,
        persuasion: 9,
        sleight_of_hand: 6,
        stealth: 6,
      },
    });
  });

  it('leaves a hand-written note alone', () => {
    const orrin = { type: 'character', race: 'halfling', class: 'bard', level: 6, ac: 14 };
    expect(readCharacter(orrin)).toBeNull();
    expect(readCharacter(undefined)).toBeNull();
  });

  it('reads race for species, and skips what it cannot read', () => {
    const fm = wren();
    delete fm.species;
    fm.race = 'halfling';
    (fm.levels as unknown[]).splice(1, 0, 'bard', null);
    const character = readCharacter(fm);
    expect(character?.species).toBe('halfling');
    expect(character?.levels).toHaveLength(6);
    expect(character?.inventory).toEqual([
      { item: 'leather', equipped: true },
      { item: 'dagger', equipped: true },
      { item: 'rope' },
    ]);
  });

  it('does not write again once the keys are there', () => {
    const fm = wren();
    const computed = keys(fm);
    expect(differs(fm, computed)).toBe(true);
    Object.assign(fm, computed);
    expect(differs(fm, keys(fm))).toBe(false);
    fm.ac = 13;
    expect(differs(fm, keys(fm))).toBe(true);
  });

  it('finds Wren Ashdown in the example vault already up to date', () => {
    const fm = loadExampleVault().find((n) =>
      n.path.endsWith('Party/Wren Ashdown.md'),
    )?.frontmatter;
    if (fm === undefined) throw new Error('no Wren Ashdown in the example vault');
    expect(differs(fm, keys(fm))).toBe(false);
    expect(readCharacter(fm)?.levels).toHaveLength(6);
  });

  it('finds Sable Thorn in the example vault complete and up to date', () => {
    const fm = loadExampleVault().find((n) => n.path.endsWith('Party/Sable Thorn.md'))?.frontmatter;
    if (fm === undefined) throw new Error('no Sable Thorn in the example vault');
    const character = readCharacter(fm);
    expect(character?.levels).toHaveLength(5);
    expect(derive(character!, rules)).toMatchObject({ missing: [], unknown: [] });
    expect(differs(fm, keys(fm))).toBe(false);
  });

  it('finds Corin Vale (fighter 2 / wizard 1, a replaced style, a spellbook) complete and up to date', () => {
    const fm = loadExampleVault().find((n) => n.path.endsWith('Party/Corin Vale.md'))?.frontmatter;
    if (fm === undefined) throw new Error('no Corin Vale in the example vault');
    const character = readCharacter(fm);
    expect(character?.levels.map((l) => l.class)).toEqual(['fighter', 'fighter', 'wizard']);
    expect(character?.levels[1]?.replace).toEqual({
      'fighter-fighting-style/fighting-style': ['defense', 'great-weapon-fighting'],
    });
    const sheet = derive(character!, rules);
    expect(sheet).toMatchObject({ missing: [], unknown: [] });
    expect(sheet.spellcasting[0]?.book).toHaveLength(6);
    expect(differs(fm, keys(fm))).toBe(false);
  });

  it("keeps Sable Thorn's swapped invocation in her level 5 entry", () => {
    const fm = loadExampleVault().find((n) => n.path.endsWith('Party/Sable Thorn.md'))?.frontmatter;
    expect(readCharacter(fm)?.levels[4]?.replace).toEqual({
      'warlock-eldritch-invocations/invocations': [
        'warlock-invocation-devils-sight',
        'warlock-invocation-eldritch-mind',
      ],
    });
  });

  it('never writes numbers it could not compute', () => {
    const fm = wren();
    (fm.levels as Record<string, unknown>[]).push({ class: 'blood-hunter', hp: 'average' });
    const character = readCharacter(fm);
    expect(character).not.toBeNull();
    expect(computedKeys(character!, rules)).toBeNull();
    expect(readCharacter({ ...wren(), levels: [] })).toBeNull();
    expect(readCharacter({ ...wren(), levels: ['fighter 5'] })).toBeNull();
  });

  it('names a multiclass by its classes and levels', () => {
    const fm = wren();
    (fm.levels as Record<string, unknown>[]).push({ class: 'wizard', hp: 'average' });
    expect(keys(fm).class).toBe('bard 6 / wizard 1');
  });

  it('gives the party notes a play state that reads cleanly and fits each character', () => {
    const note = (name: string) => {
      const fm = loadExampleVault().find((n) => n.path.endsWith(`Party/${name}.md`))?.frontmatter;
      if (fm === undefined) throw new Error(`no ${name} in the example vault`);
      return fm;
    };
    for (const name of ['Wren Ashdown', 'Sable Thorn', 'Corin Vale']) {
      const fm = note(name);
      const character = readCharacter(fm)!;
      expect(derive(character, rules)).toMatchObject({ missing: [], unknown: [] });
      expect(differs(fm, keys(fm))).toBe(false);
      expect(readPlay(fm).problems).toEqual([]);
    }

    const wren = readPlay(note('Wren Ashdown')).state;
    expect(wren).toMatchObject({ hp: 31, temp: 4 });
    expect(wren.spent).toMatchObject({ slots: [1], resources: { 'bardic-inspiration': 1 } });
    const sable = readPlay(note('Sable Thorn')).state;
    expect(sable.spent.pact).toBe(1);
    expect(sable.conditions).toEqual(['poisoned']);
    const corin = readPlay(note('Corin Vale')).state;
    expect(corin).toMatchObject({ exhaustion: 1, inspiration: true });
    expect(corin.spent.hitDice).toEqual({ 10: 1 });

    // Every spent count is within what the character has.
    const sheets = ['Wren Ashdown', 'Sable Thorn', 'Corin Vale'].map((name) =>
      derive(readCharacter(note(name))!, rules),
    );
    expect(sheets[0]!.hitDice.find((d) => d.die === 8)?.count).toBeGreaterThanOrEqual(0);
    expect(
      sheets[0]!.resources.find((r) => r.id === 'bardic-inspiration')?.uses,
    ).toBeGreaterThanOrEqual(1);
    expect(sheets[1]!.pact?.count).toBeGreaterThanOrEqual(1);
    expect(sheets[2]!.hitDice.find((d) => d.die === 10)?.count).toBeGreaterThanOrEqual(1);
    // Corin's spent Second Wind: one of his uses, and a short rest gives it back (Home.md, Rests).
    expect(corin.spent.resources).toEqual({ 'second-wind': 1 });
    expect(sheets[2]!.resources.find((r) => r.id === 'second-wind')?.uses).toBeGreaterThanOrEqual(
      1,
    );
    expect(shortRest(corin, sheets[2]!, []).spent.resources).toEqual({});

    // Corin's long-rest snapshot is a set the rest dialog would offer: from his book, four spells.
    const corinCharacter = readCharacter(note('Corin Vale'))!;
    const slot = restOptions(corinCharacter, rules).find(
      (o) => o.key === 'wizard-spellcasting/spells',
    );
    expect(corinCharacter.rested?.['wizard-spellcasting/spells']?.level).toBe(3);
    const held = corinCharacter.rested!['wizard-spellcasting/spells']!.values;
    expect(held).toHaveLength(slot!.wanted);
    expect(held.every((id) => slot!.spells!.from!.includes(id))).toBe(true);
    expect(slot!.chosen).toEqual(held);

    // Orrin is hand-written: his hit points are all the play state he has.
    const orrin = note('Orrin Quill');
    expect(readCharacter(orrin)).toBeNull();
    expect(readPlay(orrin)).toMatchObject({ problems: [], state: { hp: 30 } });
  });

  it('gives the party belongings that read cleanly and count in the numbers', () => {
    const note = (name: string) => {
      const fm = loadExampleVault().find((n) => n.path.endsWith(`Party/${name}.md`))?.frontmatter;
      if (fm === undefined) throw new Error(`no ${name} in the example vault`);
      return fm;
    };
    for (const name of ['Wren Ashdown', 'Sable Thorn', 'Corin Vale']) {
      const fm = note(name);
      expect(readInventory(fm).problems).toEqual([]);
      const sheet = derive(readCharacter(fm)!, rules);
      expect(sheet).toMatchObject({ missing: [], unknown: [] });
      expect(differs(fm, keys(fm))).toBe(false);
    }
    const corin = derive(readCharacter(note('Corin Vale'))!, rules);
    expect(corin.attunement.used).toBe(1);
    expect(note('Corin Vale').ac).toBe(17);
    expect(note('Corin Vale').saves).toEqual({ str: 6, con: 5 });
    expect(readInventory(note('Corin Vale')).state.coins).toEqual({ gp: 37, sp: 8 });
    const wren = readInventory(note('Wren Ashdown')).state;
    expect(wren.coins).toEqual({ gp: 19 });
    expect(wren.items.find((e) => e.item === 'potion-of-healing')?.quantity).toBe(2);
    expect(wren.items.some((e) => e.name === "Teacher's lute" && (e.text ?? '') !== '')).toBe(true);
    expect(derive(readCharacter(note('Sable Thorn'))!, rules).attunement.used).toBe(1);

    // Orrin is hand-written: his belongings are the whole of what he has.
    const orrin = readInventory(note('Orrin Quill'));
    expect(orrin.problems).toEqual([]);
    expect(orrin.state.items).toHaveLength(2);
    expect(orrin.state.coins).toEqual({ gp: 45, sp: 12 });
  });
});

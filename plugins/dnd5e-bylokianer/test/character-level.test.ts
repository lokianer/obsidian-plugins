import {
  type Character,
  type ChoiceSlot,
  derive,
  levelOptions,
  loadRules,
  srd52,
} from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import {
  applyLevel,
  bookFilter,
  booksOffered,
  levelChanges,
  levelDraft,
  type LevelDraft,
  levelProblems,
  removeLastLevel,
  withLevel,
} from '../src/character/level-up';
import { readCharacter } from '../src/character/note';
import { type SlotDeps, valueName } from '../src/obsidian/choice-slots';
import { catalogueSpells } from '../src/catalogue/data';
import { characterSpells, srd52Spells, srdSpells } from '../src/spells/data';
import { heldSpell, spellResolver } from '../src/spells/lookup';
import { loadExampleVault } from './fixture';

const rules = loadRules([srd52()]);

/** A party note's frontmatter from the example vault, as a fresh copy. */
function frontmatter(name: string): Record<string, unknown> {
  const fm = loadExampleVault().find((n) => n.path.endsWith(`Party/${name}.md`))?.frontmatter;
  if (fm === undefined) throw new Error(`no ${name} in the example vault`);
  return structuredClone(fm);
}

function character(name: string): Character {
  const c = readCharacter(frontmatter(name));
  if (c === null) throw new Error(`${name} is not a built character`);
  return c;
}

const INVOCATIONS = 'warlock-eldritch-invocations/invocations';
const BLADE = 'warlock-invocation-pact-of-the-blade';
const THIRSTING = 'warlock-invocation-thirsting-blade';

/** Sable with Pact of the Blade taken at level 2 and Thirsting Blade at level 5. */
function bladeSable(): Character {
  const c = character('Sable Thorn');
  c.levels[1]!.choices[INVOCATIONS] = [BLADE, 'warlock-invocation-agonizing-blast'];
  c.levels[4]!.choices[INVOCATIONS] = [THIRSTING, 'warlock-invocation-fiendish-vigor'];
  delete c.levels[4]!.replace;
  return c;
}

/** Spells a warlock may take, in the order a test picks them. */
const WARLOCK_SPELLS = ['fly', 'hunger-of-hadar', 'hypnotic-pattern', 'vampiric-touch', 'fear'];

/** Fills every open slot of the draft at `at` with its first allowed options. */
function fill(c: Character, draft: LevelDraft, at: number): LevelDraft {
  for (let round = 0; round < 20; round++) {
    const slot = levelOptions(withLevel(c, draft, at, rules), rules, at).find(
      (s) => s.chosen.length < s.wanted,
    );
    if (slot === undefined) break;
    const pool =
      slot.spells === undefined
        ? slot.options.map((o) => o.id)
        : WARLOCK_SPELLS.filter((id) => !slot.spells!.taken.includes(id));
    const free = pool.filter((id) => !slot.chosen.includes(id));
    draft.choices[slot.key] = [...slot.chosen, ...free.slice(0, slot.wanted - slot.chosen.length)];
  }
  return draft;
}

describe('levelDraft', () => {
  it('starts a new level in the class of the last entry', () => {
    const wren = character('Wren Ashdown');
    expect(levelDraft(wren, wren.levels.length + 1)).toEqual({
      class: 'bard',
      hp: 'average',
      choices: {},
      replace: {},
    });
  });

  it('takes an existing entry as it is', () => {
    const sable = character('Sable Thorn');
    const draft = levelDraft(sable, 5);
    expect(draft.class).toBe('warlock');
    expect(draft.choices).toEqual(sable.levels[4]!.choices);
    draft.choices[INVOCATIONS] = [];
    expect(sable.levels[4]!.choices[INVOCATIONS]).toHaveLength(2);
  });
});

describe('levelProblems', () => {
  it('lists the open slots of warlock 6 and none once they are chosen', () => {
    const sable = character('Sable Thorn');
    const draft = levelDraft(sable, 6);
    const open = levelProblems(sable, draft, 6, rules);
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((p) => p.startsWith('choice:'))).toBe(true);
    fill(sable, draft, 6);
    expect(levelProblems(sable, draft, 6, rules)).toEqual([]);
    expect(derive(withLevel(sable, draft, 6, rules), rules).missing).toEqual([]);
  });

  it('reports a class whose prerequisites the character lacks', () => {
    const wren = character('Wren Ashdown');
    const draft = { ...levelDraft(wren, 7), class: 'wizard' };
    expect(levelProblems(wren, draft, 7, rules)).toContain('class');
  });

  it('reports a class change of an entry that is not the last', () => {
    const wren = character('Wren Ashdown');
    const draft = { ...levelDraft(wren, 3), class: 'warlock' };
    expect(levelProblems(wren, draft, 3, rules)).toContain('class');
  });

  it('reports a level above 20 and hit points outside the hit die', () => {
    const wren = character('Wren Ashdown');
    const draft = { ...levelDraft(wren, 7), hp: 9 };
    expect(levelProblems(wren, draft, 7, rules)).toContain('hp');
    expect(levelProblems(wren, { ...draft, hp: 0 }, 7, rules)).toContain('hp');
    expect(levelProblems(wren, { ...draft, hp: 8 }, 7, rules)).not.toContain('hp');
    const twenty: Character = {
      ...wren,
      levels: [
        ...wren.levels,
        ...Array.from({ length: 14 }, () => ({
          class: 'bard',
          hp: 'average' as const,
          choices: {},
        })),
      ],
    };
    expect(levelProblems(twenty, levelDraft(twenty, 21), 21, rules)).toContain('level-20');
  });

  it('reports a later entry whose choice rested on the one taken out', () => {
    const sable = bladeSable();
    expect(levelProblems(sable, levelDraft(sable, 2), 2, rules)).toEqual([]);
    const draft = levelDraft(sable, 2);
    draft.choices[INVOCATIONS] = [
      'warlock-invocation-agonizing-blast',
      'warlock-invocation-devils-sight',
    ];
    expect(levelProblems(sable, draft, 2, rules)).toEqual(['later:5']);
    const after = withLevel(sable, draft, 2, rules);
    expect(after.levels[4]).toEqual(sable.levels[4]);
    expect(after.levels[1]!.choices[INVOCATIONS]).toEqual(draft.choices[INVOCATIONS]);
  });

  it('keeps reporting a lost prerequisite on the sheet after Save', () => {
    const sable = bladeSable();
    const draft = levelDraft(sable, 2);
    draft.choices[INVOCATIONS] = [
      'warlock-invocation-agonizing-blast',
      'warlock-invocation-devils-sight',
    ];
    const after = withLevel(sable, draft, 2, rules);
    expect(derive(after, rules).missing).toContain(`level 5: ${INVOCATIONS}`);
  });

  it('does not offer to replace Pact of the Blade under Thirsting Blade, and reports it by hand', () => {
    const sable = bladeSable();
    const draft = fill(sable, levelDraft(sable, 6), 6);
    const slot = levelOptions(withLevel(sable, draft, 6, rules), rules, 6).find(
      (s) => s.key === INVOCATIONS,
    );
    expect(slot?.replace?.held).toContain(THIRSTING);
    expect(slot?.replace?.held).not.toContain(BLADE);
    draft.replace[INVOCATIONS] = [BLADE, 'warlock-invocation-misty-visions'];
    expect(levelProblems(sable, draft, 6, rules)).toContain(`choice:${INVOCATIONS}`);
  });

  it("lets Wren choose her first level again although level 2's expertise builds on it", () => {
    const wren = character('Wren Ashdown');
    expect(levelProblems(wren, levelDraft(wren, 1), 1, rules)).toEqual([]);
  });

  it('does not ask a fighter/wizard without a Scholar skill for Scholar at wizard 2', () => {
    const corin = character('Corin Vale');
    const next = withLevel(corin, levelDraft(corin, 4), 4, rules);
    const scholar = levelOptions(next, rules, 4).find((s) => s.key === 'wizard-scholar/expertise');
    expect(scholar?.options.map((o) => o.id)).toEqual(['history']);
    corin.levels[0]!.choices['fighter-core/skills'] = ['perception', 'survival'];
    const draft = levelDraft(corin, 4);
    expect(draft.class).toBe('wizard');
    expect(levelProblems(corin, draft, 4, rules)).not.toContain('choice:wizard-scholar/expertise');
  });

  it('counts a prerequisite chosen in the same entry', () => {
    const sable = character('Sable Thorn');
    const draft = levelDraft(sable, 5);
    draft.choices[INVOCATIONS] = [BLADE, THIRSTING];
    expect(levelProblems(sable, draft, 5, rules)).toEqual([]);
  });

  it('reports a replacement with an empty value', () => {
    const wren = character('Wren Ashdown');
    const key = 'bard-spellcasting/spells';
    for (const pair of [
      ['sleep', ''],
      ['', 'fear'],
    ] as [string, string][]) {
      const draft = levelDraft(wren, 6);
      draft.replace[key] = pair;
      expect(levelProblems(wren, draft, 6, rules)).toContain(`replace:${key}`);
    }
  });

  it('reports a value held elsewhere', () => {
    const sable = character('Sable Thorn');
    const draft = levelDraft(sable, 5);
    draft.choices[INVOCATIONS] = [
      'warlock-invocation-agonizing-blast',
      'warlock-invocation-fiendish-vigor',
    ];
    expect(levelProblems(sable, draft, 5, rules)).toEqual([`choice:${INVOCATIONS}`]);
  });
});

describe('withLevel', () => {
  it('drops the slots of the old class when the last entry changes class', () => {
    const wren = character('Wren Ashdown');
    const draft = { ...levelDraft(wren, 6), class: 'warlock' };
    const c = withLevel(wren, draft, 6, rules);
    expect(c.levels[5]!.class).toBe('warlock');
    expect(Object.keys(c.levels[5]!.choices).some((k) => k.startsWith('bard-'))).toBe(false);
    expect(c.levels.slice(0, 5)).toEqual(wren.levels.slice(0, 5));
  });

  it('appends a new entry', () => {
    const sable = character('Sable Thorn');
    const c = withLevel(sable, levelDraft(sable, 6), 6, rules);
    expect(c.levels).toHaveLength(6);
    expect(c.levels[5]).toMatchObject({ class: 'warlock', hp: 'average' });
  });
});

describe('applyLevel and removeLastLevel', () => {
  it('appends level 6 and takes it back to the note it was', () => {
    const fm = frontmatter('Sable Thorn');
    const original = structuredClone(fm.levels);
    const sable = readCharacter(fm)!;
    const draft = fill(sable, levelDraft(sable, 6), 6);
    const entry = withLevel(sable, draft, 6, rules).levels[5]!;
    expect(applyLevel(fm, entry, 6, 5, rules)).toBe(true);
    expect(fm.levels).toHaveLength(6);
    expect((fm.levels as unknown[])[5]).toEqual({
      class: 'warlock',
      hp: 'average',
      choices: entry.choices,
    });
    expect(readCharacter(fm)!.levels[5]).toEqual(entry);
    expect(removeLastLevel(fm, 6, rules)).toBe(true);
    expect(fm.levels).toEqual(original);
  });

  it('replaces an entry, writing a replacement but no empty choices', () => {
    const fm = frontmatter('Sable Thorn');
    const entry = {
      class: 'warlock',
      hp: 5,
      choices: {},
      replace: { [INVOCATIONS]: ['a', 'b'] as [string, string] },
    };
    expect(applyLevel(fm, entry, 3, 5, rules)).toBe(true);
    expect((fm.levels as unknown[])[2]).toEqual({
      class: 'warlock',
      hp: 5,
      replace: { [INVOCATIONS]: ['a', 'b'] },
    });
  });

  it('changes nothing when the note has another number of levels than expected', () => {
    const fm = frontmatter('Sable Thorn');
    const before = structuredClone(fm);
    const entry = { class: 'warlock', hp: 'average' as const, choices: {} };
    expect(applyLevel(fm, entry, 6, 4, rules)).toBe(false);
    expect(removeLastLevel(fm, 4, rules)).toBe(false);
    expect(applyLevel({ levels: 'warlock 5' }, entry, 1, 1, rules)).toBe(false);
    expect(fm).toEqual(before);
  });

  it('raises hp_current with the maximum on a new level, and clamps it when one is removed', () => {
    const fm = frontmatter('Sable Thorn');
    fm.hp_current = 30;
    const sable = readCharacter(fm)!;
    const max = derive(sable, rules).hp.total;
    const entry = withLevel(sable, fill(sable, levelDraft(sable, 6), 6), 6, rules).levels[5]!;
    expect(applyLevel(fm, entry, 6, 5, rules)).toBe(true);
    const gain = derive(readCharacter(fm)!, rules).hp.total - max;
    expect(gain).toBeGreaterThan(0);
    expect(fm.hp_current).toBe(30 + gain);
    // Back at full and the level taken out: at most the old maximum.
    fm.hp_current = max + gain;
    expect(removeLastLevel(fm, 6, rules)).toBe(true);
    expect(fm.hp_current).toBe(max);
    // A note without hp_current is full and stays without it.
    delete fm.hp_current;
    expect(applyLevel(fm, entry, 6, 5, rules)).toBe(true);
    expect(fm).not.toHaveProperty('hp_current');
  });

  it('drops the long-rest snapshots above the new level (Review Focus 5)', () => {
    const fm = frontmatter('Wren Ashdown');
    fm.levels = (fm.levels as unknown[]).slice(0, 4);
    fm.rest_choices = {
      'bard-spellcasting/spells': { level: 3, values: ['sleep'] },
      'bard-spellcasting/cantrips': { level: 4, values: ['mage-hand'] },
    };
    expect(removeLastLevel(fm, 4, rules)).toBe(true);
    expect(fm.rest_choices).toEqual({
      'bard-spellcasting/spells': { level: 3, values: ['sleep'] },
    });
    expect(removeLastLevel(fm, 3, rules)).toBe(true);
    expect(fm).not.toHaveProperty('rest_choices');
  });
});

describe('levelChanges', () => {
  it('shows a bard 4 → 5: level, hit points, proficiency and the third-level slots', () => {
    const wren = character('Wren Ashdown');
    const at = (n: number) => derive({ ...wren, levels: wren.levels.slice(0, n) }, rules);
    const changes = levelChanges(at(4), at(5));
    const row = (key: string, vars?: Record<string, string | number>) =>
      changes.find((c) => c.key === key && (vars === undefined || c.vars?.level === vars.level));
    expect(row('levelUp.change.level')).toMatchObject({ before: '4', after: '5' });
    expect(row('levelUp.change.hp')).toBeDefined();
    expect(row('levelUp.change.proficiency')).toMatchObject({ before: '+2', after: '+3' });
    expect(row('levelUp.change.slots', { level: 3 })).toMatchObject({ before: '0', after: '2' });
    expect(row('levelUp.change.ac')).toBeUndefined();
  });

  it('lists the new features by name', () => {
    const wren = character('Wren Ashdown');
    const at = (n: number) => derive({ ...wren, levels: wren.levels.slice(0, n) }, rules);
    const features = levelChanges(at(4), at(5), 'de').filter(
      (c) => c.key === 'levelUp.change.feature',
    );
    expect(features.length).toBeGreaterThan(0);
    expect(features.every((f) => f.before === '' && f.after !== '')).toBe(true);
  });
});

describe('a creation choice the data gained later, chosen with level 1 again', () => {
  const ABILITY = 'tiefling-fiendish-legacy/ability';
  /** A hand-made tiefling note at level 1, from before the legacy asked for its ability. */
  const note = (): Record<string, unknown> => ({
    type: 'character',
    rules: '2024',
    species: 'tiefling',
    background: 'sage',
    abilities: { str: 8, dex: 13, con: 14, int: 12, wis: 10, cha: 15 },
    choices: {
      'tiefling-fiendish-legacy/legacy': 'tiefling-legacy-chthonic',
      'origin-languages/languages': ['elvish', 'goblin'],
      'sage-ability-scores/abilities': ['int', 'int', 'con'],
    },
    levels: [
      {
        class: 'warlock',
        hp: 'max',
        choices: {
          'warlock-core/skills': ['investigation', 'religion'],
          'warlock-eldritch-invocations/invocations': ['warlock-invocation-pact-of-the-tome'],
          'warlock-pact-magic/cantrips': ['eldritch-blast', 'mage-hand'],
          'warlock-pact-magic/spells': ['charm-person', 'hex'],
        },
      },
    ],
  });

  it('offers the missing choice at level 1 only, and writes it into the creation choices', () => {
    const fm = note();
    const c = readCharacter(fm)!;
    expect(derive(c, rules).missing).toEqual([ABILITY]);
    expect(levelDraft(c, 1).creation).toBeUndefined();
    const draft = levelDraft(c, 1, rules);
    expect(draft.creation).toEqual({ [ABILITY]: [] });
    expect(levelProblems(c, draft, 1, rules)).toEqual([`choice:${ABILITY}`]);
    draft.creation![ABILITY] = ['tiefling-ability-wis'];
    expect(levelProblems(c, draft, 1, rules)).toEqual([]);
    const after = withLevel(c, draft, 1, rules);
    expect(derive(after, rules).missing).toEqual([]);
    expect(applyLevel(fm, after.levels[0]!, 1, 1, rules, draft.creation)).toBe(true);
    expect((fm.choices as Record<string, unknown>)[ABILITY]).toEqual(['tiefling-ability-wis']);
    const written = readCharacter(fm)!;
    expect(derive(written, rules).granted[0]).toMatchObject({ id: 'chill-touch', ability: 'wis' });
    expect(levelDraft(written, 1, rules).creation).toBeUndefined();
  });
});

describe('the book filter of the Level up dialog (C6)', () => {
  type Option = ChoiceSlot['options'][number];
  const option = (id: string, source: string): Option => ({ id, name: { en: id }, source });
  const slot = (
    key: string,
    from: ChoiceSlot['choice']['from'],
    options: Option[],
    chosen: string[] = [],
  ) =>
    ({
      key,
      at: 3,
      feature: { id: key, name: { en: key } },
      choice: { id: 'x', name: { en: 'x' }, count: 1, gives: 'option', from },
      wanted: 1,
      chosen,
      options,
    }) as ChoiceSlot;
  const subclass = (chosen: string[] = []) =>
    slot(
      'cleric-subclass/subclass',
      { subclasses: 'cleric' },
      [option('life', 'srd-5.2.1'), option('gloom', 'phb24'), option('ember', 'frhof')],
      chosen,
    );
  const feat = slot('cleric-asi-4/feat', { feats: 'general' }, [
    option('ember-feat', 'frhof'),
    option('own-feat', 'fixture-book'),
    option('grappler', 'srd-5.2.1'),
  ]);
  const skills = slot('cleric-core/skills', { skills: 'any' }, [option('history', 'srd-5.2.1')]);
  const ids = (s: ChoiceSlot | undefined) => s?.options.map((o) => o.id);

  it('lists each book once, the SRD first, then in the order of the books', () => {
    expect(booksOffered([feat, subclass(), skills])).toEqual([
      'srd-5.2.1',
      'phb24',
      'frhof',
      'fixture-book',
    ]);
    expect(booksOffered([skills])).toEqual([]);
  });

  it('removes the options of an unticked book, but never a chosen one', () => {
    const [kept, feats, plain] = bookFilter(
      [subclass(['gloom']), feat, skills],
      new Set(['srd-5.2.1']),
    );
    expect(ids(kept)).toEqual(['life', 'gloom']);
    expect(ids(feats)).toEqual(['grappler']);
    expect(ids(plain)).toEqual(['history']);
  });

  it('keeps only the chosen options when no book is ticked', () => {
    const [kept, feats] = bookFilter([subclass(['ember']), feat], new Set());
    expect(ids(kept)).toEqual(['ember']);
    expect(ids(feats)).toEqual([]);
  });
});

describe('Level up on the SRD 5.2.1 spells', () => {
  const SPELLS = 'warlock-pact-magic/spells';
  const deps = (lang: 'en' | 'de') =>
    ({ lang, rules, spells: characterSpells(), spell: held }) as unknown as SlotDeps;
  const held = heldSpell(spellResolver(srd52Spells, srdSpells, catalogueSpells));

  it("offers none of Sable's spells again and names them as the SRD 5.2.1 does", () => {
    const sable = character('Sable Thorn');
    const slots = levelOptions(withLevel(sable, levelDraft(sable, 6), 6, rules), rules, 6);
    const slot = slots.find((s) => s.key === SPELLS);
    expect(slot?.spells?.taken).toEqual(expect.arrayContaining(['hex', 'hellish-rebuke']));
    const offered = characterSpells().filter(
      (s) => slot!.spells!.lists.some((l) => s.classes.includes(l as never)) && s.level <= 3,
    );
    expect(offered.map((s) => s.index)).toEqual(expect.arrayContaining(['hex', 'hellish-rebuke']));
    expect(valueName(slot!, 'hex', deps('en'))).toBe('Hex');
    expect(valueName(slot!, 'hex', deps('de'))).toBe('Verwünschung');
    expect(valueName(slot!, 'hellish-rebuke', deps('de'))).toBe('Höllischer Tadel');
  });

  it('names a held id the way the sheet does: a phb24 or srd52 key, an SRD 5.1-only spell', () => {
    const sable = character('Sable Thorn');
    const slot = levelOptions(sable, rules, 5).find((s) => s.key === SPELLS)!;
    expect(valueName(slot, 'phb24/hex', deps('en'))).toBe('Hex');
    expect(valueName(slot, 'srd52/hex', deps('de'))).toBe('Verwünschung');
    expect(valueName(slot, 'branding-smite', deps('en'))).toBe('Branding Smite');
    expect(held('phb24/melfs-acid-arrow')?.index).toBe('acid-arrow');
    expect(held('branding-smite')?.index).toBe('branding-smite');
    expect(held('gloam-whisper')).toBeUndefined();
  });
});

// Pins what the rules engine makes of the built example characters: the whole sheet, the choices
// offered at each level and at a Long Rest, and the order of several problems at once. A guard for
// refactors of the engine: a changed snapshot is a changed behaviour.
//
// The characters are a frozen copy (test/fixtures/frozen), so editing the example vault changes
// nothing here. Everything the data names is pinned by id: a feature's or option's name and text
// come from the SRD data, not from the engine. If a deliberate data edit changes a file, read its
// diff before updating it, never run `-u` blindly.

import {
  type Character,
  type ChoiceSlot,
  derive,
  levelOptions,
  loadRules,
  restOptions,
  srd52,
} from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import { readCharacter } from '../src/character/note';
import { loadFrozenVault } from './fixture';

const rules = loadRules([srd52()]);

const PATHS = ['Corin Vale', 'Sable Thorn', 'Wren Ashdown'].map(
  (name) => `Silverstadt/Party/${name}.md`,
);

/** The frozen characters, as the character sheet reads them. */
const characters = PATHS.map((path) => {
  const fm = loadFrozenVault().find((n) => n.path === path)?.frontmatter;
  const c = fm === undefined ? null : readCharacter(fm);
  if (c === null) throw new Error(`no built character at ${path}`);
  return { path, name: path.slice(path.lastIndexOf('/') + 1, -3), c };
});

/** A `Text` from the data: `en` and maybe `de`, nothing else. */
const isText = (v: unknown): boolean =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as { en?: unknown }).en === 'string' &&
  Object.keys(v).every((k) => k === 'en' || k === 'de');

/**
 * The value with every data text left out of an object that names its id beside it, and an
 * item's `def` (a copy of the data entry) as its id, with the item's name only when the engine
 * made it (`Longsword +1`), not when it is the entry's.
 */
function byId(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(byId);
  if (typeof value !== 'object' || value === null) return value;
  const named = typeof (value as { id?: unknown }).id === 'string';
  const def = (value as { def?: { name?: unknown } | null }).def;
  const dataName = (k: string, v: unknown) =>
    k === 'name' && JSON.stringify(def?.name) === JSON.stringify(v);
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k, v]) => !(named && isText(v)) && !dataName(k, v))
      .map(([k, v]) => [k, k === 'def' ? ((v as { id?: string } | null)?.id ?? v) : byId(v)]),
  );
}

const json = (value: unknown) => `${JSON.stringify(byId(value), null, 2)}\n`;

/** `label:` and the ids on indented lines of at most 280 chars. */
function wrapped(label: string, ids: readonly string[]): string[] {
  const lines = [`  ${label}:`];
  for (const id of ids) {
    if (lines[lines.length - 1]!.length + id.length > 280) lines.push(`  ${label}:`);
    lines[lines.length - 1] += ` ${id}`;
  }
  return lines;
}

/**
 * A slot as lines: its fields as JSON, the feature and choice by id, then its options and the
 * spells it hides (`spells.taken`) by id.
 */
function slotLines(slot: ChoiceSlot): string[] {
  const { options, spells, chosen, replace, ...rest } = slot;
  const { taken, ...list } = spells ?? { taken: [] };
  const head = {
    ...rest,
    feature: slot.feature.id,
    choice: slot.choice.id,
    ...(replace === undefined ? {} : { swap: replace.chosen }),
    ...(spells === undefined ? {} : { spells: list }),
  };
  return [
    JSON.stringify(head),
    ...wrapped('chosen', chosen),
    ...wrapped(
      'options',
      options.map((o) => o.id),
    ),
    ...(replace === undefined ? [] : wrapped('held', replace.held)),
    ...(spells === undefined ? [] : wrapped('taken', taken)),
  ];
}

/** Wren Ashdown with several problems at once. */
function broken(): Character {
  const wren = characters.find((x) => x.name === 'Wren Ashdown')!.c;
  const levels = wren.levels.map((entry) => ({ ...entry, choices: { ...entry.choices } }));
  // A duplicate skill: the criminal background grants stealth too.
  levels[0]!.choices['bard-core/skills'] = ['deception', 'stealth', 'persuasion'];
  // Expertise in a skill she is not proficient in.
  levels[1]!.choices['bard-expertise/expertise'] = ['persuasion', 'athletics'];
  // A level-3 multiclass into a class she does not qualify for (Intelligence 10).
  levels[2] = { ...levels[2]!, class: 'wizard' };
  // A replacement no choice applies.
  levels[3] = { ...levels[3]!, replace: { 'nope/nothing': ['a', 'b'] } };
  return {
    ...wren,
    levels,
    inventory: [...wren.inventory, { item: 'dagger', name: 'Extra name' }],
    bonuses: [
      { to: 'nowhere', value: 1, why: 'test' },
      { to: 'speed', value: 5, why: 'test' },
    ],
    rested: { 'nope/rest': { level: 1, values: ['x'] } },
  };
}

const file = (name: string, kind: string) => `./__snapshots__/rules/${name}.${kind}`;

describe('rules characterisation', () => {
  it.each(characters)('derives $name unchanged', async ({ name, c }) =>
    expect(json(derive(c, rules))).toMatchFileSnapshot(file(name, 'sheet.json')),
  );

  it.each(characters)(
    'offers $name the same choices at every level and rest',
    async ({ name, c }) => {
      const lines = [null, ...c.levels.map((_, i) => i + 1)].flatMap((at) => [
        `── ${at ?? 'creation'}`,
        ...levelOptions(c, rules, at).flatMap(slotLines),
      ]);
      lines.push('── rest', ...restOptions(c, rules).flatMap(slotLines));
      await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(file(name, 'slots.txt'));
    },
  );

  it('keeps the order of several problems at once', async () => {
    const sheet = derive(broken(), rules);
    expect(sheet.unknown).toEqual([]);
    await expect(json(sheet.missing)).toMatchFileSnapshot(file('broken', 'missing.json'));
  });
});

// Pins the choice slots the engine offers for characters built by its own offers: every class
// alone from level 1 to 20, several multiclass mixes, a weak character for feat prerequisites,
// swaps at every third level and a Long Rest's changes. A guard for refactors of `options.ts`: a
// changed snapshot is a changed behaviour.
//
// One text file per build under `__snapshots__/options/`, one line per slot. Options are ids, never
// names (names are data). The lists a slot carries (`options`, `replace.held`, `spells.taken`,
// `spells.from`) are a count plus what changed since the same slot's previous line, so a diff names
// the slot and the level. The SRD data is fixed (5.2.1); if a deliberate data edit changes a file,
// read the diff for that slot before updating it, never run `-u` blindly.

import { describe, expect, it } from 'vitest';

import {
  type Ability,
  type Character,
  type ChoiceSlot,
  levelOptions,
  loadRules,
  type Rules,
  restOptions,
  srd52,
} from '../src/index';

const rules = loadRules([srd52()]);

const STRONG: Record<Ability, number> = { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14 };
const STANDARD: Record<Ability, number> = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
const WEAK: Record<Ability, number> = { str: 8, dex: 8, con: 10, int: 8, wis: 8, cha: 8 };

/** The values a slot's fill takes: the first options, spell ids made up, a book's own spells. */
function pick(slot: ChoiceSlot, at: number | null): string[] {
  const need = slot.wanted - slot.chosen.length;
  if (need <= 0) return slot.chosen;
  if (slot.spells?.from !== undefined) {
    const free = slot.spells.from.filter(
      (id) => !slot.spells!.taken.includes(id) && !slot.chosen.includes(id),
    );
    return [...slot.chosen, ...free.slice(0, need)];
  }
  if (slot.spells !== undefined) {
    const made = Array.from(
      { length: need },
      (_, k) => `${slot.spells!.lists.join('+')}-${slot.spells!.maxLevel}-${at ?? 0}-${k}`,
    );
    return [...slot.chosen, ...made];
  }
  const ids = slot.options.map((o) => o.id);
  if (slot.each !== undefined) {
    return [...slot.chosen, ...Array.from({ length: need }, (_, k) => ids[k % ids.length]!)];
  }
  return [...slot.chosen, ...ids.filter((id) => !slot.chosen.includes(id)).slice(0, need)];
}

/** A swap of the first held value for the first option not held, every third level. */
function swapOf(slot: ChoiceSlot, at: number): [string, string] | null {
  if (slot.replace === undefined || at % 3 !== 0) return null;
  const old = slot.replace.held[0];
  const next = slot.options.find((o) => !slot.replace!.held.includes(o.id))?.id;
  return old === undefined || next === undefined ? null : [old, next];
}

/** Fills the slots of creation or of one level until nothing new opens (a subclass adds choices). */
function fill(c: Character, at: number | null, r: Rules): void {
  for (let pass = 0; pass < 4; pass++) {
    const target = at === null ? c.choices : c.levels[at - 1]!.choices;
    let changed = false;
    for (const slot of levelOptions(c, r, at)) {
      const values = pick(slot, at);
      if (values.length !== (target[slot.key] ?? []).length) {
        target[slot.key] = values;
        changed = true;
      }
      const swap = at === null ? null : swapOf(slot, at);
      const entry = at === null ? undefined : c.levels[at - 1];
      if (swap !== null && entry !== undefined && entry.replace?.[slot.key] === undefined) {
        entry.replace = { ...entry.replace, [slot.key]: swap };
        changed = true;
      }
    }
    if (!changed) return;
  }
}

function build(
  classes: string[],
  species: string,
  background: string,
  abilities: Record<Ability, number>,
  r: Rules = rules,
): Character {
  const c: Character = {
    rules: '2024',
    species,
    background,
    abilities,
    choices: {},
    levels: [],
    inventory: [],
    bonuses: [],
  };
  fill(c, null, r);
  classes.forEach((cls, i) => {
    c.levels.push({ class: cls, hp: i === 0 ? 'max' : 'average', choices: {} });
    fill(c, i + 1, r);
  });
  return c;
}

// ── the text the files hold ─────────────────────────────────────────────────────────────────

const WIDTH = 280;

/** `label` and the ids, wrapped onto indented continuation lines of at most WIDTH chars. */
function wrapped(label: string, ids: readonly string[]): string[] {
  const lines: string[] = [];
  let line = `  ${label}`;
  for (const id of ids) {
    if (line.length + id.length + 1 > WIDTH) {
      lines.push(line);
      line = `  ${label}`;
    }
    line += ` ${id}`;
  }
  lines.push(line);
  return lines;
}

/** A list a slot carries: its name, where its previous version is remembered, its ids. */
interface List {
  name: string;
  under: string;
  ids: readonly string[];
}

/**
 * The lists a slot carries, each written against its own previous version: options, held values
 * and book spells against the same key's. `spells.taken` is never the slot's own `chosen`, so it is
 * kept as `pool`, taken and chosen together (sorted, so its order is not pinned), against the
 * previous slot of the same spell list (a book's prepared spells apart): the pool hardly changes,
 * and `taken` is the pool without `chosen`.
 */
function lists(slot: ChoiceSlot): List[] {
  const out: List[] = [];
  if (slot.spells === undefined || slot.options.length > 0) {
    out.push({
      name: 'options',
      under: `options ${slot.key}`,
      ids: slot.options.map((o) => o.id),
    });
  }
  if (slot.replace !== undefined) {
    out.push({ name: 'held', under: `held ${slot.key}`, ids: slot.replace.held });
  }
  if (slot.spells !== undefined) {
    const pool = [...slot.spells.taken, ...slot.chosen].sort();
    out.push({
      name: 'pool',
      under: `pool ${slot.spells.lists.join('+')}${slot.spells.from === undefined ? '' : ' book'}`,
      ids: pool,
    });
  }
  if (slot.spells?.from !== undefined) {
    out.push({ name: 'from', under: `from ${slot.key}`, ids: slot.spells.from });
  }
  return out;
}

/** What the lines written so far held: each key's fixed fields and head, each list's last ids. */
interface Memory {
  fixed: Map<string, string>;
  heads: Map<string, string>;
  lists: Map<string, readonly string[]>;
}

const copyOf = (m?: Memory): Memory => ({
  fixed: new Map(m?.fixed),
  heads: new Map(m?.heads),
  lists: new Map(m?.lists),
});

/** What a slot's choice is, the same at every level: written on a key's first line only. */
function fixedFields(slot: ChoiceSlot): string {
  const replace = slot.choice.replace === undefined ? '' : ` replace:${slot.choice.replace}`;
  return [
    `${slot.choice.gives}${replace}`,
    // The key starts with the feature's id; only another one is worth a word.
    ...(slot.key.startsWith(`${slot.feature.id}/`) ? [] : [`feature=${slot.feature.id}`]),
    ...(slot.rest === undefined ? [] : [`rest=${slot.rest}`]),
    ...(slot.each === undefined ? [] : [`each=${slot.each}`]),
    ...(slot.spells === undefined ? [] : [`list=${slot.spells.lists.join('+')}`]),
  ].join(' ');
}

/**
 * What a slot asks at this level: the count, the swap, the highest spell level, the lists' counts
 * (`spells.taken`'s count is the pool's without `chosen`).
 */
function slotHead(slot: ChoiceSlot, now: readonly List[]): string {
  return [
    `wanted=${slot.wanted}`,
    ...(slot.replace === undefined
      ? []
      : [`swap=${slot.replace.chosen === null ? 'none' : slot.replace.chosen.join('>')}`]),
    ...(slot.spells === undefined ? [] : [`max=${slot.spells.maxLevel}`]),
    ...now.map((l) => `${l.name}=${l.ids.length}`),
  ].join(' ');
}

/** Per list, what was added (`+`) and dropped (`-`) since its last version, or it reordered. */
function deltaLines(now: readonly List[], memory: Memory): string[] {
  return now.flatMap(({ name, under, ids }) => {
    const was = memory.lists.get(under) ?? [];
    memory.lists.set(under, ids);
    const added = ids.filter((id) => !was.includes(id));
    const dropped = was.filter((id) => !ids.includes(id));
    if (added.length === 0 && dropped.length === 0) {
      return ids.join() === was.join() ? [] : wrapped(`${name} order`, ids);
    }
    return [
      ...(added.length > 0 ? wrapped(`${name} +`, added) : []),
      ...(dropped.length > 0 ? wrapped(`${name} -`, dropped) : []),
    ];
  });
}

/**
 * Writes slots as lines: `L<level>` (`LC` for creation), the key, its fixed fields in brackets
 * when they are new, the head, then the full `chosen` and each list's changes. A slot that holds
 * nothing and reads as its key's previous line is `L<level> = <key>`.
 */
function slotLines(slots: readonly ChoiceSlot[], memory: Memory): string[] {
  const out: string[] = [];
  for (const slot of slots) {
    const now = lists(slot);
    const head = slotHead(slot, now);
    const fixed = fixedFields(slot);
    const newFixed = memory.fixed.get(slot.key) !== fixed;
    const same = !newFixed && memory.heads.get(slot.key) === head;
    memory.fixed.set(slot.key, fixed);
    memory.heads.set(slot.key, head);
    const deltas = deltaLines(now, memory);
    const level = `L${slot.at ?? 'C'}`;
    if (same && deltas.length === 0 && slot.chosen.length === 0) {
      out.push(`${level} = ${slot.key}`);
      continue;
    }
    out.push(`${level} ${slot.key}${newFixed ? ` [${fixed}]` : ''} ${head}`);
    if (slot.chosen.length > 0) out.push(...wrapped('chosen', slot.chosen));
    out.push(...deltas);
  }
  return out;
}

/** The built character's start; its choices and swaps are the slots' `chosen` and `swap`. */
function buildLine(c: Character): string {
  const abilities = Object.entries(c.abilities)
    .map(([a, n]) => `${a}=${n}`)
    .join(' ');
  // Runs of one class as `class×n`.
  const runs: [string, number][] = [];
  for (const { class: cls } of c.levels) {
    const last = runs[runs.length - 1];
    if (last?.[0] === cls) last[1]++;
    else runs.push([cls, 1]);
  }
  const classes = runs.map(([cls, n]) => (n === 1 ? cls : `${cls}×${n}`)).join(',');
  return `build ${c.species} ${c.background} ${abilities} classes=${classes}`;
}

/**
 * Every level's slots in order, then the rest choices before and after a Long Rest. `seen` gets
 * what each key's line held after level 1, for the level-1 copy to be written against.
 */
function everyLines(c: Character, r: Rules, withRest: boolean, seen?: Memory): string[] {
  const prev = copyOf(seen);
  const out: string[] = [];
  for (const at of [null, ...c.levels.map((_, i) => i + 1)]) {
    out.push(...slotLines(levelOptions(c, r, at), prev));
    if (at === 1 && seen !== undefined) Object.assign(seen, copyOf(prev));
  }
  if (withRest) {
    out.push('── rest', ...slotLines(restOptions(c, r), prev));
    out.push('── after a rest', ...slotLines(restOptions(rested(c), r), prev));
  }
  return out;
}

/** The character after a Long Rest that changed every rest choice to other values. */
function rested(c: Character): Character {
  const level = c.levels.length;
  const changed: NonNullable<Character['rested']> = {};
  for (const slot of restOptions(c, rules)) {
    const others =
      slot.spells !== undefined
        ? slot.chosen.map((id) => `${id}-rested`)
        : slot.options.map((o) => o.id).filter((id) => !slot.chosen.includes(id));
    changed[slot.key] = { level, values: others.slice(0, Math.max(slot.chosen.length, 1)) };
  }
  return { ...c, rested: changed };
}

const file = (group: string) => `./__snapshots__/options/${group.replace(/[ ,]+/g, '-')}.txt`;

// ── the builds ──────────────────────────────────────────────────────────────────────────────

const CLASSES = [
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
];
const SPECIES = [
  'dragonborn',
  'dwarf',
  'elf',
  'gnome',
  'goliath',
  'halfling',
  'human',
  'orc',
  'tiefling',
];
const BACKGROUNDS = ['acolyte', 'criminal', 'sage', 'soldier'];

const single = CLASSES.map((cls, i) => ({
  name: cls,
  c: build(
    Array<string>(20).fill(cls),
    SPECIES[i % SPECIES.length]!,
    BACKGROUNDS[i % 4]!,
    STANDARD,
  ),
}));

const mixes = [
  {
    name: 'wizard and warlock',
    classes: Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 'wizard' : 'warlock')),
  },
  {
    name: 'paladin then sorcerer',
    classes: [...Array<string>(2).fill('paladin'), ...Array<string>(18).fill('sorcerer')],
  },
  {
    name: 'cleric, ranger and rogue',
    classes: [
      ...Array<string>(5).fill('cleric'),
      ...Array<string>(5).fill('ranger'),
      ...Array<string>(10).fill('rogue'),
    ],
  },
  { name: 'fighter then wizard', classes: ['fighter', ...Array<string>(4).fill('wizard')] },
  {
    name: 'bard, druid, monk and barbarian',
    classes: [
      'bard',
      'bard',
      'druid',
      'druid',
      'monk',
      'monk',
      'barbarian',
      'barbarian',
      'bard',
      'druid',
    ],
  },
].map(({ name, classes }, i) => ({
  name,
  c: build(classes, SPECIES[(i + 3) % SPECIES.length]!, BACKGROUNDS[(i + 1) % 4]!, STRONG),
}));

const weak = {
  name: 'weak fighter',
  c: build(Array<string>(12).fill('fighter'), 'human', 'soldier', WEAK),
};

const all = [...single, ...mixes, weak];

/**
 * The SRD data with what it does not have yet: feats needing an ability score, a growing choice
 * without swaps, a book choice naming no spellbook, a language list, a creation choice of leveled
 * spells (no class casts them) and a list choice of something else.
 */
function edgeRules(): Rules {
  const data = structuredClone(srd52());
  data.feats.find((f) => f.id === 'grappler')!.requires = { ability: { str: 13 } };
  data.feats.find((f) => f.id === 'archery')!.requires = { ability: { dex: 20, str: 13 } };
  const fighter = data.classes.find((c) => c.id === 'fighter')!;
  const mastery = fighter.features.find((f) => f.id === 'fighter-weapon-mastery')!.choices[0]!;
  mastery.replace = undefined;
  const wizard = data.classes.find((c) => c.id === 'wizard')!;
  const prepared = wizard.features
    .find((f) => f.id === 'wizard-spellcasting')!
    .choices.find((c) => c.id === 'spells')!;
  prepared.from = { book: 'wizard-spellcasting/nope' };
  const origin = data.creation[0]!;
  origin.choices[0]!.from = { list: ['elvish', 'dwarvish', 'nope'] };
  origin.choices.push(
    {
      id: 'odd-spells',
      name: { en: 'Odd spells' },
      count: 1,
      gives: 'spell',
      from: { spells: 'wizard', level: 'leveled' },
    },
    {
      id: 'odd-list',
      name: { en: 'Odd list' },
      count: 2,
      gives: 'skill',
      from: { list: ['a', 'b'] },
    },
  );
  return loadRules([data]);
}

/** The lines as a file's text; a line over 300 chars fails here, before the snapshot. */
function text(lines: string[]): string {
  expect(lines.filter((l) => l.length > 300)).toEqual([]);
  return `${lines.join('\n')}\n`;
}

describe('choice slots characterisation', () => {
  it.each(all)('offers $name the same slots at every level and rest', async ({ name, c }) => {
    const seen = copyOf();
    const lines = [buildLine(c), ...everyLines(c, rules, true, seen)];
    if (single.some((s) => s.c === c)) {
      // A level-1 copy, written against the full build's lines up to level 1.
      const one = { ...c, levels: c.levels.slice(0, 1) };
      lines.push('── a level-1 copy', ...everyLines(one, rules, false, seen));
    }
    await expect(text(lines)).toMatchFileSnapshot(file(name));
  });

  it('offers the same slots for data the SRD does not have', async () => {
    const edge = edgeRules();
    const built = [
      build(Array<string>(8).fill('fighter'), 'human', 'soldier', STANDARD, edge),
      build(Array<string>(8).fill('fighter'), 'human', 'soldier', WEAK, edge),
      build(Array<string>(4).fill('wizard'), 'elf', 'sage', STANDARD, edge),
    ];
    const lines = built.flatMap((c) => [buildLine(c), ...everyLines(c, edge, false)]);
    await expect(text(lines)).toMatchFileSnapshot(file('edge rules'));
  });
});

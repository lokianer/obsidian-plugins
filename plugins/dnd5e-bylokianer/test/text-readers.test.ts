// Characterisation of the text readers (code quality Q2, task 4): pinned on the code as it was
// before `tokenize`, `readRow`, `fieldBlock`, `entries`, `parseDeckNote`, `levelProblems` and
// `applyInventory` were split up. The snapshots hold hand-written, odd input on purpose, one file
// per reader under `__snapshots__/text-readers/`; edits are pinned as the lines they change.
// Example notes come from the frozen copy (test/fixtures/frozen), so editing the example vault
// changes nothing here.

import { type Character, loadRules, srd52 } from '@obsidian-plugins/rules';
import { describe, expect, it } from 'vitest';

import { readCombat } from '../src/battle/table';
import { applyInventory, type Belongings } from '../src/character/inventory-note';
import { levelDraft, levelProblems, type LevelDraft } from '../src/character/level-up';
import { readCharacter } from '../src/character/note';
import { parseDeckNote } from '../src/deck/note';
import { parseFormula } from '../src/dice/formula';
import { addEntry, type BlockResult, removeEntry, setEntryField } from '../src/npc/block-edit';
import { fieldBlock, frontmatterRange, splitLines } from '../src/yaml/lines';
import { loadFrozenVault, readFrozenNote } from './fixture';

const rules = loadRules([srd52()]);

const file = (name: string) => `./__snapshots__/text-readers/${name}.snap`;

/** A frozen party member's frontmatter, by name. */
const partyFm = (name: string) =>
  loadFrozenVault().find((n) => n.path === `Silverstadt/Party/${name}.md`)?.frontmatter;

// ── tokenize, through parseFormula ──────────────────────────────────────────────────────────

describe('tokenize through parseFormula', () => {
  const dice = (count: number, sides: number, keep: unknown = null) => ({
    kind: 'dice',
    count,
    sides,
    keep,
  });
  const num = (value: number) => ({ kind: 'number', value });

  it('reads the formulas the plugin accepts', () => {
    expect(parseFormula('2d6+3')).toEqual({
      kind: 'op',
      op: '+',
      left: dice(2, 6),
      right: num(3),
    });
    expect(parseFormula('d%')).toEqual(dice(1, 100));
    expect(parseFormula('4d6kh3')).toEqual(dice(4, 6, { mode: 'kh', n: 3 }));
    expect(parseFormula('2d20k1')).toEqual(dice(2, 20, { mode: 'kh', n: 1 }));
    expect(parseFormula('3×2')).toEqual({ kind: 'op', op: '*', left: num(3), right: num(2) });
    expect(parseFormula('5−d4')).toEqual({ kind: 'op', op: '-', left: num(5), right: dice(1, 4) });
    expect(parseFormula('(1d8)*2')).toEqual({
      kind: 'op',
      op: '*',
      left: { kind: 'group', inner: dice(1, 8) },
      right: num(2),
    });
  });

  it('refuses what is no formula', () => {
    for (const bad of ['4d6kh5', '0d6', 'd1', '2d6x', '4d6kq1']) {
      expect(parseFormula(bad), bad).toBeNull();
    }
  });

  it('reads odd text the way it always did', async () => {
    const inputs = [
      '',
      '   ',
      '\t2d6\t+\t3\t',
      '2 d 6 + 3',
      '2D6',
      'W20',
      'w%',
      'd%',
      '4d6kl1',
      '4d6dh1',
      '4d6dl1',
      '4d6k',
      '4d6k0',
      '4d6dl4',
      '4d6dl5',
      '4d6KH3',
      '100d6',
      '101d6',
      'd1000',
      'd1001',
      'd2',
      'd00',
      '00d6',
      '007',
      '1+',
      '+1',
      '-d4',
      '--1',
      '1--1',
      '1−−1',
      '((1))',
      '(1',
      '1)',
      '()',
      '2×3×4',
      '10/3',
      '10/0',
      '2d6+3 adv',
      'd20+5 vorteil',
      'W20 Nachteil',
      'd20 dis',
      '2d6 adv',
      'd20 ADV',
      'd20 adv adv',
      '٣',
      '1ß',
      'ä',
      '2d6\r\n+3',
      '99999999999999999999',
      '1d6kh2+2d8dl1*(3−1)',
    ];
    await expect(
      Object.fromEntries(inputs.map((i) => [JSON.stringify(i), parseFormula(i)])),
    ).toMatchFileSnapshot(file('tokenize'));
  });
});

// ── readRow, through readCombat ─────────────────────────────────────────────────────────────

describe('readRow through readCombat', () => {
  const table = (...rows: string[]) =>
    [
      '## Combat',
      '',
      'Round 2 · Turn: Owlbear',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      ...rows,
      '',
    ].join('\n');

  it('reads condition cells, init, AC and hit points', () => {
    const read = readCombat(
      table(
        '| 18 | [[Sable]] | 5 / 20 + 3 | 15 | concentration, defeated, poisoned (3), down ✓✓✗ |',
        '| — | Owlbear 2 | 0/59 | — | dead |',
        '| abc | Wolf | 7/11 | abc | |',
      ),
    );
    expect(read?.rows).toEqual([
      {
        init: 18,
        id: 'Sable',
        hp: 5,
        maxHp: 20,
        temp: 3,
        ac: 15,
        conditions: [{ name: 'poisoned', rounds: 3 }],
        concentration: true,
        saves: { ok: 2, fail: 1 },
      },
      {
        init: null,
        id: 'Owlbear 2',
        hp: 0,
        maxHp: 59,
        temp: 0,
        ac: null,
        conditions: [],
        concentration: false,
        saves: { ok: 0, fail: 3 },
      },
      {
        init: null,
        id: 'Wolf',
        hp: 7,
        maxHp: 11,
        temp: 0,
        ac: NaN,
        conditions: [],
        concentration: false,
        saves: { ok: 0, fail: 0 },
      },
    ]);
  });

  it('reads odd rows the way it always did', async () => {
    const rows = [
      '| 12 | Goblin | -3/7 | 13 | |',
      '| 12.5 | Goblin | 3/7 | 13 | |',
      '| -2 | Goblin | 3 / 7 +0 | 13 | |',
      '| +4 | Goblin | 3/7 + 12abc | 13 | |',
      '| 1e1 | Goblin | 3/7 | 1e1 | |',
      '|  | Goblin | 3/7 |  | |',
      '| 5 | Goblin | 3/7',
      '| 5 | Goblin',
      '| 5 | Goblin | x/7 | 12 | |',
      '| 5 | Goblin | 3/7x | 12 | |',
      '| 5 | [[Goblin|Grunt]] 2 | 3/7 | 12 | |',
      '| 5 | [[Gob]] [[Lin]] | 3/7 | 12 | |',
      '| 5 | Hexe Ärgerlich ß | 3/7 | 12 | |',
      '| 5 | Goblin | 3/7 | 12 | prone,,  , stunned (2) ,  ,restrained(4)|',
      '| 5 | Goblin | 3/7 | 12 | charmed ( 2 ), frightened (x), (3) |',
      '| 5 | Goblin | 3/7 | 12 | down, down ✓, down ✗✗✗✗, dead, concentration, concentration |',
      '| 5 | Goblin | 3/7 | 12 | Concentration, Defeated, Dead, Down ✓ |',
      '| 5 | Goblin | 3/7 | 12 | downed, deadly, defeated (1) |',
      '| 5 | Gob\\|lin | 3/7 | 12 | a\\|b (2) |',
      '\t| 5 | Goblin | 3/7 | 12 | |\t',
      '| 5 | Goblin | 3/7 | 12 | | extra | cells |',
      '|---|---|---|---|---|',
      '| 5 | Goblin | 3/7 | 12 | vergiftet (3), betäubt |\r',
    ];
    const out = rows.map((row) => readCombat(table(row))?.rows);
    await expect(
      Object.fromEntries(rows.map((r, i) => [JSON.stringify(r), out[i]])),
    ).toMatchFileSnapshot(file('read-row'));
  });
});

// ── fieldBlock ──────────────────────────────────────────────────────────────────────────────

describe('fieldBlock', () => {
  const read = (body: string[], field = 'relations') => {
    const lines = ['---', ...body, '---'];
    const range = frontmatterRange(lines);
    if (range === null) throw new Error('no frontmatter');
    return fieldBlock(lines, range, field);
  };

  it('names why a block cannot be edited', () => {
    expect(read(['relations:', '    A: 1', '  B: 2', '\tC: 3'])).toMatchObject({
      reason: 'indent',
    });
    expect(read(['relations:', '\tA: 1', '  B: 2'])).toMatchObject({ reason: 'tabs' });
    expect(read(['relations:', '  - A', '  B: 2'])).toMatchObject({ reason: 'not-a-map' });
    const dup = read(['relations:', '  A: 1', '  A: 2']);
    expect(dup.kind).toBe('block');
    if (dup.kind === 'block') {
      expect(dup.entries.map((e) => e.unsupported)).toEqual(['duplicate', 'duplicate']);
    }
  });

  it('reads odd frontmatter the way it always did', async () => {
    const cases: Record<string, string[]> = {
      missing: ['other: 1'],
      empty: [],
      'empty flow': ['relations: {}'],
      flow: ['relations: {A: 1}'],
      'flow list': ['relations: [a]'],
      'block scalar': ['relations: |', '  text'],
      folded: ['relations: >-', '  text'],
      anchor: ['relations: &x', '  A: 1'],
      alias: ['relations: *x'],
      tag: ['relations: !!map', '  A: 1'],
      scalar: ['relations: 5'],
      quoted: ['relations: "x"'],
      tilde: ['relations: ~', '  A: 1'],
      null: ['relations: null', '  A: 1'],
      'key only': ['relations:'],
      'key then other': ['relations:', 'next: 1'],
      'duplicate key': ['relations:', '  A: 1', 'relations:', '  B: 2'],
      plain: ['relations:', '  A: 1', '  B: 2'],
      'plain no value': ['relations:', '  A:', '  B:'],
      'trailing comment': ['relations: # note', '  A: 1 # one'],
      'comments and blanks': ['relations:', '  # c', '', '  A: 1', '', '  # d', '  B: 2', ''],
      structured: ['relations:', '  A:', '    value: 3', '    why: because'],
      'structured why first': ['relations:', '  A:', '    why: because', '    value: 3'],
      'structured twice': ['relations:', '  A:', '    value: 3', '    value: 4'],
      'structured other': ['relations:', '  A:', '    value: 3', '    note: x'],
      'structured uneven': ['relations:', '  A:', '    value: 3', '     why: x'],
      'structured flow': ['relations:', '  A:', '    value: {x: 1}'],
      'structured scalar child': ['relations:', '  A:', '    - x'],
      'inline and nested': ['relations:', '  A: 1', '    deeper: 2'],
      'entry flow': ['relations:', '  A: {x: 1}'],
      'entry block scalar': ['relations:', '  A: |', '    x'],
      'entry anchor': ['relations:', '  A: &a 1'],
      'entry tag': ['relations:', '  A: !t 1'],
      'not a key line': ['relations:', '  just words'],
      'dash at indent': ['relations:', '  - A: 1'],
      'dash bare': ['relations:', '  -'],
      'indent then deeper': ['relations:', '  A: 1', '    B: 2'],
      'under-indent': ['relations:', '    A: 1', '  B: 2'],
      'tab late': ['relations:', '  A: 1', '\tB: 2'],
      'tab after spaces': ['relations:', '  A: 1', '  \tB: 2'],
      'tab in comment line': ['relations:', '\t# c', '  A: 1'],
      'quoted keys': ['relations:', '  "Sable Thorn": 3', "  'Wren': 2"],
      'duplicate quoted': ['relations:', '  "A": 1', '  A: 2', '  A: 3'],
      umlaut: ['relations:', '  Hexe Ärger: 3', '  Fuß: 2', '  Größe:'],
      'key with colon': ['relations:', '  "A: B": 3'],
      unterminated: ['relations:', '  "A: 3'],
      'value trailing junk': ['relations:', '  A: "x" y'],
      'last entry trailing blanks': ['relations:', '  A: 1', '', '', 'other: 2'],
      'entry then dash at zero': ['relations:', '  A: 1', '- x'],
      'dash zero first': ['relations:', '- x'],
      'other field': ['relations:', '  A: 1', 'secret:', '  B: 2'],
    };
    const out: Record<string, unknown> = {};
    for (const [name, body] of Object.entries(cases)) {
      out[name] = read(body, name === 'other field' ? 'secret' : 'relations');
    }
    await expect(out).toMatchFileSnapshot(file('field-block'));
  });

  it('works on CRLF and BOM notes through splitLines', async () => {
    const text = '\uFEFF---\r\nrelations:\r\n  A: 1\r\n  B:\r\n    value: 2\r\n---\r\nbody';
    const split = splitLines(text);
    const range = frontmatterRange(split.lines);
    expect(range).not.toBeNull();
    await expect(fieldBlock(split.lines, range!, 'relations')).toMatchFileSnapshot(
      file('field-block-crlf-bom'),
    );
  });
});

// ── entries, through addEntry / removeEntry / setEntryField ─────────────────────────────────

describe('entries through the block edits', () => {
  const wrap = (body: string[]) =>
    ['# Note', '', '```dnd5e-statblock', ...body, '```', 'after'].join('\n');
  /**
   * A block edit as the lines it changes: `@<line>` where the first change is, then the lines it
   * drops (`-`) and adds (`+`), each as JSON so a `\r` shows; a refusal as its JSON.
   */
  const changed = (before: string, result: BlockResult) => {
    if (!result.ok) return `refused ${JSON.stringify(result.refusal)}`;
    const a = before.split('\n');
    const b = result.text.split('\n');
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let end = 0;
    while (
      end < a.length - start &&
      end < b.length - start &&
      a[a.length - 1 - end] === b[b.length - 1 - end]
    ) {
      end++;
    }
    if (start === a.length && start === b.length) return 'unchanged';
    return [
      `@${start + 1}`,
      ...a.slice(start, a.length - end).map((l) => `- ${JSON.stringify(l)}`),
      ...b.slice(start, b.length - end).map((l) => `+ ${JSON.stringify(l)}`),
    ];
  };
  const bodies: Record<string, string[]> = {
    'no key': ['name: X', 'hp: 5'],
    'empty key': ['name: X', 'actions:'],
    'key and next key': ['actions:', 'hp: 5'],
    'one item': ['actions:', '  - name: Slam', '    desc: Hits.'],
    'two items': [
      'actions:',
      '  - name: Slam',
      '    desc: Hits.',
      '  - name: Bite',
      '    desc: "Bites: 1d4"',
    ],
    'unindented dashes': [
      'actions:',
      '- name: Slam',
      '  desc: Hits.',
      '- name: Bite',
      '  desc: Bites.',
      'hp: 5',
    ],
    'mixed indent': [
      'actions:',
      '  - name: Slam',
      '    desc: Hits.',
      '    - name: Odd',
      '  - name: Bite',
    ],
    'item without name': ['actions:', '  - desc: Nameless', '  - name: Bite'],
    'item with flow': [
      'actions:',
      '  - name: Slam',
      '    desc: |',
      '      Block',
      '  - name: Bite',
    ],
    'fields out of order': ['actions:', '  - desc: First', '    name: Slam'],
    'dash only line': ['actions:', '  -', '    name: Slam'],
    'blank lines inside': ['actions:', '  - name: Slam', '', '    desc: Hits.', '', '', 'hp: 5'],
    'trailing blanks': ['actions:', '  - name: Slam', '', '', ''],
    'text before items': ['actions:', '  text', '  - name: Slam'],
    'key with comment': ['actions: # c', '  - name: Slam'],
    'key like prefix': ['actions_extra:', '  - name: Nope', 'actions:', '  - name: Slam'],
    'indented key': ['  actions:', '    - name: Slam'],
    umlauts: ['actions:', '  - name: Prüfung ß', '    desc: Größe Ärger'],
    'quoted names': ['actions:', "  - name: 'It''s'", '    desc: "a \\"b\\""'],
    tabs: ['actions:', '\t- name: Slam', '\t  desc: Hits.'],
    'name with token twice': ['actions:', '  - name: Slam Slam', '    desc: Slam'],
  };

  it('edits every list shape the way it always did', async () => {
    const out: Record<string, unknown> = {};
    for (const [name, body] of Object.entries(bodies)) {
      const note = wrap(body);
      for (const crlf of [false, true]) {
        const text = crlf ? note.replace(/\n/g, '\r\n') : note;
        const open = 2;
        const results: Record<string, BlockResult> = {
          addActions: addEntry(text, open, 'actions', 'New', 'Added: 1d6'),
          addTraits: addEntry(text, open, 'traits', 'Trait', 'T'),
          remove0: removeEntry(text, open, 'actions', 0, 'Slam'),
          remove1: removeEntry(text, open, 'actions', 1, 'Bite'),
          remove5: removeEntry(text, open, 'actions', 5, 'x'),
          removeWrong: removeEntry(text, open, 'actions', 0, 'Nope'),
          setName: setEntryField(text, open, 'actions', 0, 'name', 'Slam', 'Strike'),
          setDesc: setEntryField(text, open, 'actions', 0, 'desc', 'Hits.', 'Hits: hard'),
          setDescMissing: setEntryField(text, open, 'actions', 1, 'desc', '', 'Added'),
          setDescMissingExpect: setEntryField(text, open, 'actions', 0, 'desc', 'x', 'Added'),
          setBite: setEntryField(text, open, 'actions', 1, 'name', 'Bite', 'Nip'),
          setOut: setEntryField(text, open, 'actions', 9, 'name', 'x', 'y'),
          setNoKey: setEntryField(text, open, 'reactions', 0, 'name', 'x', 'y'),
        };
        out[`${name}${crlf ? ' (CRLF)' : ''}`] = Object.fromEntries(
          Object.entries(results).map(([op, result]) => [op, changed(text, result)]),
        );
      }
    }
    await expect(out).toMatchFileSnapshot(file('block-edits'));
  });

  it('works on the example stat block with every list key', async () => {
    const aldric = readFrozenNote('Silverstadt/Factions/Order of the Lantern/Aldric Thane.md');
    const out: Record<string, unknown> = {};
    for (const key of [
      'traits',
      'actions',
      'bonus_actions',
      'reactions',
      'legendary_actions',
    ] as const) {
      const open = aldric.split('\n').findIndex((l) => l.startsWith('```dnd5e'));
      out[key] = { add: changed(aldric, addEntry(aldric, open, key, 'N', 'D')) };
    }
    await expect(out).toMatchFileSnapshot(file('block-edits-example'));
  });
});

// ── parseDeckNote ───────────────────────────────────────────────────────────────────────────

describe('parseDeckNote', () => {
  it('reads every note of the frozen example notes', async () => {
    const out: Record<string, unknown> = {};
    for (const note of loadFrozenVault()) {
      out[note.path] = parseDeckNote(readFrozenNote(note.path));
    }
    await expect(out).toMatchFileSnapshot(file('deck-examples'));
  });

  it('reads odd deck notes the way it always did', async () => {
    const notes: Record<string, string> = {
      empty: '',
      blank: '  \n\n',
      'no list': '# Deck\nplain',
      'frontmatter only': '---\ntype: deck\n---\n',
      'unclosed frontmatter': '---\ntype: deck\n- [ ] A\n',
      'list in frontmatter': '---\n- [ ] Hidden\n---\n- [ ] Seen',
      plain: '- [ ] A\n- [x] B\n- [X] C',
      'other bullets': '* [ ] A\n+ [x] B\n  - [ ] Nested',
      effects: '- [ ] A — does a thing\n- [ ] B — \n- [ ] C —d\n- [ ] D - hyphen\n- [ ] — only',
      'effect twice': '- [ ] A — one — two',
      continued: '- [ ] A — start\n  more\n   more still\n\n  after blank\n- [ ] B',
      'continued first': '- [ ] A\n  only continuation\n    \n  x',
      'stops at text': '- [ ] A\ntext\n- [ ] B',
      'stops at blank': '- [ ] A\n\n- [ ] B',
      'stops at heading': '- [ ] A\n## Other\n- [ ] B',
      tabs: '- [ ] A\n\tcontinued\n- [ ] B',
      'bad box': '- [] A\n- [-] B\n- [ ]A\n- [ ] ok',
      'trailing space': '- [ ] A   \n- [x]  B  ',
      umlauts: '- [ ] Größe — Ärger muß sein\n- [x] Schlüssel — Öl',
      crlf: '- [ ] A — x\r\n  y\r\n- [x] B\r\n\r\n## Draws\r\n\r\n- drew A\r\n',
      'bom frontmatter': '\uFEFF---\ntype: deck\n---\n- [ ] A',
      draws: '- [ ] A\n\n## Draws\n\n- first\n* second\n+ third\ntext\n  - indented\n',
      'draws upper': '- [ ] A\n##   draws  \n- one',
      'draws stops': '- [ ] A\n## Draws\n- one\n### Next\n- two',
      'draws first': '## Draws\n- one\n- [ ] A',
      'draws empty': '- [ ] A\n## Draws',
      'draws only': '## Draws\n- [ ] item\n- plain',
      'two draws': '## Draws\n- a\n## Draws\n- b',
      'draws bullet empty': '## Draws\n-\n- \n- x',
    };
    await expect(
      Object.fromEntries(Object.entries(notes).map(([k, v]) => [k, parseDeckNote(v)])),
    ).toMatchFileSnapshot(file('deck'));
  });
});

// ── levelProblems ───────────────────────────────────────────────────────────────────────────

describe('levelProblems', () => {
  const party = (name: string): Character => {
    const fm = partyFm(name);
    const c = fm === undefined ? null : readCharacter(structuredClone(fm));
    if (c === null) throw new Error(`no built ${name}`);
    return c;
  };
  const sable = party('Sable Thorn');
  const wren = party('Wren Ashdown');

  it('lists class, level-20 and hp in that order', () => {
    const last = sable.levels.length;
    const draft: LevelDraft = { ...levelDraft(sable, last + 1), class: 'no-such-class', hp: 0 };
    expect(levelProblems(sable, draft, 21, rules)).toEqual(['class', 'level-20', 'hp']);
    const changed: LevelDraft = { ...levelDraft(sable, 2), class: 'fighter', hp: 0 };
    expect(levelProblems(sable, changed, 2, rules).slice(0, 2)).toEqual(['class', 'hp']);
  });

  it('adds later:<n> for an entry after the edited one', async () => {
    const out: Record<string, unknown> = {};
    for (const [who, c] of [
      ['sable', sable],
      ['wren', wren],
    ] as const) {
      for (let at = 1; at <= c.levels.length + 1; at++) {
        const base = levelDraft(c, at);
        const variants: Record<string, LevelDraft> = {
          same: base,
          emptied: { ...base, choices: {}, replace: {} },
          hpLow: { ...base, hp: 0 },
          hpHigh: { ...base, hp: 99 },
          hpFraction: { ...base, hp: 2.5 },
          hpAverage: { ...base, hp: 'average' },
          otherClass: { ...base, class: 'wizard', choices: {}, replace: {} },
          unknownClass: { ...base, class: 'nope' },
          fighter: { ...base, class: 'fighter', choices: {}, replace: {} },
          badReplace: { ...base, replace: { 'x/y': ['a', 'b'] } },
          emptyReplaceNew: { ...base, replace: { 'bard-spellcasting/spells': ['sleep', ''] } },
          emptyReplaceOld: { ...base, replace: { 'bard-spellcasting/spells': ['', 'fear'] } },
          emptyReplaceBoth: { ...base, replace: { 'bard-spellcasting/spells': ['', ''] } },
        };
        for (const [name, draft] of Object.entries(variants)) {
          out[`${who} ${at} ${name}`] = levelProblems(c, draft, at, rules);
        }
      }
    }
    await expect(out).toMatchFileSnapshot(file('level-problems'));
    expect(
      Object.values(out).some((v) => (v as string[]).some((p) => p.startsWith('later:'))),
    ).toBe(true);
    expect(
      Object.values(out).some((v) => (v as string[]).some((p) => p.startsWith('replace:'))),
    ).toBe(true);
    expect(
      Object.values(out).some((v) => (v as string[]).some((p) => p.startsWith('choice:'))),
    ).toBe(true);
  });
});

// ── applyInventory ──────────────────────────────────────────────────────────────────────────

describe('applyInventory', () => {
  const belongings = (b: Partial<Belongings>): Belongings => ({
    items: [],
    coins: {},
    bonuses: [],
    ...b,
  });
  /**
   * What the write did, one item per line: whether it says it changed, the keys after it in order, the
   * keys it removed, then each key it set or changed with its value as JSON.
   */
  const run = (fm: Record<string, unknown>, next: Belongings) => {
    const copy = structuredClone(fm);
    const changed = applyInventory(copy, next);
    const same = (k: string) => k in fm && JSON.stringify(copy[k]) === JSON.stringify(fm[k]);
    const removed = Object.keys(fm).filter((k) => !(k in copy));
    return [
      changed ? 'changed' : 'unchanged',
      `keys=${Object.keys(copy).join(',')}`,
      ...(removed.length > 0 ? [`removed=${removed.join(',')}`] : []),
      ...Object.entries(copy)
        .filter(([k]) => !same(k))
        .map(([k, v]) => `${k}=${JSON.stringify(v)}`),
    ];
  };

  it('writes odd notes the way it always did', async () => {
    const notes: Record<string, Record<string, unknown>> = {
      empty: {},
      'inventory not a list': { inventory: 'sword', coins: { gp: 1 } },
      'inventory map': { inventory: { a: 1 } },
      'coins not a map': { inventory: ['rope'], coins: 5 },
      'coins list': { coins: [1, 2] },
      'bonuses not a list': { bonuses: { to: 'ac' } },
      'bonuses string': { bonuses: 'ac' },
      'null lists': { inventory: null, coins: null, bonuses: null },
      plain: {
        inventory: ['rope', 'dagger'],
        coins: { gp: 5, sp: 2 },
        bonuses: [{ to: 'ac', value: 1 }],
      },
      'hand edited': {
        inventory: ['rope', { item: 'dagger', quantity: '3', equipped: 'yes' }, 5],
        coins: { gp: -5, gold: 3 },
        bonuses: [{ to: 'ac' }, { to: 'str', value: 2, why: 'belt' }],
      },
      own: { inventory: [{ name: 'Lucky coin', text: 'Glitzert', quantity: 2 }] },
      nested: {
        inventory: [
          { item: 'weapon-plus-1', of: 'longsword', bonuses: [{ to: 'ac', value: 1 }, 'x'] },
        ],
      },
      umlauts: { inventory: [{ name: 'Größe ß', text: 'Äußerst' }], coins: { gp: 1 } },
    };
    const nexts: Record<string, Belongings> = {
      same: belongings({}),
      'add rope': belongings({ items: [{ item: 'rope' }] }),
      'add own': belongings({ items: [{ name: 'Lucky coin', text: 'Neu', quantity: 3 }] }),
      equipped: belongings({
        items: [{ item: 'dagger', equipped: true, attuned: true, quantity: 2 }],
      }),
      defaults: belongings({
        items: [{ item: 'rope', quantity: 1, equipped: false, attuned: false, bonuses: [] }],
      }),
      'bonuses in item': belongings({
        items: [
          { item: 'weapon-plus-1', of: 'longsword', bonuses: [{ to: 'ac', value: 2, why: '' }] },
        ],
      }),
      coins: belongings({ coins: { gp: 9, sp: 0, cp: 4 } }),
      'coins zero': belongings({ coins: { gp: 0 } }),
      'coins all': belongings({ coins: { cp: 1, sp: 2, ep: 3, gp: 4, pp: 5 } }),
      bonuses: belongings({
        bonuses: [
          { to: 'ac', value: 3, why: 'shield' },
          { to: 'str', value: 1, why: '' },
        ],
      }),
      everything: belongings({
        items: [{ item: 'rope' }, { item: 'dagger', quantity: 2 }],
        coins: { gp: 2 },
        bonuses: [{ to: 'ac', value: 1, why: 'x' }],
      }),
      reorder: belongings({ items: [{ item: 'dagger' }, { item: 'rope' }] }),
    };
    const out: Record<string, unknown> = {};
    for (const [n, fm] of Object.entries(notes)) {
      for (const [m, next] of Object.entries(nexts)) out[`${n} / ${m}`] = run(fm, next);
    }
    await expect(out).toMatchFileSnapshot(file('apply-inventory'));
  });

  it('writes the example characters', async () => {
    const out: Record<string, unknown> = {};
    for (const name of ['Corin Vale', 'Sable Thorn', 'Wren Ashdown']) {
      const fm = partyFm(name);
      if (fm === undefined) throw new Error(`no ${name}`);
      out[name] = {
        cleared: run(fm, belongings({})),
        extra: run(
          fm,
          belongings({
            items: [{ item: 'rope' }, { item: 'torch', quantity: 5 }],
            coins: { gp: 3 },
          }),
        ),
      };
    }
    await expect(out).toMatchFileSnapshot(file('apply-inventory-examples'));
  });
});

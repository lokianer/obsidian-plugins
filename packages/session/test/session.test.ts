import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  appendToLog,
  removeFromLog,
  carriedLoot,
  findTonight,
  formatLogLine,
  needsNext,
  nextSessionPath,
  nextSessionText,
  parseLog,
  sessionsOf,
  withLoot,
} from '../src/index';

const vault = new URL('../../../examples/vault/', import.meta.url);
const read = (path: string) => readFileSync(new URL(encodeURI(path), vault), 'utf8');
const session14 = read('Silverstadt/Sessions/Session 14 – Bell Square.md');
const template = read('Templates/Session.md');

describe('formatLogLine', () => {
  it('writes time, pair and values with a typographic minus and a dash for none', () => {
    expect(
      formatLogLine({ time: '20:31', from: 'Order', to: 'Court', before: -2, after: -3 }),
    ).toBe('- 20:31 Order → Court: −2 → −3');
    expect(formatLogLine({ time: '09:05', from: 'A', to: 'B', before: null, after: 2 })).toBe(
      '- 09:05 A → B: — → +2',
    );
    expect(formatLogLine({ time: '09:05', from: 'A', to: 'B', before: 0, after: null })).toBe(
      '- 09:05 A → B: 0 → —',
    );
  });
});

describe('appendToLog', () => {
  const line = '- 22:00 Order of the Lantern → The Archivists: +1 → +2';

  it('adds the line after the last log entry, before the next heading', () => {
    const after = appendToLog(session14, line).split('\n');
    const at = after.indexOf(line);
    expect(after[at - 1]).toBe('- 10:55 Order of the Lantern → The Gutter Court: −3 → −2');
    expect(after[at + 1]).toBe('');
    expect(after[at + 2]).toBe('## Loot');
    expect(after.length).toBe(session14.split('\n').length + 1);
  });

  it('opens a [!gm] callout for a secret line, and joins it next time', () => {
    const once = appendToLog(session14, line, { secret: true });
    const twice = appendToLog(once, '- 22:05 A → B: 0 → +1', { secret: true }).split('\n');
    const head = twice.indexOf('> [!gm]', twice.indexOf('## Log'));
    expect(twice.slice(head - 1, head + 3)).toEqual([
      '',
      '> [!gm]',
      `> ${line}`,
      '> - 22:05 A → B: 0 → +1',
    ]);
    // A plain line after the callout leaves a gap so it does not read as part of it.
    const third = appendToLog(twice.join('\n'), '- 22:10 C → D: +1 → 0').split('\n');
    const at = third.indexOf('- 22:10 C → D: +1 → 0');
    expect(third[at - 1]).toBe('');
  });

  it('creates the section when the note has none, and keeps CRLF', () => {
    expect(appendToLog('# Session 15\n', line)).toBe(`# Session 15\n\n## Log\n\n${line}\n`);
    const crlf = '# S\r\n\r\n## Log\r\n\r\n- 19:00 x\r\n';
    expect(appendToLog(crlf, line)).toBe(`# S\r\n\r\n## Log\r\n\r\n- 19:00 x\r\n${line}\r\n`);
  });

  // Pinned as today's code writes them: empty logs, entries, callouts and odd formatting.
  it.each([
    ['an empty note', '', false, '## Log\n\n- 22:00 X → Y: 0 → +1\n'],
    ['an empty note, secret', '', true, '## Log\n\n> [!gm]\n> - 22:00 X → Y: 0 → +1\n'],
    ['no section and no trailing newline', '# S', false, '# S\n\n## Log\n\n- 22:00 X → Y: 0 → +1'],
    [
      'no section, secret',
      '# S\n\nText\n',
      true,
      '# S\n\nText\n\n## Log\n\n> [!gm]\n> - 22:00 X → Y: 0 → +1\n',
    ],
    [
      'an empty section before the next heading',
      '## Log\n\n## Loot\n',
      false,
      '## Log\n\n- 22:00 X → Y: 0 → +1\n\n## Loot\n',
    ],
    ['an empty section, secret', '## Log\n', true, '## Log\n\n> [!gm]\n> - 22:00 X → Y: 0 → +1\n'],
    [
      'entries with blank lines before the next heading',
      '## Log\n- 19:00 a\n\n\n## Loot\n',
      false,
      '## Log\n- 19:00 a\n- 22:00 X → Y: 0 → +1\n\n\n## Loot\n',
    ],
    [
      'entries, secret',
      '## Log\n\n- 19:00 a\n',
      true,
      '## Log\n\n- 19:00 a\n\n> [!gm]\n> - 22:00 X → Y: 0 → +1\n',
    ],
    [
      'a callout to join',
      '## Log\n\n> [!GM]\n> - 19:00 a\n',
      true,
      '## Log\n\n> [!GM]\n> - 19:00 a\n> - 22:00 X → Y: 0 → +1\n',
    ],
    [
      'a callout, then a plain line',
      '## Log\n\n> [!gm]\n> - 19:00 a\n\n',
      false,
      '## Log\n\n> [!gm]\n> - 19:00 a\n\n- 22:00 X → Y: 0 → +1\n\n',
    ],
    [
      'a plain quote, secret',
      '## Log\n\n> a quote\n',
      true,
      '## Log\n\n> a quote\n\n> [!gm]\n> - 22:00 X → Y: 0 → +1\n',
    ],
    [
      'an entry after an indented quote',
      '## log\n  > quote\n- x',
      false,
      '## log\n  > quote\n- x\n- 22:00 X → Y: 0 → +1',
    ],
    [
      'a BOM and CRLF, secret',
      '\uFEFF## Log\r\n- 19:00 a\r\n',
      true,
      '\uFEFF## Log\r\n- 19:00 a\r\n\r\n> [!gm]\r\n> - 22:00 X → Y: 0 → +1\r\n',
    ],
    [
      'a frontmatter block',
      '---\na: 1\n---\n## Log\n',
      false,
      '---\na: 1\n---\n## Log\n\n- 22:00 X → Y: 0 → +1\n',
    ],
    [
      'an indented quote last',
      '## Log\n  > quote\n',
      false,
      '## Log\n  > quote\n\n- 22:00 X → Y: 0 → +1\n',
    ],
    ['a heading only, no newline', '## Log', false, '## Log\n\n- 22:00 X → Y: 0 → +1'],
  ] as const)('writes the same text for %s', (_, text, secret, expected) => {
    expect(appendToLog(text, '- 22:00 X → Y: 0 → +1', { secret })).toBe(expected);
  });
});

describe('parseLog', () => {
  it('reads the relation lines of Session 14 and nothing else there', () => {
    expect(parseLog(session14)).toEqual([
      {
        time: '20:31',
        from: 'Order of the Lantern',
        to: 'The Gutter Court',
        before: -2,
        after: -3,
        secret: false,
      },
      {
        time: '10:46',
        from: 'The Muddled Psalter',
        to: 'The Archivists',
        before: 3,
        after: 4,
        secret: false,
      },
      {
        time: '10:55',
        from: 'Order of the Lantern',
        to: 'The Gutter Court',
        before: -3,
        after: -2,
        secret: false,
      },
    ]);
  });

  it('reads back what appendToLog writes, secret lines marked', () => {
    let text = session14;
    const changes = [
      { time: '22:00', from: 'A', to: 'B', before: null, after: 2 },
      { time: '22:01', from: 'B', to: 'A', before: -1, after: null },
    ];
    text = appendToLog(text, formatLogLine(changes[0]!));
    text = appendToLog(text, formatLogLine(changes[1]!), { secret: true });
    expect(parseLog(text).slice(parseLog(session14).length)).toEqual([
      { ...changes[0], secret: false },
      { ...changes[1], secret: true },
    ]);
  });

  it('accepts a plain hyphen as the minus', () => {
    expect(parseLog('## Log\n- 20:31 A → B: -2 → +3')[0]).toMatchObject({ before: -2, after: 3 });
  });
});

describe('tonight', () => {
  const notes = [
    { path: 'S/Session 13.md', frontmatter: { type: 'session', session: 13, date: '2026-09-10' } },
    {
      path: 'S/Session 14.md',
      frontmatter: { type: 'Session', session: '14', date: '2026-09-24' },
    },
    { path: 'Templates/Session.md', frontmatter: { type: 'session', session: null } },
    { path: 'Notes/x.md', frontmatter: { type: 'npc' } },
  ];

  it('finds the session with the highest number', () => {
    const tonight = findTonight(sessionsOf(notes));
    expect(tonight).toEqual({ path: 'S/Session 14.md', session: 14, date: '2026-09-24' });
    expect(tonight && needsNext(tonight, '2026-10-25')).toBe(true);
    expect(tonight && needsNext(tonight, '2026-09-24')).toBe(false);
    expect(tonight && nextSessionPath(tonight, 15)).toBe('S/Session 15.md');
    expect(findTonight([])).toBeNull();
  });

  it('fills the session template', () => {
    const text = nextSessionText(template, 15, '2026-10-25');
    expect(text).toContain('session: 15');
    expect(text).toContain('date: "2026-10-25"');
    expect(text).toContain('# Session 15 – ');
    expect(nextSessionText(null, 15, '2026-10-25')).toContain('## Log');
  });
});

describe('loot', () => {
  const S14 = '[[Session 14 – Bell Square]]';
  const next = nextSessionText(template, 15, '2026-10-25');

  it('carries the last session’s loot into the new note, marked with its origin', () => {
    const text = withLoot(next, carriedLoot(session14, S14));
    expect(text).toContain(
      [
        '## Loot',
        '',
        '| Item | Who has it |',
        '| --- | --- |',
        `| Mira's calling card, silver edge (from ${S14}) | Orrin |`,
      ].join('\n'),
    );
    // The template's empty placeholder row is gone.
    expect(text).not.toMatch(/^\| \| \|$/m);
  });

  it('keeps an earlier origin and escapes an alias pipe in a table', () => {
    const earlier = [
      '## Loot',
      '',
      '| Item | Who |',
      '| --- | --- |',
      '| Jar (from [[S12]]) | Ilex |',
      '| Rope | Dagny |',
    ].join('\n');
    expect(carriedLoot(earlier, '[[Session 13|S13]]').rows).toEqual([
      '| Jar (from [[S12]]) | Ilex |',
      '| Rope (from [[Session 13\\|S13]]) | Dagny |',
    ]);
  });

  it('carries list items and starts a Loot section where the note has none', () => {
    const loot = carriedLoot('# S\n\n## Loot\n\n- 30 gp\n- Jar (from [[S12]])\n', '[[S13]]');
    expect(loot.items).toEqual(['- 30 gp (from [[S13]])', '- Jar (from [[S12]])']);
    expect(withLoot('# S14\n\n## Log\n', loot)).toBe(
      '# S14\n\n## Log\n\n## Loot\n\n- 30 gp (from [[S13]])\n- Jar (from [[S12]])\n',
    );
  });

  it('starts a table from the previous header where the new Loot section has none', () => {
    const loot = carriedLoot(session14, S14);
    expect(withLoot('## Loot\r\n\r\n## Notes\r\n', loot)).toBe(
      `## Loot\r\n\r\n| Item | Who has it |\r\n| --- | --- |\r\n| Mira's calling card, silver edge (from ${S14}) | Orrin |\r\n\r\n## Notes\r\n`,
    );
  });

  it('leaves the note alone when there is nothing to carry', () => {
    expect(withLoot(next, carriedLoot('# S\n', S14))).toBe(next);
  });

  // Pinned as today's code writes them: templates, sections with and without a table, odd notes.
  it.each([
    [
      'a template with two blank rows, rows and items',
      '# S15\n\n## Loot\n\n| Item | Who has it |\n| --- | --- |\n| | |\n|  |  |\n\n## Notes\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '# S15\n\n## Loot\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n\n- 30 gp (from [[S13]])\n\n## Notes\n',
    ],
    [
      'a heading without a table, rows only',
      '# S15\n\n## Loot\n\nSome words.\n\n## Notes\n',
      {
        header: ['| Thing | Holder |', '| :-- | --: |'],
        rows: ['| Jar (from [[S13]]) | Ilex |'],
        items: [],
      },
      '# S15\n\n## Loot\n\nSome words.\n\n| Thing | Holder |\n| :-- | --: |\n| Jar (from [[S13]]) | Ilex |\n\n## Notes\n',
    ],
    [
      'items only after a table',
      '## Loot\n\n| Item | Who |\n| --- | --- |\n| Rope | Dagny |\n',
      { header: [], rows: [], items: ['- 30 gp (from [[S13]])'] },
      '## Loot\n\n| Item | Who |\n| --- | --- |\n| Rope | Dagny |\n\n- 30 gp (from [[S13]])\n',
    ],
    [
      'a note without a trailing newline',
      '# S15\n\n## Loot',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '# S15\n\n## Loot\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n\n- 30 gp (from [[S13]])',
    ],
    [
      'no Loot heading and no trailing newline',
      '# S15\n\nText',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '# S15\n\nText\n\n## Loot\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n\n- 30 gp (from [[S13]])',
    ],
    [
      'an empty note',
      '',
      { header: [], rows: [], items: ['- 30 gp (from [[S13]])'] },
      '## Loot\n\n- 30 gp (from [[S13]])\n',
    ],
    [
      'a blank last line',
      '# S15\n\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: [] },
      '# S15\n\n## Loot\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n',
    ],
    [
      'a Loot heading inside the frontmatter',
      '---\ntitle: ## Loot\n---\n## Loot\n- old\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '---\ntitle: ## Loot\n---\n## Loot\n- old\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n\n- 30 gp (from [[S13]])\n',
    ],
    [
      'a table followed by text',
      '## Loot\n| A | B |\n|---|---|\n| x | y |\nAfter.\n## Next\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '## Loot\n| A | B |\n|---|---|\n| x | y |\n| Jar (from [[S13]]) | Ilex |\nAfter.\n- 30 gp (from [[S13]])\n## Next\n',
    ],
    [
      'a BOM and CRLF',
      '\uFEFF## loot \r\n\r\n- a\r\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '\uFEFF## loot \r\n\r\n- a\r\n\r\n| Item | Who has it |\r\n| --- | --- |\r\n| Jar (from [[S13]]) | Ilex |\r\n\r\n- 30 gp (from [[S13]])\r\n',
    ],
    [
      'a table without rows and blank lines after it',
      '## LOOT\n\n| Item | Who |\n| --- | --- |\n\n\n## Notes',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: ['- 30 gp (from [[S13]])'] },
      '## LOOT\n\n| Item | Who |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n\n- 30 gp (from [[S13]])\n\n\n## Notes',
    ],
    [
      'a header row without a separator',
      '## Loot\n\n| Item | Who |\n| x | y |\n',
      { header: [], rows: ['| Jar (from [[S13]]) | Ilex |'], items: [] },
      '## Loot\n\n| Item | Who |\n| x | y |\n\n| Item | Who has it |\n| --- | --- |\n| Jar (from [[S13]]) | Ilex |\n',
    ],
  ] as const)('carries the same text for %s', (_, text, loot, expected) => {
    const copy = { header: [...loot.header], rows: [...loot.rows], items: [...loot.items] };
    expect(withLoot(text, copy)).toBe(expected);
  });
});

describe('removeFromLog', () => {
  const note = [
    '# Session 15',
    '',
    '## Log',
    '',
    '- 20:05 Combat begins: [[Ambush]]',
    '- 20:06 Order of the Lantern → The Gutter Court: −2 → −3',
    '- 20:10 Rolled d20+7 → 19 (12, +7)',
    '',
    '> [!gm]',
    '> - 20:12 Rolled d20 → 4',
    '',
    '- 20:20 Combat ends after 3 rounds',
    '',
    '## Loot',
    '- 20:30 Rolled not a log line here',
  ].join('\n');

  it('removes the picked plain lines of ## Log only, tidying blank lines', () => {
    const { text, removed } = removeFromLog(note, (line) => line.startsWith('Combat'));
    expect(removed).toBe(2);
    expect(text).toBe(
      [
        '# Session 15',
        '',
        '## Log',
        '',
        '- 20:06 Order of the Lantern → The Gutter Court: −2 → −3',
        '- 20:10 Rolled d20+7 → 19 (12, +7)',
        '',
        '> [!gm]',
        '> - 20:12 Rolled d20 → 4',
        '',
        '## Loot',
        '- 20:30 Rolled not a log line here',
      ].join('\n'),
    );
    expect(removeFromLog(note, (line) => line.startsWith('Rolled')).removed).toBe(1);
    expect(removeFromLog('# No log', () => true)).toEqual({ text: '# No log', removed: 0 });
  });
});

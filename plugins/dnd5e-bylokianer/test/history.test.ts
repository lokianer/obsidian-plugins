import { appendToLog, formatLogLine, parseLog, sessionsOf } from '@obsidian-plugins/session';
import type { Plugin } from 'obsidian';
import { TFile } from 'obsidian';
import { describe, expect, it, vi } from 'vitest';

import { inCampaign } from '../src/campaign/scope';
import { buildHistory, historyFor } from '../src/factions/history';
import { signed } from '../src/factions/steps';
import { buildWorld } from '../src/factions/world';
import type { T } from '../src/i18n/strings';
import { SessionLog, sessionsWithLines } from '../src/obsidian/session-log';
import { DEFAULT_SETTINGS } from '../src/obsidian/settings';
import type { WorldCache } from '../src/obsidian/world-cache';
import { loadExampleVault, readExampleNote } from './fixture';
import { settle } from './settle';

vi.mock('../src/obsidian/confirm', () => ({ confirm: () => Promise.resolve(true) }));

const world = buildWorld(loadExampleVault());
const F = 'Silverstadt/Factions';
const ORDER = `${F}/Order of the Lantern`;
const COURT = `${F}/The Gutter Court`;
const BENCH = `${COURT}/The Bench`;
const session14 = readExampleNote('Silverstadt/Sessions/Session 14 – Bell Square.md');

describe('buildHistory', () => {
  it('resolves the example vault’s log line to the Order and the Court', () => {
    const history = buildHistory(world, [{ session: 14, entries: parseLog(session14) }]);
    // Newest first: the maintainer's play test eased the feud again at 10:55.
    expect(historyFor(history, ORDER, COURT, 'public')).toEqual([
      { session: 14, time: '10:55', from: ORDER, to: COURT, before: -3, after: -2, secret: false },
      { session: 14, time: '20:31', from: ORDER, to: COURT, before: -2, after: -3, secret: false },
    ]);
  });

  it('keeps secret changes for True mode and orders newest first', () => {
    let text = appendToLog(
      session14,
      formatLogLine({
        time: '22:00',
        from: 'The Bench',
        to: 'Order of the Lantern',
        before: -4,
        after: 4,
      }),
      { secret: true },
    );
    text = appendToLog(
      text,
      formatLogLine({
        time: '22:05',
        from: 'The Bench',
        to: 'Order of the Lantern',
        before: null,
        after: -2,
      }),
    );
    const history = buildHistory(world, [
      { session: 15, entries: parseLog(text) },
      { session: 3, entries: parseLog('## Log\n- 10:00 The Bench → Order of the Lantern: 0 → -1') },
    ]);
    expect(historyFor(history, BENCH, ORDER, 'public').map((h) => [h.session, h.after])).toEqual([
      [15, -2],
      [3, -1],
    ]);
    expect(historyFor(history, BENCH, ORDER, 'true').map((h) => h.after)).toEqual([-2, 4, -1]);
  });

  it('ignores lines whose subject is unknown, keeps dangling targets', () => {
    const history = buildHistory(world, [
      {
        session: 1,
        entries: parseLog(
          '## Log\n- 10:00 Nobody → The Gutter Court: 0 → 1\n- 10:01 The Drowned Choir → The Salt Kings: −2 → −3',
        ),
      },
    ]);
    expect(history.map((h) => h.to)).toEqual(['?The Salt Kings']);
  });
});

type Handler = (...args: unknown[]) => void;

/**
 * The session log against a stand-in app holding the example vault: notes by path with their
 * frontmatter, body and modification time, events fired by hand, reads counted.
 */
function sessionStand() {
  const notes = new Map(
    loadExampleVault().map((n) => [n.path, { ...n, body: readExampleNote(n.path), mtime: 1 }]),
  );
  const handlers = new Map<string, Handler[]>();
  const reads: string[] = [];
  const file = (path: string) => {
    const f = new TFile();
    const note = notes.get(path);
    f.path = path;
    f.basename = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
    f.stat = { ctime: 0, mtime: note?.mtime ?? 0, size: note?.body.length ?? 0 };
    return f;
  };
  const on = (name: string, handler: Handler) => {
    handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    return {};
  };
  const app = {
    vault: {
      on,
      getMarkdownFiles: () => [...notes.keys()].map(file),
      getFileByPath: (path: string) => (notes.has(path) ? file(path) : null),
      process: (f: { path: string }, edit: (text: string) => string) => {
        const note = notes.get(f.path);
        if (note !== undefined) notes.set(f.path, { ...note, body: edit(note.body) });
        return Promise.resolve();
      },
      cachedRead: (f: { path: string }) => {
        reads.push(f.path);
        return Promise.resolve(notes.get(f.path)?.body ?? '');
      },
    },
    metadataCache: {
      on,
      getFileCache: (f: { path: string }) => ({ frontmatter: notes.get(f.path)?.frontmatter }),
    },
  };
  const plugin = {
    app,
    registerEvent: () => undefined,
    register: () => undefined,
  } as unknown as Plugin;
  const worldListeners: (() => void)[] = [];
  const cache = {
    current: world,
    onChange: (listener: () => void) => {
      worldListeners.push(listener);
      return () => undefined;
    },
  } as unknown as WorldCache;
  const t = ((_key: string, vars?: Record<string, string | number>) =>
    `in S${String(vars?.session)}`) as T;
  const log = new SessionLog(
    plugin,
    cache,
    t,
    () => DEFAULT_SETTINGS,
    () => Promise.resolve(),
  );
  const fire = (name: string, ...args: unknown[]) => {
    for (const handler of handlers.get(name) ?? []) handler(...args);
  };
  const rebuildWorld = () => {
    for (const listener of worldListeners) listener();
  };
  return { notes, reads, file, fire, log, rebuildWorld };
}

/** What today's full re-parse of every session note in the campaign gives for a pair. */
function expected(
  notes: ReturnType<typeof sessionStand>['notes'],
  from: string,
  to: string,
): string[] {
  const sessions = sessionsOf(
    [...notes.values()].filter((n) => inCampaign(world.campaign, n.path)),
  );
  const history = buildHistory(
    world,
    sessions.map((s) => ({ session: s.session, entries: parseLog(notes.get(s.path)?.body ?? '') })),
  );
  const v = (x: number | null) => (x === null ? '—' : signed(x));
  return historyFor(history, from, to, 'true').map(
    (h) => `${v(h.before)} → ${v(h.after)} in S${h.session}`,
  );
}

const S14 = 'Silverstadt/Sessions/Session 14 – Bell Square.md';
const S15 = 'Silverstadt/Sessions/Session 15 - How the Fuck did we end here.md';
const PSALTER = `${F}/The Muddled Psalter`;
const ARCHIVISTS = `${F}/The Archivists`;

describe('SessionLog history', () => {
  it('gives the history of a full re-parse, and re-reads only a changed session note', async () => {
    const s = sessionStand();
    s.log.onChange(() => undefined);
    await settle();
    expect(s.log.describe(ORDER, COURT, 'true')).toEqual(expected(s.notes, ORDER, COURT));
    expect(s.log.describe(ORDER, COURT, 'true')).toHaveLength(2);
    expect(s.log.describe(PSALTER, ARCHIVISTS, 'true')).toEqual(
      expected(s.notes, PSALTER, ARCHIVISTS),
    );
    const sessionCount = s.reads.length;
    expect(sessionCount).toBeGreaterThan(1);

    // A body edit of session 14 (a new log line): only that note is read again.
    s.reads.length = 0;
    const note = s.notes.get(S14);
    if (note === undefined) throw new Error('missing fixture note');
    s.notes.set(S14, {
      ...note,
      body: appendToLog(
        note.body,
        formatLogLine({
          time: '23:00',
          from: 'Order of the Lantern',
          to: 'The Gutter Court',
          before: -2,
          after: -4,
        }),
      ),
      mtime: 2,
    });
    s.fire('changed', s.file(S14));
    await settle();
    expect(s.reads).toEqual([S14]);
    expect(s.log.describe(ORDER, COURT, 'true')).toEqual(expected(s.notes, ORDER, COURT));
    expect(s.log.describe(ORDER, COURT, 'true')).toHaveLength(3);

    // A world rebuild with nothing changed in the sessions reads nothing.
    s.reads.length = 0;
    s.rebuildWorld();
    await settle();
    expect(s.reads).toEqual([]);

    // A session note gone: its lines leave the history.
    const withS15 = s.log.describe(PSALTER, ARCHIVISTS, 'true');
    s.notes.delete(S15);
    s.rebuildWorld();
    await settle();
    expect(s.reads).toEqual([]);
    const withoutS15 = s.log.describe(PSALTER, ARCHIVISTS, 'true');
    expect(withoutS15).toEqual(expected(s.notes, PSALTER, ARCHIVISTS));
    expect(withoutS15).toHaveLength(withS15.length - 1);
  });

  it('re-reads a note on its own change event even when its size and time stay the same', async () => {
    const s = sessionStand();
    s.log.onChange(() => undefined);
    await settle();
    // Two hand edits of a value that keep the size, within one tick of a coarse clock (FAT: 2 s).
    for (const [from, to] of [
      ['−3 → −2', '−3 → −1'],
      ['−3 → −1', '−3 → −4'],
    ] as const) {
      const note = s.notes.get(S14);
      if (note === undefined) throw new Error('missing fixture note');
      const body = note.body.replace(
        `10:55 Order of the Lantern → The Gutter Court: ${from}`,
        `10:55 Order of the Lantern → The Gutter Court: ${to}`,
      );
      expect(body).not.toBe(note.body);
      expect(body.length).toBe(note.body.length);
      s.notes.set(S14, { ...note, body });
      s.fire('changed', s.file(S14));
      await settle();
      expect(s.log.describe(ORDER, COURT, 'true')).toEqual(expected(s.notes, ORDER, COURT));
    }
  });
});

describe('removing lines from a session', () => {
  const battle = (time: string) => `- ${time} Combat begins: Goblins`;
  const hand = '- 21:00 The party rests at the inn.';
  const relation = '- 20:00 Order of the Lantern → The Gutter Court: −2 → −3';

  it('lists the sessions with lines, newest first', () => {
    const sessions = [
      { path: S14, session: 14, name: 'Session 14', date: null },
      { path: S15, session: 15, name: 'Session 15', date: null },
    ].map(({ name: _name, ...s }) => s);
    expect(
      sessionsWithLines(
        sessions,
        new Map([
          [S14, 2],
          [S15, 0],
        ]),
      ),
    ).toEqual([{ path: S14, session: 14, name: 'Session 14 – Bell Square', count: 2 }]);
    expect(
      sessionsWithLines(
        sessions,
        new Map([
          [S14, 2],
          [S15, 1],
        ]),
      ).map((s) => s.path),
    ).toEqual([S15, S14]);
  });

  function withLines() {
    const s = sessionStand();
    const note = s.notes.get(S14);
    if (note === undefined) throw new Error('missing fixture note');
    const body = `---
type: session
session: 14
---
## Log
${battle('20:01')}
${relation}
${hand}
${battle('20:02')}
`;
    s.notes.set(S14, { ...note, body });
    return { s, other: s.notes.get(S15)?.body, body };
  }

  it('removes the lines from the session it is given, and only those', async () => {
    const { s, other } = withLines();
    await s.log.removeLines('battle', S14);
    expect(s.notes.get(S14)?.body).toBe(
      `---
type: session
session: 14
---
## Log
${relation}
${hand}
`,
    );
    expect(s.notes.get(S15)?.body).toBe(other);
  });

  it('leaves a session without such lines byte-identical', async () => {
    const { s, body } = withLines();
    await s.log.removeLines('dice', S14);
    expect(s.notes.get(S14)?.body).toBe(body);
  });

  it("without a path works on tonight's session", async () => {
    const s = sessionStand();
    const note = s.notes.get(S15);
    if (note === undefined) throw new Error('missing fixture note');
    const body = ['---', 'type: session', 'session: 15', '---', '## Log', battle('23:00'), ''].join(
      '\n',
    );
    s.notes.set(S15, { ...note, body });
    await s.log.removeLines('battle');
    expect(s.notes.get(S15)?.body).toBe(body.replace(battle('23:00') + '\n', ''));
  });
});

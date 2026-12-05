// @vitest-environment happy-dom
// The plugin's wiring: loading it against a stand-in app registers every command, view, ribbon icon
// and processor of the seven modules, in the ribbon's order.

import './dom';

import { TFile } from 'obsidian';
import { describe, expect, it } from 'vitest';

import { createT } from '../../src/i18n/strings';
import Dnd5ePlugin from '../../src/main';
import { registerCharacters } from '../../src/obsidian/register/character';
import { srd52Spells } from '../../src/spells/data';
import type { SrdSpell } from '../../src/spells/model';
import type { Context } from '../../src/obsidian/register/context';
import { loadExampleVault } from '../fixture';
import { notices } from './obsidian';

const t = createT('en');

/** An app whose every member is a function returning another such object: enough for `onload`. */
function anyApp(): unknown {
  const handler: ProxyHandler<() => void> = {
    get: (_target, key) => (key === 'then' ? undefined : anyApp()),
    apply: () => anyApp(),
  };
  return new Proxy(() => undefined, handler);
}

it('registers every module of the plugin', async () => {
  const plugin = new Dnd5ePlugin(anyApp() as never, {} as never);
  await plugin.onload();
  const registered = (plugin as unknown as { registered: Record<string, unknown> }).registered;
  expect(registered).toMatchInlineSnapshot(`
    {
      "codeBlocks": [
        "dnd5e-statblock",
      ],
      "commands": [
        "show-faction-warnings",
        "show-faction-tensions",
        "open-faction-world",
        "start-next-session",
        "edit-faction-data",
        "open-spellbook",
        "new-spell",
        "open-monster-manual",
        "new-monster",
        "open-deck-of-many-things",
        "new-deck",
        "open-dice",
        "remove-dice-lines",
        "remove-dice-lines-from-session",
        "open-battle-tracker",
        "remove-battle-lines",
        "remove-battle-lines-from-session",
        "new-encounter",
        "convert-statblock",
        "new-npc",
        "new-archetype",
        "new-race",
        "add-statblock",
        "open-character-sheet",
        "new-character",
        "level-up",
      ],
      "editorExtensions": 1,
      "postProcessors": 2,
      "ribbon": [
        "network",
        "book-open",
        "skull",
        "layers",
        "dices",
        "swords",
      ],
      "settingTabs": 1,
      "views": [
        "dnd5e-tensions",
        "dnd5e-faction-world",
        "dnd5e-spellbook",
        "dnd5e-monster-manual",
        "dnd5e-deck",
        "dnd5e-dice",
        "dnd5e-battle",
        "dnd5e-character-sheet",
      ],
    }
  `);
});

describe('the character module registration (characterisation, Q2)', () => {
  const SABLE = 'Silverstadt/Party/Sable Thorn.md';
  const DAGNY = 'Silverstadt/Party/Dagny.md';
  const MIRA = 'Silverstadt/Factions/The Gutter Court/Mira Voss.md';

  /** A stand-in app and plugin that record, in order, what the module registers and does. */
  function stand(srd52: () => readonly SrdSpell[] = srd52Spells) {
    const log: string[] = [];
    const listeners = new Map<string, (...args: unknown[]) => void>();
    const fms = new Map(
      loadExampleVault().map((n) => [n.path, structuredClone(n.frontmatter ?? {})]),
    );
    const files = new Map<string, TFile>();
    const file = (path: string): TFile | null => {
      if (!fms.has(path)) return null;
      const known = files.get(path);
      if (known !== undefined) return known;
      const f = Object.assign(new TFile(), {
        path,
        basename: path.replace(/^.*\//, '').replace(/\.md$/, ''),
      });
      files.set(path, f);
      return f;
    };
    let active: TFile | null = null;
    const on = (source: string) => (name: string, listener: (...args: unknown[]) => void) => {
      log.push(`${source}.on ${name}`);
      listeners.set(`${source}.${name}`, listener);
      return { source, name };
    };
    const app = {
      vault: { getFileByPath: file },
      metadataCache: {
        on: on('metadataCache'),
        offref: (ref: { name: string }) => log.push(`metadataCache.offref ${ref.name}`),
        getFileCache: (f: { path: string }) => ({ frontmatter: fms.get(f.path) }),
      },
      workspace: {
        on: on('workspace'),
        getActiveFile: () => active,
        getLeavesOfType: (type: string) => (log.push(`getLeavesOfType ${type}`), []),
        getLeaf: (where: string) => {
          log.push(`getLeaf ${where}`);
          return {
            setViewState: (state: unknown) => {
              log.push(`setViewState ${JSON.stringify(state)}`);
              return Promise.resolve();
            },
          };
        },
        revealLeaf: () => (log.push('revealLeaf'), Promise.resolve()),
      },
      fileManager: {
        processFrontMatter: (f: { path: string }, edit: (fm: Record<string, unknown>) => void) => {
          const fm = fms.get(f.path) ?? {};
          const before = JSON.stringify(fm);
          edit(fm);
          log.push(
            `processFrontMatter ${f.path}${JSON.stringify(fm) === before ? '' : ' changed'}`,
          );
          return Promise.resolve();
        },
      },
    };
    const views = new Map<string, (leaf: unknown) => unknown>();
    const commands = new Map<
      string,
      { checkCallback?: (checking: boolean) => boolean; callback?: () => void }
    >();
    const plugin = {
      app,
      registerEvent: (ref: { source: string; name: string }) =>
        log.push(`registerEvent ${ref.source}.${ref.name}`),
      registerView: (type: string, factory: (leaf: unknown) => unknown) => {
        log.push(`registerView ${type}`);
        views.set(type, factory);
      },
      addCommand: (command: { id: string; checkCallback?: never; callback?: never }) => {
        log.push(`addCommand ${command.id}`);
        commands.set(command.id, command);
      },
    };
    const ctx = {
      plugin,
      t,
      lang: () => 'en',
      later: { roll: () => undefined },
      openNote: () => undefined,
      indexed: () => Promise.resolve(),
      settings: () => ({ characterFolder: 'Party' }),
    } as unknown as Context;
    registerCharacters(ctx, srd52);
    return {
      log,
      listeners,
      fms,
      file,
      views,
      commands,
      activate: (path: string | null) => (active = path === null ? null : file(path)),
    };
  }
  const settle = () => new Promise((resolve) => window.setTimeout(resolve, 0));

  it('registers its events, view and commands in this order, every event via registerEvent', () => {
    expect(stand().log).toEqual([
      'metadataCache.on changed',
      'registerEvent metadataCache.changed',
      'registerView dnd5e-character-sheet',
      'addCommand open-character-sheet',
      'addCommand new-character',
      'addCommand level-up',
      'workspace.on file-menu',
      'registerEvent workspace.file-menu',
    ]);
  });

  it('writes computed keys only into a built character note whose keys differ', () => {
    const { log, listeners, fms, file } = stand();
    const changed = listeners.get('metadataCache.changed');
    const fire = (path: string, fm: unknown = fms.get(path)) =>
      changed?.(file(path) ?? { path }, '', { frontmatter: fm });
    log.length = 0;
    fire(SABLE);
    fire(MIRA);
    fire('Gone.md', { type: 'character' });
    fire(DAGNY, { type: 'character' });
    // Sable's level written wrong: the next change puts the computed one back.
    const level = fms.get(SABLE)?.level;
    fms.set(SABLE, { ...fms.get(SABLE), level: 1 });
    fire(SABLE);
    expect(log).toEqual([`processFrontMatter ${SABLE} changed`]);
    expect(fms.get(SABLE)?.level).toBe(level);
    expect(level).toBeGreaterThan(1);
  });

  it('opens the sheet from the file menu and the command, only for character notes', async () => {
    const { log, listeners, file, commands, activate } = stand();
    const menu = (path: string) => {
      const titles: string[] = [];
      const clicks: (() => void)[] = [];
      const item = {
        setTitle: (title: string) => (titles.push(title), item),
        setIcon: (icon: string) => (titles.push(icon), item),
        onClick: (click: () => void) => (clicks.push(click), item),
      };
      listeners.get('workspace.file-menu')?.(
        { addItem: (build: (i: typeof item) => void) => build(item) },
        file(path),
      );
      return { titles, clicks };
    };
    log.length = 0;
    expect(menu(MIRA).titles).toEqual([]);
    const sable = menu(SABLE);
    expect(sable.titles).toEqual(['Open character sheet', 'scroll-text']);
    sable.clicks[0]?.();
    await settle();
    const open = commands.get('open-character-sheet')?.checkCallback;
    activate(null);
    expect(open?.(true)).toBe(false);
    activate(MIRA);
    expect(open?.(true)).toBe(false);
    activate(SABLE);
    expect(open?.(true)).toBe(true);
    expect(open?.(false)).toBe(true);
    await settle();
    const level = commands.get('level-up')?.checkCallback;
    expect(level?.(true)).toBe(true);
    activate(MIRA);
    expect(level?.(true)).toBe(false);
    activate(null);
    expect(level?.(true)).toBe(false);
    expect(log).toEqual([
      'getLeavesOfType dnd5e-character-sheet',
      'getLeaf tab',
      `setViewState {"type":"dnd5e-character-sheet","state":{"path":"${SABLE}"},"active":true}`,
      'revealLeaf',
      'getLeavesOfType dnd5e-character-sheet',
      'getLeaf tab',
      `setViewState {"type":"dnd5e-character-sheet","state":{"path":"${SABLE}"},"active":true}`,
      'revealLeaf',
    ]);
  });

  it("names the sheet's spells from the SRD 5.2.1 list it is given (the library's)", () => {
    const list = srd52Spells().map((s) => (s.index === 'srd52/hex' ? { ...s, name: 'Hex*' } : s));
    const { views } = stand(() => list);
    const view = views.get('dnd5e-character-sheet')?.({}) as {
      deps: { spell: (id: string) => SrdSpell | undefined };
    };
    expect(view.deps.spell('hex')?.name).toBe('Hex*');
    expect(view.deps.spell('branding-smite')?.name).toBe('Branding Smite');
  });

  it("hands the sheet the same dependencies, reading the module's notes", async () => {
    const { log, views } = stand();
    const view = views.get('dnd5e-character-sheet')?.({}) as {
      deps: Record<string, (...args: unknown[]) => unknown>;
    };
    const { deps } = view;
    expect(Object.keys(deps)).toEqual([
      't',
      'lang',
      'rules',
      'spell',
      'load',
      'roll',
      'openNote',
      'onChange',
      'render',
      'levelUp',
      'removeLevel',
      'play',
      'rest',
      'inventory',
      'addItem',
      'coins',
      'confirm',
    ]);
    // The resolver's whole entry, keyed `srd52/…` so a card finds the SRD 5.2.1 German text.
    expect(deps.spell?.('fireball')).toMatchObject({
      index: 'srd52/fireball',
      name: 'Fireball',
      level: 3,
    });
    expect(deps.spell?.('nothing')).toBeUndefined();
    expect(deps.spell?.('phb24/hex')).toMatchObject({ index: 'srd52/hex', name: 'Hex', level: 1 });
    expect(await deps.load?.('Gone.md')).toBeNull();
    expect(await deps.load?.(SABLE)).not.toBeNull();
    log.length = 0;
    const heard: string[] = [];
    const off = deps.onChange?.(SABLE, () => heard.push('changed')) as () => void;
    off();
    deps.play?.('Gone.md', (state: unknown) => state);
    expect(notices[notices.length - 1]).toBe(t('sheet.playFailed'));
    deps.play?.(SABLE, (state: unknown) => state);
    await settle();
    expect(log).toEqual([
      'metadataCache.on changed',
      'metadataCache.offref changed',
      `processFrontMatter ${SABLE}`,
    ]);
  });
});

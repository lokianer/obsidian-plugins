// Built characters and the character sheet. Whenever a character note with `levels` changes, its
// computed keys (class, level, AC, hit points, saves, skills …) are derived from its choices and
// written back, so the party, battle and dice modules and a reader without the plugin see current
// numbers; writing only when a key differs keeps the change event from looping. The sheet opens
// from a command or a character note's file menu.

import {
  canRest,
  type Coin,
  derive,
  frhof,
  loadRules,
  local,
  phb24,
  type Rules,
  srd52,
} from '@obsidian-plugins/rules';
import { type Component, MarkdownRenderer, Notice, TFile } from 'obsidian';

import { characterNoteText } from '../../character/draft';
import { applyLevel, removeLastLevel } from '../../character/level-up';
import {
  addEntries,
  type Belongings,
  inventoryChange,
  readInventory,
  stepCoins,
} from '../../character/inventory-note';
import { computedKeys, differs, readCharacter, sheetData } from '../../character/note';
import { playChange, readPlay, writeRest } from '../../character/play-note';
import { roll } from '../../dice/formula';
import { AddItemModal } from '../add-item';
import { CharacterBuilderModal } from '../character-builder';
import { CHARACTER_VIEW, CharacterSheetView } from '../character-sheet-view';
import { CoinsModal, type CoinsResult } from '../coins-modal';
import { confirm } from '../confirm';
import { cryptoRandom } from '../deck-view';
import { LevelUpModal } from '../level-up';
import { newNote } from '../new-note';
import { RestModal } from '../rest';
import { catalogueSpells } from '../../catalogue/data';
import { characterSpells, srdSpells } from '../../spells/data';
import { heldSpell, spellResolver } from '../../spells/lookup';
import { spellName } from '../../spells/meta';
import type { SrdSpell } from '../../spells/model';
import type { Context } from './context';

type Render = (markdown: string, target: HTMLElement, component: Component) => void;
/** The spell a held id names, as the dialogs key it (`heldSpell`). */
type HeldSpell = (id: string) => SrdSpell | undefined;

/** The Level up dialog and the removal of the last level, both writing through `processFrontMatter`. */
function levelDialogs(ctx: Context, rules: () => Rules, render: Render, held: HeldSpell) {
  const { t } = ctx;
  const { app } = ctx.plugin;
  /** The built 2024 character of the note at `path`, or null; the dialogs build no other. */
  const built = (path: string) => {
    const file = app.vault.getFileByPath(path);
    const character =
      file === null ? null : readCharacter(app.metadataCache.getFileCache(file)?.frontmatter);
    return file === null || character === null || character.rules !== '2024'
      ? null
      : { file, character };
  };

  /** The Level up dialog for the entry at `at`: a new level one past the last, else that entry again. */
  const levelUp = (path: string, at: number) => {
    const found = built(path);
    if (found === null) return;
    const { file, character } = found;
    const expected = character.levels.length;
    new LevelUpModal(app, {
      t,
      lang: ctx.lang(),
      rules: rules(),
      spells: characterSpells(),
      spell: held,
      name: file.basename,
      character,
      at,
      rollHitDie: (sides) => roll(`1d${sides}`, cryptoRandom)?.total ?? 1,
      render,
      save: async (entry, creation) => {
        let ok = false;
        await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          ok = applyLevel(fm, entry, at, expected, rules(), creation);
        });
        if (!ok) new Notice(t('levelUp.changed'));
      },
    }).open();
  };

  /** Asks, then takes the last of `count` levels out of the note. */
  const removeLevel = async (path: string, count: number) => {
    const found = built(path);
    if (found === null) return;
    const last = found.character.levels[count - 1];
    const cls = last === undefined ? undefined : rules().class(last.class);
    const sure = await confirm(
      app,
      t,
      t('sheet.removeLevelTitle', { n: count }),
      t('sheet.removeLevelText', {
        n: count,
        class: cls === undefined ? '' : local(cls.name, ctx.lang()),
      }),
      t('sheet.removeLevel'),
    );
    if (!sure) return;
    let ok = false;
    await app.fileManager.processFrontMatter(found.file, (fm: Record<string, unknown>) => {
      ok = removeLastLevel(fm, count, rules());
    });
    if (!ok) new Notice(t('levelUp.changed'));
  };

  return { built, levelUp, removeLevel };
}

/**
 * The Short or Long rest dialog of a built character that can rest. Finish writes the rest and the
 * changed Long Rest choices with `writeRest`, against the note as it stands then, in one
 * `processFrontMatter`.
 */
export function restDialog(ctx: Context, rules: () => Rules, held: HeldSpell) {
  const { t } = ctx;
  const { app } = ctx.plugin;
  return (path: string, kind: 'short' | 'long') => {
    const file = app.vault.getFileByPath(path);
    const fm = file === null ? undefined : app.metadataCache.getFileCache(file)?.frontmatter;
    const character = readCharacter(fm);
    if (file === null || character === null) return;
    const state = readPlay(fm).state;
    if (!canRest(state)) return;
    new RestModal(app, {
      t,
      lang: ctx.lang(),
      rules: rules(),
      spells: characterSpells(),
      spell: held,
      name: file.basename,
      sheet: derive(character, rules()),
      state,
      character,
      kind,
      rollDie: (sides) => roll(`1d${sides}`, cryptoRandom)?.total ?? 1,
      save: async (change, choices) => {
        let result = 'ok' as ReturnType<typeof writeRest>;
        await app.fileManager.processFrontMatter(file, (front: Record<string, unknown>) => {
          result = writeRest(front, rules(), change, choices);
        });
        if (result === 'unreadable') new Notice(t('rest.choicesKept'));
        if (result === 'not-built') new Notice(t('levelUp.changed'));
        if (result === 'refused') new Notice(t('rest.refused', { name: file.basename }));
      },
    }).open();
  };
}

/**
 * Writes an inventory change into the note at `path`, against the note as it stands then; resolves
 * true when it was written. Says so when the write fails or the note refuses it (its `inventory`,
 * `coins` or `bonuses` cannot be read); a change that changes nothing (an attunement over the
 * limit) writes nothing, silently.
 */
export function inventoryWriter(ctx: Context) {
  const { t } = ctx;
  const { app } = ctx.plugin;
  return (path: string, change: (b: Belongings) => Belongings): Promise<boolean> => {
    const failed = () => {
      new Notice(t('sheet.inventoryFailed'));
      return false;
    };
    const file = app.vault.getFileByPath(path);
    if (file === null) return Promise.resolve(failed());
    let refused = false;
    let wrote = false;
    return app.fileManager
      .processFrontMatter(file, (fm: Record<string, unknown>) => {
        // An operation returns its input when it changes nothing.
        let same = false;
        const written = inventoryChange(fm, (b) => {
          const next = change(b);
          same = next === b;
          return next;
        });
        refused = !written && !same;
        wrote = written;
      })
      .then(() => (refused ? failed() : wrote), failed);
  };
}

/**
 * The Coins dialog's change: `stepCoins` against the note at `path` as it stands, handing back
 * whether it was written and the coins the note holds then (null when the note's coins cannot be
 * read).
 */
export function coinsChange(write: ReturnType<typeof inventoryWriter>, path: string) {
  return async (delta: Partial<Record<Coin, number>>): Promise<CoinsResult> => {
    let coins: Partial<Record<Coin, number>> | null = null;
    let same = false;
    const written = await write(path, (b) => {
      const next = stepCoins(delta)(b);
      same = next === b;
      coins = next.coins;
      return next;
    });
    return { written, coins: written || same ? coins : null };
  };
}

/** The Add item and Coins dialogs of the note at `path`, each change written with `write`. */
function inventoryDialogs(
  ctx: Context,
  rules: () => Rules,
  render: Render,
  write: ReturnType<typeof inventoryWriter>,
) {
  const { t } = ctx;
  const { app } = ctx.plugin;
  return {
    addItem: (path: string) =>
      new AddItemModal(app, {
        t,
        lang: ctx.lang(),
        rules: rules(),
        render,
        add: async (entries) => {
          if (!(await write(path, addEntries(entries)))) throw new Error('not written');
        },
      }).open(),
    coins: (path: string) => {
      const file = app.vault.getFileByPath(path);
      if (file === null) return;
      new CoinsModal(app, {
        t,
        coins: readInventory(app.metadataCache.getFileCache(file)?.frontmatter).state.coins,
        change: coinsChange(write, path),
      }).open();
    },
  };
}

/** What the character module's registrations share. */
interface CharacterDeps {
  rules: () => Rules;
  /** The spell an id names, the sheet's way (`spellResolver` over the library's SRD 5.2.1). */
  findSpell: (id: string) => SrdSpell | undefined;
  held: HeldSpell;
  render: Render;
  frontmatter: (file: TFile) => Record<string, unknown> | undefined;
  levels: ReturnType<typeof levelDialogs>;
  /** Opens the sheet of the note at `path`, in the tab already showing it or a new one. */
  openSheet: (path: string) => Promise<void>;
  isCharacter: (file: unknown) => file is TFile;
}

/**
 * `srd52Spells` is the spellbook's SRD 5.2.1 list, the GM's library texts attached, so the sheet
 * names the same entries the spellbook shows.
 */
export function registerCharacters(ctx: Context, srd52Spells: () => readonly SrdSpell[]): void {
  const deps = characterDeps(ctx, srd52Spells);
  // The order counts: the computed keys' listener goes before the sheet that shows what it keeps
  // current, and the registration test (test/ui/plugin.test.ts) pins its events, view and
  // commands in this order.
  registerComputedKeys(ctx, deps);
  registerCharacterViews(ctx, deps);
  registerCharacterCommands(ctx, deps);
  registerCharacterMenu(ctx, deps);
}

function characterDeps(ctx: Context, srd52Spells: () => readonly SrdSpell[]): CharacterDeps {
  const { app } = ctx.plugin;
  let loaded: Rules | null = null;
  const rules = () => (loaded ??= loadRules([srd52(), phb24(), frhof()]));
  const frontmatter = (file: TFile) => app.metadataCache.getFileCache(file)?.frontmatter;
  const render: Render = (markdown, target, component) =>
    void MarkdownRenderer.render(app, markdown, target, '', component);
  const openSheet = async (path: string) => {
    const shown = app.workspace
      .getLeavesOfType(CHARACTER_VIEW)
      .find((leaf) => (leaf.view.getState() as { path?: unknown }).path === path);
    const leaf = shown ?? app.workspace.getLeaf('tab');
    if (shown === undefined) {
      await leaf.setViewState({ type: CHARACTER_VIEW, state: { path }, active: true });
    }
    await app.workspace.revealLeaf(leaf);
  };
  const findSpell = spellResolver(srd52Spells, srdSpells, catalogueSpells);
  const held = heldSpell(findSpell);
  return {
    rules,
    findSpell,
    held,
    render,
    frontmatter,
    levels: levelDialogs(ctx, rules, render, held),
    openSheet,
    isCharacter: (file: unknown): file is TFile =>
      file instanceof TFile && frontmatter(file)?.type === 'character',
  };
}

/** Writes a built character note's computed keys back whenever they differ from its choices'. */
function registerComputedKeys(ctx: Context, { rules }: CharacterDeps): void {
  const { plugin } = ctx;
  const { app } = plugin;
  plugin.registerEvent(
    app.metadataCache.on('changed', (file, _data, cache) => {
      const fm = cache.frontmatter;
      if (!(file instanceof TFile) || fm?.type !== 'character') return;
      const character = readCharacter(fm);
      if (character === null) return;
      const keys = computedKeys(character, rules());
      if (keys === null || !differs(fm, keys)) return;
      void app.fileManager.processFrontMatter(file, (front: Record<string, unknown>) => {
        Object.assign(front, keys);
      });
    }),
  );
}

/** The character sheet. */
function registerCharacterViews(ctx: Context, deps: CharacterDeps): void {
  const { plugin, t } = ctx;
  const { app } = plugin;
  const { rules, render, frontmatter } = deps;
  const { levelUp, removeLevel } = deps.levels;
  const { findSpell } = deps;
  const rest = restDialog(ctx, rules, deps.held);
  const write = inventoryWriter(ctx);

  plugin.registerView(
    CHARACTER_VIEW,
    (leaf) =>
      new CharacterSheetView(leaf, {
        t,
        lang: ctx.lang,
        rules,
        spell: (id) => {
          const s = findSpell(id);
          return s === undefined
            ? undefined
            : { name: { en: s.name, de: spellName(s, 'de') }, level: s.level };
        },
        load: (path) => {
          const file = app.vault.getFileByPath(path);
          return Promise.resolve(
            file === null ? null : sheetData(path, frontmatter(file), rules()),
          );
        },
        roll: (check, edge) => ctx.later.roll(check, edge),
        openNote: (path) => ctx.openNote(path),
        onChange: (path, callback) => {
          const ref = app.metadataCache.on('changed', (file) => {
            if (file.path === path) callback();
          });
          return () => app.metadataCache.offref(ref);
        },
        render,
        levelUp,
        removeLevel: (path, count) => void removeLevel(path, count),
        play: (path, change) => {
          const failed = () => new Notice(t('sheet.playFailed'));
          const file = app.vault.getFileByPath(path);
          if (file === null) {
            failed();
            return;
          }
          app.fileManager
            .processFrontMatter(file, (fm: Record<string, unknown>) => {
              playChange(fm, change);
            })
            .catch(failed);
        },
        rest,
        inventory: (path, change) => void write(path, change),
        ...inventoryDialogs(ctx, rules, render, write),
        confirm: (title, text, ok) => confirm(app, t, title, text, ok),
      }),
  );
}

/** Open character sheet, New character and Level up. */
function registerCharacterCommands(ctx: Context, deps: CharacterDeps): void {
  const { plugin, t } = ctx;
  const { app } = plugin;
  const { rules, render, openSheet, isCharacter } = deps;
  const { built, levelUp } = deps.levels;
  plugin.addCommand({
    id: 'open-character-sheet',
    name: t('command.openCharacterSheet'),
    checkCallback: (checking) => {
      const file = app.workspace.getActiveFile();
      if (!isCharacter(file)) return false;
      if (!checking) void openSheet(file.path);
      return true;
    },
  });
  plugin.addCommand({
    id: 'new-character',
    name: t('command.newCharacter'),
    callback: () =>
      new CharacterBuilderModal(app, {
        t,
        lang: ctx.lang(),
        rules: rules(),
        spells: characterSpells(),
        spell: deps.held,
        roll: () => 1 + Math.floor(Math.random() * 6),
        render,
        create: async (draft) => {
          const path = await newNote(
            app,
            ctx.cache,
            ctx.settings().characterFolder,
            draft.name,
            characterNoteText(draft, rules()),
          );
          new Notice(t('characterBuilder.created', { path }));
          return path;
        },
        open: async (path) => {
          // The new note's metadata first, then the sheet can read it.
          await ctx.indexed(path);
          await openSheet(path);
        },
      }).open(),
  });
  plugin.addCommand({
    id: 'level-up',
    name: t('command.levelUp'),
    checkCallback: (checking) => {
      const file = app.workspace.getActiveFile();
      const found = file === null ? null : built(file.path);
      if (found === null) return false;
      if (!checking) levelUp(found.file.path, found.character.levels.length + 1);
      return true;
    },
  });
}

/** Open character sheet in a character note's file menu. */
function registerCharacterMenu(ctx: Context, { isCharacter, openSheet }: CharacterDeps): void {
  const { plugin, t } = ctx;
  plugin.registerEvent(
    plugin.app.workspace.on('file-menu', (menu, file) => {
      if (!isCharacter(file)) return;
      menu.addItem((item) =>
        item
          .setTitle(t('command.openCharacterSheet'))
          .setIcon('scroll-text')
          .onClick(() => void openSheet(file.path)),
      );
    }),
  );
}

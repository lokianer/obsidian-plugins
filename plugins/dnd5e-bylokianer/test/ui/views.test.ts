// @vitest-environment happy-dom
// Smoke tests for the views: each renders the example vault in happy-dom with Obsidian's DOM
// helpers, draws what it should, and turns clicks and drags into the expected actions. They stand in
// for the manual browser preview, which once hid that the graph drew no nodes in Obsidian.

import { domShape } from './dom';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { App, MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import { buildCard } from '../../src/factions/card';
import { buildFactionView } from '../../src/factions/faction-view';
import { buildMatrix } from '../../src/factions/matrix';
import { DEFAULT_THRESHOLDS } from '../../src/factions/tension';
import { buildGraph } from '../../src/factions/world-graph';
import { buildWorld } from '../../src/factions/world';
import { createT } from '../../src/i18n/strings';
import { SRD_NPCS } from '../../src/npc/srd';
import type { NpcChoices } from '../../src/npc/note';
import { SRD_RACES } from '../../src/npc/srd-races';
import { tablesFor } from '../../src/npc/tables';
import { findStatblocks, parseStatblock, type Statblock } from '../../src/npc/statblock';
import { CardRenderer } from '../../src/obsidian/card-render';
import { FactionViewSvg } from '../../src/obsidian/faction-view-svg';
import { ModeStore } from '../../src/obsidian/mode-store';
import { NewNpcModal } from '../../src/obsidian/npc-dialog';
import { SpellbookView, type SpellbookState } from '../../src/obsidian/spellbook-view';
import { cardByName, deckOf } from '../../src/deck/cards';
import {
  appendDraw,
  drawEntry,
  parseDeckNote,
  resetDeck,
  standardDeckText,
  tickCard,
} from '../../src/deck/note';
import { type DraftDeck, ownCards, ownDeckText } from '../../src/deck/own';
import { DeckBuilderModal } from '../../src/obsidian/deck-builder';
import { SpellBuilderModal } from '../../src/obsidian/spell-builder';
import { CharacterBuilderModal } from '../../src/obsidian/character-builder';
import { type CharacterDraft, characterNoteText, toCharacter } from '../../src/character/draft';
import type { SpellDraft } from '../../src/spells/draft';
import { type DeckSource, STANDARD } from '../../src/obsidian/deck-store';
import { DeckView } from '../../src/obsidian/deck-view';
import { BattleView } from '../../src/obsidian/battle-view';
import { DiceStage } from '../../src/obsidian/dice-stage';
import { type DiceRecord, DiceView } from '../../src/obsidian/dice-view';
import { DiceModal, replaceInlineDice } from '../../src/obsidian/dice-inline';
import { type Check, characterBonuses, checks } from '../../src/dice/checks';
import { criticalFormula, type Edge, roll as rollDice, type Roll } from '../../src/dice/formula';
import { rollableTables } from '../../src/dice/tables';
import type { BattleSource } from '../../src/obsidian/battle-store';
import type { Fight, Fighter } from '../../src/battle/fight';
import type { FightValues } from '../../src/character/play-note';
import { readCombat, tableKey, unreadRows, withFight, withoutCombat } from '../../src/battle/table';
import type { BattleEvent } from '../../src/battle/log';
import { MonsterBuilderModal } from '../../src/obsidian/monster-builder';
import { EncounterBuilderModal } from '../../src/obsidian/encounter-builder';
import type { EncounterDraft } from '../../src/battle/budget';
import type { PartyMember } from '../../src/obsidian/battle-store';
import { MonsterManualView, type MonsterManualState } from '../../src/obsidian/monster-manual-view';
import type { SrdMonster } from '../../src/monsters/model';
import type { RulesSetting } from '../../src/catalogue/books';
import { ownMonster } from '../../src/monsters/own';
import { srdMonsters } from '../../src/monsters/data';
import {
  builderSpells,
  characterSpells,
  deSpellText,
  srd52Spells,
  srdSpells,
} from '../../src/spells/data';
import { renderSpellCard } from '../../src/obsidian/spell-card';
import { derive, type LevelEntry, loadRules, type Rules, srd52 } from '@obsidian-plugins/rules';
import { bookRules } from '../book-fixture';
import { catalogueSpells } from '../../src/catalogue/data';
import { heldSpell, spellResolver } from '../../src/spells/lookup';
import { readCharacter, sheetData } from '../../src/character/note';
import { LevelUpModal, type LevelUpDeps } from '../../src/obsidian/level-up';
import { CharacterSheetView } from '../../src/obsidian/character-sheet-view';
import { HitPointsModal } from '../../src/obsidian/hp-modal';
import { applyPlay, readPlay, writeRest } from '../../src/character/play-note';
import { RestModal, type RestDeps } from '../../src/obsidian/rest';
import { coinsChange, inventoryWriter, restDialog } from '../../src/obsidian/register/character';
import { AddItemModal } from '../../src/obsidian/add-item';
import { CoinsModal } from '../../src/obsidian/coins-modal';
import {
  addEntries,
  type Belongings,
  inventoryChange,
  readInventory,
  stepCoins,
} from '../../src/character/inventory-note';
import type { Context } from '../../src/obsidian/register/context';
import type { InventoryEntry, PlayState } from '@obsidian-plugins/rules';
import { linkSpells } from '../../src/obsidian/spell-links';
import { spellFinder } from '../../src/spells/links';
import type { SrdSpell } from '../../src/spells/model';
import { parseOwnSpell } from '../../src/spells/own';
import { spellName } from '../../src/spells/meta';
import { archetypeKind, NewFromBaseModal } from '../../src/obsidian/npc-modal';
import { ValuePopover } from '../../src/obsidian/popover';
import { linkEntryDice } from '../../src/obsidian/statblock-dice';
import { renderFolded, renderInvalid, renderStatblock } from '../../src/obsidian/statblock-view';
import { TensionView } from '../../src/obsidian/tension-view';
import { WarningsModal } from '../../src/obsidian/warnings-modal';
import type { WorldCache } from '../../src/obsidian/world-cache';
import { WorldGraphSvg } from '../../src/obsidian/world-graph-svg';
import { renderMatrix } from '../../src/obsidian/world-matrix';
import { factionHues } from '../../src/factions/hues';
import { loadExampleVault, loadFrozenVault, readFrozenNote } from '../fixture';
import { Menu, notices } from './obsidian';

const vault = join(import.meta.dirname, '../../../../examples/vault');
const notes = loadExampleVault();
const world = buildWorld(notes);
const t = createT('en');
/** The dialogs' held-spell lookup, as register/character.ts builds it. */
const held = heldSpell(spellResolver(srd52Spells, srdSpells, catalogueSpells));
const F = 'Silverstadt/Factions';
const ORDER = `${F}/Order of the Lantern`;
const COURT = `${F}/The Gutter Court`;
const BENCH = `${COURT}/The Bench`;

/** Just the vault and metadata cache the popover reads, backed by the example vault. */
const openLinkText = vi.fn();
const app = {
  vault: { getFileByPath: (path: string) => ({ path }) },
  workspace: { openLinkText },
  metadataCache: {
    getFileCache: (file: { path: string }) => ({
      frontmatter: notes.find((n) => n.path === file.path)?.frontmatter,
    }),
  },
} as unknown as App;

/**
 * Where a characterisation case (code quality Q2) keeps its shape: one file per case under
 * `__snapshots__/views/`, so a diff names the case. Cases on example notes read the frozen copy
 * (test/fixtures/frozen); SRD texts are hidden by `dataText`, so neither an edited example note
 * nor a corrected data text changes them.
 */
const shapeFile = (name: string) =>
  `./__snapshots__/views/${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.shape`;

/** A long text as a placeholder: what the SRD data says is not what the view is pinned for. */
const dataText = (s: string) => (s.length > 40 ? '‹data text›' : s);

/** Several shapes in one file, each under a `── <name>` line. */
const joined = (shapes: Record<string, string>) =>
  Object.entries(shapes)
    .map(([name, shape]) => `── ${name}\n${shape}`)
    .join('\n');

const texts = (root: ParentNode, selector: string) =>
  [...root.querySelectorAll(selector)].map((el) => el.textContent);

let root: HTMLElement;
beforeEach(() => {
  document.body.empty();
  root = document.body.createDiv();
});

describe('faction card', () => {
  const newNpc = vi.fn();
  const render = (path: string, statblock: Statblock | null = null) => {
    const card = buildCard(path, notes.find((n) => n.path === path)?.frontmatter, world);
    if (card === null) throw new Error(`no card for ${path}`);
    const renderer: CardRenderer = new CardRenderer(
      {
        app,
        view: {} as MarkdownView,
        file: { path } as TFile,
        card,
        world,
        t,
        ui: { secretOpen: false, fieldsOpen: true },
        stepNames: [],
        offerLog: () => {},
        statblock,
        newNpc,
        refresh: () => {
          renderer.render();
        },
      },
      root,
    );
    renderer.render();
  };

  it('shows a faction’s name and its relations', () => {
    render(`${F}/The Drowned Choir/factions.md`);
    expect(texts(root, '.dnd5e-card-name')).toEqual(['The Drowned Choir']);
    expect(root.querySelectorAll('.dnd5e-card-row').length).toBeGreaterThan(0);
  });

  it('shows a link in another field as a link that opens its note', () => {
    render(`${ORDER}/factions.md`);
    const leader = root.querySelector('.dnd5e-card-field[data-key="leader"] a.internal-link');
    expect(leader?.textContent).toBe('Isolde Ferrant');
    leader?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(openLinkText).toHaveBeenCalledWith('Isolde Ferrant', `${ORDER}/factions.md`, false);
    expect(root.querySelector('.dnd5e-card-field[data-key="leader"] input')).toBeNull();
  });

  it('offers a New NPC button on a faction’s card, not on a character’s', () => {
    render(`${F}/The Drowned Choir/factions.md`);
    root.querySelector('.dnd5e-card-new-npc')?.dispatchEvent(new MouseEvent('click'));
    expect(newNpc).toHaveBeenCalledWith(`${F}/The Drowned Choir`);
    root.empty();
    render(`${COURT}/Sable.md`);
    expect(root.querySelector('.dnd5e-card-new-npc')).toBeNull();
  });

  it('shows a character’s short stats under the title', () => {
    const path = `${F}/Order of the Lantern/Aldric Thane.md`;
    const source = findStatblocks(readFileSync(join(vault, path), 'utf8'))[0]?.source ?? '';
    render(path, parseStatblock(parse(source)));
    expect(texts(root, '.dnd5e-sb-pill')).toEqual(['AC18', 'HP52', 'CR3', 'Speed30 ft.']);
    expect(texts(root, '.dnd5e-sb-short-abilities > div')).toEqual([
      'STR+3',
      'DEX+0',
      'CON+2',
      'INT+0',
      'WIS+1',
      'CHA+2',
    ]);
  });

  it('shows a faction’s power, allies and enemies as tiles, the power with its pips', () => {
    render(`${ORDER}/factions.md`);
    expect(texts(root, '.dnd5e-card .dnd5e-tile-label')).toEqual(['Power', 'Allies', 'Enemies']);
    expect(texts(root, '.dnd5e-card .dnd5e-tile-value')).toEqual(['4', '1', '1']);
    const power = root.querySelector('.dnd5e-tile.dnd5e-card-power');
    expect(power?.getAttribute('data-focus')).toBe('power');
    expect(power?.querySelectorAll('.dnd5e-card-pip').length).toBe(5);
    expect(power?.querySelectorAll('.dnd5e-card-pip.is-on').length).toBe(4);
    expect(
      root.querySelector('.dnd5e-card-section-title')?.classList.contains('dnd5e-section-head'),
    ).toBe(true);
    root.empty();
    render(`${COURT}/Sable.md`);
    expect(root.querySelector('.dnd5e-card .dnd5e-tiles')).toBeNull();
  });

  it('leaves a relation to itself out of the allies, as the world does', () => {
    // The Garbled Hymnal: The Archivists 7 (read as +5), itself 5 (ignored), The Gutter Court -1,
    // The Salt Kings -2 (a dangling target, still read).
    render(`${F}/The Garbled Hymnal/factions.md`);
    expect(texts(root, '.dnd5e-card .dnd5e-tile-value')).toEqual(['5', '1', '2']);
  });

  it('keeps a character’s secret section closed', () => {
    render(`${COURT}/Sable.md`);
    expect(texts(root, '.dnd5e-card-name')).toEqual(['Sable']);
    expect(root.textContent).not.toContain('Order of the Lantern: +');
  });
});

describe('world graph', () => {
  const actions = {
    openNote: vi.fn(),
    openValue: vi.fn(),
    history: () => [],
    openFaction: vi.fn(),
    savePositions: vi.fn(),
  };

  it('draws every node, frame and arrow of the graph', () => {
    const graph = buildGraph(world, 'public');
    new WorldGraphSvg(root, t, () => [], actions).update(world, 'public', {});
    expect(root.querySelectorAll('.dnd5e-world-node').length).toBe(graph.nodes.length);
    expect(root.querySelectorAll('.dnd5e-world-node.is-frame').length).toBe(2);
    expect(root.querySelectorAll('.dnd5e-world-edge').length).toBe(graph.edges.length);
    expect(texts(root, '.dnd5e-world-label')).toContain('The Gutter Court');
  });

  it('opens a faction’s view on a click', () => {
    new WorldGraphSvg(root, t, () => [], actions).update(world, 'public', {});
    const court = [...root.querySelectorAll('.dnd5e-world-node')].find(
      (n) => n.querySelector('.dnd5e-world-label')?.textContent === 'The Gutter Court',
    );
    expect(court?.querySelector('.dnd5e-world-initials')?.textContent).toBe('GC');
    expect(court?.classList.contains('has-hue')).toBe(true);
    court?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(actions.openFaction).toHaveBeenCalledWith(COURT);
  });

  it('lights a hovered faction’s arrows and neighbours and dims the rest', () => {
    new WorldGraphSvg(root, t, () => [], actions).update(world, 'public', {});
    const nodes = [...root.querySelectorAll('.dnd5e-world-node')];
    const court = nodes.find(
      (n) => n.querySelector('.dnd5e-world-label')?.textContent === 'The Gutter Court',
    );
    court?.dispatchEvent(new Event('pointerenter'));
    expect(root.querySelector('svg')?.classList.contains('is-focusing')).toBe(true);
    const lit = nodes.filter((n) => n.classList.contains('is-lit'));
    expect(lit.length).toBeGreaterThan(1);
    expect(lit.length).toBeLessThan(nodes.length);
    expect(root.querySelectorAll('.dnd5e-world-edge.is-lit').length).toBeGreaterThan(0);
    court?.dispatchEvent(new Event('pointerleave'));
    expect(root.querySelectorAll('.is-lit').length).toBe(0);
  });
});

describe('matrix', () => {
  it('shows inherited values dashed and opens the popover on a cell', () => {
    const openValue = vi.fn();
    renderMatrix(root, buildMatrix(world, 'public'), factionHues(world), t, [], {
      openNote: () => {},
      openValue,
      history: () => [],
    });
    expect(root.querySelectorAll('td.has-value').length).toBeGreaterThan(0);
    expect(root.querySelectorAll('td.is-inherited').length).toBeGreaterThan(0);
    expect(
      root.querySelectorAll('.dnd5e-world-row.has-hue .dnd5e-world-avatar').length,
    ).toBeGreaterThan(0);
    const cell = root.querySelector('td.has-value');
    cell?.dispatchEvent(new MouseEvent('mouseenter'));
    expect(root.querySelectorAll('th.is-cross').length).toBe(2);
    root.querySelector('td.has-value')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(openValue).toHaveBeenCalledOnce();
  });
});

describe('faction view', () => {
  const setup = () => {
    const saved: Record<string, Record<string, { x: number; y: number }>> = {};
    const view = new FactionViewSvg(root, t, () => [], {
      openNote: () => {},
      openFaction: () => {},
      openValue: () => {},
      history: () => [],
      stats: (path) => (path.endsWith('Mira Voss.md') ? 'AC 16 · HP 84 · CR 5' : null),
      moves: (id) => saved[id] ?? {},
      saveMoves: (id, moves) => (saved[id] = moves),
    });
    const court = buildFactionView(world, COURT, 'public');
    if (court === null) throw new Error('no court');
    view.update(court, new Map(), factionHues(world));
    return saved;
  };

  it('draws the frame with its members and the boxes it reaches', () => {
    setup();
    expect(texts(root, '.dnd5e-fv-frame-title')).toEqual(['The Gutter Court']);
    expect(texts(root, '.dnd5e-fv-chip text')).toEqual(['Mira Voss', 'Sable', 'The Bench']);
    expect(texts(root, '.dnd5e-fv-box-title')).toContain('Order of the Lantern');
    expect(texts(root, '.dnd5e-fv-chip title')[0]).toBe(
      'Mira Voss · AC 16 · HP 84 · CR 5 · out of line with its faction',
    );
  });

  it('speaks the graph’s language: colours, initials, hover lighting arrows', () => {
    setup();
    expect(root.querySelector('.dnd5e-fv-frame')?.classList.contains('has-hue')).toBe(true);
    expect(texts(root, '.dnd5e-fv-initials')).toContain('GC');
    const order = [...root.querySelectorAll('.dnd5e-fv-box')].find(
      (b) => b.querySelector('.dnd5e-fv-box-title')?.textContent === 'Order of the Lantern',
    );
    order?.dispatchEvent(new Event('pointerenter'));
    expect(root.querySelector('svg')?.classList.contains('is-focusing')).toBe(true);
    expect(order?.classList.contains('is-lit')).toBe(true);
    expect(root.querySelectorAll('.dnd5e-world-edge.is-lit').length).toBeGreaterThan(0);
    order?.dispatchEvent(new Event('pointerleave'));
    expect(root.querySelectorAll('.is-lit').length).toBe(0);
  });

  it('keeps where the frame was dragged', () => {
    const saved = setup();
    const frame = root.querySelector('.dnd5e-fv-frame');
    const pointer = (type: string, x: number) =>
      new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 0 });
    frame?.dispatchEvent(pointer('pointerdown', 0));
    window.dispatchEvent(pointer('pointermove', 50));
    window.dispatchEvent(pointer('pointerup', 50));
    expect(saved[COURT]?.[COURT]).toEqual({ x: 50, y: 0 });
  });
});

describe('stat block', () => {
  const markdown = (md: string, el: HTMLElement) => {
    el.createEl('p', { text: md });
  };

  it('renders a full block: name, abilities with modifiers, properties and actions', () => {
    const text = readFileSync(join(vault, `${F}/The Gutter Court/Mira Voss.md`), 'utf8');
    const block = findStatblocks(text)[0];
    renderStatblock(root, parseStatblock(parse(block?.source ?? '')), { t, markdown });
    expect(texts(root, '.dnd5e-sb-name')).toEqual(['Mira Voss']);
    expect(texts(root, '.dnd5e-sb-meta')).toEqual(['Medium humanoid (half-elf), lawful evil']);
    expect(texts(root, '.dnd5e-tile-value')).toEqual(['16', '84', '30 ft.']);
    expect(texts(root, '.dnd5e-tile-note')).toEqual(['13d8 + 26']);
    expect(texts(root, '.dnd5e-tile-label')).toEqual(['AC', 'HP', 'Speed']);
    expect(texts(root, '.dnd5e-sb-ability')).toEqual([
      'STR11+0',
      'DEX18+4',
      'CON14+2',
      'INT17+3',
      'WIS15+2',
      'CHA16+3',
    ]);
    expect(root.querySelector('.dnd5e-sb-side .dnd5e-sb-abilities')).not.toBeNull();
    expect(root.querySelector('.dnd5e-sb-main .dnd5e-sb-section')).not.toBeNull();
    expect(texts(root, '.dnd5e-sb-line')).toContain('Saving ThrowsDex +7, Int +6');
    expect(texts(root, '.dnd5e-sb-line')).toContain('Challenge5 (1,800 XP)');
    expect(texts(root, '.dnd5e-sb-line')).toContain('Proficiency Bonus+3');
    expect(texts(root, '.dnd5e-sb-section-title')).toEqual(['Actions', 'Reactions']);
    expect(texts(root, '.dnd5e-sb-entry')[0]).toMatch(/^\*\*\*Cunning Action\.\*\*\* On each/);
  });

  it('stands folded in the note behind one line and opens on a click', () => {
    const guard = SRD_NPCS.find((a) => a.name === 'Guard')?.yaml ?? '';
    const toggle = vi.fn();
    renderFolded(root, parseStatblock(parse(guard)), { t, markdown, open: false, toggle });
    expect(texts(root, '.dnd5e-sb-fold-detail')).toEqual(['Guard · AC 16 · HP 11 · CR 1/8']);
    expect(root.querySelector('.dnd5e-statblock')).toBeNull();
    root.querySelector('.dnd5e-sb-fold-head')?.dispatchEvent(new MouseEvent('click'));
    expect(root.querySelector('.dnd5e-statblock')).not.toBeNull();
    expect(toggle).toHaveBeenCalledWith(true);
  });

  it('edits values, abilities and entries in place through the given writes', async () => {
    const aldric = `${F}/Order of the Lantern/Aldric Thane.md`;
    const source = findStatblocks(readFileSync(join(vault, aldric), 'utf8'))[0]?.source ?? '';
    const done = () => Promise.resolve(true);
    const edit = {
      scalar: vi.fn(done),
      ability: vi.fn(done),
      entry: vi.fn(done),
      add: vi.fn(done),
      remove: vi.fn(done),
    };
    renderStatblock(root, parseStatblock(parse(source)), { t, markdown, edit });
    const type = (el: Element | null | undefined, value: string) => {
      el?.dispatchEvent(new MouseEvent('click'));
      const input = root.querySelector<HTMLInputElement>('input.dnd5e-sb-input');
      if (input === null) throw new Error('no input');
      input.value = value;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    };
    const ac = [...root.querySelectorAll('.dnd5e-sb-tiles .dnd5e-tile')].find(
      (l) => l.querySelector('.dnd5e-tile-label')?.textContent === 'AC',
    );
    type(ac?.querySelector('.dnd5e-tile-value.is-editable'), '17');
    expect(edit.scalar).toHaveBeenCalledWith('ac', 18, 17);
    // While editing, the row leaves room for the entry's tools, which sit at its top right.
    expect(root.querySelectorAll('.dnd5e-sb-entry.has-tools').length).toBeGreaterThan(0);
    type(root.querySelectorAll('.dnd5e-sb-ability .is-editable')[1], '14');
    expect(edit.ability).toHaveBeenCalledWith(1, 11, 14);
    type(root.querySelector('.dnd5e-sb-name'), 'Aldric the Brave');
    expect(edit.scalar).toHaveBeenCalledWith('name', 'Captain Aldric Thane', 'Aldric the Brave');

    expect(texts(root, '.dnd5e-sb-section-title')).toEqual([
      'Traits',
      'Actions',
      'Bonus Actions',
      'Reactions',
    ]);
    const actions = root.querySelectorAll('.dnd5e-sb-section')[1];
    actions?.querySelector('.dnd5e-sb-add')?.dispatchEvent(new MouseEvent('click'));
    expect(edit.add).toHaveBeenCalledWith('actions');
    const lay = actions?.querySelectorAll('.dnd5e-sb-entry')[1];
    lay?.querySelectorAll('.dnd5e-sb-tools button')[1]?.dispatchEvent(new MouseEvent('click'));
    expect(edit.remove).toHaveBeenCalledWith('actions', 1, 'Lay on Hands');
    lay?.querySelector('.dnd5e-sb-tools button')?.dispatchEvent(new MouseEvent('click'));
    const name = lay?.querySelector<HTMLInputElement>('input');
    if (name) name.value = 'Healing Touch';
    lay?.querySelector('button.mod-cta')?.dispatchEvent(new MouseEvent('click'));
    await Promise.resolve();
    expect(edit.entry).toHaveBeenCalledWith('actions', 1, 'name', 'Lay on Hands', 'Healing Touch');
    expect(edit.entry).toHaveBeenCalledTimes(1);
  });

  it('renders every SRD NPC in German without unreadable values', () => {
    const de = createT('de');
    for (const archetype of SRD_NPCS) {
      renderStatblock(root, parseStatblock(parse(archetype.yaml)), { t: de, markdown });
    }
    expect(root.querySelectorAll('.dnd5e-statblock').length).toBe(21);
    expect(root.querySelector('.dnd5e-sb-warning')).toBeNull();
    expect(texts(root, '.dnd5e-sb-ability-label').slice(0, 6)).toEqual([
      'STÄ',
      'GES',
      'KON',
      'INT',
      'WEI',
      'CHA',
    ]);
  });

  it('shows no empty tiles, abilities or sections for a sparse block', () => {
    renderStatblock(root, parseStatblock(parse('name: Nobody')), { t, markdown });
    expect(texts(root, '.dnd5e-sb-name')).toEqual(['Nobody']);
    expect(root.querySelector('.dnd5e-tile')).toBeNull();
    expect(root.querySelector('.dnd5e-sb-abilities')).toBeNull();
    expect(root.querySelector('.dnd5e-sb-section')).toBeNull();
  });

  it('shows a breath weapon with its DC and damage in a row, without an attack', () => {
    const dragon = srdMonsters().find((m) => m.index === 'adult-red-dragon');
    renderStatblock(root, parseStatblock(parse(dragon?.yaml ?? '')), {
      t,
      markdown,
      roll: () => undefined,
    });
    const breath = [...root.querySelectorAll('.dnd5e-sb-entry')].find(
      (e) => e.querySelector('.dnd5e-sb-action-name')?.textContent === 'Fire Breath (Recharge 5–6)',
    );
    expect(breath?.querySelector('.dnd5e-sb-dc')?.textContent).toBe('DC 21 DEX');
    // A long speed: the first part large, the rest as the tile's note.
    expect(texts(root, '.dnd5e-tile-value')).toEqual(['19', '256', '40 ft.']);
    expect(texts(root, '.dnd5e-tile-note')).toEqual([
      'natural armor',
      '19d12 + 133',
      'climb 40 ft., fly 80 ft.',
    ]);
    expect(texts(breath ?? root, '.dnd5e-sb-action-row .dnd5e-sb-roll')).toEqual(['18d6']);
  });

  it('shows unparsable YAML as text with a warning', () => {
    renderInvalid(root, 'name: [broken', t);
    expect(texts(root, '.dnd5e-sb-warning')).toEqual(['This stat block is not valid YAML.']);
    expect(texts(root, 'pre')).toEqual(['name: [broken']);
  });

  it('an attack button carries its doubled damage', () => {
    const goblin = srdMonsters().find((m) => m.index === 'goblin');
    const roll = vi.fn<(check: Check, edge: Edge) => void>();
    renderStatblock(root, parseStatblock(parse(goblin?.yaml ?? '')), { t, markdown, roll });
    const scimitar = [...root.querySelectorAll('.dnd5e-sb-action-row')].find(
      (r) => r.querySelector('.dnd5e-sb-action-name')?.textContent === 'Scimitar',
    );
    scimitar?.querySelector<HTMLElement>('.dnd5e-sb-roll')?.dispatchEvent(new MouseEvent('click'));
    const check = roll.mock.lastCall?.[0];
    expect(check?.formula).toBe('d20+4');
    expect(check?.critical?.formula).toBe('2d6+2');
    expect(check?.critical?.subject).toMatch(/\(critical\)$/);
  });
});

describe('New NPC dialog', () => {
  /** Opens the dialog in `root`; helpers find rows by label and tiles by name. */
  function open(lang: 'en' | 'de', create = vi.fn(() => Promise.resolve()), random = () => 0) {
    const modal = new NewNpcModal({
      app,
      t,
      world,
      archetypes: SRD_NPCS,
      races: SRD_RACES,
      tables: tablesFor(lang),
      lang,
      faction: COURT,
      create,
      random,
    });
    modal.onOpen();
    root.appendChild(modal.modalEl);
    const el = modal.contentEl;
    const row = (label: string) =>
      [...el.querySelectorAll('.setting-item')].find(
        (r) => r.querySelector('.setting-item-name')?.textContent === label,
      );
    const input = (label: string) => row(label)?.querySelector('input');
    const click = (target: Element | null | undefined) =>
      target?.dispatchEvent(new MouseEvent('click'));
    const tile = (name: string) =>
      [...el.querySelectorAll('.dnd5e-npc-tile')].find(
        (t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === name,
      );
    const type = (target: HTMLInputElement | null | undefined, value: string) => {
      if (!target) return;
      target.value = value;
      target.dispatchEvent(new Event('input'));
    };
    const preview = () => el.querySelector('.dnd5e-npc-preview');
    return { el, row, input, click, tile, type, preview, create };
  }

  it('rolls, picks a faction and an archetype tile, and hands the choices over', async () => {
    const { el, row, input, click, tile, create } = open('en');
    const select = row('Faction')?.querySelector('select');
    expect(select?.value).toBe(COURT);
    expect([...(select?.options ?? [])].map((o) => o.textContent?.trim()).slice(-2)).toEqual([
      'Party',
      'Unaffiliated',
    ]);
    click(row('Name')?.querySelector('button'));
    expect(input('Name')?.value).toBe('Alda Ashgrove');
    click(row('Quirk')?.querySelector('button'));
    click(tile('Guard'));
    expect(tile('Guard')?.classList.contains('is-selected')).toBe(true);
    expect(tile('Guard')?.textContent).toContain('AC 16 · HP 11 · CR 1/8');
    if (select) {
      select.value = BENCH;
      select.dispatchEvent(new Event('change'));
    }
    click(el.querySelector('button.mod-cta'));
    await Promise.resolve();
    const calls = create.mock.calls as unknown as [NpcChoices, string][];
    expect(calls[0]?.[0]).toMatchObject({
      name: 'Alda Ashgrove',
      quirk: tablesFor('en').quirks[0],
    });
    expect(calls[0]?.[0].archetype?.name).toBe('Guard');
    expect(calls[0]?.[1]).toBe(BENCH);
  });

  it('rolls names and looks for the chosen race tile, in the dialog’s language', () => {
    const { row, input, click, tile } = open('de');
    expect(tile('Zwerg')?.textContent).toContain('Mittelgroß · 7,5 m · Dunkelsicht 18 m');
    expect(tile('Kämpfer')?.textContent).toContain('W10 · STÄ, GES');
    click(tile('Zwerg'));
    click(row('Name')?.querySelector('button'));
    expect(input('Name')?.value).toBe('Adran Anvilhand');
    click(row('Appearance')?.querySelector('button'));
    expect(input('Appearance')?.value).toBe(
      'ein geflochtener roter Bart, tiefliegende braune Augen, rötliche, wettergegerbte Haut; Tintenfleckige Finger und eine Feder hinter dem Ohr',
    );
    click(row('Age')?.querySelector('button'));
    expect(input('Age')?.value).toBe('50');
  });

  it('rolls everything that is not locked, typing locks, and the preview follows', async () => {
    const { el, row, input, click, tile, type, preview, create } = open('en');
    type(input('Voice'), 'A whisper like dry paper');
    expect(row('Voice')?.classList.contains('is-locked')).toBe(true);
    // The quirk's lock, by hand.
    click(row('Quirk')?.querySelectorAll('button')[1]);
    click(el.querySelector('.dnd5e-npc-roll-all'));
    expect(input('Voice')?.value).toBe('A whisper like dry paper');
    expect(input('Quirk')?.value).toBe('');
    expect(input('Hook')?.value).toBe(tablesFor('en').hook[0]);
    expect(tile('Barbarian')?.classList.contains('is-selected')).toBe(true);
    const name = input('Name')?.value ?? '';
    expect(name).not.toBe('');
    expect(preview()?.querySelector('.dnd5e-npc-card-name')?.textContent).toBe(name);
    expect(preview()?.querySelector('.dnd5e-npc-card-sub')?.textContent).toContain('Dwarf');
    // Style C: the preview's head is a section head, its tags are pills.
    expect(
      preview()?.querySelector('.dnd5e-npc-card-eyebrow.dnd5e-section-head')?.textContent,
    ).toBe('Preview');
    expect(texts(preview() ?? el, '.dnd5e-npc-card-tags .dnd5e-pill')).toContain('Barbarian');
    expect(preview()?.textContent).toContain('A whisper like dry paper');
    expect(preview()?.querySelector('.is-secret')?.textContent).toContain(
      tablesFor('en').secret[0],
    );
    click(el.querySelector('button.mod-cta'));
    await Promise.resolve();
    const calls = create.mock.calls as unknown as [NpcChoices, string][];
    expect(calls[0]?.[0]).toMatchObject({ race: 'Dwarf', class: 'Barbarian' });
    expect(calls[0]?.[0].raceModel?.name).toBe('Dwarf');
  });

  it('writes a class tile by its English name, in the preview by its label', async () => {
    const { el, input, click, tile, type, preview, create } = open('de');
    click(tile('Magier'));
    expect(preview()?.textContent).toContain('Magier');
    type(input('Name'), 'Corvin');
    click(el.querySelector('button.mod-cta'));
    await Promise.resolve();
    const calls = create.mock.calls as unknown as [NpcChoices, string][];
    expect(calls[0]?.[0].class).toBe('Wizard');
  });

  it('keeps a race and a class typed in the search as free text', async () => {
    const { el, input, click, tile, type, create } = open('en');
    const [races, classes] = el.querySelectorAll<HTMLInputElement>('.dnd5e-npc-search');
    type(races, 'Owlfolk');
    click(tile('Use “Owlfolk”'));
    type(classes, 'Bell-ringer');
    click(tile('Use “Bell-ringer”'));
    type(input('Name'), 'Hoot');
    click(el.querySelector('button.mod-cta'));
    await Promise.resolve();
    const calls = create.mock.calls as unknown as [NpcChoices, string][];
    expect(calls[0]?.[0]).toMatchObject({
      race: 'Owlfolk',
      class: 'Bell-ringer',
      raceModel: null,
      archetype: null,
    });
  });

  it('keeps the preview’s shape: empty, rolled in full, free race and class', async () => {
    const shape = (el: Element | null | undefined) => {
      if (!el) throw new Error('no preview');
      return domShape(el);
    };
    const empty = open('en');
    await expect(shape(empty.preview())).toMatchFileSnapshot(shapeFile('npc preview empty'));
    root.empty();
    for (const lang of ['en', 'de'] as const) {
      const full = open(lang);
      full.click(full.el.querySelector('.dnd5e-npc-roll-all'));
      full.click(full.tile('Guard'));
      full.type(full.input('Alignment'), 'lawful neutral');
      full.type(full.input('Age'), 'old');
      await expect(shape(full.preview())).toMatchFileSnapshot(
        shapeFile(`npc preview full ${lang}`),
      );
      root.empty();
    }
    const free = open('en');
    const [races, classes] = free.el.querySelectorAll<HTMLInputElement>('.dnd5e-npc-search');
    free.type(races, 'Owlfolk');
    free.click(free.tile('Use “Owlfolk”'));
    free.type(classes, 'Bell-ringer');
    free.click(free.tile('Use “Bell-ringer”'));
    free.type(free.input('Name'), 'Hoot');
    free.type(free.input('Age'), '40');
    await expect(shape(free.preview())).toMatchFileSnapshot(
      shapeFile('npc preview free race and class'),
    );
  });

  it('refuses without a name', () => {
    const { el, click, create, preview } = open('en');
    expect(preview()?.querySelector('.dnd5e-npc-card-hint')?.textContent).toBe(
      'Pick a race and an archetype, or roll everything.',
    );
    click(el.querySelector('button.mod-cta'));
    expect(create).not.toHaveBeenCalled();
    expect(notices[notices.length - 1]).toBe('Give the NPC a name');
  });
});

describe('New archetype dialog', () => {
  it('hands over the name and the archetype to start from', async () => {
    const create = vi.fn(() => Promise.resolve());
    const modal = new NewFromBaseModal(app, t, archetypeKind(app, t, SRD_NPCS), create);
    modal.onOpen();
    const [name, base] = [...modal.contentEl.querySelectorAll('input')];
    if (name && base) {
      name.value = 'Archive Spy';
      name.dispatchEvent(new Event('input'));
      base.value = 'spy';
      base.dispatchEvent(new Event('input'));
    }
    modal.contentEl.querySelector('button.mod-cta')?.dispatchEvent(new MouseEvent('click'));
    await Promise.resolve();
    const calls = create.mock.calls as unknown as [string, { name: string } | null][];
    expect(calls[0]?.[0]).toBe('Archive Spy');
    expect(calls[0]?.[1]?.name).toBe('Spy');
  });
});

describe('popover', () => {
  // The frozen copy of the example notes: the shapes and writes below pin them.
  const frozenNotes = loadFrozenVault();
  const frozenWorld = buildWorld(frozenNotes);
  const frozenApp = {
    ...app,
    metadataCache: {
      getFileCache: (file: { path: string }) => ({
        frontmatter: frozenNotes.find((n) => n.path === file.path)?.frontmatter,
      }),
    },
  } as unknown as App;

  it('shows an inherited value with where it comes from', () => {
    const popover = new ValuePopover(root, {
      app: frozenApp,
      t,
      stepNames: () => [],
      openCard: () => {},
      offerLog: () => {},
    });
    popover.open({ subject: BENCH, target: ORDER, at: { x: 0, y: 0 } }, frozenWorld, 'public');
    expect(texts(root, '.dnd5e-popover-title')).toEqual(['The Bench → Order of the Lantern']);
    expect(root.querySelector('.dnd5e-popover input[type="range"]')).not.toBeNull();
    expect(root.textContent).toContain('The Gutter Court');
  });

  it('leaves no document listener after close, even before the deferred one ran', () => {
    vi.useFakeTimers();
    const add = vi.spyOn(root.ownerDocument, 'addEventListener');
    const remove = vi.spyOn(root.ownerDocument, 'removeEventListener');
    const popover = new ValuePopover(root, {
      app: frozenApp,
      t,
      stepNames: () => [],
      openCard: () => {},
      offerLog: () => {},
    });
    popover.open({ subject: BENCH, target: ORDER, at: { x: 0, y: 0 } }, frozenWorld, 'public');
    popover.close();
    vi.runAllTimers();
    const count = (spy: typeof add, type: string) =>
      spy.mock.calls.filter((c) => c[0] === type).length;
    // The deferred pointerdown listener must never be added after the popover closed.
    expect(count(add, 'pointerdown')).toBe(0);
    expect(count(add, 'keydown')).toBe(count(remove, 'keydown'));
    add.mockRestore();
    remove.mockRestore();
    vi.useRealTimers();
  });

  const shapeOf = (subject: string, target: string, mode: 'public' | 'true') => {
    const popover = new ValuePopover(root, {
      app: frozenApp,
      t,
      stepNames: () => [],
      openCard: () => {},
      offerLog: () => {},
    });
    popover.open({ subject, target, at: { x: 0, y: 0 } }, frozenWorld, mode);
    const el = root.querySelector('.dnd5e-popover');
    if (el === null) throw new Error('no popover');
    const shape = domShape(el);
    popover.close();
    return shape;
  };

  it('keeps its shape: inherited, own with a reason, secret', async () => {
    await expect(shapeOf(BENCH, ORDER, 'public')).toMatchFileSnapshot(
      shapeFile('popover inherited'),
    );
    await expect(shapeOf(ORDER, COURT, 'public')).toMatchFileSnapshot(
      shapeFile('popover own with why'),
    );
    await expect(shapeOf(BENCH, ORDER, 'true')).toMatchFileSnapshot(shapeFile('popover secret'));
  });

  /** A popover on one note held in memory; `entry` finds the target's entry in it. */
  const onNote = (subject: string, target: string, mode: 'public' | 'true', entry: RegExp) => {
    const path = `${subject}/factions.md`;
    const note = { original: readFrozenNote(path), text: '' };
    note.text = note.original;
    const writes: string[] = [];
    const fileApp = {
      ...frozenApp,
      vault: {
        getFileByPath: (p: string) => ({ path: p }),
        read: () => Promise.resolve(note.text),
        process: (_file: unknown, edit: (s: string) => string) => {
          note.text = edit(note.text);
          writes.push(entry.exec(note.text)?.[0] ?? '(gone)');
          return Promise.resolve(note.text);
        },
      },
    } as unknown as App;
    const offerLog = vi.fn();
    const openCard = vi.fn();
    const popover = new ValuePopover(root, {
      app: fileApp,
      t,
      stepNames: () => [],
      openCard,
      offerLog,
    });
    popover.open({ subject, target, at: { x: 0, y: 0 } }, frozenWorld, mode);
    const el = root.querySelector('.dnd5e-popover');
    const slider = el?.querySelector<HTMLInputElement>('input[type="range"]');
    if (!el || !slider) throw new Error('no popover');
    const settle = async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    const slide = async (value: number) => {
      slider.value = String(value);
      slider.dispatchEvent(new Event('input'));
      expect(el.querySelector('.dnd5e-card-chip')?.textContent).toBe(`+${value}`);
      slider.dispatchEvent(new Event('change'));
      await settle();
    };
    const button = (text: string) =>
      [...el.querySelectorAll('button')]
        .find((b) => b.textContent === text)
        ?.dispatchEvent(new MouseEvent('click'));
    const logged = () => offerLog.mock.calls.map(([c]: unknown[]) => c);
    return { path, note, writes, el, slide, settle, button, logged, openCard };
  };

  it('shares one state between the slider, its commits and Reset', async () => {
    const gutter = /^ {2}The Gutter Court:[^\n]*(\n {4}[^\n]*)*/m;
    const { path, writes, slide, settle, button, logged, openCard } = onNote(
      ORDER,
      COURT,
      'public',
      gutter,
    );
    await slide(3);
    await slide(1);
    // Reset compares with what the popover wrote last, not with the entry it was drawn from.
    button('Reset to inherited');
    await settle();
    const change = { from: 'Order of the Lantern', to: 'The Gutter Court', secret: false };
    expect(logged()).toEqual([
      { ...change, before: -2, after: 3 },
      { ...change, before: 3, after: 1 },
      { ...change, before: 1, after: null },
    ]);
    await expect(writes).toMatchFileSnapshot(shapeFile('popover writes slider and reset'));
    button('Open card');
    expect(openCard).toHaveBeenCalledWith({ path, field: 'relations', target: COURT });
    expect(root.querySelector('.dnd5e-popover')).toBeNull();
  });

  it('turns an inherited value into an own one, then sets it', async () => {
    const order = /^ {2}Order of the Lantern:[^\n]*(\n {4}[^\n]*)*/m;
    const { writes, slide, logged } = onNote(BENCH, ORDER, 'public', order);
    await slide(3);
    await slide(1);
    const change = { from: 'The Bench', to: 'Order of the Lantern', secret: false };
    expect(logged()).toEqual([
      { ...change, before: -4, after: 3 },
      { ...change, before: 3, after: 1 },
    ]);
    await expect(writes).toMatchFileSnapshot(shapeFile('popover writes inherited to own'));
  });

  it('writes the reason on Enter and on blur, only when it changed', async () => {
    const { note, el } = onNote(ORDER, COURT, 'public', /$^/);
    const why = el.querySelector<HTMLInputElement>('.dnd5e-popover-why');
    if (!why) throw new Error('no reason');
    why.dispatchEvent(new Event('blur'));
    await Promise.resolve();
    expect(note.text).toBe(note.original);
    why.value = 'The bridge fight';
    why.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(note.text).toContain('why: "The bridge fight"');
    // A second edit compares with the reason the popover wrote last: written without a redraw.
    why.value = 'On the quay';
    why.dispatchEvent(new Event('blur'));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(note.text).toContain('why: "On the quay"');
    // Blur again without a change writes nothing.
    const written = note.text;
    why.dispatchEvent(new Event('blur'));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(note.text).toBe(written);
    // Escape closes the popover.
    activeDocument.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(root.querySelector('.dnd5e-popover')).toBeNull();
  });

  it('writes a reason once on Enter then blur', async () => {
    const { note, el, writes } = onNote(ORDER, COURT, 'public', /$^/);
    const why = el.querySelector<HTMLInputElement>('.dnd5e-popover-why');
    if (!why) throw new Error('no reason');
    const notices0 = notices.length;
    why.value = 'The bridge fight';
    why.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    why.dispatchEvent(new Event('blur'));
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(writes).toHaveLength(1);
    expect(notices).toHaveLength(notices0);
    expect(note.text).toContain('why: "The bridge fight"');
    why.value = 'On the quay';
    why.dispatchEvent(new Event('blur'));
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(writes).toHaveLength(2);
    expect(note.text).toContain('why: "On the quay"');
  });

  it('still refuses a write after someone else changed the note', async () => {
    const { note, el, slide, settle, button, logged } = onNote(ORDER, COURT, 'public', /$^/);
    await slide(3);
    // Someone else changes the value: Reset after the popover's own write is refused.
    note.text = note.text.replace('value: 3', 'value: 4');
    const outside = note.text;
    button('Reset to inherited');
    await settle();
    expect(note.text).toBe(outside);
    expect(logged()).toHaveLength(1);
    // Same for the reason: the popover's own write is followed, someone else's is not.
    const why = el.querySelector<HTMLInputElement>('.dnd5e-popover-why');
    if (!why) throw new Error('no reason');
    why.value = 'The bridge fight';
    why.dispatchEvent(new Event('blur'));
    await settle();
    expect(note.text).toContain('why: "The bridge fight"');
    note.text = note.text.replace('The bridge fight', 'The quay');
    const outsideWhy = note.text;
    why.value = 'On the quay';
    why.dispatchEvent(new Event('blur'));
    await settle();
    expect(note.text).toBe(outsideWhy);
  });
});

describe('tension panel', () => {
  it('lists the tensions of the example vault', async () => {
    const cache = {
      current: world,
      get: () => Promise.resolve(world),
      onChange: () => () => {},
    } as unknown as WorldCache;
    const view = new TensionView({} as WorkspaceLeaf, {
      cache,
      modes: new ModeStore(),
      t,
      thresholds: () => DEFAULT_THRESHOLDS,
      openNote: () => {},
      editValue: () => {},
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    expect(root.querySelectorAll('.dnd5e-tensions-line').length).toBeGreaterThan(0);
    expect(texts(root, '.dnd5e-tensions-name')).toContain('Mira Voss');
    expect(root.querySelector('.dnd5e-tensions-head .dnd5e-pill')?.textContent).toBe('Public');
    expect(
      [...root.querySelectorAll('.dnd5e-tensions-group > .dnd5e-card-section-title')].every((h) =>
        h.classList.contains('dnd5e-section-head'),
      ),
    ).toBe(true);
  });
});

describe('warnings dialog', () => {
  it('shows the numbers as tiles, groups under section heads, subjects as pills', () => {
    const modal = new WarningsModal(app, world, t, () => {});
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const entities = [...world.entities.values()];
    expect(texts(el, '.dnd5e-warnings-stats .dnd5e-tile-value')).toEqual([
      String(entities.filter((e) => e.kind === 'faction' && !e.pseudo).length),
      String(entities.filter((e) => e.kind === 'character').length),
      String(world.warnings.length),
    ]);
    expect(texts(el, '.dnd5e-warnings-stats .dnd5e-tile-label')).toEqual([
      'factions',
      'characters',
      'warnings',
    ]);
    expect(el.querySelector('.dnd5e-warnings-stats .dnd5e-tile.is-alert')).not.toBeNull();
    const groups = [...el.querySelectorAll('.dnd5e-warnings-group')];
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.every((g) => g.classList.contains('dnd5e-section-head'))).toBe(true);
    const chips = [...el.querySelectorAll('.dnd5e-warnings-chip')];
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.every((c) => c.classList.contains('dnd5e-pill'))).toBe(true);
  });
});

/** An invented catalogue spell: no text from any book. */
const entry = (patch: Partial<SrdSpell>): SrdSpell => ({
  index: 'phb24/ember-thread',
  name: 'Ember Thread',
  level: 1,
  school: 'evocation',
  casting: '1 action',
  range: '30 feet',
  components: ['V'],
  material: '',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  classes: ['wizard'],
  damage: ['fire'],
  save: null,
  attack: null,
  text: '',
  higher: '',
  rules: '2024',
  source: 'phb24',
  nameDe: 'Glutfaden',
  summary: { en: 'A thread of fire.', de: 'Ein Faden aus Feuer.' },
  ...patch,
});

describe('spellbook', () => {
  const openNote = vi.fn();
  async function open(
    lang: 'en' | 'de',
    state: unknown = null,
    own: SrdSpell[] = [],
    catalogue: SrdSpell[] = [],
    srd52: readonly SrdSpell[] = srd52Spells(),
  ) {
    const saved: SpellbookState[] = [];
    const view = new SpellbookView({} as WorkspaceLeaf, {
      t,
      lang: () => lang,
      state: () => state,
      saveState: (s) => saved.push(s),
      own: () => own,
      onOwnChange: () => () => undefined,
      srd52: () => srd52,
      catalogue: () => catalogue,
      onCatalogueChange: () => () => undefined,
      openNote,
      newSpell: vi.fn(),
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const rows = () => [...el.querySelectorAll<HTMLElement>('.dnd5e-spells-row')];
    const row = (name: string) =>
      rows().find((r) => r.querySelector('.dnd5e-spells-row-name')?.textContent === name);
    const chip = (text: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-spells-chip')].find((c) =>
        c.textContent?.startsWith(text),
      );
    return { el, rows, row, chip, saved, view };
  }

  it('lists all 658 spells (SRD 5.1 and 5.2.1) by level and opens a card on a click', async () => {
    const { el, rows, row } = await open('en');
    expect(rows()).toHaveLength(658);
    expect(texts(el, '.dnd5e-spells-level > span:first-child').slice(0, 2)).toEqual([
      'Cantrip',
      'Level 1',
    ]);
    expect(el.querySelector('.dnd5e-spells-count')?.textContent).toBe('658 spells');
    row('Fireball')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-card-name')).toEqual(['Fireball']);
    expect(texts(el, '.dnd5e-spells-card-other')).toEqual(['Feuerball']);
    expect(texts(el, '.dnd5e-spells-card-level')).toEqual(['3rd-level evocation']);
    expect(texts(el, '.dnd5e-spells-card .dnd5e-tile-value')).toEqual([
      '1 action',
      '150 feet',
      'V, S, M',
      'Instantaneous',
    ]);
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain('8d6 fire damage');
    expect(row('Fireball')?.classList.contains('is-selected')).toBe(true);
    // Style C: casting time, range, components, duration as tiles; badges and classes as pills;
    // the card's sections and the list's levels as section heads.
    expect(texts(el, '.dnd5e-spells-card .dnd5e-tile-label')).toEqual([
      'Casting time',
      'Range',
      'Components',
      'Duration',
    ]);
    expect(texts(el, '.dnd5e-spells-badges .dnd5e-pill')).toEqual(['Fire', 'Dexterity save']);
    expect(texts(el, '.dnd5e-spells-card .dnd5e-section-head')).toEqual([
      'At higher levels',
      'Classes',
    ]);
    expect(texts(el, '.dnd5e-spells-classes .dnd5e-pill')).toEqual(['Sorcerer', 'Wizard']);
    expect(el.querySelector('.dnd5e-spells-level')?.classList.contains('dnd5e-section-head')).toBe(
      true,
    );
  });

  it('filters by level chips and school, and keeps the filters', async () => {
    const { el, rows, chip, saved } = await open('en');
    chip('Level 3')?.dispatchEvent(new MouseEvent('click'));
    chip('Evocation')?.dispatchEvent(new MouseEvent('click'));
    expect(rows().length).toBeGreaterThan(0);
    expect(
      rows().every((r) =>
        r.querySelector('.dnd5e-spells-row-meta')?.textContent?.startsWith('Evocation'),
      ),
    ).toBe(true);
    expect(texts(el, '.dnd5e-spells-level > span:first-child')).toEqual(['Level 3']);
    const on = chip('Level 3');
    expect(on?.classList.contains('dnd5e-pill')).toBe(true);
    expect(on?.classList.contains('is-active')).toBe(true);
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    expect(saved[saved.length - 1]?.filters).toMatchObject({ levels: [3], schools: ['evocation'] });
  });

  it('shows German names and meta, finds German names, and switches the card’s language', async () => {
    const { el, rows, row } = await open('de', {
      filters: { query: 'magisches gesch' },
      selected: null,
    });
    expect(rows().map((r) => r.dataset.spell)).toEqual(['magic-missile', 'srd52/magic-missile']);
    row('Magisches Geschoss')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-card-level')).toEqual(['Hervorrufung des 1. Grades']);
    expect(texts(el, '.dnd5e-spells-card .dnd5e-tile-value')).toEqual([
      '1 Aktion',
      '36 m',
      'V, G',
      'Unmittelbar',
    ]);
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain(
      'Du erschaffst drei leuchtende Pfeile aus magischer Energie.',
    );
    const en = [...el.querySelectorAll('.dnd5e-spells-card .dnd5e-world-segmented button')].find(
      (b) => b.textContent === 'EN',
    );
    en?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-card-name')).toEqual(['Magic Missile']);
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain('three glowing darts');
  });

  it('lists own spells marked "own", with their note one click away', async () => {
    const ember = parseOwnSpell({
      path: 'Spells/Ember Lance.md',
      basename: 'Ember Lance',
      frontmatter: { type: 'spell', level: 2, school: 'evocation', range: '60 feet' },
      body: 'A lance of embers.',
    });
    if (ember === null) throw new Error('no spell');
    const { el, rows, row } = await open('de', null, [ember]);
    expect(rows()).toHaveLength(659);
    expect(row('Ember Lance')?.querySelector('.dnd5e-spells-mark.is-own')?.textContent).toBe('own');
    row('Ember Lance')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-card-other')).toEqual([]);
    expect(texts(el, '.dnd5e-spells-card .dnd5e-tile-value')[1]).toBe('18 m');
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain('A lance of embers.');
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe(
      'Own spell · Spells/Ember Lance.md',
    );
    el.querySelector('.dnd5e-spells-note')?.dispatchEvent(new MouseEvent('click'));
    expect(openNote).toHaveBeenCalledWith('Spells/Ember Lance.md');
  });

  it('lists catalogue spells with their rule set, book filter, summary or library text', async () => {
    // Invented catalogue entries: no text from any book.
    const thread = entry({});
    const lantern = entry({
      index: 'xge/gloom-lantern',
      name: 'Gloom Lantern',
      nameDe: 'Düsterlaterne',
      rules: '2014',
      source: 'xge',
      library: { text: 'The full words of the lantern.', higher: '' },
    });
    const { el, rows, row, chip } = await open('en', null, [], [thread, lantern]);
    expect(rows()).toHaveLength(660);
    expect(row('Ember Thread')?.querySelector('.dnd5e-spells-rules')?.textContent).toBe('2024');
    expect(row('Gloom Lantern')?.querySelector('.dnd5e-spells-rules')).toBeNull();
    chip('2024')?.dispatchEvent(new MouseEvent('click'));
    expect(rows()).toHaveLength(340);
    expect(rows().filter((r) => !r.dataset.spell?.startsWith('srd52/'))).toHaveLength(1);
    expect(row('Ember Thread')?.dataset.spell).toBe('phb24/ember-thread');
    chip('2024')?.dispatchEvent(new MouseEvent('click'));
    const book = el.querySelector<HTMLSelectElement>('.dnd5e-spells-book');
    expect([...(book?.options ?? [])].map((o) => o.value)).toEqual([
      '',
      'srd',
      'srd52',
      'xge',
      'phb24',
    ]);
    expect([...(book?.options ?? [])].map((o) => o.textContent).slice(1, 3)).toEqual([
      'SRD 5.1',
      'SRD 5.2.1',
    ]);
    if (book === null) throw new Error('no book filter');
    book.value = 'xge';
    book.dispatchEvent(new Event('change'));
    expect(rows().map((r) => r.dataset.spell)).toEqual(['xge/gloom-lantern']);
    el.querySelector<HTMLSelectElement>('.dnd5e-spells-book')!.value = '';
    el.querySelector('.dnd5e-spells-book')?.dispatchEvent(new Event('change'));
    row('Ember Thread')?.dispatchEvent(new MouseEvent('click'));
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain('A thread of fire.');
    expect(texts(el, '.dnd5e-spells-library')).toEqual([
      "Full text: add the library note for Player's Handbook (2024).",
    ]);
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe("Player's Handbook (2024)");
    row('Gloom Lantern')?.dispatchEvent(new MouseEvent('click'));
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain(
      'The full words of the lantern.',
    );
    expect(texts(el, '.dnd5e-spells-library')).toEqual([]);
    const de = await open('de', null, [], [thread, lantern]);
    de.row('Düsterlaterne')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(de.el, '.dnd5e-spells-library')).toEqual([
      'Full text from your library, in English.',
    ]);
    expect(de.el.querySelector('.dnd5e-spells-source')?.textContent).toBe(
      'Xanathars Ratgeber für alles',
    );
  });

  it("names the older print a spell's library text comes from, and every book in the hint", async () => {
    const base: Partial<SrdSpell> = {
      index: 'xge/gloom-lantern',
      name: 'Gloom Lantern',
      nameDe: 'Düsterlaterne',
      level: 1,
      school: 'evocation',
      classes: ['wizard'],
      rules: '2014',
      source: 'xge',
      reprints: ['eepc'],
    };
    const older = entry({
      ...base,
      library: { text: 'The words of the old print.', higher: '', from: 'eepc' },
    });
    const { el, row } = await open('en', null, [], [older]);
    row('Gloom Lantern')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-library')).toEqual([
      "Full text from your library: Elemental Evil Player's Companion, an older print.",
    ]);
    const de = await open('de', null, [], [older]);
    de.row('Düsterlaterne')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(de.el, '.dnd5e-spells-library')).toEqual([
      // The test's `t` speaks English; the card's language picks the book's title.
      'Full text from your library: Elemental Evil Player’s Companion, an older print.',
    ]);
    const bare = await open('en', null, [], [entry(base)]);
    bare.row('Gloom Lantern')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(bare.el, '.dnd5e-spells-library')).toEqual([
      "Full text: add the library note for Xanathar's Guide to Everything or Elemental Evil Player's Companion.",
    ]);
  });

  it('opens a spell from a link, clearing filters that hide it', async () => {
    const { el, view } = await open('en', { filters: { levels: [9] }, selected: null });
    view.show('fireball');
    expect(texts(el, '.dnd5e-spells-card-name')).toEqual(['Fireball']);
    expect(el.querySelectorAll('.dnd5e-spells-row').length).toBe(658);
  });

  it('lists the SRD 5.2.1 Fireball with the 2024 pill beside the SRD 5.1 one', async () => {
    const { el, rows, chip } = await open('en');
    const fireballs = rows().filter(
      (r) => r.querySelector('.dnd5e-spells-row-name')?.textContent === 'Fireball',
    );
    expect(fireballs.map((r) => r.dataset.spell)).toEqual(['fireball', 'srd52/fireball']);
    expect(fireballs.map((r) => r.querySelector('.dnd5e-spells-rules')?.textContent)).toEqual([
      undefined,
      '2024',
    ]);
    fireballs[1]?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-spells-card .dnd5e-tile-value')).toEqual([
      'Action',
      '150 feet',
      'V, S, M',
      'Instantaneous',
    ]);
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe('SRD 5.2.1 · CC-BY-4.0');
    expect(texts(el, '.dnd5e-spells-library')).toEqual([]);
    const book = el.querySelector<HTMLSelectElement>('.dnd5e-spells-book')!;
    book.value = 'srd52';
    book.dispatchEvent(new Event('change'));
    expect(rows()).toHaveLength(339);
    expect(chip('Level 3')?.querySelector('.dnd5e-spells-chip-count')?.textContent).toBe('42');
  });

  it('shows a Player’s Handbook (2024) library text on the SRD 5.2.1 card in English only', async () => {
    const withText = srd52Spells().map((s) =>
      s.index === 'srd52/acid-arrow'
        ? { ...s, library: { text: 'The words of the library note.', higher: '' } }
        : s,
    );
    const state = { selected: 'srd52/acid-arrow' };
    const { el } = await open('en', state, [], [], withText);
    expect(texts(el, '.dnd5e-spells-library')).toEqual([
      "Text from your library: Player's Handbook (2024).",
    ]);
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain(
      'The words of the library note.',
    );
    // The footer names the source of the text shown: the book, not the CC-BY SRD.
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe("Player's Handbook (2024)");
    const de = await open('de', state, [], [], withText);
    expect(texts(de.el, '.dnd5e-spells-library')).toEqual([]);
    expect(de.el.querySelector('.dnd5e-spells-text')?.textContent).not.toContain('library note');
    expect(de.el.querySelector('.dnd5e-spells-source')?.textContent).toBe('SRD 5.2.1 · CC-BY-4.0');
  });

  it('keeps the SRD 5.2.1 text when the library section is empty', async () => {
    const empty = srd52Spells().map((s) =>
      s.index === 'srd52/acid-arrow' ? { ...s, library: { text: '', higher: '' } } : s,
    );
    const { el } = await open('en', { selected: 'srd52/acid-arrow' }, [], [], empty);
    expect(el.querySelector('.dnd5e-spells-text')?.textContent).toContain('acid');
    expect(texts(el, '.dnd5e-spells-library')).toEqual([]);
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe('SRD 5.2.1 · CC-BY-4.0');
  });

  it('opens the SRD 5.2.1 card for a saved selection of a dropped phb24 entry', async () => {
    const { el, rows } = await open('en', {
      filters: { sources: ['phb24'] },
      selected: 'phb24/fireball',
    });
    expect(rows()).toHaveLength(0);
    expect(texts(el, '.dnd5e-spells-card-name')).toEqual(['Fireball']);
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe('SRD 5.2.1 · CC-BY-4.0');
    const gone = await open('en', { selected: 'phb24/no-such-spell' });
    expect(gone.el.querySelector('.dnd5e-spells-pick')).not.toBeNull();
    // The dead key is not kept: the next save holds no selection.
    gone.chip('Level 1')?.dispatchEvent(new MouseEvent('click'));
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    expect(gone.saved[gone.saved.length - 1]).toMatchObject({ selected: null });
  });

  describe('the card (characterisation, Q2)', () => {
    const ember = parseOwnSpell({
      path: 'Spells/Ember Lance.md',
      basename: 'Ember Lance',
      frontmatter: { type: 'spell', level: 2, school: 'evocation', range: '60 feet' },
      body: 'A lance of embers.',
    });
    const thread = entry({});
    const lantern = entry({
      index: 'xge/gloom-lantern',
      name: 'Gloom Lantern',
      nameDe: 'Düsterlaterne',
      rules: '2014',
      source: 'xge',
      reprints: ['eepc'],
      library: { text: 'The full words of the lantern.', higher: 'More words.' },
    });
    const older = entry({
      index: 'xge/old-lantern',
      name: 'Old Lantern',
      rules: '2014',
      source: 'xge',
      library: { text: 'The words of the old print.', higher: '', from: 'eepc' },
    });
    async function card(lang: 'en' | 'de', selected: string | null, show = (s: string) => s) {
      const { el } = await open(lang, { filters: {}, selected }, ember === null ? [] : [ember], [
        thread,
        lantern,
        older,
      ]);
      const shape = domShape(el.querySelector('.dnd5e-spells-card') ?? el, show);
      document.body.empty();
      root = document.body.createDiv();
      return shape;
    }

    it('draws the card of SRD spells in English and German', async () => {
      for (const lang of ['en', 'de'] as const) {
        for (const index of [
          'fireball',
          'magic-missile',
          'detect-magic',
          'fire-bolt',
          'mage-hand',
        ]) {
          await expect(await card(lang, index, dataText)).toMatchFileSnapshot(
            shapeFile(`spell card srd ${lang} ${index}`),
          );
        }
      }
    });

    it('draws nothing picked, an own spell and catalogue spells with and without library text', async () => {
      for (const lang of ['en', 'de'] as const) {
        for (const index of [null, ember?.index ?? '', thread.index, lantern.index, older.index]) {
          await expect(await card(lang, index)).toMatchFileSnapshot(
            shapeFile(`spell card ${lang} ${String(index)}`),
          );
        }
      }
    });

    it('switches the card to the other language and back, and goes back to the list', async () => {
      const { el } = await open('en', { filters: {}, selected: 'fireball' });
      const button = (text: string) =>
        [...el.querySelectorAll<HTMLElement>('.dnd5e-spells-card .dnd5e-world-segmented button')]
          .find((b) => b.textContent === text)
          ?.click();
      button('DE');
      const german = domShape(el.querySelector('.dnd5e-spells-card') ?? el, dataText);
      button('EN');
      const english = domShape(el.querySelector('.dnd5e-spells-card') ?? el, dataText);
      await expect(joined({ german, english })).toMatchFileSnapshot(
        shapeFile('spell card switched language'),
      );
      el.querySelector<HTMLElement>('.dnd5e-spells-row')?.click();
      expect(el.classList.contains('is-card-open')).toBe(true);
      el.querySelector<HTMLElement>('.dnd5e-spells-back')?.click();
      expect(el.classList.contains('is-card-open')).toBe(false);
      expect(document.activeElement).toBe(el.querySelector('.dnd5e-spells-list'));
    });
  });

  it('rolls attacks, damage, saves and skills from a stat block; Shift and the menu add an edge', async () => {
    const owlbear = srdMonsters().find((m) => m.index === 'owlbear');
    const rolled: [Check, Edge][] = [];
    renderStatblock(root, parseStatblock(parse(owlbear?.yaml ?? '')), {
      t,
      markdown: (md, target) => {
        target.createEl('p', { text: md });
      },
      roll: (check, edge) => rolled.push([check, edge]),
    });
    await new Promise((r) => window.setTimeout(r, 0));
    expect(texts(root, '.dnd5e-sb-ability')).toEqual([
      'STR20+5',
      'DEX12+1',
      'CON17+3',
      'INT3−4',
      'WIS12+1',
      'CHA7−2',
    ]);
    // The Beak's row: its attack and damage as buttons beside the name; the text keeps its own.
    const beak = [...root.querySelectorAll('.dnd5e-sb-action-row')].find(
      (r) => r.querySelector('.dnd5e-sb-action-name')?.textContent === 'Beak',
    );
    expect(texts(beak ?? root, '.dnd5e-sb-roll')).toEqual(['+7', '1d10+5']);
    beak?.querySelector<HTMLElement>('.dnd5e-sb-roll')?.dispatchEvent(new MouseEvent('click'));
    expect(rolled.pop()?.[0]).toMatchObject({ formula: 'd20+7', d20: true });
    const multiattack = [...root.querySelectorAll('.dnd5e-sb-entry')].find((e) =>
      e.textContent?.includes('Multiattack'),
    );
    expect(multiattack?.querySelector('.dnd5e-sb-action-row')).toBeNull();
    const all = [...root.querySelectorAll<HTMLElement>('.dnd5e-sb-roll:not(.dnd5e-sb-row-roll)')];
    // The six ability modifiers roll their checks.
    expect(all.slice(0, 6).map((b) => b.textContent)).toEqual(['+5', '+1', '+3', '−4', '+1', '−2']);
    const buttons = all.slice(6);
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Perception +3',
      '+7',
      '10 (1d10 + 5)',
      '+7',
      '14 (2d8 + 5)',
    ]);
    expect(root.textContent).toContain('Melee Weapon Attack: +7 to hit, reach 5 ft.');
    buttons[1]?.dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    buttons[2]?.dispatchEvent(new MouseEvent('click', { altKey: true }));
    buttons[0]?.dispatchEvent(new MouseEvent('contextmenu'));
    Menu.last?.items.find((i) => i.title === 'Disadvantage')?.click();
    // A critical hit: Shift on damage, or its menu.
    buttons[4]?.dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    buttons[2]?.dispatchEvent(new MouseEvent('contextmenu'));
    expect(Menu.last?.items.map((i) => i.title)).toEqual(['Normal', 'Critical hit']);
    Menu.last?.items[1]?.click();
    all[3]?.dispatchEvent(new MouseEvent('click'));
    expect(rolled.map(([c, e]) => [c.label, c.subject, c.formula, e])).toEqual([
      ['Owlbear: Beak', 'Owlbear rolls Beak', 'd20+7', 'adv'],
      ['Owlbear: Beak · damage', 'Owlbear rolls Beak damage', '1d10+5', 'normal'],
      ['Owlbear: Perception', 'Owlbear rolls Perception', 'd20+3', 'dis'],
      [
        'Owlbear: Claws · damage · critical',
        'Owlbear rolls Claws damage (critical)',
        '4d8+5',
        'normal',
      ],
      [
        'Owlbear: Beak · damage · critical',
        'Owlbear rolls Beak damage (critical)',
        '2d10+5',
        'normal',
      ],
      ['Owlbear: Intelligence check', 'Owlbear rolls Intelligence check', 'd20-4', 'normal'],
    ]);
  });

  it('finds an attack bonus after an italic label and leaves links alone', () => {
    const p = root.createEl('p');
    p.createEl('em').setText('Melee Attack Roll:');
    p.appendText(' +4, reach 5 ft. ');
    p.createEl('a').setText('7 (2d6)');
    p.appendText(' Hit: 5 (1d6 + 2) Piercing damage.');
    const rolled: string[] = [];
    linkEntryDice(p, 'Sable', 'Dagger', (check) => rolled.push(check.formula), t);
    const buttons = [...p.querySelectorAll<HTMLElement>('.dnd5e-sb-roll')];
    expect(buttons.map((b) => b.textContent)).toEqual(['+4', '5 (1d6 + 2)']);
    expect(p.textContent).toBe(
      'Melee Attack Roll: +4, reach 5 ft. 7 (2d6) Hit: 5 (1d6 + 2) Piercing damage.',
    );
    buttons.forEach((b) => b.dispatchEvent(new MouseEvent('click')));
    expect(rolled).toEqual(['d20+4', '1d6+2']);
  });

  it('links the spell names of a Spellcasting trait in a stat block', () => {
    const mage = SRD_NPCS.find((n) => n.name === 'Mage');
    const opened: string[] = [];
    renderStatblock(root, parseStatblock(parse(mage?.yaml ?? '')), {
      t,
      markdown: (md, target) => {
        target.createEl('p', { text: md });
      },
      spells: (target) => linkSpells(target, spellFinder(srdSpells()), (i) => opened.push(i)),
    });
    return new Promise<void>((resolve) =>
      window.setTimeout(() => {
        const links = [...root.querySelectorAll<HTMLElement>('.dnd5e-spell-link')];
        expect(links.map((l) => l.textContent)).toContain('fire bolt');
        expect(links.map((l) => l.textContent)).toContain('greater invisibility');
        expect(links.some((l) => l.textContent === 'Spellcasting')).toBe(false);
        links.find((l) => l.textContent === 'fireball')?.dispatchEvent(new MouseEvent('click'));
        expect(opened).toEqual(['fireball']);
        // Only the Spellcasting trait: the Dagger's text keeps no links.
        expect(root.textContent).toContain('Dagger');
        resolve();
      }, 0),
    );
  });
});

describe('spell card', () => {
  const t = createT('en');
  const draw = (spell: { index: string }, lang: 'en' | 'de') => {
    const card = document.createElement('div');
    const found = [...srdSpells(), ...srd52Spells()].find((s) => s.index === spell.index);
    renderSpellCard(card, found!, { t, lang, render: (md, el) => el.setText(md) });
    return card;
  };

  it("renders the spellbook's card without a bar's optional buttons", () => {
    const card = draw({ index: 'fireball' }, 'en');
    expect(card.querySelector('.dnd5e-spells-card-name')?.textContent).toBe('Fireball');
    expect(card.querySelector('.dnd5e-spells-back')).toBeNull();
    expect(card.querySelector('.dnd5e-spells-note')).toBeNull();
    expect(card.querySelector('.dnd5e-world-segmented')).toBeNull();
    expect(card.querySelector('.dnd5e-spells-text')?.textContent).toContain('explosion of flame');
    expect(card.style.getPropertyValue('--dnd5e-school')).not.toBe('');
  });

  it('uses the SRD 5.2.1 German under its srd52 key', () => {
    const card = draw({ index: 'srd52/hellish-rebuke' }, 'de');
    const text = card.querySelector('.dnd5e-spells-text')?.textContent ?? '';
    expect(text.startsWith(deSpellText('srd52/hellish-rebuke')!.text.slice(0, 30))).toBe(true);
    expect(text).not.toContain(deSpellText('hellish-rebuke')!.text.slice(0, 30));
  });
});

describe('deck of many things', () => {
  const OMENS = 'Decks/Omens.md';
  const omens = ownDeckText({
    name: 'Omens',
    returns: false,
    cards: [
      { name: 'Heron', effect: 'A heron on the third lantern.', leaves: false, ends: false },
      { name: 'Bells', effect: 'Bells under the water.', leaves: false, ends: true },
    ],
  });
  const frontmatter = (text: string) =>
    parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Record<string, unknown>;

  /** Deck notes in memory, read and written as the store does. */
  function memorySource(standard: string | null = null) {
    const notes = new Map<string, string>([[OMENS, omens]]);
    if (standard !== null) notes.set('Deck of Many Things.md', standard);
    const pathOf = (key: string) => (key === STANDARD ? 'Deck of Many Things.md' : key);
    const indexes = (key: string, text: string) => {
      const cards = parseDeckNote(text).cards;
      return key === STANDARD
        ? cards.map((c) => cardByName(c.name)?.index ?? '')
        : ownCards(cards, frontmatter(text)).map((c) => c.index);
    };
    const source: DeckSource = {
      decks: () =>
        Promise.resolve([
          { key: STANDARD, title: '' },
          { key: OMENS, title: 'Omens' },
        ]),
      load: (key) => {
        const text = notes.get(pathOf(key));
        if (text === undefined) {
          return Promise.resolve({ key, path: null, size: 22, own: [], out: [], draws: [] });
        }
        const note = parseDeckNote(text);
        const ids = indexes(key, text);
        return Promise.resolve({
          key,
          path: pathOf(key),
          size: key === STANDARD ? 22 : null,
          own: key === STANDARD ? [] : ownCards(note.cards, frontmatter(text)),
          out: note.cards.flatMap((c, i) => (c.out ? [ids[i] ?? ''] : [])),
          draws: note.draws,
        });
      },
      party: () => Promise.resolve([{ name: 'Mira', path: 'Party/Mira.md' }]),
      record: (key, card, who) => {
        const path = pathOf(key);
        let next = notes.get(path) ?? standardDeckText(22, deckOf(22));
        const ids = indexes(key, next);
        const item = parseDeckNote(next).cards.find((c, i) => !c.out && ids[i] === card.index);
        if (card.leaves && item !== undefined) next = tickCard(next, item.line);
        const name = who?.path != null ? `[[${who.name}]]` : (who?.name ?? '');
        notes.set(path, appendDraw(next, drawEntry('2026-10-25', name, card.name)));
        return Promise.resolve();
      },
      reset: (key, all) => {
        const path = pathOf(key);
        notes.set(path, resetDeck(notes.get(path) ?? '', all));
        return Promise.resolve();
      },
      open: vi.fn(),
    };
    return { source, notes };
  }

  /** Random numbers that pick these positions in the pool, one per draw. */
  const picks = (...positions: [number, number][]) => {
    const queue = positions.map(([at, of]) => (at + 0.5) / of);
    return () => queue.shift() ?? 0;
  };

  async function open(
    lang: 'en' | 'de',
    random: () => number,
    options: { standard?: string | null; selected?: string; reset?: 'log' | 'all' | null } = {},
  ) {
    const { source, notes } = memorySource(options.standard ?? null);
    let selected = options.selected ?? STANDARD;
    const newDeck = vi.fn();
    const view = new DeckView({} as WorkspaceLeaf, {
      t: createT(lang),
      lang: () => lang,
      source,
      random,
      selected: () => selected,
      select: (key) => (selected = key),
      newDeck,
      confirmReset: () => Promise.resolve(options.reset ?? null),
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const settle = () => new Promise((resolve) => window.setTimeout(resolve, 0));
    const click = async (selector: string, text?: string) => {
      const button = [...el.querySelectorAll<HTMLElement>(selector)].find(
        (b) => text === undefined || b.textContent === text,
      );
      button?.dispatchEvent(new MouseEvent('click'));
      await settle();
      await settle();
    };
    return { el, notes, click, newDeck, view, settle };
  }

  it('draws the declared cards, writes the note and shows the history', async () => {
    const { el, notes, click } = await open('en', picks([1, 22], [6, 22]));
    expect(el.querySelectorAll('.dnd5e-deck-tile')).toHaveLength(22);
    expect(el.querySelector('.dnd5e-deck-empty')?.textContent).toBe('No card drawn yet.');
    // Style C: the deck's numbers as tiles, its sections as heads.
    expect(texts(el, '.dnd5e-deck-tiles .dnd5e-tile-label')).toEqual(['Cards', 'Gone', 'Draws']);
    expect(texts(el, '.dnd5e-deck-tiles .dnd5e-tile-value')).toEqual(['22', '0', '0']);
    expect(texts(el, '.dnd5e-section-head.dnd5e-deck-section')).toEqual(['The deck', 'Draws']);
    const input = el.querySelector<HTMLInputElement>('.dnd5e-deck-setup input');
    if (input === null) throw new Error('no input');
    input.value = 'Mira';
    input.dispatchEvent(new Event('input'));
    await click('.dnd5e-deck-stepper button[aria-label="+"]');
    expect(el.querySelector('.dnd5e-deck-count')?.textContent).toBe('2');
    await click('.dnd5e-deck-begin');
    expect(el.querySelector('.dnd5e-deck-status')?.textContent).toBe('2 draws left');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Sun']);
    expect(texts(el, '.dnd5e-deck-card .dnd5e-deck-corner')).toEqual(['K♦', 'K♦']);
    expect(el.querySelector('.dnd5e-deck-card-text')?.textContent).toContain('50,000 XP');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Throne']);
    expect(el.querySelector('.dnd5e-deck-status')?.textContent).toBe(
      'Every declared card is drawn.',
    );
    expect(parseDeckNote(notes.get('Deck of Many Things.md') ?? '').draws).toEqual([
      '2026-10-25 · [[Mira]] · Sun',
      '2026-10-25 · [[Mira]] · Throne',
    ]);
    expect(texts(el, '.dnd5e-deck-history-card')).toEqual(['K♥ Throne', 'K♦ Sun']);
    expect(texts(el, '.dnd5e-deck-tiles .dnd5e-tile-value')[2]).toBe('2');
    expect(el.querySelectorAll('.dnd5e-deck-drawn .dnd5e-pill')).toHaveLength(2);
    expect(texts(el, '.dnd5e-deck-history-meta')).toEqual([
      'Mira · 2026-10-25',
      'Mira · 2026-10-25',
    ]);
  });

  it('runs the Fool’s redraw and the Jester’s choice, and the leaving cards are out', async () => {
    // The Fool (20 of 22), then the Jester (20 of 21, the Fool gone), then Key (7 of 20).
    const { el, notes, click } = await open('de', picks([20, 22], [20, 21], [7, 20]));
    await click('.dnd5e-deck-begin');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Narr']);
    expect(texts(el, '.dnd5e-deck-badge')).toEqual(['Verlässt das Deck']);
    expect(el.querySelector('.dnd5e-deck-status')?.textContent).toBe(
      'Der Narr: zieh erneut — es zählt als derselbe Zug',
    );
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Possenreißer']);
    await click('.dnd5e-deck-actions button', 'Zwei weitere Karten ziehen');
    expect(el.querySelector('.dnd5e-deck-status')?.textContent).toBe('Noch 2 Züge');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Schlüssel']);
    expect(texts(el, '.dnd5e-deck-card .dnd5e-deck-corner')).toEqual(['D♥', 'D♥']);
    expect(texts(el, '.dnd5e-deck-tile.is-out .dnd5e-deck-tile-name')).toEqual([
      'Narr',
      'Possenreißer',
    ]);
    const note = parseDeckNote(notes.get('Deck of Many Things.md') ?? '');
    expect(note.cards.filter((c) => c.out).map((c) => c.name)).toEqual(['Fool', 'Jester']);
  });

  it('ends on The Void and looks a card up from the grid between drawings', async () => {
    const { el, click } = await open('en', picks([11, 22]));
    await click('.dnd5e-deck-stepper button[aria-label="+"]');
    await click('.dnd5e-deck-begin');
    await click('.dnd5e-deck-tile[data-card="moon"]');
    expect(el.querySelector('.dnd5e-deck-card-face')).toBeNull();
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['The Void']);
    expect(el.querySelector('.dnd5e-deck-status')?.textContent).toBe('The drawing has ended.');
    await click('.dnd5e-deck-tile[data-card="moon"]');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Moon']);
    expect(el.querySelector('.dnd5e-deck-card-text')?.textContent).toContain('1d3 times');
    await click('.dnd5e-deck-actions button', 'New drawing');
    expect(el.querySelector('.dnd5e-deck-begin')).not.toBeNull();
  });

  it('draws from an own deck picked in the list: drawn cards stay out, an ending card ends', async () => {
    const { el, notes, click, settle } = await open('en', picks([0, 2], [0, 1]));
    const picker = el.querySelector<HTMLSelectElement>('.dnd5e-deck-picker');
    expect([...(picker?.options ?? [])].map((o) => o.text)).toEqual([
      'Deck of Many Things (SRD)',
      'Omens',
    ]);
    if (picker === null) throw new Error('no picker');
    picker.value = OMENS;
    picker.dispatchEvent(new Event('change'));
    await settle();
    await settle();
    expect(texts(el, '.dnd5e-deck-title')).toEqual(['Omens']);
    expect(texts(el, '.dnd5e-deck-rules')).toEqual([
      'Each card drawn stays out until the deck is reset.',
    ]);
    expect(texts(el, '.dnd5e-deck-tile-name')).toEqual(['Heron', 'Bells']);
    await click('.dnd5e-deck-stepper button[aria-label="+"]');
    await click('.dnd5e-deck-begin');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Heron']);
    expect(el.querySelector('.dnd5e-deck-badge')).toBeNull();
    expect(el.querySelector('.dnd5e-deck-card-text')?.textContent).toContain('third lantern');
    await click('.dnd5e-deck-draw');
    expect(texts(el, '.dnd5e-deck-card-name')).toEqual(['Bells']);
    expect(texts(el, '.dnd5e-deck-badge')).toEqual(['Ends the drawing']);
    expect(el.querySelector('.dnd5e-deck-begin')).toBeNull();
    await click('.dnd5e-deck-actions button', 'New drawing');
    expect(el.querySelector<HTMLButtonElement>('.dnd5e-deck-begin')?.disabled).toBe(true);
    expect(parseDeckNote(notes.get(OMENS) ?? '').cards.every((c) => c.out)).toBe(true);
  });

  it('resets the history, or the history and every card', async () => {
    const used = appendDraw(tickCard(standardDeckText(22, deckOf(22)), 27), '2026-10-25 · Fool');
    expect(parseDeckNote(used).cards.find((c) => c.out)?.name).toBe('Fool');
    const log = await open('en', picks(), { standard: used, reset: 'log' });
    await log.click('.dnd5e-deck-reset');
    expect(log.el.querySelector('.dnd5e-deck-empty')?.textContent).toBe('No card drawn yet.');
    expect(texts(log.el, '.dnd5e-deck-tile.is-out .dnd5e-deck-tile-name')).toEqual(['Fool']);
    root.empty();
    const all = await open('en', picks(), { standard: used, reset: 'all' });
    await all.click('.dnd5e-deck-reset');
    expect(all.el.querySelectorAll('.dnd5e-deck-tile.is-out')).toHaveLength(0);
    expect(all.notes.get('Deck of Many Things.md')).toBe(standardDeckText(22, deckOf(22)));
  });

  it('opens the builder from the tab', async () => {
    const { click, newDeck } = await open('en', picks());
    await click('.dnd5e-deck-new');
    expect(newDeck).toHaveBeenCalledOnce();
  });
});

describe('deck builder', () => {
  function builder(lang: 'en' | 'de' = 'en') {
    const created: DraftDeck[] = [];
    const modal = new DeckBuilderModal(app, {
      t: createT(lang),
      lang,
      create: (deck) => {
        created.push(deck);
        return Promise.resolve();
      },
    });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const names = () =>
      [...el.querySelectorAll<HTMLInputElement>('.dnd5e-builder-row input')].map((i) => i.value);
    const press = (selector: string, text?: string) =>
      [...el.querySelectorAll<HTMLElement>(selector)]
        .find((b) => text === undefined || b.textContent === text)
        ?.dispatchEvent(new MouseEvent('click'));
    const type = (input: HTMLInputElement | HTMLTextAreaElement | null, value: string) => {
      if (input === null) throw new Error('no input');
      input.value = value;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('focus'));
    };
    return { modal, el, created, names, press, type };
  }

  it('builds a deck typed in by hand, the edited card in the preview', async () => {
    const { el, created, names, press, type } = builder();
    type(el.querySelector('.dnd5e-builder-name'), 'Road omens');
    expect(texts(el, '.dnd5e-npc-card-name')).toEqual(['Road omens']);
    type(el.querySelector('.dnd5e-builder-row input'), 'Crow');
    type(el.querySelector('.dnd5e-builder-row textarea'), 'Bad luck.');
    expect(texts(el, '.dnd5e-builder-face .dnd5e-deck-card-name')).toEqual(['Crow']);
    expect(el.querySelector('.dnd5e-builder-face .dnd5e-deck-card-text')?.textContent).toBe(
      'Bad luck.',
    );
    press('.dnd5e-builder-add');
    expect(names()).toEqual(['Crow', '']);
    const returns = el.querySelector<HTMLInputElement>('.dnd5e-builder-returns');
    if (returns === null) throw new Error('no toggle');
    returns.checked = false;
    returns.dispatchEvent(new Event('change'));
    expect(texts(el, '.dnd5e-npc-card-sub')[0]).toContain(
      'Each card drawn stays out until the deck is reset.',
    );
    expect(el.querySelector('.dnd5e-builder-flag')?.classList.contains('dnd5e-pill')).toBe(true);
    press('.dnd5e-builder-flag');
    expect(el.querySelector('.dnd5e-builder-count')?.textContent).toBe('1 card');
    press('button', 'Create deck');
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(created).toEqual([
      {
        name: 'Road omens',
        returns: false,
        cards: [{ name: 'Crow', effect: 'Bad luck.', leaves: false, ends: true }],
      },
    ]);
  });

  it('fills from pasted text, a JSON file and the standard deck', () => {
    const { modal, el, names, press } = builder('de');
    expect(texts(el, '.dnd5e-builder-sources .dnd5e-npc-tile-name')).toEqual([
      'Dem Standarddeck',
      'Eingefügtem Text',
      'JSON-Datei',
    ]);
    expect(
      modal.importText('| Card | Effect |\n| --- | --- |\n| Crow | Bad luck |\n- **Moth.** Light'),
    ).toBe(true);
    expect(names()).toEqual(['Crow', 'Moth']);
    modal.importJson(
      '{"name": "Imported", "returns": false, "cards": [{"name": "Owl", "text": "Wisdom"}]}',
    );
    expect(names()).toEqual(['Crow', 'Moth', 'Owl']);
    expect(el.querySelector<HTMLInputElement>('.dnd5e-builder-name')?.value).toBe('Imported');
    expect(el.querySelector<HTMLInputElement>('.dnd5e-builder-returns')?.checked).toBe(false);
    modal.importJson('not json');
    expect(notices[notices.length - 1]).toBe('Die Datei ist kein gültiges JSON.');
    press('.setting-item button[aria-label="Alle Karten entfernen"]');
    expect(names()).toEqual(['']);
    press('[data-source="standard"]');
    expect(names()).toHaveLength(22);
    expect(names()[0]).toBe('Wesir');
    expect(texts(el, '.dnd5e-npc-card-tags .dnd5e-pill')).toHaveLength(22);
  });
});

describe('spell builder', () => {
  function builder(lang: 'en' | 'de' = 'en', spells: readonly SrdSpell[] = srdSpells()) {
    const created: SpellDraft[] = [];
    const modal = new SpellBuilderModal(app, {
      t: createT(lang),
      lang,
      spells,
      create: (draft) => {
        created.push(draft);
        return Promise.resolve();
      },
    });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    return { modal, el: modal.contentEl, created };
  }

  it('starts from an SRD spell picked in the tiles, in the GM’s language', () => {
    const { el } = builder('de');
    const search = el.querySelector<HTMLInputElement>('.dnd5e-npc-search');
    if (search === null) throw new Error('no search');
    search.value = 'feuerb';
    search.dispatchEvent(new Event('input'));
    expect(texts(el, '.dnd5e-spell-tiles .dnd5e-npc-tile-name')[0]).toBe('Feuerball');
    el.querySelector<HTMLElement>('.dnd5e-spell-tiles .dnd5e-npc-tile')?.dispatchEvent(
      new MouseEvent('click'),
    );
    expect(el.querySelector<HTMLInputElement>('.dnd5e-spell-name')?.value).toBe('Feuerball');
    expect(texts(el, '.dnd5e-npc-card-name')).toEqual(['Feuerball']);
    expect(texts(el, '.dnd5e-npc-card-sub')[0]).toBe('Hervorrufung des 3. Grades');
    expect(texts(el, '.dnd5e-spell-preview .dnd5e-tile-value')).toEqual([
      '1 Aktion',
      '45 m',
      'V, G, M',
      'Unmittelbar',
    ]);
    expect(texts(el, '.dnd5e-spell-preview .dnd5e-tile-label')).toEqual([
      'Zauberzeit',
      'Reichweite',
      'Komponenten',
      'Wirkungsdauer',
    ]);
    expect(texts(el, '.dnd5e-spell-preview .dnd5e-section-head')).toEqual([
      'Vorschau',
      'Auf höheren Graden',
    ]);
    expect(el.querySelector<HTMLTextAreaElement>('.dnd5e-spell-text')?.value).toContain('8W6');
    const casting = el.querySelector<HTMLSelectElement>('.dnd5e-spell-casting');
    expect(casting?.value).toBe('1 action');
    expect(casting?.selectedOptions[0]?.textContent).toBe('1 Aktion');
    expect([...(casting?.options ?? [])].map((o) => o.textContent)).toContain('1 Bonusaktion');
    const lasting = el.querySelector<HTMLSelectElement>('.dnd5e-spell-duration');
    expect(lasting?.selectedOptions[0]?.textContent).toBe('Unmittelbar');
    if (lasting === null) throw new Error('no duration');
    lasting.value = 'Up to 1 minute';
    lasting.dispatchEvent(new Event('change'));
    expect(texts(el, '.dnd5e-spell-preview .dnd5e-tile-value')[3]).toBe('Bis zu 1 Minute');
    expect(el.querySelector('.dnd5e-spell-schools .is-selected')?.textContent).toBe('Hervorrufung');
  });

  it('starts from an SRD 5.2.1 spell too, marked 2024, in the official German', () => {
    const { el } = builder('de', builderSpells());
    const search = el.querySelector<HTMLInputElement>('.dnd5e-npc-search')!;
    search.value = 'verwünschung';
    search.dispatchEvent(new Event('input'));
    expect(texts(el, '.dnd5e-spell-tiles .dnd5e-npc-tile-name')).toEqual(['Verwünschung']);
    expect(texts(el, '.dnd5e-spell-tiles .dnd5e-npc-tile-line')).toEqual([
      'Grad 1 · Verzauberung · 2024',
    ]);
    el.querySelector<HTMLElement>('.dnd5e-spell-tiles .dnd5e-npc-tile')?.dispatchEvent(
      new MouseEvent('click'),
    );
    expect(texts(el, '.dnd5e-npc-card-name')).toEqual(['Verwünschung']);
    expect(texts(el, '.dnd5e-spell-preview .dnd5e-tile-value')).toEqual([
      '1 Bonusaktion',
      '27 Meter',
      'V, G, M',
      'Konzentration, bis zu 1 Stunde',
    ]);
    expect(el.querySelector<HTMLTextAreaElement>('.dnd5e-spell-text')?.value).toContain(
      'Du verfluchst eine Kreatur',
    );
    expect(el.querySelector<HTMLSelectElement>('.dnd5e-spell-casting')?.value).toBe(
      '1 bonus action',
    );
    const again = builder('de', builderSpells()).el;
    const find = again.querySelector<HTMLInputElement>('.dnd5e-npc-search')!;
    find.value = 'feuerb';
    find.dispatchEvent(new Event('input'));
    const fireballs = [...again.querySelectorAll('.dnd5e-spell-tiles .dnd5e-npc-tile')].filter(
      (tile) => tile.querySelector('.dnd5e-npc-tile-name')?.textContent === 'Feuerball',
    );
    expect(
      fireballs.map((tile) => tile.querySelector('.dnd5e-npc-tile-line')?.textContent),
    ).toEqual(['Grad 3 · Hervorrufung', 'Grad 3 · Hervorrufung · 2024']);
  });

  it('builds a spell by hand: level and school chips, components, classes, text', async () => {
    const { el, created } = builder();
    const name = el.querySelector<HTMLInputElement>('.dnd5e-spell-name');
    if (name === null) throw new Error('no name');
    name.value = 'Ember Lance';
    name.dispatchEvent(new Event('input'));
    [...el.querySelectorAll<HTMLElement>('.dnd5e-builder-flag')]
      .find((c) => c.textContent === 'Level 2')
      ?.dispatchEvent(new MouseEvent('click'));
    [...el.querySelectorAll<HTMLElement>('.dnd5e-spell-schools .dnd5e-npc-tile')]
      .find((c) => c.textContent === 'Abjuration')
      ?.dispatchEvent(new MouseEvent('click'));
    for (const value of ['M', 'wizard', 'fire']) {
      el.querySelector<HTMLElement>(`.dnd5e-builder-flag[data-value="${value}"]`)?.dispatchEvent(
        new MouseEvent('click'),
      );
    }
    const text = el.querySelector<HTMLTextAreaElement>('.dnd5e-spell-text');
    if (text === null) throw new Error('no text');
    text.value = 'A lance of embers.';
    text.dispatchEvent(new Event('input'));
    expect(texts(el, '.dnd5e-npc-card-sub')[0]).toBe('2nd-level abjuration');
    expect(texts(el, '.dnd5e-npc-card-tags .dnd5e-pill')).toEqual(['Fire', 'Wizard']);
    expect(
      [...el.querySelectorAll('.dnd5e-builder-flag')].every((f) =>
        f.classList.contains('dnd5e-pill'),
      ),
    ).toBe(true);
    [...el.querySelectorAll<HTMLElement>('button')]
      .find((b) => b.textContent === 'Create spell')
      ?.dispatchEvent(new MouseEvent('click'));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(created[0]).toMatchObject({
      name: 'Ember Lance',
      level: 2,
      school: 'abjuration',
      components: ['V', 'S', 'M'],
      classes: ['wizard'],
      damage: ['fire'],
      text: 'A lance of embers.',
    });
  });

  it('fills from a JSON file in the 5e-bits shape', () => {
    const { modal, el } = builder();
    modal.importJson(
      JSON.stringify({
        name: 'Frost Needle',
        level: 1,
        school: { name: 'Evocation' },
        classes: [{ name: 'Wizard' }],
        desc: ['A needle of ice.'],
        components: ['V', 'S'],
        casting_time: '1 action',
        range: '60 feet',
        duration: 'Instantaneous',
        damage: { damage_type: { name: 'Cold' } },
        attack_type: 'ranged',
      }),
    );
    expect(el.querySelector<HTMLInputElement>('.dnd5e-spell-name')?.value).toBe('Frost Needle');
    expect(texts(el, '.dnd5e-npc-card-tags .dnd5e-pill')).toEqual([
      'Cold',
      'Ranged spell attack',
      'Wizard',
    ]);
  });
});

describe('monster manual', () => {
  async function open(
    lang: 'en' | 'de',
    state: unknown = null,
    own: SrdMonster[] = [],
    catalogue: SrdMonster[] = [],
  ) {
    const saved: MonsterManualState[] = [];
    const inserted: string[] = [];
    const notes: string[] = [];
    const opened: string[] = [];
    const builders: number[] = [];
    const fights: string[] = [];
    const view = new MonsterManualView({} as WorkspaceLeaf, {
      t: createT(lang),
      lang: () => lang,
      state: () => state,
      saveState: (s) => saved.push(s),
      insert: (m) => inserted.push(m.index),
      makeNote: (m) => notes.push(m.index),
      own: () => own,
      onOwnChange: () => () => undefined,
      catalogue: () => catalogue,
      onCatalogueChange: () => () => undefined,
      openNote: (path) => opened.push(path),
      newMonster: () => builders.push(1),
      addToCombat: (m) => fights.push(m.index),
      addToEncounter: (m) => fights.push(`encounter:${m.index}`),
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const rows = () => [...el.querySelectorAll<HTMLElement>('.dnd5e-spells-row')];
    const row = (name: string) =>
      rows().find((r) => r.querySelector('.dnd5e-spells-row-name')?.textContent === name);
    return { el, rows, row, saved, inserted, notes, opened, builders, fights, view };
  }

  it('lists all 334 monsters by challenge rating and opens a stat block', async () => {
    const { el, rows, row, inserted, notes, fights } = await open('en');
    expect(rows()).toHaveLength(334);
    expect(el.querySelector('.dnd5e-spells-count')?.textContent).toBe('334 monsters');
    expect(texts(el, '.dnd5e-spells-level > span:first-child')[0]).toBe('CR 0');
    expect(el.querySelector('.dnd5e-spells-level')?.classList.contains('dnd5e-section-head')).toBe(
      true,
    );
    expect(row('Owlbear')?.querySelector('.dnd5e-spells-row-meta')?.textContent).toBe(
      'Monstrosity · Large · AC 13 · HP 59',
    );
    row('Adult Red Dragon')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Adult Red Dragon']);
    expect(texts(el, '.dnd5e-spells-card-other')).toEqual(['Ausgewachsener Roter Drache']);
    expect(el.querySelector('.dnd5e-sb-meta')?.textContent).toBe('Huge dragon, chaotic evil');
    expect(row('Adult Red Dragon')?.querySelectorAll('.dnd5e-spells-mark')).toHaveLength(2);
    el.querySelector('.dnd5e-monsters-insert')?.dispatchEvent(new MouseEvent('click'));
    el.querySelector('.dnd5e-monsters-note')?.dispatchEvent(new MouseEvent('click'));
    expect(inserted).toEqual(['adult-red-dragon']);
    el.querySelector('.dnd5e-monsters-fight')?.dispatchEvent(new MouseEvent('click'));
    el.querySelector('.dnd5e-monsters-encounter')?.dispatchEvent(new MouseEvent('click'));
    expect(fights).toEqual(['adult-red-dragon', 'encounter:adult-red-dragon']);
    expect(notes).toEqual(['adult-red-dragon']);
  });

  it('filters by band, type, legendary and keeps the filters', async () => {
    const { el, rows, saved } = await open('en');
    el.querySelector<HTMLElement>('[data-band="17"]')?.dispatchEvent(new MouseEvent('click'));
    el.querySelector<HTMLElement>('[data-type="dragon"]')?.dispatchEvent(new MouseEvent('click'));
    expect(rows().length).toBeGreaterThan(0);
    expect(
      rows().every((r) =>
        r.querySelector('.dnd5e-spells-row-meta')?.textContent?.includes('Dragon'),
      ),
    ).toBe(true);
    // Counts follow the other filters: of the dragons, only the Pseudodragon is CR ½ or less.
    expect(el.querySelector('[data-band="0"] .dnd5e-spells-chip-count')?.textContent).toBe('1');
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    expect(saved[saved.length - 1]?.filters).toMatchObject({ bands: ['17'], types: ['dragon'] });
  });

  it('shows German names and a German stat block header, and switches the card', async () => {
    const { el, rows, row } = await open('de', { filters: { query: 'eulenb' }, selected: null });
    expect(rows().map((r) => r.querySelector('.dnd5e-spells-row-name')?.textContent)).toEqual([
      'Eulenbär',
    ]);
    expect(row('Eulenbär')?.querySelector('.dnd5e-spells-row-meta')?.textContent).toBe(
      'Monstrosität · Groß · RK 13 · TP 59',
    );
    row('Eulenbär')?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Eulenbär']);
    expect(el.querySelector('.dnd5e-sb-meta')?.textContent).toBe(
      'Große Monstrosität, gesinnungslos',
    );
    expect(texts(el, '.dnd5e-tile-label')).toEqual(['RK', 'TP', 'Bew.']);
    expect(el.querySelector('.dnd5e-sb-tiles')?.textContent).toContain('12 m');
    // Traits and actions in German too (M2).
    expect(el.querySelector('.dnd5e-statblock')?.textContent).toContain('Mehrfachangriff');
    expect(el.querySelector('.dnd5e-statblock')?.textContent).toContain(
      'Nahkampf-Waffenangriff: +7 auf Treffer, Reichweite 1,5 m, eine Kreatur.',
    );
    [...el.querySelectorAll<HTMLElement>('.dnd5e-world-segmented button')]
      .find((b) => b.textContent === 'EN')
      ?.dispatchEvent(new MouseEvent('click'));
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Owlbear']);
    expect(el.querySelector('.dnd5e-statblock')?.textContent).toContain('Multiattack');
  });

  it('lists catalogue monsters with rule set and book, a summary or the library block', async () => {
    // Invented catalogue entries: no text from any book.
    const minimal = [
      'name: "Gloom Lantern"',
      'size: Medium',
      'type: "aberration"',
      'ac: 15',
      'hp: 45',
      'speed: "30 ft."',
      'stats: [10, 14, 16, 8, 12, 6]',
      'cr: "3"',
    ].join('\n');
    const gloom: SrdMonster = {
      index: 'mpmm/gloom-lantern',
      name: 'Gloom Lantern',
      nameDe: 'Düsterlaterne',
      cr: '3',
      type: 'aberration',
      size: 'Medium',
      ac: 15,
      hp: 45,
      moves: [],
      legendary: false,
      spellcaster: false,
      rules: '2014',
      source: 'mpmm',
      summary: { en: 'A lamp that drinks light.', de: 'Eine Lampe, die Licht trinkt.' },
      yaml: minimal,
    };
    const moth: SrdMonster = {
      ...gloom,
      index: 'fraif/ember-moth',
      name: 'Ember Moth',
      nameDe: 'Glutmotte',
      rules: '2024',
      source: 'fraif',
      fromLibrary: true,
      yaml: [
        minimal.replace('Gloom Lantern', 'Ember Moth'),
        'actions:',
        '  - name: "Singe"',
        '    desc: "Melee Attack Roll: +5, reach 5 ft. Hit: 4 (1d8) Fire damage."',
      ].join('\n'),
    };
    const { el, rows, row } = await open('en', null, [], [gloom, moth]);
    expect(rows()).toHaveLength(336);
    expect(row('Ember Moth')?.querySelector('.dnd5e-spells-rules')?.textContent).toBe('2024');
    expect(row('Gloom Lantern')?.querySelector('.dnd5e-spells-rules')).toBeNull();
    const book = el.querySelector<HTMLSelectElement>('.dnd5e-spells-book');
    expect([...(book?.options ?? [])].map((o) => o.value)).toEqual(['', 'srd', 'mpmm', 'fraif']);
    if (book === null) throw new Error('no book filter');
    book.value = 'mpmm';
    book.dispatchEvent(new Event('change'));
    expect(rows().map((r) => r.dataset.monster)).toEqual(['mpmm/gloom-lantern']);
    rows()[0]?.dispatchEvent(new MouseEvent('click'));
    expect(el.querySelector('.dnd5e-monsters-summary')?.textContent).toBe(
      'A lamp that drinks light.',
    );
    expect(el.querySelector('.dnd5e-spells-library')?.textContent).toContain(
      'Mordenkainen Presents: Monsters of the Multiverse',
    );
    book.value = 'fraif';
    book.dispatchEvent(new Event('change'));
    rows()[0]?.dispatchEvent(new MouseEvent('click'));
    expect(el.querySelector('.dnd5e-monsters-summary')).toBeNull();
    expect(el.querySelector('.dnd5e-spells-library')).toBeNull();
    expect(el.textContent).toContain('Singe');
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe(
      'Forgotten Realms: Adventures in Faerûn',
    );
    const older: SrdMonster = { ...moth, libraryFrom: 'vgm' };
    const view2 = await open('en', null, [], [older]);
    view2.row('Ember Moth')?.dispatchEvent(new MouseEvent('click'));
    expect(view2.el.querySelector('.dnd5e-spells-library')?.textContent).toBe(
      "Stat block from your library: Volo's Guide to Monsters, an older print.",
    );
    const reprinted: SrdMonster = { ...gloom, reprints: ['vgm'] };
    const view3 = await open('en', null, [], [reprinted]);
    view3.row('Gloom Lantern')?.dispatchEvent(new MouseEvent('click'));
    expect(view3.el.querySelector('.dnd5e-spells-library')?.textContent).toBe(
      "Full text: add the library note for Mordenkainen Presents: Monsters of the Multiverse or Volo's Guide to Monsters.",
    );
  });

  it('lists own monsters marked "own", opens their note and the builder', async () => {
    const yaml = 'name: Mire Hound\nsize: Medium\ntype: monstrosity\nac: 13\nhp: 22\ncr: "1/2"';
    const own = ownMonster('Monsters/Mire Hound.md', parseStatblock(parse(yaml)), yaml);
    if (own === null) throw new Error('no monster');
    const { el, rows, row, opened, builders, view } = await open('en', null, [own]);
    expect(rows()).toHaveLength(335);
    expect(row('Mire Hound')?.querySelector('.is-own')?.textContent).toBe('own');
    view.show(own.index);
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Mire Hound']);
    expect(el.querySelector('.dnd5e-monsters-note')).toBeNull();
    el.querySelector('.dnd5e-monsters-open')?.dispatchEvent(new MouseEvent('click'));
    expect(opened).toEqual(['Monsters/Mire Hound.md']);
    expect(el.querySelector('.dnd5e-spells-source')?.textContent).toBe(
      'Own monster · Monsters/Mire Hound.md',
    );
    el.querySelector('.dnd5e-monsters-new')?.dispatchEvent(new MouseEvent('click'));
    expect(builders).toEqual([1]);
  });
});

describe('monster builder', () => {
  function builder(lang: 'en' | 'de' = 'en', monsters: readonly SrdMonster[] = srdMonsters()) {
    const created: Statblock[] = [];
    const all: string[][] = [];
    const modal = new MonsterBuilderModal(app, {
      t: createT(lang),
      lang,
      monsters,
      create: (b) => {
        created.push(structuredClone(b));
        return Promise.resolve();
      },
      createAll: (blocks) => {
        all.push(blocks.map((b) => b.name ?? ''));
        return Promise.resolve();
      },
    });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const type = (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
      if (input === null) throw new Error(selector);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const choose = (selector: string, value: string) => {
      const select = el.querySelector<HTMLSelectElement>(selector);
      if (select === null) throw new Error(selector);
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    return { modal, el, created, all, type, choose };
  }

  it('builds a monster by hand with a live stat block preview', async () => {
    const { el, created, type, choose } = builder();
    type('.dnd5e-monster-name', 'Mire Hound');
    choose('.dnd5e-monster-type', 'monstrosity');
    choose('.dnd5e-monster-size', 'Large');
    choose('.dnd5e-monster-cr', '2');
    type('.dnd5e-monster-ac', '13');
    type('.dnd5e-monster-abilities input', '16');
    expect(texts(el, '.dnd5e-monster-preview .dnd5e-sb-name')).toEqual(['Mire Hound']);
    expect(el.querySelector('.dnd5e-monster-preview .dnd5e-sb-meta')?.textContent).toBe(
      'Large monstrosity, unaligned',
    );
    expect(el.querySelector('.dnd5e-monster-preview .dnd5e-sb-ability')?.textContent).toContain(
      '16+3',
    );
    el.querySelector<HTMLElement>('[data-list="actions"] .setting-item button')?.dispatchEvent(
      new MouseEvent('click'),
    );
    type('[data-list="actions"] .dnd5e-builder-row input', 'Bite');
    type('[data-list="actions"] .dnd5e-builder-row textarea', 'Melee Weapon Attack: +5 to hit.');
    el.querySelector<HTMLElement>(
      '[data-list="legendaryActions"] .setting-item button',
    )?.dispatchEvent(new MouseEvent('click'));
    expect(el.querySelector<HTMLTextAreaElement>('.dnd5e-monster-legendary')?.value).toMatch(
      /^The mire hound can take 3 legendary actions/,
    );
    [...el.querySelectorAll<HTMLElement>('button')]
      .find((b) => b.textContent === 'Create monster')
      ?.dispatchEvent(new MouseEvent('click'));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(created[0]).toMatchObject({
      name: 'Mire Hound',
      type: 'monstrosity',
      size: 'Large',
      cr: '2',
      ac: 13,
      actions: [{ name: 'Bite', desc: 'Melee Weapon Attack: +5 to hit.' }],
    });
    expect(created[0]?.stats?.[0]).toBe(16);
  });

  it('starts from an SRD monster picked in the tiles; German name and texts, the SRD’s header words', () => {
    const { el } = builder('de');
    const search = el.querySelector<HTMLInputElement>('.dnd5e-npc-search');
    if (search === null) throw new Error('no search');
    search.value = 'eulenb';
    search.dispatchEvent(new Event('input'));
    expect(texts(el, '.dnd5e-monster-tiles .dnd5e-npc-tile-name')).toEqual(['Eulenbär']);
    el.querySelector<HTMLElement>('.dnd5e-monster-tiles .dnd5e-npc-tile')?.dispatchEvent(
      new MouseEvent('click'),
    );
    expect(el.querySelector<HTMLInputElement>('.dnd5e-monster-name')?.value).toBe('Eulenbär');
    const size = el.querySelector<HTMLSelectElement>('.dnd5e-monster-size');
    expect(size?.value).toBe('Large');
    expect(size?.selectedOptions[0]?.textContent).toBe('Groß');
    expect(el.querySelector('.dnd5e-monster-preview .dnd5e-sb-meta')?.textContent).toBe(
      'Große Monstrosität, gesinnungslos',
    );
    expect(
      [...el.querySelectorAll<HTMLInputElement>('[data-list="actions"] input')].map((i) => i.value),
    ).toEqual(['Mehrfachangriff', 'Schnabel', 'Klauen']);
  });

  it('imports one monster into the form, or several as tiles to pick or create at once', async () => {
    const { modal, el, all } = builder();
    modal.importFile('one.yaml', 'name: Ash Wight\ntype: undead\nac: 14\nhp: 45\ncr: 3');
    expect(el.querySelector<HTMLInputElement>('.dnd5e-monster-name')?.value).toBe('Ash Wight');
    expect(el.querySelector('.dnd5e-monster-imported')).toBeNull();
    modal.importFile(
      'many.json',
      JSON.stringify([
        { name: 'A', cr: 1 },
        { name: 'B', type: 'fiend' },
      ]),
    );
    expect(texts(el, '.dnd5e-monster-imported .dnd5e-npc-tile-name')).toEqual(['A', 'B']);
    el.querySelectorAll<HTMLElement>('.dnd5e-monster-imported .dnd5e-npc-tile')[1]?.dispatchEvent(
      new MouseEvent('click'),
    );
    expect(el.querySelector<HTMLInputElement>('.dnd5e-monster-name')?.value).toBe('B');
    [...el.querySelectorAll<HTMLElement>('button')]
      .find((b) => b.textContent === 'Create all 2')
      ?.dispatchEvent(new MouseEvent('click'));
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(all).toEqual([['A', 'B']]);
    modal.importFile('bad.json', '{');
    expect(notices[notices.length - 1]).toBe(
      'The file could not be read as JSON, YAML or Markdown.',
    );
  });

  describe('the form (characterisation, Q2)', () => {
    const form = (el: HTMLElement, show?: (s: string) => string) =>
      domShape(el.querySelector('.dnd5e-npc-form') ?? el, show);
    const owlbear = srdMonsters().find((m) => m.index === 'owlbear');

    it('draws the empty form with the start-from tiles', async () => {
      const { el } = builder('en', srdMonsters().slice(0, 3));
      await expect(form(el, dataText)).toMatchFileSnapshot(shapeFile('monster form empty'));
    });

    it('draws the form of a new monster in German, and of an SRD monster in both languages', async () => {
      await expect(form(builder('de', []).el)).toMatchFileSnapshot(
        shapeFile('monster form de new'),
      );
      for (const lang of ['en', 'de'] as const) {
        const { modal, el } = builder(lang, []);
        if (owlbear === undefined) throw new Error('no owlbear');
        modal.copy(owlbear);
        await expect(form(el, dataText)).toMatchFileSnapshot(
          shapeFile(`monster form ${lang} owlbear`),
        );
      }
    });

    it('draws the form of an imported monster, words from outside the lists first', async () => {
      const { modal, el } = builder('en', []);
      modal.importFile(
        'one.yaml',
        [
          'name: Ash Wight',
          'size: Colossal',
          'type: horror',
          'subtype: wight',
          'alignment: chaotic hungry',
          'cr: 3 1/2',
          'ac: 14',
          'ac_class: natural armor',
          'hp: 45',
          'hit_dice: 6d8+18',
          'speed: 30 ft.',
          'stats: [15, 14, 16, 10, 13, 15]',
          'saves: [{ dex: 4 }]',
          'skillsaves: [{ stealth: 6 }]',
          'damage_vulnerabilities: radiant',
          'damage_resistances: necrotic',
          'damage_immunities: poison',
          'condition_immunities: exhaustion',
          'senses: darkvision 60 ft.',
          'languages: Common',
          'traits: [{ name: Sunlight Sensitivity, desc: Disadvantage in sunlight. }]',
          'actions: [{ name: Claw, desc: Melee. }]',
          'reactions: [{ name: Recoil, desc: It steps back. }]',
          'legendary_actions: [{ name: Drain, desc: It drains. }]',
          'legendary_description: The wight can take 1 legendary action.',
        ].join('\n'),
      );
      await expect(form(el)).toMatchFileSnapshot(shapeFile('monster form imported one'));
      modal.importFile('many.json', JSON.stringify([{ name: 'A', cr: 1 }, { name: 'B' }]));
      await expect(form(el)).toMatchFileSnapshot(shapeFile('monster form imported several'));
    });

    it('keeps an ability score only between 1 and 30, and redraws the tiles on a search', () => {
      const { el } = builder('en', srdMonsters().slice(0, 3));
      const input = el.querySelector<HTMLInputElement>('.dnd5e-monster-abilities input');
      const score = () => el.querySelector('.dnd5e-monster-preview .dnd5e-sb-ability')?.textContent;
      if (input === null) throw new Error('no ability');
      for (const value of ['31', '0', '2.5', '30', '1']) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      expect(score()).toBe('STR1−5');
      input.value = '31';
      input.dispatchEvent(new Event('input'));
      expect(score()).toBe('STR1−5');
      const search = el.querySelector<HTMLInputElement>('.dnd5e-npc-search');
      if (search === null) throw new Error('no search');
      const before = texts(el, '.dnd5e-monster-tiles .dnd5e-npc-tile-name');
      search.value = before[1] ?? '';
      search.dispatchEvent(new Event('input'));
      expect(texts(el, '.dnd5e-monster-tiles .dnd5e-npc-tile-name')).toEqual([before[1]]);
    });
  });
});

describe('battle tab', () => {
  const fighter = (name: string, more: Partial<Fighter> = {}): Fighter => ({
    name,
    side: 'enemy',
    pc: false,
    ac: 12,
    maxHp: 10,
    initBonus: 0,
    dex: 10,
    path: null,
    monster: null,
    xp: null,
    group: null,
    ...more,
  });
  const fighters = [
    fighter('Dagny', {
      side: 'party',
      pc: true,
      ac: 15,
      maxHp: 71,
      path: 'Dagny.md',
      start: { hp: 71, temp: 0, conditions: [], saves: { ok: 0, fail: 0 } },
    }),
    fighter('Thug', { group: 'Thug', maxHp: 32 }),
    fighter('Thug', { group: 'Thug', maxHp: 32 }),
    fighter('Owlbear', { maxHp: 59, ac: 13, monster: 'owlbear', group: 'Owlbear', xp: 700 }),
  ];

  async function open(lang: 'en' | 'de', text = '') {
    let note = text;
    const saves: Fight[] = [];
    const written: string[][] = [];
    let failing = false;
    let held: Promise<void> | null = null;
    let heldLookup: Promise<void> | null = null;
    const notes = new Map<string, FightValues>();
    const source: BattleSource = {
      encounters: () => Promise.resolve([{ path: 'Ambush.md', title: 'Ambush' }]),
      // The note as it is when the read starts; `hold` keeps the read from coming back.
      load: () => {
        const read = { fighters, table: readCombat(note), unread: unreadRows(note) };
        return held === null ? Promise.resolve(read) : held.then(() => read);
      },
      // As the store: the fight written around unreadable rows, never over an unseen hand edit.
      save: (_path, fight, ended, known) => {
        if (known !== undefined && tableKey(readCombat(note)) !== known) {
          return Promise.resolve('changed' as const);
        }
        saves.push(fight);
        const next = withFight(note, fight, ended);
        const same = next === note;
        note = next;
        return Promise.resolve(same ? ('same' as const) : ('written' as const));
      },
      clear: () => {
        note = '';
        return Promise.resolve();
      },
      statblock: (f) =>
        Promise.resolve(
          f.monster === 'owlbear'
            ? parseStatblock(parse(srdMonsters().find((m) => m.index === 'owlbear')?.yaml ?? ''))
            : null,
        ),
      fighter: (name) => {
        const found = name === 'Owlbear' ? (fighters[3] ?? null) : null;
        return heldLookup === null ? Promise.resolve(found) : heldLookup.then(() => found);
      },
      writePlayers: (changes) => {
        written.push(changes.map((c) => c.after.id));
        return failing ? Promise.reject(new Error('locked')) : Promise.resolve(new Map());
      },
      play: (path) => notes.get(path) ?? null,
      played: (path) => notes.has(path),
    };
    const logged: BattleEvent[] = [];
    const rolledChecks: string[] = [];
    const removals: string[] = [];
    let selected: string | null = null;
    // Monsters roll a 10 (d20 → 11 for 0.5).
    const view = new BattleView({} as WorkspaceLeaf, {
      t: createT(lang),
      lang: () => lang,
      source,
      random: () => 0.5,
      selected: () => selected,
      select: (path) => (selected = path),
      openNote: () => undefined,
      log: (_path, events) => logged.push(...events),
      newEncounter: () => undefined,
      roll: (check) => rolledChecks.push(check.subject),
      confirm: () => Promise.resolve(true),
      removeLog: () => removals.push('battle'),
      checks: (path) =>
        Promise.resolve(
          path === 'Dagny.md'
            ? checks('Dagny', { saves: [{ key: 'str', bonus: 6 }], skills: [] }, lang)
            : [],
        ),
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const settle = () => new Promise((resolve) => window.setTimeout(resolve, 0));
    const click = async (selector: string, text?: string) => {
      const button = [...el.querySelectorAll<HTMLElement>(selector)].find(
        (b) => text === undefined || b.textContent === text,
      );
      if (button === undefined) throw new Error(`no ${selector} ${text ?? ''}`);
      button.dispatchEvent(new MouseEvent('click'));
      await settle();
    };
    const names = () => texts(el, '.dnd5e-battle-row .dnd5e-battle-name');
    const type = (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector);
      if (input === null) throw new Error(`no ${selector}`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('.dnd5e-battle-add')?.dispatchEvent(new Event('submit'));
      await settle();
      await settle();
    };
    return {
      el,
      click,
      names,
      saves,
      note: () => note,
      /** The GM edits the encounter note by hand. */
      edit: (change: (text: string) => string) => (note = change(note)),
      /**
       * Reads (or lookups of a combatant by name) started from now on come back only when the
       * returned function is called.
       */
      hold: (what: 'load' | 'fighter' = 'load') => {
        let release = () => undefined as void;
        const gate = new Promise<void>((resolve) => (release = resolve));
        if (what === 'load') held = gate;
        else heldLookup = gate;
        return () => {
          held = null;
          heldLookup = null;
          release();
        };
      },
      settle,
      selected: () => selected,
      logged,
      rolledChecks,
      removals,
      type,
      submit,
      view,
      written,
      notes,
      fail: (on: boolean) => (failing = on),
    };
  }

  it('starts a fight, orders it, runs turns and writes the note', async () => {
    const { el, click, names, saves, note, selected, rolledChecks } = await open('en');
    expect(selected()).toBe('Ambush.md');
    expect(texts(el, '.dnd5e-battle-section')).toEqual(['Combatants (4)']);
    await click('.dnd5e-battle-start');
    // The thugs share one roll and are numbered; Dagny waits for her number.
    expect(names()).toEqual(['Owlbear', 'Thug 1', 'Thug 2', 'Dagny']);
    const init = el.querySelectorAll<HTMLInputElement>('.dnd5e-battle-init input')[3];
    if (init === undefined) throw new Error('no input');
    init.value = '18';
    init.dispatchEvent(new Event('change'));
    expect(names()[0]).toBe('Dagny');
    await click('.dnd5e-battle-begin');
    expect(el.querySelector('.dnd5e-battle-round')?.textContent).toBe('Round 1');
    expect(el.querySelector('.is-turn .dnd5e-battle-name')?.textContent).toBe('Dagny');
    expect(note()).toContain('Round 1 · Turn: Dagny');
    // Dagny's card: her saves and skills as buttons.
    await new Promise((r) => window.setTimeout(r, 0));
    const save = el.querySelector<HTMLElement>('.dnd5e-checks .dnd5e-sb-roll');
    expect(save?.textContent).toBe('Strength save +6');
    save?.dispatchEvent(new MouseEvent('click'));
    expect(rolledChecks).toEqual(['Dagny rolls Strength save']);
    await click('.dnd5e-battle-next');
    expect(el.querySelector('.is-turn .dnd5e-battle-name')?.textContent).toBe('Owlbear');
    // The owlbear's card shows its stat block; damage it down to defeated.
    await new Promise((r) => window.setTimeout(r, 0));
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Owlbear']);
    // Style C: the numbers as tiles, the side as a pill, section titles as heads.
    expect(texts(el, '.dnd5e-battle-numbers .dnd5e-tile-label')).toEqual([
      'HP',
      'Temp',
      'AC',
      'Init',
    ]);
    expect(texts(el, '.dnd5e-battle-numbers .dnd5e-tile-value').slice(0, 1)).toEqual(['59']);
    expect(texts(el, '.dnd5e-battle-numbers .dnd5e-tile-note')).toEqual(['/ 59']);
    expect(el.querySelector('.dnd5e-battle-side')?.classList.contains('dnd5e-pill')).toBe(true);
    expect(
      [...el.querySelectorAll('.dnd5e-battle-section')].every((s) =>
        s.classList.contains('dnd5e-section-head'),
      ),
    ).toBe(true);
    const amount = el.querySelector<HTMLInputElement>('.dnd5e-battle-amount');
    if (amount === null) throw new Error('no amount');
    amount.value = '59';
    amount.dispatchEvent(new Event('input'));
    await click('.dnd5e-battle-damage');
    expect(el.querySelector('.is-turn')?.classList.contains('is-out')).toBe(true);
    expect(note()).toMatch(/\| Owlbear \| 0\/59 \| 13 \| defeated \|/);
    await click('.dnd5e-battle-next');
    expect(el.querySelector('.is-turn .dnd5e-battle-name')?.textContent).toBe('Thug 1');
    // A condition with a duration on Thug 1.
    const rounds = el.querySelector<HTMLInputElement>('.dnd5e-battle-duration input');
    if (rounds === null) throw new Error('no rounds');
    rounds.value = '1';
    rounds.dispatchEvent(new Event('input'));
    await click('.dnd5e-battle-condition', 'Prone');
    expect(texts(el, '.is-turn .dnd5e-battle-chip')).toEqual(['Prone (1)']);
    expect(el.querySelector('.is-turn .dnd5e-battle-chip')?.classList.contains('dnd5e-pill')).toBe(
      true,
    );
    const prone = [...el.querySelectorAll('.dnd5e-battle-condition')].find(
      (b) => b.textContent === 'Prone (1)',
    );
    expect(prone?.classList.contains('dnd5e-pill')).toBe(true);
    expect(prone?.classList.contains('is-active')).toBe(true);
    await click('.dnd5e-battle-next');
    expect(texts(el, '.dnd5e-battle-chip')).toEqual(['Defeated']);
    await click('.dnd5e-battle-end');
    expect(note()).toContain('Ended after 1 round\n');
    expect(el.querySelector('.dnd5e-battle-round')?.textContent).toBe('Ended after 1 round');
    expect(el.querySelector('.dnd5e-battle-start')?.textContent).toBe('Start again');
    expect(saves.length).toBeGreaterThan(5);
  });

  it('resets the fight from the ⋮ menu and offers to remove the battle lines', async () => {
    const { el, click, note, removals } = await open('en');
    await click('.dnd5e-battle-start');
    expect(note()).toContain('Rolling initiative');
    el.querySelector<HTMLElement>('.dnd5e-battle-more')?.dispatchEvent(new MouseEvent('click'));
    expect(Menu.last?.items.map((i) => i.title)).toEqual([
      'Reset the fight',
      "Remove battle lines from tonight's session",
    ]);
    Menu.last?.items[1]?.click();
    expect(removals).toEqual(['battle']);
    Menu.last?.items[0]?.click();
    await new Promise((r) => window.setTimeout(r, 0));
    expect(note()).toBe('');
    expect(el.querySelector('.dnd5e-battle-start')?.textContent).toBe('Start');
  });

  it('adds and removes combatants mid-fight and reports the moments for the log', async () => {
    const { el, click, names, logged, type, submit, note } = await open('en');
    await click('.dnd5e-battle-start');
    await click('.dnd5e-battle-begin');
    expect(logged).toEqual([{ kind: 'begin' }]);
    type('.dnd5e-battle-add-name', 'Owlbear');
    await submit();
    expect(names()).toEqual(['Owlbear', 'Owlbear 2', 'Thug 1', 'Thug 2', 'Dagny']);
    expect(notices[notices.length - 1]).toBe('Owlbear 2 joins the fight');
    expect(el.querySelector('.dnd5e-battle-card-name')?.textContent).toBe('Owlbear 2');
    // A name that is no monster needs hit points.
    type('.dnd5e-battle-add-name', 'Bell ringer');
    await submit();
    expect(notices[notices.length - 1]).toBe(
      '“Bell ringer” is no monster or note: give it hit points to add it.',
    );
    type('.dnd5e-battle-add-hp', '9');
    type('.dnd5e-battle-add-ac', '10');
    await submit();
    expect(names()).toContain('Bell ringer');
    expect(note()).toMatch(/\| Bell ringer \| 9\/9 \| 10 \|/);
    await click('.dnd5e-battle-remove');
    expect(names()).not.toContain('Bell ringer');
    // The owlbear's turn first: defeat it, then end.
    await click('.dnd5e-battle-row', undefined);
    type('.dnd5e-battle-amount', '59');
    await click('.dnd5e-battle-damage');
    await click('.dnd5e-battle-end');
    expect(logged.slice(1)).toEqual([
      { kind: 'defeated', id: 'Owlbear', round: 1 },
      { kind: 'end', rounds: 1, xp: 700 },
    ]);
  });

  it('brings a combatant added mid-fight back with its stat block', async () => {
    const running = [
      '## Combat',
      '',
      'Round 1 · Turn: Owlbear 2',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 11 | Owlbear | 59/59 | 13 | |',
      '| 11 | Owlbear 2 | 40/59 | 13 | |',
      '| 5 | [[Dagny]] | 71/71 | 15 | |',
    ].join('\n');
    const { el, names } = await open('en', running);
    expect(names()).toEqual(['Owlbear', 'Owlbear 2', 'Dagny']);
    await new Promise((r) => window.setTimeout(r, 0));
    expect(el.querySelector('.dnd5e-battle-card-name')?.textContent).toBe('Owlbear 2');
    expect(texts(el, '.dnd5e-sb-name')).toEqual(['Owlbear 2']);
  });

  it('shows a condition typed into the note as an active pill and removes it on a click', async () => {
    const running = [
      '## Combat',
      '',
      'Round 1 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 18 | [[Dagny]] | 71/71 | 15 | Grappled by the kraken (3) |',
      '| 11 | Owlbear | 59/59 | 13 | |',
      '| 11 | Thug 1 | 32/32 | 12 | |',
      '| 11 | Thug 2 | 32/32 | 12 | |',
    ].join('\n');
    const { el, click, note } = await open('en', running);
    const typed = el.querySelector('.dnd5e-battle-condition.is-active');
    expect(typed?.textContent).toBe('Grappled by the kraken (3)');
    expect(typed?.classList.contains('dnd5e-pill')).toBe(true);
    await click('.dnd5e-battle-condition', 'Grappled by the kraken (3)');
    expect(el.querySelector('.dnd5e-battle-condition.is-active')).toBeNull();
    expect(note()).toMatch(/\| \[\[Dagny\]\] \| 71\/71 \| 15 \| +\|/);
  });

  it("writes a party member's change to its note and takes the note's change in", async () => {
    const { el, click, type, view, saves, written, notes } = await open('en');
    const row = (id: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find((r) => r.dataset.id === id);
    await click('.dnd5e-battle-start');
    expect(written).toEqual([]);
    row('Dagny')?.dispatchEvent(new MouseEvent('click'));
    type('.dnd5e-battle-amount', '7');
    await click('.dnd5e-battle-damage');
    expect(written).toEqual([['Dagny']]);
    row('Thug 1')?.dispatchEvent(new MouseEvent('click'));
    type('.dnd5e-battle-amount', '5');
    await click('.dnd5e-battle-damage');
    expect(written).toEqual([['Dagny']]);

    const saved = saves.length;
    // The note says what the fight says: nothing to take in.
    notes.set('Dagny.md', { hp: 64, temp: 0, conditions: [], saves: { ok: 0, fail: 0 } });
    view.adopt('Dagny.md');
    expect(saves.length).toBe(saved);
    // The sheet healed Dagny and laid her prone.
    notes.set('Dagny.md', {
      hp: 70,
      temp: 0,
      conditions: [{ name: 'prone', rounds: null }],
      saves: { ok: 0, fail: 0 },
    });
    view.adopt('Dagny.md');
    expect(saves.length).toBe(saved + 1);
    const dagny = saves[saves.length - 1]?.combatants.find((c) => c.id === 'Dagny');
    expect(dagny).toMatchObject({ hp: 70, conditions: [{ name: 'prone', rounds: null }] });
    expect(row('Dagny')?.querySelector('.dnd5e-battle-meta span')?.textContent).toBe('HP 70/71');
    expect(written).toEqual([['Dagny']]);
  });

  it('lets the echoes of quick writes go and keeps the newest values', async () => {
    const { el, click, type, view, saves, written, notes } = await open('en');
    const row = (id: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find((r) => r.dataset.id === id);
    const dagny = () => saves[saves.length - 1]?.combatants.find((c) => c.id === 'Dagny');
    const values = (hp: number, fail: number) => ({
      hp,
      temp: 0,
      conditions: [],
      saves: { ok: 0, fail },
    });
    await click('.dnd5e-battle-start');
    row('Dagny')?.dispatchEvent(new MouseEvent('click'));
    // Damage, then healed back at once: both are written.
    type('.dnd5e-battle-amount', '7');
    await click('.dnd5e-battle-damage');
    type('.dnd5e-battle-amount', '7');
    await click('.dnd5e-battle-heal');
    expect(written).toEqual([['Dagny'], ['Dagny']]);
    notes.set('Dagny.md', values(64, 0));
    view.adopt('Dagny.md');
    expect(dagny()?.hp).toBe(71);
    // Down, three failed saves; the first echo arrives after the third.
    type('.dnd5e-battle-amount', '71');
    await click('.dnd5e-battle-damage');
    for (let i = 0; i < 3; i++) await click('.dnd5e-battle-save-fail');
    const saved = saves.length;
    notes.set('Dagny.md', values(0, 1));
    view.adopt('Dagny.md');
    notes.set('Dagny.md', values(0, 2));
    view.adopt('Dagny.md');
    expect(saves.length).toBe(saved);
    expect(dagny()?.saves.fail).toBe(3);
    expect(written.length).toBe(6);
  });

  it('writes the first change of a new fight, and after a failed write', async () => {
    const { el, click, type, written, fail } = await open('en');
    const row = (id: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find((r) => r.dataset.id === id);
    const hurt = async () => {
      row('Dagny')?.dispatchEvent(new MouseEvent('click'));
      type('.dnd5e-battle-amount', '7');
      await click('.dnd5e-battle-damage');
    };
    await click('.dnd5e-battle-start');
    await hurt();
    await click('.dnd5e-battle-end');
    // Again: Dagny starts at 71 from her note; the same 7 damage is written again.
    await click('.dnd5e-battle-start');
    await hurt();
    expect(written).toEqual([['Dagny'], ['Dagny']]);
    // A write that fails is tried again with the same value in the next fight.
    fail(true);
    await click('.dnd5e-battle-end');
    await click('.dnd5e-battle-start');
    await hurt();
    fail(false);
    await click('.dnd5e-battle-end');
    await click('.dnd5e-battle-start');
    await hurt();
    expect(written.length).toBe(4);
  });

  it('starts each fight from the notes as they are at Start, not when the tab opened (C1)', async () => {
    const { el, click, type, notes, saves } = await open('en');
    const dagny = () => saves[saves.length - 1]?.combatants.find((c) => c.id === 'Dagny');
    const row = (id: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find((r) => r.dataset.id === id);
    // A long evening: the sheet changed Dagny after the tab showed the encounter.
    notes.set('Dagny.md', {
      hp: 40,
      temp: 0,
      conditions: [{ name: 'poisoned', rounds: null }],
      saves: { ok: 0, fail: 0 },
    });
    await click('.dnd5e-battle-start');
    expect(dagny()).toMatchObject({ hp: 40, conditions: [{ name: 'poisoned', rounds: null }] });
    row('Dagny')?.dispatchEvent(new MouseEvent('click'));
    type('.dnd5e-battle-amount', '5');
    await click('.dnd5e-battle-damage');
    await click('.dnd5e-battle-end');
    // The fight wrote 35; a long rest on the sheet afterwards; the second fight starts from it.
    notes.set('Dagny.md', { hp: 71, temp: 0, conditions: [], saves: { ok: 0, fail: 0 } });
    await click('.dnd5e-battle-start');
    expect(dagny()).toMatchObject({ hp: 71, conditions: [] });
  });

  it("restores a fight with the character notes' values now, a fight before C4 as saved (I1)", async () => {
    const running = [
      '## Combat',
      '',
      'Round 2 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 18 | [[Dagny]] | 3/71 | 15 | prone |',
      '| 11 | Owlbear | 59/59 | 13 | |',
      '| 11 | Thug 1 | 32/32 | 12 | |',
      '| 11 | Thug 2 | 32/32 | 12 | |',
    ].join('\n');
    // Dagny's note holds play values: she drank a potion on her sheet while the tab was elsewhere.
    const { el, view, notes, written } = await open('en', running);
    notes.set('Dagny.md', { hp: 20, temp: 0, conditions: [], saves: { ok: 0, fail: 0 } });
    await view.show('Ambush.md');
    const meta = () =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')]
        .find((r) => r.dataset.id === 'Dagny')
        ?.querySelector('.dnd5e-battle-meta span')?.textContent;
    expect(meta()).toBe('HP 20/71');
    expect(el.querySelector('.dnd5e-battle-round')?.textContent).toBe('Round 2');
    expect(written).toEqual([]);
  });

  it('reads a running fight back and tracks a downed character in German', async () => {
    const running = [
      '## Combat',
      '',
      'Round 2 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 18 | [[Dagny]] | 3/71 | 15 | concentration |',
      '| 11 | Owlbear | 59/59 | 13 | |',
      '| 11 | Thug 1 | 32/32 | 12 | |',
      '| 11 | Thug 2 | 32/32 | 12 | |',
    ].join('\n');
    const { el, click } = await open('de', running);
    expect(el.querySelector('.dnd5e-battle-round')?.textContent).toBe('Runde 2');
    const amount = el.querySelector<HTMLInputElement>('.dnd5e-battle-amount');
    if (amount === null) throw new Error('no amount');
    amount.value = '10';
    amount.dispatchEvent(new Event('input'));
    await click('.dnd5e-battle-damage');
    expect(texts(el, '.is-turn .dnd5e-battle-chip')).toEqual(['Am Boden']);
    await click('.dnd5e-battle-save-fail');
    expect(texts(el, '.is-turn .dnd5e-battle-chip')).toEqual(['Am Boden ✗']);
    const again = el.querySelector<HTMLInputElement>('.dnd5e-battle-amount');
    if (again === null) throw new Error('no amount');
    again.value = '5';
    again.dispatchEvent(new Event('input'));
    await click('.dnd5e-battle-heal');
    expect(texts(el, '.is-turn .dnd5e-battle-meta span')[0]).toBe('TP 5/71');
  });

  it("a downed character's card offers Critical hit", async () => {
    const table = (hp: string) =>
      [
        '## Combat',
        '',
        'Round 2 · Turn: Dagny',
        '',
        '| Init | Combatant | HP | AC | Conditions |',
        '| ---: | --- | ---: | ---: | --- |',
        `| 18 | [[Dagny]] | ${hp} | 15 | ${hp.startsWith('0/') ? 'down' : ''} |`,
        '| 11 | Owlbear | 59/59 | 13 | |',
      ].join('\n');
    const standing = await open('en', table('3/71'));
    expect(standing.el.querySelectorAll('.dnd5e-battle-critical')).toHaveLength(0);

    const { el, click, type, saves, note } = await open('en', table('0/71'));
    expect(texts(el, '.dnd5e-battle-critical')).toEqual(['Critical hit']);
    const pick = (id: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')]
        .find((r) => r.dataset.id === id)
        ?.dispatchEvent(new MouseEvent('click'));
    pick('Owlbear');
    expect(el.querySelectorAll('.dnd5e-battle-critical')).toHaveLength(0);
    pick('Dagny');
    type('.dnd5e-battle-amount', '2');
    await click('.dnd5e-battle-critical');
    expect(saves[saves.length - 1]?.combatants.find((c) => c.id === 'Dagny')?.saves).toEqual({
      ok: 0,
      fail: 2,
    });
    expect(note()).toContain('| 18 | [[Dagny]] | 0/71 | 15 | down ✗✗ |');
  });

  describe('a fight edited by hand (E1)', () => {
    const running = [
      '# Ambush',
      '',
      '## Combat',
      '',
      'Round 1 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 18 | [[Dagny]] | 71/71 | 15 |  |',
      '| 11 | Owlbear | 59/59 | 13 |  |',
      '| 11 | Thug 1 | 32/32 | 12 |  |',
      '| 11 | Thug 2 | 32/32 | 12 |  |',
      '',
    ].join('\n');
    const thug2 = (row: string) => (text: string) =>
      text.replace(/\| Thug 2 \|[^\n]*/, `| Thug 2 | ${row}`);
    const broken = '| 11 | Thug 2 | twelve/32 | 12 |  |';
    const values = (hp: number, conditions: FightValues['conditions'] = []): FightValues => ({
      hp,
      temp: 0,
      conditions,
      saves: { ok: 0, fail: 0 },
    });

    /** The ambush running, Thug 1 picked and hit for 4. */
    async function hit() {
      const tab = await open('en', running);
      const row = (id: string) =>
        [...tab.el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find(
          (r) => r.dataset.id === id,
        );
      row('Thug 1')?.dispatchEvent(new MouseEvent('click'));
      tab.type('.dnd5e-battle-amount', '4');
      await tab.click('.dnd5e-battle-damage');
      const card = () => tab.el.querySelector('.dnd5e-battle-card-name')?.textContent;
      const meta = (id: string) => row(id)?.querySelector('.dnd5e-battle-meta span')?.textContent;
      const adopt = async () => {
        tab.view.adopt('Ambush.md');
        await tab.settle();
        await tab.settle();
      };
      return { ...tab, row, card, meta, adopt };
    }

    it('takes in a hand edit of the encounter note', async () => {
      const { edit, adopt, meta, card, row, saves, el } = await hit();
      expect(meta('Thug 1')).toBe('HP 28/32');
      const saved = saves.length;
      edit(thug2('5/32 +0 | 12 | prone (2) |'));
      await adopt();
      expect(meta('Thug 2')).toBe('HP 5/32');
      expect(texts(row('Thug 2') ?? el, '.dnd5e-battle-chip')).toEqual(['Prone (2)']);
      expect(meta('Thug 1')).toBe('HP 28/32');
      expect(card()).toBe('Thug 1');
      // The edit is not written back.
      expect(saves.length).toBe(saved);
    });

    it('ignores its own write coming back', async () => {
      const { view, adopt, card, type, click, meta } = await hit();
      const render = vi.spyOn(view as unknown as { render: () => void }, 'render');
      await adopt();
      expect(render).not.toHaveBeenCalled();
      // Two quick writes: their changes come back late, and neither is lost or shown again.
      type('.dnd5e-battle-amount', '3');
      await click('.dnd5e-battle-damage');
      type('.dnd5e-battle-amount', '2');
      await click('.dnd5e-battle-damage');
      render.mockClear();
      await adopt();
      await adopt();
      expect(render).not.toHaveBeenCalled();
      expect(meta('Thug 1')).toBe('HP 23/32');
      expect(card()).toBe('Thug 1');
    });

    it('keeps an unreadable row as typed, with one notice, and runs the fight without it', async () => {
      const { edit, adopt, names, note, type, click, meta } = await hit();
      const before = notices.length;
      edit(thug2('twelve/32 | 12 |  |'));
      await adopt();
      await adopt();
      const shown = notices.slice(before);
      expect(shown).toHaveLength(1);
      expect(shown[0]).toContain('Thug 2');
      expect(names()).toEqual(['Dagny', 'Owlbear', 'Thug 1']);
      // Every later write leaves the row exactly as typed, where it was.
      const after = (text: string) => text.split('\n').indexOf(broken) - 1;
      const thug1 = () => note().split('\n')[after(note())];
      type('.dnd5e-battle-amount', '5');
      await click('.dnd5e-battle-damage');
      expect(thug1()).toBe('| 11 | Thug 1 | 23/32 | 12 |  |');
      await click('.dnd5e-battle-next');
      await adopt();
      expect(note()).toContain('Turn: Owlbear');
      expect(thug1()).toBe('| 11 | Thug 1 | 23/32 | 12 |  |');
      expect(notices.slice(before)).toHaveLength(1);
      // Once it reads, it is back in the fight.
      edit(thug2('12/32 | 12 |  |'));
      await adopt();
      expect(names()).toEqual(['Dagny', 'Owlbear', 'Thug 1', 'Thug 2']);
      expect(meta('Thug 2')).toBe('HP 12/32');
    });

    it('shows the line-up when the section is removed by hand', async () => {
      const { edit, adopt, el } = await hit();
      edit(withoutCombat);
      await adopt();
      expect(texts(el, '.dnd5e-battle-section')).toEqual(['Combatants (4)']);
      expect(el.querySelector('.dnd5e-battle-start')?.textContent).toBe('Start');
    });

    it('never writes over a hand edit it has not seen yet, and sends nothing of it', async () => {
      const { edit, note, type, click, meta, settle, row, written, logged } = await hit();
      const before = notices.length;
      edit(thug2('5/32 | 12 |  |'));
      const hand = note();
      // The changed event has not come yet when the GM clicks: damage to Dagny.
      row('Dagny')?.dispatchEvent(new MouseEvent('click'));
      type('.dnd5e-battle-amount', '6');
      await click('.dnd5e-battle-damage');
      await settle();
      expect(note()).toBe(hand);
      expect(notices.slice(before)).toEqual([
        'The encounter note was changed by hand, so the tab did not write its last change. The tab now shows the note.',
      ]);
      expect(meta('Dagny')).toBe('HP 71/71');
      expect(meta('Thug 1')).toBe('HP 28/32');
      expect(meta('Thug 2')).toBe('HP 5/32');
      // Neither the character note nor the session log hears of a change that was not written.
      expect(written).toEqual([]);
      edit(thug2('4/32 | 12 |  |'));
      const again = note();
      await click('.dnd5e-battle-end');
      await settle();
      expect(note()).toBe(again);
      expect(logged).toEqual([]);
    });

    it("takes in a hand edit of a character's row and writes it to the character note (review C1)", async () => {
      const { edit, adopt, meta, notes, written, saves, view } = await hit();
      notes.set('Dagny.md', values(71));
      const saved = saves.length;
      edit((t) => t.replace('| [[Dagny]] | 71/71 | 15 |  |', '| [[Dagny]] | 40/71 | 15 | prone |'));
      await adopt();
      expect(meta('Dagny')).toBe('HP 40/71');
      expect(written).toEqual([['Dagny']]);
      expect(saves.length).toBe(saved);
      // That write coming back to Dagny's note changes nothing.
      notes.set('Dagny.md', values(40, [{ name: 'prone', rounds: null }]));
      view.adopt('Dagny.md');
      expect(meta('Dagny')).toBe('HP 40/71');
      expect(saves.length).toBe(saved);
    });

    it('lets a read go that began before its own write (review I2)', async () => {
      const { hold, adopt, view, type, click, meta, note, settle } = await hit();
      await adopt();
      const before = notices.length;
      // A read starts (the GM typed elsewhere in the note), then the GM clicks before it is back.
      const release = hold();
      view.adopt('Ambush.md');
      type('.dnd5e-battle-amount', '3');
      await click('.dnd5e-battle-damage');
      release();
      await settle();
      await settle();
      expect(meta('Thug 1')).toBe('HP 25/32');
      type('.dnd5e-battle-amount', '2');
      await click('.dnd5e-battle-damage');
      expect(meta('Thug 1')).toBe('HP 23/32');
      expect(note()).toContain('| Thug 1 | 23/32 |');
      expect(notices.slice(before)).toEqual([]);
    });

    it('names unreadable rows once while the GM types them (review I4)', async () => {
      const { edit, adopt } = await hit();
      const before = notices.length;
      for (const typed of ['3 | 12 |  |', '32/ | 12 |  |', '3x/32 | 12 | |']) {
        edit(thug2(typed));
        await adopt();
      }
      expect(notices.slice(before)).toHaveLength(1);
      // Readable again, then broken again: named again.
      edit(thug2('32/32 | 12 |  |'));
      await adopt();
      edit(thug2('32 | 12 |  |'));
      await adopt();
      expect(notices.slice(before)).toHaveLength(2);
    });

    it("keeps a character note's change through a refused write (review I-A)", async () => {
      const { edit, notes, view, meta, row, type, click, settle, note, saves } = await hit();
      notes.set('Dagny.md', values(71));
      // An unseen hand edit is in the note when the sheet hurts Dagny.
      edit(thug2('5/32 | 12 |  |'));
      notes.set('Dagny.md', values(50));
      view.adopt('Dagny.md');
      await settle();
      await settle();
      expect(meta('Dagny')).toBe('HP 50/71');
      expect(meta('Thug 2')).toBe('HP 5/32');
      expect(note()).toContain('| [[Dagny]] | 50/71 |');
      row('Dagny')?.dispatchEvent(new MouseEvent('click'));
      type('.dnd5e-battle-amount', '5');
      await click('.dnd5e-battle-damage');
      expect(meta('Dagny')).toBe('HP 45/71');
      expect(saves[saves.length - 1]?.combatants.find((c) => c.id === 'Dagny')?.hp).toBe(45);
    });

    it("merges a character's row with its note field by field (review I-A)", async () => {
      const { edit, notes, view, adopt, meta, row, type, click, el } = await hit();
      // The sheet changed Dagny; the GM edits another row before the tab heard of it.
      notes.set('Dagny.md', values(60));
      edit(thug2('5/32 | 12 |  |'));
      await adopt();
      expect(meta('Dagny')).toBe('HP 60/71');
      expect(meta('Thug 2')).toBe('HP 5/32');
      row('Dagny')?.dispatchEvent(new MouseEvent('click'));
      type('.dnd5e-battle-amount', '5');
      await click('.dnd5e-battle-damage');
      expect(meta('Dagny')).toBe('HP 55/71');
      notes.set('Dagny.md', values(55));
      view.adopt('Dagny.md');
      // The sheet poisons Dagny while the GM types 40 into her row: both stay.
      notes.set('Dagny.md', values(55, [{ name: 'poisoned', rounds: null }]));
      edit((t) => t.replace('| [[Dagny]] | 55/71 |', '| [[Dagny]] | 40/71 |'));
      await adopt();
      expect(meta('Dagny')).toBe('HP 40/71');
      expect(texts(row('Dagny') ?? el, '.dnd5e-battle-chip')).toEqual(['Poisoned']);
    });

    it("adds to the combat table only, never to the GM's own table below it (final review I1)", async () => {
      const loot = '\n### Loot\n\n| Item | Value |\n| --- | --- |\n| Silver bell | 12 gp |\n';
      const before = notices.length;
      const { view, note, settle } = await open('en', running + loot);
      const adopt = async () => {
        view.adopt('Ambush.md');
        await settle();
        await settle();
      };
      await adopt();
      expect(notices.slice(before)).toEqual([]);
      view.add(fighter('Rat', { group: 'Rat', maxHp: 4, ac: 10, initBonus: -9 }));
      await adopt();
      expect(note().endsWith(loot)).toBe(true);
      expect(note()).toContain('| 2 | Rat | 4/4 | 10 |  |\n\n### Loot');
      expect(notices.slice(before)).toEqual(['Rat joins the fight']);
    });

    it("keeps a character's row typed by hand across an unreadable save (final review I2)", async () => {
      const { edit, adopt, names, notes, view, meta, written, el, row } = await hit();
      notes.set('Dagny.md', values(71));
      // The GM retypes Dagny's hit points; Obsidian saves while the cell reads `/71`.
      edit((t) => t.replace('| [[Dagny]] | 71/71 |', '| [[Dagny]] | /71 |'));
      await adopt();
      expect(names()).not.toContain('Dagny');
      edit((t) => t.replace('| [[Dagny]] | /71 |', '| [[Dagny]] | 40/71 |'));
      await adopt();
      expect(meta('Dagny')).toBe('HP 40/71');
      // The typed value reaches the character note.
      expect(written).toEqual([['Dagny']]);
      // The sheet then poisons Dagny (its note holds the 40 written): nothing is reverted.
      notes.set('Dagny.md', values(40, [{ name: 'poisoned', rounds: null }]));
      view.adopt('Dagny.md');
      expect(meta('Dagny')).toBe('HP 40/71');
      expect(texts(row('Dagny') ?? el, '.dnd5e-battle-chip')).toEqual(['Poisoned']);
    });

    it('lets a click wait for a re-read and applies it on top (review I-B)', async () => {
      // Owlbear 2 joined mid-fight: the encounter does not list it, so a re-read looks it up.
      const tab = await open(
        'en',
        running.replace(
          '| 11 | Thug 2 | 32/32 | 12 |  |',
          '| 11 | Thug 2 | 32/32 | 12 |  |\n| 11 | Owlbear 2 | 59/59 | 13 |  |',
        ),
      );
      const meta = (id: string) =>
        [...tab.el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')]
          .find((r) => r.dataset.id === id)
          ?.querySelector('.dnd5e-battle-meta span')?.textContent;
      [...tab.el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')]
        .find((r) => r.dataset.id === 'Thug 1')
        ?.dispatchEvent(new MouseEvent('click'));
      tab.edit(thug2('5/32 | 12 |  |'));
      const release = tab.hold('fighter');
      tab.view.adopt('Ambush.md');
      await tab.settle();
      tab.type('.dnd5e-battle-amount', '4');
      await tab.click('.dnd5e-battle-damage');
      release();
      for (let i = 0; i < 4; i++) await tab.settle();
      expect(tab.note()).toContain('| 11 | Thug 1 | 28/32 | 12 |  |');
      expect(tab.note()).toContain('| 11 | Thug 2 | 5/32 | 12 |  |');
      expect(tab.note()).toContain('| 11 | Owlbear 2 | 59/59 | 13 |  |');
      expect(meta('Thug 1')).toBe('HP 28/32');
      expect(meta('Thug 2')).toBe('HP 5/32');
      expect(meta('Owlbear 2')).toBe('HP 59/59');
    });
  });

  describe('rows (characterisation, Q2)', () => {
    const table = (status: string, rows: string[]) =>
      [
        '## Combat',
        '',
        status,
        '',
        '| Init | Combatant | HP | AC | Conditions |',
        '| ---: | --- | ---: | ---: | --- |',
        ...rows,
      ].join('\n');
    const shapes = (el: HTMLElement) =>
      joined(
        Object.fromEntries(
          [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].map((r) => [
            r.dataset.id ?? r.querySelector('.dnd5e-battle-name')?.textContent ?? '',
            domShape(r),
          ]),
        ),
      );

    it('draws a running fight: down with saves, conditions, temp HP, concentration, defeated', async () => {
      const { el } = await open(
        'en',
        table('Round 2 · Turn: Owlbear', [
          '| 18 | [[Dagny]] | 0/71 | 15 | prone (2), poisoned, down ✓✗✗ |',
          '| 11 | Owlbear | 40/59 +5 | 13 | concentration, frightened (1) |',
          '| 11 | Thug 1 | 0/32 | 12 | defeated |',
          '| — | Thug 2 | 8/32 | 12 | |',
          '| 7 | Bell ringer | 9/9 | — | |',
          '| 5 | Shade | 0/0 | — | |',
        ]),
      );
      await expect(shapes(el)).toMatchFileSnapshot(shapeFile('battle rows running'));
    });

    it('draws a dead character, a picked row, and in German', async () => {
      const running = table('Round 3 · Turn: Thug 1', [
        '| 18 | [[Dagny]] | 0/71 | 15 | dead |',
        '| 11 | Owlbear | 30/59 | 13 | |',
        '| 11 | Thug 1 | 16/32 | 12 | grappled |',
        '| 11 | Thug 2 | 4/32 | 12 | |',
      ]);
      const en = await open('en', running);
      const thug = [...en.el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find(
        (r) => r.dataset.id === 'Thug 2',
      );
      thug?.dispatchEvent(new MouseEvent('click'));
      await expect(shapes(en.el)).toMatchFileSnapshot(shapeFile('battle rows dead picked en'));
      document.body.empty();
      root = document.body.createDiv();
      const de = await open('de', running);
      await expect(shapes(de.el)).toMatchFileSnapshot(shapeFile('battle rows dead de'));
    });

    it('draws the rows while rolling initiative, and their buttons act without picking', async () => {
      const { el, click, names } = await open('en');
      await click('.dnd5e-battle-start');
      await expect(shapes(el)).toMatchFileSnapshot(shapeFile('battle rows rolling initiative'));
      const row = (id: string) =>
        [...el.querySelectorAll<HTMLElement>('.dnd5e-battle-row')].find((r) => r.dataset.id === id);
      const picked = () => texts(el, '.dnd5e-battle-row.is-picked .dnd5e-battle-name');
      const before = picked();
      // Dagny's roll button rolls her initiative (0.5 → 11) and picks nobody.
      row('Dagny')?.querySelector<HTMLElement>('.dnd5e-battle-roll')?.click();
      expect(row('Dagny')?.querySelector<HTMLInputElement>('input')?.value).toBe('11');
      expect(picked()).toEqual(before);
      // A click into the input picks nobody either.
      row('Thug 1')?.querySelector('input')?.dispatchEvent(new MouseEvent('click'));
      expect(picked()).toEqual(before);
      // An empty or unreadable number clears the initiative.
      const input = row('Owlbear')?.querySelector<HTMLInputElement>('input') ?? null;
      if (input === null) throw new Error('no input');
      input.value = ' ';
      input.dispatchEvent(new Event('change'));
      expect(row('Owlbear')?.querySelector<HTMLInputElement>('input')?.value).toBe('');
      const order = names();
      // Up and down move a row by one place and pick nobody.
      row('Thug 2')?.querySelectorAll<HTMLElement>('.dnd5e-battle-moves button')[0]?.click();
      const up = names();
      row('Thug 2')?.querySelectorAll<HTMLElement>('.dnd5e-battle-moves button')[1]?.click();
      await expect({ order, up, down: names(), picked: picked() }).toMatchFileSnapshot(
        shapeFile('battle rows moved'),
      );
      expect(picked()).toEqual(before);
      // Enter and Space pick a row; another key does not.
      row('Thug 1')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
      expect(picked()).toEqual(before);
      row('Thug 1')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(picked()).toEqual(['Thug 1']);
      row('Thug 2')?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      expect(picked()).toEqual(['Thug 2']);
    });
  });
});

describe('encounter builder', () => {
  function builder(
    lang: 'en' | 'de',
    party: PartyMember[] = [
      { name: 'Dagny', level: 6 },
      { name: 'Ilex', level: 6 },
      { name: 'Orrin Quill', level: null },
    ],
    experience = true,
    {
      monsters = srdMonsters(),
      rules = 'both',
    }: { monsters?: readonly SrdMonster[]; rules?: RulesSetting } = {},
  ) {
    const created: EncounterDraft[] = [];
    const modal = new EncounterBuilderModal(app, {
      t: createT(lang),
      lang,
      monsters,
      rules,
      party,
      experience,
      create: (draft) => {
        created.push(structuredClone(draft));
        return Promise.resolve();
      },
    });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const type = (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector);
      if (input === null) throw new Error(selector);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const tile = (name: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-monster-tiles .dnd5e-npc-tile')].find(
        (t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === name,
      );
    const click = (target: Element | null | undefined) => {
      if (target == null) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };
    return { el, created, type, tile, click };
  }

  it('fills the budget of the party with monsters and writes the draft', async () => {
    const { el, created, type, tile, click } = builder('en');
    // Two level 6 and one without a level (counted as 1): moderate 1,000 + 1,000 + 75.
    expect(texts(el, '.dnd5e-encounter-difficulty .dnd5e-npc-tile-line')).toEqual([
      '1,250 XP',
      '2,075 XP',
      '2,900 XP',
    ]);
    expect(
      el.querySelector('.dnd5e-encounter-difficulty .is-selected')?.getAttribute('data-difficulty'),
    ).toBe('moderate');
    expect(texts(el, '.dnd5e-builder-hint')).toContain(
      'A character without a level in their note counts as level 1.',
    );
    type('.dnd5e-npc-search', 'owlbe');
    click(tile('Owlbear'));
    click(tile('Owlbear'));
    expect(texts(el, '.dnd5e-encounter-count')).toEqual(['2']);
    expect(el.querySelector('.dnd5e-encounter-spent')?.textContent).toBe(
      '1,400 XP of 2,075 XP (Moderate)',
    );
    expect(el.querySelector('.dnd5e-encounter-left')?.textContent).toBe('675 XP left');
    expect(el.querySelector('.dnd5e-encounter-rating')?.textContent).toBe('Moderate difficulty');
    // Style C: budget, spent and left as tiles, the rating as a pill.
    expect(texts(el, '.dnd5e-encounter-card .dnd5e-tile-label')).toEqual([
      'Budget',
      'Spent',
      'Left',
    ]);
    expect(texts(el, '.dnd5e-encounter-card .dnd5e-tile-value')).toEqual([
      '2,075 XP',
      '1,400 XP',
      '675 XP',
    ]);
    expect(el.querySelector('.dnd5e-encounter-rating')?.classList.contains('dnd5e-pill')).toBe(
      true,
    );
    // Leaving Orrin out lowers the budget; High raises it.
    click(
      [...el.querySelectorAll('.dnd5e-encounter-party button')].find(
        (b) => b.textContent === 'Orrin Quill · ?',
      ),
    );
    expect(el.querySelector('.dnd5e-encounter-spent')?.textContent).toBe(
      '1,400 XP of 2,000 XP (Moderate)',
    );
    click(el.querySelector('.dnd5e-encounter-difficulty [data-difficulty="high"]'));
    expect(el.querySelector('.dnd5e-encounter-spent')?.textContent).toBe(
      '1,400 XP of 2,800 XP (High)',
    );
    // One fewer, then a name and create.
    click(el.querySelector('.dnd5e-encounter-stepper button[aria-label="One fewer"]'));
    expect(el.querySelector('.dnd5e-encounter-rating')?.textContent).toBe('Low difficulty');
    click(el.querySelector('.mod-cta'));
    expect(notices[notices.length - 1]).toBe('Give the encounter a name first.');
    type('.dnd5e-encounter-name', 'Owls at the mill');
    type('.dnd5e-encounter-location', '[[Old Mill]]');
    click(el.querySelector('.mod-cta'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(created).toEqual([
      {
        name: 'Owls at the mill',
        location: '[[Old Mill]]',
        difficulty: 'high',
        party: true,
        monsters: [{ name: 'Owlbear', count: 1 }],
      },
    ]);
  });

  it('shows what goes over the budget as a red Over tile', () => {
    const { el, type, tile, click } = builder('en', [{ name: 'Dagny', level: 1 }]);
    type('.dnd5e-npc-search', 'owlbe');
    click(tile('Owlbear'));
    // Level 1 moderate: 75 XP; an owlbear is 700.
    expect(texts(el, '.dnd5e-encounter-card .dnd5e-tile-label')).toEqual([
      'Budget',
      'Spent',
      'Over',
    ]);
    const over = [...el.querySelectorAll('.dnd5e-encounter-card .dnd5e-tile')][2];
    expect(over?.querySelector('.dnd5e-tile-value')?.textContent).toBe('625 XP');
    expect(over?.classList.contains('is-over')).toBe(true);
  });

  it('shows no experience points when the setting is off', () => {
    const { el, type, tile, click } = builder('en', [{ name: 'Dagny', level: 6 }], false);
    expect(texts(el, '.dnd5e-encounter-difficulty .dnd5e-npc-tile-line')).toEqual([
      'Victory, maybe a scare or two',
      'Could go badly',
      'Could be lethal',
    ]);
    type('.dnd5e-npc-search', 'owlbe');
    expect(tile('Owlbear')?.querySelector('.dnd5e-npc-tile-line')?.textContent).toBe(
      'CR 3 · Monstrosity',
    );
    click(tile('Owlbear'));
    expect(el.querySelector('.dnd5e-encounter-spent')?.textContent).toBe(
      '70 % of the Moderate budget',
    );
    expect(el.querySelector('.dnd5e-encounter-left')).toBeNull();
    expect(el.querySelector('.dnd5e-encounter-card .dnd5e-tile')).toBeNull();
    expect(el.querySelector('.dnd5e-encounter-rating')?.textContent).toBe('Moderate difficulty');
    expect(el.textContent).not.toContain('XP');
  });

  it('tells a 2014 monster from its 2024 twin and lists the Rule set setting first', async () => {
    const owlbear = srdMonsters().find((m) => m.index === 'owlbear');
    if (owlbear === undefined) throw new Error('no owlbear');
    const twin: SrdMonster = { ...owlbear, index: 'mm25/owlbear', rules: '2024', source: 'mm25' };
    const monsters = [...srdMonsters(), twin];
    // Each Owlbear tile by its rule set: the 2024 one carries the Monster Manual's pill.
    const owlbears = (el: HTMLElement) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-monster-tiles .dnd5e-npc-tile')]
        .filter((t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === 'Owlbear')
        .map((t) => t.querySelector('.dnd5e-spells-rules')?.textContent ?? '2014');
    for (const [rules, order] of [
      ['2024', ['2024', '2014']],
      ['both', ['2024', '2014']],
      ['2014', ['2014', '2024']],
    ] as const) {
      const { el, type } = builder('en', undefined, true, { monsters, rules });
      type('.dnd5e-npc-search', 'owlbe');
      expect(owlbears(el)).toEqual(order);
    }
    const { el, created, type, tile, click } = builder('en', undefined, true, {
      monsters,
      rules: '2024',
    });
    type('.dnd5e-npc-search', 'owlbe');
    click(tile('Owlbear'));
    expect(texts(el, '.dnd5e-encounter-pick .dnd5e-spells-rules')).toEqual(['2024']);
    type('.dnd5e-encounter-name', 'Owls');
    click(el.querySelector('.mod-cta'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(created[0]?.monsters).toEqual([{ name: 'mm25/owlbear', count: 1 }]);
  });

  it('counts a party it is told about when the campaign has none, in German', () => {
    const { el, type, tile, click } = builder('de', []);
    expect(texts(el, '.dnd5e-encounter-difficulty .dnd5e-npc-tile-line')).toEqual([
      '200 EP',
      '300 EP',
      '400 EP',
    ]);
    const level = [...el.querySelectorAll<HTMLInputElement>('.setting-item input')].filter(
      (i) => i.type === 'number',
    )[1];
    if (level === undefined) throw new Error('no level');
    level.value = '5';
    level.dispatchEvent(new Event('input'));
    expect(el.querySelector('.dnd5e-encounter-partyline')?.textContent).toBe(
      '4 Charaktere · Stufen 5, 5, 5, 5',
    );
    type('.dnd5e-npc-search', 'eulenb');
    click(tile('Eulenbär'));
    expect(el.querySelector('.dnd5e-encounter-spent')?.textContent).toBe(
      '700 EP von 3.000 EP (Mittel)',
    );
    expect(el.querySelector('.dnd5e-encounter-rating')?.textContent).toBe('Niedrige Schwierigkeit');
  });
});

describe('dice', () => {
  /** Random numbers giving these d20 faces (or d6 faces with sides 6), in order. */
  const faces = (sides: number, ...values: number[]) => {
    const queue = [...values];
    return () => ((queue.shift() ?? 1) - 0.5) / sides;
  };

  it('shows a roll on the stage: dice, chips, total and a critical verdict', async () => {
    const stage = new DiceStage(root, createT('en'), () => false);
    const r = rollDice('d20+7', faces(20, 20));
    if (r === null) throw new Error('no roll');
    await stage.play({ label: 'Orrin: Persuasion', dc: 15, roll: r });
    const el = stage.el;
    expect(el.querySelector('.dnd5e-stage-label')?.textContent).toBe('Orrin: Persuasion');
    expect(el.querySelector('.dnd5e-stage-dc-value')?.textContent).toBe('15');
    expect(
      [...el.querySelectorAll<HTMLElement>('.dnd5e-stage-die')].map((d) => d.dataset.value),
    ).toEqual(['20']);
    expect(texts(el, '.dnd5e-stage-mod')).toEqual(['+7']);
    expect(el.querySelector('.dnd5e-stage-total')?.textContent).toBe('27');
    expect(el.querySelector('.dnd5e-stage-banner')?.textContent).toBe('Critical success');
    expect(el.classList.contains('is-critical')).toBe(true);
    expect(stage.playing).toBe(false);
    await expect(domShape(el)).toMatchFileSnapshot(shapeFile('dice stage natural 20'));
  });

  it('keeps the stage’s shape: a fumble, a failure, advantage, table rows and a gap', async () => {
    const stage = new DiceStage(root, createT('en'), () => false);
    const shapes: Record<string, string> = {};
    const play = async (
      name: string,
      r: Roll | null,
      dc: number | null,
      result?: string | null,
    ) => {
      if (r === null) throw new Error('no roll');
      await stage.play({ label: name, dc, roll: r, ...(result !== undefined ? { result } : {}) });
      shapes[name] = domShape(stage.el);
    };
    await play('fumble', rollDice('d20+3', faces(20, 1)), 10);
    await play('failure', rollDice('d20+1', faces(20, 8)), 15);
    await play('success', rollDice('d20+1', faces(20, 18)), 15);
    await play('advantage', rollDice('2d20kh1+2', faces(20, 4, 15)), 12);
    await play('disadvantage', rollDice('2d20kl1', faces(20, 20, 2)), null);
    await play('table row', rollDice('d6', faces(6, 2)), null, 'A [[Lantern Bridge]] rumour');
    for (const [name, shape] of Object.entries(shapes)) {
      await expect(shape).toMatchFileSnapshot(shapeFile(`dice stage ${name}`));
    }
    const de = new DiceStage(root, createT('de'), () => false);
    const gap = rollDice('d20', faces(20, 3));
    if (gap === null) throw new Error('no roll');
    await de.play({ label: 'Nacht', dc: null, roll: gap, result: null });
    await expect(domShape(de.el)).toMatchFileSnapshot(shapeFile('dice stage table gap de'));
    // Idle again, a click asks for the next roll; Space and Enter do too.
    const again = vi.fn();
    const idle = new DiceStage(root, createT('en'), () => false, again);
    idle.el.dispatchEvent(new MouseEvent('click'));
    idle.el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    idle.el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    idle.el.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    expect(again).toHaveBeenCalledTimes(3);
  });

  it('draws every kind of die, greys dropped ones and folds many into a chip', async () => {
    const stage = new DiceStage(root, createT('de'), () => false);
    const drop = rollDice('4d6kh3', faces(6, 6, 1, 4, 3));
    if (drop === null) throw new Error('no roll');
    await stage.play({ label: '4d6kh3', dc: 10, roll: drop });
    const dice = () => [...stage.el.querySelectorAll<HTMLElement>('.dnd5e-stage-die')];
    expect(dice().map((d) => d.classList.contains('is-dropped'))).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(stage.el.querySelector('.dnd5e-stage-banner')?.textContent).toBe('Erfolg');
    const pct = rollDice('d%', faces(100, 37));
    if (pct === null) throw new Error('no roll');
    await stage.play({ label: 'd100', dc: null, roll: pct });
    expect(dice().map((d) => [d.dataset.sides, d.dataset.value])).toEqual([
      ['100', '30'],
      ['10', '7'],
    ]);
    expect(stage.el.querySelector('.dnd5e-stage-banner')?.textContent).toBe('');
    const many = rollDice('20d6', Math.random);
    if (many === null) throw new Error('no roll');
    await stage.play({ label: '20d6', dc: null, roll: many });
    expect(dice()).toHaveLength(12);
    expect(stage.el.querySelector('.dnd5e-stage-rest')?.textContent).toMatch(/^8 weitere Würfel: /);
    const mixed = rollDice('d4+d6+d8+d10+d12+d20', Math.random);
    if (mixed === null) throw new Error('no roll');
    await stage.play({ label: 'all', dc: null, roll: mixed });
    expect(dice().map((d) => d.dataset.sides)).toEqual(['4', '6', '8', '10', '12', '20']);
  });

  const tableNotes = [
    {
      title: 'Street Rumours',
      tables: rollableTables(
        readFileSync(join(vault, 'Silverstadt/Tables/Street Rumours.md'), 'utf8'),
      ),
    },
  ];

  it('reloads the party and tables on refresh and rolls the last roll again from the stage', async () => {
    const notesOf = vi.fn(() => Promise.resolve(tableNotes));
    const partyOf = vi.fn(() => Promise.resolve([]));
    const history: DiceRecord[] = [];
    const view = new DiceView({} as WorkspaceLeaf, {
      t: createT('en'),
      random: faces(20, 10, 11, 12),
      motion: () => false,
      history,
      log: () => {},
      tables: { notes: notesOf, resolve: () => Promise.resolve(null) },
      render: (md, target) => target.setText(md),
      party: { party: partyOf, checks: () => Promise.resolve([]) },
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const [party, tables] = [...el.querySelectorAll<HTMLElement>('.dnd5e-dice-section button')];
    party?.dispatchEvent(new MouseEvent('click'));
    tables?.dispatchEvent(new MouseEvent('click'));
    tables?.dispatchEvent(new MouseEvent('click'));
    expect([partyOf.mock.calls.length, notesOf.mock.calls.length]).toEqual([2, 3]);
    const stage = el.querySelector('.dnd5e-stage');
    stage?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history).toEqual([]);
    el.querySelector('.dnd5e-dice-quick button')?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    stage?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history.map((h) => h.roll.text)).toEqual(['d4 → 3', 'd4 → 2']);
  });

  it('keeps the Dice tab’s shape: empty in English and German, without the stage', async () => {
    const shapes: Record<string, string> = {};
    for (const [name, lang, motion] of [
      ['en', 'en', false],
      ['de', 'de', false],
      ['no stage', 'en', null],
    ] as const) {
      root.empty();
      const view = new DiceView({} as WorkspaceLeaf, {
        t: createT(lang),
        random: faces(20, 10),
        motion: () => motion,
        history: [],
        log: () => {},
        tables: {
          notes: () => Promise.resolve(name === 'en' ? tableNotes : []),
          resolve: () => Promise.resolve(null),
        },
        render: (md, target) => target.setText(md),
        party: { party: () => Promise.resolve([]), checks: () => Promise.resolve([]) },
      });
      root.appendChild(view.contentEl);
      await view.onOpen();
      await new Promise((r) => window.setTimeout(r, 0));
      shapes[name] = domShape(view.contentEl);
    }
    for (const [name, shape] of Object.entries(shapes)) {
      await expect(shape).toMatchFileSnapshot(shapeFile(`dice tab empty ${name}`));
    }
  });

  it('rolls from the Dice tab with advantage and a DC, keeps the history and offers the log', async () => {
    const history: DiceRecord[] = [];
    const logged: DiceRecord[] = [];
    const view = new DiceView({} as WorkspaceLeaf, {
      t: createT('en'),
      random: faces(20, 7, 16, 3, 3, 5, 5, 12),
      motion: () => false,
      history,
      log: (r) => logged.push(r),
      tables: { notes: () => Promise.resolve(tableNotes), resolve: () => Promise.resolve(null) },
      render: (md, target) => target.setText(md),
      party: {
        party: () =>
          Promise.resolve([
            {
              name: 'Orrin Quill',
              checks: checks(
                'Orrin Quill',
                characterBonuses({ skills: { persuasion: 7 } }, null),
                'en',
              ),
            },
            { name: 'Ilex', checks: [] },
          ]),
        checks: () => Promise.resolve([]),
      },
      removeLog: () => logged.push({ label: 'removed' } as DiceRecord),
    });
    root.appendChild(view.contentEl);
    await view.onOpen();
    const el = view.contentEl;
    const input = el.querySelector<HTMLInputElement>('.dnd5e-dice-formula');
    const dc = el.querySelector<HTMLInputElement>('.dnd5e-dice-dc');
    if (input === null || dc === null) throw new Error('no form');
    input.value = 'd20+5';
    input.dispatchEvent(new Event('input'));
    dc.value = '20';
    dc.dispatchEvent(new Event('input'));
    [...el.querySelectorAll<HTMLElement>('.dnd5e-dice-edge button')]
      .find((b) => b.textContent === 'Advantage')
      ?.dispatchEvent(new MouseEvent('click'));
    el.querySelector('.dnd5e-dice-form')?.dispatchEvent(new Event('submit'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history[0]?.roll.text).toBe('2d20kh1+5 → 21 ([7], 16, +5)');
    expect(history[0]?.dc).toBe(20);
    expect(texts(el, '.dnd5e-dice-verdict')).toEqual(['DC 20 · Success']);
    // Style C: heads for the sections, the total as a tile, pills for the verdict and the dice.
    expect(texts(el, '.dnd5e-section-head.dnd5e-dice-section > span')).toEqual([
      'Party',
      'Tables',
      'Rolls',
    ]);
    expect(texts(el, '.dnd5e-dice-row .dnd5e-tile.dnd5e-dice-total')).toEqual(['21']);
    expect(el.querySelector('.dnd5e-dice-verdict')?.classList.contains('dnd5e-pill')).toBe(true);
    expect(el.querySelectorAll('.dnd5e-dice-quick .dnd5e-pill').length).toBeGreaterThan(5);
    expect(el.querySelector('.dnd5e-stage-banner')?.textContent).toBe('Success');
    expect(logged).toHaveLength(1);
    input.value = 'hello';
    input.dispatchEvent(new Event('input'));
    el.querySelector('.dnd5e-dice-form')?.dispatchEvent(new Event('submit'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(input.classList.contains('is-invalid')).toBe(true);
    expect(history).toHaveLength(1);
    [...el.querySelectorAll<HTMLElement>('.dnd5e-dice-die')]
      .find((b) => b.textContent === 'd6')
      ?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history[0]?.roll.formula).toBe('d6');
    expect(texts(el, '.dnd5e-dice-label')).toEqual(['d6', '2d20kh1+5']);
    // The tables of the campaign as buttons; a roll shows its row on the stage and in the list.
    expect(texts(el, '.dnd5e-dice-table')).toEqual([
      'Rumours on Lantern Quay (d6)',
      'Weather on the estuary (1d8)',
      'Night on Lantern Quay (d20)',
    ]);
    [...el.querySelectorAll<HTMLElement>('.dnd5e-dice-table')]
      .find((b) => b.textContent === 'Night on Lantern Quay (d20)')
      ?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history[0]?.label).toBe('Night on Lantern Quay (d20)');
    expect(history[0]?.roll.total).toBe(3);
    expect(el.querySelector('.dnd5e-stage-result')?.textContent).toBe('Nothing but the tide');
    expect(el.querySelector('.dnd5e-dice-result')?.textContent).toBe('Nothing but the tide');
    expect(logged[logged.length - 1]?.row?.text).toBe('Nothing but the tide');
    // The party's skills roll in the tab (its Advantage still chosen), Shift-click too.
    expect(texts(el, '.dnd5e-dice-table-title')).toEqual(['Orrin Quill', 'Ilex', 'Street Rumours']);
    const persuasion = el.querySelector<HTMLElement>('.dnd5e-checks .dnd5e-sb-roll');
    expect(persuasion?.textContent).toBe('Persuasion +7');
    persuasion?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(history[0]?.label).toBe('Orrin Quill: Persuasion');
    expect(history[0]?.roll.text).toBe('2d20kh1+7 → 12 (5, [5], +7)');
    expect(logged[logged.length - 1]?.subject).toBe('Orrin Quill rolls Persuasion');
    await expect(domShape(el)).toMatchFileSnapshot(shapeFile('dice tab with rolls'));
    // The ⋮ menu: clear the list, or remove the dice lines from tonight's log.
    el.querySelector<HTMLElement>('.dnd5e-dice-more')?.dispatchEvent(new MouseEvent('click'));
    expect(Menu.last?.items.map((i) => i.title)).toEqual([
      'Clear the list',
      "Remove dice lines from tonight's session",
    ]);
    Menu.last?.items[1]?.click();
    expect(logged[logged.length - 1]?.label).toBe('removed');
    Menu.last?.items[0]?.click();
    expect(history).toEqual([]);
    expect(texts(el, '.dnd5e-dice-empty')).toContain(
      'No rolls yet. Type a formula like 2d6+3 or pick a die.',
    );
  });

  it('turns dice: formulas and table links in a note into buttons and leaves other code alone', async () => {
    const logged: Roll[] = [];
    const el = root.createDiv();
    // Note text as the markdown renderer leaves it: inline code in paragraphs, a code block.
    for (const [tag, code] of [
      ['p', 'dice: 2d6+3'],
      ['p', 'dice: 1d6!'],
      ['p', 'not dice'],
      ['pre', 'dice: d20'],
    ] as const) {
      el.createEl(tag).createEl('code').setText(code);
    }
    el.createEl('p')
      .createEl('code')
      .setText('dice: [[Street Rumours#Night on Lantern Quay (d20)]]');
    el.createEl('p').createEl('code').setText('dice: [[Street Rumours^block]]');
    const night = tableNotes[0]?.tables[2];
    replaceInlineDice(el, 'Session.md', {
      app,
      t: createT('en'),
      random: faces(6, 4, 3),
      motion: () => null,
      log: (r) => logged.push(r.roll),
      table: (link) => Promise.resolve(link.endsWith('(d20)') ? (night ?? null) : null),
      render: (md, target) => target.setText(md),
    });
    expect(texts(el, 'code')).toEqual([
      'dice: 1d6!',
      'not dice',
      'dice: d20',
      'dice: [[Street Rumours^block]]',
    ]);
    const buttons = [...el.querySelectorAll<HTMLElement>('.dnd5e-dice-inline-button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['2d6+3', 'Night on Lantern Quay (d20)']);
    buttons[0]?.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => window.setTimeout(r, 0));
    expect(el.querySelector('.dnd5e-dice-inline-result')?.textContent).toBe('= 10');
    expect(logged.map((r) => r.text)).toEqual(['2d6+3 → 10 (4, 3, +3)']);
  });

  it('the dice window offers critical damage after a natural 20', async () => {
    const r = rollDice('d20+4', faces(20, 20));
    if (r === null) throw new Error('no roll');
    const deps = {
      app: {} as App,
      t: createT('en'),
      random: Math.random,
      motion: () => false,
      log: () => undefined,
      table: () => Promise.resolve(null),
      render: (md: string, target: HTMLElement) => target.setText(md),
    };
    const run = vi.fn();
    const modal = new DiceModal(
      deps,
      { label: 'Goblin: Scimitar', dc: null, roll: r },
      {
        text: 'Roll critical damage',
        run,
      },
    );
    const close = vi.spyOn(modal, 'close');
    modal.onOpen();
    await new Promise((done) => window.setTimeout(done, 0));
    const button = modal.contentEl.querySelector<HTMLElement>('.dnd5e-dice-critical');
    expect(button?.textContent).toBe('Roll critical damage');
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
    const plain = new DiceModal(deps, { label: 'Goblin: Scimitar', dc: null, roll: r });
    plain.onOpen();
    await new Promise((done) => window.setTimeout(done, 0));
    expect(plain.contentEl.querySelector('.dnd5e-dice-critical')).toBeNull();
  });
});

describe('character sheet', () => {
  const rules = loadRules([srd52()]);
  const findSpell = spellResolver(srd52Spells, srdSpells, catalogueSpells);
  const PARTY_DIR = 'Silverstadt/Party';
  const front = (name: string) => {
    const fm = notes.find((n) => n.path === `${PARTY_DIR}/${name}.md`)?.frontmatter;
    if (fm === undefined) throw new Error(`no note ${name}`);
    return fm;
  };
  const open = async (
    name: string,
    lang: 'en' | 'de' = 'en',
    fm: Record<string, unknown> = front(name),
    ruleSet: Rules = rules,
    spell: (id: string) => SrdSpell | undefined = findSpell,
  ) => {
    const roll = vi.fn();
    const openNote = vi.fn();
    const levelUp = vi.fn();
    const removeLevel = vi.fn();
    const play = vi.fn<(path: string, change: (s: PlayState) => PlayState) => void>();
    const rest = vi.fn();
    const inventory = vi.fn<(path: string, change: (b: Belongings) => Belongings) => void>();
    const addItem = vi.fn();
    const coins = vi.fn();
    const confirm = vi.fn(() => Promise.resolve(true));
    /** What the sheet calls when the note changes. */
    let noteChanged = () => {};
    const path = `${PARTY_DIR}/${name}.md`;
    const view = new CharacterSheetView({} as WorkspaceLeaf, {
      t: createT(lang),
      lang: () => lang,
      rules: () => ruleSet,
      spell,
      load: (p) => Promise.resolve(sheetData(p, fm, ruleSet)),
      roll,
      openNote,
      onChange: (_path, callback) => {
        noteChanged = callback;
        return () => undefined;
      },
      render: (md, target) => target.setText(md),
      levelUp,
      removeLevel,
      play,
      rest,
      inventory,
      addItem,
      coins,
      confirm,
    });
    root.appendChild(view.contentEl);
    await view.setState({ path }, { history: false });
    await view.onOpen();
    /** The state the last play change gives, applied to the note's own state. */
    const changed = () => {
      const change = play.mock.lastCall?.[1];
      if (change === undefined) throw new Error('no play change');
      return change(readPlay(fm).state);
    };
    /** Every play change so far applied in turn, as the note sees clicks before a redraw. */
    const all = () => play.mock.calls.reduce((s, [, change]) => change(s), readPlay(fm).state);
    return {
      view,
      el: view.contentEl,
      roll,
      openNote,
      levelUp,
      removeLevel,
      play,
      rest,
      changed,
      all,
      inventory,
      addItem,
      coins,
      confirm,
      noteChanged: () => noteChanged(),
    };
  };
  const tab = (el: HTMLElement, name: string) =>
    [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-tabs .dnd5e-pill')]
      .find((p) => p.textContent === name)
      ?.dispatchEvent(new MouseEvent('click'));

  it('shows the key numbers as tiles and the abilities in a column', async () => {
    const { el } = await open('Wren Ashdown');
    expect(texts(el, '.dnd5e-cs-name')).toEqual(['Wren Ashdown']);
    expect(texts(el, '.dnd5e-cs-sub')).toEqual(['Halfling · Bard 6 (College of Lore) · 2024']);
    expect(texts(el, '.dnd5e-cs-hp .dnd5e-tile-value')).toEqual(['31 / 39']);
    expect(texts(el, '.dnd5e-cs-tiles .dnd5e-tile-value')).toEqual([
      '14',
      '+6',
      '30 ft.',
      '+3',
      '14',
    ]);
    expect(texts(el, '.dnd5e-cs-tiles .dnd5e-tile-label')).toEqual([
      'AC',
      'Initiative',
      'Speed',
      'Proficiency',
      'Passive Perception',
    ]);
    const abilities = [...el.querySelectorAll('.dnd5e-cs-ability')].map((a) =>
      [...a.children].map((c) => c.textContent).join(' '),
    );
    expect(abilities).toEqual([
      'STR 8 −1',
      'DEX 16 +3',
      'CON 13 +1',
      'INT 10 +0',
      'WIS 13 +1',
      'CHA 17 +3',
    ]);
    expect(el.querySelectorAll('.dnd5e-cs-warning')).toHaveLength(0);
  });

  it('rolls the dagger from the Actions tab', async () => {
    const { el, roll } = await open('Wren Ashdown');
    tab(el, 'Actions');
    const dagger = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-attack')].find((a) =>
      a.textContent?.includes('Dagger'),
    );
    if (dagger === undefined) throw new Error('no dagger');
    const buttons = [...dagger.querySelectorAll<HTMLElement>('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['+6', '1d4+3']);
    buttons[0]?.dispatchEvent(new MouseEvent('click'));
    expect(roll).toHaveBeenCalledWith(
      expect.objectContaining({ formula: 'd20+6', label: 'Wren Ashdown: Dagger' }),
      'normal',
    );
    expect(texts(el, '.dnd5e-cs-resource .dnd5e-cs-resource-name')).toContain('Bardic Inspiration');
  });

  it('a sheet attack carries its doubled damage', async () => {
    const { el, roll } = await open('Corin Vale');
    tab(el, 'Actions');
    const longsword = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-attack')].find((a) =>
      a.textContent?.includes('Longsword'),
    );
    const [toHit, damage] = [...(longsword?.querySelectorAll<HTMLElement>('button') ?? [])];
    toHit?.dispatchEvent(new MouseEvent('click'));
    const check = roll.mock.lastCall?.[0] as Check | undefined;
    expect(check?.d20).toBe(true);
    expect(check?.critical?.formula).toBe(criticalFormula(damage?.textContent ?? ''));
    expect(check?.critical?.subject).toMatch(/^Corin Vale rolls Longsword.* damage \(critical\)$/);
  });

  it('shows the sheet in German', async () => {
    const { el } = await open('Wren Ashdown', 'de');
    expect(texts(el, '.dnd5e-cs-sub')[0]).toContain('Halbling · Barde 6 (Schule des Wissens)');
    tab(el, 'Aktionen');
    expect(texts(el, '.dnd5e-cs-attack-name')).toContain('Dolch');
    expect(texts(el, '.dnd5e-cs-attack-type')).toEqual(['Stich']);
    expect(texts(el, '.dnd5e-cs-resource-name')).toContain('Bardische Inspiration');
    tab(el, 'Merkmale');
    expect(texts(el, '.dnd5e-cs-feature summary')).toContain('Bardische Inspiration');
    expect(texts(el, '.dnd5e-cs-feature-text').join(' ')).toContain('Du bist bei Rettungswürfen');
    tab(el, 'Stufen');
    expect(
      [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-level')].map((r) => r.textContent).join('|'),
    ).toContain('Schule des Wissens');
    const english = await open('Wren Ashdown', 'en');
    expect(texts(english.el, '.dnd5e-cs-sub')[0]).toContain('Bard 6 (College of Lore)');
  });

  it('marks expertise in the Skills tab and lists every level', async () => {
    const { el } = await open('Wren Ashdown');
    tab(el, 'Skills');
    const persuasion = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-skill')].find((s) =>
      s.textContent?.includes('Persuasion'),
    );
    expect(persuasion?.classList.contains('is-expertise')).toBe(true);
    expect(persuasion?.querySelector('button')?.textContent).toBe('+9');
    expect(el.querySelectorAll('.dnd5e-cs-skill')).toHaveLength(18);
    tab(el, 'Levels');
    const rows = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-level')];
    expect(rows).toHaveLength(6);
    expect(rows[2]?.textContent).toContain('College of Lore');
  });

  it('shows a spellcaster its slots, and opens the note from Notes', async () => {
    const { el, openNote } = await open('Wren Ashdown');
    tab(el, 'Spells');
    expect(texts(el, '.dnd5e-cs-spells .dnd5e-tile-value')).toEqual(['14', '+6']);
    expect(
      [...el.querySelectorAll('.dnd5e-cs-slots')].map(
        (s) => s.querySelectorAll('.dnd5e-cs-slot').length,
      ),
    ).toEqual([4, 3, 3]);
    const heads = texts(el, '.dnd5e-section-head');
    expect(heads).toContain('Cantrips');
    expect(heads).toContain('Level 3');
    const names = texts(el, '.dnd5e-cs-spell');
    expect(names.slice(0, 3)).toEqual(['Vicious Mockery', 'Minor Illusion', 'Mage Hand']);
    expect(names).toContain('Hypnotic Pattern');
    tab(el, 'Notes');
    el.querySelector<HTMLElement>('.dnd5e-cs-open-note')?.dispatchEvent(new MouseEvent('click'));
    expect(openNote).toHaveBeenCalledWith('Silverstadt/Party/Wren Ashdown.md');
  });

  it('shows a hand-written note with its own values', async () => {
    const { el } = await open('Orrin Quill');
    expect(texts(el, '.dnd5e-cs-tiles .dnd5e-tile-value').slice(0, 1)).toEqual(['14']);
    expect(texts(el, '.dnd5e-cs-hp .dnd5e-tile-value')).toEqual(['30 / 39']);
    expect(texts(el, '.dnd5e-cs-hand-written')).toEqual([
      'Built with the character builder in a later version.',
    ]);
    expect(texts(el, '.dnd5e-cs-save button')).toEqual(['+6', '+7']);
    expect(texts(el, '.dnd5e-cs-skill button')).toEqual(['+7', '+7', '+4', '+5']);
  });

  it('shows a chosen option by its name on the Levels tab', async () => {
    const fm = structuredClone(front('Wren Ashdown'));
    const levels = fm.levels as { choices?: Record<string, unknown> }[];
    levels[0]!.choices = { 'cleric-divine-order/divine-order': 'cleric-divine-order-protector' };
    const { el } = await open('Wren Ashdown', 'de', fm);
    tab(el, 'Stufen');
    const first = el.querySelector<HTMLElement>('.dnd5e-cs-level .dnd5e-cs-level-choices');
    expect(first?.textContent).toBe('Beschützer');
  });

  it('names tools by the rules on the Levels tab', async () => {
    const { el } = await open('Wren Ashdown', 'de');
    tab(el, 'Stufen');
    const first = el.querySelector<HTMLElement>('.dnd5e-cs-level .dnd5e-cs-level-choices');
    expect(first?.textContent).toContain('Laute');
    expect(first?.textContent).toContain('Gehässiger Spott');
    expect(first?.textContent).not.toContain('lute');
  });

  it('warns about an unknown feat, and speaks German', async () => {
    const fm = structuredClone(front('Wren Ashdown'));
    const levels = fm.levels as { choices?: Record<string, unknown> }[];
    levels[3]!.choices = { ...levels[3]!.choices, 'bard-asi-4/feat': 'no-such-feat' };
    const { el } = await open('Wren Ashdown', 'de', fm);
    expect(texts(el, '.dnd5e-cs-warning')).toHaveLength(1);
    expect(texts(el, '.dnd5e-cs-tiles .dnd5e-tile-label')).toEqual([
      'RK',
      'Initiative',
      'Bewegung',
      'Übung',
      'Passive Wahrnehmung',
    ]);
  });
  it('levels up, chooses a level again and removes the last one from the Levels tab', async () => {
    const { el, levelUp, removeLevel } = await open('Wren Ashdown');
    tab(el, 'Levels');
    const path = `${PARTY_DIR}/Wren Ashdown.md`;
    const up = el.querySelector<HTMLButtonElement>('.dnd5e-cs-level-up');
    expect(up?.textContent).toBe('Level up');
    up?.dispatchEvent(new MouseEvent('click'));
    expect(levelUp).toHaveBeenCalledWith(path, 7);
    const rows = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-level')];
    expect(rows.map((r) => r.querySelectorAll('.dnd5e-cs-choose-again').length)).toEqual([
      1, 1, 1, 1, 1, 1,
    ]);
    rows[2]?.querySelector('.dnd5e-cs-choose-again')?.dispatchEvent(new MouseEvent('click'));
    expect(levelUp).toHaveBeenLastCalledWith(path, 3);
    expect(el.querySelectorAll('.dnd5e-cs-remove-level')).toHaveLength(1);
    const remove = rows[5]?.querySelector('.dnd5e-cs-remove-level');
    expect(remove?.textContent).toBe('Remove');
    remove?.dispatchEvent(new MouseEvent('click'));
    expect(removeLevel).toHaveBeenCalledWith(path, 6);
  });

  it('offers no level-up for a 2014 note', async () => {
    const fm = structuredClone(front('Wren Ashdown'));
    fm.rules = '2014';
    const { el } = await open('Wren Ashdown', 'en', fm);
    tab(el, 'Levels');
    expect(el.querySelectorAll('.dnd5e-cs-level')).toHaveLength(6);
    expect(
      el.querySelectorAll('.dnd5e-cs-level-up, .dnd5e-cs-choose-again, .dnd5e-cs-remove-level'),
    ).toHaveLength(0);
  });

  it('groups the spells by class and lists a spellbook apart', async () => {
    const fm = structuredClone(front('Wren Ashdown'));
    (fm.abilities as Record<string, number>).int = 14;
    const levels = fm.levels as unknown[];
    fm.levels = [
      levels[0],
      {
        class: 'wizard',
        hp: 'average',
        choices: {
          'wizard-spellcasting/cantrips': ['fire-bolt', 'light', 'prestidigitation'],
          'wizard-spellcasting/spellbook': [
            'magic-missile',
            'shield',
            'mage-armor',
            'detect-magic',
            'find-familiar',
            'identify',
          ],
          'wizard-spellcasting/spells': ['magic-missile', 'shield', 'mage-armor', 'detect-magic'],
        },
      },
    ];
    const { el } = await open('Wren Ashdown', 'en', fm);
    tab(el, 'Spells');
    const groups = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-spell-group')];
    expect(groups).toHaveLength(2);
    expect(texts(el, '.dnd5e-cs-spell-class')).toEqual(['Bard', 'Wizard']);
    expect(texts(groups[0]!, '.dnd5e-cs-spell')).toContain('Vicious Mockery');
    expect(texts(groups[0]!, '.dnd5e-cs-spell')).not.toContain('Fire Bolt');
    expect(texts(groups[1]!, '.dnd5e-cs-spell')).toContain('Fire Bolt');
    const book = groups[1]!.querySelector('.dnd5e-cs-spellbook');
    expect(book?.querySelector('.dnd5e-section-head')?.textContent).toBe('Spellbook');
    expect(texts(book!, '.dnd5e-cs-spell')).toContain('Identify');
    expect(texts(groups[0]!, '.dnd5e-cs-spellbook')).toEqual([]);
  });

  describe('play state', () => {
    const wren = (edit: (fm: Record<string, unknown>) => void) => {
      const fm = structuredClone(front('Wren Ashdown'));
      edit(fm);
      return fm;
    };
    const click = (target: Element | null | undefined) => {
      if (!target) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };

    it('changes hit points in the dialog', async () => {
      const spy = vi.spyOn(HitPointsModal.prototype, 'open').mockImplementation(() => undefined);
      const { el, play, changed } = await open('Wren Ashdown');
      expect(texts(el, '.dnd5e-cs-hp .dnd5e-tile-value')).toEqual(['31 / 39']);
      click(el.querySelector('.dnd5e-cs-hp .dnd5e-tile'));
      expect(spy).toHaveBeenCalledTimes(1);
      const dialog = spy.mock.contexts[0] as HitPointsModal;
      spy.mockRestore();
      dialog.onOpen();
      const input = dialog.contentEl.querySelector<HTMLInputElement>('input')!;
      input.value = '5';
      expect(texts(dialog.contentEl, 'button')).toEqual(['Damage', 'Heal', 'Temporary']);
      click(dialog.contentEl.querySelector('.dnd5e-hp-damage'));
      expect(play).toHaveBeenCalledTimes(1);
      expect(changed().hp).toBe(30); // the 4 temporary hit points take 4 of the 5
      expect(changed().temp).toBe(0);
    });

    it('takes damage on Enter, heals and gives temporary hit points', () => {
      const calls: [string, number][] = [];
      const dialog = new HitPointsModal(app, {
        t,
        title: 'Wren Ashdown',
        submit: (kind, amount) => calls.push([kind, amount]),
      });
      dialog.onOpen();
      const input = dialog.contentEl.querySelector<HTMLInputElement>('input')!;
      input.value = '7';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      click(dialog.contentEl.querySelector('.dnd5e-hp-heal'));
      click(dialog.contentEl.querySelector('.dnd5e-hp-temp'));
      input.value = 'x';
      click(dialog.contentEl.querySelector('.dnd5e-hp-damage'));
      expect(calls).toEqual([
        ['damage', 7],
        ['heal', 7],
        ['temp', 7],
      ]);
    });

    it('the HP dialog offers Critical hit only while down', async () => {
      const calls: [string, number][] = [];
      const dialog = new HitPointsModal(app, {
        t,
        title: 'Wren Ashdown',
        down: true,
        submit: (kind, amount) => calls.push([kind, amount]),
      });
      dialog.onOpen();
      expect(texts(dialog.contentEl, 'button')).toEqual([
        'Damage',
        'Critical hit',
        'Heal',
        'Temporary',
      ]);
      dialog.contentEl.querySelector<HTMLInputElement>('input')!.value = '4';
      click(dialog.contentEl.querySelector('.dnd5e-hp-critical'));
      expect(calls).toEqual([['critical', 4]]);

      const spy = vi.spyOn(HitPointsModal.prototype, 'open').mockImplementation(() => undefined);
      const standing = await open('Wren Ashdown');
      click(standing.el.querySelector('.dnd5e-cs-hp .dnd5e-tile'));
      const up = spy.mock.contexts[0] as HitPointsModal;
      up.onOpen();
      expect(texts(up.contentEl, 'button')).toEqual(['Damage', 'Heal', 'Temporary']);

      const fm = wren((f) => (f.hp_current = 0));
      const down = await open('Wren Ashdown', 'en', fm);
      click(down.el.querySelector('.dnd5e-cs-hp .dnd5e-tile'));
      const sheet = spy.mock.contexts[1] as HitPointsModal;
      spy.mockRestore();
      sheet.onOpen();
      sheet.contentEl.querySelector<HTMLInputElement>('input')!.value = '4';
      click(sheet.contentEl.querySelector('.dnd5e-hp-critical'));
      expect(down.changed().deathSaves).toEqual({ success: 0, failure: 2 });
      applyPlay(fm, down.changed());
      expect(fm.death_saves).toEqual({ failure: 2 });
    });

    it('spends and restores spell slots with the dots', async () => {
      const fm = wren((f) => (f.spent = { slots: { 1: 2 } }));
      const { el, changed } = await open('Wren Ashdown', 'en', fm);
      tab(el, 'Spells');
      const dots = [...el.querySelectorAll('.dnd5e-cs-slots')][0]!.querySelectorAll(
        '.dnd5e-cs-slot',
      );
      expect([...dots].map((d) => d.classList.contains('is-spent'))).toEqual([
        true,
        true,
        false,
        false,
      ]);
      click(dots[1]);
      expect(changed().spent.slots[0]).toBe(1);
      click(dots[3]);
      expect(changed().spent.slots[0]).toBe(4);
    });

    it('shows resources as dots, many uses as left / uses, and the hit point dice', async () => {
      const fm = wren((f) => (f.spent = { 'bardic-inspiration': 1, hit_dice: { d8: 2 } }));
      const { el, changed } = await open('Wren Ashdown', 'en', fm);
      const bardic = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-resource')].find((r) =>
        r.textContent?.includes('Bardic Inspiration'),
      )!;
      const dots = [...bardic.querySelectorAll('.dnd5e-cs-dot')];
      expect(dots.map((d) => d.classList.contains('is-spent'))).toEqual([true, false, false]);
      click(dots[2]);
      expect(changed().spent.resources['bardic-inspiration']).toBe(3);
      expect(texts(el, '.dnd5e-cs-hit-dice-pools')).toEqual(['4 / 6 d8']);

      const paladin = {
        type: 'character',
        rules: '2024',
        species: 'human',
        background: 'soldier',
        abilities: { str: 15, dex: 10, con: 14, int: 8, wis: 12, cha: 14 },
        levels: [1, 2, 3].map(() => ({ class: 'paladin', hp: 'average', choices: {} })),
        spent: { 'lay-on-hands': 4 },
      };
      const other = await open('Wren Ashdown', 'en', paladin);
      const lay = [...other.el.querySelectorAll<HTMLElement>('.dnd5e-cs-resource')].find((r) =>
        r.textContent?.includes('Lay On Hands'),
      )!;
      expect(texts(lay, '.dnd5e-cs-resource-left')).toEqual(['11 / 15']);
      expect(lay.querySelectorAll('.dnd5e-cs-dot')).toHaveLength(0);
      click(lay.querySelector('.dnd5e-cs-spend'));
      expect(other.changed().spent.resources['lay-on-hands']).toBe(5);
      click(lay.querySelector('.dnd5e-cs-regain'));
      expect(other.changed().spent.resources['lay-on-hands']).toBe(3);
    });

    it('shows death saves at 0 hit points, Dead at three failures', async () => {
      const down = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.hp_current = 0)),
      );
      const ticks = down.el.querySelectorAll('.dnd5e-cs-death .dnd5e-cs-tick');
      expect(ticks).toHaveLength(6);
      click(ticks[1]);
      expect(down.changed().deathSaves).toEqual({ success: 2, failure: 0 });
      click(ticks[3]);
      expect(down.changed().deathSaves).toEqual({ success: 0, failure: 1 });
      expect(texts(down.el, '.dnd5e-cs-status')).toEqual([]);
      expect(
        [...down.el.querySelectorAll<HTMLButtonElement>('.dnd5e-cs-rest')].map((b) => b.disabled),
      ).toEqual([true, true]);

      const dead = await open(
        'Wren Ashdown',
        'en',
        wren((f) => {
          f.hp_current = 0;
          f.death_saves = { failure: 3 };
        }),
      );
      expect(texts(dead.el, '.dnd5e-cs-status')).toEqual(['Dead']);
      expect(
        [...dead.el.querySelectorAll<HTMLButtonElement>('.dnd5e-cs-rest')].map((b) => b.disabled),
      ).toEqual([true, true]);

      const stable = await open(
        'Wren Ashdown',
        'en',
        wren((f) => {
          f.hp_current = 0;
          f.death_saves = { success: 3 };
        }),
      );
      expect(texts(stable.el, '.dnd5e-cs-status')).toEqual(['Stable']);
    });

    it('rests from the strip', async () => {
      const { el, rest } = await open('Wren Ashdown');
      const buttons = [...el.querySelectorAll<HTMLButtonElement>('.dnd5e-cs-rest')];
      expect(buttons.map((b) => [b.textContent, b.disabled])).toEqual([
        ['Short rest', false],
        ['Long rest', false],
      ]);
      click(buttons[1]);
      expect(rest).toHaveBeenCalledWith('Silverstadt/Party/Wren Ashdown.md', 'long');
    });

    it('takes exhaustion off speed and d20 rolls', async () => {
      const { el, roll, changed } = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.exhaustion = 2)),
      );
      expect(texts(el, '.dnd5e-cs-tiles .dnd5e-tile-value')[2]).toBe('20 ft.');
      const dex = el.querySelectorAll<HTMLElement>('.dnd5e-cs-ability-mod')[1];
      // The box keeps the ability modifier; only the roll is lowered.
      expect(dex?.textContent).toBe('+3');
      expect(dex?.classList.contains('is-lowered')).toBe(true);
      click(dex);
      expect(roll).toHaveBeenLastCalledWith(
        expect.objectContaining({ formula: 'd20-1' }),
        'normal',
      );
      expect(texts(el, '.dnd5e-cs-exhaustion-level')).toEqual(['2']);
      click(el.querySelector('.dnd5e-cs-exhaustion-more'));
      expect(changed().exhaustion).toBe(3);
      click(el.querySelector('.dnd5e-cs-exhaustion-less'));
      expect(changed().exhaustion).toBe(1);
    });

    it('lowers the spell attack roll by exhaustion', async () => {
      const { el } = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.exhaustion = 2)),
      );
      expect(texts(el, '.dnd5e-cs-casting')[0]).toContain('spell attack +2');
      tab(el, 'Spells');
      expect(texts(el, '.dnd5e-cs-spells .dnd5e-tile-value')).toEqual(['14', '+2']);
    });

    it('counts quick clicks before the sheet redraws', async () => {
      const more = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.exhaustion = 2)),
      );
      click(more.el.querySelector('.dnd5e-cs-exhaustion-more'));
      click(more.el.querySelector('.dnd5e-cs-exhaustion-more'));
      expect(more.all().exhaustion).toBe(4);

      const dot = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.spent = { slots: { 1: 2 } })),
      );
      tab(dot.el, 'Spells');
      const first = dot.el
        .querySelectorAll('.dnd5e-cs-slots')[0]!
        .querySelectorAll('.dnd5e-cs-slot');
      click(first[2]);
      click(first[2]);
      expect(dot.all().spent.slots[0]).toBe(2);

      const paladin = {
        type: 'character',
        rules: '2024',
        species: 'human',
        background: 'soldier',
        abilities: { str: 15, dex: 10, con: 14, int: 8, wis: 12, cha: 14 },
        levels: [1, 2, 3].map(() => ({ class: 'paladin', hp: 'average', choices: {} })),
        spent: { 'lay-on-hands': 4 },
      };
      const lay = await open('Wren Ashdown', 'en', paladin);
      const spend = lay.el.querySelector('.dnd5e-cs-spend');
      click(spend);
      click(spend);
      expect(lay.all().spent.resources['lay-on-hands']).toBe(6);

      const down = await open(
        'Wren Ashdown',
        'en',
        wren((f) => {
          f.hp_current = 0;
          f.death_saves = { success: 1, failure: 2 };
        }),
      );
      const ticks = down.el.querySelectorAll('.dnd5e-cs-death .dnd5e-cs-tick');
      click(ticks[1]);
      click(ticks[2]);
      // The third success makes the character stable and clears the failures.
      expect(down.all().deathSaves).toEqual({ success: 3, failure: 0 });
    });

    it('adds and removes conditions and toggles Heroic Inspiration', async () => {
      const { el, changed } = await open(
        'Wren Ashdown',
        'en',
        wren((f) => (f.conditions = ['poisoned'])),
      );
      expect(texts(el, '.dnd5e-cs-condition-name')).toEqual(['Poisoned']);
      click(el.querySelector('.dnd5e-cs-condition-remove'));
      expect(changed().conditions).toEqual([]);
      const select = el.querySelector<HTMLSelectElement>('.dnd5e-cs-condition-add')!;
      expect([...select.options].map((o) => o.value)).not.toContain('poisoned');
      select.value = 'prone';
      select.dispatchEvent(new Event('change'));
      expect(changed().conditions).toEqual(['poisoned', 'prone']);
      const inspiration = el.querySelector<HTMLButtonElement>('.dnd5e-cs-inspiration')!;
      expect(inspiration.getAttribute('aria-pressed')).toBe('false');
      click(inspiration);
      expect(changed().inspiration).toBe(true);
    });

    it('names keys it cannot read', async () => {
      const { el } = await open(
        'Wren Ashdown',
        'en',
        wren((f) => {
          f.hp_current = 'lots';
          f.spent = 'some';
        }),
      );
      expect(texts(el, '.dnd5e-cs-warning')).toEqual(['Could not read: hp_current, spent']);
    });

    it('gives a hand-written note the strip without rests', async () => {
      const { el, changed } = await open('Orrin Quill');
      expect(el.querySelector('.dnd5e-cs-play')).not.toBeNull();
      expect(el.querySelectorAll('.dnd5e-cs-rest')).toHaveLength(0);
      expect(el.querySelector('.dnd5e-cs-inspiration')).not.toBeNull();
      click(el.querySelector('.dnd5e-cs-exhaustion-more'));
      expect(changed().exhaustion).toBe(1);
      const down = await open('Orrin Quill', 'en', { ...front('Orrin Quill'), hp_current: 0 });
      expect(down.el.querySelectorAll('.dnd5e-cs-death .dnd5e-cs-tick')).toHaveLength(6);
    });

    it('speaks German', async () => {
      const { el } = await open('Wren Ashdown', 'de');
      const strip = el.querySelector('.dnd5e-cs-play')?.textContent ?? '';
      expect(texts(el, '.dnd5e-cs-rest')).toEqual(['Kurze Rast', 'Lange Rast']);
      expect(strip).toContain('Erschöpfung');
      expect(strip).toContain('Heldische Inspiration');
      expect(texts(el, '.dnd5e-cs-hit-dice')[0]).toContain('Trefferpunktewürfel');
      const down = await open('Wren Ashdown', 'de', { ...front('Wren Ashdown'), hp_current: 0 });
      expect(texts(down.el, '.dnd5e-cs-death-label')).toEqual(['Erfolge', 'Misserfolge']);
    });
  });

  describe('rests', () => {
    type Save = RestDeps['save'];
    /** The play keys of a note, taken out so each test starts from a rested character. */
    const PLAY_KEYS = [
      'hp_current',
      'hp_temp',
      'spent',
      'conditions',
      'death_saves',
      'exhaustion',
      'heroic_inspiration',
      'rest_choices',
    ];
    const rested = (name: string): Record<string, unknown> => {
      const fm = structuredClone(front(name));
      for (const key of PLAY_KEYS) delete fm[key];
      return fm;
    };
    const click = (target: Element | null | undefined) => {
      if (!target) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };
    const dialog = (
      name: string,
      kind: 'short' | 'long',
      options: {
        edit?: (fm: Record<string, unknown>) => void;
        save?: Save;
        lang?: 'en' | 'de';
        roll?: number;
      } = {},
    ) => {
      const fm = rested(name);
      options.edit?.(fm);
      const character = readCharacter(fm);
      if (character === null) throw new Error(`${name} is not built`);
      const lang = options.lang ?? 'en';
      const rollDie = vi.fn(() => options.roll ?? 6);
      const save = vi.fn<Save>(options.save ?? (() => Promise.resolve()));
      const modal = new RestModal(app, {
        t: createT(lang),
        lang,
        rules,
        spells: characterSpells(),
        spell: held,
        name,
        sheet: derive(character, rules),
        state: readPlay(fm).state,
        character,
        kind,
        rollDie,
        save,
      });
      root.appendChild(modal.modalEl);
      modal.onOpen();
      const el = modal.contentEl;
      const finish = () => el.querySelector<HTMLButtonElement>('.dnd5e-rest-finish')!;
      const slot = (key: string) =>
        el.querySelector<HTMLElement>(`.dnd5e-cb-slot[data-key="${key}"]`);
      /** The note after what `save` was given, written the way the sheet writes it. */
      const written = () => {
        const call = save.mock.lastCall;
        if (call === undefined) throw new Error('nothing saved');
        const note = structuredClone(fm);
        expect(writeRest(note, rules, call[0], call[1])).toBe('ok');
        return note;
      };
      return { el, fm, rollDie, save, finish, slot, written };
    };
    const SPELLS = 'wizard-spellcasting/spells';
    const sleepForDetectMagic = (slot: (key: string) => HTMLElement | null) => {
      click(slot(SPELLS)?.querySelector('.dnd5e-pill[data-id="sleep"]'));
      click(slot(SPELLS)?.querySelector('.dnd5e-pill[data-id="detect-magic"]'));
    };

    it('rolls Hit Point Dice on a short rest', async () => {
      const { el, rollDie, save, finish, written } = dialog('Corin Vale', 'short', {
        edit: (f) => (f.hp_current = 10),
      });
      expect(texts(el, '.dnd5e-rest-pool-name')).toEqual(['d10 · 2 left', 'd6 · 1 left']);
      click(el.querySelector('.dnd5e-rest-pool .dnd5e-rest-roll'));
      expect(rollDie).toHaveBeenCalledWith(10);
      expect(texts(el, '.dnd5e-rest-line')).toEqual(['d10: 6 + 2 = 8']);
      expect(texts(el, '.dnd5e-rest-pool-name')).toEqual(['d10 · 1 left', 'd6 · 1 left']);
      expect(texts(el, '.dnd5e-rest-total')).toEqual(['Healed: 8 hit points (10 → 18)']);
      expect(texts(el, '.dnd5e-rest-finish')).toEqual(['Finish short rest']);
      click(finish());
      await Promise.resolve();
      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.lastCall?.[1]).toEqual({});
      const note = written();
      expect(note.spent).toEqual({ hit_dice: { d10: 1 } });
      expect(note.hp_current).toBe(18);
    });

    it('takes a rolled Hit Point Die back', async () => {
      const { el, rollDie, finish, written } = dialog('Corin Vale', 'short', {
        edit: (f) => (f.hp_current = 10),
      });
      rollDie.mockReturnValueOnce(6).mockReturnValueOnce(3);
      const roll = () => click(el.querySelector('.dnd5e-rest-pool .dnd5e-rest-roll'));
      roll();
      roll();
      expect(texts(el, '.dnd5e-rest-line')).toEqual(['d10: 6 + 2 = 8', 'd10: 3 + 2 = 5']);
      expect(texts(el, '.dnd5e-rest-pool-name')).toEqual(['d10 · 0 left', 'd6 · 1 left']);
      const back = el.querySelector('.dnd5e-rest-line .dnd5e-rest-takeback');
      expect(back?.getAttribute('aria-label')).toBe('Take back d10');
      click(back);
      expect(texts(el, '.dnd5e-rest-line')).toEqual(['d10: 3 + 2 = 5']);
      expect(texts(el, '.dnd5e-rest-pool-name')).toEqual(['d10 · 1 left', 'd6 · 1 left']);
      expect(texts(el, '.dnd5e-rest-total')).toEqual(['Healed: 5 hit points (10 → 15)']);
      click(finish());
      await Promise.resolve();
      const note = written();
      expect(note.spent).toEqual({ hit_dice: { d10: 1 } });
      expect(note.hp_current).toBe(15);
    });

    it('says when a die heals its minimum of 1', () => {
      const { el } = dialog('Corin Vale', 'short', {
        roll: 1,
        edit: (f) => {
          f.hp_current = 10;
          f.abilities = { ...(f.abilities as object), con: 6 };
        },
      });
      click(el.querySelector('.dnd5e-rest-roll'));
      expect(texts(el, '.dnd5e-rest-line')).toEqual(['d10: 1 − 2 → 1 (minimum)']);
      expect(texts(el, '.dnd5e-rest-total')).toEqual(['Healed: 1 hit points (10 → 11)']);
    });

    it('disables Roll for a pool with nothing left', () => {
      const { el } = dialog('Corin Vale', 'short', {
        edit: (f) => (f.spent = { hit_dice: { d6: 1 } }),
      });
      const rolls = [...el.querySelectorAll<HTMLButtonElement>('.dnd5e-rest-roll')];
      expect(rolls.map((b) => b.disabled)).toEqual([false, true]);
    });

    it('changes prepared spells on a long rest', async () => {
      const { el, save, finish, slot, written } = dialog('Corin Vale', 'long', {
        edit: (f) => (f.hp_current = 10),
      });
      expect(texts(el, '.dnd5e-rest-change .dnd5e-cb-section-head')).toEqual([
        'Change prepared spells',
        'Weapon mastery',
      ]);
      expect(slot(SPELLS)?.dataset.chosen).toBe('4');
      expect(
        slot('wizard-spellcasting/cantrips')?.querySelector('.dnd5e-lu-replace'),
      ).not.toBeNull();
      expect(slot('fighter-weapon-mastery/mastery')).not.toBeNull();
      expect(finish().disabled).toBe(false);
      click(slot(SPELLS)?.querySelector('.dnd5e-pill[data-id="sleep"]'));
      expect(finish().disabled).toBe(true);
      expect(texts(el, '.dnd5e-cb-problems li')).toEqual(['Choose 1 more: Spellcasting · Spells']);
      click(slot(SPELLS)?.querySelector('.dnd5e-pill[data-id="detect-magic"]'));
      expect(finish().disabled).toBe(false);
      // A half-chosen cantrip swap holds Finish back until it is taken back.
      const cantrip = () =>
        slot('wizard-spellcasting/cantrips')?.querySelector(
          '.dnd5e-lu-replace-old .dnd5e-pill[data-id="light"]',
        );
      click(cantrip());
      expect(finish().disabled).toBe(true);
      click(cantrip());
      expect(finish().disabled).toBe(false);
      click(finish());
      await Promise.resolve();
      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.lastCall?.[1]).toEqual({
        [SPELLS]: ['magic-missile', 'shield', 'mage-armor', 'detect-magic'],
      });
      const note = written();
      expect(note.hp_current).toBe(26);
      expect(note.heroic_inspiration).toBe(true);
      expect(note.rest_choices).toEqual({
        [SPELLS]: { level: 3, values: ['magic-missile', 'shield', 'mage-armor', 'detect-magic'] },
      });
    });

    it('lists what a long rest brings back', () => {
      const { el } = dialog('Corin Vale', 'long', {
        edit: (f) => {
          f.hp_current = 10;
          f.exhaustion = 2;
          f.spent = { hit_dice: { d10: 1 }, slots: { 1: 2 } };
        },
      });
      const rows = [...el.querySelectorAll('.dnd5e-rest-return')].map((r) => [
        r.querySelector('.dnd5e-lu-change-name')?.textContent,
        r.querySelector('.dnd5e-lu-change-value')?.textContent,
      ]);
      expect(rows).toEqual([
        ['Hit points', '10 → 26'],
        ['Hit Point Dice', '2 → 3'],
        ['Spell slots', '0 → 2'],
        ['Exhaustion', '2 → 1'],
        ['Heroic Inspiration', 'gained'],
      ]);
    });

    it('gives Wren no changes and saves once on a double click', async () => {
      let done: () => void = () => undefined;
      const { el, save, finish } = dialog('Wren Ashdown', 'long', {
        save: () => new Promise<void>((resolve) => (done = resolve)),
      });
      expect(el.querySelector('.dnd5e-rest-change')).toBeNull();
      expect(texts(el, '.dnd5e-rest-finish')).toEqual(['Finish long rest']);
      click(finish());
      click(finish());
      expect(save).toHaveBeenCalledTimes(1);
      done();
      await Promise.resolve();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('takes no click while the rest is written', () => {
      const short = dialog('Corin Vale', 'short', {
        save: () => new Promise<void>(() => undefined),
      });
      click(short.finish());
      const rolls = [...short.el.querySelectorAll<HTMLButtonElement>('.dnd5e-rest-roll')];
      expect(rolls.map((b) => b.disabled)).toEqual([true, true]);
      const long = dialog('Corin Vale', 'long', { save: () => new Promise<void>(() => undefined) });
      click(long.finish());
      const controls = [...long.el.querySelectorAll<HTMLButtonElement>('button, input')];
      expect(controls.length).toBeGreaterThan(10);
      expect(controls.every((c) => c.disabled)).toBe(true);
    });

    it('speaks German', () => {
      const { el } = dialog('Corin Vale', 'short', { lang: 'de' });
      expect(texts(el, '.dnd5e-rest-pool-name')).toEqual(['W10 · 2 übrig', 'W6 · 1 übrig']);
      expect(texts(el, '.dnd5e-rest-finish')).toEqual(['Kurze Rast beenden']);
      expect(el.textContent).toContain('Trefferpunktewürfel');
      expect(el.textContent).not.toContain('Trefferwürfel');
    });

    describe('from the sheet', () => {
      const PATH = `${PARTY_DIR}/Corin Vale.md`;
      /** `restDialog` over one note, with the RestModal it opens (or none). */
      const opener = (fm: Record<string, unknown>) => {
        const fake = {
          vault: {
            getFileByPath: (p: string) => (p === PATH ? { path: p, basename: 'Corin Vale' } : null),
          },
          metadataCache: { getFileCache: () => ({ frontmatter: fm }) },
          fileManager: {
            processFrontMatter: (_file: unknown, fn: (f: Record<string, unknown>) => void) => {
              fn(fm);
              return Promise.resolve();
            },
          },
        };
        const ctx = { t, lang: () => 'en', plugin: { app: fake } } as unknown as Context;
        const spy = vi.spyOn(RestModal.prototype, 'open');
        const rest = restDialog(ctx, () => rules, held);
        return (kind: 'short' | 'long') => {
          spy.mockClear();
          rest(PATH, kind);
          const modal = spy.mock.contexts[0] as RestModal | undefined;
          if (modal === undefined) return null;
          modal.onOpen();
          return modal.contentEl;
        };
      };
      const settle = async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
      };

      it('opens no rest at 0 hit points, the buttons disabled on the sheet', async () => {
        const fm: Record<string, unknown> = { ...rested('Corin Vale'), hp_current: 0 };
        const { el, rest } = await open('Corin Vale', 'en', fm);
        const buttons = [...el.querySelectorAll<HTMLButtonElement>('.dnd5e-cs-rest')];
        expect(buttons.map((b) => b.disabled)).toEqual([true, true]);
        for (const b of buttons) click(b);
        expect(rest).not.toHaveBeenCalled();
        expect(opener(fm)('short')).toBeNull();
        expect(opener(fm)('long')).toBeNull();
      });

      it('opens the rest and writes it into the note', async () => {
        const fm: Record<string, unknown> = { ...rested('Corin Vale'), hp_current: 10 };
        const el = opener(fm)('long');
        if (el === null) throw new Error('no dialog');
        expect(texts(el, '.dnd5e-rest-finish')).toEqual(['Finish long rest']);
        sleepForDetectMagic((key) =>
          el.querySelector<HTMLElement>(`.dnd5e-cb-slot[data-key="${key}"]`),
        );
        notices.length = 0;
        click(el.querySelector('.dnd5e-rest-finish'));
        await settle();
        expect(fm.hp_current).toBe(26);
        expect(fm.rest_choices).toEqual({
          [SPELLS]: { level: 3, values: ['magic-missile', 'shield', 'mage-armor', 'detect-magic'] },
        });
        expect(notices).toEqual([]);
      });

      it('writes nothing and says so when the rest is refused at write time (M3)', async () => {
        const fm: Record<string, unknown> = { ...rested('Corin Vale'), hp_current: 10 };
        const el = opener(fm)('long');
        if (el === null) throw new Error('no dialog');
        sleepForDetectMagic((key) =>
          el.querySelector<HTMLElement>(`.dnd5e-cb-slot[data-key="${key}"]`),
        );
        // The Battle tab took Corin to 0 while the dialog was open.
        fm.hp_current = 0;
        const before = structuredClone(fm);
        notices.length = 0;
        click(el.querySelector('.dnd5e-rest-finish'));
        await settle();
        expect(fm).toEqual(before);
        expect(notices).toEqual(['Corin Vale cannot rest: at 0 hit points or dead.']);
      });

      it('warns only when rest_choices cannot be read', async () => {
        const fm: Record<string, unknown> = {
          ...rested('Corin Vale'),
          hp_current: 10,
          rest_choices: { [SPELLS]: 'x' },
        };
        const el = opener(fm)('long');
        if (el === null) throw new Error('no dialog');
        sleepForDetectMagic((key) =>
          el.querySelector<HTMLElement>(`.dnd5e-cb-slot[data-key="${key}"]`),
        );
        notices.length = 0;
        click(el.querySelector('.dnd5e-rest-finish'));
        await settle();
        expect(fm.hp_current).toBe(26);
        expect(fm.rest_choices).toEqual({ [SPELLS]: 'x' });
        expect(notices).toEqual([
          'The rest was saved, the changed choices were not: rest_choices in the note cannot be read.',
        ]);
      });
    });
  });

  describe('inventory', () => {
    /** Corin with more entries (and keys) in his note. */
    const corin = (
      inventory: unknown[],
      more: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
      ...structuredClone(front('Corin Vale')),
      inventory: [
        { item: 'chain-mail', equipped: true },
        { item: 'longsword', equipped: true },
        ...inventory,
      ],
      ...more,
    });
    const row = (el: HTMLElement, name: string) => {
      const found = [...el.querySelectorAll<HTMLElement>('.dnd5e-inv-item')].find(
        (r) => r.querySelector('.dnd5e-inv-name')?.textContent?.startsWith(name) === true,
      );
      if (found === undefined) throw new Error(`no row ${name}`);
      return found;
    };
    const stat = (el: HTMLElement, label: string) =>
      [...el.querySelectorAll<HTMLElement>('.dnd5e-inv-stats .dnd5e-tile')]
        .find((tl) => tl.querySelector('.dnd5e-tile-label')?.textContent === label)
        ?.querySelector('.dnd5e-tile-value')?.textContent;
    type Inventory = { mock: { calls: [string, (b: Belongings) => Belongings][] } };
    /** Every inventory change so far applied in turn to the note's belongings. */
    const applied = (fm: Record<string, unknown>, inventory: Inventory) =>
      inventory.mock.calls.reduce((b, [, change]) => change(b), readInventory(fm).state);
    const RING = { item: 'ring-of-protection', equipped: true, attuned: true };
    const click = (target: Element | null | undefined) => {
      if (!target) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };

    it('shows an attuned ring on the sheet and ends the attunement', async () => {
      const fm = corin([RING]);
      const { el, inventory } = await open('Corin Vale', 'en', fm);
      const without = await open('Corin Vale', 'en', corin([]));
      const ac = (e: HTMLElement) => Number(texts(e, '.dnd5e-cs-tiles .dnd5e-tile-value')[0]);
      expect(ac(el)).toBe(ac(without.el) + 1);
      tab(el, 'Inventory');
      expect(stat(el, 'Attuned')).toBe('1 / 3');
      const ring = row(el, 'Ring of Protection');
      expect(texts(ring, '.dnd5e-inv-counted')).toEqual(['counted']);
      expect(texts(ring, '.dnd5e-inv-equip')).toEqual(['Equipped']);
      const attune = ring.querySelector<HTMLButtonElement>('.dnd5e-inv-attune')!;
      expect(attune.getAttribute('aria-pressed')).toBe('true');
      expect(attune.textContent).toBe('Attuned');
      click(attune);
      expect(inventory).toHaveBeenCalledTimes(1);
      expect(inventory.mock.calls[0]?.[0]).toBe(`${PARTY_DIR}/Corin Vale.md`);
      expect(applied(fm, inventory).items[2]).toEqual({
        item: 'ring-of-protection',
        equipped: true,
      });
    });

    it('steps a quantity relative to the note, so two clicks give two more', async () => {
      const fm = corin([{ item: 'dagger', quantity: 2 }]);
      const { el, inventory } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      const dagger = row(el, 'Dagger');
      expect(texts(dagger, '.dnd5e-inv-name')).toEqual(['Dagger × 2']);
      click(dagger.querySelector('.dnd5e-inv-more'));
      expect(inventory.mock.calls[0]![1](readInventory(fm).state).items[2]?.quantity).toBe(3);
      click(dagger.querySelector('.dnd5e-inv-more'));
      expect(applied(fm, inventory).items[2]?.quantity).toBe(4);
      const less = row(el, 'Longsword').querySelector<HTMLButtonElement>('.dnd5e-inv-less');
      expect(less?.disabled).toBe(true);
    });

    it('disables a fourth attunement; the change checks the limit again in the note', async () => {
      const three = [
        RING,
        { item: 'cloak-of-protection', equipped: true, attuned: true },
        { item: 'amulet-of-health', equipped: true, attuned: true },
      ];
      const bracers = { item: 'bracers-of-defense' };
      const full = await open('Corin Vale', 'en', corin([...three, bracers]));
      tab(full.el, 'Inventory');
      expect(stat(full.el, 'Attuned')).toBe('3 / 3');
      const fourth = row(full.el, 'Bracers of Defense').querySelector<HTMLButtonElement>(
        '.dnd5e-inv-attune',
      )!;
      expect(fourth.disabled).toBe(true);
      expect(fourth.textContent).toBe('Attune');
      expect(fourth.hasAttribute('aria-label')).toBe(false);
      expect(fourth.getAttribute('aria-description')).toBe(
        'Attuned to 3 items already: end an attunement first.',
      );
      // Two attuned when drawn, a third attuned elsewhere before the write: the change refuses.
      const fm = corin([...three.slice(0, 2), bracers]);
      const { el, inventory } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      click(row(el, 'Bracers of Defense').querySelector('.dnd5e-inv-attune'));
      const change = inventory.mock.calls[0]![1];
      const now = readInventory(corin([...three, bracers])).state;
      expect(change(now)).toBe(now);
      expect(change(readInventory(fm).state).items[4]?.attuned).toBe(true);
    });

    it('counts the attunement as the sheet does: an own item yes, a +1 weapon no', async () => {
      const fm = corin([
        RING,
        { item: 'weapon-plus-1', of: 'dagger', equipped: true, attuned: true },
        { name: 'Lucky coin', attuned: true },
        { name: 'Charm' },
      ]);
      const { el } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      expect(stat(el, 'Attuned')).toBe('2 / 3');
      expect(row(el, 'Dagger +1').querySelector('.dnd5e-inv-attune')).toBeNull();
      expect(row(el, 'Charm').querySelector<HTMLButtonElement>('.dnd5e-inv-attune')?.disabled).toBe(
        false,
      );
      const over = corin([
        RING,
        { item: 'cloak-of-protection', attuned: true },
        { item: 'amulet-of-health', attuned: true },
        { name: 'Lucky coin', attuned: true },
      ]);
      const hand = await open('Corin Vale', 'en', over);
      tab(hand.el, 'Inventory');
      expect(stat(hand.el, 'Attuned')).toBe('4 / 3');
      expect(texts(hand.el, '.dnd5e-inv-warning')).toContain(
        'More items attuned than allowed (3): only the first count.',
      );
    });

    it('asks before removing, and shows the coins held with their total', async () => {
      const fm = corin([{ item: 'dagger' }], { coins: { gp: 120, sp: 4 } });
      const { el, inventory, confirm } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      expect(texts(el, '.dnd5e-inv-coins .dnd5e-tile-label')).toEqual(['SP', 'GP']);
      expect(texts(el, '.dnd5e-inv-coins .dnd5e-tile-value')).toEqual(['4', '120']);
      expect(texts(el, '.dnd5e-inv-total')).toEqual(['≈ 120.4 GP']);
      confirm.mockResolvedValueOnce(false);
      click(row(el, 'Dagger').querySelector('.dnd5e-inv-remove'));
      await Promise.resolve();
      expect(confirm).toHaveBeenCalledWith(
        'Remove item',
        'Remove Dagger from the inventory?',
        'Remove',
      );
      expect(inventory).not.toHaveBeenCalled();
      click(row(el, 'Dagger').querySelector('.dnd5e-inv-remove'));
      await Promise.resolve();
      await Promise.resolve();
      expect(inventory).toHaveBeenCalledTimes(1);
      expect(applied(fm, inventory).items.map((e) => e.item)).toEqual(['chain-mail', 'longsword']);
    });

    it('opens the Coins and Add item dialogs', async () => {
      const { el, coins, addItem } = await open('Corin Vale', 'en', corin([]));
      tab(el, 'Inventory');
      click(el.querySelector('.dnd5e-inv-coins-button'));
      click(el.querySelector('.dnd5e-inv-add'));
      expect(coins).toHaveBeenCalledWith(`${PARTY_DIR}/Corin Vale.md`);
      expect(addItem).toHaveBeenCalledWith(`${PARTY_DIR}/Corin Vale.md`);
    });

    it("shows and edits a hand-written note's inventory, never its AC", async () => {
      const fm: Record<string, unknown> = {
        ...structuredClone(front('Orrin Quill')),
        inventory: ['rapier', { name: 'Lucky coin', text: 'From **Mira**.' }],
        coins: { gp: 12, cp: 50 },
      };
      const { el, inventory } = await open('Orrin Quill', 'en', fm);
      expect(texts(el, '.dnd5e-inv-name')).toEqual(['Rapier', 'Lucky coin']);
      expect(texts(el, '.dnd5e-inv-total')).toEqual(['≈ 12.5 GP']);
      expect(el.querySelectorAll('.dnd5e-inv-counted')).toHaveLength(0);
      click(row(el, 'Rapier').querySelector('.dnd5e-inv-equip'));
      const written = structuredClone(fm);
      expect(inventoryChange(written, inventory.mock.calls[0]![1])).toBe(true);
      expect(written.inventory).toEqual([
        { item: 'rapier', equipped: true },
        (fm.inventory as unknown[])[1],
      ]);
      expect(written.ac).toBe(14);
    });

    it('offers Equip on a staff focus, which is also a Quarterstaff', async () => {
      const fm = corin([{ item: 'arcane-focus-staff' }, { item: 'arcane-focus-orb' }]);
      const { el, inventory } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      expect(row(el, 'Arcane Focus (Orb)').querySelector('.dnd5e-inv-equip')).toBeNull();
      const equip = row(el, 'Arcane Focus (Staff)').querySelector('.dnd5e-inv-equip');
      expect(equip?.textContent).toBe('Equip');
      click(equip);
      expect(applied(fm, inventory).items[2]).toEqual({
        item: 'arcane-focus-staff',
        equipped: true,
      });
    });

    it('renders an item text only when its description is opened', async () => {
      const fm: Record<string, unknown> = {
        ...structuredClone(front('Orrin Quill')),
        inventory: [{ name: 'Lucky coin', text: 'From **Mira**.' }],
      };
      const { el } = await open('Orrin Quill', 'en', fm);
      const details = row(el, 'Lucky coin').querySelector('details')!;
      expect(texts(details, '.dnd5e-inv-text-body')).toEqual(['']);
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      details.dispatchEvent(new Event('toggle'));
      expect(texts(details, '.dnd5e-inv-text-body')).toEqual(['From **Mira**.']);
    });

    it('counts a hand-written Strength written as text for the carrying capacity', async () => {
      const fm: Record<string, unknown> = {
        ...structuredClone(front('Orrin Quill')),
        abilities: { str: '14' },
        inventory: ['rapier'],
        coins: {},
      };
      const { el } = await open('Orrin Quill', 'en', fm);
      expect(stat(el, 'Weight')).toBe('2 / 210 lb');
    });

    it('says when an item from the rules carries fields only own or magic items use', async () => {
      const fm = corin([
        { item: 'dagger', name: "Grandpa's dagger", bonuses: [{ to: 'ac', value: 1 }] },
        { item: 'rope', of: 'dagger' },
      ]);
      const { el } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      expect(texts(el, '.dnd5e-inv-warning')).toEqual([
        'Dagger: name stays in the note but counts only for an own item.',
        'Dagger: bonuses stays in the note but counts only for an own item.',
        'Rope: of stays in the note but counts only for a magic item made of armor, a weapon or ammunition.',
      ]);
    });

    it('says in words what the inventory gets wrong', async () => {
      const fm = corin([], {
        inventory: [{ item: 'weapon-plus-1', equipped: true }, 42],
        bonuses: [{ to: 'luck', value: 1 }],
      });
      const { el } = await open('Corin Vale', 'en', fm);
      expect(texts(el, '.dnd5e-cs-warning').join(' ')).not.toContain('weapon-plus-1');
      tab(el, 'Inventory');
      expect(texts(el, '.dnd5e-inv-warning')).toEqual([
        'Could not read: inventory 2',
        'Weapon, +1 adds nothing: the note does not say which armor or weapon it is made of (of).',
        'A bonus to "luck" adds nothing: no such target.',
      ]);
    });

    it('lists, adds and removes bonuses', async () => {
      const fm = corin([], { bonuses: [{ to: 'ac', value: 1, why: 'blessing' }] });
      const { el, inventory } = await open('Corin Vale', 'en', fm);
      tab(el, 'Inventory');
      expect(texts(el, '.dnd5e-inv-bonus-text')).toEqual(['+1 AC — blessing']);
      // Two quick clicks before the redraw remove it once.
      click(el.querySelector('.dnd5e-inv-bonus-remove'));
      click(el.querySelector('.dnd5e-inv-bonus-remove'));
      const two = { ...readInventory(fm).state };
      two.bonuses = [...two.bonuses, { to: 'speed', value: 10, why: '' }];
      const after = inventory.mock.calls.reduce((b, [, change]) => change(b), two);
      expect(after.bonuses).toEqual([{ to: 'speed', value: 10, why: '' }]);
      inventory.mockClear();
      const form = el.querySelector<HTMLElement>('.dnd5e-inv-bonus-form')!;
      const select = form.querySelector('select')!;
      expect([...select.options].map((o) => o.text)).toContain('Strength save');
      select.value = 'str-save';
      const [value, why] = [...form.querySelectorAll('input')];
      const add = form.querySelector<HTMLButtonElement>('button')!;
      value!.value = 'x';
      value!.dispatchEvent(new Event('input'));
      expect(add.disabled).toBe(true);
      value!.value = '2';
      value!.dispatchEvent(new Event('input'));
      expect(add.disabled).toBe(false);
      why!.value = 'Stone of Good Luck';
      click(add);
      expect(inventory.mock.calls[0]![1](readInventory(fm).state).bonuses[1]).toEqual({
        to: 'str-save',
        value: 2,
        why: 'Stone of Good Luck',
      });
    });

    it('speaks German: Einstimmung, Traglast, GM, kilograms', async () => {
      const fm = corin([RING], { coins: { gp: 50 } });
      const { el } = await open('Corin Vale', 'de', fm);
      tab(el, 'Ausrüstung');
      expect(stat(el, 'Einstimmung')).toBe('1 / 3');
      // Chain mail 55 lb, longsword 3 lb, 50 gp 1 lb: 59 lb of Strength 17 × 15 = 255 lb.
      expect(stat(el, 'Traglast')).toBe('29,5 / 127,5 kg');
      expect(texts(el, '.dnd5e-inv-coins .dnd5e-tile-label')).toEqual(['GM']);
      expect(texts(el, '.dnd5e-inv-total')).toEqual(['≈ 50 GM']);
      expect(texts(el, '.dnd5e-inv-name')).toContain('Ring des Schutzes');
      const ring = row(el, 'Ring des Schutzes');
      expect(texts(ring, '.dnd5e-inv-counted')).toEqual(['eingerechnet']);
      expect(texts(ring, '.dnd5e-inv-equip')).toEqual(['Angelegt']);
      expect(texts(ring, '.dnd5e-inv-attune')).toEqual(['Eingestimmt']);
      expect(texts(row(el, 'Kettenpanzer'), '.dnd5e-inv-equip')).toEqual(['Angelegt']);
    });

    describe('writing', () => {
      const PATH = `${PARTY_DIR}/Corin Vale.md`;
      const writer = (fm: Record<string, unknown>) => {
        const fake = {
          vault: { getFileByPath: (p: string) => (p === PATH ? { path: p } : null) },
          fileManager: {
            processFrontMatter: (_file: unknown, fn: (f: Record<string, unknown>) => void) => {
              fn(fm);
              return Promise.resolve();
            },
          },
        };
        return inventoryWriter({ t, plugin: { app: fake } } as unknown as Context);
      };
      const settle = async () => {
        for (let i = 0; i < 3; i++) await Promise.resolve();
      };

      it('writes a change, and says nothing for one that changes nothing', async () => {
        const fm = corin([], { coins: { gp: 3 } });
        notices.length = 0;
        void writer(fm)(PATH, stepCoins({ gp: 2 }));
        void writer(fm)(PATH, stepCoins({ gp: -9 }));
        await settle();
        expect(fm.coins).toEqual({ gp: 5 });
        expect(notices).toEqual([]);
      });

      it('says so when the note refuses the change', async () => {
        const fm = corin([], { coins: 120 });
        notices.length = 0;
        void writer(fm)(PATH, stepCoins({ gp: 2 }));
        await settle();
        expect(fm.coins).toBe(120);
        expect(notices).toEqual([
          "Could not write the change: the note's inventory, coins or bonuses cannot be read.",
        ]);
      });
    });
  });

  describe('book features and granted spells (C6)', () => {
    /** A hand-made cleric 3 of the subclass, Wisdom 16: spell save DC 13, spell attack +5. */
    const cleric = (subclass: string): Record<string, unknown> => ({
      type: 'character',
      rules: '2024',
      species: 'human',
      background: 'acolyte',
      abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 13 },
      choices: {},
      levels: [1, 2, 3].map((n) => ({
        class: 'cleric',
        hp: n === 1 ? 'max' : 'average',
        choices: n === 3 ? { 'cleric-subclass/subclass': [subclass] } : {},
      })),
    });
    const granted = (el: HTMLElement) =>
      [...el.querySelectorAll('.dnd5e-cs-granted')].map((g) => [
        g.querySelector('.dnd5e-cs-granted-from')?.textContent,
        ...texts(g, '.dnd5e-cs-spell'),
      ]);

    it('lists the always-prepared spells with their DC and attack', async () => {
      const { el } = await open('Mara', 'en', cleric('cleric/life-domain'));
      tab(el, 'Spells');
      expect(texts(el, '.dnd5e-cs-granted-head')).toEqual(['Always prepared']);
      expect(granted(el)).toEqual([
        [
          'Life Domain · Spell save DC 13 · Spell attack +5',
          // By spell level.
          'Bless',
          'Cure Wounds',
          'Aid',
          'Lesser Restoration',
        ],
      ]);
    });

    it("shows Sable's tiefling and Fiend spells, also in German", async () => {
      const { el } = await open('Sable Thorn', 'de');
      tab(el, 'Zauber');
      // The brief said "Immer vorbereitet"; the official German SRD 5.2.1 term is "stets vorbereitet".
      expect(texts(el, '.dnd5e-cs-granted-head')).toEqual(['Stets vorbereitet']);
      const groups = granted(el);
      expect(groups.map((g) => g[0])).toEqual([
        'Tiefling · Zauber-SG 14 · Zauberangriff +7',
        'Unhold-Schutzherr · Zauber-SG 14 · Zauberangriff +7',
      ]);
      expect(groups[0]).toContain('Feuerpfeil');
    });

    it('names a spell the SRD 5.1 index lacks from the SRD 5.2.1, else from its id', async () => {
      const fm = structuredClone(front('Sable Thorn'));
      const first = (fm.levels as { choices: Record<string, string[]> }[])[0]!;
      first.choices['warlock-pact-magic/cantrips'] = [
        ...first.choices['warlock-pact-magic/cantrips']!,
        'gloam-whisper',
      ];
      const { el } = await open('Sable Thorn', 'en', fm);
      tab(el, 'Spells');
      const spells = texts(el, '.dnd5e-cs-spell-group .dnd5e-cs-spell');
      expect(spells).toContain('Hex');
      expect(spells).toContain('Gloam Whisper');
      expect(spells).not.toContain('hex');
      const de = await open('Sable Thorn', 'de', fm);
      tab(de.el, 'Zauber');
      expect(texts(de.el, '.dnd5e-cs-spell-group .dnd5e-cs-spell')).toContain('Verwünschung');
    });

    it('marks a feature that is not fully calculated, and names the book of its group', async () => {
      const { el } = await open('Mara', 'en', cleric('cleric/gloom-lantern-domain'), bookRules());
      tab(el, 'Features');
      const group = [...el.querySelectorAll('.dnd5e-cs-feature-group')].find(
        (g) => g.querySelector('.dnd5e-section-head')?.textContent === 'Gloom Lantern Domain',
      );
      expect(group?.querySelector('.dnd5e-cs-feature-book')?.textContent).toBe(
        "Player's Handbook (2024)",
      );
      const glow = group?.querySelector('.dnd5e-cs-feature');
      expect(glow?.querySelector('summary')?.textContent).toBe('Lantern Glownot calculated');
      const mark = glow?.querySelector<HTMLElement>('.dnd5e-cs-partial');
      expect(mark?.textContent).toBe('not calculated');
      expect(mark?.getAttribute('aria-label')).toBe(
        "Not calculated: part of this feature's effect",
      );
      expect(mark?.getAttribute('title')).toBe("Not calculated: part of this feature's effect");
      expect(texts(glow!, '.dnd5e-cs-library-hint')).toEqual([
        'Summary — a library note adds the full text.',
      ]);
      // SRD groups carry no book, and SRD features no mark.
      expect(el.querySelectorAll('.dnd5e-cs-feature-book')).toHaveLength(1);
      expect(el.querySelectorAll('.dnd5e-cs-partial')).toHaveLength(1);
    });

    it('speaks German on book features, with the English name where the German is missing', async () => {
      const { el } = await open('Mara', 'de', cleric('cleric/gloom-lantern-domain'), bookRules());
      tab(el, 'Merkmale');
      expect(texts(el, '.dnd5e-cs-feature-book')).toEqual(['Spielerhandbuch (2024)']);
      expect(texts(el, '.dnd5e-section-head')).toContain('Domäne der Dämmerlaterne');
      expect(texts(el, '.dnd5e-cs-partial')).toEqual(['nicht berechnet']);
      expect(texts(el, '.dnd5e-cs-feature summary')).toContain('Lantern Glownicht berechnet');
    });

    it('names a choice not made yet in words, and opens level 1 again to make it', async () => {
      const fm = structuredClone(front('Sable Thorn'));
      delete (fm.choices as Record<string, unknown>)['tiefling-fiendish-legacy/ability'];
      const { el, levelUp } = await open('Sable Thorn', 'en', fm);
      expect(texts(el, '.dnd5e-cs-warning')).toEqual([
        'Not chosen yet: Tiefling · Spellcasting AbilityChoose now',
      ]);
      el.querySelector('.dnd5e-cs-choose-missing')?.dispatchEvent(new MouseEvent('click'));
      expect(levelUp).toHaveBeenCalledWith('Silverstadt/Party/Sable Thorn.md', 1);
      const de = await open('Sable Thorn', 'de', fm);
      expect(texts(de.el, '.dnd5e-cs-warning')[0]).toBe(
        'Noch nicht gewählt: Tiefling · Attribut zum ZauberwirkenJetzt wählen',
      );
    });

    it('names a level choice with its level', async () => {
      const fm = structuredClone(front('Wren Ashdown'));
      const levels = fm.levels as { choices?: Record<string, unknown> }[];
      delete levels[3]!.choices!['bard-asi-4/feat'];
      const { el } = await open('Wren Ashdown', 'en', fm);
      expect(texts(el, '.dnd5e-cs-warning')).toEqual(['Not chosen yet: Level 4: Bard · Feat']);
    });
  });

  describe('spell cards', () => {
    const settle = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    /** The first spell row named `name`. */
    const spellRow = (el: HTMLElement, name: string) => {
      const found = [...el.querySelectorAll<HTMLElement>('.dnd5e-cs-spell')].find(
        (r) => r.textContent === name,
      );
      if (found === undefined) throw new Error(`no spell row ${name}`);
      return found;
    };
    const click = (el: HTMLElement) => el.dispatchEvent(new MouseEvent('click'));
    const cardNames = (el: HTMLElement) =>
      texts(el, '.dnd5e-cs-spell-card .dnd5e-spells-card-name');

    it("opens a spell's card under its row and closes it again", async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      expect(cardNames(el)).toEqual(['Hex']);
      const hex = spellRow(el, 'Hex');
      expect(hex.nextElementSibling?.classList.contains('dnd5e-cs-spell-card')).toBe(true);
      expect(hex.getAttribute('aria-expanded')).toBe('true');
      expect(el.querySelector('.dnd5e-spells-back')).toBeNull();
      click(spellRow(el, 'Eldritch Blast'));
      expect(cardNames(el)).toEqual(['Eldritch Blast']);
      expect(spellRow(el, 'Hex').getAttribute('aria-expanded')).toBe('false');
      click(spellRow(el, 'Eldritch Blast'));
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
      expect(spellRow(el, 'Eldritch Blast').getAttribute('aria-expanded')).toBe('false');
    });

    it('opens a row with Enter and Space', async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      const hex = spellRow(el, 'Hex');
      expect(hex.getAttribute('role')).toBe('button');
      expect(hex.getAttribute('tabindex')).toBe('0');
      expect(hex.getAttribute('aria-label')).toBe('Show Hex');
      hex.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(cardNames(el)).toEqual(['Hex']);
      expect(document.activeElement).toBe(spellRow(el, 'Hex'));
      spellRow(el, 'Hex').dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
    });

    it('keeps the open card through a redraw', async () => {
      const { view, el, noteChanged } = await open('Sable Thorn');
      const added = vi.spyOn(view, 'addChild');
      const removed = vi.spyOn(view, 'removeChild');
      /** The component the last card was given. */
      const last = (): unknown => {
        const results = added.mock.results as { value: unknown }[];
        return results[results.length - 1]?.value;
      };
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      const first = last();
      expect(first).toBeDefined();
      noteChanged();
      await settle();
      expect(cardNames(view.contentEl)).toEqual(['Hex']);
      expect(removed).toHaveBeenCalledWith(first);
      expect(last()).not.toBe(first);
      // Another note, then Sable again: the card stays closed.
      await view.setState({ path: `${PARTY_DIR}/Wren Ashdown.md` }, { history: false });
      expect(view.contentEl.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
      await view.setState({ path: `${PARTY_DIR}/Sable Thorn.md` }, { history: false });
      expect(view.contentEl.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
    });

    it('shows Hellish Rebuke in the official German', async () => {
      const { el } = await open('Sable Thorn', 'de');
      tab(el, 'Zauber');
      click(spellRow(el, spellName(findSpell('hellish-rebuke')!, 'de')));
      const text = el.querySelector('.dnd5e-cs-spell-card .dnd5e-spells-text')?.textContent ?? '';
      expect(text.startsWith(deSpellText('srd52/hellish-rebuke')!.text.slice(0, 30))).toBe(true);
    });

    it("shows the GM's library text", async () => {
      const library = (id: string) => {
        const s = findSpell(id);
        return s?.index === 'srd52/hex'
          ? { ...s, library: { text: 'Library words.', higher: '' } }
          : s;
      };
      const { el } = await open('Sable Thorn', 'en', front('Sable Thorn'), rules, library);
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      expect(texts(el, '.dnd5e-cs-spell-card .dnd5e-spells-text')).toEqual(['Library words.']);
      expect(texts(el, '.dnd5e-cs-spell-card .dnd5e-spells-library')[0]).toContain(
        "Player's Handbook (2024)",
      );
    });

    const cast = (el: HTMLElement) => el.querySelector<HTMLElement>('.dnd5e-cs-spell-cast');
    /** A row named `name` inside the group whose head (class name or granted line) starts with `head`. */
    const rowIn = (el: HTMLElement, head: string, name: string) => {
      const group = [
        ...el.querySelectorAll<HTMLElement>('.dnd5e-cs-spell-group, .dnd5e-cs-granted'),
      ].find((g) =>
        g
          .querySelector('.dnd5e-cs-spell-class, .dnd5e-cs-granted-from')
          ?.textContent?.startsWith(head),
      );
      if (group === undefined) throw new Error(`no group ${head}`);
      return spellRow(group, name);
    };

    it('shows the DC with the save a spell asks for', async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hellish Rebuke'));
      const line = cast(el);
      expect(line?.textContent).toContain('Spell save DC 14 · Dexterity save');
      expect(line?.querySelector('.dnd5e-sb-roll')).toBeNull();
      // The line comes first in the card's box, above the card.
      expect(el.querySelector('.dnd5e-cs-spell-card')?.firstElementChild).toBe(line);
    });

    it('rolls a spell attack from the card', async () => {
      const { el, roll } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Eldritch Blast'));
      const line = cast(el);
      expect(line?.textContent).toContain('Spell attack');
      expect(line?.textContent).not.toContain('Spell save DC');
      const button = line?.querySelector<HTMLElement>('.dnd5e-sb-roll');
      expect(button?.textContent).toBe('+7');
      click(button!);
      expect(roll).toHaveBeenCalledWith(
        expect.objectContaining({
          formula: 'd20+7',
          d20: true,
          label: 'Sable Thorn: Eldritch Blast · Spell attack',
        }),
        'normal',
      );
    });

    it('lowers the spell attack with exhaustion', async () => {
      const fm = { ...structuredClone(front('Sable Thorn')), exhaustion: 2 };
      const { el } = await open('Sable Thorn', 'en', fm);
      tab(el, 'Spells');
      click(spellRow(el, 'Eldritch Blast'));
      const button = cast(el)?.querySelector<HTMLElement>('.dnd5e-sb-roll');
      expect(button?.textContent).toBe('+3');
      expect(button?.classList.contains('is-lowered')).toBe(true);
    });

    it('takes the numbers of the group the row sits in', async () => {
      // A tiefling cleric 3 (Wisdom 16: DC 13, +5; Charisma 13 for the legacy: DC 11, +3) who also
      // keeps Hellish Rebuke in her cleric list: the same spell in two groups with different numbers.
      const fm: Record<string, unknown> = {
        type: 'character',
        rules: '2024',
        species: 'tiefling',
        background: 'acolyte',
        abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 13 },
        choices: {
          'tiefling-fiendish-legacy/legacy': 'tiefling-legacy-infernal',
          'tiefling-fiendish-legacy/ability': 'tiefling-ability-cha',
        },
        levels: [1, 2, 3].map((n) => ({
          class: 'cleric',
          hp: n === 1 ? 'max' : 'average',
          choices:
            n === 1
              ? { 'cleric-spellcasting/spells': ['hellish-rebuke', 'guiding-bolt'] }
              : n === 3
                ? { 'cleric-subclass/subclass': ['cleric/life-domain'] }
                : {},
        })),
      };
      const { el } = await open('Mara', 'en', fm);
      tab(el, 'Spells');
      click(rowIn(el, 'Life Domain', 'Bless'));
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(1);
      expect(cast(el)).toBeNull();
      click(rowIn(el, 'Cleric', 'Guiding Bolt'));
      expect(cast(el)?.querySelector('.dnd5e-sb-roll')?.textContent).toBe('+5');
      click(rowIn(el, 'Cleric', 'Hellish Rebuke'));
      expect(cast(el)?.textContent).toContain('Spell save DC 13');
      expect(rowIn(el, 'Tiefling', 'Hellish Rebuke').getAttribute('aria-expanded')).toBe('false');
      click(rowIn(el, 'Tiefling', 'Hellish Rebuke'));
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(1);
      expect(cast(el)?.textContent).toContain('Spell save DC 11');
      expect(rowIn(el, 'Cleric', 'Hellish Rebuke').getAttribute('aria-expanded')).toBe('false');
    });

    it('shows the cast line in German', async () => {
      const { el } = await open('Sable Thorn', 'de');
      tab(el, 'Zauber');
      click(spellRow(el, spellName(findSpell('hellish-rebuke')!, 'de')));
      expect(cast(el)?.textContent).toContain('Zauber-SG 14 · Geschicklichkeitsrettungswurf');
    });

    it('moves the focus only when the row was toggled from the keyboard', async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      expect(document.activeElement).not.toBe(spellRow(el, 'Hex'));
      spellRow(el, 'Hex').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(document.activeElement).toBe(spellRow(el, 'Hex'));
    });

    it('keeps the scroll position through a redraw', async () => {
      const { view, el, noteChanged } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      // Emptying the view resets where it is scrolled to; the sheet puts it back.
      const empty = el.empty.bind(el);
      el.empty = () => {
        empty();
        el.scrollTop = 0;
      };
      el.scrollTop = 240;
      noteChanged();
      await settle();
      expect(cardNames(view.contentEl)).toEqual(['Hex']);
      expect(el.scrollTop).toBe(240);
    });

    it('keeps a tapped row where it was on screen when a card above it closes', async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      el.scrollTop = 1000;
      // Geometry happy-dom lacks: the view spans 0-800; the tapped Charm Person row sits at 500, and
      // its redrawn row, with Hex's card above it closed, at 200.
      const charm = spellRow(el, 'Charm Person');
      const rect = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          if (this === el) return { top: 0, bottom: 800 } as DOMRect;
          const top = this === charm ? 500 : this.textContent === 'Charm Person' ? 200 : 0;
          return { top, bottom: top + 30 } as DOMRect;
        });
      const into = vi
        .spyOn(HTMLElement.prototype, 'scrollIntoView')
        .mockImplementation(() => undefined);
      click(charm);
      expect(cardNames(el)).toEqual(['Charm Person']);
      expect(el.scrollTop).toBe(700);
      expect(into).not.toHaveBeenCalled();
      rect.mockRestore();
      into.mockRestore();
    });

    it('scrolls a tapped row into view when the view cannot keep its place', async () => {
      const { el } = await open('Sable Thorn');
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      el.scrollTop = 0;
      // At the top already: the row moves to -300 and stays out of view.
      const rect = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          const top = this === el ? 0 : this.textContent === 'Charm Person' ? -300 : 0;
          return { top, bottom: this === el ? 800 : top + 30 } as DOMRect;
        });
      const into = vi
        .spyOn(HTMLElement.prototype, 'scrollIntoView')
        .mockImplementation(() => undefined);
      click(spellRow(el, 'Charm Person'));
      expect(into).toHaveBeenCalledWith({ block: 'nearest' });
      rect.mockRestore();
      into.mockRestore();
    });

    it('opens another note at the top', async () => {
      const { view, el } = await open('Sable Thorn');
      el.scrollTop = 240;
      await view.setState({ path: `${PARTY_DIR}/Wren Ashdown.md` }, { history: false });
      expect(el.scrollTop).toBe(0);
    });

    it('forgets the open spell once it is no longer held', async () => {
      const fm = structuredClone(front('Sable Thorn'));
      const third = (fm.levels as { replace?: Record<string, string[]> }[])[2]!;
      const swap = third.replace;
      const { el, noteChanged } = await open('Sable Thorn', 'en', fm);
      tab(el, 'Spells');
      click(spellRow(el, 'Hex'));
      // The level 3 swap Hellish Rebuke → Hex undone: no Hex, no card.
      delete third.replace;
      noteChanged();
      await settle();
      expect(texts(el, '.dnd5e-cs-spell')).not.toContain('Hex');
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
      // Hex back: its card stays closed.
      third.replace = swap;
      noteChanged();
      await settle();
      expect(texts(el, '.dnd5e-cs-spell')).toContain('Hex');
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
    });

    it('leaves an unknown spell as plain text', async () => {
      const fm = structuredClone(front('Sable Thorn'));
      const first = (fm.levels as { choices: Record<string, string[]> }[])[0]!;
      first.choices['warlock-pact-magic/cantrips'] = [
        ...first.choices['warlock-pact-magic/cantrips']!,
        'gloam-whisper',
      ];
      const { el } = await open('Sable Thorn', 'en', fm);
      tab(el, 'Spells');
      const gloam = spellRow(el, 'Gloam Whisper');
      expect(gloam.hasAttribute('role')).toBe(false);
      click(gloam);
      expect(el.querySelectorAll('.dnd5e-cs-spell-card')).toHaveLength(0);
    });
  });
});

describe('level up', () => {
  const rules = loadRules([srd52()]);
  const front = (name: string) => {
    const fm = notes.find((n) => n.path === `Silverstadt/Party/${name}.md`)?.frontmatter;
    if (fm === undefined) throw new Error(`no note ${name}`);
    return structuredClone(fm);
  };

  function dialog(
    name: string,
    at: number,
    options: {
      edit?: (fm: Record<string, unknown>) => void;
      lang?: 'en' | 'de';
      save?: (entry: LevelEntry, creation?: Record<string, string[]>) => Promise<void>;
      /** A hand-made note instead of the example vault's. */
      fm?: Record<string, unknown>;
      rules?: Rules;
    } = {},
  ) {
    const fm = options.fm ?? front(name);
    options.edit?.(fm);
    const character = readCharacter(fm);
    if (character === null) throw new Error(`${name} is not built`);
    const saved: LevelEntry[] = [];
    const lang = options.lang ?? 'en';
    const deps: LevelUpDeps = {
      t: createT(lang),
      lang,
      rules: options.rules ?? rules,
      spells: characterSpells(),
      spell: held,
      name,
      character,
      at,
      rollHitDie: () => 3,
      render: (markdown, target) => void (target.textContent = markdown),
      save: (entry, creation) => {
        saved.push(structuredClone(entry));
        return options.save?.(entry, creation) ?? Promise.resolve();
      },
    };
    const modal = new LevelUpModal(app, deps);
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const click = (target: Element | null | undefined) => {
      if (!target) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };
    const tiles = () => [
      ...el.querySelectorAll<HTMLButtonElement>('.dnd5e-lu-class .dnd5e-npc-tile'),
    ];
    const tileOf = (cls: string) =>
      tiles().find((t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === cls);
    const slot = (key: string) =>
      el.querySelector<HTMLElement>(`.dnd5e-cb-slot[data-key="${key}"]`);
    const save = () => el.querySelector<HTMLButtonElement>('.dnd5e-lu-save');
    return { modal, el, saved, click, tiles, tileOf, slot, save };
  }

  const fourLevels = (fm: Record<string, unknown>) => {
    fm.levels = (fm.levels as unknown[]).slice(0, 4);
  };
  const SPELLS = 'bard-spellcasting/spells';

  it.each(['phb24/hex', 'srd52/hex'])(
    'offers Sable 5 → 6 no Hex again when the note holds %s',
    (id) => {
      const pact = 'warlock-pact-magic/spells';
      const { slot } = dialog('Sable Thorn', 6, {
        edit: (fm) => {
          const third = (fm.levels as { replace: Record<string, string[]> }[])[2]!;
          third.replace[pact] = ['hellish-rebuke', id];
        },
      });
      const ids = [
        ...(slot(pact)?.querySelectorAll<HTMLElement>('.dnd5e-cb-pills .dnd5e-pill') ?? []),
      ].map((p) => p.dataset.id);
      expect(ids).toContain('fly');
      expect(ids).not.toContain('hex');
      expect(texts(slot(pact)!, '.dnd5e-lu-replace-old .dnd5e-pill')).toContain('Hex');
    },
  );

  it('offers Sable 5 → 6 none of her spells again and names them as the SRD 5.2.1 does', () => {
    const pact = 'warlock-pact-magic/spells';
    const { slot } = dialog('Sable Thorn', 6, { lang: 'de' });
    const ids = [
      ...(slot(pact)?.querySelectorAll<HTMLElement>('.dnd5e-cb-pills .dnd5e-pill') ?? []),
    ].map((p) => p.dataset.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain('hex');
    expect(ids).not.toContain('hellish-rebuke');
    expect(ids).toContain('fly');
    expect(texts(slot(pact)!, '.dnd5e-lu-replace-old .dnd5e-pill')).toContain('Verwünschung');
  });

  it('opens Wren 4 → 5 with the bard selected, the blocked classes and the level-5 slots', () => {
    const { el, tiles, tileOf, slot } = dialog('Wren Ashdown', 5, { edit: fourLevels });
    expect(tiles()[0]?.querySelector('.dnd5e-npc-tile-name')?.textContent).toBe('Bard');
    expect(tileOf('Bard')?.classList.contains('is-selected')).toBe(true);
    const wizard = tileOf('Wizard');
    expect(wizard?.querySelector('.dnd5e-npc-tile-line')?.textContent).toBe(
      'Needs Intelligence 13',
    );
    expect(wizard?.disabled).toBe(true);
    expect(tileOf('Paladin')?.querySelector('.dnd5e-npc-tile-line')?.textContent).toBe(
      'Needs Strength 13',
    );
    expect(tileOf('Rogue')?.disabled).toBe(false);
    expect(tileOf('Fighter')?.disabled).toBe(false);
    expect(tiles()).toHaveLength(rules.data.classes.length);
    expect(slot(SPELLS)?.dataset.wanted).toBe('2');
    expect(slot(SPELLS)?.querySelector('.dnd5e-lu-replace')).not.toBeNull();
    expect(texts(el, '.dnd5e-lu-hp .dnd5e-pill.is-active')).toEqual(['Average (5)']);
    const changes = [...el.querySelectorAll('.dnd5e-lu-change')].map((r) =>
      [...r.children].map((c) => c.textContent).join(' '),
    );
    expect(changes).toContain('Level 4 → 5');
    expect(texts(el, '.dnd5e-lu-grants summary').length).toBeGreaterThan(0);
  });

  it('keeps Save disabled until the level is complete, and saves once on a double click', async () => {
    const { el, saved, click, slot, save, modal } = dialog('Wren Ashdown', 5, { edit: fourLevels });
    const close = vi.spyOn(modal, 'close');
    expect(save()?.disabled).toBe(true);
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual(['Choose 2 more: Spellcasting · Spells']);
    for (let i = 0; i < 2; i++) {
      click(slot(SPELLS)?.querySelector('.dnd5e-cb-pills .dnd5e-pill:not(.is-active)'));
    }
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([]);
    expect(save()?.disabled).toBe(false);
    click(save());
    click(save());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ class: 'bard', hp: 'average' });
    expect(saved[0]?.choices[SPELLS]).toHaveLength(2);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('replaces one held spell', async () => {
    const { el, saved, click, slot, save } = dialog('Wren Ashdown', 5, { edit: fourLevels });
    const row = () => slot(SPELLS)?.querySelector('.dnd5e-lu-replace');
    expect(row()?.querySelectorAll('.dnd5e-lu-replace-new')).toHaveLength(0);
    click(row()?.querySelector('.dnd5e-lu-replace-old .dnd5e-pill[data-id="sleep"]'));
    expect(texts(el, '.dnd5e-cb-problems li')).toContain(
      'Finish or take back the replacement: Spellcasting · Spells',
    );
    const offered = [
      ...(row()?.querySelectorAll<HTMLElement>('.dnd5e-lu-replace-new .dnd5e-pill') ?? []),
    ];
    expect(offered.map((p) => p.dataset.id)).not.toContain('healing-word');
    expect(offered.map((p) => p.dataset.id)).not.toContain('sleep');
    const pick = offered.find((p) => p.dataset.id === 'fear') ?? offered[0];
    click(pick);
    const main = slot(SPELLS)?.querySelector(':scope > .dnd5e-cb-pills');
    expect(main?.querySelector(`.dnd5e-pill[data-id="${pick?.dataset.id}"]`)).toBeNull();
    for (let i = 0; i < 2; i++) {
      click(
        slot(SPELLS)?.querySelector(
          '.dnd5e-cb-pills:not(.dnd5e-lu-replace-new) .dnd5e-pill:not(.is-active)',
        ),
      );
    }
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([]);
    click(save());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(saved[0]?.replace).toEqual({ [SPELLS]: ['sleep', pick?.dataset.id] });
  });

  it('forgets a half-picked replacement of a slot the new class does not have', () => {
    const { el, click, slot, tileOf } = dialog('Wren Ashdown', 5, { edit: fourLevels });
    click(slot(SPELLS)?.querySelector('.dnd5e-lu-replace-old .dnd5e-pill[data-id="sleep"]'));
    expect(texts(el, '.dnd5e-cb-problems li').join('|')).toContain('replacement');
    click(tileOf('Rogue'));
    expect(slot(SPELLS)).toBeNull();
    expect(texts(el, '.dnd5e-cb-problems li').join('|')).not.toContain('replacement');
  });

  it('takes hit points as the average, a roll or a typed number within the hit die', () => {
    const { el, click, save, slot } = dialog('Wren Ashdown', 5, { edit: fourLevels });
    for (let i = 0; i < 2; i++) {
      click(slot(SPELLS)?.querySelector('.dnd5e-cb-pills .dnd5e-pill:not(.is-active)'));
    }
    click(el.querySelector('.dnd5e-lu-roll'));
    const input = () => el.querySelector<HTMLInputElement>('.dnd5e-lu-hp-input');
    expect(input()?.value).toBe('3');
    expect(save()?.disabled).toBe(false);
    input()!.value = '9';
    input()!.dispatchEvent(new Event('input'));
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual(['Hit points: a whole number from 1 to 8.']);
    expect(save()?.disabled).toBe(true);
  });

  it('chooses a middle level again with its class fixed, warning about a later level', () => {
    const { el, click, slot, save, tiles } = dialog('Sable Thorn', 2, {
      lang: 'de',
      edit: (fm) => {
        const levels = fm.levels as { choices: Record<string, string[]> }[];
        levels[1]!.choices['warlock-eldritch-invocations/invocations'] = [
          'warlock-invocation-pact-of-the-blade',
          'warlock-invocation-agonizing-blast',
        ];
        levels[4]!.choices['warlock-eldritch-invocations/invocations'] = [
          'warlock-invocation-thirsting-blade',
          'warlock-invocation-fiendish-vigor',
        ];
      },
    });
    expect(tiles()).toHaveLength(0);
    expect(el.querySelector('.dnd5e-lu-class-fixed')?.textContent).toBe('Hexenmeister');
    const invocations = () => slot('warlock-eldritch-invocations/invocations');
    click(
      invocations()?.querySelector('.dnd5e-pill[data-id="warlock-invocation-pact-of-the-blade"]'),
    );
    click(invocations()?.querySelector('.dnd5e-pill[data-id="warlock-invocation-devils-sight"]'));
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([]);
    expect(texts(el, '.dnd5e-lu-warnings li')).toEqual(['Stufe 5: neu wählen']);
    expect(save()?.disabled).toBe(false);
  });

  describe('book options (C6)', () => {
    const SUBCLASS = 'cleric-subclass/subclass';
    /** A hand-made cleric of `n` levels; the choices do not matter for the subclass slot. */
    const cleric = (n: number, subclass?: string): Record<string, unknown> => ({
      type: 'character',
      rules: '2024',
      species: 'human',
      background: 'acolyte',
      abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 13 },
      choices: {},
      levels: Array.from({ length: n }, (_, i) => ({
        class: 'cleric',
        hp: i === 0 ? 'max' : 'average',
        choices: i === 2 && subclass !== undefined ? { [SUBCLASS]: [subclass] } : {},
      })),
    });
    const open = (lang: 'en' | 'de' = 'en', fm = cleric(2), at = 3) => {
      const d = dialog('Mara', at, { fm, rules: bookRules(), lang });
      const tilesOf = () => [
        ...(d.slot(SUBCLASS)?.querySelectorAll<HTMLElement>('.dnd5e-npc-tile') ?? []),
      ];
      const tileOf = (name: string) =>
        tilesOf().find((t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === name);
      const book = (title: string) =>
        [...d.el.querySelectorAll('.dnd5e-lu-books .dnd5e-pill')].find(
          (p) => p.textContent === title,
        );
      return { ...d, tilesOf, tileOf, book };
    };
    const PHB = "Player's Handbook (2024)";

    it('shows the subclasses as tiles with summary and book, and a Books row', () => {
      const { el, tilesOf, tileOf } = open();
      expect(tilesOf().map((t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent)).toEqual([
        'Life Domain',
        'Gloom Lantern Domain',
      ]);
      const gloom = tileOf('Gloom Lantern Domain');
      expect(gloom?.querySelector('.dnd5e-npc-tile-line')?.textContent).toBe(
        'A made-up domain of shaded light.',
      );
      expect(gloom?.querySelector('.dnd5e-npc-tile-book')?.textContent).toBe(PHB);
      // The line is clamped to two lines: the whole summary as tooltip and in the label.
      expect(gloom?.getAttribute('title')).toBe('A made-up domain of shaded light.');
      expect(gloom?.getAttribute('aria-label')).toBe(
        `Gloom Lantern Domain: A made-up domain of shaded light. (${PHB})`,
      );
      // An SRD subclass has no summary: its first feature's text, cut to one line.
      const life = tileOf('Life Domain');
      expect(life?.querySelector('.dnd5e-npc-tile-line')?.textContent).toMatch(/^When a spell/);
      expect(life?.querySelector('.dnd5e-npc-tile-book')?.textContent).toBe('SRD 5.2.1');
      expect(texts(el, '.dnd5e-lu-books-head')).toEqual(['Books']);
      expect(texts(el, '.dnd5e-lu-books .dnd5e-pill')).toEqual(['SRD 5.2.1', PHB]);
      expect(texts(el, '.dnd5e-lu-books .dnd5e-pill.is-active')).toEqual(['SRD 5.2.1', PHB]);
    });

    it('hides the tiles of an unticked book, and says so when a choice has none left', () => {
      const { el, click, tileOf, tilesOf, book, slot } = open();
      click(book(PHB));
      expect(tileOf('Gloom Lantern Domain')).toBeUndefined();
      expect(tileOf('Life Domain')).toBeDefined();
      expect(texts(el, '.dnd5e-lu-books .dnd5e-pill.is-active')).toEqual(['SRD 5.2.1']);
      click(book('SRD 5.2.1'));
      expect(tilesOf()).toHaveLength(0);
      expect(texts(slot(SUBCLASS)!, '.dnd5e-cb-hint')).toEqual(['No option in the books chosen.']);
      click(book(PHB));
      expect(tilesOf()).toHaveLength(1);
    });

    it('keeps a chosen tile of an unticked book, selected, and saves it', async () => {
      const { click, tileOf, book, save, saved, slot } = open();
      click(tileOf('Gloom Lantern Domain'));
      click(book(PHB));
      click(book('SRD 5.2.1'));
      const gloom = tileOf('Gloom Lantern Domain');
      expect(gloom?.classList.contains('is-selected')).toBe(true);
      expect(tileOf('Life Domain')).toBeUndefined();
      // Level 3 also adds a prepared spell.
      click(slot('cleric-spellcasting/spells')?.querySelector('.dnd5e-pill:not(.is-active)'));
      click(save());
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      expect(saved[0]?.choices[SUBCLASS]).toEqual(['cleric/gloom-lantern-domain']);
    });

    it('speaks German, the book titles included', () => {
      const { el, tileOf } = open('de');
      expect(texts(el, '.dnd5e-lu-books-head')).toEqual(['Bücher']);
      const gloom = tileOf('Domäne der Dämmerlaterne');
      expect(gloom?.querySelector('.dnd5e-npc-tile-line')?.textContent).toBe(
        'Eine erfundene Domäne gedämpften Lichts.',
      );
      expect(gloom?.querySelector('.dnd5e-npc-tile-book')?.textContent).toBe(
        'Spielerhandbuch (2024)',
      );
    });

    it('shows no Books row while every option comes from one book', () => {
      const { el } = dialog('Mara', 3, { fm: cleric(2) });
      expect(el.querySelector('.dnd5e-lu-books')).toBeNull();
      expect(el.querySelectorAll('.dnd5e-cb-tiles .dnd5e-npc-tile')).toHaveLength(1);
    });
  });

  it('chooses an open creation choice with level 1 again, named in words', async () => {
    const ABILITY = 'tiefling-fiendish-legacy/ability';
    let creation: Record<string, string[]> | undefined;
    const { el, click, slot, save } = dialog('Sable Thorn', 1, {
      edit: (fm) => delete (fm.choices as Record<string, unknown>)[ABILITY],
      save: (_, c) => {
        creation = c;
        return Promise.resolve();
      },
    });
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([
      'Choose 1 more: Fiendish Legacy · Spellcasting Ability',
    ]);
    click(slot(ABILITY)?.querySelector('.dnd5e-pill[data-id="tiefling-ability-cha"]'));
    click(save());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(creation).toEqual({ [ABILITY]: ['tiefling-ability-cha'] });
  });
});

describe('character builder', () => {
  const rules = loadRules([srd52()]);

  function builder(
    createDep?: (draft: CharacterDraft) => Promise<string>,
    openDep: (path: string) => Promise<void> = () => Promise.resolve(),
    ruleSet: Rules = rules,
  ) {
    const created: CharacterDraft[] = [];
    const modal = new CharacterBuilderModal(app, {
      t: createT('de'),
      lang: 'de',
      rules: ruleSet,
      spells: characterSpells(),
      spell: held,
      roll: () => 4,
      render: (markdown, target) => void (target.textContent = markdown),
      create: (draft) => {
        created.push(structuredClone(draft));
        return createDep?.(draft) ?? Promise.resolve('Characters/Brin Holt.md');
      },
      open: openDep,
    });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const click = (target: Element | null | undefined) => {
      if (!target) throw new Error('nothing to click');
      target.dispatchEvent(new MouseEvent('click'));
    };
    const tileOf = (section: string, name: string) =>
      [...el.querySelectorAll(`.dnd5e-cb-${section} .dnd5e-npc-tile`)].find(
        (t) => t.querySelector('.dnd5e-npc-tile-name')?.textContent === name,
      );
    const slots = () => [...el.querySelectorAll<HTMLElement>('.dnd5e-cb-slot')];
    const create = () =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent === 'Charakter erstellen',
      );
    /** Fills every slot, one click at a time (each click draws the form again). */
    const fillSlots = () => {
      for (let step = 0; step < 200; step++) {
        const open = slots().find((s) => Number(s.dataset.chosen) < Number(s.dataset.wanted));
        if (open === undefined) return;
        const next = open.querySelector<HTMLButtonElement>(
          '.dnd5e-cb-plus:not(:disabled), .dnd5e-cb-pills .dnd5e-pill:not(.is-active), .dnd5e-cb-tiles .dnd5e-npc-tile:not(.is-selected)',
        );
        if (next === null) throw new Error(`cannot fill ${open.dataset.key}`);
        click(next);
      }
    };
    /** Takes a starting equipment option ('A', 'B', …) of the class or background. */
    const option = (side: 'class' | 'background', letter: string) =>
      click(
        [...el.querySelectorAll(`.dnd5e-cb-equip-${side} .dnd5e-cb-option`)].find(
          (p) => p.textContent === `Option ${letter}`,
        ),
      );
    return { modal, el, created, click, tileOf, slots, create, fillSlots, option };
  }

  function start(
    createDep?: (draft: CharacterDraft) => Promise<string>,
    openDep?: (path: string) => Promise<void>,
  ) {
    const b = builder(createDep, openDep);
    const name = b.el.querySelector<HTMLInputElement>('.dnd5e-cb-name');
    if (name === null) throw new Error('no name');
    name.value = 'Brin Holt';
    name.dispatchEvent(new Event('input'));
    b.click(b.tileOf('species', 'Mensch'));
    b.click(b.tileOf('background', 'Soldat'));
    b.click(b.tileOf('class', 'Kämpfer'));
    return b;
  }

  function humanFighter(
    createDep?: (draft: CharacterDraft) => Promise<string>,
    openDep?: (path: string) => Promise<void>,
  ) {
    const b = start(createDep, openDep);
    b.fillSlots();
    b.option('class', 'B');
    b.option('background', 'B');
    return b;
  }

  it('is disabled until everything is chosen, then creates a draft whose numbers match the preview', async () => {
    const { el, created, click, create, fillSlots, option } = start();
    expect(create()?.disabled).toBe(true);
    expect(texts(el, '.dnd5e-cb-problems li').every((p) => p?.startsWith('Wähle noch'))).toBe(true);
    expect(texts(el, '.dnd5e-cb-problems li').length).toBeGreaterThan(0);
    fillSlots();
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([
      'Wähle noch die Anfangsausrüstung: Kämpfer',
      'Wähle noch die Anfangsausrüstung: Soldat',
    ]);
    option('class', 'A');
    option('background', 'B');
    expect(texts(el, '.dnd5e-cb-problems li')).toEqual([]);
    expect(create()?.disabled).toBe(false);
    click(create());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    const draft = created[0];
    if (draft === undefined) throw new Error('nothing created');
    const sheet = derive(toCharacter(draft, rules), rules);
    const shown = (label: string) =>
      [...el.querySelectorAll('.dnd5e-cb-preview .dnd5e-tile')]
        .find((t) => t.querySelector('.dnd5e-tile-label')?.textContent === label)
        ?.querySelector('.dnd5e-tile-value')?.textContent;
    expect(shown('RK')).toBe(String(sheet.ac.total));
    expect(shown('Trefferpunkte')).toBe(String(sheet.hp.total));
    expect(sheet.hp.total).toBeGreaterThan(0);
    expect(draft.equipment).toEqual({ class: 0, background: 1, picks: {} });
    expect(sheet.ac.total).toBe(16);
    expect(characterNoteText(draft, rules)).toContain('coins: { gp: 54 }');
    expect(draft.name).toBe('Brin Holt');
  });

  it('offers the options of the class and the background, with a pick for "of your choice"', () => {
    const { el, click, option, tileOf } = start();
    const options = (side: string) => texts(el, `.dnd5e-cb-equip-${side} .dnd5e-cb-option`);
    expect(options('class')).toEqual(['Option A', 'Option B', 'Option C']);
    expect(options('background')).toEqual(['Option A', 'Option B']);
    expect(el.querySelector('.dnd5e-cb-armor, .dnd5e-cb-shield, .dnd5e-cb-weapons')).toBeNull();
    // The starting text stays beside the options.
    expect(el.querySelector('.dnd5e-cb-equip-class .dnd5e-cb-equip-text')?.textContent).toContain(
      '155 GM',
    );

    option('background', 'A');
    const items = () => texts(el, '.dnd5e-cb-equip-background .dnd5e-cb-option-items li');
    expect(items()).toContain('20 × Pfeile');
    expect(items()).toContain('14 GM');
    // As read, not as the gear table sorts it ("Kleidung, Reise").
    expect(items()).toContain('Reisekleidung');
    const pick = () =>
      el.querySelector<HTMLSelectElement>('.dnd5e-cb-equip-background .dnd5e-cb-pick select');
    expect([...(pick()?.options ?? [])].map((o) => o.value)).toEqual([
      '',
      'dragonchess-set',
      'three-dragon-ante-set',
      'playing-cards-set',
      'dice-set',
    ]);
    expect(texts(el, '.dnd5e-cb-problems li')).toContain(
      'Wähle noch: Spielset (Anfangsausrüstung)',
    );
    pick()!.value = 'dice-set';
    pick()!.dispatchEvent(new Event('change'));
    expect(pick()?.value).toBe('dice-set');
    expect(texts(el, '.dnd5e-cb-problems li')).not.toContain(
      'Wähle noch: Spielset (Anfangsausrüstung)',
    );

    // Another class starts its equipment over; the background's stays.
    click(tileOf('class', 'Barde'));
    expect(options('class')).toEqual(['Option A', 'Option B']);
    expect(el.querySelector('.dnd5e-cb-equip-class .dnd5e-cb-option.is-active')).toBeNull();
    expect(pick()?.value).toBe('dice-set');
  });

  it('speaks German in the step heads and the options', () => {
    const { el, tileOf, click } = humanFighter();
    expect(texts(el, '.dnd5e-cb-slot .dnd5e-cb-slot-head').join('|')).toContain('Sprachen');
    expect(texts(el, '.dnd5e-cb-slot .dnd5e-pill')).toContain('Zwergisch');
    expect(texts(el, '.dnd5e-cb-section-head')).toEqual([
      'Charakter',
      'Spezies',
      'Hintergrund',
      'Klasse',
      'Attributswerte',
      'Auswahl',
      'Ausrüstung',
    ]);
    click(tileOf('background', 'Krimineller'));
    expect(el.querySelector('.dnd5e-cb-equipment')?.textContent).toContain('Diebeswerkzeug');
    expect(el.querySelector('.dnd5e-cb-equipment')?.textContent).toContain(
      'Beschlagene Lederrüstung',
    );
  });

  it('refuses a pill beyond what is wanted', () => {
    const { slots, click } = start();
    const skills = () => slots().find((s) => s.dataset.key === 'fighter-core/skills');
    expect(skills()?.dataset.wanted).toBe('2');
    for (let i = 0; i < 3; i++) {
      click(skills()?.querySelector('.dnd5e-cb-pills .dnd5e-pill:not(.is-active)'));
    }
    expect(skills()?.querySelectorAll('.dnd5e-pill.is-active')).toHaveLength(2);
    expect(skills()?.dataset.chosen).toBe('2');
    click(skills()?.querySelector('.dnd5e-pill.is-active'));
    expect(skills()?.dataset.chosen).toBe('1');
  });

  it('clears the old class choice blocks when the class changes', () => {
    const { slots, click, tileOf } = humanFighter();
    const keys = () => slots().map((s) => s.dataset.key ?? '');
    expect(keys().some((k) => k.startsWith('fighter-'))).toBe(true);
    click(tileOf('class', 'Magier'));
    expect(keys().some((k) => k.startsWith('fighter-'))).toBe(false);
    expect(keys()).toContain('wizard-core/skills');
  });

  it('offers a wizard the prepared spells from the spellbook it just filled', () => {
    const { slots, click, tileOf } = start();
    click(tileOf('class', 'Magier'));
    const slot = (key: string) => slots().find((s) => s.dataset.key === key);
    const pills = (key: string) =>
      [...(slot(key)?.querySelectorAll<HTMLElement>('.dnd5e-pill') ?? [])].map((p) => p.dataset.id);
    expect(slot('wizard-spellcasting/spellbook')?.dataset.wanted).toBe('6');
    expect(pills('wizard-spellcasting/spells')).toEqual([]);
    const book = pills('wizard-spellcasting/spellbook').slice(0, 2);
    expect(book).toHaveLength(2);
    for (const id of book) {
      click(slot('wizard-spellcasting/spellbook')?.querySelector(`.dnd5e-pill[data-id="${id}"]`));
    }
    expect(pills('wizard-spellcasting/spells').sort()).toEqual([...book].sort());
  });

  it('creates once on a double click, and stays open and usable when create fails', async () => {
    let finish: () => void = () => undefined;
    const first = humanFighter(
      () =>
        new Promise<string>((resolve) => {
          finish = () => resolve('Characters/Brin Holt.md');
        }),
    );
    first.click(first.create());
    first.click(first.create());
    expect(first.created).toHaveLength(1);
    expect(first.create()?.disabled).toBe(true);
    finish();
    await new Promise((resolve) => window.setTimeout(resolve, 0));

    const failing = humanFighter(() => Promise.reject(new Error('disk full')));
    failing.click(failing.create());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(failing.create()?.disabled).toBe(false);
    expect(notices[notices.length - 1]).toBe(
      'Der Charakter konnte nicht angelegt werden: Error: disk full',
    );
    expect(failing.created).toHaveLength(1);
  });

  it('closes once the note is written, and says so when the sheet cannot open', async () => {
    const opened: string[] = [];
    const b = humanFighter(undefined, (path) => {
      opened.push(path);
      return Promise.reject(new Error('no leaf'));
    });
    const close = vi.spyOn(b.modal, 'close');
    b.click(b.create());
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(b.created).toHaveLength(1);
    expect(opened).toEqual(['Characters/Brin Holt.md']);
    expect(close).toHaveBeenCalledTimes(1);
    b.click(b.create());
    expect(b.created).toHaveLength(1);
    expect(notices[notices.length - 1]).toBe(
      'Der Charakter wurde angelegt (Characters/Brin Holt.md), aber das Datenblatt ließ sich nicht öffnen: Error: no leaf',
    );
  });

  it('names a kept choice the new background grants as well', () => {
    const { el, click, tileOf } = start();
    click(tileOf('species', 'Mensch'));
    click(tileOf('background', 'Weiser'));
    const pill = (key: string, id: string) =>
      el.querySelector<HTMLElement>(
        `.dnd5e-cb-slot[data-key="${key}"] .dnd5e-pill[data-id="${id}"]`,
      );
    click(pill('human-skillful/skill', 'athletics'));
    click(tileOf('background', 'Soldat'));
    expect(texts(el, '.dnd5e-cb-problems li')).toContain(
      'Wähle neu: Geschickt — Athletik stammt bereits aus anderer Quelle',
    );
  });

  it('rolls scores and switches the ability method', () => {
    const { el, click } = builder();
    click(el.querySelector('.dnd5e-cb-method[data-method="rolled"]'));
    click(el.querySelector('.dnd5e-cb-roll'));
    const scores = [...el.querySelectorAll<HTMLSelectElement>('select.dnd5e-cb-ability-select')];
    expect(scores.map((s) => s.value)).toEqual(['12', '12', '12', '12', '12', '12']);
    click(el.querySelector('.dnd5e-cb-method[data-method="point-buy"]'));
    expect(texts(el, '.dnd5e-cb-points')[0]).toBe('Noch 27 Punkte');
    click(el.querySelector('.dnd5e-cb-ability-plus'));
    expect(texts(el, '.dnd5e-cb-points')[0]).toBe('Noch 26 Punkte');
  });

  it('names the book on the species, background and origin-feat tiles (C6)', () => {
    const { el, click, tileOf } = builder(undefined, undefined, bookRules());
    const book = (tile: Element | undefined) =>
      tile?.querySelector('.dnd5e-npc-tile-book')?.textContent;
    // No German name: the English one.
    expect(book(tileOf('species', 'Ember Folk'))).toBe('Forgotten Realms: Helden von Faerûn');
    expect(book(tileOf('species', 'Mensch'))).toBe('SRD 5.2.1');
    expect(book(tileOf('background', 'Akolyth'))).toBe('SRD 5.2.1');
    expect(el.querySelector('.dnd5e-cb-class .dnd5e-npc-tile-book')).toBeNull();
    click(tileOf('species', 'Mensch'));
    const feats = el.querySelector('.dnd5e-cb-slot[data-key="human-versatile/feat"]');
    const tiles = [...(feats?.querySelectorAll('.dnd5e-cb-tiles .dnd5e-npc-tile') ?? [])];
    expect(tiles.length).toBeGreaterThan(1);
    expect(tiles.every((t) => book(t) === 'SRD 5.2.1')).toBe(true);
    expect(feats?.querySelector('.dnd5e-pill')).toBeNull();
    // Skills and other plain choices stay pills, with no book.
    expect(el.querySelector('.dnd5e-cb-pills .dnd5e-npc-tile-book')).toBeNull();
  });
});

describe('add item', () => {
  const rules = loadRules([srd52()]);
  const click = (target: Element | null | undefined) => {
    if (!target) throw new Error('nothing to click');
    target.dispatchEvent(new MouseEvent('click'));
  };
  const type = (input: HTMLInputElement | HTMLTextAreaElement | null, value: string) => {
    if (!input) throw new Error('no input');
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const settle = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };

  function dialog(
    add = vi.fn((_entries: InventoryEntry[]) => Promise.resolve()),
    lang: 'en' | 'de' = 'en',
  ) {
    const render = vi.fn((markdown: string, target: HTMLElement) => {
      target.textContent = markdown;
    });
    const modal = new AddItemModal(app, { t: createT(lang), lang, rules, render, add });
    root.appendChild(modal.modalEl);
    modal.onOpen();
    const el = modal.contentEl;
    const result = (id: string) => el.querySelector(`.dnd5e-ai-result[data-id="${id}"]`);
    const addButton = () => el.querySelector<HTMLButtonElement>('.dnd5e-ai-add')!;
    const search = (q: string) => type(el.querySelector('.dnd5e-ai-search input'), q);
    const madeOf = () => el.querySelector<HTMLSelectElement>('.dnd5e-ai-of select')!;
    return { modal, el, add, render, result, addButton, search, madeOf };
  }

  it('finds Longsword +1 by its base, made of the longsword the search named', async () => {
    const { el, add, result, addButton, search, madeOf } = dialog();
    search('longsword +1');
    click(result('weapon-plus-1'));
    expect(madeOf().value).toBe('longsword');
    const names = [...madeOf().options].slice(1).map((o) => o.textContent ?? '');
    expect(names).toHaveLength(rules.data.weapons.length);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    click(addButton());
    await settle();
    expect(add.mock.calls).toEqual([[[{ item: 'weapon-plus-1', of: 'longsword' }]]]);
    expect(texts(el, '.dnd5e-ai-added')).toEqual(['Added: Longsword +1']);
  });

  it('keeps Add disabled until a base is chosen when the search named none', async () => {
    const { add, result, addButton, search, madeOf } = dialog();
    search('weapon +1');
    click(result('weapon-plus-1'));
    expect(madeOf().value).toBe('');
    expect(madeOf().options[0]?.textContent).toBe('Choose…');
    expect(addButton().disabled).toBe(true);
    madeOf().value = 'rapier';
    madeOf().dispatchEvent(new Event('change'));
    expect(addButton().disabled).toBe(false);
    click(addButton());
    await settle();
    expect(add.mock.calls).toEqual([[[{ item: 'weapon-plus-1', of: 'rapier' }]]]);
  });

  it('works in German: names, units in kilograms, the base from a German search', async () => {
    const { el, add, result, addButton, search, madeOf } = dialog(undefined, 'de');
    search('langschwert');
    expect(texts(result('longsword')!, '.dnd5e-ai-result-meta')).toEqual([
      'Nahkampf-Kriegswaffe · 15 GM · 1,5 kg',
    ]);
    click(result('weapon-plus-1'));
    expect(madeOf().value).toBe('longsword');
    const names = [...madeOf().options].slice(1).map((o) => o.textContent ?? '');
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'de')));
    click(addButton());
    await settle();
    expect(add).toHaveBeenCalledTimes(1);
    expect(texts(el, '.dnd5e-ai-added')).toEqual(['Hinzugefügt: Langschwert +1']);
  });

  it('shows name, category or rarity, attunement, cost and weight; at most 100', () => {
    const { el, result, search } = dialog();
    expect(el.querySelectorAll('.dnd5e-ai-result')).toHaveLength(100);
    expect(texts(el, '.dnd5e-ai-more')[0]).toMatch(/^\d+ more — narrow the search$/);
    search('longsword');
    expect(texts(result('longsword')!, '.dnd5e-ai-result-meta')).toEqual([
      'Martial Melee Weapon · 15 GP · 3 lb',
    ]);
    search('ring of protection');
    expect(texts(result('ring-of-protection')!, '.dnd5e-ai-result-meta')[0]).toContain(
      'Rare · Attunement',
    );
    click(el.querySelectorAll('.dnd5e-ai-kinds button')[5]);
    search('long');
    expect(result('longsword')).toBeNull();
  });

  it('adds a pack as its contents, in one write', async () => {
    const { add, result, addButton, search } = dialog();
    search('explorer');
    click(result('explorers-pack'));
    click(addButton());
    await settle();
    expect(add.mock.calls).toEqual([
      [
        rules
          .item('explorers-pack')!
          .contents!.map((c) => ({ item: c.item, quantity: c.quantity })),
      ],
    ]);
  });

  it('says nothing was added when the write is refused, and keeps the form', async () => {
    const add = vi.fn(() => Promise.reject(new Error('not written')));
    const { el, addButton } = dialog(add);
    click(el.querySelectorAll('.dnd5e-ai-tabs button')[1]);
    type(el.querySelector('.dnd5e-ai-own-name'), 'Lucky coin');
    click(addButton());
    await settle();
    expect(add).toHaveBeenCalledTimes(1);
    expect(texts(el, '.dnd5e-ai-added')).toEqual([]);
    expect(el.querySelector<HTMLInputElement>('.dnd5e-ai-own-name')?.value).toBe('Lucky coin');
    expect(addButton().disabled).toBe(false);
  });

  it('draws nothing when closed while a write runs', async () => {
    let done = () => undefined as void;
    const add = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
    const { modal, el, render, result, addButton, search } = dialog(add);
    search('rope');
    click(result('rope'));
    click(addButton());
    modal.onClose();
    const drawn = render.mock.calls.length;
    done();
    await settle();
    expect(render.mock.calls.length).toBe(drawn);
    expect(el.childElementCount).toBe(0);
  });

  it('adds an own item with a name, its quantity and bonuses', async () => {
    const { el, add, addButton } = dialog();
    click(el.querySelectorAll('.dnd5e-ai-tabs button')[1]);
    expect(addButton().disabled).toBe(true);
    click(el.querySelector('.dnd5e-ai-bonus-add'));
    type(el.querySelector('.dnd5e-ai-bonus input'), '1');
    expect(addButton().disabled).toBe(true);
    type(el.querySelector('.dnd5e-ai-own-name'), 'Lucky coin');
    expect(addButton().disabled).toBe(false);
    expect(el.querySelector<HTMLSelectElement>('.dnd5e-ai-bonus select')?.value).toBe('ac');
    click(addButton());
    await settle();
    expect(add.mock.calls).toEqual([
      [[{ name: 'Lucky coin', quantity: 1, bonuses: [{ to: 'ac', value: 1, why: 'Lucky coin' }] }]],
    ]);
    expect(texts(el, '.dnd5e-ai-added')).toEqual(['Added: Lucky coin']);
  });

  it('adds once per click that finished: a double click adds once', async () => {
    let done = () => undefined as void;
    const add = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
    const { result, addButton, search } = dialog(add);
    search('rope');
    click(result('rope'));
    click(addButton());
    click(addButton());
    expect(add).toHaveBeenCalledTimes(1);
    expect(addButton().disabled).toBe(true);
    done();
    await settle();
    click(addButton());
    expect(add).toHaveBeenCalledTimes(2);
  });

  it('tells the dialogs whether a change was written', async () => {
    const write = (fm: Record<string, unknown>) =>
      inventoryWriter({
        t,
        plugin: {
          app: {
            vault: { getFileByPath: (path: string) => ({ path }) },
            fileManager: {
              processFrontMatter: (_file: unknown, fn: (f: Record<string, unknown>) => void) => {
                fn(fm);
                return Promise.resolve();
              },
            },
          },
        },
      } as unknown as Context)('Party/Wren.md', stepCoins({ gp: 2 }));
    const fm: Record<string, unknown> = { coins: { gp: 1 } };
    expect(await write(fm)).toBe(true);
    expect(fm.coins).toEqual({ gp: 3 });
    expect(await write({ coins: 120 })).toBe(false);
  });

  it("changes the coins against the note and hands back the note's coins", async () => {
    const writer = (fm: Record<string, unknown>) =>
      inventoryWriter({
        t,
        plugin: {
          app: {
            vault: { getFileByPath: (path: string) => ({ path }) },
            fileManager: {
              processFrontMatter: (_file: unknown, fn: (f: Record<string, unknown>) => void) => {
                fn(fm);
                return Promise.resolve();
              },
            },
          },
        },
      } as unknown as Context);
    const fm: Record<string, unknown> = { coins: { gp: 3, sp: 1 } };
    const change = coinsChange(writer(fm), 'Party/Wren.md');
    expect(await change({ gp: -2 })).toEqual({ written: true, coins: { gp: 1, sp: 1 } });
    expect(await change({ gp: -5 })).toEqual({ written: false, coins: { gp: 1, sp: 1 } });
    expect(await coinsChange(writer({ coins: 120 }), 'x')({ gp: 1 })).toEqual({
      written: false,
      coins: null,
    });
  });

  it('writes a pack in one operation: all of it or nothing', async () => {
    const fm: Record<string, unknown> = { inventory: [{ item: 'rope' }] };
    const change = addEntries([
      { item: 'rope', quantity: 1 },
      { item: 'torch', quantity: 10 },
    ]);
    expect(inventoryChange(fm, change)).toBe(true);
    expect(fm.inventory).toEqual([
      { item: 'rope', quantity: 2 },
      { item: 'torch', quantity: 10 },
    ]);
  });

  describe('coins', () => {
    type Coins = Partial<Record<'cp' | 'sp' | 'ep' | 'gp' | 'pp', number>>;
    function coins(held: Coins) {
      // The note, changed as the write would change it.
      const note: Coins = { ...held };
      const change = vi.fn((delta: Coins) => {
        for (const [c, n] of Object.entries(delta) as [keyof Coins, number][]) {
          note[c] = (note[c] ?? 0) + n;
        }
        return Promise.resolve({ written: true, coins: { ...note } });
      });
      const modal = new CoinsModal(app, { t, coins: held, change });
      root.appendChild(modal.modalEl);
      modal.onOpen();
      const el = modal.contentEl;
      const field = (c: string) => el.querySelector<HTMLInputElement>(`input[data-coin="${c}"]`);
      return { el, change, field };
    }

    it('refuses to spend more than the note holds', async () => {
      const { el, change, field } = coins({ gp: 10 });
      type(field('gp'), '20');
      click(el.querySelector('.dnd5e-coins-spend'));
      await settle();
      expect(change).not.toHaveBeenCalled();
      expect(texts(el, '.dnd5e-coins-status')).toEqual(['Not enough GP']);
    });

    it('gains coins and spends what is there', async () => {
      const { el, change, field } = coins({ gp: 10 });
      type(field('sp'), '5');
      click(el.querySelector('.dnd5e-coins-gain'));
      await settle();
      expect(change.mock.calls).toEqual([[{ sp: 5 }]]);
      expect(texts(el, '.dnd5e-coins-status')).toEqual(['Gained: 5 SP']);
      expect(field('sp')?.value).toBe('');
      type(field('gp'), '4');
      click(el.querySelector('.dnd5e-coins-spend'));
      await settle();
      expect(change.mock.lastCall).toEqual([{ gp: -4 }]);
      type(field('gp'), '7');
      click(el.querySelector('.dnd5e-coins-spend'));
      await settle();
      expect(change).toHaveBeenCalledTimes(2);
      expect(texts(el, '.dnd5e-coins-status')).toEqual(['Not enough GP']);
    });

    it('shows the coins the note holds after a write, written or not', async () => {
      const { el, change, field } = coins({ gp: 10 });
      const held = () => texts(el, '.dnd5e-coins-held');
      change.mockResolvedValueOnce({ written: true, coins: { gp: 50, sp: 5 } });
      type(field('sp'), '5');
      click(el.querySelector('.dnd5e-coins-gain'));
      await settle();
      expect(held()).toEqual(['Held: 0', 'Held: 5', 'Held: 0', 'Held: 50', 'Held: 0']);
      change.mockResolvedValueOnce({ written: false, coins: { gp: 2 } });
      type(field('gp'), '4');
      click(el.querySelector('.dnd5e-coins-spend'));
      await settle();
      expect(texts(el, '.dnd5e-coins-status')).toEqual(['The coins were not changed.']);
      expect(held()[3]).toBe('Held: 2');
    });
  });
});

// The Battle tab: a fight from an encounter note, laid out like the Monster Manual — the initiative
// order on the left, the picked combatant's card on the right (hit points, conditions, death saves,
// its stat block). Start sets the order (monsters rolled, characters typed in), Begin starts round
// 1, Next and Previous move the turn, End closes the fight; combatants join and leave mid-fight.
// Every change is written to the note's `## Combat` section, and read back from it when the tab
// opens and when the note is edited by hand; its moments (begins, defeated, ends) go to the session
// log.

import {
  Component,
  ItemView,
  MarkdownRenderer,
  Menu,
  Notice,
  setIcon,
  type WorkspaceLeaf,
} from 'obsidian';

import { CONDITIONS } from '../battle/conditions';
import { type BattleEvent, battleEvents } from '../battle/log';
import {
  addCondition,
  addFighter,
  adoptPlay,
  begin,
  type Combatant,
  damage,
  deathSave,
  type Fight,
  type Fighter,
  heal,
  isDead,
  isDefeated,
  isDown,
  mergePlay,
  nextTurn,
  nudge,
  type PlayerChange,
  playerChanges,
  previousTurn,
  removeCombatant,
  removeCondition,
  rollFor,
  setConcentration,
  setInit,
  setTemp,
  setUp,
} from '../battle/fight';
import { NoteSync } from '../battle/note-sync';
import { baseName, fightKey, restore, type Table, tableKey } from '../battle/table';
import { noteKey } from '../character/play-note';
import type { Check } from '../dice/checks';
import type { StringKey, T } from '../i18n/strings';
import { germanBlock, germanTexts } from '../monsters/meta';
import type { Lang } from '../npc/races';
import type { BattleSource, EncounterInfo } from './battle-store';
import { renderChecks, type RollCheck } from './statblock-dice';
import { renderStatblock } from './statblock-view';
import { pill, sectionHead, tile, tiles } from './ui/blocks';

export const BATTLE_VIEW = 'dnd5e-battle';

export interface BattleDeps {
  t: T;
  lang: () => Lang;
  source: BattleSource;
  /** A random number in [0, 1); the tests replace it. */
  random: () => number;
  /** The encounter shown last, and where a new pick is kept. */
  selected: () => string | null;
  select: (path: string) => void;
  openNote: (path: string) => void;
  /** Links the spell names in a stat block to the spellbook. */
  spells?: (el: HTMLElement) => void;
  /** The fight's moments, for the session log. */
  log?: (path: string, events: BattleEvent[]) => void;
  /** Opens the encounter builder. */
  newEncounter: () => void;
  /** Rolls an attack, damage, save or skill from a card. */
  roll?: RollCheck;
  /** A character note's saves and skills, for its card. */
  checks?: (path: string) => Promise<Check[]>;
  /** Asks before something is removed from a note; resolves true on yes. */
  confirm?: (title: string, text: string, ok: string) => Promise<boolean>;
  /** Removes the battle lines from tonight's session log (asking first). */
  removeLog?: () => void;
}

export class BattleView extends ItemView {
  private encounters: EncounterInfo[] = [];
  private path: string | null = null;
  private fighters: Fighter[] = [];
  private fight: Fight | null = null;
  private ended = false;
  /** The combatant whose card shows; the one whose turn it is unless the GM picked another. */
  private picked: string | null = null;
  private amount = '';
  private rounds = '';
  private adding = { name: '', hp: '', ac: '' };
  private text: Component | null = null;
  /** The character notes' values written and still to be seen back. */
  private readonly sync = new NoteSync();
  /** The encounter note's fight (its `tableKey`) written and still to be seen back. */
  private readonly encounterSync = new NoteSync();
  /** Whether the unreadable rows `## Combat` holds now were named in a notice. */
  private unreadNamed = false;
  /** Counts the encounter note's reads; a read overtaken by a later one is dropped. */
  private reading = 0;
  /** Counts the tab's writes to the encounter note; a read begun before one is dropped. */
  private writes = 0;
  /** The fight the encounter note was last known to hold: what a hand edit changed from. */
  private noted: { fight: Fight | null; ended: boolean } = { fight: null, ended: false };
  /** Combatants whose row could not be read, by id, as the note last held them. */
  private readonly held = new Map<string, Combatant>();
  /** While a hand edit is taken in: clicks wait for it, then act on the fight read in. */
  private settling: Promise<void> | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly deps: BattleDeps,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return BATTLE_VIEW;
  }

  getDisplayText(): string {
    return this.deps.t('battle.title');
  }

  getIcon(): string {
    return 'swords';
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass('dnd5e-battle');
    this.encounters = await this.deps.source.encounters();
    const wanted = this.deps.selected();
    const path = this.encounters.some((e) => e.path === wanted)
      ? wanted
      : (this.encounters[0]?.path ?? null);
    if (path !== null) await this.show(path);
    else this.render();
  }

  async onClose(): Promise<void> {
    this.text?.unload();
    this.contentEl.empty();
    return Promise.resolve();
  }

  /** Reads an encounter: its fighters, and the fight its note holds. */
  async show(path: string): Promise<void> {
    if (!this.encounters.some((e) => e.path === path)) {
      this.encounters = await this.deps.source.encounters();
    }
    this.path = path;
    this.deps.select(path);
    const reading = ++this.reading;
    const { fighters, table, unread } = await this.deps.source.load(path);
    if (reading !== this.reading) return;
    this.fighters = fighters;
    // A fight read from a note: what its notes hold is not known, and no echo is awaited.
    this.sync.forget();
    this.encounterSync.forget();
    this.encounterSync.seen(path, tableKey(table));
    this.unreadNamed = false;
    this.held.clear();
    this.noticeUnread(unread);
    await this.setTable(path, table);
    this.render();
  }

  /**
   * The encounter note changed: the echo of the tab's own write is let go; a hand edit is taken in,
   * the picked card kept. Rows that cannot be read stay in the note as typed and are named once. A
   * row is the truth for its combatant: a character's row edited by hand goes to the character's
   * note as a click in the tab would.
   */
  private async reread(path: string): Promise<void> {
    const reading = ++this.reading;
    const writes = this.writes;
    const { fighters, table, unread } = await this.deps.source.load(path);
    while (this.settling !== null) await this.settling;
    // A read overtaken by a later one, or begun before a write of the tab: the note it read is
    // older than the fight, and that write's echo reads it again.
    if (this.path !== path || reading !== this.reading || writes !== this.writes) return;
    const key = tableKey(table);
    // The echo of an own write.
    if (this.encounterSync.echo(path, key)) {
      this.encounterSync.seen(path, key);
      return;
    }
    this.noticeUnread(unread);
    // The note says what the tab shows (a late echo, an edit elsewhere in the note).
    const shown = this.fight === null ? tableKey(null) : fightKey(this.fight, this.ended);
    if (key === shown) {
      this.encounterSync.seen(path, key);
      return;
    }
    // A click meanwhile waits, and then acts on the fight read in.
    let done = () => undefined as void;
    this.settling = new Promise<void>((resolve) => (done = resolve));
    try {
      this.fighters = fighters;
      const read = table === null ? null : await this.restored(path, table);
      if (this.path === path && reading === this.reading) {
        this.takeIn(path, key, read, table, unread);
      }
    } finally {
      this.settling = null;
      done();
    }
  }

  /**
   * A fight read in from the encounter note. A row is the truth for its combatant; for a character,
   * each field the GM did not change takes the character note's value now (its sheet may have
   * changed it), and each field the GM changed goes to the character note.
   */
  private takeIn(
    path: string,
    key: string,
    read: Fight | null,
    table: Table | null,
    unread: string[],
  ): void {
    const before = this.baseline();
    this.holdUnread(before, read, unread);
    const ended = table?.ended ?? false;
    const next = read === null || ended ? read : this.merged(read, before);
    this.encounterSync.seen(path, key);
    const picked = this.picked;
    this.fight = next;
    this.ended = ended;
    this.noted = { fight: read, ended };
    this.picked = next?.combatants.some((c) => c.id === picked) ? picked : null;
    this.render();
    if (next === null) return;
    // Only characters whose row the GM changed; the rest already hold what the fight took in.
    const typed = new Set(playerChanges(before, read ?? next).map((ch) => ch.after.id));
    this.writePlayers(playerChanges(before, next).filter((ch) => typed.has(ch.after.id)));
    if (next !== read) this.saveFight(path, next, ended);
  }

  /**
   * What a hand edit changed from: the fight the encounter note was last known to hold, with each
   * combatant whose row could not be read since as it was before.
   */
  private baseline(): Fight | null {
    const noted = this.noted.ended ? null : this.noted.fight;
    if (noted === null) return null;
    const ids = new Set(noted.combatants.map((c) => c.id));
    const held = [...this.held.values()].filter((c) => !ids.has(c.id));
    return held.length === 0 ? noted : { ...noted, combatants: [...noted.combatants, ...held] };
  }

  /**
   * A combatant whose row cannot be read is frozen: the fight runs without it, nothing is taken
   * from or written to its note, and the value it had stays the baseline for when its row reads
   * again, so what the GM typed there wins.
   */
  private holdUnread(before: Fight | null, read: Fight | null, unread: string[]): void {
    const now = new Set(read?.combatants.map((c) => c.id) ?? []);
    if (unread.length === 0) this.held.clear();
    else for (const c of before?.combatants ?? []) if (!now.has(c.id)) this.held.set(c.id, c);
    for (const id of now) this.held.delete(id);
  }

  /** A fight read back with its played character notes merged in, field by field. */
  private merged(read: Fight, before: Fight | null): Fight {
    let fight = read;
    for (const c of read.combatants) {
      const path = c.path;
      // A note with a write in flight holds the tab's values, once it comes back.
      if (c.start === undefined || path === null || this.sync.pending(path)) continue;
      if (!this.deps.source.played(path)) continue;
      const now = this.deps.source.play(path, c.maxHp);
      if (now !== null) fight = mergePlay(fight, before, path, now);
    }
    return fight;
  }

  /** Names the rows of `## Combat` that cannot be read: once, until the note has none again. */
  private noticeUnread(unread: string[]): void {
    if (unread.length > 0 && !this.unreadNamed) {
      const named = unread.map((l) => `“${l.trim()}”`).join(', ');
      new Notice(this.deps.t('battle.unreadRows', { rows: named }));
    }
    this.unreadNamed = unread.length > 0;
  }

  /**
   * Writes the fight to the encounter note, unless a hand edit the tab has not seen yet changed it
   * since: then that edit is read in, and the tab's change is dropped with a notice. `done` runs
   * once the note holds the fight, never for a change that was dropped.
   */
  private saveFight(path: string, fight: Fight, ended: boolean, done?: () => void): void {
    this.writes++;
    const key = fightKey(fight, ended);
    const known = this.encounterSync.known(path) ?? undefined;
    const sent = this.encounterSync.write(path, key);
    void this.deps.source.save(path, fight, ended, known).then(
      (saved) => {
        if (saved === 'changed') {
          new Notice(this.deps.t('battle.notWritten'));
          void this.reread(path);
          return;
        }
        if (saved === 'same' && sent) this.encounterSync.settled(path, key, key, false);
        this.noted = { fight, ended };
        done?.();
      },
      () => {
        if (sent) this.encounterSync.failed(path, key);
      },
    );
  }

  /** The fight a table holds; rows the note does not list are looked up by name. */
  private async restored(path: string, table: Table): Promise<Fight> {
    const fresh = setUp(this.fighters, this.deps.random);
    const known = new Set(fresh.combatants.map((c) => c.id));
    const extras = new Map<string, Fighter>();
    for (const row of table.rows) {
      if (known.has(row.id)) continue;
      const found = await this.deps.source.fighter(baseName(row.id), path);
      if (found !== null) extras.set(row.id, found);
    }
    return restore(table, fresh, extras);
  }

  /**
   * The fight a table holds, when the tab shows an encounter. A running fight takes in what its
   * character notes hold now when they played since C4 (the note is then at least as current as
   * the table); a fight saved before C4 keeps the table's values.
   */
  private async setTable(path: string, table: Table | null): Promise<void> {
    this.picked = null;
    this.ended = table?.ended ?? false;
    const restored = table === null ? null : await this.restored(path, table);
    this.noted = { fight: restored, ended: this.ended };
    if (restored === null) {
      this.fight = null;
      return;
    }
    let fight = restored;
    if (!this.ended) {
      for (const c of restored.combatants) {
        if (c.start === undefined || c.path === null || !this.deps.source.played(c.path)) continue;
        const start = this.deps.source.play(c.path, c.maxHp);
        if (start === null) continue;
        this.sync.seen(c.path, noteKey(start, c.maxHp));
        fight = adoptPlay(fight, c.path, start);
      }
    }
    this.fight = fight;
    if (fight !== restored) this.saveFight(path, fight, false);
  }

  /** A combatant joins the running fight (from the Monster Manual); false when none runs. */
  add(fighter: Fighter): boolean {
    if (this.fight === null || this.ended) return false;
    this.act((g) => {
      const { fight, id } = addFighter(g, fighter, this.deps.random);
      this.picked = id;
      new Notice(this.deps.t('battle.added', { name: id }));
      return fight;
    });
    return true;
  }

  private get lang(): Lang {
    return this.deps.lang();
  }

  /**
   * A click on the fight: `op` makes the change from the fight as it is when it runs. While a hand
   * edit is being taken in, it waits for it, so it acts on the fight read in and is never written
   * over that edit.
   */
  private act(op: (f: Fight) => Fight, ended = false): void {
    if (this.settling !== null) {
      void this.settling.then(() => this.act(op, ended));
      return;
    }
    if (this.fight !== null) this.apply(op(this.fight), ended);
  }

  /**
   * A change to the fight: shown at once, written to the encounter note, and, once it is there,
   * its moments to the session log and the player characters it touched to their own notes, each
   * as the values that changed. A fight started after one ended starts from the notes, so nothing
   * is written for it.
   */
  private apply(next: Fight, ended = false): void {
    const events = battleEvents(this.fight, next, ended, this.ended);
    const players = playerChanges(this.ended ? null : this.fight, next);
    this.fight = next;
    this.ended = ended;
    this.render();
    const path = this.path;
    if (path === null) return;
    this.saveFight(path, next, ended, () => {
      if (events.length > 0) this.deps.log?.(path, events);
      this.writePlayers(players);
    });
  }

  /** Writes changed player characters to their notes, each value against the one last written. */
  private writePlayers(changes: PlayerChange[]): void {
    // Each against the value last written to its note, not the note's cache, which lags behind.
    const keys = new Map<string, string>();
    const players = changes.filter(({ after: c }) => {
      const key = noteKey(c, c.maxHp);
      if (c.path === null || !this.sync.write(c.path, key)) return false;
      keys.set(c.path, key);
      return true;
    });
    if (players.length === 0) return;
    void this.deps.source.writePlayers(players).then(
      (done) => {
        for (const [path, { key, changed }] of done) {
          const sent = keys.get(path);
          if (sent !== undefined) this.sync.settled(path, sent, key, changed);
        }
      },
      () => {
        for (const [path, key] of keys) this.sync.failed(path, key);
      },
    );
  }

  /**
   * A note changed. The encounter note shown is read again. For a character note, the echo of the
   * tab's own write is let go; a change from outside (its sheet, a hand edit) is taken into the
   * running fight. Only the encounter note is written, never the character's back.
   */
  adopt(path: string): void {
    if (path === this.path) {
      void this.reread(path);
      return;
    }
    if (this.settling !== null) {
      void this.settling.then(() => this.adopt(path));
      return;
    }
    const f = this.fight;
    const c = f?.combatants.find((x) => x.start !== undefined && x.path === path);
    if (f === null || c === undefined) return;
    const start = this.deps.source.play(path, c.maxHp);
    // The echo of an own write is not a change; an ended fight takes nothing in.
    if (start === null || !this.sync.seen(path, noteKey(start, c.maxHp)) || this.ended) return;
    const next = adoptPlay(f, path, start);
    if (next === f) return;
    this.fight = next;
    this.render();
    if (this.path !== null) this.saveFight(this.path, next, false);
  }

  /** A new fight, from the character notes as they are now, not as they were when shown. */
  private start(): void {
    if (this.settling !== null) {
      void this.settling.then(() => this.start());
      return;
    }
    this.picked = null;
    // What the last fight wrote is no longer the baseline.
    this.sync.forget();
    this.fighters = this.fighters.map((f) => {
      if (f.start === undefined || f.path === null) return f;
      const start = this.deps.source.play(f.path, f.maxHp);
      return start === null ? f : { ...f, start };
    });
    this.apply(setUp(this.fighters, this.deps.random));
  }

  // ── rendering ──────────────────────────────────────────────────────────────────────────────

  private render(): void {
    this.text?.unload();
    this.text = new Component();
    this.text.load();
    const root = this.contentEl;
    root.empty();
    this.renderHeader(root);
    if (this.path === null) {
      root.createDiv({ cls: 'dnd5e-battle-empty', text: this.deps.t('battle.noEncounters') });
      return;
    }
    const body = root.createDiv({ cls: 'dnd5e-battle-body' });
    const list = body.createDiv({ cls: 'dnd5e-battle-order' });
    const card = body.createDiv({ cls: 'dnd5e-battle-card' });
    if (this.fight === null) {
      this.renderLineup(list);
      card.createDiv({ cls: 'dnd5e-battle-hint', text: this.deps.t('battle.startHint') });
      return;
    }
    for (const c of this.fight.combatants) this.renderRow(list, c);
    if (!this.ended) this.renderAdd(list);
    const shown = this.fight.combatants.find((c) => c.id === (this.picked ?? this.fight?.turn));
    if (shown !== undefined) this.renderCard(card, shown);
    else card.createDiv({ cls: 'dnd5e-battle-hint', text: this.deps.t('battle.pickHint') });
  }

  private renderHeader(root: HTMLElement): void {
    const { t } = this.deps;
    const header = root.createDiv({ cls: 'dnd5e-battle-header' });
    if (this.encounters.length > 0) {
      const select = header.createEl('select', {
        cls: ['dropdown', 'dnd5e-battle-picker'],
        attr: { 'aria-label': t('battle.encounter') },
      });
      for (const e of this.encounters)
        select.createEl('option', { text: e.title, attr: { value: e.path } });
      select.value = this.path ?? '';
      select.addEventListener('change', () => void this.show(select.value));
    }
    const path = this.path;
    if (path !== null) {
      const open = header.createEl('button', {
        cls: 'clickable-icon',
        attr: { 'aria-label': t('battle.openNote') },
      });
      setIcon(open, 'file-text');
      open.addEventListener('click', () => this.deps.openNote(path));
    }
    const add = header.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-battle-new'],
      attr: { 'aria-label': t('battle.newEncounter') },
    });
    setIcon(add, 'plus');
    add.addEventListener('click', () => this.deps.newEncounter());
    if (path !== null) this.renderMore(header, path);
    header.createDiv({ cls: 'dnd5e-battle-spacer' });
    const f = this.fight;
    const button = (text: StringKey, cls: string, run: () => void, cta = false, icon = '') => {
      const b = header.createEl('button', { cls: cta ? ['mod-cta', cls] : cls });
      if (icon !== '') setIcon(b.createSpan(), icon);
      b.createSpan({ text: t(text) });
      b.addEventListener('click', run);
      return b;
    };
    if (path === null) return;
    if (f === null || this.ended) {
      button(
        f === null ? 'battle.start' : 'battle.again',
        'dnd5e-battle-start',
        () => this.start(),
        true,
        'swords',
      );
      if (this.ended && f !== null) {
        header.createSpan({
          cls: 'dnd5e-battle-round',
          text: f.round === 1 ? t('battle.ended.one') : t('battle.ended', { rounds: f.round }),
        });
      }
      return;
    }
    if (f.round === 0) {
      button('battle.begin', 'dnd5e-battle-begin', () => this.act((g) => begin(g)), true, 'play');
    } else {
      header.createSpan({ cls: 'dnd5e-battle-round', text: t('battle.round', { round: f.round }) });
      const prev = header.createEl('button', {
        cls: ['clickable-icon', 'dnd5e-battle-prev'],
        attr: { 'aria-label': t('battle.previous') },
      });
      setIcon(prev, 'chevron-left');
      prev.addEventListener('click', () => {
        this.picked = null;
        this.act((g) => previousTurn(g));
      });
      button(
        'battle.next',
        'dnd5e-battle-next',
        () => {
          this.picked = null;
          this.act((g) => nextTurn(g));
        },
        true,
        'chevron-right',
      );
    }
    button('battle.end', 'dnd5e-battle-end', () => this.act((g) => g, true), false, 'flag');
  }

  /** The ⋮ menu: reset the fight in the note, remove the battle lines from tonight's log. */
  private renderMore(header: HTMLElement, path: string): void {
    const { t, confirm, removeLog } = this.deps;
    const more = header.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-battle-more'],
      attr: { 'aria-label': t('menu.more') },
    });
    setIcon(more, 'more-vertical');
    more.addEventListener('click', (e) => {
      const menu = new Menu();
      if (this.fight !== null && confirm !== undefined) {
        menu.addItem((item) =>
          item.setTitle(t('battle.reset')).onClick(() => void this.reset(path, confirm)),
        );
      }
      if (removeLog !== undefined) {
        menu.addItem((item) => item.setTitle(t('log.removeBattle')).onClick(removeLog));
      }
      menu.showAtMouseEvent(e);
    });
  }

  /** Removes the fight from the encounter note, after asking; the line-up shows again. */
  private async reset(
    path: string,
    confirm: (title: string, text: string, ok: string) => Promise<boolean>,
  ): Promise<void> {
    const { t } = this.deps;
    const note = this.encounters.find((e) => e.path === path)?.title ?? path;
    if (!(await confirm(t('battle.reset'), t('battle.resetText', { note }), t('log.remove')))) {
      return;
    }
    this.encounterSync.write(path, tableKey(null));
    await this.deps.source.clear(path);
    this.noted = { fight: null, ended: false };
    this.held.clear();
    this.fight = null;
    this.ended = false;
    this.picked = null;
    this.render();
  }

  /** Before the fight: who will be in it. */
  private renderLineup(list: HTMLElement): void {
    const { t } = this.deps;
    sectionHead(list, t('battle.lineup', { count: this.fighters.length })).addClass(
      'dnd5e-battle-section',
    );
    for (const f of this.fighters) {
      const row = list.createDiv({ cls: ['dnd5e-battle-row', `is-${f.side}`] });
      row.createDiv({ cls: 'dnd5e-battle-name', text: f.name });
      row.createDiv({
        cls: 'dnd5e-battle-meta',
        text: [
          t(`battle.side.${f.side}`),
          f.ac === null ? '' : t('battle.ac', { ac: f.ac }),
          t('battle.hp', { hp: f.maxHp, max: f.maxHp }),
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
  }

  private renderRow(list: HTMLElement, c: Combatant): void {
    const f = this.fight;
    if (f === null) return;
    const row = this.renderRowHead(list, f, c);
    const main = row.createDiv({ cls: 'dnd5e-battle-main' });
    main.createDiv({ cls: 'dnd5e-battle-name', text: c.id });
    this.renderRowStats(main, c);
    this.renderRowConditions(main, c);
    if (f.round === 0) this.renderRowMoves(row, f, c);
    const pick = () => {
      this.picked = c.id;
      this.render();
    };
    row.addEventListener('click', pick);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
  }

  /** The row with its state classes, and its initiative: to type or roll before round 1. */
  private renderRowHead(list: HTMLElement, f: Fight, c: Combatant): HTMLElement {
    const cls = ['dnd5e-battle-row', `is-${c.side}`];
    if (c.id === f.turn) cls.push('is-turn');
    if (c.id === this.picked) cls.push('is-picked');
    if (isDefeated(c) || isDead(c)) cls.push('is-out');
    if (isDown(c)) cls.push('is-down');
    const row = list.createDiv({ cls, attr: { role: 'button', tabindex: '0' } });
    row.dataset.id = c.id;
    const init = row.createDiv({ cls: 'dnd5e-battle-init' });
    if (f.round === 0) this.renderInitInput(init, f, c);
    else init.setText(c.init === null ? '—' : String(c.init));
    return row;
  }

  private renderInitInput(init: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    const input = init.createEl('input', {
      attr: { type: 'number', inputmode: 'numeric', 'aria-label': t('battle.initiative') },
    });
    input.value = c.init === null ? '' : String(c.init);
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('change', () => {
      const n = Number(input.value);
      const init = input.value.trim() === '' || !Number.isFinite(n) ? null : n;
      this.act((g) => setInit(g, c.id, init));
    });
    const roll = init.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-battle-roll'],
      attr: { 'aria-label': t('battle.roll') },
    });
    setIcon(roll, 'dices');
    roll.addEventListener('click', (e) => {
      e.stopPropagation();
      this.act((g) => rollFor(g, c.id, this.deps.random));
    });
  }

  /** The hit point bar and the HP (with temporary ones) and AC line. */
  private renderRowStats(main: HTMLElement, c: Combatant): void {
    const { t } = this.deps;
    const bar = main.createDiv({ cls: 'dnd5e-battle-hpbar' });
    const fill = bar.createDiv({ cls: 'dnd5e-battle-hpfill' });
    const ratio = c.maxHp > 0 ? Math.max(0, Math.min(1, c.hp / c.maxHp)) : 0;
    fill.setCssProps({ '--dnd5e-hp': `${Math.round(ratio * 100)}%` });
    fill.toggleClass('is-low', ratio <= 0.5);
    fill.toggleClass('is-critical', ratio <= 0.25);
    const meta = main.createDiv({ cls: 'dnd5e-battle-meta' });
    meta.createSpan({
      text: t('battle.hp', { hp: c.hp, max: c.maxHp }) + (c.temp > 0 ? ` +${c.temp}` : ''),
    });
    if (c.ac !== null) meta.createSpan({ text: t('battle.ac', { ac: c.ac }) });
  }

  /** Defeated, dead or down with its saves, concentration, then each condition, as chips. */
  private renderRowConditions(main: HTMLElement, c: Combatant): void {
    const { t } = this.deps;
    const chips = main.createDiv({ cls: 'dnd5e-battle-chips' });
    const chip = (text: string, state?: string) =>
      chips.createSpan({
        cls: ['dnd5e-pill', 'dnd5e-battle-chip', ...(state === undefined ? [] : [state])],
        text,
      });
    if (isDefeated(c)) chip(t('battle.defeated'), 'is-out');
    if (isDead(c)) chip(t('battle.dead'), 'is-out');
    else if (isDown(c)) {
      chip(
        `${t('battle.down')} ${'✓'.repeat(c.saves.ok)}${'✗'.repeat(c.saves.fail)}`.trim(),
        'is-down',
      );
    }
    if (c.concentration) chip(t('battle.concentration'));
    for (const k of c.conditions) chip(this.conditionText(k.name, k.rounds));
  }

  /** Before round 1: up and down buttons that move a row in the order. */
  private renderRowMoves(row: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    const moves = row.createDiv({ cls: 'dnd5e-battle-moves' });
    for (const [icon, by, key] of [
      ['chevron-up', -1, 'battle.up'],
      ['chevron-down', 1, 'battle.downward'],
    ] as const) {
      const b = moves.createEl('button', {
        cls: 'clickable-icon',
        attr: { 'aria-label': t(key) },
      });
      setIcon(b, icon);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.act((g) => nudge(g, c.id, by));
      });
    }
  }

  /** Under the order: a monster, a note or a written combatant joins. */
  private renderAdd(list: HTMLElement): void {
    const { t } = this.deps;
    const form = list.createEl('form', { cls: 'dnd5e-battle-add' });
    sectionHead(form, t('battle.addSection')).addClass('dnd5e-battle-section');
    const fields = form.createDiv({ cls: 'dnd5e-battle-add-fields' });
    const field = (key: 'name' | 'hp' | 'ac', label: StringKey, numeric: boolean) => {
      const input = fields.createEl('input', {
        cls: `dnd5e-battle-add-${key}`,
        attr: {
          type: numeric ? 'number' : 'text',
          ...(numeric ? { inputmode: 'numeric', min: '0' } : {}),
          placeholder: t(label),
          'aria-label': t(label),
        },
      });
      input.value = this.adding[key];
      input.addEventListener('input', () => (this.adding[key] = input.value));
    };
    field('name', 'battle.addName', false);
    field('hp', 'battle.addHp', true);
    field('ac', 'battle.addAc', true);
    const submit = fields.createEl('button', {
      cls: 'dnd5e-battle-add-button',
      attr: { type: 'submit' },
    });
    setIcon(submit.createSpan(), 'plus');
    submit.createSpan({ text: t('battle.add') });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.addTyped();
    });
  }

  private async addTyped(): Promise<void> {
    const name = this.adding.name.trim();
    if (name === '' || this.path === null) return;
    const number = (text: string) => {
      const n = Math.floor(Number(text));
      return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
    };
    const hp = number(this.adding.hp);
    const ac = number(this.adding.ac);
    const found = await this.deps.source.fighter(name, this.path);
    if (found === null && hp === null) {
      new Notice(this.deps.t('battle.unknown', { name }));
      return;
    }
    const fighter: Fighter = found ?? {
      name,
      side: 'enemy',
      pc: false,
      ac: null,
      maxHp: 1,
      initBonus: 0,
      dex: 10,
      path: null,
      monster: null,
      xp: null,
      group: name,
    };
    this.adding = { name: '', hp: '', ac: '' };
    this.add({
      ...fighter,
      maxHp: hp === null ? fighter.maxHp : Math.max(1, hp),
      ac: ac ?? fighter.ac,
    });
  }

  private conditionText(name: string, rounds: number | null): string {
    const { t } = this.deps;
    const known = (CONDITIONS as readonly string[]).includes(name);
    const label = known ? t(`battle.condition.${name as (typeof CONDITIONS)[number]}`) : name;
    return rounds === null ? label : `${label} (${rounds})`;
  }

  private renderCard(card: HTMLElement, c: Combatant): void {
    const f = this.fight;
    if (f === null) return;
    card.addClass(`is-${c.side}`);
    this.cardHead(card, f, c);
    this.cardNumbers(card, c);
    this.cardHitPoints(card, f, c);
    if (isDown(c) && !isDead(c)) this.cardSaves(card, f, c);
    this.cardConditions(card, f, c);
    this.cardChecksAndBlock(card, c);
  }

  /** The name, the side as a pill, open note and remove. */
  private cardHead(card: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    const head = card.createDiv({ cls: 'dnd5e-battle-card-head' });
    head.createDiv({ cls: 'dnd5e-battle-card-name', text: c.id });
    pill(head, t(`battle.side.${c.side}`)).addClass('dnd5e-battle-side');
    const path = c.path;
    if (path !== null) {
      const open = head.createEl('button', {
        cls: 'clickable-icon',
        attr: { 'aria-label': t('battle.openNote') },
      });
      setIcon(open, 'file-text');
      open.addEventListener('click', () => this.deps.openNote(path));
    }
    const remove = head.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-battle-remove'],
      attr: { 'aria-label': t('battle.remove') },
    });
    setIcon(remove, 'user-minus');
    remove.addEventListener('click', () => {
      this.picked = null;
      this.act((g) => removeCombatant(g, c.id));
    });
  }

  /** Hit points (the maximum as the note), temporary hit points, AC, initiative. */
  private cardNumbers(card: HTMLElement, c: Combatant): void {
    const { t } = this.deps;
    const grid = tiles(card);
    grid.addClass('dnd5e-battle-numbers');
    tile(grid, String(c.hp), t('battle.hpLabel'), `/ ${c.maxHp}`);
    tile(grid, String(c.temp), t('battle.tempLabel'));
    tile(grid, c.ac === null ? '—' : String(c.ac), t('battle.acLabel'));
    tile(grid, c.init === null ? '—' : String(c.init), t('battle.initLabel'));
  }

  /** Hit points: one number, three buttons; a downed, living character's card adds Critical hit. */
  private cardHitPoints(card: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    const hp = card.createDiv({ cls: 'dnd5e-battle-hp' });
    const input = hp.createEl('input', {
      cls: 'dnd5e-battle-amount',
      attr: {
        type: 'number',
        inputmode: 'numeric',
        min: '0',
        placeholder: t('battle.amount'),
        'aria-label': t('battle.amount'),
      },
    });
    input.value = this.amount;
    input.addEventListener('input', () => (this.amount = input.value));
    const read = () => {
      const n = Math.floor(Number(input.value));
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const act = (key: StringKey, cls: string, run: (n: number) => void) => {
      const b = hp.createEl('button', { cls, text: t(key) });
      b.addEventListener('click', () => {
        const n = read();
        if (n === 0) return;
        this.amount = '';
        run(n);
      });
    };
    act('battle.damage', 'dnd5e-battle-damage', (n) =>
      this.act((g) => {
        const result = damage(g, c.id, n);
        if (result.concentrationDc !== null) {
          new Notice(t('battle.concentrationCheck', { name: c.id, dc: result.concentrationDc }));
        }
        return result.fight;
      }),
    );
    if (c.pc && c.hp <= 0 && c.saves.fail < 3) {
      act('battle.critical', 'dnd5e-battle-critical', (n) =>
        this.act((g) => damage(g, c.id, n, true).fight),
      );
    }
    act('battle.heal', 'dnd5e-battle-heal', (n) => this.act((g) => heal(g, c.id, n)));
    act('battle.temp', 'dnd5e-battle-temp', (n) => this.act((g) => setTemp(g, c.id, n)));
  }

  private cardSaves(card: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    sectionHead(card, t('battle.deathSaves', { ok: c.saves.ok, fail: c.saves.fail })).addClass(
      'dnd5e-battle-section',
    );
    const saves = card.createDiv({ cls: 'dnd5e-battle-saves' });
    const ok = saves.createEl('button', { cls: 'dnd5e-battle-save-ok', text: t('battle.saveOk') });
    ok.addEventListener('click', () => this.act((g) => deathSave(g, c.id, true)));
    const fail = saves.createEl('button', {
      cls: 'dnd5e-battle-save-fail',
      text: t('battle.saveFail'),
    });
    fail.addEventListener('click', () => this.act((g) => deathSave(g, c.id, false)));
  }

  /** A condition as a pill button, active or not. */
  private conditionButton(parent: HTMLElement, text: string, on: boolean): HTMLElement {
    return parent.createEl('button', {
      cls: on
        ? ['dnd5e-pill', 'dnd5e-battle-condition', 'is-active']
        : ['dnd5e-pill', 'dnd5e-battle-condition'],
      text,
      attr: { 'aria-pressed': String(on) },
    });
  }

  /** Conditions: a pill per SRD condition; a duration applies to the one added next. */
  private cardConditions(card: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    sectionHead(card, t('battle.conditions')).addClass('dnd5e-battle-section');
    const duration = card.createDiv({ cls: 'dnd5e-battle-duration' });
    duration.createSpan({ text: t('battle.rounds') });
    const roundsInput = duration.createEl('input', {
      attr: {
        type: 'number',
        inputmode: 'numeric',
        min: '1',
        placeholder: '∞',
        'aria-label': t('battle.rounds'),
      },
    });
    roundsInput.value = this.rounds;
    roundsInput.addEventListener('input', () => (this.rounds = roundsInput.value));
    const chips = card.createDiv({ cls: 'dnd5e-battle-condition-chips' });
    const has = new Map(c.conditions.map((k) => [k.name, k]));
    this.conditionButton(chips, t('battle.concentration'), c.concentration).addEventListener(
      'click',
      () => this.act((g) => setConcentration(g, c.id, !c.concentration)),
    );
    for (const name of CONDITIONS) {
      const on = has.get(name);
      const chip = this.conditionButton(
        chips,
        this.conditionText(name, on?.rounds ?? null),
        on !== undefined,
      );
      chip.dataset.condition = name;
      chip.addEventListener('click', () => {
        if (on !== undefined) {
          this.act((g) => removeCondition(g, c.id, name));
          return;
        }
        const n = Math.floor(Number(roundsInput.value));
        this.rounds = '';
        this.act((g) => addCondition(g, c.id, name, Number.isFinite(n) && n > 0 ? n : null));
      });
    }
    // Conditions the GM typed into the note by hand.
    for (const k of c.conditions.filter(
      (x) => !(CONDITIONS as readonly string[]).includes(x.name),
    )) {
      this.conditionButton(chips, this.conditionText(k.name, k.rounds), true).addEventListener(
        'click',
        () => this.act((g) => removeCondition(g, c.id, k.name)),
      );
    }
  }

  /** A character's checks, then the stat block. */
  private cardChecksAndBlock(card: HTMLElement, c: Combatant): void {
    const { t, roll, checks } = this.deps;
    if (c.pc && c.path !== null && roll !== undefined && checks !== undefined) {
      const box = card.createDiv();
      void checks(c.path).then((list) => {
        if (list.length > 0) renderChecks(box, list, roll, t);
      });
    }

    const block = card.createDiv({ cls: 'dnd5e-battle-statblock' });
    const component = this.text;
    void this.deps.source.statblock(c).then((sb) => {
      if (sb === null || component === null) return;
      const shown =
        this.lang === 'de' && c.monster !== null
          ? germanBlock(germanTexts(sb, c.monster), c.id)
          : { ...sb, name: c.id };
      renderStatblock(block, shown, {
        t,
        markdown: (md, el) => MarkdownRenderer.render(this.app, md, el, c.path ?? '', component),
        spells: this.deps.spells,
        roll,
        lang: this.lang,
      });
    });
  }
}

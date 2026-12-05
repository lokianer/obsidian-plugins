// The Battle tab: a fight from an encounter note, laid out like the Monster Manual — the initiative
// order on the left, the picked combatant's card on the right (hit points, conditions, death saves,
// its stat block). Start sets the order (monsters rolled, characters typed in), Begin starts round
// 1, Next and Previous move the turn, End closes the fight; combatants join and leave mid-fight.
// Every change is written to the note's `## Combat` section, and read back from it when the tab
// opens; its moments (begins, defeated, ends) go to the session log.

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
  nextTurn,
  nudge,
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
import { baseName, restore, type Table } from '../battle/table';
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
    const { fighters, table } = await this.deps.source.load(path);
    this.fighters = fighters;
    await this.setTable(path, table);
    this.render();
  }

  /**
   * The fight a table holds; rows the note does not list are looked up by name. A running fight
   * takes in what its character notes hold now when they played since C4 (the note is then at
   * least as current as the table); a fight saved before C4 keeps the table's values.
   */
  private async setTable(path: string, table: Table | null): Promise<void> {
    this.picked = null;
    // A fight read from a note: what its character notes hold is not known.
    this.sync.forget();
    this.ended = table?.ended ?? false;
    if (table === null) {
      this.fight = null;
      return;
    }
    const fresh = setUp(this.fighters, this.deps.random);
    const known = new Set(fresh.combatants.map((c) => c.id));
    const extras = new Map<string, Fighter>();
    for (const row of table.rows) {
      if (known.has(row.id)) continue;
      const found = await this.deps.source.fighter(baseName(row.id), path);
      if (found !== null) extras.set(row.id, found);
    }
    const restored = restore(table, fresh, extras);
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
    if (fight !== restored) void this.deps.source.save(path, fight, false);
  }

  /** A combatant joins the running fight (from the Monster Manual); false when none runs. */
  add(fighter: Fighter): boolean {
    const f = this.fight;
    if (f === null || this.ended) return false;
    const { fight, id } = addFighter(f, fighter, this.deps.random);
    this.picked = id;
    this.apply(fight);
    new Notice(this.deps.t('battle.added', { name: id }));
    return true;
  }

  private get lang(): Lang {
    return this.deps.lang();
  }

  /**
   * A change to the fight: shown at once, written to the encounter note, and the player characters
   * it touched to their own notes, each as the values that changed. A fight started after one
   * ended starts from the notes, so nothing is written for it.
   */
  private apply(next: Fight, ended = false): void {
    const events = battleEvents(this.fight, next, ended, this.ended);
    if (this.path !== null && events.length > 0) this.deps.log?.(this.path, events);
    // Each against the value last written to its note, not the note's cache, which lags behind.
    const keys = new Map<string, string>();
    const players = playerChanges(this.ended ? null : this.fight, next).filter(({ after: c }) => {
      const key = noteKey(c, c.maxHp);
      if (c.path === null || !this.sync.write(c.path, key)) return false;
      keys.set(c.path, key);
      return true;
    });
    this.fight = next;
    this.ended = ended;
    this.render();
    if (this.path !== null) void this.deps.source.save(this.path, next, ended);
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
   * A character note changed: the echo of the tab's own write is let go; a change from outside
   * (its sheet, a hand edit) is taken into the running fight. Only the encounter note is written,
   * never the character's back.
   */
  adopt(path: string): void {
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
    if (this.path !== null) void this.deps.source.save(this.path, next, false);
  }

  /** A new fight, from the character notes as they are now, not as they were when shown. */
  private start(): void {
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
      button('battle.begin', 'dnd5e-battle-begin', () => this.apply(begin(f)), true, 'play');
    } else {
      header.createSpan({ cls: 'dnd5e-battle-round', text: t('battle.round', { round: f.round }) });
      const prev = header.createEl('button', {
        cls: ['clickable-icon', 'dnd5e-battle-prev'],
        attr: { 'aria-label': t('battle.previous') },
      });
      setIcon(prev, 'chevron-left');
      prev.addEventListener('click', () => {
        this.picked = null;
        this.apply(previousTurn(f));
      });
      button(
        'battle.next',
        'dnd5e-battle-next',
        () => {
          this.picked = null;
          this.apply(nextTurn(f));
        },
        true,
        'chevron-right',
      );
    }
    button('battle.end', 'dnd5e-battle-end', () => this.apply(f, true), false, 'flag');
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
    await this.deps.source.clear(path);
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
      this.apply(setInit(f, c.id, input.value.trim() === '' || !Number.isFinite(n) ? null : n));
    });
    const roll = init.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-battle-roll'],
      attr: { 'aria-label': t('battle.roll') },
    });
    setIcon(roll, 'dices');
    roll.addEventListener('click', (e) => {
      e.stopPropagation();
      this.apply(rollFor(f, c.id, this.deps.random));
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
        this.apply(nudge(f, c.id, by));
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
      this.apply(removeCombatant(f, c.id));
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

  /** Hit points: one number, three buttons. */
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
    act('battle.damage', 'dnd5e-battle-damage', (n) => {
      const result = damage(f, c.id, n);
      if (result.concentrationDc !== null) {
        new Notice(t('battle.concentrationCheck', { name: c.id, dc: result.concentrationDc }));
      }
      this.apply(result.fight);
    });
    act('battle.heal', 'dnd5e-battle-heal', (n) => this.apply(heal(f, c.id, n)));
    act('battle.temp', 'dnd5e-battle-temp', (n) => this.apply(setTemp(f, c.id, n)));
  }

  private cardSaves(card: HTMLElement, f: Fight, c: Combatant): void {
    const { t } = this.deps;
    sectionHead(card, t('battle.deathSaves', { ok: c.saves.ok, fail: c.saves.fail })).addClass(
      'dnd5e-battle-section',
    );
    const saves = card.createDiv({ cls: 'dnd5e-battle-saves' });
    const ok = saves.createEl('button', { cls: 'dnd5e-battle-save-ok', text: t('battle.saveOk') });
    ok.addEventListener('click', () => this.apply(deathSave(f, c.id, true)));
    const fail = saves.createEl('button', {
      cls: 'dnd5e-battle-save-fail',
      text: t('battle.saveFail'),
    });
    fail.addEventListener('click', () => this.apply(deathSave(f, c.id, false)));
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
      () => this.apply(setConcentration(f, c.id, !c.concentration)),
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
          this.apply(removeCondition(f, c.id, name));
          return;
        }
        const n = Math.floor(Number(roundsInput.value));
        this.rounds = '';
        this.apply(addCondition(f, c.id, name, Number.isFinite(n) && n > 0 ? n : null));
      });
    }
    // Conditions the GM typed into the note by hand.
    for (const k of c.conditions.filter(
      (x) => !(CONDITIONS as readonly string[]).includes(x.name),
    )) {
      this.conditionButton(chips, this.conditionText(k.name, k.rounds), true).addEventListener(
        'click',
        () => this.apply(removeCondition(f, c.id, k.name)),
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

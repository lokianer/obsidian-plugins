// The character sheet, layout A: name, origin and hit points at the head, the key numbers as
// tiles, the abilities with their saves and senses in a column, and tabs beside them (Actions,
// Spells, Features, Inventory, Skills, Notes, Levels). Every check, save, attack and damage is a
// dice button. A built character's numbers come from the rules engine; a hand-written note shows
// its own values. In a narrow pane the ability column becomes a row of six boxes above the tabs.
// In play the hit-point tile opens a small dialog, dots spend slots and uses, and a strip under the
// key tiles holds conditions, exhaustion, Heroic Inspiration and the rests; every change is written
// into the note and the sheet redraws from it.

import {
  ABILITIES,
  type Attack,
  exhaustionPenalty,
  type Feature,
  gainTemp,
  type GrantedSpell,
  healVitals,
  local,
  type PlayState,
  type Rules,
  type Sheet,
  type SheetFeature,
  SRD,
  type Text,
  takeDamage,
  vitalsOf,
  withVitals,
} from '@obsidian-plugins/rules';
import { Component, ItemView, setIcon, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';

import { bookTitle, readableId } from '../catalogue/books';
import type { Belongings } from '../character/inventory-note';
import { numeric } from '../character/lenient';
import type { SheetData } from '../character/note';
import { openCreation } from '../character/level-up';
import { readPlay } from '../character/play-note';
import {
  abilityCheckName,
  type Check,
  characterBonuses,
  checks,
  saveName,
  skillName,
} from '../dice/checks';
import { d20 } from '../dice/statblock';
import { en, type StringKey, type T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import type { Bonus } from '../npc/statblock';
import { spellName } from '../spells/meta';
import type { SrdSpell } from '../spells/model';
import { type HitPointChange, HitPointsModal } from './hp-modal';
import {
  type Change,
  counter,
  type Step,
  deathSaves,
  dots,
  playStrip,
  signed,
  spendPact,
  spendResource,
  spendSlots,
} from './sheet-play';
import { ABILITY_NAMES, inventoryTab, isInventoryCode } from './sheet-inventory';
import { renderSpellCard } from './spell-card';
import { checkButton, criticalOf, type RollCheck } from './statblock-dice';
import { pill, sectionHead, tile, tiles } from './ui/blocks';

export const CHARACTER_VIEW = 'dnd5e-character-sheet';

export interface CharacterSheetDeps {
  t: T;
  lang: () => Lang;
  rules: () => Rules;
  /** The spell an id names, as the resolver keys it (`srd52/…`); undefined for an unknown id. */
  spell: (id: string) => SrdSpell | undefined;
  load: (path: string) => Promise<SheetData | null>;
  roll: RollCheck;
  openNote: (path: string) => void;
  /** Calls back whenever the note at `path` changes; returns the unsubscribe. */
  onChange: (path: string, callback: () => void) => () => void;
  /** Renders a feature's Markdown text, owned by `component`. */
  render: (markdown: string, target: HTMLElement, component: Component) => void;
  /** Opens the Level up dialog for the entry at character level `at` (one past the last: a new level). */
  levelUp: (path: string, at: number) => void;
  /** Asks, then takes the last of the note's `count` levels out. */
  removeLevel: (path: string, count: number) => void;
  /** Writes a change of the play state into the note at `path`. */
  play: (path: string, change: (s: PlayState) => PlayState) => void;
  /** Opens the Short or Long rest of a built character. */
  rest: (path: string, kind: 'short' | 'long') => void;
  /** Writes a change of the inventory, coins or bonuses into the note at `path`. */
  inventory: (path: string, change: (b: Belongings) => Belongings) => void;
  /** Opens the Add item dialog for the note at `path`. */
  addItem: (path: string) => void;
  /** Opens the Coins dialog for the note at `path`. */
  coins: (path: string) => void;
  /** Asks `text` under `title`; resolves true when confirmed with `ok`. */
  confirm: (title: string, text: string, ok: string) => Promise<boolean>;
}

type RuleFeature = { record?: Text; feature: Feature };

/**
 * Every feature of the rules data with the name of the record it belongs to (none for what every
 * character gets at creation), options with their own features included.
 */
function* ruleFeatures(rules: Rules): Generator<RuleFeature> {
  const { data } = rules;
  const within = function* (
    record: Text | undefined,
    features: readonly Feature[],
  ): Generator<RuleFeature> {
    for (const feature of features) {
      yield { record, feature };
      for (const choice of feature.choices) {
        if ('options' in choice.from) yield* within(record, choice.from.options);
      }
    }
  };
  for (const owner of [data.classes, data.subclasses, data.species, data.backgrounds, data.feats]) {
    for (const entry of owner) yield* within(entry.name, entry.features);
  }
  yield* within(undefined, data.creation);
}

/** The group a spell row sits in: its key and the numbers it is cast with. */
interface Cast {
  key: string;
  dc: number | null;
  attack: number | null;
}

const TABS = ['actions', 'spells', 'features', 'inventory', 'skills', 'notes', 'levels'] as const;
type Tab = (typeof TABS)[number];

/** A length in feet; in meters (feet × 0.3) for German. */
export function feetText(feet: number, lang: Lang, t: T): string {
  const n = lang === 'de' ? String(Math.round(feet * 3) / 10).replace('.', ',') : feet;
  return t('sheet.feet', { n });
}

// The parts the sheet shares with the character builder's preview.

/**
 * The head: name, a line under it, hit points as a tile (`note` under the value: temporary hit
 * points). Returns the head and the hit-point tile.
 */
export function sheetHead(
  el: HTMLElement,
  t: T,
  name: string,
  sub: string,
  hp: string,
  note: string | null = null,
): { head: HTMLElement; hp: HTMLElement } {
  const head = el.createDiv({ cls: 'dnd5e-cs-head' });
  const who = head.createDiv({ cls: 'dnd5e-cs-who' });
  who.createDiv({ cls: 'dnd5e-cs-name', text: name });
  who.createDiv({ cls: 'dnd5e-cs-sub', text: sub });
  const box = tiles(head);
  box.addClass('dnd5e-cs-hp');
  return { head, hp: tile(box, hp, t('sheet.hp'), note).el };
}

/** The row of key numbers under the head; returns the tiles. */
export function keyTiles(el: HTMLElement, t: T, values: [string, StringKey][]): HTMLElement[] {
  const row = tiles(el);
  row.addClass('dnd5e-cs-tiles');
  return values.map(([value, label]) => tile(row, value, t(label)).el);
}

/**
 * A built character's key numbers: AC, initiative, speed, proficiency, passive Perception; a level
 * of `exhaustion` takes 2 off initiative (a D20 Test) and 5 feet off speed.
 */
export function builtTiles(sheet: Sheet, lang: Lang, t: T, exhaustion = 0): [string, StringKey][] {
  const penalty = exhaustionPenalty(exhaustion);
  return [
    [String(sheet.ac.total), 'sheet.ac'],
    [signed(sheet.initiative.total + penalty.d20), 'sheet.initiative'],
    [feetText(Math.max(0, sheet.speed + penalty.speed), lang, t), 'sheet.speed'],
    [signed(sheet.proficiency), 'sheet.proficiency'],
    [String(sheet.passive.perception), 'sheet.passive'],
  ];
}

/** The six ability boxes (name, score, modifier); `modifier` fills the last cell of box `i`. */
export function abilityColumn(
  parent: HTMLElement,
  t: T,
  sheet: Sheet,
  modifier: (box: HTMLElement, i: number, value: number) => void,
): void {
  const short = t('statblock.abilities').split(',');
  const column = parent.createDiv({ cls: 'dnd5e-cs-abilities' });
  ABILITIES.forEach((a, i) => {
    const { score, modifier: value } = sheet.abilities[a];
    const box = column.createDiv({ cls: 'dnd5e-cs-ability' });
    box.createSpan({ cls: 'dnd5e-cs-ability-name', text: short[i] ?? a.toUpperCase() });
    box.createSpan({ cls: 'dnd5e-cs-ability-score', text: String(score) });
    modifier(box, i, value);
  });
}

const SENSES: Record<string, [string, string]> = {
  darkvision: ['Darkvision', 'Dunkelsicht'],
  blindsight: ['Blindsight', 'Blindsicht'],
  tremorsense: ['Tremorsense', 'Erschütterungssinn'],
  truesight: ['Truesight', 'Wahrsicht'],
};

export class CharacterSheetView extends ItemView {
  private path: string | null = null;
  private tab: Tab = 'actions';
  private unsubscribe: (() => void) | null = null;
  /** What exhaustion takes off every d20 roll of the character drawn (0 or less). */
  private penalty = 0;
  /** The open spell card's row, `${cast.key}|${id}`; kept across redraws of the same note. */
  private openSpell: string | null = null;
  /** The card's EN/DE switch; null follows the sheet's language. */
  private cardLang: Lang | null = null;
  /** The open card's child component, owning its rendered Markdown. */
  private spellCard: Component | null = null;
  /** Draws the current tab again (a built character only). */
  private redrawTab: (() => void) | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly deps: CharacterSheetDeps,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return CHARACTER_VIEW;
  }

  getDisplayText(): string {
    return this.path === null
      ? this.deps.t('sheet.title')
      : (this.path.split('/').pop() ?? '').replace(/\.md$/, '');
  }

  getIcon(): string {
    return 'scroll-text';
  }

  getState(): Record<string, unknown> {
    return { ...super.getState(), path: this.path };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const path = (state as { path?: unknown } | null)?.path;
    const next = typeof path === 'string' ? path : null;
    if (next !== this.path) {
      this.openSpell = null;
      this.cardLang = null;
      // Another note opens at the top; `refresh` keeps this offset.
      this.contentEl.scrollTop = 0;
    }
    this.path = next;
    this.unsubscribe?.();
    this.unsubscribe =
      this.path === null ? null : this.deps.onChange(this.path, () => void this.refresh());
    await super.setState(state, result);
    await this.refresh();
  }

  async onOpen(): Promise<void> {
    await this.refresh();
  }

  async onClose(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    return Promise.resolve();
  }

  private async refresh(): Promise<void> {
    const data = this.path === null ? null : await this.deps.load(this.path);
    // A redraw (a slot spent, the note edited) keeps where the sheet is scrolled to.
    const top = this.contentEl.scrollTop;
    this.draw(data);
    this.contentEl.scrollTop = top;
  }

  private draw(data: SheetData | null): void {
    const el = this.contentEl;
    this.dropSpellCard();
    this.redrawTab = null;
    el.empty();
    el.addClass('dnd5e-cs');
    const { t } = this.deps;
    if (data === null) {
      el.createDiv({ cls: 'dnd5e-cs-empty', text: t('sheet.none') });
      return;
    }
    if (data.sheet === null) this.drawHandWritten(el, data);
    else this.drawBuilt(el, data, data.sheet);
  }

  // ---- names and checks ----

  private lang(): Lang {
    return this.deps.lang();
  }

  /** A rules id's display name: a class, subclass, species, background, feat, skill, tool, language or item. */
  private nameOf(id: string): string {
    const r = this.deps.rules();
    const named =
      r.subclass(id) ??
      r.feat(id) ??
      r.class(id) ??
      r.species(id) ??
      r.background(id) ??
      r.armor(id) ??
      r.weapon(id) ??
      r.tool(id) ??
      r.language(id);
    if (named !== undefined) return local(named.name, this.lang());
    if (r.skill(id) !== undefined) return skillName(id.replace(/-/g, '_'), this.lang());
    const option = this.optionName(id);
    if (option !== undefined) return local(option, this.lang());
    return ABILITY_NAMES[id]?.[this.lang() === 'de' ? 1 : 0] ?? id;
  }

  /** The name of an option id (a divine order, a fighting style, …) in any choice of the rules. */
  private optionName(id: string): Text | undefined {
    for (const { feature } of ruleFeatures(this.deps.rules())) {
      for (const choice of feature.choices) {
        if ('options' in choice.from) {
          const found = choice.from.options.find((o) => o.id === id);
          if (found !== undefined) return found.name;
        }
      }
    }
    return undefined;
  }

  /**
   * A code of `sheet.missing` in words: a choice as its record's name and its own, with its level
   * when it belongs to one; any other code as it is.
   */
  private missingName(code: string): string {
    const lang = this.lang();
    const level = /^level (\d+): (.+)$/.exec(code);
    const key = level === null ? code : level[2]!;
    const cut = key.lastIndexOf('/');
    const [featureId, choiceId] = [key.slice(0, cut), key.slice(cut + 1)];
    let what = key;
    for (const { record, feature } of ruleFeatures(this.deps.rules())) {
      const choice = feature.id === featureId && feature.choices.find((c) => c.id === choiceId);
      if (choice) {
        const [owner, own] = [local(record ?? feature.name, lang), local(choice.name, lang)];
        what = owner === own ? own : `${owner} · ${own}`;
        break;
      }
    }
    return level === null ? what : this.deps.t('sheet.missingAt', { n: level[1]!, what });
  }

  private check(who: string, name: string, english: string, formula: string, d20Roll: boolean) {
    const check: Check = {
      name,
      label: `${who}: ${name}`,
      subject: `${who} rolls ${english}`,
      formula,
      d20: d20Roll,
    };
    return check;
  }

  private rollButton(parent: HTMLElement, text: string, check: Check): HTMLElement {
    return checkButton(parent, text, check, this.deps.roll, this.deps.t);
  }

  /**
   * A d20 roll's button: it rolls `bonus` less what exhaustion takes off and shows that total, or
   * `bonus` itself when `keep` (an ability box shows the modifier, not the roll). An attack's
   * `critical` is the damage a natural 20 offers.
   */
  private d20Button(
    parent: HTMLElement,
    who: string,
    name: string,
    english: string,
    bonus: number,
    keep = false,
    critical?: Check,
  ): HTMLElement {
    const total = bonus + this.penalty;
    const check = this.check(who, name, english, d20(total), true);
    const button = this.rollButton(
      parent,
      signed(keep ? bonus : total),
      critical === undefined ? check : { ...check, critical },
    );
    this.lowered(button);
    return button;
  }

  /** Marks a number exhaustion lowers, with the amount as its tooltip. */
  private lowered(el: HTMLElement): void {
    if (this.penalty >= 0) return;
    el.addClass('is-lowered');
    el.setAttr('title', this.deps.t('sheet.lowered', { n: signed(this.penalty) }));
  }

  /** The initiative and speed tiles (second and third key tile) lowered by exhaustion. */
  private lowerTiles(keys: HTMLElement[], exhaustion: number): void {
    if (exhaustion <= 0) return;
    this.lowered(keys[1]!);
    keys[2]?.addClass('is-lowered');
  }

  // ---- play ----

  private play(path: string, change: Change): void {
    this.deps.play(path, change);
  }

  /**
   * The play state's parts every sheet shows: hit points in the head (the tile opens the dialog),
   * the death saves under them, unreadable keys. Returns the state, for the strip and the tabs.
   */
  private drawPlay(el: HTMLElement, data: SheetData, sub: string, max: number | null): PlayState {
    const { t } = this.deps;
    const { state, problems } = readPlay(data.frontmatter);
    this.penalty = exhaustionPenalty(state.exhaustion).d20;
    const change = (c: Change) => this.play(data.path, c);
    const current = max === null ? 0 : vitalsOf(state, max).hp;
    const { head, hp } = sheetHead(
      el,
      t,
      data.name,
      sub,
      max === null ? '—' : `${current} / ${max}`,
      state.temp > 0 ? t('sheet.hpTempNote', { n: state.temp }) : null,
    );
    if (max !== null) {
      hp.addClass('dnd5e-cs-hp-edit');
      hp.setAttr('role', 'button');
      hp.setAttr('tabindex', '0');
      hp.setAttr('aria-label', t('sheet.hpEdit'));
      const down = current === 0 && state.deathSaves.failure < 3;
      const open = () => this.hitPoints(data, max, down);
      hp.addEventListener('click', open);
      hp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        open();
      });
      deathSaves(head, t, state, current, change);
    }
    if (problems.length > 0) {
      el.createDiv({
        cls: 'dnd5e-cs-warning',
        text: t('sheet.playUnreadable', { what: problems.join(', ') }),
      });
    }
    return state;
  }

  private hitPoints(data: SheetData, max: number, down: boolean): void {
    const apply: Record<HitPointChange, (s: PlayState, n: number) => PlayState> = {
      damage: (s, n) => withVitals(s, takeDamage(vitalsOf(s, max), n)),
      critical: (s, n) => withVitals(s, takeDamage(vitalsOf(s, max), n, true)),
      heal: (s, n) => withVitals(s, healVitals(vitalsOf(s, max), n)),
      temp: (s, n) => withVitals(s, gainTemp(vitalsOf(s, max), n)),
    };
    new HitPointsModal(this.app, {
      t: this.deps.t,
      title: `${data.name} · ${this.deps.t('sheet.hp')}`,
      down,
      submit: (kind, amount) => this.play(data.path, (s) => apply[kind](s, amount)),
    }).open();
  }

  private strip(el: HTMLElement, data: SheetData, state: PlayState, built: boolean): void {
    playStrip(
      el,
      this.deps.t,
      state,
      (n) => this.speed(n),
      (c) => this.play(data.path, c),
      built ? (kind) => this.deps.rest(data.path, kind) : null,
    );
  }

  private damageType(type: string): string {
    const key = `sheet.damage.${type}`;
    return key in en ? this.deps.t(key as StringKey) : type;
  }

  private speed(feet: number): string {
    return feetText(feet, this.lang(), this.deps.t);
  }

  // ---- a built character ----

  private drawBuilt(el: HTMLElement, data: SheetData, sheet: Sheet): void {
    const { t } = this.deps;
    const character = data.character!;
    const classes = sheet.classes
      .map((c) => {
        const sub = c.subclass === null ? '' : ` (${this.nameOf(c.subclass)})`;
        return `${this.nameOf(c.id)} ${c.level}${sub}`;
      })
      .join(' / ');
    const state = this.drawPlay(
      el,
      data,
      [this.nameOf(character.species), classes, character.rules].join(' · '),
      sheet.hp.total,
    );
    // What the inventory gets wrong shows in words on the Inventory tab.
    const missing = sheet.missing.filter((code) => !isInventoryCode(code));
    if (missing.length > 0) {
      const warning = el.createDiv({
        cls: 'dnd5e-cs-warning',
        text: t('sheet.missing', { what: missing.map((m) => this.missingName(m)).join(', ') }),
      });
      // A creation choice the data gained after the note was built: made by choosing level 1 again.
      if (character.rules === '2024' && openCreation(character, this.deps.rules()).length > 0) {
        const choose = warning.createEl('button', {
          cls: 'dnd5e-cs-choose-missing',
          text: t('sheet.chooseMissing'),
        });
        choose.addEventListener('click', () => this.deps.levelUp(data.path, 1));
      }
    }
    if (sheet.unknown.length > 0) {
      el.createDiv({
        cls: 'dnd5e-cs-warning',
        text: t('sheet.unknown', { what: sheet.unknown.join(', ') }),
      });
    }
    const keys = keyTiles(el, t, builtTiles(sheet, this.lang(), t, state.exhaustion));
    this.lowerTiles(keys, state.exhaustion);
    this.strip(el, data, state, true);
    const body = el.createDiv({ cls: 'dnd5e-cs-body' });
    this.side(body.createDiv({ cls: 'dnd5e-cs-side' }), data.name, sheet);
    const main = body.createDiv({ cls: 'dnd5e-cs-main' });
    const bar = main.createDiv({ cls: 'dnd5e-cs-tabs' });
    const content = main.createDiv({ cls: 'dnd5e-cs-tab' });
    const show = () => {
      content.empty();
      for (const p of Array.from(bar.children)) {
        p.toggleClass('is-active', (p as HTMLElement).dataset.tab === this.tab);
      }
      this.drawTab(content, data, sheet, state);
    };
    this.redrawTab = show;
    for (const tab of TABS) {
      const p = pill(bar, t(`sheet.tab.${tab}`), tab === this.tab);
      p.dataset.tab = tab;
      p.setAttr('role', 'button');
      p.addEventListener('click', () => {
        this.tab = tab;
        show();
      });
    }
    show();
  }

  private side(el: HTMLElement, who: string, sheet: Sheet): void {
    const { t } = this.deps;
    const lang = this.lang();
    abilityColumn(el, t, sheet, (box, i, modifier) => {
      this.d20Button(
        box,
        who,
        abilityCheckName(i, lang),
        abilityCheckName(i, 'en'),
        modifier,
        true,
      ).addClass('dnd5e-cs-ability-mod');
    });
    sectionHead(el, t('sheet.saves'));
    const saves = el.createDiv({ cls: 'dnd5e-cs-saves' });
    for (const a of ABILITIES) {
      const save = sheet.saves[a];
      const row = saves.createDiv({
        cls: save.proficient ? 'dnd5e-cs-save is-proficient' : 'dnd5e-cs-save',
      });
      row.createSpan({ cls: 'dnd5e-cs-save-name', text: this.nameOf(a) });
      this.d20Button(row, who, saveName(a, lang), saveName(a, 'en'), save.total);
    }
    if (sheet.senses.length > 0) {
      sectionHead(el, t('sheet.senses'));
      const senses = el.createDiv({ cls: 'dnd5e-cs-senses' });
      for (const s of sheet.senses) {
        const name = SENSES[s.id]?.[lang === 'de' ? 1 : 0] ?? s.id;
        senses.createDiv({ text: `${name} ${this.speed(s.range)}` });
      }
    }
  }

  private drawTab(el: HTMLElement, data: SheetData, sheet: Sheet, state: PlayState): void {
    this.dropSpellCard();
    if (this.tab === 'actions') this.actions(el, data, sheet, state);
    else if (this.tab === 'spells') {
      this.spells(el, data, sheet, state);
      // A spell no longer held forgets its open card, so it does not reopen when it returns.
      if (this.spellCard === null) this.openSpell = null;
    } else if (this.tab === 'features') this.features(el, sheet);
    else if (this.tab === 'inventory') this.inventory(el, data, sheet);
    else if (this.tab === 'skills') this.skills(el, data.name, sheet);
    else if (this.tab === 'notes') this.notes(el, data);
    else this.levels(el, data, sheet);
  }

  /** An attack's row: its to-hit roll, carrying the doubled damage a natural 20 offers, its damage. */
  private attackRow(el: HTMLElement, who: string, attack: Attack): void {
    const { t } = this.deps;
    const row = el.createDiv({ cls: 'dnd5e-cs-attack' });
    const name = local(attack.name, this.lang());
    row.createSpan({ cls: 'dnd5e-cs-attack-name', text: name });
    const label = `${name} · ${t('dice.damage')}`;
    const damage: Check = {
      ...this.check(who, label, `${name} damage`, attack.damage, false),
      damage: true,
    };
    this.d20Button(row, who, name, name, attack.toHit.total, false, criticalOf(damage, t));
    this.rollButton(row, attack.damage, damage);
    row.createSpan({ cls: 'dnd5e-cs-attack-type', text: this.damageType(attack.type) });
  }

  private actions(el: HTMLElement, data: SheetData, sheet: Sheet, state: PlayState): void {
    const { t } = this.deps;
    const who = data.name;
    if (sheet.attacks.length > 0) {
      sectionHead(el, t('sheet.attacks'));
      for (const attack of sheet.attacks) this.attackRow(el, who, attack);
    }
    if (sheet.resources.length > 0) {
      sectionHead(el, t('sheet.resources'));
      for (const r of sheet.resources) {
        const row = el.createDiv({ cls: 'dnd5e-cs-resource' });
        const name = local(r.name, this.lang());
        row.createSpan({ cls: 'dnd5e-cs-resource-name', text: name });
        const rest = t(r.recharge === 'short' ? 'sheet.rest.short' : 'sheet.rest.long');
        const uses = t('sheet.uses', { n: r.uses, rest });
        row.createSpan({
          cls: 'dnd5e-cs-resource-uses',
          text: r.die === null ? uses : `${uses} · ${r.die}`,
        });
        const used = Math.min(r.uses, state.spent.resources[r.id] ?? 0);
        const set = (step: Step) => this.play(data.path, spendResource(r.id, step));
        const box = row.createSpan({ cls: 'dnd5e-cs-uses' });
        if (r.uses > 10) counter(box, t, r.uses, used, set);
        else dots(box, t, name, r.uses, used, set);
      }
    }
    if (sheet.hitDice.length > 0) {
      const row = el.createDiv({ cls: 'dnd5e-cs-hit-dice' });
      row.createSpan({ cls: 'dnd5e-cs-resource-name', text: t('sheet.hitDice') });
      const pools = sheet.hitDice.map(({ die, count }) => {
        const left = Math.max(0, count - (state.spent.hitDice[die] ?? 0));
        return `${left} / ${count} d${die}`;
      });
      row.createSpan({ cls: 'dnd5e-cs-hit-dice-pools', text: pools.join(' · ') });
    }
    for (const s of sheet.spellcasting) {
      el.createDiv({
        cls: 'dnd5e-cs-casting',
        text: t('sheet.spellcasting', {
          class: this.nameOf(s.class),
          dc: s.dc,
          attack: signed(s.attack + this.penalty),
        }),
      });
    }
  }

  private spells(el: HTMLElement, data: SheetData, sheet: Sheet, state: PlayState): void {
    const { t } = this.deps;
    if (sheet.spellcasting.length === 0 && sheet.granted.length === 0) {
      el.createDiv({ cls: 'dnd5e-cs-muted', text: t('sheet.noSpells') });
      return;
    }
    if (sheet.slots.length > 0) sectionHead(el, t('sheet.slots'));
    sheet.slots.forEach((count, i) => {
      const label = t('sheet.slotLevel', { n: i + 1 });
      this.slotRow(el, label, label, count, state.spent.slots[i] ?? 0, (step) =>
        this.play(data.path, spendSlots(i + 1, step)),
      );
    });
    if (sheet.pact !== null) {
      const label = t('sheet.pact', { n: sheet.pact.level });
      sectionHead(el, label);
      this.slotRow(el, '', label, sheet.pact.count, state.spent.pact, (step) =>
        this.play(data.path, spendPact(step)),
      );
    }
    // One group per spellcasting class: its DC and attack, its spells, a wizard's spellbook apart.
    for (const s of sheet.spellcasting) {
      const group = el.createDiv({ cls: 'dnd5e-cs-spell-group' });
      group.createDiv({ cls: 'dnd5e-cs-spell-class', text: this.nameOf(s.class) });
      const row = tiles(group);
      row.addClass('dnd5e-cs-spells');
      tile(row, String(s.dc), t('sheet.dc'));
      this.lowered(tile(row, signed(s.attack + this.penalty), t('sheet.spellAttack')).el);
      const cast: Cast = { key: s.class, dc: s.dc, attack: s.attack };
      this.knownSpells(group, s.known, cast, data.name);
      if (s.book.length > 0) {
        const book = group.createDiv({ cls: 'dnd5e-cs-spellbook' });
        sectionHead(book, t('sheet.spellbook'));
        for (const id of s.book) {
          this.spellRow(book, id, { ...cast, key: `${s.class}/book` }, data.name);
        }
      }
      group.createDiv({
        cls: 'dnd5e-cs-muted',
        text: t('sheet.spellList', { class: this.nameOf(s.class), list: this.nameOf(s.list) }),
      });
    }
    this.grantedSpells(el, sheet.granted, data.name);
  }

  /**
   * The spells a subclass, species or feat keeps prepared: one group per record and ability, its
   * DC and attack in its head, the spells by level.
   */
  private grantedSpells(el: HTMLElement, granted: readonly GrantedSpell[], who: string): void {
    if (granted.length === 0) return;
    const { t, spell } = this.deps;
    sectionHead(el, t('sheet.alwaysPrepared')).addClass('dnd5e-cs-granted-head');
    const groups = new Map<string, GrantedSpell[]>();
    for (const g of granted) {
      const key = `${g.from}|${g.dc}|${g.attack}`;
      groups.set(key, [...(groups.get(key) ?? []), g]);
    }
    for (const [key, spells] of groups) {
      const { from, dc, attack } = spells[0]!;
      const group = el.createDiv({ cls: 'dnd5e-cs-granted' });
      const numbers =
        dc === null || attack === null
          ? []
          : [
              `${t('sheet.dc')} ${dc}`,
              `${t('sheet.spellAttack')} ${signed(attack + this.penalty)}`,
            ];
      group.createDiv({
        cls: 'dnd5e-cs-granted-from',
        text: [this.nameOf(from), ...numbers].join(' · '),
      });
      const level = (id: string) => spell(id)?.level ?? 10;
      const ids = spells.map((s) => s.id).sort((a, b) => level(a) - level(b));
      for (const id of ids) this.spellRow(group, id, { key: `granted:${key}`, dc, attack }, who);
    }
  }

  /** The chosen cantrips and spells, grouped by spell level; unknown ids last. */
  private knownSpells(el: HTMLElement, ids: readonly string[], cast: Cast, who: string): void {
    const { t, spell } = this.deps;
    const groups = new Map<number, string[]>();
    for (const id of ids) {
      const level = spell(id)?.level ?? -1;
      groups.set(level, [...(groups.get(level) ?? []), id]);
    }
    const heads = (level: number) =>
      level === 0
        ? t('sheet.cantrips')
        : level < 0
          ? t('sheet.spells')
          : t('sheet.slotLevel', { n: level });
    // Cantrips first, then level by level, unknown ids last.
    const order = [...groups.keys()].sort((a, b) => (a < 0 ? 1 : b < 0 ? -1 : a - b));
    for (const level of order) {
      sectionHead(el, heads(level));
      for (const id of groups.get(level)!) this.spellRow(el, id, cast, who);
    }
  }

  /**
   * A spell's row. A known spell's row is a button that opens its card under it (one card at a
   * time, also when one id is listed twice) and closes it again; an id no spell index knows is its
   * readable id, nothing to open.
   */
  private spellRow(el: HTMLElement, id: string, cast: Cast, who: string): void {
    const spell = this.deps.spell(id);
    const row = el.createDiv({ cls: 'dnd5e-cs-spell' });
    if (spell === undefined) {
      row.setText(readableId(id));
      return;
    }
    const name = spellName(spell, this.lang());
    const key = `${cast.key}|${id}`;
    const open = this.openSpell === key && this.spellCard === null;
    setIcon(row.createSpan({ cls: 'dnd5e-cs-spell-chevron' }), 'chevron-right');
    row.appendText(name);
    row.dataset.spell = key;
    row.setAttr('role', 'button');
    row.setAttr('tabindex', '0');
    row.setAttr('aria-expanded', String(open));
    row.setAttr('aria-label', this.deps.t('sheet.spellCard', { spell: name }));
    row.addEventListener('click', () => this.toggleSpell(key, false));
    row.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      this.toggleSpell(key, true);
    });
    if (open) this.spellCardUnder(el, spell, cast, who);
  }

  /**
   * Opens the row's card, or closes it when open. The redrawn row stays where it was on screen (a
   * card above it may have closed), or is scrolled into view when the sheet cannot scroll that far.
   * From the keyboard it gets the focus back; a click or tap leaves it, so no focus ring shows.
   */
  private toggleSpell(key: string, keyboard: boolean): void {
    const before = this.spellRowOf(key)?.getBoundingClientRect().top;
    this.openSpell = this.openSpell === key ? null : key;
    this.redrawTab?.();
    const row = this.spellRowOf(key);
    if (row === undefined) return;
    const view = this.contentEl;
    if (before !== undefined) view.scrollTop += row.getBoundingClientRect().top - before;
    const [shown, frame] = [row.getBoundingClientRect(), view.getBoundingClientRect()];
    if (shown.top < frame.top || shown.bottom > frame.bottom)
      row.scrollIntoView({ block: 'nearest' });
    if (keyboard) row.focus();
  }

  /** The drawn row of a spell key. */
  private spellRowOf(key: string): HTMLElement | undefined {
    const rows = this.contentEl.querySelectorAll<HTMLElement>('.dnd5e-cs-spell[role=button]');
    return [...rows].find((r) => r.dataset.spell === key);
  }

  /**
   * Under a spell's row: the character's numbers for it, then the spellbook's card, its Markdown
   * owned by a child component.
   */
  private spellCardUnder(el: HTMLElement, spell: SrdSpell, cast: Cast, who: string): void {
    const component = this.addChild(new Component());
    this.spellCard = component;
    const box = el.createDiv({ cls: 'dnd5e-cs-spell-card' });
    this.castLine(box, spell, cast, who);
    const card = box.createDiv({ cls: 'dnd5e-spells-card' });
    renderSpellCard(card, spell, {
      t: this.deps.t,
      lang: this.cardLang ?? this.lang(),
      render: (markdown, target) => this.deps.render(markdown, target, component),
      openNote: this.deps.openNote,
      switchLang: (lang) => {
        this.cardLang = lang;
        this.redrawTab?.();
      },
    });
  }

  /**
   * The group's save DC with the save the spell asks for, and its spell attack as a roll (lowered
   * by exhaustion); nothing for a group without an ability or a spell with neither.
   */
  private castLine(el: HTMLElement, spell: SrdSpell, cast: Cast, who: string): void {
    if (cast.dc === null) return;
    const { t } = this.deps;
    const lang = this.lang();
    const line = el.createDiv({ cls: 'dnd5e-cs-spell-cast' });
    if (spell.save !== null) {
      line.createSpan({ text: `${t('sheet.dc')} ${cast.dc} · ${saveName(spell.save, lang)}` });
    }
    if (spell.attack !== null && cast.attack !== null) {
      const attack = t('sheet.spellAttack');
      line.createSpan({ text: attack });
      const name = `${spellName(spell, lang)} · ${attack}`;
      this.d20Button(line, who, name, `${spell.name} attack`, cast.attack);
    }
    if (line.childElementCount === 0) line.remove();
  }

  /** Unloads the open card's component; its element goes with the redraw. */
  private dropSpellCard(): void {
    if (this.spellCard === null) return;
    this.removeChild(this.spellCard);
    this.spellCard = null;
  }

  /** A row of slot dots under `label` (none for pact slots, which have their head); `name` for screen readers. */
  private slotRow(
    el: HTMLElement,
    label: string,
    name: string,
    count: number,
    used: number,
    set: (step: Step) => void,
  ): void {
    const row = el.createDiv({ cls: 'dnd5e-cs-slots' });
    if (label !== '') row.createSpan({ cls: 'dnd5e-cs-slots-label', text: label });
    dots(row, this.deps.t, name, count, Math.min(count, used), set, 'dnd5e-cs-slot');
  }

  /** One group per record, a book's named under its head; each feature opens its text. */
  private features(el: HTMLElement, sheet: Sheet): void {
    const groups = new Map<string, SheetFeature[]>();
    for (const f of sheet.features) groups.set(f.from, [...(groups.get(f.from) ?? []), f]);
    for (const [from, features] of groups) {
      const group = el.createDiv({ cls: 'dnd5e-cs-feature-group' });
      sectionHead(group, this.nameOf(from));
      const source = features[0]!.source;
      if (source !== SRD) {
        group.createDiv({
          cls: 'dnd5e-cs-muted dnd5e-cs-feature-book',
          text: bookTitle(source, this.lang()),
        });
      }
      for (const f of features) this.feature(group, f);
    }
    el.createDiv({ cls: 'dnd5e-cs-muted dnd5e-cs-attribution', text: this.deps.t('sheet.srd') });
  }

  /**
   * A feature: its name, marked when part of its effect is not calculated, then its text; a book's
   * text is a summary.
   */
  private feature(el: HTMLElement, f: SheetFeature): void {
    const { t } = this.deps;
    const item = el.createEl('details', { cls: 'dnd5e-cs-feature' });
    const summary = item.createEl('summary', { text: local(f.name, this.lang()) });
    if (f.partial) {
      summary.createSpan({
        cls: 'dnd5e-cs-partial',
        text: t('sheet.partial'),
        attr: { 'aria-label': t('sheet.partialHint'), title: t('sheet.partialHint') },
      });
    }
    this.deps.render(
      local(f.text, this.lang()),
      item.createDiv({ cls: 'dnd5e-cs-feature-text' }),
      this,
    );
    if (f.source !== SRD) {
      item.createDiv({ cls: 'dnd5e-cs-muted dnd5e-cs-library-hint', text: t('sheet.libraryHint') });
    }
  }

  /** The Inventory tab; `sheet` null for a hand-written note. */
  private inventory(el: HTMLElement, data: SheetData, sheet: Sheet | null): void {
    const { path, frontmatter } = data;
    const written = (frontmatter.abilities as Record<string, unknown> | undefined)?.str;
    inventoryTab(
      el,
      {
        t: this.deps.t,
        lang: this.lang(),
        rules: this.deps.rules(),
        render: this.deps.render,
        component: this,
        change: (change) => this.deps.inventory(path, change),
        addItem: () => this.deps.addItem(path),
        coins: () => this.deps.coins(path),
        confirm: this.deps.confirm,
      },
      frontmatter,
      sheet,
      sheet?.abilities.str.score ?? numeric(written) ?? null,
    );
  }

  private skills(el: HTMLElement, who: string, sheet: Sheet): void {
    const { t } = this.deps;
    const lang = this.lang();
    const short = t('statblock.abilities').split(',');
    const rows = this.deps
      .rules()
      .data.skills.map((s) => ({ s, name: skillName(s.id.replace(/-/g, '_'), lang) }))
      .sort((a, b) => a.name.localeCompare(b.name, lang));
    for (const { s, name } of rows) {
      const value = sheet.skills[s.id];
      if (value === undefined) continue;
      const rank =
        value.rank === 2
          ? 'expertise'
          : value.rank === 1
            ? 'proficient'
            : value.rank === 0.5
              ? 'half'
              : '';
      const row = el.createDiv({
        cls: rank === '' ? 'dnd5e-cs-skill' : `dnd5e-cs-skill is-${rank}`,
      });
      const marker = row.createSpan({ cls: 'dnd5e-cs-rank' });
      if (rank !== '') marker.setAttr('aria-label', t(`sheet.rank.${rank}`));
      row.createSpan({ cls: 'dnd5e-cs-skill-name', text: name });
      row.createSpan({
        cls: 'dnd5e-cs-skill-ability',
        text: short[ABILITIES.indexOf(s.ability)] ?? s.ability,
      });
      this.d20Button(row, who, name, skillName(s.id.replace(/-/g, '_'), 'en'), value.total);
    }
  }

  private notes(el: HTMLElement, data: SheetData): void {
    const { t } = this.deps;
    el.createDiv({ cls: 'dnd5e-cs-muted', text: t('sheet.notesHint') });
    const button = el.createEl('button', { cls: 'dnd5e-cs-open-note', text: t('sheet.openNote') });
    button.addEventListener('click', () => this.deps.openNote(data.path));
  }

  private levels(el: HTMLElement, data: SheetData, sheet: Sheet): void {
    const { t } = this.deps;
    const levels = data.character?.levels ?? [];
    // The dialogs build 2024 characters only (C7 brings 2014).
    const editable = data.character?.rules === '2024';
    if (editable) {
      const up = el.createEl('button', {
        cls: 'mod-cta dnd5e-cs-level-up',
        text: t('sheet.levelUp'),
      });
      up.disabled = levels.length >= 20;
      up.addEventListener('click', () => this.deps.levelUp(data.path, levels.length + 1));
    }
    levels.forEach((entry, i) => {
      const row = el.createDiv({ cls: 'dnd5e-cs-level' });
      row.createSpan({ cls: 'dnd5e-cs-level-number', text: String(i + 1) });
      row.createSpan({ cls: 'dnd5e-cs-level-class', text: this.nameOf(entry.class) });
      const hp = sheet.hp.sources.find((s) => s.label === `level-${i + 1}`)?.value;
      if (hp !== undefined) {
        row.createSpan({ cls: 'dnd5e-cs-level-hp', text: t('sheet.levelHp', { n: hp }) });
      }
      const chosen = Object.values(entry.choices)
        .flat()
        .map((id) => {
          const spell = this.deps.spell(id);
          return spell === undefined ? this.nameOf(id) : spellName(spell, this.lang());
        });
      if (chosen.length > 0) {
        row.createSpan({ cls: 'dnd5e-cs-level-choices', text: chosen.join(', ') });
      }
      if (!editable) return;
      const tools = row.createSpan({ cls: 'dnd5e-cs-level-tools' });
      const again = tools.createEl('button', {
        cls: 'dnd5e-cs-choose-again',
        text: t('sheet.chooseAgain'),
      });
      again.addEventListener('click', () => this.deps.levelUp(data.path, i + 1));
      if (i === levels.length - 1 && levels.length > 1) {
        const remove = tools.createEl('button', {
          cls: 'mod-warning dnd5e-cs-remove-level',
          text: t('sheet.removeLevel'),
        });
        remove.addEventListener('click', () => this.deps.removeLevel(data.path, levels.length));
      }
    });
  }

  // ---- a hand-written note ----

  private drawHandWritten(el: HTMLElement, data: SheetData): void {
    const fm = data.frontmatter;
    const num = (v: unknown) => (typeof v === 'number' ? v : null);
    const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
    const level = num(fm.level);
    const sub = str(fm.subclass) === '' ? '' : ` (${str(fm.subclass)})`;
    const origin = [str(fm.race ?? fm.species), `${str(fm.class)} ${level ?? ''}`.trim() + sub];
    const hp = num(fm.hp);
    const state = this.drawPlay(
      el,
      data,
      origin.filter((p) => p !== '').join(' · '),
      hp === null ? null : Math.max(0, hp),
    );
    const penalty = exhaustionPenalty(state.exhaustion);
    const initiative = num(fm.initiative);
    const speed = num(fm.speed);
    const passive = num(fm.passive_perception);
    const keys = keyTiles(el, this.deps.t, [
      [str(fm.ac) || '—', 'sheet.ac'],
      [initiative === null ? '—' : signed(initiative + penalty.d20), 'sheet.initiative'],
      [speed === null ? '—' : this.speed(Math.max(0, speed + penalty.speed)), 'sheet.speed'],
      [
        level === null ? '—' : signed(2 + Math.floor((Math.max(1, level) - 1) / 4)),
        'sheet.proficiency',
      ],
      [passive === null ? '—' : String(passive), 'sheet.passive'],
    ]);
    this.lowerTiles(keys, state.exhaustion);
    this.strip(el, data, state, false);
    el.createDiv({ cls: 'dnd5e-cs-hand-written', text: this.deps.t('sheet.handWritten') });
    const { saves, skills } = characterBonuses(fm, null);
    const list = (head: StringKey, bonuses: Bonus[], kind: 'saves' | 'skills') => {
      if (bonuses.length === 0) return;
      sectionHead(el, this.deps.t(head));
      for (const b of bonuses) {
        const less = { ...b, bonus: b.bonus + this.penalty };
        const one = {
          saves: kind === 'saves' ? [less] : [],
          skills: kind === 'skills' ? [less] : [],
        };
        const [check] = checks(data.name, one, this.lang());
        if (check === undefined) continue;
        const row = el.createDiv({ cls: kind === 'saves' ? 'dnd5e-cs-save' : 'dnd5e-cs-skill' });
        row.createSpan({
          cls: `dnd5e-cs-${kind === 'saves' ? 'save' : 'skill'}-name`,
          text: check.name,
        });
        const button = this.rollButton(row, signed(less.bonus), check);
        if (this.penalty < 0) button.addClass('is-lowered');
      }
    };
    list('sheet.saves', saves, 'saves');
    list('sheet.tab.skills', skills, 'skills');
    sectionHead(el, this.deps.t('sheet.tab.inventory'));
    this.inventory(el, data, null);
  }
}

// The Short and Long rest dialogs of the character sheet. A Short Rest rolls Hit Point Dice one at
// a time (each line `d10: 6 + 2 = 8`) and lists what returns; a Long Rest lists what returns and,
// for a 2024 character, the choices a Long Rest lets it change (prepared spells, weapon mastery)
// drawn as in the Level up dialog. Finish hands the rest as a play change, and the changed choices,
// over to be written; the note itself is never touched here.

import {
  type Character,
  type ChoiceSlot,
  hitDieHealing,
  local,
  longRest,
  type PlayState,
  restOptions,
  type Rules,
  type Sheet,
  shortRest,
  vitalsOf,
} from '@obsidian-plugins/rules';
import { type App, Modal, Notice, setIcon } from 'obsidian';

import type { T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import type { SrdSpell } from '../spells/model';
import { drawSlot, type SlotDeps, slotName } from './choice-slots';
import { sectionHead } from './ui/blocks';

export interface RestDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  /** The spells a spell choice offers. */
  spells: readonly SrdSpell[];
  /** The spell a held id names, keyed as `spells` keys it (`heldSpell`). */
  spell: (id: string) => SrdSpell | undefined;
  /** The note's name, for the title. */
  name: string;
  sheet: Sheet;
  /** The play state as the note stands now. */
  state: PlayState;
  /** The character as its note stands now. */
  character: Character;
  kind: 'short' | 'long';
  /** One roll of a die with this many sides. */
  rollDie: (sides: number) => number;
  /**
   * Writes the rest, run against the sheet as the note stands when it is written, and the changed
   * Long Rest choices (by slot key); the dialog closes once done.
   */
  save: (rest: RestChange, choices: Record<string, string[]>) => Promise<void>;
}

/** A rest as a play change against a sheet. */
export type RestChange = (s: PlayState, sheet: Sheet) => PlayState;

interface Rolled {
  die: number;
  roll: number;
  healing: number;
}

const sameValues = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

export class RestModal extends Modal {
  /** The Hit Point Dice rolled so far on a Short Rest. */
  private readonly rolls: Rolled[] = [];
  /** The whole list per `any` slot, once changed. */
  private readonly drafts: Record<string, string[]> = {};
  /** The swap `[old, new]` per `one` slot (`new` empty while only the old one is picked). */
  private readonly swaps: Record<string, [string, string]> = {};
  /** The spell search text per choice. */
  private readonly queries = new Map<string, string>();
  /** What each slot holds before the rest. */
  private readonly held: Map<string, string[]>;
  /** True while `save` runs, so a second click writes nothing. */
  private busy = false;

  constructor(
    app: App,
    private readonly deps: RestDeps,
  ) {
    super(app);
    this.held = new Map(this.restSlots(deps.character).map((s) => [s.key, s.chosen]));
  }

  onOpen(): void {
    const { t, name, kind } = this.deps;
    this.setTitle(t(kind === 'short' ? 'rest.titleShort' : 'rest.titleLong', { name }));
    this.modalEl.addClass('dnd5e-rest-dialog');
    this.contentEl.addClass('dnd5e-rest');
    this.draw();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  // ── what the dialog makes of itself ────────────────────────────────────────────────────────

  /** The slots a Long Rest lets a 2024 character change; none on a Short Rest. */
  private restSlots(character: Character): ChoiceSlot[] {
    const { kind, rules } = this.deps;
    return kind === 'long' && character.rules === '2024' ? restOptions(character, rules) : [];
  }

  /** The slots with the changed lists in place, as snapshots at the current level. */
  private slots(): ChoiceSlot[] {
    const { character } = this.deps;
    const level = character.levels.length;
    const drafted = Object.fromEntries(
      Object.entries(this.drafts).map(([key, values]) => [key, { level, values }]),
    );
    return this.restSlots({ ...character, rested: { ...character.rested, ...drafted } });
  }

  /** Why Finish is held back: an `any` slot short of its count, a half-chosen swap. */
  private problems(slots: ChoiceSlot[]): string[] {
    const { t, lang } = this.deps;
    const out: string[] = [];
    for (const slot of slots) {
      const what = slotName(slot, lang);
      if (slot.rest === 'any' && slot.chosen.length < slot.wanted) {
        out.push(
          t('characterBuilder.problem.choice', { n: slot.wanted - slot.chosen.length, what }),
        );
      }
      if (this.swaps[slot.key]?.[1] === '') out.push(t('levelUp.problem.replace', { what }));
    }
    return out;
  }

  /** The slots whose values the rest changes, each with its whole new list. */
  private choices(slots: ChoiceSlot[]): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const slot of slots) {
      const before = this.held.get(slot.key) ?? [];
      let after = before;
      if (slot.rest === 'any') after = this.drafts[slot.key] ?? before;
      else {
        const pair = this.swaps[slot.key];
        if (pair !== undefined && pair[1] !== '') {
          after = before.map((v) => (v === pair[0] ? pair[1] : v));
        }
      }
      if (!sameValues(before, after)) out[slot.key] = [...after];
    }
    return out;
  }

  private change(): RestChange {
    if (this.deps.kind === 'long') return longRest;
    const dice = this.rolls.map(({ die, healing }) => ({ die, healing }));
    return (s, sheet) => shortRest(s, sheet, dice);
  }

  // ── drawing ────────────────────────────────────────────────────────────────────────────────

  private draw(): void {
    const { t, kind } = this.deps;
    const el = this.contentEl;
    const scroll = el.scrollTop;
    el.empty();
    if (kind === 'short') this.drawDice(el);
    this.head(el, t('rest.returns'));
    this.drawReturns(el);
    const slots = this.slots();
    if (slots.length > 0) this.drawChanges(el, slots);
    const problems = this.problems(slots);
    const list = el.createEl('ul', { cls: 'dnd5e-cb-problems' });
    for (const p of problems) list.createEl('li', { text: p });
    const finish = el.createEl('button', {
      cls: 'mod-cta dnd5e-cb-create dnd5e-rest-finish',
      text: t(kind === 'short' ? 'rest.finishShort' : 'rest.finishLong'),
    });
    finish.disabled = problems.length > 0;
    finish.addEventListener('click', () => void this.finish());
    // While the rest is written, nothing in the dialog takes a click.
    if (this.busy) {
      el.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach(
        (control) => (control.disabled = true),
      );
    }
    el.scrollTop = scroll;
  }

  private head(parent: HTMLElement, text: string): void {
    sectionHead(parent, text).addClass('dnd5e-cb-section-head');
  }

  private dieName(die: number): string {
    return this.deps.t('characterBuilder.hitDie', { n: die });
  }

  /** One row per Hit Point Dice pool with Roll, the lines rolled, and the total healed. */
  private drawDice(el: HTMLElement): void {
    const { t, sheet, state, rollDie } = this.deps;
    this.head(el, t('rest.hitDice'));
    const con = sheet.abilities.con.modifier;
    const pools = el.createDiv({ cls: 'dnd5e-rest-pools' });
    for (const { die, count } of sheet.hitDice) {
      const rolled = this.rolls.filter((r) => r.die === die).length;
      const left = Math.max(0, count - (state.spent.hitDice[die] ?? 0) - rolled);
      const row = pools.createDiv({ cls: 'dnd5e-rest-pool' });
      row.createSpan({
        cls: 'dnd5e-rest-pool-name',
        text: t('rest.pool', { die: this.dieName(die), n: left }),
      });
      const roll = row.createEl('button', { cls: 'dnd5e-rest-roll', text: t('rest.roll') });
      roll.setAttr('aria-label', t('rest.rollDie', { die: this.dieName(die) }));
      roll.disabled = left <= 0;
      roll.addEventListener('click', () => {
        if (roll.disabled) return;
        const n = rollDie(die);
        this.rolls.push({ die, roll: n, healing: hitDieHealing(n, con) });
        this.draw();
      });
    }
    const lines = el.createDiv({ cls: 'dnd5e-rest-lines' });
    const sign = con < 0 ? '−' : '+';
    this.rolls.forEach((r, index) => {
      const sum = `${this.dieName(r.die)}: ${r.roll} ${sign} ${Math.abs(con)}`;
      const line = lines.createDiv({ cls: 'dnd5e-rest-line' });
      // Below 1 the die still heals 1: said outright, so the sum does not read as wrong.
      line.createSpan({
        text:
          r.roll + con < 1
            ? `${sum} → ${t('rest.minimum', { n: r.healing })}`
            : `${sum} = ${r.healing}`,
      });
      const back = line.createEl('button', { cls: 'clickable-icon dnd5e-rest-takeback' });
      setIcon(back, 'x');
      back.setAttr('aria-label', t('rest.takeBack', { die: this.dieName(r.die) }));
      back.addEventListener('click', () => {
        if (back.disabled) return;
        this.rolls.splice(index, 1);
        this.draw();
      });
    });
    const max = sheet.hp.total;
    const from = vitalsOf(state, max).hp;
    const to = vitalsOf(this.change()(state, sheet), max).hp;
    const total = this.rolls.reduce((sum, r) => sum + r.healing, 0);
    el.createDiv({ cls: 'dnd5e-rest-total', text: t('rest.total', { n: total, from, to }) });
  }

  /**
   * What the rest brings back, before → after: on a Long Rest hit points, temporary hit points,
   * Hit Point Dice, slots, resources, exhaustion and inspiration; on a Short Rest the pact slots and
   * resources (the hit points are the dice's total).
   */
  private drawReturns(el: HTMLElement): void {
    const { t, lang, sheet, state, kind } = this.deps;
    const long = kind === 'long';
    const after = long ? longRest(state, sheet) : shortRest(state, sheet, []);
    const list = el.createDiv({ cls: 'dnd5e-lu-changes dnd5e-rest-returns' });
    const row = (name: string, before: number | string, now: number | string) => {
      if (before === now) return;
      const line = list.createDiv({ cls: 'dnd5e-lu-change dnd5e-rest-return' });
      line.createSpan({ cls: 'dnd5e-lu-change-name', text: name });
      line.createSpan({
        cls: 'dnd5e-lu-change-value',
        text: before === '' ? String(now) : `${before} → ${now}`,
      });
    };
    const max = sheet.hp.total;
    const left = (s: PlayState) => ({
      dice: sheet.hitDice.reduce(
        (sum, p) => sum + Math.max(0, p.count - (s.spent.hitDice[p.die] ?? 0)),
        0,
      ),
      slots: sheet.slots.reduce((sum, n, i) => sum + Math.max(0, n - (s.spent.slots[i] ?? 0)), 0),
      pact: Math.max(0, (sheet.pact?.count ?? 0) - s.spent.pact),
    });
    const was = left(state);
    const now = left(after);
    if (long) {
      row(t('sheet.hp'), vitalsOf(state, max).hp, vitalsOf(after, max).hp);
      row(t('rest.temp'), state.temp, after.temp);
      row(t('rest.hitDice'), was.dice, now.dice);
      row(t('sheet.slots'), was.slots, now.slots);
    }
    if (sheet.pact !== null) row(t('sheet.pact', { n: sheet.pact.level }), was.pact, now.pact);
    for (const r of sheet.resources) {
      const uses = (s: PlayState) => Math.max(0, r.uses - (s.spent.resources[r.id] ?? 0));
      row(local(r.name, lang), uses(state), uses(after));
    }
    if (long) {
      row(t('sheet.exhaustion'), state.exhaustion, after.exhaustion);
      if (after.inspiration && !state.inspiration)
        row(t('sheet.inspiration'), '', t('rest.gained'));
    }
    if (list.childElementCount === 0) {
      list.createDiv({ cls: 'dnd5e-cb-hint dnd5e-rest-nothing', text: t('rest.nothing') });
    }
  }

  /** The Long Rest choices: spell slots under one head, the others (weapon mastery) under another. */
  private drawChanges(el: HTMLElement, slots: ChoiceSlot[]): void {
    const { t } = this.deps;
    const box = el.createDiv({ cls: 'dnd5e-rest-change' });
    const spells = slots.filter((s) => s.spells !== undefined);
    const others = slots.filter((s) => s.spells === undefined);
    const deps = this.slotDeps();
    if (spells.length > 0) this.head(box, t('rest.changeSpells'));
    for (const slot of spells) drawSlot(box, slot, deps);
    if (others.length > 0) this.head(box, t('rest.mastery'));
    for (const slot of others) drawSlot(box, slot, deps);
  }

  private slotDeps(): SlotDeps {
    const { t, lang, rules, spells, spell } = this.deps;
    return {
      t,
      lang,
      rules,
      spells,
      spell,
      queries: this.queries,
      choose: (slot, values) => {
        this.drafts[slot.key] = values;
        this.draw();
      },
      swap: (slot, pair) => {
        if (pair === null) delete this.swaps[slot.key];
        else this.swaps[slot.key] = pair;
        this.draw();
      },
      swapOf: (slot) => this.swaps[slot.key] ?? null,
    };
  }

  // ── finishing ──────────────────────────────────────────────────────────────────────────────

  private async finish(): Promise<void> {
    const slots = this.slots();
    if (this.busy || this.problems(slots).length > 0) return;
    this.busy = true;
    this.draw();
    try {
      await this.deps.save(this.change(), this.choices(slots));
    } catch (error) {
      this.busy = false;
      this.draw();
      new Notice(this.deps.t('rest.failed', { reason: String(error) }));
      return;
    }
    this.close();
  }
}

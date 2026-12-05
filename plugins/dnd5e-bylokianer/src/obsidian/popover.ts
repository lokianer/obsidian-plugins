// The value popover of the faction world: a slider for one relation at the cell or arrow it was
// opened from, writing the subject's own note in the mode's field (an inherited value becomes an
// own one), with the reason, "Reset to inherited" and "Open card". One per view.

import { debounce, type App, type TFile } from 'obsidian';

import { buildCard, type CardRow } from '../factions/card';
import type { FactionWorld, Mode, RelationField, Stance } from '../factions/model';
import { fallbackStance, stance } from '../factions/stance';
import { signed, stepColour, stepName } from '../factions/steps';
import type { EditTarget } from '../factions/model';
import type { T } from '../i18n/strings';
import type { EditOp, Expect } from '../yaml/edit';
import type { ValueChange } from './session-log';
import { undoableWrite, writeOp } from './write';

const SLIDER_DELAY = 400;

export interface PopoverDeps {
  app: App;
  t: T;
  stepNames: () => readonly string[];
  /** Open the subject's note with the card on this entry. */
  openCard: (edit: EditTarget) => void;
  /** Offer to log a value change. */
  offerLog: (change: ValueChange) => void;
}

/** Where the popover was opened: the relation and the screen point to show it at. */
export interface PopoverTarget {
  subject: string;
  target: string;
  at: { x: number; y: number };
}

/** What one render shows; its handlers share it, so a commit moves what the next one expects. */
interface PopoverState {
  world: FactionWorld;
  mode: Mode;
  file: TFile;
  field: RelationField;
  row: CardRow | undefined;
  /** The relation's target id, for Open card. */
  target: string;
  subjectName: string;
  targetName: string;
  current: Stance | null;
  fallback: Stance | null;
  /** The value the next write expects in the note; follows the popover's own writes. */
  expect: Expect;
  /** The reason shown, and what the next reason write expects in the note. */
  why: string;
  whyExpect: Expect;
  /** Whether the subject has its own entry (set-value) or inherits it (add-entry). */
  own: boolean;
  /** The value before the next change, for the session log. */
  before: number | null;
}

function nameOf(world: FactionWorld, id: string): string {
  return world.entities.get(id)?.name ?? id.replace(/^\?/, '');
}

export class ValuePopover {
  private el: HTMLElement | null = null;
  private target: PopoverTarget | null = null;
  /** The document the listeners sit on, and the timer that adds the deferred one. */
  private doc: Document | null = null;
  private outsideTimer: number | null = null;
  private readonly onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') this.close();
  };
  private readonly onOutside = (event: PointerEvent) => {
    if (this.el !== null && !this.el.contains(event.target as Node)) this.close();
  };

  constructor(
    private readonly container: HTMLElement,
    private readonly deps: PopoverDeps,
  ) {}

  open(target: PopoverTarget, world: FactionWorld, mode: Mode): void {
    this.close();
    this.target = target;
    this.el = this.container.createDiv({ cls: 'dnd5e-popover' });
    this.render(world, mode);
    this.place(target.at);
    const doc = this.container.ownerDocument;
    this.doc = doc;
    doc.addEventListener('keydown', this.onKey);
    // Registered after this click has finished, so the click that opened it does not close it.
    this.outsideTimer = window.setTimeout(() => {
      this.outsideTimer = null;
      doc.addEventListener('pointerdown', this.onOutside);
    }, 0);
  }

  /** Redraws with fresh data after the world changed, if open. */
  refresh(world: FactionWorld, mode: Mode): void {
    if (this.el === null || this.target === null) return;
    if (!world.entities.has(this.target.subject)) {
      this.close();
      return;
    }
    const active = activeDocument.activeElement;
    if (
      this.el.contains(active) &&
      active?.instanceOf(HTMLInputElement) &&
      active.type === 'text'
    ) {
      return;
    }
    this.render(world, mode);
  }

  close(): void {
    this.el?.remove();
    this.el = null;
    this.target = null;
    if (this.outsideTimer !== null) window.clearTimeout(this.outsideTimer);
    this.outsideTimer = null;
    this.doc?.removeEventListener('keydown', this.onKey);
    this.doc?.removeEventListener('pointerdown', this.onOutside);
    this.doc = null;
  }

  private place(at: { x: number; y: number }): void {
    const el = this.el;
    if (el === null) return;
    const box = this.container.getBoundingClientRect();
    if (box.width < 520) {
      el.addClass('is-docked');
      return;
    }
    const width = el.offsetWidth || 360;
    const height = el.offsetHeight || 180;
    const x = Math.min(Math.max(8, at.x - box.left - width / 2), box.width - width - 8);
    const below = at.y - box.top + 12;
    const y = below + height > box.height - 8 ? Math.max(8, at.y - box.top - height - 12) : below;
    el.setCssStyles({ left: `${x}px`, top: `${y}px` });
  }

  private render(world: FactionWorld, mode: Mode): void {
    const el = this.el;
    const target = this.target;
    if (el === null || target === null) return;
    const s = this.state(world, mode, target);
    if (s === null) {
      this.close();
      return;
    }
    el.empty();
    this.renderHead(el, `${s.subjectName} → ${s.targetName}`, mode);
    this.renderValue(el, s);
    this.renderWhy(el, s);
    this.renderNote(el, s);
    this.renderButtons(el, s);
  }

  /** What one render shows and its handlers share; null when the subject's note is gone. */
  private state(world: FactionWorld, mode: Mode, target: PopoverTarget): PopoverState | null {
    const subject = world.entities.get(target.subject);
    const notePath = subject?.notePath ?? null;
    const file = notePath === null ? null : this.deps.app.vault.getFileByPath(notePath);
    if (subject === undefined || file === null) return null;
    const field: RelationField = mode === 'true' ? 'secret_relations' : 'relations';
    const frontmatter = this.deps.app.metadataCache.getFileCache(file)?.frontmatter;
    const card = buildCard(file.path, frontmatter, world);
    const row: CardRow | undefined = card?.sections[field].rows.find(
      (r) => (r.targetId ?? `?${r.key}`) === target.target,
    );
    const current = stance(world, target.subject, target.target, mode);
    return {
      world,
      mode,
      file,
      field,
      row,
      target: target.target,
      subjectName: subject.name,
      targetName: nameOf(world, target.target),
      current,
      fallback: fallbackStance(world, target.subject, target.target, mode),
      expect: row?.expect,
      why: row?.why ?? '',
      whyExpect: row?.whyExpect,
      own: row !== undefined,
      before: current?.value ?? null,
    };
  }

  private renderHead(el: HTMLElement, title: string, mode: Mode): void {
    const head = el.createDiv({ cls: 'dnd5e-popover-head' });
    head.createSpan({ cls: 'dnd5e-popover-title', text: title });
    if (mode === 'true')
      head.createSpan({ cls: 'dnd5e-card-tag is-secret', text: this.deps.t('field.secret') });
    const close = head.createEl('button', {
      cls: 'clickable-icon',
      attr: { 'aria-label': 'Close' },
    });
    close.setText('✕');
    close.addEventListener('click', () => this.close());
  }

  /** Slider, number and step name; a slide is written once it rests. */
  private renderValue(el: HTMLElement, s: PopoverState): void {
    const { t } = this.deps;
    const valueRow = el.createDiv({ cls: 'dnd5e-popover-value dnd5e-card-row' });
    const slider = valueRow.createEl('input', {
      cls: 'slider dnd5e-card-slider',
      attr: { type: 'range', min: '-5', max: '5', step: '1' },
    });
    const chip = valueRow.createSpan({ cls: 'dnd5e-card-chip' });
    const step = valueRow.createSpan({ cls: 'dnd5e-card-step' });
    const show = (v: number | null) => {
      valueRow.toggleClass('is-unset', v === null);
      valueRow.setCssProps({ '--dnd5e-value-colour': stepColour(v ?? 0) });
      chip.setText(v === null ? '—' : signed(v));
      step.setText(v === null ? t('card.noValue') : stepName(v, t, this.deps.stepNames()));
    };
    slider.value = String(s.current?.value ?? 0);
    show(s.current?.value ?? null);
    const commit = debounce(() => this.commit(s, Number(slider.value)), SLIDER_DELAY, true);
    slider.addEventListener('input', () => show(Number(slider.value)));
    slider.addEventListener('change', () => commit());
  }

  /** Writes the slider's value: an own entry is set, an inherited one becomes own. */
  private commit(s: PopoverState, value: number): void {
    const op: EditOp = s.own
      ? {
          op: 'set-value',
          field: s.field,
          key: s.row?.rawKey ?? s.targetName,
          expect: s.expect,
          value,
        }
      : { op: 'add-entry', field: s.field, key: s.targetName, value };
    void writeOp(this.deps.app, s.file, op, this.deps.t).then((ok) => {
      if (!ok) return;
      this.deps.offerLog({
        from: s.subjectName,
        to: s.targetName,
        before: s.before,
        after: value,
        secret: s.mode === 'true',
      });
      s.expect = value;
      s.own = true;
      s.before = value;
    });
  }

  /** The reason of an own entry. */
  private renderWhy(el: HTMLElement, s: PopoverState): void {
    const row = s.row;
    if (row === undefined) return;
    const { t } = this.deps;
    const why = el.createEl('input', {
      cls: 'dnd5e-card-input dnd5e-popover-why',
      attr: { type: 'text', placeholder: t('card.whyPlaceholder') },
    });
    why.value = s.why;
    // The text being written: Enter then blur must not start a second write.
    let pending: string | null = null;
    const write = () => {
      const text = why.value.trim();
      if (text === s.why || text === pending) return;
      pending = text;
      void writeOp(
        this.deps.app,
        s.file,
        {
          op: 'set-why',
          field: s.field,
          key: row.rawKey,
          expect: s.whyExpect,
          why: text === '' ? null : text,
        },
        t,
      ).then((ok) => {
        pending = null;
        if (!ok) return;
        s.why = text;
        s.whyExpect = text === '' ? null : text;
      });
    };
    why.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && write());
    why.addEventListener('blur', write);
  }

  /** With an own value: what Reset would bring back. Without: where the shown value comes from. */
  private renderNote(el: HTMLElement, s: PopoverState): void {
    const { t } = this.deps;
    const { world, fallback, current } = s;
    const note =
      s.row !== undefined
        ? fallback === null
          ? t('popover.noFallback')
          : t('popover.fallback', {
              value: signed(fallback.value),
              name: nameOf(world, fallback.source),
            })
        : current?.inherited === true
          ? t('world.inheritedFrom', { name: nameOf(world, current.source) })
          : null;
    if (note !== null) el.createDiv({ cls: 'dnd5e-popover-fallback', text: note });
  }

  private renderButtons(el: HTMLElement, s: PopoverState): void {
    const { t } = this.deps;
    const buttons = el.createDiv({ cls: 'dnd5e-popover-buttons' });
    const row = s.row;
    if (row !== undefined) {
      const reset = buttons.createEl('button', { text: t('popover.reset') });
      reset.addEventListener('click', () => {
        void undoableWrite(this.deps.app, s.file, t, s.targetName, {
          op: 'remove-entry',
          field: s.field,
          key: row.rawKey,
          expect: s.expect,
        }).then((ok) => {
          if (ok) {
            this.deps.offerLog({
              from: s.subjectName,
              to: s.targetName,
              before: s.before,
              after: null,
              secret: s.mode === 'true',
            });
          }
        });
      });
    }
    buttons.createDiv({ cls: 'dnd5e-world-spacer' });
    const openCard = buttons.createEl('button', { text: t('popover.openCard') });
    openCard.addEventListener('click', () => {
      this.close();
      this.deps.openCard({ path: s.file.path, field: s.field, target: s.target });
    });
  }
}

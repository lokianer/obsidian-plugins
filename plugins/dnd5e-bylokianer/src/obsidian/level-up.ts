// The Level up dialog, for a new level and for choosing an earlier one again. On the left the form:
// the class as tiles (the character's classes first, a class it may not take with what it needs),
// the hit points (average, rolled or typed), what the level grants, and one block per choice as in
// the New character dialog, with a row to replace one held value where the level allows it; when
// the subclass and feat tiles come from more than one book, a row of book pills filters them. On the
// right the preview: the sheet's head and the numbers before → after, what is still wrong, Save.
// It hands the finished entry over to be written; the note itself is never rewritten here.

import {
  ABILITIES,
  type Ability,
  type Character,
  type ChoiceSlot,
  derive,
  type LevelEntry,
  levelOptions,
  local,
  multiclassBlockers,
  type Rules,
  type Sheet,
} from '@obsidian-plugins/rules';
import { type App, Component, Modal, Notice } from 'obsidian';

import { bookTitle } from '../catalogue/books';
import {
  bookFilter,
  booksOffered,
  levelChanges,
  levelDraft,
  type LevelDraft,
  levelProblems,
  unqualified,
  withLevel,
} from '../character/level-up';
import type { T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import type { SrdSpell } from '../spells/model';
import { sheetHead } from './character-sheet-view';
import { drawSlot, pill, type SlotDeps, slotName, tile, valueName } from './choice-slots';
import { sectionHead } from './ui/blocks';

export interface LevelUpDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  /** The spells a spell choice offers. */
  spells: readonly SrdSpell[];
  /** The spell a held id names, keyed as `spells` keys it (`heldSpell`). */
  spell: (id: string) => SrdSpell | undefined;
  /** The note's name, for the title and the preview. */
  name: string;
  /** The character as its note stands now. */
  character: Character;
  /** The character level of the entry: one after the last to level up, else an existing one. */
  at: number;
  /** One roll of a die with this many sides. */
  rollHitDie: (sides: number) => number;
  /** Renders a feature's Markdown text, owned by `component`. */
  render: (markdown: string, target: HTMLElement, component: Component) => void;
  /**
   * Writes the entry, and the creation choices the first entry made (`LevelDraft.creation`), into
   * the note; the dialog closes once that is done.
   */
  save: (entry: LevelEntry, creation?: Record<string, string[]>) => Promise<void>;
}

const ABILITY_NAMES: Record<Ability, [string, string]> = {
  str: ['Strength', 'Stärke'],
  dex: ['Dexterity', 'Geschicklichkeit'],
  con: ['Constitution', 'Konstitution'],
  int: ['Intelligence', 'Intelligenz'],
  wis: ['Wisdom', 'Weisheit'],
  cha: ['Charisma', 'Charisma'],
};

export class LevelUpModal extends Modal {
  private readonly draft: LevelDraft;
  /** The spell search text per choice. */
  private readonly queries = new Map<string, string>();
  /** The books whose pills are unticked; every book is on until then. */
  private readonly booksOff = new Set<string>();
  private formEl!: HTMLElement;
  private previewEl!: HTMLElement;
  private texts: Component | null = null;
  /** True while `save` runs, so a second click writes nothing. */
  private busy = false;

  constructor(
    app: App,
    private readonly deps: LevelUpDeps,
  ) {
    super(app);
    this.draft = levelDraft(deps.character, deps.at, deps.rules);
  }

  onOpen(): void {
    const { t, name, at, character } = this.deps;
    const again = at <= character.levels.length;
    this.setTitle(t(again ? 'levelUp.titleAgain' : 'levelUp.title', { name, n: at }));
    this.modalEl.addClass('dnd5e-npc-modal', 'dnd5e-npc-dialog');
    const el = this.contentEl;
    el.addClass('dnd5e-character-builder', 'dnd5e-level-up');
    const body = el.createDiv({ cls: 'dnd5e-npc-body' });
    this.formEl = body.createDiv({ cls: 'dnd5e-npc-form' });
    this.previewEl = body.createDiv({ cls: 'dnd5e-npc-preview' });
    this.renderForm();
  }

  onClose(): void {
    this.texts?.unload();
    this.texts = null;
    this.contentEl.empty();
  }

  // ── what the draft makes of itself ─────────────────────────────────────────────────────────

  /** The draft without a swap whose new value is not picked yet. */
  private complete(): LevelDraft {
    const replace = Object.fromEntries(
      Object.entries(this.draft.replace).filter(([, pair]) => pair[1] !== ''),
    );
    return { ...this.draft, replace };
  }

  /** The character with the draft in its entry. */
  private after(): Character {
    const { character, rules, at } = this.deps;
    return withLevel(character, this.complete(), at, rules);
  }

  /** The character up to the entry before this one. */
  private before(): Character {
    const { character, at } = this.deps;
    return { ...character, levels: character.levels.slice(0, at - 1) };
  }

  /** The draft's open creation choices (first entry only), then the entry's own. */
  private slots(after: Character): ChoiceSlot[] {
    const { rules, at } = this.deps;
    const creation = this.draft.creation ?? {};
    return [
      ...levelOptions(after, rules, null).filter((s) => s.key in creation),
      ...levelOptions(after, rules, at),
    ];
  }

  /**
   * `levelProblems`, and `replace:<key>` for a swap of a drawn slot whose new value is not picked
   * yet; a half swap of a slot the entry no longer has (another class) is left out, as `withLevel`
   * leaves out its finished swaps.
   */
  private problems(): string[] {
    const { character, rules, at } = this.deps;
    const problems = levelProblems(character, this.complete(), at, rules);
    const drawn = new Set(this.slots(this.after()).map((s) => s.key));
    for (const [key, pair] of Object.entries(this.draft.replace)) {
      const code = `replace:${key}`;
      if (pair[1] === '' && drawn.has(key) && !problems.includes(code)) problems.push(code);
    }
    return problems;
  }

  /** Only the last entry (or a new one) may take another class. */
  private classFixed(): boolean {
    return this.deps.at < this.deps.character.levels.length;
  }

  private abilityName(a: Ability): string {
    return ABILITY_NAMES[a][this.deps.lang === 'de' ? 1 : 0];
  }

  // ── the form ───────────────────────────────────────────────────────────────────────────────

  private renderForm(): void {
    const { t } = this.deps;
    const form = this.formEl;
    const scroll = form.scrollTop;
    form.empty();
    this.texts?.unload();
    this.texts = new Component();
    this.texts.load();
    const after = this.after();

    this.head(form, t('levelUp.class'));
    this.drawClasses(form);
    this.head(form, t('levelUp.hp'));
    this.drawHp(form);
    this.head(form, t('levelUp.grants'));
    this.drawGrants(form, after);
    const slots = this.slots(after);
    if (slots.length > 0) this.head(form, t('levelUp.choices'));
    const books = booksOffered(slots);
    if (books.length > 1) this.drawBooks(form, books);
    const on = new Set(books.filter((b) => !this.booksOff.has(b)));
    for (const slot of bookFilter(slots, on)) drawSlot(form, slot, this.slotDeps());

    form.scrollTop = scroll;
    this.drawPreview();
  }

  private set(change: () => void): void {
    change();
    this.renderForm();
  }

  private head(parent: HTMLElement, text: string): void {
    sectionHead(parent, text).addClass('dnd5e-cb-section-head');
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
      choose: (slot, values) =>
        this.set(() => {
          if (slot.at === null && this.draft.creation !== undefined) {
            this.draft.creation[slot.key] = values;
          } else this.draft.choices[slot.key] = values;
        }),
      swap: (slot, pair) =>
        this.set(() => {
          if (pair === null) delete this.draft.replace[slot.key];
          else this.draft.replace[slot.key] = pair;
        }),
      swapOf: (slot) => this.draft.replace[slot.key] ?? null,
    };
  }

  private drawClasses(form: HTMLElement): void {
    const { t, lang, rules, character } = this.deps;
    if (this.classFixed()) {
      const cls = rules.class(this.draft.class);
      form.createDiv({
        cls: 'dnd5e-lu-class-fixed',
        text: cls === undefined ? this.draft.class : local(cls.name, lang),
      });
      return;
    }
    const before = this.before();
    const own = [...new Set(character.levels.map((l) => l.class))];
    const classes = [...rules.data.classes].sort(
      (a, b) =>
        (own.includes(a.id) ? own.indexOf(a.id) : own.length) -
        (own.includes(b.id) ? own.indexOf(b.id) : own.length),
    );
    const grid = form.createDiv({ cls: ['dnd5e-npc-tiles', 'dnd5e-lu-class'] });
    const short = t('statblock.abilities').split(',');
    for (const c of classes) {
      const held = before.levels.some((l) => l.class === c.id);
      const blockers = held ? [] : multiclassBlockers(before, rules, c.id);
      const line =
        blockers.length === 0
          ? `${t('characterBuilder.hitDie', { n: c.hitDie })} · ${c.primary
              .map((a) => short[ABILITIES.indexOf(a)] ?? a)
              .join(' / ')}`
          : t('levelUp.needs', {
              what: blockers
                .map((a) => `${this.abilityName(a)} 13`)
                .join(c.multiclass.anyOf === true ? ` ${t('levelUp.or')} ` : ', '),
            });
      tile(grid, 'swords', local(c.name, lang), line, {
        selected: this.draft.class === c.id,
        disabled: blockers.length > 0,
        click: () => this.set(() => (this.draft.class = c.id)),
      });
    }
  }

  /** The book filter: one pill per book the subclass and feat tiles come from. */
  private drawBooks(form: HTMLElement, books: string[]): void {
    const { t, lang } = this.deps;
    const row = form.createDiv({ cls: 'dnd5e-lu-books-row' });
    row.createDiv({
      cls: ['dnd5e-builder-label', 'dnd5e-lu-books-head'],
      text: t('levelUp.books'),
    });
    const pills = row.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-lu-books'] });
    for (const book of books) {
      const off = this.booksOff.has(book);
      pill(pills, bookTitle(book, lang), !off, () =>
        this.set(() => (off ? this.booksOff.delete(book) : this.booksOff.add(book))),
      ).dataset.book = book;
    }
  }

  private drawHp(form: HTMLElement): void {
    const { t, rules, at, rollHitDie } = this.deps;
    const die = rules.class(this.draft.class)?.hitDie ?? 0;
    const box = form.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-lu-hp'] });
    if (at === 1) {
      box.createSpan({ cls: 'dnd5e-cb-hint', text: t('levelUp.hp.max', { n: die }) });
      return;
    }
    const hp = this.draft.hp;
    pill(box, t('levelUp.hp.average', { n: die / 2 + 1 }), hp === 'average', () =>
      this.set(() => (this.draft.hp = 'average')),
    );
    const roll = box.createEl('button', {
      cls: 'dnd5e-lu-roll',
      text: t('levelUp.hp.roll', { n: die }),
    });
    roll.disabled = die === 0;
    roll.addEventListener('click', () => this.set(() => (this.draft.hp = rollHitDie(die))));
    const typed = box.createEl('label', { cls: 'dnd5e-lu-hp-typed' });
    typed.createSpan({ text: t('levelUp.hp.typed') });
    const input = typed.createEl('input', {
      cls: 'dnd5e-lu-hp-input',
      attr: { type: 'number', min: '1', max: String(die) },
    });
    input.value = typeof hp === 'number' ? String(hp) : '';
    input.addEventListener('input', () => {
      this.draft.hp = input.value === '' ? 'average' : input.valueAsNumber;
      this.drawPreview();
    });
  }

  /** The features this level adds, each opening its text. */
  private drawGrants(form: HTMLElement, after: Character): void {
    const { t, lang, rules, at } = this.deps;
    const had = new Set(derive(this.before(), rules).features.map((f) => f.id));
    const upTo = { ...after, levels: after.levels.slice(0, at) };
    const fresh = derive(upTo, rules).features.filter((f) => !had.has(f.id));
    const box = form.createDiv({ cls: 'dnd5e-lu-grants' });
    if (fresh.length === 0) {
      box.createDiv({ cls: 'dnd5e-cb-hint', text: t('levelUp.nothingNew') });
      return;
    }
    for (const f of fresh) {
      const item = box.createEl('details', { cls: 'dnd5e-cs-feature' });
      item.createEl('summary', { text: local(f.name, lang) });
      this.deps.render(
        local(f.text, lang),
        item.createDiv({ cls: 'dnd5e-cs-feature-text' }),
        this.texts!,
      );
    }
  }

  // ── the preview ────────────────────────────────────────────────────────────────────────────

  /** The sentence for a problem code of `levelProblems`. */
  private problem(code: string, after: Character, slots: ChoiceSlot[]): string {
    const { t, rules } = this.deps;
    const [kind, ...rest] = code.split(':');
    const arg = rest.join(':');
    if (kind === 'later') return t('levelUp.problem.later', { n: arg });
    if (kind === 'hp') {
      return t('levelUp.problem.hp', { n: rules.class(this.draft.class)?.hitDie ?? 0 });
    }
    if (kind === 'class' || kind === 'level-20') return t(`levelUp.problem.${kind}`);
    const slot = slots.find((s) => s.key === arg);
    const what = slot === undefined ? arg : slotName(slot, this.deps.lang);
    if (kind === 'replace') return t('levelUp.problem.replace', { what });
    if (slot === undefined) return t('levelUp.problem.invalid', { what });
    if (slot.chosen.length < slot.wanted) {
      return t('characterBuilder.problem.choice', { n: slot.wanted - slot.chosen.length, what });
    }
    const bad = unqualified(after, rules, slot.at, slot.key);
    if (bad.length > 0) {
      const values = bad.map((id) => valueName(slot, id, this.slotDeps())).join(', ');
      return t('levelUp.problem.invalidValues', { what, values });
    }
    if (slot.each !== undefined && slot.chosen.some((id) => count(slot.chosen, id) > slot.each!)) {
      return t('characterBuilder.problem.each', { what });
    }
    return t('levelUp.problem.invalid', { what });
  }

  /** The problems that hold Save back: all but a later level's, which the GM fixes there. */
  private blocking(problems: string[]): string[] {
    return problems.filter((p) => !p.startsWith('later:'));
  }

  private drawPreview(): void {
    const { t, lang, rules, name, character } = this.deps;
    const after = this.after();
    const slots = this.slots(after);
    const problems = this.problems();
    const now: Sheet = derive(character, rules);
    const next: Sheet = derive(after, rules);
    const card = this.previewEl;
    card.empty();
    card.addClass('dnd5e-npc-card', 'dnd5e-cb-preview', 'dnd5e-cs');
    sectionHead(card, t('npc.preview')).addClass('dnd5e-npc-card-eyebrow');
    const classes = next.classes
      .map((c) => {
        const cls = rules.class(c.id);
        return `${cls === undefined ? c.id : local(cls.name, lang)} ${c.level}`;
      })
      .join(' / ');
    sheetHead(card, t, name, classes, String(next.hp.total));

    sectionHead(card, t('levelUp.changes'));
    const list = card.createDiv({ cls: 'dnd5e-lu-changes' });
    for (const change of levelChanges(now, next, lang)) {
      const row = list.createDiv({ cls: 'dnd5e-lu-change' });
      row.createSpan({ cls: 'dnd5e-lu-change-name', text: t(change.key, change.vars) });
      row.createSpan({
        cls: 'dnd5e-lu-change-value',
        text: change.before === '' ? change.after : `${change.before} → ${change.after}`,
      });
    }

    const blocking = this.blocking(problems);
    const errors = card.createEl('ul', { cls: 'dnd5e-cb-problems' });
    for (const code of blocking) errors.createEl('li', { text: this.problem(code, after, slots) });
    const warnings = card.createEl('ul', { cls: 'dnd5e-lu-warnings' });
    for (const code of problems.filter((p) => !blocking.includes(p))) {
      warnings.createEl('li', { text: this.problem(code, after, slots) });
    }
    const save = card.createEl('button', {
      cls: 'mod-cta dnd5e-cb-create dnd5e-lu-save',
      text: t('levelUp.save'),
    });
    save.disabled = blocking.length > 0 || this.busy;
    save.addEventListener('click', () => void this.finish());
  }

  private async finish(): Promise<void> {
    if (this.busy || this.blocking(this.problems()).length > 0) return;
    this.busy = true;
    this.drawPreview();
    const entry = this.after().levels[this.deps.at - 1]!;
    try {
      await this.deps.save(entry, this.draft.creation);
    } catch (error) {
      this.busy = false;
      this.drawPreview();
      new Notice(this.deps.t('levelUp.failed', { reason: String(error) }));
      return;
    }
    this.close();
  }
}

const count = (values: string[], id: string) => values.filter((x) => x === id).length;

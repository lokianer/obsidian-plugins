// The New character dialog, built like the spell builder: on the left the form — name and player,
// species, background and class as tiles (species and background with their book), the ability
// scores by one of four methods, one block per open choice of creation and of level 1, the
// equipment — and on the right a live preview made of the character sheet's own head, tiles and
// ability column, with what is still missing. It hands the finished draft over to be written as a
// `type: character` note; it never rewrites a note.

import {
  ABILITIES,
  type Character,
  type ChoiceSlot,
  derive,
  itemName,
  levelOptions,
  local,
  type Rules,
  sourceOf,
  type StartingChoose,
} from '@obsidian-plugins/rules';
import { type App, Component, Modal, Notice, Setting } from 'obsidian';

import { bookTitle } from '../catalogue/books';
import {
  type AbilityMethod,
  type CharacterDraft,
  draftProblems,
  emptyDraft,
  type EquipmentSide,
  heldElsewhere,
  pickOptions,
  POINT_BUDGET,
  POINT_COSTS,
  rollAbilities,
  STANDARD_ARRAY,
  startingOptions,
  toCharacter,
} from '../character/draft';
import type { StringKey, T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import type { SrdSpell } from '../spells/model';
import { abilityColumn, builtTiles, feetText, keyTiles, sheetHead } from './character-sheet-view';
import { signed } from './sheet-play';
import { drawSlot, pill, type SlotDeps, slotName, tile } from './choice-slots';
import { sectionHead } from './ui/blocks';

export interface CharacterBuilderDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  /** The spells a spell choice offers. */
  spells: readonly SrdSpell[];
  /** The spell a held id names, keyed as `spells` keys it (`heldSpell`). */
  spell: (id: string) => SrdSpell | undefined;
  /** One die, 1 to 6. */
  roll: () => number;
  /** Renders the equipment texts' Markdown, owned by `component`. */
  render: (markdown: string, target: HTMLElement, component: Component) => void;
  /** Writes the character's note and gives its path; the dialog closes once that is done. */
  create: (draft: CharacterDraft) => Promise<string>;
  /** Opens the sheet of the written note; a failure is only reported, the note stays. */
  open: (path: string) => Promise<void>;
}

const METHODS: readonly AbilityMethod[] = ['standard', 'point-buy', 'rolled', 'typed'];

/** The row of the class's table that holds the starting equipment, in either language. */
function startingText(table: string): string {
  for (const line of table.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (/equipment|ausrüstung/i.test(cells[1] ?? '')) return cells[2] ?? '';
  }
  return '';
}

/**
 * An item's name as read rather than as the gear table sorts it: "Clothes, Traveler’s" is
 * "Traveler’s Clothes"; in German "Kleidung, Reise" is "Reisekleidung" and "Kleidung, fein"
 * "Kleidung (fein)".
 */
function displayName(name: string, lang: Lang): string {
  const parts = name.split(', ');
  if (parts.length !== 2) return name;
  const [head, tail] = parts as [string, string];
  if (lang === 'en') return `${tail} ${head}`;
  return /^\p{Lu}/u.test(tail) ? `${tail}${head.toLowerCase()}` : `${head} (${tail})`;
}

export class CharacterBuilderModal extends Modal {
  private draft: CharacterDraft = emptyDraft();
  /** The spell search text per choice. */
  private readonly queries = new Map<string, string>();
  private formEl!: HTMLElement;
  private previewEl!: HTMLElement;
  private equipment: Component | null = null;
  /** True while `create` runs, so a second click writes nothing. */
  private busy = false;

  constructor(
    app: App,
    private readonly deps: CharacterBuilderDeps,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.deps.t('characterBuilder.title'));
    this.modalEl.addClass('dnd5e-npc-modal', 'dnd5e-npc-dialog');
    const el = this.contentEl;
    el.addClass('dnd5e-character-builder');
    const body = el.createDiv({ cls: 'dnd5e-npc-body' });
    this.formEl = body.createDiv({ cls: 'dnd5e-npc-form' });
    this.previewEl = body.createDiv({ cls: 'dnd5e-npc-preview' });
    this.renderForm();
  }

  onClose(): void {
    this.equipment?.unload();
    this.equipment = null;
    this.contentEl.empty();
  }

  // ── what the draft makes of itself ─────────────────────────────────────────────────────────

  private character(): Character {
    return toCharacter(this.draft, this.deps.rules);
  }

  /** Every open choice of creation and of the first level. */
  private slots(): ChoiceSlot[] {
    const { rules } = this.deps;
    const c = this.character();
    return [...levelOptions(c, rules, null), ...levelOptions(c, rules, 1)];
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
      choose: (slot, values) => this.set(() => (this.draft.choices[slot.key] = values)),
    };
  }

  // ── the form ───────────────────────────────────────────────────────────────────────────────

  private renderForm(): void {
    const { t, rules, lang } = this.deps;
    const form = this.formEl;
    const scroll = form.scrollTop;
    form.empty();
    this.equipment?.unload();
    this.equipment = new Component();
    this.equipment.load();

    this.head(form, t('characterBuilder.who'));
    this.text(
      form,
      t('builder.name'),
      this.draft.name,
      (v) => (this.draft.name = v),
      'dnd5e-cb-name',
    );
    this.text(
      form,
      t('characterBuilder.player'),
      this.draft.player,
      (v) => (this.draft.player = v),
      'dnd5e-cb-player',
    );

    this.head(form, t('characterBuilder.species'));
    const species = this.tileGrid(form, 'species');
    for (const s of rules.data.species) {
      const sizes = s.size.map((id) => this.sizeName(id)).join(' / ');
      tile(species, 'user', local(s.name, lang), `${sizes}, ${this.feet(s.speed)}`, {
        selected: this.draft.species === s.id,
        book: bookTitle(sourceOf(s), lang),
        click: () => this.set(() => (this.draft.species = s.id)),
      });
    }

    this.head(form, t('characterBuilder.background'));
    const backgrounds = this.tileGrid(form, 'background');
    for (const b of rules.data.backgrounds) {
      tile(backgrounds, 'scroll', local(b.name, lang), this.abilityList(b.abilities, ', '), {
        selected: this.draft.background === b.id,
        book: bookTitle(sourceOf(b), lang),
        click: () => this.set(() => this.choose('background', b.id)),
      });
    }

    this.head(form, t('characterBuilder.class'));
    const classes = this.tileGrid(form, 'class');
    for (const c of rules.data.classes) {
      const line = `${t('characterBuilder.hitDie', { n: c.hitDie })} · ${this.abilityList(c.primary, ' / ')}`;
      tile(classes, 'swords', local(c.name, lang), line, {
        selected: this.draft.class === c.id,
        click: () => this.set(() => this.choose('class', c.id)),
      });
    }

    this.head(form, t('characterBuilder.abilities'));
    this.drawAbilities(form);

    const slots = this.slots();
    if (slots.length > 0) this.head(form, t('characterBuilder.choices'));
    for (const slot of slots) drawSlot(form, slot, this.slotDeps());

    this.head(form, t('characterBuilder.equipment'));
    this.drawEquipment(form);

    form.scrollTop = scroll;
    this.drawPreview();
  }

  /** Takes another class or background; its starting equipment starts over. */
  private choose(side: EquipmentSide, id: string): void {
    const d = this.draft;
    if (d[side] === id) return;
    d[side] = id;
    this.takeOption(side, null);
  }

  /** Takes a starting equipment option of a side; the side's picks start over. */
  private takeOption(side: EquipmentSide, at: number | null): void {
    const { equipment } = this.draft;
    equipment[side] = at;
    for (const key of Object.keys(equipment.picks)) {
      if (key.startsWith(`${side}/`)) delete equipment.picks[key];
    }
  }

  /** Changes the draft, then draws everything again. */
  private set(change: () => void): void {
    change();
    this.renderForm();
  }

  private head(parent: HTMLElement, text: string): void {
    sectionHead(parent, text).addClass('dnd5e-cb-section-head');
  }

  private text(
    parent: HTMLElement,
    name: string,
    value: string,
    set: (v: string) => void,
    cls: string,
  ): void {
    new Setting(parent).setName(name).addText((text) => {
      text.inputEl.addClass(cls);
      text.setValue(value).onChange((v) => {
        set(v);
        this.drawPreview();
      });
    });
  }

  private feet(feet: number): string {
    // A non-breaking space keeps the unit with its number in a narrow tile.
    return feetText(feet, this.deps.lang, this.deps.t).replace(' ', ' ');
  }

  private sizeName(id: string): string {
    const key = `characterBuilder.size.${id}`;
    return this.deps.t(key as StringKey);
  }

  /** The short names of abilities (STR, DEX …) joined by `glue`. */
  private abilityList(abilities: readonly string[], glue: string): string {
    const short = this.deps.t('statblock.abilities').split(',');
    return abilities.map((a) => short[ABILITIES.findIndex((x) => x === a)] ?? a).join(glue);
  }

  private tileGrid(parent: HTMLElement, name: string): HTMLElement {
    return parent.createDiv({ cls: ['dnd5e-npc-tiles', `dnd5e-cb-${name}`] });
  }

  // ── the ability scores ─────────────────────────────────────────────────────────────────────

  private drawAbilities(form: HTMLElement): void {
    const { t } = this.deps;
    const d = this.draft;
    const methods = form.createDiv({ cls: 'dnd5e-builder-flags' });
    for (const method of METHODS) {
      const button = pill(
        methods,
        t(`characterBuilder.method.${method}`),
        d.method === method,
        () => this.set(() => this.useMethod(method)),
      );
      button.addClass('dnd5e-cb-method');
      button.dataset.method = method;
    }
    const spent = ABILITIES.reduce((sum, a) => sum + (POINT_COSTS[d.abilities[a]] ?? 0), 0);
    if (d.method === 'point-buy') {
      form.createDiv({
        cls: 'dnd5e-cb-points',
        text: t('characterBuilder.pointsLeft', { n: POINT_BUDGET - spent }),
      });
    }
    if (d.method === 'rolled') {
      const row = form.createDiv({ cls: 'dnd5e-cb-roll-row' });
      const roll = row.createEl('button', {
        cls: 'dnd5e-cb-roll',
        text: t('characterBuilder.roll'),
      });
      roll.addEventListener('click', () =>
        this.set(() => {
          d.rolled = rollAbilities(this.deps.roll);
          ABILITIES.forEach((a, i) => (d.abilities[a] = d.rolled[i] ?? d.abilities[a]));
        }),
      );
      if (d.rolled.length === 0) {
        row.createSpan({ cls: 'dnd5e-cb-hint', text: t('characterBuilder.rollFirst') });
      }
    }
    const short = t('statblock.abilities').split(',');
    const grid = form.createDiv({ cls: 'dnd5e-cb-abilities' });
    ABILITIES.forEach((a, i) => {
      const row = grid.createDiv({ cls: 'dnd5e-cb-ability' });
      row.createSpan({ cls: 'dnd5e-cb-ability-name', text: short[i] ?? a });
      const score = d.abilities[a];
      if (d.method === 'standard' || d.method === 'rolled') {
        const values = d.method === 'standard' ? STANDARD_ARRAY : d.rolled;
        const select = row.createEl('select', { cls: 'dnd5e-cb-ability-select' });
        for (const value of values.length > 0 ? values : [score]) {
          select.createEl('option', { text: String(value), attr: { value: String(value) } });
        }
        select.value = String(score);
        select.disabled = values.length === 0;
        select.addEventListener('change', () =>
          this.set(() => this.swapScore(a, Number(select.value))),
        );
      } else if (d.method === 'point-buy') {
        const step = (delta: number, cls: string, label: string) => {
          const next = score + delta;
          const cost = (POINT_COSTS[next] ?? Infinity) - (POINT_COSTS[score] ?? 0);
          const button = row.createEl('button', { cls, text: label });
          button.disabled =
            POINT_COSTS[next] === undefined || (delta > 0 && spent + cost > POINT_BUDGET);
          button.addEventListener('click', () => {
            if (!button.disabled) this.set(() => (d.abilities[a] = next));
          });
        };
        step(-1, 'dnd5e-cb-ability-minus', '−');
        row.createSpan({ cls: 'dnd5e-cb-ability-score', text: String(score) });
        step(1, 'dnd5e-cb-ability-plus', '+');
      } else {
        const input = row.createEl('input', {
          cls: 'dnd5e-cb-ability-input',
          attr: { type: 'number', min: '3', max: '18' },
        });
        input.value = String(score);
        input.addEventListener('input', () => {
          d.abilities[a] = input.valueAsNumber;
          this.drawPreview();
        });
      }
    });
  }

  /** The scores a method starts from; the typed ones stay as they are. */
  private useMethod(method: AbilityMethod): void {
    const d = this.draft;
    d.method = method;
    const assign = (values: number[]) =>
      ABILITIES.forEach((a, i) => (d.abilities[a] = values[i] ?? d.abilities[a]));
    if (method === 'standard') assign(STANDARD_ARRAY);
    else if (method === 'point-buy') assign(ABILITIES.map(() => 8));
    else if (method === 'rolled') assign(d.rolled);
  }

  /** Gives `ability` the score `value`; whoever had it gets the score `ability` had. */
  private swapScore(ability: (typeof ABILITIES)[number], value: number): void {
    const { abilities } = this.draft;
    const other = ABILITIES.find((a) => a !== ability && abilities[a] === value);
    if (other !== undefined) abilities[other] = abilities[ability];
    abilities[ability] = value;
  }

  // ── the equipment ──────────────────────────────────────────────────────────────────────────

  private drawEquipment(form: HTMLElement): void {
    const { rules, lang } = this.deps;
    const d = this.draft;
    const box = form.createDiv({ cls: 'dnd5e-cb-equipment' });
    const cls = rules.class(d.class);
    const background = rules.background(d.background);
    if (cls !== undefined) {
      const core = cls.features.find((f) => f.id === `${cls.id}-core`);
      const text = core === undefined ? '' : startingText(local(core.text, lang));
      this.drawSide(box, 'class', local(cls.name, lang), text);
    }
    if (background !== undefined) {
      const own = background.features.find((f) => f.id === `${background.id}-equipment`);
      this.drawSide(
        box,
        'background',
        local(background.name, lang),
        own ? local(own.text, lang) : '',
      );
    }
  }

  /**
   * One side's starting equipment: the printed text, a pill per option (A, B, …), and what the taken
   * option holds, with a select for each "of your choice" item.
   */
  private drawSide(box: HTMLElement, side: EquipmentSide, name: string, markdown: string): void {
    const { t, rules, lang } = this.deps;
    const d = this.draft;
    const options = startingOptions(d, rules, side);
    const block = box.createDiv({ cls: ['dnd5e-cb-equip-side', `dnd5e-cb-equip-${side}`] });
    block.createDiv({ cls: 'dnd5e-builder-label', text: name });
    if (markdown !== '') {
      const text = block.createDiv({ cls: ['dnd5e-cb-equip-text', 'markdown-rendered'] });
      this.deps.render(markdown, text, this.equipment!);
    }
    if (options.length === 0) return;
    const pills = block.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-cb-options'] });
    options.forEach((_, i) => {
      const letter = String.fromCharCode(65 + i);
      pill(pills, t('characterBuilder.option', { letter }), d.equipment[side] === i, () =>
        this.set(() => this.takeOption(side, d.equipment[side] === i ? null : i)),
      ).addClass('dnd5e-cb-option');
    });
    const at = d.equipment[side];
    const option = at === null ? undefined : options[at];
    if (option === undefined) return;
    const list = block.createEl('ul', { cls: 'dnd5e-cb-option-items' });
    option.items.forEach((entry, i) => {
      const row = list.createEl('li');
      const count = entry.quantity === 1 ? '' : `${entry.quantity} × `;
      if (entry.choose === undefined) {
        row.setText(`${count}${this.itemText(entry.item ?? '')}`);
        return;
      }
      // The label and the select wrap together inside the list item, which keeps its bullet.
      const pick = row.createDiv({ cls: 'dnd5e-cb-pick' });
      const label = `${count}${this.chooseName(entry.choose)}`;
      pick.createSpan({ text: label });
      const select = pick.createEl('select', { cls: 'dropdown', attr: { 'aria-label': label } });
      select.createEl('option', { text: t('characterBuilder.pick'), attr: { value: '' } });
      const picks = pickOptions(entry.choose, rules).map((id) => ({ id, text: this.itemText(id) }));
      picks.sort((a, b) => a.text.localeCompare(b.text, lang));
      for (const { id, text } of picks) select.createEl('option', { text, attr: { value: id } });
      const key = `${side}/${i}`;
      select.value = d.equipment.picks[key] ?? '';
      select.addEventListener('change', () =>
        this.set(() => {
          if (select.value === '') delete d.equipment.picks[key];
          else d.equipment.picks[key] = select.value;
        }),
      );
    });
    if (option.gp > 0) list.createEl('li', { text: `${option.gp} ${t('sheet.coin.gp')}` });
  }

  /** An item's name in the dialog's language, as read. */
  private itemText(id: string): string {
    const { rules, lang } = this.deps;
    return displayName(local(itemName({ item: id }, rules), lang), lang);
  }

  /** What an "of your choice" item is: "Musical Instrument", "Artisan's Tools or Musical Instrument". */
  private chooseName(choose: StartingChoose | StartingChoose[]): string {
    const { t } = this.deps;
    const kinds = Array.isArray(choose) ? choose : [choose];
    return kinds
      .map((k) =>
        k === 'holy-symbol' ? t('characterBuilder.holySymbol') : t(`addItem.cat.${k}` as StringKey),
      )
      .join(t('characterBuilder.or'));
  }

  // ── the preview ────────────────────────────────────────────────────────────────────────────

  /** The sentence for a problem code of `draftProblems`. */
  private problem(code: string, slots: ChoiceSlot[]): string {
    const { t } = this.deps;
    if (code.startsWith('equipment:'))
      return this.equipmentProblem(code.slice('equipment:'.length));
    if (!code.startsWith('choice:')) return t(`characterBuilder.problem.${code}` as StringKey);
    const slot = slots.find((s) => s.key === code.slice('choice:'.length));
    if (slot === undefined) return code;
    const what = slotName(slot, this.deps.lang);
    const held = heldElsewhere(this.draft, this.deps.rules, slot.key);
    if (held.length > 0) {
      const values = held
        .map((id) => {
          const option = slot.options.find((o) => o.id === id);
          return option === undefined ? id : local(option.name, this.deps.lang);
        })
        .join(', ');
      return t('characterBuilder.problem.held', { what, values });
    }
    return slot.chosen.length < slot.wanted
      ? t('characterBuilder.problem.choice', { n: slot.wanted - slot.chosen.length, what })
      : t('characterBuilder.problem.each', { what });
  }

  /** The sentence for `equipment:<side>` or `equipment:<side>/<position>`. */
  private equipmentProblem(code: string): string {
    const { t, rules, lang } = this.deps;
    const [side, position] = code.split('/') as [EquipmentSide, string | undefined];
    if (position === undefined) {
      const def =
        side === 'class' ? rules.class(this.draft.class) : rules.background(this.draft.background);
      return t('characterBuilder.problem.equipment', { what: def ? local(def.name, lang) : side });
    }
    const at = this.draft.equipment[side];
    const entry =
      at === null
        ? undefined
        : startingOptions(this.draft, rules, side)[at]?.items[Number(position)];
    const what = entry?.choose === undefined ? code : this.chooseName(entry.choose);
    return t('characterBuilder.problem.pick', { what });
  }

  private drawPreview(): void {
    const { t, lang, rules } = this.deps;
    const d = this.draft;
    const sheet = derive(this.character(), rules);
    const problems = draftProblems(d, rules);
    const slots = this.slots();
    const card = this.previewEl;
    card.empty();
    card.addClass('dnd5e-npc-card', 'dnd5e-cb-preview', 'dnd5e-cs');
    sectionHead(card, t('npc.preview')).addClass('dnd5e-npc-card-eyebrow');
    sheetHead(
      card,
      t,
      d.name.trim() === '' ? t('characterBuilder.unnamed') : d.name,
      this.sub(),
      String(sheet.hp.total),
    );
    keyTiles(card, t, builtTiles(sheet, lang, t));
    abilityColumn(card, t, sheet, (box, _i, value) =>
      box.createSpan({ cls: 'dnd5e-cs-ability-mod', text: signed(value) }),
    );
    const list = card.createEl('ul', { cls: 'dnd5e-cb-problems' });
    for (const code of problems) list.createEl('li', { text: this.problem(code, slots) });
    const create = card.createEl('button', {
      cls: 'mod-cta dnd5e-cb-create',
      text: t('characterBuilder.create'),
    });
    create.disabled = problems.length > 0 || this.busy;
    create.addEventListener('click', () => void this.finish());
  }

  /** Species, class and background, as far as they are chosen. */
  private sub(): string {
    const { rules, lang } = this.deps;
    const d = this.draft;
    const name = (found: { name: { en: string; de?: string } } | undefined) =>
      found === undefined ? '' : local(found.name, lang);
    return [
      name(rules.species(d.species)),
      name(rules.class(d.class)),
      name(rules.background(d.background)),
    ]
      .filter((p) => p !== '')
      .join(' · ');
  }

  private async finish(): Promise<void> {
    if (this.busy || draftProblems(this.draft, this.deps.rules).length > 0) return;
    this.busy = true;
    this.drawPreview();
    let path: string;
    try {
      path = await this.deps.create(this.draft);
    } catch (error) {
      this.busy = false;
      this.drawPreview();
      new Notice(this.deps.t('characterBuilder.failed', { reason: String(error) }));
      return;
    }
    // The note exists now: the dialog goes either way, or a second click would write another one.
    this.close();
    try {
      await this.deps.open(path);
    } catch (error) {
      new Notice(this.deps.t('characterBuilder.openFailed', { path, reason: String(error) }));
    }
  }
}

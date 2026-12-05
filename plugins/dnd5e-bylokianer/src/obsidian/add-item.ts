// The Add item dialog of the character sheet. Two tabs: the SRD 5.2.1 catalogue (one search over
// English and German names, filter pills, at most 100 results beside the picked item's details:
// what it is, its text, what a magic item is made of, the quantity, Add) and an own item (name,
// text, quantity, bonuses). A pack is added as its contents. The dialog stays open after Add, so
// several items go in one sitting; each Add hands its entries over to be written into the note in
// one operation.

import {
  type ArmorDef,
  BONUS_TARGETS,
  catalogue,
  type CatalogueEntry,
  type InventoryEntry,
  itemName,
  type ItemDef,
  type ItemKind,
  local,
  matchingBase,
  type Rules,
  searchCatalogue,
  type ToolDef,
  type WeaponDef,
} from '@obsidian-plugins/rules';
import { type App, Component, Modal } from 'obsidian';

import type { StringKey, T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import { pill } from './choice-slots';
import { decimal, targetName } from './sheet-inventory';
import { split } from './ui/blocks';

export interface AddItemDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  /** Renders an item's Markdown text, owned by `component`. */
  render: (markdown: string, target: HTMLElement, component: Component) => void;
  /** Writes the entries into the note in one operation; rejects when it could not. */
  add: (entries: InventoryEntry[]) => Promise<void>;
}

/** The most results drawn at once. */
const SHOWN = 100;

const KINDS: readonly (ItemKind | 'all')[] = ['all', 'weapon', 'armor', 'gear', 'tool', 'magic'];

/** An entry's category as the SRD names it, or a magic item's rarity. */
function category(entry: CatalogueEntry, t: T): string {
  const def = entry.def;
  switch (entry.kind) {
    case 'armor':
      return t(`addItem.cat.${(def as ArmorDef).category}`);
    case 'weapon': {
      const w = def as WeaponDef;
      return t(`addItem.cat.${w.category}-${w.ranged ? 'ranged' : 'melee'}`);
    }
    case 'tool':
      return t(`addItem.cat.${(def as ToolDef).category}`);
    case 'gear':
      return t(`addItem.cat.${(def as ItemDef).category}` as StringKey);
    case 'magic':
      return t(`addItem.rarity.${(def as ItemDef).magic!.rarity}`);
  }
}

/** Category or rarity, the attunement mark, cost and weight; `full` names who may attune. */
function facts(entry: CatalogueEntry, t: T, lang: Lang, full = false): string[] {
  const def = entry.def;
  const parts = [category(entry, t)];
  const magic = 'magic' in def ? def.magic : undefined;
  if (magic?.attunement === true) {
    const by = full && magic.attuneBy !== undefined ? ` ${local(magic.attuneBy, lang)}` : '';
    parts.push(`${t('addItem.attunement')}${by}`);
  }
  if (def.cost !== undefined) {
    parts.push(`${decimal(def.cost.amount, 2, lang)} ${t(`sheet.coin.${def.cost.coin}`)}`);
  }
  if (def.weight !== undefined) {
    // German in kilograms at half the pounds, as the German SRD prints them.
    const n = decimal(lang === 'de' ? def.weight / 2 : def.weight, 2, lang);
    parts.push(t('sheet.inventory.loadOnly', { n }));
  }
  return parts;
}

export class AddItemModal extends Modal {
  private readonly list: CatalogueEntry[];
  private tab: 'rules' | 'own' = 'rules';
  private query = '';
  private kind: ItemKind | 'all' = 'all';
  private picked: CatalogueEntry | null = null;
  /** The base picked for the picked magic item; empty while none is chosen. */
  private of = '';
  private quantity = 1;
  private own = { name: '', text: '', quantity: 1, bonuses: [] as { to: string; value: string }[] };
  /** The last line saying what was added. */
  private added = '';
  /** True while `add` runs, so a second click adds nothing. */
  private busy = false;
  private bodyEl!: HTMLElement;
  private listEl!: HTMLElement;
  private detailsEl!: HTMLElement;
  private texts: Component | null = null;
  /** Set once closed, so a write that ends later draws nothing. */
  private closed = false;

  constructor(
    app: App,
    private readonly deps: AddItemDeps,
  ) {
    super(app);
    this.list = catalogue(deps.rules);
  }

  onOpen(): void {
    const { t } = this.deps;
    this.setTitle(t('addItem.title'));
    this.modalEl.addClass('dnd5e-ai-modal');
    const el = this.contentEl;
    el.addClass('dnd5e-ai');
    const tabs = el.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-ai-tabs'] });
    for (const [tab, key] of [
      ['rules', 'addItem.rules'],
      ['own', 'addItem.own'],
    ] as const) {
      pill(tabs, t(key), this.tab === tab, () => {
        this.tab = tab;
        this.added = '';
        tabs.querySelectorAll('button').forEach((b, i) => {
          const on = i === (tab === 'rules' ? 0 : 1);
          b.toggleClass('is-active', on);
          b.setAttr('aria-pressed', String(on));
        });
        this.drawBody();
      });
    }
    this.bodyEl = el.createDiv({ cls: 'dnd5e-ai-body' });
    this.drawBody();
  }

  onClose(): void {
    this.closed = true;
    this.texts?.unload();
    this.texts = null;
    this.contentEl.empty();
  }

  private drawBody(): void {
    this.bodyEl.empty();
    if (this.tab === 'rules') this.drawCatalogue();
    else this.drawOwn();
  }

  // ── the catalogue ──────────────────────────────────────────────────────────────────────────

  private drawCatalogue(): void {
    const { t } = this.deps;
    const body = this.bodyEl;
    const search = body.createDiv({ cls: 'dnd5e-ai-search' });
    const input = search.createEl('input', {
      attr: { type: 'search', placeholder: t('addItem.search'), 'aria-label': t('addItem.search') },
    });
    input.value = this.query;
    input.addEventListener('input', () => {
      this.query = input.value;
      this.drawList();
    });
    const kinds = body.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-ai-kinds'] });
    for (const kind of KINDS) {
      pill(kinds, t(`addItem.kind.${kind}`), this.kind === kind, () => {
        this.kind = kind;
        kinds.querySelectorAll('button').forEach((b, i) => {
          b.toggleClass('is-active', KINDS[i] === kind);
          b.setAttr('aria-pressed', String(KINDS[i] === kind));
        });
        this.drawList();
      });
    }
    const { list, details } = split(body);
    this.listEl = list;
    this.listEl.addClass('dnd5e-ai-results');
    this.detailsEl = details;
    this.detailsEl.addClass('dnd5e-ai-details');
    this.drawList();
    this.drawDetails();
  }

  private drawList(): void {
    const { t, lang } = this.deps;
    const list = this.listEl;
    list.empty();
    const found = searchCatalogue(this.list, this.query, this.kind, lang);
    if (found.length === 0) list.createDiv({ cls: 'dnd5e-cb-hint', text: t('addItem.none') });
    for (const entry of found.slice(0, SHOWN)) {
      const row = list.createEl('button', {
        cls: entry === this.picked ? 'dnd5e-ai-result is-selected' : 'dnd5e-ai-result',
        attr: { 'data-id': entry.id, 'aria-pressed': String(entry === this.picked) },
      });
      row.createSpan({ cls: 'dnd5e-ai-result-name', text: local(entry.name, lang) });
      row.createSpan({ cls: 'dnd5e-ai-result-meta', text: facts(entry, t, lang).join(' · ') });
      row.addEventListener('click', () => this.pick(entry));
    }
    if (found.length > SHOWN) {
      list.createDiv({
        cls: 'dnd5e-ai-more',
        text: t('addItem.more', { n: found.length - SHOWN }),
      });
    }
  }

  private pick(entry: CatalogueEntry): void {
    this.picked = entry;
    // The base the search named (`longsword +1`), else none: the player chooses.
    this.of = matchingBase(entry, this.query) ?? '';
    this.quantity = 1;
    this.added = '';
    for (const row of this.listEl.querySelectorAll<HTMLElement>('.dnd5e-ai-result')) {
      const on = row.dataset.id === entry.id;
      row.toggleClass('is-selected', on);
      row.setAttr('aria-pressed', String(on));
    }
    this.drawDetails();
    // In one column the details sit under the list.
    this.detailsEl.scrollIntoView?.({ block: 'nearest' });
  }

  /** The entries one Add writes: a pack's contents, else the item. */
  private entries(entry: CatalogueEntry): InventoryEntry[] {
    const q = this.quantity;
    const contents = 'contents' in entry.def ? entry.def.contents : undefined;
    if (contents !== undefined) {
      return contents.map((c) => ({ item: c.item, quantity: c.quantity * q }));
    }
    const out: InventoryEntry = { item: entry.id };
    if ((entry.bases?.length ?? 0) > 1 && this.of !== '') out.of = this.of;
    if (q !== 1) out.quantity = q;
    return [out];
  }

  private drawDetails(): void {
    const { t, lang, rules } = this.deps;
    const el = this.detailsEl;
    el.empty();
    this.texts?.unload();
    this.texts = null;
    const entry = this.picked;
    if (entry === null) {
      el.createDiv({ cls: 'dnd5e-cb-hint', text: t('addItem.pick') });
      return;
    }
    el.createDiv({ cls: 'dnd5e-ai-name', text: local(entry.name, lang) });
    el.createDiv({ cls: 'dnd5e-ai-facts', text: facts(entry, t, lang, true).join(' · ') });
    const text = 'text' in entry.def ? entry.def.text : undefined;
    if (text !== undefined) {
      this.texts = new Component();
      this.texts.load();
      this.deps.render(local(text, lang), el.createDiv({ cls: 'dnd5e-ai-text' }), this.texts);
    }
    const pack = 'contents' in entry.def && entry.def.contents !== undefined;
    if (pack) el.createDiv({ cls: 'dnd5e-cb-hint', text: t('addItem.pack') });

    const form = el.createDiv({ cls: 'dnd5e-ai-form' });
    const choose = (entry.bases?.length ?? 0) > 1;
    const ready = () => !choose || this.of !== '';
    let add: HTMLButtonElement | null = null;
    if (choose) {
      const label = form.createEl('label', { cls: 'dnd5e-ai-of' });
      label.createSpan({ text: t('addItem.madeOf') });
      const select = label.createEl('select', { cls: 'dropdown' });
      select.createEl('option', { text: t('addItem.choose'), value: '' });
      const bases = [...entry.bases!].sort((a, b) =>
        local(a.name, lang).localeCompare(local(b.name, lang), lang),
      );
      for (const b of bases) select.createEl('option', { text: local(b.name, lang), value: b.id });
      select.value = this.of;
      select.addEventListener('change', () => {
        this.of = select.value;
        if (add !== null) add.disabled = this.busy || !ready();
      });
    }
    this.quantityField(form, this.quantity, (n) => (this.quantity = n));
    add = this.addButton(form, ready);
    add.addEventListener('click', () => {
      if (!ready()) return;
      const name = (e: InventoryEntry) => local(itemName(e, rules), lang);
      const entries = this.entries(entry);
      const what = pack ? local(entry.name, lang) : name(entries[0]!);
      void this.run(entries, this.quantity > 1 ? `${what} × ${this.quantity}` : what).then(() => {
        if (!this.closed) this.drawDetails();
      });
    });
    this.addedLine(el);
  }

  // ── an own item ────────────────────────────────────────────────────────────────────────────

  private drawOwn(): void {
    const { t, lang } = this.deps;
    const own = this.own;
    const form = this.bodyEl.createDiv({ cls: 'dnd5e-ai-own' });
    const field = (key: StringKey) => {
      const label = form.createEl('label', { cls: 'dnd5e-ai-field' });
      label.createSpan({ text: t(key) });
      return label;
    };
    const name = field('addItem.name').createEl('input', {
      cls: 'dnd5e-ai-own-name',
      attr: { type: 'text', required: '' },
    });
    name.value = own.name;
    const text = field('addItem.text').createEl('textarea', { cls: 'dnd5e-ai-own-text' });
    text.rows = 3;
    text.value = own.text;
    text.addEventListener('input', () => (own.text = text.value));

    form.createDiv({ cls: 'dnd5e-ai-label', text: t('addItem.bonuses') });
    own.bonuses.forEach((b, i) => {
      const row = form.createDiv({ cls: 'dnd5e-ai-bonus' });
      const select = row.createEl('select', { cls: 'dropdown' });
      select.setAttr('aria-label', t('sheet.inventory.bonusTo'));
      for (const to of BONUS_TARGETS) {
        select.createEl('option', { text: targetName(to, t, lang), value: to });
      }
      select.value = b.to;
      select.addEventListener('change', () => (b.to = select.value));
      const value = row.createEl('input', {
        attr: { type: 'text', inputmode: 'numeric', 'aria-label': t('sheet.inventory.bonusValue') },
      });
      value.placeholder = t('sheet.inventory.bonusValue');
      value.value = b.value;
      value.addEventListener('input', () => {
        b.value = value.value;
        update();
      });
      const remove = row.createEl('button', { cls: 'dnd5e-ai-bonus-remove', text: '×' });
      remove.setAttr('aria-label', t('addItem.bonusRemove'));
      remove.addEventListener('click', () => {
        own.bonuses.splice(i, 1);
        this.drawBody();
      });
    });
    form
      .createEl('button', { cls: 'dnd5e-ai-bonus-add', text: `+ ${t('addItem.bonusAdd')}` })
      .addEventListener('click', () => {
        own.bonuses.push({ to: BONUS_TARGETS[0]!, value: '' });
        this.drawBody();
      });

    const row = form.createDiv({ cls: 'dnd5e-ai-form' });
    this.quantityField(row, own.quantity, (n) => (own.quantity = n));
    /** The bonuses typed, or null while one is not a whole number other than 0. */
    const bonuses = () => {
      const out = own.bonuses.map((b) => ({ to: b.to, value: whole(b.value) }));
      return out.every((b) => b.value !== null)
        ? out.map((b) => ({ to: b.to, value: b.value!, why: own.name.trim() }))
        : null;
    };
    const add = this.addButton(row, () => own.name.trim() !== '' && bonuses() !== null);
    const update = () => {
      add.disabled = this.busy || own.name.trim() === '' || bonuses() === null;
    };
    name.addEventListener('input', () => {
      own.name = name.value;
      update();
    });
    update();
    add.addEventListener('click', () => {
      const entry: InventoryEntry = { name: own.name.trim(), quantity: own.quantity };
      if (own.text.trim() !== '') entry.text = own.text.trim();
      const list = bonuses() ?? [];
      if (list.length > 0) entry.bonuses = list;
      void this.run([entry], entry.name!).then((ok) => {
        if (ok) this.own = { name: '', text: '', quantity: 1, bonuses: [] };
        if (!this.closed) this.drawBody();
      });
    });
    this.addedLine(form);
  }

  // ── shared parts ───────────────────────────────────────────────────────────────────────────

  private quantityField(parent: HTMLElement, value: number, set: (n: number) => void): void {
    const label = parent.createEl('label', { cls: 'dnd5e-ai-quantity' });
    label.createSpan({ text: this.deps.t('addItem.quantity') });
    const input = label.createEl('input', { attr: { type: 'number', min: '1', step: '1' } });
    input.value = String(value);
    input.addEventListener('input', () => {
      const n = Number(input.value);
      set(Number.isInteger(n) && n >= 1 ? n : 1);
    });
  }

  /** Add, disabled while an Add runs or while `ready` says no. */
  private addButton(parent: HTMLElement, ready: () => boolean): HTMLButtonElement {
    const add = parent.createEl('button', {
      cls: 'mod-cta dnd5e-ai-add',
      text: this.deps.t('addItem.add'),
    });
    add.disabled = this.busy || !ready();
    return add;
  }

  private addedLine(parent: HTMLElement): void {
    if (this.added !== '') {
      parent.createDiv({
        cls: 'dnd5e-ai-added',
        text: this.deps.t('addItem.added', { name: this.added }),
      });
    }
  }

  /** Adds the entries in one write; true, and `what` is shown as added, when it was written. */
  private async run(entries: InventoryEntry[], what: string): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    this.bodyEl.querySelectorAll<HTMLButtonElement>('.dnd5e-ai-add').forEach((b) => {
      b.disabled = true;
    });
    let ok = true;
    try {
      await this.deps.add(entries);
    } catch {
      // The write said why already.
      ok = false;
    }
    this.busy = false;
    this.added = ok ? what : '';
    return ok;
  }
}

/** A whole number other than 0 (a true minus sign allowed), else null. */
function whole(raw: string): number | null {
  const s = raw.trim().replace('−', '-');
  const n = /^[+-]?\d+$/.test(s) ? Number(s) : 0;
  return n === 0 ? null : n;
}

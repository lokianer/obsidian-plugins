// The choice drawing the character dialogs share (New character, Level up): tiles and pills, one
// block per open choice — subclasses and feats as tiles with their book, other options as pills,
// ability points as − / +, spells with a search — and, for a choice the level lets the character
// swap, the row that replaces one held value. The dialog owns the draft: every click hands the new
// values back through `choose` or `swap`.

import { ABILITIES, type ChoiceSlot, local, type Rules } from '@obsidian-plugins/rules';
import { setIcon } from 'obsidian';

import { bookTitle } from '../catalogue/books';
import { isRecordSlot } from '../character/level-up';
import type { T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import { spellName } from '../spells/meta';
import type { SrdSpell } from '../spells/model';

export interface SlotDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  /** The spells a spell choice offers. */
  spells: readonly SrdSpell[];
  /**
   * The spell a held id names, keyed as `spells` keys it (`heldSpell`): `phb24/hex` and
   * `srd52/hex` are the offered `hex`, `branding-smite` keeps its own.
   */
  spell: (id: string) => SrdSpell | undefined;
  /** The spell search text per choice (a replacement's under `<key>/replace`), kept across draws. */
  queries: Map<string, string>;
  /** Stores the slot's new values; the dialog draws again. */
  choose: (slot: ChoiceSlot, values: string[]) => void;
  /** Stores the slot's swap `[old, new]` (`new` empty while only the old one is picked), or none. */
  swap?: (slot: ChoiceSlot, pair: [string, string] | null) => void;
  /** The slot's swap as the dialog holds it, a half-picked one included. */
  swapOf?: (slot: ChoiceSlot) => [string, string] | null;
}

/** The key a held id has among the offered spells (see `SlotDeps.spell`); an unknown id its own. */
const heldKey = (id: string, deps: SlotDeps) => deps.spell(id)?.index ?? id;

export function tile(
  parent: HTMLElement,
  icon: string,
  name: string,
  line: string,
  options: { selected: boolean; click: () => void; disabled?: boolean; book?: string },
): HTMLButtonElement {
  const { selected, click, disabled = false, book } = options;
  const cls = ['dnd5e-npc-tile'];
  if (selected) cls.push('is-selected');
  if (disabled) cls.push('is-blocked');
  const button = parent.createEl('button', { cls, attr: { 'aria-pressed': String(selected) } });
  button.disabled = disabled;
  setIcon(button.createDiv({ cls: 'dnd5e-npc-tile-icon' }), icon);
  const text = button.createDiv({ cls: 'dnd5e-npc-tile-text' });
  text.createDiv({ cls: 'dnd5e-npc-tile-name', text: name });
  if (line !== '') text.createDiv({ cls: 'dnd5e-npc-tile-line', text: line });
  if (book !== undefined) text.createDiv({ cls: 'dnd5e-npc-tile-book', text: book });
  button.addEventListener('click', () => {
    if (!button.disabled) click();
  });
  return button;
}

export function pill(
  parent: HTMLElement,
  text: string,
  on: boolean,
  click: () => void,
  disabled = false,
): HTMLButtonElement {
  const pill = parent.createEl('button', {
    cls: on
      ? ['dnd5e-builder-flag', 'dnd5e-pill', 'is-active']
      : ['dnd5e-builder-flag', 'dnd5e-pill'],
    text,
    attr: { 'aria-pressed': String(on) },
  });
  pill.disabled = disabled;
  pill.addEventListener('click', click);
  return pill;
}

/** A slot's name: its feature's, with the choice's own when that says more. */
export function slotName(slot: ChoiceSlot, lang: Lang): string {
  const feature = local(slot.feature.name, lang);
  const choice = local(slot.choice.name, lang);
  return feature.toLowerCase() === choice.toLowerCase() ? feature : `${feature} · ${choice}`;
}

/** The name of a value a slot holds or offers: a spell, an option, a feat, or the id itself. */
export function valueName(slot: ChoiceSlot, id: string, deps: SlotDeps): string {
  const { lang, rules } = deps;
  if (slot.spells !== undefined) {
    const spell = deps.spell(id);
    return spell === undefined ? id : spellName(spell, lang);
  }
  const from = slot.choice.from;
  const named =
    slot.options.find((o) => o.id === id) ??
    ('options' in from ? from.options.find((o) => o.id === id) : undefined) ??
    rules.feat(id) ??
    rules.subclass(id);
  return named === undefined ? id : local(named.name, lang);
}

export function drawSlot(form: HTMLElement, slot: ChoiceSlot, deps: SlotDeps): void {
  const block = form.createDiv({ cls: 'dnd5e-cb-slot' });
  block.dataset.key = slot.key;
  block.dataset.wanted = String(slot.wanted);
  block.dataset.chosen = String(slot.chosen.length);
  const head = block.createDiv({ cls: 'dnd5e-cb-slot-head' });
  head.createSpan({ cls: 'dnd5e-cb-slot-name', text: slotName(slot, deps.lang) });
  if (slot.wanted > 0) {
    head.createSpan({
      cls: 'dnd5e-cb-slot-count',
      text: deps.t('characterBuilder.chosen', { n: slot.chosen.length, wanted: slot.wanted }),
    });
    if (slot.choice.gives === 'ability') drawPoints(block, slot, deps);
    else if (slot.spells !== undefined) drawSpells(block, slot, deps);
    else if (isRecordSlot(slot)) drawRecords(block, slot, deps);
    else {
      const pills = block.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-cb-pills'] });
      for (const o of slot.options) {
        if (o.id === swappedIn(slot, deps) && !slot.chosen.includes(o.id)) continue;
        pill(pills, local(o.name, deps.lang), slot.chosen.includes(o.id), () =>
          pick(slot, o.id, deps),
        ).dataset.id = o.id;
      }
    }
  }
  if (slot.replace !== undefined && deps.swap !== undefined) drawReplace(block, slot, deps);
}

/**
 * Subclasses and feats as tiles: the name, the summary (else the first line of the first feature's
 * text) and the book; a hint when the book filter left none.
 */
function drawRecords(block: HTMLElement, slot: ChoiceSlot, deps: SlotDeps): void {
  const { lang, rules } = deps;
  if (slot.options.length === 0) {
    block.createDiv({ cls: 'dnd5e-cb-hint', text: deps.t('levelUp.noneInBooks') });
    return;
  }
  const grid = block.createDiv({ cls: ['dnd5e-npc-tiles', 'dnd5e-cb-tiles'] });
  for (const o of slot.options) {
    if (o.id === swappedIn(slot, deps) && !slot.chosen.includes(o.id)) continue;
    const record = rules.subclass(o.id) ?? rules.feat(o.id);
    const text = o.summary ?? record?.features[0]?.text;
    const icon = 'subclasses' in slot.choice.from ? 'sparkles' : 'award';
    const [name, line, book] = [
      local(o.name, lang),
      text === undefined ? '' : firstLine(local(text, lang)),
      bookTitle(o.source, lang),
    ];
    const button = tile(grid, icon, name, line, {
      selected: slot.chosen.includes(o.id),
      book,
      // One to choose: another tile takes the place of the chosen one.
      click: () =>
        slot.wanted === 1 && !slot.chosen.includes(o.id)
          ? deps.choose(slot, [o.id])
          : pick(slot, o.id, deps),
    });
    button.dataset.id = o.id;
    // The line is clamped to two lines: the whole of it as tooltip and in the label.
    if (line !== '') button.setAttr('title', line);
    button.setAttr('aria-label', line === '' ? `${name} (${book})` : `${name}: ${line} (${book})`);
  }
}

/** The first line of a Markdown text with its emphasis marks taken out. */
function firstLine(markdown: string): string {
  const line = markdown.split('\n').find((l) => l.trim() !== '') ?? '';
  return line
    .replace(/^[#>*\-\s]+/, '')
    .replace(/[*_]+/g, '')
    .trim();
}

/** The new value of the slot's swap, or ''. */
function swappedIn(slot: ChoiceSlot, deps: SlotDeps): string {
  return (deps.swapOf?.(slot) ?? slot.replace?.chosen ?? ['', ''])[1];
}

/** Adds `id` to the slot's choice or takes it out; nothing is added beyond what is wanted. */
function pick(slot: ChoiceSlot, id: string, deps: SlotDeps): void {
  const now = [...slot.chosen];
  const at = now.indexOf(id);
  if (at !== -1) now.splice(at, 1);
  else if (now.length < slot.wanted) now.push(id);
  else return;
  deps.choose(slot, now);
}

/** Ability points: − / + per ability. */
function drawPoints(block: HTMLElement, slot: ChoiceSlot, deps: SlotDeps): void {
  const short = deps.t('statblock.abilities').split(',');
  const grid = block.createDiv({ cls: 'dnd5e-cb-points-grid' });
  for (const o of slot.options) {
    const count = slot.chosen.filter((id) => id === o.id).length;
    const i = ABILITIES.findIndex((a) => a === o.id);
    const row = grid.createDiv({ cls: 'dnd5e-cb-point' });
    row.createSpan({ cls: 'dnd5e-cb-point-name', text: short[i] ?? local(o.name, deps.lang) });
    const change = (delta: number, cls: string, label: string) => {
      const button = row.createEl('button', { cls, text: label });
      button.disabled =
        delta < 0
          ? count === 0
          : count >= (slot.each ?? slot.wanted) || slot.chosen.length >= slot.wanted;
      button.addEventListener('click', () => {
        if (button.disabled) return;
        const now = [...slot.chosen];
        if (delta > 0) now.push(o.id);
        else now.splice(now.lastIndexOf(o.id), 1);
        deps.choose(slot, now);
      });
    };
    change(-1, 'dnd5e-cb-minus', '−');
    row.createSpan({ cls: 'dnd5e-cb-point-count', text: String(count) });
    change(1, 'dnd5e-cb-plus', '+');
  }
}

/**
 * The spells a spell slot offers: its lists' cantrips, or their leveled spells up to the level, of
 * its schools when it names them, limited to a spellbook's when the slot has one; the spells the
 * character holds elsewhere are left out.
 */
function spellOptions(slot: ChoiceSlot, deps: SlotDeps): SrdSpell[] {
  const { lang, spells } = deps;
  const spec = slot.spells;
  if (spec === undefined) return [];
  const taken = new Set(spec.taken.map((id) => heldKey(id, deps)));
  const book = spec.from?.map((id) => heldKey(id, deps));
  const from = slot.choice.from;
  const exact = 'spells' in from && typeof from.level === 'number';
  const fits = (level: number) =>
    spec.maxLevel === 0
      ? level === 0
      : exact
        ? level === spec.maxLevel
        : level >= 1 && level <= spec.maxLevel;
  return spells
    .filter(
      (s) =>
        spec.lists.some((list) => (s.classes as readonly string[]).includes(list)) &&
        (spec.school === undefined || spec.school.includes(s.school)) &&
        fits(s.level) &&
        (book === undefined || book.includes(s.index)) &&
        !taken.has(s.index),
    )
    .sort((a, b) => spellName(a, lang).localeCompare(spellName(b, lang), lang));
}

/**
 * A search field and the spells as pills; `chosen` ones always shown. Gives the pill container so
 * the caller can mark it.
 */
function spellPills(
  block: HTMLElement,
  key: string,
  options: SrdSpell[],
  chosen: (id: string) => boolean,
  click: (id: string) => void,
  deps: SlotDeps,
): HTMLElement {
  const search = block.createEl('input', {
    cls: 'dnd5e-npc-search dnd5e-cb-search',
    attr: { type: 'search', placeholder: deps.t('characterBuilder.searchSpells') },
  });
  search.value = deps.queries.get(key) ?? '';
  const pills = block.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-cb-pills', 'is-spells'] });
  const draw = () => {
    pills.empty();
    const query = search.value.trim().toLowerCase();
    for (const spell of options) {
      const name = spellName(spell, deps.lang);
      const on = chosen(spell.index);
      if (!on && query !== '' && !name.toLowerCase().includes(query)) continue;
      pill(pills, name, on, () => click(spell.index)).dataset.id = spell.index;
    }
  };
  search.addEventListener('input', () => {
    deps.queries.set(key, search.value);
    draw();
  });
  draw();
  return pills;
}

function drawSpells(block: HTMLElement, slot: ChoiceSlot, deps: SlotDeps): void {
  const chosen = slot.chosen.map((id) => heldKey(id, deps));
  // A chosen spell under another key (`phb24/hex`) is the pill of that key, not a second one.
  const offered = spellOptions(slot, deps).filter(
    (s) => slot.chosen.includes(s.index) || !chosen.includes(s.index),
  );
  // A pick the spellbook no longer holds stays listed (chosen) under its id so it can be taken out.
  const stale = slot.chosen.flatMap((id) => {
    const spell = deps.spell(id);
    return spell === undefined || offered.some((o) => o.index === id)
      ? []
      : [{ ...spell, index: id }];
  });
  // The value a swap of this level brings in is not offered a second time.
  const options = [...stale, ...offered].filter(
    (s) => s.index !== swappedIn(slot, deps) || slot.chosen.includes(s.index),
  );
  spellPills(
    block,
    slot.key,
    options,
    (id) => slot.chosen.includes(id),
    (id) => pick(slot, id, deps),
    deps,
  );
}

/**
 * "Replace one": the values held before this level as pills; once one is picked, what may take its
 * place. Picking the old one again takes the swap back.
 */
function drawReplace(block: HTMLElement, slot: ChoiceSlot, deps: SlotDeps): void {
  const { t } = deps;
  const replace = slot.replace!;
  const swap = deps.swap!;
  const [old, now] = deps.swapOf?.(slot) ?? replace.chosen ?? ['', ''];
  const row = block.createDiv({ cls: 'dnd5e-lu-replace' });
  row.createDiv({ cls: 'dnd5e-builder-label', text: t('levelUp.replaceOne') });
  const held = row.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-lu-replace-old'] });
  for (const id of replace.held) {
    pill(held, valueName(slot, id, deps), id === old, () =>
      swap(slot, id === old ? null : [id, '']),
    ).dataset.id = id;
  }
  if (old === '') return;
  row.createDiv({
    cls: 'dnd5e-builder-label',
    text: t('levelUp.replaceWith', { name: valueName(slot, old, deps) }),
  });
  const choose = (id: string) => swap(slot, [old, id === now ? '' : id]);
  if (slot.spells !== undefined) {
    const held = [old, ...slot.chosen].map((id) => heldKey(id, deps));
    const options = spellOptions(slot, deps).filter(
      (s) => s.index === now || !held.includes(s.index),
    );
    spellPills(row, `${slot.key}/replace`, options, (id) => id === now, choose, deps).addClass(
      'dnd5e-lu-replace-new',
    );
    return;
  }
  const pills = row.createDiv({ cls: ['dnd5e-builder-flags', 'dnd5e-lu-replace-new'] });
  for (const o of slot.options) {
    if (o.id !== now && (o.id === old || slot.chosen.includes(o.id))) continue;
    pill(pills, local(o.name, deps.lang), o.id === now, () => choose(o.id)).dataset.id = o.id;
  }
}

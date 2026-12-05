// The Inventory tab of the character sheet: the coins, attunement and weight on top with the Coins
// and Add item buttons, then the entries in note order (quantity, Equip, Attune, the item's text,
// remove), then the manual bonuses with a form to add one. Every control hands an operation to the
// sheet, which runs it against the note as it stands inside `processFrontMatter`; the sheet
// redraws from the note, so nothing here keeps state of its own. A hand-written note gets the same
// tab, without the pills that say what counts (its numbers are its own).

import {
  ABILITIES,
  BONUS_TARGETS,
  type Bonus,
  carried,
  COINS,
  coinValue,
  equippable,
  type InventoryEntry,
  inventoryEffects,
  itemName,
  local,
  type Rules,
  type Sheet,
  type SheetItem,
} from '@obsidian-plugins/rules';
import type { Component } from 'obsidian';

import {
  addBonus,
  type Belongings,
  entryKey,
  type EntryRef,
  readInventory,
  removeBonus,
  removeEntry,
  setAttuned,
  setEquipped,
  stepQuantity,
} from '../character/inventory-note';
import { typedWhole } from '../character/lenient';
import { saveName } from '../dice/checks';
import type { StringKey, T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import { signed } from './sheet-play';
import { pill, sectionHead, tile, tiles } from './ui/blocks';

export interface InventoryTabDeps {
  t: T;
  lang: Lang;
  rules: Rules;
  render: (markdown: string, target: HTMLElement, component: Component) => void;
  component: Component;
  /** Writes an operation on the belongings into the note. */
  change: (change: (b: Belongings) => Belongings) => void;
  addItem: () => void;
  coins: () => void;
  confirm: (title: string, text: string, ok: string) => Promise<boolean>;
}

/** The engine's codes about the inventory (in `Sheet.missing`): not choices still to make. */
export const isInventoryCode = (code: string): boolean =>
  /^item .+: (of|extra \w+)$/.test(code) ||
  /^attunement( |$)/.test(code) ||
  code.startsWith('bonus ');

/** An ability's name, English and German. */
export const ABILITY_NAMES: Record<string, [string, string]> = {
  str: ['Strength', 'Stärke'],
  dex: ['Dexterity', 'Geschicklichkeit'],
  con: ['Constitution', 'Konstitution'],
  int: ['Intelligence', 'Intelligenz'],
  wis: ['Wisdom', 'Weisheit'],
  cha: ['Charisma', 'Charisma'],
};

/** A number rounded to `places`, with a decimal comma for German. */
export const decimal = (n: number, places: number, lang: Lang) => {
  const f = 10 ** places;
  const s = String(Math.round(n * f) / f);
  return lang === 'de' ? s.replace('.', ',') : s;
};

/** A button the size of a tap target, its label for screen readers and as a tooltip. */
function button(parent: HTMLElement, cls: string, text: string, label: string): HTMLButtonElement {
  const b = parent.createEl('button', { cls, text });
  b.setAttr('aria-label', label);
  b.setAttr('title', label);
  return b;
}

/** A bonus target's UI name: `AC`, `Strength save`; an unknown one as written. */
export function targetName(to: string, t: T, lang: Lang): string {
  const fixed = new Map<string, StringKey>([
    ['ac', 'sheet.ac'],
    ['initiative', 'sheet.initiative'],
    ['hp', 'sheet.target.hp'],
    ['speed', 'sheet.speed'],
    ['attack', 'sheet.target.attack'],
    ['damage', 'sheet.target.damage'],
    ['saves', 'sheet.saves'],
    ['spell-attack', 'sheet.spellAttack'],
    ['spell-dc', 'sheet.dc'],
  ]);
  const key = fixed.get(to);
  if (key !== undefined) return t(key);
  const ability = (to: string) => (ABILITIES as readonly string[]).includes(to);
  const save = /^(\w+)-save$/.exec(to)?.[1];
  if (save !== undefined && ability(save)) return saveName(save, lang);
  return ability(to) ? ABILITY_NAMES[to]![lang === 'de' ? 1 : 0] : to;
}

/**
 * The tab. `sheet` is a built character's sheet, null for a hand-written note; `strength` the
 * Strength score for the carrying capacity, null when the note has none.
 */
export function inventoryTab(
  el: HTMLElement,
  deps: InventoryTabDeps,
  fm: Record<string, unknown>,
  sheet: Sheet | null,
  strength: number | null,
): void {
  const { t, rules } = deps;
  const { state, problems } = readInventory(fm);
  // A hand-written note's items as the engine sees them; its codes as `derive` reports them.
  const own = sheet === null ? inventoryEffects({ inventory: state.items }, rules, []) : null;
  const { items, attunement } = sheet ?? own!;
  const codes =
    own === null
      ? sheet!.missing.filter(isInventoryCode)
      : [
          ...own.problems,
          ...[...state.bonuses, ...state.items.flatMap((e) => e.bonuses ?? [])]
            .filter((b) => !BONUS_TARGETS.includes(b.to))
            .map((b) => `bonus ${b.to}`),
        ];
  const root = el.createDiv({ cls: 'dnd5e-inv' });
  warnings(root, deps, problems, codes, attunement.max);
  summary(root, deps, state, attunement, strength);
  if (items.length === 0) root.createDiv({ cls: 'dnd5e-cs-muted', text: t('sheet.noItems') });
  const list = root.createDiv({ cls: 'dnd5e-inv-list' });
  for (const item of items) entry(list, deps, state, item, attunement, sheet !== null);
  bonuses(root, deps, state.bonuses);
}

/** What cannot be read, and the engine's codes, in words. */
function warnings(
  el: HTMLElement,
  deps: InventoryTabDeps,
  problems: string[],
  codes: string[],
  max: number,
): void {
  const { t, lang, rules } = deps;
  const lines: string[] = [];
  if (problems.length > 0) lines.push(t('sheet.playUnreadable', { what: problems.join(', ') }));
  // An own item's code carries `own:<name>`.
  const name = (id: string) =>
    id.startsWith('own:') ? id.slice(4) : local(itemName({ item: id }, rules), lang);
  const words = (code: string) => {
    const of = /^item (.+): of$/.exec(code);
    if (of !== null) return t('sheet.inventory.noBase', { item: name(of[1]!) });
    const extra = /^item (.+): extra (\w+)$/.exec(code);
    if (extra !== null) {
      const [, id, field] = extra;
      const key = field === 'of' ? 'sheet.inventory.extraOf' : 'sheet.inventory.extraOwn';
      return t(key, { item: name(id!), field: field! });
    }
    if (code === 'attunement') return t('sheet.inventory.overAttuned', { max });
    if (code.startsWith('attunement ')) {
      return t('sheet.inventory.attunedTwice', { item: name(code.slice('attunement '.length)) });
    }
    return t('sheet.inventory.unknownBonus', { to: code.slice('bonus '.length) });
  };
  // Items first, then the bonuses.
  const ordered = [
    ...codes.filter((c) => !c.startsWith('bonus ')),
    ...codes.filter((c) => c.startsWith('bonus ')),
  ];
  for (const code of ordered) lines.push(words(code));
  for (const line of lines) el.createDiv({ cls: 'dnd5e-cs-warning dnd5e-inv-warning', text: line });
}

/** The coins held, their total, attunement and weight; the Coins and Add item buttons. */
function summary(
  el: HTMLElement,
  deps: InventoryTabDeps,
  state: Belongings,
  attunement: { used: number; max: number },
  strength: number | null,
): void {
  const { t, lang, rules } = deps;
  const box = el.createDiv({ cls: 'dnd5e-inv-summary' });
  const held = COINS.filter((c) => (state.coins[c] ?? 0) > 0);
  if (held.length > 0) {
    const coins = tiles(box);
    coins.addClass('dnd5e-inv-coins');
    for (const c of held) tile(coins, String(state.coins[c]), t(`sheet.coin.${c}`));
    box.createDiv({
      cls: 'dnd5e-inv-total',
      text: t('sheet.inventory.total', { n: decimal(coinValue(state.coins), 2, lang) }),
    });
  }
  const stats = tiles(box);
  stats.addClass('dnd5e-inv-stats');
  tile(stats, `${attunement.used} / ${attunement.max}`, t('sheet.inventory.attuned'));
  const { weight, capacity } = carried(
    { inventory: state.items },
    rules,
    state.coins,
    strength ?? 0,
  );
  // German in kilograms at half the pounds, as the German SRD prints them.
  const unit = (lb: number) => decimal(lang === 'de' ? lb / 2 : lb, 1, lang);
  const load = tile(
    stats,
    strength === null
      ? t('sheet.inventory.loadOnly', { n: unit(weight) })
      : t('sheet.inventory.load', { n: unit(weight), max: unit(capacity) }),
    t('sheet.inventory.weight'),
  ).el;
  if (strength !== null && weight > capacity) {
    load.addClass('is-over');
    load.setAttr('title', t('sheet.inventory.over'));
  }
  const actions = box.createDiv({ cls: 'dnd5e-inv-actions' });
  actions
    .createEl('button', { cls: 'dnd5e-inv-coins-button', text: t('sheet.inventory.coins') })
    .addEventListener('click', () => deps.coins());
  actions
    .createEl('button', { cls: 'mod-cta dnd5e-inv-add', text: t('sheet.inventory.addItem') })
    .addEventListener('click', () => deps.addItem());
}

/** One entry: its name and pills, its controls, its text. */
function entry(
  el: HTMLElement,
  deps: InventoryTabDeps,
  state: Belongings,
  item: SheetItem,
  attunement: { used: number; max: number },
  built: boolean,
): void {
  const { t, lang } = deps;
  const e = state.items[item.index];
  if (e === undefined) return;
  const name = local(item.name, lang);
  const row = el.createDiv({ cls: 'dnd5e-inv-item' });
  const head = row.createDiv({ cls: 'dnd5e-inv-head' });
  head.createSpan({
    cls: 'dnd5e-inv-name',
    text: item.quantity > 1 ? `${name} × ${item.quantity}` : name,
  });
  if (built && item.counted) {
    pill(head, t('sheet.inventory.counted'), true).addClass('dnd5e-inv-counted');
  }
  if (built && item.partial) {
    const p = pill(head, t('sheet.inventory.partial'));
    p.addClass('dnd5e-inv-partial');
    p.setAttr('title', t('sheet.inventory.partialHint'));
  }
  controls(row.createDiv({ cls: 'dnd5e-inv-controls' }), deps, state, item, e, attunement, name);
  const def = item.def;
  const text =
    e.item === undefined
      ? e.text
      : def !== null && 'text' in def && def.text !== undefined
        ? local(def.text, lang)
        : undefined;
  if (text !== undefined && text !== '') {
    const details = row.createEl('details', { cls: 'dnd5e-inv-text' });
    details.createEl('summary', { text: t('sheet.inventory.text') });
    const body = details.createDiv({ cls: 'dnd5e-inv-text-body' });
    // Rendered when first opened: a long text costs nothing on a redraw while it stays closed.
    let rendered = false;
    details.addEventListener('toggle', () => {
      if (!details.open || rendered) return;
      rendered = true;
      deps.render(text, body, deps.component);
    });
  }
}

/** An entry's − and +, Equip and Attune (where they apply), and × (asks first). */
function controls(
  el: HTMLElement,
  deps: InventoryTabDeps,
  state: Belongings,
  item: SheetItem,
  e: InventoryEntry,
  attunement: { used: number; max: number },
  name: string,
): void {
  const { t, rules, change } = deps;
  const ref: EntryRef = { index: item.index, key: entryKey(e) };
  const less = button(
    el,
    'dnd5e-inv-step dnd5e-inv-less',
    '−',
    t('sheet.inventory.less', { name }),
  );
  less.disabled = item.quantity <= 1;
  less.addEventListener('click', () => change(stepQuantity(ref, -1)));
  button(
    el,
    'dnd5e-inv-step dnd5e-inv-more',
    '+',
    t('sheet.inventory.more', { name }),
  ).addEventListener('click', () => change(stepQuantity(ref, 1)));

  if (equippable(e, rules)) {
    toggle(
      el,
      'dnd5e-inv-equip',
      [t('sheet.inventory.equip'), t('sheet.inventory.equipped')],
      item.equipped,
      (on) => change(setEquipped(ref, on)),
    );
  }
  if (item.needsAttunement) {
    const { used, max } = attunement;
    const attune = toggle(
      el,
      'dnd5e-inv-attune',
      [t('sheet.inventory.attune'), t('sheet.inventory.attunedOn')],
      item.attuned,
      (on) => change(setAttuned(ref, on, max, rules)),
    );
    // The reasons `setAttuned` refuses, checked again when the change is written.
    const copy = state.items.some(
      (x, i) => i !== item.index && x.attuned === true && entryKey(x) === ref.key,
    );
    const why = item.attuned
      ? null
      : copy
        ? t('sheet.inventory.attuneCopy')
        : used >= max
          ? t('sheet.inventory.attuneFull', { max })
          : null;
    if (why !== null) {
      attune.disabled = true;
      attune.setAttr('aria-description', why);
      attune.setAttr('title', why);
    }
  }
  button(el, 'dnd5e-inv-remove', '×', t('sheet.inventory.remove', { name })).addEventListener(
    'click',
    () => {
      void deps
        .confirm(
          t('sheet.inventory.removeTitle'),
          t('sheet.inventory.removeText', { name }),
          t('log.remove'),
        )
        .then((sure) => {
          if (sure) change(removeEntry(ref));
        });
    },
  );
}

/** A toggle button named by its state (`[off, on]`): pressed while `on`; a click asks for the other value. */
function toggle(
  parent: HTMLElement,
  cls: string,
  [off, onText]: [string, string],
  on: boolean,
  set: (on: boolean) => void,
): HTMLButtonElement {
  const b = parent.createEl('button', {
    cls: on ? `${cls} is-active` : cls,
    text: on ? onText : off,
  });
  b.setAttr('aria-pressed', String(on));
  b.addEventListener('click', () => set(!on));
  return b;
}

/** The manual bonuses, each with ×, and the form that adds one. */
function bonuses(el: HTMLElement, deps: InventoryTabDeps, list: Bonus[]): void {
  const { t, lang, change } = deps;
  sectionHead(el, t('sheet.inventory.bonuses'));
  list.forEach((b, i) => {
    const row = el.createDiv({ cls: 'dnd5e-inv-bonus' });
    const target = targetName(b.to, t, lang);
    const why = b.why === '' ? '' : ` — ${b.why}`;
    row.createSpan({ cls: 'dnd5e-inv-bonus-text', text: `${signed(b.value)} ${target}${why}` });
    button(
      row,
      'dnd5e-inv-bonus-remove',
      '×',
      t('sheet.inventory.bonusRemove', { to: target }),
    ).addEventListener('click', () => change(removeBonus({ index: i, bonus: b })));
  });

  const form = el.createDiv({ cls: 'dnd5e-inv-bonus-form' });
  const select = form.createEl('select', { cls: 'dropdown' });
  select.setAttr('aria-label', t('sheet.inventory.bonusTo'));
  for (const to of BONUS_TARGETS) {
    select.createEl('option', { text: targetName(to, t, lang), value: to });
  }
  const value = form.createEl('input', { cls: 'dnd5e-inv-bonus-value', type: 'text' });
  value.setAttr('inputmode', 'numeric');
  value.placeholder = t('sheet.inventory.bonusValue');
  value.setAttr('aria-label', t('sheet.inventory.bonusValue'));
  const why = form.createEl('input', { cls: 'dnd5e-inv-bonus-why', type: 'text' });
  why.placeholder = t('sheet.inventory.bonusWhy');
  why.setAttr('aria-label', t('sheet.inventory.bonusWhy'));
  const add = form.createEl('button', { text: t('sheet.inventory.bonusAdd') });
  const number = () => typedWhole(value.value);
  const update = () => {
    add.disabled = number() === null;
  };
  value.addEventListener('input', update);
  update();
  add.addEventListener('click', () => {
    const n = number();
    if (n === null) return;
    change(addBonus({ to: select.value, value: n, why: why.value.trim() }));
    value.value = '';
    why.value = '';
    update();
  });
}

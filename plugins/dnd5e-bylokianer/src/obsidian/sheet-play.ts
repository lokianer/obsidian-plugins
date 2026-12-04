// The character sheet in play: dots that spend and restore slots and uses, the death-save ticks at
// 0 hit points, and the strip under the key tiles (conditions, exhaustion, Heroic Inspiration, the
// rests). Each control hands a play change to the sheet, which writes it into the note; the sheet
// redraws from the note, so nothing here keeps state of its own.

import { canRest, exhaustionPenalty, type PlayState } from '@obsidian-plugins/rules';

import { CONDITIONS } from '../battle/fight';
import type { StringKey, T } from '../i18n/strings';
import { pill } from './ui/blocks';

export type Change = (s: PlayState) => PlayState;

/** Clicking dot `i` of `used` spent ones: a spent dot and those after it come back, else it and those before it are spent. */
export const toggled = (used: number, i: number): number => (i < used ? i : i + 1);

/** `used` spell slots of level `level` (1 to 9). */
export const spendSlots =
  (level: number, used: number): Change =>
  (s) => {
    const slots = [...s.spent.slots];
    while (slots.length < level) slots.push(0);
    slots[level - 1] = used;
    return { ...s, spent: { ...s.spent, slots } };
  };

export const spendPact =
  (used: number): Change =>
  (s) => ({ ...s, spent: { ...s.spent, pact: used } });

export const spendResource =
  (id: string, used: number): Change =>
  (s) => ({ ...s, spent: { ...s.spent, resources: { ...s.spent.resources, [id]: used } } });

/** A button the size of a tap target. */
function button(parent: HTMLElement, cls: string, text: string, label: string): HTMLButtonElement {
  const b = parent.createEl('button', { cls, text });
  b.setAttr('aria-label', label);
  return b;
}

/**
 * `count` dots, the first `used` of them spent (hollow); a click sets the count spent by
 * `toggled`. `cls` is added to every dot.
 */
export function dots(
  parent: HTMLElement,
  t: T,
  name: string,
  count: number,
  used: number,
  set: (used: number) => void,
  cls = '',
): void {
  for (let i = 0; i < count; i++) {
    const spent = i < used;
    const dot = button(
      parent,
      ['dnd5e-cs-dot', cls, spent ? 'is-spent' : ''].filter((c) => c !== '').join(' '),
      '',
      t('sheet.dot', { name, n: i + 1, count }),
    );
    dot.setAttr('aria-pressed', String(spent));
    dot.addEventListener('click', () => set(toggled(used, i)));
  }
}

/** A count with − and +: `left / uses`, for a resource with many uses (Lay on Hands). */
export function counter(
  parent: HTMLElement,
  t: T,
  uses: number,
  used: number,
  set: (used: number) => void,
): void {
  const spend = button(parent, 'dnd5e-cs-step dnd5e-cs-spend', '−', t('sheet.spend'));
  spend.disabled = used >= uses;
  spend.addEventListener('click', () => set(used + 1));
  parent.createSpan({ cls: 'dnd5e-cs-resource-left', text: `${uses - used} / ${uses}` });
  const regain = button(parent, 'dnd5e-cs-step dnd5e-cs-regain', '+', t('sheet.regain'));
  regain.disabled = used <= 0;
  regain.addEventListener('click', () => set(used - 1));
}

/** Dead after three failed death saves or at exhaustion 6. */
export const isDead = (s: PlayState): boolean => s.deathSaves.failure >= 3 || s.exhaustion >= 6;

/**
 * The death saves under the hit points: at 0 hit points three success and three failure ticks
 * (a click sets the count), and Stable or Dead once either is reached.
 */
export function deathSaves(
  parent: HTMLElement,
  t: T,
  state: PlayState,
  hp: number,
  change: (c: Change) => void,
): void {
  const dead = isDead(state);
  if (hp > 0 && !dead) return;
  const box = parent.createDiv({ cls: 'dnd5e-cs-death' });
  if (hp <= 0) {
    box.createDiv({ cls: 'dnd5e-cs-death-head', text: t('sheet.deathSaves') });
    const row = (key: 'success' | 'failure', label: StringKey) => {
      const line = box.createDiv({ cls: `dnd5e-cs-death-row is-${key}` });
      line.createSpan({ cls: 'dnd5e-cs-death-label', text: t(label) });
      const n = state.deathSaves[key];
      for (let i = 0; i < 3; i++) {
        const tick = button(
          line,
          i < n ? 'dnd5e-cs-tick is-marked' : 'dnd5e-cs-tick',
          '',
          t('sheet.dot', { name: t(label), n: i + 1, count: 3 }),
        );
        tick.setAttr('aria-pressed', String(i < n));
        tick.addEventListener('click', () =>
          change((s) => ({ ...s, deathSaves: { ...s.deathSaves, [key]: toggled(n, i) } })),
        );
      }
    };
    row('success', 'sheet.deathSuccess');
    row('failure', 'sheet.deathFailure');
  }
  if (dead) box.createDiv({ cls: 'dnd5e-cs-status is-dead', text: t('sheet.dead') });
  else if (state.deathSaves.success >= 3) {
    box.createDiv({ cls: 'dnd5e-cs-status', text: t('sheet.stable') });
  }
}

/** A condition's display name: an SRD condition by its translation, any other as written. */
function conditionName(t: T, id: string): string {
  const key = id.toLowerCase();
  return (CONDITIONS as readonly string[]).includes(key)
    ? t(`battle.condition.${key as (typeof CONDITIONS)[number]}`)
    : id;
}

/**
 * The strip under the key tiles: conditions as pills (× removes, a select adds), exhaustion − n +
 * with what it takes off, Heroic Inspiration as a toggle, and the rests when `rest` is given
 * (a built character), disabled while the character cannot rest.
 */
export function playStrip(
  parent: HTMLElement,
  t: T,
  state: PlayState,
  feet: (n: number) => string,
  change: (c: Change) => void,
  rest: ((kind: 'short' | 'long') => void) | null,
): void {
  const strip = parent.createDiv({ cls: 'dnd5e-cs-play' });

  const conditions = strip.createDiv({ cls: 'dnd5e-cs-play-group dnd5e-cs-conditions' });
  conditions.createSpan({ cls: 'dnd5e-cs-play-label', text: t('battle.conditions') });
  for (const id of state.conditions) {
    const p = pill(conditions, '', true);
    p.addClass('dnd5e-cs-condition');
    const name = conditionName(t, id);
    p.createSpan({ cls: 'dnd5e-cs-condition-name', text: name });
    button(
      p,
      'dnd5e-cs-condition-remove',
      '×',
      t('sheet.removeCondition', { name }),
    ).addEventListener('click', () =>
      change((s) => ({ ...s, conditions: s.conditions.filter((c) => c !== id) })),
    );
  }
  const present = new Set(state.conditions.map((c) => c.toLowerCase()));
  const select = conditions.createEl('select', { cls: 'dropdown dnd5e-cs-condition-add' });
  select.setAttr('aria-label', t('sheet.addCondition'));
  select.createEl('option', { text: t('sheet.addCondition'), value: '' });
  for (const id of CONDITIONS) {
    if (!present.has(id)) select.createEl('option', { text: conditionName(t, id), value: id });
  }
  select.addEventListener('change', () => {
    const id = select.value;
    if (id === '') return;
    change((s) => (s.conditions.includes(id) ? s : { ...s, conditions: [...s.conditions, id] }));
  });

  const exhaustion = strip.createDiv({ cls: 'dnd5e-cs-play-group dnd5e-cs-exhaustion' });
  exhaustion.createSpan({ cls: 'dnd5e-cs-play-label', text: t('sheet.exhaustion') });
  const level = state.exhaustion;
  const step = (cls: string, text: string, label: StringKey, to: number) => {
    const b = button(exhaustion, `dnd5e-cs-step ${cls}`, text, t(label));
    b.disabled = to < 0 || to > 6;
    b.addEventListener('click', () => change((s) => ({ ...s, exhaustion: to })));
  };
  step('dnd5e-cs-exhaustion-less', '−', 'sheet.exhaustionLess', level - 1);
  exhaustion.createSpan({ cls: 'dnd5e-cs-exhaustion-level', text: String(level) });
  step('dnd5e-cs-exhaustion-more', '+', 'sheet.exhaustionMore', level + 1);
  if (level > 0) {
    const { d20, speed } = exhaustionPenalty(level);
    exhaustion.createSpan({
      cls: 'dnd5e-cs-exhaustion-effect',
      text: t('sheet.exhaustionEffect', { d20: `−${-d20}`, speed: `−${feet(-speed)}` }),
    });
  }

  const inspiration = button(
    strip,
    state.inspiration ? 'dnd5e-cs-inspiration is-active' : 'dnd5e-cs-inspiration',
    t('sheet.inspiration'),
    t('sheet.inspiration'),
  );
  inspiration.setAttr('aria-pressed', String(state.inspiration));
  inspiration.addEventListener('click', () =>
    change((s) => ({ ...s, inspiration: !s.inspiration })),
  );

  if (rest === null) return;
  const rests = strip.createDiv({ cls: 'dnd5e-cs-play-group dnd5e-cs-rests' });
  const can = canRest(state);
  for (const [kind, label] of [
    ['short', 'sheet.shortRest'],
    ['long', 'sheet.longRest'],
  ] as const) {
    const b = rests.createEl('button', { cls: 'dnd5e-cs-rest', text: t(label) });
    b.disabled = !can;
    b.addEventListener('click', () => rest(kind));
  }
}

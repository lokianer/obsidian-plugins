// The small hit-point dialog of the character sheet: an amount, then Damage, Heal or Temporary;
// while the character is down, Critical hit too (two failed death saves). Enter takes damage, the
// most common change at the table. The sheet turns the choice into a play
// change; this dialog only asks.

import { type App, Modal } from 'obsidian';

import type { T } from '../i18n/strings';

export type HitPointChange = 'damage' | 'critical' | 'heal' | 'temp';

export interface HitPointsDeps {
  t: T;
  /** The character's name, the dialog's title. */
  title: string;
  /** Down at 0 hit points: offers Critical hit. */
  down?: boolean;
  submit: (kind: HitPointChange, amount: number) => void;
}

export class HitPointsModal extends Modal {
  constructor(
    app: App,
    private readonly deps: HitPointsDeps,
  ) {
    super(app);
  }

  onOpen(): void {
    const { t, title, submit } = this.deps;
    this.setTitle(title);
    const el = this.contentEl;
    el.empty();
    el.addClass('dnd5e-hp-dialog');
    const input = el.createEl('input', {
      cls: 'dnd5e-hp-amount',
      type: 'number',
      attr: { min: '1', step: '1', inputmode: 'numeric', 'aria-label': t('sheet.hpAmount') },
    });
    input.placeholder = t('sheet.hpAmount');
    const send = (kind: HitPointChange) => {
      const amount = Math.floor(Number(input.value));
      if (input.value.trim() === '' || !Number.isFinite(amount) || amount <= 0) {
        input.focus();
        return;
      }
      submit(kind, amount);
      this.close();
    };
    const buttons = el.createDiv({ cls: 'modal-button-container dnd5e-hp-buttons' });
    const button = (kind: HitPointChange, cls: string, label: string) =>
      buttons.createEl('button', { cls, text: label }).addEventListener('click', () => send(kind));
    button('damage', 'mod-warning dnd5e-hp-damage', t('sheet.hpDamage'));
    if (this.deps.down === true) {
      button('critical', 'mod-warning dnd5e-hp-critical', t('sheet.hpCritical'));
    }
    button('heal', 'mod-cta dnd5e-hp-heal', t('sheet.hpHeal'));
    button('temp', 'dnd5e-hp-temp', t('sheet.hpTemp'));
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      send('damage');
    });
    window.setTimeout(() => input.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

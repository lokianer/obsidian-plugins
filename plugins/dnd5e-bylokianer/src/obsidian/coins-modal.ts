// The Coins dialog of the character sheet: a number field per coin with what the note holds, then
// Gain and Spend for all the fields at once. Coins are never changed into others: spending more of
// a coin than the note holds is refused here, and again where the change is written. The dialog
// stays open, so a purchase and its change go in one sitting; after each write it shows the coins
// the note holds then.

import type { Coin } from '@obsidian-plugins/rules';
import { type App, Modal } from 'obsidian';

import type { T } from '../i18n/strings';

export interface CoinsDeps {
  t: T;
  /** The coins the note holds as the dialog opens. */
  coins: Partial<Record<Coin, number>>;
  /**
   * Adds `delta` to the note's coins: whether it was written, and the coins the note holds after the
   * write (null when they cannot be read).
   */
  change: (delta: Partial<Record<Coin, number>>) => Promise<CoinsResult>;
}

export interface CoinsResult {
  written: boolean;
  coins: Partial<Record<Coin, number>> | null;
}

const COINS: readonly Coin[] = ['cp', 'sp', 'ep', 'gp', 'pp'];

export class CoinsModal extends Modal {
  private held: Partial<Record<Coin, number>>;
  private readonly fields = new Map<Coin, HTMLInputElement>();
  private readonly heldEls = new Map<Coin, HTMLElement>();
  private gainEl!: HTMLButtonElement;
  private spendEl!: HTMLButtonElement;
  private statusEl!: HTMLElement;
  /** True while `change` runs, so a second click changes nothing. */
  private busy = false;

  constructor(
    app: App,
    private readonly deps: CoinsDeps,
  ) {
    super(app);
    this.held = { ...deps.coins };
  }

  onOpen(): void {
    const { t } = this.deps;
    this.setTitle(t('sheet.inventory.coins'));
    const el = this.contentEl;
    el.addClass('dnd5e-coins');
    el.createDiv({ cls: 'dnd5e-cb-hint', text: t('coins.hint') });
    const grid = el.createDiv({ cls: 'dnd5e-coins-grid' });
    for (const c of COINS) {
      const label = grid.createEl('label', { cls: 'dnd5e-coins-row' });
      label.createSpan({ cls: 'dnd5e-coins-name', text: t(`coins.name.${c}`) });
      const input = label.createEl('input', {
        attr: { type: 'number', min: '0', step: '1', inputmode: 'numeric', 'data-coin': c },
      });
      input.addEventListener('input', () => this.update());
      this.fields.set(c, input);
      this.heldEls.set(c, label.createSpan({ cls: 'dnd5e-coins-held' }));
    }
    const buttons = el.createDiv({ cls: 'dnd5e-coins-buttons' });
    this.gainEl = buttons.createEl('button', { cls: 'dnd5e-coins-gain', text: t('coins.gain') });
    this.gainEl.addEventListener('click', () => void this.apply(1));
    this.spendEl = buttons.createEl('button', {
      cls: 'mod-cta dnd5e-coins-spend',
      text: t('coins.spend'),
    });
    this.spendEl.addEventListener('click', () => void this.apply(-1));
    this.statusEl = el.createDiv({ cls: 'dnd5e-coins-status' });
    this.update();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  /** The amounts typed, without the empty and zero ones; null while one is not a whole number. */
  private amounts(): Partial<Record<Coin, number>> | null {
    const out: Partial<Record<Coin, number>> = {};
    for (const [c, input] of this.fields) {
      const raw = input.value.trim();
      if (raw === '') continue;
      if (!/^\d+$/.test(raw)) return null;
      if (Number(raw) > 0) out[c] = Number(raw);
    }
    return out;
  }

  /** What the note holds, and the buttons enabled when something valid is typed. */
  private update(): void {
    const { t } = this.deps;
    for (const [c, el] of this.heldEls) el.setText(t('coins.held', { n: this.held[c] ?? 0 }));
    const amounts = this.amounts();
    const off = this.busy || amounts === null || Object.keys(amounts).length === 0;
    this.gainEl.disabled = off;
    this.spendEl.disabled = off;
  }

  /** `5 SP, 2 GP` */
  private list(amounts: Partial<Record<Coin, number>>): string {
    return COINS.filter((c) => amounts[c] !== undefined)
      .map((c) => `${amounts[c]} ${this.deps.t(`sheet.coin.${c}`)}`)
      .join(', ');
  }

  private status(text: string, warning = false): void {
    this.statusEl.setText(text);
    this.statusEl.toggleClass('is-warning', warning);
  }

  /** Gains (`sign` 1) or spends (-1) what is typed. */
  private async apply(sign: 1 | -1): Promise<void> {
    const { t } = this.deps;
    const amounts = this.amounts();
    if (this.busy || amounts === null) return;
    const coins = Object.keys(amounts) as Coin[];
    if (coins.length === 0) return;
    if (sign < 0) {
      const short = coins.filter((c) => amounts[c]! > (this.held[c] ?? 0));
      if (short.length > 0) {
        this.status(
          t('coins.notEnough', {
            coins: short.map((c) => t(`sheet.coin.${c}`)).join(', '),
          }),
          true,
        );
        return;
      }
    }
    const delta = Object.fromEntries(coins.map((c) => [c, sign * amounts[c]!]));
    this.busy = true;
    this.update();
    let result: CoinsResult = { written: false, coins: null };
    try {
      result = await this.deps.change(delta);
    } catch {
      // The write said why already.
    }
    this.busy = false;
    // What the note holds as the write found it, so the numbers stay true to the note.
    if (result.coins !== null) this.held = { ...result.coins };
    if (result.written) {
      for (const input of this.fields.values()) input.value = '';
      this.status(t(sign > 0 ? 'coins.gained' : 'coins.spent', { coins: this.list(amounts) }));
    } else {
      this.status(t('coins.failed'), true);
    }
    this.update();
  }
}

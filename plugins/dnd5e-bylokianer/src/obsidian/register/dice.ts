// The dice: the tab, `dice:` in notes (Reading view and Live Preview), rolls from stat blocks and
// the party on the stage, and every roll offered for the session log.

import { Notice } from 'obsidian';

import { criticalOffer } from '../../dice/checks';
import { parseWithEdge, rollFormula, rollLine } from '../../dice/formula';
import { tableLine } from '../../dice/tables';
import { cryptoRandom } from '../deck-view';
import {
  DiceModal,
  diceEditorExtension,
  type FollowUp,
  followUpButton,
  type InlineDeps,
  replaceInlineDice,
} from '../dice-inline';
import { PartyChecks } from '../dice-party';
import { DiceTables } from '../dice-tables';
import { DICE_VIEW, type DiceRecord, DiceView, remember } from '../dice-view';
import { inlineMarkdown } from '../inline-markdown';
import type { Context } from './context';

/** How long a notice offering critical damage stays, long enough to reach its button. */
const OFFER_TIME = 10_000;

/** A roll's result as a notice, with the follow-up's button under it. */
function rollNotice(text: string, followUp: FollowUp | undefined): void {
  if (followUp === undefined) {
    new Notice(text);
    return;
  }
  const fragment = createFragment();
  const box = fragment.createDiv({ cls: 'dnd5e-dice-notice' });
  box.createDiv({ text });
  const notice = new Notice(fragment, OFFER_TIME);
  followUpButton(box, followUp, () => notice.hide());
}

/** Registers the dice; returns the party's checks, which the Battle tab's cards show too. */
export function registerDice(ctx: Context): PartyChecks {
  const { plugin, t } = ctx;
  const { app } = plugin;
  const history: DiceRecord[] = [];
  const motion = (): boolean | null =>
    ctx.settings().diceAnimation === 'off'
      ? null
      : ctx.settings().diceAnimation === 'stage' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const log = (record: DiceRecord) =>
    ctx.sessionLog.offerLine(
      record.table !== undefined
        ? tableLine(record.table, record.roll.total, record.row ?? null)
        : rollLine(record.roll, record.dc, record.subject),
      ctx.settings().diceLog,
    );
  const tables = new DiceTables(plugin, ctx.cache);
  const party = new PartyChecks(plugin, ctx.cache, () => ctx.uiLang);
  const render = inlineMarkdown(app, plugin);
  plugin.registerView(
    DICE_VIEW,
    (leaf) =>
      new DiceView(leaf, {
        t,
        random: cryptoRandom,
        motion,
        history,
        log,
        tables,
        render,
        party,
        removeLog: () => void ctx.sessionLog.removeLines('dice'),
      }),
  );

  const inline: InlineDeps = {
    app,
    t,
    random: cryptoRandom,
    motion,
    log,
    table: (link, from) => tables.resolve(link, from),
    render,
  };
  plugin.registerMarkdownPostProcessor((el, mctx) =>
    replaceInlineDice(el, mctx.sourcePath, inline),
  );
  plugin.registerEditorExtension(diceEditorExtension(inline));

  // A roll from a stat block or a character: the stage in a small window (or a notice), the Dice
  // tab's history, the log.
  ctx.later.roll = (check, edge) => {
    const f = parseWithEdge(check.formula, check.d20 ? edge : 'normal');
    if (f === null) return;
    const roll = rollFormula(f, cryptoRandom);
    const record: DiceRecord = { label: check.label, dc: null, roll, subject: check.subject };
    remember(history, record);
    for (const leaf of app.workspace.getLeavesOfType(DICE_VIEW)) {
      if (leaf.view instanceof DiceView) leaf.view.renderHistory();
    }
    const offer = criticalOffer(check, roll);
    const followUp: FollowUp | undefined =
      offer === null
        ? undefined
        : { text: t('dice.rollCritical'), run: () => ctx.later.roll(offer, 'normal') };
    if (motion() === null) rollNotice(`${check.label}: ${roll.text}`, followUp);
    else new DiceModal(inline, { label: check.label, dc: null, roll }, followUp).open();
    log(record);
  };

  const openDice = () => ctx.revealView(DICE_VIEW);
  plugin.addCommand({ id: 'open-dice', name: t('command.openDice'), callback: openDice });
  plugin.addCommand({
    id: 'remove-dice-lines',
    name: t('log.removeDice'),
    callback: () => void ctx.sessionLog.removeLines('dice'),
  });
  plugin.addCommand({
    id: 'remove-dice-lines-from-session',
    name: t('log.removeDiceFrom'),
    callback: () => void ctx.sessionLog.pickAndRemove('dice'),
  });
  plugin.addRibbonIcon('dices', t('command.openDice'), () => void openDice());
  return party;
}

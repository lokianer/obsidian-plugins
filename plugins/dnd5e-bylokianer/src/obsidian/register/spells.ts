// The spellbook: the tab, the catalogue with the GM's library notes, own spells from `type: spell`
// notes, the spell builder, and the links from spell names in stat blocks to the spellbook.

import { Notice } from 'obsidian';

import { byPreference, withLibrary } from '../../catalogue/merge';
import { catalogueSpells } from '../../catalogue/data';
import { spellNoteText } from '../../spells/draft';
import { builderSpells, srd52Spells, srdSpells } from '../../spells/data';
import type { SrdSpell } from '../../spells/model';
import { spellFinder } from '../../spells/links';
import { ownIndex } from '../../spells/own';
import type { Library } from '../library';
import { newNote } from '../new-note';
import { OwnSpells } from '../own-spells';
import { SpellBuilderModal } from '../spell-builder';
import { linkSpells } from '../spell-links';
import { SPELLBOOK_VIEW, SpellbookView } from '../spellbook-view';
import type { Context } from './context';

/** Links the spell names of a rendered Spellcasting entry to the spellbook. */
export type SpellLinker = (el: HTMLElement) => void;

export interface Spells {
  link: SpellLinker;
  /** The SRD 5.2.1 spells with the GM's Player's Handbook (2024) library texts attached. */
  srd52: () => readonly SrdSpell[];
}

export function registerSpells(ctx: Context, library: Library): Spells {
  const { plugin, t } = ctx;
  const { app } = plugin;
  const ownSpells = new OwnSpells(plugin);
  let catalogue: SrdSpell[] | null = null;
  let srd52: SrdSpell[] | null = null;
  const catalogueList = () => (catalogue ??= withLibrary(catalogueSpells(), library.sections));
  // A Player's Handbook (2024) library section attaches to the SRD 5.2.1 spell it became.
  const srd52List = () => (srd52 ??= withLibrary(srd52Spells(), library.sections));
  library.onChange(() => {
    catalogue = null;
    srd52 = null;
  });
  let finder: ReturnType<typeof spellFinder> | null = null;
  let finderRules = ctx.settings().rules;
  ownSpells.onChange(() => (finder = null));
  library.onChange(() => (finder = null));
  const findSpells = (text: string) => {
    const { rules } = ctx.settings();
    if (rules !== finderRules) finder = null;
    finderRules = rules;
    finder ??= spellFinder(
      byPreference([...srdSpells(), ...srd52List(), ...catalogueList(), ...ownSpells.list], rules),
    );
    return finder(text);
  };

  plugin.registerView(
    SPELLBOOK_VIEW,
    (leaf) =>
      new SpellbookView(leaf, {
        t,
        lang: ctx.lang,
        state: () => ctx.settings().spellbook,
        saveState: (spellbook) => void ctx.save({ ...ctx.settings(), spellbook }),
        own: () => ownSpells.list,
        onOwnChange: (listener) => ownSpells.onChange(listener),
        srd52: srd52List,
        catalogue: catalogueList,
        onCatalogueChange: (listener) => library.onChange(listener),
        openNote: (path) => ctx.openNote(path),
        newSpell: () => newSpell(),
      }),
  );
  const openSpellbook = () => ctx.revealView(SPELLBOOK_VIEW);
  plugin.addCommand({
    id: 'open-spellbook',
    name: t('command.openSpellbook'),
    callback: openSpellbook,
  });
  plugin.addRibbonIcon('book-open', t('command.openSpellbook'), () => void openSpellbook());
  const openSpell = async (index: string) => {
    await openSpellbook();
    for (const leaf of app.workspace.getLeavesOfType(SPELLBOOK_VIEW)) {
      if (leaf.view instanceof SpellbookView) leaf.view.show(index);
    }
  };

  const newSpell = () =>
    new SpellBuilderModal(app, {
      t,
      lang: ctx.lang(),
      spells: builderSpells(),
      create: async (draft) => {
        const settings = ctx.settings();
        const path = await newNote(
          app,
          ctx.cache,
          settings.spellFolder,
          draft.name,
          spellNoteText(draft),
        );
        new Notice(t('spellBuilder.created', { path }));
        // The new note's metadata first, then the spellbook can show it.
        await ctx.indexed(path);
        await ownSpells.reload();
        await openSpell(ownIndex(path));
      },
    }).open();
  plugin.addCommand({ id: 'new-spell', name: t('command.newSpell'), callback: newSpell });

  // Own spells and library notes are read first, so the first stat block opened links them too.
  const link: SpellLinker = (el) =>
    void Promise.all([ownSpells.ensureLoaded(), library.ensureLoaded()]).then(() =>
      linkSpells(el, findSpells, (index) => void openSpell(index)),
    );
  return { link, srd52: srd52List };
}

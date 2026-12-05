// A spell's card: the bar, names, meta tiles, badges, texts, classes and source line, accented by
// the spell's school. The spellbook tab and the character sheet both draw it; the caller supplies
// the Markdown renderer and the bar's buttons.

import { setIcon } from 'obsidian';

import { BOOKS, booksOfEntry, isBookKey } from '../catalogue/books';
import type { StringKey, T } from '../i18n/strings';
import type { Lang } from '../npc/races';
import type { School, SrdSpell } from '../spells/model';
import {
  castingTime,
  components,
  duration,
  label,
  levelLine,
  range,
  showsLibrary,
  spellName,
  spellText,
} from '../spells/meta';
import { pill, sectionHead, tile, tiles } from './ui/blocks';

/** Each school in a colour of Obsidian's palette. */
export const SCHOOL_HUES: Record<School, string> = {
  abjuration: 'blue',
  conjuration: 'yellow',
  divination: 'cyan',
  enchantment: 'pink',
  evocation: 'red',
  illusion: 'purple',
  necromancy: 'green',
  transmutation: 'orange',
};

/** Gives an element its school's colour as `--dnd5e-school` and `--dnd5e-school-rgb`. */
export function hue(el: HTMLElement, school: School): void {
  const colour = SCHOOL_HUES[school];
  el.setCssProps({
    '--dnd5e-school': `var(--color-${colour})`,
    '--dnd5e-school-rgb': `var(--color-${colour}-rgb)`,
  });
}

export interface SpellCardOptions {
  t: T;
  /** The card's language. */
  lang: Lang;
  /** Renders Markdown into `target`; the caller owns the component and the source path. */
  render: (markdown: string, target: HTMLElement) => void;
  /** Bar buttons, each shown only when given. */
  back?: () => void;
  openNote?: (path: string) => void;
  /** The EN/DE switch, the active one being `lang`; called with the language picked. */
  switchLang?: (lang: Lang) => void;
}

/** Fills `card` (emptied first) with a spell's card, accented by its school. */
export function renderSpellCard(card: HTMLElement, spell: SrdSpell, o: SpellCardOptions): void {
  card.empty();
  hue(card, spell.school);
  cardHeader(card, spell, o);
  const words = spellText(spell, o.lang);
  cardMeta(card, spell, o, words.material);
  cardTexts(card, spell, o, words);
  sectionHead(card, o.t('spells.classes'));
  const classes = card.createDiv({ cls: 'dnd5e-spells-classes' });
  for (const c of spell.classes) pill(classes, label(c, o.lang));
  card.createDiv({ cls: 'dnd5e-spells-source', text: sourceLine(spell, o) });
}

/** The bar (back, school, the own spell's note, the language switch) and the names. */
function cardHeader(card: HTMLElement, spell: SrdSpell, o: SpellCardOptions): void {
  const { t, lang } = o;
  const bar = card.createDiv({ cls: 'dnd5e-spells-card-bar' });
  if (o.back !== undefined) {
    const back = bar.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-spells-back'],
      attr: { 'aria-label': t('spells.back') },
    });
    setIcon(back, 'arrow-left');
    back.addEventListener('click', o.back);
  }
  bar.createSpan({ cls: 'dnd5e-spells-school', text: label(spell.school, lang) });
  bar.createDiv({ cls: 'dnd5e-spells-spacer' });
  const { path } = spell;
  const { openNote } = o;
  if (path !== undefined && openNote !== undefined) {
    const note = bar.createEl('button', {
      cls: ['clickable-icon', 'dnd5e-spells-note'],
      attr: { 'aria-label': t('spells.openNote') },
    });
    setIcon(note, 'file-text');
    note.addEventListener('click', () => openNote(path));
  }
  const { switchLang } = o;
  if (switchLang !== undefined) {
    const langs = bar.createDiv({ cls: 'dnd5e-world-segmented' });
    for (const l of ['en', 'de'] as const) {
      const button = langs.createEl('button', {
        cls: l === lang ? 'is-active' : '',
        text: l.toUpperCase(),
      });
      button.addEventListener('click', () => switchLang(l));
    }
  }

  card.createDiv({ cls: 'dnd5e-spells-card-name', text: spellName(spell, lang) });
  const otherName = spellName(spell, lang === 'de' ? 'en' : 'de');
  if (otherName !== spellName(spell, lang)) {
    card.createDiv({ cls: 'dnd5e-spells-card-other', text: otherName });
  }
  card.createDiv({ cls: 'dnd5e-spells-card-level', text: levelLine(spell, lang) });
}

/** Casting time, range, components and duration as tiles, the material, then the badges. */
function cardMeta(card: HTMLElement, spell: SrdSpell, o: SpellCardOptions, material: string): void {
  const { t, lang } = o;
  const grid = tiles(card);
  grid.addClass('dnd5e-spells-tiles');
  const cell = (key: StringKey, value: string) => tile(grid, value, t(key));
  cell('spells.castingTime', castingTime(spell, lang));
  cell('spells.range', range(spell, lang));
  cell('spells.components', components(spell, lang));
  cell('spells.duration', duration(spell, lang));
  if (material !== '') {
    card.createDiv({ cls: 'dnd5e-spells-material', text: t('spells.material', { material }) });
  }

  const badges = card.createDiv({ cls: 'dnd5e-spells-badges' });
  const badge = (text: string) => pill(badges, text).addClass('dnd5e-spells-badge');
  for (const damage of spell.damage) badge(label(damage, lang));
  if (spell.save !== null) badge(t('spells.saveBadge', { ability: label(spell.save, lang) }));
  if (spell.attack !== null) badge(t(`spells.attack.${spell.attack}`));
  if (spell.concentration) badge(t('spells.concentration'));
  if (spell.ritual) badge(t('spells.ritual'));
  if (badges.childElementCount === 0) badges.remove();
}

/** Where a catalogue spell's text comes from, the text, and what changes at higher levels. */
function cardTexts(
  card: HTMLElement,
  spell: SrdSpell,
  o: SpellCardOptions,
  words: { text: string; higher: string },
): void {
  libraryLine(card, spell, o);
  const text = card.createDiv({ cls: ['dnd5e-spells-text', 'markdown-rendered'] });
  o.render(words.text, text);
  if (words.higher !== '') {
    sectionHead(card, o.t('spells.higher'));
    const higher = card.createDiv({ cls: ['dnd5e-spells-text', 'markdown-rendered'] });
    o.render(words.higher, higher);
  }
}

/** Above a catalogue spell's text: where its full text comes from, or how to get it. */
function libraryLine(card: HTMLElement, spell: SrdSpell, { t, lang }: SpellCardOptions): void {
  if (spell.source === 'srd52' && showsLibrary(spell, lang)) {
    card.createDiv({
      cls: 'dnd5e-spells-library',
      text: t('spells.libraryFrom', { book: BOOKS.phb24[lang] }),
    });
  }
  if (spell.source === undefined || !isBookKey(spell.source)) return;
  const { library } = spell;
  const text =
    library === undefined
      ? t('spells.noLibrary', {
          book: booksOfEntry(spell.source, spell.reprints, lang, t('spells.or')),
        })
      : library.from !== undefined
        ? t('spells.libraryOlder', { book: BOOKS[library.from][lang] })
        : lang === 'de'
          ? t('spells.libraryEnglish')
          : null;
  if (text !== null) card.createDiv({ cls: 'dnd5e-spells-library', text });
}

/** The source of the text the card shows: an own note, a book, the SRD (or the GM's book). */
function sourceLine(spell: SrdSpell, { t, lang }: SpellCardOptions): string {
  if (spell.path !== undefined) return t('spells.ownSource', { path: spell.path });
  if (spell.source === 'srd52' && showsLibrary(spell, lang)) return BOOKS.phb24[lang];
  if (spell.source !== undefined && isBookKey(spell.source)) return BOOKS[spell.source][lang];
  return t(spell.source === 'srd52' ? 'spells.source52' : 'spells.source');
}

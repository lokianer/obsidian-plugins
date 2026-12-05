# Spell Cards on the Character Sheet — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Intent.** The sheet's Spells tab lists spell names by level, and the always-prepared groups add
their DC and attack. A player who wants to know what Hex or Hellish Rebuke does has to leave the
sheet for the spellbook. A GM's library texts (Player's Handbook (2024) sections attached to SRD
5.2.1 cards) show only in the spellbook too. This phase makes every spell row on the sheet open the
spellbook's own card inline, with the character's DC and attack for that spell above it. The card
comes from the same renderer the spellbook uses, not a second one.

**Goal:** Tap a spell row on the sheet's Spells tab to read its full card (English or German, with
the GM's library text), plus the character's save DC and a spell-attack roll button.

**Architecture:** The spellbook's private card methods (`renderCard`, `cardHeader`, `cardMeta`,
`cardTexts`, `renderLibraryLine`, `sourceLine`, `hue`) move into one module,
`src/obsidian/spell-card.ts`, as `renderSpellCard`. The spellbook and the sheet both call it. The
sheet's `spell` dependency returns the resolver's whole `SrdSpell`, keyed `srd52/…` so German comes
from the SRD 5.2.1 text. The sheet keeps one open row in view state across redraws, and each open
card owns a child `Component`.

**Tech Stack:** TypeScript, Obsidian API (`Component`, `MarkdownRenderer`), Vitest + happy-dom
(`test/ui`).

**Spec:** no separate spec. Authority: `CLAUDE.md`; the character builder spec
`docs/superpowers/specs/2026-11-20-character-builder-design.md`; the spellbook spec
`docs/superpowers/specs/2026-10-25-spellbook-design.md`; `ROADMAP.md`.

## Findings (read-only survey)

- **The spellbook card** (`src/obsidian/spellbook-view.ts:497-640`) is private to `SpellbookView`.
  It renders a bar (back, school, own note, EN/DE switch), the names, the level line, tiles,
  badges, the library line, Markdown text, "At Higher Levels", classes and the source. Text comes
  from `spellText(spell, lang)` and `showsLibrary`. `deSpellText` reaches the SRD 5.2.1 German only
  under the `srd52/<id>` key.
- **The sheet's Spells tab** (`character-sheet-view.ts:631-741`) draws one group per spellcasting
  class (DC and attack tiles, `knownSpells` by level, the wizard's book) and then
  `grantedSpells`. Every spell is a plain `div.dnd5e-cs-spell` with its name only. The `spell` dep
  returns `{ name: Text; level }`, built in `register/character.ts:342` from `findSpell =
spellResolver(srd52List, srdSpells, catalogueSpells)`. `srd52List` is the spellbook's list with
  the library attached (`main.ts:45`), so the resolver's entries already carry the GM's texts and
  `srd52/` ids.
- **Stat-block spell links** (`spell-links.ts`, `register/spells.ts:81`) reveal the Spellbook tab
  and select the spell there. That is a tab switch, not a popover or a modal.
- **Mobile:** the spellbook below 560 px (`@container dnd5e-list`) hides the list while a card is
  open and shows a back button. The sheet has its own container (`dnd5e-cs`), so those rules do not
  reach a card placed inside the sheet.
- **Dice:** `checkButton` / `d20Button` roll a d20 plus a bonus with advantage menus. Damage
  buttons exist only for stat-block text of the form `10 (1d10 + 5)` (`rollParts`). Spell text
  says `8d6 fire damage`, and `SrdSpell.damage` lists damage types only, with no dice. So the
  engine can roll a spell attack but not a spell's damage without a new parser.

## Calls made by the planner

1. **Inline expand, not a modal.** A tap on a row opens the card directly under it, and a second
   tap closes it. Only one card is open at a time. On a phone the sheet is already a single
   scrolling column, so the card reads in place at 380 px. The slot dots stay on the same page, so
   a player can read the spell and spend the slot without closing anything. A modal would cover the
   dots and add a dismiss step. Features already open inline (`<details>`), so this matches the
   sheet's own idiom. The open row is kept on the view, so a play write (spending a slot) redraws
   the sheet without closing the card. It is cleared when the sheet shows another note.
2. **One renderer.** The spellbook's card moves to `spell-card.ts`. The bar's back, note and
   language buttons appear only when the caller passes their callback. The sheet passes `openNote`
   and the language switch, but no back button.
3. **What the sheet adds:** a cast line above the card, built from the group the row sits in (its
   class's, or the granted group's, DC and attack). The line shows `Spell save DC 14 · Dexterity
save` only when the spell has a save. It shows a `Spell attack +7` roll button (`d20Button`,
   lowered by exhaustion like every sheet roll) only when the spell has an attack. A granted
   spell without an ability (`dc === null`) gets no cast line.
4. **Left out:** a damage roll button (the engine has no spell-dice parser, and spell damage dice
   are prose). Computed upcast damage (scaling rules vary by spell). The card's "Using a
   Higher-Level Spell Slot" section already states what a higher slot does. Opening a spell row in
   the Actions or Levels tab is also left out.
5. **German:** the card follows the sheet's language and has the EN/DE switch like the spellbook.
   The sheet hands the renderer the resolver's entry (`srd52/hex`), never `heldSpell`'s re-keyed
   one (`hex`), which would fall back to the SRD 5.1 German or to none.
6. **No new strings** beyond the row's toggle label: the cast line reuses `sheet.dc`,
   `sheet.spellAttack` and `saveName`.

## Global Constraints

- DOM only through `createEl` / `createDiv` / `createSpan`, never `innerHTML`. Spell text goes
  through the caller's Markdown render.
- Listeners on elements the view rebuilds need no `registerEvent`; nothing new subscribes to
  workspace or metadata events.
- Styles use Obsidian CSS variables only. Dark theme first. Secondary text at least 16 px, no small
  italic text. New rules go in `styles/character-sheet.css` and `styles/spellbook.css`.
- Lint: complexity 18 and 120 lines per function are errors. `character-sheet-view.ts` methods stay
  small: the new row and card code are their own methods.
- i18n: every new key in English and German in `src/i18n/strings.ts` (the i18n test checks parity).
- `pnpm check` green and `pnpm format` before every commit. One commit per task, Conventional
  Commits with scope `dnd5e`, no attribution lines. Commit only when the maintainer asks.

## Review Focus

1. **German card of a spell in both SRDs** (Hellish Rebuke on Sable Thorn, German sheet): the card
   must show the official SRD 5.2.1 German text, not the SRD 5.1 translation. Pinned in Task 2.
2. **A redraw while a card is open** (spending a slot on the same tab): the card stays open on the
   same row, and the previous card's `Component` is unloaded (no leaked children). Pinned in Task 2.
3. **The same spell in two groups** (a class list and an always-prepared group with different DCs):
   only the tapped row opens, with its own group's numbers. Pinned in Task 3.
4. **An unknown id** (`gloam-whisper`): the row stays plain text, with no button role and nothing to
   open. Pinned in Task 2.
5. **Keyboard and screen readers:** Enter and Space toggle a row, and `aria-expanded` follows.
   Pinned in Task 2.

---

### Task 1: The card renderer as its own module

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/obsidian/spell-card.ts`
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/spellbook-view.ts` (card methods and `hue` removed,
  `renderCard` calls `renderSpellCard`; `SCHOOL_HUES` moves with `hue`)
- Modify: every importer of `hue` / `SCHOOL_HUES` from `spellbook-view` (grep; import from
  `spell-card`)
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (describe `spellbook`, plus a new describe
  `spell card`)

**Interfaces:**

- Produces:

```ts
export const SCHOOL_HUES: Record<School, string>;
export function hue(el: HTMLElement, school: School): void;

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
export function renderSpellCard(card: HTMLElement, spell: SrdSpell, o: SpellCardOptions): void;
```

- [ ] **Step 1: Write the failing test** in `test/ui/views.test.ts`, `describe('spell card')`:
  - `renders the spellbook's card without a bar's optional buttons`: call `renderSpellCard` on a
    detached div for `srdSpells().find(s => s.index === 'fireball')` with `lang: 'en'`, `render:
(md, el) => el.setText(md)` and no callbacks. Expect `.dnd5e-spells-card-name` to be
    `Fireball`, no `.dnd5e-spells-back`, no `.dnd5e-spells-note`, no `.dnd5e-world-segmented`,
    `.dnd5e-spells-text` to contain `fiery explosion` (or whichever phrase the SRD 5.1 text
    holds), and the style property `--dnd5e-school` to be set.
  - `uses the SRD 5.2.1 German under its srd52 key`: render `srd52Spells()` entry
    `srd52/hellish-rebuke` with `lang: 'de'`. Expect `.dnd5e-spells-text` to start with
    `deSpellText('srd52/hellish-rebuke')!.text.slice(0, 30)` and not to contain
    `deSpellText('hellish-rebuke')!.text.slice(0, 30)`.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- views` — Expected: FAIL (module
      `spell-card` missing).
- [ ] **Step 3: Implement** `renderSpellCard` in `spell-card.ts` by moving the spellbook's card
      methods as module functions, unchanged in output. `SpellbookView.renderCard` keeps the empty
      "pick" state and its `cardText` component, and passes `render: (md, el) =>
void MarkdownRenderer.render(this.app, md, el, spell.path ?? '', component)`, `back`,
      `openNote` and `switchLang: (l) => { this.cardLang = l === this.lang ? null : l;
this.renderCard(); }`.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS, including every
      existing `spellbook` test unchanged (they pin the card's output: German switch, own note
      button, library lines, source line).
- [ ] **Step 5: Run** `pnpm check` — Expected: clean. Commit `refactor(dnd5e): the spell card as
its own renderer`.

### Task 2: Spell rows open the card on the sheet

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/obsidian/character-sheet-view.ts`
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/register/character.ts:342` (`spell: findSpell`)
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts` (`sheet.spellCard`: `Show {spell}` /
  `{spell} anzeigen`, the row's `aria-label`)
- Modify: `plugins/dnd5e-bylokianer/styles/character-sheet.css`, `styles/spellbook.css`
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (describe `character sheet`; its `open`
  helper passes `spell: findSpell`)

**Interfaces:**

- Consumes: `renderSpellCard`, `SpellCardOptions` (Task 1).
- Produces (inside the view; Task 3 uses them):

```ts
// CharacterSheetDeps
/** The spell an id names, as the resolver keys it (`srd52/…`); undefined for an unknown id. */
spell: (id: string) => SrdSpell | undefined;

/** The group a spell row sits in: its key and the numbers it is cast with. */
interface Cast { key: string; dc: number | null; attack: number | null }

private openSpell: string | null;            // `${cast.key}|${id}`, kept across redraws
private cardLang: Lang | null;               // the card's EN/DE switch; null = sheet language
private spellCard: Component | null;         // the open card's child component
private spellRow(el: HTMLElement, id: string, cast: Cast, who: string): void;
```

- [ ] **Step 1: Write the failing tests** (Sable Thorn, `tab(el, 'Spells')`):
  - `opens a spell's card under its row and closes it again`: click the `.dnd5e-cs-spell` whose
    text is `Hex`. Expect exactly one `.dnd5e-cs-spell-card .dnd5e-spells-card-name` = `Hex`,
    directly after the row (`row.nextElementSibling` has class `dnd5e-cs-spell-card`), the row's
    `aria-expanded` = `true`, and no `.dnd5e-spells-back`. Click `Eldritch Blast`: still one card,
    now Eldritch Blast. Click it again: no card, `aria-expanded` = `false`.
  - `opens a row with Enter and Space`: keydown `Enter` on the Hex row opens it, `' '` closes it.
  - `keeps the open card through a redraw`: the `open` helper captures `onChange`'s callback. Open
    Hex, invoke the callback (the note changed) and `await settle()`. Expect the Hex card still
    open, and its earlier `Component` unloaded (spy on `removeChild`). Then call `setState` with
    another note's path: no card.
  - `shows Hellish Rebuke in the official German`: German sheet, tab `Zauber`, open the row whose
    text is `spellName(findSpell('hellish-rebuke')!, 'de')`. Expect the card text to start with
    `deSpellText('srd52/hellish-rebuke')!.text.slice(0, 30)`.
  - `shows the GM's library text`: `open` with a `spell` dep that returns `{ ...findSpell(id)!,
library: { text: 'Library words.', higher: '' } }` for `hex`. Expect `.dnd5e-spells-text` to be
    `Library words.` and `.dnd5e-spells-library` to name `Player's Handbook (2024)`.
  - `leaves an unknown spell as plain text`: the existing `gloam-whisper` fixture. The row `Gloam
Whisper` has no `role` attribute, and a click adds no `.dnd5e-cs-spell-card`.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- views` — Expected: FAIL.
- [ ] **Step 3: Implement.** Change the `spell` dep to `SrdSpell | undefined`. `spellName` /
      `local` callers (`spellName(id)`, `knownSpells`, the Levels tab's `chosen`) use
      `spellName(s, lang)` from `spells/meta`, and `level` uses `s.level`. Pass ids, not names,
      into `knownSpells`, the book loop and `grantedSpells`, and draw every row through `spellRow`.
      A known spell's row gets `role="button"`, `tabindex="0"`, `aria-expanded` and
      `aria-label = t('sheet.spellCard', { spell })`, and toggles on click, Enter and Space. When
      open, it is followed by `div.dnd5e-cs-spell-card` holding a `div.dnd5e-spells-card` filled
      by `renderSpellCard` with `lang: this.cardLang ?? this.lang()`,
      `render: (md, el) => this.deps.render(md, el, this.spellCard!)`,
      `openNote: this.deps.openNote` and `switchLang` (set `cardLang`, redraw the tab). Before
      each draw and on close, `this.removeChild(this.spellCard)` if set, then
      `this.spellCard = this.addChild(new Component())` for the open card. `setState` with a
      new path clears `openSpell` and `cardLang`. Value-import `Component` from `obsidian`.
- [ ] **Step 4: CSS.** `.dnd5e-cs-spell[role=button]`: `cursor: pointer`, hover
      `var(--background-modifier-hover)`, focus-visible outline `var(--interactive-accent)`, and a
      chevron via `setIcon('chevron-right')`, rotated when expanded. In
      `.dnd5e-cs-spell-card .dnd5e-spells-card`, set `overflow-y: visible`, padding
      `var(--size-4-3)`, `border-radius: var(--radius-m)` and the border
      `var(--background-modifier-border)`. Keep the card name at `var(--h2-size)` instead of h1,
      and keep the spellbook card's ≥ 16 px text sizes. Check at 380 px in the Obsidian mobile
      emulation (`app.emulateMobile(true)`) that nothing scrolls sideways (tiles are two columns
      already).
- [ ] **Step 5: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS, including the existing
      sheet tests (`.dnd5e-cs-spell` texts unchanged: the chevron is an icon span with no text).
- [ ] **Step 6: Run** `pnpm check` — Expected: clean. Commit `feat(dnd5e): spell cards on the
character sheet`.

### Task 3: The character's DC and spell attack on the card, docs

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/obsidian/character-sheet-view.ts` (`castLine`)
- Modify: `plugins/dnd5e-bylokianer/styles/character-sheet.css`
- Modify: `plugins/dnd5e-bylokianer/README.md` (character sheet section), `CHANGELOG.md`
  (Unreleased, Added), `DECISIONS.md` (calls 1, 3 and 4 above)
- Modify: `examples/vault/Home.md` (a row "Spell cards on the sheet": Sable Thorn, open Hex,
  Eldritch Blast, Hellish Rebuke in German)
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts`

**Interfaces:**

- Consumes: `Cast`, `spellRow` (Task 2); `d20Button(parent, who, name, english, bonus)` and
  `saveName(key, lang)` (existing).
- Produces: `private castLine(el: HTMLElement, spell: SrdSpell, cast: Cast, who: string): void`,
  drawn first inside `.dnd5e-cs-spell-card` as `div.dnd5e-cs-spell-cast`.

- [ ] **Step 1: Write the failing tests:**
  - `shows the DC with the save a spell asks for`: Sable Thorn, open Hellish Rebuke. Expect
    `.dnd5e-cs-spell-cast` text to contain `Spell save DC 14 · Dexterity save` and no
    `.dnd5e-sb-roll` in it.
  - `rolls a spell attack from the card`: open Eldritch Blast. Expect the `.dnd5e-cs-spell-cast
.dnd5e-sb-roll` text to be `+7`, and the line to contain `Spell attack`. Click it and expect
    `roll` called with `expect.objectContaining({ formula: 'd20+7', d20: true })` and `'normal'`.
  - `lowers the spell attack with exhaustion`: the same with exhaustion 2 in the note's play
    state. Expect `+3` and the button has class `is-lowered`.
  - `takes the numbers of the group the row sits in`: Mara (`cleric('cleric/life-domain')`),
    open `Bless` in the always-prepared group. Expect no cast line, since Bless has neither a
    save nor an attack. Then open `Guiding Bolt`, or another cleric attack spell if Mara's list
    has one, and check its `+5`. If no fixture holds one spell in two groups with different
    numbers, add that case to the `cleric()` fixture's choices and assert each row's own DC.
  - `German`: Sable Thorn in German, Hellish Rebuke. Expect `Zauber-SG 14 ·
Geschicklichkeitsrettungswurf`.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- views` — Expected: FAIL.
- [ ] **Step 3: Implement** `castLine`: nothing when `cast.dc === null`. Otherwise, when
      `spell.save !== null`, a span `${t('sheet.dc')} ${dc} · ${saveName(spell.save, lang)}`.
      When `spell.attack !== null && cast.attack !== null`, a label `t('sheet.spellAttack')` and
      `d20Button(line, who, `${name} · ${t('sheet.spellAttack')}`, `${spell.name} attack`,
cast.attack)`. Remove the line if it stays empty. The spellcasting groups pass `{ key:
s.class, dc: s.dc, attack: s.attack }` (the book rows too) and the granted groups pass
      `{ key: `granted:${from}`, dc, attack }`.
- [ ] **Step 4: CSS** for `.dnd5e-cs-spell-cast`: a flex row with a gap of `var(--size-4-2)`,
      `color: var(--text-muted)`, the font size `var(--font-ui-medium)` (16 px or more), wrapping
      at narrow width.
- [ ] **Step 5: Docs.** Update the README (tap a spell on the sheet, what the line shows, no
      damage button), CHANGELOG, DECISIONS and the `Home.md` row.
- [ ] **Step 6: Run** `pnpm --filter dnd5e-bylokianer test` and `pnpm check` — Expected: PASS /
      clean. Commit `feat(dnd5e): DC and spell attack on the sheet's spell cards`.

## Obsidian check (for the maintainer)

1. Sable Thorn → Spells: tap Hex. The card opens under the row. Tap Eldritch Blast: Hex closes and
   Eldritch Blast opens. `+7` rolls on the dice stage.
2. Spend a pact slot with the card open: the card stays open.
3. Switch Obsidian to German: Hellish Rebuke (its German name) shows the official SRD 5.2.1 text, and the EN/DE
   switch changes only the card.
4. With a PHB 2024 library note that has a Hex section, the sheet's Hex card shows that text, as
   the spellbook does.
5. Phone or `app.emulateMobile(true)` at 380 px: the card fits, with no sideways scroll.

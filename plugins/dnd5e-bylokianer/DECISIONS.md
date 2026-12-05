# Decisions

Architecture decisions and assumptions, newest last. Each says what was decided, why, and what was
left out.

## 2026-10-24 · Scope: four modules, all our own code

Factions, an NPC builder with 5e stat blocks, a battle tracker and dice — one plugin, one design per
module, built one after another. Everything is our own code, inspired by javalent's Initiative
Tracker, Dice Roller and Fantasy Statblocks but not depending on them; compatible with their file
formats where it costs nothing (the ` ```statblock ` fence).

## 2026-10-24 · Factions are folders

A faction is a folder holding `factions.md`, or a note named like the folder with `type: faction`.
Members are the character notes (`type: npc` or `character`) in that folder and its plain subfolders;
a faction folder inside another is a sub-faction. Characters outside every faction go to the
pseudo-factions _Party_ (`type: character`) and _Unaffiliated_ (`type: npc`).

## 2026-10-24 · Relations

Integers −5 … +5 on a red–yellow–green scale, one-directional. `relations` is the public face,
`secret_relations` the true stance; a value is a number or `{ value, why }`. Members inherit their
faction's values, also towards characters, unless they state their own; a member's own values never
pass on. True stance: walk from the entity up through its factions, at each level secret before
public, the first hit wins. `power: 1–5` sets node size only.

## 2026-10-24 · English nomenclature

Every file name, frontmatter key and convention the plugin reads is English (`factions.md`,
`relations`, `type: npc`). German exists only as a translation of the interface.

## 2026-10-24 · Name, id, licence

Name `dnd5e-byLokianer`, id `dnd5e-bylokianer` (plugin ids are lowercase and never change after
release), licence MIT. Rhizom code carried over into this plugin is relicensed to MIT by Rhizom's
sole author, the maintainer.

## 2026-10-24 · Self-hosted sync is not part of this repository

The maintainer syncs vaults with the Self-Hosted Vault Sync server on their home server; its setup
lives in their HomeServer repository. Every sync token sees the whole vault, so a player-facing
export would need a separate vault and server instance.

## 2026-10-24 · TypeScript 6.0.3

The maintainer wanted TypeScript 7, then 6.1. TypeScript 7 ships no classic JavaScript API, which
typescript-eslint needs, and 6.1 is not released; typescript-eslint 8 accepts `<6.1.0`. Move up when
typescript-eslint does. Because TypeScript 6 deprecates `moduleResolution: node`, the tsconfig uses
`bundler`.

## 2026-10-24 · Obsidian typings 1.14, minAppVersion 1.8.7

`getLanguage()` (for the interface language) exists since Obsidian 1.8.7, so that is the minimum
app version. `eslint-plugin-obsidianmd` 0.4.2 declares a peer of exactly `obsidian@1.8.7`; we use
the current typings 1.14.4, as the official sample plugin does, and accept pnpm's peer warning.

## 2026-10-24 · The first written wins, and every passed-over note is named

Two relation keys in one note can name the same target (`Watch` and `The City Watch`, or `Sable` and
`Sable`). The first one written is used; each later one is skipped with `duplicate-key`. Of
several campaign notes the smallest path still wins (one campaign per vault), and every other one
gets `campaign-ignored`, so a template carrying `type: campaign` cannot hide the real campaign
silently. A `power` that is not a number reads as 3 (`power-not-a-number`), a fractional one is
rounded (`power-not-integer`), one outside 1–5 is clamped (`power-out-of-range`).

## 2026-10-24 · How relation keys find their target

A key is trimmed and then looked up in this order: a faction's exact name (`name:`, else the folder
name), a faction's exact folder name, the same two ignoring case; only then a character's exact
note name, then ignoring case. So a faction beats a character of the same name (`ambiguous-key`).
Two factions — or two characters — sharing a name, also only in case, are a clash: whoever holds
the name ignoring case keeps it (a faction's name before another's folder name, then the smaller
id) and every other one is named with `duplicate-name` and the clashing name. A faction whose folder differs
from its name only in case is no clash.

## 2026-10-24 · Reading numbers and notes leniently, but never silently

- Numbers are plain decimal notation (`3`, `-1`, `+2`, `2.5`); `0x3`, `1e0` or `Infinity` are not a
  number. A leading `−` (U+2212) or `–` (en dash, which editors put in for a typed hyphen) is a
  minus. Fractions round half away from zero, so −2.5 reads as −3 like 2.5 reads as 3.
- `factions.md` is recognised in any case (`Factions.md`), as Windows and macOS treat file names; of
  two spellings in one folder the exact one wins and the other is named (`duplicate-faction-note`).
- A `factions.md` with an explicit other `type` (an overview note in a container folder) is not a
  faction note, and gets no warning: the type says what it is. Without any type it still counts,
  with `missing-type`.
- A note whose frontmatter holds YAML that does not parse is named with `broken-frontmatter`
  instead of vanishing; nothing is read from it (a broken `factions.md` still makes its folder a
  faction, with the folder name). An empty block is fine. Obsidian's cache cannot tell the two
  apart, so the adapter reads the text of just those notes whose cache shows a block but no values.

Left out: a decimal comma (`2,5`) — it reads as not a number and is warned about.

## 2026-10-24 · The faction card is the editor, and it replaces Properties

The maintainer wants the frontmatter of faction and character notes rendered better than in
ordinary notes and editable in place, and chose a card that replaces Obsidian's Properties block on
those notes (a setting shows both) and is the only editor — no form modal. Its calls, from
`docs/superpowers/specs/2026-10-24-faction-editor-design.md` §7:

- Each change writes at once (slider on release, text on Enter or blur), like Properties; no Save
  button. An edit carries the value shown and is refused when the note says something else now,
  instead of merging.
- Writes are line edits through `vault.process`, never `processFrontMatter`, so YAML comments
  survive; what cannot be placed with certainty is refused with a reason.
- The card shows the entries as written, broken ones included, so Fix reaches every relation
  warning. A new relation starts at 0 once its target is picked. Remove offers Undo for 5 s, which
  puts the exact previous text back.
- Secret relations are closed every time the card is built; Other fields are closed by default.
  Lists and maps (tags too) and booleans are shown, edited in source.
- Card in Reading view and Live Preview; Source mode stays raw YAML. Numbers are written with an
  ASCII minus. No "Reset to inherited": the card shows only the note's own values, so Remove is
  that reset. Step-name settings come with the world view.
- Mounting relies on Obsidian's view DOM (`.markdown-preview-sizer`, `.cm-sizer`,
  `.metadata-container`); all selectors live in `src/obsidian/card-view.ts`, with a fallback to the
  top of the view.

Left out: a separate form modal (first draft), inherited values in the card.

## 2026-10-24 · The faction world: its own tab, d3-force, edits through the card

The maintainer chose a tab of its own and d3-force for the layout (ISC, no DOM, ~90 kB unpacked;
only `src/factions/layout.ts` imports it; rendering is our own SVG). From
`docs/superpowers/specs/2026-10-24-world-view-design.md` §7:

- Arrows only for values a source's own note states; inherited ones appear in the matrix, dashed.
- The Party and Unaffiliated are frames with a row per character, whose arrows leave from the row.
  Characters without any faction relation get no matrix row.
- Sub-factions are nodes beside their parent with a dashed tie, not drawn inside it.
- The layout is computed once (fixed ticks, deterministic start) from the **public** graph, so the
  True toggle never moves a node; positions are cached per campaign in plugin data; dragging pins.
- A node click selects until the faction view exists (phase 4); double- or Ctrl-click opens the
  note. Arrow and cell clicks open the note holding the value and focus the entry in the faction
  card — no sliders of their own (phase 5). Click targets name note, field and target id.
- Graph/Matrix is remembered, Public/True always starts at Public. Step names are global settings.

Left out: faction-to-character arrows (faction view), image export, per-campaign step names.

## 2026-10-24 · Faction view inside the world tab, tensions in the sidebar

The maintainer chose the faction view inside the faction world tab (click a faction, breadcrumb
back) and the tension panel in the right sidebar. From
`docs/superpowers/specs/2026-10-24-faction-view-design.md` §7, as built:

- A click on a graph node opens its faction view; Ctrl/Cmd-click opens the note (the phase 3
  selection and double-click are gone — a click navigates before a double-click could land).
- Inherited arrows only for the selected member; arrows between a faction and its own members are
  not drawn (no room inside the frame).
- Surrounding boxes only for what arrows reach, placed in the world graph's angle order; targeted
  characters are listed inside their faction's box.
- Rules: one-sided needs both directions; out of line compares an own value with the faction
  above, either sign; public vs true is reported once at the level holding the secret, True mode
  only; split allies need alliance both ways. Default thresholds 4 / 3 / 3 / 3, global settings.
- The panel follows the world tab's mode through a shared store; Public without a world tab.

Left out: thresholds per campaign, a tension panel inside the world tab.

## 2026-10-24 · One quiet visual language, close to Obsidian

The maintainer asked for every built view to look cleaner and more like Obsidian. Rules, in
`styles.css` at the top:

- Values are a soft tint of their colour (`color-mix` with transparency) behind normal text; full
  colour only for arrows and small accents. The tint is derived on the element that sets the
  colour, because a custom property resolves where it is declared.
- No boxes inside boxes and no coloured side bars; sections are plain muted headings in normal case,
  like Obsidian's "Properties"; rows get a hover background, and their icon buttons appear on hover
  or focus (always on phones, via Obsidian's `is-mobile`).
- Obsidian's own components where they exist: the `slider` class for the value slider, tag
  variables for list values, `clickable-icon` buttons, the view header's actions (`addAction`) for
  re-layout and tensions.
- Graph nodes show power only as size (the tooltip says it); frames and ghosts are dashed.

Left out: a custom slider track coloured by value (Obsidian's slider look wins; the value chip
carries the colour).

## 2026-10-24 · Editing in the views, and a history the GM opts into

The maintainer chose a popover on cells and arrows (instead of leading into the card), a "Log"
notice after each change (nothing is logged without that click), and a once-a-day offer to start
session N+1. From `docs/superpowers/specs/2026-10-24-in-view-editing-history-design.md` §8:

- Only relation values are logged; the notice stays six seconds; repeated changes of one relation
  merge into one offer (so dragging a slider back and forth logs one line, or none).
- The day's N+1 answer is kept in plugin data; the new note is `Session N.md` beside the last one,
  from the template setting (default `Templates/Session.md`), or a minimal note without one.
- A removed own value logs `x → —`. Secret changes go into a `[!gm]` callout under `## Log`.
- Tooltips show the three newest changes per relation; secret ones only in True mode.
- Tonight's session, log lines and their parsing live in `packages/session` (pure, shared), because
  dice and the battle tracker will log to the same note.
- The graph, matrix and faction view models no longer carry edit targets; the popover works out the
  write from the subject's own card rows.

Left out: logging reasons, names and power; a full history view (the "time machine" idea).

## 2026-10-25 · Loot carries over into the next session

Asked for by the maintainer after the first check in Obsidian: "only one session to keep an eye on".
When the plugin creates session N+1 (the Log offer or the new command **Start next session**), the
new note takes over every row of the tables and every list item under `## Loot` of session N, each
with `(from <link to session N>)` appended to its first cell; a line that already names an origin
keeps it, so an item says where it was found, not where it was last seen. The template's empty
placeholder rows are dropped. The previous note is not changed. Pure, in `packages/session/loot.ts`.

Left out: carrying loot into a session note made by hand or by Templater (the plugin only sees the
notes it creates); removing used-up loot (the GM deletes the line in the newest note, and it stops
travelling); other sections.

## 2026-10-25 · UI smoke tests in happy-dom

Approved by the maintainer. The views (card, graph, matrix, faction view, popover, tension panel)
render the example vault in `test/ui/` under happy-dom (dev dependency `happy-dom`, 21.0.4 since 20.14.6 had a high-severity advisory, GHSA-834v-8h66-3h79), with a
small stand-in for the `obsidian` module and Obsidian's DOM helpers on the prototypes. The helpers
are as strict as a browser where it matters: a class token with a space throws, which happy-dom
alone lets pass. With that, reintroducing the bug that hid the graph's nodes fails two tests. They
replace the manual browser preview of earlier sessions as the check before a push.

Left out: pixel screenshots (layout is not computed by happy-dom); tests of the Obsidian glue in
`main.ts`, `card-view.ts` and `world-view.ts`, which need a real workspace.

## 2026-10-25 · Own code, compatible formats; nothing published yet

Revises "Scope: four modules, all our own code" after the concept of 2026-10-25 proposed
integrating Dice Roller, Fantasy Statblocks and Initiative Tracker. The maintainer chose **own code,
compatible**: modules 2–4 render and edit with our own code, but read and write the formats those
plugins use, so notes move between them; the stat block gets **its own block name** so the two
plugins never claim the same block. Next is the NPC builder (module 2), with all SRD 5.1 NPCs and a
template builder for own archetypes. **Nothing is published for now** — no release, no BRAT beta.

Left out: depending on those plugins at runtime; the release preparation (mirror repository, name
check), which waits until the maintainer wants a release.

## 2026-10-25 · NPC builder: block name, archetypes, look

The maintainer approved the NPC builder spec ("passt") with its calls: the stat block's block name
is `dnd5e-statblock`, with Fantasy Statblocks' keys inside (its AC note is `ac_class`); NPC notes
get an `archetype:` key; own archetypes and table overrides live as notes in
`Templates/Archetypes/` and `Templates/Tables/`; unaffiliated NPCs go to the campaign's `NPCs`
folder; the stat block takes Obsidian's look, not a parchment imitation; no CR calculator (the SRD
5.1 has no table for it), the proficiency bonus and XP follow from CR.

Phase 1 calls: the card line is read from the note's text (the metadata cache has no block
contents), once per note and again when it changes; the 21 SRD NPCs were transcribed from the
5e-bits SRD database and checked against the SRD in tests, which caught one error there (the Cult
Fanatic's hit points).

Left out of phase 1: editing in the block, the builder modal, archetype notes, random tables.

## 2026-10-25 · Short stats under the title, the full block folded

After a first look the maintainer wanted the stats higher up, right under the title with the
description after them, and chose layout B of four mock-ups: the faction card shows AC, HP, CR and
speed as pills and the six ability modifiers under the character's name; the full stat block stays
where it is in the note, folded behind one line (`Stat block · name · AC · HP · CR`) that opens it.
Open or folded is remembered per note while Obsidian runs.

Left out: A (full block under the card), C (full block as a card section), D (two columns).

## 2026-10-25 · NPC builder phase 2: the builder

Approved plan (maintainer: "Ja"). Calls made while building:

- The personality lines go under the example template's headings as list items: appearance and
  manner under "Appearance and manner", wants under "What they want", the quirk under "Voice
  notes"; a missing heading is added at the end of the note.
- An own archetype is named after its note's file name (the block's `name:` is the NPC's name once
  used); a note without a usable stat block is named in a notice, not listed.
- A new note never overwrites one: `Name 2.md`, `Name 3.md` …; characters that cannot stand in a file
  name are dropped from it. A missing folder is created.
- An archetype typed but not found refuses Create with a notice instead of creating a note without
  stats.
- German UI says "NSC" for NPC, as German rulebooks do; keys and file names stay English.

Left out (phase 3): editing inside the stat block and a dialog that builds archetypes.

## 2026-10-25 · NPC builder phase 3: editing in place, New archetype without a form

The maintainer approved the plan with its deviation from the spec ("passt"): **New archetype** asks
for a name and an archetype to start from, writes the note and opens it; the archetype is shaped
with the in-place editing of the stat block, not in a form modal — one editor instead of two.

Calls made while building:

- Scalars inside a block are edited by running the frontmatter line editor on the block's lines,
  so quoting, comments and refusals behave exactly like the faction card's.
- The block is found again by the line its fence opens on, asked at write time; when Obsidian
  cannot tell, the note's only `dnd5e-statblock` block is used, else the edit is refused.
- While editing, Traits, Actions, Bonus Actions and Reactions show even when empty (to add the
  first entry); Legendary Actions only when present. A new entry is "New entry" with no text.
- Saves, skills, damage and condition lines are read-only for now (they are lists of pairs).

Left out: editing saves and skills, spells, and Fantasy Statblocks' `statblock` blocks (convert
first).

## 2026-10-25 · NPC builder phase 4a: races and German dice texts

Approved ("ja"), including an exception the maintainer confirmed: the rolled texts land in German
in the note when Obsidian (or the setting) is German, although vault notes are otherwise English;
keys, file names and the headings the plugin reads stay English.

Calls made while building:

- A race never changes ability scores (NPC stat blocks already include them). It sets size, the
  walking speed and `subtype`, puts darkvision in front of the senses, merges languages (an "any …
  language" line is replaced) and resistances, appends its traits once.
- Dragonborn default to red ancestry (fire); the trait says to change it for another colour.
- Race names in the note are English (`race: Dwarf`), the dialog shows German labels; typing a race
  that is not a model writes it as typed, with no traits.
- New lines go under the template's headings: build with appearance and manner, ideal and bond
  under "What they want" (labelled), voice and flaw under "Voice notes", secret and hook under a new
  "Secrets" heading; occupation and age are frontmatter keys.
- An own race without a `## Traits` list is not offered (named in a notice); missing name lists or
  age fall back to the Human race's.

Left out (phase 4b): the live preview, roll everything with locks, tiles.

## 2026-10-25 · Spellbook phase S1

Decided with the maintainer: its own tab (a ribbon button like the faction world's), filters, German,
"fancy"; module 3, after the NPC builder; German distances in metres.

Calls made while building:

- Only the 319 SRD 5.1 spells ship (CC-BY-4.0, `src/spells/NOTICE.md`), generated from the 5e-bits
  database by `scripts/spells-from-srd.mjs`; the plugin never fetches anything. The database writes
  ability names in lower case ("dexterity saving throw"); the generator restores the SRD's capitals.
- German spell names follow the German 5e books where they are established, otherwise they are a
  faithful translation; German components are V, G, M.
- Names and meta follow the NPC builder's dice-text language; the card's EN / DE switch is not kept.
- Filters: groups combine with AND, values in a group with OR (level and school chips allow
  several; class, casting time, damage and save are one value each, as dropdowns).
- Schools in Obsidian's palette: abjuration blue, conjuration yellow, divination cyan, enchantment
  pink, evocation red, illusion purple, necromancy green, transmutation orange.

Left out (S2, S3): German descriptions and materials; links from stat blocks; own spells as notes.

## 2026-10-25 · Spellbook phase S2: German texts

Asked for by the maintainer ("jetzt einmal alles mit deutschen Texten"). Calls made while translating:

- Our own translation of the SRD 5.1 text (CC-BY-4.0), in `src/spells/de-texts/` by level.
- Conventions of the German 5e books: dice as W (8W6, W20), "Grad" for spell levels and "Stufe" for
  character levels, Rettungswurf, Zauberplatz, Zauberrettungswurf-SG, Trefferpunkte, RK, SL; the
  conditions blind, taub, bezaubert, verängstigt, gepackt, kampfunfähig, gelähmt, versteinert,
  vergiftet, liegend/hinfallen, festgesetzt, betäubt, bewusstlos.
- Units converted as the books do: 5 ft. = 1.5 m, 1 mile = 1.5 km, 1 lb. = 0.5 kg, 1 gallon = 4 l,
  1 inch = 2.5 cm; gold pieces as GM. A formula in feet (Etherealness: 2 damage per foot) becomes
  3 per metre.
- Where the 5e-bits text is garbled (Magic Mouth, Shatter's "At Higher Levels", Fire Shield, Hold
  Monster), the German follows the SRD's meaning, not the broken English.
- Spell names inside the texts are italic and German (_Magie bannen_).

Tested: every spell has a German text, a German "At Higher Levels" exactly when the English has one,
a German material exactly when the English has one; every numbered die of the English appears in
the German; no feet, miles, pounds or inches are left.

Left out: S3 (links from stat blocks, own spells as notes).

## 2026-10-25 · Deck of Many Things, phase D1

Design: `docs/superpowers/specs/2026-10-25-deck-of-many-things-design.md`; the maintainer accepted
every call in its §8.

- Its own tab with a ribbon icon, like the faction world and the spellbook.
- The standard deck has 22 cards; 13 as a setting. A deck note keeps the size it was made with
  (`deck: standard-22` / `standard-13`).
- State in a note: `Deck of Many Things.md` in the campaign folder, made on the first draw; a
  ticked card is out; one line per card under `## Draws` (date · drawer · card), the drawer linked
  when they have a note. Card names in the note are English (nomenclature rule); the plugin reads
  German names too.
- The rules are automated: the Fool and the Jester leave, the Fool's redraw is free, the Jester
  offers two draws or the XP, the Idiot one draw, The Void and Donjon end. The one-hour rule and
  "the remaining cards fly from the deck" are left to the GM.
- Randomness from `crypto.getRandomValues`. Cards in the grid can be looked up between drawings,
  not during one.
- Source: the 5e-bits entry lacks six effects (Star, Sun, Talons, Throne, Vizier, The Void); the
  complete SRD text comes from the Open5e SRD data. Skull's avatar of death is left out — no
  source at hand has its stat block, and it is not typed from memory.
- German names: Wesir, Sonne, Mond, Stern, Komet, Die Schicksalsfäden, Thron, Schlüssel, Ritter,
  Juwel, Klauen, Die Leere, Flammen, Schädel, Idiot, Verlies, Ruin, Euryale, Schurke, Gleichgewicht,
  Narr, Possenreißer; German playing-card ranks (A, K, D, B).

Left out: own decks and the command New deck (phase D2).

## 2026-10-25 · Deck of Many Things, phase D2: own decks, builder, reset

Asked for by the maintainer: "a reset of the log and a deck builder, typed in by hand or with an
import". Decided with them: import from **pasted text** and from a **JSON file**; the reset offers
**both** "history only" and "history and every card back".

- Own decks use the example vault's task-list format; `Name — effect` per item, indented lines
  continue the effect. `returns: true` makes drawn cards return (`leaves` names those that do
  not); otherwise every card drawn is ticked. `ends` stops the drawing in either kind. The Fool,
  Jester and Idiot rules stay with the standard deck.
- The builder writes a new note and never rewrites one: a deck is edited in its note afterwards
  (files first; line edits only).
- Pasted text: one card per line; `—`, `–`, `-` or `: ` separates name and effect; bold
  names (`**Name.**`), list and task markers, Markdown table rows (header and separator skipped).
- JSON: `{ name, returns, cards: [{ name, effect, leaves, ends }] }`, an array of cards or of
  names; `title`, `text`, `description`, `desc` accepted as synonyms. Read with the browser's file
  dialog (`File.text()`), so it works on phones; no Node `fs`.
- New decks go to a deck folder inside the campaign (setting `Decks`); a taken name gets a number.
- The tab remembers the deck picked last (plugin data).
- Reset edits only the Draws lines (text under the heading that is not a draw stays) and, if asked,
  the ticks.

Left out: editing a deck in the builder (the note is the editor), exporting decks as JSON.

## 2026-10-25 · Spellbook phase S3: links and own spells

Built on the maintainer's "continue" after the deck was accepted; the phase was designed in the
spellbook spec (§4.3, §5).

- Links only in stat block entries whose name says Spellcasting (Innate Spellcasting, German
  "Zauber…"): elsewhere common words ("light", "fly", "command") would turn into links.
- Names match as whole words, in English and German, longest first; bold text (the entry's name)
  and existing links are left alone. The DOM is split with createEl, never innerHTML.
- A link opens the spellbook and the spell's card; filters that would hide the spell are cleared.
- Own spells: `type: spell` notes anywhere in the vault (spells are not campaign-bound). `level`
  and `school` are required (English or German words); casting time, range, duration default to
  "1 action", "Self", "Instantaneous"; classes, damage types and the save read in either language,
  unknown words dropped. The body is the description; a heading "At Higher Levels" / "Auf höheren
  Graden" starts that section; a leading H1 is skipped. Meta phrases in English get the German
  translation the SRD's get (metres); anything else shows as written.
- Own spells are read once and again after their metadata changes, never per keystroke.

Left out: plain spell names in ordinary notes (only stat blocks), a "New spell" command (a template
does it).

## 2026-10-25 · Spell builder; both builders in the New NPC dialog's style

Asked for by the maintainer: "such a spell builder" (like the deck builder), and "make all
builders, deck and spell, fancier, with Obsidian's design in focus like the NPC builder".

- Both dialogs reuse the New NPC dialog's layout and classes: Obsidian settings rows and headings
  on the left, tiles for choices, a sticky live preview card on the right (above the form on
  phones).
- Spell builder sources: an SRD spell (search over the 319 as tiles, its words copied in the GM's
  language — German meta and text stay German in the note), by hand, or a JSON file: our own keys
  or the 5e-bits / Open5e spell shape (`school.name`, `classes[].name`, `desc` paragraphs,
  `higher_level`, `dc.dc_type`, `damage.damage_type`, `attack_type`, `level_int`, `dnd_class`).
  One spell per file.
- Concentration is a field of its own; a copied duration keeps only its span.
- New spells go to a spell folder inside the campaign (setting `Spells`); the builder waits for
  the note's metadata, then opens it in the spellbook. Notes are written, never rewritten.

Left out: pasted-text import for spells (a spell has too many fields for one line), editing an
existing spell in the builder.

## 2026-10-25 · Spell builder: casting time and duration as dropdowns

Asked for by the maintainer. The options are every casting time (9) and duration (19) the SRD's
spells use, stored in the SRD's English words and shown in the GM's language; the spellbook
translates them as it does the SRD's. A value from a JSON file that is not among them is offered as
an extra first option. Range stays a text field (too many shapes to list).

## 2026-10-25 · Monster Manual, phase M1

Design: `docs/superpowers/specs/2026-10-25-monster-manual-design.md`; the maintainer accepted every
call in its §7.

- Data generated once from the 5e-bits SRD monsters into our `dnd5e-statblock` YAML, with the list
  and filter fields beside it. Usage written as the SRD prints it ("(3/Day)", "(Recharge 5–6)",
  "(Recharges after a Short or Long Rest)"); armour notes from the extra AC entries ("15 with mage
  armor", "11 while prone"); the Cult Fanatic's 33 hit points fixed as in `SRD_NPCS`. The SRD's
  legendary-actions paragraph is not in the database; it is written in the SRD's words with the
  monster's short name ("The dragon can take 3 legendary actions …").
- The 21 NPCs appear too and agree with the NPC builder's in tests (usage suffixes aside).
- The tab reuses the spellbook's layout and styles; type colours from Obsidian's palette. The card
  is the stat block view of notes.
- German in M1: names (all 334, none twice) and the stat block's header and lines — sizes declined
  for the type's gender ("Großer Drache", "Große Monstrosität"), the SRD's swarms as "Schwarm
  winziger Tiere", alignments, armour, speeds and senses in metres, languages and phrases like
  "versteht …, kann aber nicht sprechen", damage types and conditions, saves as Str/Ges/Kon/Int/
  Wei/Cha, skills by their German names, hit dice with W. A test checks that no English word is left
  in any monster's German header and lines. In the list the type comes before the size, so German
  needs no declension there.
- Insert into note edits the last Markdown note through `vault.process`, below its cursor line, not
  through the editor. Make a note writes `type: monster` and `cr`, then the block.
- `main.js` grows to about 1.7 MB with the monster data.

Left out: German traits and actions (M2), own monsters and the monster builder (M3).

## 2026-10-25 · Monster Manual, phase M3 ahead of M2: own monsters and the monster builder

Asked for by the maintainer after M1 ("jetzt einen Monster Creator"); M2 (German traits and
actions) stays the next phase.

- Own monsters: `type: monster` notes anywhere in the vault, their first stat block read for the
  list (name required; the base type from the type's first word; movement from the speed).
- The builder keeps the stat block in the SRD's words: size, type, alignment and CR are dropdowns
  showing the GM's language and storing English, like the spell builder's casting time; its
  preview — and the Monster Manual's card for own monsters — show the German header and lines with
  German Obsidian. Free fields (speed, senses, languages, damage, traits, actions) are written as
  typed. Saves and skills are one line each (`DEX +6, CON +13`).
- A block written by the builder reads back as the same block: tested on all 334 SRD monsters,
  which found the Druid's leading space (now trimmed by the generator).
- The paragraph above legendary actions fills itself in with the SRD's sentence when the first
  legendary action is added, and can be changed.
- The yaml library is no longer bundled into the plugin by the Monster Manual: it reads blocks with
  Obsidian's `parseYaml`.

Left out: editing a note's monster in the builder (the rendered block is editable already), lair
actions, spell lists as separate fields (Spellcasting stays a trait).

## 2026-10-25 · No non-SRD monsters in the plugin; an import for the GM's own

The maintainer asked for the named demon lords and beholders in the Monster Manual. They are not in
the SRD 5.1 (CC-BY-4.0): the demon lords are not part of it, and beholders, mind flayers and similar
creatures are Wizards of the Coast's product identity, kept out of it on purpose. Shipping their
stat blocks — typed in or not — would distribute copyrighted text from a public repository, so the
plugin keeps to the SRD. Decided with the maintainer instead: an import, so creatures from books
the GM owns land in the GM's own vault as own monsters.

- Formats: our and Fantasy Statblocks' keys (YAML, JSON, Markdown notes with `statblock` or
  `dnd5e-statblock` blocks), the 5e-bits and Open5e SRD API shapes, 5etools bestiaries. Wrappers
  `{ monster: [...] }`, `{ results: [...] }`, `{ monsters: [...] }` and plain lists are read.
- 5etools tags become the SRD's words (`{@atk mw}` → "Melee Weapon Attack:", `{@hit 5}` → "+5",
  `{@h}` → "Hit: ", `{@dc 15}` → "DC 15", `{@recharge 5}` → "(Recharge 5–6)", any other tag its
  first part); spellcasting blocks become a Spellcasting trait with spell lines.
- One monster fills the builder; several become tiles with Create all, writing each through the
  same note helper. Monsters without a name are skipped. Read with the browser's file dialog, so it
  works on phones; no network.
- The example vault's import file holds two made-up monsters, no copyrighted ones.

Left out: fetching from websites (no network), 5etools' `_copy` references between monsters (a
copied monster comes in with only its own fields).

## 2026-10-25 · The battle tracker keeps the fight in the encounter note

Designed with the maintainer (spec `docs/superpowers/specs/2026-10-25-battle-tracker-design.md`,
every call in its §8 accepted): its own tab, the party joining by itself, combatants from notes,
the Monster Manual and inline entries, and the running fight as a Markdown table under `## Combat`
in the encounter note — nothing kept only in the plugin.

- A group (`count` above 1) rolls one initiative and is numbered; player characters' initiative is
  typed in, with a dice button using their bonus. Ties go to the higher Dexterity, then the name.
- Monsters and NPCs at 0 hit points are defeated and skipped; player characters (the party, or
  `tags: [pc]`) go down and make death saves; damage while down is a failed save; healing brings
  them back with fresh saves.
- Condition durations count down at the end of their holder's turn; Previous turn does not give
  them back.
- A row of the table is the truth for its combatant; a fight read back from the note keeps hit
  points, temporary hit points, conditions, concentration and death saves. Conditions typed into
  the table by hand are kept as written.
- The party is the campaign's `Party` folder; a party member also linked in `combatants` joins once.

Left out for B1: adding or removing combatants mid-fight and the session log (B2), the encounter
builder (B3), drag-and-drop in the order (the arrows nudge instead), asking before Start again
replaces an ended fight's table.

## 2026-10-25 · The battle tracker logs moments, not blows; the line-up can change mid-fight

Phase B2 (plan `docs/superpowers/plans/2026-10-25-battle-b2.md`), built after the maintainer's
"Mach weiter, ich teste später".

- Session log lines for the moments a session report keeps: the fight begins, a combatant is
  defeated, goes down or dies, the fight ends — with the defeated enemies' XP by challenge rating,
  unsplit. Not every round or every hit.
- The lines are English in every language, like the `## Combat` table: the files' conventions are
  English, German is the UI's.
- The setting **Battle log**: ask (a notice per line, the default, like the factions' changes),
  automatic, or off. The same "start session N+1?" question applies.
- A newcomer rolls and goes where its initiative puts it without re-sorting the rest (the GM's
  nudges stay); a member of a group already fighting shares the group's initiative, takes the next
  number and goes after the group. From the Monster Manual a monster joins the enemies.
- A combatant added mid-fight lives only in the `## Combat` table (the encounter's frontmatter
  stays what the GM planned); when the tab reads the table back, it is matched to a monster or a
  note by its name without the member number.

Left out: logging every round or damage, splitting XP per character, choosing the side of a
newcomer (the GM can write `side:` into the encounter instead), Add to encounter (B3).

## 2026-10-25 · The encounter builder uses the SRD 5.2.1's XP budget

Phase B3 (plan `docs/superpowers/plans/2026-10-25-battle-b3.md`), built after the maintainer's
"Weiter". The SRD 5.1 has no encounter-building rules; the SRD 5.2.1 (CC-BY-4.0 too) has the XP
Budget per Character table (Low, Moderate, High for levels 1–20), checked on 2026-10-25 against a
Markdown conversion of the SRD 5.2.1 and its own examples (four level 1 characters, low: 200 XP;
five level 3, moderate: 1,125 XP). It spends the budget as a plain sum of XP, without the 2014
rules' group multipliers, so the builder does the same.

- A party of mixed levels: each character's budget by their level, summed (the SRD gives the equal
  case only, where this is the same).
- Levels come from the characters' `level` frontmatter; one without counts as level 1, and the
  builder says so. Without a party folder the GM enters a number of characters and a level.
- The party chips shape the budget only. The note joins the whole party (`party: true`) unless
  every chip is off (`party: false`).
- The rating says how hard the XP is (within Low, Moderate, High, or beyond High), whatever
  difficulty was picked; the picked difficulty is the budget the bar fills and is written as
  `difficulty:`.
- The builder writes `monster:` entries only; **Add to encounter** raises the count of an entry of
  the same monster without a name of its own, else appends one, through `processFrontMatter`.
- Attribution for the SRD 5.2.1 table in the README.

Left out: notes and written combatants in the builder (added in the note by hand), editing an
existing encounter in the builder, the difficulty of a running fight in the Battle tab.

## 2026-10-25 · Experience points are optional, off by default

The maintainer: "Level up und EP sind immer optional". Asked and answered: a setting **Experience
points**, **off** by default; off hides only the XP reward — the encounter builder still counts the
SRD 5.2.1 budget internally and rates encounters Low / Moderate / High, showing the budget as a
share and the difficulties by their danger instead of XP; the battle log's end line drops its XP.

Left out: anything about levelling up (the plugin does not track character advancement); the XP
in a stat block's challenge line stays, as it is part of the SRD stat block.

## 2026-10-25 · German monster texts by rule, template and hand

Phase M2 (plan `docs/superpowers/plans/2026-10-25-monster-manual-m2.md`), chosen by the maintainer
after B3. The 1,503 entries of the 334 SRD monsters are mostly formulas: attack lines, recharges,
spell lists and lengths were translated by rule; the remaining texts were reduced to 569 templates
(the monster, numbers, dice and lengths as placeholders) and translated by hand once each, the
monster's German noun put in with its gender and case; the 335 entry names by hand. The data files
in `src/monsters/de-texts/` are the contract; the scripts stayed in the scratchpad.

- Terms as in the German spell texts (Konstitutionsrettungswurf mit SG 13, im Vorteil, zu Boden
  geworfen, gepackt (Entkommen-SG 13), Schallschaden, Energieschaden, gleißender Schaden).
- Tests check every entry against the English: the same dice, attack bonuses and DCs, no feet or
  English words, spell names the spellbook links.
- `germanTexts` swaps a list only where it matches the English one for one, so own monsters and
  edited blocks keep their own words.
- The monster builder now starts from an SRD monster's German name and texts with German Obsidian
  (like the spell builder); its dropdowns still store the SRD's English header words. Insert into
  note and Make a note keep writing the SRD's English block.

Left out: German texts inside notes the GM already made, and translating own monsters.

## 2026-10-26 · Dice: own engine, a stage like Baldur's Gate 3, Dice Roller's `dice:` syntax

Module 7 (spec `docs/superpowers/specs/2026-10-26-dice-design.md`, plan
`docs/superpowers/plans/2026-10-26-dice-r1.md`). Brainstormed with the maintainer: a Dice tab,
dice in notes and in stat blocks; formulas, rollable tables and character rolls; the log like the
battle log; then "Baldur's Gate 3's dice animations — I want that", a prototype approved ("passt
so"), with every die on the stage instead of only the d20, and no overlaps.

- Own formula engine (pure, tested): sums, `*` `/`, brackets, keep/drop, `adv`/`dis` (also
  `Vorteil`/`Nachteil`), `W` for `d`. Anything else is no formula, so Dice Roller's grammar
  (exploding dice, rerolls, tables) stays untouched in notes.
- `dice:` inline code as in Dice Roller; buttons in Reading view and Live Preview; results shown,
  never written into the note.
- The stage is the plugin's own drawing (SVG shapes for d4–d20, a d100 as two d10, CSS and the Web
  Animations API) in the theme's colours; nothing from the game. Each part has its own row, the
  dice wrap with a minimum size, so nothing overlaps; checked in Chromium at 320, 480 and 900 px.
- A click or Space skips at any moment; the result is decided before the stage plays it. Reduced
  motion shows the result at once.
- The tab's history lasts the Obsidian session; the session log is the record. Log lines are
  English like the battle log's.
- `@codemirror/view` and `@codemirror/state` as dev dependencies for the Live Preview extension:
  Obsidian provides both at runtime and esbuild keeps them external.

Left out for R1: rollable tables (R2), stat block and character rolls (R3), hidden rolls, 3D
physics, sounds.

## 2026-10-26 · Dice R2: rollable tables by a die in the heading

Plan `docs/superpowers/plans/2026-10-26-dice-r2.md`; the convention the example vault's `Street
Rumours` already used.

- A heading is a table only when it ends in a die in brackets (`(d6)`, `(1d8)`, `(W20)`); the
  first list or table before the next heading holds the rows.
- Lists count by their order; a table's first column is a number or a range (`–`, `—` or `-`), the
  other non-empty cells are joined with " — " into the row's text.
- A gap is recorded as it fell ("no row" on the stage, `→ no row` in the log), never re-rolled.
- Only headings: Dice Roller's block references (`[[Note^id]]`) stay plain code for it.
- A `dice: [[…]]` link is a button even before its table is known (the target note may still be
  loading); a click on a link to nothing rollable shows a notice.
- The Dice tab reads the tables when it opens and on its refresh button, not on every change.
- A row is rendered as Markdown (links open their note); the log line keeps the row's Markdown as
  written.

Left out: block references, nested tables, rolling on a table from another table's row, R3's stat
block and character rolls.

## 2026-10-26 · Dice R3: rolls from stat blocks and characters

Plan `docs/superpowers/plans/2026-10-26-dice-r3.md`.

- Attack bonuses (`+7 to hit`, `Attack Roll: +7`, German `+7 auf Treffer`) and damage expressions
  (`10 (1d10 + 5)`) are found in an entry's whole rendered text, so an italic `*Melee Attack Roll:*`
  before the bonus still counts; only parts inside one text node outside links become buttons.
- Saving throw DCs are not buttons: the target rolls them, often a player.
- Shift-click advantage, Alt-click disadvantage, a right-click or long press offers Normal /
  Advantage / Disadvantage (on a phone the long press is the way). Damage has no edge.
- A character's `saves:` and `skills:` (maps of key and bonus, English keys) win over the note's
  stat block; with neither the Dice tab says how to add them.
- In the Dice tab the party rolls with the tab's own Advantage and DC; elsewhere there is no DC
  (an attack's target AC is the target's, which the plugin does not know).
- Names on the stage follow the plugin's language ("Überzeugen"); the log's verb and structure stay
  English, the monster and entry names are written as the block shows them.
- Rolls from stat blocks join the Dice tab's history; with the stage off a notice shows the result.

Left out: critical-hit damage, ability checks, buttons in the monster builder's preview, hidden
rolls.

## 2026-10-26 · Quality round: no lookbehinds, death-save rules, code blocks

Asked for by the maintainer ("Qualitätsrunde") before the check in Obsidian, without new features.

- No regular expression with a lookbehind (`(?<=`, `(?<!`): iOS before 16.4 cannot parse one, and a
  literal fails at load time. `eslint-plugin-obsidianmd` catches only `(?<=`, so a
  `no-restricted-syntax` rule in the plugin's ESLint config refuses both in literals; `new RegExp`
  strings are written without them by hand. Markdown table rows are split by one shared
  `tableCells` (`src/markdown/table.ts`).
- Death saves as the SRD has them: the dead are not healed; a stable character who takes damage
  starts the saves again; massive damage (left over at 0 hit points, at least the maximum) kills.
  A critical hit's two failures are not counted: the tracker does not know a hit was critical.
- `dice:` stays code inside code blocks in Live Preview. That needs the syntax tree:
  `@codemirror/language` joins `@codemirror/view` and `@codemirror/state` as a dev dependency;
  Obsidian provides it at runtime and esbuild keeps it external.
- On a phone (≤ 600 px) the encounter builder's difficulty tiles stack.

Checked in Chromium at 360 px: the Battle tab, the Dice tab with party and tables, the encounter
builder with and without XP — no horizontal overflow.

## 2026-10-26 · Dice R4: critical hits and ability checks

Plan `docs/superpowers/plans/2026-10-26-dice-r4.md`; what R3 left out, built after "mach weiter, ich
teste später".

- A critical hit doubles the dice and keeps the numbers once, as the SRD says (`1d10+5` → `2d10+5`;
  a keep is doubled too: `4d6kh3` → `8d6kh6`). The GM chooses it: Shift-click on damage, or Critical
  hit in the button's menu; a natural 20 on the attack does not roll it by itself.
- Ability checks from the six scores of every stat block: the modifier is the button, so the score
  stays editable on click in a note.
- Characters' ability checks come only from a stat block in their note; no new frontmatter key.

Left out: hidden GM rolls (not chosen), automatic critical damage after a natural 20.

## 2026-10-26 · The stylesheet in one file per view

Asked for by the maintainer ("die styles.css ist zu lang, bitte mache sie lesbarer und verteile sie
auf mehrere Dateien").

- `styles/` holds one file per view or part (base, faction card, warnings, faction world, popover,
  tensions, stat block, NPC builder, spellbook, deck, builders, monsters, battle, encounter builder,
  dice stage, Dice tab), each opening with what it styles. `styles/index.css` imports them in the
  order the single file had, so the cascade is unchanged.
- esbuild bundles `styles/index.css` into `styles.css` next to `main.js` (no minifying), in
  production and in watch mode; Obsidian still loads one stylesheet. `styles.css` is build output,
  git-ignored like `main.js`.
- Pieces appended at the end over time moved to their view (the stat block's dice buttons, the
  stage's table row); a rule written twice (`.dnd5e-dice-section`) is one now.
- Checked: screenshots of the Battle tab, the Dice tab, a stat block and the encounter builder at
  360 and 800 px are pixel-identical before and after.

## 2026-10-26 · Reducing complexity, step 1: one function per rule or step

Asked for by the maintainer after a complexity analysis ("wie reduzieren wir die Komplexität",
"starte mit 1"). Measured with ESLint's `complexity` rule: 62 functions above 10, the worst
`findTensions` (36) and `discoverEntities` (33).

- `findTensions` runs four rule functions (`oneSided`, `outOfLine`, `publicTrue`, `splitAllies`)
  from a `RULES` list over one shared `Scan`; each rule reads alone, a new rule is one more function.
- `discoverEntities` is its steps: `factionCandidates`, `factionNotesOf`, `factionEntity`,
  `characterEntity`; the Party and Unaffiliated groups come from one small table.
- Behaviour, result order and the order of warnings are unchanged; the tests pass untouched. Both
  functions are now at 12 or below; the highest in the plugin is `fromSrdApi` (32).

Next steps (in the handoff): tables for the importers and `tokenize`, the big renderers in named
parts, `main.ts` per module, complexity limits in the lint.

## 2026-10-26 · Reducing complexity, step 4: one registration per module

Asked for by the maintainer ("jetzt Schritt 4"). `onload` in `main.ts` was 587 lines wiring all
seven modules in one function.

- `src/obsidian/register/` holds one `register…(ctx)` per module: `factions`, `spells`, `monsters`,
  `deck`, `dice`, `battle`, `statblocks`, `npcs`. `main.ts` (42 lines) loads the settings, builds
  the context and calls them in the order that keeps the ribbon as it was (world, spellbook, Monster
  Manual, deck, dice, battle).
- `context.ts` builds what all share: interface strings, settings and saving, the faction world,
  the session log, the cards, `openNote`, `revealView` (the "open this tab" code written six times
  before) and `indexed`.
- A module that needs one registered after it reaches it through `ctx.later` (`roll`, `newNpc`,
  `addToCombat`, `addToEncounter`), which the owning module fills in; until then a call does
  nothing — as the forward reference to the dice did before.
- A new UI test loads the plugin against a stand-in app and records what it registers: 19 commands,
  7 views, the ribbon's order, the stat block processor, two post processors, one editor
  extension, the settings tab. Run against the old `main.ts` it records the same, in a slightly
  different registration order for two commands and one view (which Obsidian does not show).

Left out: the three registration functions slightly over 80 lines (battle, monsters, factions)
stay as they are; steps 2, 3 and 5.

## 2026-10-26 · Clearing battle and dice logs

Asked for by the maintainer; they chose all three of: the Dice tab's list, the lines in tonight's
session, the fight in the encounter note. Plan `docs/superpowers/plans/2026-10-26-clear-logs.md`.

- Lines are removed from tonight's session only, and only those the plugin wrote for the battle
  tracker (`Combat begins`, `Round N: … defeated / is down / dies`, `Combat ends after`) or the dice
  (`Rolled …`, `… rolls …: … → …`). `removeFromLog` lives beside `appendToLog` in
  `packages/session`.
- Removing from a note asks first (a confirm dialog naming the count and the session); clearing the
  Dice tab's in-memory list does not.
- The actions sit in a ⋮ menu in each tab and, for the two removals, in the command palette; no new
  buttons in the header row, which is full on a phone.

Left out: removing lines from earlier sessions, an undo (Obsidian's file history and the note's
own undo cover it).

## 2026-10-26 · Accepted, and release 0.1.0 as a ZIP on GitHub

The maintainer checked everything built since 2026-10-25 in Obsidian: "es läuft alles". Then:
"Mach einen release 0.1.0 als zip auf github" — which replaces the decision of 2026-10-25 to
publish nothing, for a GitHub release of this repository (not Obsidian's directory).

- `.github/workflows/release.yml`, started by hand (Run workflow) or by pushing a tag
  `dnd5e-bylokianer-<version>` (the plugin's id in front, since the repository will hold more
  plugins): `pnpm check`, the version from `manifest.json` (a pushed tag must match it), then a
  release named and tagged `dnd5e-bylokianer-<version>` with `dnd5e-bylokianer-<version>.zip` (a `dnd5e-bylokianer/`
  folder with `main.js`, `manifest.json`, `styles.css`, to unpack into `.obsidian/plugins/`) and
  the three files on their own.
- The CHANGELOG's Unreleased became `[0.1.0] - 2026-10-26`; the manifest's description names all
  seven modules.

Left out: the mirror repository and BRAT, Obsidian's directory, signing or checksums.

## 2026-11-20 · Visual refactoring: style C

The maintainer asked for "ein visuelles Refactoring … mehr wie D&D Beyond, moderner und
übersichtlicher" and chose, from three mockups, **style C**: a character-sheet layout (design
`docs/superpowers/specs/2026-11-20-visual-refactoring-design.md`). It replaces the 2026-10-24 rules
"no boxes inside boxes" and "sections as muted headings in normal case"; the rest of that decision
(soft value tints, hover rows, Obsidian's own components, only Obsidian's variables, text at least
16 px) stays.

- Shared building blocks in `src/obsidian/ui/blocks.ts` and `styles/base.css`: tiles (value, an
  optional muted note, label), section heads in capitals in the accent colour, pills, a list beside
  its details that wraps below about 480 px.
- V1, the stat block: tiles for AC, HP and speed with the short labels (AC, HP, Speed; RK, TP,
  Bew.), since the long ones do not fit a phone-width tile; the abilities as a column beside the
  entries, a grid of three below a container width of 480 px; each entry whose text has an attack
  bonus, damage or a saving throw DC gets a row above its text (**row and text**, the maintainer's
  choice): the name, the attack and damage as dice buttons, the DC as a pill (not a button: the
  target rolls the save). With a row the name stands in it, not again in the text; nothing else
  leaves the text. `renderStatblock` is now a composition of named parts in
  `statblock-parts.ts`, which also completes the code-quality step 3 for it.
- Editing and rolling unchanged; the phases V2–V6 follow one view at a time, each checked in
  Obsidian; no release until V6.

Left out: CR in the meta line (it stays in the Challenge line), a fixed D&D Beyond red, the dice
stage's animation.

## 2026-11-20 · Visual refactoring V2: Battle tab and encounter builder

V1 accepted by the maintainer ("passt weiter"). V2 applies style C to the Battle tab and the
encounter builder's summary card (plan `docs/superpowers/plans/2026-11-20-visual-v2-battle-encounter.md`).

- The combatant card's numbers are tiles (the maximum hit points as the HP tile's note), with short
  labels like the stat block's; the side is a pill tinted with the side's colour; conditions,
  Concentration and the states in the order (down, defeated, dead) are pills; section heads in
  capitals. Damage and a failed death save tinted red, Heal and a success green.
- The tab keeps its own two scrolling panes rather than the shared `dnd5e-split`: the order and the
  card scroll on their own, which a wrapping flex row cannot do. It folds by a container query at
  560 px of the tab's width instead of the window's 700 px: below that the order needs about 240
  px and the card 300.
- `renderCard` is split into named parts (head, numbers, hit points, death saves, conditions,
  checks and block); `drawPreview` into budget, meter and rating. Both drop off the lint's
  warning list.
- The encounter builder's dialog layout (shared with New NPC) and its party chips stay as they are
  until V6.

Left out: a combatant's portrait, colour-coded initiative numbers.

## 2026-11-20 · Visual refactoring V3: faction views

V2 accepted by the maintainer ("weiter"). V3 applies style C to the faction card, the tension
panel and the warnings dialog (plan `docs/superpowers/plans/2026-11-20-visual-v3-factions.md`).

- A faction card's power, allies and enemies are tiles; the power tile keeps its five pips (a click
  still writes `power`) and `data-focus="power"`. Allies and enemies count the public relations
  above and below 0. A character's card has no tiles: it keeps its short stats under the name.
- Section titles (card sections, the collapsible toggles, the tension rules, the warning groups)
  are section heads; relation rows and tension findings are rows on `--background-secondary`.
- **Unchanged:** the world graph and the faction view (SVG drawings with their own language, D38),
  the matrix (its cells already are tinted tiles) and the value popover (a slider and one line; a
  tile would only make it taller).

Left out: a tile for members or for the number of secret relations.

## 2026-11-20 · Visual refactoring V4: Spellbook and Monster Manual

V3 accepted by the maintainer ("passt"). V4 applies style C to the Spellbook and the Monster
Manual (plan `docs/superpowers/plans/2026-11-20-visual-v4-lists.md`).

- Filters are pills; levels and challenge ratings are sticky section heads; the selected row is
  tinted with the accent (the school's colour stays as the row's left edge).
- The spell card's four numbers are tiles, two by two (German labels such as WIRKUNGSDAUER do not
  fit four across), its badges and classes pills, its sections heads.
- **No CR / level badge at the row's end** (the spec's suggestion): the sticky group head already
  says it, a badge on every row would repeat it.
- The two panes keep their own grid, each scrolling on its own like the Battle tab, and fold at
  560 px of the tab's width (the Battle tab's fold point) instead of 640.
- The spell builder's preview keeps the old grid until V6.

## 2026-11-20 · Catalogues K1: spells

Spec `docs/superpowers/specs/2026-11-20-catalogues-design.md`, plan
`docs/superpowers/plans/2026-11-20-catalogue-k1-spells.md`.

- **What ships:** facts, names (EN/DE) and summaries in our own words for 550 spells (phb14 43,
  xge 95, tce 21, phb24 391). Never the books' text: summaries are checked against the source for
  any run of eight words (`check-spells.mjs`, and once more against the library notes before the
  commit).
- **Full texts** live only in the GM's own library notes (`type: library`), made from the GM's own
  PDFs by `scripts/catalogue/` outside the repository, one note per book.
- **The 2024 book was read in Italian** (the maintainer's copy) and translated; its English names
  are the 2024 book's. The Italian edition's "Evocazione" is conjuration, "Invocazione" evocation.
- **SRD first:** a 2014 spell that is in the SRD keeps its SRD record (with the full SRD text) and
  is left out of the catalogue; the 2024 versions are separate entries, also for SRD spells.
- **Name resolution** for stat block links: own, SRD, the preferred rule set's entry (2024 when
  "both"), then the other. The rule set setting does not hide anything in the Spellbook and is not
  its starting filter (the plan's idea): the 2014 / 2024 chips stay the GM's own choice, kept with
  the other filters.
- **German names:** a 2024 version of an SRD spell carries the SRD's German name; no other entry
  may use an SRD spell's German name (a test guards both).
- **Extraction:** pdftotext, a stream cutter for entry headers, then LLM cleaning in batches with a
  check script; counts compared with the books' spell lists (phb24 391 of 391, xge 95, tce 21,
  phb14 all non-SRD spells).
- Left out: Heroes of Faerûn (image-only PDF, K3), monsters (K2), German library texts.

## 2026-11-20 · Catalogues K2: monsters

Spec `docs/superpowers/specs/2026-11-20-catalogues-design.md`, plan
`docs/superpowers/plans/2026-11-20-catalogue-k2-monsters.md`.

- **What ships:** facts, names (EN/DE) and summaries in our own words for 429 monsters
  (mm14 108, dmg14 3, tce 18, mpmm 260, fraif 40). Each entry carries a stat block made from its facts alone — header, abilities,
  challenge — so the card, the encounter builder and the tracker work without a library note. The
  traits and actions, which are the book's text, come only from the GM's library note.
- **Library notes** hold one `##` section per monster with a `dnd5e-statblock` (or `statblock`)
  block; that block replaces the short one wholesale (`withMonsterLibrary`), marked `fromLibrary`.
- **SRD first:** a 2014 book never repeats an SRD monster; the 2024 Adventures in Faerûn entries are
  their own, also where an SRD creature shares the name, and keep the SRD's German name.
- **One Library service** (`src/obsidian/library.ts`) serves the Spellbook and the Monster Manual;
  the monster list the battle tracker and encounter builder see is SRD + catalogue (by rule set
  preference) + own monsters.
- **Blocks without a challenge rating** (Tasha's summoned spirits and companions, the Avatar of
  Death, the figurine's Giant Fly; asked for by the maintainer) are in with CR "—": no CR line in
  their short block, base hit points as printed (the scaling rule in `hit_dice`), and no tiles in
  the encounter builder, whose XP budget has no value for them. A placeholder CR 0 would have lied
  to the budget.
- **Own monsters first** when a name in an encounter is looked up, then the SRD, then the catalogue
  by rule set preference. For a name in both rule sets the encounter builder and Add to encounter
  write the catalogue key (`fraif/…`), which the tracker also resolves.
- **Reprints:** a 2014 monster reprinted in a newer 2014 book keeps one entry under the newest key
  and lists the older books in `reprints`, so an older book's library note still applies.
- Blocks whose facts the scan did not give completely were read from the page images instead of
  guessed.
- **Extraction:** pdftotext, windows cut at each armour class (2014) or initiative line (2024),
  wide enough to catch a block's actions across two-column interleaving, then LLM cleaning in
  batches with `check-monsters.mjs` (facts, YAML agreeing with the facts, the eight-word copy
  check). The cleaners were told never to estimate a number: a missing part is left out and noted.

## 2026-12-04 · Catalogues K4: ten more 2014 books

Plan `docs/superpowers/plans/2026-12-04-catalogue-k4-more-books.md`.

- **What ships:** spells of the Elemental Evil Player's Companion (eepc), Sword Coast Adventurer's
  Guide (scag), Guildmasters' Guide to Ravnica (ggr), Acquisitions Incorporated (ai), Explorer's
  Guide to Wildemount (egw) and Fizban's Treasury of Dragons (ftd); monsters of Volo's (vgm), ggr,
  ai, egw, ftd and Bigby Presents: Glory of Giants (bgg). Catalogue: 599 spells, 706 monsters.
  Own entries: spells ggr 2, ai 7, egw 16, ftd 7 (30 net new; Chaos Bolt and Shape Water moved from
  Xanathar's); monsters vgm 6, ggr 78, ai 20, egw 29, ftd 73,
  bgg 71.
- **Publication order and newest wins:** the 2014 books are ordered by publication (phb14, dmg14,
  mm14, eepc, scag, vgm, xge, mtf, ggr, ai, egw, tce, ftd, mpmm, bgg, bmt); a reprint keeps one entry
  under the newest book and lists the older ones in `reprints`. So the EEPC spells sit under
  Xanathar's, Tasha's or (Shape Water) Wildemount, the 117 Volo's monsters under Monsters of the Multiverse (with changed stats, such as
  Alhoon HP 120 to 150), and Chaos Bolt, printed in Xanathar's and Ravnica, under Ravnica.
- **A card names the older print its library text comes from** (the maintainer, 2026-12-04): the
  facts are the newest book's, so a library section found under a reprint key is labelled "from
  <book>, an older print", and the hint for a missing note names every book that printed the entry.
  Why: a GM reading Catapult's 150 feet from Elemental Evil next to the facts' 60 feet should see
  where each comes from.
- **The book filter follows reprints** (the maintainer, 2026-12-04): picking a book in the
  Spellbook's or the Monster Manual's book filter shows every entry that book printed, also those
  kept under a newer book; the dropdown lists the books that only appear as reprints (Elemental
  Evil, Sword Coast). Why: a GM filters by the books they own; Volo's alone would otherwise show 6
  of its 123 monsters.
- **Renamed reprints merge under the new name:** nine Volo's monsters were reprinted in Monsters of
  the Multiverse under another name (the eight school wizards gain "Wizard", Thorny becomes Thorny
  Vegepygmy). The Volo's work entries carry the new name (note: printed as <old name> in Volo's), so
  they merge by slug; a test forbids any name, English or German, twice within a rule set.
- **Values read from low-resolution images, for a human to check:** Glory of Giants' Stone Giant of
  Evil Earth (AC 20, Athletics +14); the Gigant's size, inferred from its hit dice; Fizban's scarab
  stat lines, derived from consistency with the other blocks.
- **Spells carry `reprints` like monsters**, so an older book's library note still applies.
- **Glory of Giants has no text layer** and was read from page images, as Heroes of Faerûn (K3).
- **Uncertain blocks were checked against page images:** Ravnica names, Volo's values (estimated or
  derived ones corrected, blocks hidden inside other windows added) and Fizban's and Wildemount's
  interleaved blocks.
- **Vehicles left out:** Acquisitions Incorporated's ten and Wildemount's Stahlmaster have no
  challenge rating or hit dice and are not creatures.
- **Encode Thoughts' class list is a guess** (bard, sorcerer, warlock, wizard): the book prints none
  (a guild spell) and the check needs classes. A class filter may show or hide it wrongly.
- **Dunamancy spells are listed for the wizard:** the book makes them available to the wizard
  subclasses (other classes with the DM's consent).
- **Acquisitions Incorporated's Royalty component** stays a line of text; the facts have no letter
  for it.
- **German book titles** of eepc, scag, ggr, ai and egw stay English: no official German title is
  certain.
- **The Book of Many Things copy has no bestiary or spells** (142 pages), so nothing was taken from
  it. Mordenkainen's Tome of Foes is not supplied yet.
- Left out: the books' subclasses, species, backgrounds and feats (character builder C6/C7).

## 2026-11-20 · Character builder C1: the engine and the sheet

- **Approach 1, rules as data plus a pure engine** (the maintainer's choice): every class,
  subclass, species, background and feat is a record of features with grants (what changes a
  number or list: proficiencies, AC formulas, speed, senses, resources, spellcasting, scaling
  values) and choices (skills, expertise, feats, options, subclass). `derive(character, rules)`
  turns the choices into the sheet, each number with its sources; missing choices and unknown ids
  are listed, never thrown. Lives in `packages/rules`, pure and unit-tested.
- **Both rule sets per character, 2024 first**; a 2024 character may later show 2014 subclasses
  and feats with a level mapping (option 1b, phase C7); German SRD texts from the official German
  SRD (option 2a, phase C1b).
- **The note stores choices, not numbers.** A choice is keyed `<feature id>/<choice id>` and kept
  at the level that made it (creation choices at the top), so a level can be re-chosen. The
  computed keys are written back with `processFrontMatter` only when one differs, which keeps the
  change event from looping; a hand-written note (no `levels`) is never touched.
- **Multiclassing:** a later class's first level takes that class's multiclass proficiencies
  instead of its core ones, so spellcasting is always its own feature. Slots follow the
  multiclass table: half and third casters round up in 2024 and down in 2014; pact slots apart.
- **Data from the SRD 5.2.1 text**, cleaned by agents into JSON from `pdftotext` slices following
  `packages/rules/scripts/srd52-instructions.md`, then checked by `checkRules` and compared against
  the class tables; numbers are never estimated. The SRD's feature texts ship (CC-BY-4.0).
- **The sheet** is layout A: tiles for the key numbers, abilities with saves and senses in a
  column, tabs as pills; every check a dice button through the existing dice stage. The save list
  names the ability (German save names are too long for the column); German speed in metres.
- Left out of C1: creating and levelling up (C2), spells (C2/C3), spending and rests (C4),
  partial short-rest recharge, either-or prerequisites, Magic Initiate's and Skilled's choices,
  versatile damage.

## 2026-11-20 · Catalogues K3: Heroes of Faerûn

- The maintainer's copy is a print of the D&D Beyond pages without a text layer, so its 19 spells
  (chapter 5, PDF pages 167–173) were read from page images, not OCR'd; the transcription is the
  library note's text and the source of the eight-word copy check.
- "Casting as a Circle Spell" stays a paragraph of the library text; the catalogue's facts are the
  normal casting (casting time, range, duration as printed outside the Circle option).
- Blade of Disaster and Conjure Constructs, also in other books, are their own 2024 entries.
- Left out: the book's subclasses, feats, backgrounds and species (with the character builder).

## Character builder C1b: German SRD texts

- **Source:** the official German SRD 5.2.1 (December 2025), CC-BY-4.0, not our own translation.
  Its terms may differ from the plugin's own German of the spells (S2) and monsters (M2), which
  stays unchanged.
- **Alignment:** by id. The PDF text was cleaned into JSON per slice (15 slices, five cleaning
  agents) in a private work folder and merged into the `de` fields of `packages/rules/data/`. The
  repository JSON is the source from now on.
- **Checks** (`srd52.test.ts`, `germanProblems` in `packages/rules/src/check.ts`): known English/German pairs per slice; every die of the
  English appears in the German (inclusion, not equal multisets, since the German names dice more
  often, e.g. W20 for "the roll"; a bare d20 reads as 1d20); number-plus-unit pairs; no split
  fragments left by the PDF (a lone letter before a lower-case word).
- **Labels we composed** (no official wording exists): choice labels and grant names, the
  dragonborn ancestry and draconic option texts (from the German table), the Mystic Arcanum level
  names ("Mystisches Arkanum (Zauber des N. Grades)"), the `Merkmal | Wert` table headers, the
  background proficiency features named "Übung" (the German has no heading), "Attributswerte" and
  "Spielset".
- **Data edits that are not verbatim:** the Mystic Arcanum per-level sentences were rebuilt from one
  combined German paragraph; the Oath of Devotion spell levels come from the English table (lost in
  the PDF text); the Circle of the Land tables keep the German order.
- **Official typos kept**, so the text stays verbatim (for example "Ab die 5. Charakterstufe",
  omissions in Cunning Strike and Feral Senses). **One correction:** "Dire Musikinstrumente" to
  "Drei Musikinstrumente" (barbarian and bard source).
- **Left out:** lower-case split fragments and hyphenated units (such as "5-foot") are not caught
  by the checks; a choice of an unknown kind (languages, tools) falls back to its raw id on the
  sheet; the sidebar "Deinen Schwur brechen" stays out, like the English.

## 2026-11-21 · Character builder: choices that grow with the level

- **Decision (maintainer):** a choice whose count grows with the class level (Eldritch
  Invocations, Metamagic, Weapon Mastery) is stored per level as the increment: each entry of
  `levels` holds only the values that level adds (a warlock's fifth level, one more invocation).
  The character's choice is the union of its levels' values.
- **Why:** the level-up dialog (C3) shows exactly what a level newly grants, and removing or
  re-choosing a level takes its values with it; no value is written twice.
- **Left out:** the full list repeated at every level (easier to read in the note, but duplicated
  and open to drift). Replacing an earlier pick on level-up (a warlock swapping an invocation) is
  C3's to design. Built in C2, which writes new characters this way.

## 2026-11-21 · Character builder C2: the New character dialog

- **Increments in the engine.** Growing choices (invocations, metamagic, weapon mastery, spells)
  are stored per level and checked cumulatively, so a note with all of them at the first level stays
  valid. Wren got her languages and her bard spells as increments; Sable Thorn is the example.
- **Only 2024 in the dialog** until C7 (mixing rule sets); the data of both stays.
- **Starting equipment is text.** The class's equipment is shown as written; armour, a shield and
  weapons are picked from the SRD tables. Packages and coins come with C5 (inventory).
- **Layout.** The Create button sits in the preview card; the preview is above the form when the
  pane is narrow.
- **Spells** come from the plugin's SRD 5.1 spell list (`SRD_SPELLS`) filtered by class and level;
  the rules package knows only the counts and the highest level. These are the SRD 5.1 (2014)
  class lists, which can differ from the 2024 ones. Spells are filtered by class and level only;
  de-duplicating spells comes with C3. Swapping prepared spells and re-choosing are C3.
- **Dialog contract.** `levelOptions(character, rules, at)` returns every allowed option for every
  open choice and, except for spells, drops values the character already has and options it does
  not qualify for (an invocation's `requires`: class level at that entry and an option held from an
  earlier entry); the draft prunes choices that no longer exist when species, background or class
  change, and `draftProblems` reports a kept value that another source now grants as well.
- **Left out:** levelling up in a dialog (C3), the books' content (C6), packages and coins (C5).

## 2026-12-04 · Character builder C3: level up, choosing again, replacements, multiclassing

- **Replacements as `[old, new]` per entry.** A level entry may carry
  `replace: { <choice key>: [old, new] }`, at most one pair per choice, only on choices marked
  `replace: 'level'` in the rules data (17: the fighter's fighting style; the warlock's invocations
  and the sorcerer's metamagic; the known spells of the bard and the sorcerer; the cantrips of the
  bard, cleric, druid, sorcerer and warlock, and of the paladin's Blessed Warrior and the ranger's
  Druidic Warrior; the warlock's pact-magic spells; and the four Mystic Arcanum spells). Weapon
  mastery is not marked: it changes on a long rest. The arcana at 13, 15 and 17 have no sentence of
  their own about replacing; the data test exempts them because they share the first arcanum's.
  The pair's old value must
  be held before that entry (earlier swaps applied) and the new one allowed; an invalid or
  half-empty pair (`[old, '']`) is reported and the old value kept, never silently dropped. The
  alternative, rewriting the earlier entry, would lose when the swap happened and break the
  increments.
- **Long-rest changes are C4's.** Swapping a prepared spell after a long rest is play state and
  comes with C4; C3 swaps only when a level is taken or chosen again.
- **Multiclass checks use the scores before the level.** `multiclassBlockers` reads the ability scores
  as they stood before the entry (so an increase taken at that very level does not qualify it) and
  needs the prerequisite of the new class and of every class already held; `derive` reports
  `level <n>: multiclass <class>`.
- **The wizard's spellbook** is its own choice (`spellbook`): 6 at level 1, +2 per wizard level, from
  the wizard list. The prepared spells must come from the book as it stood at that level. Spell
  choices (every class) hide spells held elsewhere, replacements applied. Left out: copying scrolls
  into the book for gold and time. **Older wizard notes** without a book now report
  `wizard-spellcasting/spellbook` as missing; filling it in is one **Choose again**.
- **Choose again.** Any level's choices can be chosen again; the class of a level that has later
  levels stays fixed. A later level that rested on the changed choice (a subclass, a prerequisite)
  is reported as `later:<n>` and warns without blocking Save: the maintainer may repair the later
  level next. **Remove** takes only the last level and refuses the only one.
- **Hit points.** Average, rolled or typed; the first level is the hit die in full.
- **Stale writes are refused.** The dialog writes through `processFrontMatter` only if the note
  still holds the levels it was opened on; otherwise a Notice asks to open it again.
- **Left out:** filters of the spell lists by school or concentration and the books' content
  (C6), long-rest swaps and play state (C4), inventory and packages (C5), and mixing rule sets (C7).
  Known gaps: a later level whose slot vanished after a re-choice is not reported until a second
  subclass exists, and the stale-write Notice and the Remove confirmation are untested wiring.

## 2026-12-05 · Character builder C4: play state and rests

- **Keys.** `hp_current`, `hp_temp`, `spent: { slots: { <spell level>: n }, pact: n, hit_dice:
{ d<N>: n }, <resource id>: n }`, `conditions`, `death_saves: { success, failure }`, `exhaustion`,
  `heroic_inspiration`, `rest_choices`. English keys, plain values a reader without the plugin
  understands.
- **Neutral values leave the note** (`hp_temp: 0`, empty `spent` or `conditions`, death saves 0/0,
  `exhaustion: 0`, `heroic_inspiration: false`); `hp_current` stays once written, as a number. A note
  without it is at full hit points.
- **Maximum hit points** is the `hp` key, computed or hand-written.
- **Exhaustion** is its own key (1 to 6); in a fight it is the condition `exhaustion <n>`, mapped both
  ways. The sheet takes 2 per level off its d20 rolls and 5 feet per level off its speed.
- **No durations in the note.** The rounds of a condition stay in the fight's `## Combat` table.
- **Write-through per combatant, only what changed in the fight** (Start writes nothing), and the
  Battle tab adopts a note's change into a running fight, so sheet and tracker never disagree. Only
  notes with `type: character` are written; monsters and NPC notes never.
- **The Battle tab writes a diff** (final review): only the fields a change touched between the
  combatant's previous and next values (a condition added or removed one by one), applied inside
  `processFrontMatter` to the note as it is then, like the sheet's operations; an edit on the sheet
  the fight has not seen yet is never overwritten. A write that leaves the note at other values
  than it sent comes back as an outside change and is adopted.
- **The notes are read at Start and on restore.** Start (also a second fight) takes the party from
  the notes as they are then, not when the encounter was shown. A running fight read back from its
  note takes in what a character note holds now when that note has a play key (it played since C4,
  so it is at least as current as the table); a fight saved before C4 keeps the table's values.
  An ended fight takes nothing in.
- **Echo bookkeeping is bounded:** a new fight and an outside change drop every value in flight, so
  an echo that never came cannot swallow a later real change.
- **Dead** is one predicate in the rules (three failed death saves or exhaustion 6), shared by the
  sheet and the tracker. An SRD condition from a note enters a fight by its id whatever its case.
- **Levels keep the wounds:** a level added raises `hp_current` by what the maximum rises (SRD:
  gaining a level raises the maximum; the character is not wounded by it); a removed level leaves
  `hp_current` at most at the new maximum; a note without `hp_current` stays without it.
- **A rest refused at write time** (0 hit points or dead by then) writes nothing, no swap either, and
  a Notice says so.
- **Long-rest changes are a snapshot** `rest_choices: { <choice key>: { level, values } }`, not a
  rewrite of the level entries (the increments keep when each choice was taken). It covers prepared
  spells (cleric, druid, paladin, ranger, wizard from the book), the wizard's cantrips and weapon
  mastery. A malformed `rest_choices` is reported and left untouched.
- **Partial short-rest recovery** (Rage, both Channel Divinities, Wild Shape, Second Wind regain one
  use) as `shortRegain: 1` on the resource grant.
- **Heroic Inspiration** is a toggle; a 2024 human (Resourceful) gains it on a long rest, a 2014
  one does not (the shared SRD 5.2.1 species data would give it).
- **Hit Point Dice are rolled in the rest dialog** with the plugin's dice engine (at least 1 per
  die), not on the dice stage.
- **A hand-written note** gets hit points, conditions, death saves, exhaustion and inspiration;
  slots, resources, Hit Point Dice and rests only on built characters.
- **Hit points change in a small dialog** (amount, Damage, Heal, Temporary); death saves are ticks
  on the sheet, not rolled.
- **German terms** follow the official German SRD 5.2.1 data: Trefferpunktewürfel, Misserfolge,
  Heldische Inspiration.
- **Left out:** reduced maximum hit points; Arcane Recovery and Sorcerous Restoration as clicks (they
  are resources to spend and tick); converting sorcery points to slots and back; critical hits at 0
  hit points (two failed saves) in the hit points dialog; rolling death saves for the player;
  concentration in the note (the fight tracks it, the note does not); adopting a note's change
  against the note's maximum now rather than the combatant's maximum from load (final review M6).

## 2026-12-05 · Character builder C5: inventory

- **Keys.** `inventory` (list of entries `{ item | name, of?, quantity?, equipped?, attuned?, text?,
bonuses? }`), `coins: { cp, sp, ep, gp, pp }`, `bonuses: [{ to, value, why }]`. English keys, plain
  YAML a reader without the plugin understands. Defaults are left out (`quantity: 1`, not equipped,
  zero coins); a string entry is an id.
- **Data.** SRD 5.2.1 gear, armour, weapons and tools with cost and weight (`items.json`), 328 magic
  items with their text in English and German and their effect as grants (`magic-items.json`); the
  generic `armor|shield|weapon|ammunition-plus-N` items name their base with `of`. The attribution line
  on the sheet covers the item texts. Rod of the Pact Keeper is not in SRD 5.2.1; the example uses the
  Wand of the War Mage +1.
- **Equipped is what counts.** Armour, shield and weapons count for AC and attacks only when equipped; of
  several body armours the best total (with Dexterity) counts. An `ac-bonus` of an armour or shield
  item counts only with that item as the counted body armour or shield.
- **One attunement rule** for the sheet and the engine: an item is attuned when it is marked attuned and
  is a magic item that requires attunement or an own item. Three at most; a second attuned copy of the same
  item is reported (`attunement <id>`). The toggle refuses the fourth.
- **No silent wrong numbers.** What the engine cannot calculate is reported (`item <id>: of`,
  `attunement`, `bonus <to>`) and shown as "not calculated", never guessed.
- **Own items** carry free text and optional bonuses, counted only while equipped; an own item the
  player marks attuned takes a slot, and over the limit its bonuses do not count, as a magic item's
  would not (final review).
- **Lenient flags, reported extras** (final review): `equipped` and `attuned` read `yes`/`true` as
  true and `no`/`false` as false (kept as written until the entry changes); any other value is
  reported. A `name` or `bonuses` on an SRD id, or an `of` on a non-magic id, stays in the note and
  is reported (`item <id>: extra <field>`), never applied.
- **Manual bonuses** go to a fixed list of targets; an unknown target is reported, not applied.
- **Weight and coins.** Weight is the sum of weights times quantity against 15 pounds per point of Strength
  (kilograms at half the pounds in German); a coin's worth in gold by the SRD rates. Coins refuse a spend beyond what is held.
- **Made of** is preselected from the search: a base typed in the search is taken, otherwise the select is
  empty and Add stays disabled until one is chosen.
- **Starting equipment** is data per class and background (typed by hand from the printed text, checked
  against it by a test); "of your choice" items take a pick from the matching records (tools of a
  category, holy symbols). The SRD gear table has no Spellbook; it is added as a record.
- **Left out:** mounts, vehicles, services and trade goods; buying and selling; change making;
  encumbrance penalties; magic ammunition on attacks; charges of wands and staffs as dots; tomes as
  automatic increases; the SRD 5.1 item texts (C7); lazy loading of the item data (roadmap item 5).

## 2026-12-05 · Catalogues K5: the Monster Manual (2025)

Plan `docs/superpowers/plans/2026-12-05-catalogue-k5-monster-manual-2025.md`.

- **What ships:** 503 monsters under the book key `mm25` (2024 rules, titles "Monster Manual (2025)" /
  "Monsterhandbuch (2025)"); the catalogue holds 1,209 monsters. All 503 index names are matched; the
  sample block on page 8 is not a monster. 43 are legendary, 116 spellcasters.
- **Calls, as decided** (the maintainer's "ok mach weiter" after the plan and its eight calls were
  presented, 2026-12-05):
  - Every 2025 monster is an `mm25` entry, because the plugin ships only SRD 5.1 monsters.
  - No merge across rule sets: a 2014 and a 2024 monster of one name stay two entries.
  - Initiative is a fact (`SrdMonster.initiative`); a 2024 monster joins a fight with its printed
    initiative, others keep `modifier(dex)`.
  - German names: the official SRD 5.2.1 names for 2024 books (names-only list, CC-BY), then SRD 5.1.
    62 entries changed in a review fix, because a 2024 monster takes the official 2024 term.
  - An extractor for the 2024 OCR with number checks; three blocks it missed (pages 90, 185, 200) and
    four without a window were added by hand from page images instead of widening its anchor.
  - The check script accepts a block whose only action-like section is its reactions.
  - The library note is "Monster Manual (2025) - Monsters.md"; the book's text stays in it and in the
    private work files, never in the repository.
- **Numbers were checked against page images.** Printed-so oddities stay as printed: the Ancient White
  Dragon's Cha 14 with +4, and five initiatives that do not fit Dexterity (Archmage, Performer Maestro,
  Performer Legend, Swarm of Lemures, Thri-kreen Psion; the Archmage also so in SRD 5.2.1). Tests pin
  these five values.
- **The generated list is written in typed parts of 500**, because one literal of 1,209 entries is
  too complex for TypeScript (TS2590).
- Left out: Gear, Habitat, Treasure and lair text; the conversion appendix (2014 to 2025 names).
  A habitat filter, treasure, gear, initiative on the card and the SRD 5.2.1 monsters with full text
  are design ideas, not built.

## 2026-12-05 · Performance P1: data on first use, caches per file

Spec `docs/superpowers/specs/2026-12-05-performance-design.md`, plan
`docs/superpowers/plans/2026-12-05-performance-p1.md`.

- **Data as JSON text, parsed on first use (approach A).** Each data set is a pretty-printed `.json` file
  in the repository, imported as a string (`?raw`: native in Vitest, a small esbuild plugin in the build
  that minifies the JSON and fails the build on a malformed file). A module-level accessor parses it
  once and returns the same object afterwards: `srd52()` (rules), `srdMonsters()`, `srdSpells()`,
  `catalogueMonsters()`, `catalogueSpells()`, `deMonsterTexts()`, `deSpellTexts()`. V8 scans a string
  about twice as fast as it parses the same object literal, and nothing runs at load. Measured
  (`pnpm --filter dnd5e-bylokianer measure`; the median of nine invocations, each the median of five
  warm runs in one process, so relative numbers, not a cold start-up): compile + evaluate 73.0 ms →
  44.3 ms; `main.js` 4,830,123 → 5,087,309 bytes (escaped quotes). The sets lose their compile-time
  types; `test/data.test.ts` checks every set's count and shape, which also parses every accessor.
- **Left as they were:** letting esbuild defer the TypeScript literals (approach B, measured slower on
  first use); one `main.js`, since Obsidian loads no sibling files.
- **Caches per file.** A pure `FileIndex<T>` (path → value; set, delete and rename report whether
  anything really changed; values in path order, the same array until the next change) sits under
  every vault-derived cache. `VaultIndex<T>` adds the vault side: the first full scan on first use
  (not at layout-ready), afterwards a changed, deleted or renamed note is read again on its own; a
  folder deleted or renamed scans again, since Obsidian does not document whether it reports each
  note in it.
  Own spells, own monsters, the library notes and the faction world's note inputs build on it.
- **The faction world** is rebuilt only when a note's input changed: its path, its frontmatter by value
  (key order aside) or whether that frontmatter is broken, or the note came or went. A body edit
  rebuilds nothing. The first `resolved` of the metadata cache scans once more, for a first build that
  ran before Obsidian had read every note's frontmatter. **The session history** keeps each session
  note's parsed log with its modification time and size and re-parses only notes that changed or are
  new; a note's own change event always re-parses it, since two edits of the same size can share a
  modification time (FAT keeps 2 s, sync tools set times).
- **Left out:** compression of the data (approach C: smallest file and fastest load, but it needs a
  decompressor and makes the bundle opaque; kept for later if the file size itself becomes the
  problem); the on-demand scans (encounters, decks, dice tables, the NPC dialog's targets, session
  notes for tonight), which run only on a command; a persistent cache.

## 2026-12-05 · Complexity and function length are lint errors

Code quality phase Q2 split the functions above the limits (tasks 1 to 6: `derive`, the choice slots
and data checks, the importers (`fromSrdApi`, `fromTools`, `parseSpellJson`), the text readers, the
battle, spellbook and builder views, the popover, NPC preview and dice stage), then the two limits
became errors in the plugin and in `packages/rules` and `packages/session`: cyclomatic complexity 18
and 120 lines per function (blank lines and comments not counted) for `src/**/*.ts`.

- **Why these numbers.** Measured on the finished code: the highest complexity is 18 and the longest
  function 119 lines (plugin; rules 18 and 107; session 13 and 20). The complexity limit sits exactly
  at the measured maximum, the length limit one line above it (119 against 120), so any new function
  above them fails the build instead of joining a to-do list. Before the phase: 115 functions above
  10 complexity or 80 lines, and `derive` at 85 complexity and 292 lines; now none above 18 or 120.
- **Tests** keep their own rule set: no limits (long test bodies are fine), and `obsidianmd/ui/sentence-case`
  is off for `test/**`, since the test data is verbatim SRD and note text rather than UI copy.
- **Left out:** pushing complexity below 18 for the 90 functions between 11 and 18 (plugin 68,
  rules 20, session 2); the churn is not worth it now. Tighten the limit when a later phase touches
  them anyway.

## 2026-12-05 · SRD 5.2.1 spells

- **The SRD 5.2.1 spells ship** (339, English and the official German text), reversing the catalogue
  spec's "not shipped yet". CC-BY-4.0 allows it, the rules package already ships SRD 5.2.1 data, and a
  2024 character needs full cards. `NOTICE.md` carries the attribution and the "changes made" sentence.
  Monsters stay as K5 left them. Reversible: the maintainer may prefer otherwise.
- **An own set, ids `srd52/<slug>`**, `rules: '2024'`, `source: 'srd52'`, beside the SRD 5.1 spells
  (bare ids, 2014), which stay unchanged so 2014 play and existing links keep working.
- **English is the SRD wording** except what the model needs: `Concentration, up to X` becomes
  `duration: 'Up to X'` with `concentration: true`, `... or Ritual` becomes `ritual: true`; the casting
  time stays as printed and the spellbook's casting filter learned the new forms.
- **German is the verbatim official text**, name, casting time, range and duration included
  (`DeText` gained those three fields); the SRD 5.1 German stays the plugin's own translation.
- **A library section attaches to the SRD 5.2.1 card.** The plan had a `phb24` section stop attaching
  because the SRD text is complete; it now shows on the card as the GM's own text, so a GM who owns
  the book keeps it.
- **Component facts come from the English data in both languages.** Hypnotic Pattern keeps `S, M`
  on the German card although the German SRD 5.2.1 prints `V, G, M`: one source for the mechanics,
  and the English is the rules text. Cost: a German reader sees one fact that differs from the PDF.
- **The catalogue drops the 339 Player's Handbook (2024) spells the SRD 5.2.1 holds** (599 → 260;
  52 `phb24` spells stay). 19 of them carry another name in the book (`melfs-acid-arrow` is
  `acid-arrow`); `src/spells/phb24-srd52.json` maps those slugs for the catalogue build and the
  plugin alike (`src/spells/twins.ts`), so a `phb24/…` key still finds its spell: the sheet's
  resolver, a saved spellbook selection, and a GM's library section, which attaches to the SRD 5.2.1
  card and is shown in English (with the line "Text from your library: Player's Handbook (2024).");
  in German the card keeps the official German SRD text.
- **Stat block links follow the rule set** (`byPreference`): own spells; the SRD of the preferred
  rule set, then its books; the SRD of the other rule set, then its books. SRD 5.1 is 2014, SRD 5.2.1
  2024, `both` leans to 2024. So "Fireball" links `srd52/fireball` under 2024 and `fireball` under
  2014, and the one German name two SRDs give two spells, "Botschaft" (Sending in the plugin's SRD 5.1
  German, Message in the official SRD 5.2.1 German), links by the setting too. German monster texts
  use the SRD 5.1 names; a GM on 2024 who wants those links can set the rule set to 2014. Left out: a
  rule set per note or stat block.
- **The spellbook lists both SRDs**, the 2024 ones with the rule set pill; the book filter offers
  "SRD 5.1" and "SRD 5.2.1". A saved filter on `phb24` shows the 52 remaining entries.
- **German names two spells share, and how a stat block link resolves them** (by the rule set, as
  above; the first name in the preferred order wins):
  - "Botschaft": Sending (`sending`, the plugin's SRD 5.1 German) and Message (`srd52/message`,
    official SRD 5.2.1 German). 2014 links Sending, 2024 and `both` Message.
  - "Elementar beschwören": Conjure Elemental (`srd52/conjure-elemental`) and Summon Elemental
    (`phb24/summon-elemental`, `tce/summon-elemental`). 2024 and `both` link the SRD 5.2.1
    Conjure Elemental, 2014 the Tasha's Summon Elemental.
  - "Feenwesen beschwören": Conjure Fey (`srd52/conjure-fey`) and Summon Fey (`phb24/summon-fey`,
    `tce/summon-fey`), resolved the same way.
- **The book's names of the renamed spells still link.** 17 SRD 5.2.1 spells carry their wizard's
  name in the book ("Bigby's Hand" is Arcane Hand, "Melf's Acid Arrow" Acid Arrow). The stat block
  finder adds those names, made from the alias file's slugs, after every entry's own names, so
  "Melf's Acid Arrow" links Acid Arrow as a whole; a typographic apostrophe matches too. Feeblemind
  and Imprison are left out: the first is an SRD 5.1 name, the second a plain word.
- **The character side runs on the SRD 5.2.1 spells under bare slugs.** The rules data and the
  notes name a spell `hex`, so the New character, Level up and Rest dialogs get the SRD 5.2.1
  entries re-keyed to their slug (`characterSpells()`). The sheet resolves an id in this order: a
  prefixed id as it is (`srd52/…`, `<book>/…`); the SRD 5.2.1 spell of the slug (a `phb24/…` key
  under the book's name too); the SRD 5.1 spell (Branding Smite); the catalogue's by slug, 2024
  first. The sheet gets the spellbook's SRD 5.2.1 list, the library texts attached. The two
  `phb24/…` grants in the rules data (Ray of Sickness, Aura of Life) are now bare. No character note
  is rewritten. Left out: a bare id of a 2014 character still resolves to the SRD 5.2.1 spell; the
  dialogs build 2024 characters only.

## 2026-12-05 · Spell cards on the character sheet

- **Inline, not a modal.** A tap on a spell row opens the card directly under it; a second tap
  closes it, and one card is open at a time. On a phone the sheet is one scrolling column already,
  so the card reads in place at 380 px, and the slot dots stay on the same page: a player reads the
  spell and spends the slot without closing anything. Features already open inline (`<details>`).
  The open row is kept on the view, so a play write redraws the sheet with the card still open (and
  the scroll position kept); it is cleared when the sheet shows another note or the spell is no
  longer held. Cost: a modal would be a small change later.
- **One renderer.** The spellbook's card moved to `spell-card.ts`; the sheet passes the open-note
  button and the language switch, no back button. The sheet's `spell` dependency returns the
  resolver's whole entry, keyed `srd52/…`, so a German card shows the official SRD 5.2.1 text and
  the GM's library text, as the spellbook does.
- **What the sheet adds:** a line above the card from the group the row sits in (its class's, or the
  always-prepared group's, DC and attack): `Spell save DC 14 · Dexterity save` only when the spell
  has a save, `Spell attack +7` as a roll button (lowered by exhaustion) only when it has an attack.
  A granted spell without an ability gets no line. The same spell in two groups opens only the
  tapped row, with that group's numbers.
- **Left out:** a damage roll button (the engine has no spell-dice parser, and spell damage dice are
  prose); computed upcast damage (scaling varies by spell; the card's higher-level section says it);
  opening a spell from the Actions or Levels tab.

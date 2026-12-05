# Changelog

All notable changes to this plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the plugin uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Remove battle or dice lines from an earlier session:** the commands **Remove battle lines from a
  session…** and **Remove dice lines from a session…** list the sessions of the campaign that hold
  such lines (with the count, newest first), ask before removing, and remove exactly the picked
  session's lines of that kind; every other line and every other session stays as written.
- **The Battle tab follows a fight edited by hand:** a change to the encounter note's `## Combat`
  table (hit points, conditions, a row removed, the whole section removed) is taken into the open
  tab, a running or an ended fight alike, and the picked card stays. A character's row edited by
  hand is the truth: it goes to the character's note as a click in the tab would. The tab's own
  writes coming back are let go. The tab's writes change only the status line and the table's
  rows; every other line of the section (text above or below the table, a subheading) stays exactly
  as written. The fight's table is the first one under `## Combat` and ends at its first line that
  is no table line; a table the GM keeps further down (loot under a `###` heading) is never read or
  written. A character whose row cannot be read is left alone (nothing taken from or written to its
  note) until it reads again, and then what the GM typed wins. A row the tab cannot read (half typed) stays in the note as written and
  in its place; the fight runs without it until it reads, and one notice names it while the note
  has such rows. A change made in the tab while a hand edit it has not seen yet is in the note is
  not written over that edit: the tab says so and shows the note, and nothing of that change
  reaches the session log or a character note.
- **A critical hit at 0 hit points counts two failures:** while a character is down (0 hit points,
  fewer than three failed death saves), the sheet's hit point dialog and the character's Battle card
  offer **Critical hit** beside Damage. It takes the amount like Damage (massive damage still kills)
  and adds two failed death saves; a stable character starts the saves again first. Enter in the
  dialog still means Damage. Not included: monsters and NPCs, who make no death saves.
- **Critical damage after a natural 20:** an attack rolled from a stat block or the character sheet
  that keeps a natural 20 (advantage and disadvantage count the kept die only) offers **Roll critical
  damage** under the verdict, or in the notice with the stage off. It rolls the attack's damage with
  every die doubled: a stat block attack pairs with its hit's damage, the first damage after it and
  each `plus` damage of the same sentence (`7 (1d8 + 3) … plus 3 (1d6)` → `2d8+3+2d6`), never an
  `or …` alternative (two hands) or a saving throw's damage; a sheet attack pairs with its row's
  damage, and damage that is no formula offers nothing. Shift-click and the menu on damage stay. Not
  included: a Champion's 19–20 (the roll does not know the class).
- **Spell cards on the character sheet:** a tap (or Enter or Space) on a spell in the Spells tab opens
  the spellbook's card under it, one at a time, in the sheet's language with the EN/DE switch, the
  official SRD 5.2.1 German text and the GM's library text. Above it: the group's save DC with the
  save the spell asks for, and the spell attack as a roll button (lowered by exhaustion). The card
  stays open while a slot is spent; an unknown spell stays plain text. Not included: a damage button
  (spell damage is prose).
- **SRD 5.2.1 spells:** the 339 spells of the SRD 5.2.1 in the spellbook, with the official German
  texts (names, casting time, range, duration, description), as their own set (`srd52/<slug>`, rule set 2024) beside the 319 of the SRD 5.1. The book filter offers "SRD 5.2.1"; a spell in both (Fireball)
  shows twice. A stat block link follows the rule set setting (both and 2024 open the SRD 5.2.1 card,
  2014 the SRD 5.1 one); the 17 spells the book names differently ("Bigby's Hand") still link. The
  catalogue's 339 `phb24` copies are gone (599 to 260 entries); a library section for such a spell
  attaches to the SRD 5.2.1 card.
- **Characters on the SRD 5.2.1 spells:** the New character, Level up and Rest dialogs and the sheet use
  them under their bare slugs (`hex`; German "Verwünschung" as in the official text). No character note
  is rewritten.
- **Example vault:** Vesper Quill, a 2024 stat block casting Hex, Sorcerous Burst and Fireball; a row in
  `Home.md`.
- **Bundle (`pnpm --filter dnd5e-bylokianer measure`):** `main.js` 5,106,691 to 5,514,280 bytes (+408 KB,
  the new data stays `?raw` text), median compile 43.2 to 47.2 ms, evaluation 1.5 ms unchanged.
- **Inventory** (character builder, phase C5): the SRD 5.2.1 adventuring gear, armour, weapons and
  tools with cost and weight, and 328 magic items with attunement, in English and German, in
  `packages/rules`. The engine counts equipped magic items: `+N` armour, shields and weapons, rings,
  cloaks, bracers and the like in Armor Class, saving throws, attacks, spell attacks and DCs, the best
  body armour with Dexterity, attunement (three items, four for a Thief; one rule for the sheet and the
  engine; an attuned own item over the limit adds nothing), weight carried and coins. Anything it cannot calculate in full is marked "not calculated", never wrong.
- **Keys** `inventory` (SRD ids, `of`, `quantity`, `equipped`, `attuned`, own items with `name`, `text`
  and `bonuses`), `coins` and `bonuses` (manual bonuses to AC, initiative, hit points, speed, attacks,
  damage, saves, abilities, spell attack and DC), read leniently (numbers as text, `yes` and `no`);
  a write changes only the keys and entries that changed, an unchanged entry stays as written.
- **Inventory tab** on the character sheet (also for hand-written notes): equip, attune, quantity,
  descriptions, coin tiles, weight against capacity, manual bonuses, with the Add item and Coins
  dialogs (search the SRD in both languages; own items; Gain and Spend).
- **Starting equipment** in the New character dialog: the class's and the background's printed options
  (A, B, C) with picks for "of your choice" items; the items land in `inventory`, the gold in `coins`.
  Replaces the armour, shield and weapon pickers.
- **Example vault:** Corin (Ring of Protection, Longsword +1, coins), Wren (two Potions of Healing, an
  own lute, coins), Sable (Wand of the War Mage +1) and the hand-written Orrin with belongings; four
  rows in `Home.md`.

- **Play state** (character builder, phase C4): the character sheet tracks hit points (a small
  dialog: Damage, Heal, Temporary), conditions, death saves, exhaustion, Heroic Inspiration, spell
  and Pact Magic slots, resources and Hit Point Dice, stored as `hp_current`, `hp_temp`, `spent`,
  `conditions`, `death_saves`, `exhaustion` and `heroic_inspiration` (a neutral value removes its
  key). Exhaustion lowers the sheet's d20 rolls and speed.
- **Short rest and Long rest** dialogs on the sheet (rules in `packages/rules`): Hit Point Dice are
  rolled in the dialog, resources come back by their rest (some regain one use on a short rest), and
  a Long rest offers the swap of a prepared spell, a wizard's cantrip or a weapon mastery, saved as
  `rest_choices`. A rest that can no longer be taken when it is saved (0 hit points meanwhile)
  writes nothing and says so; Heroic Inspiration on a long rest is a 2024 human's only.
- **Levels keep the wounds:** a new level raises `hp_current` by what the maximum rises, a removed
  one leaves it at most at the new maximum.
- **The Battle tab keeps the play state of characters in their notes:** a fight writes `hp_current`,
  `hp_temp`, `conditions`, `death_saves` and `exhaustion` of a note with `type: character` (only
  the values a change touched, against the note as it is then; a condition removed in the tracker
  leaves the note) and adopts the note's change into a running fight. Start and a fight read back
  from its note take the characters from their notes as they are then. Monsters are never written.
- **Example vault:** Wren (temporary hit points, a slot and Bardic Inspiration spent), Sable (a pact
  slot, poisoned), Corin (a d10, exhaustion, Heroic Inspiration, a long-rest spell snapshot) and the
  hand-written Orrin Quill with `hp_current: 30`; three rows in `Home.md`.

- **Text from an older print:** a card whose full text or stat block comes from the library note
  of an older print says so ("Full text from your library: Elemental Evil Player's Companion, an
  older print."), since the facts above it are the newest book's; the hint for a missing library
  note names every book that printed the entry.
- **The book filter follows reprints:** picking a book in the Spellbook or the Monster Manual shows
  every spell or monster it printed, also those kept under a newer book (Volo's shows its 123
  monsters, not 6); Elemental Evil and Sword Coast appear in the dropdown.
- **Level up** (character builder, phase C3): the Levels tab of the character sheet (and the command
  **Level up character**) gains **Level up**, **Choose again** and **Remove**. The dialog offers the
  class (a multiclass needs the class's ability scores, checked on the scores before the level),
  hit points (average, roll or typed), what the level grants, every open choice, **Replace one
  (optional)** where the rules allow a swap (fighting style, invocations, known spells, cantrips and
  so on, stored as `replace: { <choice>: [old, new] }` per level entry), and "What changes" before
  saving. Choosing a level again warns about later levels that rested on it (`later:<n>`) without
  blocking; a note changed meanwhile is not overwritten. The Spells tab groups by class.
- **The wizard's spellbook** (rules): `<class>-spellcasting/spellbook` holds six spells at level 1
  and two more per wizard level; prepared spells come from the book as it stood at that level. Spell
  choices hide spells the character already holds elsewhere. The example vault gains Corin Vale
  (fighter 2 / wizard 1, a replaced fighting style, a spellbook of six); Sable Thorn swaps an
  invocation at level 5.

- **Install a build into any vault:** `pnpm --filter dnd5e-bylokianer install-vault <path>` copies
  `main.js`, `manifest.json` and `styles.css` into the vault's `.obsidian/plugins/dnd5e-bylokianer/`.
  It refuses a path that is missing, is a file or has no `.obsidian` folder, writes nothing else and
  never deletes anything, so the plugin's `data.json` stays. `install-example` is now this script
  pointed at `examples/vault`.

### Changed

- **Directory readiness** (phase D1): the manifest and package description now state what the plugin
  does in one sentence (it still said "factions and their relations" in `package.json`); the lint
  rules are `eslint-plugin-obsidianmd` 0.6.0; a test pins the manifest rules. The README gains a
  fan content notice (unofficial, not approved or endorsed by Wizards of the Coast) and says the
  ZIP stays the way to install until the directory listing.
- **Faster start-up** (performance, phase P1). The SRD and catalogue monsters and spells, their German
  texts and the SRD 5.2.1 rules data ship in `main.js` as JSON text and are parsed the first time a
  tab, dialog or sheet reads them, each set on its own. Loading `main.js` (compile and evaluate on
  the desktop; the median of nine `measure` runs, each the median of five warm runs in one process,
  so relative numbers, not a cold start-up) went from 73.0 ms (64.1 + 8.9) to 44.3 ms (42.9 + 1.4).
  `main.js` grows from 4,830,123 to 5,087,309 bytes, because the JSON's quotes are escaped inside the
  strings.
- **An edit costs work for that note only.** Own spells, own monsters and library notes are scanned the
  first time they are needed, not at start-up; afterwards a changed, deleted or renamed note is read
  again on its own, and a deleted or renamed folder scans again. The faction world is rebuilt only when a note's frontmatter changed or a note
  came, went or moved, never for typing in a note's body; the session history re-reads only the
  session notes that changed (a note's own change always re-reads it, even when its size and time
  stayed the same).
- Own spells and own monsters come in path order (the views sort them anyway); of two library notes
  with the same section, the last by path wins.

- **Wizard notes need a spellbook.** A built wizard note written before C3 has no
  `wizard-spellcasting/spellbook`; the sheet now reports it as missing. Add the six (plus two per
  further level) spells with **Choose again** on the wizard's levels.

- **More 2014 books** (catalogues, phase K4): the Spellbook gains 30 spells (Guildmasters' Guide to
  Ravnica 2, Acquisitions Incorporated 7, Explorer's Guide to Wildemount 16, Fizban's Treasury of
  Dragons 7, counting Chaos Bolt and Shape Water as moved from Xanathar's; the Elemental Evil, Sword
  Coast and Volo's spells are reprints under Xanathar's, Tasha's and Wildemount), 599 in all. The
  Monster Manual gains 277 monsters (Volo's 6, Ravnica 78, Acquisitions
  Incorporated 20, Wildemount 29, Fizban's 73, Glory of Giants 71), 706 in all; 117 Volo's monsters
  are reprints under Monsters of the Multiverse, nine of them renamed there (Abjurer to Abjurer
  Wizard, Thorny to Thorny Vegepygmy, …) and merged under the new name. Spells list their older books in `reprints`, like
  monsters. Vehicles are not included.

- **Monster Manual (2025)** (catalogues, phase K5): the Monster Manual gains the 503 monsters of the
  2025 book (key `mm25`, 2024 rules, "Monster Manual (2025)" / "Monsterhandbuch (2025)"), 1,209 in
  all. Every 2025 monster is an `mm25` entry, since the plugin ships only the SRD 5.1's monsters, and
  nothing is merged across rule sets. Initiative is now a fact of a Monster Manual (2025) monster: it
  joins a fight with its printed initiative (the Battle tab used the Dexterity modifier before; the
  2024 monsters of Adventures in Faerûn still use it). **Make note** and **Insert** write it into
  the stat block as `initiative:`, and a stat block's `initiative:` counts in a fight over the
  Dexterity modifier; the card and the short block do not show it yet. The encounter builder marks
  a 2024 monster with the Monster Manual's "2024" pill on its tile and its picked row and lists the
  Rule set setting's version of a name first, so the 2014 and the 2025 Owlbear can be told apart.
  The SRD 5.1 Octopus and Giant Octopus are "Oktopus" and "Riesenoktopus" in German, as in the SRD
  5.2.1, so "Krake" means the Kraken. German names of 2024 books are the official SRD 5.2.1 names
  where the monster is in it (a names-only list, `scripts/catalogue/data/srd52-monster-names.json`,
  attributed in the README), else the SRD 5.1's. The library note is "Monster Manual (2025) -
  Monsters.md". The extractor reads the 2024 OCR; number checks and a check script that accepts a
  block with only a reaction (the Shrieker Fungus) back the build.

- **Character sheet** (character builder, phase C1): a character note with `levels` is a built
  character — its choices level by level, computed from the SRD 5.2.1 rules (12 classes and their
  subclasses, 9 species, 4 backgrounds, 17 feats, armour and weapons) by the new shared package
  `packages/rules`. The plugin writes the computed keys (`ac`, `hp`, `saves`, `skills` …) back into
  the note whenever a choice changes, so the party, battle and dice modules read it unchanged.
  **Open character sheet** shows layout A: hit points and key numbers as tiles, the abilities with
  saves and senses, tabs for actions, spells (DC, attack, slots and pact slots), features with
  their SRD text, inventory, skills, notes and levels; every check, save, attack and damage rolls.
  The example vault gains Wren Ashdown, a built bard.

- **New character** (character builder, phase C2): the command **New character** opens a dialog:
  name, player, species, background and class from the SRD 5.2.1, the ability scores by standard
  array, point buy (27 points), rolled (4d6, drop the lowest) or typed (3-18), then every open
  choice of the first level (skills, tools, languages, background ability points, species options,
  invocations, cantrips and spells from the SRD spell list of the class) with all allowed options
  listed. A preview on the right shows the sheet's head, tiles and abilities as you choose; **Create**
  writes the note into the new setting **Folder for built characters** (default `Party`, in the campaign) and
  opens it. Starting equipment is shown as text; armour, a shield and weapons are picked from the SRD
  tables. The Spells tab of the sheet lists the chosen spells by level, and tools and languages
  show by name, in German too. Only the 2024 rules in the dialog.
- **Choices that grow with the level** (rules): Eldritch Invocations, Metamagic, Weapon Mastery
  and spells are stored per level as the increment and checked cumulatively; cantrips and spells
  are per-level choices on every spellcasting feature; background ability points are limited to 2
  per ability; the rules data gains tools, languages and the origin languages. The example vault
  gains Sable Thorn, a built warlock 5 with invocations as increments.

- **German rules texts on the character sheet** (character builder, phase C1b): with German
  Obsidian, class, subclass, species, background, feat, armour, weapon and skill names and all
  feature texts, choice labels and tables come from the official German SRD 5.2.1 (1,223 strings),
  aligned by id and checked against the English (dice and units, plus known pairs and PDF artefacts). English stays the
  fallback for anything without a German text. Damage types on the Actions tab are German too.

- **Spell catalogue** (catalogues, phase K1): the Spellbook lists the spells beyond the SRD of the
  Player's Handbook 2014, Xanathar's, Tasha's and the Player's Handbook 2024 — 550 entries with
  their facts, English and German names and a summary in our own words (EN/DE), no book text. New
  filters for the rule set (2014 / 2024) and the book, a "2024" pill on 2024 rows, the book on the
  card. **Library notes** (`type: library`, `source: <book>`) in the vault bring the full text of
  books the GM owns. **Rule set** setting: which version a spell name in a stat block opens.
- **Heroes of Faerûn spells** (catalogues, phase K3): its 19 spells join the Spellbook (569 catalogue
  spells in all), with their Circle spell options in the library text.

- **Monster catalogue** (catalogues, phase K2): the Monster Manual lists the monsters beyond the
  SRD of the Monster Manual 2014, the DMG 2014, Tasha's, Monsters of the Multiverse and Adventures
  in Faerûn — 429 entries with their facts, English and German names and a summary in our own
  words (EN/DE), no book text. A catalogue card shows a short stat block made from the facts; a
  **library note** with the book's `dnd5e-statblock` blocks brings the full one. Rule set and book
  filters, the "2024" pill, and catalogue monsters in the encounter builder and Add to combat.

### Fixed

- **Listeners that always clean up:** the index wait and the popover remove their listeners on
  unload and in the document they were added to; an unreadable note logs one console error per
  scan instead of one warning per note.
- **Short Rest:** a rolled Hit Point Die can be taken back with the x on its line; the pool count
  rises again and only the dice left heal and are spent.

- **Faction value popover:** a second edit of a reason, or Reset after an edit, from the same open
  popover was refused as "changed" until the world was drawn again; the popover now follows its own
  writes. A change someone else makes to the note in between is still refused.
- **Faction value popover:** Enter then leaving the reason field in the same moment wrote the reason
  twice and the second write raised a "changed" notice; the same text is now written once.

### Known limitations

- The character sheet cannot create or level up a character yet (a dialog follows in C2), nor
  spend hit points, slots or resources (C4).
- Rests that give back only part of a resource (Rage, Channel Divinity, Wild Shape on a short
  rest), either-or prerequisites, Magic Initiate's and Skilled's choices and versatile damage are
  text on the sheet, not computed.
- Library texts are English only; a German card shows the English text from the library.
- Summoned blocks without a challenge rating stay out of the encounter builder.
- Heroes of Faerûn's subclasses, feats and backgrounds come with the character builder.

### Changed

- **A new look, style C** (visual refactoring, phase V1): closer to D&D Beyond's character sheet.
  Stat blocks show AC, hit points and speed as tiles (armour, hit dice and other speeds under the
  value), the six abilities as a column beside the entries with the modifier large (a grid of three
  in narrow places), section heads in capitals, and each attack or save as a row above its text:
  the attack bonus and every damage part as dice buttons, the saving throw DC as a pill. The text
  under the row is unchanged and keeps its own dice buttons. Editing and rolling work as before.
  The other views follow in phases V2–V6.
- **Battle tab and encounter builder in style C** (phase V2): the combatant's hit points, temporary
  hit points, AC and initiative as tiles; the side, conditions and states as pills; section heads
  in capitals; Damage and failed death saves tinted red, Heal and successes green. The tab folds to
  one column below 560 px of its own width (a container query; before, the window's 700 px). The
  encounter builder's card shows budget, spent and what is left (or over) as tiles and the
  difficulty as a pill. Tile labels are short (HP, Temp, AC, Init; TP, Temp., RK, Init.).
- **Faction views in style C** (phase V3): a faction card shows its power (with the pips, still
  clickable), its allies and its enemies (public relations above and below 0) as tiles; Relations,
  Secret relations and Other fields as section heads; relation rows on their own background. The
  tension panel shows the mode as a pill, each rule under a section head and each finding as a
  row; the warnings dialog its numbers as tiles, its groups under section heads and the subjects
  as pills. The graph, the faction view, the matrix and the value popover are unchanged.
- **Spellbook and Monster Manual in style C** (phase V4): filters as pills (tinted with the accent
  or the school when on), levels and challenge ratings as sticky section heads, the selected row
  tinted with the accent; the spell card shows casting time, range, components and duration as
  tiles, its damage, save and other badges and its classes as pills, and "At higher levels" and
  "Classes" as section heads. Both tabs fold to one column below 560 px of their own width
  (before: 640).
- **Dice tab and Deck of Many Things in style C** (phase V5): section heads (Party, Tables, Rolls;
  The deck, Draws), quick dice and table buttons as pills, each roll's total as a tile and its
  verdict as a green or red pill, rolls and draws as zebra rows; the deck shows its cards, the
  cards gone for good and the draws as tiles, and this drawing's cards as pills. The dice stage
  and the playing card are unchanged.
- **Builders and dialogs in style C** (phase V6): in the New NPC dialog and the spell, monster
  and deck builders the form's headings and the preview's heads are section heads, level,
  component, class, damage and party chips are pills (tinted with the accent when on), the
  preview's tags are pills, and the spell preview shows casting time, range, components and
  duration as tiles, as the spell card does.

## [0.1.0] - 2026-10-26

The first release: all seven modules, accepted in Obsidian.

### Added

- **Clearing logs**: the Battle tab's ⋮ menu resets the fight (its `## Combat` table leaves the
  encounter note) and removes the battle lines from tonight's session; the Dice tab's ⋮ menu clears
  its list and removes the dice lines from tonight's session. Both removals ask first and leave the
  relation changes, the GM's own lines and `[!gm]` callouts alone; also as commands.

- **Critical hits and ability checks** (dice, phase R4): Shift-click on a damage button (or Critical
  hit in its menu) rolls the damage of a critical hit, dice doubled and numbers once; the modifier
  beside each ability score in a stat block rolls the ability check.

- **Rolls from stat blocks and characters** (dice, phase R3): attack bonuses, damage expressions,
  saves and skills are buttons in every stat block (notes, Monster Manual, Battle tab); Shift for
  advantage, Alt for disadvantage, a right-click or long press for the choice. Characters' `saves:`
  and `skills:` in frontmatter (or their stat block) as buttons in the Dice tab's new Party section
  and on the Battle tab's character cards. Log lines name who rolled what (`Orrin Quill rolls
Persuasion: d20+7 → 12 (5, +7)`).

- **Rollable tables** (dice, phase R2): a heading ending in a die in brackets (`## Weather (1d8)`)
  makes the first list or table under it rollable — lists by order, tables by the numbers or
  ranges in their first column; a total on no row is kept as "no row". The Dice tab lists the
  campaign's `type: table` notes with a button per table; `dice: [[Note#Heading]]` (or
  `[[Note]]` for its first table) is a button in notes. The row shows on the stage and beside the
  button with working links and goes to the session log (`Rolled Night on Lantern Quay (d20): 11
→ [[Sable]] on a rooftop, …`).

- **Dice** (module 7, phase R1): **Open dice** (command, or the dice in the ribbon) opens a Dice
  tab — a formula (`2d6+3`, `4d6kh3`, `d20+5 adv`, German `2W6+3`), d4–d100 buttons, normal /
  advantage / disadvantage, an optional difficulty class, and the rolls of this Obsidian session
  with Roll again and Log. Every roll plays on **the dice stage**, modelled on Baldur's Gate 3:
  each die in its own shape tumbles, lands and lights up, the numbers fly in as chips, the total
  counts up, and the verdict follows (Success, Failure, a critical one with golden rays for a
  natural 20); a click or Space skips. `dice:` inline code in notes (Dice Roller's syntax) becomes
  a button in Reading view and Live Preview that plays the stage in a small window. Settings
  **Dice log** (rolls offered for tonight's session, written automatically, or off) and **Dice
  animation** (stage / result at once / no stage).

- **German monster texts** (Monster Manual, phase M2): the traits, actions, bonus actions,
  reactions, legendary actions and the legendary paragraph of all 334 SRD monsters in German, with
  W-dice, metres and the spells of Spellcasting entries under their German names (linked to the
  spellbook). Shown on the Monster Manual's and the Battle tab's cards with German Obsidian; the
  monster builder starts from them. Every entry is checked against the English: same dice, attack
  bonuses and DCs, no feet.

- **Experience points are optional** (setting **Experience points**, off by default): off, the
  encounter builder shows no XP — the difficulty tiles describe the danger, the preview fills the
  budget as a percentage and still rates the encounter — and the battle log's end line carries no
  XP. Milestone levelling needs nothing from the plugin.

- **Encounter builder** (battle tracker, phase B3): **New encounter** (command, or + in the Battle
  tab) opens a builder in the New NPC dialog's style — the campaign's party with their levels as
  chips, Low / Moderate / High with the XP budget of the SRD 5.2.1, the Monster Manual's monsters
  (SRD and own) as tiles with counts, and the XP spent against the budget live beside it, with how
  hard the encounter is. It writes a `type: encounter` note into the encounter folder (setting,
  `Encounters`) and shows it in the Battle tab. **Add to encounter** on a Monster Manual card puts
  the monster into an encounter note (the same monster again raises its count).

- **Battle tracker: log and Monster Manual** (phase B2): the fight's moments — it begins, a
  combatant is defeated, goes down or dies, it ends with the defeated enemies' XP — as lines under
  `## Log` of tonight's session (setting **Battle log**: offered in a notice, written
  automatically, or off). **Add to combat** on a Monster Manual card puts the monster into the
  running fight; in the tab, a monster, a note or a written combatant (with HP and AC) joins under
  the order, and **Remove from fight** on the card takes one out. A member of a group already
  fighting shares its initiative and gets the next number; combatants added mid-fight come back
  with their stat block after a restart.

- **Battle tracker** (module 6, phase B1): **Open battle tracker** (command, or the swords in the
  ribbon) opens a tab that runs a fight from a `type: encounter` note. The campaign's party joins
  by itself; combatants come from note links (frontmatter `ac` / `hp` / `initiative`, else their
  stat block), from the Monster Manual (`monster: Owlbear`) and written inline, each with a `count`
  — a group rolls one initiative and is numbered. Characters' initiative is typed in or rolled;
  rounds and turns skip the defeated; damage, healing and temporary hit points; death saves for
  downed characters; the SRD's conditions with durations that count down; concentration with the
  Constitution save's DC as a notice. The fight is kept in the note's `## Combat` table and read
  back from it. English and German.

- **Monster import**: the monster builder reads monsters from a file — Fantasy Statblocks YAML or
  JSON, Markdown notes with stat blocks, 5e-bits and Open5e JSON, 5etools bestiaries (tags turned
  into text). One fills the form; several become tiles, with **Create all** writing them as own
  monsters.

- **Own monsters and the monster builder** (Monster Manual, phase M3): `type: monster` notes with a
  stat block join the Monster Manual, marked "own", their card opening the note. **New monster**
  (command, or + in the Monster Manual) opens a builder in the New NPC dialog's style — start from
  an SRD monster or from nothing, every part of the stat block as a field, the stat block live
  beside it — and writes the note.

- **Monster Manual** (module 5, phase M1): the 334 SRD monsters in their own tab, built like the
  spellbook — search in English or German, challenge rating bands, type, size, movement, legendary
  and spellcaster filters, a list by challenge rating and the stat block as the card with spell
  links; German names and German stat block headers and lines (metres); Insert into note and Make a
  note. Generated from the 5e-bits SRD data by `scripts/monsters-from-srd.mjs`, checked in tests.

- Spell builder: **casting time and duration are dropdowns** of every value the SRD's spells use,
  shown in your language; a spell copied or imported keeps its own value as an extra option.
- **Spell builder**: **New spell** (command, or + in the spellbook) — a dialog in the New NPC
  dialog's style with a live preview: start from an SRD spell (its text in your language), fill it
  by hand, or load a JSON file (own keys, 5e-bits or Open5e format); writes a `type: spell` note in
  the spell folder (new setting) and opens it in the spellbook.

### Changed (code)

- Tension finding and faction discovery are split into one function per rule or step (complexity
  36 and 33 down to 12 or below); behaviour unchanged.
- `main.ts` (678 lines) is split into one registration per module under `src/obsidian/register/`
  (main.ts now 42 lines); a UI test checks that the same commands, views and ribbon icons are
  registered.

### Changed (stylesheet)

- The 3,900-line `styles.css` is split into one file per view under `styles/` and bundled into
  `styles.css` by the build; the rendered views are pixel-identical.

### Fixed (log notice)

- The log notice's button no longer runs out of the notice with a long session name or line: an
  icon, **Log**, and the session's name under it, wrapping; the line above wraps too.

### Fixed (quality round after the dice module)

- **iOS before 16.4**: no regular expression uses a lookbehind any more (the table readers of the
  battle tracker and the dice tables, the German monster words, the spell links); one such literal
  keeps the whole plugin from loading there. A lint rule now refuses them.
- **Battle tracker rules**: healing no longer brings a dead character back; damage to a stable
  character starts its death saves again; damage left over at 0 hit points that reaches the
  character's maximum kills at once (massive damage).
- **Rollable tables**: an indented list under a die heading is read (its deeper lines belong to the
  item above).
- **`dice:` in Live Preview** stays code inside a code block.
- **Encounter builder on a phone**: the three difficulty tiles stand one under the other, so their
  words are no longer cut off.

### Changed

- The **deck builder** is laid out like the New NPC dialog: settings rows, source tiles, numbered
  card rows and a live preview of the deck and the card being edited.

- **Spell links and own spells** (spellbook, phase S3): spell names in a stat block's Spellcasting
  trait are links that open the spellbook on that spell; notes with `type: spell` (level, school,
  casting time, range, components, duration, classes … in English or German; the description and
  "At Higher Levels" as the body) join the spellbook, marked "own", with a button to open the note.

- **Own decks, deck builder and reset** (Deck of Many Things, phase D2): every `type: deck` note of
  the campaign can be drawn from in the Deck tab (picked in a list, remembered); returning decks
  with `leaves` and `ends`, or decks whose drawn cards stay out. **New deck** opens a builder —
  cards typed in, copied from the standard deck, pasted (`Name — effect`, lists, table rows) or
  imported from a JSON file — and writes the deck as a note in the deck folder (new setting). A
  reset button clears the draw history, or the history and every ticked card.

- **Deck of Many Things** (module 4, phase D1): a tab drawing from the SRD deck (22 cards, 13 as a
  setting) by its rules — declared draws, the Fool's redraw, the Jester's and the Idiot's extra
  draws, The Void and Donjon ending the drawing, the Fool and the Jester leaving the deck. Cards
  turn over and show their playing card, both names and the effect in English or German. The state
  and draw history live in a `type: deck` note made on the first draw; edits by hand show in the
  tab. Command **Open Deck of Many Things** and a ribbon icon.

- **German spell texts** (spellbook, phase S2): the descriptions, "At Higher Levels" and materials of
  all 319 spells in German — German dice notation (8W6), distances in metres, weights in kilograms,
  the German rules terms; tested for completeness and for keeping every numbered die of the
  English text.
- **Spellbook** (module 3, phase S1): its own tab (command and ribbon icon) with the 319 SRD 5.1
  spells — search in English and German, level and school chips with counts, filters for class,
  casting time, damage, saving throw, concentration and ritual; a list grouped by level in the
  schools' colours, keyboard navigation, and a spell card accented by its school with the level
  line, casting time, range, components, duration, badges, description and classes, switchable
  between English and German. German names for every spell, German meta with distances in metres;
  descriptions in English until phase S2. Filters are kept.
- **A fancier New NPC dialog** (NPC builder, phase 4b): a live preview card beside the form; race
  and archetype as tiles with a search (archetypes by challenge with AC · HP · CR, a free race when
  no tile fits); the class from tiles of the twelve SRD classes (or free text), written in English;
  **Roll everything** with a lock per field — typing locks a field, picking a race
  locks the race. German race tiles give distances in metres.
- **Races and richer dice** (NPC builder, phase 4a): the nine SRD races and own `type: race` notes
  in New NPC, writing their traits into the stat block and steering name, looks and age; command
  **New race**; dice texts in English and German (Obsidian's language or a setting), each table at
  least fifty entries; new fields occupation, age, build, voice, ideal, bond, flaw, secret, hook.
- **Editing in the stat block** (NPC builder, phase 3): values, ability scores and entries of an
  opened block are edited in place as line edits; entries added and removed (with Undo); command
  **New archetype** writes an archetype note from a base, opened for editing.
- **New NPC** (NPC builder, phase 2): a dialog (command, and a button on faction cards) that writes
  an NPC note from the template into the faction's folder, with dice tables for name and
  personality and a stat block from an archetype — the SRD NPCs or the GM's own `type: archetype`
  notes; table notes replace default tables; command **Add stat block** for an existing note;
  settings for the NPC template, archetype and tables folders and the folder for NPCs of no faction.
- **Stat blocks** (NPC builder, phase 1): ` ```dnd5e-statblock ` blocks render as 5e stat blocks
  (Fantasy Statblocks' keys, ability modifiers, XP, proficiency bonus); command **Convert stat block**
  between the two block names; short stats (AC, HP, CR, speed, ability modifiers) on a character's
  card under the title, the full block folded behind one line in the note; `AC · HP · CR` in the
  faction view's member tooltips; the 21 SRD 5.1 NPC stat blocks as data, with attribution.
- UI smoke tests in happy-dom for every view.
- Faction data model: campaign scope, factions and members, relation parsing with warnings,
  public and true stances with inheritance.
- Command **Show faction warnings** (English and German): counts at the top, one card per note,
  warnings grouped as skipped, adjusted, names and notes, each with its key and — where a value was
  changed — what was written and what it is read as (`+7 → 5`). Ctrl/Cmd-click opens a note in a
  new tab.
- Warnings for two keys naming one target (`duplicate-key`) and for passed-over campaign notes
  (`campaign-ignored`); `power` warnings say whether the value was reset, rounded or clamped.
- Warning for a note whose frontmatter does not parse (`broken-frontmatter`), instead of dropping
  it silently.
- **Faction card** on faction and character notes, in Reading view and Live Preview, replacing
  Obsidian's Properties block there (a setting shows both): kind, place, name, power pips,
  relations as coloured rows with slider, step name and reason, secret relations, other fields —
  all editable in place as line edits that keep comments and formatting; refusals and concurrent
  edits end in a notice; Undo after removing a relation.
- **Faction world** tab: a graph with a bloc layout (d3-force) and a matrix of all factions,
  Public/True toggle (Public on opening), warnings badge; arrows and cells lead into the faction
  card; nodes can be pinned by dragging, positions are kept per campaign.
- **Faction view** inside the faction world: members, rings on those out of line, own and inherited
  arrows, breadcrumb; the frame and the boxes can be dragged, kept per faction, re-layout resets.
- **Tension panel** in the right sidebar with four rules and thresholds in the settings, following
  the Public/True toggle.
- **Value popover** on matrix cells and arrows: slider, reason, Reset to inherited, Open card;
  writes the subject's own note.
- **Session log**: after a relation change, a notice offers to log it under `## Log` of tonight's
  session note (secret changes in `[!gm]`), with a once-a-day offer to start session N+1 from the
  template; relation history in the views' tooltips. Shared package `packages/session`.
- **Step names** in the settings.
- **Fix** buttons in the warnings modal and the command **Edit faction data**.
- Plugin scaffold: manifest, build with esbuild, Vitest, eslint with Obsidian's rules, CI on Linux,
  macOS and Windows.

### Changed

- **Faction world, redesigned** closer to Obsidian's graph and canvas: each faction in a colour of
  Obsidian's palette (shared by its sub-factions and members; red, yellow and green stay with the
  values) with its initials in the disc and its name on a pill; the canvas dot grid moving with pan
  and zoom; hovering a faction lights its arrows and neighbours, dims the rest and shows the values
  on the arrows; Party and Unaffiliated as cards with a header and a count; floating zoom and fit
  buttons and a −5 … +5 colour scale. The matrix sits on a card like an Obsidian table, with colour
  dots and initials on rows and columns, a crosshair on the hovered cell's row and column and
  hatched self cells. The faction view follows the same look: the faction as a card in its colour
  with an initials disc, members as pills with a colour dot, the factions around as cards, hover
  lighting an element's arrows with their values.
- A cleaner look closer to Obsidian across card, faction world, faction view, tension panel and
  warnings modal: no nested boxes or coloured side bars, headings in normal case, values as a soft
  tint of their colour behind normal text, icon buttons that appear on hover (always on phones),
  Obsidian's own slider style, list values styled like the theme's tags, graph nodes without power
  dots (power is their size), and the world view's re-layout and tension buttons in Obsidian's own
  tab header.

- An en dash (`–3`) reads as a minus; `0x3`, `1e0` and the like are no longer numbers; halves
  round away from zero on both sides.
- `Factions.md` is recognised in any case; a `factions.md` with another `type` is not a faction.
- Name clashes that differ only in case, or a faction named like another's folder, are warned about
  (`duplicate-name` now carries the clashing name).
- The warnings summary says "1 faction" / "1 warning" in the singular.

### Fixed

- Leading spaces in a few SRD monster texts (the Druid's quarterstaff) are trimmed when the data is
  generated.

- Three broken dice in the SRD source data (Moonbeam's "1dl0", Reincarnate's "d 100", Symbol's
  "10d 10") are repaired when the spell data is generated.
- A stat block with an empty challenge rating counted as CR 0 (`crValue('')` read `Number('')`).
- A link in another field of the card (`leader: "[[Isolde Ferrant]]"`) showed as plain text; it
  is now a link that opens the note (Ctrl/Cmd: new tab), and links in reasons open the same way.
- The faction world's graph and faction view were drawn off-screen when the tab had no size yet at
  its first render (usual in Obsidian): the fit to the content now waits until the view is laid out.
- The graph showed only arrows, no factions or frames: a node's two classes were passed as one
  token, which Obsidian's `classList` rejects, so drawing stopped at the first node. SVG classes are
  now always separate tokens.
- In the faction view a short faction's name ran into its power ("The Drowned Choir" over "Power
  5"): the frame, member chips and boxes now grow with their labels.
- In the faction view members with an arrow between them stood edge to edge, so only an arrowhead
  showed: they are now placed side by side with a wider gap, and an arrow with a reverse one runs
  beside it instead of on top.

### Changed (after the first check in Obsidian)

- A new session note takes over the last session's loot, each row or item marked with the session
  it came from (an earlier origin is kept); command **Start next session** creates it on demand.
- The log notice shows the change and a full-width, accent-coloured **Log → Session …** button, and
  stays ten seconds instead of six.

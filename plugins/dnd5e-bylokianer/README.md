# dnd5e-byLokianer

A game master's thinking tool for D&D 5e campaigns kept in Obsidian. It is not a rules engine: the
plugin shows and suggests, the GM decides. Everything is plain Markdown and YAML in your notes.

**[Download 0.1.0](https://github.com/lokianer/obsidian-plugins/releases/tag/dnd5e-bylokianer-0.1.0)**
· [Installing](#installing) · [Changelog](CHANGELOG.md) · [Decisions](DECISIONS.md) ·
[Project page](https://lokianer.github.io/obsidian-plugins/)

<p align="center">
  <img src="screenshots/graph.webp" alt="The faction world of the Silverstadt example campaign" width="720">
</p>

## Modules

The first seven are accepted in Obsidian (the last three on 2026-10-26); the character sheet is
new and waits for its check.

| Module                                                                                                                       | In this README                                                 |
| ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| ⚔️ **Factions:** factions as folders, relations −5 … +5, a colour-coded faction world, tensions, session log                 | [Faction card](#the-faction-card), [world](#the-faction-world) |
| 📜 **NPC builder:** 5e stat blocks in notes, New NPC with races, classes, archetypes and dice tables                         | [NPCs and stat blocks](#npcs-and-stat-blocks)                  |
| ✨ **Spellbook:** the SRD's 319 and 339 spells and 569 from the books, EN/DE, own spells, a builder                          | [The spellbook](#the-spellbook)                                |
| 🃏 **Deck of Many Things:** the SRD deck drawn by its rules, your own decks, a deck builder                                  | [The Deck of Many Things](#the-deck-of-many-things)            |
| 🐉 **Monster Manual:** the SRD's 334 monsters and 1,209 from the books, German traits and actions, your own monsters, import | [The Monster Manual](#the-monster-manual)                      |
| 🛡️ **Battle tracker:** the fight kept in the encounter note, logged to the session, an encounter builder                     | [The battle tracker](#the-battle-tracker)                      |
| 🎲 **Dice:** a stage modelled on Baldur's Gate 3, `dice:` in notes, rollable tables, stat block rolls                        | [Dice](#dice)                                                  |
| 🧝 **Character sheet:** characters built from the SRD 5.2.1 rules, every number computed, every roll a button                | [The character sheet](#the-character-sheet)                    |

## Screenshots

<p align="center">
  <img src="screenshots/card.webp" alt="Faction card with relations as coloured rows" width="360">
  <img src="screenshots/faction.webp" alt="Faction view of The Gutter Court in the faction colours" width="360">
</p>
<p align="center">
  <img src="screenshots/npc-dialog.webp" alt="The New NPC dialog with tiles and a live preview" width="360">
  <img src="screenshots/statblock.webp" alt="A stat block in a note" width="360">
</p>
<p align="center">
  <img src="screenshots/spellbook.webp" alt="The spellbook tab" width="360">
  <img src="screenshots/monsters.webp" alt="The Monster Manual tab in German" width="360">
</p>
<p align="center">
  <img src="screenshots/battle.webp" alt="The Battle tab in round 2: the initiative order and the Owlbear's card" width="360">
  <img src="screenshots/dice.webp" alt="The dice stage: Persuasion with advantage against DC 15, a success" width="360">
</p>

More on the [project page](https://lokianer.github.io/obsidian-plugins/); the screenshots live in
[`screenshots/`](screenshots/) and the page takes them from there.

## The faction card

Faction and character notes of the campaign open with a **faction card** where Obsidian's
Properties block would be, in Reading view and Live Preview: kind and place, name and power, every
relation as a coloured row with its value, step name and reason, the secret relations (closed until
you open them) and the note's other fields. Everything in it is editable in place — drag a slider,
click a name, a reason, a power pip. Source mode still shows the raw YAML.

Each change rewrites only the characters it changes in the frontmatter: comments, order and quoting
of everything else stay as they are. If the note was edited elsewhere in the meantime, or a line is
written in a way the card cannot edit safely (flow style `{ … }`, anchors, tabs), nothing is written
and a notice says why — **Edit in source** jumps to the line. Lists such as `tags` are shown but
edited in source.

Settings: **Show Obsidian's properties on faction notes** brings the Properties block back beside
the card; **Step names** renames the eleven steps from −5 to +5 (empty keeps the default);
**Tension thresholds** set when the tension panel reports something; **Session template** is the
note a new session note is made from.

## The faction world

**Open faction world** (command or ribbon icon) opens a tab with all factions of the campaign —
zoom and fit buttons float on the right, the −5 … +5 colour scale at the bottom:

- **Graph** — factions as circles sized by power, each in a colour of Obsidian's palette (shared by
  its sub-factions and members) with its initials, the name on a pill; sub-factions tied to their
  parent, the Party and the unaffiliated characters as cards, unknown targets as dashed ghosts, all
  on Obsidian's canvas dots. Hover a faction and its arrows and neighbours light up with the
  values on the arrows while the rest fades. Arrows are coloured from
  red (−5) to green (+5); two arrows bow apart when both sides have a value. Friends cluster, enemies
  drift apart. Drag a faction to pin it, drag the background to pan, scroll or pinch to zoom.
- **Matrix** — who (rows) towards whom (columns), each cell with its number and step name; values a
  sub-faction or member only inherits are dashed. Rows and columns carry the faction colours;
  hovering a cell marks its row and column.
- **Public / True** — Public every time the view opens; True adds the secret stances and marks
  where they differ from the public face.

Click an arrow or a cell to change that value in a small popover: the slider, the reason, where an
inherited value comes from, **Reset to inherited** and **Open card**. It always writes the subject's
own note — moving an inherited value gives the subject its own. Ctrl/Cmd-click a faction to open its
note.

**History.** After every change of a relation value (popover or card) a notice offers **Log**,
with tonight's session (Session 14) named under it; a click adds a line such as `- 20:31 Order of the Lantern → The Gutter Court: −2 → −3`
under `## Log` of tonight's session note (the one with the highest `session:` number; secret changes
go into a `[!gm]` callout). If that note is from an earlier day, the plugin asks once a day whether to
start the next session from your session template; **Start next session** does the same on demand.
The new note takes over the last session's `## Loot` — table rows and list items, each marked with
where it came from (`(from [[Session 14 – Bell Square]])`, an earlier origin is kept) — so only the
newest session needs watching. The views' tooltips show each relation's last changes, read back from
those lines.

**Faction view.** Click a faction (or the Party / Unaffiliated frame) to open it: the faction as a
card in its colour with its members as pills, the factions it relates to as cards around it, own
values as solid arrows — in the graph's look, hover included. Members
whose own values differ from their faction's line have a yellow ring. Click a member to see all its
stances, inherited ones dashed; click a sub-faction to go one level deeper; the breadcrumb leads
back. Drag the frame (it carries its members) or a box to move it; the view keeps it per faction,
and the re-layout button in the tab's header puts everything back.

**Tensions.** The lightning button in the tab's header (or **Show faction tensions**) opens a sidebar listing one-sided
pairs, members out of line, public faces hiding a different truth (True mode only) and allies split
over a third faction. It follows the world's Public / True toggle; thresholds are in the settings.

## NPCs and stat blocks

**Stat blocks.** A ` ```dnd5e-statblock ` block holds a 5e stat block in YAML — the keys Fantasy
Statblocks uses (`name`, `size`, `type`, `ac`, `ac_class`, `hp`, `hit_dice`, `speed`, `stats`,
`saves`, `skillsaves`, `senses`, `languages`, `cr`, `traits`, `actions`, `reactions`, …) — and
renders as a stat block with ability modifiers, XP and proficiency bonus worked out — folded behind
one line (`Stat block · name · AC 18 · HP 52 · CR 3`) where it stands in the note, opened with a
click. The numbers you need at the table sit higher up: a character's faction card shows AC, HP,
CR and speed and the six ability modifiers right under the title, from the note's first stat block
(either name). Its own block name keeps it apart from Fantasy Statblocks; **Convert stat block**
switches a note's blocks between the two names. The 21 NPC stat blocks of the SRD 5.1 come with the plugin for the NPC builder.

**New NPC.** The command **New NPC** — or the **New NPC** button on a faction's card — opens a
dialog: name, faction, race, archetype, class, alignment and the lines that describe the NPC, each
rolled one with a die. **Create** writes the note from your NPC template (setting,
default `Templates/NPC.md`) into the faction's folder — the Party's folder for the Party, the
campaign's `NPCs` folder for the unaffiliated — with the archetype's stat block named after the NPC.
Archetypes are the 21 SRD NPCs and your own: notes with `type: archetype` and a stat block in
`Templates/Archetypes/`. A note such as `Templates/Tables/NPC quirks.md` (one entry per list item)
replaces that dice table. **Add stat block** gives the open note a stat block from an archetype,
under a new `## Stats` heading; it leaves a note that has one alone.

**The dialog.** The form sits beside a **preview card** of the NPC — name, race, occupation and
age, faction, class and alignment as tags, the race's traits, the archetype's AC, HP, CR, speed and
modifiers, and every filled line (the secret marked) — which updates as you type and roll. Race and
archetype — and the class, from the twelve SRD classes with hit die and main abilities, written in
English — are picked from **tiles** with a search: the races with their size, speed and darkvision,
the archetypes by challenge with AC · HP · CR, **No archetype** keeping the template's block; a race
typed that has no tile can still be used as free text. **Roll everything** rolls the race and then
every field that is not **locked**: each rolled field has a lock beside its die, typing into a
field locks it, picking a race tile locks the race. Faction, archetype and alignment are never
rolled.

**Races and dice texts.** The race tiles offer the nine SRD races (Dwarf, Elf, Halfling, Human,
Dragonborn, Gnome, Half-Elf, Half-Orc, Tiefling) and your own `type: race` notes in
`Templates/Races/` — **New race** writes one from a base race. A picked race writes its traits into
the stat block (size, speed, darkvision, languages, resistances, racial traits; never ability scores)
and makes the name, looks and age dice roll to fit. The dice texts — appearance, build, manner,
voice, occupation, wants, ideal, bond, flaw, quirk, secret, hook, each at least fifty entries — come
in English or German, following Obsidian's language unless the setting pins one. Keys and headings
in the note stay English.

**Editing a stat block.** Opened, a stat block is editable where it stands: click the name, AC, HP,
speed, senses, languages, CR or an ability score, type, Enter writes (Esc cancels). Traits, actions,
bonus actions and reactions have a pencil (name and text) and × (with Undo) on hover, and **+ Add**
under each section. Every change is one line edit inside the block; when the note says something
else than you saw, nothing is written. **New archetype** asks for a name and an archetype to start
from (or none) and writes the archetype note, opened for editing.

## The spellbook

**Open spellbook** (command, or the book icon in the left ribbon) opens a tab with the 319 spells
of the SRD 5.1 and the 339 of the SRD 5.2.1 (official German texts, set from its 2025 PDF; the 2024 ones carry the "2024" pill, and a spell in both, Fireball, shows twice). The book filter offers "SRD 5.1" and "SRD 5.2.1". Search by English or German name (case and accents do not matter), narrow by level
and school chips — each level chip says how many spells it would show — and by class, casting
time, damage type, saving throw, concentration and ritual. The list is grouped by level, each
spell in its school's colour with its casting time and range and C (concentration) or R (ritual)
marks; ↑ ↓ move through it, Enter opens the card. The card shows the spell's name in both
languages, its level line ("3rd-level evocation" / "Hervorrufung des 3. Grades"), casting time,
range, components and duration, the material, damage and save badges, the description with "At
Higher Levels" and the classes; EN / DE switches its language. Names and meta follow the dice-text
language setting; German distances are in metres (5 ft. = 1.5 m). Every description, "At Higher
Levels" and material is there in German too, with German dice (8W6) and the German rules terms. On
a narrow tab the card replaces the list,
with a back button. The filters and the picked spell are kept.

In an open stat block, the spell names of a **Spellcasting** trait are links (English or German
names): a click opens the spellbook on that spell.

**The catalogue** adds the spells beyond the SRD of the Player's Handbook (2014), Xanathar's Guide
to Everything, Tasha's Cauldron of Everything (2014 rules), the Player's Handbook (2024) and
Forgotten Realms: Heroes of Faerûn (2024), and the 2014 books Elemental Evil Player's Companion,
Sword Coast Adventurer's Guide, Guildmasters' Guide to Ravnica, Acquisitions Incorporated, Explorer's
Guide to Wildemount and Fizban's Treasury of Dragons (a reprint keeps one entry under the newest
book): 599
entries with their facts (level, school, casting time, range, components, duration, classes,
damage, save), an English and a German name, and a short summary in the plugin's own words in both
languages. The book's own text is not in the plugin. A 2014 and a 2024 version of the same spell
are two entries; 2024 rows carry a "2024" pill. Two more filters narrow the list: the rule set
(2014 / 2024) and the book. **Rule set** (setting: both, 2024 or 2014) decides which version a
spell name in a stat block opens: own spells first, then the SRD of the preferred rule set (SRD
5.2.1 for 2024 and both, SRD 5.1 for 2014), then that rule set's books, then the other SRD and
its books.

The 17 spells the 2024 rules renamed keep their book names as search and link names ("Bigby's Hand" finds Arcane Hand). Characters, the character dialogs and the sheet use the SRD 5.2.1 spells: Hex is "Verwünschung" in German.

**Library notes** bring the full text for a book you own. A note with `type: library` and the
book's key as `source:` (`phb14`, `xge`, `tce`, `phb24`, `frhof`), anywhere in the vault, holds one `##`
section per spell, named as the spell's English name; a paragraph starting `**At Higher Levels.**`
(or the 2024 wording) becomes the card's "At Higher Levels". A catalogue card shows that text in
place of the summary — in English, also on a German card — and says which note to add when there is
none. The plugin never writes or ships these notes; they stay in your vault.

```markdown
---
type: library
source: xge
---

## Ember Thread

The spell's text from your book.

**At Higher Levels.** What a higher slot adds.
```

**Own spells** — spells beyond the SRD and the catalogue — are notes anywhere in the vault:

```markdown
---
type: spell
level: 2 # 0 or "cantrip" for a cantrip
school: abjuration # English or German
casting_time: 1 action
range: 30 feet
components: V, S, M
material: a lantern's wick
duration: Up to 1 hour
concentration: true
ritual: false
classes: [Cleric, Wizard]
damage: radiant # optional; also save: wisdom, attack: ranged
---

The description, in Markdown.

## At Higher Levels

What a higher slot adds.
```

They join the list marked "own", filter and search like the SRD's, link from stat blocks, and their
card has a button to open the note. A note without a valid `level` or `school` stays out.

**New spell** (command, or + in the spellbook) opens the spell builder, laid out like the New NPC
dialog with a live preview of the card in its school's colour: start from one of the SRD spells (5.1 or 5.2.1)
(search the tiles; its text comes in your language, to change), fill every field by hand — level
and school as chips and tiles, components, classes and damage as chips — or load a JSON file (the
keys above, or a spell in the 5e-bits or Open5e SRD format). It writes the note in the campaign's
spell folder (setting, `Spells` by default) and opens it in the spellbook.

## The Deck of Many Things

**Open Deck of Many Things** (command, or the layers icon in the left ribbon) puts the SRD's deck on
the table: 22 cards, or 13 with the setting (most decks found have only 13). Name who draws — the
party's characters are suggested — declare the number of cards and turn them one by one. The rules
run themselves: the Fool and the Jester leave the deck once drawn, every other card returns; the
Fool's redraw counts as the same declared draw; the Jester offers 10,000 XP or two more draws, the
Idiot one more; The Void and Donjon end the drawing. Each card shows the playing card it stands for
(K♦ for the Sun), its name in both languages, a badge when it leaves the deck or ends the drawing,
and its effect in the plugin's language. Beside it the whole deck — a tap shows a card's effect
between drawings, cards out of the deck are struck through — and the history of draws.

The deck lives in a note, `Deck of Many Things.md` in the campaign folder, made on the first draw:

```markdown
---
type: deck
deck: standard-22
---

- [ ] Vizier
- [ ] Sun
- [x] Fool

## Draws

- 2026-10-25 · [[Mira]] · Fool
```

A ticked card is out of the deck; tick or untick one by hand and the tab follows. Each draw adds a
line under `## Draws`, the drawer linked. The reset button (↺) asks whether to clear only the
history or also put every card back. Skull's avatar of death has no stat block here (the SRD data
at hand has none).

### Own decks and the deck builder

Every `type: deck` note in the campaign shows in the tab's deck list. Its first task list is the
deck, one card per item, `Name — effect`, with indented lines continuing the effect:

```markdown
---
type: deck
returns: true # drawn cards go back in; without it each card drawn stays out
leaves: ['The Cracked Bell'] # in a returning deck: these leave once drawn
ends: ['Midnight'] # these end the drawing
---

- [ ] The Lantern — Someone you trust keeps a light burning for you.
- [ ] Midnight — No more fortunes tonight.
```

**New deck** (command, or + in the tab) opens the deck builder, laid out like the New NPC dialog with
a live preview of the deck and the card being edited: a name, whether drawn cards return, and the
cards as rows — name, effect, "leaves the deck", "ends the drawing" — typed in one by one or
filled from **the standard deck** (all 22 cards in your language, to edit), **pasted text** (one card
per line: `Name — effect`, `Name: effect`, `**Name.** effect`, list items or Markdown table rows) or
a **JSON file**:

```json
{
  "name": "Omens of the Road",
  "returns": false,
  "cards": [{ "name": "Crow", "effect": "An ill omen.", "ends": false }]
}
```

(an array of cards, or just of names, works too; `text` or `description` count as the effect). The
deck is written as a note in the campaign's deck folder (setting, `Decks` by default) and opens in
the tab; edit it there afterwards.

## The Monster Manual

**Open Monster Manual** (command, or the skull in the left ribbon) opens a tab with the 334
monsters of the SRD 5.1, laid out like the spellbook. Search by English or German name; narrow by
challenge rating in five bands (0–½, 1–4, 5–10, 11–16, 17+, each chip with its count), type (in its
colour), size, movement (flies, swims, burrows, climbs), Legendary and Spellcaster. The list is
grouped by challenge rating with type, size, AC and HP and marks for legendary (L), flying (✈) and
spellcasting (✦). The card is the full stat block in the plugin's own view — the same as in a
note — with the spell names of a Spellcasting trait linked to the spellbook. With German Obsidian
(or the dice-text setting) names, sizes and types ("Großer Drache"), alignments, armour, speeds and
senses in metres, languages, damage types, conditions, saves and skills are German, and so are the
traits, actions, reactions and legendary actions, with W-dice, metres and the spells under their
German names. EN / DE switches the card.

**Insert into note** puts the stat block as a `dnd5e-statblock` block below the cursor of the last
note you were in; **Make a note** writes a `type: monster` note with the block in the campaign's
monster folder (setting, `Monsters` by default).

**Own monsters** are notes with `type: monster` and a `dnd5e-statblock` block anywhere in the
vault: they join the list marked "own", filter and search like the SRD's, and their card opens the
note. **New monster** (command, or + in the Monster Manual) opens the monster builder, laid out like
the New NPC dialog with the stat block as a live preview: start from one of the 334 SRD monsters
(search the tiles) or from nothing; size, type, alignment and challenge rating are dropdowns in your
language, the six abilities numbers, saves and skills one line each (`DEX +6, CON +13`), traits,
actions, reactions and legendary actions rows — the paragraph above legendary actions fills itself
in. It writes the note in the monster folder and shows it in the Monster Manual.

**Import from a file** in the builder reads monsters you already have: Fantasy Statblocks' keys (a
YAML or JSON file, or a Markdown note with `statblock` / `dnd5e-statblock` blocks), the 5e-bits and
Open5e JSON shapes, and 5etools bestiary files (their `{@…}` tags become plain text). One monster
fills the form; several show as tiles — pick one to edit, or **Create all** to write them all as
own monsters. The plugin itself ships only the SRD's monsters: creatures outside the SRD (named
demon lords, beholders and other monsters Wizards of the Coast keeps out of it) are not free to
include, so bring them from your own books this way.

**The catalogue** adds the monsters beyond the SRD of the Monster Manual (2014), the Dungeon
Master's Guide (2014), Tasha's Cauldron of Everything, Monsters of the Multiverse (2014 rules) and
Adventures in Faerûn (2024), and the 2014 books Volo's Guide to Monsters, Guildmasters' Guide to
Ravnica, Acquisitions Incorporated, Explorer's Guide to Wildemount, Fizban's Treasury of Dragons and
Bigby Presents: Glory of Giants (vehicles are left out; a reprint keeps one entry under the newest
book), and the Monster Manual (2025), 2024 rules, whose 503 monsters are all catalogue entries (the
plugin ships only the SRD 5.1's monsters): 1,209 entries with their facts (size, type, AC, hit points, speeds,
the six abilities, challenge rating, legendary, spellcaster, and for the Monster Manual (2025) the
printed initiative), an English and a German name, and a
short summary in the plugin's own words in both languages. A catalogue card shows the stat block
the facts allow — header, abilities and challenge — with the summary; the traits and actions come
from a library note. Like the Spellbook, two more filters narrow the list (rule set and book),
2024 rows carry a "2024" pill, and the encounter builder and Add to combat find catalogue monsters
too; nothing is merged across rule sets. A plain name in an encounter note finds the own monster
first, then the SRD's, then the catalogue's: an SRD name such as `Owlbear` keeps the SRD 5.1 block
on every setting, and the Rule set setting decides only between two catalogue versions of a name
(a 2014 book's and a 2024 book's). The encounter builder lists both versions of a name, the
setting's rule set first and the 2024 one with the "2024" pill, and writes the picked one's key
when a name is in both, such as `mm25/owlbear` or `fraif/drow-priestess-of-lolth`. A Monster
Manual (2025) monster joins a fight with its printed initiative; every other monster (the SRD's,
the 2014 books', Adventures in Faerûn's) with its Dexterity modifier. **Make note** and **Insert**
write the printed initiative into the stat block as `initiative:`, and a stat block's
`initiative:` counts in a fight over the Dexterity modifier; the card and the short block do not
show initiative yet. German
names of 2024 books are the official SRD 5.2.1 ones where the monster is in it, else the SRD 5.1's. Summoned spirits and companions (Tasha's) and a few DMG blocks
print no challenge rating: they show "CR —", can join a fight, and stay out of the encounter
builder's budget.

**Library notes** for monsters work like the Spellbook's: a `type: library` note with the book's
key as `source:` (`mm14`, `dmg14`, `vgm`, `ggr`, `ai`, `egw`, `tce`, `ftd`, `mpmm`, `bgg`, `mm25`,
`fraif`) holds one `##` section per monster,
named as its English name, with the stat block as a `dnd5e-statblock` (or `statblock`) block. The
card then shows that full block in place of the short one.

````markdown
---
type: library
source: mpmm
---

## Gloom Lantern

```dnd5e-statblock
name: Gloom Lantern
…
```
````

## The battle tracker

**Open battle tracker** (command, or the swords in the left ribbon) opens a tab that runs a fight
from an encounter note — any note with `type: encounter` in the campaign:

```yaml
type: encounter
party: true # the campaign's party joins (the default); false keeps it out
combatants:
  - '[[Sable]]' # a note: ac / hp / initiative from its frontmatter, else its stat block
  - monster: Owlbear # from the Monster Manual (SRD or own), English or German name
    count: 2
  - name: Court thug # written right here
    count: 4
    ac: 11
    hp: 32
    initiative: 0
    side: enemy # party, ally or enemy
```

**Start** sets up the order: monsters and NPCs roll d20 + their initiative bonus (a group with a
`count` rolls once and is numbered "Court thug 1 … 4"), player characters' numbers are typed in or
rolled with the dice button; ties go to the higher Dexterity, the arrows nudge a row. **Begin round
1**, then **Next turn** and the arrow back; defeated monsters are skipped. Pick a row to see its
card: hit points, temporary hit points, AC and initiative, one number with **Damage**, **Heal** and
**Temp HP** (temporary hit points absorb damage first and don't stack), death saves when a character
is down, the SRD's conditions as chips with an optional duration in rounds that counts down at the
end of the combatant's turn, concentration — damage to a concentrating combatant shows the
Constitution save's DC (10 or half the damage) — and the stat block. **End combat** closes the
fight.

The line-up can change while the fight runs: under the order, type a monster (English or German
name), a note or any name with hit points and AC and press **Add**; **Add to combat** on a Monster
Manual card does the same for that monster. A newcomer rolls its initiative and goes where it puts
it — a member of a group already fighting shares the group's number and takes the next member
number ("Owlbear 3"). **Remove from fight** on a card takes a combatant out, passing on its turn.

The fight's moments go to tonight's session note, under `## Log`, like the factions' changes:

```markdown
- 21:40 Combat begins: [[Ambush under the second arch]]
- 21:52 Round 3: Owlbear 1 defeated
- 21:55 Round 4: Dagny is down
- 21:58 Combat ends after 5 rounds — 1,400 XP
```

**New encounter** (command, or + in the Battle tab) builds an encounter note, laid out like the New
NPC dialog: a name and an optional place, the campaign's party as chips with their levels (from each
character's `level`; without a party folder, a number of characters and a level), the difficulty —
Low, Moderate or High, each with its XP budget from the SRD 5.2.1's table (each character's budget
by level, summed) — and the Monster Manual's monsters as tiles: each click adds one, the rows below
count them. Beside it the XP spent fills the budget, with what is left or over and how hard the
encounter is. **Create encounter** writes the note into the encounter folder (setting, `Encounters`)
and opens it in the Battle tab. **Add to encounter** on a Monster Manual card adds the monster to an
encounter note you pick.

Experience points are optional: with the setting **Experience points** off (the default, for
milestone levelling) the builder shows no XP — the tiles say how dangerous each difficulty is and
the preview how much of the budget is used — and the log's end line carries none. Switched on, the
builder shows the budgets and every monster's XP, and the end line sums the defeated enemies' XP by
challenge rating. The setting **Battle log** offers
each line in a notice with a **Log** button naming tonight's session (the default), writes them automatically, or keeps
them out.

Every change is written to the note's `## Combat` section, a plain table that reads without the
plugin and is read back when the tab opens:

```markdown
## Combat

Round 3 · Turn: Court thug 2

| Init | Combatant    |       HP |  AC | Conditions               |
| ---: | ------------ | -------: | --: | ------------------------ |
|   21 | [[Dagny]]    | 54/71 +5 |  15 | prone (1), concentration |
|   17 | Court thug 2 |    12/32 |  11 |                          |
|    9 | Owlbear 1    |     0/59 |  13 | defeated                 |
```

## Dice

**Open dice** (command, or the dice in the left ribbon) opens the Dice tab. Type a formula and
press **Roll**, or pick a die:

| Written                       | Meaning                             |
| ----------------------------- | ----------------------------------- |
| `d20`, `W20`                  | one twenty-sided die                |
| `2d6+3`, `1d8+2d6-1`          | sums; `*`, `/` and brackets too     |
| `d%`, `d100`                  | percentile (two d10, tens and ones) |
| `4d6kh3`, `2d20kl1`, `4d6dl1` | keep highest / keep lowest / drop   |
| `d20+5 adv`, `d20 dis`        | advantage / disadvantage            |

Normal / Advantage / Disadvantage applies to a single d20; a **DC** gives the verdict. Every roll
plays on **the dice stage**, modelled on Baldur's Gate 3's checks: what is rolled and the DC on
top, the dice — each in its own shape, d4 to d20, more of them in rows that wrap — tumbling,
landing and lighting up, the numbers of the formula flying in, the total counting up, then
**Success** or **Failure** (a natural 20 on a single d20 is a critical success with golden rays, a
natural 1 a critical failure). A click or Space skips to the result. The rolls of this Obsidian
session are listed below with Roll again and Log.

In notes, inline code like `dice: 2d6+3` — the syntax of the Dice Roller plugin, so notes work in
both — becomes a button in Reading view and Live Preview; a click plays the stage in a small
window and shows the total beside the button. Nothing is written into the note. Formulas the
plugin does not read (Dice Roller's exploding dice, rerolls) stay as they are.

**Rollable tables.** A heading that ends in a die in brackets — `## Weather on the estuary (1d8)`
— makes the first list or table under it rollable. A list is numbered by its order; a table's
first column holds numbers or ranges (`1`, `2–4`, `5-6`), the other cells are the row's text. A
total that lands on no row is recorded as it fell ("no row"), never re-rolled. Every `type: table`
note of the campaign shows its tables in the Dice tab as buttons (refresh after editing); in notes,
`dice: [[Street Rumours#Night on Lantern Quay (d20)]]` rolls that table and `dice: [[Street
Rumours]]` the note's first. The row shows on the stage and beside the button with its links
working; the log line is `- 21:05 Rolled Night on Lantern Quay (d20): 11 → [[Sable]] on a rooftop,
pretending not to see you`. Dice Roller's block references (`[[Note^id]]`) are left to it.

**Stat blocks and characters.** In every stat block — in notes, the Monster Manual and the Battle
tab — the attack bonuses (`+7 to hit`), the damage expressions (`10 (1d10 + 5)`) and every save and
skill are buttons. A click rolls on the stage in a small window ("Owlbear: Beak"); Shift-click rolls
with advantage, Alt-click with disadvantage, and a right-click or long press offers all three.
Saving throw DCs stay text: the target rolls those. On a damage button Shift-click (or Critical hit
in its menu) rolls a critical hit — the dice twice, the numbers once (`2d10+5`). The modifier beside
each ability score rolls its check (`20 (+5)` → "Owlbear: Strength check"). A character gives their bonuses in the note's
frontmatter, readable without the plugin:

```yaml
saves: { dex: 6, cha: 7 }
skills: { persuasion: 7, perception: 5 }
```

(or a stat block in the note). The Dice tab's **Party** section shows each character of the party
with these as buttons — they roll with the tab's Advantage and DC — and the Battle tab's card for a
character shows them too. Log lines: `Orrin Quill rolls Persuasion: d20+7 → 12 (5, +7)`, `Owlbear
rolls Beak damage: 1d10+5 → 9 (4, +5)`. Rolls from stat blocks also appear in the Dice tab's list.

Settings: **Dice log** — offer each roll for tonight's session in a notice (the default), write it
automatically, or not at all (`- 20:10 Rolled d20+7 → 19 (12, +7) against DC 15: success`);
**Dice animation** — the stage animated, the stage with the result at once, or no stage.

**Clearing.** The Battle tab's ⋮ menu offers **Reset the fight** — the `## Combat` table leaves the
encounter note and the line-up shows again — and **Remove battle lines from tonight's session**. The
Dice tab's ⋮ menu (beside "Rolls") offers **Clear the list** and **Remove dice lines from tonight's
session**. Removing lines asks first and touches only the lines the battle tracker or the dice wrote
under `## Log`; relation changes, your own lines and `[!gm]` callouts stay. Both removals are
commands too, and the commands **Remove battle lines from a session…** and **Remove dice lines
from a session…** pick any earlier session of the campaign that holds such lines.

## The character sheet

A **built character** is a note with `type: character` whose frontmatter keeps the choices, level
by level; the plugin computes everything else from the SRD 5.2.1 rules and writes the numbers the
other modules read (`class`, `subclass`, `level`, `ac`, `hp`, `initiative`, `passive_perception`,
`race`, `saves`, `skills`) back into the note whenever a choice changes:

```yaml
type: character
rules: '2024'
species: halfling
background: criminal
abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 } # before any increase
choices:
  criminal-ability-scores/abilities: [dex, dex, con] # +2 Dexterity, +1 Constitution
levels:
  - class: bard
    hp: max
    choices:
      bard-core/skills: [deception, performance, persuasion]
  - class: bard
    hp: average # or the number rolled
    choices:
      bard-expertise/expertise: [persuasion, deception]
inventory:
  - { item: leather, equipped: true }
  - { item: dagger, equipped: true }
hp_current: 31
```

A choice is named `<feature>/<choice>` and stored at the level that made it. **Open character
sheet** (command, or a character note's file menu) shows the sheet: hit points and the key numbers
as tiles, the abilities with their saves and senses in a column, and the tabs Actions (attacks,
resources, spellcasting), Spells (save DC, spell attack, slots), Features (with their SRD text),
Inventory, Skills, Notes and Levels. Every ability check, save, skill, attack and damage is a dice
button (Shift for advantage or a critical hit, Alt for disadvantage). A tap on a spell in the Spells
tab (or Enter or Space on it) opens the spellbook's card right under it, one at a time, with the
English/German switch and the GM's library text; above the card the line of the group the spell
sits in shows the save DC with the save the spell asks for (`Spell save DC 14 · Dexterity save`) and,
for an attack spell, the spell attack as a roll button (lowered by exhaustion). Damage is not a
button: a spell states its dice in its text. The card stays open while slots are spent. Missing choices and unknown
ids show as a warning above the tiles. A hand-written character note (no `levels`) keeps working
as before; its sheet shows its own values.

**New character.** The command opens a dialog: the form on the left (name, player, species,
background, class, the ability scores, every open choice of the first level with all allowed options,
armour, shield and weapons) and the sheet's head, tiles and abilities as a preview on the right,
above the form in a narrow pane. **Create** is disabled until everything is chosen; it writes the note
into the **Folder for built characters** (Settings, default `Party`, inside the campaign) and opens it. Ability
scores: the standard array, point buy (27 points), rolled (4d6, drop the lowest) or typed (3-18).
Spells come from the plugin's SRD spell list filtered by class and level. Choices whose count grows
with the level (Eldritch Invocations, Metamagic, spells) are stored per level as what that level adds.
Starting equipment: the class and the background each offer their printed options (A, B, C); take
one and the items land in `inventory` (armour, shield and weapons equipped, packs unpacked) and the
gold in `coins`. Items printed as "of your choice" (an instrument, a holy symbol) take a pick from a
list. Only the 2024 rules in the dialog for now.

**Inventory.** The Inventory tab lists what a character carries, in the order of the note: name and
quantity, **Equip**, **Attune** (for a magic item that requires attunement and for your own items),
plus and minus for the quantity, a description and a remove button. The tiles show the coins held (and
their worth in gold), attunement (`used / 3`) and the weight carried against the capacity of 15 pounds per point of
Strength (no penalties are applied). **Add item** searches the SRD 5.2.1 gear, armour, weapons,
tools and magic items (English and German names) or takes an own item with free text and optional
bonuses; a generic item (Weapon, +1) asks what it is made of. **Coins** gains and spends coins
(cp, sp, ep, gp, pp) and refuses to spend more than is held. Hand-written notes get the same panel.
Three keys hold it all, plain YAML:

```yaml
inventory:
  - { item: chain-mail, equipped: true } # an SRD id; armour and weapons count when equipped
  - { item: weapon-plus-1, of: longsword, equipped: true } # a generic magic item says what it is made of
  - { item: ring-of-protection, equipped: true, attuned: true }
  - { item: potion-of-healing, quantity: 2 }
  - name: Teacher's lute # an own item: a name, free text, optional bonuses
    text: A battered lute.
    bonuses: [{ to: ac, value: 1, why: Teacher's lute }]
coins: { gp: 37, sp: 8 } # cp, sp, ep, gp, pp; zero is left out
bonuses: # manual bonuses on the sheet
  - { to: initiative, value: 2, why: Alert }
```

A bonus goes `to` one of `ac`, `initiative`, `hp`, `speed`, `attack`, `damage`, `saves`, a save
(`str-save` ... `cha-save`), an ability (`str` ... `cha`), `spell-attack` or `spell-dc`; any other
target is reported on the sheet, never silently ignored. A magic item that is equipped (and attuned,
where it requires attunement) adds its bonus to Armor Class, saving throws, attacks and so on: the
best body armour with its Dexterity is counted, `+N` weapons add to attack and damage, and an item
the engine cannot calculate in full is marked "not calculated". At most three items may be attuned
(four for a Thief from level 13, Use Magic Device); a fourth is refused. An own item you attune
takes a slot too, and its bonuses count only while it is equipped and within the limit; an own item
that is not attuned counts while equipped. `equipped` and `attuned` may also be `yes` or `no`. An
entry without a name or an id, or a value the plugin cannot read (`quantity: many`, `equipped:
maybe`), is reported on the tab and left in the note untouched; so is a `name` or `bonuses` on an
SRD item (only own items use them) and an `of` on an item that is not a magic item.

**Level up, Choose again, Remove.** On the sheet's Levels tab (and with the command **Level up
character**) **Level up** opens a dialog for the next level: the class (the character's own or any
class it qualifies for, a multiclass needs the class's ability scores before the level), hit points
(average, roll or typed), what the level grants, every open choice with all allowed options, and
"What changes" (hit points, Armor Class, slots, new features) before **Save level**. **Choose again**
on a level opens the same dialog on that level's choices; a later level that rested on a changed
choice is warned about, not blocked. **Remove** takes the last level off after asking. A note with
`hp_current` keeps its wounds through both: a new level raises `hp_current` by what the maximum
rises, and a removed one leaves it at most at the new maximum. Where the 2024
rules allow it (fighting style, Eldritch Invocations, known spells, cantrips ...) the dialog offers
**Replace one (optional)**; the swap is stored as `replace: { <choice>: [old, new] }` in that level's
entry. A wizard keeps a spellbook (six spells at level 1, two more per wizard level) and prepares
from it; the Spells tab groups spells by class. A note changed while the dialog was open is not
overwritten.

The engine lives in the shared package `packages/rules`: armour class from armour, shield and
unarmoured formulas; multiclass spell slots (2024 rounds half casters up, 2014 down) and pact
slots apart; resources with their die and rest. Not yet: the books'
subclasses and feats (phases C6, C7). Spells are chosen in the dialog and the rules' content has
German names.

**Play state.** The sheet's play strip tracks what changes at the table, all in plain frontmatter the
plugin writes through `processFrontMatter` (a neutral value removes its key, so a fresh note stays
clean; a note without `hp_current` is at full hit points):

```yaml
hp_current: 31 # of `hp`
hp_temp: 4
spent: # what is used up since the last rest
  slots: { 1: 1 } # by spell level
  pact: 1 # Pact Magic slots
  hit_dice: { d10: 1 } # Hit Point Dice by die
  bardic-inspiration: 1 # any resource, by id
conditions: [poisoned]
death_saves: { success: 1, failure: 2 } # only at 0 hit points
exhaustion: 1 # 1-6
heroic_inspiration: true
rest_choices: # a long rest's swaps, as a snapshot of the choice
  wizard-spellcasting/spells:
    { level: 3, values: [magic-missile, shield, detect-magic, mage-armor] }
```

The hit points open a small dialog (amount, Damage, Heal or Temporary hit points); damage takes the
temporary points first, and a character at 0 hit points shows the death saves as ticks to set by
hand (they are not rolled for the player). Conditions are pills; exhaustion lowers the sheet's d20
rolls by 2 per level and its speed by 5 feet per level. Slots, Pact Magic slots, resources and Hit
Point Dice are dots to click. A hand-written note gets hit points, conditions, death saves,
exhaustion and Heroic Inspiration; slots, resources, Hit Point Dice and rests need a built character.

**Short rest and Long rest** are dialogs on the sheet. A Short rest needs at least 1 hit point:
spend Hit Point Dice (rolled in the dialog with the plugin's dice engine, each die plus the
Constitution modifier, at least 1), and the resources that come back on a short rest do so (Action
Surge; Rage, Channel Divinity, Wild Shape and Second Wind regain one use). A Long rest
restores all hit points, all spent Hit Point Dice, slots, Pact Magic slots and resources, takes one
level of exhaustion off and clears the temporary hit points (conditions stay); it also offers the changes the rules
allow after one: swapping a prepared spell (cleric, druid, paladin, ranger, wizard from the book), a
wizard's cantrip, a weapon mastery. These are saved as `rest_choices`, a snapshot per choice, so the
level entries stay as they were taken. Heroic Inspiration stays through a rest (a 2024 human gains
it on a long rest). A rest that can no longer be taken when it is saved (the Battle tab took the
character to 0 hit points meanwhile) writes nothing and says so.

**The Battle tab writes the note.** The hit points, temporary hit points, conditions, death saves
and exhaustion of a character in a fight (a note with `type: character`) are written to
`hp_current`, `hp_temp`, `conditions`, `death_saves` and `exhaustion` as they change (removing a
condition in the tracker removes it from the note) and, the other way, an edit of the note (the
sheet, or by hand) is adopted into the running fight, so the tracker and the sheet never disagree.
Start writes nothing and takes each character from the note as it is then; a fight read back from
its note takes in what the character notes hold now. Only the values a change touched are written,
against the note as it is at that moment, so an edit on the sheet is never overwritten; monsters
and other notes are never touched. Exhaustion is the fight's condition `exhaustion <n>`, mapped both ways;
the rounds of a condition stay in the fight's `## Combat` table, not in the note.

- **Show faction warnings** — every note the plugin could not read cleanly, with a **Fix** button
  that opens the note's card on the broken entry.
- **Edit faction data** — focuses the card of the active note.
- **Open faction world** — the graph and matrix of all factions.
- **Show faction tensions** — the tension panel in the right sidebar.
- **Open spellbook** — the SRD spells to look up.
- **Open Deck of Many Things** — draw from the SRD deck or an own one.
- **New deck** — the deck builder.
- **New spell** — the spell builder.
- **Open Monster Manual** — the SRD monsters to look up and drop into notes.
- **New monster** — the monster builder.
- **Open battle tracker** — run a fight from an encounter note.
- **New encounter** — the encounter builder.
- **Open dice** — the Dice tab.
- **New character** — the dialog that builds a level-1 character note.
- **Open character sheet** — the sheet of the active character note.
- **Level up character** — the Level up dialog for the active built character.

No default hotkeys are set; assign your own under Settings → Hotkeys (for example Ctrl/Cmd+Shift+F
for Edit faction data).

## Conventions

```yaml
# Factions/The Gutter Court/factions.md
type: faction
power: 3 # 1–5, node size
relations: # the public face
  Order of the Lantern: -4
  The Archivists:
    value: 1
    why: '[[Mira Voss]]'
secret_relations: # the true stance, GM only
  The Archivists: -2
```

A note with `type: campaign` switches the plugin on for its folder and everything below it.

## Installing

Download `dnd5e-bylokianer-<version>.zip` from the
[releases](https://github.com/lokianer/obsidian-plugins/releases) (tags `dnd5e-bylokianer-…`),
unpack it into your vault's `.obsidian/plugins/` folder — it holds `dnd5e-bylokianer/` with
`main.js`, `manifest.json` and `styles.css` — and enable **dnd5e-byLokianer** under Settings →
Community plugins. The plugin is not in Obsidian's community directory yet: a listing is planned, and
the ZIP stays the way to install it until then.

## Development

Requires Node 24 and pnpm 12.

```bash
pnpm install
pnpm build                 # main.js, and styles.css bundled from styles/
pnpm test                  # Vitest: pure modules in Node, the views in happy-dom (test/ui)
pnpm lint && pnpm typecheck
pnpm install-example       # copies the build into examples/vault/.obsidian/plugins/
pnpm install-vault <path>  # the same for any vault (needs its .obsidian folder; keeps data.json)
```

Then open `examples/vault` as a vault in Obsidian and enable **dnd5e-byLokianer** under Community
plugins.

The styles live in `styles/`, one file per view (`statblock.css`, `battle.css`, `dice-stage.css` …);
`styles/index.css` imports them in order, and the build bundles them into the `styles.css` Obsidian
loads. Edit the files in `styles/`; `styles.css` is build output and not committed.

## Licence

MIT — see [LICENSE](LICENSE).

## Origins: what is taken, what is only inspired

**Taken** — code, data or a template from another project, with its licence:

- **Rhizom** (the maintainer's own earlier project): `src/campaign/scope.ts` is ported from
  Rhizom's `packages/core/src/vault/campaign.ts`; the campaign note, tonight's session and the
  session log follow Rhizom's conventions. Rhizom's sole author relicensed that code to MIT for
  this plugin.
- **Obsidian's sample plugin** (`obsidianmd/obsidian-sample-plugin`, 0BSD): the starting scaffold —
  build script, manifest and project layout.
- **5e-bits SRD database** (`5e-bits/5e-database`, MIT): the SRD 5.1 spells, monsters and NPC stat
  blocks were extracted from it by `scripts/spells-from-srd.mjs` and `scripts/monsters-from-srd.mjs`
  (and transcribed for the NPCs); the texts are the SRD's (see Attribution below).
- **SRD 5.2.1** (Wizards of the Coast, CC-BY-4.0): the encounter builder's XP Budget per Character
  table; it was read from `downfallx/dnd-5e-srd-markdown` (a CC-BY-4.0 Markdown conversion of the
  SRD 5.2.1) to check the numbers. The English and official German names of its monsters
  (`scripts/catalogue/data/srd52-monster-names.json`) name the 2024 catalogue monsters it holds.
- **d3-force** (ISC licence): bundled as a library for the faction graph's layout.

**Only inspired or compatible** — no code taken; the plugin reads or writes their formats, or
borrows an idea, with its own implementation:

- **Fantasy Statblocks** (javalent): the stat block keys are compatible, so blocks move between
  the two; rendering, editing and **Convert stat block** are our own code.
- **Dice Roller** (javalent): the `dice:` inline syntax and the `kh` / `kl` notation, so notes work
  in both; the formula engine, the Dice tab and the stage are our own code.
- **Initiative Tracker** (javalent): the idea of a battle tracker inside Obsidian; the tracker is
  our own code and keeps its state in the encounter note.
- **Baldur's Gate 3** (Larian Studios): the look and the sequence of the dice stage — difficulty
  class on top, the die in a ring, bonuses flying in, Success / Failure. The stage is drawn by the
  plugin (SVG and CSS); no images, sounds or code from the game. This plugin is not affiliated with
  Larian Studios.
- **Open5e, 5etools, 5e-bits JSON**: the monster and spell import reads these file shapes; no code
  from those projects.
- The German texts (spell and monster names and texts, the German stat block lines) are this
  plugin's own translation, under CC-BY-4.0 like the SRD, except the German names of 2024 monsters
  the SRD 5.2.1 holds and the SRD 5.2.1 spells: those are the official German SRD 5.2.1 (see
  Attribution below).

## Attribution

This plugin includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the
Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is
licensed under the Creative Commons Attribution 4.0 International License, available at
https://creativecommons.org/licenses/by/4.0/legalcode. See `src/npc/NOTICE.md` (NPCs, races) and
`src/spells/NOTICE.md` (spells; the German names are this plugin's own translation, under the same
licence).

The character rules (classes, subclasses, species, backgrounds, feats, armour, weapons and their
feature texts, `packages/rules/data/srd-5.2.1/`), the encounter builder's XP Budget per
Character table, the monster names in `scripts/catalogue/data/srd52-monster-names.json` and the
spells in `src/spells/srd52-spells.json` are taken from the System Reference Document
5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at
https://www.dndbeyond.com/srd, licensed under the Creative Commons Attribution 4.0 International
License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

The German rules texts of the character builder (the `de` fields of those data files) and the
German names of the 2024 catalogue monsters the SRD 5.2.1 holds (the `de` names of that list,
shipped as `nameDe` in `src/catalogue/monsters.json`) and the German names and texts of the
SRD 5.2.1 spells (`src/spells/srd52-de.json`, `nameDe` in `srd52-spells.json`) are the
official German SRD 5.2.1, not this plugin's own translation (unlike the German texts of the SRD 5.1
spells and monsters). Its attribution statement:

> Dieses Werk enthält Material aus dem Systemreferenzdokument 5.2.1 („SRD 5.2.1“) von Wizards of the Coast LLC, verfügbar unter https://www.dndbeyond.com/srd. Das SRD 5.2.1 ist lizenziert gemäß Creative Commons Namensnennung 4.0 International Public License (verfügbar unter https://creativecommons.org/licenses/by/4.0/legalcode.de).

### Fan content

dnd5e-byLokianer is unofficial Fan Content permitted under the Fan Content Policy. Not
approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast.
©Wizards of the Coast LLC. This plugin is not affiliated with Wizards of the Coast.

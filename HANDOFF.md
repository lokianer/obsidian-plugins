# Handoff

The note one session leaves for the next — local or in the cloud. **Rewrite it at the end of every
session** (not append) and commit it with that session's work. `ROADMAP.md` says _what_ is done and
next; this file says _how it was left_: state of the working tree, what is half-finished, what to
watch out for. A cloud session cannot see the maintainer's private vault, so nothing here may depend
on it.

Read order for a new session: `ROADMAP.md` → this file → `CLAUDE.md` → the spec and plan named under
"Where to continue".

---

## Session

2026-12-05, local, through the night. At 01:19 the maintainer went to bed and asked for autonomous
work ("du arbeitest komplett eigenständig bis morgen durch, mach einfach immer weiter" and "mach nach
c4 und k5 weiter"). Every call made without the maintainer is a "Ruling" in the plan ledgers and is
listed below. All phases are subagent-driven, with a review per task and a final review on the most
capable model.

- **C4**, character builder, play state: **done**, including the final review and its fixes.
- **K5**, catalogues, the Monster Manual (2025): **done**, including the final review and its fixes.
- **C5**, character builder, inventory: **done**, including the final review and its fixes
  (`521185e`…`30410b7`).
- **P1**, performance: **done**, including the final review and its fixes (`ca073e3`…`1d171b5`).
  Every data set is parsed on first use; compile + eval of `main.js` went from 73.0 to 44.3 ms
  (relative, warm desktop runs). Own spells, own monsters, library, faction world and session
  history are cached per file.

- **Q2**, code quality: **done**, including the final review and its fixes (`253e09f`…`901a776`).
  Behaviour unchanged — the final reviewer and the fix pass ran the whole new test suite against
  the pre-phase source and it passed. Complexity 18 and 120 lines per function are lint errors in
  the plugin and both packages; lint has no warnings.

**History squashed** (maintainer's request, 2026-12-05 afternoon): the commits from the C3 plan
onwards were rewritten to one commit per phase (C3, K4, C4, K5, C5, P1, Q2, the popover fix, C6
part, SRD 5.2.1 spells, spell cards, E1) and force-pushed. Commit ids quoted below are from the
history before the squash; the maintainer's machine keeps it as the local branch
`backup/pre-squash-2026-12-05` (not pushed). Search the new history by the phase name instead.

## Where to continue

1. **Fixed after Q2** (`6c36dd8`): the faction popover refused a second reason edit, or Reset,
   until it was drawn again; it now follows its own writes, and an outside change is still
   refused. Still open (pre-existing, minor): pressing Enter and then leaving the field at once can
   start a second reason write before the first resolves; it is refused with a "changed" notice.
2. **C6 (the 2024 books' subclasses, species, backgrounds, feats), in progress.** Plan
   `docs/superpowers/plans/2026-12-05-character-c6-books.md` (`f862b5b`, 9 tasks, 17 planner's
   calls approved by the controller); ledger `.superpowers/sdd/2026-12-05-character-c6-books/`.
   - Done and reviewed: Task 2 (`138c953`: records with `source`/`summary`, spell choices over
     several lists or `any`, skill-or-tool choices, feat prerequisites) and Task 3 (`897c814`,
     `1fe4748`: always-prepared spells, medium armour Dex cap, damage by weapon property,
     `partial` marks; SRD Life Domain, Fiend, Devotion and Tiefling spell grants, checked against
     the SRD; an open creation choice can be made from the sheet with "Choose now").
   - **Blocked on the maintainer:** Tasks 1, 5, 6, 7 need the PHB 2024 and Heroes of Faerûn PDFs
     back in Downloads (the K1/K3 dumps were in a scratchpad and are gone).
   - Also done and reviewed, book-independent: Task 4 (`2ed7e72`: lazy `phb24()`/`frhof()` sets,
     still empty; `check-books.mjs` copy check; unknown spell lists and granted spell ids fail
     CI) and Task 8 (`ed05388`, `19d6158`: book options as tiles with summary and book, a Books
     filter in Level up (shown from two books on), "Always prepared" / "stets vorbereitet" spells
     with DC and attack on the Spells tab, "not calculated" marks, readable "Not chosen yet").
   - Left in C6: Tasks 1, 5, 6, 7 (books) and 9 (library notes for options, Home.md, docs).
3. **SRD 5.2.1 spells: done**, including the final review and its fixes (`8c6fb1b`…`9c0216d`).
   Plan `docs/superpowers/plans/2026-12-05-srd52-spells.md`. All 339 SRD 5.2.1 spells in English
   and the official German translation (22 new against SRD 5.1, e.g. Hex = "Verwünschung");
   the catalogue drops its 339 PHB 2024 copies (599 → 260; old `phb24/…` keys, saved selections
   and library sections still resolve through `src/spells/phb24-srd52.json`); the book filter
   offers "SRD 5.1" and "SRD 5.2.1"; characters and the spell builder use the 2024 spells.
   `main.js` 5.11 → 5.51 MB, compile 43.2 → 47.2 ms.
4. **Spell cards on the sheet: done**, including the final review and its fix (`a158f80`…`2bdd176`).
   Plan `docs/superpowers/plans/2026-12-05-sheet-spell-cards.md`. Tapping a spell on the Spells
   tab opens its card under the row (the spellbook's own renderer, now `spell-card.ts`), with the
   save DC and a spell-attack roll of the row's group; German from SRD 5.2.1; library texts as in
   the spellbook.
5. **Extensions E1: done**, including the final review and its fixes. Plan
   `docs/superpowers/plans/2026-12-05-extensions-e1.md`. Critical damage offered after a kept
   natural 20 (the hit's damage only); a Critical hit button for a downed character (two
   death-save failures); the Battle tab re-reads a hand-edited `## Combat` (unreadable rows and
   every line outside the first table stay untouched; character rows merge field by field with
   the character notes); removing battle/dice lines of an earlier session; taking back a Hit
   Point Die; one reason write in the faction popover.
6. **Directory readiness D1: done**, final review clean (plan
   `docs/superpowers/plans/2026-12-05-directory-readiness-d1.md`): `eslint-plugin-obsidianmd` 0.6.0
   with sentence case on; two listener leaks fixed; one console error per vault scan; manifest
   description by the submission rules; fan-content notice and install text in the README;
   `pnpm --filter dnd5e-bylokianer install-vault <path>` installs a build into any vault (refuses
   a folder without `.obsidian/`, keeps `data.json`). The directory itself waits for the four
   questions below.
7. **The maintainer's check in Obsidian.**
   - **E1:** a natural 20 on an attack offers "Kritischen Schaden würfeln" (Gladiator Spear:
     4d6+4); at 0 HP the hit points dialog and the Battle card show "Kritischer Treffer"; edit an
     HP in `## Combat` by hand — the tab follows and the character note gets the value; a loot
     table under `### Loot` in `## Combat` stays untouched; "Remove battle lines from a
     session…" asks before removing; the × on a rolled Hit Point Die takes it back.
   - **Spell cards on the sheet** (Sable): tap Hex — the card opens under the row; tap Eldritch
     Blast — Hex closes; "Spell attack +7" rolls. No focus outline after a tap, one with Tab and
     Enter. Spend a pact slot with a card open — the sheet does not jump; tap a row below an open
     card — that row stays where it was. Hellish Rebuke: "Spell save DC 14 · Dexterity save", no
     roll button. 380 px in mobile emulation: no sideways scroll. Exhaustion 2 lowers the attack.
   - **SRD 5.2.1 spells:**
     - Spellbook, book filter "SRD 5.2.1": 339 spells, "SRD 5.1" still 319; 2024 rows carry the
       "2024" pill. Rule set `both`: "Fireball" shows two entries; the 2024 card has the official
       wording in English and German.
     - German Obsidian: Hex is "Verwünschung" with the official German card.
     - Vesper Quill (Silverstadt/Monsters): Hex, Sorcerous Burst and Fireball link the 2024 cards;
       under rule set 2014, Fireball opens the SRD 5.1 card and Hex the PHB 2014 catalogue entry.
     - "Bigby's Hand" in a stat block links Arcane Hand, "Melf's Acid Arrow" links Acid Arrow;
       "Botschaft" links Message under 2024 / both, Sending under 2014.
     - Sable's sheet and Level up show the 2024 names; the four smites filter as Bonus action.
     - A library note (`source: phb24`) with a section for an SRD 5.2.1 spell shows that text on
       the card, and the footer names the PHB 2024.
   - **P1** (things only Obsidian can show; the final reviewer could not verify them):
     - delete a folder holding a faction and an own spell — both disappear without a restart;
     - rename a faction note — the card keeps its frontmatter;
     - a new empty note that a relation points to is picked up;
     - type in a faction note in live preview — the card stays attached, no flicker;
     - the first open of the Monster Manual, the Spellbook and a character sheet on a phone (first
       parse of the data). Run `pnpm --filter dnd5e-bylokianer install-example`.
   - **C5, inventory** (Corin, Wren, Sable, Orrin):
     - the Inventory tab: Equip / Equipped, Attune / Attuned, "Attuned n / 3", coins, weight
       against capacity, manual bonuses with their × ;
     - Corin's AC falls to 12 when he takes off the chain mail;
     - Add item: search in English or German ("Langschwert +1" finds Weapon, +1 with Longsword
       preselected under Made of), filters, own item;
     - Coins: spend more than held is refused;
     - New character: starting equipment A or B for class and background; a druid's or wizard's
       staff focus attacks as a quarterstaff; "Anfangsausrüstung" in German.
   - **C4, the sheet and the Battle tab** (as in the previous handoff): hit points dialog, conditions,
     death saves, rests, the Battle tab writing only changed fields.
   - **K5:** 2025 monsters with German names from the SRD 5.2.1; the rule-set pill on twins.
8. **Still waiting for the check from earlier:** C1-C3, K1-K4, V4-V6. Release 0.2.0 only after the
   maintainer's go-ahead.

## Rulings made without the maintainer (please look at these)

- **C4:**
  - The Battle tab writes a note as a diff of the changed fields, and re-reads the notes at Start and
    when a C4 fight is restored.
  - Level up raises `hp_current` by the rise of the maximum; removing a level clamps it.
  - Heroic Inspiration on a long rest goes only to 2024 humans.
  - German terms follow the German SRD 5.2.1: Trefferpunktewürfel, Misserfolge, Heldische
    Inspiration, W20-Prüfungen, Waffenbeherrschung.
- **K5:**
  - A 2025 monster carries its official SRD 5.2.1 German name; the SRD 5.1 Octopus is "Oktopus", so
    "Krake" finds the Kraken.
  - Seven missing blocks were added by hand from page images; printed values that do not fit their
    own numbers are kept as printed, with a note.
- **C5:**
  - The plan's 15 calls approved as written (SRD item texts in English and German, attunement 3 or 4
    for a Thief from level 13, starting equipment A/B replacing the armour and weapon pickers).
  - **One attunement rule** for engine, tab and dialogs: an entry counts when it is attuned and it is
    either a magic item that requires attunement or an own item. An attuned own item over the limit
    adds nothing, like a magic item.
  - An armour's or shield's bonus counts only when that item is the one counted for AC; the best
    body armour is chosen with Dexterity counted.
  - A generic focus or holy symbol in starting equipment lets the player pick the form.
  - The druid's and wizard's staff focus is one item that is also a quarterstaff (SRD: "also a
    Quarterstaff"): equipped at creation, it attacks as a Quarterstaff.
  - "Made of" for a magic weapon or armour preselects the base the search names; otherwise Add stays
    disabled until a base is chosen.
  - `equipped: yes` / `attuned: true` written by hand read as true; other values are reported.
  - Extra fields written on a rules item (`name`, `bonuses`, `of`) are reported and kept.
  - Sable carries a Wand of the War Mage +1; the Rod of the Pact Keeper is not in the SRD 5.2.1.
- **P1:**
  - The approach (JSON strings parsed on first use; no compression, no deferred modules) and the
    assumption that Obsidian cannot `import()` a sibling file. `main.js` grew to 5.1 MB because the
    quotes in the JSON strings are escaped; start-up is still faster.
  - The start-up target (≤ 60 % of the baseline) counted as met at 60.7 %: the plan's absolute
    target of 46 ms is met (44.3 ms).
  - Lists that need the vault (monsters in encounters and fights, spell links) wait for the first
    scan instead of showing an empty list; own entries come in path order; of two library notes
    with the same section, the last by path wins.
  - A note that cannot be read is skipped with a console warning; a failed scan is retried.
  - A folder rename or delete rescans; a note's own change event always re-reads it (also when its
    size and time stay the same).

- **C6 (book-independent tasks):** Tasks 4 and 8 ran before the book tasks because the PDFs are
  missing; German "stets vorbereitet" (official) instead of the plan's "Immer vorbereitet"; book
  tile summaries clamp to two lines with the full text as tooltip; the Books row shows from two
  books on; a spell name the plugin's index lacks falls back to a readable id.
- **SRD 5.2.1 spells:**
  - Shipping SRD 5.2.1 spells reverses the catalogue spec's "not shipped yet" (the rules package
    already shipped SRD 5.2.1 texts under CC-BY-4.0). Easy to revert if unwanted.
  - Component facts come from the English data in both languages (Hypnotic Pattern stays S, M;
    the German print says V, G, M).
  - `damage` lists only types a spell (or a creature it summons) deals, not resistances.
  - A PHB 2024 library section attaches to the SRD 5.2.1 card (the plan had said it would not).
  - A bare spell id in a character note resolves to SRD 5.2.1, also in a 2014 note; SRD 5.1-only
    spells (Branding Smite, Feeblemind) keep their 5.1 card.
  - German name collisions resolve by the rule set: "Botschaft", "Elementar beschwören",
    "Feenwesen beschwören" (listed in the plugin's DECISIONS).
  - The spell builder starts from SRD 5.2.1 spells too.

- **Spell cards on the sheet:** the card opens inline, not in a modal (reads better on a phone);
  no damage roll (a card's damage is prose) and no upcast maths; Task 3's review was folded into
  the final review (three-task plan).

- **E1:** an unreadable `## Combat` row is never rewritten (the plan had said it would be);
  critical damage is the hit's damage only (alternatives and saving-throw damage left out); only a
  kept natural 20 offers it (a Champion's 19–20 uses the menu); a text line between combat rows
  ends the combat table, as Markdown reads it; earlier sessions get new commands next to the
  tonight ones.
- **D1:** the description keeps "D&D" and the name until the trademark question is answered;
  the non-SRD catalogue, the tag format and the mirror wait for the maintainer too.

## Open questions for the maintainer

- **For C6:** please put the PHB 2024 and Heroes of Faerûn PDFs back in Downloads.
- **For the community directory** (audit in `docs/superpowers/plans/2026-12-05-directory-readiness-d1.md`):
  - Name and trademark: keep "dnd5e-byLokianer" and "D&D", or rename and say "compatible with
    fifth edition"? The id cannot change once listed.
  - The catalogues ship names, stats and own summaries of non-SRD books (260 spells, 1,209
    monsters): ship them, ship SRD only, or make them an optional import?
  - Mirror layout: the plugin folder alone cannot resolve its `workspace:*` packages, and the
    directory needs bare `x.y.z` tags. A mirror with the full source and `packages/`, or a
    repository of its own?
  - A `fundingUrl` in the manifest, or none?
- **Example character Sable changed:** as a tiefling she now chooses Charisma for her legacy spells,
  and at level 3 she swaps Hellish Rebuke (now granted by her Fiend patron) for Hex.
- At the end of 2026-12-04 the maintainer wrote "Wenn du alles fertig hast, müssen wir leider was
  machen, aber melde dich dann". It is still unknown what that is.
- Official German titles for EEPC, SCAG, GGR, AI and EGW (English for now).
- Encode Thoughts (Ravnica): the book prints no class list; the catalogue guesses one.
- Missing copies: Mordenkainen's Tome of Foes, and a complete The Book of Many Things.

## State of the working tree

- `main`, pushed up to and including this handoff's commit. Clean. Last `pnpm check` in a clean
  worktree at `618da24`: exit 0, format 0; session 43, rules 300, plugin 982.
- The private `Obsidian Plugins Vault/` is git-ignored. Its daily note of 2026-12-05 carries the
  story of the night.
- Scratchpad worktree folders that Windows could not delete (paths too long) are unregistered
  (`git worktree prune`); they are outside the repository.
- **Private, outside the repository:** `D:\03 Projekte\Code\Loki\dnd5e-library\work\` (dumps,
  batches, page renders, K5 ledgers, C5 work under `c5/`); the book PDFs stay in Downloads.

## Done this session

- **C4** (play state) and **K5** (Monster Manual 2025): see the roadmap and the plugin's CHANGELOG.
- **C5, rules:** 91 gear items with cost and weight; 328 SRD 5.2.1 magic items in English and German;
  items in the engine (+N weapons and armour, grants such as ability-set, save-bonus, spell-bonus,
  attunement), manual bonuses, coins, weight and carrying capacity, `equippable`, `attunes`.
- **C5, plugin:** inventory, coins and bonuses in the character note (`inventory-note.ts`); the
  Inventory tab; the Add item and Coins dialogs; starting equipment A/B in the New character dialog.
- **Example vault:** belongings on Corin, Wren, Sable and Orrin; Home.md rows for inventory.

## Deferred minors (none blocks)

- **C4:** adopting a note change measures against two maxima; a note whose play keys were all
  cleared restores like a pre-C4 fight; the hit points dialog has no critical-hit option; a rolled
  Hit Point Die cannot be taken back.
- **K5:** German names of one creature differ between 2014 and 2025; extractor minors; the Monster
  Manual tab renders every row per filter change.
- **C5:**
  - no hint of inventory problems on the other tabs; an open item description closes when the sheet
    redraws;
  - item names differ between the New character dialog ("Reisekleidung") and the sheet ("Kleidung,
    Reise"); a staff focus attacks under the name "Quarterstaff";
  - the soldier's gaming set and the monk's tool are free picks, not tied to the chosen proficiency;
    the book's topic is not kept; holy symbols are found by id prefix;
  - magic ammunition has no Made of (no base in the data);
  - `main.js` grew by about 0.62 MB.
- **Q2:** `addCode` crosses packages and was left as is; a yaml warning printed by the plugin
  tests predates Q2; `.githooks/pre-commit` now runs Prettier in batches of 40 paths (Windows
  command-line limit), still over every staged file.
- **P1:** only relative `?raw` imports resolve; the measure script runs from the plugin folder;
  the German-text count test pins counts, not content; the spell linker's button skipping; a
  per-note refresh for the builders.

- **C6:** `check-books.mjs` does not resolve a symlink or 8.3 path into the repo; skips features
  without level and text; the library hint repeats on every non-SRD feature (Task 9).
- **SRD 5.2.1 spells:** book names link the 2024 card also under 2014; a bare key in `deSpellText`
  gives the SRD 5.1 German text (a future sheet card must use `srd52/`); the `bookNamesOf`
  heuristic; twins sort apart in German under `both`; SRD 5.1 and 5.2.1 record damage types
  differently for 33 shared spells; Plant Growth filters as Longer; a copied Shield keeps its
  English trigger as an extra casting-time option.

- **Spell cards:** an open always-prepared card closes when its group's numbers change; the
  duplicate-key guard and the two-groups case rest on hand-made fixtures; the card module's doc
  comment does not say the caller owns the Component.

- **E1:** eleven minors in `final-review.md` of the E1 workspace, among them: the Critical hit and
  Damage buttons are both warning red; a line logged while the remove dialog is open is removed
  too; temp HP that absorb a whole hit at 0 HP still add failures (pre-existing).
- **D1:** ten minors in `final-review.md` of the D1 workspace, among them: a trailing backslash
  inside quotes on Windows (`"D:\My Vault\"`); four indexes scan the vault separately; untested
  popover close paths; the manifest test's verb list is narrow.

## Verification

- **C5:** every task reviewed; Tasks 3, 5, 6 and 7 had one fix round. Task 7's review checked the
  A/B items and gold of all 12 classes and 4 backgrounds against the SRD 5.2.1: exact. The final
  review found 0 critical, 1 important (no Equip for a staff focus) and 8 minor issues; fixed in
  one pass (`30410b7`), each code fix with a test that failed first. The reviewer's probe: the
  example characters derive with no problems; 328 magic items derive 20 times in 18 ms.
- **P1:** Tasks 1-4 reviewed (Task 4 had one fix round: a failed read no longer stalls the index);
  Task 5 got its task-level read in the final review. The final review found 0 critical and 0
  important issues; one minor was re-graded important by effect (a same-size edit within the
  mtime granularity was missed by the session history) and fixed with the other minors in
  `1d171b5`, each with a test that failed first. A test now fails if any data is parsed at import.
- **Q2:** every task reviewed; Task 3 had one fix round (its characterisation cases did not reach
  the refactored code). Final review: 0 critical, 2 important (snapshots broke on unrelated vault
  or data changes; four snapshot files too big to review), fixed in `3c833ee` (frozen fixtures, ids
  instead of names, split per case; options snapshot 617 → 150 KB) and `901a776` (hygiene). Proof
  runs: the reshaped suite passes unchanged on the pre-phase source, the end-of-phase source and
  HEAD.
- **Controller, `pnpm check` on HEAD in a clean worktree:** exit 0, `format:check` exit 0, lint 0
  warnings; rules 270, plugin 848, session 43.

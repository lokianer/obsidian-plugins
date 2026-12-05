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
- **P1**, performance: spec and plan written and approved by the controller (`ca073e3`); not started.

## Where to continue

1. **P1, performance.** Plan `docs/superpowers/plans/2026-12-05-performance-p1.md`, spec
   `docs/superpowers/specs/2026-12-05-performance-design.md`. Measured: `main.js` 4.8 MB, 86 % data,
   about 76 ms to compile and evaluate on a desktop. Approach: each data set as a JSON string parsed
   on first use (a small esbuild `?raw` plugin), vault caches updated per file. The ledger
   `.superpowers/sdd/2026-12-05-performance-p1/` holds the controller's rulings; Task 1 is next.
2. **The maintainer's check in Obsidian.** Run `pnpm --filter dnd5e-bylokianer install-example`.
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
3. **Still waiting for the check from earlier:** C1-C3, K1-K4, V4-V6. Release 0.2.0 only after the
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
- **P1:** the approach (JSON strings parsed on first use; no compression, no deferred modules) and
  the assumption that Obsidian cannot `import()` a sibling file.

## Open questions for the maintainer

- At the end of 2026-12-04 the maintainer wrote "Wenn du alles fertig hast, müssen wir leider was
  machen, aber melde dich dann". It is still unknown what that is.
- Official German titles for EEPC, SCAG, GGR, AI and EGW (English for now).
- Encode Thoughts (Ravnica): the book prints no class list; the catalogue guesses one.
- Missing copies: Mordenkainen's Tome of Foes, and a complete The Book of Many Things.

## State of the working tree

- `main`, pushed up to and including this handoff's commit. Clean.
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
  - `main.js` grew by about 0.62 MB (P1 addresses size and start-up).

## Verification

- **C5:** every task reviewed; Tasks 3, 5, 6 and 7 had one fix round. Task 7's review checked the
  A/B items and gold of all 12 classes and 4 backgrounds against the SRD 5.2.1: exact. The final
  review found 0 critical, 1 important (no Equip for a staff focus) and 8 minor issues; fixed in
  one pass (`30410b7`), each code fix with a test that failed first. The reviewer's probe: the
  example characters derive with no problems; 328 magic items derive 20 times in 18 ms.
- **Controller, `pnpm check` on HEAD in a clean worktree:** exit 0, `format:check` exit 0; rules
  243, plugin 716, session 15.

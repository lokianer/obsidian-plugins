# Roadmap

What is done, what is planned and in which order. Each session starts here, then reads
`HANDOFF.md` (how the last session ended) and `CLAUDE.md` (the rules). At the end of a session this
file is updated: finished work ticked, decisions recorded, the next steps reordered.

The maintainer's private vault (`Obsidian Plugins Vault/`) never leaves their machine. Everything a
session needs is in the repository: this roadmap, the designs in `docs/superpowers/specs/`, the
phase plans in `docs/superpowers/plans/` and each plugin's `DECISIONS.md`.

---

## Status

| Plugin                                            | State                                                     | Released                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [dnd5e-byLokianer](plugins/dnd5e-bylokianer/)     | Seven modules accepted; V4–V6, K1–K3, C1–C5, K4, K5 built | [0.1.0](https://github.com/lokianer/obsidian-plugins/releases/tag/dnd5e-bylokianer-0.1.0) on GitHub, 2026-10-26 |
| [Daggerheart plugin](#daggerheart-plugin-planned) | Planned: research done, design not started, no code yet   | —                                                                                                               |

Neither plugin is in Obsidian's community directory yet.

## Next steps

In order of priority. Items marked **(open)** wait for the maintainer's decision.

1. **dnd5e-byLokianer: visual refactoring, style C** (asked for on 2026-11-20). V1–V3 accepted, V4
   (Spellbook, Monster Manual), V5 (Dice tab, deck) and V6 (builders) built, awaiting the check in
   Obsidian; then release 0.2.0 on the maintainer's go-ahead (see
   [Visual refactoring](#visual-refactoring--style-c)).
2. **dnd5e-byLokianer: catalogues of all official spells and monsters** (asked for on 2026-11-20,
   brought forward before V5/V6 by the maintainer). K1 (spells), K2 (monsters) and K3 (Heroes of
   Faerûn) built, awaiting the check in Obsidian. Subclasses come with the character builder.
   SRD 5.2.1 spells (339, English and official German) built 2026-12-05, replacing the catalogue's
   PHB 2024 copies (catalogue 599 → 260); spell cards on the character sheet built the same day;
   both awaiting the check.
   See [Catalogues](#catalogues).
3. **dnd5e-byLokianer: character builder with a level-up database** (asked for on 2026-11-20).
   Design approved; C1 (engine, SRD 5.2.1 data, the sheet) and C1b (German SRD texts) built,
   C2 (the New character dialog) built 2026-11-21, C3 (level up, re-choosing a level, replacements,
   multiclassing, the wizard's spellbook) built 2026-12-04; all awaiting the check in Obsidian. C4 (play
   state, rests) and C5 (inventory) built 2026-12-05, awaiting the check. See
   [Character builder](#character-builder).
4. **dnd5e-byLokianer: code quality.** Q2 built 2026-12-05: steps 2 and 3 done, limits are errors (see
   [Code quality](#code-quality)). Next: keep the limits; lower them when the code allows.
5. **dnd5e-byLokianer: performance.** P1 built 2026-12-05, awaiting the check: every data set is
   parsed on first use (compile + eval of `main.js` 73.0 → 44.3 ms, relative desktop measurement);
   own spells, own monsters, library, faction world and session history are cached per file instead
   of rescanned after each change. Spec `docs/superpowers/specs/2026-12-05-performance-design.md`,
   plan `docs/superpowers/plans/2026-12-05-performance-p1.md`. Still open: measure on a phone; the
   bundle grew to 5.1 MB (escaped JSON strings).
6. **Distribution.** Directory readiness D1 done 2026-12-05: guideline audit, current
   `eslint-plugin-obsidianmd`, listener clean-up, manifest and README texts, `install-vault`. Open:
   the release mirror repository and the submission to Obsidian's community directory (see
   [Before the directory](#before-the-community-directory)).
7. **Daggerheart plugin.** Phase H0 (licence, name, data source, existing plugins), then the design
   and phases H1–H7 (see [Daggerheart plugin](#daggerheart-plugin-planned)).
8. **dnd5e-byLokianer: extensions.** E1 built 2026-12-05, awaiting the check: critical damage after
   a natural 20, a critical hit's two failed death saves, re-reading a fight edited by hand,
   removing log lines from earlier sessions. Open: the GM gate and hidden GM rolls (need the
   maintainer's design).
9. **Screenshots.** The encounter builder and the Monster Manual with German texts, taken in
   Obsidian, for the plugin README and the project page.

---

## dnd5e-byLokianer

Game-master tools for D&D 5e in Obsidian. Id `dnd5e-bylokianer`, folder `plugins/dnd5e-bylokianer/`,
licence MIT, SRD content under CC-BY-4.0. Our own code throughout, compatible with — not
depending on — Fantasy Statblocks, Dice Roller and Initiative Tracker. Test vault:
`examples/vault/` (start at `Home.md`). Decisions: [`DECISIONS.md`](plugins/dnd5e-bylokianer/DECISIONS.md).

### Module 1 — Factions ✅

Design [`2026-10-24-factions-design.md`](docs/superpowers/specs/2026-10-24-factions-design.md).

- [x] **Phase 1 — Data model and warnings** (2026-10-24): campaign scope, faction discovery,
      relations with inheritance, public and true stance, warnings.
- [x] **Phase 2 — Faction card** (accepted 2026-10-25): the card in place of Properties, edited
      line by line. Spec `2026-10-24-faction-editor-design.md`, plan `…-factions-phase-2-editor.md`.
- [x] **Phase 3 — Faction world** (accepted 2026-10-25): graph and matrix, step names, Public / True.
      Spec `2026-10-24-world-view-design.md`, plan `…-factions-phase-3-world-view.md`.
- [x] **Phase 4 — Faction view and tensions** (accepted 2026-10-25): drill-down, tension panel.
      Spec `2026-10-24-faction-view-design.md`, plan `…-factions-phase-4-faction-view.md`.
- [x] **Phase 5 — Editing in the views and history** (accepted 2026-10-25): value popover, session
      log, history in tooltips, `packages/session`. Spec
      `2026-10-24-in-view-editing-history-design.md`, plan `…-factions-phase-5-editing-history.md`.
- [x] **Follow-ups** (2026-10-25/26): graph sizing and drawing, draggable faction view, loot carried
      into the next session, the faction world redesign, a wrapping log button.

Ideas, not designed: replaying the graph per session, a preview of knock-on changes, a faction turn
between sessions, the party as a node, what the players know, a rumour mill, go-betweens.

### Module 2 — NPC builder ✅

Design [`2026-10-25-npc-builder-design.md`](docs/superpowers/specs/2026-10-25-npc-builder-design.md).

- [x] **Phase 1 — Stat blocks** (accepted 2026-10-25): model, the 21 SRD NPCs, the
      `dnd5e-statblock` view, short stats on the card, conversion from Fantasy Statblocks.
- [x] **Phase 2 — Builder** (accepted 2026-10-25): archetypes, New NPC, Add stat block, dice tables.
- [x] **Phase 3 — Editing** (accepted 2026-10-25): editing in the rendered block, New archetype.
- [x] **Phase 4a — Races and tables** (accepted 2026-10-25): SRD and own races, English and German
      tables with at least 50 entries each.
- [x] **Phase 4b — Dialog** (accepted 2026-10-25): tiles, live preview, roll everything with locks.

### Module 3 — Spellbook ✅

Design [`2026-10-25-spellbook-design.md`](docs/superpowers/specs/2026-10-25-spellbook-design.md).

- [x] **S1 — Tab** (accepted 2026-10-25): 319 SRD spells, German names, search, filters, card.
- [x] **S2 — German texts** (accepted 2026-10-25).
- [x] **S3 — Links and own spells** (accepted 2026-10-25): spell names in stat blocks open the
      spellbook; `type: spell` notes join it.
- [x] **Spell builder** (accepted 2026-10-25): from an SRD spell, by hand or from JSON.

### Module 4 — Deck of Many Things ✅

Design [`2026-10-25-deck-of-many-things-design.md`](docs/superpowers/specs/2026-10-25-deck-of-many-things-design.md).

- [x] **D1 — Standard deck** (accepted 2026-10-25): 22 cards in both languages, drawn by the rules,
      the draw history in a deck note.
- [x] **D2 — Own decks** (accepted 2026-10-25): `type: deck` notes, a deck builder, reset.

### Module 5 — Monster Manual ✅

Design [`2026-10-25-monster-manual-design.md`](docs/superpowers/specs/2026-10-25-monster-manual-design.md).

- [x] **M1 — Tab** (accepted 2026-10-25): 334 SRD monsters, German names and meta, filters, Insert
      into note, Make a note.
- [x] **M2 — German texts** (accepted 2026-10-26): all traits and actions, checked against the
      English.
- [x] **M3 — Own monsters** (accepted 2026-10-25): `type: monster` notes, a monster builder, import
      from Fantasy Statblocks, 5etools and Open5e files.

### Module 6 — Battle tracker ✅

Design [`2026-10-25-battle-tracker-design.md`](docs/superpowers/specs/2026-10-25-battle-tracker-design.md).

- [x] **B1 — Tracker** (accepted 2026-10-26): encounter notes, initiative, rounds, hit points,
      death saves, conditions, the fight in the note's `## Combat` table.
- [x] **B2 — Log and Monster Manual** (accepted 2026-10-26): moments in the session log, Add to
      combat, combatants joining and leaving.
- [x] **B3 — Encounter builder** (accepted 2026-10-26): the SRD 5.2.1 XP budget, optional XP.
- [x] **Clearing** (accepted 2026-10-26): reset a fight, remove battle lines from the session log.

### Module 7 — Dice ✅

Design [`2026-10-26-dice-design.md`](docs/superpowers/specs/2026-10-26-dice-design.md).

- [x] **R1 — Engine and stage** (accepted 2026-10-26): formulas, a dice stage modelled on Baldur's
      Gate 3, the Dice tab, `dice:` in notes, the dice log.
- [x] **R2 — Rollable tables** (accepted 2026-10-26).
- [x] **R3 — Stat blocks and characters** (accepted 2026-10-26): attacks, damage, saves and skills
      as buttons; the party's checks.
- [x] **R4 — Critical hits and ability checks** (accepted 2026-10-26).
- [x] **Clearing** (accepted 2026-10-26): clear the list, remove dice lines from the session log.

### Visual refactoring — style C

Design [`2026-11-20-visual-refactoring-design.md`](docs/superpowers/specs/2026-11-20-visual-refactoring-design.md),
mockups beside it in `assets/`. The maintainer chose style C (a character-sheet layout, close to
D&D Beyond) on 2026-11-20. One view per phase, each checked in Obsidian; no release until V6.

- [x] **V1 — Building blocks and the stat block** (accepted 2026-11-20): tiles,
      section heads, pills, list | details; the stat block with tiles, the ability column and
      action rows (row and text). Plan `2026-11-20-visual-v1-blocks-statblock.md`.
- [x] **V2 — Battle tab and encounter builder** (accepted 2026-11-20). Plan
      `2026-11-20-visual-v2-battle-encounter.md`.
- [x] **V3 — Faction card, faction world, tensions, popover, warnings** (accepted 2026-11-20). Plan `2026-11-20-visual-v3-factions.md`; graph, faction view, matrix
      and popover deliberately unchanged.
- [ ] **V4 — Monster Manual and Spellbook lists, spell card** (built 2026-11-20, awaiting the
      check). Plan `2026-11-20-visual-v4-lists.md`.
- [ ] **V5 — Dice tab and Deck of Many Things** (built 2026-11-20, awaiting the check; the dice
      stage stays). Plan `2026-11-20-visual-v5-dice-deck.md`.
- [ ] **V6 — Builders and dialogs** (built 2026-11-20, awaiting the check). Plan
      `2026-11-20-visual-v6-builders.md`.

### Catalogues

Asked for on 2026-11-20: "ALLE spells und monster", 2014 and 2024 including adventure books, from
the maintainer's own PDFs. Spec `docs/superpowers/specs/2026-11-20-catalogues-design.md`: facts,
names (EN/DE) and summaries in our own words in the plugin; full texts only in the GM's private
library notes (`type: library`), made outside the repository. Books so far: PHB 2014, DMG 2014, MM
2014, Xanathar's, Tasha's, Monsters of the Multiverse, PHB 2024 (Italian), Heroes of Faerûn
(image-only), Adventures in Faerûn, (K4) Elemental Evil Player's Companion, Sword Coast, Volo's,
Ravnica, Acquisitions Incorporated, Wildemount, Fizban's, Glory of Giants (image-only), and (K5)
Monster Manual (2025); The Book of
Many Things (no bestiary or spells in the copy) and Mordenkainen's Tome of Foes are still missing.

- [ ] **K1 — spells** (built 2026-11-20, awaiting the check): 550 entries (phb14 43, xge 95, tce 21,
      phb24 391), rule set and book filters, library notes, Rule set setting. Plan
      `2026-11-20-catalogue-k1-spells.md`.
- [ ] **K2 — monsters** (built 2026-11-20, awaiting the check): 429 entries (mm14 108, dmg14 3, tce 18, mpmm 260, fraif 40), a
      short stat block from the facts, the full one from library notes; rule set and book filters,
      the encounter builder and Add to combat. Plan `2026-11-20-catalogue-k2-monsters.md`.
- [ ] **K3 — Heroes of Faerûn** (built 2026-11-20, awaiting the check): 19 spells read from page
      images (the PDF has no text layer); 569 catalogue spells in all.
- [ ] **K4 — ten more 2014 books** (built 2026-12-04, awaiting the check): 30 net new spells (ggr 2, ai 7,
      egw 16, ftd 7 own; Chaos Bolt and Shape Water moved from Xanathar's) and 277 monsters (vgm 6,
      ggr 78, ai 20, egw 29, ftd 73, bgg 71); 599 spells and 706 monsters in all; newest-wins reprints, `reprints` on spells. Plan
      `2026-12-04-catalogue-k4-more-books.md`.
- [ ] **K5 — Monster Manual (2025)** (built 2026-12-05, awaiting the check): 503 monsters under the
      book key `mm25` (2024 rules), 1,209 in all; initiative as a fact for 2024 monsters, official SRD
      5.2.1 German names, an extractor for the 2024 OCR, the library note. Plan
      `2026-12-05-catalogue-k5-monster-manual-2025.md`.
- [ ] Subclasses with the character builder (C6).

### Character builder

Design [`2026-11-20-character-builder-design.md`](docs/superpowers/specs/2026-11-20-character-builder-design.md):
the maintainer's own character builder too; rules as data plus a pure engine (`packages/rules`);
both rule sets per character, 2024 first; every option of a level visible when choosing; a
character sheet in layout A (D&D Beyond style) to play from; multiclassing.

- [ ] **C1 — engine and sheet** (built 2026-11-20, awaiting the check): `packages/rules` (model,
      `derive`, armour class and attacks, slots and pact slots, resources, `checkRules`), the SRD
      5.2.1 data (12 classes and subclasses, 9 species, 4 backgrounds, 17 feats, armour, weapons,
      skills), built character notes with computed keys, the character sheet; example character
      Wren Ashdown. Plan `2026-11-20-character-c1-engine-sheet.md`.
- [ ] **C1b — German SRD texts** (built 2026-11-20, awaiting the check with C1): the official German
      SRD 5.2.1 for every name and text C1 ships, aligned by id and checked; the sheet shows it with
      German Obsidian, damage types German. Plan `2026-11-20-character-c1b-german-texts.md`.
- [ ] **C2 — create a character** in a dialog (built 2026-11-21, awaiting the check): the command
      **New character**, form and live preview, ability methods, every first-level choice with all
      options, Create into the character folder; growing choices stored as increments in the engine
      and in Wren's note; example character Sable Thorn (warlock 5). Plan
      `2026-11-21-character-c2-create.md`. Levelling up in a dialog moves to C3.
- [ ] **C3 — level up** (built 2026-12-04, awaiting the check): the Level up dialog on the Levels
      tab and as a command, **Choose again** on any level, **Remove** for the last, replacements
      (`replace: { <choice>: [old, new] }` per entry), multiclass prerequisites, the wizard's
      spellbook, the Spells tab by class; example character Corin Vale (fighter 2 / wizard 1) and
      Sable's swapped invocation. Plan `2026-12-04-character-c3-level-up.md`.
- [ ] **C4 — play state** (built 2026-12-05, final review fixed, awaiting the check): hit points, conditions, death saves,
      exhaustion, Heroic Inspiration, slots and resources on the sheet; the Battle tab keeps hit
      points in the character note; Short rest and Long rest dialogs, with the long-rest change of
      prepared spells as `rest_choices`. Example characters Wren, Sable, Corin and Orrin carry play state. Plan `2026-12-05-character-c4-play-state.md`.
- [ ] **C5 — inventory** (built 2026-12-05, final review fixed, awaiting the check): SRD 5.2.1 gear and magic items in English
      and German, magic bonuses and attunement in the engine, coins, weight and manual bonuses, the
      Inventory tab, Add item and Coins dialogs, starting equipment in the New character dialog.
      Example characters Corin, Wren, Sable and Orrin carry belongings. Plan `2026-12-05-character-c5-inventory.md`.
- [ ] **C6 — the books'
      subclasses, feats and backgrounds** as data with summaries. In progress: Tasks 2, 3, 4 and 8
      (records with source and summary, always-prepared spells, lazy book sets with a copy check,
      book tiles and the Books filter) done 2026-12-05; Tasks 1, 5, 6, 7 wait for the PHB 2024 and
      Heroes of Faerûn PDFs. Plan `2026-12-05-character-c6-books.md`. **C7 — 2014 content and mixing
      rule sets** (option 1b). Order and scope per the spec §9.

### Code quality

A complexity analysis (ESLint `complexity`, 2026-10-26) found 62 functions above 10 and an
`onload` of 587 lines.

- [x] Quality review of everything since B1, with fixes (2026-10-26).
- [x] Stylesheet split into one file per view under `styles/`.
- [x] Step 1: tension rules and faction discovery split by rule and step.
- [x] Step 4: one registration per module under `src/obsidian/register/`; `main.ts` 42 lines.
- [x] Step 5: complexity (20) and function length (150) as lint warnings.
- [x] Steps 2 and 3, as phase Q2 (2026-12-05, plan `2026-12-05-code-quality-q2.md`): `derive`,
      `collect`, `slotsAt`, `checkRules`, the importers, the text readers, the popover, NPC
      preview, dice stage and the larger views in named steps and tables, each pinned by
      characterisation tests first. Complexity 18 and 120 lines per function are now lint errors
      in the plugin and both packages; lint has no warnings.

### Not placed yet

- **GM gate:** `[!gm]` callouts with `revealed:`, hidden comments, which notes the players have
  met, a player export. The faction model already separates secrets (`secret_relations`, Public
  mode by default).
- **Player sync:** a separate vault and server instance, since every sync token sees the whole
  vault. Server setups belong in the HomeServer repository, not here.

### Before the community directory

- [x] First GitHub release, 0.1.0 (2026-10-26), built by `.github/workflows/release.yml`.
- [x] Obsidian's current plugin guidelines and submission checklist (audit in the D1 plan).
- [ ] The plugin's name against Wizards of the Coast's trademark rules.
- [ ] A release mirror repository with `manifest.json` at its root, pushed by CI.

---

## Daggerheart plugin (planned)

Game-master tools for Daggerheart, as a plugin of its own under `plugins/` with its own version and
releases. Planned modules: factions and the session log, adversaries and environments, combat and
encounters, dice and domain cards. Research is done; the design has not started and no code
exists. Each phase will get a design section, a plan and a check in Obsidian, as for
dnd5e-byLokianer.

### Findings

- **Licence.** Daggerheart's SRD 1.0 is Public Game Content under the Darrington Press Community
  Gaming License (DPCGL): free to use without fees, our own code stays MIT, but only SRD content
  (nothing exclusive to the rulebook, no card art or logos) and with the licence's copyright notice.
  The full licence text still has to be read (it is not reachable from cloud sessions), above all
  on the use of "Daggerheart" in a product name and on translations.
- **Existing Obsidian plugins.**
  - BeastVault: SRD adversaries and environments in a `daggerheart` YAML code block (`tier`,
    `difficulty`, `hp`, `stress`, `thresholds`, `attack`, `features` with uses and countdowns),
    HP and stress tracking, battle points, Fantasy Statblocks layouts.
  - DaggerForge: adversaries and environments, own content, trackers, dice, a battle calculator.
  - daggerheart-tracker: a combat tracker reading Fantasy Statblocks creatures.
  - None offers factions, a session log with loot or a dice stage; this plugin would add those and
    read BeastVault's blocks where possible.
- **Data sources.** SRD 1.0 as Markdown (one file per adversary and per domain card) and as JSON,
  both published under the DPCGL; to be verified against the SRD before use.

### Phases

- [ ] **H0 — Preparation:** read the DPCGL in full; decide the name; choose and verify the data
      source; try the existing plugins and fix the compatibility targets.
- [ ] **H1 — Shared packages:** move the faction model, the session log and the dice engine into
      `packages/` for both plugins, with dnd5e-byLokianer's tests unchanged; decide whether a
      shared UI package (the dice stage) is allowed.
- [ ] **H2 — Skeleton:** the plugin with factions and the session log, settings, English and
      German, an example campaign.
- [ ] **H3 — Adversaries and environments:** SRD data, a tab, stat blocks in notes with HP and
      stress slots, thresholds, features and countdowns; own adversaries, a builder, import.
- [ ] **H4 — Dice:** duality dice (2d12 Hope and Fear, doubles critical), advantage as a d6, the
      stage, rollable tables, rolls from stat blocks.
- [ ] **H5 — Combat and encounters:** the spotlight and the GM's Fear, HP and stress, damage
      thresholds, countdowns, the fight in the encounter note, an encounter builder with Battle
      Points.
- [ ] **H6 — Domain cards:** the nine SRD domains as a tab, own cards, a builder.
- [ ] **H7 — Release:** documentation, project page, the release workflow for a second plugin.

### Open questions

- Name and id, subject to the licence.
- German: the interface only, or the SRD texts as well.
- Stat block format: BeastVault's `daggerheart` block, or an own block with a converter.
- Characters (sheets, Hope, stress, armour): out of scope, or a later module.

---

## Repository

- [x] Rules (`CLAUDE.md`), the private vault git-ignored and guarded by a `pre-push` hook.
- [x] pnpm workspace, shared `packages/session`, example vault `examples/vault/`.
- [x] CI on Linux, macOS and Windows: format, lint, typecheck, tests, build.
- [x] Hooks: `pre-commit` (format), `commit-msg` (no attribution lines), `pre-push` (no vault).
- [x] Project page on GitHub Pages: an overview and one page per plugin; screenshots kept in each
      plugin's `screenshots/`.
- [x] Release workflow: started by hand or by a tag `<id>-<version>`; checks, builds and publishes
      a ZIP with `main.js`, `manifest.json` and `styles.css`.
- [ ] Generalise the release and Pages workflows when the second plugin arrives.

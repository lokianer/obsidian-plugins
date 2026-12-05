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
- **C5**, character builder, inventory: **in progress**. Plan
  `docs/superpowers/plans/2026-12-05-character-c5-inventory.md` (`c244e84`). Its 15 calls were
  approved by the controller.

## Where to continue

1. **C5: continue.**
   - The ledger is `.superpowers/sdd/2026-12-05-character-c5-inventory/progress.md`. It is
     git-ignored, so a cloud session uses `git log` and this file.
   - Task 1 (gear data, `521185e`) is built; its task review is pending.
   - Then Tasks 2-8, the final review, push.
2. **The maintainer's check in Obsidian.** Run `pnpm --filter dnd5e-bylokianer install-example`.
   - **C4, the sheet** (Wren, Sable, Corin, Orrin):
     - hit points through the dialog (Damage, Heal, Temporary);
     - conditions as pills; exhaustion lowers the rolls, not the ability modifiers;
     - death-save ticks at 0 HP;
     - slot and resource dots; Heroic Inspiration;
     - Short rest (Hit Point Dice rolled in the dialog) and Long rest (with Corin's spell change);
     - Level up raises the current hit points with the maximum.
   - **C4, the Battle tab:**
     - a character's hit points, temporary hit points, conditions, death saves and exhaustion follow
       the fight;
     - a fight writes only what changed;
     - Start reads the notes as they are now;
     - an edit in the note reaches a running fight.
     - Only Obsidian can show one case: a late, duplicate change event re-reading an older value while
       a newer write is still in flight.
   - **K5:**
     - 2025 monsters in the Monster Manual tab, with German names from the official SRD 5.2.1;
     - in the encounter builder a 2014 and a 2025 twin show a rule-set pill, and the Rule set
       setting's version comes first;
     - a 2025 monster joins a fight with its printed initiative, also from a note made with "Make
       note".
3. **Still waiting for the check from earlier:** C1-C3, K1-K4, V4-V6. Release 0.2.0 only after the
   maintainer's go-ahead.

## Rulings made without the maintainer (please look at these)

- **C4:**
  - The Battle tab writes a note as a diff of the changed fields, and re-reads the notes at Start and
    when a C4 fight is restored. This was the final review's critical finding.
  - Level up raises `hp_current` by the rise of the maximum, and removing a level clamps it. The
    final reviewer had declined to judge this.
  - Heroic Inspiration on a long rest goes only to 2024 humans.
  - German terms follow the German SRD 5.2.1 data: Trefferpunktewürfel, Misserfolge, Heldische
    Inspiration, W20-Prüfungen, Waffenbeherrschung.
- **K5:**
  - A 2025 monster carries its official SRD 5.2.1 German name; the plan had said SRD 5.1 first. For
    the same reason the SRD 5.1 Octopus and Giant Octopus are now "Oktopus" and "Riesenoktopus", and
    "Krake" now finds the Kraken.
  - Missing blocks were added by hand from page images (seven in all); the index's 503 names are all
    matched.
  - Values printed in the book that do not fit their own numbers are kept as printed, with a note:
    Ancient White Dragon Cha 14 with +4, and five initiatives.
- **C5:** the plan's 15 calls were approved as written. They include:
  - full SRD 5.2.1 item texts in English and German, which adds about 0.5 MB to `main.js`;
  - attunement at most 3, or 4 for a Thief from level 13;
  - starting equipment (option A or B) replacing the New character dialog's armour and weapon pickers.

## Open questions for the maintainer

- At the end of 2026-12-04 the maintainer wrote "Wenn du alles fertig hast, müssen wir leider was
  machen, aber melde dich dann" ("when you're done with everything, there's unfortunately something
  we need to do; tell me then"). It is still unknown what that is.
- Official German titles for EEPC, SCAG, GGR, AI and EGW (English for now).
- Encode Thoughts (Ravnica): the book prints no class list; the catalogue guesses one.
- Missing copies: Mordenkainen's Tome of Foes, and a complete The Book of Many Things.

## State of the working tree

- `main`, pushed up to and including this handoff's commit. C5 Task 1 (`521185e`) is in it; its task
  review comes next.
- The private `Obsidian Plugins Vault/` is git-ignored. Its daily note of 2026-12-05 carries the
  story of the night.
- **Private, outside the repository:**
  - `D:\03 Projekte\Code\Loki\dnd5e-library\work\`: dumps, batches, `norm/`, page renders,
    `mm25-ledger.md`, `mm25-reconcile.md`, and the C5 work under `c5/`.
  - The library note "Monster Manual (2025) - Monsters.md" (503 monsters).
  - The book PDFs stay in the maintainer's Downloads.

## Done this session

- **rules:**
  - The play model (`play.ts`): damage with critical hits at 0, healing, temporary hit points, death
    saves, `isDead`, `shortRest`, `longRest`.
  - Rest data, `restOptions` and the `rested` snapshot.
  - SRD 5.2.1 adventuring gear, packs, ammunition and focuses, plus cost and weight for armour,
    weapons and tools (C5 Task 1).
- **Plugin, C4:**
  - `character/play-note.ts` (play keys, `writeRest`).
  - `battle/note-sync.ts` and diff writes from the Battle tab; `battle/conditions.ts`.
  - The sheet's play strip and the hit points dialog.
  - The rest dialogs `obsidian/rest.ts`.
  - Level writes keep `hp_current` in step.
- **Plugin, K5:**
  - Key `mm25`, 503 monsters, 1,209 catalogue monsters in all.
  - `initiative` as a fact and as a stat block key.
  - The 2024 OCR extractor with number checks; the check script accepts blocks that have only
    reactions.
  - German names from `srd52-monster-names.json` (CC-BY, credited in the README).
  - A shared `rulesPill` helper, used by the Monster Manual tab, the Spellbook and the encounter
    builder.
- **Example vault:** play state on Wren, Sable, Corin (Second Wind spent, a long-rest spell snapshot)
  and Orrin; Home.md rows "Play state", "Rests" and "Hit points in a fight".

## Deferred minors (none blocks)

- **C4:**
  - Adopting a note change measures against two maxima.
  - A C4 note whose play keys were all cleared by hand restores like a pre-C4 fight.
  - Re-choosing an earlier level only clamps `hp_current`.
  - The hit points dialog has no critical-hit option.
  - A rolled Hit Point Die cannot be taken back.
  - Some Notices have no test.
- **K5:**
  - German names of one creature differ between 2014 and 2025 (official terms differ).
  - The extractor's minors: importing the script runs its CLI, `anchors()` runs twice, a form-feed
    `^`, and the loose `/printed so/i`.
  - The Monster Manual tab renders every row on each filter change (about 1,543 rows; measure on a
    phone before a release).
  - About 930 KB of eager catalogue data in `main.js` (roadmap item 5, lazy loading).

## Verification

- **C4:**
  - Every task was reviewed. Tasks 2, 4, 6 and 7 had one fix round, Task 5 had two.
  - The final review found 1 critical, 1 important and 11 minor issues. They were fixed in one pass
    (`76dd89d`), each with a test that failed first.
- **K5:**
  - Every block was checked against page images; the index's 503 names are matched.
  - The final review found 0 critical issues and 1 important one, fixed in `51f6e4e`. Its own
    eight-word check found 0 shared runs in all 503 summaries.
- **Controller, `pnpm check` on HEAD in a clean worktree:** exit 0, `format:check` exit 0; rules
  184, plugin 642, session 15.

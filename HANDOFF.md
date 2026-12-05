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

2026-12-05, local, late at night. Two phases ran in parallel, both subagent-driven with a review per
task:

- **C4**, character builder: play state. Plan
  `docs/superpowers/plans/2026-12-05-character-c4-play-state.md`.
- **K5**, catalogues: the 2025 Monster Manual. Plan
  `docs/superpowers/plans/2026-12-05-catalogue-k5-monster-manual-2025.md`.

C4 and K5 are built. Every commit listed below passed `pnpm check` when it was made. The final
reviews are still open.

## Where to continue

1. **C4: final review and push.**
   - The ledger is `.superpowers/sdd/2026-12-05-character-c4-play-state/progress.md`. It is
     git-ignored, so it exists only on the maintainer's machine; a cloud session uses this file.
   - Tasks 1-8 are built. Task 8 (example vault, docs) is committed as
     `docs(dnd5e): character builder C4`. The Task 7 fix round (`fix(dnd5e): rest dialogs review
fixes`) may still be running or uncommitted; check `git log` and `git status`, and redo it from
     the plan if it is missing.
   - Then:
     - run the final review of the whole phase (`git diff fbd8bbe..HEAD`, C4 files) on the most
       capable model;
     - do one fix pass;
     - run `pnpm check`;
     - push.
2. **K5: final review and push.**
   - The ledger is `.superpowers/sdd/2026-12-05-catalogue-k5-monster-manual-2025/progress.md`.
   - Built and committed: `494c640` (book key), `711174e` (extractor), `228ee64` (initiative),
     `7e513d7` (503 monsters), `8df2d86` (German names from SRD 5.2.1) and `docs(dnd5e): catalogue K5`.
   - The work files stay in `D:/03 Projekte/Code/Loki/dnd5e-library/work/`; the library note is
     "Monster Manual (2025) - Monsters.md".
   - Then: run the final review of the phase on the most capable model, do one fix pass, run
     `pnpm check`, push.
3. **The maintainer's check in Obsidian**, after the push: run
   `pnpm --filter dnd5e-bylokianer install-example`, then check the following.
   - **Sheet** (Wren, Sable, Corin, Orrin):
     - hit points through the dialog (Damage, Heal, Temporary);
     - conditions as pills; exhaustion (rolls lowered, the ability modifier unchanged);
     - death-save ticks at 0 HP;
     - slot and resource dots; Heroic Inspiration;
     - Short rest (Hit Point Dice rolled in the dialog) and Long rest (with the spell change).
   - **Battle tab:** a character's hit points follow a fight, and an edit in the note reaches the
     fight. One case can only be checked in Obsidian: a late, duplicate change event that re-reads
     an older value while a newer write is still in flight.
   - **K5:** 2025 monsters in the Monster Manual tab, joining a fight with their printed initiative.
4. **Still waiting for the check from earlier:** C1-C3, K1-K4, V4-V6. Release 0.2.0 only after the
   maintainer's go-ahead.

## Open questions for the maintainer

- At the end of the 2026-12-04 session the maintainer wrote "Wenn du alles fertig hast, müssen wir
  leider was machen, aber melde dich dann" ("When you're done with everything, unfortunately there's
  something we need to do; get back to me then"). It is still unknown what that is; ask once C4 and
  K5 are pushed.
- Official German titles for EEPC, SCAG, GGR, AI and EGW (English for now).
- Encode Thoughts (Ravnica): the book prints no class list; the catalogue guesses one.
- Missing copies: Mordenkainen's Tome of Foes, and a complete The Book of Many Things.

## State of the working tree

- `main`. The commits after `fbd8bbe` are **not pushed** unless this handoff's own commit was pushed
  with them; check `git status -sb`.
- Agents may have left uncommitted work, see "Where to continue": the Task 7 fix.
- **Private, outside the repository:**
  - `D:\03 Projekte\Code\Loki\dnd5e-library\work\` holds dumps, batches, `norm/`, page renders at
    150 dpi under `mm25-pages/`, and the instructions `INSTRUCTIONS-monsters.md` (extended for mm25).
  - The book PDFs stay in the maintainer's Downloads.

## Done this session

- **C4, Task 8:** the example characters carry play state (Wren, Sable, Corin, Orrin), three rows in
  `examples/vault/Home.md` (Play state, Rests, Hit points in a fight), a test in
  `character-note.test.ts` that the notes derive cleanly and the spent counts fit the characters,
  and the README, CHANGELOG, DECISIONS ("Character builder C4"), ROADMAP and CLAUDE.md.

- **rules:**
  - The play model (`play.ts`: `takeDamage` with critical hits at 0, `healVitals`, `gainTemp`,
    `logDeathSave`, `shortRest`, `longRest`).
  - Rest data (`Resource.shortRegain`, `Choice.rest`, `Sheet.hitDice`).
  - `restOptions` and the `rested` snapshot.
  - A shared `slotsAt()`.
- **Plugin:**
  - `character/play-note.ts`: play keys in the note; neutral values are removed, and a malformed
    `rest_choices` is reported and left untouched.
  - `battle/note-sync.ts`: own writes are told apart from outside changes, the sync resets per
    fight, and a failed write is retried. Only notes with `type: character` are written.
  - The sheet's play strip (`hp-modal.ts`, `sheet-play.ts`): every click computes its change from
    the current note, so a quick second click is not lost.
  - The rest dialogs (`obsidian/rest.ts`).
- **Catalogues:**
  - The `mm25` key.
  - `extract-monsters.mjs` reads the 2024 OCR and checks numbers against each other.
  - `SrdMonster.initiative`: `fromMonster` uses `m.initiative ?? modifier(dex)`.

## Decisions taken this session

- C4 note keys: `hp_current`, `hp_temp`, `spent`, `conditions`, `death_saves` (non-zero counts
  only), `exhaustion`, `heroic_inspiration`, `rest_choices`.
- German terms follow the official German SRD 5.2.1 data: Trefferpunktewürfel, Misserfolge,
  Heldische Inspiration, W20-Prüfungen, Waffenbeherrschung.
- K5:
  - every 2025 Monster Manual monster becomes an `mm25` entry, because the plugin ships only SRD 5.1
    monsters;
  - nothing is merged across rule sets;
  - initiative is a fact.
- The three blocks the extractor missed (PDF pages 90, 185, 200) were added by hand instead of
  widening its anchor.

## Deferred minors (none blocks)

- **C4:**
  - The hit points dialog has no critical-hit option.
  - The Notice on a failed sheet write has no test.
  - `register/battle.ts`'s `changed` registration has no unit test.
  - A rolled Hit Point Die cannot be taken back in the dialog.
  - Every non-spell long-rest choice is labelled "Weapon mastery" (true for the current SRD data).
- **K5 extractor:**
  - importing the script runs its CLI;
  - `anchors()` runs twice;
  - `^` does not match straight after a form feed;
  - the `/printed so/i` regex is too loose.

## Verification

- **C4:** every task was reviewed.
  - Tasks 2, 4 and 6 had one fix round each, Task 5 had two, and Task 7's was still running.
  - The Task 5 store tests were checked by putting the old bugs back; the tests failed.
  - Screenshots of the sheet and the rest dialogs: dark 1100 px, light German 900 px, 380 px.
  - Last full run, after Task 7: `pnpm check` exit 0 (rules 173, plugin 616, session 15).
- **K5:**
  - Tasks 1-3 committed.
  - The Task 2 review approved the extractor once the missed blocks were handled.
  - Task 3: `pnpm check` exit 0 (plugin 602).
  - Task 4: 503 monsters built, check script 0 problems (504 entries), eight-word copy check clean in
    English and German, ten random entries compared with page images; review fix for 62 German
    names. Clean-worktree `pnpm check` exit 0 (plugin 627, rules 173, session 15).
  - Task 5: docs only.

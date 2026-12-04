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

2026-12-04, local. Two phases ran in parallel, both subagent-driven with a review per task and a
final review on the most capable model:

- **C3**, character builder: level up, re-choosing a level, replacements, multiclassing, the
  wizard's spellbook. Plan `docs/superpowers/plans/2026-12-04-character-c3-level-up.md`.
- **K4**, catalogues: spells and monsters of ten more 2014 books. Plan
  `docs/superpowers/plans/2026-12-04-catalogue-k4-more-books.md`.

Everything is committed on `main` and pushed.

## Where to continue

1. **Check C3 in Obsidian.** Run `pnpm --filter dnd5e-bylokianer install-example`, then open the
   example vault.
   - Open [[Sable Thorn]] and use **Level up** on the Levels tab. Expected:
     - class tiles, with the character's classes first; a class she does not qualify for shows
       "Needs <Ability> 13";
     - hit points: average, Roll or a typed number;
     - the new choices, and a "Replace one" row for the choices that may be swapped;
     - a preview of what changes (hit points, proficiency bonus, spell slots);
     - Save writes one new `levels` entry.
   - **Choose again** on a middle level keeps later levels. A later value that lost its ground is
     reported for its level and stays in the note.
   - **Remove** asks first and takes the last level away.
   - [[Corin Vale]] (fighter 2 / wizard 1) shows the spellbook. The Spells tab groups spells by
     class.
2. **Check K4.**
   - The Spellbook and the Monster Manual list the new books.
   - Library notes for the new books are in `D:\03 Projekte\Code\Loki\dnd5e-library\`.
   - Values read from low-resolution page images need a human check. They are listed in
     `plugins/dnd5e-bylokianer/DECISIONS.md`, section "Catalogues K4": Glory of Giants' Stone Giant
     of Evil Earth (AC 20, Athletics +14), the Gigant's size, Fizban's scarab stat lines.
3. **Still waiting for the check from earlier:** C1, C1b and C2, V4-V6, K1-K3. Release 0.2.0 only
   after the maintainer's go-ahead.
4. **Next phases:**
   - C4: rests and resources on the sheet, including the long-rest change of prepared spells.
   - A K5 for the 2025 Monster Manual. The PDF is in the maintainer's Downloads, with a text layer;
     it needs its own plan.

## Open questions for the maintainer

- **Book filter and reprints (K4 review M8):** the filter matches only the book an entry sits under.
  Picking Volo's shows 6 of its 123 monsters, and Elemental Evil and Sword Coast do not appear at
  all. Should the filter match `reprints` too?
- **Library text of an older print (K4 M4):** a card shows the newest book's facts with an older
  book's library text when only that note exists, for example the Catapult range or Alhoon's hit
  points. Should the card say "text from <book>"?
- Official German titles for EEPC, SCAG, GGR, AI and EGW (English for now).
- Encode Thoughts (Ravnica): the book prints no class list. The catalogue guesses
  bard/sorcerer/warlock/wizard.
- Missing copies: Mordenkainen's Tome of Foes, and a complete The Book of Many Things (the supplied
  copy has no bestiary or spells).

## State of the working tree

`main`, clean apart from local Obsidian state. Everything is pushed.

The work folders under `.superpowers/sdd/` are git-ignored; they are deleted once the reviews are
closed.

**Private, outside the repository:**

- `D:\03 Projekte\Code\Loki\dnd5e-library\work\` holds dumps, batches, cleaned files, page renders
  and verify scripts.
- The library notes sit next to it.
- The book PDFs stay in the maintainer's Downloads.

## Done this session

- **rules:**
  - Multiclass prerequisites (`multiclassBlockers`; the fighter needs Str or Dex 13).
  - Replacements `replace: { key: [old, new] }` per level entry on 17 choices marked
    `replace: 'level'`. An invalid or empty pair is reported and the old value kept.
  - `levelOptions` for a later level: swaps, spells already taken, prerequisites in the same entry,
    a feat's level at that entry.
  - The wizard's spellbook: `spellbook` choice, 6 then +2 per level, prepared spells from the book
    as it stood.
- **Plugin:**
  - The level model `src/character/level-up.ts`.
  - The **Level up** dialog `src/obsidian/level-up.ts`, with the shared slot drawing
    `choice-slots.ts` and `styles/level-up.css`.
  - The Levels tab buttons, the Spells tab grouped by class, the command `level-up`.
- **Catalogues:**
  - Ten book keys in publication order; the newest book keeps a reprint, and spells carry
    `reprints`.
  - 599 spells and 706 monsters. A reprint renamed by a newer book (Volo's school mages → MPMM
    "… Wizard") merges under the newer name.
  - A test forbids a name twice per rule set.
- **Example vault:** Corin Vale (human soldier, fighter 2 / wizard 1). Sable swaps an invocation at
  level 5. Home.md rows "Level up", "Multiclassing", "Replacing a choice".

## Decisions taken this session

In `plugins/dnd5e-bylokianer/DECISIONS.md`:

- **"Character builder C3":**
  - replacements as `[old, new]` per entry;
  - multiclass checks on the scores before the level;
  - the spellbook;
  - a `later:<n>` problem warns without blocking when re-choosing;
  - long-rest changes come in C4, filters in C6;
  - older wizard notes without a book now report it as missing.
- **"Catalogues K4":** publication order and newest wins; vehicles left out; Glory of Giants read
  from page images; dunamancy spells listed for the wizard.

## Deferred minors (none blocks)

- **C3:**
  - The Levels tab does not show a level's replacement.
  - A hand-edited spell swap outside the class list or above the slot level is not reported (as
    with ordinary spell choices).
  - Ability names are hard-coded in `obsidian/level-up.ts`.
  - The Level up button counts levels from the last render; the write guard still holds.
  - `multiclassBlockers` runs a full derive per class on every redraw.
  - The register wiring (stale-write Notice, confirm before Remove) has no test.
  - Options are shown as pills, not tiles.
- **K4:**
  - "Small or Medium" NPCs of Ravnica are stored as Small.
  - `MONSTER_SOURCES` is kept by hand.
- **Older phases:** C1/C1b/C2 minors as listed in the previous handoff (in git history, `51aa216`).

## Verification

- **C3:** tasks 2, 3, 4 and 6 had one fix round each. The final review found no critical and five
  important issues, fixed in one pass (`cf321a8`, `66107d4`, each with a test that failed first):
  - a prerequisite option can no longer be swapped away;
  - `derive` reports an option that lost its prerequisite or sits below its level, and a chosen
    skill, tool or language that comes from elsewhere;
  - expertise counts only on a proficient skill, so Choose again and Create work for bards and
    rogues;
  - a slot with no possible option is dropped;
  - Corin picks History instead of Athletics.

  `derive` is now stricter on hand-written notes. Screenshots of the dialog: dark 1100 px, light
  German 900 px, 380 px. `pnpm check` exit 0, run by the controller: rules 134, plugin 535,
  session 15.

- **K4:**
  - Check scripts clean, including the eight-word copy check.
  - The final review found no book text in the repository. Its one important issue (renamed
    reprints shown twice) is fixed with a test.
- **Slip:** a K4 fix was pushed with a red typecheck; `1602b1d` repaired it minutes later.

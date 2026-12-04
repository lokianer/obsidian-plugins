# Character Builder C3 — Level Up, Re-choose, Multiclassing — Implementation Plan

**Status:** built 2026-12-04 (Tasks 1-7), awaiting the maintainer's check in Obsidian.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A built character gains a level in a dialog (any class it qualifies for), any level's
choices can be chosen again, the last level can be removed, and spells, invocations and cantrips
can be replaced on level-up as the 2024 rules allow; the wizard gets a spellbook.

**Architecture:** The engine (`packages/rules`) learns multiclass prerequisites, per-level
replacements (`replace` in a level entry), the wizard's spellbook and the C2 leftovers of
`levelOptions` (same-entry prerequisites, a feat's level at the entry, spells already taken). The
plugin gets a pure level model (`src/character/level-up.ts`: the draft of one level entry, the
character with it, its problems, the before → after numbers, the frontmatter edit) and one dialog
(`LevelUpModal`) for both levelling up and re-choosing, sharing the choice drawing with the New
character dialog.

**Tech Stack:** TypeScript, Vitest, Obsidian API (`Modal`, `processFrontMatter`).

**Spec:** `docs/superpowers/specs/2026-11-20-character-builder-design.md` (§8 "Level up", §9 row
C3 "Level up, re-choose a level, multiclassing"); decisions in `plugins/dnd5e-bylokianer/DECISIONS.md`
("choices that grow with the level", "Character builder C2": swapping, re-choosing and spell
de-duplication are C3).

## Global Constraints

- Repository rules (CLAUDE.md): `processFrontMatter` for every frontmatter write; no `innerHTML`;
  events registered; Obsidian CSS variables only; text at least 16 px; dark theme first; mobile
  (`isDesktopOnly: false`); no default hotkeys; English ids, keys and values, German only in the UI
  (`i18n/strings.ts`, both languages).
- No book text in the repository, the example vault, fixtures, commits or logs. Only SRD 5.2.1
  data (CC-BY-4.0).
- Choices that grow with the level stay stored per level as the increment (DECISIONS 2026-11-21);
  the character's choice is the union over its entries, now with each entry's replacement applied
  in order.
- Only 2024 in the dialogs until C7 (DECISIONS C2). A 2014 note gets no Level up button.
- A note's choices are never dropped silently: a value that became invalid stays in the note and
  is reported ("choose again"), as C2's `draftProblems` does.
- Commits: Conventional Commits with a scope, body what/why/left out, no attribution lines, never
  bypass hooks; `pnpm format` and `pnpm check` before every commit.

## Review Focus

1. **Re-choosing a middle level** (the subclass at level 3 of a level-5 character, or Pact of the
   Blade with Thirsting Blade chosen at level 5): the later entries keep their values; those that
   lost their ground are reported for their level, nothing is deleted. Test in Task 5.
2. **Removing the last level** that held the subclass, a replacement or a feat: the note equals the
   character before that level was added. Test in Task 5.
3. **Multiclass prerequisites against the right scores:** the scores before the new level (an
   increase chosen in the same entry does not count), the fighter's Strength _or_ Dexterity, every
   current class's prerequisite too. Test in Task 1.
4. **A hand-edited replacement** (`replace` naming a value the character never had, or a value not
   allowed): reported, never thrown, the sheet still draws. Test in Task 2.
5. **A note changed while the dialog is open** (another level added elsewhere, a double click on
   Save): the write refuses when the note's level count is not the one the dialog started from, and
   the button is guarded. Test in Task 5 (`applyLevel` refuses) and Task 6 (busy guard).

---

### Task 1: Multiclass prerequisites

**Files:**

- Modify: `packages/rules/src/model.ts` (`ClassDef.multiclass.anyOf?: boolean`),
  `packages/rules/data/srd-5.2.1/classes.json` (fighter: `requires: { str: 13, dex: 13 }, anyOf: true`)
- Create: `packages/rules/src/multiclass.ts`; export from `index.ts`
- Modify: `packages/rules/src/derive.ts` (the `level <n>: multiclass <class>` code, Step 3)
- Test: `packages/rules/test/multiclass.test.ts`

**Interfaces:**

- Produces: `multiclassBlockers(character: Character, rules: Rules, classId: string): Ability[]` —
  the abilities whose score (before a new level: base plus every increase the character has now)
  is below 13 for the new class or for any class the character already has. Empty when it may take
  the class; empty when `classId` is the only class (no multiclassing). With `anyOf`, a class is met
  when one listed ability reaches its number; its blockers are then all its listed abilities.

- [ ] **Step 1: Tests** in `multiclass.test.ts`:
  - a bard (Cha 16) with Int 12 → `multiclassBlockers(c, rules, 'wizard')` is `['int']`;
  - Int 13 → `[]`;
  - a bard whose final Cha is 12 → `['cha']` for any other class (the current class's own
    prerequisite);
  - fighter with Str 8, Dex 14 → `[]`; Str 8, Dex 12 → `['str', 'dex']`;
  - monk needs Dex and Wis: Dex 14, Wis 12 → `['wis']`;
  - the score includes the background's increase (Wren's Cha) and an earlier level's ability feat;
  - `multiclassBlockers(c, rules, <its own class>)` is `[]` whatever the scores.
- [ ] **Step 2:** Run `pnpm --filter @obsidian-plugins/rules test multiclass`; expected FAIL (no
      module).
- [ ] **Step 3:** Implement with `derive(character, rules).abilities` for the scores. Add to `derive`'s
      `missing` the code `level <n>: multiclass <class>` for an entry whose class the character did
      not qualify for when it took it (derive the character truncated to the entries before `n`;
      only for entries of a class not taken before). Test that too (a note with wizard at level 2 and
      Int 10 reports `level 2: multiclass wizard`).
- [ ] **Step 4:** Tests green, `pnpm check`; commit `feat(rules): multiclass prerequisites`.

### Task 2: Replacements on level-up

The 2024 rules let a character replace one value of some choices when it gains a level in the
class (a cantrip, a bard's, sorcerer's or warlock's spell, an invocation, a Metamagic option, the
fighter's fighting style, a Mystic Arcanum spell). Choices changed on a long rest (prepared spells
of cleric, druid, paladin, ranger and wizard; weapon mastery) are C4's.

**Files:**

- Modify: `packages/rules/src/model.ts` (`Choice.replace?: 'level'`), `character.ts`
  (`LevelEntry.replace?: Record<string, [string, string]>` — by choice key, `[old, new]`, at most one
  per key and entry), `collect.ts`, `derive.ts`, `check.ts`
- Modify: `packages/rules/data/srd-5.2.1/classes.json` (and `feats.json` for the fighting-style
  choice if it lives there): `replace: 'level'` on every choice whose feature's English text says it
  can be replaced when the character gains a level in the class
- Modify: `plugins/dnd5e-bylokianer/src/character/note.ts` (`readLevel` reads `replace`: an object
  of two-string lists, anything else skipped)
- Test: `packages/rules/test/derive.test.ts`, `srd52.test.ts`,
  `plugins/dnd5e-bylokianer/test/character-note.test.ts`

**Interfaces:**

- Produces: `LevelEntry.replace`; `growingValues(…)` entries carry `replaced?: [string, string]`;
  a new export `heldValues(character, owner, feature, choice): string[]` — the values held after the
  last entry, replacements applied in order (union of increments; at each entry first remove `old`,
  then add `new` and the entry's values). Used by `derive`, `collect` and `levelOptions`.
- A replacement is valid when the choice has `replace: 'level'`, the entry is of the owning class
  and at a class level above the feature's, `old` is held before the entry and `new` is neither
  held nor chosen in the entry. An invalid one is ignored for the values and reported in `missing`
  as `level <n>: replace <key>`.

- [ ] **Step 1: Data test** in `srd52.test.ts`: every choice with `replace: 'level'` belongs to a
      feature whose `text.en` matches `/gain a \w+ level, you can replace/i` (or the fighting-style
      wording), and every class feature whose text matches that pattern has at least one choice with
      `replace: 'level'`. Run; FAIL.
- [ ] **Step 2:** Mark the data. The implementer reads each matching text; a text that names the
      choice ambiguously gets a ledger note.
- [ ] **Step 3: Engine tests** in `derive.test.ts` with Sable Thorn's shape (warlock 5):
  - level 5 entry `replace: { 'warlock-eldritch-invocations/invocations': ['armor-of-shadows', 'devils-sight'] }`
    → the sheet's features include Devil's Sight, not Armor of Shadows; no `missing`;
  - the count stays met (the replacement keeps the size);
  - `old` not held → `missing` has `level 5: replace warlock-eldritch-invocations/invocations`, the
    values are unchanged;
  - a replacement on a choice without `replace` (skills) → reported, ignored;
  - a replaced cantrip leaves `Spellcasting.known` without the old and with the new id.
- [ ] **Step 4:** Implement (`heldValues` in `collect.ts`; `collect` places options from it, `derive`
      counts from it). Note test: `readCharacter` keeps
      `replace: { 'a/b': ['x', 'y'] }` and drops `replace: { 'a/b': 'x' }`.
- [ ] **Step 5:** Tests green, `pnpm check`; commit `feat(rules): replacing a choice on level-up`.

### Task 3: `levelOptions` for a later level

**Files:**

- Modify: `packages/rules/src/options.ts`
- Test: `packages/rules/test/options.test.ts`

**Interfaces:**

- Produces on `ChoiceSlot`:
  - `replace?: { held: string[]; chosen: [string, string] | null }` — for a choice with
    `replace: 'level'` at an entry that may replace (Task 2's rule): the values held before the
    entry and the entry's current replacement;
  - `spells.taken: string[]` — the ids of the same spell list the character holds in other slots
    and entries (after replacements), so the dialog hides them; the slot's own `chosen` are not in it.
- Changes:
  - an option's `requires.option` is met by an option held before the entry **or chosen in the same
    entry** (in this slot or another);
  - a feat's `requires.level` is compared with the character level at the entry (`at`), not the
    final level.

- [ ] **Step 1: Tests:**
  - warlock 5 (Sable's shape), `levelOptions(c, rules, 5)`: Thirsting Blade is offered when the
    level-5 entry also holds Pact of the Blade, and not when it does not;
  - an invocation slot at level 5 has `replace.held` equal to the invocations of levels 1–4;
  - the level-1 slot has no `replace`;
  - a feat with `requires.level: 4` is not offered at `at = 1` of a level-8 character, offered at 4;
  - bard 3: the level-3 spell slot's `spells.taken` holds the level-1 and level-2 spells;
    `chosen` of the slot itself is not in `taken`.
- [ ] **Step 2:** Run, watch FAIL; implement; green; `pnpm check`; commit
      `feat(rules): level options for a later level`.

### Task 4: The wizard's spellbook

**Files:**

- Modify: `packages/rules/src/model.ts` (`Choice.gives` adds `'spellbook'`; `OptionSource` adds
  `{ book: string }` — the key of the spellbook choice; its options are the spells in the book),
  `character.ts` (`Spellcasting.book: string[]`), `derive.ts`, `options.ts` (`spells.from?: string[]`
  for a `book` source: the only ids allowed), `check.ts` (a `book` source names an existing choice
  of the same class)
- Modify: `packages/rules/data/srd-5.2.1/classes.json` (wizard: a `spellbook` choice on
  `wizard-spellcasting`, `gives: 'spellbook'`, `from: { spells: 'wizard', level: 'leveled' }`,
  `count: { byLevel: [6, 8, 10, …, 44] }` — 6 at level 1 and 2 more per level, as the SRD's
  Spellbook text says; `spells` becomes `from: { book: 'wizard-spellcasting/spellbook' }`)
- Test: `packages/rules/test/derive.test.ts`, `options.test.ts`, `srd52.test.ts`

- [ ] **Step 1: Tests:** a wizard 3 with 10 spellbook ids and 6 prepared ids from the book → no
      `missing`, `Spellcasting.book` has 10 ids, `known` the cantrips and the 6 prepared; a prepared id
      not in the book → `missing` (`level n: wizard-spellcasting/spells`); `levelOptions` of the
      prepared slot has `spells.from` equal to the book; the spellbook byLevel is
      `6 + 2 * (level - 1)` for every level (data test).
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`; commit
      `feat(rules): the wizard's spellbook`.

### Task 5: The level model in the plugin

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/character/level-up.ts`
- Modify: `plugins/dnd5e-bylokianer/src/character/draft.ts` (its `heldElsewhere` and the prune loop
  move to `level-up.ts` as shared helpers; `draft.ts` uses them; behaviour unchanged, its tests stay
  green)
- Test: `plugins/dnd5e-bylokianer/test/character-level.test.ts`

**Interfaces:**

- Produces:
  - `interface LevelDraft { class: string; hp: 'average' | number; choices: Record<string, string[]>; replace: Record<string, [string, string]> }`
  - `levelDraft(character: Character, at: number): LevelDraft` — the entry at `at` as a draft (for
    re-choosing), or, for `at = levels.length + 1`, a new one in the class of the last entry with
    `hp: 'average'`.
  - `withLevel(character: Character, draft: LevelDraft, at: number, rules: Rules): Character` — the
    character with the entry at `at` replaced (or appended), slots that no longer exist pruned from
    **that entry only** (the C2 prune loop, at most 8 passes).
  - `levelProblems(character: Character, draft: LevelDraft, at: number, rules: Rules): string[]` —
    stable codes: `class` (blockers from `multiclassBlockers`, or a class change of an entry that
    is not the last), `level-20`, `hp` (a number outside 1…hit die), `choice:<key>` (too few, held
    elsewhere, not qualified — a value whose prerequisite is another value of the same entry counts
    as qualified), `replace:<key>`, `later:<n>` (an entry after `at` that has a `missing` code once
    this draft is applied).
  - `levelChanges(before: Sheet, after: Sheet): { key: StringKey; before: string; after: string }[]` —
    the changed numbers: level, hit points, AC, proficiency bonus, initiative, spell slots per level,
    pact slots, each resource's uses, and every new feature name.
  - `applyLevel(fm: Record<string, unknown>, entry: LevelEntry, at: number, expected: number): boolean`
    — mutates `fm.levels` (replace at `at`, or append when `at = expected + 1`) and returns false,
    changing nothing, when `fm.levels` is not an array of length `expected`. The entry is written in
    the shape `characterNoteText` writes (no empty `choices`, no empty `replace`).
  - `removeLastLevel(fm: Record<string, unknown>, expected: number): boolean` — same guard.

- [ ] **Step 1: Tests:**
  - `levelDraft` of Wren at `levels.length + 1` is bard, `hp: 'average'`, no choices;
  - Sable 5 → 6 as warlock: `levelProblems` lists the open slots of warlock 6 (`choice:` codes),
    none after picking them;
  - Wren + wizard with Int below 13 → `class`;
  - Review Focus 1: Sable's level-2 entry re-chosen without Pact of the Blade while level 5 holds
    Thirsting Blade → `later:5`, and `withLevel` keeps level 5's values;
  - the same-entry prerequisite: Pact of the Blade and Thirsting Blade in one entry → no problem;
  - Review Focus 2: `withLevel` + `applyLevel` for level 6, then `removeLastLevel` → `fm.levels`
    deep-equals the original;
  - Review Focus 5: `applyLevel(fm, entry, 6, 4)` on a note with 5 levels → false, `fm` unchanged;
  - `levelChanges` of a level 4 → 5 bard: level, hit points, proficiency bonus +2 → +3, slots of
    level 3 appear;
  - a draft slot pruned when the class changes (the last entry from bard to wizard).
- [ ] **Step 2:** Run, FAIL; implement; the C2 draft tests stay green; `pnpm check`; commit
      `feat(dnd5e): the level model of the character builder`.

### Task 6: The Level up dialog

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/obsidian/choice-slots.ts` (the slot drawing moved out of
  `character-builder.ts`: tiles, pills, ability points, spells with search; plus the replacement
  row), `src/obsidian/level-up.ts` (`LevelUpModal`), `styles/level-up.css` (imported from
  `styles/index.css`)
- Modify: `src/obsidian/character-builder.ts` (uses `choice-slots.ts`; behaviour unchanged),
  `src/obsidian/character-sheet-view.ts` (Levels tab: **Level up** button, **Choose again** on
  every row, **Remove** on the last row behind the existing confirm dialog; Spells tab grouped by
  class, a wizard's spellbook listed apart), `src/obsidian/register/character.ts` (command
  `level-up` for the active built character note; the sheet's buttons call the same opener; writes
  through `processFrontMatter` with `applyLevel` / `removeLastLevel`, a Notice when they return
  false), `src/i18n/strings.ts` (en and de)
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (character sheet and level-up describes)

**Layout (call made here, open to correction):** like the New character dialog — form left,
preview card right (above the form when narrow), the Save button in the preview card. Form: the
class as tiles (the character's classes first; others with their blockers as the tile's second
line, e.g. "Needs Intelligence 13", not clickable); hit points (average with its number, roll,
or typed); "This level grants" (the new features' names, each opening its text); each slot as in
C2; a replaceable slot gets a row "Replace one" with the held values as pills and, once one is
picked, the options for the new one. Preview: the before → after list from `levelChanges`. Rule
set and book filters (spec §8) are left to C6, when there is more than one book. Re-choosing uses
the same dialog with the entry preloaded and the class fixed unless it is the last entry.

- [ ] **Step 1: Tests:**
  - Wren's sheet, Levels tab, has a **Level up** button, a **Choose again** per row and **Remove**
    only on the last row; a 2014 note has none of them;
  - opening the dialog for Wren 4 → 5 shows the bard tile selected, the other classes with
    blockers where her scores miss 13, the level-5 slots, and in the preview "Level 4 → 5";
  - Save is disabled while `levelProblems` is not empty and calls the write once on a double
    click (Review Focus 5);
  - Spells tab of a multiclass character (bard 1 / wizard 1 fixture) shows two groups.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`.
- [ ] **Step 3:** Screenshots from the scratchpad harness (dark 1100 px, light German 900 px,
      380 px): no clipped German text, the replacement row readable.
- [ ] **Step 4:** Commit `feat(dnd5e): the Level up dialog`.

### Task 7: Example vault, docs and the check

- [ ] Example vault: Sable Thorn gets a replacement at level 5 (an invocation swapped, built through
      `levelOptions`); a new note `Silverstadt/Party/Corin Vale.md` — human, soldier, fighter 2 /
      wizard 1 (Int 13 or more), the fighter's fighting style replaced at level 2, a spellbook of 6;
      no `missing`, no `unknown`. `Home.md` rows "Level up", "Multiclassing", "Replacing a choice".
      Counting tests updated for the seventh party member.
- [ ] Docs: plugin `README.md` (Level up, Choose again, Remove), `CHANGELOG.md`, `DECISIONS.md`
      ("Character builder C3": replacements as `[old, new]` per entry, long-rest changes in C4,
      the spellbook, multiclass checks on the scores before the level, filters in C6), `ROADMAP.md`
      (C3 built), `HANDOFF.md` (rewritten), the CLAUDE.md plugin table, vault Daily and Changelog.
- [ ] `pnpm format`, `pnpm check`, `pnpm --filter dnd5e-bylokianer install-example`; commit
      `docs(dnd5e): character builder C3`; push.
- [ ] Final whole-branch review on the most capable model; one fix pass.

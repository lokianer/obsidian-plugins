# Character Builder C4 — Play State — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review stop.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A character is played from its sheet: current, temporary and maximum hit points, spent
spell slots, Pact Magic slots, class resources and Hit Point Dice, short and long rests, conditions,
death saves, exhaustion and Heroic Inspiration, all in the note's frontmatter; a long rest may change
prepared spells (deferred from C3); the Battle tab reads a player character's hit points,
conditions and death saves from its note and writes every change back.

**Architecture:** The rules package gets a pure play model (`packages/rules/src/play.ts`: the
play state, the hit-point arithmetic, short and long rest) and the long-rest change of a choice as a
snapshot in the character (`rested`, applied by `heldSteps`; `restOptions` for the dialog). The
plugin gets one frontmatter adapter (`src/character/play-note.ts`: read leniently, write only what
changed, map a combatant both ways). The sheet edits through one operation
`(state) => state` applied inside `processFrontMatter`, so two writers never overwrite each other;
the Battle tab writes a player character's changes through and adopts the note's changes into a
running fight. The fight's own hit-point arithmetic moves to the rules package so sheet and tracker
share one.

**Tech Stack:** TypeScript, Vitest, happy-dom UI tests, Obsidian API (`Modal`, `processFrontMatter`,
`metadataCache.on('changed')`).

**Spec:** `docs/superpowers/specs/2026-11-20-character-builder-design.md` (§3 goals 4 and 5, §6 "play
state", §8 "Battle tab", §9 row C4, "Hit points in a fight (C4)" under "Calls made after the builder
check"); decisions in `plugins/dnd5e-bylokianer/DECISIONS.md` ("Character builder C1": spending and
rests and partial short-rest recharge are C4; "Character builder C3": long-rest changes are C4; "The
battle tracker keeps the fight in the encounter note", "Quality round: … death-save rules").

## Calls for the maintainer to confirm

Each is marked "(plan's call)" where it is used.

1. **Keys** (spec §6 shape, `spent` flat): `hp_current`, `hp_temp`,
   `spent: { slots: { <spell level>: n }, pact: n, hit_dice: { d<N>: n }, <resource id>: n }`,
   `conditions: [<id>]`, `death_saves: { success, failure }`, `exhaustion`, `heroic_inspiration`.
2. **Neutral values leave the note** (`hp_temp: 0`, empty `spent`/`conditions`, death saves 0/0,
   `exhaustion: 0`, `heroic_inspiration: false`); `hp_current` stays once written, full as a number.
3. **Maximum** is the `hp` key (computed, or hand-written); no reduced-maximum key in C4.
4. **Exhaustion** is its own key; in a fight it is the condition `exhaustion <n>`, mapped both ways.
   The sheet takes 2 × level off its d20 rolls and 5 ft × level off its speed (no silent numbers).
5. **Conditions in the note have no durations**; rounds stay in the fight's `## Combat` table.
6. **Write-through per combatant, only what changed in the fight** (Start writes nothing), and the
   Battle tab **adopts a note's change** into a running fight, so sheet and tracker never disagree.
7. **Only player characters** (the party or `tags: [pc]`) are written; NPC notes never.
8. **Long-rest changes are a snapshot** `rest_choices: { <choice key>: { level, values } }`, not a
   rewrite of the level entries; covers prepared spells (cleric, druid, paladin, ranger, wizard),
   the wizard's cantrip and weapon mastery.
9. **Partial short-rest recovery** (Rage, both Channel Divinities, Wild Shape, Second Wind regain
   one use) as `shortRegain: 1` on the resource grant.
10. **Heroic Inspiration** is a toggle; a human (Resourceful) gains it on a long rest.
11. **Hit Point Dice** are rolled in the rest dialog with the plugin's dice engine (minimum 1 per
    die), not on the dice stage.
12. **A hand-written note** gets hit points, conditions, death saves, exhaustion and inspiration;
    slots, resources, Hit Point Dice and rests only on built characters.
13. **Hit points change in a small dialog** (amount, Damage / Heal / Temporary); death saves are
    ticks on the sheet, not rolled.

## Global Constraints

- Repository rules (CLAUDE.md): `app.fileManager.processFrontMatter` for every frontmatter write; no
  `innerHTML`; listeners through `registerEvent`; Obsidian CSS variables only; text at least 16 px;
  dark theme first; mobile (`isDesktopOnly: false`); no default hotkeys; English keys and values,
  German only in the UI (`src/i18n/strings.ts`, both languages, official German SRD 5.2.1 terms:
  Kurze Rast, Lange Rast, Trefferwürfel, Temporäre Trefferpunkte, Todesrettungswürfe, Erschöpfung,
  Heldische Inspiration, Zauberplätze, Paktmagie, Stabil).
- Files first: every play value is plain frontmatter a reader without the plugin understands; a note
  without `hp_current` is at full hit points (spec).
- Rules from the SRD 5.2.1 text: Short Rest — spend Hit Point Dice, each die + Constitution modifier,
  minimum 1; needs at least 1 hit point. Long Rest — all hit points and all spent Hit Point Dice back,
  Exhaustion −1; needs at least 1 hit point. Temporary hit points last until depleted or a Long Rest
  and do not stack. Exhaustion: d20 tests −2 × level, speed −5 ft × level, level 6 is death. Death
  saves reset when hit points are regained; three successes: stable.
- Nothing in a note is dropped silently: an unreadable play key is reported on the sheet and left as
  written until the player changes that value (DECISIONS "Reading numbers leniently, but never
  silently").
- Only 2024 in the dialogs (DECISIONS C2); a 2014 note gets play state but no long-rest change.
- No book text in the repository, the example vault, fixtures, commits or logs.
- Commits: Conventional Commits with a scope, body what/why/left out, no attribution lines, never
  bypass hooks; `pnpm format` and `pnpm check` before every commit.

## Review Focus

1. **Two writers on one note** (the Battle tab and the sheet, or a double click on Long rest): every
   write is an operation on the note's values as they are inside `processFrontMatter`, a write that
   changes nothing does not happen, and adopting a note change into the fight writes nothing back
   (no loop). Tests in Task 4 (`playChange` no-op) and Task 5 (adopt → no write).
2. **A fight saved before C4, a note from before C4:** a restored `## Combat` table keeps its values
   and writes a player character's values only when that combatant next changes; a new fight starts
   from `hp_current`, or full without it; `hp_current` above the maximum (a level removed) starts at
   the maximum. Tests in Task 5.
3. **Hand-edited play keys** (`hp_current: lots`, `spent: 3`, `conditions: poisoned`,
   `exhaustion: 9`, `spent.slots: { 9: 4 }` on a level-6 bard): read leniently (a string condition is
   a one-item list, exhaustion clamped 0–6), the unreadable ones reported by key, never thrown; spent
   above the current maximum shows all used and stays in the note. Test in Task 4.
4. **Rests at the edges:** both rests refused at 0 hit points (and dead); a multiclass character's
   Hit Point Dice pooled by die size (fighter 2 / wizard 1: 2 × d10, 1 × d6) and spent from each
   pool; a long rest returns all of them and lowers exhaustion by one only. Tests in Task 2.
5. **A long-rest change, then a level change:** a snapshot at level 3, then level 4 adds its new
   prepared spell on top; removing level 4 keeps the snapshot; removing level 3 drops it; a
   hand-written snapshot above the character's level or on an unmarked choice is reported as
   `rest <key>`. Tests in Task 3 (engine) and Task 4 (`removeLastLevel`).

---

### Task 1: Rest data in the rules

**Files:**

- Modify: `packages/rules/src/model.ts` (resource grant `shortRegain?: number`; `Choice.rest?: 'any' | 'one'`),
  `packages/rules/src/character.ts` (`Resource.shortRegain: number`;
  `Sheet.hitDice: { die: number; count: number }[]`), `packages/rules/src/spellcasting.ts`
  (`resources` fills `shortRegain`, 0 when absent), `packages/rules/src/derive.ts` (`hitDice`)
- Modify: `packages/rules/data/srd-5.2.1/classes.json`
- Test: `packages/rules/test/srd52.test.ts`, `packages/rules/test/derive.test.ts`

**Interfaces:**

- Produces: `Resource.shortRegain` (uses regained on a Short Rest when `recharge` is `long`);
  `Sheet.hitDice` (one pool per die size, largest first, count = levels of classes with that die);
  `Choice.rest` — `any`: the whole list may change after a Long Rest, `one`: one value may.

- [ ] **Step 1: Data tests** in `srd52.test.ts`:
  - every resource grant whose feature's `text.en` matches
    `/regain one (?:of its )?expended uses? when you finish a Short Rest/` has `shortRegain: 1`, and
    no other has it (rage, both channel divinities, wild shape, second wind) (plan's call);
  - every choice with `rest` belongs to a feature whose `text.en` matches
    `/Whenever you finish a Long Rest, you can (?:change|replace|practice)/`, and every such feature
    except Wild Shape's known forms has one; `rest: 'any'` on the cleric, druid and wizard prepared
    spells and the paladin, ranger and rogue weapon mastery; `rest: 'one'` on the paladin and ranger
    spells, the wizard cantrips and the barbarian and fighter weapon mastery (plan's call);
  - no resource id is `slots`, `pact` or `hit_dice` (they share `spent` in the note).
- [ ] **Step 2:** Run `pnpm --filter @obsidian-plugins/rules test srd52`; expected FAIL.
- [ ] **Step 3:** Mark the data; implement `shortRegain` and `hitDice`. Engine tests in
      `derive.test.ts`: Wren (bard 6) `hitDice` is `[{ die: 8, count: 6 }]`; Corin (fighter 2 /
      wizard 1) `[{ die: 10, count: 2 }, { die: 6, count: 1 }]`; a fighter 1's Second Wind has
      `shortRegain: 1`, Action Surge `0`.
- [ ] **Step 4:** Tests green, `pnpm check`; commit `feat(rules): rest data, hit point dice`.

### Task 2: The play model

**Files:**

- Create: `packages/rules/src/play.ts`; export from `index.ts`
- Modify: `plugins/dnd5e-bylokianer/src/battle/fight.ts` (`damage`, `heal`, `setTemp`, `deathSave`
  keep their signatures and delegate hit points, temporary hit points and death saves to the rules'
  vitals functions; concentration and the non-PC path stay in `fight.ts`)
- Test: `packages/rules/test/play.test.ts`; `plugins/dnd5e-bylokianer/test/battle.test.ts` unchanged
  and green

**Interfaces:**

- Produces:
  - `interface DeathSaves { success: number; failure: number }`
  - `interface Vitals { hp: number; max: number; temp: number; deathSaves: DeathSaves }`
  - `takeDamage(v: Vitals, amount: number): Vitals` — temporary first; at 0 a failure (a stable one
    starts again: success 0); damage left over at 0 that reaches `max` → failure 3.
  - `healVitals(v: Vitals, amount: number): Vitals` — up to `max`; from 0 death saves reset; the
    dead (failure 3) stay.
  - `gainTemp(v: Vitals, amount: number): Vitals` — the higher of old and new.
  - `interface PlayState { hp: number | null; temp: number; spent: { slots: number[]; pact: number; hitDice: Record<number, number>; resources: Record<string, number> }; conditions: string[]; deathSaves: DeathSaves; exhaustion: number; inspiration: boolean }`
    — `hp` null is full; `spent.slots` index 0 = level 1; `hitDice` by die size.
  - `const FRESH: PlayState`
  - `vitalsOf(state: PlayState, max: number): Vitals` (hp null → max; clamped 0…max) and
    `withVitals(state: PlayState, v: Vitals): PlayState`
  - `canRest(state: PlayState): boolean` — hp null or ≥ 1, and failure < 3, exhaustion < 6.
  - `hitDieHealing(roll: number, con: number): number` — `max(1, roll + con)`.
  - `shortRest(state: PlayState, sheet: Sheet, dice: { die: number; healing: number }[]): PlayState`
    — each die spent from its pool (a die without one left is ignored), its healing added up to the
    maximum; resources with `recharge: 'short'` back in full, others lose `shortRegain` spent uses;
    `spent.pact` to 0. Unchanged when `!canRest`.
  - `longRest(state: PlayState, sheet: Sheet): PlayState` — hp = `sheet.hp.total`, temp 0, every
    `spent` to empty, death saves 0/0, exhaustion − 1 (not below 0), `inspiration` true when
    `sheet.features` has `human-resourceful`, else unchanged (plan's call). Conditions stay.
    Unchanged when `!canRest`.
  - `exhaustionPenalty(level: number): { d20: number; speed: number }` — `{ d20: -2 * level, speed: -5 * level }`.

- [ ] **Step 1: Tests** in `play.test.ts`:
  - `takeDamage({ hp: 10, max: 20, temp: 5, … }, 7)` → hp 8, temp 0; at 0 one failure; a stable one
    (success 3) at 0 hit → success 0, failure 1; `hp: 5, max: 20` taking 25 → failure 3;
  - `healVitals` at 0 with failure 2 → hp 3, saves 0/0; failure 3 → unchanged;
  - `gainTemp(temp 10, 12)` → 12; `gainTemp(temp 12, 10)` → 12;
  - Review Focus 4: `shortRest` and `longRest` at `hp: 0` return the state unchanged; Corin's sheet
    with `dice: [{ die: 10, healing: 7 }, { die: 6, healing: 3 }, { die: 6, healing: 3 }]` spends one
    d10 and one d6 (the second d6 is ignored), heals 10;
  - Wren (bard 6, Bardic Inspiration short) with 3 spent → 0 after a short rest; a fighter's Second
    Wind with 2 spent → 1; Sable's `spent.pact: 2` → 0;
  - `longRest` with exhaustion 2, temp 5, all spent → exhaustion 1, temp 0, `spent` empty, hp max;
    Corin (human) gains `inspiration`, Wren keeps hers as it was;
  - `hitDieHealing(1, -2)` → 1.
- [ ] **Step 2:** Run `pnpm --filter @obsidian-plugins/rules test play`; FAIL (no module).
- [ ] **Step 3:** Implement; move the fight's arithmetic to the vitals functions; battle tests green.
- [ ] **Step 4:** `pnpm check`; commit `feat(rules): play state, hit points and rests`.

### Task 3: Long-rest changes in the engine

**Files:**

- Modify: `packages/rules/src/character.ts` (`Character.rested?: Record<string, { level: number; values: string[] }>`),
  `packages/rules/src/collect.ts` (`heldSteps`), `packages/rules/src/derive.ts` (code `rest <key>`),
  `packages/rules/src/options.ts` (`restOptions`; `ChoiceSlot.rest?: 'any' | 'one'`); export
  `restOptions` from `index.ts`
- Test: `packages/rules/test/derive.test.ts`, `packages/rules/test/options.test.ts`

**Interfaces:**

- `heldSteps`: for a choice with `rest`, a snapshot `rested[key]` replaces what the choice holds
  after the last step whose `at` ≤ `snapshot.level`; later entries apply on top as before (their
  values join, their `replace` pairs apply). The per-step count and book checks see the snapshot.
- `derive` reports `rest <key>` once for a snapshot that is not applied: no choice with `rest` has
  that key, `level` is below 1 or above `levels.length`, or it holds more values than the count at
  that level.
- Produces: `restOptions(character: Character, rules: Rules): ChoiceSlot[]` — one slot per choice
  with `rest` the character has, `at = levels.length`, `rest` set; `any`: `wanted` = the count now,
  `chosen` = held now; `one`: `wanted` 0, `chosen` = held, `replace: { held, chosen: null }`. Spell
  slots carry `spells` as `levelOptions` does (`maxLevel` the highest slot level the class has now;
  a wizard's `from` its book now); mastery slots carry their `options`.

- [ ] **Step 1: Tests:**
  - a cleric 3 (fixture) with `rested: { 'cleric-spellcasting/spells': { level: 3, values: [6 ids] } }`
    → `Spellcasting.known` holds the snapshot's spells, no `missing`;
  - Review Focus 5: the same cleric at 4 with a level-4 entry adding one spell → known = the six plus
    the new one; the snapshot at level 5 on a cleric 4 → `missing` has
    `rest cleric-spellcasting/spells`; a snapshot on `bard-core/skills` → `rest bard-core/skills`;
  - Corin's wizard snapshot naming a spell not in his book → `level 3: wizard-spellcasting/spells`;
  - `restOptions` of Corin: a wizard-spells slot `rest: 'any'` with `spells.from` his book, a
    cantrip slot `rest: 'one'` with `replace.held` his cantrips, a fighter mastery slot `rest: 'one'`;
    Wren (bard) → `[]`.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`; commit
      `feat(rules): changing prepared spells after a long rest`.

### Task 4: Play state in the note

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/character/play-note.ts`
- Modify: `src/character/note.ts` (`readCharacter` reads `rest_choices` into `rested`; a malformed
  entry is kept as `{ level: 0, values: [] }`, so it is reported), `src/character/level-up.ts`
  (`removeLastLevel` drops `rest_choices` entries whose `level` is above the new level count, and the
  key when empty)
- Test: `plugins/dnd5e-bylokianer/test/character-play.test.ts`, `test/character-level.test.ts`

**Interfaces:**

- Consumes: `PlayState`, `FRESH` (Task 2); `Condition` from `src/battle/fight.ts`.
- Produces:
  - `readPlay(fm: Record<string, unknown> | undefined): { state: PlayState; problems: string[] }` —
    keys as in call 1; numbers as numbers or numeric strings; `conditions` a list or one string;
    `exhaustion` clamped 0–6; `problems` the dotted keys that could not be read (`hp_current`,
    `spent`, `spent.slots`, …).
  - `applyPlay(fm: Record<string, unknown>, state: PlayState): boolean` — writes only the keys whose
    value differs from `readPlay(fm).state` (an unreadable key stays as written unless its value
    changed), removes neutral ones (call 2), returns whether anything changed.
  - `playChange(fm: Record<string, unknown>, change: (s: PlayState) => PlayState): boolean` —
    `applyPlay(fm, change(readPlay(fm).state))`; the one function every writer calls inside
    `processFrontMatter`.
  - `applyRestChoices(fm: Record<string, unknown>, values: Record<string, string[]>, level: number): void`
    — `rest_choices[<key>] = { level, values }` for each key.
  - `fighterStart(state: PlayState, max: number): { hp: number; temp: number; conditions: Condition[]; saves: { ok: number; fail: number } }`
    — conditions without rounds, exhaustion as `exhaustion <n>`.
  - `combatantPlay(state: PlayState, c: { hp: number; temp: number; conditions: Condition[]; saves: { ok: number; fail: number } }): PlayState`
    — the fight's values into the note's state: condition names without rounds, `exhaustion <n>`
    into `exhaustion`, everything else of `state` kept.

- [ ] **Step 1: Tests:**
  - `readPlay` of Wren's example note → hp 31, the rest `FRESH`; of `{}` → `FRESH`, hp null;
  - Review Focus 3: `{ hp_current: 'lots', spent: 3, conditions: 'poisoned', exhaustion: 9 }` →
    hp null, `conditions: ['poisoned']`, exhaustion 6, `problems` `['hp_current', 'spent']`;
    `applyPlay` with only `conditions` changed leaves `hp_current: 'lots'` and `spent: 3` as written;
  - `applyPlay` writes `spent: { slots: { 1: 1 }, bardic-inspiration: 1 }`, and after a long rest
    removes `spent`, `hp_temp`, `death_saves` and `exhaustion` but keeps `hp_current: 39`;
  - Review Focus 1: `playChange(fm, (s) => s)` returns false and leaves `fm` deep-equal;
  - `fighterStart({ …, hp: 50, exhaustion: 2, conditions: ['prone'] }, 39)` → hp 39, conditions
    `prone`, `exhaustion 2`; `combatantPlay` maps them back (rounds dropped);
  - `readCharacter` keeps `rest_choices`; Review Focus 5: `removeLastLevel` on a level-4 note with
    snapshots at 3 and 4 keeps 3, drops 4.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`; commit
      `feat(dnd5e): play state in the character note`.

### Task 5: The Battle tab reads and writes the note

**Files:**

- Modify: `src/battle/fight.ts` (`Fighter.start?: ReturnType<typeof fighterStart>`; `setUp` and
  `addFighter` start from it; new `playerChanges`, `adoptPlay`), `src/obsidian/battle-store.ts`
  (`fromNote` sets `start` for a player character from `readPlay` and its `hp`; `BattleSource`
  gains `writePlayers` and `play`), `src/obsidian/battle-view.ts` (`apply` calls `writePlayers`;
  new `adopt(path)`), `src/obsidian/register/battle.ts` (`metadataCache.on('changed')` through
  `registerEvent`: every open Battle view adopts the note)
- Test: `plugins/dnd5e-bylokianer/test/battle.test.ts`, `test/ui/views.test.ts` (battle tab)

**Interfaces:**

- Consumes: `fighterStart`, `combatantPlay`, `playChange`, `readPlay` (Task 4).
- Produces:
  - `playerChanges(prev: Fight | null, next: Fight): Combatant[]` — player characters with a `path`
    whose hp, temp, condition names or death saves differ from the same id in `prev`; `[]` when
    `prev` is null (Start writes nothing).
  - `adoptPlay(f: Fight, path: string, start: NonNullable<Fighter['start']>): Fight` — the
    combatants with that path take the note's values (a condition still present keeps its rounds);
    returns `f` itself when nothing differs.
  - `BattleSource.writePlayers(players: Combatant[]): Promise<void>` — per player, only when
    `readPlay` of the cached frontmatter differs from `combatantPlay(...)`; then `processFrontMatter`
    with `playChange` (checked again inside).
  - `BattleSource.play(path: string): NonNullable<Fighter['start']> | null` — the note's values now.

- [ ] **Step 1: Tests** in `battle.test.ts` (describe "the party in the note (C4)"):
  - Review Focus 2: `setUp` with a party fighter whose `start.hp` is 31 of 39 → combatant hp 31;
    without `start` → 39; `fighterStart` of `hp_current: 50` with max 39 → 39;
  - `restore` of a pre-C4 table keeps the table's hp (start ignored);
  - `playerChanges(prev, damage(prev, 'Wren Ashdown', 5).fight)` → `[Wren]`; damage to a thug → `[]`;
    `playerChanges(null, f)` → `[]`;
  - Review Focus 1: `adoptPlay(f, wrenPath, sameValues)` returns `f` (identity);
    `adoptPlay` with hp 20 → Wren at 20, poisoned (2 rounds) kept when the note still lists it.
- [ ] **Step 2: UI test** in `views.test.ts`: damage to a party member calls
      `source.writePlayers` once with that combatant; `view.adopt(path)` with a changed note re-renders
      and saves the table, and does not call `writePlayers`.
- [ ] **Step 3:** Run, FAIL; implement; green; `pnpm check`; commit
      `feat(dnd5e): the Battle tab keeps hit points in the character note`.

### Task 6: Playing from the sheet

**Files:**

- Create: `src/obsidian/sheet-play.ts` (the play strip and its controls), `src/obsidian/hp-modal.ts`
  (`HitPointsModal`), `styles/sheet-play.css` (imported from `styles/index.css`)
- Modify: `src/obsidian/character-sheet-view.ts` (head tile opens the dialog; the play strip under
  the key tiles; slot and resource dots as toggles; exhaustion in speed and d20 rolls;
  `builtTiles(sheet, lang, t, exhaustion = 0)`), `src/obsidian/register/character.ts` (deps),
  `src/i18n/strings.ts`
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (character sheet)

**Interfaces:**

- Consumes: `readPlay`, `playChange` (Task 4); `takeDamage`, `healVitals`, `gainTemp`, `vitalsOf`,
  `withVitals`, `exhaustionPenalty` (Task 2).
- `CharacterSheetDeps` gains `play: (path: string, change: (s: PlayState) => PlayState) => void`
  (register: `processFrontMatter(file, (fm) => playChange(fm, change))`) and
  `rest: (path: string, kind: 'short' | 'long') => void` (Task 7).

**Layout (plan's call, open to correction):** the hit-point tile reads `current / max` with `+temp`
beside it and opens `HitPointsModal` (amount field, **Damage**, **Heal**, **Temporary**, Enter =
Damage) (call 13). At 0 hit points the head shows three success and three failure ticks (a click
sets the count), "Stable" at three successes, "Dead" at three failures or exhaustion 6. Under the
key tiles a strip: conditions as pills (× removes; a select of the SRD conditions adds, names from
`battle.condition.*`), exhaustion − n +, Heroic Inspiration toggle, **Short rest**, **Long rest**
(disabled when `!canRest`). Spells tab: each slot dot and pact dot toggles (clicking dot i sets used
to i + 1, or to i when it was spent); spent dots hollow. Actions tab: each resource's uses as dots
the same way (a resource above 10 uses — Lay on Hands, focus points — as `left / uses` with − and
+). A Hit Point Dice row (`2 / 2 d10 · 1 / 1 d6`) on the Actions tab. A hand-written note gets the
tile, the ticks and the strip without rests (call 12). Unreadable keys: a warning line
"Could not read: hp_current, spent" (`sheet.playUnreadable`).

- [ ] **Step 1: Tests:**
  - Wren's head shows `31 / 39`; a click opens the dialog; Damage 5 calls `play` once, and its change
    applied to Wren's state gives hp 26;
  - Wren with `spent.slots: { 1: 2 }` shows the first two of her four level-1 dots hollow; clicking
    dot index 1 gives a change to `slots[0] = 1`, clicking dot index 3 to `slots[0] = 4`;
  - Bardic Inspiration shows its dots; a paladin fixture's Lay on Hands shows `left / uses`;
  - at `hp_current: 0` the ticks show; with `death_saves: { failure: 3 }` the head says Dead and both
    rest buttons are disabled;
  - `exhaustion: 2` → Wren's speed tile is her speed − 10 ft, and her Dexterity check's formula is
    `d20(modifier − 4)`;
  - Orrin Quill (hand-written) shows the strip without rest buttons;
  - German: "Lange Rast", "Erschöpfung", "Heldische Inspiration".
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`.
- [ ] **Step 3:** Screenshots from the scratchpad harness (dark 1100 px, light German 900 px,
      380 px): the strip wraps, no clipped German text, dots ≥ 16 px tap targets.
- [ ] **Step 4:** Commit `feat(dnd5e): play state on the character sheet`.

### Task 7: The rest dialogs

**Files:**

- Create: `src/obsidian/rest.ts` (`RestModal`), styles in `styles/sheet-play.css`
- Modify: `src/obsidian/register/character.ts` (`rest` dep: opens `RestModal` for a built
  character; Save writes in one `processFrontMatter`: `playChange` with the rest, then
  `applyRestChoices` with the changed slots at `levels.length`), `src/i18n/strings.ts`
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (describe "rests")

**Interfaces:**

- Consumes: `shortRest`, `longRest`, `hitDieHealing`, `canRest` (Task 2); `restOptions` (Task 3);
  `drawSlot` from `choice-slots.ts`; `playChange`, `applyRestChoices` (Task 4).
- `RestModal` deps: `{ t, lang, rules, spells, name, sheet, state, character, kind, rollDie: (sides: number) => number, save: (change: (s: PlayState) => PlayState, choices: Record<string, string[]>) => Promise<void> }`.

**Layout:** Short rest: one row per Hit Point Dice pool (`d10 · 2 left`) with **Roll** (adds a line
`d10: 6 + 2 = 8`; disabled at 0 left), the total healed, then what returns (short-recharge
resources, pact slots), **Finish short rest**. Long rest: what returns (hit points, Hit Point Dice,
slots, resources, exhaustion −1, inspiration for a human), then for a 2024 character each
`restOptions` slot drawn with `drawSlot` under "Change prepared spells" / "Weapon mastery";
**Finish long rest** disabled while an `any` slot holds fewer than `wanted` or a `one` slot has a
half-chosen swap. Save writes only slots whose values changed. The button is guarded against a
double click.

- [ ] **Step 1: Tests:**
  - Corin short rest: rolls one d10 (rollDie stubbed 6, Con +2) → line `8`, Finish calls `save`
    once; the change applied to his state spends `hit_dice: { d10: 1 }` and adds 8 hit points;
  - Corin long rest shows the wizard-spells slot and a cantrip "Replace one" row; deselecting a
    prepared spell disables Finish, picking another enables it; Finish passes
    `{ 'wizard-spellcasting/spells': [...] }` and nothing for the untouched slots;
  - Wren long rest shows no change section; a double click on Finish calls `save` once;
  - at `hp_current: 0` the sheet's rest buttons are disabled (Task 6) and `RestModal` is not opened.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`.
- [ ] **Step 3:** Screenshots as in Task 6 for both dialogs.
- [ ] **Step 4:** Commit `feat(dnd5e): short and long rests`.

### Task 8: Example vault, docs and the check

- [ ] Example vault (`examples/vault/Silverstadt/Party/`): Wren gets `hp_temp: 4` and
      `spent: { slots: { 1: 1 }, bardic-inspiration: 1 }`; Sable `spent: { pact: 1 }` and
      `conditions: [poisoned]`; Corin `spent: { hit_dice: { d10: 1 } }`, `exhaustion: 1`,
      `heroic_inspiration: true` and a `rest_choices` snapshot of his wizard spells at level 3, from
      his book and built through `restOptions`; Orrin Quill, hand-written, `hp_current: 30`. No
      `missing`, no `unknown`. `Home.md` rows: "Play state" for Wren and Orrin; "Rests" for Corin, a
      short rest with his d10s and d6 and a long rest with the spell change; "Hit points in a fight"
      for the encounter note "Ambush under the second arch", where Wren starts at 31, a hit lands in
      her note, and an edit of her sheet mid-fight is followed by the tracker. Counting tests and
      "up to date" tests in `character-note.test.ts` stay green.
- [ ] Docs: plugin `README.md` (play state, rests, the Battle tab writing the note, the keys),
      `CHANGELOG.md`, `DECISIONS.md` ("Character builder C4": the confirmed calls above, with what was
      left out — reduced maximum hit points, Arcane Recovery and Sorcerous Restoration as clicks,
      sorcery-point conversion, critical hits at 0 hit points, death saves rolled for the player,
      concentration in the note), `ROADMAP.md` (C4 built), `HANDOFF.md` (rewritten), the CLAUDE.md
      plugin table, vault Daily and Changelog.
- [ ] `pnpm format`, `pnpm check`, `pnpm --filter dnd5e-bylokianer install-example`; commit
      `docs(dnd5e): character builder C4`; push only when the maintainer asks.
- [ ] Final whole-branch review on the most capable model; one fix pass.

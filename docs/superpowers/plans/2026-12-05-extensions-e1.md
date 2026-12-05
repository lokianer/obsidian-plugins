# Extensions E1 — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Intent.** ROADMAP item 8 collects small gaps the earlier phases left open at the table. When an
attack rolls a natural 20, the GM has to remember to Shift-click the damage. A critical hit on a
downed character counts as one failed death save instead of two. A fight the GM corrects by hand in
the encounter note is ignored by an open Battle tab, and the tab's next change writes over the
correction. Battle and dice lines can only be removed from tonight's session. Two deferred minors
fit the same code: a Hit Point Die rolled by mistake on a Short Rest cannot be taken back, and the
faction popover can write a reason twice. This phase closes those gaps and nothing else. The GM gate
and hidden GM rolls are **out of scope**: both need the maintainer's design decisions first.

**Goal:** Critical damage offered after a natural 20; two death-save failures for a critical hit at
0 hit points; the Battle tab re-reads a hand-edited `## Combat`; battle and dice lines removable
from any session; a Hit Point Die can be taken back; one reason write per edit in the popover.

**Architecture:** Every change extends existing code paths. An attack `Check` carries its paired
critical damage check, and the roll path offers that check after a kept natural 20. `takeDamage`
already takes `critical`, so the HP dialog and the Battle card only pass it through. The Battle
tab gets a second `NoteSync` for its encounter note, keyed by the table read back. `SessionLog.removeLines`
takes a target path, and a session picker supplies it.

**Tech Stack:** TypeScript, Obsidian API (`Modal`, `FuzzySuggestModal`, `Notice`, `vault.process`),
Vitest (Node, and happy-dom in `test/ui`).

**Spec:** no separate spec. Authority: `CLAUDE.md`; `docs/superpowers/specs/2026-10-26-dice-design.md`
(§7 R4); `docs/superpowers/specs/2026-10-25-battle-tracker-design.md` (§2, §3);
`docs/superpowers/specs/2026-11-20-character-builder-design.md` (C4); `ROADMAP.md` item 8;
`HANDOFF.md` "Deferred minors"; SRD 5.2.1 (`dnd5e-library/work/srd52/srd-raw.txt`, lines 712 and 763).

## Findings (read-only survey)

- **Critical damage.** R4 is built. `criticalFormula` (`src/dice/formula.ts:206`) doubles every die
  and keeps the numbers. A damage button rolls it on Shift-click or from its context menu
  (`src/obsidian/statblock-dice.ts:22-59`), and so does the sheet's attack row
  (`character-sheet-view.ts:617-622`). After a roll, `verdict` shows "Critical success" for a kept
  natural 20 (`formula.ts:308`), but nothing offers the damage. The attack button does not know its
  damage: `rollParts` (`src/dice/statblock.ts`) and `actionRow` (`src/dice/action-row.ts`) find
  both parts but do not pair them. Every stat block, Monster Manual, Battle card and sheet roll goes
  through `ctx.later.roll` (`src/obsidian/register/dice.ts:68-80`), which opens a `DiceModal` or, with
  the stage off, a `Notice`.
- **Two failures on a critical hit.** `takeDamage(v, amount, critical = false)`
  (`packages/rules/src/play.ts:54`) already adds two failures. Neither caller passes `critical`. The
  sheet's `HitPointsModal` (`src/obsidian/hp-modal.ts`) offers Damage / Heal / Temporary. The Battle
  card's `damage(f, id, amount)` (`src/battle/fight.ts:289`) calls `takeDamage` without it.
- **Hand-edited fight.** The battle spec §2 already decides this: "A row is the truth for that
  combatant". The note's `## Combat` is read only in `BattleView.show` (`battle-view.ts:144`).
  `register/battle.ts:64-68` sends every `metadataCache` `changed` event to `view.adopt(path)`, which
  looks only at character notes. Every change rewrites the whole section from the tab's fight
  (`BattleStore.save` → `withCombat`), so a hand edit is lost. `readRow` drops a row it cannot read
  without a word (`table.ts`).
- **Log lines of earlier sessions.** `SessionLog.removeLines(kind)` (`session-log.ts:191`) works on
  tonight's note only. `removeFromLog` (`packages/session/src/log.ts:95`) is pure and also counts.
  The commands `remove-battle-lines` and `remove-dice-lines`, and the tabs' ⋮ menus, call it.
- **Hit Point Die.** `RestModal.drawDice` (`rest.ts:198-237`) pushes every roll to `this.rolls` and
  offers no way to remove one. Nothing is written before Finish.
- **Popover.** `renderWhy` (`popover.ts:252-273`) writes on Enter and again on blur. The second
  write starts before the first resolves, so `s.why` still holds the old text. The second write then
  fails its `expect` check with a "changed" notice.

## Calls made by the planner

1. **The offer follows the roll, and Shift-click stays.** After a kept natural 20 on an attack that
   has damage, the dice window shows a **Roll critical damage** / **Kritischen Schaden würfeln**
   button under the verdict. With the stage off, the notice carries the button. The R4 Shift-click
   and the context menu stay unchanged. Only a kept natural 20 counts (SRD 5.2.1 line 292). A
   Champion's 19–20 is left out, because the roll does not know the class.
2. **The paired damage** of a stat block attack is every damage part after the attack bonus, up to
   the next attack bonus, joined with `+`. `7 (1d8 + 3) Piercing damage plus 3 (1d6) Poison damage`
   doubles to `2d8+3+2d6` (SRD line 712: every damage die of the attack twice, modifiers once). On
   the sheet, the paired damage is the row's damage.
3. **Critical hit at 0 hit points** (SRD line 763): the sheet's HP dialog shows a fourth button,
   **Critical hit** / **Kritischer Treffer**, only while the character is down (0 HP and fewer than
   three failures). Above 0 hit points a critical hit changes nothing beyond its rolled damage. The
   Battle card shows the same button on a downed, living player character. It takes the amount
   field like Damage, because massive damage still counts.
4. **Hand edits are taken in** whenever the encounter note shown in the tab changes, a running or an
   ended fight alike. The tab's own writes are recognised as echoes and ignored. A removed
   `## Combat` section shows the line-up, as on opening. If a table row cannot be read, the tab keeps
   its fight and shows a notice naming the row, once per distinct set of rows. The notice warns that
   the tab's next change rewrites the table.
5. **Earlier sessions get new commands**, **Remove battle lines from a session…** and **Remove dice
   lines from a session…**. Each opens a picker of the campaign's session notes, newest first,
   listing only notes that hold such lines, with the count. The tonight commands and the tabs' ⋮
   items stay as they are. The same confirm dialog asks before the write.
6. **A Hit Point Die can be taken back** with a × on its line before Finish. This is no new freedom:
   closing the dialog already throws every roll away.
7. **The popover writes a reason once.** A write in flight remembers its text, and an Enter followed
   by a blur with the same text starts no second write.

## Global Constraints

- DOM only through `createEl` / `createDiv` / `createSpan` / `DocumentFragment`; never `innerHTML`.
- Every workspace or metadata listener through `this.registerEvent` (no new subscription is needed:
  the existing `changed` handler in `register/battle.ts` is reused).
- Writes: `vault.process` for note text, `fileManager.processFrontMatter` for frontmatter (the sheet's
  play path already does this); edit lines, never re-serialise a note.
- Styles use Obsidian CSS variables only; dark theme first; secondary text at least 16 px, no small
  italic text. New rules go in `styles/dice-stage.css`, `styles/battle.css`, `styles/sheet-play.css`.
- i18n: every new key in English and German in `src/i18n/strings.ts` (the i18n test checks parity);
  German uses the official SRD 5.2.1 terms ("Kritischer Treffer", "Todesrettungswürfe",
  "Misserfolge", "Trefferpunktewürfel").
- Log lines and frontmatter stay English; the `(critical)` subject already exists.
- Lint: complexity 18 and 120 lines per function are errors; new UI pieces are their own methods.
- One commit per task, Conventional Commits with scope `dnd5e`, `pnpm format` and `pnpm check` green
  first, no attribution lines. Commit only when the maintainer asks.
- Each task adds its line to `plugins/dnd5e-bylokianer/CHANGELOG.md` (Unreleased) and, where the
  example vault shows the feature, a row or a sentence in `examples/vault/Home.md`.

## Review Focus

1. **Attack with advantage or disadvantage** (`2d20kh1` / `2d20kl1`): the offer depends on the
   _kept_ d20 only. A discarded 20 offers nothing, and a kept 20 under disadvantage does. Pinned in
   Task 1.
2. **An entry with two attacks or none** (`Multiattack`, a spell text with damage but no bonus):
   damage pairs only with the attack before it, and damage with no attack has no offer. Pinned in
   Task 1.
3. **The tab's own write echoing back** as a `changed` event: it must not re-render or reset the
   picked card, and a hand edit made right after one must still be taken in. Pinned in Task 3.
4. **Typing a row in the note** (Obsidian saves mid-word, so a half-typed row is unreadable): one
   notice, not one per save, and no combatant silently dropped. Pinned in Task 3.
5. **A stable character hit critically** (three successes, 0 HP): the successes reset, and two
   failures follow, as `takeDamage` does for a plain hit with one. Pinned in Task 2.

---

### Task 1: Critical damage offered after a natural 20

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/dice/checks.ts` (`Check.critical`, `criticalOffer`)
- Modify: `plugins/dnd5e-bylokianer/src/dice/statblock.ts` (`damageOf`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/statblock-dice.ts` (`criticalCheck` exported,
  `partCheck` and `linkEntryDice` pair damage)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/statblock-parts.ts:284-305` (`renderActionRow`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/character-sheet-view.ts:608-625` (attack row)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/dice-inline.ts` (`DiceModal` follow-up button)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/register/dice.ts:68-80`
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts`, `styles/dice-stage.css`
- Test: `plugins/dnd5e-bylokianer/test/dice.test.ts` (describe `critical hits and ability checks
(R4)`), `test/ui/views.test.ts` (describes `stat block`, `character sheet`)

**Interfaces:**

- Produces:

```ts
// checks.ts
export interface Check {
  /* … */
  /** On an attack: the damage a natural 20 offers, already doubled. */
  critical?: Check;
}
/** The critical damage to offer after `roll` of `check`: its `critical` when the kept d20 is 20. */
export function criticalOffer(check: Check, roll: Roll): Check | null;

// statblock.ts
/** The damage paired with an attack part: the damage parts after it up to the next attack, joined with `+`; null when none. */
export function damageOf(parts: readonly RollPart[], attack: RollPart): string | null;

// statblock-dice.ts
export function criticalCheck(check: Check, t: T): Check; // the former private `critical`
export function partCheck(
  part: RollPart,
  who: string,
  entry: string,
  t: T,
  damage?: string | null,
): Check;

// dice-inline.ts
export interface FollowUp {
  text: string;
  run: () => void;
}
// DiceModal(deps, roll, followUp?: FollowUp)
```

- New strings: `dice.rollCritical` — `Roll critical damage` / `Kritischen Schaden würfeln`.

- [ ] **Step 1: Write the failing tests.**
  - `dice.test.ts`, `pairs an attack with the damage after it`: for the text
    `Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 3 (1d6) Poison damage.`,
    `damageOf(parts, parts[0])` is `'1d8+3+1d6'`. For two attacks
    `+4 to hit … 5 (1d6 + 2) … +6 to hit … 9 (2d6 + 2)`, the first attack gets `'1d6+2'` and the
    second `'2d6+2'`. For a text with damage but no attack, `rollParts` has no attack part. For an
    attack with no damage, `damageOf` gives `null`.
  - `dice.test.ts`, `offers critical damage only on a kept natural 20`: build a `Check` with
    `critical` set and rolls from `rollFormula` with a scripted `random`. A kept 20 on `d20+5` gives
    the critical check. `2d20kl1` with dice 20 and 3 gives `null`. `2d20kl1` with 20 and 20 gives the
    check. A natural 19 gives `null`. A check without `critical` gives `null` on a 20.
  - `views.test.ts` (`stat block`), `an attack button carries its doubled damage`: render the
    Goblin's Scimitar row. The attack check passed to a spy `roll` on click has
    `critical.formula === '2d6+2'` and `critical.subject` ending in `(critical)`.
  - `views.test.ts` (`character sheet`), `a sheet attack carries its doubled damage`: on Corin's
    Longsword row, a click on the to-hit button passes a check whose `critical.formula` is
    `criticalFormula(<the row's damage>)`.
  - `views.test.ts` (`dice`), `the dice window offers critical damage after a natural 20`: open a
    `DiceModal` with a roll whose kept d20 is 20 and a follow-up. After the stage resolves, the
    button `.dnd5e-dice-critical` reads `Roll critical damage`, and a click closes the modal and
    calls `run`. Without a follow-up there is no button.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- dice views` — Expected: FAIL
      (`damageOf`, `criticalOffer` not exported; no `critical` on checks).
- [ ] **Step 3: Implement.** `damageOf` and `criticalOffer` (using `keptD20`) are pure. `partCheck`
      sets `critical: criticalCheck(<damage check of that formula>, t)` for an attack part when
      `damage` is not null. `linkEntryDice` passes `damageOf(parts, part)`, computed from the full
      list before its reverse loop. `renderActionRow` passes `damageOf([attack, ...row.damage], attack)`.
      The sheet's attack row builds the damage check once and gives the to-hit check
      `critical: criticalCheck(damageCheck, t)`, through a small helper so `actions` stays under the
      lint limits. In `register/dice.ts`, `ctx.later.roll` computes `criticalOffer(check, roll)`. With
      a stage, it passes `{ text: t('dice.rollCritical'), run: () => ctx.later.roll(offer, 'normal') }`
      to `DiceModal`, which draws the button after `stage.play` resolves. Without a stage, the
      `Notice` gets a `DocumentFragment` with the result text and the same button. The button is a
      `mod-cta` with 16 px text.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS, the existing R4
      Shift-click and menu tests unchanged.
- [ ] **Step 5:** CHANGELOG line, and a sentence on the Dice tab row of `Home.md` ("a natural 20 on
      an attack offers Roll critical damage"). `pnpm format`, `pnpm check` clean. Commit
      `feat(dnd5e): critical damage offered after a natural 20`.

### Task 2: A critical hit at 0 hit points counts two failures

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/battle/fight.ts:289-301` (`damage`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/battle-view.ts:681-717` (`cardHitPoints`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/hp-modal.ts`
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/character-sheet-view.ts:461-472` (`hitPoints`)
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts`, `styles/battle.css`, `styles/sheet-play.css`
- Test: `plugins/dnd5e-bylokianer/test/battle.test.ts`, `test/character-play.test.ts`,
  `test/ui/views.test.ts` (`character sheet` › `play state`, `battle tab`)

**Interfaces:**

- Produces:

```ts
// fight.ts
export function damage(
  f: Fight,
  id: string,
  amount: number,
  critical?: boolean,
): { fight: Fight; concentrationDc: number | null };
// hp-modal.ts
export type HitPointChange = 'damage' | 'critical' | 'heal' | 'temp';
export interface HitPointsDeps {
  /* … */ /** Down at 0 hit points: offers Critical hit. */ down?: boolean;
}
```

- New strings: `sheet.hpCritical`, `battle.critical` — `Critical hit` / `Kritischer Treffer`.

- [ ] **Step 1: Write the failing tests.**
  - `battle.test.ts`, `a critical hit on a downed character is two failures`: Wren at 0 HP with
    `saves { ok: 1, fail: 0 }`. `damage(f, 'Wren Ashdown', 3, true)` leaves `fail: 2`, and a second
    one leaves `fail: 3` (dead). The same without `critical` gives `fail: 1`. A downed character
    who is stable (`ok: 3`), hit critically, has `{ ok: 0, fail: 2 }`. A critical of at least the
    maximum kills at once.
  - `views.test.ts` (`play state`), `the HP dialog offers Critical hit only while down`: with
    `down: true`, the buttons read `['Damage', 'Critical hit', 'Heal', 'Temporary']`, and a click
    with 4 submits `['critical', 4]`. Without `down`, the buttons stay as in the existing test.
    Through the sheet, Wren written at `hp_current: 0` opens the dialog with the button, and a
    critical hit leaves `changed().deathSaves` at `{ success: 0, failure: 2 }` (written as
    `death_saves: { failure: 2 }`).
  - `views.test.ts` (`battle tab`), `a downed character's card offers Critical hit`: the button
    `.dnd5e-battle-critical` is on a downed PC's card, not on a monster's or a standing PC's. A
    click with amount 2 leaves that combatant's `saves` at `{ ok: 0, fail: 2 }` and the row's
    conditions cell at `down ✗✗`.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- battle views` — Expected: FAIL.
- [ ] **Step 3: Implement.** `damage` passes `critical` to `takeDamage`. The sheet passes
      `down: current === 0 && state.deathSaves.failure < 3` and maps `'critical'` to
      `withVitals(s, takeDamage(vitalsOf(s, max), n, true))`. The dialog draws the button between
      Damage and Heal (`mod-warning dnd5e-hp-critical`). Enter still means Damage. The Battle card
      adds the button through `act` when `c.pc && c.hp <= 0 && c.saves.fail < 3`.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS.
- [ ] **Step 5:** CHANGELOG line, and a sentence on the "Hit points in a fight" row of `Home.md`.
      `pnpm check` clean. Commit `feat(dnd5e): a critical hit at 0 hit points counts two failures`.

### Task 3: The Battle tab re-reads a fight edited by hand

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/battle/table.ts` (`tableKey`, `fightKey`, `unreadRows`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/battle-store.ts` (`load` returns `unread`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/battle-view.ts` (`adopt`, `apply`, `show`,
  `setTable`, new `reread`)
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts`
- Test: `plugins/dnd5e-bylokianer/test/battle.test.ts` (describe `the combat table`),
  `test/battle-store.test.ts`, `test/ui/views.test.ts` (`battle tab`; fakes gain `unread: []`)

**Interfaces:**

- Produces:

```ts
// table.ts
/** A table as a comparable string (null for no section). */
export function tableKey(table: Table | null): string;
/** The key of what `combatLines(f, ended)` reads back as. */
export function fightKey(f: Fight, ended: boolean): string;
/** The `## Combat` table lines after header and separator that no row can be read from. */
export function unreadRows(text: string): string[];
// battle-store.ts
load(path: string): Promise<{ fighters: Fighter[]; table: Table | null; unread: string[] }>;
```

- New string: `battle.unreadRows` — `Could not read {rows} in ## Combat. The tab keeps its fight and rewrites the table on its next change.` / `Konnte {rows} in ## Combat nicht lesen. Der Tab behält seinen Kampf und schreibt die Tabelle bei der nächsten Änderung neu.`

- [ ] **Step 1: Write the failing tests.**
  - `battle.test.ts`, `keys a fight as it reads back`: `fightKey(f, false)` equals
    `tableKey(readCombat(withCombat(note, combatLines(f, false))))` for the example ambush fight. Changing one
    row's HP changes the key. `tableKey(null)` differs from every table's key.
  - `battle.test.ts`, `names rows it cannot read`: a section whose third row has HP `twelve/32`
    gives `unreadRows(text)` holding that line. A clean section gives `[]`. A note without a
    section gives `[]`.
  - `views.test.ts` (`battle tab`), `takes in a hand edit of the encounter note`: start the ambush
    fight and apply damage. Then change the fake note's text so `Court thug 2` shows `5/32 +0` and
    `prone (2)`, and call `view.adopt(<encounter path>)`. The row shows 5 HP and prone (2). The
    picked card stays picked. No save follows (the edit is not written back).
  - same describe, `ignores its own write coming back`: after a damage click, `adopt(<encounter>)`
    with the note as the tab wrote it changes nothing. A `render` spy is not called, and the picked
    card stays picked.
  - same describe, `keeps its fight on an unreadable row, with one notice`: a note with one broken
    row adopted twice gives exactly one notice containing the row's name, and the fight keeps every
    combatant.
  - same describe, `shows the line-up when the section is removed by hand`.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- battle views` — Expected: FAIL.
- [ ] **Step 3: Implement.** The view holds `private readonly encounterSync = new NoteSync()` and
      `private unreadShown = ''`. `apply` calls `this.encounterSync.write(path, fightKey(next, ended))`
      before `save`, and `failed` on a rejected save. `show` forgets both syncs. `setTable` no longer
      forgets the character-note sync, because `show` does it now, so a re-read keeps in-flight
      character echoes. `adopt(path)` calls `void this.reread(path)` when `path === this.path` and
      otherwise works as before. `reread` loads, returns if the tab moved on, and returns if
      `!encounterSync.seen(path, tableKey(table))`. When `unread` is not empty, it shows the notice
      once per `unread.join('\n')` and keeps the fight. Otherwise it keeps `picked` if that
      combatant still exists, calls `setTable`, and renders. The existing `changed` handler in
      `register/battle.ts` already reaches `adopt`.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS, the existing C4 echo
      tests (`the Battle tab's note writes`) unchanged.
- [ ] **Step 5:** CHANGELOG line, and a `Home.md` sentence on the Battle tracker row ("edit a row of
      `## Combat` by hand: the open tab follows"). `pnpm check` clean. Commit
      `feat(dnd5e): the Battle tab re-reads a fight edited by hand`.

### Task 4: Removing battle and dice lines from an earlier session

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/obsidian/session-log.ts` (`removeLines(kind, path?)`,
  `pickAndRemove`, `sessionsWithLines`, `SessionPicker`)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/register/battle.ts`, `register/dice.ts` (commands)
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts`
- Test: `plugins/dnd5e-bylokianer/test/history.test.ts` (new describe `removing lines from a
session`)

**Interfaces:**

- Produces:

```ts
export interface SessionLines { path: string; session: number; name: string; count: number }
/** Sessions holding lines to remove, newest first; `counts` by path, zero counts left out. */
export function sessionsWithLines(sessions: readonly SessionNote[], counts: ReadonlyMap<string, number>): SessionLines[];
// SessionLog
removeLines(kind: 'battle' | 'dice', path?: string): Promise<void>; // path omitted: tonight's
pickAndRemove(kind: 'battle' | 'dice'): Promise<void>;
```

- New strings: `log.removeBattleFrom` (`Remove battle lines from a session…` / `Kampfzeilen aus
einer Sitzung entfernen …`), `log.removeDiceFrom` (`Remove dice lines from a session…` /
  `Würfelzeilen aus einer Sitzung entfernen …`), `log.pickSession` (`{session} · {count} lines` /
  `{session} · {count} Zeilen`), `log.removeNoneAny` (`No session holds such lines.` / `Keine
Sitzung enthält solche Zeilen.`).

- [ ] **Step 1: Write the failing tests** (`history.test.ts`, reusing `sessionStand`, extended
      with a `process` that edits `notes`):
  - `lists the sessions with lines, newest first`: `sessionsWithLines` over S14 and S15 with counts
    `{S14: 2, S15: 0}` gives only S14, and with both non-zero gives S15 first.
  - `removes the lines from the session it is given`: S14 holding two battle lines and a relation
    line. With `confirm` resolving true, `removeLines('battle', S14)` leaves only the relation line,
    and S15 is untouched.
  - `without a path still works on tonight's session` (the existing behaviour, pinned).
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- history` — Expected: FAIL.
- [ ] **Step 3: Implement.** `removeLines` resolves `path ?? this.tonight()?.path`, and the rest
      is unchanged. `pickAndRemove` reads the campaign's sessions with `cachedRead`. The reads happen
      only on this explicit command. It counts with `removeFromLog(text, drop).removed` and opens a
      `FuzzySuggestModal<SessionLines>` (item text `t('log.pickSession', …)`), or shows
      `log.removeNoneAny`. Choosing an item calls `removeLines(kind, item.path)`. The commands are
      `remove-battle-lines-from-session` and `remove-dice-lines-from-session`. No default hotkeys.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS.
- [ ] **Step 5:** CHANGELOG line, README command list, and the "Clearing logs" row of `Home.md`
      names the two commands. `pnpm check` clean. Commit
      `feat(dnd5e): remove battle and dice lines from any session`.

### Task 5: Taking back a Hit Point Die, one reason write in the popover

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/obsidian/rest.ts:219-231` (`drawDice` lines)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/popover.ts:243-274` (`renderWhy`)
- Modify: `plugins/dnd5e-bylokianer/src/i18n/strings.ts`, `styles/sheet-play.css`
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (`character sheet` › `rests`, `popover`)

**Interfaces:**

- Consumes: nothing from earlier tasks.
- New string: `rest.takeBack` — `Take back {die}` / `{die} zurücknehmen` (aria-label of the ×).

- [ ] **Step 1: Write the failing tests.**
  - `rests`, `takes a rolled Hit Point Die back`: Corin's Short Rest, two d10 rolls (scripted
    `rollDie` 6 then 3). A click on the × of the first line leaves one line, `d10: 3 + …`. The pool
    count rises by one, the total heals only the second die, and Finish hands `shortRest` that
    single die.
  - `popover`, `writes a reason once on Enter then blur`: using `onNote`, type a new reason, then
    dispatch `keydown` Enter and `blur` in the same tick. One write lands in `writes`, and no
    "changed" notice appears. A later different text still writes.
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- views` — Expected: FAIL.
- [ ] **Step 3: Implement.** Each rest line gets a `clickable-icon` × button (`setIcon(button, 'x')`,
      aria-label `rest.takeBack`) that splices that index from `this.rolls` and redraws. While
      `busy`, the existing loop disables it. In `renderWhy`, a local `pending: string | null` makes
      `write` return when `text === s.why || text === pending`. It is set before `writeOp` and
      cleared when the write settles.
- [ ] **Step 4: Run** `pnpm --filter dnd5e-bylokianer test` — Expected: PASS.
- [ ] **Step 5:** CHANGELOG lines. Remove both minors from `HANDOFF.md`'s "Deferred minors" only at
      the session's end (the controller rewrites the handoff). `pnpm check` clean. Commit
      `fix(dnd5e): take back a Hit Point Die; one reason write in the popover`.

## Obsidian check (for the maintainer)

- A Goblin in the Monster Manual: roll the Scimitar's +4 until a 20. "Roll critical
  damage" rolls `2d6+2`. With the dice animation off, the notice carries the button.
- Wren at 0 HP: on the sheet, HP → Critical hit with 3 → two ✗. In the Battle tab, the same on her
  card.
- Ambush fight running: edit `Court thug 2` to `5/32` in the note. The tab follows. Break a row's HP
  cell, and one notice appears.
- Command "Remove dice lines from a session…": the picker lists Session 14 with its count.
- Short Rest on Corin: roll, ×, Finish heals only the dice left.

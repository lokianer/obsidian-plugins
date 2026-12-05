# Code Quality Q2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every function in `plugins/dnd5e-bylokianer/src` and `packages/*/src` stays at cyclomatic
complexity 18 or below and 120 lines or below, enforced as lint errors, with no change in behaviour.

**Intent:** Roadmap item 4 ("dnd5e-byLokianer: code quality", `ROADMAP.md` § Code quality) asks for
step 2 (tables instead of `if` chains in the importers, `tokenize`, `readRow`, `fieldBlock`), step 3
(the largest renderers in named parts: popover, NPC preview, dice stage) and afterwards turning the
lint limits into errors and tightening them. The code has grown since that list was written
(character builder C1–C5, inventory, rests, dialogs), so the targets below are picked by measurement
(2026-12-05), not by the old list: the worst functions now sit in `packages/rules`, which has no
complexity limit at all. There is no separate spec; the roadmap section and `CLAUDE.md` are the
authority.

**Architecture:** Pure refactors. Each area first gets characterisation tests that pin today's output
(returned values, or a DOM shape string for renderers) and pass on the unchanged code; then the big
functions are split into named parts or driven by lookup tables; the same tests must pass unchanged.
The last task makes the limits errors in all three ESLint configs.

**Tech Stack:** TypeScript (strict), ESLint 9 flat config (`complexity`, `max-lines-per-function`,
`eslint-plugin-obsidianmd`), Vitest (file snapshots via `toMatchSnapshot`), happy-dom UI tests
(`test/ui/dom.ts`, `test/ui/obsidian.ts`), pnpm workspaces.

## Measurements (2026-12-05, before this plan)

`pnpm --filter dnd5e-bylokianer lint`: 0 errors, **14 warnings** — 10 `complexity` > 20 (`fromSrdApi`
32, `parseSpellJson` 29, popover `render` 27, `fieldBlock` 26, `levelProblems` 24, `tokenize` 24,
NPC `drawPreview` 24, `readRow` 22, dice stage `finish` 22, block-edit `entries` 21) and 4
`obsidianmd/ui/sentence-case` in `test/ui/views.test.ts` (lines 1075, 1077, 2785, 2786: verbatim SRD
and note text in test data). `packages/rules` and `packages/session` have no complexity rules.

One-off run with `complexity` 10 and `max-lines-per-function` 80 (skip blank lines and comments) over
the plugin's `src` and `packages/*/src`: 115 functions flagged; 105 above complexity 10, 25 above 80
lines, 16 above complexity 20, 2 above 150 lines. Worst by complexity / lines:

| Function                        | File                                       | Complexity | Lines |
| ------------------------------- | ------------------------------------------ | ---------- | ----- |
| `derive`                        | `packages/rules/src/derive.ts:73`          | 85         | 292   |
| `checkRules`                    | `packages/rules/src/check.ts:165`          | 41         | 111   |
| `slotsAt`                       | `packages/rules/src/options.ts:82`         | 40         | 262   |
| `fromSrdApi`                    | `plugins/…/src/monsters/import.ts:212`     | 32         | < 80  |
| `collect`                       | `packages/rules/src/collect.ts:238`        | 31         | 99    |
| `parseSpellJson`                | `plugins/…/src/spells/draft.ts:86`         | 29         | < 80  |
| row arrow in `inventoryEffects` | `packages/rules/src/items.ts:206` (fn 194) | 28 (fn 14) | 121   |
| `ValuePopover.render`           | `plugins/…/src/obsidian/popover.ts:107`    | 27         | 142   |

Also above the target of this plan (complexity > 18 or > 120 lines): `withLoot` 26
(`packages/session/src/loot.ts`), `fieldBlock` 26, `levelProblems` 24, `tokenize` 24, NPC
`drawPreview` 24, `readRow` 22, dice stage `finish` 22, `entries` 21 (`npc/block-edit.ts`),
`fromTools` 20, `fromNote` 20 (`obsidian/battle-store.ts`), battle `renderRow` 20/104,
`featureProblems` 20 (`rules/check.ts`), `applyInventory` 19 (`character/inventory-note.ts`),
`parseDeckNote` 19, `buildFactionView` 19/100, spellbook `renderCard` 19, `appendToLog` 19
(`session/log.ts`); by length `registerCharacters` 148, monster builder `renderForm` 137, dice view
`render` 128.

## Global Constraints

- No behaviour change: same return values, same DOM, same note text, same order of `missing` codes,
  warnings and DOM children. No new UI strings, settings, files in the vault or dependencies.
- Every refactor is guarded first: existing tests, plus characterisation tests written before the
  refactor that **pass on the unchanged code**. For a refactor the TDD cycle is: pin (green) → change
  → same tests green. Never run Vitest with `-u`; a snapshot diff after a refactor is a bug in the
  refactor, not a snapshot to update.
- Characterisation tests stay in the repository as the guard for later changes.
- One task per area; each ends with `pnpm check` green and the task's one-off measurement clean.
- Targets: complexity ≤ 18, function length ≤ 120 (ESLint counts nested arrows inside a method
  towards the method's length). Extracted helpers obey the same limits.
- Prefer lookup tables (`Record`/`readonly` arrays of readers) over `if`/`else if` chains where the
  branches map a key to a value or a small action; prefer named module-level functions over closures
  that capture ten variables. Keep a module's public exports unchanged unless a task says otherwise;
  new helpers are module-private unless a test needs them.
- Repo rules: English everywhere, Prettier (`pnpm format`), never `innerHTML` (tests serialise the DOM
  with `domShape`, never `innerHTML`/`outerHTML`), listeners via `registerEvent`/`registerDomEvent`
  as today, only Obsidian CSS variables. No CSS changes are expected.
- Commits: Conventional Commits, scope `refactor(dnd5e)`, `refactor(rules)`, `refactor(session)` or
  `chore(lint)`; body says what, why, what was left out; no attribution lines. One commit per task,
  only after `pnpm check` is green, and only when the maintainer has asked for commits.
- Snapshot files live in `__snapshots__/` next to the test (Vitest default). If `pnpm format:check`
  objects to them, add `**/__snapshots__/` to `.prettierignore` under "# Generated" in Task 1.

## Review Focus

1. **Order of problem codes.** Splitting `derive`'s one big loop into several passes can reorder
   `sheet.missing`; `levelProblems` and the sheet's warning list read that order. Pinned by the
   snapshots of every example character in Task 1 (`missing` is part of the snapshot) and by a
   character with several problems at once (Task 1, Step 1).
2. **Mutable state across a renderer's handlers.** The popover's slider commit and Reset share
   `expect`/`own`/`before`; split into parts, the handlers must still see one shared state. Pinned in
   Task 5: slide → commit → slide → commit → Reset, asserting the chain of `offerLog` `before`/`after`
   values and the ops written.
3. **Matcher order in table-driven tokenisers.** `tokenize` must try dice before numbers (`2d6`,
   `d%`, `4d6kh3`) and must still map `×`/`−` and reject unknown characters. Pinned in Task 4.
4. **Absent vs null vs zero in importers.** Open5e `strength_save: null` adds no save, `0` does; an
   empty string becomes `null`; a missing `armor_class` list falls back to the number. Pinned in Task 3.
5. **First reason wins in `fieldBlock`.** With several problems in one block (a tab line after an
   under-indented line), the reason of the earliest line is returned. Pinned in Task 4.

---

### Task 1: Rules sheet pipeline (`derive`, `collect`, `inventoryEffects`)

**Files:**

- Modify: `packages/rules/src/derive.ts` (split `derive`, 85/292)
- Modify: `packages/rules/src/collect.ts` (`collect`, 31/99; arrow at :123, 17)
- Modify: `packages/rules/src/items.ts` (row arrow in `inventoryEffects`, 28; function 121 lines)
- Create: `plugins/dnd5e-bylokianer/test/rules-characterisation.test.ts`
- Modify: `packages/rules/test/derive.test.ts` (one snapshot of the fixture `tester()`)
- Modify (only if needed): `.prettierignore`

**Interfaces:**

- Consumes: `derive`, `levelOptions`, `restOptions`, `loadRules`, `srd52` from
  `@obsidian-plugins/rules`; `readCharacter` (`src/character/note.ts`), `readInventory`,
  `readPlay`, `loadExampleVault()` (`test/fixture.ts`).
- Produces (all module-private in `derive.ts`):
  - `interface Tally` — the sets, lists and maps `derive` now declares as locals (`saves`, `skills`,
    `expertise`, `lists`, `masteries`, `half`, `initiative`, `hpGrants`, `senses`, `resistances`,
    `grants`, `missing`, `known`, `book`, `replaced`, `rested`, `proficient`, `expertiseChoices`),
    created by `newTally(mod: Record<Ability, number>): Tally`.
  - `interface Ctx { character: Character; rules: Rules; placed: readonly Placed[]; level: number; amount(a: Amount, owner: string | null): number; classLevel(owner: string | null): number }`
  - `const GRANT_TAKERS: { [K in Grant['kind']]?: (t: Tally, g: Extract<Grant, { kind: K }>, p: Placed, ctx: Ctx) => void }`
    and `takeGrant(t: Tally, grant: Grant, p: Placed, ctx: Ctx): void` (pushes to `t.grants`, then
    dispatches).
  - `const CHOICE_TARGETS: Partial<Record<Choice['gives'], (t: Tally, values: string[], owner: string | null) => void>>`
    for the skill/expertise/tool/language/mastery/spell/spellbook branch.
  - `takeChoice(t: Tally, p: Placed, choice: Choice, ctx: Ctx): void`, with
    `optionsGrounded(...)` and `bookProblem(...)` as its named parts.
  - `sheetProblems(t: Tally, ctx: Ctx): void` (expertise check, duplicates, replacements, rests,
    multiclass, in today's order), `saveValues(...)`, `skillValues(...)`, `hitPoints(...)`
    (returns `{ hp: Value['sources']; hitDice: Sheet['hitDice'] }`), `speedOf(...)`,
    `applyBonuses(...)`.
- `derive(character, rules): Sheet` keeps its signature and stays exported.

- [ ] **Step 1: Write the characterisation tests**

`test/rules-characterisation.test.ts`, `describe('rules characterisation')`:

```ts
const rules = loadRules([srd52()]);
const characters = loadExampleVault()
  .filter((n) => n.frontmatter?.type === 'character')
  .map((n) => ({
    path: n.path,
    c: readCharacter(n.frontmatter)! /* + inventory and play as the sheet reads them */,
  }));

it('reads the seven example characters', () =>
  expect(characters.map((x) => x.path)).toHaveLength(7));
it.each(characters)('derives $path unchanged', ({ c }) =>
  expect(derive(c, rules)).toMatchSnapshot(),
);
it.each(characters)('offers $path the same choices at every level', ({ c }) =>
  expect(
    [null, ...c.levels.map((_, i) => i + 1)].map((at) => levelOptions(c, rules, at)),
  ).toMatchSnapshot(),
);
it.each(characters)('offers $path the same rest choices', ({ c }) =>
  expect(restOptions(c, rules)).toMatchSnapshot(),
);
it('keeps the order of several problems at once', () => {
  /* Wren with a duplicate skill, an unknown replacement, an unknown rest key, a bonus to 'nowhere' and a level-3 multiclass into a class she does not qualify for */
  expect(derive(broken, rules).missing).toMatchSnapshot();
});
```

Build `c` exactly as the character sheet does (the inventory and play fields, as in
`test/character-note.test.ts`). In `packages/rules/test/derive.test.ts` add
`it('derives the fixture tester unchanged', () => expect(derive(tester(), rules)).toMatchSnapshot())`.

- [ ] **Step 2: Run them on the unchanged code**

Run: `pnpm --filter dnd5e-bylokianer exec vitest run test/rules-characterisation.test.ts` and
`pnpm --filter @obsidian-plugins/rules exec vitest run test/derive.test.ts`
Expected: PASS, snapshot files written (`11 written` or so). Commit-ready but not committed yet.

- [ ] **Step 3: Split `derive` into the parts above**

`derive` becomes: collect → bonuses → the two-pass Dexterity/inventory step → scores and modifiers →
`newTally` → `takeGrant` per feature grant and `takeChoice` per choice → `takeGrant` per inventory
grant → `sheetProblems` → the value builders → the returned object. The returned object literal
stays in `derive`. `missing` keeps today's push order.

- [ ] **Step 4: Split `collect` and the `inventoryEffects` row**

`collect.ts`: the `place` closure's per-choice body becomes `placeChoice(...)` (module-level, taking
the `placed`/`unknown` accumulators). `items.ts`: the row arrow becomes `entryProblems(entry, def,
magic, report): void` (the "extra name/bonuses/of" family) plus `rowOf(...)`; `inventoryEffects`
keeps its signature.

- [ ] **Step 5: Run every test and the one-off measurement**

Run: `pnpm test` → PASS, no snapshot written or changed.
Run (in `packages/rules`): `pnpm exec eslint src --rule "complexity: [error, 18]" --rule "max-lines-per-function: [error, {max: 120, skipBlankLines: true, skipComments: true}]"`
Expected: no `complexity`/`max-lines-per-function` error in `derive.ts`, `collect.ts`, `items.ts`.

- [ ] **Step 6: `pnpm format`, `pnpm check`, commit**

`refactor(rules): derive the sheet in named steps`

---

### Task 2: Rules options and checks, session notes (`slotsAt`, `checkRules`, `withLoot`)

**Files:**

- Modify: `packages/rules/src/options.ts` (`slotsAt`, 40/262)
- Modify: `packages/rules/src/check.ts` (`checkRules`, 41/111; `featureProblems`, 20)
- Modify: `packages/session/src/loot.ts` (`withLoot`, 26), `packages/session/src/log.ts`
  (`appendToLog`, 19)
- Test: `plugins/dnd5e-bylokianer/test/rules-characterisation.test.ts` (Task 1, already pins
  `levelOptions`/`restOptions`), `packages/rules/test/check.test.ts`,
  `packages/session/test/session.test.ts`

**Interfaces:**

- Consumes: Task 1's snapshots of `levelOptions`/`restOptions`.
- Produces (module-private):
  - `options.ts`: `interface SlotCtx { character; rules; sheet: Sheet; placed; at: number | null; rest: boolean; level: number; feats: Set<string>; options: Set<string>; earlier: Set<string>; amount(a: Amount, owner: string | null): number }`;
    `slotCtx(character, rules, at, rest): SlotCtx`; `slotFor(ctx: SlotCtx, p: Placed, choice: Choice): ChoiceSlot | null`
    with `restSlot(...)` and `levelSlot(...)` for the `if (rest)` halves; the inner closures
    `offered`, `feat`, `list` and the `taken`/`allowed` switch become module functions taking `ctx`.
    `slotsAt(...)` is then the two loops over `placed` and `choices` calling `slotFor`.
  - `check.ts`: `const DATA_CHECKS: readonly ((rules: Rules, found: string[]) => void)[]` — one named
    checker per data kind, run in today's order; `checkRules` = `found` + loop. `featureProblems`
    split by grant/choice (`grantProblems`, `choiceProblems`).
  - `loot.ts`: `ensureLootSection(lines): Section | null`, `dropBlankRows(lines, at): Section`,
    `insertRows(lines, at, rows, header): Section`, `insertItems(lines, at, items): void`.
  - `log.ts`: the split `appendToLog` needs (name the part after what it finds, e.g. `logInsertAt`).

- [ ] **Step 1: Pin what is not pinned yet**

`check.test.ts`: `it('reports the same problems for a broken fixture', ...)` — a copy of the fixture
with one fault per data kind (duplicate class id, unknown subclass class, feature with an unknown
grant target, choice with an empty list, item with an unknown base…), `expect(checkRules(...)).toMatchSnapshot()`;
plus `expect(checkRules(loadRules([srd52()]))).toEqual([])` if not present.
`session.test.ts`: add the `withLoot` cases the file lacks among: (a) template with two blank table
rows and both rows and items; (b) heading present, no table, rows only; (c) items only after a
table; (d) note without trailing newline — each `toBe` the exact text today's code returns.

- [ ] **Step 2: Run them on the unchanged code** — `pnpm test` → PASS.

- [ ] **Step 3: Refactor `slotsAt`, `checkRules`/`featureProblems`, `withLoot`, `appendToLog` as
      above** — order of slots and of `found` codes unchanged.

- [ ] **Step 4: `pnpm test` → PASS, no snapshot change; one-off measurement in `packages/rules` and
      `packages/session` (command of Task 1 Step 5) → no error in the touched files.**

- [ ] **Step 5: `pnpm format`, `pnpm check`, commit** — `refactor(rules): choice slots and data checks in named parts`
      (session changes in the same commit, body names them).

---

### Task 3: Importers as field tables (`fromSrdApi`, `fromTools`, `parseSpellJson`)

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/monsters/import.ts` (`fromSrdApi` 32, `fromTools` 20)
- Modify: `plugins/dnd5e-bylokianer/src/spells/draft.ts` (`parseSpellJson` 29)
- Test: `plugins/dnd5e-bylokianer/test/monster-import.test.ts`, `plugins/dnd5e-bylokianer/test/spells.test.ts`

**Interfaces:**

- Produces (module-private):
  - `import.ts`: `type Fields<T> = { [K in keyof T]?: (o: Data) => T[K] }` and
    `readFields<T>(o: Data, fields: Fields<T>): Partial<T>`; `SRD_API_FIELDS: Fields<Statblock>`
    and `TOOLS_FIELDS: Fields<Statblock>` for the one-to-one fields; `srdApiBonuses(o: Data): { saves: Bonus[]; skills: Bonus[] }`
    (proficiencies list and Open5e `<ability>_save`/`skills`), `srdApiSenses(o: Data): string`,
    `toolsSpellcasting(o: Data): Entry[]`, `toolsSenses(o: Data): string`. `fromSrdApi(o)` and
    `fromTools(o)` become `{ ...blank(), ...readFields(o, TABLE), <the computed fields> }`.
  - `draft.ts`: `SPELL_JSON_FIELDS: { [K in keyof SpellDraft]?: (o: Record<string, unknown>, base: SpellDraft) => SpellDraft[K] }`;
    `spellLevel(o, base): number`, `spellComponents(o, base): SpellDraft['components']`.
    `parseSpellJson` keeps its signature and its `syntax`/`shape` results.

- [ ] **Step 1: Pin every importer field**

`monster-import.test.ts`: `it.each([['5etools', TOOLS], ['Open5e', OPEN5E], ['5e-bits', …]])('reads %s unchanged', (_, data) => expect(monstersFrom(data)).toMatchSnapshot())`.
Add one Open5e monster with `strength_save: null`, `dexterity_save: 0`, `armor_class` as a number and
no `armor_desc`, `subtype: ''`, `senses` as a string, and assert with `toEqual` on the fields:
`saves` `[{ key: 'dex', bonus: 0 }]`, `subtype` `null`, `acClass` `null`. Add a 5etools monster with
`ac: 15` (not a list), `hp` missing, `alignment` missing, `spellcasting` with `will` only →
snapshot. `spells.test.ts`: snapshot `parseSpellJson` for one 5e-bits, one Open5e (`level_int`,
`dnd_class`, `components: 'V, S, M'`) and one own-shape JSON, plus `level: 12` → base level and
`components: 'G'` → `['S']` with `toEqual`.

- [ ] **Step 2: Run on the unchanged code** — `pnpm --filter dnd5e-bylokianer exec vitest run test/monster-import.test.ts test/spells.test.ts` → PASS.

- [ ] **Step 3: Rewrite the three readers with the tables above.**

- [ ] **Step 4: Same tests PASS, no snapshot change; one-off measurement (plugin dir, command of
      Task 1 Step 5, limited to `src/monsters src/spells`) → no error.**

- [ ] **Step 5: `pnpm format`, `pnpm check`, commit** — `refactor(dnd5e): importers read their fields from tables`

---

### Task 4: Text readers (`tokenize`, `readRow`, `fieldBlock`, `entries`, `parseDeckNote`, `levelProblems`, `applyInventory`)

**Files:**

- Modify: `src/dice/formula.ts` (`tokenize` 24), `src/battle/table.ts` (`readRow` 22),
  `src/yaml/lines.ts` (`fieldBlock` 26), `src/npc/block-edit.ts` (`entries` 21),
  `src/deck/note.ts` (`parseDeckNote` 19), `src/character/level-up.ts` (`levelProblems` 24),
  `src/character/inventory-note.ts` (`applyInventory` 19) — all under `plugins/dnd5e-bylokianer/`
- Test: `test/dice.test.ts`, `test/battle.test.ts`, `test/yaml-lines.test.ts`,
  `test/block-edit.test.ts`, `test/deck.test.ts`, `test/character-level.test.ts`,
  `test/character-inventory.test.ts`

**Interfaces:**

- Produces (module-private):
  - `formula.ts`: `type Lexed = { token: Token; length: number } | 'bad' | null`;
    `const LEXERS: readonly ((rest: string) => Lexed)[] = [lexDice, lexNumber, lexOperator]` in that
    order; `const OPERATORS: Readonly<Record<string, Token>>` with `+ - * / ( )`, `×`→`*`, `−`→`-`;
    `lexKeep(suffix: string, count: number): Keep | 'bad'`. `tokenize` = loop over `LEXERS`.
  - `table.ts`: `readConditions(cell: string): { conditions: Condition[]; concentration: boolean; saves: { ok: number; fail: number } }`
    with `readHp(cell): { hp; maxHp; temp } | null` and `readInit(cell): number | null`.
  - `lines.ts`: `blockStarts(lines, key: TopKey): { indent: number | null; starts: number[] } | Unsupported`,
    `blockEntries(lines, key, starts): Entry[] | null`, `markDuplicates(entries: Entry[]): void`;
    `fieldBlock` keeps its signature and `FieldBlock` type.
  - `block-edit.ts`: `listEnd(lines, keyLine): number`, `readItems(lines, keyLine, end): Item[]`.
  - `level-up.ts`: `classProblems(character, draft, at, rules): string[]` (class, level-20, hp) and
    `deriveProblems(c, at, rules): { codes: string[]; later: Set<number> }` with a
    `MISSING_CODES` table of `[prefix, (rest) => code]` for `replace `/`multiclass `.
  - `deck/note.ts`, `inventory-note.ts`: one extracted part each, named after what it reads.

- [ ] **Step 1: Pin the edges**

`dice.test.ts` `describe('tokenize through parseFormula')`: `parseFormula` results `toEqual`
today's trees for `'2d6+3'`, `'d%'`, `'4d6kh3'`, `'2d20k1'`, `'3×2'`, `'5−d4'`, `'(1d8)*2'`;
`toBeNull()` for `'4d6kh5'`, `'0d6'`, `'d1'`, `'2d6x'`, `'4d6kq1'`. `battle.test.ts`: `readCombat`
of a table whose condition cells hold `concentration, defeated, poisoned (3), down ✓✓✗` and `dead`,
an init of `—` and `abc`, an AC of `—`, an hp of `5 / 20 + 3` → `toEqual` today's rows.
`yaml-lines.test.ts`: `fieldBlock` on a block with an under-indented line followed by a tab line →
`reason: 'indent'`; tab first → `'tabs'`; a `- item` at the entry indent → `'not-a-map'`; two equal
keys → both entries `unsupported: 'duplicate'`. `character-level.test.ts`: a draft with class change,
level 21 and `hp: 0` → `toEqual(['class', 'level-20', 'hp'])` order as today, and one with a later
problem → contains `later:<n>`. Existing deck and inventory tests cover the rest; add a snapshot of
`parseDeckNote` on every deck note of `loadExampleVault()`.

- [ ] **Step 2: Run on the unchanged code** — `pnpm --filter dnd5e-bylokianer test` → PASS.

- [ ] **Step 3: Refactor the seven functions as above.**

- [ ] **Step 4: Same tests PASS, no snapshot change; one-off measurement on the seven files → no error.**

- [ ] **Step 5: `pnpm format`, `pnpm check`, commit** — `refactor(dnd5e): text readers as tables and named steps`

---

### Task 5: Roadmap step 3 renderers (popover, NPC preview, dice stage, dice view)

**Files:**

- Modify: `src/obsidian/popover.ts` (`render`, 27/142), `src/obsidian/npc-dialog.ts`
  (`drawPreview`, 24), `src/obsidian/dice-stage.ts` (`finish`, 22), `src/obsidian/dice-view.ts`
  (`render`, 128 lines)
- Modify: `test/ui/dom.ts` (add `domShape`)
- Test: `test/ui/views.test.ts` (`describe('popover')`, `'New NPC dialog'`, `'dice'`)

**Interfaces:**

- Produces:
  - `test/ui/dom.ts`: `export function domShape(el: Element): string` — one line per element,
    indented two spaces per depth: `tag.class1.class2` (classes sorted), then `[name=value]` for
    every attribute except `class` (sorted), then the `value` property of `input`/`select`/
    `textarea`, then `"text"` for its own text nodes (trimmed, joined). No `innerHTML`/`outerHTML`.
  - `popover.ts` private methods: `renderHead(el, title, mode)`, `renderValue(el, s: PopoverState)`,
    `renderWhy(el, s)`, `renderNote(el, s)`, `renderButtons(el, s)`; `interface PopoverState { world; mode; file: TFile; field: RelationField; row: CardRow | undefined; subjectName; targetName; current; fallback; expect: number | undefined; own: boolean; before: number | null }`
    — one mutable object shared by every handler (Review Focus 2). `render` builds it and calls the
    parts.
  - `npc-dialog.ts`: `previewHeader(card)`, `previewTags(card)`, `previewArchetype(card)`,
    `previewLines(card)`, `previewHint(card, name)`.
  - `dice-stage.ts`: `showMods(r)`, `showResult(r)`, `showVerdict(r): Verdict | null`,
    `markD20(r, v)`.
  - `dice-view.ts`: `renderForm(root)`, `renderBar(root)`, `renderTables(root)`,
    `renderHistoryHead(root)`.

- [ ] **Step 1: Add `domShape` and pin the four renderers**

In `views.test.ts`: popover — `expect(domShape(root.querySelector('.dnd5e-popover')!)).toMatchSnapshot()`
for an inherited value (public), an own value with `why` (public) and a secret value (`'true'`
mode); then the state chain: set the slider to 3, dispatch `change`, flush the debounce and writes
(`settle`), set 1, `change`, click Reset → `offerLog` calls `toEqual([{ before: <own>, after: 3 }, { before: 3, after: 1 }, { before: 1, after: null }])`
(with `from`/`to`/`secret`). NPC dialog — `domShape` of the preview: empty (hint shown), full (race,
class, faction, archetype, a secret line), free race and class. Dice stage — `domShape(stage.el)`
after the existing natural-20 roll, a natural 1, a table roll with no row (`dice.noRow`), German.
Dice view — `domShape` of the opened view (English and German).

- [ ] **Step 2: Run on the unchanged code** — `pnpm --filter dnd5e-bylokianer exec vitest run test/ui/views.test.ts` → PASS.

- [ ] **Step 3: Split the four renderers into the parts above** — same element order, classes,
      listeners registered exactly once per render.

- [ ] **Step 4: Same tests PASS, no snapshot change; one-off measurement on the four files → no error.**

- [ ] **Step 5: `pnpm format`, `pnpm check`, commit** — `refactor(dnd5e): popover, NPC preview and dice stage in named parts`

---

### Task 6: Remaining views and registration (battle, spellbook, monster builder, faction view, characters)

**Files:**

- Modify: `src/obsidian/battle-view.ts` (`renderRow` 20/104), `src/obsidian/battle-store.ts`
  (`fromNote` 20), `src/obsidian/spellbook-view.ts` (`renderCard` 19), `src/obsidian/monster-builder.ts`
  (`renderForm` 137 lines), `src/factions/faction-view.ts` (`buildFactionView` 19),
  `src/obsidian/register/character.ts` (`registerCharacters` 148 lines)
- Test: `test/ui/views.test.ts`, `test/ui/plugin.test.ts`, `test/battle-store.test.ts`,
  `test/faction-view.test.ts`

**Interfaces:**

- Consumes: `domShape` (Task 5).
- Produces: `battle-view.ts` `renderRowHead`, `renderRowStats`, `renderRowConditions`;
  `battle-store.ts` one reader per source kind of `fromNote` (e.g. `fighterFromCharacter`,
  `fighterFromStatblock`) in a `Record` keyed by the note's `type`; `spellbook-view.ts`
  `cardHeader`, `cardMeta`, `cardText`; `monster-builder.ts` `renderIdentity`, `renderNumbers`,
  `renderEntries`, `renderActions` (named after the form's sections); `faction-view.ts` one function
  per view part it builds; `register/character.ts` `registerCharacterViews(plugin, deps)`,
  `registerCharacterCommands(plugin, deps)`, `registerCharacterEvents(plugin, deps)` —
  `registerCharacters` calls the three in today's order, so `plugin.test.ts`'s inline snapshot of
  registrations stays identical.

- [ ] **Step 1: Pin** — `domShape` snapshots of a battle row (player with conditions and death saves,
      monster with temp HP and concentration), of a spellbook card (SRD spell, own spell, German) and
      of the monster builder form (empty, imported); `fromNote` results for every combatant note
      of `loadExampleVault()` (`toMatchSnapshot`); `buildFactionView` already has tests — add a
      snapshot of its result for the example world if not present.

- [ ] **Step 2: Run on the unchanged code** — `pnpm --filter dnd5e-bylokianer test` → PASS.

- [ ] **Step 3: Split the six functions as above.**

- [ ] **Step 4: Same tests PASS, no snapshot change; one-off measurement over the whole plugin `src`
      → no `complexity` > 18 and no function > 120 lines left anywhere.**

- [ ] **Step 5: `pnpm format`, `pnpm check`, commit** — `refactor(dnd5e): battle, spellbook and builder views in named parts`

---

### Task 7: Limits as errors, remaining warnings, docs

**Files:**

- Modify: `plugins/dnd5e-bylokianer/eslint.config.mts`, `packages/rules/eslint.config.mts`,
  `packages/session/eslint.config.mts`
- Modify: `ROADMAP.md` (Code quality: steps 2 and 3 done, limits as errors with the numbers),
  `HANDOFF.md` (rewritten per its structure), `plugins/dnd5e-bylokianer/DECISIONS.md` (one entry: the
  limits and why these numbers)

**Interfaces:**

- Consumes: every earlier task's code at ≤ 18 / ≤ 120.

- [ ] **Step 1: Measure the real maxima**

Run in each of the three folders: `pnpm exec eslint src --rule "complexity: [warn, 1]" --rule "max-lines-per-function: [warn, {max: 1, skipBlankLines: true, skipComments: true}]" -f json`
and take the highest complexity and length reported. Expected: complexity ≤ 18, length ≤ 120.

- [ ] **Step 2: Turn the limits into errors**

Plugin config: `complexity: ['error', C]`, `'max-lines-per-function': ['error', { max: L, skipBlankLines: true, skipComments: true }]`
for `src/**/*.ts`, where C and L are the measured maxima — **expected C = 18, L = 120**; never above
18/120 (if a function is still above, it goes back to its task). Replace the comment ("warnings, so
the functions above them stay a visible to-do list …") with one saying the limits are errors since
2026-12-05 and new code splits instead of raising them. Add the same two rules for `src/**/*.ts` to
both package configs.

- [ ] **Step 3: Clear the other warnings**

The four `obsidianmd/ui/sentence-case` warnings in `test/ui/views.test.ts` are verbatim SRD/note text
in test data, not UI copy: add `'obsidianmd/ui/sentence-case': 'off'` to the existing `test/**/*.ts`
block of the plugin config with that reason as comment. No `eslint-disable` comments in source files.

- [ ] **Step 4: Verify**

Run: `pnpm --filter dnd5e-bylokianer lint` → `0 problems`; `pnpm lint` → no warnings in any package;
`pnpm check` → green. Sanity: temporarily add a 19-branch function to a scratch copy (not committed)
or run `pnpm exec eslint src --rule "complexity: [error, 17]"` and see it fail, proving the rule is
active.

- [ ] **Step 5: Docs**

`ROADMAP.md` § Code quality: tick step 2 and step 3; add "- [x] Limits as errors: complexity 18,
function length 120 (plugin and packages), 2026-12-05." and tick item 4 in the next-steps list.
`HANDOFF.md` rewritten. `DECISIONS.md`: the limits, measured before (115 functions above 10/80,
`derive` 85/292) and after, and what was left out (complexity below 18 for the 40-odd functions at
11–18: not worth the churn now).

- [ ] **Step 6: `pnpm format`, `pnpm check`, commit** — `chore(lint): complexity and function length limits as errors`

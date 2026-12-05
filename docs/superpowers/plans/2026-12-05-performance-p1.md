# Performance P1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dnd5e-byLokianer evaluates no SRD or catalogue data at start-up and re-reads only the
changed note after an edit, with no visible change except speed.

**Architecture:** Every data set becomes a `.json` file imported as text (`?raw`) and parsed once
by an accessor on first use (approach A of the spec). Vault-derived caches sit on a pure
`FileIndex<T>` fed per file by `metadataCache` events, with one full scan on first use.

**Tech Stack:** TypeScript (strict), esbuild 0.28 (one CommonJS `main.js`), Vitest 5 (Vite,
which resolves `?raw` natively), pnpm workspaces, Obsidian API 1.14.

**Spec:** `docs/superpowers/specs/2026-12-05-performance-design.md`

## Global Constraints

- One `main.js` + `styles.css` + `manifest.json`; no sibling data files, no dynamic `import()`.
- No network, `isDesktopOnly: false`, no Node APIs at runtime (`zlib`, `fs`, `path`).
- No new runtime dependency. No compression (approach C is out of this phase).
- No behaviour change for the GM except speed; no new settings, no new UI strings.
- Repository data stays readable: `.json` files pretty-printed (Prettier); the build minifies them.
- Every listener via `plugin.registerEvent`; derived state cached per file, never a vault rescan
  per change.
- Commits: Conventional Commits with scope `perf(dnd5e)` / `perf(rules)`, no attribution lines,
  one per task, each after `pnpm check` is green. Commit only when the maintainer asks.
- English in code, comments and docs.

## Review Focus

1. A note created before the first scan of an index (e.g. a `type: spell` note while the
   Spellbook was never opened) must appear when the index is first used — the first scan sees
   it, the per-file event before it must not leave a half-built index. Test in Task 4.
2. A renamed note keeps its entry under the new path and drops the old one, in every index
   (own spells, own monsters, library, world notes). Test in Task 4 (`FileIndex.rename`) and
   Task 5.
3. A frontmatter edit that changes a faction value (`relations:`) still rebuilds the world and
   refreshes cards; a body-only edit does not. Test in Task 5.
4. A malformed data JSON (hand-edited German text with a trailing comma) must fail the tests and
   the build, not the plugin at first use. Test in Task 3 (every accessor parsed in a test) and
   the build plugin's `JSON.parse` at bundle time (Task 1).
5. Two views asking for a set at once (Spellbook and statblock spell links on start-up) parse it
   once and get the same array (identity). Test in Task 2 and Task 3.

---

### Task 1: Measurement script and `?raw` text imports in the build

**Files:**

- Create: `plugins/dnd5e-bylokianer/scripts/measure-bundle.mjs`
- Create: `plugins/dnd5e-bylokianer/src/raw.d.ts`, `packages/rules/src/raw.d.ts`
- Modify: `plugins/dnd5e-bylokianer/esbuild.config.mjs` (add the plugin to the `main.js` context)
- Modify: `plugins/dnd5e-bylokianer/package.json` (script `"measure": "node scripts/measure-bundle.mjs"`)

**Interfaces:**

- Produces: imports of the form `import text from './x.json?raw'` typed `string`, in the build
  (esbuild plugin) and in Vitest (native). Produces `pnpm --filter dnd5e-bylokianer measure`.

- [ ] **Step 1: Write the measurement script.** It builds `src/main.ts` with the production
      options of `esbuild.config.mjs` (same plugin list) into a temporary directory under
      `os.tmpdir()` with `metafile: true`, prints `main.js` bytes, the 15 largest inputs by
      `bytesInOutput`, then loads the output 5 times in a fresh `vm.Script` (wrapped as
      `(function(exports, require, module){…})`, `obsidian`/`@codemirror/*`/`electron` stubbed with a
      Proxy whose capitalised keys are empty classes) and prints the median compile and eval ms.
- [ ] **Step 2: Run it on the unchanged code and record the baseline** in the task's commit
      body. Expected about: `4,828,742 bytes`, compile ≈ 64 ms, eval ≈ 12 ms, top input
      `src/catalogue/monsters.ts`.
- [ ] **Step 3: Add `rawText()` to `esbuild.config.mjs`**: an esbuild plugin with `onResolve`
      for `/\?raw$/` (resolve the path without the suffix against `args.resolveDir`, namespace
      `raw`) and `onLoad` returning `{ contents: JSON.stringify(JSON.parse(text)), loader: 'text' }`
      for `.json` (minified; a parse error fails the build with the file name) and the text as is
      otherwise. Both `raw.d.ts` files: `declare module '*?raw' { const text: string; export default text; }`.
- [ ] **Step 4: Verify.** `pnpm check` green; `pnpm --filter dnd5e-bylokianer measure` prints the
      same numbers as Step 2 (nothing imports `?raw` yet).
- [ ] **Step 5: Commit** `perf(dnd5e): bundle measurement and text imports`.

### Task 2: SRD 5.2.1 rules data parsed on first use

**Files:**

- Modify: `packages/rules/src/srd52.ts`, `packages/rules/src/index.ts`
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/register/character.ts:240` and every other caller
- Modify: `packages/rules/test/*.test.ts` that import `SRD_52` (8 files), plugin tests that do
  (`character-*.test.ts`)
- Test: `packages/rules/test/srd52.test.ts`

**Interfaces:**

- Consumes: `?raw` imports (Task 1).
- Produces: `export function srd52(): RulesData` from `@obsidian-plugins/rules` (replaces the
  constant `SRD_52`, which is removed). Parses the thirteen JSON files once, concatenating
  `items` and `magic-items` as today.

- [ ] **Step 1: Write the failing test** in `srd52.test.ts`:

```ts
it('parses the SRD 5.2.1 once, on first use', () => {
  const a = srd52();
  expect(srd52()).toBe(a);
  // Counts copied from today's `SRD_52` before the change (items includes the 328 magic items).
  expect(a.items.length).toBe(ITEMS_BEFORE);
  expect(a.classes.length).toBe(CLASSES_BEFORE);
});
```

- [ ] **Step 2: Run** `pnpm --filter @obsidian-plugins/rules test` — FAIL, `srd52` is not exported.
- [ ] **Step 3: Implement `srd52(): RulesData`** in `srd52.ts`: thirteen `import x from '../data/srd-5.2.1/x.json?raw'`,
      a module-level `let data: RulesData | null = null` and `data ??= { … JSON.parse(x) … }`.
      Replace `SRD_52` by `srd52()` at every call site (`loadRules([srd52()])`).
- [ ] **Step 4: Run** `pnpm check` — PASS; `measure` shows the `srd-5.2.1/*.json` inputs as one
      string each and a lower compile time.
- [ ] **Step 5: Commit** `perf(rules): parse the SRD 5.2.1 data on first use`.

### Task 3: Monster, spell and German text sets parsed on first use

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/monsters/srd-monsters.json`, `src/spells/srd-spells.json`,
  `src/catalogue/monsters.json`, `src/catalogue/spells.json`, `src/monsters/de-texts.json`,
  `src/spells/de-texts.json` (pretty-printed by Prettier)
- Delete: `src/monsters/srd-monsters.ts`, `src/spells/srd-spells.ts`, `src/catalogue/monsters.ts`,
  `src/catalogue/spells.ts`, `src/monsters/de-texts/`, `src/spells/de-texts/`
- Create: `src/monsters/data.ts`, `src/spells/data.ts`, `src/catalogue/data.ts` (accessors)
- Modify: `scripts/monsters-from-srd.mjs:183`, `scripts/spells-from-srd.mjs:72`,
  `scripts/catalogue/build-monsters.mjs:196`, `scripts/catalogue/build-spells.mjs:114` (write
  JSON), `src/monsters/meta.ts:341`, `src/spells/meta.ts:286`, `src/obsidian/register/{monsters,spells,character}.ts`,
  `src/obsidian/{monster-manual-view,spellbook-view}.ts`, the NOTICE.md files' path mentions
- Modify: tests `monsters.test.ts`, `spells.test.ts`, `catalogue*.test.ts`, `ui/views.test.ts`,
  `character-*.test.ts`
- Test: `plugins/dnd5e-bylokianer/test/data.test.ts`

**Interfaces:**

- Consumes: `?raw` imports (Task 1).
- Produces (each parses its string once, returns the same frozen-by-convention array/record):
  - `srdMonsters(): readonly SrdMonster[]`, `deMonsterTexts(): Readonly<Record<string, DeMonsterText>>` in `src/monsters/data.ts`
  - `srdSpells(): readonly SrdSpell[]`, `deSpellTexts(): Readonly<Record<string, DeText>>` in `src/spells/data.ts`
  - `catalogueMonsters(): readonly SrdMonster[]`, `catalogueSpells(): readonly SrdSpell[]` in `src/catalogue/data.ts`
  - The constants `SRD_MONSTERS`, `SRD_SPELLS`, `CATALOGUE_MONSTERS`, `CATALOGUE_SPELLS`, `DE_TEXTS` are removed.

- [ ] **Step 1: Convert the data once.** A throw-away script in the scratchpad imports today's
      modules (via `jiti`) and writes each set with `JSON.stringify(value, null, 2)`; the two
      German text sets are the merged records of their `index.ts`. Then `pnpm format`. Not committed.
- [ ] **Step 2: Write the failing test** `test/data.test.ts`:

```ts
it.each([
  ['srdMonsters', srdMonsters, 334],
  ['srdSpells', srdSpells, 319],
  ['catalogueMonsters', catalogueMonsters, 1209],
  ['catalogueSpells', catalogueSpells, 599],
])('%s parses once and keeps every record', (_name, load, count) => {
  const list = load();
  expect(load()).toBe(list);
  expect(list).toHaveLength(count);
  for (const x of list)
    expect(typeof x.index === 'string' && typeof x.name === 'string').toBe(true);
});
it('has a German text for every SRD monster and spell that had one', () => {
  expect(Object.keys(deMonsterTexts()).length).toBe(DE_MONSTER_COUNT); // today's count
  expect(Object.keys(deSpellTexts()).length).toBe(DE_SPELL_COUNT); // today's count
});
```

      Also a shape test per set: every `SrdMonster` has `cr`, `type`, `size`, `ac`, `hp`, `yaml`
      (or the catalogue's stat-block fields) of the right `typeof` — the compile-time types the
      literals had.

- [ ] **Step 3: Run** `pnpm --filter dnd5e-bylokianer test -- data` — FAIL, the modules do not exist.
- [ ] **Step 4: Implement the three `data.ts` modules** (`let x: T | null = null; export const f = () => (x ??= JSON.parse(text) as T)`),
      switch every caller and test to the accessors, delete the old modules, point the four
      generators at the `.json` files (writing `JSON.stringify(list, null, 2)`). In
      `register/character.ts:241` build `spellsById` lazily (`??=` on first `spell(id)`).
- [ ] **Step 5: Run** `pnpm check` — PASS. Run each generator once in dry form if it has
      inputs locally, else confirm by reading that the output path and format changed only.
- [ ] **Step 6: Run** `pnpm --filter dnd5e-bylokianer measure` — the bundle's compile + eval at
      most 60 % of the Task 1 baseline (≤ 46 ms on the reference machine). Record the numbers.
- [ ] **Step 7: Commit** `perf(dnd5e): parse monsters, spells and German texts on first use`.

### Task 4: `FileIndex` and per-file own spells, own monsters and library

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/file-index.ts`
- Modify: `src/obsidian/own-spells.ts`, `src/obsidian/own-monsters.ts`, `src/obsidian/library.ts`,
  `src/main.ts:38`, `src/obsidian/register/spells.ts:28`, `src/obsidian/register/monsters.ts:73`
- Test: `plugins/dnd5e-bylokianer/test/file-index.test.ts`

**Interfaces:**

- Produces in `src/file-index.ts` (pure, no Obsidian):

```ts
export class FileIndex<T> {
  constructor(equal?: (a: T, b: T) => boolean); // default: JSON.stringify equality
  /** Sets or (value null) removes the path's entry; true when anything changed. */
  set(path: string, value: T | null): boolean;
  delete(path: string): boolean;
  /** Moves an entry; true when the old path had one. */
  rename(oldPath: string, newPath: string): boolean;
  has(path: string): boolean;
  /** Entries in path order, stable across calls until the next change. */
  values(): readonly T[];
  /** Replaces everything (the first full scan); true when anything changed. */
  reset(entries: Iterable<readonly [string, T]>): boolean;
}
```

- `OwnSpells`, `OwnMonsters`, `Library` keep their public API (`list` / `sections`,
  `onChange`, `reload`) and gain `ensureLoaded(): void` — the first call starts the full scan;
  `list`/`sections` call it. Listeners fire only when `FileIndex` reports a change.

- [ ] **Step 1: Write the failing tests** `test/file-index.test.ts`: `set` new → true, same value
      → false, changed value → true; `set(path, null)` on a missing path → false; `delete`;
      `rename` moves the entry and `values()` reflects the new path order; `rename` of an unknown
      path → false; `reset` with the same entries → false; `values()` returns the same array
      (identity) between changes and a new one after a change (Review Focus 5).
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- file-index` — FAIL.
- [ ] **Step 3: Implement `FileIndex<T>`** (a `Map` plus a cached sorted `values` array cleared
      on change).
- [ ] **Step 4: Rewire the three caches.** `changed` re-reads only that file (`cachedRead`) and
      `set`s its parsed value (null when it no longer qualifies); `deleted` → `delete`; `rename` →
      `rename`; drop `OwnSpells`' `resolved` listener. Events before the first scan are ignored
      (the scan will see the file — Review Focus 1). Remove the `onLayoutReady(… reload())` calls
      in `main.ts`, `register/spells.ts`, `register/monsters.ts`; the first `list` / `sections`
      access triggers the scan and listeners fire when it lands (views already re-render on
      `onChange`). `Library` keeps sections per file and merges them in `sections`.
- [ ] **Step 5: Run** `pnpm check` — PASS. Add a note to `examples/vault/` only if no existing
      note covers own spells/monsters and a library note (check `Home.md`; they exist from S3/M3/K1).
- [ ] **Step 6: Commit** `perf(dnd5e): own spells, own monsters and library cached per file`.

### Task 5: Faction world and session history rebuilt only when needed

**Files:**

- Modify: `src/obsidian/world-cache.ts`, `src/obsidian/notes.ts`, `src/obsidian/session-log.ts:91-330`
- Create: `src/factions/note-inputs.ts` (pure: `noteInputChanged`)
- Test: `plugins/dnd5e-bylokianer/test/world-cache.test.ts` (pure part), `test/history.test.ts` (extend)

**Interfaces:**

- Consumes: `FileIndex<T>` (Task 4).
- Produces:
  - `export function noteInputChanged(before: NoteInput | undefined, after: NoteInput | undefined): boolean`
    in `src/factions/note-inputs.ts` — true when frontmatter (deep) or `frontmatterBroken` differ
    or the note appeared/disappeared.
  - `notes.ts`: `export async function noteInput(app: App, file: TFile): Promise<NoteInput>`
    (the per-file body of today's `collectNotes`, which stays for the first build).
  - `WorldCache` keeps `current`, `get()`, `onChange`, `rebuild()`; internally a
    `FileIndex<NoteInput>`; `changed`/`deleted`/`rename` update one entry and schedule a
    rebuild only when it reported a change; the `resolved` listener only finishes a first build
    that started before the cache was resolved.
  - `SessionLog` keeps parsed logs per path with the file's `stat.mtime`; `reload()` re-reads
    only sessions whose mtime changed or that are new, drops removed ones, then `buildHistory`.

- [ ] **Step 1: Write the failing tests.** `noteInputChanged`: same frontmatter in a new object
      → false; `relations:` value changed → true; `frontmatterBroken` toggled → true; note
      added/removed → true; key order changed only → false (Review Focus 3). In
      `history.test.ts`: `buildHistory` over cached entries equals today's result for the
      example vault fixture (guards the session-log refactor).
- [ ] **Step 2: Run** `pnpm --filter dnd5e-bylokianer test -- world-cache history` — FAIL.
- [ ] **Step 3: Implement `noteInputChanged`, `noteInput`, the `WorldCache` and `SessionLog`
      changes** as in Interfaces. Rename → `FileIndex.rename` plus a rebuild (paths are part of
      the world: `notePath`, campaign scope — Review Focus 2).
- [ ] **Step 4: Run** `pnpm check` — PASS.
- [ ] **Step 5: Docs.** Plugin `DECISIONS.md`: new section "2026-12-05 · Performance P1"
      (data as JSON text parsed on first use, approach A; caches per file; what was left out:
      compression, the on-demand scans). `CHANGELOG.md` (Unreleased → Changed): faster start-up
      with the Task 1 and Task 3 numbers. `README.md` only if it names data files. Root
      `ROADMAP.md` item 5 → built, awaiting the check; `HANDOFF.md` rewritten. `examples/vault/Home.md`
      gains no row (no new feature).
- [ ] **Step 6: Commit** `perf(dnd5e): rebuild the faction world and session history only on real changes`.

## Check in Obsidian (maintainer)

Start-up feels faster on desktop and phone; Spellbook, Monster Manual (incl. own and library
entries), character sheet (spells, items), faction card and view, session-log tooltips and the
battle tracker behave as before; a new `type: spell` note appears in the Spellbook; a renamed
library note keeps its sections; typing in a plain note no longer causes card flicker or delay.

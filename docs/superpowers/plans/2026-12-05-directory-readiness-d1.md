# Directory readiness D1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Intent.** dnd5e-byLokianer should pass Obsidian's community directory review the day the
maintainer decides to submit it, without this phase publishing anything. D1 audits the plugin
against Obsidian's current guidelines, submission requirements and developer policies, fixes what
can be fixed inside the repository, and leaves every outward action (a release, the mirror
repository, the submission on community.obsidian.md) and every legal call (the name, the catalogue
data) to the maintainer as questions. It also adds the first item of roadmap item 6: a script that
installs a build into any vault.

**Authority:** `CLAUDE.md` (principles, commits, phases), `ROADMAP.md` item 6 _Distribution_ and
section _Before the community directory_. This plan replaces a spec; the audit below is its
requirements list.

**Goal:** The plugin lints clean under the current `eslint-plugin-obsidianmd`, its manifest and
README meet the submission rules, its listeners clean up on every path, and
`pnpm --filter dnd5e-bylokianer install-vault <path>` installs a build into any vault.

**Architecture:** No new module boundaries. Two small pure helpers are extracted where a leak is
fixed (`waitForIndex`) or a script is made testable (`installTarget`); everything else is
configuration, text and two local fixes.

**Tech Stack:** TypeScript 6, esbuild, Vitest 5 (+ happy-dom for `test/ui`), ESLint 9 with
`eslint-plugin-obsidianmd` 0.6.0, pnpm 12 workspaces, Node 24.

**Spec:** none; this plan, `ROADMAP.md` (item 6, _Before the community directory_).

## Global Constraints

- Nothing outward: no tag, no GitHub release, no mirror repository, no PR or entry on
  community.obsidian.md or obsidian-releases. `manifest.json` `version` stays `0.1.0`.
- No new runtime dependency. Dev dependency change: `eslint-plugin-obsidianmd` 0.4.2 → 0.6.0 only
  (justification: the directory's automated review runs this plugin's rules; 0.4.2 lacks
  `no-await-chainable`, the `@since`-less `no-unsupported-api` checks and the manifest/LICENSE
  checks).
- Manifest description: ≤ 250 characters, starts with an action verb, ends with a period, no emoji
  or special characters, acronyms and proper nouns capitalised, not "This is a plugin…".
- The plugin's name and the words "D&D"/"dnd5e" stay as they are until the maintainer answers Q1.
- Sentence case for every English UI string; no default hotkeys; no `innerHTML`; listeners via
  `registerEvent` or explicitly removed; console shows errors only.
- `isDesktopOnly: false`: no `fs`, `child_process` or Node `path` in `src/`. The install script is
  a dev tool in `scripts/` and may use Node.
- English in code and docs; Conventional Commits with scope `dnd5e`; no attribution trailers;
  commit only when the maintainer asks; `pnpm format` and `pnpm check` green before it.

## Review Focus

1. A vault path with spaces or a trailing slash/backslash (`"D:/My Vault/"`) — the install script
   must resolve it and find `.obsidian/` the same as without.
2. A path that is a file, does not exist, or is a folder without `.obsidian/` (a notes folder, the
   repository root) — refuse with a message and exit code 1, write nothing.
3. A popover opened in a popout window and closed in the main window (or closed before its
   `setTimeout(0)` ran) — no `pointerdown`/`keydown` listener may remain on either document.
4. `ctx.indexed(path)` timing out because the note never changes (written identically, or Obsidian
   indexed it before the listener) — its `metadataCache` listener must be gone afterwards.
5. A vault with many unreadable notes (a sync conflict, a binary-ish `.md`) — the console gets one
   error line per scan, not one per note.

---

## Audit

Sources (fetched 2026-12-05): Plugin guidelines
<https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines>; Submission requirements for plugins
<https://docs.obsidian.md/community-directory/submission-requirements-for-plugins>; Developer
policies <https://docs.obsidian.md/community-directory/developer-policies>; Submit your plugin
<https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin>; obsidian-releases README
<https://github.com/obsidianmd/obsidian-releases/blob/master/README.md>; the automated review
<https://obsidian.md/blog/future-of-plugins/>; `eslint-plugin-obsidianmd`
<https://github.com/obsidianmd/eslint-plugin> (README, `CHANGELOG.md`, `docs/configuration.md`),
npm latest 0.6.0 <https://registry.npmjs.org/eslint-plugin-obsidianmd/latest>; Wizards of the Coast
Fan Content Policy <https://company.wizards.com/en/legal/fancontentpolicy>; SRD 5.2.1
<https://www.dndbeyond.com/srd>.

What the review is today: since May 2026 submissions go through community.obsidian.md, not a PR to
obsidian-releases. The directory reads `manifest.json` at HEAD of the plugin repository's default
branch (with `README.md` and `LICENSE` at its root) and installs from the GitHub release whose tag
equals `manifest.json` `version` exactly (`x.y.z`), assets `main.js`, `manifest.json`,
`styles.css`. Every version is scanned automatically (developer policies, the obsidianmd ESLint
rules with most rules downgraded to warnings and security rules as errors, known vulnerabilities,
malware); a failing version leaves search within 24 hours. Closed source is not accepted. The scanner
sets `tsconfigRootDir` to the plugin root; a forum report (Aug 2026) describes mass `no-unsafe-*`
false positives on a monorepo whose internal packages it could not resolve. **No size limit for
`main.js` is documented** in any of the pages above.

Wizards of the Coast (summary, not legal advice): the Fan Content Policy (last updated
2017-11-15) covers free fan content, does not mention software, and forbids Wizards logos and
trademarks without prior written consent; it asks for the notice "_[Title] is unofficial Fan Content
permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials
used are property of Wizards of the Coast. ©Wizards of the Coast LLC._" The SRD's CC-BY-4.0 licence
explicitly does not license trademarks; the SRD 5.1 legal text allows "compatible with fifth
edition" / "5E compatible" (not confirmed for 5.2.1). In the directory today 12 plugins carry
"DnD"/"5e" in name or id (e.g. `dnd-hp-tracker`, `dnd-charactersheet`, `fifth-edition-character-sheet`,
`onednd-character-sheet`) — precedent, not clearance. `dnd5e-bylokianer` is free among 11,241 ids.

Severity: **B** blocks the directory, **M** a reviewer or the scanner flags it, **m** minor, **ok**
checked and passing.

| #   | Sev | Guideline                                               | Finding                                                                                                                                                                                                                                                                                                                                                            | Where                                                      | Task  |
| --- | --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ----- |
| 1   | B   | Release tag equals `version`                            | Tags are `dnd5e-bylokianer-<version>`; the directory needs a bare `0.1.0` in the plugin's own repository.                                                                                                                                                                                                                                                          | `.github/workflows/release.yml:34`                         | Q3    |
| 2   | B   | Source reviewable, manifest/README/LICENSE at root      | The plugin depends on `@obsidian-plugins/rules` and `session` via `workspace:*`; a mirror of the subfolder alone neither builds nor type-resolves for the scanner.                                                                                                                                                                                                 | `plugins/dnd5e-bylokianer/package.json:39-40`              | Q3    |
| 3   | B   | Developer policies: licences, copyright                 | The catalogues ship names, stats and paraphrased summaries of non-SRD books (260 spells, 1,209 monsters incl. `mm25`, `ai`, `vgm`…) — not covered by CC-BY-4.0.                                                                                                                                                                                                    | `src/catalogue/spells.json`, `src/catalogue/monsters.json` | Q2    |
| 4   | M   | Description rules                                       | "Game-master tools for D&D 5e: …" starts with a noun, uses `&` and `:`, and omits the character builder.                                                                                                                                                                                                                                                           | `manifest.json:6`                                          | T3    |
| 5   | M   | Trademark in the name                                   | Name `dnd5e-byLokianer`, description "D&D 5e".                                                                                                                                                                                                                                                                                                                     | `manifest.json:3,6`                                        | Q1    |
| 6   | M   | Automated review = current obsidianmd rules             | `eslint-plugin-obsidianmd` 0.4.2; current 0.6.0. Missing: `no-await-chainable`, `@since`-less `no-unsupported-api` (checks `minAppVersion` 1.8.7), `validate-manifest`/`validate-license` on JSON/LICENSE, `prefer-instanceof` on event targets (e.g. `inline-markdown.ts:16`). `ui/sentence-case` is off in `recommended` since 0.5 — must be enabled explicitly. | `package.json:28`, `eslint.config.mts:31`                  | T1    |
| 7   | M   | Fan content notice                                      | README's Attribution has the SRD statements but no "unofficial, not endorsed by Wizards" notice.                                                                                                                                                                                                                                                                   | `README.md:829`                                            | T3    |
| 8   | m   | Release resources on unload                             | `indexed()` removes its `metadataCache` listener only when the note changes; on the 2 s timeout it stays for the plugin's lifetime and past unload.                                                                                                                                                                                                                | `src/obsidian/register/context.ts:110-117`                 | T2    |
| 9   | m   | Release resources; popout windows                       | The popover adds listeners to `activeDocument` at open and removes them from `activeDocument` at close — a different document after a window switch; a close in the same tick leaves the deferred `pointerdown` listener behind.                                                                                                                                   | `src/obsidian/popover.ts:85-87,111-112`                    | T2    |
| 10  | m   | No console noise                                        | `console.warn` per unreadable note on every scan.                                                                                                                                                                                                                                                                                                                  | `src/obsidian/vault-index.ts:72,98`                        | T2    |
| 11  | m   | Accurate metadata                                       | `package.json` description still "factions and their relations".                                                                                                                                                                                                                                                                                                   | `package.json:4`                                           | T3    |
| 12  | m   | README content                                          | _Installing_ knows only the ZIP; _Development_ only `install-example`.                                                                                                                                                                                                                                                                                             | `README.md:759-784`                                        | T3/T4 |
| 13  | m   | Prefer `async`/`await` over `.then()`                   | 23 `.then(` chains in 10 files (e.g. `inline-markdown.ts:11`, `battle-view.ts`). Style only; not a review error. Left out of D1.                                                                                                                                                                                                                                   | `src/obsidian/*`                                           | —     |
| 14  | ok  | `isDesktopOnly`, Node APIs                              | `false`; no Node imports in `src/` (`obsidianmd/no-nodejs-modules` on).                                                                                                                                                                                                                                                                                            | `manifest.json:9`                                          |       |
| 15  | ok  | No default hotkeys; command ids                         | 23 `addCommand`, none with `hotkeys`, no id contains the plugin id.                                                                                                                                                                                                                                                                                                | `src/obsidian/register/*.ts`                               |       |
| 16  | ok  | Sentence case                                           | English command and settings strings are sentence case.                                                                                                                                                                                                                                                                                                            | `src/i18n/strings.ts:7-862`                                |       |
| 17  | ok  | No `innerHTML`/`outerHTML`/`insertAdjacentHTML`         | None.                                                                                                                                                                                                                                                                                                                                                              | `src/`                                                     |       |
| 18  | ok  | `registerEvent`                                         | 17 `registerEvent`; the two ad-hoc `.on` use `offref` (`register/character.ts:351`, `context.ts:112` — see 8). No `detachLeavesOfType` in `onunload`.                                                                                                                                                                                                              | `src/obsidian/`                                            |       |
| 19  | ok  | Settings headings                                       | `setHeading()` only, no top-level heading, no "settings" in a heading.                                                                                                                                                                                                                                                                                             | `src/obsidian/settings.ts:380,392`                         |       |
| 20  | ok  | Vault over Adapter; `normalizePath`                     | No `.adapter`; edits via `vault.process`/`processFrontMatter`; `normalizePath` at 14 places.                                                                                                                                                                                                                                                                       | `src/obsidian/`                                            |       |
| 21  | ok  | `getActiveViewOfType`, no `activeLeaf`, no global `app` | All `app` are `this.plugin.app` or parameters.                                                                                                                                                                                                                                                                                                                     | `card-view.ts:217`, `register/factions.ts:89`              |       |
| 22  | ok  | Styles via classes and variables                        | `setCssProps` sets custom properties only; `setCssStyles` positions the popover (`popover.ts:128`); CSS uses Obsidian colour variables (one `#000` in a mask, `dice-stage.css:49`).                                                                                                                                                                                | `styles/`                                                  |       |
| 23  | ok  | `main.js` size                                          | 5.5 MB; no documented limit. Parsing is deferred since P1.                                                                                                                                                                                                                                                                                                         | `main.js`                                                  |       |
| 24  | ok  | `fundingUrl`                                            | Absent, which is right unless donations are accepted.                                                                                                                                                                                                                                                                                                              | `manifest.json`                                            | Q4    |
| 25  | ok  | LICENSE, `versions.json`, id                            | MIT; `{"0.1.0": "1.8.7"}`; id unique, no "obsidian".                                                                                                                                                                                                                                                                                                               | `LICENSE`, `versions.json`                                 |       |
| 26  | ok  | Policies: network, telemetry, ads, accounts             | None used; nothing to disclose.                                                                                                                                                                                                                                                                                                                                    | `src/`                                                     |       |

Counts: **3 B, 4 M, 6 m** (one, #13, deliberately left out), 13 ok.

### Questions for the maintainer (D1 builds without them; their answers shape D2 and the submission)

- **Q1 Name.** Keep "dnd5e-byLokianer" and "D&D 5e" in the description (directory precedent), or
  rename to a trademark-free name with "compatible with fifth edition" in the description? The id
  `dnd5e-bylokianer` is permanent once listed. Ask Wizards in writing, or decide alone?
- **Q2 Catalogue data.** Ship the non-SRD catalogue (names, stats, own summaries) in the directory
  build, ship SRD-only there, or move the catalogue to an optional import?
- **Q3 Mirror shape.** A mirror holding the whole source (plugin plus `packages/rules`,
  `packages/session`, building standalone), or move the plugin to its own repository? And bare
  `x.y.z` tags there.
- **Q4 Funding.** A `fundingUrl` (GitHub Sponsors, Buy Me a Coffee) or none?

### File structure

- Modify `plugins/dnd5e-bylokianer/package.json` — devDependency bump, `install-vault` script,
  description.
- Modify `plugins/dnd5e-bylokianer/eslint.config.mts` — explicit `ui/sentence-case`; whatever the
  upgrade guides require.
- Create `plugins/dnd5e-bylokianer/src/obsidian/wait-for-index.ts` — the leak-free "wait until
  Obsidian indexed this note".
- Modify `src/obsidian/register/context.ts`, `src/obsidian/popover.ts`, `src/obsidian/vault-index.ts`.
- Modify `manifest.json`, `README.md`, `CHANGELOG.md`.
- Create `plugins/dnd5e-bylokianer/scripts/install-vault.mjs` + `install-vault.d.mts`; delete
  `scripts/install-example.mjs` (the `install-example` script calls the new one with the example
  vault).
- Tests: `test/wait-for-index.test.ts`, `test/manifest.test.ts`, `test/install-vault.test.ts`,
  additions to `test/ui/views.test.ts` (popover) and `test/vault-index.test.ts`.

---

### Task 1: Current Obsidian lint rules

**Files:**

- Modify: `plugins/dnd5e-bylokianer/package.json:28`
- Modify: `plugins/dnd5e-bylokianer/eslint.config.mts:31-49`
- Modify: whichever `src/` files the new rules flag
- Test: `pnpm --filter dnd5e-bylokianer lint`

**Interfaces:**

- Consumes: nothing.
- Produces: a lint run equal in rules to the directory's scanner (recommended config, errors kept
  as errors), which Tasks 2–4 must pass.

- [ ] **Step 1: Upgrade and see what fails**

Read the upgrade guides linked from <https://github.com/obsidianmd/eslint-plugin> (0.5.0, 0.5.1,
0.6.0). Run `pnpm --filter dnd5e-bylokianer add -D eslint-plugin-obsidianmd@0.6.0`, then
`pnpm --filter dnd5e-bylokianer lint`.
Expected: findings (at least `prefer-instanceof` at `src/obsidian/inline-markdown.ts:16`; any
`no-unsupported-api` names an API newer than `minAppVersion` 1.8.7). Record the list in the daily
report.

- [ ] **Step 2: Keep sentence case on**

In the `src/**/*.ts` block of `eslint.config.mts` add `'obsidianmd/ui/sentence-case': 'error'` (off in
`recommended` since 0.5.0; CLAUDE.md requires it). If 0.5 changed how `manifest.json` is linted
(`json/json` language, `validate-manifest`), adjust the `allowDefaultProject`/`extraFileExtensions`
block as the guide says; keep `LICENSE` lintable from the plugin root.

- [ ] **Step 3: Fix every finding in code, not by disabling**

`prefer-instanceof` on event targets: use `event.target instanceof activeWindow.Element` style
checks as the rule suggests (or Obsidian's `target.instanceOf(Element)`). `no-unsupported-api`:
prefer a fallback for an API newer than 1.8.7; if none exists, stop and ask the maintainer —
raising `minAppVersion` means a new version and a `versions.json` entry, which is a release
decision.
A disable comment is acceptable only for a false positive, with a one-line reason.

- [ ] **Step 4: Verify**

Run: `pnpm --filter dnd5e-bylokianer lint && pnpm --filter dnd5e-bylokianer typecheck && pnpm --filter dnd5e-bylokianer test`
Expected: exit 0, 0 problems, all tests pass.

---

### Task 2: Listeners that always clean up, quiet console

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/obsidian/wait-for-index.ts`
- Modify: `src/obsidian/register/context.ts:110-117`
- Modify: `src/obsidian/popover.ts:64-113`
- Modify: `src/obsidian/vault-index.ts:66-100`
- Test: `test/wait-for-index.test.ts` (new), `test/ui/views.test.ts`, `test/vault-index.test.ts`

**Interfaces:**

- Consumes: Task 1's lint rules.
- Produces: `waitForIndex(cache: Pick<MetadataCache, 'on' | 'offref'>, path: string, timeoutMs: number): Promise<void>` in `wait-for-index.ts`; `Context.indexed` keeps its signature `(path: string) => Promise<void>` and calls `waitForIndex(app.metadataCache, path, 2000)`.

- [ ] **Step 1: Write the failing tests**

```ts
// test/wait-for-index.test.ts — fake cache: on() stores the handler and returns a ref; offref() records it.
it('removes its listener when the note is indexed', async () => {
  const p = waitForIndex(cache, 'A.md', 2000);
  fire({ path: 'B.md' });
  fire({ path: 'A.md' });
  await p;
  expect(cache.offrefs).toEqual([ref]);
});
it('removes its listener when it times out', async () => {
  vi.useFakeTimers();
  const p = waitForIndex(cache, 'A.md', 2000);
  vi.advanceTimersByTime(2000);
  await p;
  expect(cache.offrefs).toEqual([ref]);
});
it('removes it once when both happen', ...) // fire after timeout: offrefs.length === 1
```

```ts
// test/ui/views.test.ts — ValuePopover on a happy-dom container
it('leaves no document listener after close, even before the deferred one ran', () => {
  const add = vi.spyOn(document, 'addEventListener');
  const remove = vi.spyOn(document, 'removeEventListener');
  popover.open(target, world, 'edit');
  popover.close(); // same tick
  vi.runAllTimers();
  expect(added(add, 'pointerdown')).toBe(removedOrNeverAdded(remove, 'pointerdown'));
  expect(added(add, 'keydown')).toBe(removed(remove, 'keydown'));
});
```

```ts
// test/vault-index.test.ts — with the existing stand(): two notes in `failing`
it('reports unreadable notes in one console error per scan', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn');
  // two failing notes, then ensureLoaded()
  expect(error).toHaveBeenCalledTimes(1);
  expect(String(error.mock.calls[0][0])).toContain('2');
  expect(warn).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `pnpm --filter dnd5e-bylokianer exec vitest run test/wait-for-index.test.ts test/ui/views.test.ts test/vault-index.test.ts`
Expected: FAIL — `waitForIndex` not found; popover listener count mismatch; `console.warn` called twice.

- [ ] **Step 3: Implement**

- `waitForIndex` in `wait-for-index.ts`: one `done()` that clears the timeout, calls `offref` once
  and resolves; both the handler and `window.setTimeout` call it. `context.ts:110` uses it.
- `ValuePopover`: remember `const doc = this.container.ownerDocument` at `open`, add and remove on
  that document; keep the deferred-timer id and `window.clearTimeout` it in `close()`.
- `VaultIndex`: `safeRead` counts failures (paths into a list) instead of warning; `scanAll` ends
  with one `console.error('dnd5e: could not read N notes', paths)` when N > 0; the whole-scan
  failure at `:72` becomes `console.error`. A single-note `refresh` failure logs one
  `console.error` too (it is a real error, one per event).

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter dnd5e-bylokianer test && pnpm --filter dnd5e-bylokianer lint`
Expected: PASS, 0 problems.

---

### Task 3: Manifest, package and README meet the submission rules

**Files:**

- Modify: `plugins/dnd5e-bylokianer/manifest.json:6`
- Modify: `plugins/dnd5e-bylokianer/package.json:4`
- Modify: `plugins/dnd5e-bylokianer/README.md:759-765` (Installing), `:829` (Attribution)
- Modify: `plugins/dnd5e-bylokianer/CHANGELOG.md` (Unreleased)
- Test: `plugins/dnd5e-bylokianer/test/manifest.test.ts` (new)

**Interfaces:**

- Consumes: `minAppVersion` as Task 1 left it.
- Produces: `test/manifest.test.ts` as the pinned contract for any later manifest edit (D2, the
  mirror).

- [ ] **Step 1: Write the failing test**

```ts
// reads manifest.json, versions.json, package.json with node:fs
it('has a description the directory accepts', () => {
  const d = manifest.description;
  expect(d.length).toBeLessThanOrEqual(250);
  expect(d.endsWith('.')).toBe(true);
  expect(d).not.toMatch(/^this (is )?(a )?plugin/i);
  expect(d).toMatch(/^(Run|Manage|Build|Track|Plan|Keep)\b/); // action statement
  expect(d).not.toMatch(/[\p{Extended_Pictographic}&:]/u);
});
it('has no obsidian in its id and a semver version', () => {
  expect(manifest.id).not.toMatch(/obsidian/i);
  expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
});
it('lists its version in versions.json with its minAppVersion', () => {
  expect(versions[manifest.version]).toBe(manifest.minAppVersion);
});
it('keeps package.json in step', () => {
  expect(pkg.version).toBe(manifest.version);
  expect(pkg.description).toBe(manifest.description);
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm --filter dnd5e-bylokianer exec vitest run test/manifest.test.ts`
Expected: FAIL on the action-statement and `&:` assertions and on the package description.

- [ ] **Step 3: Write the texts**

`manifest.json` description, keeping the "D&D" wording question open by writing it without the
ampersand (Q1 may replace "5e" with "fifth edition" later; the test does not pin the word):

`Run fifth edition campaigns in your notes with factions, NPC stat blocks, characters, spellbook, Monster Manual, battle tracker, dice and the Deck of Many Things.`

Copy it into `package.json` `description`. README: Attribution gains a _Fan content_ paragraph with
the Fan Content Policy notice quoted in the Audit (title "dnd5e-byLokianer"), plus "This plugin is
not affiliated with Wizards of the Coast."; _Installing_ adds one sentence that the directory
listing is planned and the ZIP stays the way until then. CHANGELOG `Unreleased`: _Changed_ (lint
0.6.0, description), _Fixed_ (two listener leaks, console), _Added_ (`install-vault`, from Task 4).

- [ ] **Step 4: Verify**

Run: `pnpm --filter dnd5e-bylokianer test && pnpm format:check`
Expected: PASS; Prettier clean (run `pnpm format` first).

---

### Task 4: Install a build into any vault

**Files:**

- Create: `plugins/dnd5e-bylokianer/scripts/install-vault.mjs`
- Create: `plugins/dnd5e-bylokianer/scripts/install-vault.d.mts`
- Delete: `plugins/dnd5e-bylokianer/scripts/install-example.mjs`
- Modify: `plugins/dnd5e-bylokianer/package.json:18` (`scripts`)
- Modify: `plugins/dnd5e-bylokianer/README.md:772-779` (Development)
- Test: `plugins/dnd5e-bylokianer/test/install-vault.test.ts`

**Interfaces:**

- Consumes: the build output `main.js`, `manifest.json`, `styles.css` in the plugin folder.
- Produces:
  - `installTarget(vault: string): { ok: true; dir: string } | { ok: false; reason: 'missing' | 'not-a-folder' | 'no-obsidian' }`
    — `dir` is `<vault>/.obsidian/plugins/<manifest id>`, resolved with `node:path.resolve`.
  - `install(pluginDir: string, vault: string): string[]` — copies the three files, returns the
    copied paths; throws `Error` with the reason when `installTarget` refuses or `main.js` is
    missing.
  - CLI: `node scripts/install-vault.mjs <vault>`; exit 1 with a message on refusal or no argument;
    run only when it is the entry file (the `real(process.argv[1])` guard of
    `spells-from-srd52.mjs:314`).
  - `package.json` scripts: `"install-vault": "node scripts/install-vault.mjs"`,
    `"install-example": "node scripts/install-vault.mjs ../../examples/vault"`.

- [ ] **Step 1: Write the failing test**

```ts
// temp dirs via fs.mkdtempSync(join(tmpdir(), 'dnd5e-')); a fake plugin dir with the three files
it('installs into <vault>/.obsidian/plugins/dnd5e-bylokianer', () => {
  mkdirSync(join(vault, '.obsidian'));
  expect(install(pluginDir, vault)).toHaveLength(3);
  expect(readFileSync(join(vault, '.obsidian/plugins/dnd5e-bylokianer/main.js'), 'utf8')).toBe(
    'main',
  );
});
it('accepts a path with spaces and a trailing separator', () => {
  // vault = join(tmp, 'My Vault') + sep
  expect(installTarget(vault)).toMatchObject({ ok: true });
});
it.each([
  ['missing', () => join(tmp, 'nope')],
  ['not-a-folder', () => fileInTmp],
  ['no-obsidian', () => folderWithoutDotObsidian],
])('refuses %s and writes nothing', (reason, path) => {
  expect(installTarget(path())).toEqual({ ok: false, reason });
  expect(() => install(pluginDir, path())).toThrow(reason);
});
it('refuses when main.js is not built', () => {
  /* pluginDir without main.js */
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm --filter dnd5e-bylokianer exec vitest run test/install-vault.test.ts`
Expected: FAIL — cannot resolve `../scripts/install-vault.mjs`.

- [ ] **Step 3: Implement `installTarget` and `install` in `scripts/install-vault.mjs`**

Node `fs`/`path` (dev script; `scripts` is outside lint and the bundle). The id comes from the
plugin folder's `manifest.json`. Messages name the vault path and what is missing ("no .obsidian
folder — open it as a vault in Obsidian once"). Declarations in `install-vault.d.mts` as for
`spells-from-srd52.d.mts`.

- [ ] **Step 4: Verify**

Run: `pnpm --filter dnd5e-bylokianer test`, then `pnpm build` and
`pnpm --filter dnd5e-bylokianer install-example` and
`pnpm --filter dnd5e-bylokianer install-vault "C:/does/not/exist"`.
Expected: tests PASS; the example vault gets the three files; the last call prints the refusal and
exits 1.

- [ ] **Step 5: Slice check and commit (when the maintainer asks)**

Re-read the slice for dead code; `pnpm format && pnpm check` green. Update `ROADMAP.md` (item 6:
script done; _Before the community directory_: guidelines checklist done, Q1–Q4 open), rewrite
`HANDOFF.md`, the vault's daily report and changelog. One commit:

```bash
git add plugins/dnd5e-bylokianer docs/superpowers/plans/2026-12-05-directory-readiness-d1.md ROADMAP.md HANDOFF.md pnpm-lock.yaml
git commit -m "chore(dnd5e): directory readiness D1"
```

Body: what changed (lint 0.6.0, listener fixes, manifest/README, `install-vault`), why (the
directory's automated review), what was left out (release, mirror, submission, `.then()` chains,
Q1–Q4).

---

## Calls made by the planner

- Read: `superpowers/7.0.2/skills/writing-plans/SKILL.md`, `ROADMAP.md` (status, items 5–7,
  _Before the community directory_), plugin `manifest.json`, `package.json`, `eslint.config.mts`,
  `scripts/install-example.mjs`, `versions.json`, `esbuild.config.mjs` (head), `README.md`
  (catalogue, installing, development, origins, attribution), `src/main.ts`, `vitest.config.ts`,
  `tsconfig.test.json`, root `package.json`, `.github/workflows/release.yml` (grep),
  `test/vault-index.test.ts` (head), `test/ui/obsidian.ts` (head).
- Grep over `src/` and `styles/`: `innerHTML|outerHTML|insertAdjacentHTML`, `console.*`, `hotkeys`,
  `activeLeaf`, bare `app.`, `.adapter`, style assignments, `setHeading`/`createEl('h`,
  `detachLeavesOfType|onunload`, `vault.modify|create|process`, network calls, `var`, `.then(`,
  `getMarkdownFiles`, `normalizePath`, `addEventListener`, `.on(` vs `registerEvent`, `addCommand`
  ids and names, hex/rgb colours, sentence case of `command.*`/`settings.*` strings.
- Ran: `pnpm lint` in the plugin (0 problems on 0.4.2); a Node one-liner on the catalogue JSON
  (260 spells, 1,209 monsters); downloaded `obsidian-releases/community-plugins.json` to the
  scratchpad and searched it for `dnd|d&d|5e|dungeons|lokianer` (11,241 entries, 12 matches,
  id free).
- Web: the URLs listed under _Audit_ → _Sources_, plus searches for the submission requirements,
  the 2026 automated review, the WotC fan content policy and the SRD 5.2.1 attribution.
- Not done: no code edited, nothing committed, no subagents, ROADMAP/HANDOFF/vault untouched.

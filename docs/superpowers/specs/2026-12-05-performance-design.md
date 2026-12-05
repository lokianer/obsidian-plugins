# Performance: data on first use, caches per file — design

Roadmap item 5 of dnd5e-byLokianer. Status: proposed, 2026-12-05. Plan:
`docs/superpowers/plans/2026-12-05-performance-p1.md`.

## Intent

The plugin should cost Obsidian almost nothing until the GM opens one of its tabs, and an edit
in one note should cost work for that one note — not a walk over the whole vault.

## Measurements (2026-12-05, `ba884a5`, Windows desktop, Node 24 / V8)

Production `main.js`: **4,828,742 bytes**. Of that, **4.13 MB (86 %) is data**; the code is
about 0.7 MB. Largest inputs (esbuild metafile, bytes in output):

| Input                                                                       |    Bytes |
| --------------------------------------------------------------------------- | -------: |
| `src/catalogue/monsters.ts` (1,209 catalogue monsters)                      |  932,140 |
| `packages/rules/data/srd-5.2.1/magic-items.json` (328 magic items)          |  624,738 |
| `src/catalogue/spells.ts` (599 catalogue spells)                            |  531,338 |
| `src/monsters/srd-monsters.ts` (334 SRD 5.1 monsters)                       |  503,351 |
| `src/monsters/de-texts/*` (German monster texts)                            |  364,509 |
| `src/spells/srd-spells.ts` (319 SRD 5.1 spells)                             |  364,361 |
| `src/spells/de-texts/*` (German spell texts)                                |  334,701 |
| `packages/rules/data/srd-5.2.1/classes.json`                                |  298,232 |
| other rules JSON (items 65 k, subclasses 62 k, species 35 k, feats 18 k, …) | ~200,000 |
| `src/i18n/strings.ts` (UI strings, stays)                                   |   85,028 |

Loading `main.js` the way Obsidian does (source text compiled and run as one CommonJS
function): **compile 64 ms + evaluate 12 ms** per load on this machine. The data alone, bundled
on its own, with four ways of shipping it:

| Data as                                       | Start-up (compile + eval) | First use (all sets) | Size    |
| --------------------------------------------- | ------------------------: | -------------------: | ------- |
| object literals (today)                       |           50 + 11 = 61 ms |                    — | 4.16 MB |
| function-wrapped literals (esbuild `__esm`)   |                     33 ms |            81–116 ms | 4.16 MB |
| JSON string, `JSON.parse` on first use        |                     25 ms |                39 ms | 4.61 MB |
| deflate + base64 string, inflate on first use |                   8–18 ms |             54–63 ms | 1.28 MB |

First use is per data set when each set is its own string: opening the Spellbook parses only the
spells (about 0.9 MB, under 10 ms), the Monster Manual only the monsters. Phones are several times
slower than this desktop; the ratios hold.

What `onload` does eagerly besides evaluating the bundle: `createContext` (world cache, stat-block
cache, session log, card manager); `cards.start()` builds the faction world on layout-ready;
`Library.reload`, `OwnSpells.reload` and `OwnMonsters.reload` each walk every Markdown file on
layout-ready and read the matching notes; `registerCharacters` builds a `Map` over all SRD
spells at registration; the German text modules are merged with object spreads at evaluation.
All catalogue lists, spell finders and `loadRules` are already lazy (`??=`).

Vault rescans after a change (each debounced 250 ms):

- `WorldCache` rebuilds the whole faction world — `collectNotes` over every Markdown file plus
  `buildWorld` — on **every** `changed`, `deleted`, `resolved` and `rename`, for any note. A
  keystroke in an unrelated note rebuilds the world (and `resolved` follows every change, so twice).
- `SessionLog` listens to each world rebuild and re-reads and re-parses **every** session note.
- `OwnSpells` re-reads every `type: spell` note on every `rename` and every `resolved`, that is
  after every edit anywhere; `OwnMonsters` on every `rename`.
- `Library` re-reads every library note (whole books) when one of them changes.
- On demand only (no change listener, left alone): `BattleStore.encounters`, `DeckStore.notes`,
  `DiceTables.notes`, the NPC modal's target list, `SessionLog.sessions`.

## Goals

1. Start-up evaluates no data set: SRD and catalogue monsters and spells, the German texts and
   the SRD 5.2.1 rules data are parsed the first time something reads them, each set on its own.
2. A change to one note re-reads at most that note. The faction world is rebuilt only when a
   note's frontmatter (or the set of notes) changed, never for a body edit; the session history
   re-parses only the session notes that changed.
3. The vault-derived indexes (library, own spells, own monsters) do their first full scan on
   first use, not on layout-ready.
4. No change the GM can see except speed. Tests, lint, typecheck, format and build stay green.

## Non-goals

- Shrinking `main.js` on disk (compression, see below), or moving data out of `main.js`.
- Touching the on-demand scans listed above, the UI strings, or the character sheet's own
  per-path `changed` listeners (already per file).
- A Web Worker, IndexedDB or any persistent cache: derived state stays in memory and rebuilds.
- New features, new settings.

## Constraints

- One `main.js` (plus `styles.css`, `manifest.json`): the community directory ships only these
  three files, so data cannot live in sibling files. Obsidian evaluates `main.js` as one CommonJS
  function with its own `require` for `obsidian` and a few built-ins; a dynamic `import()` of a
  sibling chunk is not available (no code splitting).
- No network, `isDesktopOnly: false`, no Node APIs (`zlib`, `fs`) at runtime; data works offline.
- No large new dependency without a justification first (rules out a decompressor for now).
- Data stays readable in the repository: generated sets become plain `.json` files.

## Approaches

**A. Data as JSON text, parsed on first use (recommended).** Each data set becomes a `.json`
file imported as a string (`?raw`, which Vite/Vitest understand natively and a ten-line esbuild
plugin adds to the build); a module-level accessor parses it once (`srdMonsters()`,
`catalogueSpells()`, `srd52()`, …). V8 scans a string about twice as fast as it parses the same
object literal and runs nothing at start-up. Start-up for the data drops from ~61 ms to ~25 ms
(≈ 76 → ≈ 40 ms for the whole bundle); each set pays its parse on first use. Costs: the call
sites change from constants to calls; the sets lose their compile-time types, so a test checks
their shape instead.

**B. Leave the data as TypeScript and let esbuild defer it** (`require()` behind `__esm`
wrappers). Least churn, but measured worse: 33 ms at start-up and 81–116 ms on first use,
because V8 still pre-parses the literals and then parses them again lazily.

**C. A plus compression** (deflate + base64, inflated on first use). Smallest file (1.28 MB) and
fastest start-up (8–18 ms), but needs a decompressor (`fflate`, or the async
`DecompressionStream`, uncertain on older iOS), makes the bundle opaque — the community review
flags obfuscated blobs — and is slower on first use. Kept as a later option if the file size
itself becomes the problem.

For the caches there is one approach: a small pure `FileIndex<T>` (path → value, with set,
delete and rename reporting whether anything changed) under each vault-derived cache, fed by
`changed` / `deleted` / `rename` for the one file, with a full scan only on first use.

## How we will know

- `scripts/measure-bundle.mjs` prints `main.js` size, the top inputs and compile/eval time;
  before/after numbers go into the plan's last task and `CHANGELOG.md`. Target: the bundle's
  start-up time at most 60 % of today's (≤ 46 ms here); no data module evaluated at load.
- Unit tests: `FileIndex`; each accessor returns the same records as before (count and spot
  checks already in the tests); a body edit does not rebuild the world.
- The maintainer's check in Obsidian (desktop and phone): start-up, Spellbook, Monster Manual,
  character sheet, faction card, session log behave as before.

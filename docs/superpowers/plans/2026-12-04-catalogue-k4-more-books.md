# Catalogue K4 — More 2014 Books — Implementation Plan

**Status:** planned 2026-12-04, awaiting the maintainer's review.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Spellbook, the Monster Manual, the encounter builder and the Battle tab know the
spells and monsters of the nine (ten with Tome of Foes) 2014 books the maintainer supplied on
2026-12-04, with their full texts in private library notes.

**Architecture:** The K1/K2 pipeline unchanged: `pdftotext` dumps → `extract-spells.mjs` /
`extract-monsters.mjs` → batches → cleaning agents (`INSTRUCTIONS-spells.md`,
`INSTRUCTIONS-monsters.md`) → `check-*.mjs` → `build-*.mjs` (facts, names, summaries into
`src/catalogue/`) and `library-*.mjs` (one private library note per book). New in code: the ten
book keys, their publication order (a reprint keeps the newest book), and `reprints` on spells as
monsters already have it. Glory of Giants has no text layer and is read from page images, as
Heroes of Faerûn was (K3).

**Tech Stack:** Node scripts (`.mjs`), TypeScript, Vitest, `pdftotext`, `pdftoppm`.

**Spec:** `docs/superpowers/specs/2026-11-20-catalogues-design.md` (phase K3: "any book supplied
meanwhile"); decisions "Catalogues K1" and "Catalogues K2" in `plugins/dnd5e-bylokianer/DECISIONS.md`.

## The books

| Key    | Book                              | Year    | Text layer      | Expected content                    |
| ------ | --------------------------------- | ------- | --------------- | ----------------------------------- |
| `eepc` | Elemental Evil Player's Companion | 2015-03 | yes             | spells (most reprinted in `xge`)    |
| `scag` | Sword Coast Adventurer's Guide    | 2015-11 | yes             | cantrips (reprinted in `tce`)       |
| `vgm`  | Volo's Guide to Monsters          | 2016-11 | yes (OCR)       | monsters (most reprinted in `mpmm`) |
| `mtf`  | Mordenkainen's Tome of Foes       | 2018-05 | when supplied   | monsters (most reprinted in `mpmm`) |
| `ggr`  | Guildmasters' Guide to Ravnica    | 2018-11 | yes (thin)      | monsters                            |
| `ai`   | Acquisitions Incorporated         | 2019-06 | yes             | spells, monsters                    |
| `egw`  | Explorer's Guide to Wildemount    | 2020-03 | yes             | spells (dunamancy), monsters        |
| `ftd`  | Fizban's Treasury of Dragons      | 2021-10 | yes             | spells, monsters                    |
| `bgg`  | Bigby Presents: Glory of Giants   | 2023-08 | **no** (images) | spells, monsters                    |
| `bmt`  | The Book of Many Things           | 2023-11 | yes             | spells, monsters                    |

All ten are 2014 rules. Publication order for reprints (2014, newest last): `phb14`, `dmg14`,
`mm14`, `eepc`, `scag`, `vgm`, `xge`, `mtf`, `ggr`, `ai`, `egw`, `tce`, `ftd`, `mpmm`, `bgg`,
`bmt`.

## Global Constraints

- No book text in the repository, the example vault, fixtures, commits or logs. PDFs stay where the
  maintainer put them (Downloads); dumps, batches and cleaned work files only under
  `D:\03 Projekte\Code\Loki\dnd5e-library\work\`; library notes under
  `D:\03 Projekte\Code\Loki\dnd5e-library\`.
- Facts are numbers and short labels; summaries in our own words (no run of eight words shared with
  the book, `check-*.mjs`). Numbers are never estimated: a fact the scan does not give is read from
  the page image or left out and noted.
- A 2014 SRD spell or monster keeps its SRD record and stays out of the catalogue. A reprint keeps
  one entry under the newest book and lists the older books in `reprints`.
- German names: the official German name where the agent knows it reliably, else a natural German
  translation (K1/K2 rule); German titles of the books likewise (`BOOKS`).
- Character options of these books (subclasses, species, backgrounds, feats) are **not** part of
  K4; they belong to the character builder (C6/C7).
- Repository rules (CLAUDE.md): Conventional Commits with a scope, no attribution lines, never
  bypass hooks, `pnpm format` and `pnpm check` before every commit.

## Review Focus

1. **A reprint across the new order:** an EEPC spell also in XGE stays one `xge` entry with
   `reprints: ['eepc']`; a VGM monster also in MPMM stays the `mpmm` entry with `vgm` in `reprints`;
   a library note of the older book still applies (key lookup by every reprint key). Test in
   Task 1.
2. **Saved filters naming a book** from before K4 read back; a filter naming an unknown book key is
   dropped, not thrown. Test in Task 1.
3. **Name collisions:** a monster named like an SRD or another catalogue monster of the same rule
   set (a dragon in FTD, a giant in BGG) — exactly one entry per rule set and slug, the encounter
   lookup unchanged (SRD first). Test in Task 1 (invariants) and Task 5 (data).
4. **OCR noise in numbers** (`dlO`, `Ist`, spaced digits) in VGM and GGR: the check scripts catch
   facts that disagree with the YAML; dice in summaries match the facts. Task 3.
5. **Image-only book:** no guessed facts in BGG; every BGG entry names the page image it was read
   from in the work file. Task 4.

---

### Task 1: Book keys, order and spell reprints

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/catalogue/books.ts` (`BookKey` and `BOOKS` gain the ten
  keys with rules `2014`, English and German titles)
- Modify: `scripts/catalogue/build-spells.mjs`, `build-monsters.mjs` (`RULES` and `ORDER` from the
  publication order above; build-spells keeps `reprints` like build-monsters)
- Modify: `src/catalogue/merge.ts` if spell library keys do not yet use `reprints`
- Test: `plugins/dnd5e-bylokianer/test/catalogue.test.ts`, `catalogue-monsters.test.ts`

- [ ] **Step 1: Tests:** every new key is in `BOOKS` with rules `2014` and non-empty `en` / `de`;
      the builders' order lists every `BookKey` once (read the scripts' exported `ORDER`, or move
      `ORDER` and `RULES` into one shared `scripts/catalogue/books.mjs` both import, tested there);
      a spell in two books (invented test data: `eepc` and `xge`) builds to one entry `xge/…` with
      `reprints: ['eepc']`, and a library section under `eepc` applies to it; saved Spellbook and
      Monster Manual filters with `sources: ['vgm', 'nope']` read back as `['vgm']`.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`; commit
      `feat(dnd5e): ten more 2014 books in the catalogues`.

### Task 2: Spells of the books with a text layer

`eepc`, `scag`, `ai`, `egw`, `ftd`, `bmt` (and `ggr` if it has any).

- [ ] Dumps: `pdftotext -enc UTF-8` (and `-layout` where two columns interleave) into
      `dnd5e-library/work/dumps/<key>.txt`.
- [ ] `extract-spells.mjs <key> en <dump> <work>` per book; the count of spells against the book's
      own spell list (chapter header or class list table), noted in the ledger; `SHOW_MISSED=1` for
      every miss, fixed in the dump cut or the parser (a parser change gets a test in
      `catalogue-parse.test.ts`).
- [ ] `batch-spells.mjs`, cleaning agents per `INSTRUCTIONS-spells.md` (at most three at once),
      `check-spells.mjs` clean; `build-spells.mjs --from <work> <keys>` → `scripts/catalogue/data/`.
- [ ] `build-spells.mjs` (no args) → `src/catalogue/spells.ts`; `library-spells.mjs` → one library
      note per book. `pnpm check`; commit `feat(dnd5e): spells of …` (the books with spells).

### Task 3: Monsters of the books with a text layer

`vgm`, `ggr`, `ai`, `egw`, `ftd`, `bmt` (and `mtf` once supplied).

- [ ] `extract-monsters.mjs <key> 2014 <dump> <work>`; windows counted against the book's
      monster index or appendix list where it has one.
- [ ] Cleaning agents per `INSTRUCTIONS-monsters.md` (the SRD rule, `note: "not a monster"`);
      `check-monsters.mjs` clean; for blocks the scan gives incompletely, the page image.
- [ ] `build-monsters.mjs --from …`, then no args → `src/catalogue/monsters.ts`;
      `library-monsters.mjs` → one library note per book. `pnpm check`; commit
      `feat(dnd5e): monsters of …`.

### Task 4: Glory of Giants from page images

- [ ] `pdftoppm -r 110 -png` of the spell and bestiary chapters into `dnd5e-library/work/bgg-pages/`
      (pages found from the table of contents image).
- [ ] Agents read the pages as images (as K3) and write the same cleaned JSON as Tasks 2–3, each
      entry with `page`; a transcription library note per kind.
- [ ] Check scripts clean; build; `pnpm check`; commit `feat(dnd5e): spells and monsters of Glory of Giants`.

### Task 5: Docs and the check

- [ ] Data invariants green (`catalogue.test.ts`, `catalogue-monsters.test.ts`: unique keys, no SRD
      name in a 2014 book, YAML parses, German names do not collide).
- [ ] Eight-word check of all new summaries against the library notes.
- [ ] Plugin `README.md` (the book list), `NOTICE.md` if it lists books, `CHANGELOG.md`,
      `DECISIONS.md` ("Catalogues K4": the order, spell reprints, BGG from images, character
      options left to C6/C7), `ROADMAP.md` (K4), `HANDOFF.md`, CLAUDE.md plugin table, vault Daily
      and Changelog.
- [ ] `pnpm format`, `pnpm check`; commit `docs(dnd5e): catalogues K4`; push; final review on the
      most capable model; one fix pass.

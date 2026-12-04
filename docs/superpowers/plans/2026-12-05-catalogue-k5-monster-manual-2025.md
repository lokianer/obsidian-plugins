# Catalogue K5 — Monster Manual (2025) — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Monster Manual tab, the encounter builder and Add to combat know every stat block of
the Monster Manual (2025) as a 2024 catalogue entry, with the full blocks in a private library note.

**Architecture:** The K2/K4 pipeline: `pdftotext` dump → `extract-monsters.mjs` → batches →
cleaning agents (`INSTRUCTIONS-monsters.md`) → `check-monsters.mjs` → page images for doubtful
blocks → `build-monsters.mjs` (facts, names, summaries into `src/catalogue/monsters.ts`) and
`library-monsters.mjs` (one private library note). New in code: the book key `mm25`, an extractor
anchor that survives this book's OCR noise, the window's PDF page, number consistency checks, and
the printed initiative as a fact that Add to combat uses.

**Tech Stack:** Node scripts (`.mjs`), TypeScript, Vitest, `pdftotext`, `pdftoppm`.

**Spec:** `docs/superpowers/specs/2026-11-20-catalogues-design.md` (section "Identity across rule
sets and books": SRD 5.2.1 content is not shipped; its 2024 monsters come in as catalogue entries
from `mm25`); decisions "Catalogues K1", "K2" and "K4" in `plugins/dnd5e-bylokianer/DECISIONS.md`.

## Calls for the maintainer to confirm

1. **Key `mm25`, rules `2024`, titles "Monster Manual (2025)" / "Monsterhandbuch (2025)"** (plan's
   call): the spec already names `mm25`; the German edition is titled Monsterhandbuch, the year in
   brackets as for `mm14` and `phb24`. If the German title turns out uncertain, it stays as written
   here and DECISIONS.md says so.
2. **Publication order `phb24`, `mm25`, `frhof`, `fraif`** (plan's call): February 2025 lies
   between the Player's Handbook (2024) and the two Forgotten Realms books (November 2025). No
   Adventures in Faerûn monster shares a name with an `mm25` stat block today.
3. **The SRD 5.2.1 monsters are not left out** (plan's call): the plugin ships only the SRD 5.1
   (2014) monsters; the spec says the 2024 SRD monsters arrive as `mm25` entries, as the 2024
   spells arrived from `phb24` and Adventures in Faerûn's monsters from `fraif`. Leaving the about
   330 SRD 5.2.1 blocks out would leave the 2024 Goblin, the dragons and the animals missing. A
   later phase may ship the SRD 5.2.1 monsters with their full CC-BY text (English and the official
   German SRD); that phase would then move them out of `mm25` by the 2014 rule.
4. **German names** (plan's call): an `mm25` monster with an SRD 5.1 name keeps the SRD's German
   name (the existing build rule); one whose name is only in the SRD 5.2.1 takes the official
   German SRD 5.2.1 name; any other the official German name if known reliably, else a natural
   translation. Why: the same creature reads the same across rule sets, and the German SRD 5.2.1
   is an official source for 330 names.
5. **No merge across rule sets** (plan's call): `keepNewest` keys by rule set and slug, so the
   2014 Beholder (`mm14`) and the 2025 Beholder (`mm25`) stay two entries, each with its own
   library section; the encounter builder writes the catalogue key when a name is in both rule
   sets (K2). The book's conversion appendix (2014 name to 2025 name) is not used.
6. **Initiative becomes a fact; habitat, treasure and gear do not** (plan's call): Add to combat
   needs the printed initiative (a 2024 block adds proficiency, so the Dexterity modifier is
   often wrong); a habitat filter, treasure and gear serve no existing view and go to Design
   Ideas. The card and the short block do not show initiative yet.
7. **Appendix A (animals) is in** (plan's call): its 95 blocks are stat blocks of the book, mostly
   the 2024 versions of SRD beasts the encounter builder needs.
8. **Batches of 20, three cleaning agents at once, page images at 150 dpi** (plan's call): the K4
   sizes, with a sharper image because this text layer garbles digits (K4 noted doubts at 110
   dpi).

## The book

- `C:\Users\mehrd\Downloads\Monster Manual (2025).pdf`: 390 PDF pages, first printing February
  2025, ISBN 978-0-7869-6954-8, a text layer from OCR with heavy noise (initiative spelled with a
  lower-case L, `a` for `4`, letters for digits in dice).
- PDF page = book page + 3. Monsters A to Z: PDF pages 13–350; Appendix A, Animals: 351–376;
  Appendix B (conversions and lists by habitat, type, group and CR): 377–387, no stat blocks. The
  sample block in "Parts of a Stat Block" (PDF page 8) is a `not a monster` entry.
- Counts from the reading-order dump: 498 initiative lines on PDF pages 8–376 (one the sample, 95
  in Appendix A), so **497 stat blocks found by the anchor**; the book's Index of Stat Blocks (PDF
  pages 6–7) lists about 514. The gap is anchors lost to OCR or blocks sharing a page; Task 4
  reconciles the cleaned names against the index.
- The SRD 5.2.1 holds 329 stat blocks (count of its initiative lines, a few of them magic items'
  creatures); most of its monsters are reprints of `mm25` blocks.
- The strict 2024 anchor of `extract-monsters.mjs` finds only 23 of the 498 lines in this dump.

## Global Constraints

- No book text in the repository, the example vault, fixtures, commits, logs or this plan. The PDF
  stays in Downloads; dump, batches, cleaned work files and page images only under
  `D:\03 Projekte\Code\Loki\dnd5e-library\work\`; the library note under
  `D:\03 Projekte\Code\Loki\dnd5e-library\`.
- Facts are numbers and short labels; summaries in our own words (no run of eight words shared with
  the book, `check-monsters.mjs` and once more against the library note). Numbers are never
  estimated: a number the scan garbles is read from the page image or the part is left out and
  noted.
- One entry per rule set and slug; a reprint keeps the newest book's entry (`keepNewest`).
- Read only, never edit: `packages/rules/` and the plugin's character code (`src/character/`,
  `src/obsidian/character-*.ts`), which another agent changes on `main` at the same time. Stage only
  this plan's files; `pnpm exec prettier --write <files>` instead of `pnpm format`.
- Repository rules (CLAUDE.md): Conventional Commits with a scope, no attribution lines, never
  bypass hooks, `pnpm check` before every commit.

## Review Focus

1. **A garbled number that still looks plausible** (`50 ft.` for `60 ft.`, HP off by a digit): the
   consistency checks flag it (hit points against hit dice, initiative against Dexterity and the
   proficiency bonus) and the page image settles it. Tests in Task 2.
2. **A 2024 name in both rule sets** (Beholder in `mm14` and `mm25`): two entries, each library
   note applies only to its own; Add to combat by the catalogue key picks the right one. Test in
   Task 1.
3. **An SRD-named 2024 monster** (Goblin in `mm25`): its German name is the SRD's, no other `mm25`
   entry uses an SRD German name, and the encounter lookup by plain name still finds the SRD
   (2014) block first. Existing invariant in `catalogue-monsters.test.ts`, run in Task 5.
4. **Initiative from the facts:** a catalogue monster with `initiative: 7` and Dexterity 10 joins a
   fight with bonus +7; one without (`fraif`, 2014 books, SRD) keeps the Dexterity modifier. Test
   in Task 3.
5. **A block the anchor missed** (index name without a cleaned entry): read from the page image,
   not left out silently; the ledger lists every index name and where it went. Task 4.

---

### Task 1: The book key and its order

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/catalogue/books.ts` (`BookKey` and `BOOKS` gain `mm25`)
- Modify: `plugins/dnd5e-bylokianer/scripts/catalogue/books.mjs` (`RULES.mm25 = '2024'`; `ORDER`
  gains `mm25` between `phb24` and `frhof`)
- Test: `plugins/dnd5e-bylokianer/test/catalogue-books.test.ts` (new `describe('the book of K5')`)

**Interfaces:**

- Produces: `BOOKS.mm25 = { rules: '2024', en: 'Monster Manual (2025)', de: 'Monsterhandbuch (2025)' }`;
  `ORDER` with `phb24` < `mm25` < `frhof` < `fraif`.

- [ ] **Step 1: Tests** (invented entries, no book text):
  - `BOOKS.mm25` equals the value above; the existing "every book once in the order" test passes
    with `mm25`.
  - `ORDER.indexOf('phb24') < ORDER.indexOf('mm25')` and `ORDER.indexOf('mm25') < ORDER.indexOf('frhof')`.
  - `keepNewest({ mm14: [{ name: 'Gloom Eye' }], mm25: [{ name: 'Gloom Eye' }] }, slugOf)` gives two
    entries with rules `2014` and `2024`, both `reprints: []`.
  - `keepNewest({ mm25: [{ name: 'Gloom Eye' }], fraif: [{ name: 'Gloom Eye' }] }, slugOf)` gives
    one entry, source `fraif`, `reprints: ['mm25']`.
  - `readMonsterFilters({ sources: ['mm25', 'nope'] }).sources` equals `['mm25']`.
- [ ] **Step 2:** Run `pnpm --filter dnd5e-bylokianer test -- catalogue-books`; expect FAIL
      (`mm25` unknown).
- [ ] **Step 3:** Add the key, titles, rule set and order.
- [ ] **Step 4:** Tests green; `pnpm check`; commit `feat(dnd5e): the Monster Manual (2025) as a catalogue book`.

### Task 2: Extractor and check for the 2024 OCR

**Files:**

- Modify: `plugins/dnd5e-bylokianer/scripts/catalogue/extract-monsters.mjs`
- Modify: `plugins/dnd5e-bylokianer/scripts/catalogue/check-monsters.mjs`
- Test: `plugins/dnd5e-bylokianer/test/catalogue-parse.test.ts` (import both scripts' exports)

**Interfaces:**

- Produces: `monsterWindows(text, rules)` unchanged in shape; new export
  `pageAt(text: string, index: number): number` (1 + the form feeds before `index`); batch entries
  `{ id, page, text }`. `problems(e, window)` gains the consistency checks below; new exports
  `averageHp(hitDice: string): number | null` and `proficiency(cr: string): number`.

- [ ] **Step 1: Tests** (invented strings):
  - The 2024 anchor finds `Initiative +2 (12)` mid-line (as Adventures in Faerûn's dump has it) and,
    at a line start, `lnitiative +5 (15)`, `1nitiative +a (la)` and `Initiative+3`; it finds no
    prose line starting `Initiative modifier` or `Initiative entry` (no sign after the word).
  - `pageAt('a\fb\fc', 4)` is 3.
  - `averageHp('10d8 + 20')` is 65, `averageHp('2d6')` 7, `averageHp('garbled')` null.
  - `proficiency('1/4')` 2, `'5'` 3, `'13'` 5, `'30'` 9.
  - `problems` reports `hp ≠ hit dice average` for hp 66 with `10d8 + 20`; reports
    `initiative not Dex + 0/1/2 × PB` for a 2024 entry (id `mm25-m1`) with `initiative: 9`, DEX 16,
    CR 2; accepts 3, 5 and 7 there; requires `initiative` as an integer on an `mm25` entry; drops
    both consistency problems when `note` contains `printed so`.
- [ ] **Step 2:** Run the tests; expect FAIL.
- [ ] **Step 3: Implement.** The 2024 anchor is the union of the strict pattern and a multiline
      line-start pattern: optional spaces, `[lI1|]n[il1]t[il1]at[il1]ve`, optional spaces, a sign
      `[+−–-]`. The CLI writes `page` per window from the anchor's position. `check-monsters.mjs`
      prints the page with every problem line (`mm25-m17 p.42 …`) so a reviewer opens the right
      image. `initiative` is required only for the books in a constant `WITH_INITIATIVE = ['mm25']`
      (`fraif` was cleaned before the field existed); the initiative check runs on every entry
      that carries one. The consistency checks run for every book (they only report) and accept a note
      `printed so (page N)` for a book that really prints a disagreeing number.
- [ ] **Step 4:** Tests green. On the existing work folder, `check-monsters.mjs <work> fraif` and
      `… mm14` still report what they reported before plus at most consistency lines; note the
      counts in the ledger, change no shipped data. `pnpm check`; commit
      `feat(dnd5e): monster extraction reads the 2024 OCR and checks numbers against each other`.

### Task 3: Initiative as a fact

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/monsters/model.ts` (`SrdMonster.initiative?: number`, doc
  "A 2024 catalogue entry's printed initiative modifier.")
- Modify: `plugins/dnd5e-bylokianer/scripts/catalogue/build-monsters.mjs` (`FACTS` gains
  `initiative`; `toSource` writes `initiative` when it is an integer)
- Modify: `plugins/dnd5e-bylokianer/src/obsidian/battle-store.ts` (`fromMonster`:
  `initBonus: m.initiative ?? modifier(dex)`)
- Test: `plugins/dnd5e-bylokianer/test/catalogue-monsters.test.ts`

**Interfaces:**

- Consumes: `fromMonster(m: SrdMonster, name: string | null, side: Side): Fighter`.
- Produces: `SrdMonster.initiative`, read by Task 4's build.

- [ ] **Step 1: Tests:** `fromMonster({ ...ember, initiative: 7 }, null, 'enemy').initBonus` is 7
      (the invented `ember` has DEX 14); `fromMonster(gloom, …).initBonus` is 2; the catalogue
      invariant "every `mm25` entry has an integer `initiative`, and initiative minus the Dexterity
      modifier (from its stat block's `stats`) is 0, PB or 2 × PB".
- [ ] **Step 2:** FAIL; implement; green (the invariant is empty-true until Task 4); `pnpm check`;
      commit `feat(dnd5e): a 2024 catalogue monster joins a fight with its printed initiative`.

### Task 4: The monsters of the Monster Manual (2025)

Work outside the repository; the only repository output is
`scripts/catalogue/data/monsters-mm25.json` and the regenerated `src/catalogue/monsters.ts`.

- [ ] **Dump:** `pdftotext -enc UTF-8` (reading order) into `dnd5e-library/work/dumps/mm25.txt`;
      `-layout` beside it for the index pages.
- [ ] **Ledger** `work/mm25-ledger.md`: the Index of Stat Blocks names (PDF pages 6–7, read from
      the page images if the dump garbles them), one line each, filled in as names are cleaned.
- [ ] **SRD 5.2.1 names:** one agent writes `work/batches/srd52-monster-names.json`
      (`[{ en, de }]`, names only) from the monster chapters of `work/srd52/srd-raw.txt` and
      `srd-de-raw.txt`, paired by position and stats; spot-check ten pairs against the PDFs.
- [ ] **Extract:** `extract-monsters.mjs mm25 2024 <dump> <work>`; expect about 498 windows in 25
      batches; the first window (PDF page 8) is the sample block.
- [ ] **Instructions** (`work/INSTRUCTIONS-monsters.md`, outside the repository): add `mm25` to
      the 2024 books; the SRD rule stays 2014-only (no `srd` entries in `mm25`); `nameDe` per call 4
      (SRD 5.1 name from `srd-monster-names.json`, else `srd52-monster-names.json`, else as before);
      new field `initiative` (the printed modifier, integer, from the `Initiative +N (M)` line,
      checked against `M − 10`); 2024 lines mapped to the YAML: `Resistances` to
      `damage_resistances`, `Vulnerabilities` to `damage_vulnerabilities`, `Immunities` split at
      the semicolon into `damage_immunities` and `condition_immunities`, the MOD/SAVE table to
      `stats` (the score column) and `saves` (SAVE values differing from MOD), the legendary
      action uses line into `legendary_description`; `Gear`, `Habitat`, `Treasure` and lair text stay out;
      `cr` without the XP and lair part; the sample block on PDF page 8 and Appendix B are
      `not a monster`; letters inside numbers (`a`, `l`, `O`, `Q`) are never "corrected" by guess,
      only from the page image.
- [ ] **Clean:** agents per the instructions, three at once, each taking up to three batches; each
      runs `check-monsters.mjs <work> mm25` until its ids are clean or noted.
- [ ] **Page images:** for every id with a remaining problem, a `note`, a consistency line or a
      missing name: `pdftoppm -r 150 -png -f <page> -l <page>` into `work/mm25-pages/`; agents read
      the image, correct the entry and mark it in the note (`checked against page N`). Then the
      ledger: every index name not cleaned yet is found on its page image and added as an entry
      with `page`; the ledger ends with "index names N, entries N, not a stat block N".
- [ ] **Build:** `build-monsters.mjs --from <work> mm25` (no entry left out for incomplete facts;
      if one is, back to the page image), then `build-monsters.mjs` → `src/catalogue/monsters.ts`;
      `library-monsters.mjs <work> "D:\03 Projekte\Code\Loki\dnd5e-library" mm25` → "Monster
      Manual (2025) - Monsters.md".
- [ ] **Checks:** `pnpm --filter dnd5e-bylokianer test` (unique keys, YAML parses, one name per rule
      set in English and German, SRD German names, the initiative invariant); the eight-word check
      of every `mm25` summary against the library note; `pnpm check`; commit
      `feat(dnd5e): monsters of the Monster Manual (2025)` (data JSON and `monsters.ts` only).

### Task 5: Docs and the check

- [ ] Plugin `README.md` (book list and monster counts), `CHANGELOG.md`, `DECISIONS.md`
      ("Catalogues K5": calls 1–8 as decided, the counts per kind, values read from images,
      anything left out and why), `ROADMAP.md` (K5 built, awaiting the check), `HANDOFF.md`, the
      CLAUDE.md plugin table; vault Daily, Changelog, and Design Ideas (habitat filter, treasure,
      gear, initiative on the card, SRD 5.2.1 monsters with full text, the conversion appendix as a
      link from 2014 to 2025 names).
- [ ] `pnpm exec prettier --write` on the changed files, `pnpm check`; commit
      `docs(dnd5e): catalogue K5`; push when the maintainer asks; final review on the most capable
      model; one fix pass.

# Character Builder C6 — The 2024 Books — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review stop. **Blocked in part:** Task 1
needs the two book PDFs (see "Book counts"); Tasks 2–4 do not.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every subclass, species, background and feat of the Player's Handbook (2024) and of
Forgotten Realms: Heroes of Faerûn that the SRD 5.2.1 does not already ship becomes a rules record
in `packages/rules` — facts, names (English, official German where it exists) and summaries in our
own words — so the New character and Level up dialogs offer them, the sheet calculates what they
grant, and the full texts come from private library notes.

**Architecture:** Two new lazily parsed data sets (`phb24()`, `frhof()`) next to `srd52()`, merged
by `loadRules` after the SRD (an SRD id always wins). The engine gains the few grant, choice and
prerequisite kinds the books need that the SRD did not (always-prepared spells, a spell choice by
school and several lists, a skill-or-tool choice, the medium-armour Dexterity cap, a damage bonus
by weapon property, two feat prerequisites) and a `partial` mark on features, so that whatever it
does not calculate is said on the sheet. The data comes through the K-phase pipeline: private
dumps and page images under `dnd5e-library/work/c6/`, cleaning agents, a ledger, an eight-word copy
check, then public JSON. The plugin attaches the full texts from library notes of a new kind
(`part: options`), shows option tiles with summary and book, and filters the Level up dialog by
book.

**Tech Stack:** TypeScript (strict), Vitest, happy-dom UI tests, Node `.mjs` scripts, `pdftotext`,
`pdftoppm`, Obsidian API.

**Spec:** `docs/superpowers/specs/2026-11-20-character-builder-design.md` (§3 goals 2 and 7, §4
anti-goals "book text in the repository" and "silent wrong numbers", §5 modelling boundary, §7
data and library notes, §8 "Level up" — tiles with name, summary and source book, filters for rule
set and book, §9 row C6 and "Books", §10, §11). Performance: `docs/superpowers/specs/2026-12-05-performance-design.md`
(approach A). Pipeline: `2026-11-20-catalogue-k1-spells.md`, `2026-12-04-catalogue-k4-more-books.md`.
Engine style: `2026-12-05-character-c5-inventory.md`.

## Book counts

What the planner found (read-only, 2026-12-05):

- **Neither book file is reachable.** `C:/Users/mehrd/Downloads/` holds no Player's Handbook (2024)
  and no Heroes of Faerûn file (searched by name, recursively). The K1 dump of the Italian PHB 2024
  lived in a session scratchpad (`books/`), now empty; the K3 page images of Heroes of Faerûn are
  not in `dnd5e-library/work/` either.
- `dnd5e-library/Player's Handbook (2024).md` (391 sections) and `Forgotten Realms - Heroes of
Faerûn.md` (19 sections) hold **spells only**; `work/batches|norm/phb24-*.json`, `frhof-0.json`
  are spell batches. No character option of either book has been extracted yet.
- The SRD 5.2.1 data already ships **12 subclasses, 9 species, 4 backgrounds, 17 feats**
  (`packages/rules/data/srd-5.2.1/`); C6 leaves every one of these out of the book sets.

**Counting is Task 1.** The counts per book and kind are not estimated here. Task 1 fills this
table; later tasks pin its numbers in tests.

| Book    | Subclasses | Species  | Backgrounds | Feats (origin / general / fighting style / epic boon / other) |
| ------- | ---------- | -------- | ----------- | ------------------------------------------------------------- |
| `phb24` | (Task 1)   | (Task 1) | (Task 1)    | (Task 1)                                                      |
| `frhof` | (Task 1)   | (Task 1) | (Task 1)    | (Task 1)                                                      |

## Calls made by the planner

Each is marked "(planner's call n)" where used. The controller rules on them at the review stop.

1. **The PDFs are asked for first.** The maintainer puts the PHB 2024 (Italian, text layer) and
   Heroes of Faerûn (no text layer) PDFs into Downloads again; Task 1 starts only then. Tasks 2–4
   (engine and plumbing, invented fixtures) do not wait.
2. **What C6 adds:** subclasses, species, backgrounds and feats of both books, minus every record
   the SRD 5.2.1 already ships (the SRD keeps its full-text record; a book record with the same
   name is not added). Spells, magic items, equipment and class tables are out (the classes are
   the SRD's; the books' class features equal the SRD's).
3. **Ids.** As the SRD records: English kebab case, subclasses `<class>/<subclass>`
   (`cleric/knowledge-domain`), no book prefix — a character note reads the same whichever book a
   record comes from. A record in both books keeps the newest (`frhof`), as the catalogues'
   `keepNewest`. 2014 records (C7) get their own ids then; nothing in C6 depends on that.
4. **`source` on every record.** `SpeciesDef`, `BackgroundDef`, `FeatDef` gain `source?: string`
   (absent = `srd-5.2.1`, so the SRD files stay untouched); `SubclassDef.source` exists. All four
   gain `summary?: Text` (the record's own-words summary, both languages; absent for SRD records).
5. **Feature texts of book records are summaries** (`text: { en, de }`, 1–3 sentences of our own),
   never the book's words. Full texts only in the private library notes (call 13).
6. **Names.** English: the official English name. The PHB copy is Italian, so the English name
   comes from the SRD where the record or a feature overlaps, else from the agent's knowledge of
   the official English PHB 2024; every English name not confirmed by the SRD is listed in the
   ledger for the maintainer. German: the official German name (Spielerhandbuch 2024, Helden von
   Faerûn) only where the agent knows it reliably; otherwise `name.de` is left out and the UI shows
   the English name (`local()` already falls back). Each missing German name is listed in the
   ledger. Summaries always in both languages.
7. **Numbers** only from the book: the Italian text layer, or the Heroes of Faerûn page image the
   entry names. Metres → feet (1.5 m = 5 ft). A number not readable is `"TODO"` and fails the
   checks; never estimated.
8. **New engine kinds** (exactly these; a kind the ledger needs beyond them is a plan amendment at
   a review stop, never added silently — the feature is `partial` meanwhile):
   - grant `spells` — spells always prepared (subclass spells, species and feat spells), by the
     owner's level; they do not count against the prepared number and leave the choice pools;
   - grant `spell-ability` — the ability the record's `spells` grants are cast with, when the
     player chooses it (a Tiefling-like "Intelligence, Wisdom or Charisma"), as an `option` choice;
   - grant `armor-dex-max` — the Dexterity cap of medium armour raised;
   - grant `damage-bonus` — added to the damage of attacks with weapons of a property or kind;
   - choice source `spells` widened: several lists or `any`, and an optional `school` filter;
   - choice source `skillsOrTools` with `gives: 'skill-or-tool'`;
   - feat prerequisites `armor` (training in a category) and `spellcasting` (any spellcasting or
     Pact Magic feature);
   - `Feature.partial` — its effect changes a number the grants do not cover; the sheet says "not
     calculated".
9. **The modelling boundary** (spec §5): a feature is calculated when its effect is one of the
   existing or new kinds without a condition the sheet cannot know; a conditional effect (Dueling:
   "no other weapons") is text with `partial: true`. Resilient-like feats are `option` choices
   whose options grant the ability and the save, as the SRD already encodes lineages.
10. **Lazy data** (P1): `packages/rules/data/phb24/*.json` and `data/frhof/*.json`, imported `?raw`,
    parsed by `phb24()` / `frhof()` on first call; `loadRules([srd52(), phb24(), frhof()])` in the
    plugin, still behind its `??=`. `lazy-data.test.ts` keeps proving nothing is parsed at import.
11. **Filters (spec §8).** The Level up dialog gets a **book** filter (pills: every book that
    offers an option on this screen, all on by default; a chosen value always shows). The **rule
    set** filter of §8 comes with C7: until 2014 data exists it would filter nothing. The New
    character dialog gets **no** filter (the spec does not ask for one); its species, background
    and origin-feat tiles show the book.
12. **Tiles for records.** Subclass and feat options in both dialogs become tiles (name, summary
    or the first feature's text cut to one line, book) instead of pills; other choices stay pills.
13. **Library notes for options.** One private note per book,
    `dnd5e-library/<Book title> - Character Options.md`, frontmatter `type: library`, `source:
<book>`, `part: options`; `## <record name>` then `### <feature name>` per feature, in English
    (the Italian PHB text translated privately, as K1 did for spells). Keys
    `<book>/<record slug>/<feature slug>` with `catalogueSlug`. The sheet's Features tab shows the
    section when present, else the summary and a muted line that a library note adds the full text.
14. **Copy check.** English summaries against the private English text of the entry (the
    translation for `phb24`, the page transcript for `frhof`): no run of eight words shared. German
    summaries are written from our English summary, not from a book, and get `germanProblems`.
15. **Spell ids in `spells` grants** are the ids the plugin resolves: the SRD index where the spell
    is in the SRD, else the catalogue key (`phb24/<slug>`, `frhof/<slug>`). The spell choice pools
    of the dialogs stay as they are (SRD spells); widening them to catalogue spells is listed for
    the maintainer, not done.
16. **The example vault** gets no character built from book content (spec §10: SRD content only);
    `Home.md` gains a row pointing to Wren's Level up dialog to try the book options and filter.
17. **SRD records are not reworked** for the new kinds except where a test needs a real record:
    the SRD's Life Domain, Fiend and Devotion spells and the Tiefling legacies get `spells` grants
    (their texts already say so), which also proves the kind on full-text data.

## Global Constraints

- **No book text** in the repository, the example vault, fixtures, test names, commits, logs or
  agent reports that reach them (the repository is public). Test fixtures are invented ("Order of
  the Gloom Lantern", "Ember Thread"). Private material only under
  `D:\03 Projekte\Code\Loki\dnd5e-library\` (library notes) and `dnd5e-library\work\c6\` (dumps,
  page images, batches, translations, ledger); PDFs stay in Downloads. Scripts refuse an output
  path inside the repository (as `extract-spells.mjs`).
- **Facts plus own-words summaries only:** numbers, names, levels, prerequisites, mechanical
  grants; summaries 1–3 sentences per feature, English and German; no run of eight words shared
  with the book's (translated) text — checked by script before any data is committed.
- **German names official where they exist, else the English name** (no invented German names);
  English nomenclature for every id, key and value.
- **2024 rules only.** Every C6 record has `rules: '2024'`; 2014 content and "show 2014 too" are C7.
- **Never guess:** the engine calculates every grant it can model and reports the rest as text
  (`partial: true` → "not calculated" on the sheet); a number the book does not give is never
  filled in.
- **Lazy data** per P1: book data as `?raw` JSON parsed on first use; no data parsed at import.
- **Lint:** `complexity` 18 and `max-lines-per-function` 120 are errors in both packages and the
  plugin; lint has no warnings.
- Repository rules (CLAUDE.md): `processFrontMatter` for frontmatter writes; no `innerHTML` (library
  texts through `MarkdownRenderer`); Obsidian CSS variables; text at least 16 px; mobile; no default
  hotkeys; EN and DE strings for every label; `pnpm format` and `pnpm check` before every commit;
  Conventional Commits with a scope, body what/why/left out, no attribution lines, hooks never
  bypassed.

## Review Focus

1. **A note naming a book id that does not resolve** (`subclass: cleric/knowledge-domian`, a feat
   from a book whose set is missing): the sheet shows the rest and lists the id in `unknown`, never
   throws. Test in Task 4.
2. **A book record sharing an id with an SRD record**: the SRD record is the one used, and
   `checkRules` reports the duplicate. Test in Task 4.
3. **An always-prepared spell that is also chosen as a class spell, or offered again**: it is listed
   once, does not count against the prepared number, and is not offered in that class's spell
   choice. Test in Task 3.
4. **The book filter hides a value already chosen** (re-choosing a level whose feat comes from an
   unticked book): the chosen tile stays visible and selected; unticking every book shows the
   chosen ones only, never an empty screen without a message. Test in Task 8.
5. **A library section that does not match** (casing, apostrophe, a feature renamed in the data, two
   records with a feature of the same name): the summary shows; the two features keep separate
   keys. Test in Task 9.

---

### Task 1: Count, extract and ledger (private)

Waits for the PDFs (planner's call 1). Produces no repository code; its deliverable is the ledger
and the counts in this plan.

**Files:**

- Private: `dnd5e-library/work/c6/` — `phb24.txt` (`pdftotext -enc UTF-8`, plus `-layout` where
  columns interleave), `frhof-pages/` (`pdftoppm -r 110 -png` of the character-options chapters),
  `ledger.md`, `phb24-raw.json`, `frhof-raw.json`, `phb24-en.json` (private English translation)
- Modify: this plan's "Book counts" table

**Interfaces:**

- Produces: the raw work files, one entry per record:
  `{ book, kind: 'subclass' | 'species' | 'background' | 'feat', name, nameSource, page, class?, category?, prerequisite?, features: [{ name, level, body }] }`
  (`body` is book text: private only); `phb24-en.json` maps `<record>/<feature>` to the English
  text of `body`.
- Produces: `ledger.md`, one row per record — book, kind, English name (and whether the SRD
  confirms it), official German name or "none known", page, SRD duplicate yes/no, and per feature
  its planned encoding (existing grant kinds, call 8's kinds, or `text` / `partial`).

- [ ] **Step 1:** Dump and render both books into `work/c6/`. From each book's table of contents and
      the chapter heads, list every subclass (per class), species, background and feat (per
      category) in the ledger; the count per book and kind goes into "Book counts" above.
- [ ] **Step 2:** Cut each record into `*-raw.json` (agents allowed, at most three at once; Heroes
      of Faerûn read from the page images, each entry naming its page image). Check: the number of
      entries per kind equals the ledger's count; every SRD duplicate is marked and later left out.
- [ ] **Step 3:** Translate the PHB bodies into `phb24-en.json` (rules terms in the 2024 English
      wording), in batches.
- [ ] **Step 4:** Fill the encoding column. Any feature whose effect needs a kind outside call 8 is
      marked `partial` and listed under "Kinds asked for" at the end of the ledger; the controller
      decides at the review stop whether to amend Tasks 2–3.
- [ ] **Step 5:** Report the counts and the "Kinds asked for" list to the controller (numbers and
      names only, no book text). No commit except this plan's updated table
      (`docs(c6): book counts`).

### Task 2: Records, choices and prerequisites in the engine

**Files:**

- Modify: `packages/rules/src/model.ts`, `packages/rules/src/options.ts`,
  `packages/rules/src/collect.ts`, `packages/rules/src/check.ts`,
  `packages/rules/data/fixture/fixture.json` (invented records using every new kind)
- Test: `packages/rules/test/options.test.ts`, `packages/rules/test/check.test.ts`

**Interfaces:**

- Produces (model, planner's calls 4, 8):
  - `SpeciesDef.source?`, `BackgroundDef.source?`, `FeatDef.source?: string`; `summary?: Text` on
    `SubclassDef`, `SpeciesDef`, `BackgroundDef`, `FeatDef`; `Feature.partial?: boolean`.
  - `sourceOf(record: { source?: string }): string` in `model.ts` — `'srd-5.2.1'` when absent.
  - `OptionSource` spells: `{ spells: string | string[] | 'any'; level: 'cantrip' | 'leveled' | number; school?: string[] }`.
  - `OptionSource` `{ skillsOrTools: 'any' }`; `Choice.gives` gains `'skill-or-tool'`.
  - `FeatDef.requires` gains `armor?: 'light' | 'medium' | 'heavy' | 'shield'` and
    `spellcasting?: true`.
  - `ChoiceSlot.options[n]` gains `source: string` and `summary?: Text` (the record's summary for
    subclasses and feats); `ChoiceSlot.spells` gains `lists: string[]` (replacing `list`) and
    `school?: string[]`.

- [ ] **Step 1: Failing tests** in `options.test.ts` (describe "book choices (C6)") on the fixture:
  - a feat "Gloom Adept" with `requires: { armor: 'medium' }` is offered to a fighter, not to a
    wizard 4 without armour training; "Ember Scholar" with `spellcasting: true` is offered to the
    wizard, not to the fighter;
  - a choice `{ spells: 'any', level: 1, school: ['divination', 'enchantment'] }` yields a slot with
    `spells.lists` equal to every class list and `spells.school` `['divination', 'enchantment']`;
  - a choice `{ skillsOrTools: 'any' }` with count 3 offers every skill and every tool, minus those
    held; choosing `stealth` and `thieves-tools` makes `derive` show Stealth proficient and the tool
    in `proficiencies.tool` (collect resolves each value by id);
  - subclass options carry `source: 'fixture-book'` and the fixture's summary; SRD options carry
    `source: 'srd-5.2.1'`.
- [ ] **Step 2: Failing tests** in `check.test.ts`: `checkRules` reports a book record without
      `summary.en`, a feature of a book record without `text.de`, an unknown `requires.armor`, and a
      `skill-or-tool` choice whose source is not `skillsOrTools`.
- [ ] **Step 3:** Run `pnpm --filter @obsidian-plugins/rules test options check` — Expected: FAIL.
- [ ] **Step 4:** Implement. The plugin's `spellOptions` in `src/obsidian/choice-slots.ts` reads
      `spec.lists` and `spec.school` (a spell passes when one of its classes is in `lists`, or
      `lists` holds every class, and its school is in `school` when given). The option snapshots in
      `test/__snapshots__/options/` change only by the new fields; update them and check the diff
      shows nothing else.
- [ ] **Step 5:** Run the package and plugin tests — Expected: PASS. `pnpm check`; commit
      `feat(rules): book records, spell and skill-or-tool choices, feat prerequisites`.

### Task 3: The new grants in `derive`

**Files:**

- Modify: `packages/rules/src/model.ts` (grant kinds), `packages/rules/src/derive.ts`,
  `packages/rules/src/combat.ts`, `packages/rules/src/spellcasting.ts`,
  `packages/rules/src/options.ts` (granted spells leave the pools), `packages/rules/src/character.ts`
  (`Sheet`, `SheetFeature`), `packages/rules/data/srd-5.2.1/subclasses.json`, `species.json`
  (planner's call 17), `packages/rules/data/fixture/fixture.json`
- Test: `packages/rules/test/derive.test.ts`, `combat.test.ts`, `spellcasting.test.ts`,
  `srd52.test.ts`

**Interfaces:**

- Produces (new `Grant` kinds, planner's call 8):
  - `{ kind: 'spells'; at: { level: number; ids: string[] }[]; ability?: Ability }` — `level` is
    the owner's level (class level for class and subclass features, character level otherwise).
  - `{ kind: 'spell-ability'; ability: Ability }` — sets the ability of the `spells` grants of the
    same record (`Placed.from`) that name none.
  - `{ kind: 'armor-dex-max'; value: number }` — medium armour adds Dexterity up to `value`.
  - `{ kind: 'damage-bonus'; value: Amount; weapon: { property?: string; ranged?: boolean } }`.
- Produces (sheet):
  - `Sheet.granted: { id: string; from: string; ability: Ability | null; dc: number | null; attack: number | null }[]`
    — every always-prepared spell once (first source wins), `ability` from the grant, a
    `spell-ability`, or the owning class's spellcasting ability; `dc`/`attack` null without one.
  - `SheetFeature.partial: boolean`, `SheetFeature.source: string`.

- [ ] **Step 1: Failing tests** in `derive.test.ts` (describe "book grants (C6)"), fixture
      subclass "Order of the Gloom Lantern" (paladin) with `spells` at 3 `[bless]`, 5
      `[ember-thread]`:
  - paladin 4: `granted` holds `bless` only, ability `cha`, dc 8 + PB + Cha; paladin 5 adds
    `ember-thread`;
  - a fixture species with `spells` at 1 `[light]` and an `option` choice of `spell-ability`
    `int|wis|cha`: choosing `wis` gives `light` ability `wis`; not choosing reports the choice in
    `missing` and `ability` null;
  - a class spell chosen that is also granted: listed once in `granted`, and `spellcasting[0].prepared`
    is unchanged by it; in `levelOptions` the granted spell is in `spells.taken`;
  - a feature with `partial: true` arrives as `SheetFeature.partial === true`, with `source`.
- [ ] **Step 2: Failing tests** in `combat.test.ts`: with `armor-dex-max 3`, Dex 18 in half plate
      gives AC 15 + 3 (without it 15 + 2); `damage-bonus { value: 2, weapon: { property: 'thrown' } }`
      adds `+2` to a dagger's damage and not to a longsword's; `value: { proficiency: true }` with
      `property: 'heavy'` adds the proficiency bonus to a greatsword.
- [ ] **Step 3: Failing tests** in `srd52.test.ts`: the Life Domain's spells feature grants `spells`
      at 3, 5, 7, 9 as its SRD text lists them; the Fiend's and Devotion's likewise; each Tiefling
      legacy option grants `spells` at 1, 3, 5 and the legacy feature has the `spell-ability`
      choice; `checkRules(srd)` is clean.
- [ ] **Step 4:** Run `pnpm --filter @obsidian-plugins/rules test` — Expected: FAIL.
- [ ] **Step 5:** Implement; keep each function under the lint limits (a `granted.ts` module for the
      spell grants if `derive.ts` grows). Edit the SRD records with the grants their texts state.
- [ ] **Step 6:** Run — Expected: PASS. The characterisation snapshots
      (`rules-characterisation.test.ts`, `options-characterisation.test.ts`) change only where an
      SRD record gained `spells`; review that diff. `pnpm check`; commit
      `feat(rules): always-prepared spells, armour Dexterity cap, damage bonuses, partial features`.

### Task 4: The book data sets and their checks

**Files:**

- Create: `packages/rules/src/books.ts` (`phb24()`, `frhof()`), `packages/rules/data/phb24/` and
  `data/frhof/` (`subclasses.json`, `species.json`, `backgrounds.json`, `feats.json`, each `[]`
  until Tasks 5–7), `packages/rules/scripts/check-books.mjs`, `packages/rules/scripts/c6-instructions.md`
- Modify: `packages/rules/src/index.ts`, `packages/rules/src/check.ts`,
  `packages/rules/README.md` (book data: facts and own summaries, not CC-BY, no book text),
  `plugins/dnd5e-bylokianer/src/obsidian/register/character.ts` (`loadRules([srd52(), phb24(), frhof()])`)
- Test: `packages/rules/test/books.test.ts`, `plugins/dnd5e-bylokianer/test/lazy-data.test.ts`

**Interfaces:**

- Produces: `phb24(): RulesData`, `frhof(): RulesData` — parsed on first call, the same object on
  every call; the lists other than the four are empty.
- Produces: `checkRules` additionally reports `duplicate id <id> (<kind>)` across merged sets and a
  book record (`source` not `srd-5.2.1`) without `summary`.
- Produces: `node packages/rules/scripts/check-books.mjs <workDir> <book>` — reads
  `data/<book>/*.json` and the private `<workDir>/<book>-en.json` (or `<book>-raw.json` for an
  English book); prints, per record and feature: an empty or over-400-character summary, a run of
  eight words shared with the private text, a `"TODO"`, a missing English name; exits 1 on any.
  Refuses a work dir inside the repository.

- [ ] **Step 1: Failing tests** in `books.test.ts`: `phb24()` returns the same object twice;
      `loadRules([srd52(), phb24(), frhof()])` resolves every SRD id as before; with an invented set
      holding a subclass whose id equals `cleric/life-domain`, `rules.subclass('cleric/life-domain').source`
      is `srd-5.2.1` and `checkRules` reports `duplicate id cleric/life-domain (subclasses)`; a
      character whose `levels` name `cleric/knowledge-domian` derives with that id in `unknown`.
- [ ] **Step 2:** `lazy-data.test.ts` already imports the package; add an assertion that
      `phb24`/`frhof` exist on the import and that no parse happened.
- [ ] **Step 3:** Run — Expected: FAIL. Implement as `srd52.ts` does (`?raw` imports, `??=`).
- [ ] **Step 4:** Test `check-books.mjs` by a Vitest case on invented strings (a summary sharing
      "the lantern burns with a pale and silent light" with an invented private text is reported;
      seven shared words are not).
- [ ] **Step 5:** Write `c6-instructions.md` for the cleaning agents: the record shape of
      `model.ts`, ids (call 3), names (call 6), numbers (call 7), the encoding column of the ledger,
      summaries 1–3 own sentences per feature and one per record, `partial` rules (call 9), never
      copy a sentence.
- [ ] **Step 6:** Run all tests — Expected: PASS. `pnpm check`; commit
      `feat(rules): lazy book data sets and their checks`.

### Task 5: PHB 2024 subclasses

**Files:**

- Modify: `packages/rules/data/phb24/subclasses.json`
- Private: `work/c6/batches/phb24-subclasses-*.json`
- Test: `packages/rules/test/books.test.ts` (describe "phb24 subclasses")

**Interfaces:**

- Consumes: Task 1's raw entries and ledger, Task 4's `check-books.mjs` and instructions, Tasks 2–3's
  kinds.
- Produces: `SubclassDef[]` with `rules: '2024'`, `source: 'phb24'`, `summary`, every feature at
  its class level with grants per the ledger.

- [ ] **Step 1:** Cleaning agents (at most three at once, one class per batch) turn the raw entries
      into records per `c6-instructions.md`; `check-books.mjs <work> phb24` clean.
- [ ] **Step 2: Tests:** the count equals "Book counts" `phb24` subclasses; every class has its
      SRD subclass plus the book's; every record's features lie at levels the class grants subclass
      features (`checkRules` checks this already); every `spells` grant id resolves to an SRD spell
      index or a `phb24/<slug>` catalogue key (read `plugins/dnd5e-bylokianer/src/catalogue/spells.json`
      in the test); no feature without a grant lacks a summary; `partial` features match the
      ledger's list (count pinned).
- [ ] **Step 3:** Run — Expected: PASS after the data. Spot check by the controller: five records
      against the ledger's encoding column. `pnpm check`; commit
      `feat(rules): PHB 2024 subclasses as facts and summaries`.

### Task 6: PHB 2024 species, backgrounds and feats

**Files:**

- Modify: `packages/rules/data/phb24/species.json`, `backgrounds.json`, `feats.json`
- Test: `packages/rules/test/books.test.ts` (describe "phb24 origins and feats")

**Interfaces:**

- Consumes: as Task 5.
- Produces: `SpeciesDef[]`, `BackgroundDef[]` (abilities, origin feat id, proficiencies, starting
  equipment A/B as `StartingOption[]` with ids of the SRD items), `FeatDef[]` (category,
  repeatable, prerequisites).

- [ ] **Step 1:** Cleaning agents and `check-books.mjs`, as Task 5.
- [ ] **Step 2: Tests:** counts per kind and per feat category equal "Book counts"; every
      background's `feat` is an origin feat known to the merged rules, its `abilities` three, its
      equipment items known ids, each option's gold as printed (pinned for two backgrounds from the
      ledger); every feat's `requires` uses only known kinds; ability increases of feats carry
      their `max`; a background with a tool "of one kind" is a `list` choice of that category.
- [ ] **Step 3:** Run — Expected: PASS. `pnpm check`; commit
      `feat(rules): PHB 2024 species, backgrounds and feats`.

### Task 7: Heroes of Faerûn

**Files:**

- Modify: `packages/rules/data/frhof/*.json`
- Test: `packages/rules/test/books.test.ts` (describe "frhof")

**Interfaces:**

- Consumes: as Task 5; the page images of Task 1.
- Produces: the book's records with `source: 'frhof'`.

- [ ] **Step 1:** Cleaning agents from the page transcripts; every record names its page image in
      the private batch; `check-books.mjs <work> frhof` clean.
- [ ] **Step 2: Tests:** counts per kind equal "Book counts" `frhof`; no id shared with `phb24` or
      the SRD (`checkRules` clean over all three sets); every `frhof` background's feat resolves
      (it may be a `phb24` or `frhof` feat).
- [ ] **Step 3:** Run — Expected: PASS. `pnpm check`; commit
      `feat(rules): Heroes of Faerûn subclasses, species, backgrounds and feats`.

### Task 8: The dialogs and the sheet

**Files:**

- Modify: `plugins/dnd5e-bylokianer/src/obsidian/choice-slots.ts` (record tiles, call 12),
  `src/obsidian/level-up.ts` (book filter, call 11), `src/obsidian/character-builder.ts` (book on
  species, background and origin-feat tiles), `src/obsidian/character-sheet-view.ts` (Spells tab:
  "Always prepared" group from `sheet.granted`; Features tab: "not calculated" mark and the book
  per group), `src/catalogue/books.ts` (`bookTitle(source, lang)` also for `srd-5.2.1`),
  `src/i18n/strings.ts`, `styles/` (the sheet's and builders' files)
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts`, `test/character-level.test.ts`

**Interfaces:**

- Consumes: `ChoiceSlot.options[n].source` / `.summary` (Task 2), `Sheet.granted`,
  `SheetFeature.partial` / `.source` (Task 3), `BOOKS` titles.
- Produces: `bookFilter(slots: ChoiceSlot[], on: ReadonlySet<string>): ChoiceSlot[]` in
  `src/character/level-up.ts` — options of unticked books removed except chosen ones; and
  `booksOffered(slots: ChoiceSlot[]): string[]` (sources in `BOOKS` order, `srd-5.2.1` first).
- Strings (EN / DE): `levelUp.books` "Books" / "Bücher"; `levelUp.noneInBooks` "No option in the
  books chosen." / "Keine Option in den gewählten Büchern."; `sheet.alwaysPrepared` "Always
  prepared" / "Immer vorbereitet"; `sheet.partial` "not calculated" / "nicht berechnet";
  `sheet.partialHint` "Not calculated: part of this feature's effect" / "Nicht berechnet: ein Teil
  der Wirkung dieses Merkmals"; `sheet.libraryHint` "Summary — a library note adds the full text." /
  "Zusammenfassung — eine Bibliotheksnotiz ergänzt den vollen Text.".

- [ ] **Step 1: Failing tests** in `character-level.test.ts`: `bookFilter` keeps a chosen option of
      an unticked book; with nothing ticked, only chosen options remain; `booksOffered` lists each
      source once in order.
- [ ] **Step 2: Failing tests** in `views.test.ts` with the fixture rules: the Level up dialog of a
      cleric 2 → 3 shows subclass tiles with name, summary and book title, a "Books" pill row, and
      unticking the fixture book hides its tile; a slot left with no option shows
      `levelUp.noneInBooks`; the New character dialog's species tile of a fixture-book species shows
      the book title; the sheet's Spells tab shows "Always prepared" with `bless` and its DC; the
      Features tab shows "not calculated" on a `partial` feature; German Obsidian shows the German
      strings and falls back to the English name where `name.de` is missing.
- [ ] **Step 3:** Run `pnpm --filter dnd5e-bylokianer test` — Expected: FAIL. Implement; style C
      tiles from the existing `tile()`; text at least 16 px; the tile grid usable at 380 px.
- [ ] **Step 4:** Run — Expected: PASS. `pnpm check`; commit
      `feat(dnd5e): book options as tiles, book filter in Level up, granted spells on the sheet`.

### Task 9: Library notes, example vault and docs

**Files:**

- Create: `plugins/dnd5e-bylokianer/scripts/catalogue/library-options.mjs` (private output only),
  `plugins/dnd5e-bylokianer/src/catalogue/library.ts` gains `optionSections(source, markdown)`
- Modify: `src/obsidian/library.ts` (a note with `part: options` is cut by `optionSections`; its
  keys never collide with spell or monster keys), `src/obsidian/character-sheet-view.ts` (Features
  tab: the library section through `MarkdownRenderer`, else the summary and `sheet.libraryHint`),
  `examples/vault/Home.md` (one row, call 16), `plugins/dnd5e-bylokianer/README.md`,
  `DECISIONS.md` ("Character builder C6": calls 1–17 as ruled), `CHANGELOG.md`, `ROADMAP.md`,
  `HANDOFF.md`
- Private: `dnd5e-library/Player's Handbook (2024) - Character Options.md`,
  `dnd5e-library/Forgotten Realms - Heroes of Faerûn - Character Options.md`
- Test: `plugins/dnd5e-bylokianer/test/catalogue.test.ts`, `test/ui/views.test.ts`

**Interfaces:**

- Produces: `optionSections(source: BookKey, markdown: string): Map<string, LibrarySection>` —
  keys `<book>/<record slug>/<feature slug>` from `## record` / `### feature`, slugs by
  `catalogueSlug`.
- Produces: `node scripts/catalogue/library-options.mjs <book> <workDir> <libraryDir>` — one note
  per book from the private English texts and the public records' names; refuses an output path
  inside the repository.

- [ ] **Step 1: Failing tests** in `catalogue.test.ts` (invented note): `## Order of the Gloom
Lantern` / `### Lantern's Oath` gives key `fixture/order-of-the-gloom-lantern/lanterns-oath`;
      `### LANTERN’S OATH` (casing, curly apostrophe) gives the same key; two records each with a
      `### Channel Gloom` keep two keys; a `##` section of a spell note is unaffected.
- [ ] **Step 2: Failing test** in `views.test.ts`: the Features tab shows the library text for a
      feature whose section exists and the summary plus `sheet.libraryHint` for one whose section
      is missing.
- [ ] **Step 3:** Run — FAIL; implement; run — PASS.
- [ ] **Step 4:** Run `library-options.mjs` for both books into `dnd5e-library/`; check in the
      maintainer's vault copy that every feature of one PHB and one HoF record finds its section
      (count of unmatched features printed by the script: 0).
- [ ] **Step 5:** Docs: README (the books, the library note format, no book text), DECISIONS,
      CHANGELOG (Keep a Changelog), the Home.md row, ROADMAP (C6 built, awaiting the check; the
      counts) and HANDOFF. `pnpm format`, `pnpm check`; commit
      `feat(dnd5e): library notes for book character options` and `docs: roadmap and handoff after C6`.

## Open for the maintainer (not done in C6)

- Spell choices of the dialogs offer SRD spells only; offering the PHB 2024 and Heroes of Faerûn
  catalogue spells to 2024 characters (call 15).
- The rule-set filter of §8 with C7.

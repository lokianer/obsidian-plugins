# Turning the 2024 books' character options into rule records — instructions for the cleaning agents (C6)

The subclasses, species, backgrounds and feats of the Player's Handbook (2024, key `phb24`) and of
Forgotten Realms: Heroes of Faerûn (key `frhof`) become JSON records of the data model in
`packages/rules/src/model.ts` — **facts and summaries in our own words, never the book's text**.
The repository is public: a sentence of the book in it is a breach, whatever else is right.

Read `model.ts` first (`Feature`, `Grant`, `Choice`, `OptionSource`, `Amount`, `SubclassDef`,
`SpeciesDef`, `BackgroundDef`, `FeatDef`). `packages/rules/data/fixture/fixture.json` shows the JSON
shape; its records with `"source": "fixture-book"` are invented book records using every kind C6
added.

Sources (private, never in the repository): `dnd5e-library/work/c6/` — `<book>-raw.json` (one
entry per record with its features' book text), `phb24-en.json` (the private English translation
of the Italian PHB), `frhof-pages/` (page images), `ledger.md` (one row per record with its
planned encoding). Write your batch to `dnd5e-library/work/c6/out/<book>-<kind>-<n>.json`; the
controller moves checked records into `packages/rules/data/<book>/<kind>.json`. Write nowhere
else, and never into the repository.

## The record

- Subclass: `id`, `class`, `rules: "2024"`, `name`, `source` (`"phb24"` or `"frhof"`), `summary`,
  `features`.
- Species: `id`, `rules`, `name`, `size`, `speed`, `source`, `summary`, `features`.
- Background: `id`, `rules`, `name`, `abilities` (the three it may raise), `feat` (its origin feat
  id), `source`, `summary`, `features`, `equipment` (its starting options A and B, as items and gp).
- Feat: `id`, `rules`, `name`, `category` (`origin`, `general`, `fighting-style`, `epic-boon`),
  `repeatable`, `requires` (`level`, `ability`, `armor`, `spellcasting`), `source`, `summary`,
  `features`.
- Feature: `id`, `name`, `level`, `text`, `grants`, `choices`, and `partial: true` when its effect
  changes a number the grants do not cover (below).

## Ids

English kebab case, no book prefix: a character note reads the same whichever book a record comes
from. Subclasses `<class>/<subclass>` (`cleric/knowledge-domain`), features
`<record>-<feature>`. Records the SRD 5.2.1 already ships are **left out** (the ledger marks them);
a record in both books is kept once, from `frhof` (the newer). Spell ids in a `spells` grant: the
SRD index where the spell is in the SRD, else the catalogue key (`phb24/<slug>`, `frhof/<slug>`).

## Names

`name.en` is the official English name: from the SRD where the record or a feature overlaps it,
else the official English PHB 2024 / Heroes of Faerûn name. Every English name the SRD does not
confirm is listed in the ledger for the maintainer. `name.de` only where the official German name
(Spielerhandbuch 2024, Helden von Faerûn) is known reliably; otherwise leave `de` out (the UI shows
the English name) and list it in the ledger. Never invent a German name.

## Numbers

Only from the book: the Italian text layer, or the Heroes of Faerûn page image the entry names.
Metres become feet (1.5 m = 5 ft). A number you cannot read is the string `"TODO"`, never a guess;
the check fails on it, and the controller reads it from the page.

## Encoding: the ledger's column

Encode exactly what the ledger's encoding column plans for each feature: the existing grant kinds,
C6's new kinds (`spells`, `spell-ability`, `armor-dex-max`, `damage-bonus`, spell choices with
several `lists` or `any` and a `school` filter, the `skillsOrTools` choice with
`gives: "skill-or-tool"`, the feat prerequisites `armor` and `spellcasting`), or `text` /
`partial`. A feature that would need a kind outside these is `partial: true` and goes on the
ledger's "Kinds asked for" list; never add a kind.

## `partial`

A feature is calculated when its effect is one of the kinds above without a condition the sheet
cannot know. A conditional effect ("while you wield no other weapon", "against a creature you can
see") is text with `partial: true`. A feature that changes no number on the sheet (a reaction, a
ritual, a narrative benefit) is plain text, not `partial`. Choices between benefits (a Resilient-like
feat) are `option` choices whose options carry the grants.

## Summaries

- Each record: one sentence of our own in `summary` (`en` and `de`).
- Each feature: `text` is a summary of 1–3 own sentences in `en` and `de`, at most 400 characters
  each — what it does at the table, with its numbers, not how the book says it.
- **Never copy a sentence**, and never a run of eight words: `check-books.mjs` compares every
  English summary with the private English text and reports the first shared run. Write from the
  meaning, then compare.
- The German text is written from our English summary, never from a book, with the official German
  rules terms; dice as `W` (`1W8`), distances in metres.

## The check

The controller moves a batch into `packages/rules/data/<book>/` and, before anything is committed,
runs

    node packages/rules/scripts/check-books.mjs <dnd5e-library/work/c6> <book>

It reports per record and feature an empty or over-400-character summary, a shared run of eight
words, a `"TODO"` and a missing English name, and exits 1 on any. It refuses a work dir inside the
repository. Report numbers and names only, never book text.

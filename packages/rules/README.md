# @obsidian-plugins/rules

Shared, pure TypeScript for D&D 5e characters: the rules as data (classes, subclasses, species,
backgrounds, feats, armour, weapons, tools, adventuring gear with cost and weight, and the SRD
5.2.1 magic items — 2014 and 2024) and a calculation engine that turns a character's choices and
inventory into its sheet (scores, saves, skills, hit points, armour class, attacks, spellcasting,
resources, magic items and attunement), every number with its sources. No Obsidian API, no DOM; unit-tested in Node.

The SRD data in `data/srd-5.2.1/` is from the System Reference Document 5.2.1 by Wizards of the
Coast LLC, licensed under CC-BY-4.0
(https://creativecommons.org/licenses/by/4.0/legalcode).

The German texts in `data/srd-5.2.1/` (the `de` fields) are the official German SRD 5.2.1; its
attribution statement:

> Dieses Werk enthält Material aus dem Systemreferenzdokument 5.2.1 („SRD 5.2.1“) von Wizards of the Coast LLC, verfügbar unter https://www.dndbeyond.com/srd. Das SRD 5.2.1 ist lizenziert gemäß Creative Commons Namensnennung 4.0 International Public License (verfügbar unter https://creativecommons.org/licenses/by/4.0/legalcode.de).

The book data in `data/phb24/` (Player's Handbook, 2024) and `data/frhof/` (Forgotten Realms:
Heroes of Faerûn) is not from the SRD and not under CC-BY: it holds facts (names, levels, numbers,
prerequisites, what a feature grants) and summaries in our own words, never the books' text. The
full texts stay in the user's own library notes. `scripts/check-books.mjs` checks every summary
against the private text before data is committed (no run of eight shared words);
`scripts/c6-instructions.md` says how the records are made.

Code licence MIT (see the repository root).

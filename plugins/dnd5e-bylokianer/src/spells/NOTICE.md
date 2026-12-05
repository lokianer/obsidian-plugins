# Notice

## SRD 5.1

`srd-spells.json` contains the spells of the System Reference Document 5.1 ("SRD 5.1") by Wizards
of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD
5.1 is licensed under the Creative Commons Attribution 4.0 International License, available at
https://creativecommons.org/licenses/by/4.0/legalcode.

The spells were taken from the 5e-bits SRD database (MIT licence,
https://github.com/5e-bits/5e-database) by `scripts/spells-from-srd.mjs`. The German names in
`de.ts` and the German texts in `de-texts.json` are this plugin's own translation of the SRD 5.1
text, released under the same CC-BY-4.0 licence.

## SRD 5.2.1

`srd52-spells.json` and `srd52-de.json` contain the spells of the System Reference Document 5.2.1,
in English and in its official German translation (the German names, texts, casting times, ranges
and durations, not this plugin's own translation). They were generated from the text of the two
PDFs by `scripts/spells-from-srd52.mjs`:

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of
the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the
Creative Commons Attribution 4.0 International License, available at
https://creativecommons.org/licenses/by/4.0/legalcode.

Changes made: the text was reformatted as Markdown, the tables and stat blocks were set by hand from
the PDFs, and the facts (level, school, classes, components, damage types, saving throw, attack)
were extracted into data fields; casting times written "… or Ritual" and durations written
"Concentration, up to …" are stored as a ritual or concentration flag beside the shortened text.

The German translation's attribution statement:

> Dieses Werk enthält Material aus dem Systemreferenzdokument 5.2.1 („SRD 5.2.1“) von Wizards of
> the Coast LLC, verfügbar unter https://www.dndbeyond.com/srd. Das SRD 5.2.1 ist lizenziert gemäß
> Creative Commons Namensnennung 4.0 International Public License (verfügbar unter
> https://creativecommons.org/licenses/by/4.0/legalcode.de).

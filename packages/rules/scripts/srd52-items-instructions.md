# Turning the SRD 5.2.1 equipment into item records — instructions for the cleaning agents

The SRD 5.2.1 (Wizards of the Coast, CC-BY-4.0) equipment chapter and its magic items are turned
into `ItemDef` records (`packages/rules/src/model.ts`: `ItemDef`, `MagicDef`, `Cost`, `Coin`,
`Rarity`) in `packages/rules/data/srd-5.2.1/items.json` (adventuring gear, ammunition, focuses,
packs) and `magic-items.json` (magic items), and into `weight` and `cost` of the existing
`armor.json`, `weapons.json` and `tools.json`. The fixture `packages/rules/data/fixture/fixture.json`
shows the JSON shape.

Sources (private work folder, not in the repository): `dnd5e-library/work/c5/src/<name>.txt`
(pdftotext of the English PDF, running text, one paragraph per line) and `<name>.layout.txt` (the
same pages with the tables in columns); `de-src/<name>.txt` for the German PDF. Tables whose
columns pdftotext scrambles are read from the PDF's word positions (`c5/rows.py <pdf> <page>`
prints a page as rows with x coordinates). Output: `dnd5e-library/work/c5/out/<name>.json` and
`de-out/<name>.json`. Write nowhere else.

## Rules

1. **Never estimate or invent a number.** Cost and weight come from the SRD tables (Adventuring
   Gear, Ammunition, Arcane Focuses, Druidic Focuses, Holy Symbols, Weapons, Armor, the tool
   entries and their "Variants" lines). If a cell is unreadable in both the text and the layout
   slice, write `"TODO"` in its place and list it in your report — the data tests fail on it.
   Check every number against the German table: the German prints kilograms at half the pounds
   and the same price (GM, SM, KM for GP, SP, CP); a mismatch is read again on the PDF page.
2. **Weight** in pounds as a number (`"1/2 lb."` → `0.5`, `"58½ lb."` → `58.5`,
   `"5 lb. (full)"` → `5`). Where the SRD prints "—" the record has no `weight`.
3. **Cost** as `{ "amount": <number>, "coin": "cp" | "sp" | "ep" | "gp" | "pp" }`
   (`"1,000 GP"` → `{ "amount": 1000, "coin": "gp" }`).
4. **Ids:** lower-case English kebab case of the English table name (`ball-bearings`,
   `case-map-or-scroll`, `alchemists-fire`, `explorers-pack`). An id is unique across armour,
   weapons, tools and items: an inventory entry names any of them.
5. **Names:** `name.en` is the English table name verbatim (`Lantern, Hooded`, `Burglar’s Pack`,
   typographic apostrophe as printed); `name.de` the German table name (`Abdeckbare Laterne`).
6. **Text verbatim.** `text.en` is the item's entry under its heading, paragraphs joined with
   `\n\n`, tables as Markdown tables under a bold table title. Fix only hyphenation breaks
   (`10-footsquare` → `10-foot-square`), page furniture (page numbers, "System Reference Document
   5.2.1") and paragraphs split by a page or column break. `text.de` is the German entry verbatim,
   following `dnd5e-library/work/srd52/INSTRUCTIONS-de.md` (soft hyphens, `‑ ` breaks and lost
   hyphens such as `VerwendenAktion` → `Verwenden-Aktion` cleaned), with the same paragraphs and
   tables as the English.
7. **Categories:** `gear`; `pack` (a "… Pack"); `ammunition`; `focus` (arcane focuses, druidic
   focuses, holy symbols); the magic categories `armor`, `potion`, `ring`, `rod`, `scroll`, `staff`,
   `wand`, `weapon`, `wondrous`.
8. **Packs** carry `contents`: one `{ "item": <id>, "quantity": n }` per item of the "contains the
   following items" sentence, quantities as printed (`10 days of Rations` →
   `{ "item": "rations", "quantity": 10 }`, `2 flasks of Oil` → `oil` ×2). A pack's weight is the
   sum of its contents' weights; the tests check it.
9. **Ammunition** is one record per type and per piece, so that `20 Arrows` is quantity 20: the
   Ammunition table's bundle weight and cost divided by the bundle amount (Arrows: 20 for 1 GP and
   1 lb. → `0.05` lb. and 5 CP each; Sling Bullets: 20 for 4 CP → `0.2` CP each). Its text is the
   Ammunition entry with the whole table.
10. **Focuses** are one record per form of the focus tables, id `<focus>-<form>`
    (`arcane-focus-crystal`, `druidic-focus-yew-wand`, `holy-symbol-amulet`), name
    `<Focus> (<Form>)` (`Arcane Focus (Staff)`, German `Arkaner Fokus (Stab)`); the text is the
    focus entry with its table.
11. **Left out of `items.json`:** Potion of Healing and Spell Scroll (Cantrip, Level 1) are magic
    items and belong in `magic-items.json`; the Adventuring Gear table gives them 1/2 lb. and
    50 GP, — and 30 GP, — and 50 GP. Mounts and vehicles, tack, food, drink and lodging, lifestyle
    expenses, spellcasting services and trade goods are prices, not belongings.
12. **Magic items** (`magic-items.json`): one record per variant of an item printed with variants,
    id `<item>-<variant>` (`armor-plus-1`, `belt-of-giant-strength-hill`); `magic` from the item's
    type line ("Wondrous Item, Rare (Requires Attunement by a Wizard)": `rarity`, `attunement`,
    `attuneBy`); `base` for an item made of armour or a weapon; grants only of the kinds the model
    lists, `partial: true` when the text changes a number the grants do not cover.
    - **Source:** "Magic Items A–Z", English PDF pages 209–253, German PDF pages 242–294 (258
      headings each). Read with the PDF's fonts (headings, the italic type line, bold run-ins,
      table cells), not from pdftotext; every English heading is paired with its German one and
      checked by hand, and every record has as many paragraphs in German as in English.
    - **Variants** (one record each, the item's whole text): `<item>-plus-1/2/3` for "+1, +2, or
      +3" items (Ammunition, Armor, Shield, Weapon, Wand of the War Mage), the six giants of the
      Belt and the Potion of Giant Strength (frost and stone separate), `potion-of-healing` and its
      `-greater`, `-superior`, `-supreme`, `spell-scroll-cantrip` and `-1` … `-9`, the four Horns of
      Valhalla, the ten Rings of Resistance (by damage type). Feather Tokens, Figurines of Wondrous
      Power and Ioun Stones are one record per kind with the shared text and the kind's own section.
      Names: `Weapon, +1` / `Waffe +1`, `Belt of Giant Strength (Hill)`, `Spell Scroll (Level 1)` /
      `Zauberschriftrolle (1. Grad)`, `Ioun Stone (Agility)` / `Ioun-Stein (Agilität)`.
    - **Text:** the type line first, in italics, then the entry; spell and item names in italics
      and run-in headings in bold as printed; a stat block (Giant Fly, Avatar of Death) as bold
      lines with an ability table.
    - **Attunement:** `attuneBy` is the type line's "by …" (`by a Wizard` / `durch einen Magier`).
    - **Base:** "Any Light, Medium, or Heavy" → `light`, `medium`, `heavy`; "Any Simple or
      Martial" → `any`; "Any Melee Weapon" → every melee weapon id; named armour or weapons → their
      ids; staffs and the Rod of Lordly Might that are wielded as a weapon get that weapon as base.
      Ammunition has no base (it is an item, not a weapon): its `+N` is `partial`.
    - **Cost and weight** only where the Adventuring Gear table prints them (Potion of Healing,
      Spell Scroll Cantrip and Level 1); a magic weapon or armour weighs what its base weighs.
    - **Grants** only for an effect that holds while the item is worn, held or attuned; activated
      effects, consumables, tomes and manuals are text. An unknown damage type (Armor of
      Resistance, Dragon Scale Mail), movement other than walking (swim, climb, fly), immunities,
      proficiencies and bonuses to checks or damage only make the item `partial`.
13. **Check your output** parses as JSON and follows the model. Report: the files written, the
    number of records per category, and every `TODO`.

## Example

```json
{
  "id": "explorers-pack",
  "name": { "en": "Explorer’s Pack", "de": "Entdeckerausrüstung" },
  "category": "pack",
  "weight": 55,
  "cost": { "amount": 10, "coin": "gp" },
  "text": { "en": "An Explorer’s Pack contains the following items: …", "de": "…" },
  "contents": [
    { "item": "backpack", "quantity": 1 },
    { "item": "rations", "quantity": 10 }
  ]
}
```

# Character Builder C5 — Inventory — Implementation Plan

**Status:** planned 2026-12-05, awaiting the maintainer's review stop.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A character's belongings live in its note and are edited from the sheet's Inventory tab:
the rest of the SRD 5.2.1 equipment (adventuring gear, ammunition, focuses, packs, tools with cost
and weight), the SRD 5.2.1 magic items with attunement (at most three), own items with free text
and optional bonuses, coins, and manual bonuses; equipped and attuned items change the sheet's
numbers (AC, attacks, saves, ability scores, speed, spell DC and attack, resistances, senses); the
New character dialog hands out the class's and background's starting equipment (option A or B).

**Architecture:** The rules package gets one item record (`ItemDef`, gear and magic items in one
list, looked up with `rules.item(id)`), four new grant kinds and a pure `items.ts` that turns the
inventory into what `derive` needs (the worn armour and shield with their `+N`, the wielded weapons,
the grants of equipped and attuned items, attunement problems, carried weight). The data comes from
the SRD 5.2.1 text by the same pipeline as C1/C1b (pdftotext slices, cleaning agents in the private
work folder, the official German SRD 5.2.1 merged by id), checked by `checkRules` and data tests.
The plugin gets one frontmatter adapter (`src/character/inventory-note.ts`: read leniently, write
only what changed) whose operations run inside `processFrontMatter`, so quick clicks compose as in
C4; the Inventory tab, an Add item dialog with search and a Coins dialog edit through it.

**Tech Stack:** TypeScript, Vitest, happy-dom UI tests, Obsidian API (`Modal`, `processFrontMatter`,
`MarkdownRenderer`).

**Spec:** `docs/superpowers/specs/2026-11-20-character-builder-design.md` (§3 goal 8, §4 non-goals
"magic items from the books", anti-goal "silent wrong numbers", §6 `inventory:`, `coins:`,
`bonuses:`, §9 row C5 and "Armour and weapons in C1"); `plugins/dnd5e-bylokianer/DECISIONS.md`
("Character builder C1": data pipeline; "C1b": official German SRD; "C2": "Starting equipment is
text … Packages and coins come with C5"; "C4": operations inside `processFrontMatter`, neutral values
leave the note). Style and granularity follow `2026-12-05-character-c4-play-state.md`.

## Calls made by the planner

Each is marked "(planner's call)" where it is used. The controller rules on them at the review stop.

1. **Source.** The SRD 5.2.1 itself (`dnd5e-library/work/srd52/SRD_CC_v5.2.1.pdf`, English) and the
   official German SRD 5.2.1 (`DE_SRD_CC_v5.2.1.pdf`), both CC-BY-4.0, both already in the private
   work folder. The German has every chapter C5 needs ("Abenteuerausrüstung", "Magische Gegenstände
   A–Z", "Einstimmung", KM/SM/EM/GM/PM, "Traglast"), so every name and text ships in English and
   German. Full texts ship (CC-BY), as for spells, monsters and class features.
2. **What "the rest of the equipment" is:** adventuring gear, ammunition, arcane/druidic/holy
   focuses, the packs (with their contents), and cost and weight for the existing armour, weapons
   and tools. Left out: mounts and vehicles, tack, food, drink and lodging, lifestyle expenses,
   spellcasting services, trade goods (prices, not belongings).
3. **One item list.** `ItemDef` holds gear and magic items (`magic` set for the latter), in two data
   files `items.json` and `magic-items.json`; armour, weapons and tools keep their own records and
   are inventory items too. A magic item printed with variants ("Armor, +1, +2, or +3", "Belt of
   Giant Strength", "Potion of Healing" and its greater kinds, "Ring of Resistance") is one record
   per variant, id `<item>-<variant>` (`armor-plus-1`, `belt-of-giant-strength-hill`).
4. **The inventory entry** (spec §6 shape, names final):
   `{ item?: <id>, name?: <own name>, of?: <armour or weapon id>, quantity?: n, equipped?: true, attuned?: true, text?: <own text>, bonuses?: [{ to, value }] }`.
   `item` for a rules item, `name` (and optional `text`, `bonuses`) for an own item; `of` the
   armour or weapon a magic item is made of (`{ item: weapon-plus-1, of: longsword }`). Defaults
   leave the note: `quantity: 1`, `equipped: false`, `attuned: false`. A plain string entry
   (`- rope`) still reads as `{ item: rope }`.
5. **When an item counts:** a magic item's `plus` and grants apply while it is equipped, and, when
   it requires attunement, attuned as well. An own item's bonuses apply while it is equipped.
   Carried-only effects (Bag of Holding) are text.
6. **Attunement:** at most 3 (SRD 5.2.1), 4 with the Thief's Use Magic Device (a new grant kind
   `attunement`); one copy of an item only. The sheet refuses a fourth; a note holding more is read
   in order, the first ones within the limit count, and `attunement` is reported. Attuning does not
   require the item to be equipped (the SRD's short rest of attuning is the player's business).
7. **What `derive` models from items** (planner's call within §5's boundary): `+N` of magic armour,
   shields and weapons (AC; attack and damage); `ac-bonus` (Ring and Cloak of Protection, Ioun
   Stone, Bracers of Defense with a new `when: 'unarmored'`); `save-bonus` (all saves); `ability-set`
   (Gauntlets of Ogre Power, Headband of Intellect, Amulet of Health, Belts of Giant Strength:
   the score becomes the value when lower); `ability` increases with `max` (where an item states
   one); `speed`; `resistance`; `sense` (Goggles of Night); `spell-bonus` (Wand of the War Mage,
   Rod of the Pact Keeper: spell attack and DC, optionally for one class). Everything else is the
   item's text; an item whose effect changes a number only partly carries `partial: true` and the
   sheet says "Not calculated: part of this item's effect". Magic ammunition's `+N` is not added to
   any attack (which ammunition is loaded is not known): `partial`. Tomes and manuals (permanent
   increases on reading) are text; the player records them as a manual bonus.
8. **Manual bonuses** (`bonuses:` list, spec §6) gain targets: `ac`, `initiative`, `hp`, `speed`
   (as today) plus `attack`, `damage`, `saves`, `<ability>-save`, `<ability>` (the score, after
   every increase and set, at most 30), `spell-attack`, `spell-dc`. An unknown target is reported
   as `bonus <to>`, never silently dropped. Edited on the Inventory tab.
9. **Coins** `coins: { cp, sp, ep, gp, pp }`, zero denominations left out, no automatic change
   making: spending more of a coin than the note holds is refused. The tab shows the total in gold
   (Coin Values: 1/100, 1/10, 1/2, 1, 10). No buying in C5 (adding an item does not take its price).
10. **Weight:** shown, never enforced — the items' weights times quantity plus coins (50 to the
    pound) against the carrying capacity Strength × 15 lb (SRD 5.2.1; size not modelled). German in
    kilograms at half the pounds, as the German SRD prints them (and as the sheet shows metres).
11. **Editing from the sheet** as operations `(state) => state` inside `processFrontMatter` (C4's
    pattern): quantity steps are relative (two quick clicks on + add two); equipped and attuned are
    set to the value the player clicked toward (a double click does not undo itself); an entry is
    found by its position and checked by its key, so a concurrent edit that moved it still hits the
    right one or nothing.
12. **Add item dialog:** one search field over English and German names, filter pills (All,
    Weapons, Armour, Gear, Tools, Magic items), a detail pane with the item's text, the base
    (`of`) for a magic item made of armour or a weapon, quantity, and an **Own item** form (name,
    text, quantity, bonuses). A pack is added as its contents (stacking with what is there). The
    dialog stays open after Add, so several items go in one sitting.
13. **Hand-written notes** get the Inventory tab, coins and bonuses too (edited the same way); their
    hand-written `ac` and other keys are never recomputed (C1).
14. **Starting equipment in the New character dialog:** each class and background gets its options
    as data (`equipment: [{ items, gp }]`, A and B as printed); the dialog's armour, shield and
    weapon pickers are replaced by an A/B choice per class and background, "of your choice" items
    (a musical instrument, an artisan's tool, a gaming set) by a select. Armour, a shield and weapons
    from the option start equipped; packs are unpacked; the gold goes to `coins.gp`.
15. **2014 vs 2024:** the catalogue is SRD 5.2.1 (2024). A 2014 character may hold the same items;
    the Add item dialog shows them for both rule sets, labelled "SRD 5.2.1". SRD 5.1 (2014) magic
    item texts come with C7. No lazy loading in C5: the item data (about 0.5 MB) goes into
    `main.js`; the open performance item on the roadmap stays as it is.

## Global Constraints

- Repository rules (CLAUDE.md): `app.fileManager.processFrontMatter` for every frontmatter write; no
  `innerHTML` (item texts through `MarkdownRenderer`); listeners through `registerEvent`; Obsidian
  CSS variables only; text at least 16 px; dark theme first; mobile (`isDesktopOnly: false`, tap
  targets ≥ 16 px, the dialog usable at 380 px); no default hotkeys; English keys and values, German
  only in the UI and the `de` texts (`src/i18n/strings.ts`, both languages; official German SRD
  5.2.1 terms: Einstimmung, Magischer Gegenstand, Abenteuerausrüstung, Kupfermünze (KM),
  Silbermünze (SM), Elektrummünze (EM), Goldmünze (GM), Platinmünze (PM), Traglast, Seltenheit;
  rarities and categories as the German SRD prints them).
- Files first: inventory, coins and bonuses are plain frontmatter a reader without the plugin
  understands; ids in English kebab case.
- Numbers from the SRD text only, never estimated (DECISIONS "Data from the SRD 5.2.1 text"); a
  value unreadable in both the text and the layout slice is `"TODO"` and fails the checks.
- Nothing in a note is dropped silently: an unreadable entry or key is reported on the sheet and
  stays in the note (DECISIONS "Reading numbers leniently, but never silently").
- No silent wrong numbers (spec §4): an item's effect the engine does not model is shown as "not
  calculated", a magic item without a usable base adds nothing and is reported.
- No book text in the repository, the example vault, fixtures, commits or logs; SRD 5.2.1 text only.
- Commits: Conventional Commits with a scope, body what/why/left out, no attribution lines, never
  bypass hooks; `pnpm format` and `pnpm check` before every commit.

## Review Focus

1. **Two writers on one inventory** (a double click on +, on Equip, or on Attune for two different
   items that would make four; the sheet and a hand edit): quantity steps add up, a boolean set to
   the clicked value stays set, the attunement limit is checked again inside `processFrontMatter`,
   and an operation that changes nothing writes nothing. Tests in Task 4.
2. **Hand-edited inventory** (`- rope`, `quantity: '3'`, `equipped: yes`, an entry that is a number,
   `inventory: rope`, `coins: 120`, `coins: { gp: -5, gold: 3 }`, `bonuses: [{ to: armour }]`):
   read leniently, the unreadable ones reported by key (`inventory 3`, `coins.gold`), and a write
   for another entry keeps them as written. Tests in Task 4 (adapter) and Task 3 (`bonus armour`).
3. **A magic item without a usable base** (`weapon-plus-1` without `of`, `of: plate` on a weapon
   item, `of: lute`): no attack and no AC from it, reported `item <id>: of`; the item still shows
   in the inventory. Test in Task 3.
4. **Attunement edges:** four attuned in the note → the first three count, `attunement` reported;
   attuned but not equipped, or equipped but not attuned → no effect; two Rings of Protection
   attuned → one counts and `attunement ring-of-protection` is reported; a Thief 13 may hold four.
   Tests in Task 3.
5. **Two body armours or two shields equipped, magic or not** (`chain-mail` and `armor-plus-1` of
   `leather`, two shields one `+2`): the best total wins, each candidate with its own `+N`, one
   shield counts (the best); Bracers of Defense with a shield or armour add nothing. Tests in Task 3.

---

### Task 1: Gear data and the item record

**Files:**

- Modify: `packages/rules/src/model.ts` (`ItemDef`, `Coin`, `Rarity`; `ArmorDef`, `WeaponDef`,
  `ToolDef` gain `weight?: number` and `cost?: { amount: number; coin: Coin }`;
  `RulesData.items: ItemDef[]`), `packages/rules/src/data.ts` (`Rules.item(id)`, `'items'` in the
  merged lists), `packages/rules/src/srd52.ts` (`items` from `items.json`; Task 2 adds
  `magic-items.json`), `packages/rules/src/check.ts` (`checkRules`: item ids unique across armour,
  weapons, tools and items; every pack content id known), `packages/rules/data/fixture/fixture.json`
  (`items: []` plus one pack)
- Create: `packages/rules/data/srd-5.2.1/items.json`; `packages/rules/scripts/srd52-items-instructions.md`
  (the cleaning agents' instructions for Tasks 1 and 2, in the style of `srd52-instructions.md`)
- Modify: `packages/rules/data/srd-5.2.1/armor.json`, `weapons.json`, `tools.json` (cost, weight)
- Test: `packages/rules/test/srd52.test.ts`, `packages/rules/test/check.test.ts`

**Interfaces:**

- Produces:
  - `type Coin = 'cp' | 'sp' | 'ep' | 'gp' | 'pp'`
  - `type Rarity = 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact'`
  - `interface ItemDef { id: string; name: Text; category: 'gear' | 'ammunition' | 'focus' | 'pack' | 'armor' | 'potion' | 'ring' | 'rod' | 'scroll' | 'staff' | 'wand' | 'weapon' | 'wondrous'; weight?: number; cost?: { amount: number; coin: Coin }; contents?: { item: string; quantity: number }[]; text?: Text; magic?: MagicDef }`
    (`MagicDef` is Task 2's; declare it here as
    `{ rarity: Rarity; attunement: boolean; attuneBy?: Text; base?: { kind: 'armor' | 'weapon'; ids: string[] }; plus?: number; grants: Grant[]; partial?: boolean }`).
  - `Rules.item(id: string): ItemDef | undefined`.

- [ ] **Step 1: Slices and cleaning** (private, outside the repository): pdftotext the equipment
      chapter's Coins, Adventuring Gear, Ammunition, focuses and packs pages (English and German,
      `src/equipment-gear.txt`/`.layout.txt`, `de-src/equipment-gear.txt`); write
      `srd52-items-instructions.md` (ids kebab case by English name, `name.en` verbatim, `text.en`
      the entry's paragraph verbatim when the SRD has one, weight in pounds as a number, cost as
      `{ amount, coin }`, pack contents with quantities as printed, `"TODO"` for an unreadable cell);
      one agent cleans `out/items.json`, one aligns `de-out/items.json` following
      `INSTRUCTIONS-de.md`; the existing `merge-de.mjs` merges; copy into
      `packages/rules/data/srd-5.2.1/items.json`. Cost and weight of armour, weapons and tools from
      the same tables.
- [ ] **Step 2: Data tests** in `srd52.test.ts` (describe "equipment (C5)"):
  - the Explorer's Pack holds, among others, `{ item: 'rope', quantity: 1 }` and
    `{ item: 'rations', quantity: 10 }`, costs `{ amount: 10, coin: 'gp' }`; every pack's contents
    are known ids;
  - every armour, weapon and tool has `cost` and `weight` except where the SRD prints "—"; chain
    mail weighs 55 and costs 75 gp, a longsword 3 and 15 gp, plate 65 and 1,500 gp;
  - no `"TODO"` anywhere in `items.json`; every record has `name.de`; ids are unique across
    `armor`, `weapons`, `tools`, `items`;
  - `checkRules(SRD_52)` returns no problems.
- [ ] **Step 3:** Run `pnpm --filter @obsidian-plugins/rules test srd52 check`; expected FAIL before
      the data and the model are in, PASS after.
- [ ] **Step 4:** `pnpm check`; commit `feat(rules): SRD 5.2.1 adventuring gear, cost and weight`.

### Task 2: SRD 5.2.1 magic items

**Files:**

- Create: `packages/rules/data/srd-5.2.1/magic-items.json`
- Modify: `packages/rules/src/model.ts` (grant kinds below; `ac-bonus.when` gains `'unarmored'`),
  `packages/rules/src/srd52.ts` (`items: [...items, ...magicItems]`),
  `packages/rules/src/check.ts` (`checkRules`: a magic item's `base.ids` are armour or weapon ids
  or categories, `plus` 1–3, grants of known kinds; `germanProblems` runs over item texts),
  `packages/rules/data/srd-5.2.1/subclasses.json` (the Thief's Use Magic Device gets
  `{ kind: 'attunement', max: 4 }`), `packages/rules/scripts/srd52-items-instructions.md`
- Test: `packages/rules/test/srd52.test.ts`

**Interfaces:**

- Produces (new `Grant` kinds, planner's call 7):
  - `{ kind: 'ability-set'; ability: Ability; value: number }` — the score becomes `value` when lower.
  - `{ kind: 'save-bonus'; value: number }` — every saving throw.
  - `{ kind: 'spell-bonus'; attack: number; dc: number; class?: string }`.
  - `{ kind: 'attunement'; max: number }`.
  - `base.ids` holds armour or weapon ids, or the categories `light`, `medium`, `heavy`, `shield`,
    `simple`, `martial`, or `any`; the first id is the default base the Add item dialog offers.

- [ ] **Step 1: Slices and cleaning** (private): "Magic Items" (categories, attunement) and "Magic
      Items A–Z" in English (SRD pages 204–253) and German (from "Magische Gegenstände A–Z", page
      242 on), split into slices of about 40 items; a ledger of every A–Z heading from both
      languages; cleaning agents write `out/magic-items-<n>.json` (variants as separate records,
      call 3; text verbatim with tables as Markdown; `magic` from the item's line "Wondrous Item,
      Rare (Requires Attunement by a Wizard)"; grants only of the kinds listed, `partial: true` when
      the text changes a number the grants do not cover); German alignment by id; merge; reconcile
      against the ledger (every heading is a record or a variant group, numbers never estimated).
- [ ] **Step 2: Data tests** in `srd52.test.ts` (describe "magic items (C5)"):
  - the record count equals the ledger's (pinned as a number in the test, from the reconcile);
  - `ring-of-protection`: rare, attunement, grants `ac-bonus 1` and `save-bonus 1`;
    `cloak-of-protection` the same, uncommon; `bracers-of-defense`: `ac-bonus 2, when: 'unarmored'`;
    `gauntlets-of-ogre-power`: `ability-set str 19`; `amulet-of-health`: `ability-set con 19`;
    `headband-of-intellect`: `ability-set int 19`; the belts of giant strength 21 (hill), 23 (frost,
    stone), 25 (fire), 27 (cloud), 29 (storm);
  - `weapon-plus-1/2/3`: uncommon/rare/very-rare, `base: { kind: 'weapon', ids: ['any'] }`,
    `plus` 1/2/3, no attunement; `armor-plus-1`, `shield-plus-1` likewise with `base` armour;
    `wand-of-the-war-mage-plus-1`: `spell-bonus { attack: 1, dc: 0 }`; `rod-of-the-pact-keeper-plus-1`:
    `spell-bonus` with `class: 'warlock'` as its text says; `goggles-of-night`: `sense darkvision 60`;
    `ammunition-plus-1`: `partial: true`;
  - every item whose `text.en` matches `/Requires Attunement/` in its type line has
    `attunement: true`, and no other; every record has `name.de` and `text.de`; no `"TODO"`;
  - the Thief's `thief-use-magic-device` grants `attunement 4`;
  - `checkRules` and `germanProblems` return nothing.
- [ ] **Step 3:** Run, FAIL; complete the data; green; `pnpm check`; commit
      `feat(rules): SRD 5.2.1 magic items`.

### Task 3: Items in the engine

**Files:**

- Create: `packages/rules/src/items.ts`; export from `index.ts`
- Modify: `packages/rules/src/character.ts` (`InventoryEntry`, `Bonus`, `Character.inventory: InventoryEntry[]`,
  `Character.bonuses: Bonus[]`; `Sheet.items: SheetItem[]`, `Sheet.attunement: { used: number; max: number }`),
  `packages/rules/src/combat.ts` (`worn` and `attacks` read `inventoryEffects`; `+N` and manual
  `attack`/`damage` bonuses), `packages/rules/src/derive.ts` (item grants join `grants`;
  `ability-set` and manual score bonuses in `scores`; `save-bonus` and manual save bonuses; codes
  `item <id>: of`, `attunement`, `attunement <id>`, `bonus <to>` in `missing`; inventory ids
  unknown to `rules.item`, armour, weapons and tools in `unknown` as today),
  `packages/rules/src/spellcasting.ts` (`spell-bonus` and manual `spell-attack`/`spell-dc`)
- Modify: `plugins/dnd5e-bylokianer/src/character/draft.ts` (compiles against the new entry type)
- Test: `packages/rules/test/combat.test.ts`, `packages/rules/test/derive.test.ts`,
  `packages/rules/test/items.test.ts`

**Interfaces:**

- Consumes: `ItemDef`, `Rules.item`, the grant kinds (Tasks 1–2).
- Produces:
  - `interface Bonus { to: string; value: number; why: string }`
  - `interface InventoryEntry { item?: string; name?: string; of?: string; quantity?: number; equipped?: boolean; attuned?: boolean; text?: string; bonuses?: Bonus[] }`
  - `const BONUS_TARGETS: readonly string[]` (call 8)
  - `itemName(entry: InventoryEntry, rules: Rules): Text` — an own item its `name` (both
    languages); `<base> +N` for the generic `armor|shield|weapon|ammunition-plus-N` with `of`
    (`Longsword +1` / `Langschwert +1`); a named item with a base `Flame Tongue (Longsword)`; else
    the record's name, or the raw id.
  - `attunementLimit(grants): number` — 3, or the highest `attunement` grant.
  - `inventoryEffects(character: Character, rules: Rules, grants: { grant: Grant; p: Placed }[]): { body: { def: ArmorDef; plus: number; label: string } | null; shield: { plus: number; label: string } | null; weapons: { def: WeaponDef; plus: number; label: string; name: Text }[]; grants: { grant: Grant; p: Placed }[]; problems: string[]; attunement: { used: number; max: number } }`
    — `grants` are the active items' grants with a `Placed` whose `feature.id` is the item id,
    `owner` null, `from` `'item'`, so `armorClass` labels them by item.
  - `carried(character: Character, rules: Rules, coins: Partial<Record<Coin, number>>, strength: number): { weight: number; capacity: number }`
  - `coinValue(coins: Partial<Record<Coin, number>>): number` — in gold pieces.
  - `interface SheetItem { index: number; name: Text; quantity: number; equipped: boolean; attuned: boolean; needsAttunement: boolean; counted: boolean; partial: boolean; def: ItemDef | ArmorDef | WeaponDef | ToolDef | null }`
    — one per inventory entry, `counted`: its effect is on the sheet now.

- [ ] **Step 1: Tests** (fixture and SRD rules; Wren is bard 6 with leather and a dagger):
  - `itemName({ item: 'weapon-plus-1', of: 'longsword' })` → `{ en: 'Longsword +1', de: 'Langschwert +1' }`;
    an own `{ name: 'Silver locket' }` → `{ en: 'Silver locket' }`;
  - Wren + `{ item: 'ring-of-protection', equipped: true, attuned: true }` → AC +1 labelled
    `ring-of-protection`, every save +1; the same not attuned → unchanged;
  - Corin + `{ item: 'weapon-plus-1', of: 'longsword', equipped: true }` → the longsword attack's
    to-hit +1 and the damage's flat modifier +1 (`1d8+<Str>` becomes `1d8+<Str + 1>`), proficient
    as a longsword;
  - Wren + `gauntlets-of-ogre-power` equipped and attuned → Str 19; a Str 20 character keeps 20;
  - Sable + `rod-of-the-pact-keeper-plus-1` attuned and equipped → warlock DC and attack +1;
  - manual bonuses `{ to: 'dex', value: 2 }` → Dex score +2 (capped 30), Dex saves, skills and AC
    follow; `{ to: 'attack', value: 1 }` → every attack +1; `{ to: 'armour' }` → `bonus armour`;
  - an own equipped item with `bonuses: [{ to: 'ac', value: 1 }]` → AC +1; not equipped → none;
  - Review Focus 3: `weapon-plus-1` without `of`, with `of: plate`, with `of: lute` → no attack,
    `missing` has `item weapon-plus-1: of`;
  - Review Focus 4: four attuned rings of different kinds → three count (note order),
    `missing` has `attunement`, `sheet.attunement` `{ used: 4, max: 3 }`; two attuned Rings of
    Protection → +1 once, `attunement ring-of-protection`; a Thief 13 fixture with four →
    no report;
  - Review Focus 5: `chain-mail` and `armor-plus-1` of `leather` equipped (Dex +3) → AC 16 from
    chain mail; two shields, one `shield-plus-2` → shield +4 labelled by the `+2` one;
    `bracers-of-defense` attuned with a shield → no +2, without armour or shield → +2;
  - `carried` of Corin with chain mail and a longsword and `{ gp: 50 }` → weight 59, capacity
    Str × 15; `coinValue({ gp: 1, sp: 5, cp: 50, pp: 1 })` → 12;
  - Wren's and Sable's example notes derive exactly as before (no item changed them).
- [ ] **Step 2:** Run `pnpm --filter @obsidian-plugins/rules test`; FAIL.
- [ ] **Step 3:** Implement; `worn` keeps picking the highest total AC among the equipped body
      armours, now with `+N`; the shield counts once, the best `+N`; grants of items that require
      attunement count only for the first `max` distinct attuned item ids.
- [ ] **Step 4:** Tests green, `pnpm check`; commit `feat(rules): items, attunement and bonuses on the sheet`.

### Task 4: Inventory, coins and bonuses in the note

**Files:**

- Create: `plugins/dnd5e-bylokianer/src/character/inventory-note.ts`
- Modify: `src/character/note.ts` (`readCharacter` takes `inventory` and `bonuses` from
  `readInventory`; `computedKeys` keeps tolerating inventory ids the rules do not know)
- Test: `plugins/dnd5e-bylokianer/test/character-inventory.test.ts`, `test/character-note.test.ts`

**Interfaces:**

- Consumes: `InventoryEntry`, `Bonus`, `Coin`, `BONUS_TARGETS`, `attunementLimit` (Tasks 1, 3).
- Produces:
  - `interface Belongings { items: InventoryEntry[]; coins: Partial<Record<Coin, number>>; bonuses: Bonus[] }`
  - `readInventory(fm: Record<string, unknown> | undefined): { state: Belongings; problems: string[] }`
    — numbers as numbers or numeric strings, `equipped`/`attuned` true only for `true`, a string
    entry as `{ item }`; problems `inventory` (not a list), `inventory <n>` (position, 1-based),
    `coins`, `coins.<key>`, `bonuses <n>`.
  - `applyInventory(fm: Record<string, unknown>, next: Belongings): boolean` — writes only the keys
    that changed; an entry equal to what was read keeps its raw object (extra keys stay); a changed
    entry is its raw object with the typed fields replaced and defaults removed (call 4);
    unreadable entries stay, after the readable ones; empty `inventory`, `bonuses` and all-zero
    `coins` leave the note; refuses (returns false, writes nothing) when `inventory` is not a list.
  - `inventoryChange(fm: Record<string, unknown>, change: (b: Belongings) => Belongings): boolean`
    — `applyInventory(fm, change(readInventory(fm).state))`, the one function every writer calls
    inside `processFrontMatter`.
  - `interface EntryRef { index: number; key: string }`, `entryKey(e: InventoryEntry): string`
    (`e.item`, or `own:<name>`).
  - Operations, each `(…) => (b: Belongings) => Belongings`, returning `b` itself when nothing
    changes: `addEntry(entry)` (stacks onto an entry with the same `item`, `of` and `name` that is
    neither equipped nor attuned and has no `text` or `bonuses`), `stepQuantity(ref, delta)` (at
    least 1), `setEquipped(ref, on)`, `setAttuned(ref, on, max)` (refused when `max` distinct items
    are attuned or another copy of the item is), `removeEntry(ref)`, `stepCoins(delta)` (refused
    when a coin would go below 0), `addBonus(bonus)`, `removeBonus(index)`.

- [ ] **Step 1: Tests** in `character-inventory.test.ts`:
  - `readInventory` of Corin's example note → two entries, coins `{}`; of `{}` → empty, no problems;
  - Review Focus 2: `{ inventory: ['rope', { item: 'dagger', quantity: '3', equipped: 'yes' }, 5], coins: { gp: -5, gold: 3 }, bonuses: [{ to: 'ac' }] }`
    → rope, dagger ×3 not equipped, problems `['inventory 3', 'coins.gp', 'coins.gold', 'bonuses 1']`;
    `inventoryChange` with `stepQuantity({ index: 0, key: 'rope' }, 1)` writes rope ×2 and keeps
    `5`, `coins` and `bonuses` exactly as written; `{ inventory: 'rope' }` → problem `inventory`,
    every change refused;
  - Review Focus 1: applying `stepQuantity(+1)` twice to the same `fm` → quantity 3; `setEquipped(on)`
    twice → equipped once, the second call returns false; `setAttuned` for two different items on a
    note with two attuned and `max` 3 → the first succeeds, the second returns `b` unchanged;
    `inventoryChange(fm, (b) => b)` returns false and leaves `fm` deep-equal;
  - a ref whose index moved (an entry inserted before it) still hits the entry with its key; a ref
    whose key is gone changes nothing;
  - `addEntry({ item: 'potion-of-healing' })` twice → one entry ×2; on an equipped dagger,
    `addEntry({ item: 'dagger' })` → a second entry;
  - `stepCoins({ gp: -20 })` on `{ gp: 10 }` → unchanged; `{ sp: 0, gp: 3 }` after `stepCoins({ gp: -3 })`
    → `coins` removed from the note; an entry with an extra key `note: heirloom` keeps it after Equip;
  - `readCharacter` gives the same `inventory` and `bonuses` as `readInventory`.
- [ ] **Step 2:** Run `pnpm --filter dnd5e-bylokianer test character-inventory`; FAIL.
- [ ] **Step 3:** Implement; green; `pnpm check`; commit `feat(dnd5e): inventory, coins and bonuses in the character note`.

### Task 5: The Inventory tab

**Files:**

- Create: `src/obsidian/sheet-inventory.ts` (the tab's drawing and its controls),
  `styles/sheet-inventory.css` (imported from `styles/index.css`)
- Modify: `src/obsidian/character-sheet-view.ts` (`inventory(el, data, sheet)` delegates; the tab
  also for hand-written notes, call 13), `src/obsidian/register/character.ts` (deps below),
  `src/i18n/strings.ts`
- Test: `plugins/dnd5e-bylokianer/test/ui/views.test.ts` (describe "inventory")

**Interfaces:**

- Consumes: `readInventory`, `inventoryChange`, the operations (Task 4); `Sheet.items`,
  `Sheet.attunement`, `carried`, `coinValue`, `itemName` (Task 3).
- `CharacterSheetDeps` gains `inventory: (path: string, change: (b: Belongings) => Belongings) => void`
  (register: `processFrontMatter(file, (fm) => inventoryChange(fm, change))`, Notice
  `sheet.inventoryFailed` on a failed or refused write), `addItem: (path: string) => void` and
  `coins: (path: string) => void` (Task 6 opens the dialogs).

**Layout (planner's call, open to correction):** a summary line on top — coins as five small tiles
(only those held, plus a total "≈ 12.5 GP"), "Attuned 2 / 3", "Weight 59 / 150 lb" (German kg) —
with **Coins** and **Add item** buttons. Then the entries in note order, each a row: name (× n),
− and + for the quantity, an **Equip** toggle (armour, weapons, magic items, own items), an
**Attune** toggle (items that require it and own items; disabled at the limit with the reason as
its label), a disclosure with the item's text rendered as Markdown (own text for an own item), and
× to remove (asks first through `confirm.ts`). Pills: "on the sheet" for a counted item, "not
calculated" for a `partial` one. Under the entries a **Bonuses** section: each bonus `+1 AC — why`
with ×, and an inline form (target select from `BONUS_TARGETS` with UI names, value, why, Add).
Problems from `readInventory` and the codes `item …: of`, `attunement`, `bonus …` show as a warning
line at the top, as on the play strip.

- [ ] **Step 1: Tests:**
  - Corin with `ring-of-protection` equipped and attuned shows "Attuned 1 / 3", the pill "on the
    sheet", and his AC tile one higher than without the ring; clicking Attune off calls `inventory` once and the change
    applied to his belongings clears `attuned`;
  - - on a dagger ×2 calls `inventory` with a change giving 3; two clicks before the redraw give 4;
  - with three attuned items the Attune toggle of a fourth is disabled;
  - × asks, then removes; `{ gp: 120, sp: 4 }` shows two coin tiles and "≈ 120.4 GP";
  - Orrin (hand-written) shows his inventory and coins and edits them; his `ac` is untouched;
  - a `weapon-plus-1` without `of` shows the warning `item weapon-plus-1: of` in words;
  - German: "Einstimmung", "Traglast", "GM", weight in kg.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`.
- [ ] **Step 3:** Screenshots (dark 1100 px, light German 900 px, 380 px): rows wrap, toggles ≥ 16
      px targets, no clipped German.
- [ ] **Step 4:** Commit `feat(dnd5e): the Inventory tab`.

### Task 6: Add item and Coins dialogs

**Files:**

- Create: `src/obsidian/add-item.ts` (`AddItemModal`), `src/obsidian/coins-modal.ts` (`CoinsModal`),
  styles in `styles/sheet-inventory.css`
- Modify: `packages/rules/src/items.ts` (`catalogue`), `src/obsidian/register/character.ts`
  (`addItem`, `coins` deps), `src/i18n/strings.ts`
- Test: `packages/rules/test/items.test.ts` (`catalogue`), `plugins/dnd5e-bylokianer/test/ui/views.test.ts`
  (describe "add item")

**Interfaces:**

- Consumes: `addEntry`, `stepCoins` (Task 4); `itemName` (Task 3).
- Produces:
  - `catalogue(rules: Rules): { id: string; name: Text; kind: 'weapon' | 'armor' | 'gear' | 'tool' | 'magic'; def: ItemDef | ArmorDef | WeaponDef | ToolDef }[]`
    — every armour, weapon, tool and item once, sorted by English name.
  - `searchCatalogue(list, query: string, kind: Kind | 'all', lang: Lang): typeof list` — words of
    the query all found in the English or German name, case and accents folded.
  - `AddItemModal` deps `{ t, lang, rules, render, add: (entry: InventoryEntry) => Promise<void> }`;
    `CoinsModal` deps `{ t, coins: Partial<Record<Coin, number>>, change: (delta: Partial<Record<Coin, number>>) => Promise<boolean> }`.

**Layout:** call 12. Results show name, category or rarity, "Einstimmung" mark, cost and weight;
at most 100 shown, then "n more — narrow the search". The detail pane: the type line as the SRD
prints it, the text, a **Made of** select for a magic item with `base` (options: the armour or
weapons the ids and categories allow, the first id the default; an `any` weapon lists all weapons),
quantity, **Add** (a pack unpacks into `addEntry` per content). **Own item** tab: name (required),
text, quantity, bonuses (target, value). After Add a line "Added: Longsword +1" and the dialog stays
open. Coins: five number fields with **Gain** and **Spend**; Spend refused with "Not enough GP"
when the note holds less (call 9).

- [ ] **Step 1: Tests:**
  - `searchCatalogue(…, 'ring prot', 'all', 'en')` finds `ring-of-protection`; `'schutz'` in German
    finds it too; kind `magic` excludes the longsword;
  - the dialog: search "longsword +1"… picks `weapon-plus-1`, Made of shows every weapon with
    `longsword` selectable, Add calls `add` with `{ item: 'weapon-plus-1', of: 'longsword' }`;
  - adding the Explorer's Pack calls `add` once per content with its quantity;
  - an own item without a name keeps Add disabled; with name and a bonus `ac 1` it passes
    `{ name, quantity: 1, bonuses: [{ to: 'ac', value: 1, why: name }] }`;
  - a double click on Add calls `add` once per click that finished (guarded while pending);
  - Coins: Spend 20 GP on 10 shows "Not enough" and does not call `change`; Gain 5 SP calls it with
    `{ sp: 5 }`.
- [ ] **Step 2:** Run, FAIL; implement; green; `pnpm check`.
- [ ] **Step 3:** Screenshots as in Task 5 for both dialogs.
- [ ] **Step 4:** Commit `feat(dnd5e): add items and coins from the sheet`.

### Task 7: Starting equipment in the New character dialog

**Files:**

- Modify: `packages/rules/src/model.ts` (`ClassDef.equipment?` and `BackgroundDef.equipment?:
StartingOption[]`), `packages/rules/data/srd-5.2.1/classes.json`, `backgrounds.json`,
  `plugins/dnd5e-bylokianer/src/character/draft.ts` (`CharacterDraft.equipment` replaces `armor`,
  `shield`, `weapons`; `draftCharacter` and `characterNoteText` write `inventory` and `coins`),
  `src/obsidian/character-builder.ts` (`drawEquipment`: A/B per class and background, selects for
  "of your choice"; the starting text stays shown beside it)
- Test: `packages/rules/test/srd52.test.ts`, `plugins/dnd5e-bylokianer/test/character-draft.test.ts`,
  `test/ui/views.test.ts` (character builder)

**Interfaces:**

- Produces:
  - `interface StartingOption { items: { item?: string; choose?: ToolDef['category']; quantity: number }[]; gp: number }`
  - `CharacterDraft.equipment: { class: number | null; background: number | null; picks: Record<string, string> }`
    (option index; `picks` by `<class|background>/<item position>` for "of your choice").

- [ ] **Step 1: Tests:**
  - data: every class and SRD background has `equipment` with the options as printed in its
    "Starting Equipment" text (`classes.json` `<class>-core`, `<background>-equipment`): the
    barbarian A is greataxe ×1, handaxe ×4, explorer's pack ×1, 15 gp, B is 75 gp; the bard A has a
    `choose: 'musical-instrument'`; every number and item name of the English text appears in the
    record (a test reads the text and checks each `<n> <Name>` and `<n> GP`);
  - draft: barbarian A + acolyte A → greataxe and handaxes equipped, the pack's contents unpacked,
    `coins: { gp: 15 + acolyte's gp }`; B + B → only gold; a bard A without the instrument picked →
    `draftProblems` reports it;
  - the dialog shows "Option A / Option B" per class and background and no armour picker any more;
    Create writes `coins:`.
- [ ] **Step 2:** Run, FAIL; enter the data (from the texts in the repository, no new extraction);
      implement; green; `pnpm check`.
- [ ] **Step 3:** Commit `feat(dnd5e): starting equipment and coins for new characters`.

### Task 8: Example vault, docs and the check

- [ ] Example vault (`examples/vault/Silverstadt/Party/`): Corin gets `ring-of-protection`
      (equipped, attuned) and `weapon-plus-1` of `longsword` in place of his longsword, `coins: { gp: 37, sp: 8 }`
      and a rope from the Explorer's Pack; Wren `potion-of-healing` ×2, an own item "Teacher's lute"
      with text, `coins: { gp: 19 }`; Sable `rod-of-the-pact-keeper-plus-1` (equipped, attuned: her
      warlock DC and spell attack +1); Orrin
      (hand-written) `inventory` with an own item and `coins`. Their computed keys updated (AC, saves),
      no `missing`, no `unknown`; the "up to date" and counting tests in `character-note.test.ts` stay
      green. `Home.md` rows: "Inventory" (Corin: quantity, Equip, Attune, weight), "Magic items and
      attunement" (Corin's ring and +1 longsword in AC, saves and the attack; a fourth attunement
      refused), "Coins and bonuses" (Wren's coins, Gain and Spend; a manual bonus on Orrin's tab),
      "Starting equipment" (New character, barbarian option A).
- [ ] Docs: plugin `README.md` (the Inventory tab, the keys `inventory`, `coins`, `bonuses` with
      their shapes and the bonus targets, attunement), `CHANGELOG.md`, `DECISIONS.md` ("Character
      builder C5": the ruled calls above, with what was left out — mounts, vehicles, services and
      trade goods; buying; change making; encumbrance penalties; magic ammunition on attacks;
      charges of wands and staffs as dots; tomes as automatic increases; SRD 5.1 item texts (C7);
      lazy loading), `ROADMAP.md` (C5 built), `HANDOFF.md` (rewritten), the CLAUDE.md plugin table,
      vault Daily and Changelog. The SRD attribution line on the sheet covers the item texts.
- [ ] `pnpm format`, `pnpm check`, `pnpm --filter dnd5e-bylokianer install-example`; commit
      `docs(dnd5e): character builder C5`; push only when the maintainer asks.
- [ ] Final whole-branch review on the most capable model; one fix pass.

---

## Self-review (planner)

- **Spec coverage:** §3.8 SRD equipment (Task 1), SRD magic items with attunement (Task 2), armour
  and weapons feeding AC and attacks with magic `+N` (Task 3), own items with free text and optional
  bonuses (Tasks 3, 4, 6), coins (Tasks 4–6); §6 `inventory`, `coins`, `bonuses` (Task 4); §4 "no
  silent wrong numbers" (`partial`, `item …: of`, `bonus …`, Task 3); DECISIONS C2's deferred packages
  and coins (Task 7); example vault and Home rows (Task 8). Charges, buying and encumbrance are left
  out on purpose (Task 8's DECISIONS entry).
- **Type consistency:** `InventoryEntry`, `Bonus`, `Belongings`, `EntryRef`, `itemName`,
  `inventoryEffects`, `catalogue`, `StartingOption` are defined once and used with the same names.
- **Proportion:** two data tasks carry the pipeline; the code tasks give signatures and tests only.

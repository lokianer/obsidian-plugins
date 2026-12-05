---
type: character
player: Mika
rules: '2024'
species: human
background: soldier
abilities: { str: 15, dex: 12, con: 14, int: 13, wis: 10, cha: 8 }
choices:
  human-skillful/skill: [acrobatics]
  human-versatile/feat: alert
  origin-languages/languages: [elvish, dwarvish]
  soldier-ability-scores/abilities: [str, str, con]
  soldier-proficiencies/tool: dice-set
levels:
  - class: fighter
    hp: max
    choices:
      fighter-core/skills: [history, perception]
      fighter-fighting-style/fighting-style: defense
      fighter-weapon-mastery/mastery: [longsword, greatsword, handaxe]
  - class: fighter
    hp: average
    choices: {}
    replace:
      fighter-fighting-style/fighting-style: [defense, great-weapon-fighting]
  - class: wizard
    hp: average
    choices:
      wizard-spellcasting/cantrips: [fire-bolt, mage-hand, light]
      wizard-spellcasting/spellbook:
        [magic-missile, shield, sleep, detect-magic, mage-armor, find-familiar]
      wizard-spellcasting/spells: [magic-missile, shield, sleep, mage-armor]
inventory:
  - { item: chain-mail, equipped: true }
  - { item: weapon-plus-1, of: longsword, equipped: true }
  - { item: ring-of-protection, equipped: true, attuned: true }
  - { item: rope }
coins: { gp: 37, sp: 8 }
spent:
  hit_dice: { d10: 1 }
  second-wind: 1
exhaustion: 1
heroic_inspiration: true
rest_choices:
  wizard-spellcasting/spells:
    level: 3
    values: [magic-missile, shield, detect-magic, mage-armor]
hp_current: 26
class: fighter 2 / wizard 1
subclass: ''
level: 3
ac: 17
hp: 26
initiative: 3
passive_perception: 12
race: human
saves: { str: 6, con: 5 }
skills: { acrobatics: 3, athletics: 5, history: 3, intimidation: 1, perception: 2 }
tags:
  - pc
---

# Corin Vale

A built fighter 2 / wizard 1. The wizard level needs Intelligence 13 (`level 3: multiclass wizard`
is reported otherwise). At level 2 the fighter swapped Defense for Great Weapon Fighting
(`replace:` on that level's entry), and the wizard's spellbook of six is its own choice; the
prepared spells come from the book. Open the sheet with **Open character sheet**.

Corin carried a company's banner for ten years and now reads whatever the Silverstadt archive lets him borrow.

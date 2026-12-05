---
type: character
player: Ana
rules: '2024'
species: halfling
background: criminal
abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 15 }
choices:
  criminal-ability-scores/abilities: [dex, dex, con]
  origin-languages/languages: [elvish, halfling]
levels:
  - class: bard
    hp: max
    choices:
      bard-core/skills: [deception, performance, persuasion]
      bard-core/tools: [lute, flute, drum]
      bard-spellcasting/cantrips: [vicious-mockery, minor-illusion]
      bard-spellcasting/spells: [healing-word, charm-person, thunderwave, sleep]
  - class: bard
    hp: average
    choices:
      bard-expertise/expertise: [persuasion, deception]
      bard-spellcasting/spells: [detect-magic]
  - class: bard
    hp: average
    choices:
      bard-subclass/subclass: bard/college-of-lore
      lore-bonus-proficiencies/skills: [arcana, insight, perception]
      bard-spellcasting/spells: [shatter]
  - class: bard
    hp: average
    choices:
      bard-asi-4/feat: ability-score-improvement
      ability-score-improvement/abilities: [cha, cha]
      bard-spellcasting/cantrips: [mage-hand]
      bard-spellcasting/spells: [invisibility]
  - class: bard
    hp: average
    choices:
      bard-spellcasting/spells: [hypnotic-pattern, dispel-magic]
  - class: bard
    hp: average
    choices:
      bard-spellcasting/spells: [sending]
inventory:
  - { item: leather, equipped: true }
  - { item: dagger, equipped: true }
  - { item: potion-of-healing, quantity: 2 }
  - name: Teacher's lute
    text: A battered lute with a cracked belly, the first thing Wren ever stole and the last she would sell.
coins: { gp: 19 }
hp_temp: 4
spent:
  slots: { 1: 1 }
  bardic-inspiration: 1
hp_current: 31
class: bard
subclass: college of lore
level: 6
ac: 14
hp: 39
initiative: 6
passive_perception: 14
race: halfling
saves: { dex: 6, cha: 6 }
skills:
  { arcana: 3, deception: 9, insight: 4, perception: 4, performance: 6, persuasion: 9, sleight_of_hand: 6, stealth: 6 }
tags:
  - pc
---

# Wren Ashdown

A built character: everything above `hp_current` is what the character builder chose, everything
below it is computed from those choices and rewritten whenever they change. Open the sheet with
**Open character sheet**.

Wren grew up running messages through the Gutter Court's alleys and sings for whoever pays.

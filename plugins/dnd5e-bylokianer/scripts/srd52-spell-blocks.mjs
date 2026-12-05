// The tables and stat blocks of the SRD 5.2.1 spells, set as Markdown. `pdftotext -raw` scatters
// their cells over many lines, so spells-from-srd52.mjs replaces the paragraphs from `from` up to
// (not including) `until` (to the spell's end when null) with `markdown`. The cells are copied from
// the dump and checked against the PDF (pages 108–175); a stat block after the higher-level
// paragraph moves into the description, before it.

const STAT_HEAD = '| | Score | Mod | Save |\n|---|---|---|---|';

/** A stat block's ability rows: `[score, mod, save]` per ability, Str to Cha. */
function abilities(rows) {
	const names = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'];
	return `${STAT_HEAD}\n${rows.map((r, i) => `| ${names[i]} | ${r.join(' | ')} |`).join('\n')}`;
}

const lines = (...paragraphs) => paragraphs.join('\n\n');

/**
 * Lines after a page or column break that continue the paragraph before it although that one ends
 * a sentence (the PDF shows no paragraph indent there). Every other such line starts a paragraph.
 */
export const CONTINUED = ['Similarly, wishing for a Legendary magic item'];

export const BLOCKS = {
	'animate-objects': {
		from: 'Animated Object',
		until: null,
		markdown: lines(
			'**Animated Object**',
			'*Huge or Smaller Construct, Unaligned*',
			'**AC** 15',
			'**HP** 10 (Medium or smaller), 20 (Large), 40 (Huge)',
			'**Speed** 30 ft.',
			abilities([
				['16', '+3', '+3'],
				['10', '+0', '+0'],
				['10', '+0', '+0'],
				['3', '-4', '-4'],
				['3', '-4', '-4'],
				['1', '-5', '-5'],
			]),
			'**Immunities** Poison, Psychic; Charmed, Exhaustion, Frightened, Paralyzed, Poisoned',
			'**Senses** Blindsight 30 ft.; Passive Perception 6',
			'**Languages** Understands the languages you know',
			'**CR** None (XP 0; PB equals your Proficiency Bonus)',
			'**Actions**',
			'***Slam.*** *Melee Attack Roll:* Bonus equals your spell attack modifier, reach 5 ft. *Hit:* Force damage equal to 1d4 + 3 (Medium or smaller), 2d6 + 3 + your spellcasting ability modifier (Large), or 2d12 + 3 + your spellcasting ability modifier (Huge).',
		),
	},
	augury: {
		from: 'Omens',
		until: "The spell doesn't account",
		markdown: lines(
			'**Omens**',
			[
				'| Omen | For Results That Will Be … |',
				'|---|---|',
				'| Weal | Good |',
				'| Woe | Bad |',
				'| Weal and woe | Good and bad |',
				'| Indifference | Neither good nor bad |',
			].join('\n'),
		),
	},
	confusion: {
		from: '1d10 Behavior for the Turn',
		until: 'At the end of each of its turns',
		markdown: [
			'| 1d10 | Behavior for the Turn |',
			'|---|---|',
			"| 1 | The target doesn't take an action, and it uses all its movement to move. Roll 1d4 for the direction: 1, north; 2, east; 3, south; or 4, west. |",
			"| 2-6 | The target doesn't move or take actions. |",
			"| 7-8 | The target doesn't move, and it takes the Attack action to make one melee attack against a random creature within reach. If none are within reach, the target takes no action. |",
			'| 9-10 | The target chooses its behavior. |',
		].join('\n'),
	},
	'control-weather': {
		from: 'Precipitation',
		until: null,
		markdown: lines(
			'**Precipitation**',
			[
				'| Stage | Condition |',
				'|---|---|',
				'| 1 | Clear |',
				'| 2 | Light clouds |',
				'| 3 | Overcast or ground fog |',
				'| 4 | Rain, hail, or snow |',
				'| 5 | Torrential rain, driving hail, or blizzard |',
			].join('\n'),
			'**Temperature**',
			[
				'| Stage | Condition |',
				'|---|---|',
				'| 1 | Heat wave |',
				'| 2 | Hot |',
				'| 3 | Warm |',
				'| 4 | Cool |',
				'| 5 | Cold |',
				'| 6 | Freezing |',
			].join('\n'),
			'**Wind**',
			[
				'| Stage | Condition |',
				'|---|---|',
				'| 1 | Calm |',
				'| 2 | Moderate wind |',
				'| 3 | Strong wind |',
				'| 4 | Gale |',
				'| 5 | Storm |',
			].join('\n'),
		),
	},
	creation: {
		from: 'Materials',
		until: 'Using a Higher-Level Spell Slot.',
		markdown: lines(
			'**Materials**',
			[
				'| Material | Duration |',
				'|---|---|',
				'| Vegetable matter | 24 hours |',
				'| Stone or crystal | 12 hours |',
				'| Precious metals | 1 hour |',
				'| Gems | 10 minutes |',
				'| Adamantine or mithral | 1 minute |',
			].join('\n'),
		),
	},
	'divine-word': {
		from: 'Divine Word Effects',
		until: null,
		markdown: lines(
			'**Divine Word Effects**',
			[
				'| Hit Points | Effect |',
				'|---|---|',
				'| 0-20 | The target dies. |',
				'| 21-30 | The target has the Blinded, Deafened, and Stunned conditions for 1 hour. |',
				'| 31-40 | The target has the Blinded and Deafened conditions for 10 minutes. |',
				'| 41-50 | The target has the Deafened condition for 1 minute. |',
			].join('\n'),
		),
	},
	'find-steed': {
		from: 'Otherworldly Steed',
		until: null,
		markdown: lines(
			'**Otherworldly Steed**',
			'*Large Celestial, Fey, or Fiend (Your Choice), Neutral*',
			'**AC** 10 + 1 per spell level',
			"**HP** 5 + 10 per spell level (the steed has a number of Hit Dice [d10s] equal to the spell's level)",
			'**Speed** 60 ft., Fly 60 ft. (requires level 4+ spell)',
			abilities([
				['18', '+4', '+4'],
				['12', '+1', '+1'],
				['14', '+2', '+2'],
				['6', '-2', '-2'],
				['12', '+1', '+1'],
				['8', '-1', '-1'],
			]),
			'**Senses** Passive Perception 11',
			'**Languages** Telepathy 1 mile (works only with you)',
			'**CR** None (XP 0; PB equals your Proficiency Bonus)',
			'**Traits**',
			"***Life Bond.*** When you regain Hit Points from a level 1+ spell, the steed regains the same number of Hit Points if you're within 5 feet of it.",
			'**Actions**',
			"***Otherworldly Slam.*** *Melee Attack Roll:* Bonus equals your spell attack modifier, reach 5 ft. *Hit:* 1d8 plus the spell's level of Radiant (Celestial), Psychic (Fey), or Necrotic (Fiend) damage.",
			'**Bonus Actions**',
			'***Fell Glare (Fiend Only; Recharges after a Long Rest).*** *Wisdom Saving Throw:* DC equals your spell save DC, one creature within 60 feet the steed can see. *Failure:* The target has the Frightened condition until the end of your next turn.',
			'***Fey Step (Fey Only; Recharges after a Long Rest).*** The steed teleports, along with its rider, to an unoccupied space of your choice up to 60 feet away from itself.',
			"***Healing Touch (Celestial Only; Recharges after a Long Rest).*** One creature within 5 feet of the steed regains a number of Hit Points equal to 2d8 plus the spell's level.",
		),
	},
	'giant-insect': {
		from: 'Giant Insect',
		until: null,
		markdown: lines(
			'**Giant Insect**',
			'*Large Beast, Unaligned*',
			"**AC** 11 + the spell's level",
			'**HP** 30 + 10 for each spell level above 4',
			'**Speed** 40 ft., Climb 40 ft., Fly 40 ft. (Wasp only)',
			abilities([
				['17', '+3', '+3'],
				['13', '+1', '+1'],
				['15', '+2', '+2'],
				['4', '-3', '-3'],
				['14', '+2', '+2'],
				['3', '-4', '-4'],
			]),
			'**Senses** Darkvision 60 ft.; Passive Perception 12',
			'**Languages** Understands the languages you know',
			'**CR** None (XP 0; PB equals your Proficiency Bonus)',
			'**Traits**',
			'***Spider Climb.*** The insect can climb difficult surfaces, including along ceilings, without needing to make an ability check.',
			'**Actions**',
			"***Multiattack.*** The insect makes a number of attacks equal to half this spell's level (round down).",
			"***Poison Jab.*** *Melee Attack Roll:* Bonus equals your spell attack modifier, reach 10 ft. *Hit:* 1d6 + 3 plus the spell's level Piercing damage plus 1d4 Poison damage.",
			"***Web Bolt (Spider Only).*** *Ranged Attack Roll:* Bonus equals your spell attack modifier, range 60 ft. *Hit:* 1d10 + 3 plus the spell's level Bludgeoning damage, and the target's Speed is reduced to 0 until the start of the insect's next turn.",
			'**Bonus Actions**',
			"***Venomous Spew (Centipede Only).*** *Constitution Saving Throw:* Your spell save DC, one creature the insect can see within 10 feet. *Failure:* The target has the Poisoned condition until the start of the insect's next turn.",
		),
	},
	'prismatic-spray': {
		from: 'Prismatic Rays',
		until: null,
		markdown: lines(
			'**Prismatic Rays**',
			[
				'| 1d8 | Ray |',
				'|---|---|',
				'| 1 | **Red.** *Failed Save:* 12d6 Fire damage. *Successful Save:* Half as much damage. |',
				'| 2 | **Orange.** *Failed Save:* 12d6 Acid damage. *Successful Save:* Half as much damage. |',
				'| 3 | **Yellow.** *Failed Save:* 12d6 Lightning damage. *Successful Save:* Half as much damage. |',
				'| 4 | **Green.** *Failed Save:* 12d6 Poison damage. *Successful Save:* Half as much damage. |',
				'| 5 | **Blue.** *Failed Save:* 12d6 Cold damage. *Successful Save:* Half as much damage. |',
				"| 6 | **Indigo.** *Failed Save:* The target has the Restrained condition and makes a Constitution saving throw at the end of each of its turns. If it successfully saves three times, the condition ends. If it fails three times, it has the Petrified condition until it is freed by an effect like the Greater Restoration spell. The successes and failures needn't be consecutive; keep track of both until the target collects three of a kind. |",
				"| 7 | **Violet.** *Failed Save:* The target has the Blinded condition and makes a Wisdom saving throw at the start of your next turn. On a successful save, the condition ends. On a failed save, the condition ends, and the creature teleports to another plane of existence (GM's choice). |",
				'| 8 | **Special.** The target is struck by two rays. Roll twice, rerolling any 8. |',
			].join('\n'),
		),
	},
	'prismatic-wall': {
		from: 'Prismatic Layers',
		until: null,
		markdown: lines(
			'**Prismatic Layers**',
			[
				'| Order | Effects |',
				'|---|---|',
				"| 1 | **Red.** *Failed Save:* 12d6 Fire damage. *Successful Save:* Half as much damage. *Additional Effects:* Nonmagical ranged attacks can't pass through this layer, which is destroyed if it takes at least 25 Cold damage. |",
				"| 2 | **Orange.** *Failed Save:* 12d6 Acid damage. *Successful Save:* Half as much damage. *Additional Effects:* Magical ranged attacks can't pass through this layer, which is destroyed by a strong wind (such as the one created by Gust of Wind). |",
				'| 3 | **Yellow.** *Failed Save:* 12d6 Lightning damage. *Successful Save:* Half as much damage. *Additional Effects:* The layer is destroyed if it takes at least 60 Force damage. |',
				'| 4 | **Green.** *Failed Save:* 12d6 Poison damage. *Successful Save:* Half as much damage. *Additional Effects:* A Passwall spell, or another spell of equal or greater level that can open a portal on a solid surface, destroys this layer. |',
				'| 5 | **Blue.** *Failed Save:* 12d6 Cold damage. *Successful Save:* Half as much damage. *Additional Effects:* The layer is destroyed if it takes at least 25 Fire damage. |',
				"| 6 | **Indigo.** *Failed Save:* The target has the Restrained condition and makes a Constitution saving throw at the end of each of its turns. If it successfully saves three times, the condition ends. If it fails three times, it has the Petrified condition until it is freed by an effect like the Greater Restoration spell. The successes and failures needn't be consecutive; keep track of both until the target collects three of a kind. *Additional Effects:* Spells can't be cast through this layer, which is destroyed by Bright Light shed by the Daylight spell. |",
				"| 7 | **Violet.** *Failed Save:* The target has the Blinded condition and makes a Wisdom saving throw at the start of your next turn. On a successful save, the condition ends. On a failed save, the condition ends, and the creature teleports to another plane of existence (GM's choice). *Additional Effects:* This layer is destroyed by Dispel Magic. |",
			].join('\n'),
		),
	},
	reincarnate: {
		from: '1d10 Species 1 Roll again.',
		until: 'The reincarnated creature',
		markdown: [
			'| 1d10 | Species |',
			'|---|---|',
			'| 1 | Roll again. |',
			'| 2 | Dragonborn |',
			'| 3 | Dwarf |',
			'| 4 | Elf |',
			'| 5 | Gnome |',
			'| 6 | Goliath |',
			'| 7 | Halfling |',
			'| 8 | Human |',
			'| 9 | Orc |',
			'| 10 | Tiefling |',
		].join('\n'),
	},
	scrying: {
		from: 'Your Knowledge of the Target Is',
		until: 'On a successful save',
		markdown: lines(
			[
				'| Your Knowledge of the Target Is … | Save Modifier |',
				'|---|---|',
				'| Secondhand (heard of the target) | +5 |',
				'| Firsthand (met the target) | +0 |',
				'| Extensive (know the target well) | -5 |',
			].join('\n'),
			[
				"| You Have the Target's … | Save Modifier |",
				'|---|---|',
				'| Picture or other likeness | -2 |',
				'| Garment or other possession | -4 |',
				'| Body part, lock of hair, or bit of nail | -10 |',
			].join('\n'),
		),
	},
	'summon-dragon': {
		from: 'Draconic Spirit',
		until: null,
		markdown: lines(
			'**Draconic Spirit**',
			'*Large Dragon, Neutral*',
			"**AC** 14 + the spell's level",
			'**HP** 50 + 10 for each spell level above 5',
			'**Speed** 30 ft., Fly 60 ft., Swim 30 ft.',
			abilities([
				['19', '+4', '+4'],
				['14', '+2', '+2'],
				['17', '+3', '+3'],
				['10', '+0', '+0'],
				['14', '+2', '+2'],
				['14', '+2', '+2'],
			]),
			'**Resistances** Acid, Cold, Fire, Lightning, Poison',
			'**Immunities** Charmed, Frightened, Poisoned',
			'**Senses** Blindsight 30 ft., Darkvision 60 ft.; Passive Perception 12',
			'**Languages** Draconic, understands the languages you know',
			'**CR** None (XP 0; PB equals your Proficiency Bonus)',
			'**Traits**',
			'***Shared Resistances.*** When you summon the spirit, choose one of its Resistances. You have Resistance to the chosen damage type until the spell ends.',
			'**Actions**',
			"***Multiattack.*** The spirit makes a number of Rend attacks equal to half the spell's level (round down), and it uses Breath Weapon.",
			"***Rend.*** *Melee Attack Roll:* Bonus equals your spell attack modifier, reach 10 feet. *Hit:* 1d6 + 4 + the spell's level Piercing damage.",
			'***Breath Weapon.*** *Dexterity Saving Throw:* DC equals your spell save DC, each creature in a 30-foot Cone. *Failure:* 2d6 damage of a type this spirit has Resistance to (your choice when you cast the spell). *Success:* Half damage.',
		),
	},
	teleport: {
		from: 'Teleportation Outcome',
		until: 'Familiarity. Here are',
		markdown: lines(
			'**Teleportation Outcome**',
			[
				'| Familiarity | Mishap | Similar Area | Off Target | On Target |',
				'|---|---|---|---|---|',
				'| Permanent circle | — | — | — | 01-00 |',
				'| Linked object | — | — | — | 01-00 |',
				'| Very familiar | 01-05 | 06-13 | 14-24 | 25-00 |',
				'| Seen casually | 01-33 | 34-43 | 44-53 | 54-00 |',
				'| Viewed once or described | 01-43 | 44-53 | 54-73 | 74-00 |',
				'| False destination | 01-50 | 51-00 | — | — |',
			].join('\n'),
		),
	},
};

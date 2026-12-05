// Builds the public monster catalogue.
//   node scripts/catalogue/build-monsters.mjs --from <workDir> <book…>   cleaned batches → data JSON
//   node scripts/catalogue/build-monsters.mjs                             data JSON → src/catalogue/monsters.ts
// The data JSON (`scripts/catalogue/data/monsters-<book>.json`) holds facts, names and our own
// summaries — never the books' stat blocks, which stay in the private work files and library notes.
// The plugin gets a minimal stat block made from the facts (no traits or actions). A monster
// reprinted in a newer book of the same rule set keeps only the newest entry; a 2014 book never
// repeats an SRD monster.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { keepNewest, ORDER, RULES } from './books.mjs';

const here = new URL('.', import.meta.url);
const dataDir = new URL('data/', here);
const FACTS = [
	'name',
	'nameDe',
	'cr',
	'type',
	'subtype',
	'size',
	'alignment',
	'ac',
	'acClass',
	'hp',
	'hitDice',
	'speed',
	'stats',
	'legendary',
	'spellcaster',
	'summary',
	'initiative',
];
const MOVES = ['fly', 'swim', 'burrow', 'climb'];
/** Entries per typed part of the generated list. */
const PART = 500;

export const slug = (name) =>
	name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[’']/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

const fold = (name) => name.replace(/\\'/g, "'").toLowerCase().replace(/’/g, "'");

/** The SRD's monsters: English name → German name (src/monsters/de.ts, else the English one). */
function srdNames() {
	const source = readFileSync(new URL('../../src/monsters/srd-monsters.ts', here), 'utf8');
	const de = readFileSync(new URL('../../src/monsters/de.ts', here), 'utf8');
	const deNames = new Map(
		[...de.matchAll(/^ {2}'?([a-z0-9-]+)'?: (['"])(.+)\2,$/gm)].map((m) => [m[1], m[3]]),
	);
	return new Map(
		[...source.matchAll(/^ {4}index: '([^']+)',\r?\n {4}name: (['"])(.+)\2,$/gm)].map((m) => [
			fold(m[3]),
			deNames.get(m[1]) ?? m[3],
		]),
	);
}

const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];

/** The challenge rating of a block that prints none: summoned spirits, companions, artifacts. */
export const NO_CR = '—';
/** The cleaners mark such a block with this note (its `cr` is a placeholder). */
const summoned = (e) => /^No CR printed/i.test(e.note ?? '');

/** Every fact the minimal stat block needs is there (a summoned block may scale its hit points). */
const complete = (e) =>
	SIZES.includes(e.size) &&
	e.ac > 0 &&
	(e.hp > 0 || (summoned(e) && e.hp === 0)) &&
	Array.isArray(e.stats) &&
	e.stats.length === 6 &&
	e.stats.every((n) => n > 0) &&
	(summoned(e) || String(e.cr ?? '') !== '');

function fromWork(workDir, books) {
	const norm = join(workDir, 'norm');
	const srd = srdNames();
	const srd52 = new Map(
		JSON.parse(readFileSync(new URL('srd52-monster-names.json', dataDir), 'utf8')).map(
			({ en, de }) => [fold(en), de],
		),
	);
	/** An SRD monster keeps the German name of the SRD of its book's rule set (5.2.1 for 2024). */
	const nameDe = (e, book) =>
		(RULES[book] === '2024' ? srd52.get(fold(e.name)) : undefined) ??
		srd.get(fold(e.name)) ??
		e.nameDe;
	for (const book of books) {
		const entries = readdirSync(norm)
			.filter((f) => f.startsWith(`${book}-m-`) && /-m-\d+\.json$/.test(f))
			.flatMap((f) => JSON.parse(readFileSync(join(norm, f), 'utf8')))
			.filter(
				(e) => e.srd == null && e.note !== 'not a monster' && typeof e.name === 'string',
			)
			.filter((e) => RULES[book] !== '2014' || !srd.has(fold(e.name)));
		// A block the scan did not give complete facts for waits for a look at the book.
		const incomplete = entries.filter((e) => !complete(e));
		for (const e of incomplete) console.log(`  left out, facts incomplete: ${e.id} ${e.name}`);
		const seen = new Set();
		const monsters = entries
			.filter(complete)
			.map((e) =>
				Object.fromEntries([
					['index', `${book}/${slug(e.name)}`],
					...FACTS.map((k) => [
						k,
						k === 'nameDe' ? nameDe(e, book) : k === 'cr' && summoned(e) ? NO_CR : e[k],
					]),
				]),
			)
			.sort((a, b) => a.index.localeCompare(b.index))
			.filter((m) => !seen.has(m.index) && seen.add(m.index));
		writeFileSync(
			new URL(`monsters-${book}.json`, dataDir),
			`${JSON.stringify(monsters, null, 1)}\n`,
		);
		console.log(
			`${book}: ${monsters.length} monsters (${entries.length - incomplete.length - monsters.length} duplicates dropped)`,
		);
	}
}

const q = (s) => JSON.stringify(String(s));

/** The stat block the facts allow: header, abilities, challenge. */
function minimalYaml(m) {
	const lines = [
		`name: ${q(m.name)}`,
		`size: ${m.size}`,
		`type: ${q(m.type)}`,
		m.subtype ? `subtype: ${q(m.subtype)}` : null,
		m.alignment ? `alignment: ${q(m.alignment)}` : null,
		`ac: ${m.ac}`,
		m.acClass ? `ac_class: ${q(m.acClass)}` : null,
		m.hp > 0 ? `hp: ${m.hp}` : null,
		m.hitDice ? `hit_dice: ${q(m.hitDice)}` : null,
		m.speed ? `speed: ${q(m.speed)}` : null,
		`stats: [${m.stats.join(', ')}]`,
		m.cr === NO_CR ? null : `cr: ${q(m.cr)}`,
	];
	return lines.filter((l) => l !== null).join('\n');
}

function toSource() {
	const books = ORDER.filter((b) => readdirSync(dataDir).includes(`monsters-${b}.json`));
	const byBook = Object.fromEntries(
		books.map((b) => [
			b,
			JSON.parse(readFileSync(new URL(`monsters-${b}.json`, dataDir), 'utf8')),
		]),
	);
	// A reprint keeps the older books' keys, so their library notes still apply.
	const all = keepNewest(byBook, (m) => slug(m.name))
		.map((m) => ({
			index: m.index,
			name: m.name,
			nameDe: m.nameDe,
			cr: String(m.cr),
			type: m.type,
			size: m.size,
			ac: m.ac,
			hp: m.hp,
			moves: MOVES.filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(m.speed ?? '')),
			legendary: m.legendary,
			spellcaster: m.spellcaster,
			rules: m.rules,
			source: m.source,
			summary: m.summary,
			...(Number.isInteger(m.initiative) ? { initiative: m.initiative } : {}),
			...(m.reprints.length > 0 ? { reprints: m.reprints } : {}),
			yaml: minimalYaml(m),
		}))
		.sort((a, b) => a.index.localeCompare(b.index));
	// One literal of more than about a thousand entries is too complex for TypeScript (TS2590), so
	// the list is written in typed parts.
	const parts = [];
	for (let i = 0; i < all.length; i += PART) parts.push(all.slice(i, i + PART));
	const out = `// The monster catalogue: facts, names and summaries in our own words for the monsters of the
// books in \`src/catalogue/books.ts\` that are not in the SRD, each with a stat block made from the
// facts alone (no traits or actions; the full block comes from the GM's library note). Generated
// by scripts/catalogue/build-monsters.mjs from scripts/catalogue/data/. Do not edit by hand.

import type { SrdMonster } from '../monsters/model';

${parts.map((p, i) => `const PART_${i}: readonly SrdMonster[] = ${JSON.stringify(p, null, 2)};\n`).join('\n')}
export const CATALOGUE_MONSTERS: readonly SrdMonster[] = [${parts.map((_, i) => `...PART_${i}`).join(', ')}];
`;
	writeFileSync(new URL('../../src/catalogue/monsters.ts', here), out);
	console.log(`src/catalogue/monsters.ts: ${all.length} monsters from ${books.join(', ')}`);
}

const args = process.argv.slice(2);
if (args[0] === '--from') fromWork(args[1], args.slice(2));
else toSource();

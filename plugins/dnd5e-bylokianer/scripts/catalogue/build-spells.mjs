// Builds the public spell catalogue.
//   node scripts/catalogue/build-spells.mjs --from <workDir> <book…>   cleaned batches → data JSON
//   node scripts/catalogue/build-spells.mjs                             data JSON → src/catalogue/spells.json
// The data JSON (`scripts/catalogue/data/spells-<book>.json`) holds facts, names and our own
// summaries — never the books' text, which stays in the private work files. A spell reprinted in a
// newer book of the same rule set keeps only the newest entry, naming the older books in `reprints`.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { keepNewest, ORDER, RULES } from './books.mjs';

const here = new URL('.', import.meta.url);
const dataDir = new URL('data/', here);
const FACTS = [
	'name',
	'nameDe',
	'level',
	'school',
	'casting',
	'range',
	'components',
	'material',
	'duration',
	'concentration',
	'ritual',
	'classes',
	'damage',
	'save',
	'attack',
	'summary',
];

export const slug = (name) =>
	name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[’']/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

function fromWork(workDir, books) {
	const norm = join(workDir, 'norm');
	// The SRD's spell names, from the plugin's SRD data.
	const srdSpells = JSON.parse(
		readFileSync(new URL('../../src/spells/srd-spells.json', here), 'utf8'),
	);
	const fold = (name) => name.replace(/\\'/g, "'").toLowerCase().replace(/’/g, "'");
	// SRD English name → its index, and index → the plugin's German name (src/spells/de.ts).
	const srdIndex = new Map(srdSpells.map((s) => [fold(s.name), s.index]));
	const srd = new Set(srdIndex.keys());
	const deSource = readFileSync(new URL('../../src/spells/de.ts', here), 'utf8');
	const deNames = new Map(
		[...deSource.matchAll(/^ {2}'?([a-z0-9-]+)'?: (['"])(.+)\2,$/gm)].map((m) => [m[1], m[3]]),
	);
	/** A newer version of an SRD spell keeps the SRD's German name. */
	const nameDe = (e) => deNames.get(srdIndex.get(fold(e.name)) ?? '') ?? e.nameDe;
	for (const book of books) {
		const files = readdirSync(norm).filter(
			// `<book>-<n>.json`; monster batches are `<book>-m-<n>.json`.
			(f) => f.startsWith(`${book}-`) && /^[a-z0-9]+-\d+\.json$/.test(f),
		);
		const entries = files
			.flatMap((f) => JSON.parse(readFileSync(join(norm, f), 'utf8')))
			.filter((e) => e.srd == null && e.note !== 'not a spell')
			// The cleaners missed a few SRD names; a 2014 book never repeats an SRD spell.
			.filter((e) => RULES[book] !== '2014' || !srd.has(fold(e.name)));
		const spells = entries
			.map((e) =>
				Object.fromEntries([
					['index', `${book}/${slug(e.name)}`],
					...FACTS.map((k) => [k, k === 'nameDe' ? nameDe(e) : e[k]]),
				]),
			)
			.sort((a, b) => a.index.localeCompare(b.index));
		const seen = new Set();
		const unique = spells.filter((s) => !seen.has(s.index) && seen.add(s.index));
		writeFileSync(
			new URL(`spells-${book}.json`, dataDir),
			`${JSON.stringify(unique, null, 1)}\n`,
		);
		console.log(
			`${book}: ${unique.length} spells (${spells.length - unique.length} duplicates dropped)`,
		);
	}
}

function toSource() {
	const books = ORDER.filter((b) => readdirSync(dataDir).includes(`spells-${b}.json`));
	const byBook = Object.fromEntries(
		books.map((b) => [
			b,
			JSON.parse(readFileSync(new URL(`spells-${b}.json`, dataDir), 'utf8')),
		]),
	);
	const all = keepNewest(byBook, (s) => slug(s.name)).map(({ reprints, ...s }) => ({
		...s,
		...(reprints.length > 0 ? { reprints } : {}),
		text: '',
		higher: '',
	}));
	all.sort((a, b) => a.index.localeCompare(b.index));
	writeFileSync(
		new URL('../../src/catalogue/spells.json', here),
		`${JSON.stringify(all, null, 2)}\n`,
	);
	console.log(`src/catalogue/spells.json: ${all.length} spells from ${books.join(', ')}`);
}

const args = process.argv.slice(2);
if (args[0] === '--from') fromWork(args[1], args.slice(2));
else toSource();

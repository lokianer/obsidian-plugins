// Checks a book's cleaned rules records (C6) before they are committed:
//   node packages/rules/scripts/check-books.mjs <workDir> <book>
// Reads `data/<book>/*.json` and the private English text of the book, `<workDir>/<book>-en.json`
// (or `<book>-raw.json` for a book printed in English). Per record and feature it reports an empty
// or over-400-character summary, a run of eight words shared with the private text (summaries must
// be our own words), a "TODO" left for a number and a missing English name. Prints the problems;
// exits 1 on any. The work dir holds book text and must lie outside the repository.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REPOSITORY = resolve(here, '../../..');
const LONGEST = 400;

const words = (s) =>
	s
		.toLowerCase()
		.replace(/[^\p{L}\d ]+/gu, ' ')
		.split(/\s+/)
		.filter(Boolean);

/** Every run of `n` consecutive words of a text. */
const runs = (s, n = 8) => {
	const w = words(s);
	return w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(' '));
};

/** The first run of eight words `text` shares with `source`, or null. */
export function sharedRun(text, source) {
	const known = new Set(runs(source));
	return runs(text).find((run) => known.has(run)) ?? null;
}

const blank = (s) => typeof s !== 'string' || s.trim() === '';

/** An own-words text (a summary or a feature's text) in both languages. */
function textProblems(at, text, source) {
	const out = [];
	for (const lang of ['en', 'de']) {
		const s = text?.[lang];
		if (blank(s)) out.push(`${at}.${lang} empty`);
		else if (s.length > LONGEST) out.push(`${at}.${lang} ${s.length} chars`);
	}
	const copied = sharedRun(text?.en ?? '', source);
	if (copied !== null) out.push(`${at}.en copies "${copied}"`);
	return out;
}

/** Every feature of a record, options inside choices included. */
function features(value) {
	if (Array.isArray(value)) return value.flatMap(features);
	if (typeof value !== 'object' || value === null) return [];
	const own = 'level' in value && 'text' in value ? [value] : [];
	return [...own, ...Object.values(value).flatMap(features)];
}

/** The paths of every "TODO" a record still holds. */
function todos(value, path) {
	if (value === 'TODO') return [path];
	if (typeof value !== 'object' || value === null) return [];
	return Object.entries(value).flatMap(([key, child]) =>
		todos(
			child,
			Array.isArray(value) ? `${path}[${key}]` : path === '' ? key : `${path}.${key}`,
		),
	);
}

/** The problems of one record, given the private text of the book it comes from. */
export function recordProblems(record, source) {
	const id = record.id ?? '(no id)';
	const out = [];
	if (blank(record.name?.en)) out.push(`${id}: no English name`);
	out.push(...textProblems(`${id} summary`, record.summary, source));
	for (const feature of features(record.features ?? [])) {
		const at = `${id} ${feature.id}`;
		if (blank(feature.name?.en)) out.push(`${at}: no English name`);
		out.push(...textProblems(`${at} text`, feature.text, source));
	}
	for (const path of todos(record, '')) out.push(`${id}: "TODO" at ${path}`);
	return out;
}

/** Whether a path lies inside this repository. */
function insideRepository(dir) {
	const rel = relative(REPOSITORY, resolve(dir));
	return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Every string of a value, joined: the private text, whichever shape its file has. */
const strings = (value) =>
	typeof value === 'string'
		? [value]
		: typeof value === 'object' && value !== null
			? Object.values(value).flatMap(strings)
			: [];

function main(workDir, book) {
	if (!workDir || !book) {
		console.error('usage: check-books.mjs <workDir> <book>');
		return 1;
	}
	if (insideRepository(workDir)) {
		console.error('refusing to read book text inside the repository');
		return 1;
	}
	const translated = join(workDir, `${book}-en.json`);
	const file = existsSync(translated) ? translated : join(workDir, `${book}-raw.json`);
	const source = strings(JSON.parse(readFileSync(file, 'utf8'))).join('\n');
	const dataDir = resolve(here, '../data', book);
	let total = 0;
	let bad = 0;
	for (const name of readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
		for (const record of JSON.parse(readFileSync(join(dataDir, name), 'utf8'))) {
			total++;
			const found = recordProblems(record, source);
			if (found.length > 0) bad++;
			for (const problem of found) console.log(`${name} ${problem}`);
		}
	}
	console.log(`${total} records checked, ${bad} with problems`);
	return bad > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	process.exit(main(...process.argv.slice(2)));
}

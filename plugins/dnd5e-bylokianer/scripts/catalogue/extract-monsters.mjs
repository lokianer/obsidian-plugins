// Cuts a book's text (from `pdftotext -enc UTF-8`, reading order) into raw stat block windows and
// writes them as batches for cleaning. A stat block is found by its armour class line (2014:
// `Armor Class 15`, 2024: `Initiative +2 (12)`, which OCR also reads as `lnitiative +5` or
// `1nitiative +a (la)` at a line start); its window runs from a little before that line (where the
// name and the size line are) to a little before the next one. Each batch entry carries the PDF
// page of its anchor. OCR noise and stray page text stay in; the cleaning sorts them out. Holds no
// book text itself.
//   node extract-monsters.mjs <book> <2014|2024> <dump> <workDir> [batch size]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raw = String.raw;

/** Before the armour class line: the name and the size line. */
const LEAD = 500;
/** The most text a window keeps. */
const MAX = 10000;
/** Past the next block's armour class line: in two columns a block's actions may come after it. */
const TAIL = 3000;

const ANCHORS = {
	// OCR may space the letters: `Armor C lass 1 5`.
	2014: [new RegExp(raw`A\s*r\s*m\s*o\s*r\s+C\s*l\s*a\s*s\s*s\s+\d`, 'g')],
	2024: [
		// Anywhere in a line, as a clean dump has it.
		new RegExp(raw`\bInitiative\s+[+−-]\d+\s*\(\d+\)`, 'g'),
		// At a line start, with OCR's letter mix-ups and garbled numbers; the sign keeps prose out.
		/^ *(?<word>[lI1|]n[il1]t[il1]at[il1]ve) *[+−–-]/gm,
	],
};

/** Where a book's anchors are, ascending, each once. */
function anchors(text, rules) {
	const at = new Set();
	for (const re of ANCHORS[rules]) {
		for (const m of text.matchAll(re)) {
			const lead = m.groups === undefined ? 0 : m[0].indexOf(m.groups.word);
			at.add((m.index ?? 0) + lead);
		}
	}
	return [...at].sort((a, b) => a - b);
}

/** The page (1 + the form feeds before `index`) a position of a `pdftotext` dump is on. Pure. */
export function pageAt(text, index) {
	let page = 1;
	for (let i = text.indexOf('\f'); i !== -1 && i < index; i = text.indexOf('\f', i + 1)) page++;
	return page;
}

/** The raw windows of a book's text, in book order. Pure. */
export function monsterWindows(text, rules) {
	const at = anchors(text, rules);
	return at.map((a, k) => {
		const start = Math.max(0, a - LEAD);
		const next = at[k + 1] === undefined ? text.length : at[k + 1] + TAIL;
		const end = Math.min(next, start + MAX);
		return text.slice(start, Math.max(end, a + 40));
	});
}

const [book, rules, dump, workDir, size = '20'] = process.argv.slice(2);
if (book !== undefined) {
	const repo = fileURLToPath(new URL('../../../..', import.meta.url));
	if (resolve(workDir).toLowerCase().startsWith(repo.toLowerCase())) {
		throw new Error('The work folder must be outside the repository.');
	}
	const text = readFileSync(dump, 'utf8');
	const pages = anchors(text, rules).map((a) => pageAt(text, a));
	const entries = monsterWindows(text, rules).map((window, i) => ({
		id: `${book}-m${i}`,
		page: pages[i],
		text: window,
	}));
	mkdirSync(join(workDir, 'batches'), { recursive: true });
	const n = Number(size);
	for (let i = 0; i * n < entries.length; i++) {
		writeFileSync(
			join(workDir, 'batches', `${book}-m-${i}.json`),
			JSON.stringify(entries.slice(i * n, (i + 1) * n), null, 1),
		);
	}
	console.log(
		`${book}: ${entries.length} stat blocks in ${Math.ceil(entries.length / n)} batches`,
	);
}

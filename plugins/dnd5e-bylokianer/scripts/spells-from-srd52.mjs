// Writes src/spells/srd52-spells.json and src/spells/srd52-de.json from the dumps of the System
// Reference Document 5.2.1 (Wizards of the Coast, CC-BY-4.0, see src/spells/NOTICE.md): the
// English `pdftotext -raw` dump and the official German translation's two column dumps (see
// srd52-spells-de.mjs for their commands). Run when the data changes:
//   node scripts/spells-from-srd52.mjs <srd-raw.txt> <de-left.txt> <de-right.txt>
// then `pnpm format`. The dumps stay outside the repository; only the generated JSON ships. The
// English dump is Latin-1 (`·` bullets, `×`), the German ones UTF-8. Each English spell is paired
// with its German record by their facts, or by srd52-spell-pairs.json where the facts leave
// several; the script exits listing every spell it cannot pair exactly once.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BLOCKS, CONTINUED } from './srd52-spell-blocks.mjs';
import { germanText, pairGerman, parseGerman } from './srd52-spells-de.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..', '..');
const OUT = join(here, '..', 'src', 'spells', 'srd52-spells.json');
const OUT_DE = join(here, '..', 'src', 'spells', 'srd52-de.json');
const PAIRS = join(here, 'srd52-spell-pairs.json');
const COUNT = 339;

const SCHOOLS =
	'Abjuration|Conjuration|Divination|Enchantment|Evocation|Illusion|Necromancy|Transmutation';
const HEADER = new RegExp(`^(?:Level ([1-9]) (${SCHOOLS})|(${SCHOOLS}) Cantrip) \\((.+)\\)$`);
const FOOTER = /^(?:\d+ )?System Reference Document 5\.2\.1$/;
const TYPE =
	'(?:Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder)';
/** A damage type, or a list of them (`Radiant (Celestial), Psychic (Fey), or Necrotic (Fiend)`). */
const NAMED = String.raw`${TYPE}(?: \([^)]*\))?`;
const DAMAGE = new RegExp(
	String.raw`\b${NAMED}(?:(?:,| or| and|, or|, and) ${NAMED})* damage`,
	'g',
);
/**
 * What comes right before damage a spell does not deal: a Resistance, Immunity or Vulnerability it
 * grants, damage that destroys the spell's own wall, damage the caster takes.
 */
const NOT_DEALT =
	/(?:\b(?:Resistance|Immunity|Vulnerability) to |\btakes at least \d+ |\byou [^,.;]*\btake [^,.;]*)$/;
const SAVE = /\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/;
const HIGHER = /^(Using a Higher-Level Spell Slot|Cantrip Upgrade)\. /;
const WORD = String.raw`\(?(?:[A-Z][\w'/-]*|\d[\d-]*)\)?`;
const SMALL = '(?:of|the|and|or|a|an|to|in|on|with|by)';
const OPTION = new RegExp(String.raw`^(${WORD}(?: (?:${WORD}|${SMALL})){0,5})\. `);
const HIGHER_INLINE = / (?=(?:Using a Higher-Level Spell Slot|Cantrip Upgrade)\. )/;

/** The same key as `catalogueSlug` in src/catalogue/library.ts. */
const slug = (name) =>
	name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[’']/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

function usage(message) {
	console.error(message);
	console.error(
		'usage: node scripts/spells-from-srd52.mjs <srd-raw.txt> <de-left.txt> <de-right.txt>',
	);
	process.exit(1);
}

/** A path with its links resolved, as far as it exists. */
function real(path) {
	const full = resolve(path);
	if (existsSync(full)) return realpathSync.native(full);
	const parent = dirname(full);
	return parent === full ? full : join(real(parent), basename(full));
}

/** Whether a path lies in `root` or below it, links followed (a sibling `root-work` does not). */
export function insideRepo(path, root) {
	const rel = relative(real(root), real(path));
	return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Refuses a dump inside the repository: the raw SRD text is a work file, not a source. */
function outside(path) {
	if (insideRepo(path, repo))
		usage(`refusing to read a dump from inside the repository: ${path}`);
	return path;
}

/**
 * The dump's lines without page artefacts: form feeds, page footers and lone page numbers go, a
 * word hyphenated across lines is joined, the dash (`--`) becomes the SRD's em dash. `gap` marks a
 * line that followed a page or column break.
 */
function cleanLines(text) {
	const lines = [];
	let gap = false;
	for (const raw of text.replace(/\f/g, '\n').split(/\r?\n/)) {
		const line = raw.trim();
		if (line === '' || FOOTER.test(line) || /^\d{1,3}$/.test(line)) {
			gap = true;
			continue;
		}
		const prev = lines.at(-1);
		if (prev !== undefined && /[a-z]-$/.test(prev.text)) {
			prev.text = prev.text.slice(0, -1) + line;
		} else {
			lines.push({ text: line, gap });
		}
		gap = false;
	}
	for (const l of lines) l.text = l.text.replace(/ ?-- ?/g, '—');
	return lines;
}

/** Whether a line continues the paragraph before it rather than starting one. */
function continues(prev, line) {
	if (prev.block || line.block) return false;
	if (/^[a-z(]/.test(line.text) || CONTINUED.some((c) => line.text.startsWith(c))) return true;
	return line.gap && !/[.!?:]["')]?$/.test(prev.text);
}

/** A paragraph holding bullets (`·`, Latin-1 B7), even several on one line, as list items. */
const items = (p) =>
	p.includes('· ')
		? p
				.split(/ ?· /)
				.filter(Boolean)
				.map((item, i) => (i === 0 && !p.startsWith('·') ? item : `- ${item}`))
		: [p];

/**
 * Source lines as paragraphs: one per line, a paragraph split by a break joined again; a higher-level
 * paragraph run into the one before it and bullets run together are split apart.
 */
function paragraphs(lines) {
	const out = [];
	for (const line of lines) {
		if (out.length > 0 && continues(out.at(-1), line)) out.at(-1).text += ` ${line.text}`;
		else out.push({ ...line });
	}
	return out.flatMap((p) => (p.block ? [p.text] : p.text.split(HIGHER_INLINE).flatMap(items)));
}

/** `Casting Time: … Range: … Components: … Duration: …` as its four fields. */
function metaFields(line) {
	const m = /^Casting Time: (.+) Range: (.+) Components?: (.+) Duration: (.+)$/.exec(line);
	if (m === null) throw new Error(`not a spell's meta line: ${line}`);
	const [, casting, range, components, duration] = m;
	const ritual = / or Ritual$/.test(casting);
	const material = /\bM \((.+)\)$/.exec(components)?.[1] ?? '';
	const conc = /^Concentration,? up to (.+)$/.exec(duration);
	return {
		casting: casting.replace(/ or Ritual$/, ''),
		range,
		components: components.replace(/ \(.+\)$/, '').split(', '),
		material,
		duration: conc === null ? duration : `Up to ${conc[1]}`,
		concentration: conc !== null,
		ritual,
	};
}

/** Lead-in words of a named option (`Audible Alarm. …`) set in bold italics, as the SRD does. */
function option(paragraph) {
	const m = OPTION.exec(paragraph);
	return m === null ? paragraph : `***${m[1]}.*** ${paragraph.slice(m[0].length)}`;
}

/** Paragraphs as Markdown: list items on consecutive lines, everything else apart. */
function markdown(list) {
	let text = '';
	for (const [i, p] of list.entries()) {
		const tight = (p.startsWith('- ') || p.startsWith('|')) && i > 0 && list[i - 1][0] === p[0];
		text += i === 0 ? option(p) : (tight ? '\n' : '\n\n') + option(p);
	}
	return text;
}

/** Description and `higher`: from the first higher-level paragraph on, without its lead-in. */
function split(body) {
	const at = body.findIndex((p) => HIGHER.test(p));
	if (at < 0) return { text: markdown(body), higher: '' };
	const higher = body.slice(at);
	higher[0] = higher[0].replace(HIGHER, '');
	return { text: markdown(body.slice(0, at)), higher: markdown(higher) };
}

/** The damage types a spell (or a creature it summons) deals, in text order. */
function damageTypes(text) {
	const dealt = [...text.matchAll(DAMAGE)].filter(
		(m) =>
			!NOT_DEALT.test(text.slice(0, m.index)) &&
			!text.startsWith(' to you', m.index + m[0].length),
	);
	const types = dealt.flatMap((m) => m[0].match(new RegExp(TYPE, 'g')));
	return [...new Set(types.map((t) => t.toLowerCase()))];
}

function rollFacts(text) {
	const damage = damageTypes(text);
	const save = SAVE.exec(text)?.[1].slice(0, 3).toLowerCase() ?? null;
	const attack = /\b(melee|ranged) spell attack/.exec(text)?.[1] ?? null;
	return { damage, save, attack };
}

/**
 * The body with a spell's table or stat block (see srd52-spell-blocks.mjs) set in for its scattered
 * cells; a block after the higher-level paragraph moves before it, into the description.
 */
function withBlock(key, body) {
	const block = BLOCKS[key];
	if (block === undefined) return body;
	const from = body.findIndex((l) => l.text.startsWith(block.from));
	const until =
		block.until === null ? body.length : body.findIndex((l) => l.text.startsWith(block.until));
	if (from < 0 || until < from) throw new Error(`${key}: the block's lines are not found`);
	const rest = [...body.slice(0, from), ...body.slice(until)];
	const higher = rest.findIndex((l) => HIGHER.test(l.text));
	const at = higher >= 0 && higher < from ? higher : from;
	return [...rest.slice(0, at), { text: block.markdown, block: true }, ...rest.slice(at)];
}

/** One spell from its name, header, meta line and body lines. */
function spell(name, header, meta, body) {
	const [, level, school, cantripSchool, classes] = HEADER.exec(header);
	const key = slug(name);
	const { text, higher } = split(paragraphs(withBlock(key, body)));
	const all = `${text}\n\n${higher}`;
	return {
		index: `srd52/${key}`,
		name,
		level: level === undefined ? 0 : Number(level),
		school: (school ?? cantripSchool).toLowerCase(),
		...metaFields(meta),
		classes: classes.split(', ').map((c) => c.toLowerCase()),
		...rollFacts(all),
		text,
		higher,
		rules: '2024',
		source: 'srd52',
	};
}

/** The meta line's source lines: from `Casting Time:` through the one naming the duration. */
function metaEnd(lines, from) {
	let end = from;
	while (!lines[end].text.includes('Duration:')) end += 1;
	return end;
}

/** The records between the first spell (Acid Arrow) and the end of the last (Zone of Truth). */
function parseSpells(text) {
	const lines = cleanLines(text);
	const heads = lines.flatMap((l, i) => (HEADER.test(l.text) ? [i] : []));
	const first = heads.findIndex((i) => lines[i - 1].text === 'Acid Arrow');
	const starts = heads.slice(first);
	return starts.map((h, k) => {
		const end = metaEnd(lines, h + 1);
		const meta = lines
			.slice(h + 1, end + 1)
			.map((l) => l.text)
			.join(' ');
		const stop = k + 1 < starts.length ? starts[k + 1] - 1 : chapterEnd(lines, end);
		return spell(lines[h - 1].text, lines[h].text, meta, lines.slice(end + 1, stop));
	});
}

/** The line after Zone of Truth's text: the next chapter's title. */
function chapterEnd(lines, from) {
	const end = lines.findIndex((l, i) => i > from && l.text === 'Rules Glossary');
	if (end < 0) throw new Error('no "Rules Glossary" after the last spell');
	return end;
}

/** The German name and text of each spell, from the German column dumps; exits on a bad pairing. */
function german(spells, left, right) {
	const records = parseGerman(
		readFileSync(outside(left), 'utf8'),
		readFileSync(outside(right), 'utf8'),
	);
	if (records.length !== COUNT) usage(`found ${records.length} German spells, expected ${COUNT}`);
	const pairs = JSON.parse(readFileSync(PAIRS, 'utf8'));
	try {
		return pairGerman(spells, records, pairs);
	} catch (error) {
		return usage(error.message);
	}
}

function main() {
	const [source, left, right] = process.argv.slice(2);
	if (source === undefined || left === undefined || right === undefined) {
		usage('missing arguments');
	}
	const spells = parseSpells(readFileSync(outside(source), 'latin1')).sort((a, b) =>
		a.name.localeCompare(b.name),
	);
	if (spells.length !== COUNT) usage(`found ${spells.length} spells, expected ${COUNT}`);
	const paired = german(spells, left, right);
	const named = spells.map(({ index, name, ...rest }, i) => ({
		index,
		name,
		nameDe: paired[i].record.name,
		...rest,
	}));
	const texts = Object.fromEntries(
		paired.map(({ key, record }) => [`srd52/${key}`, germanText(key, record)]),
	);
	writeFileSync(OUT, `${JSON.stringify(named, null, 2)}\n`);
	writeFileSync(OUT_DE, `${JSON.stringify(texts, null, 2)}\n`);
	console.log(`Wrote ${named.length} spells to ${OUT} and their German texts to ${OUT_DE}`);
}

// Run only as a script, not when a test imports `insideRepo`.
if (process.argv[1] !== undefined && real(process.argv[1]) === real(fileURLToPath(import.meta.url)))
	main();

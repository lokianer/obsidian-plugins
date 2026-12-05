// The official German SRD 5.2.1 spells (Wizards of the Coast, CC-BY-4.0, see src/spells/NOTICE.md),
// read from two `pdftotext -layout` dumps of the spell pages, one per column:
//   pdftotext -enc UTF-8 -layout -f 122 -l 203 -marginr 297 DE_SRD_CC_v5.2.1.pdf de-left.txt
//   pdftotext -enc UTF-8 -layout -f 122 -l 203 -marginl 297 DE_SRD_CC_v5.2.1.pdf de-right.txt
// The layout keeps what `-raw` loses: a paragraph's first-line indent, the blank line between
// paragraphs and the hanging indent of a named option. spells-from-srd52.mjs pairs these records
// with the English ones by their facts and writes the texts.

import { BLOCKS_DE } from './srd52-spell-blocks-de.mjs';

const TITLES = ['Beschreibungen der Zauber', 'Regelglossar'];
const FOOTER = /^(?:\d+\s+)?Systemreferenzdokument 5\.2\.1(?:\s+\d+)?$/;
// A cantrip's header is `Zaubertrick der Hervorrufung`, but `Zaubertrick des Banns`.
const HEADER = /^(?:(\p{L}+)zauber ([1-9])\. Grades|Zaubertrick de[rs] (\p{L}+)) \((.+)\)$/u;
const HEADER_START = /^(?:\p{L}+zauber [1-9]\. Grades|Zaubertrick de[rs] \p{L}+)(?: \(|$)/u;
const FIELDS = ['Zeitaufwand', 'Reichweite', 'Komponenten', 'Wirkungsdauer'];
const FIELD = new RegExp(`^(${FIELDS.join('|')}): `);
const HIGHER_LEAD = '(?:Verwenden von Zauberplätzen höheren Grades|Zaubertrick-Aufwertung):';
const HIGHER = new RegExp(`^${HIGHER_LEAD} `);
const HIGHER_ALONE = new RegExp(`^${HIGHER_LEAD}$`);
/** The line a higher-level paragraph starts on (its lead-in may wrap). */
const HIGHER_LINE = /^(?:Verwenden von Zauberplätzen|Zaubertrick-Aufwertung)/;
/** A named option's lead-in, set in bold: up to five words before a colon. */
const LEAD_IN = /^(\p{Lu}[^\s:.]*(?: [^\s:.]+){0,4}): /u;

/** German school words (header stem or cantrip school) as the English school ids. */
const SCHOOLS = {
	Bann: 'abjuration',
	Banns: 'abjuration',
	Beschwörungs: 'conjuration',
	Beschwörung: 'conjuration',
	Erkenntnis: 'divination',
	Hervorrufungs: 'evocation',
	Hervorrufung: 'evocation',
	Illusions: 'illusion',
	Illusion: 'illusion',
	Nekromantie: 'necromancy',
	Verwandlungs: 'transmutation',
	Verwandlung: 'transmutation',
	Verzauberungs: 'enchantment',
	Verzauberung: 'enchantment',
};

const CLASSES = {
	Barde: 'bard',
	Druide: 'druid',
	Hexenmeister: 'warlock',
	Kleriker: 'cleric',
	Magier: 'wizard',
	Paladin: 'paladin',
	Waldläufer: 'ranger',
	Zauberer: 'sorcerer',
};

/** The lines that are not body text: chapter titles and spell names (set further left). */
const isHeading = (lines, i) =>
	TITLES.includes(lines[i].text) || HEADER_START.test(lines[i + 1]?.text ?? '');

/**
 * One column's lines without footers: `indent` against the column's body text (its leftmost
 * line other than a heading), `blank` when a blank line came before, `top` for its first line.
 */
function column(text) {
	const lines = [];
	let blank = false;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (line === '' || FOOTER.test(line)) {
			blank ||= line === '';
			continue;
		}
		lines.push({
			text: line,
			indent: raw.length - raw.trimStart().length,
			blank,
			top: !lines.length,
		});
		blank = false;
	}
	const body = lines.filter((_, i) => !isHeading(lines, i)).map((l) => l.indent);
	const base = Math.min(...body);
	return lines.map((l) => ({ ...l, indent: l.indent - base }));
}

/** Both dumps' lines in reading order: page by page, the left column, then the right one. */
function readingOrder(left, right) {
	const rightPages = right.split('\f');
	return left.split('\f').flatMap((page, i) => [...column(page), ...column(rightPages[i] ?? '')]);
}

/**
 * Two source lines as one. A soft hyphen (U+00AD) or the PDF's hyphenation mark (U+2011) at the
 * line end joins the word without it, as does a plain hyphen before a lower-case word
 * (`Reihen-`/`folge`), unless that word is a conjunction (`Angriffs- und Schadenswürfe`); a hyphen
 * before a capital stays (`Zauberwirken-Attributsmodifikator`).
 */
function joinLine(prev, next) {
	if (/[\xAD\u{2011}]$/u.test(prev)) return prev.slice(0, -1) + next;
	if (!/\p{L}-$/u.test(prev)) return `${prev} ${next}`;
	if (/^(?:und|oder|noch|bzw\.|sowie)\b/u.test(next)) return `${prev} ${next}`;
	return /^\p{Ll}/u.test(next) ? prev.slice(0, -1) + next : prev + next;
}

/** A line's text with the dump's leftover soft hyphens gone and U+2011 hyphens plain. */
const clean = (text) => text.replace(/\xAD/gu, '').replace(/\u{2011}/gu, '-');

/** A header wrapped over lines as one; `end` is the index of its last line. */
function header(lines, at) {
	let text = lines[at].text;
	let end = at;
	while (!text.includes(')') && end + 1 < lines.length) {
		end += 1;
		text = joinLine(text, lines[end].text);
	}
	return { text, end };
}

/** Whether a field's text so far leaves a parenthesis open. */
const open = (text) => (text.match(/\(/g) ?? []).length > (text.match(/\)/g) ?? []).length;

/**
 * The four meta fields from `Zeitaufwand:` on; a field's further lines (indented further, or
 * inside an open parenthesis after a column break) joined. `end` is the index of the last line.
 */
function meta(lines, from) {
	const fields = {};
	let key = null;
	let indent = 0;
	let end = from;
	for (let i = from; i < lines.length; i += 1) {
		const line = lines[i];
		const field = FIELD.exec(line.text);
		if (field !== null) {
			key = field[1];
			indent = line.indent;
			fields[key] = line.text.slice(field[0].length);
		} else if (key !== null && (line.indent > indent || open(fields[key]))) {
			fields[key] = joinLine(fields[key], line.text);
		} else break;
		end = i;
	}
	if (FIELDS.some((f) => fields[f] === undefined)) {
		throw new Error(`incomplete meta at "${lines[from].text}"`);
	}
	return { fields, end };
}

/** The facts paired on: level, school, classes, component letters, ritual, concentration. */
function facts(headerText, fields) {
	const m = HEADER.exec(headerText);
	if (m === null) throw new Error(`not a spell header: ${headerText}`);
	const [, stem, level, cantripSchool, classList] = m;
	const school = SCHOOLS[stem ?? cantripSchool];
	const classes = classList.split(', ').map((c) => CLASSES[c]);
	if (school === undefined || classes.includes(undefined)) {
		throw new Error(`unknown school or class: ${headerText}`);
	}
	const components = fields.Komponenten.replace(/ \(.+\)$/, '')
		.split(', ')
		.map((c) => (c === 'G' ? 'S' : c));
	return {
		level: level === undefined ? 0 : Number(level),
		school,
		classes: classes.sort(),
		components,
		ritual: / oder Ritual$/.test(fields.Zeitaufwand),
		concentration: /^Konzentration, /.test(fields.Wirkungsdauer),
	};
}

/** The record's meta as its `DeText` fields, as printed but without the ritual tag. */
function metaText(fields) {
	return {
		casting: clean(fields.Zeitaufwand.replace(/ oder Ritual$/, '')),
		range: clean(fields.Reichweite),
		duration: clean(fields.Wirkungsdauer),
		material: clean(/\bM \((.+)\)$/.exec(fields.Komponenten)?.[1] ?? ''),
	};
}

/**
 * The German spell records between "Beschreibungen der Zauber" and "Regelglossar": name, facts,
 * meta and the body's source lines.
 */
export function parseGerman(left, right) {
	const all = readingOrder(left, right);
	const start = all.findIndex((l) => l.text === TITLES[0]);
	const stop = all.findIndex((l) => l.text === TITLES[1]);
	const lines = all.slice(start + 1, stop);
	const heads = lines.flatMap((l, i) => (HEADER_START.test(l.text) ? [i] : []));
	return heads.map((h, k) => {
		const head = header(lines, h);
		const info = meta(lines, head.end + 1);
		const until = k + 1 < heads.length ? heads[k + 1] - 1 : lines.length;
		return {
			name: lines[h - 1].text,
			...facts(head.text, info.fields),
			...metaText(info.fields),
			body: lines.slice(info.end + 1, until),
		};
	});
}

/** A line that ends a sentence (`.!?:`), maybe before a closing quote or parenthesis. */
const SENTENCE_END = /[.!?:]["“)]?$/;

/** A paragraph's first-line indent is two characters; one is the dump's rounding. */
const INDENT = 2;
const indented = (line) => line.indent >= INDENT;

/** Whether a line starts a paragraph, given the paragraph it might continue. */
function starts(p, line) {
	if (
		p === undefined ||
		p.block ||
		line.block ||
		/^•/.test(line.text) ||
		HIGHER_LINE.test(line.text)
	) {
		return true;
	}
	// A blank line ends a paragraph, except inside a list item (its further lines indented) and
	// after a higher-level lead-in that stands on a line of its own.
	const item =
		p.text.startsWith('•') && (p.rest === undefined ? indented(line) : line.indent === p.rest);
	const alone = HIGHER_ALONE.test(p.text);
	if (line.blank) return !item && !alone;
	// A named option starts one without a blank line after a one-line paragraph or, at a
	// column's top, after a finished sentence.
	const option = !alone && LEAD_IN.test(line.text) && SENTENCE_END.test(p.text);
	if (option && (p.rest === undefined || line.top)) return true;
	// An indented line after a paragraph's indented first line starts the next paragraph.
	if (p.rest === undefined && indented(line) && line.indent === p.first) return true;
	if (p.rest !== undefined) return indented(line) !== p.rest >= INDENT;
	// The paragraph's second line: on the same column it continues; at a column's top only when
	// the paragraph's first line ended mid-sentence.
	return line.top && SENTENCE_END.test(p.text);
}

/**
 * Body lines as paragraphs. A paragraph's first line is indented (or flush after a heading or the
 * meta block), its further lines flush; a named option or list item hangs: first line flush,
 * further lines indented. A line off the paragraph's indent for further lines starts the next one.
 */
function paragraphs(lines) {
	const out = [];
	for (const line of lines) {
		const p = out.at(-1);
		if (starts(p, line)) {
			out.push({ text: line.text, first: line.indent, block: line.block });
		} else {
			p.text = joinLine(p.text, line.text);
			p.rest ??= line.indent;
		}
	}
	return out;
}

/** A paragraph as Markdown: a bullet as a list item, a named option's lead-in in bold italics. */
function markdownParagraph(p) {
	if (p.block) return p.text;
	const text = clean(p.text);
	if (text.startsWith('• ')) return `- ${text.slice(2)}`;
	const lead = LEAD_IN.exec(text);
	if (lead === null || HIGHER.test(text)) return text;
	return `***${lead[1]}:*** ${text.slice(lead[0].length)}`;
}

/** Paragraphs as Markdown: list items on consecutive lines, the rest apart. */
function markdown(list) {
	return list
		.map((p, i) => {
			const tight = i > 0 && p.startsWith('- ') && list[i - 1].startsWith('- ');
			return (i === 0 ? '' : tight ? '\n' : '\n\n') + p;
		})
		.join('');
}

/** The body with a spell's table or stat block (srd52-spell-blocks-de.mjs) set in for its lines. */
function withBlock(key, body) {
	const block = BLOCKS_DE[key];
	if (block === undefined) return body;
	const from = body.findIndex((l) => l.text.startsWith(block.from));
	const until =
		block.until === null ? body.length : body.findIndex((l) => l.text.startsWith(block.until));
	if (from < 0 || until < from) throw new Error(`${key}: the German block's lines are not found`);
	const rest = [...body.slice(0, from), ...body.slice(until)];
	const higher = rest.findIndex((l) => HIGHER_LINE.test(l.text));
	const at = higher >= 0 && higher < from ? higher : from;
	return [...rest.slice(0, at), { text: block.markdown, block: true }, ...rest.slice(at)];
}

/** A German record's `DeText`: description, higher-level text and the meta lines as printed. */
export function germanText(key, record) {
	const list = paragraphs(withBlock(key, record.body)).map(markdownParagraph);
	const at = list.findIndex((p) => HIGHER.test(p));
	const text = markdown(at < 0 ? list : list.slice(0, at));
	const higher = at < 0 ? '' : markdown([list[at].replace(HIGHER, ''), ...list.slice(at + 1)]);
	const { casting, range, duration, material } = record;
	return {
		text,
		...(higher === '' ? {} : { higher }),
		...(material === '' ? {} : { material }),
		casting,
		range,
		duration,
	};
}

/** The facts an English spell and its German record share. */
const factKey = (s) =>
	[
		s.level,
		s.school,
		[...s.classes].sort().join(),
		s.components.join(),
		s.ritual,
		s.concentration,
	].join('|');

/**
 * Each English spell's German record: the one with the same facts, or the one the pair list
 * (srd52-spell-pairs.json, by English slug) names where the facts leave several. Throws listing
 * every spell without exactly one German record and every German record paired twice or not at all.
 */
export function pairGerman(english, german, pairs) {
	const byName = new Map(german.map((g) => [g.name, g]));
	const byFacts = Map.groupBy(german, factKey);
	const problems = Object.keys(pairs)
		.filter((key) => !english.some((s) => s.index === `srd52/${key}`))
		.map((key) => `${key}: in the pair list, not an SRD 5.2.1 spell`);
	const used = new Map();
	const paired = english.map((spell) => {
		const key = spell.index.replace(/^srd52\//, '');
		const named = pairs[key];
		const found =
			named === undefined ? (byFacts.get(factKey(spell)) ?? []) : [byName.get(named)];
		const candidates = found.filter((g) => g !== undefined);
		if (candidates.length !== 1) problems.push(`${key}: ${candidates.length} German records`);
		const record = candidates[0];
		if (record !== undefined) used.set(record, [...(used.get(record) ?? []), key]);
		return { key, record };
	});
	for (const g of german) {
		const keys = used.get(g) ?? [];
		if (keys.length !== 1)
			problems.push(`${g.name}: paired with ${keys.length} (${keys.join(', ')})`);
	}
	if (problems.length > 0) throw new Error(`unpaired German spells:\n${problems.join('\n')}`);
	return paired;
}

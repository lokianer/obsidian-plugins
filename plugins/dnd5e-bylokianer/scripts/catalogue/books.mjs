// The books the catalogue builders know: rule set and publication order, shared by
// build-spells.mjs and build-monsters.mjs. Keep in step with `BookKey` in src/catalogue/books.ts.

export const RULES = {
	phb14: '2014',
	dmg14: '2014',
	mm14: '2014',
	eepc: '2014',
	scag: '2014',
	vgm: '2014',
	xge: '2014',
	mtf: '2014',
	ggr: '2014',
	ai: '2014',
	egw: '2014',
	tce: '2014',
	ftd: '2014',
	mpmm: '2014',
	bgg: '2014',
	bmt: '2014',
	phb24: '2024',
	mm25: '2024',
	frhof: '2024',
	fraif: '2024',
};

/** Newest last: a reprint keeps the entry of the book furthest down. */
export const ORDER = [
	'phb14',
	'dmg14',
	'mm14',
	'eepc',
	'scag',
	'vgm',
	'xge',
	'mtf',
	'ggr',
	'ai',
	'egw',
	'tce',
	'ftd',
	'mpmm',
	'bgg',
	'bmt',
	'phb24',
	'mm25',
	'frhof',
	'fraif',
];

/**
 * One entry per rule set and slug: the newest book's, with the older books it was reprinted from in
 * `reprints` (oldest first), so their library notes still apply. `slugOf` names an entry; an entry
 * is `{ ...entry, rules, source, reprints }`.
 */
export function keepNewest(entriesByBook, slugOf) {
	const newest = new Map();
	for (const book of ORDER) {
		for (const e of entriesByBook[book] ?? []) {
			const key = `${RULES[book]}:${slugOf(e)}`;
			const older = newest.get(key);
			const reprints = older === undefined ? [] : [...older.reprints, older.source];
			newest.set(key, { ...e, rules: RULES[book], source: book, reprints });
		}
	}
	return [...newest.values()];
}

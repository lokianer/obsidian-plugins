// The data check the generators and the tests run: every id unique, every reference resolving,
// every level table complete. Returns readable problems; none means the data is sound. Pure.

import type { Rules } from './data';
import { everyList, spellLists } from './lists';
import {
  type ArmorDef,
  type Choice,
  type Feature,
  type Grant,
  type MagicDef,
  sourceOf,
  SRD,
  type StartingOption,
  type Text,
} from './model';

const byLevelProblem = (where: string, value: unknown): string | null =>
  typeof value === 'object' &&
  value !== null &&
  'byLevel' in value &&
  Array.isArray(value.byLevel) &&
  value.byLevel.length !== 20
    ? `${where}: byLevel has ${value.byLevel.length} entries, not 20`
    : null;

/** Weapon proficiencies: a category, a weapon id, or a category with a property. */
function weaponIds(rules: Rules): Set<string> {
  const ids = new Set<string>(['simple', 'martial']);
  for (const w of rules.data.weapons) {
    ids.add(w.id);
    for (const p of w.properties) {
      ids.add(`simple-${p}`);
      ids.add(`martial-${p}`);
    }
  }
  return ids;
}

/** Every grant kind; the type makes sure none is missing. */
const GRANT_KINDS = new Set<string>(
  Object.keys({
    proficiency: 1,
    expertise: 1,
    ability: 1,
    speed: 1,
    'ac-bonus': 1,
    'ability-set': 1,
    'save-bonus': 1,
    'spell-bonus': 1,
    attunement: 1,
    'attack-bonus': 1,
    'damage-bonus': 1,
    'armor-dex-max': 1,
    spells: 1,
    'spell-ability': 1,
    resistance: 1,
    scale: 1,
    sense: 1,
    initiative: 1,
    hp: 1,
    ac: 1,
    resource: 1,
    'half-proficiency': 1,
    spellcasting: 1,
  } satisfies Record<Grant['kind'], 1>),
);

function grantProblems(where: string, grant: Grant, rules: Rules): string[] {
  const found: (string | null)[] = [];
  if (grant.kind === 'proficiency' && grant.what === 'weapon') {
    const known = weaponIds(rules);
    for (const id of grant.ids) {
      if (!known.has(id)) found.push(`${where}: unknown weapon proficiency '${id}'`);
    }
  }
  if (grant.kind === 'resource') {
    found.push(byLevelProblem(where, grant.uses), byLevelProblem(where, grant.die));
    found.push(byLevelProblem(where, grant.recharge));
  }
  if (grant.kind === 'spellcasting') {
    found.push(byLevelProblem(where, grant.prepared), byLevelProblem(where, grant.cantrips));
  }
  if (grant.kind === 'initiative') found.push(byLevelProblem(where, grant.add));
  if (grant.kind === 'speed') found.push(byLevelProblem(where, grant.value));
  if (grant.kind === 'scale' && grant.values.length !== 20) {
    found.push(`${where}: scale ${grant.id} has ${grant.values.length} values, not 20`);
  }
  return found.filter((p): p is string => p !== null);
}

function featureProblems(owner: string, feature: Feature, rules: Rules): string[] {
  const where = `${owner} ${feature.id}`;
  const found: string[] = [];
  if (feature.text.en.trim() === '') found.push(`${where}: no text`);
  for (const grant of feature.grants) found.push(...grantProblems(where, grant, rules));
  for (const choice of feature.choices) found.push(...choiceProblems(owner, where, choice, rules));
  return found;
}

/** A choice's count table and what it chooses from: a known class, spellbook, skills, options. */
function choiceProblems(owner: string, where: string, choice: Choice, rules: Rules): string[] {
  const at = `${where}/${choice.id}`;
  const found: string[] = [];
  const count = byLevelProblem(at, choice.count);
  if (count !== null) found.push(count);
  const from = choice.from;
  if ('subclasses' in from && rules.class(from.subclasses) === undefined) {
    found.push(`${at}: unknown class '${from.subclasses}'`);
  }
  if ('book' in from) {
    const own = rules.class(owner.replace(/^class /, ''));
    const book = own?.features.some((f) =>
      f.choices.some((c) => c.gives === 'spellbook' && `${f.id}/${c.id}` === from.book),
    );
    if (!book) found.push(`${at}: unknown spellbook '${from.book}'`);
  }
  if ('skills' in from && Array.isArray(from.skills)) {
    for (const id of from.skills) {
      if (rules.skill(id) === undefined) found.push(`${at}: unknown skill '${id}'`);
    }
  }
  if ('spells' in from) {
    const known = everyList(rules);
    for (const list of spellLists(rules, from.spells)) {
      if (!known.includes(list)) found.push(`${at}: unknown spell list '${list}'`);
    }
  }
  if ('options' in from) found.push(...optionProblems(at, from.options, rules));
  if (choice.gives === 'skill-or-tool' && !('skillsOrTools' in from)) {
    found.push(`${at}: skill-or-tool choice not from skillsOrTools`);
  }
  return found;
}

/** Each option as a feature, and a prerequisite naming no other option of the same choice. */
function optionProblems(at: string, options: readonly Feature[], rules: Rules): string[] {
  const found: string[] = [];
  const ids = new Set(options.map((o) => o.id));
  for (const option of options) {
    found.push(...featureProblems(at, option, rules));
    const needed = option.requires?.option;
    if (needed !== undefined && (needed === option.id || !ids.has(needed))) {
      found.push(`${at} ${option.id}: requires unknown option '${needed}'`);
    }
  }
  return found;
}

/** Every `Text` in the data with its path; an empty `de` is a mistake (absent means not yet translated). */
function emptyGerman(value: unknown, path: string, found: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, i) => emptyGerman(item, `${path}[${i}]`, found));
  } else if (typeof value === 'object' && value !== null) {
    if ('en' in value && 'de' in value && typeof value.de === 'string' && value.de.trim() === '') {
      found.push(`${path.slice(1)}: empty German text`);
    }
    for (const [key, child] of Object.entries(value)) emptyGerman(child, `${path}.${key}`, found);
  }
}

const ALONE = '(?<![\\p{L}\\d])';
const NOT_FOLLOWED = '(?![\\p{L}\\d])';
const ENGLISH_DIE = new RegExp(`${ALONE}(\\d*)d(\\d+)${NOT_FOLLOWED}`, 'giu');
const GERMAN_DIE = new RegExp(`${ALONE}(\\d*)W(\\d+)${NOT_FOLLOWED}`, 'giu');
/** A word cut after its first capital ("K leriker"): a lone capital before a lower-case word. */
const SPLIT_FRAGMENT = new RegExp(`${ALONE}(\\p{Lu}) \\p{Ll}{2,}`, 'gu');
const LONE_CAPITAL = new RegExp(`${ALONE}\\p{Lu}${NOT_FOLLOWED}`, 'gu');
/** A number with feet or pounds, or the word Fuss; "Kraft." or "Gift." are not units. */
const IMPERIAL = new RegExp(
  `\\d\\s*(?:ft|feet|foot|lbs?|pounds?)${NOT_FOLLOWED}|${ALONE}Fuß${NOT_FOLLOWED}`,
  'iu',
);

/** The dice of a text as `<count>W<sides>` (a bare d20 is 1W20), whichever letter case. */
const diceOf = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((m) => `${m[1] === '' ? '1' : m[1]}W${m[2]}`);

/** What is wrong with a German text next to its English: empty, missing dice, feet, split words. */
export function germanProblems(text: Text): string[] {
  const de = text.de ?? '';
  if (de.trim() === '') return ['no German text'];
  const found: string[] = [];
  const german = new Set(diceOf(de, GERMAN_DIE));
  // A natural 20 ("roll a 20 on the d20") is often just "eine 20 würfelst" in German.
  const english = text.en.replace(/\b20 on the d20\b/g, '20');
  for (const die of new Set(diceOf(english, ENGLISH_DIE))) {
    if (!german.has(die)) found.push(`die ${die} missing in the German text`);
  }
  if (IMPERIAL.test(de)) found.push('imperial unit left in the German text');
  const capitals = new Set(text.en.match(LONE_CAPITAL));
  for (const fragment of de.matchAll(SPLIT_FRAGMENT)) {
    if (!capitals.has(fragment[1]!)) found.push(`split word fragment '${fragment[0]}'`);
  }
  if (de.includes('-\n')) found.push('hyphen at a line break');
  return found;
}

/** Every id must be unique within its list, across every merged data set: a book's record that
 * takes an SRD id is never used (the SRD's comes first). */
function uniqueIds({ data }: Rules, found: string[]): void {
  const lists = {
    classes: data.classes,
    subclasses: data.subclasses,
    species: data.species,
    backgrounds: data.backgrounds,
    feats: data.feats,
    armor: data.armor,
    weapons: data.weapons,
    skills: data.skills,
    tools: data.tools,
    languages: data.languages,
    items: data.items,
  };
  for (const [kind, list] of Object.entries(lists)) {
    const seen = new Set<string>();
    for (const { id } of list) {
      if (seen.has(id)) found.push(`duplicate id ${id} (${kind})`);
      seen.add(id);
    }
  }
}

/** Armour, weapons, tools and items share one id space: an inventory entry names any of them. */
function sharedIds({ data }: Rules, found: string[]): void {
  const carried = new Map<string, string>();
  for (const [kind, list] of [
    ['armor', data.armor],
    ['weapon', data.weapons],
    ['tool', data.tools],
  ] as const) {
    for (const { id } of list) carried.set(id, kind);
  }
  for (const { id } of data.items) {
    const kind = carried.get(id);
    if (kind !== undefined && kind !== 'item') found.push(`item id '${id}' is also a ${kind} id`);
    carried.set(id, 'item');
  }
}

/** Every id an inventory entry or a starting option may name. */
const carriedIds = ({ data }: Rules): Set<string> =>
  new Set([...data.armor, ...data.weapons, ...data.tools, ...data.items].map(({ id }) => id));

/** What a magic item may be made of: armour or weapon ids, or their kinds. */
interface Bases {
  armor: Set<string>;
  weapon: Set<string>;
}

function itemChecks(rules: Rules, found: string[], carried: ReadonlySet<string>): void {
  const { data } = rules;
  const bases: Bases = {
    armor: new Set([...data.armor.map((a) => a.id), 'light', 'medium', 'heavy', 'shield']),
    weapon: new Set([...data.weapons.map((w) => w.id), 'simple', 'martial', 'any']),
  };
  for (const item of data.items) {
    const where = `item ${item.id}`;
    for (const { item: content } of item.contents ?? []) {
      if (!carried.has(content)) found.push(`${where}: unknown content '${content}'`);
    }
    if (item.weapon !== undefined && rules.weapon(item.weapon) === undefined) {
      found.push(`${where}: unknown weapon '${item.weapon}'`);
    }
    if (item.magic !== undefined) found.push(...magicProblems(where, item.magic, rules, bases));
    if (item.text?.de !== undefined) {
      found.push(...germanProblems(item.text).map((p) => `${where}: ${p}`));
    }
  }
}

/** A magic item's base, its plus (1 to 3) and its grants. */
function magicProblems(where: string, magic: MagicDef, rules: Rules, bases: Bases): string[] {
  const found: string[] = [];
  const base = magic.base;
  for (const id of base?.ids ?? []) {
    if (!bases[base!.kind].has(id)) found.push(`${where}: unknown ${base!.kind} base '${id}'`);
  }
  const plus = magic.plus;
  if (plus !== undefined && (!Number.isInteger(plus) || plus < 1 || plus > 3)) {
    found.push(`${where}: plus ${plus} is not 1 to 3`);
  }
  for (const grant of magic.grants) {
    if (GRANT_KINDS.has(grant.kind)) found.push(...grantProblems(where, grant, rules));
    else found.push(`${where}: unknown grant kind '${grant.kind}'`);
  }
  return found;
}

/** A starting option names known items, at least one of each, and no negative gold. */
const equipmentProblems = (
  where: string,
  carried: ReadonlySet<string>,
  options: readonly StartingOption[] = [],
): string[] =>
  options.flatMap(({ items, gp }, i) => {
    const at = `${where} equipment ${String.fromCharCode(65 + i)}`;
    const out = items.flatMap(({ item, choose, quantity }) => [
      ...(item === undefined && choose === undefined ? [`${at}: neither item nor choose`] : []),
      ...(item !== undefined && !carried.has(item) ? [`${at}: unknown item '${item}'`] : []),
      ...(Number.isInteger(quantity) && quantity >= 1 ? [] : [`${at}: quantity ${quantity}`]),
    ]);
    return gp >= 0 ? out : [...out, `${at}: gp ${gp}`];
  });

/** A book record (not the SRD's): its own summary in English, each feature's German text. */
function bookProblems(
  owner: string,
  record: { source?: string; summary?: Text; features: readonly Feature[] },
): string[] {
  if (sourceOf(record) === SRD) return [];
  const blank = (text: string | undefined) => (text ?? '').trim() === '';
  return [
    ...(blank(record.summary?.en) ? [`${owner}: no summary`] : []),
    ...record.features
      .filter((f) => blank(f.text.de))
      .map((f) => `${owner} ${f.id}: no German text`),
  ];
}

const ARMOR_CATEGORIES = new Set<string>(
  Object.keys({ light: 1, medium: 1, heavy: 1, shield: 1 } satisfies Record<
    ArmorDef['category'],
    1
  >),
);

/** Each feature of a list with its owner's name. */
const featuresProblems = (owner: string, features: readonly Feature[], rules: Rules): string[] =>
  features.flatMap((f) => featureProblems(owner, f, rules));

function classChecks(rules: Rules, found: string[], carried: ReadonlySet<string>): void {
  for (const c of rules.data.classes) {
    found.push(...equipmentProblems(`class ${c.id}`, carried, c.equipment));
    found.push(...featuresProblems(`class ${c.id}`, c.features, rules));
    for (const g of c.multiclass.grants) {
      found.push(...grantProblems(`class ${c.id} multiclass`, g, rules));
    }
    const asks = c.features.some(
      (f) =>
        f.level === c.subclassLevel &&
        f.choices.some((ch) => 'subclasses' in ch.from && ch.from.subclasses === c.id),
    );
    if (!asks) found.push(`class ${c.id}: no subclass choice at level ${c.subclassLevel}`);
  }
}

function subclassChecks(rules: Rules, found: string[]): void {
  for (const s of rules.data.subclasses) {
    if (rules.class(s.class) === undefined) {
      found.push(`subclass ${s.id}: unknown class '${s.class}'`);
    }
    found.push(...bookProblems(`subclass ${s.id}`, s));
    found.push(...featuresProblems(`subclass ${s.id}`, s.features, rules));
  }
}

function speciesChecks(rules: Rules, found: string[]): void {
  for (const s of rules.data.species) {
    found.push(...bookProblems(`species ${s.id}`, s));
    found.push(...featuresProblems(`species ${s.id}`, s.features, rules));
  }
}

function backgroundChecks(rules: Rules, found: string[], carried: ReadonlySet<string>): void {
  for (const b of rules.data.backgrounds) {
    if (b.feat !== '' && rules.feat(b.feat) === undefined) {
      found.push(`background ${b.id}: unknown feat '${b.feat}'`);
    }
    found.push(...bookProblems(`background ${b.id}`, b));
    found.push(...equipmentProblems(`background ${b.id}`, carried, b.equipment));
    found.push(...featuresProblems(`background ${b.id}`, b.features, rules));
  }
}

function creationChecks(rules: Rules, found: string[]): void {
  found.push(...featuresProblems('creation', rules.data.creation, rules));
}

function featChecks(rules: Rules, found: string[]): void {
  for (const feat of rules.data.feats) {
    const armor = feat.requires?.armor;
    if (armor !== undefined && !ARMOR_CATEGORIES.has(armor)) {
      found.push(`feat ${feat.id}: unknown armor requirement '${armor}'`);
    }
    found.push(...bookProblems(`feat ${feat.id}`, feat));
    found.push(...featuresProblems(`feat ${feat.id}`, feat.features, rules));
  }
}

/** A check of one kind of data; `carried` holds every id an inventory entry may name. */
type DataCheck = (rules: Rules, found: string[], carried: ReadonlySet<string>) => void;

/** One check per kind of data, in the order their problems are reported. */
const DATA_CHECKS: readonly DataCheck[] = [
  uniqueIds,
  sharedIds,
  itemChecks,
  classChecks,
  subclassChecks,
  speciesChecks,
  backgroundChecks,
  creationChecks,
  featChecks,
  (rules, found) => emptyGerman(rules.data, '', found),
];

/** The spell ids of every `spells` grant in a value, however deep. */
function grantedSpellIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(grantedSpellIds);
  if (typeof value !== 'object' || value === null) return [];
  const own =
    'kind' in value && value.kind === 'spells' && 'at' in value
      ? (value.at as { ids: string[] }[]).flatMap((a) => a.ids)
      : [];
  return [...own, ...Object.values(value).flatMap(grantedSpellIds)];
}

/** Each spell a record's `spells` grants name that is not among the spells known. */
function spellIdChecks({ data }: Rules, found: string[], spells: ReadonlySet<string>): void {
  const records: [string, readonly { id: string }[]][] = [
    ['class', data.classes],
    ['subclass', data.subclasses],
    ['species', data.species],
    ['background', data.backgrounds],
    ['feat', data.feats],
    ['item', data.items],
    ['creation', data.creation],
  ];
  for (const [kind, list] of records) {
    for (const record of list) {
      for (const id of new Set(grantedSpellIds(record))) {
        if (!spells.has(id)) found.push(`${kind} ${record.id}: unknown spell '${id}'`);
      }
    }
  }
}

/**
 * Every problem of the data. The spells live outside the rules data (the plugin resolves them):
 * given the ids it resolves, every spell a `spells` grant names must be one of them.
 */
export function checkRules(rules: Rules, spells?: ReadonlySet<string>): string[] {
  const found: string[] = [];
  const carried = carriedIds(rules);
  for (const check of DATA_CHECKS) check(rules, found, carried);
  if (spells !== undefined) spellIdChecks(rules, found, spells);
  return found;
}

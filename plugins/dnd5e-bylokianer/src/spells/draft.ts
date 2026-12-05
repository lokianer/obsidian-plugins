// The spell builder's draft: a spell being typed in, copied from an SRD spell in one language, or
// read from a JSON file (our own keys, or the 5e-bits / Open5e SRD shape), and written out as a
// `type: spell` note that `parseOwnSpell` reads back. Pure.

import { fillFields } from '../fields';
import type { Lang } from '../npc/races';
import {
  ABILITIES,
  components as componentText,
  DAMAGE_TYPES,
  label,
  range,
  SCHOOLS,
  SPELL_CLASSES,
  spellName,
  spellText,
} from './meta';
import type { Ability, School, SpellClass, SrdSpell } from './model';

export type SpellDraft = Omit<SrdSpell, 'index' | 'path'>;

export const emptyDraft = (): SpellDraft => ({
  name: '',
  level: 1,
  school: 'evocation',
  casting: '1 action',
  range: '',
  components: ['V', 'S'],
  material: '',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  classes: [],
  damage: [],
  save: null,
  attack: null,
  text: '',
  higher: '',
});

/** An SRD spell as a draft, its words in one language, to change into an own spell. */
export function draftFromSpell(spell: SrdSpell, lang: Lang): SpellDraft {
  const words = spellText(spell, lang);
  return {
    ...spell,
    name: spellName(spell, lang),
    // Casting time and duration stay in the SRD's words, the builder's dropdowns show them in
    // the GM's language, and the spellbook translates them as it does the SRD's. The SRD 5.2.1's
    // bare `Action` is the builder's `1 action`; a casting time with its trigger stays as printed.
    casting: /^(?:action|bonus action|reaction)$/i.test(spell.casting)
      ? `1 ${spell.casting.toLowerCase()}`
      : spell.casting,
    range: range(spell, lang),
    components: [...spell.components],
    classes: [...spell.classes],
    damage: [...spell.damage],
    text: words.text,
    higher: words.higher,
    material: words.material,
  };
}

// ── JSON ─────────────────────────────────────────────────────────────────────────────────────

export type SpellJson = { ok: true; draft: SpellDraft } | { ok: false; reason: 'syntax' | 'shape' };

const fold = (s: string) => s.trim().toLowerCase();
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** A string, or the `name` of an object (5e-bits writes `school: { name: "Evocation" }`). */
const named = (v: unknown): string =>
  typeof v === 'object' && v !== null ? str((v as Record<string, unknown>).name) : str(v);
/** Text from a string or an array of paragraphs. */
const paragraphs = (v: unknown): string =>
  Array.isArray(v) ? v.map(named).filter(Boolean).join('\n\n') : str(v);

function keyOf<K extends string>(value: string, keys: readonly K[]): K | null {
  const v = fold(value);
  if (v === '') return null;
  return (
    keys.find((k) => k === v || fold(label(k, 'en')) === v || fold(label(k, 'de')) === v) ?? null
  );
}

const many = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(named) : typeof v === 'string' ? v.split(',') : [];

const yes = (v: unknown): boolean =>
  v === true || (typeof v === 'string' && /^(yes|true|ja)$/i.test(v.trim()));

type Json = Record<string, unknown>;

const spellLevel = (o: Json, base: SpellDraft): number => {
  const level = typeof o.level === 'number' ? o.level : Number(o.level_int ?? NaN);
  return Number.isInteger(level) && level >= 0 && level <= 9 ? level : base.level;
};

const spellComponents = (o: Json, base: SpellDraft): SpellDraft['components'] => {
  const comps = many(o.components)
    .flatMap((c) =>
      c
        .trim()
        .toUpperCase()
        .split(/[\s,]+/),
    )
    .map((c) => (c === 'G' ? 'S' : c))
    .filter((c): c is 'V' | 'S' | 'M' => c === 'V' || c === 'S' || c === 'M');
  return comps.length > 0 ? [...new Set(comps)] : base.components;
};

const damageText = (o: Json): string =>
  named((o.damage as Json | undefined)?.damage_type) || str(o.damage);

const saveText = (o: Json): string => named((o.dc as Json | undefined)?.dc_type) || str(o.save);

const attackText = (o: Json): string => fold(str(o.attack_type) || str(o.attack));

/** One reader per draft field: our own keys first, then the 5e-bits / Open5e names. */
const SPELL_JSON_FIELDS: { [K in keyof SpellDraft]: (o: Json, base: SpellDraft) => SpellDraft[K] } =
  {
    name: (o) => named(o.name).trim(),
    level: spellLevel,
    school: (o, base) => keyOf<School>(named(o.school), SCHOOLS) ?? base.school,
    casting: (o, base) => str(o.casting_time) || base.casting,
    range: (o) => str(o.range),
    components: spellComponents,
    material: (o) => str(o.material),
    duration: (o, base) => str(o.duration) || base.duration,
    concentration: (o) => yes(o.concentration) || /concentration/i.test(str(o.duration)),
    ritual: (o) => yes(o.ritual),
    classes: (o) => [
      ...new Set(
        many(o.classes ?? o.dnd_class).flatMap((c) => keyOf<SpellClass>(c, SPELL_CLASSES) ?? []),
      ),
    ],
    damage: (o) => {
      const damage = damageText(o);
      return damage === '' ? [] : many(damage).flatMap((d) => keyOf(d, DAMAGE_TYPES) ?? []);
    },
    save: (o) => {
      const save = saveText(o);
      return keyOf<Ability>(save.slice(0, 3), ABILITIES) ?? keyOf<Ability>(save, ABILITIES);
    },
    attack: (o) => {
      const attack = attackText(o);
      return attack === 'melee' || attack === 'ranged' ? attack : null;
    },
    text: (o) => paragraphs(o.desc ?? o.text ?? o.description),
    higher: (o) => paragraphs(o.higher_level ?? o.higher),
  };

/** One spell from a JSON file: our own keys, or the 5e-bits / Open5e SRD shape. */
export function parseSpellJson(text: string): SpellJson {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'syntax' };
  }
  const o = (Array.isArray(data) ? data[0] : data) as Json | undefined;
  if (typeof o !== 'object' || o === null || named(o.name).trim() === '') {
    return { ok: false, reason: 'shape' };
  }
  const base = emptyDraft();
  // Every draft field read through its table row; a field missing from the table is a type error.
  return { ok: true, draft: fillFields({ ...base }, SPELL_JSON_FIELDS, o, base) };
}

// ── the note ─────────────────────────────────────────────────────────────────────────────────

const quote = (s: string) => JSON.stringify(s.trim());

/** The note a drafted spell is written as; `parseOwnSpell` reads it back. */
export function spellNoteText(d: SpellDraft): string {
  const lines = [
    '---',
    'type: spell',
    `level: ${d.level}`,
    `school: ${d.school}`,
    `casting_time: ${quote(d.casting)}`,
  ];
  if (d.range.trim() !== '') lines.push(`range: ${quote(d.range)}`);
  lines.push(`components: ${quote(componentText({ components: d.components } as SrdSpell, 'en'))}`);
  if (d.components.includes('M') && d.material.trim() !== '') {
    lines.push(`material: ${quote(d.material)}`);
  }
  lines.push(`duration: ${quote(d.duration)}`);
  lines.push(`concentration: ${String(d.concentration)}`, `ritual: ${String(d.ritual)}`);
  if (d.classes.length > 0) lines.push(`classes: [${d.classes.join(', ')}]`);
  if (d.damage.length > 0) lines.push(`damage: [${d.damage.join(', ')}]`);
  if (d.save !== null) lines.push(`save: ${d.save}`);
  if (d.attack !== null) lines.push(`attack: ${d.attack}`);
  lines.push('---', '', `# ${d.name.trim()}`, '', d.text.trim());
  if (d.higher.trim() !== '') lines.push('', '## At Higher Levels', '', d.higher.trim());
  return `${lines.join('\n')}\n`;
}

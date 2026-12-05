import { describe, expect, it } from 'vitest';

import { PARTY } from '../src/factions/discover';
import { buildFactionView, type FactionView, memberRows } from '../src/factions/faction-view';
import { buildWorld } from '../src/factions/world';
import { loadExampleVault, loadFrozenVault, withoutSecrets } from './fixture';

const world = buildWorld(loadExampleVault());
const F = 'Silverstadt/Factions';
const ORDER = `${F}/Order of the Lantern`;
const ARCHIVISTS = `${F}/The Archivists`;
const COURT = `${F}/The Gutter Court`;
const BENCH = `${COURT}/The Bench`;

describe('buildFactionView', () => {
  const court = buildFactionView(world, COURT, 'public');

  it('puts characters first, then sub-factions, with rings on those out of line', () => {
    expect(court?.members.map((m) => [m.name, m.kind, m.ring])).toEqual([
      ['Mira Voss', 'character', true],
      ['Sable', 'character', false],
      ['The Bench', 'faction', true],
    ]);
    expect(buildFactionView(world, BENCH, 'public')?.parents).toEqual([
      { id: COURT, name: 'The Gutter Court' },
    ]);
  });

  it('draws the faction’s own values and its members’ stances, own or inherited', () => {
    const arrow = (from: string, to: string) => court?.arrows.find((a) => a.id === `${from}→${to}`);
    expect(arrow(COURT, ORDER)).toMatchObject({ value: -4, inherited: false });
    expect(arrow(`${COURT}/Mira Voss.md`, ARCHIVISTS)).toMatchObject({
      value: -5,
      inherited: false,
    });
    expect(arrow(`${COURT}/Sable.md`, ORDER)).toMatchObject({
      value: -4,
      inherited: true,
      sourceName: 'The Gutter Court',
    });
  });

  it('lets Isolde Ferrant inherit everything and rings Corvin Marsh', () => {
    const order = buildFactionView(world, ORDER, 'public');
    const isolde = order?.arrows.filter((a) => a.from === `${ORDER}/Isolde Ferrant.md`) ?? [];
    expect(isolde.length).toBeGreaterThan(0);
    expect(isolde.every((a) => a.inherited)).toBe(true);
    const archivists = buildFactionView(world, ARCHIVISTS, 'public');
    expect(archivists?.members.find((m) => m.name === 'Corvin Marsh')?.ring).toBe(true);
  });

  it('boxes what the arrows reach, characters beside their own faction', () => {
    const bench = buildFactionView(world, BENCH, 'public');
    expect(bench?.boxes.map((b) => b.name)).toContain('The Gutter Court');
    expect(court?.boxes.map((b) => [b.name, b.kind])).toContainEqual([
      'Order of the Lantern',
      'faction',
    ]);
    expect(court?.boxes.some((b) => b.id === COURT || b.id === BENCH)).toBe(false);
  });

  it('opens the Party like a faction, without power or own values', () => {
    const party = buildFactionView(world, PARTY, 'public');
    expect(party?.power).toBeNull();
    expect(party?.members.every((m) => m.kind === 'character' && !m.ring)).toBe(true);
    expect(party?.arrows.some((a) => a.from === PARTY)).toBe(false);
  });

  it('shows nothing secret in Public mode', () => {
    expect(buildFactionView(withoutSecrets(world), COURT, 'public')).toEqual(court);
    expect(
      buildFactionView(world, BENCH, 'true')?.arrows.find((a) => a.id === `${BENCH}→${ORDER}`),
    ).toMatchObject({
      value: 4,
      differs: true,
    });
  });
});

describe('buildFactionView, characterisation (Q2)', () => {
  // The world of a frozen copy of the example notes, so that editing the example vault changes nothing here.
  const frozen = buildWorld(loadFrozenVault());

  /** A view with its arrows and boxes as plain lines, so a snapshot reads like the drawing. */
  const plainView = (view: FactionView | null) =>
    view === null
      ? null
      : {
          name: view.name,
          power: view.power,
          parents: view.parents.map((p) => p.name),
          members: view.members.map((m) => `${m.kind} ${m.name}${m.ring ? ' (ring)' : ''}`),
          boxes: view.boxes.map(
            (b) =>
              `${b.kind} ${b.name} [${b.notePath ?? '-'}]` +
              b.characters.map((c) => ` · ${c.name}`).join(''),
          ),
          arrows: view.arrows.map(
            (a) =>
              `${a.from} → ${a.to}: ${a.value}${a.inherited ? ' inherited' : ''}` +
              `${a.differs ? ' differs' : ''} (${a.sourceName})${a.why === undefined ? '' : ` why: ${a.why}`}`,
          ),
        };

  const factions = [...frozen.entities.values()].filter((e) => e.kind === 'faction');

  it('pins every faction of the frozen example world in both modes', () => {
    expect(factions.length).toBeGreaterThan(5);
    for (const mode of ['public', 'true'] as const) {
      const views = Object.fromEntries(
        factions.map((f) => [f.id, plainView(buildFactionView(frozen, f.id, mode))]),
      );
      expect(views).toMatchSnapshot(mode);
    }
  });

  it('is null for a character or an unknown id, and stops at a parent loop', () => {
    expect(buildFactionView(frozen, `${COURT}/Sable.md`, 'public')).toBeNull();
    expect(buildFactionView(frozen, 'Nowhere', 'public')).toBeNull();
    const court = frozen.entities.get(COURT);
    if (court === undefined) throw new Error('no court');
    const loop = {
      ...frozen,
      entities: new Map([...frozen.entities, [COURT, { ...court, parent: BENCH }]]),
    };
    expect(buildFactionView(loop, BENCH, 'public')?.parents).toEqual([
      { id: BENCH, name: 'The Bench' },
      { id: COURT, name: 'The Gutter Court' },
    ]);
  });

  it('boxes a ghost target and a character of a faction outside the frame', () => {
    const court = frozen.entities.get(COURT);
    if (court === undefined) throw new Error('no court');
    const isolde = `${ORDER}/Isolde Ferrant.md`;
    const reaching = {
      ...frozen,
      entities: new Map([
        ...frozen.entities,
        [
          COURT,
          {
            ...court,
            relations: new Map([
              ...court.relations,
              ['?Nobody Known', { value: 2 }],
              [isolde, { value: -3, why: 'debts' }],
            ]),
          },
        ],
      ]),
    };
    expect(plainView(buildFactionView(reaching, COURT, 'true'))).toMatchSnapshot();
  });
});

describe('memberRows', () => {
  const names = (view: FactionView | null, columns: number) =>
    view === null
      ? []
      : memberRows(view, columns).map((row) => row.map((s) => [s.member.name, s.linked]));

  it('marks members with an arrow between them, so the drawing parts them', () => {
    // Mira Voss → Sable +1 and Sable → Mira Voss −2.
    expect(names(buildFactionView(world, COURT, 'public'), 4)).toEqual([
      [
        ['Mira Voss', false],
        ['Sable', true],
        ['The Bench', false],
      ],
    ]);
  });

  it('places linked members side by side and wraps at the column count', () => {
    const court = buildFactionView(world, COURT, 'public');
    if (court === null) throw new Error('no court');
    // Reversed order: Sable would sit apart from Mira without the chain.
    const view = { ...court, members: [court.members[0]!, court.members[2]!, court.members[1]!] };
    expect(names(view, 2)).toEqual([
      [
        ['Mira Voss', false],
        ['Sable', true],
      ],
      [['The Bench', false]],
    ]);
  });
});

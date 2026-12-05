import { describe, expect, it } from 'vitest';

import { readEncounter } from '../src/battle/encounter';
import { battleEvents, battleLine, isBattleLine } from '../src/battle/log';
import {
  addCondition,
  addFighter,
  adoptPlay,
  mergePlay,
  begin,
  damage,
  deathSave,
  type Fight,
  type Fighter,
  heal,
  isDead,
  isDefeated,
  isDown,
  nextTurn,
  nudge,
  playerChanges,
  previousTurn,
  removeCombatant,
  removeCondition,
  rollFor,
  setConcentration,
  setInit,
  setTemp,
  setUp,
} from '../src/battle/fight';
import {
  baseName,
  combatLines,
  fightKey,
  readCombat,
  restore,
  tableKey,
  unreadRows,
  withCombat,
  withFight,
  withoutCombat,
} from '../src/battle/table';
import {
  characterStart,
  combatantPlay,
  fighterStart,
  type FightValues,
  noteKey,
  readPlay,
} from '../src/character/play-note';
import { NoteSync } from '../src/battle/note-sync';
import { loadExampleVault } from './fixture';

const fighter = (name: string, more: Partial<Fighter> = {}): Fighter => ({
  name,
  side: 'enemy',
  pc: false,
  ac: 12,
  maxHp: 10,
  initBonus: 0,
  dex: 10,
  path: null,
  monster: null,
  xp: null,
  group: null,
  ...more,
});

/** Random numbers giving these d20 rolls, in order. */
const rolls = (...faces: number[]) => {
  const queue = faces.map((f) => (f - 0.5) / 20);
  return () => queue.shift() ?? 0;
};

const byId = (f: Fight, id: string) => {
  const c = f.combatants.find((x) => x.id === id);
  if (c === undefined) throw new Error(id);
  return c;
};

describe('encounter notes', () => {
  it('reads the example vault’s encounter: notes, inline combatants and a monster', () => {
    const note = loadExampleVault().find((n) => n.path.endsWith('Ambush under the second arch.md'));
    const spec = readEncounter(note?.frontmatter);
    expect(spec.party).toBe(true);
    expect(spec.combatants.map((c) => [c.kind, 'link' in c ? c.link : c.name, c.count])).toEqual([
      ['note', 'Tessaly Vane', 1],
      ['note', 'Orrin Quill', 1],
      ['note', 'Dagny', 1],
      ['note', 'Ilex', 1],
      ['note', 'Sable', 1],
      ['inline', 'Court thug', 4],
      ['inline', 'Court sharpshooter', 2],
      ['monster', 'Bridge rat', 3],
    ]);
    expect(spec.combatants[7]).toMatchObject({ monster: 'Giant Rat' });
    expect(spec.combatants[5]).toMatchObject({ ac: 11, hp: 32, initiative: 0, side: 'enemy' });
    expect(spec.combatants[4]).toMatchObject({ side: 'enemy' });
  });

  it('reads monsters, counts and party: false, and skips what names nothing', () => {
    const spec = readEncounter({
      party: false,
      combatants: [
        { monster: 'Owlbear', count: 2 },
        { monster: 'Goblin', name: 'Snik', side: 'ally' },
        {},
        7,
        '',
      ],
    });
    expect(spec.party).toBe(false);
    expect(spec.combatants).toEqual([
      { kind: 'monster', monster: 'Owlbear', name: null, side: null, count: 2 },
      { kind: 'monster', monster: 'Goblin', name: 'Snik', side: 'ally', count: 1 },
    ]);
  });
});

describe('a fight', () => {
  const thugs = [1, 2, 3].map(() => fighter('Thug', { group: 'Thug', initBonus: 2 }));
  const fighters = [
    fighter('Dagny', { pc: true, side: 'party', maxHp: 71, dex: 14, path: 'Party/Dagny.md' }),
    ...thugs,
    fighter('Sable', { initBonus: 4, dex: 18 }),
  ];

  it('numbers a group, rolls once for it, leaves characters to the GM, sorts with Dexterity', () => {
    const f = setUp(fighters, rolls(10, 6));
    expect(f.round).toBe(0);
    expect(f.combatants.map((c) => [c.id, c.init])).toEqual([
      ['Thug 1', 12],
      ['Thug 2', 12],
      ['Thug 3', 12],
      ['Sable', 10],
      ['Dagny', null],
    ]);
    const typed = setInit(f, 'Dagny', 12);
    expect(typed.combatants.map((c) => c.id)).toEqual([
      'Dagny',
      'Thug 1',
      'Thug 2',
      'Thug 3',
      'Sable',
    ]);
    expect(rollFor(f, 'Dagny', rolls(20)).combatants[0]?.init).toBe(20);
    expect(
      nudge(typed, 'Thug 1', -1)
        .combatants.map((c) => c.id)
        .slice(0, 2),
    ).toEqual(['Thug 1', 'Dagny']);
  });

  it('turns skip the defeated, rounds count up, durations count down at the turn’s end', () => {
    let f = begin(setInit(setUp(fighters, rolls(10, 6)), 'Dagny', 15));
    expect([f.round, f.turn]).toEqual([1, 'Dagny']);
    f = addCondition(f, 'Dagny', 'prone', 1);
    f = damage(f, 'Thug 1', 10).fight;
    expect(isDefeated(byId(f, 'Thug 1'))).toBe(true);
    f = nextTurn(f);
    expect(f.turn).toBe('Thug 2');
    expect(byId(f, 'Dagny').conditions).toEqual([]);
    f = nextTurn(nextTurn(f));
    expect(f.turn).toBe('Sable');
    f = nextTurn(f);
    expect([f.round, f.turn]).toEqual([2, 'Dagny']);
    f = previousTurn(f);
    expect([f.round, f.turn]).toEqual([1, 'Sable']);
  });

  it('takes damage from temporary hit points first and reminds of concentration', () => {
    let f = setUp(fighters, rolls(10, 6));
    f = setTemp(f, 'Sable', 5);
    f = setTemp(f, 'Sable', 3);
    f = setConcentration(f, 'Sable', true);
    const hit = damage(f, 'Sable', 7);
    expect(byId(hit.fight, 'Sable')).toMatchObject({ temp: 0, hp: 8, concentration: true });
    expect(hit.concentrationDc).toBe(10);
    const big = damage(
      setUp(
        fighters.map((x) => ({ ...x, maxHp: 50 })),
        rolls(10, 6),
      ),
      'Sable',
      30,
    );
    expect(big.concentrationDc).toBeNull();
    const conc = damage(
      setConcentration(
        setUp(
          fighters.map((x) => ({ ...x, maxHp: 50 })),
          rolls(10, 6),
        ),
        'Sable',
        true,
      ),
      'Sable',
      30,
    );
    expect(conc.concentrationDc).toBe(15);
    expect(byId(damage(hit.fight, 'Sable', 20).fight, 'Sable')).toMatchObject({
      hp: 0,
      concentration: false,
    });
  });

  it('downs a character with death saves; healing brings them back; three failures kill', () => {
    let f = damage(setUp(fighters, rolls(10, 6)), 'Dagny', 80).fight;
    expect(isDown(byId(f, 'Dagny'))).toBe(true);
    f = deathSave(deathSave(f, 'Dagny', true), 'Dagny', false);
    expect(byId(f, 'Dagny').saves).toEqual({ ok: 1, fail: 1 });
    f = damage(f, 'Dagny', 3).fight;
    expect(byId(f, 'Dagny').saves.fail).toBe(2);
    const up = heal(f, 'Dagny', 5);
    expect(byId(up, 'Dagny')).toMatchObject({ hp: 5, saves: { ok: 0, fail: 0 } });
    expect(isDead(byId(deathSave(f, 'Dagny', false), 'Dagny'))).toBe(true);
    expect(byId(heal(up, 'Dagny', 500), 'Dagny').hp).toBe(71);
  });

  it("kills at once by massive damage, restarts a stable character's saves, never heals the dead", () => {
    const start = setUp(fighters, rolls(10, 6));
    expect(isDead(byId(damage(start, 'Dagny', 142).fight, 'Dagny'))).toBe(true);
    expect(isDead(byId(damage(start, 'Dagny', 141).fight, 'Dagny'))).toBe(false);
    let f = damage(start, 'Dagny', 71).fight;
    f = deathSave(deathSave(deathSave(f, 'Dagny', true), 'Dagny', true), 'Dagny', true);
    f = damage(f, 'Dagny', 1).fight;
    expect(byId(f, 'Dagny').saves).toEqual({ ok: 0, fail: 1 });
    f = damage(damage(f, 'Dagny', 1).fight, 'Dagny', 1).fight;
    expect(isDead(byId(f, 'Dagny'))).toBe(true);
    expect(byId(heal(f, 'Dagny', 10), 'Dagny').hp).toBe(0);
  });

  it('adds, changes and removes conditions', () => {
    let f = setUp(fighters, rolls(10, 6));
    f = addCondition(f, 'Sable', 'poisoned', null);
    f = addCondition(f, 'Sable', 'poisoned', 3);
    expect(byId(f, 'Sable').conditions).toEqual([{ name: 'poisoned', rounds: 3 }]);
    expect(byId(removeCondition(f, 'Sable', 'poisoned'), 'Sable').conditions).toEqual([]);
  });
});

describe('the combat table', () => {
  const fighters = [
    fighter('Dagny', { pc: true, side: 'party', maxHp: 71, path: 'Party/Dagny.md' }),
    fighter('Thug', { group: 'Thug' }),
    fighter('Thug', { group: 'Thug' }),
  ];
  let f = begin(setInit(setUp(fighters, rolls(8)), 'Dagny', 15));
  f = setTemp(addCondition(damage(f, 'Dagny', 17).fight, 'Dagny', 'prone', 1), 'Dagny', 5);
  f = setConcentration(f, 'Dagny', true);
  f = damage(f, 'Thug 2', 99).fight;

  it('writes the fight as a table and reads it back', () => {
    const lines = combatLines(f);
    expect(lines).toEqual([
      '',
      'Round 1 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 15 | [[Dagny]] | 54/71 +5 | 12 | prone (1), concentration |',
      '| 8 | Thug 1 | 10/10 | 12 |  |',
      '| 8 | Thug 2 | 0/10 | 12 | defeated |',
      '',
    ]);
    const text = withCombat('---\ntype: encounter\n---\n\n# Ambush\n\nTactics.\n', lines);
    const table = readCombat(text);
    expect(table).toMatchObject({ round: 1, turn: 'Dagny', ended: false });
    const back = restore(table!, setUp(fighters, rolls(1)));
    expect(back).toEqual(f);
  });

  it('changes only its own section and keeps what follows', () => {
    const before = '# Ambush\n\n## Combat\n\nold\n\n## Aftermath\n\nLoot.\n';
    const after = withCombat(before, combatLines(f, true));
    expect(after.startsWith('# Ambush\n\n## Combat\n\nEnded after 1 round\n')).toBe(true);
    expect(after.endsWith('## Aftermath\n\nLoot.\n')).toBe(true);
    expect(readCombat(after)?.ended).toBe(true);
  });

  it('reads down and dead characters, and rows nobody matches', () => {
    const text = withCombat('', [
      '',
      'Round 2 · Turn: Ghost',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| --- | --- | --- | --- | --- |',
      '| 12 | [[Dagny]] | 0/71 | 15 | down ✓✓✗ |',
      '| — | Ghost | 3/9 | — | frightened (2), custom thing |',
    ]);
    const back = restore(readCombat(text)!, setUp(fighters, rolls(1)));
    expect(byId(back, 'Dagny')).toMatchObject({ hp: 0, saves: { ok: 2, fail: 1 }, pc: true });
    expect(byId(back, 'Ghost')).toMatchObject({
      init: null,
      ac: null,
      maxHp: 9,
      conditions: [
        { name: 'frightened', rounds: 2 },
        { name: 'custom thing', rounds: null },
      ],
    });
  });

  it('keys a fight as it reads back', () => {
    expect(fightKey(f, false)).toBe(tableKey(readCombat(withCombat('# Ambush\n', combatLines(f)))));
    expect(fightKey(f, true)).not.toBe(fightKey(f, false));
    expect(fightKey(damage(f, 'Thug 1', 1).fight, false)).not.toBe(fightKey(f, false));
    expect(tableKey(null)).not.toBe(fightKey(f, false));
    expect(tableKey(null)).not.toBe(tableKey(readCombat('## Combat\n')));
  });

  const broken = '| 8 | Thug 2 | twelve/32 | 12 |  |';
  const edited = (rows: string[]) =>
    withCombat('# Ambush\n\nTactics.\n', [
      '',
      'Round 1 · Turn: Dagny',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      ...rows,
      '',
    ]);

  it('names rows it cannot read', () => {
    const text = edited([
      '| 15 | [[Dagny]] | 54/71 | 12 | |',
      '| 8 | Thug 1 | 10/10 | 12 |  |',
      broken,
    ]);
    expect(unreadRows(text)).toEqual([broken]);
    expect(unreadRows(withCombat('', combatLines(f)))).toEqual([]);
    expect(unreadRows('# Ambush\n\nNo fight yet.\n')).toEqual([]);
  });

  it('writes the fight around rows it cannot read, which stay as typed and in place', () => {
    const half = '| 8 | Thug 1 | 1';
    const text = edited([
      half,
      '| 15 | [[Dagny]] | 54/71 | 12 | |',
      broken,
      '| 8 | Ghost | 3/9 | — | |',
    ]);
    const fight = damage(f, 'Dagny', 4).fight;
    const after = withFight(text, fight, false);
    expect(after.split('\n').filter((l) => l.startsWith('|'))).toEqual([
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      half,
      '| 15 | [[Dagny]] | 54/71 +1 | 12 | prone (1), concentration |',
      broken,
      '| 8 | Thug 1 | 10/10 | 12 |  |',
      '| 8 | Thug 2 | 0/10 | 12 | defeated |',
    ]);
    expect(after.startsWith('# Ambush\n\nTactics.\n')).toBe(true);
    expect(tableKey(readCombat(after))).toBe(fightKey(fight, false));
    // Written again, nothing moves.
    expect(withFight(after, fight, false)).toBe(after);
    // Every line of the section that is no row the fight writes stays as typed (review I1).
    const notes = withCombat('# Ambush\n', [
      '',
      'Ambushed at dusk.',
      'Round 1 · Turn: Thug 1',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 8 | Thug 1 | 10/10 | 12 |  |',
      '| 15 | [[Dagny]] | 54/71 | 12 | |',
      '',
      'The bell rings in round 3.',
      '### Loot',
      '',
      '| Item | Value |',
      '| --- | --- |',
      '| Silver bell | 12 gp |',
      '',
    ]);
    // The combat table ends at its first line that is no table line: the loot table is the GM's.
    expect(unreadRows(notes)).toEqual([]);
    const rat = addFighter(fight, fighter('Rat', { group: 'Rat' }), rolls(1)).fight;
    const kept = withFight(notes, rat, true).split('\n');
    expect(kept.slice(3)).toEqual([
      '',
      'Ambushed at dusk.',
      'Ended after 1 round',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| ---: | --- | ---: | ---: | --- |',
      '| 15 | [[Dagny]] | 54/71 +1 | 12 | prone (1), concentration |',
      '| 8 | Thug 1 | 10/10 | 12 |  |',
      '| 8 | Thug 2 | 0/10 | 12 | defeated |',
      '| 1 | Rat | 10/10 | 12 |  |',
      '',
      'The bell rings in round 3.',
      '### Loot',
      '',
      '| Item | Value |',
      '| --- | --- |',
      '| Silver bell | 12 gp |',
      '',
    ]);
    expect(withFight(kept.join('\n'), rat, true)).toBe(kept.join('\n'));
    expect(readCombat(kept.join('\n'))?.rows.map((r) => r.id)).toEqual(
      rat.combatants.map((c) => c.id),
    );
    // A section without a table keeps its text below the fight.
    expect(withFight('## Combat\n\nTo do.\n', fight, false)).toBe(
      withCombat('## Combat\n', [...combatLines(fight).slice(0, -1), '', 'To do.', '']),
    );
    // A note without a section gets one, as before.
    expect(withFight('# Ambush\n', fight, true)).toBe(
      withCombat('# Ambush\n', combatLines(fight, true)),
    );
  });
});

describe('a fight changing mid-way (B2)', () => {
  const fighters = [
    fighter('Owlbear', { group: 'Owlbear', initBonus: 1, xp: 700 }),
    fighter('Owlbear', { group: 'Owlbear', initBonus: 1, xp: 700 }),
    fighter('Sable', { initBonus: 4, dex: 18 }),
    fighter('Dagny', { pc: true, side: 'party', maxHp: 71 }),
  ];

  it('adds a group member with its number and roll, and others where their roll puts them', () => {
    let f = begin(setInit(setUp(fighters, rolls(10, 2)), 'Dagny', 15));
    expect(f.combatants.map((c) => c.id)).toEqual(['Dagny', 'Owlbear 1', 'Owlbear 2', 'Sable']);
    // The GM nudged Sable above the owlbears; adding must not undo it.
    f = nudge(nudge(f, 'Sable', -1), 'Sable', -1);
    const third = addFighter(f, fighter('Owlbear', { group: 'Owlbear', initBonus: 1 }), rolls(20));
    expect(third.id).toBe('Owlbear 3');
    expect(byId(third.fight, 'Owlbear 3').init).toBe(11);
    expect(third.fight.combatants.map((c) => c.id)).toEqual([
      'Dagny',
      'Sable',
      'Owlbear 1',
      'Owlbear 2',
      'Owlbear 3',
    ]);
    const rat = addFighter(third.fight, fighter('Rat', { group: 'Rat' }), rolls(13));
    expect(rat.id).toBe('Rat');
    expect(rat.fight.combatants.map((c) => c.id).indexOf('Rat')).toBe(1);
    expect(addFighter(rat.fight, fighter('Rat', { group: 'Rat' }), rolls(1)).id).toBe('Rat 2');
    expect(addFighter(rat.fight, fighter('Sable'), rolls(1)).id).toBe('Sable (2)');
    // A character waits for a number at the end.
    const pc = addFighter(f, fighter('Ilex', { pc: true }), rolls(20));
    expect(byId(pc.fight, 'Ilex').init).toBeNull();
    expect(pc.fight.combatants[pc.fight.combatants.length - 1]?.id).toBe('Ilex');
  });

  it('removes a combatant and passes its turn on', () => {
    const f = begin(setInit(setUp(fighters, rolls(10, 2)), 'Dagny', 15));
    const atEnd = { ...f, turn: 'Sable' };
    expect(removeCombatant(atEnd, 'Sable')).toMatchObject({ round: 2, turn: 'Dagny' });
    expect(removeCombatant(f, 'Dagny')).toMatchObject({ round: 1, turn: 'Owlbear 1' });
    expect(removeCombatant(f, 'Owlbear 2').combatants).toHaveLength(3);
    expect(removeCombatant(f, 'Nobody')).toBe(f);
  });

  it('logs begin, defeated, down, dead and the end with the XP of defeated enemies', () => {
    const start = setInit(setUp(fighters, rolls(10, 2)), 'Dagny', 15);
    expect(battleEvents(null, start, false, false)).toEqual([]);
    const one = begin(start);
    expect(battleEvents(start, one, false, false)).toEqual([{ kind: 'begin' }]);
    const owl = damage(one, 'Owlbear 1', 99).fight;
    const down = damage(owl, 'Dagny', 71).fight;
    expect(battleEvents(one, down, false, false)).toEqual([
      { kind: 'down', id: 'Dagny', round: 1 },
      { kind: 'defeated', id: 'Owlbear 1', round: 1 },
    ]);
    const dead = deathSave(
      deathSave(deathSave(down, 'Dagny', false), 'Dagny', false),
      'Dagny',
      false,
    );
    expect(battleEvents(down, dead, false, false)).toEqual([
      { kind: 'dead', id: 'Dagny', round: 1 },
    ]);
    const end = battleEvents(dead, dead, true, false);
    expect(end).toEqual([{ kind: 'end', rounds: 1, xp: 700 }]);
    expect(battleEvents(dead, dead, true, true)).toEqual([]);
    const link = '[[Ambush]]';
    expect(battleLine({ kind: 'begin' }, link)).toBe('Combat begins: [[Ambush]]');
    expect(battleLine({ kind: 'defeated', id: 'Owlbear 1', round: 3 }, link)).toBe(
      'Round 3: Owlbear 1 defeated',
    );
    expect(battleLine({ kind: 'down', id: 'Dagny', round: 3 }, link)).toBe(
      'Round 3: Dagny is down',
    );
    expect(battleLine({ kind: 'dead', id: 'Dagny', round: 4 }, link)).toBe('Round 4: Dagny dies');
    expect(battleLine({ kind: 'end', rounds: 5, xp: 1400 }, link)).toBe(
      'Combat ends after 5 rounds — 1,400 XP',
    );
    expect(battleLine({ kind: 'end', rounds: 1, xp: 0 }, link)).toBe('Combat ends after 1 round');
    // Without experience points (milestone play) the end line has none.
    expect(battleLine({ kind: 'end', rounds: 5, xp: 1400 }, link, false)).toBe(
      'Combat ends after 5 rounds',
    );
  });

  it('restores combatants added mid-fight from the extras, by their base name', () => {
    expect(baseName('Owlbear 3')).toBe('Owlbear');
    expect(baseName('Sable (2)')).toBe('Sable');
    expect(baseName('Thug')).toBe('Thug');
    const f = begin(setInit(setUp(fighters, rolls(10, 2)), 'Dagny', 15));
    const added = addFighter(
      f,
      fighter('Owlbear', { group: 'Owlbear', monster: 'owlbear', xp: 700 }),
      rolls(5),
    ).fight;
    const table = readCombat(withCombat('', combatLines(removeCombatant(added, 'Sable'))))!;
    const extras = new Map([
      ['Owlbear 3', fighter('Owlbear', { group: 'Owlbear', monster: 'owlbear', xp: 700 })],
    ]);
    const back = restore(table, setUp(fighters, rolls(10, 2)), extras);
    expect(back.combatants.map((c) => c.id)).toEqual([
      'Dagny',
      'Owlbear 1',
      'Owlbear 2',
      'Owlbear 3',
    ]);
    expect(byId(back, 'Owlbear 3')).toMatchObject({
      monster: 'owlbear',
      xp: 700,
      group: 'Owlbear',
    });
  });
});

describe('clearing (B4)', () => {
  it('tells battle lines from other log lines', () => {
    expect(isBattleLine('Combat begins: [[Ambush under the second arch]]')).toBe(true);
    expect(isBattleLine('Round 2: Owlbear defeated')).toBe(true);
    expect(isBattleLine('Round 3: Dagny is down')).toBe(true);
    expect(isBattleLine('Round 4: Dagny dies')).toBe(true);
    expect(isBattleLine('Combat ends after 4 rounds — 700 XP')).toBe(true);
    expect(isBattleLine('Rolled d20 → 4')).toBe(false);
    expect(isBattleLine('The party now knows [[Lady Vermillion]].')).toBe(false);
  });

  it('removes the Combat section from an encounter note, nothing else', () => {
    const note =
      '---\ntype: encounter\n---\n\n# Ambush\n\n## Combat\n\nRound 1\n\n| a |\n\n## Tactics\n\nHide.\n';
    expect(withoutCombat(note)).toBe(
      '---\ntype: encounter\n---\n\n# Ambush\n\n## Tactics\n\nHide.\n',
    );
    const last = '# Ambush\n\n## Combat\n\nRound 1\n';
    expect(withoutCombat(last)).toBe('# Ambush\n');
    expect(withoutCombat('# No fight\n')).toBe('# No fight\n');
  });
});

describe('the party in the note (C4)', () => {
  const wrenPath = 'Party/Wren Ashdown.md';
  const start = (fm: Record<string, unknown>) => fighterStart(readPlay(fm).state, 39);
  const wren = (more: Partial<Fighter> = {}) =>
    fighter('Wren Ashdown', { side: 'party', pc: true, maxHp: 39, path: wrenPath, ...more });
  const fight = () =>
    begin(
      setInit(
        setUp([wren({ start: start({ hp_current: 31 }) }), fighter('Thug')], rolls(8)),
        'Wren Ashdown',
        15,
      ),
    );

  it('starts a character from the note: hp_current, else full, never above the maximum', () => {
    expect(byId(fight(), 'Wren Ashdown').hp).toBe(31);
    expect(byId(setUp([wren()], rolls(1)), 'Wren Ashdown').hp).toBe(39);
    expect(start({ hp_current: 50 }).hp).toBe(39);
    const joined = addFighter(
      setUp([fighter('Thug')], rolls(8)),
      wren({ start: start({ hp_current: 12, hp_temp: 3, conditions: ['poisoned'] }) }),
      rolls(1),
    );
    expect(byId(joined.fight, 'Wren Ashdown')).toMatchObject({
      hp: 12,
      temp: 3,
      conditions: [{ name: 'poisoned', rounds: null }],
    });
  });

  it("keeps a table saved before C4 at the table's values", () => {
    const text = withCombat('', [
      '',
      'Round 1 · Turn: Wren Ashdown',
      '',
      '| Init | Combatant | HP | AC | Conditions |',
      '| --- | --- | --- | --- | --- |',
      '| 15 | [[Wren Ashdown]] | 20/39 | 12 |  |',
    ]);
    const back = restore(readCombat(text)!, setUp([wren({ start: start({}) })], rolls(1)));
    expect(byId(back, 'Wren Ashdown').hp).toBe(20);
  });

  it('lists the player characters a change touched; Start touches none', () => {
    const f = fight();
    expect(playerChanges(f, damage(f, 'Wren Ashdown', 5).fight).map((c) => c.after.id)).toEqual([
      'Wren Ashdown',
    ]);
    expect(playerChanges(f, damage(f, 'Thug', 5).fight)).toEqual([]);
    expect(playerChanges(f, nextTurn(f))).toEqual([]);
    expect(playerChanges(f, addCondition(f, 'Wren Ashdown', 'prone', 1)).length).toBe(1);
    expect(playerChanges(null, f)).toEqual([]);
  });

  it("takes the note's values into the fight, and nothing when they are the same", () => {
    const f = addCondition(fight(), 'Wren Ashdown', 'poisoned', 2);
    const same = start({ hp_current: 31, conditions: ['poisoned'] });
    expect(adoptPlay(f, wrenPath, same)).toBe(f);
    expect(adoptPlay(f, 'Elsewhere.md', start({ hp_current: 1 }))).toBe(f);
    const next = adoptPlay(
      f,
      wrenPath,
      start({ hp_current: 20, conditions: ['poisoned', 'prone'] }),
    );
    expect(byId(next, 'Wren Ashdown')).toMatchObject({
      hp: 20,
      conditions: [
        { name: 'poisoned', rounds: 2 },
        { name: 'prone', rounds: null },
      ],
    });
    expect(byId(next, 'Thug')).toBe(byId(f, 'Thug'));
    expect(playerChanges(f, next).length).toBe(1);
  });
});

describe("the Battle tab's note writes (C4 review)", () => {
  const wrenPath = 'Party/Wren Ashdown.md';
  const start = (fm: Record<string, unknown>) => fighterStart(readPlay(fm).state, 39);
  const wren = (more: Partial<Fighter> = {}) =>
    fighter('Wren Ashdown', { side: 'party', pc: true, maxHp: 39, path: wrenPath, ...more });
  const key = (f: Fight) => noteKey(byId(f, 'Wren Ashdown'), 39);
  const fight = () =>
    begin(
      setInit(setUp([wren({ start: start({}) }), fighter('Thug')], rolls(8)), 'Wren Ashdown', 15),
    );

  it('writes damage and the heal back, and takes neither echo in', () => {
    const sync = new NoteSync();
    const f0 = fight();
    const hurt = damage(f0, 'Wren Ashdown', 5).fight;
    const healed = heal(hurt, 'Wren Ashdown', 5);
    expect(sync.write(wrenPath, key(hurt))).toBe(true);
    expect(sync.write(wrenPath, key(healed))).toBe(true);
    expect(sync.seen(wrenPath, key(hurt))).toBe(false);
    expect(sync.seen(wrenPath, key(healed))).toBe(false);
    // Nothing in flight: the note says what was written last, so writing it again is skipped.
    expect(sync.write(wrenPath, key(healed))).toBe(false);
  });

  it('keeps three failed death saves when the first echo comes after the third', () => {
    const sync = new NoteSync();
    let f = damage(fight(), 'Wren Ashdown', 39).fight;
    const keys: string[] = [];
    for (let i = 0; i < 3; i++) {
      f = deathSave(f, 'Wren Ashdown', false);
      keys.push(key(f));
      expect(sync.write(wrenPath, key(f))).toBe(true);
    }
    for (const k of keys) expect(sync.seen(wrenPath, k)).toBe(false);
    expect(byId(f, 'Wren Ashdown').saves.fail).toBe(3);
    // A late echo of the first value, after the third was echoed, is no longer in flight.
    expect(sync.seen(wrenPath, keys[2] ?? '')).toBe(true);
  });

  it('drops older values in flight with a newer echo, and adopts an outside edit', () => {
    const sync = new NoteSync();
    sync.write(wrenPath, 'a');
    sync.write(wrenPath, 'b');
    expect(sync.seen(wrenPath, 'b')).toBe(false);
    expect(sync.seen(wrenPath, 'a')).toBe(true);
    expect(sync.seen('Other.md', 'x')).toBe(true);
    // An outside edit is the baseline: the fight holding it does not write it back.
    expect(sync.write('Other.md', 'x')).toBe(false);
    // A write that changed nothing in the note sends no echo.
    sync.write(wrenPath, 'c');
    sync.settled(wrenPath, 'c', 'c', false);
    expect(sync.seen(wrenPath, 'c')).toBe(true);
  });

  it('forgets the last values for a new fight, and a failed write', () => {
    const sync = new NoteSync();
    expect(sync.write(wrenPath, 'a')).toBe(true);
    expect(sync.seen(wrenPath, 'a')).toBe(false);
    sync.forget();
    expect(sync.write(wrenPath, 'a')).toBe(true);
    // A new fight awaits no echo: a late one is the note's value, taken in (final review M1).
    sync.forget();
    expect(sync.seen(wrenPath, 'a')).toBe(true);
    expect(sync.write(wrenPath, 'b')).toBe(true);
    sync.failed(wrenPath, 'b');
    expect(sync.write(wrenPath, 'b')).toBe(true);
    sync.failed(wrenPath, 'b');
    // No echo comes for a failed write: an outside edit to that value is taken in.
    expect(sync.seen(wrenPath, 'b')).toBe(true);
  });

  it('writes and adopts only character notes, never an NPC note on the party side', () => {
    expect(characterStart({ type: 'character', hp_current: 20 }, 39)?.hp).toBe(20);
    expect(characterStart({ type: 'Character' }, 39)?.hp).toBe(39);
    expect(characterStart({ type: 'npc', hp_current: 3 }, 39)).toBeUndefined();
    expect(characterStart(undefined, 39)).toBeUndefined();
    const npc = fighter('Mira', { side: 'party', pc: true, path: 'NPCs/Mira.md', maxHp: 20 });
    const f = setUp([npc], rolls(1));
    expect(playerChanges(f, damage(f, 'Mira', 5).fight)).toEqual([]);
    expect(adoptPlay(f, 'NPCs/Mira.md', start({ hp_current: 1 }))).toBe(f);
  });

  it('writes a character listed twice once, for the first of it', () => {
    const f = setUp([wren({ start: start({}) }), wren({ start: start({}) })], rolls(1));
    const ids = f.combatants.map((c) => c.id);
    const next = f.combatants.reduce((g, c) => damage(g, c.id, 3).fight, f);
    expect(playerChanges(f, next).map((c) => c.after.id)).toEqual([ids[0]]);
  });

  it('reads back what it writes, so a written value causes no adopt', () => {
    let f = fight();
    f = addCondition(f, 'Wren Ashdown', 'Exhaustion 2', 3);
    f = addCondition(f, 'Wren Ashdown', 'exhaustion 7', null);
    f = addCondition(f, 'Wren Ashdown', 'poisoned', 2);
    f = setTemp(damage(f, 'Wren Ashdown', 50).fight, 'Wren Ashdown', 4);
    f = deathSave(f, 'Wren Ashdown', false);
    const c = byId(f, 'Wren Ashdown');
    const back = fighterStart(combatantPlay(readPlay({}).state, c), 39);
    expect(adoptPlay(f, wrenPath, back)).toBe(f);
    expect(back.conditions.map((k) => k.name)).toEqual(['poisoned', 'exhaustion 6']);
  });
});

describe('play state final review fixes', () => {
  const wrenPath = 'Party/Wren Ashdown.md';
  const start = (fm: Record<string, unknown>) => fighterStart(readPlay(fm).state, 39);
  const wren = (more: Partial<Fighter> = {}) =>
    fighter('Wren Ashdown', { side: 'party', pc: true, maxHp: 39, path: wrenPath, ...more });

  it('counts a character at exhaustion 6 as dead in the tracker, as on the sheet (M5)', () => {
    const f = setUp([wren({ start: start({ exhaustion: 6 }) })], rolls(1));
    expect(isDead(byId(f, 'Wren Ashdown'))).toBe(true);
    const tired = setUp([wren({ start: start({ exhaustion: 5 }) })], rolls(1));
    expect(isDead(byId(tired, 'Wren Ashdown'))).toBe(false);
  });

  it('takes known SRD conditions in case-insensitively, without duplicates (M11)', () => {
    const names = start({
      conditions: ['Poisoned', 'poisoned', 'PRONE', 'Grappled by the kraken'],
    }).conditions.map((k) => k.name);
    expect(names).toEqual(['poisoned', 'prone', 'Grappled by the kraken']);
  });

  it('bounds the values in flight: a new fight and an outside change clear them (M1)', () => {
    const sync = new NoteSync();
    // A write whose echo never comes as its own event.
    expect(sync.write(wrenPath, 'a')).toBe(true);
    expect(sync.seen(wrenPath, 'x')).toBe(true);
    // A later outside change to the same value is a real change.
    expect(sync.seen(wrenPath, 'a')).toBe(true);
    expect(sync.write(wrenPath, 'b')).toBe(true);
    sync.forget();
    expect(sync.seen(wrenPath, 'b')).toBe(true);
  });

  it('lets a write that left the note at other values come back as an outside change (M4)', () => {
    const sync = new NoteSync();
    expect(sync.write(wrenPath, 'a')).toBe(true);
    // The note took the diff but holds another field the fight does not know yet.
    sync.settled(wrenPath, 'a', 'a+prone', true);
    expect(sync.seen(wrenPath, 'a+prone')).toBe(true);
    // A write that the note already held stays known as the last value.
    expect(sync.write(wrenPath, 'c')).toBe(true);
    sync.settled(wrenPath, 'c', 'c', false);
    expect(sync.seen(wrenPath, 'c')).toBe(true);
    expect(sync.write(wrenPath, 'c')).toBe(false);
  });
});

describe('a row read back merged with its character note (E1 review I-A)', () => {
  const wrenPath = 'Party/Wren Ashdown.md';
  const values = (more: Partial<FightValues> = {}): FightValues => ({
    hp: 31,
    temp: 0,
    conditions: [],
    saves: { ok: 0, fail: 0 },
    ...more,
  });
  const was = setUp(
    [
      fighter('Wren Ashdown', {
        side: 'party',
        pc: true,
        maxHp: 39,
        path: wrenPath,
        start: values(),
      }),
      fighter('Thug'),
    ],
    rolls(5),
  );

  it("takes the note's value for a field the row kept, the row's for one it changed", () => {
    // The row is as the tab wrote it; the sheet changed the hit points.
    const kept = mergePlay(was, was, wrenPath, values({ hp: 20 }));
    expect(byId(kept, 'Wren Ashdown').hp).toBe(20);
    // The GM typed 25 in the row; the sheet laid Wren prone: both stay.
    const typed = damage(was, 'Wren Ashdown', 6).fight;
    const both = mergePlay(
      typed,
      was,
      wrenPath,
      values({ conditions: [{ name: 'prone', rounds: null }] }),
    );
    expect(byId(both, 'Wren Ashdown')).toMatchObject({
      hp: 25,
      conditions: [{ name: 'prone', rounds: null }],
    });
    // Rounds the row keeps for a condition the note still lists.
    const timed = addCondition(was, 'Wren Ashdown', 'prone', 2);
    const rounds = mergePlay(
      timed,
      timed,
      wrenPath,
      values({ conditions: [{ name: 'prone', rounds: null }] }),
    );
    expect(byId(rounds, 'Wren Ashdown').conditions).toEqual([{ name: 'prone', rounds: 2 }]);
    // Nothing to take: the same fight; a row the tab never wrote is the row's.
    expect(mergePlay(was, was, wrenPath, values())).toBe(was);
    expect(mergePlay(typed, null, wrenPath, values({ hp: 1 }))).toBe(typed);
  });
});

describe('a critical hit at 0 hit points (E1)', () => {
  const wren = (ok: number, fail = 0) =>
    setUp(
      [
        fighter('Wren Ashdown', {
          side: 'party',
          pc: true,
          maxHp: 39,
          start: { hp: 0, temp: 0, conditions: [], saves: { ok, fail } },
        }),
      ],
      rolls(1),
    );

  it('a critical hit on a downed character is two failures', () => {
    const once = damage(wren(1), 'Wren Ashdown', 3, true).fight;
    expect(byId(once, 'Wren Ashdown').saves).toEqual({ ok: 1, fail: 2 });
    const twice = damage(once, 'Wren Ashdown', 3, true).fight;
    expect(byId(twice, 'Wren Ashdown').saves).toEqual({ ok: 1, fail: 3 });
    expect(isDead(byId(twice, 'Wren Ashdown'))).toBe(true);
    expect(byId(damage(wren(1), 'Wren Ashdown', 3).fight, 'Wren Ashdown').saves).toEqual({
      ok: 1,
      fail: 1,
    });
    // A stable character starts the saves again, then takes two failures.
    expect(byId(damage(wren(3), 'Wren Ashdown', 3, true).fight, 'Wren Ashdown').saves).toEqual({
      ok: 0,
      fail: 2,
    });
    // A critical of at least the maximum kills at once.
    expect(isDead(byId(damage(wren(0), 'Wren Ashdown', 39, true).fight, 'Wren Ashdown'))).toBe(
      true,
    );
  });
});

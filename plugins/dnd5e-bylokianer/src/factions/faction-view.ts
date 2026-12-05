// What the faction view shows for one faction (or the Party / Unaffiliated) in a mode: its members
// with a ring where they deviate, the factions and characters its arrows reach, and every arrow —
// the faction's own values and each member's stances, own or inherited. Pure.

import type { FactionWorld, Mode, ResolvedEntity } from './model';
import { allStances, stance } from './stance';

export interface ViewMember {
  id: string;
  name: string;
  kind: 'character' | 'faction';
  notePath: string | null;
  /** States an own value that differs from the faction's stance towards the same target. */
  ring: boolean;
}

/** Something outside the frame an arrow reaches: a faction, a group of loose characters, a ghost. */
export interface ViewBox {
  id: string;
  name: string;
  kind: 'faction' | 'group' | 'ghost';
  notePath: string | null;
  /** Characters of this box that arrows reach (shown as small nodes beside it). */
  characters: { id: string; name: string; notePath: string | null }[];
}

export interface ViewArrow {
  id: string;
  /** The frame (the faction's id) or a member. */
  from: string;
  /** A box, a character beside a box, a member, or the frame. */
  to: string;
  value: number;
  why?: string;
  inherited: boolean;
  /** Name of the entity whose note holds the value. */
  sourceName: string;
  differs: boolean;
}

export interface FactionView {
  id: string;
  name: string;
  /** Null for the Party and Unaffiliated. */
  power: number | null;
  /** Enclosing factions, outermost first, for the breadcrumb. */
  parents: { id: string; name: string }[];
  members: ViewMember[];
  boxes: ViewBox[];
  arrows: ViewArrow[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function buildFactionView(world: FactionWorld, id: string, mode: Mode): FactionView | null {
  const faction = world.entities.get(id);
  if (faction === undefined || faction.kind !== 'faction') return null;
  const memberEntities = [...world.entities.values()].filter((e) => e.parent === id && !e.pseudo);
  const memberIds = new Set(memberEntities.map((m) => m.id));
  const inside = (target: string) => target === id || memberIds.has(target);

  const arrows: ViewArrow[] = [];
  if (!faction.pseudo) {
    for (const [to, found] of allStances(world, id, mode)) {
      if (!found.inherited) arrows.push(viewArrow(world, mode, id, to, found));
    }
  }
  const members = memberEntities
    .map((m) => viewMember(world, mode, { id, pseudo: faction.pseudo }, m, arrows))
    .sort((a, b) => (a.kind === b.kind ? byName(a, b) : a.kind === 'character' ? -1 : 1));

  return {
    id,
    name: faction.name,
    power: faction.pseudo ? null : faction.power,
    parents: viewParents(world, faction),
    members,
    boxes: viewBoxes(world, arrows, inside),
    arrows,
  };
}

type Found = NonNullable<ReturnType<typeof stance>>;

/** Enclosing factions, outermost first; stops at a pseudo-faction or a loop. */
function viewParents(world: FactionWorld, faction: ResolvedEntity): { id: string; name: string }[] {
  const parents: { id: string; name: string }[] = [];
  for (let p = faction.parent; p !== null;) {
    const parent = world.entities.get(p);
    if (parent === undefined || parent.pseudo || parents.some((x) => x.id === p)) break;
    parents.unshift({ id: parent.id, name: parent.name });
    p = parent.parent;
  }
  return parents;
}

/** One arrow; in True mode it says whether the public value differs. */
function viewArrow(
  world: FactionWorld,
  mode: Mode,
  from: string,
  to: string,
  found: Found,
): ViewArrow {
  const source = world.entities.get(found.source);
  const publicValue = mode === 'true' ? stance(world, from, to, 'public')?.value : null;
  return {
    id: `${from}→${to}`,
    from,
    to,
    value: found.value,
    ...(found.why !== undefined && { why: found.why }),
    inherited: found.inherited,
    sourceName: source?.name ?? '',
    differs: mode === 'true' && publicValue !== found.value,
  };
}

/** A member with its arrows (added to `arrows`); ringed when an own value differs from the faction's. */
function viewMember(
  world: FactionWorld,
  mode: Mode,
  frame: { id: string; pseudo: boolean },
  m: ResolvedEntity,
  arrows: ViewArrow[],
): ViewMember {
  let ring = false;
  for (const [to, found] of allStances(world, m.id, mode)) {
    arrows.push(viewArrow(world, mode, m.id, to, found));
    if (found.inherited || frame.pseudo) continue;
    const line = stance(world, frame.id, to, mode);
    if (line !== null && line.value !== found.value) ring = true;
  }
  return { id: m.id, name: m.name, kind: m.kind, notePath: m.notePath, ring };
}

/** Boxes for whatever the arrows reach outside the frame, by name. */
function viewBoxes(
  world: FactionWorld,
  arrows: readonly ViewArrow[],
  inside: (target: string) => boolean,
): ViewBox[] {
  const boxes = new Map<string, ViewBox>();
  const box = (boxId: string): ViewBox | undefined => {
    const existing = boxes.get(boxId);
    if (existing !== undefined) return existing;
    const created = newBox(world, boxId);
    if (created !== undefined) boxes.set(boxId, created);
    return created;
  };
  for (const arrow of arrows) {
    if (inside(arrow.to)) continue;
    const target = world.entities.get(arrow.to);
    if (target?.kind === 'character') {
      const home = target.parent === null || inside(target.parent) ? undefined : box(target.parent);
      if (home !== undefined && !home.characters.some((c) => c.id === target.id)) {
        home.characters.push({ id: target.id, name: target.name, notePath: target.notePath });
      }
    } else {
      box(arrow.to);
    }
  }
  return [...boxes.values()].sort(byName);
}

/** A ghost for an unknown target (`?name`), a box for a faction or group, else none. */
function newBox(world: FactionWorld, boxId: string): ViewBox | undefined {
  if (boxId.startsWith('?')) {
    return { id: boxId, name: boxId.slice(1), kind: 'ghost', notePath: null, characters: [] };
  }
  const entity = world.entities.get(boxId);
  if (entity === undefined || entity.kind !== 'faction') return undefined;
  return {
    id: boxId,
    name: entity.name,
    kind: entity.pseudo ? 'group' : 'faction',
    notePath: entity.notePath,
    characters: [],
  };
}

/** A member chip in its row; `linked` when it shares an arrow with its left neighbour. */
export interface ChipSlot {
  member: ViewMember;
  linked: boolean;
}

/**
 * The members in rows of at most `columns`. Members with an arrow between them (own values) are
 * placed side by side where the order allows, and marked, so the drawing leaves room for the arrow.
 */
export function memberRows(view: FactionView, columns: number): ChipSlot[][] {
  const ids = new Set(view.members.map((m) => m.id));
  const links = new Set<string>();
  for (const a of view.arrows) {
    if (a.inherited || !ids.has(a.from) || !ids.has(a.to)) continue;
    links.add(`${a.from}→${a.to}`);
    links.add(`${a.to}→${a.from}`);
  }
  const ordered: ViewMember[] = [];
  const placed = new Set<string>();
  for (const first of view.members) {
    // Follow a chain of linked members from each one not yet placed.
    for (let m: ViewMember | undefined = first; m !== undefined && !placed.has(m.id);) {
      ordered.push(m);
      placed.add(m.id);
      const from: ViewMember = m;
      m = view.members.find((n) => !placed.has(n.id) && links.has(`${from.id}→${n.id}`));
    }
  }
  const rows: ChipSlot[][] = [];
  ordered.forEach((member, i) => {
    if (i % columns === 0) rows.push([]);
    const previous = i % columns === 0 ? undefined : ordered[i - 1];
    rows[rows.length - 1]?.push({
      member,
      linked: previous !== undefined && links.has(`${previous.id}→${member.id}`),
    });
  });
  return rows;
}

// The SRD's conditions by their ids, as the Battle tab and the sheet offer them.

export const CONDITIONS = [
  'blinded',
  'charmed',
  'deafened',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
] as const;

/** The SRD id of a condition named in any case (`Poisoned`), or null for any other name. */
export function srdCondition(name: string): (typeof CONDITIONS)[number] | null {
  const key = name.trim().toLowerCase();
  return CONDITIONS.find((c) => c === key) ?? null;
}

// What the Battle tab wrote to each character note and is still waiting to see come back. Obsidian
// reports every write as a change of the note, a moment later; a change that equals a value still
// in flight is the echo of an own write and is not taken into the fight, any other is an outside
// change (the sheet, a hand edit) and is. Pure; values are compared as `noteKey` strings.

interface Note {
  /** The value the fight last wrote or took in. */
  last: string | null;
  /** Written values not yet seen back, oldest first. */
  flight: string[];
}

export class NoteSync {
  private readonly notes = new Map<string, Note>();

  private at(path: string): Note {
    let note = this.notes.get(path);
    if (note === undefined) {
      note = { last: null, flight: [] };
      this.notes.set(path, note);
    }
    return note;
  }

  /** Whether a value must be written: not when it is the last one; else it goes in flight. */
  write(path: string, key: string): boolean {
    const note = this.at(path);
    if (note.last === key) return false;
    note.last = key;
    note.flight.push(key);
    return true;
  }

  /** A new fight: no value is known to be in a note any more; writes in flight stay. */
  forget(): void {
    for (const note of this.notes.values()) note.last = null;
  }

  /** A write that failed: no echo comes, and the note may not hold the value. */
  failed(path: string, key: string): void {
    const note = this.at(path);
    this.unchanged(path, key);
    if (note.last === key) note.last = null;
  }

  /** A write that changed nothing in the note: no echo comes for it. */
  unchanged(path: string, key: string): void {
    const note = this.at(path);
    const at = note.flight.lastIndexOf(key);
    if (at !== -1) note.flight.splice(at, 1);
  }

  /**
   * The note's value now; true when it is an outside change to take in, which becomes the last
   * value. An echo drops itself and every older value in flight.
   */
  seen(path: string, key: string): boolean {
    const note = this.at(path);
    const at = note.flight.lastIndexOf(key);
    if (at !== -1) {
      note.flight.splice(0, at + 1);
      return false;
    }
    note.last = key;
    return true;
  }
}

// What the Battle tab wrote to each character note and is still waiting to see come back. Obsidian
// reports every write as a change of the note, a moment later; a change that equals a value still
// in flight is the echo of an own write and is not taken into the fight, any other is an outside
// change (the sheet, a hand edit) and is. Values in flight are bounded: an outside change and a
// new fight drop them all, so an echo that never came cannot swallow a later real change. Pure;
// values are compared as `noteKey` strings.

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

  /** The value the note was last written or seen with, or null when that is not known. */
  known(path: string): string | null {
    return this.notes.get(path)?.last ?? null;
  }

  /** Whether a value is a write still in flight (an echo), without letting it go. */
  echo(path: string, key: string): boolean {
    return (this.notes.get(path)?.flight ?? []).includes(key);
  }

  /** Whether any write to the note is still in flight. */
  pending(path: string): boolean {
    return (this.notes.get(path)?.flight.length ?? 0) > 0;
  }

  /** A new fight: nothing is known about the notes any more, and no echo is awaited. */
  forget(): void {
    this.notes.clear();
  }

  /** A write that failed: no echo comes, and the note may not hold the value. */
  failed(path: string, key: string): void {
    const note = this.at(path);
    this.drop(note, key);
    if (note.last === key) note.last = null;
  }

  /**
   * A write done: `sent` the value written, `now` the note's value after it (`changed` false when
   * the write changed nothing). Only a write that left the note at exactly `sent` echoes as one; a
   * note that holds more (an outside change the fight has not seen) comes back as an outside
   * change, and a write that changed nothing sends no echo at all.
   */
  settled(path: string, sent: string, now: string, changed: boolean): void {
    const note = this.at(path);
    if (changed && now === sent) return;
    this.drop(note, sent);
    if (note.last === sent) note.last = now;
  }

  /**
   * The note's value now; true when it is an outside change to take in, which becomes the last
   * value and drops every value in flight (all older than it). An echo drops itself and every
   * older value in flight.
   */
  seen(path: string, key: string): boolean {
    const note = this.at(path);
    const at = note.flight.lastIndexOf(key);
    if (at !== -1) {
      note.flight.splice(0, at + 1);
      return false;
    }
    note.flight = [];
    note.last = key;
    return true;
  }

  private drop(note: Note, key: string): void {
    const at = note.flight.lastIndexOf(key);
    if (at !== -1) note.flight.splice(at, 1);
  }
}

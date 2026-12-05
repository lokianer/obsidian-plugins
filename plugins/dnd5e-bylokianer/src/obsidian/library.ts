// The GM's library notes: every note with `type: library` and a `source:` book key, cut into its
// `##` sections, scanned on first use and afterwards read again one note at a time when its metadata
// changed. Listeners (the Spellbook, the Monster Manual) hear about each change.

import type { Plugin, TFile } from 'obsidian';

import { typeOf } from '../campaign/scope';
import { isBookKey } from '../catalogue/books';
import { librarySections } from '../catalogue/library';
import type { LibrarySection } from '../catalogue/merge';
import { VaultIndex } from './vault-index';

type Sections = ReadonlyMap<string, LibrarySection>;

export class Library extends VaultIndex<Sections> {
  private merged: Sections = new Map();
  private mergedFrom: readonly Sections[] | null = null;

  constructor(plugin: Plugin) {
    super(plugin, (a, b) => JSON.stringify([...a]) === JSON.stringify([...b]));
  }

  /** Every section of every library note, keyed `<book>/<slug>`. */
  get sections(): Sections {
    void this.ensureLoaded();
    const notes = this.index.values();
    if (notes !== this.mergedFrom) {
      this.merged = new Map(notes.flatMap((note) => [...note]));
      this.mergedFrom = notes;
    }
    return this.merged;
  }

  protected async read(file: TFile): Promise<Sections | null> {
    const frontmatter = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
    const source: unknown = frontmatter?.source;
    if (typeOf(frontmatter) !== 'library' || !isBookKey(source)) return null;
    return librarySections(source, await this.plugin.app.vault.cachedRead(file));
  }
}

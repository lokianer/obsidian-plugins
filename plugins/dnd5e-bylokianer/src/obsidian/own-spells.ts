// Own spells from the vault: every note with `type: spell`, scanned on first use and afterwards read
// again one note at a time when its metadata changed. Listeners (the spellbook) hear about each change.

import type { TFile } from 'obsidian';

import { typeOf } from '../campaign/scope';
import type { SrdSpell } from '../spells/model';
import { parseOwnSpell } from '../spells/own';
import { VaultIndex } from './vault-index';

export class OwnSpells extends VaultIndex<SrdSpell> {
  get list(): readonly SrdSpell[] {
    void this.ensureLoaded();
    return this.index.values();
  }

  protected async read(file: TFile): Promise<SrdSpell | null> {
    const { vault, metadataCache } = this.plugin.app;
    const cache = metadataCache.getFileCache(file);
    if (typeOf(cache?.frontmatter) !== 'spell') return null;
    const lines = (await vault.cachedRead(file)).split('\n');
    const end = cache?.frontmatterPosition?.end.line;
    return parseOwnSpell({
      path: file.path,
      basename: file.basename,
      frontmatter: cache?.frontmatter,
      body: lines.slice(end === undefined ? 0 : end + 1).join('\n'),
    });
  }
}

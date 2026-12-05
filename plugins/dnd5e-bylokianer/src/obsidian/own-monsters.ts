// Own monsters from the vault: every note with `type: monster` and a stat block, scanned on first use
// and afterwards read again one note at a time when its metadata changed. Listeners (the Monster
// Manual) hear about each change.

import { parseYaml, type TFile } from 'obsidian';

import { typeOf } from '../campaign/scope';
import type { SrdMonster } from '../monsters/model';
import { ownMonster } from '../monsters/own';
import { findStatblocks, parseStatblock } from '../npc/statblock';
import { VaultIndex } from './vault-index';

export class OwnMonsters extends VaultIndex<SrdMonster> {
  get list(): readonly SrdMonster[] {
    void this.ensureLoaded();
    return this.index.values();
  }

  protected async read(file: TFile): Promise<SrdMonster | null> {
    const { vault, metadataCache } = this.plugin.app;
    if (typeOf(metadataCache.getFileCache(file)?.frontmatter) !== 'monster') return null;
    const found = findStatblocks(await vault.cachedRead(file))[0];
    if (found === undefined) return null;
    let data: unknown;
    try {
      data = parseYaml(found.source);
    } catch {
      return null;
    }
    return ownMonster(file.path, parseStatblock(data), found.source);
  }
}

// The adapter's read side: a Markdown note with its cached frontmatter, as the core expects.

import type { App, CachedMetadata, TFile } from 'obsidian';

import { hasFrontmatterContent } from '../frontmatter';
import type { NoteInput } from '../types';

/** The cache knows of a block (its position, or a leading yaml section) but holds no values. */
function mayBeBroken(cache: CachedMetadata | null): boolean {
  return (
    cache !== null &&
    cache.frontmatter === undefined &&
    (cache.frontmatterPosition !== undefined || cache.sections?.[0]?.type === 'yaml')
  );
}

/** A note with its cached frontmatter; its text is read only when that frontmatter may be broken. */
export async function noteInput(app: App, file: TFile): Promise<NoteInput> {
  const cache = app.metadataCache.getFileCache(file);
  const note: NoteInput = { path: file.path, frontmatter: cache?.frontmatter };
  // Only these few notes are read: an empty block parses to nothing too and is fine.
  if (mayBeBroken(cache) && hasFrontmatterContent(await app.vault.cachedRead(file))) {
    note.frontmatterBroken = true;
  }
  return note;
}

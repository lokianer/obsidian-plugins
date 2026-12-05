// Reads examples/vault from disk the way the Obsidian adapter would hand it to the pure modules,
// with the notes of test/fixtures/vault laid over it: notes whose frontmatter is broken on purpose,
// kept out of the example vault so that it stays clean to play with in Obsidian.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parse } from 'yaml';

import { frontmatterBody, hasFrontmatterContent } from '../src/frontmatter';
import type { FactionWorld } from '../src/factions/model';
import type { NoteInput } from '../src/types';

// Paths, not URLs: in the happy-dom tests the global URL is happy-dom's own.
const vaultRoot = join(import.meta.dirname, '../../../examples/vault');
const fixtureRoot = join(import.meta.dirname, 'fixtures/vault');

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.obsidian' || entry.name === '.trash') {
      return [];
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return markdownFiles(full);
    }
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

/** The frontmatter between the first two `---` lines, parsed; undefined when absent or broken. */
export function frontmatterOf(text: string): Record<string, unknown> | undefined {
  const body = frontmatterBody(text);
  if (body === null) {
    return undefined;
  }
  try {
    const data: unknown = parse(body);
    return data !== null && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** A note as the adapter hands it over: broken only when its block holds YAML that fails. */
export function noteFromText(path: string, text: string): NoteInput {
  const frontmatter = frontmatterOf(text);
  return frontmatter === undefined && hasFrontmatterContent(text)
    ? { path, frontmatter, frontmatterBroken: true }
    : { path, frontmatter };
}

let cache: NoteInput[] | undefined;

function notesUnder(root: string): NoteInput[] {
  return markdownFiles(root).map((file) =>
    noteFromText(relative(root, file).split(sep).join('/'), readFileSync(file, 'utf8')),
  );
}

/** Every note of the example vault and the fixtures, with vault-relative POSIX paths. */
export function loadExampleVault(): NoteInput[] {
  cache ??= [...notesUnder(vaultRoot), ...notesUnder(fixtureRoot)].sort((a, b) =>
    a.path < b.path ? -1 : 1,
  );
  return cache;
}

/** The text of one note of the example vault or the fixtures, by its vault path. */
export function readExampleNote(path: string): string {
  const fixture = join(fixtureRoot, ...path.split('/'));
  return readFileSync(existsSync(fixture) ? fixture : join(vaultRoot, ...path.split('/')), 'utf8');
}

// The characterisation tests (code quality Q2) read a frozen copy of some example notes, taken on
// 2026-12-05, so that new example notes or edits to them do not change what those tests pin.
// Never edit these copies to follow the example vault; a test that needs another note gets its own.
const frozenRoot = join(import.meta.dirname, 'fixtures/frozen');

let frozen: NoteInput[] | undefined;

/** Every note of the frozen copy, with vault-relative POSIX paths, sorted. */
export function loadFrozenVault(): NoteInput[] {
  frozen ??= notesUnder(frozenRoot).sort((a, b) => (a.path < b.path ? -1 : 1));
  return frozen;
}

/** The text of one note of the frozen copy, by its vault path. */
export function readFrozenNote(path: string): string {
  return readFileSync(join(frozenRoot, ...path.split('/')), 'utf8');
}

/** The same world with every secret relation gone: Public views must not tell them apart. */
export function withoutSecrets(world: FactionWorld): FactionWorld {
  return {
    ...world,
    entities: new Map(
      [...world.entities].map(([id, e]) => [id, { ...e, secretRelations: new Map() }]),
    ),
  };
}

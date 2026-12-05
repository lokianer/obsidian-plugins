// The faction world, built once and rebuilt only when a note the world reads really changed: its
// frontmatter, whether that is broken, or the note came, went or moved. A body edit, a keystroke in
// any note, rebuilds nothing. Each note's input is cached per path; a change re-reads only that note.
// Listeners hear about each rebuild.

import { debounce, type Plugin, type TFile } from 'obsidian';

import type { FactionWorld } from '../factions/model';
import { noteInputChanged } from '../factions/note-inputs';
import { buildWorld } from '../factions/world';
import type { NoteInput } from '../types';
import { noteInput } from './notes';
import { VaultIndex } from './vault-index';

const REBUILD_DELAY = 250;

/** Every Markdown note's input to the world, by path. */
class NoteInputs extends VaultIndex<NoteInput> {
  constructor(plugin: Plugin) {
    super(plugin, (a, b) => !noteInputChanged(a, b));
  }

  protected read(file: TFile): Promise<NoteInput> {
    return noteInput(this.plugin.app, file);
  }

  get list(): readonly NoteInput[] {
    return this.index.values();
  }
}

export class WorldCache {
  private world: FactionWorld | null = null;
  private first: Promise<FactionWorld> | null = null;
  private readonly notes: NoteInputs;
  private readonly listeners = new Set<(world: FactionWorld) => void>();
  private readonly schedule = debounce(() => this.build(), REBUILD_DELAY, true);

  constructor(plugin: Plugin) {
    this.notes = new NoteInputs(plugin);
    // During the first scan the world is not built yet; the first build sees what the scan saw.
    this.notes.onChange(() => {
      if (this.world !== null) this.schedule();
    });
    // A build that started before Obsidian had read every note's frontmatter may have missed some:
    // the first `resolved` scans once more. Later ones follow every edit and add nothing.
    let resolved = false;
    plugin.registerEvent(
      plugin.app.metadataCache.on('resolved', () => {
        if (resolved) return;
        resolved = true;
        if (this.first !== null || this.world !== null) void this.notes.reload();
      }),
    );
  }

  /** The last world built, or null before the first build. */
  get current(): FactionWorld | null {
    return this.world;
  }

  /** The current world, building it first if there is none yet. */
  get(): Promise<FactionWorld> {
    if (this.world !== null) return Promise.resolve(this.world);
    this.first ??= this.notes
      .ensureLoaded()
      .then(() => this.world ?? this.build())
      .catch((error: unknown) => {
        this.first = null;
        throw error;
      });
    return this.first;
  }

  onChange(listener: (world: FactionWorld) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Reads every note again and builds the world from scratch. */
  async rebuild(): Promise<FactionWorld> {
    await this.notes.reload();
    return this.build();
  }

  private build(): FactionWorld {
    this.schedule.cancel();
    const world = buildWorld(this.notes.list);
    this.world = world;
    for (const listener of this.listeners) {
      listener(world);
    }
    return world;
  }
}

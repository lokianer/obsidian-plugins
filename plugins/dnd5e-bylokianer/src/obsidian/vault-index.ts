// A cache derived from the vault, one value per note: the first full scan runs on first use, after
// that a changed, deleted or renamed note touches only its own entry. Listeners hear about a change
// only when a value really changed. Own spells, own monsters and the library notes build on it.

import type { Plugin, TFile } from 'obsidian';

import { FileIndex } from '../file-index';

export abstract class VaultIndex<T> {
  protected readonly index: FileIndex<T>;
  private readonly listeners = new Set<() => void>();
  /** The newest full scan; null until the first use. */
  private scan: Promise<void> | null = null;
  private scans = 0;
  /** Paths touched while a scan runs, read again once it lands; null when no scan runs. */
  private pending: Set<string> | null = null;
  /** The newest read per path, so an older read landing late is dropped. */
  private readonly reads = new Map<string, number>();
  private readCount = 0;

  constructor(
    protected readonly plugin: Plugin,
    equal?: (a: T, b: T) => boolean,
  ) {
    this.index = new FileIndex(equal);
    const { app } = plugin;
    plugin.registerEvent(app.metadataCache.on('changed', (file) => this.touch(file.path)));
    plugin.registerEvent(app.metadataCache.on('deleted', (file) => this.touch(file.path)));
    plugin.registerEvent(
      app.vault.on('rename', (file, oldPath) => {
        if (this.pending === null && this.scan !== null && this.index.rename(oldPath, file.path)) {
          this.notify();
        }
        this.touch(oldPath);
        // The value may carry its path (an own spell's index), so the note is read again.
        this.touch(file.path);
      }),
    );
  }

  /** The note's value, or null when it does not belong to this cache. */
  protected abstract read(file: TFile): Promise<T | null>;

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Starts the first full scan unless one ran; resolves when the newest scan has landed. */
  ensureLoaded(): Promise<void> {
    return this.scan ?? this.reload();
  }

  /** A full scan of the vault; of overlapping scans only the newest lands. */
  reload(): Promise<void> {
    this.pending ??= new Set();
    this.scan = this.scanAll(++this.scans);
    return this.scan;
  }

  private async scanAll(run: number): Promise<void> {
    const entries: [string, T][] = [];
    for (const file of this.plugin.app.vault.getMarkdownFiles()) {
      const value = await this.read(file);
      if (value !== null) entries.push([file.path, value]);
    }
    if (run !== this.scans) return this.scan ?? undefined;
    const touched = this.pending ?? new Set<string>();
    this.pending = null;
    if (this.index.reset(entries)) this.notify();
    await Promise.all([...touched].map((path) => this.refresh(path)));
  }

  /** A note changed, vanished or moved: before the first scan nothing to do (the scan sees it). */
  private touch(path: string): void {
    if (this.pending !== null) this.pending.add(path);
    else if (this.scan !== null) void this.refresh(path);
  }

  private async refresh(path: string): Promise<void> {
    const read = ++this.readCount;
    this.reads.set(path, read);
    const file = this.plugin.app.vault.getFileByPath(path);
    const value = file === null || file.extension !== 'md' ? null : await this.read(file);
    if (this.reads.get(path) !== read) return;
    this.reads.delete(path);
    // A scan started meanwhile: it reads the note again once it lands.
    if (this.pending !== null) this.pending.add(path);
    else if (this.index.set(path, value)) this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

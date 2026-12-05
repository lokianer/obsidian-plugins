// waitForIndex: resolves when the note is indexed or after the timeout, and takes its listener off
// the cache exactly once either way.

import type { MetadataCache } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForIndex } from '../src/obsidian/wait-for-index';

function fakeCache() {
  const ref = { id: 'ref' };
  let handler: ((file: { path: string }) => void) | null = null;
  const offrefs: unknown[] = [];
  const cache = {
    on: (_name: string, fn: (file: { path: string }) => void) => {
      handler = fn;
      return ref;
    },
    offref: (r: unknown) => offrefs.push(r),
  } as unknown as Pick<MetadataCache, 'on' | 'offref'>;
  return {
    cache,
    ref,
    offrefs,
    fire: (file: { path: string }) => handler?.(file),
  };
}

describe('waitForIndex', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('removes its listener when the note is indexed', async () => {
    const f = fakeCache();
    const p = waitForIndex(f.cache, 'A.md', 2000, () => undefined);
    f.fire({ path: 'B.md' });
    expect(f.offrefs).toEqual([]);
    f.fire({ path: 'A.md' });
    await p;
    expect(f.offrefs).toEqual([f.ref]);
  });

  it('removes its listener when it times out', async () => {
    const f = fakeCache();
    const p = waitForIndex(f.cache, 'A.md', 2000, () => undefined);
    vi.advanceTimersByTime(2000);
    await p;
    expect(f.offrefs).toEqual([f.ref]);
  });

  it('ends on unload: listener removed, timer cleared, nothing runs afterwards', () => {
    const f = fakeCache();
    let unload: () => void = () => undefined;
    let settled = false;
    void waitForIndex(f.cache, 'A.md', 2000, (cb) => (unload = cb)).then(() => (settled = true));
    unload();
    expect(f.offrefs).toEqual([f.ref]);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    f.fire({ path: 'A.md' });
    expect(f.offrefs.length).toBe(1);
    expect(settled).toBe(false);
  });

  it('removes it once when both happen', async () => {
    const f = fakeCache();
    const p = waitForIndex(f.cache, 'A.md', 2000, () => undefined);
    vi.advanceTimersByTime(2000);
    f.fire({ path: 'A.md' });
    await p;
    expect(f.offrefs.length).toBe(1);
  });
});

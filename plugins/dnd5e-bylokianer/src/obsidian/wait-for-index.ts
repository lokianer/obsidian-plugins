// Waits until the metadata cache has indexed a note, at most `timeoutMs`; the listener comes off
// the cache exactly once, whichever of the two ends the wait.

import type { MetadataCache } from 'obsidian';

export function waitForIndex(
  cache: Pick<MetadataCache, 'on' | 'offref'>,
  path: string,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      cache.offref(ref);
      resolve();
    };
    const ref = cache.on('changed', (file) => {
      if (file.path === path) done();
    });
    const timer = window.setTimeout(done, timeoutMs);
  });
}

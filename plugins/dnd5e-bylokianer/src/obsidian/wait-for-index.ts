// Waits until the metadata cache has indexed a note, at most `timeoutMs`; the listener comes off
// the cache exactly once, whichever of the two ends the wait. `register` hands the cleanup to the
// plugin's lifetime (`plugin.register`), so an unload ends the wait without resolving it.

import type { MetadataCache } from 'obsidian';

export function waitForIndex(
  cache: Pick<MetadataCache, 'on' | 'offref'>,
  path: string,
  timeoutMs: number,
  register: (cleanup: () => void) => void,
): Promise<void> {
  return new Promise<void>((resolve) => {
    let finished = false;
    const stop = () => {
      if (finished) return false;
      finished = true;
      window.clearTimeout(timer);
      cache.offref(ref);
      return true;
    };
    const done = () => {
      if (stop()) resolve();
    };
    register(stop);
    const ref = cache.on('changed', (file) => {
      if (file.path === path) done();
    });
    const timer = window.setTimeout(done, timeoutMs);
  });
}

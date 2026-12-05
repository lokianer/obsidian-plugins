// Loading the plugin parses none of its data: every data set is parsed on first use (performance
// phase P1). A data accessor called at a module's top level would fail this test.

import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('importing the plugin', () => {
  it('parses no data, in the plugin or in the rules package', async () => {
    vi.resetModules();
    const parse = vi.spyOn(JSON, 'parse');
    const rules = await import('@obsidian-plugins/rules');
    // The book data sets (C6) are there and parsed on first call only, like the SRD's.
    expect([typeof rules.phb24, typeof rules.frhof]).toEqual(['function', 'function']);
    await import('../src/catalogue/data');
    await import('../src/monsters/data');
    await import('../src/spells/data');
    await import('../src/main');
    expect(parse.mock.calls.map(([text]) => String(text).slice(0, 40))).toEqual([]);
  });
});

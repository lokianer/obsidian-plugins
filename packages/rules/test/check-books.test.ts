// The check of cleaned book records before they become data (C6). Every string here is invented.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { recordProblems, sharedRun } from '../scripts/check-books.mjs';

const script = fileURLToPath(new URL('../scripts/check-books.mjs', import.meta.url));

/** The invented private text of an invented book. */
const source = 'At dusk the lantern burns with a pale and silent light over the marsh.';

const feat = (summary: string, extra: Record<string, unknown> = {}) => ({
  id: 'gloom-lantern',
  rules: '2024',
  name: { en: 'Gloom Lantern' },
  source: 'fixture-book',
  summary: { en: summary, de: 'Eine erfundene Zusammenfassung.' },
  category: 'general',
  repeatable: false,
  features: [
    {
      id: 'gloom-lantern',
      name: { en: 'Gloom Lantern' },
      level: 1,
      text: { en: 'You carry a made-up light.', de: 'Du trägst ein erfundenes Licht.' },
      grants: [],
      choices: [],
    },
  ],
  ...extra,
});

describe('the book record check', () => {
  it('finds a run of eight words shared with the private text, not one of seven', () => {
    expect(sharedRun('Your lantern burns with a pale and silent light tonight.', source)).toBe(
      'lantern burns with a pale and silent light',
    );
    expect(sharedRun('Your lantern burns with a pale and silent glow tonight.', source)).toBe(null);
  });

  it('reports a summary copying the private text and passes one in own words', () => {
    expect(recordProblems(feat('The lantern burns with a pale and silent light.'), source)).toEqual(
      ['gloom-lantern summary.en copies "the lantern burns with a pale and silent"'],
    );
    expect(recordProblems(feat('A lamp that glows faintly when you rest.'), source)).toEqual([]);
  });

  it('reports an empty or long text, a TODO and a missing English name', () => {
    const record = feat('x'.repeat(401), { prerequisite: 'TODO' });
    record.summary.de = ' ';
    record.features[0]!.name = { en: '' };
    record.features[0]!.grants = [{ kind: 'speed', value: 'TODO' }] as never[];
    expect(recordProblems(record, source)).toEqual([
      'gloom-lantern summary.en 401 chars',
      'gloom-lantern summary.de empty',
      'gloom-lantern gloom-lantern: no English name',
      'gloom-lantern: "TODO" at features[0].grants[0].value',
      'gloom-lantern: "TODO" at prerequisite',
    ]);
  });

  it('refuses a work dir inside the repository', () => {
    const run = spawnSync(
      process.execPath,
      [script, fileURLToPath(new URL('.', import.meta.url)), 'phb24'],
      {
        encoding: 'utf8',
      },
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('refusing to read book text inside the repository');
  });
});

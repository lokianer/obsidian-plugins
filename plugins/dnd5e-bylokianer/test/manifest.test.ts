import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const read = <T>(name: string): T => JSON.parse(readFileSync(join(root, name), 'utf8')) as T;

const manifest = read<{
  id: string;
  version: string;
  minAppVersion: string;
  description: string;
}>('manifest.json');
const versions = read<Record<string, string>>('versions.json');
const pkg = read<{ version: string; description: string }>('package.json');

describe('manifest', () => {
  it('has a description the directory accepts', () => {
    const d = manifest.description;
    expect(d.length).toBeLessThanOrEqual(250);
    expect(d.endsWith('.')).toBe(true);
    expect(d).not.toMatch(/^this (is )?(a )?plugin/i);
    expect(d).toMatch(/^(Run|Manage|Build|Track|Plan|Keep)\b/);
    expect(d).not.toMatch(/[\p{Extended_Pictographic}:]/u);
  });

  it('has no obsidian in its id and a semver version', () => {
    expect(manifest.id).not.toMatch(/obsidian/i);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('lists its version in versions.json with its minAppVersion', () => {
    expect(versions[manifest.version]).toBe(manifest.minAppVersion);
  });

  it('keeps package.json in step', () => {
    expect(pkg.version).toBe(manifest.version);
    expect(pkg.description).toBe(manifest.description);
  });
});

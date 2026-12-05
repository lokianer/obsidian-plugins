import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { install, installTarget } from '../scripts/install-vault.mjs';

let tmp: string;
let pluginDir: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'dnd5e-'));
  pluginDir = join(tmp, 'plugin');
  mkdirSync(pluginDir);
  writeFileSync(join(pluginDir, 'main.js'), 'main');
  writeFileSync(join(pluginDir, 'manifest.json'), '{"id":"dnd5e-bylokianer"}');
  writeFileSync(join(pluginDir, 'styles.css'), 'styles');
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe('install into a vault', () => {
  it('resolves a relative path against INIT_CWD, where pnpm was started', () => {
    mkdirSync(join(tmp, 'rel', '.obsidian'), { recursive: true });
    const before = process.env.INIT_CWD;
    process.env.INIT_CWD = tmp;
    try {
      expect(install(pluginDir, 'rel')).toHaveLength(3);
    } finally {
      if (before === undefined) delete process.env.INIT_CWD;
      else process.env.INIT_CWD = before;
    }
    expect(existsSync(join(tmp, 'rel/.obsidian/plugins/dnd5e-bylokianer/main.js'))).toBe(true);
  });

  it('takes the folder name from the manifest id', () => {
    writeFileSync(join(pluginDir, 'manifest.json'), '{"id":"other-id"}');
    const vault = join(tmp, 'vault');
    mkdirSync(join(vault, '.obsidian'), { recursive: true });
    install(pluginDir, vault);
    expect(existsSync(join(vault, '.obsidian/plugins/other-id/main.js'))).toBe(true);
  });

  it.each(['styles.css', 'manifest.json'])(
    'refuses when %s is missing, writing nothing',
    (file) => {
      const vault = join(tmp, 'vault');
      mkdirSync(join(vault, '.obsidian'), { recursive: true });
      rmSync(join(pluginDir, file));
      expect(() => install(pluginDir, vault)).toThrow(file);
      expect(existsSync(join(vault, '.obsidian', 'plugins'))).toBe(false);
    },
  );

  it('installs into <vault>/.obsidian/plugins/dnd5e-bylokianer', () => {
    const vault = join(tmp, 'vault');
    mkdirSync(join(vault, '.obsidian'), { recursive: true });
    expect(install(pluginDir, vault)).toHaveLength(3);
    expect(readFileSync(join(vault, '.obsidian/plugins/dnd5e-bylokianer/main.js'), 'utf8')).toBe(
      'main',
    );
  });

  it('keeps the settings and every other file of the plugin folder', () => {
    const vault = join(tmp, 'vault');
    const target = join(vault, '.obsidian', 'plugins', 'dnd5e-bylokianer');
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, 'data.json'), '{"mine":true}');
    writeFileSync(join(target, 'main.js'), 'old');
    install(pluginDir, vault);
    expect(readFileSync(join(target, 'data.json'), 'utf8')).toBe('{"mine":true}');
    expect(readFileSync(join(target, 'main.js'), 'utf8')).toBe('main');
  });

  it('accepts a path with spaces and a trailing separator', () => {
    const vault = join(tmp, 'My Vault');
    mkdirSync(join(vault, '.obsidian'), { recursive: true });
    expect(installTarget(vault + sep)).toMatchObject({ ok: true });
    expect(install(pluginDir, vault + sep)).toHaveLength(3);
  });

  it.each([
    ['missing', (): string => join(tmp, 'nope')],
    [
      'not-a-folder',
      (): string => {
        writeFileSync(join(tmp, 'file.md'), '');
        return join(tmp, 'file.md');
      },
    ],
    [
      'no-obsidian',
      (): string => {
        mkdirSync(join(tmp, 'plain'));
        return join(tmp, 'plain');
      },
    ],
  ])('refuses %s and writes nothing', (reason, path) => {
    const vault = path();
    expect(installTarget(vault)).toEqual({ ok: false, reason });
    expect(() => install(pluginDir, vault)).toThrow(reason);
    expect(existsSync(join(vault, '.obsidian'))).toBe(false);
  });

  it('refuses when main.js is not built', () => {
    const vault = join(tmp, 'vault');
    mkdirSync(join(vault, '.obsidian'), { recursive: true });
    rmSync(join(pluginDir, 'main.js'));
    expect(() => install(pluginDir, vault)).toThrow('main.js');
    expect(existsSync(join(vault, '.obsidian', 'plugins'))).toBe(false);
  });
});

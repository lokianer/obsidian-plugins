import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import esbuild from 'esbuild';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- a plain script module without types
import { isRunDirectly, rawText } from '../esbuild.config.mjs';

// The build's `?raw` plugin: data files enter main.js as strings, JSON minified and checked.
const dir = mkdtempSync(join(tmpdir(), 'raw-text-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function bundle(entry: string): Promise<string> {
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: dir, loader: 'ts' },
    bundle: true,
    format: 'cjs',
    write: false,
    logLevel: 'silent',
    plugins: [rawText()],
  });
  return result.outputFiles[0]?.text ?? '';
}

async function evaluate(entry: string): Promise<unknown> {
  const code = await bundle(entry);
  const module = { exports: {} as Record<string, unknown> };
  runInNewContext(code, { module, exports: module.exports });
  return module.exports.text;
}

describe('rawText', () => {
  it('imports a JSON file as its minified text', async () => {
    writeFileSync(join(dir, 'data.json'), '{\n  "name": "Fireball",\n  "level": 3\n}\n');
    const text = await evaluate("import t from './data.json?raw'; export const text = t;");
    expect(text).toBe('{"name":"Fireball","level":3}');
  });

  it('imports any other file as its text, unchanged', async () => {
    writeFileSync(join(dir, 'note.md'), '# Title\n\n  indented\n');
    const text = await evaluate("import t from './note.md?raw'; export const text = t;");
    expect(text).toBe('# Title\n\n  indented\n');
  });

  it('fails the build on malformed JSON, naming the file', async () => {
    writeFileSync(join(dir, 'broken.json'), '{ "name": "Fireball", }\n');
    await expect(
      bundle("import t from './broken.json?raw'; export const text = t;"),
    ).rejects.toThrow(/broken\.json/);
  });

  it('names the data file as watched, so a watch build rebuilds when it changes', async () => {
    writeFileSync(join(dir, 'watched.json'), '[1]');
    let load: ((args: { path: string }) => Promise<{ watchFiles?: string[] }>) | undefined;
    rawText().setup({
      onResolve: () => undefined,
      onLoad: (_options: unknown, callback: typeof load) => {
        load = callback;
      },
    });
    const file = join(dir, 'watched.json');
    expect((await load?.({ path: file }))?.watchFiles).toEqual([file]);
  });
});

// The config builds only when Node runs it, not when a script or test imports it; started
// through a symlink or junction, Node names the module by its real path and argv by the link's.
describe('isRunDirectly', () => {
  const real = join(tmpdir(), 'real', 'esbuild.config.mjs');
  const link = join(tmpdir(), 'link', 'esbuild.config.mjs');
  const realpath = (p: string) => p.replace(join(tmpdir(), 'link'), join(tmpdir(), 'real'));
  const url = pathToFileURL(real).href;

  it('is true for the module itself, also started through a link', () => {
    expect(isRunDirectly(real, url, realpath)).toBe(true);
    expect(isRunDirectly(link, url, realpath)).toBe(true);
  });

  it('is false for another script and for no script', () => {
    expect(isRunDirectly(join(tmpdir(), 'real', 'measure.mjs'), url, realpath)).toBe(false);
    expect(isRunDirectly(undefined, url, realpath)).toBe(false);
  });
});

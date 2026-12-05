import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import esbuild from 'esbuild';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- a plain script module without types
import { rawText } from '../esbuild.config.mjs';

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
});

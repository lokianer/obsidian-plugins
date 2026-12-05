// Measures what main.js costs Obsidian at start-up: its size, the inputs that make it big, and how
// long V8 takes to compile and run it. Builds with the production options of esbuild.config.mjs
// into a temporary folder, so the plugin's own main.js stays as it is.
//
//   pnpm --filter dnd5e-bylokianer measure
import esbuild from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { mainOptions } from '../esbuild.config.mjs';

const RUNS = 5;
const TOP_INPUTS = 15;

const dir = mkdtempSync(join(tmpdir(), 'dnd5e-measure-'));
try {
	const outfile = join(dir, 'main.js');
	const { metafile } = await esbuild.build({
		...mainOptions(true),
		outfile,
		metafile: true,
		logLevel: 'warning',
	});
	const code = readFileSync(outfile, 'utf8');
	const output = Object.values(metafile.outputs)[0];

	console.log(`main.js: ${Buffer.byteLength(code).toLocaleString('en-US')} bytes`);
	console.log(`\nLargest ${TOP_INPUTS} inputs (bytes in output):`);
	const inputs = Object.entries(output.inputs)
		.sort(([, a], [, b]) => b.bytesInOutput - a.bytesInOutput)
		.slice(0, TOP_INPUTS);
	for (const [file, { bytesInOutput }] of inputs) {
		console.log(`${bytesInOutput.toLocaleString('en-US').padStart(12)}  ${file}`);
	}

	const compile = [];
	const evaluate = [];
	for (let run = 0; run < RUNS; run++) {
		// A distinct source per run, so V8's compilation cache does not answer the later runs.
		const source = `(function(exports, require, module){${code}\n})\n//# run ${run}`;
		let start = performance.now();
		const script = new vm.Script(source, { filename: `main-${run}.js` });
		compile.push(performance.now() - start);

		const module = { exports: {} };
		start = performance.now();
		script.runInThisContext()(module.exports, stubRequire, module);
		evaluate.push(performance.now() - start);
	}
	console.log(
		`\nMedian of ${RUNS} runs: compile ${ms(median(compile))}, eval ${ms(median(evaluate))}`,
	);
} finally {
	rmSync(dir, { recursive: true, force: true });
}

/** Obsidian's modules exist only inside the app: capitalised names are classes, the rest no-ops. */
function stubRequire(name) {
	if (name === 'obsidian' || name === 'electron' || name.startsWith('@codemirror/')) {
		return new Proxy(
			{},
			{
				get: (_target, key) =>
					typeof key === 'string' && /^[A-Z]/.test(key) ? class {} : () => undefined,
			},
		);
	}
	throw new Error(`main.js requires ${name}, which Obsidian does not provide`);
}

function median(values) {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

function ms(value) {
	return `${value.toFixed(1)} ms`;
}

// Copies the built plugin into a vault's .obsidian/plugins folder so it can be enabled there:
//   pnpm --filter dnd5e-bylokianer install-vault <path to the vault>
// It writes only the release files (main.js, manifest.json, styles.css) and never deletes anything,
// so the plugin's data.json (the settings) stays.
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['main.js', 'manifest.json', 'styles.css'];
const here = dirname(fileURLToPath(import.meta.url));

// pnpm runs scripts from the package folder; INIT_CWD is where the user typed the command.
function vaultPath(vault) {
	return resolve(process.env.INIT_CWD ?? process.cwd(), vault);
}

function pluginId(pluginDir) {
	return JSON.parse(readFileSync(join(pluginDir, 'manifest.json'), 'utf8')).id;
}

/** Where the plugin goes in `vault`, or why that vault is refused. */
export function installTarget(vault, pluginDir = join(here, '..')) {
	const root = vaultPath(vault);
	if (!existsSync(root)) return { ok: false, reason: 'missing' };
	if (!statSync(root).isDirectory()) return { ok: false, reason: 'not-a-folder' };
	const config = join(root, '.obsidian');
	if (!existsSync(config) || !statSync(config).isDirectory())
		return { ok: false, reason: 'no-obsidian' };
	return { ok: true, dir: join(config, 'plugins', pluginId(pluginDir)) };
}

const REFUSALS = {
	missing: 'the folder does not exist',
	'not-a-folder': 'the path is a file, not a folder',
	'no-obsidian': 'no .obsidian folder — open it as a vault in Obsidian once',
};

/** Copies the three release files; returns the copied paths. */
export function install(pluginDir, vault) {
	const absent = FILES.filter((file) => !existsSync(join(pluginDir, file)));
	if (absent.length > 0)
		throw new Error(`${absent.join(', ')} missing in ${pluginDir} — run \`pnpm build\` first.`);
	const target = installTarget(vault, pluginDir);
	if (!target.ok)
		throw new Error(`${target.reason}: ${vaultPath(vault)} — ${REFUSALS[target.reason]}`);
	mkdirSync(target.dir, { recursive: true });
	return FILES.map((file) => {
		const to = join(target.dir, file);
		copyFileSync(join(pluginDir, file), to);
		return to;
	});
}

function real(path) {
	try {
		return realpathSync(path);
	} catch {
		return resolve(path);
	}
}

function main() {
	const vault = process.argv[2];
	if (vault === undefined) {
		console.error('Usage: pnpm --filter dnd5e-bylokianer install-vault <path to the vault>');
		process.exit(1);
	}
	try {
		const copied = install(join(here, '..'), vault);
		console.log(`Installed ${FILES.join(', ')} into ${dirname(copied[0])}`);
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}
}

// Run only as a script, not when a test imports the functions.
if (process.argv[1] !== undefined && real(process.argv[1]) === real(fileURLToPath(import.meta.url)))
	main();

export type InstallTarget =
  { ok: true; dir: string } | { ok: false; reason: 'missing' | 'not-a-folder' | 'no-obsidian' };

export function installTarget(vault: string, pluginDir?: string): InstallTarget;
export function install(pluginDir: string, vault: string): string[];

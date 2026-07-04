import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { LauncherIntegration, GameRecord } from '../../../src/types/game';
import { buildPartialGame, emptyScanResult, pathExists, dirSizeBytes } from '../base';
import { parseVdf, type VdfNode } from '../../utils/vdf';

/** Best-guess default Steam install locations per OS. Overridden by registry on Windows when available. */
function defaultSteamPaths(): string[] {
  const home = os.homedir();
  switch (process.platform) {
    case 'win32':
      return ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam'];
    case 'darwin':
      return [path.join(home, 'Library', 'Application Support', 'Steam')];
    default:
      return [path.join(home, '.steam', 'steam'), path.join(home, '.local', 'share', 'Steam')];
  }
}

async function resolveWindowsSteamPathFromRegistry(): Promise<string | null> {
  if (process.platform !== 'win32') return null;
  try {
    // Lazy-require: only pulled in on Windows, keeps macOS/Linux builds lean.
    const { default: Registry } = await import('winreg' as any).catch(() => ({ default: null } as any));
    if (!Registry) return null;
    const key = new Registry({ hive: Registry.HKCU, key: '\\Software\\Valve\\Steam' });
    return await new Promise((resolve) => {
      key.get('SteamPath', (err: unknown, item: { value: string } | undefined) => {
        resolve(err || !item ? null : item.value.replace(/\//g, '\\'));
      });
    });
  } catch {
    return null;
  }
}

async function findSteamRoot(): Promise<string | null> {
  const fromRegistry = await resolveWindowsSteamPathFromRegistry();
  const candidates = fromRegistry ? [fromRegistry, ...defaultSteamPaths()] : defaultSteamPaths();
  for (const candidate of candidates) {
    if (await pathExists(candidate)) return candidate;
  }
  return null;
}

async function getLibraryFolders(steamRoot: string): Promise<string[]> {
  const vdfPath = path.join(steamRoot, 'steamapps', 'libraryfolders.vdf');
  const folders = [path.join(steamRoot, 'steamapps')];
  if (!(await pathExists(vdfPath))) return folders;

  try {
    const raw = await fs.readFile(vdfPath, 'utf-8');
    const parsed = parseVdf(raw);
    const root = (parsed['libraryfolders'] ?? parsed['LibraryFolders'] ?? parsed) as VdfNode;
    for (const key of Object.keys(root)) {
      const entry = root[key];
      if (typeof entry === 'object' && entry.path) {
        const libSteamapps = path.join(entry.path as unknown as string, 'steamapps');
        if (!folders.includes(libSteamapps)) folders.push(libSteamapps);
      }
    }
  } catch {
    // fall back to the single default library
  }
  return folders;
}

interface AcfManifest {
  appid?: string;
  name?: string;
  installdir?: string;
  SizeOnDisk?: string;
  buildid?: string;
}

async function readManifest(manifestPath: string): Promise<AcfManifest | null> {
  try {
    const raw = await fs.readFile(manifestPath, 'utf-8');
    const parsed = parseVdf(raw);
    const state = (parsed['AppState'] ?? parsed) as VdfNode;
    return {
      appid: state['appid'] as string,
      name: state['name'] as string,
      installdir: state['installdir'] as string,
      SizeOnDisk: state['SizeOnDisk'] as string,
      buildid: state['buildid'] as string,
    };
  } catch {
    return null;
  }
}

function guessExecutable(installDir: string): string | null {
  // A full implementation cross-references Steam's appinfo.vdf launch config.
  // As a reasonable fallback we surface the install dir and let the launch
  // step delegate to the steam:// protocol, which resolves the real binary.
  return installDir;
}

export const steamIntegration: LauncherIntegration = {
  id: 'steam',
  displayName: 'Steam',

  async isInstalled() {
    return (await findSteamRoot()) !== null;
  },

  async scan() {
    const result = emptyScanResult('steam');
    const root = await findSteamRoot();
    if (!root) return result;

    const libraries = await getLibraryFolders(root);
    for (const steamappsDir of libraries) {
      let entries: string[];
      try {
        entries = await fs.readdir(steamappsDir);
      } catch (e) {
        result.errors.push(`Cannot read ${steamappsDir}: ${(e as Error).message}`);
        continue;
      }
      const manifestFiles = entries.filter((f) => f.startsWith('appmanifest_') && f.endsWith('.acf'));
      for (const file of manifestFiles) {
        const manifest = await readManifest(path.join(steamappsDir, file));
        if (!manifest?.appid || !manifest.name) continue;

        const installDir = path.join(steamappsDir, 'common', manifest.installdir ?? manifest.name);
        const sizeBytes = manifest.SizeOnDisk ? Number(manifest.SizeOnDisk) : await dirSizeBytes(installDir);

        result.games.push(
          buildPartialGame({
            idSeed: manifest.appid,
            launcher: 'steam',
            title: manifest.name,
            installDir,
            executablePath: guessExecutable(installDir),
            launchCommand: `steam://rungameid/${manifest.appid}`,
            coverArtUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${manifest.appid}/library_600x900.jpg`,
            version: manifest.buildid ?? null,
            installedSizeBytes: sizeBytes,
            // Steam's LastUpdated is an installation/update timestamp, not
            // play history. Keep this null so refreshes preserve PlayDirect's
            // locally tracked last-played value.
            lastPlayedAt: null,
            totalPlaytimeMinutes: null, // requires Steam Web API + API key, wired up in services/playtime.ts
          }),
        );
      }
    }
    return result;
  },

  async launch(game: GameRecord) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

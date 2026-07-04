import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { LauncherIntegration, GameRecord } from '../../../src/types/game';
import { buildPartialGame, emptyScanResult, pathExists, dirSizeBytes } from '../base';

/**
 * Epic writes one JSON manifest per installed app under this directory
 * (Windows: C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests,
 *  macOS: ~/Library/Application Support/Epic/EpicGamesLauncher/Data/Manifests).
 */
function manifestsDir(): string {
  if (process.platform === 'win32') {
    return 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  }
  return path.join(os.homedir(), 'Library', 'Application Support', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
}

interface EpicManifest {
  DisplayName: string;
  InstallLocation: string;
  LaunchExecutable: string;
  AppVersionString?: string;
  CatalogItemId: string;
  InstallSize?: number;
}

export const epicIntegration: LauncherIntegration = {
  id: 'epic',
  displayName: 'Epic Games',

  async isInstalled() {
    return pathExists(manifestsDir());
  },

  async scan() {
    const result = emptyScanResult('epic');
    const dir = manifestsDir();
    if (!(await pathExists(dir))) return result;

    let files: string[];
    try {
      files = (await fs.readdir(dir)).filter((f) => f.endsWith('.item'));
    } catch (e) {
      result.errors.push(`Cannot read ${dir}: ${(e as Error).message}`);
      return result;
    }

    for (const file of files) {
      try {
        const raw = await fs.readFile(path.join(dir, file), 'utf-8');
        const manifest = JSON.parse(raw) as EpicManifest;
        if (!manifest.DisplayName || !manifest.InstallLocation) continue;

        const executablePath = manifest.LaunchExecutable
          ? path.join(manifest.InstallLocation, manifest.LaunchExecutable)
          : null;
        const sizeBytes = manifest.InstallSize ?? (await dirSizeBytes(manifest.InstallLocation));

        result.games.push(
          buildPartialGame({
            idSeed: manifest.CatalogItemId,
            launcher: 'epic',
            title: manifest.DisplayName,
            installDir: manifest.InstallLocation,
            executablePath,
            launchCommand: `com.epicgames.launcher://apps/${manifest.CatalogItemId}?action=launch&silent=true`,
            coverArtUrl: null, // requires Epic's catalog API; wire up via services/metadata.ts
            version: manifest.AppVersionString ?? null,
            installedSizeBytes: sizeBytes,
            lastPlayedAt: null,
            totalPlaytimeMinutes: null,
          }),
        );
      } catch (e) {
        result.errors.push(`Failed to parse ${file}: ${(e as Error).message}`);
      }
    }
    return result;
  },

  async launch(game: GameRecord) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

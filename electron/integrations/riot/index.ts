import fs from 'node:fs/promises';
import type { LauncherIntegration } from '../../../src/types/game';
import { buildPartialGame, emptyScanResult, pathExists } from '../base';

const INSTALLS_JSON = 'C:\\ProgramData\\Riot Games\\RiotClientInstalls.json';

interface RiotInstalls {
  // Keys are product ids like "league_of_legends", "valorant"; values are install paths.
  rc_default?: string;
  rc_live?: string;
  [productId: string]: string | undefined;
}

const RIOT_TITLES: Record<string, string> = {
  league_of_legends: 'League of Legends',
  valorant: 'VALORANT',
  legends_of_runeterra: 'Legends of Runeterra',
};

/**
 * DETECTION STRATEGY (Riot Client):
 * RiotClientInstalls.json is a flat JSON map of productId -> install path,
 * making this the simplest of the integrations. No registry parsing needed.
 * Launch via `<installPath>\<Game>.exe` directly, or the Riot Client's own
 * `--launch-product=<id> --launch-patchline=live` CLI flags for a more
 * "official" launch path that also handles patching.
 */
export const riotIntegration: LauncherIntegration = {
  id: 'riot',
  displayName: 'Riot Client',

  async isInstalled() {
    return pathExists(INSTALLS_JSON);
  },

  async scan() {
    const result = emptyScanResult('riot');
    if (!(await pathExists(INSTALLS_JSON))) return result;

    try {
      const raw = await fs.readFile(INSTALLS_JSON, 'utf-8');
      const installs = JSON.parse(raw) as RiotInstalls;
      for (const [productId, installPath] of Object.entries(installs)) {
        if (!installPath || !RIOT_TITLES[productId]) continue;
        result.games.push(
          buildPartialGame({
            idSeed: productId,
            launcher: 'riot',
            title: RIOT_TITLES[productId],
            installDir: installPath,
            executablePath: null, // resolved per-title; varies by product
            launchCommand: `riotclient://launch/${productId}`,
            coverArtUrl: null,
            version: null,
            installedSizeBytes: null,
            lastPlayedAt: null,
            totalPlaytimeMinutes: null,
          }),
        );
      }
    } catch (e) {
      result.errors.push(`Failed to parse RiotClientInstalls.json: ${(e as Error).message}`);
    }
    return result;
  },

  async launch(game) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

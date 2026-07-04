import log from 'electron-log';
import type { LauncherIntegration, GameRecord, ScanResult } from '../../src/types/game';
import { steamIntegration } from '../integrations/steam';
import { epicIntegration } from '../integrations/epic';
import { eaIntegration } from '../integrations/ea';
import { ubisoftIntegration } from '../integrations/ubisoft';
import { gogIntegration } from '../integrations/gog';
import { riotIntegration } from '../integrations/riot';
import { battlenetIntegration } from '../integrations/battlenet';
import { upsertGames, getAllGames } from '../database/db';
import type { RefreshProgress } from '../ipc/channels';

const ALL_INTEGRATIONS: LauncherIntegration[] = [
  steamIntegration,
  epicIntegration,
  eaIntegration,
  ubisoftIntegration,
  gogIntegration,
  riotIntegration,
  battlenetIntegration,
];

export type ProgressCallback = (progress: RefreshProgress) => void;

/**
 * Runs a full library refresh: checks which launchers are present, scans
 * each concurrently (I/O bound, so this is a real win), and upserts results
 * into SQLite. Errors in one integration never abort the others.
 */
export async function refreshLibrary(onProgress?: ProgressCallback): Promise<GameRecord[]> {
  const now = Date.now();

  const results = await Promise.allSettled(
    ALL_INTEGRATIONS.map(async (integration) => {
      const installed = await integration.isInstalled().catch(() => false);
      if (!installed) return null;

      onProgress?.({ launcher: integration.id, status: 'started' });
      try {
        const scan: ScanResult = await integration.scan();
        for (const err of scan.errors) log.warn(`[${integration.id}] ${err}`);
        onProgress?.({ launcher: integration.id, status: 'completed', gamesFound: scan.games.length });
        return scan;
      } catch (e) {
        log.error(`[${integration.id}] scan failed`, e);
        onProgress?.({ launcher: integration.id, status: 'failed', error: (e as Error).message });
        return null;
      }
    }),
  );

  const allPartialGames = results
    .filter((r): r is PromiseFulfilledResult<ScanResult> => r.status === 'fulfilled' && r.value !== null)
    .flatMap((r) => r.value.games);

  const fullRecords: Omit<GameRecord, 'isFavorite' | 'isHidden' | 'firstSeenAt'>[] = allPartialGames.map((g) => ({
    ...g,
    updatedAt: now,
  }));

  upsertGames(fullRecords, now);
  return getAllGames();
}

export function findIntegration(launcherId: string): LauncherIntegration | undefined {
  return ALL_INTEGRATIONS.find((i) => i.id === launcherId);
}

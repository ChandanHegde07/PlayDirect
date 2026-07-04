import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import type { GameRecord, LauncherId, ScanResult } from '../../src/types/game';

/** Deterministic stable ID so re-scans update rather than duplicate rows. */
export function stableGameId(launcher: LauncherId, uniquePart: string): string {
  const hash = createHash('sha1').update(uniquePart).digest('hex').slice(0, 16);
  return `${launcher}:${hash}`;
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function dirSizeBytes(dir: string, maxEntries = 20000): Promise<number | null> {
  // Bounded, best-effort recursive size calc. Returns null rather than hanging
  // on pathological directory trees (e.g. junctions/symlink loops).
  let total = 0;
  let visited = 0;
  async function walk(current: string) {
    if (visited > maxEntries) return;
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      visited++;
      if (visited > maxEntries) return;
      const full = `${current}/${entry.name}`;
      if (entry.isSymbolicLink()) continue; // avoid loops
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        try {
          const stat = await fs.stat(full);
          total += stat.size;
        } catch {
          /* skip unreadable file */
        }
      }
    }
  }
  await walk(dir);
  return visited > maxEntries ? null : total;
}

export function emptyScanResult(launcher: LauncherId): ScanResult {
  return { launcher, games: [], errors: [] };
}

export type PartialGame = ScanResult['games'][number];

export function buildPartialGame(input: Omit<PartialGame, 'id'> & { idSeed: string; launcher: LauncherId }): PartialGame {
  const { idSeed, launcher, ...rest } = input;
  return { id: stableGameId(launcher, idSeed), launcher, ...rest };
}

/** Type guard used by the manager when iterating integration results. */
export function isGameRecordLike(x: unknown): x is Partial<GameRecord> {
  return typeof x === 'object' && x !== null && 'id' in x;
}

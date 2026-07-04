import type { LauncherIntegration } from '../../../src/types/game';
import { emptyScanResult, pathExists } from '../base';

/**
 * DETECTION STRATEGY (GOG Galaxy):
 * - GOG Galaxy maintains a local SQLite database at
 *   `C:\ProgramData\GOG.com\Galaxy\storage\galaxy-2.0.db` (macOS equivalent
 *   under `~/Library/Application Support/GOG.com/Galaxy/storage`).
 * - Query the `InstalledBaseProducts` / `LimitedDetails` tables (schema
 *   varies by client version - inspect with a SQLite browser before wiring
 *   this up) joined against `ProductPurchaseDates` for install/last-played
 *   heuristics.
 * - Since this DB may be locked while Galaxy is running, open with
 *   `better-sqlite3` in read-only + WAL-tolerant mode, and fail gracefully
 *   (return whatever's queryable, log a warning) if locked.
 * - Launch via `goggalaxy://openGameView/<productId>` or invoke the game's
 *   executable directly once resolved from the DB, since GOG games are
 *   typically DRM-free and can also be launched standalone.
 */
export const gogIntegration: LauncherIntegration = {
  id: 'gog',
  displayName: 'GOG Galaxy',

  async isInstalled() {
    return pathExists('C:\\ProgramData\\GOG.com\\Galaxy');
  },

  async scan() {
    // TODO: open galaxy-2.0.db read-only with better-sqlite3 and query
    // installed products per strategy above.
    return emptyScanResult('gog');
  },

  async launch(game) {
    if (game.executablePath) {
      const { execFile } = await import('node:child_process');
      execFile(game.executablePath, [], { cwd: game.installDir });
      return;
    }
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

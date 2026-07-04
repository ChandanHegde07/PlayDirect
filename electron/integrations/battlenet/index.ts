import type { LauncherIntegration } from '../../../src/types/game';
import { emptyScanResult, pathExists } from '../base';

/**
 * DETECTION STRATEGY (Battle.net):
 * - Battle.net stores installed-product state in `.agent.db` and a
 *   `Battle.net/Agent/product.db`, both **protobuf-encoded** rather than
 *   plain text/JSON. Reading these requires either:
 *     (a) a protobuf schema (community-maintained, e.g. the schemas used by
 *         the "battlenet-installed-games" OSS project), or
 *     (b) falling back to well-known per-title install paths under
 *         `C:\Program Files (x86)\<Game Folder>` combined with each game's
 *         own `.build.info` file (plain text, easy to parse) for version
 *         info once a candidate directory is found.
 * - Recommended approach for this scaffold: (b) is more robust across
 *   Battle.net client updates since `.build.info` format is stable and
 *   documented by Blizzard's own CASC tooling.
 * - Launch via `battlenet://<ProductCode>` (e.g. `battlenet://WoW`,
 *   `battlenet://Pro` for Overwatch 2, `battlenet://D3`).
 */
export const battlenetIntegration: LauncherIntegration = {
  id: 'battlenet',
  displayName: 'Battle.net',

  async isInstalled() {
    return pathExists('C:\\Program Files (x86)\\Battle.net');
  },

  async scan() {
    // TODO: scan known install roots for `.build.info` files per strategy above.
    return emptyScanResult('battlenet');
  },

  async launch(game) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

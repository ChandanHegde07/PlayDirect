import type { LauncherIntegration } from '../../../src/types/game';
import { emptyScanResult, pathExists } from '../base';

/**
 * DETECTION STRATEGY (Ubisoft Connect):
 * - Installed titles are recorded in a YAML file:
 *   `<UbisoftInstallDir>\cache\configuration\configurations` (binary+text
 *   hybrid) plus per-game registry keys under
 *   `HKLM\SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs\<gameId>`, which
 *   contain `InstallDir`.
 * - Game metadata (title, cover art) comes from Ubisoft's public
 *   `configuration.yml` bundled with the client, keyed by the same numeric id.
 * - Launch via `uplay://launch/<gameId>/0` protocol, which Ubisoft Connect
 *   resolves to the correct executable and prerequisite checks.
 * - Requires a small YAML parser (e.g. `yaml` package) - not included in this
 *   stub to keep the base scaffold dependency-light.
 */
export const ubisoftIntegration: LauncherIntegration = {
  id: 'ubisoft',
  displayName: 'Ubisoft Connect',

  async isInstalled() {
    return pathExists('C:\\Program Files (x86)\\Ubisoft\\Ubisoft Game Launcher');
  },

  async scan() {
    // TODO: parse registry Installs key + configuration cache per strategy above.
    return emptyScanResult('ubisoft');
  },

  async launch(game) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

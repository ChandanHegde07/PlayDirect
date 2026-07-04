import type { LauncherIntegration } from '../../../src/types/game';
import { emptyScanResult, pathExists } from '../base';

/**
 * DETECTION STRATEGY (EA App):
 * - Windows: EA App / Origin write per-title manifests under
 *   `C:\ProgramData\Origin\LocalContent\<InternalTitle>\*.mfst` (still used by
 *   the EA App for legacy Origin titles) and installed-title metadata in the
 *   registry under `HKLM\SOFTWARE\WOW6432Node\Origin Games\<offerId>`.
 * - Newer EA App titles: query the local EA Desktop IPC service
 *   (`http://127.0.0.1:3216`) which the client exposes while running, or read
 *   `C:\ProgramData\EA Desktop\InstalledContent` cache files.
 * - macOS: EA App is Windows-only; on macOS only Origin-era titles installed
 *   via Origin (deprecated) would be relevant, so this integration is
 *   effectively a Windows-only, best-effort scanner.
 * - Launch: `origin2://game/launch?offerIds=<offerId>` or the EA Desktop
 *   equivalent deep link.
 */
export const eaIntegration: LauncherIntegration = {
  id: 'ea',
  displayName: 'EA App',

  async isInstalled() {
    return pathExists('C:\\Program Files\\Electronic Arts\\EA Desktop');
  },

  async scan() {
    // TODO: implement manifest/registry parsing per strategy above.
    return emptyScanResult('ea');
  },

  async launch(game) {
    const { shell } = await import('electron');
    await shell.openExternal(game.launchCommand);
  },
};

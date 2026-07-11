import { ipcMain, BrowserWindow, shell } from 'electron';
import log from 'electron-log';
import { IPC } from './channels';
import type {
  GetAllRequest,
  LaunchRequest,
  LaunchResponse,
  OpenExternalResponse,
  PlaytimeUpdatedEvent,
  ReleasesRequest,
} from './channels';
import { getAllGames, getGameById, setFavorite, setHidden, setLastPlayed } from '../database/db';
import { refreshLibrary, findIntegration } from '../services/launcher-manager';
import { beginPlaytimeTracking } from '../services/playtime-tracker';
import { getNewReleases } from '../services/new-releases';

/** Every field from the renderer is untrusted input - validate shape before use. */
function isNonEmptyString(x: unknown): x is string {
  return typeof x === 'string' && x.length > 0;
}

/**
 * Only ever hand off well-formed https URLs to the OS browser. This blocks
 * `file:`, `javascript:`, arbitrary custom protocols, and malformed input from
 * ever reaching shell.openExternal, which is the whole trust concern here.
 */
function isSafeExternalUrl(x: unknown): x is string {
  if (!isNonEmptyString(x)) return false;
  try {
    return new URL(x).protocol === 'https:';
  } catch {
    return false;
  }
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle(IPC.LIBRARY_GET_ALL, (_event, req: GetAllRequest = {}) => {
    return { games: getAllGames(req.filter) };
  });

  ipcMain.handle(IPC.LIBRARY_REFRESH, async () => {
    const win = getMainWindow();
    const games = await refreshLibrary((progress) => {
      win?.webContents.send(IPC.LIBRARY_REFRESH_PROGRESS, progress);
    });
    return { games };
  });

  ipcMain.handle(IPC.LIBRARY_TOGGLE_FAVORITE, (_event, gameId: unknown) => {
    if (!isNonEmptyString(gameId)) throw new Error('Invalid gameId');
    const game = getGameById(gameId);
    if (!game) throw new Error('Game not found');
    setFavorite(gameId, !game.isFavorite);
    return { ok: true };
  });

  ipcMain.handle(IPC.LIBRARY_HIDE, (_event, gameId: unknown) => {
    if (!isNonEmptyString(gameId)) throw new Error('Invalid gameId');
    setHidden(gameId, true);
    return { ok: true };
  });

  ipcMain.handle(IPC.GAME_LAUNCH, async (_event, req: LaunchRequest): Promise<LaunchResponse> => {
    if (!isNonEmptyString(req?.gameId)) return { ok: false, error: 'Invalid gameId' };

    const game = getGameById(req.gameId);
    if (!game) return { ok: false, error: 'Game not found' };

    const integration = findIntegration(game.launcher);
    if (!integration) return { ok: false, error: `No integration for launcher: ${game.launcher}` };

    try {
      await integration.launch(game);
      const launchedAt = Date.now();
      setLastPlayed(game.id, launchedAt);
      beginPlaytimeTracking(game, (event: PlaytimeUpdatedEvent) => {
        getMainWindow()?.webContents.send(IPC.GAME_PLAYTIME_UPDATED, event);
      });
      log.info(`Launched ${game.title} via ${game.launcher}`);
      return { ok: true, launchedAt };
    } catch (e) {
      log.error(`Launch failed for ${game.title}`, e);
      return { ok: false, error: (e as Error).message };
    }
  });

  ipcMain.handle(IPC.RELEASES_GET_ALL, async (_event, req: ReleasesRequest = {}) => {
    return { releases: await getNewReleases({ force: req?.force === true }) };
  });

  ipcMain.handle(IPC.SHELL_OPEN_EXTERNAL, async (_event, url: unknown): Promise<OpenExternalResponse> => {
    if (!isSafeExternalUrl(url)) return { ok: false, error: 'Invalid or unsupported URL' };
    try {
      await shell.openExternal(url);
      return { ok: true };
    } catch (e) {
      log.error('Failed to open external URL', e);
      return { ok: false, error: (e as Error).message };
    }
  });
}

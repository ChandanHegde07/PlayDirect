import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../ipc/channels';
import type {
  GetAllRequest,
  GetAllResponse,
  LaunchRequest,
  LaunchResponse,
  OpenExternalResponse,
  PlaytimeUpdatedEvent,
  RefreshProgress,
  ReleasesRequest,
  ReleasesResponse,
} from '../ipc/channels';

/**
 * Security posture:
 * - contextIsolation: true (set in main window config) means this file runs
 *   in an isolated world; window.playdirect below is the ONLY surface the
 *   renderer can touch.
 * - No direct ipcRenderer, Node, or fs access is exposed - every call is a
 *   named, typed method that forwards to a specific validated IPC channel.
 * - nodeIntegration is disabled in the renderer (see electron/main/index.ts),
 *   so this preload boundary is the sole trust boundary for the entire app.
 */
const api = {
  library: {
    getAll: (req: GetAllRequest = {}): Promise<GetAllResponse> => ipcRenderer.invoke(IPC.LIBRARY_GET_ALL, req),
    refresh: (): Promise<GetAllResponse> => ipcRenderer.invoke(IPC.LIBRARY_REFRESH),
    toggleFavorite: (gameId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke(IPC.LIBRARY_TOGGLE_FAVORITE, gameId),
    hide: (gameId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke(IPC.LIBRARY_HIDE, gameId),
    onRefreshProgress: (callback: (progress: RefreshProgress) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, progress: RefreshProgress) => callback(progress);
      ipcRenderer.on(IPC.LIBRARY_REFRESH_PROGRESS, listener);
      return () => ipcRenderer.removeListener(IPC.LIBRARY_REFRESH_PROGRESS, listener);
    },
  },
  game: {
    launch: (gameId: string): Promise<LaunchResponse> => ipcRenderer.invoke(IPC.GAME_LAUNCH, { gameId } as LaunchRequest),
    onPlaytimeUpdated: (callback: (event: PlaytimeUpdatedEvent) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, event: PlaytimeUpdatedEvent) => callback(event);
      ipcRenderer.on(IPC.GAME_PLAYTIME_UPDATED, listener);
      return () => ipcRenderer.removeListener(IPC.GAME_PLAYTIME_UPDATED, listener);
    },
  },
  releases: {
    getAll: (force = false): Promise<ReleasesResponse> => ipcRenderer.invoke(IPC.RELEASES_GET_ALL, { force } as ReleasesRequest),
    openTrailer: (url: string): Promise<OpenExternalResponse> => ipcRenderer.invoke(IPC.SHELL_OPEN_EXTERNAL, url),
  },
};

export type PlayDirectApi = typeof api;

contextBridge.exposeInMainWorld('playdirect', api);

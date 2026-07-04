/**
 * Single source of truth for IPC channel names + payload/response typing.
 * Imported by main, preload, and renderer so a mismatch is a compile error,
 * not a runtime surprise.
 */
import type { GameRecord, LibraryFilter } from '../../src/types/game';

export const IPC = {
  LIBRARY_GET_ALL: 'library:get-all',
  LIBRARY_REFRESH: 'library:refresh',
  LIBRARY_REFRESH_PROGRESS: 'library:refresh-progress', // main -> renderer push
  LIBRARY_TOGGLE_FAVORITE: 'library:toggle-favorite',
  LIBRARY_HIDE: 'library:hide',
  GAME_LAUNCH: 'game:launch',
  GAME_PLAYTIME_UPDATED: 'game:playtime-updated', // main -> renderer push
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
} as const;

export interface LaunchRequest {
  gameId: string;
}

export interface LaunchResponse {
  ok: boolean;
  error?: string;
  launchedAt?: number;
}

export interface PlaytimeUpdatedEvent {
  gameId: string;
  totalPlaytimeMinutes: number;
  lastPlayedAt: number;
  updatedAt: number;
  sessionMinutes: number;
}

export interface RefreshProgress {
  launcher: string;
  status: 'started' | 'completed' | 'failed';
  gamesFound?: number;
  error?: string;
}

export interface GetAllRequest {
  filter?: Partial<LibraryFilter>;
}

export interface GetAllResponse {
  games: GameRecord[];
}

import { create } from 'zustand';
import type { GameRecord, LauncherId, LibraryFilter, NewRelease, SortKey } from '../types/game';
import type { PlaytimeUpdatedEvent } from '../../electron/ipc/channels';

export type AppView = 'library' | 'releases';

interface GameStoreState {
  games: GameRecord[];
  isLoading: boolean;
  isRefreshing: boolean;
  refreshStatus: Record<string, 'started' | 'completed' | 'failed'>;
  filter: LibraryFilter;

  view: AppView;
  releases: NewRelease[];
  isLoadingReleases: boolean;
  releasesError: string | null;

  loadLibrary: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  toggleFavorite: (gameId: string) => Promise<void>;
  hideGame: (gameId: string) => Promise<void>;
  launchGame: (gameId: string) => Promise<{ ok: boolean; error?: string; launchedAt?: number }>;
  setQuery: (query: string) => void;
  setSort: (sortKey: SortKey, sortDir?: 'asc' | 'desc') => void;
  setLauncherFilter: (launchers: LauncherId[] | 'all') => void;
  toggleFavoritesOnly: () => void;
  bindPlaytimeEvents: () => () => void;

  setView: (view: AppView) => void;
  loadReleases: (force?: boolean) => Promise<void>;
  openTrailer: (url: string) => Promise<{ ok: boolean; error?: string }>;
}

const defaultFilter: LibraryFilter = {
  query: '',
  launchers: 'all',
  favoritesOnly: false,
  sortKey: 'name',
  sortDir: 'asc',
};

let latestLibraryRequest = 0;
function sortGamesForCurrentFilter(games: GameRecord[], filter: LibraryFilter): GameRecord[] {
  if (filter.sortKey === 'recent') {
    const direction = filter.sortDir === 'desc' ? -1 : 1;
    games.sort((a, b) => ((a.lastPlayedAt ?? 0) - (b.lastPlayedAt ?? 0)) * direction);
  }
  return games;
}

function applyPlaytimeUpdate(games: GameRecord[], event: PlaytimeUpdatedEvent): GameRecord[] {
  return games.map((game) =>
    game.id === event.gameId
      ? {
          ...game,
          totalPlaytimeMinutes: event.totalPlaytimeMinutes,
          lastPlayedAt: event.lastPlayedAt,
          updatedAt: event.updatedAt,
        }
      : game,
  );
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  games: [],
  isLoading: false,
  isRefreshing: false,
  refreshStatus: {},
  filter: defaultFilter,

  view: 'library',
  releases: [],
  isLoadingReleases: false,
  releasesError: null,

  bindPlaytimeEvents: () => {
    return window.playdirect.game.onPlaytimeUpdated((event) => {
      set((state) => ({
        games: sortGamesForCurrentFilter(applyPlaytimeUpdate([...state.games], event), state.filter),
      }));
    });
  },

  loadLibrary: async () => {
    const requestId = ++latestLibraryRequest;
    set({ isLoading: true });
    try {
      const { games } = await window.playdirect.library.getAll({ filter: get().filter });
      if (requestId === latestLibraryRequest) set({ games });
    } finally {
      if (requestId === latestLibraryRequest) set({ isLoading: false });
    }
  },

  refreshLibrary: async () => {
    set({ isRefreshing: true, refreshStatus: {} });
    const unsubscribe = window.playdirect.library.onRefreshProgress((progress) => {
      set((state) => ({ refreshStatus: { ...state.refreshStatus, [progress.launcher]: progress.status } }));
    });
    try {
      await window.playdirect.library.refresh();
      // A refresh scans every launcher, but the current view may represent
      // only one platform. Re-query with the active filter instead of
      // replacing the view with the unfiltered scan result.
      const requestId = ++latestLibraryRequest;
      const { games } = await window.playdirect.library.getAll({ filter: get().filter });
      if (requestId === latestLibraryRequest) set({ games });
    } finally {
      set({ isRefreshing: false });
      unsubscribe();
    }
  },

  toggleFavorite: async (gameId) => {
    await window.playdirect.library.toggleFavorite(gameId);
    set((state) => {
      const selectedGame = state.games.find((game) => game.id === gameId);
      if (!selectedGame) return state;

      const isFavorite = !selectedGame.isFavorite;
      if (state.filter.favoritesOnly && !isFavorite) {
        return { games: state.games.filter((game) => game.id !== gameId) };
      }

      return {
        games: state.games.map((game) => (game.id === gameId ? { ...game, isFavorite } : game)),
      };
    });
  },

  hideGame: async (gameId) => {
    await window.playdirect.library.hide(gameId);
    set((state) => ({ games: state.games.filter((g) => g.id !== gameId) }));
  },

  launchGame: async (gameId) => {
    const result = await window.playdirect.game.launch(gameId);
    if (result.ok) {
      const launchedAt = result.launchedAt ?? Date.now();
      set((state) => {
        const games = state.games.map((game) =>
          game.id === gameId ? { ...game, lastPlayedAt: launchedAt, updatedAt: launchedAt } : game,
        );
        return { games: sortGamesForCurrentFilter(games, state.filter) };
      });
    }
    return result;
  },

  setQuery: (query) => {
    set((state) => ({ filter: { ...state.filter, query } }));
    void get().loadLibrary();
  },

  setSort: (sortKey, sortDir = 'asc') => {
    set((state) => ({ filter: { ...state.filter, sortKey, sortDir } }));
    void get().loadLibrary();
  },

  setLauncherFilter: (launchers) => {
    // Library/platform navigation exits the dedicated Favorites view.
    set((state) => ({ view: 'library', filter: { ...state.filter, launchers, favoritesOnly: false } }));
    void get().loadLibrary();
  },

  toggleFavoritesOnly: () => {
    // Favorites is a top-level view across every launcher, not an additional
    // constraint carried over from the previously selected platform.
    set((state) => ({
      view: 'library',
      filter: {
        ...state.filter,
        launchers: 'all',
        favoritesOnly: !state.filter.favoritesOnly,
      },
    }));
    void get().loadLibrary();
  },

  setView: (view) => {
    set({ view });
    if (view === 'releases' && get().releases.length === 0 && !get().isLoadingReleases) {
      void get().loadReleases();
    }
  },

  loadReleases: async (force = false) => {
    set({ isLoadingReleases: true, releasesError: null });
    try {
      const { releases } = await window.playdirect.releases.getAll(force);
      set({ releases });
    } catch (e) {
      set({ releasesError: (e as Error).message || 'Failed to load new releases' });
    } finally {
      set({ isLoadingReleases: false });
    }
  },

  openTrailer: async (url) => {
    return window.playdirect.releases.openTrailer(url);
  },
}));

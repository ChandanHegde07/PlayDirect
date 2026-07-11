import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from './gameStore';
import type { GameRecord, NewRelease } from '../types/game';

const getAll = vi.fn(async () => ({ games: [] as GameRecord[] }));
const toggleFavorite = vi.fn(async () => ({ ok: true }));
const releasesGetAll = vi.fn(async () => ({ releases: [] as NewRelease[] }));
const openTrailer = vi.fn(async () => ({ ok: true }));
let playtimeListener: ((event: { gameId: string; totalPlaytimeMinutes: number; lastPlayedAt: number; updatedAt: number }) => void) | null = null;
let unbindPlaytimeEvents: (() => void) | null = null;

vi.stubGlobal('window', {
  playdirect: {
    library: {
      getAll,
      refresh: vi.fn(async () => ({ games: [] })),
      toggleFavorite,
      hide: vi.fn(async () => ({ ok: true })),
      onRefreshProgress: vi.fn(() => () => undefined),
    },
    game: {
      launch: vi.fn(),
      onPlaytimeUpdated: vi.fn((callback) => {
        playtimeListener = callback;
        return () => {
          playtimeListener = null;
        };
      }),
    },
    releases: {
      getAll: releasesGetAll,
      openTrailer,
    },
  },
});

const game: GameRecord = {
  id: 'steam:1',
  launcher: 'steam',
  title: 'Test Game',
  installDir: '/games/test',
  executablePath: null,
  launchCommand: 'steam://run/1',
  coverArtUrl: null,
  version: null,
  installedSizeBytes: null,
  lastPlayedAt: null,
  totalPlaytimeMinutes: null,
  isFavorite: true,
  isHidden: false,
  firstSeenAt: 1,
  updatedAt: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  playtimeListener = null;
  useGameStore.setState({
    games: [],
    isLoading: false,
    isRefreshing: false,
    refreshStatus: {},
    view: 'library',
    releases: [],
    isLoadingReleases: false,
    releasesError: null,
    filter: {
      query: '',
      launchers: 'all',
      favoritesOnly: false,
      sortKey: 'name',
      sortDir: 'asc',
    },
  });
  unbindPlaytimeEvents = useGameStore.getState().bindPlaytimeEvents();
});

afterEach(() => {
  unbindPlaytimeEvents?.();
  unbindPlaytimeEvents = null;
});

describe('library navigation', () => {
  it('clears Favorites when a platform or Library is selected', () => {
    useGameStore.getState().toggleFavoritesOnly();
    expect(useGameStore.getState().filter).toMatchObject({ launchers: 'all', favoritesOnly: true });

    useGameStore.getState().setLauncherFilter(['steam']);
    expect(useGameStore.getState().filter).toMatchObject({ launchers: ['steam'], favoritesOnly: false });

    useGameStore.getState().toggleFavoritesOnly();
    useGameStore.getState().setLauncherFilter('all');
    expect(useGameStore.getState().filter).toMatchObject({ launchers: 'all', favoritesOnly: false });
  });

  it('opens Favorites across all platforms', () => {
    useGameStore.getState().setLauncherFilter(['steam']);
    useGameStore.getState().toggleFavoritesOnly();

    expect(useGameStore.getState().filter).toMatchObject({ launchers: 'all', favoritesOnly: true });
  });

  it('removes a game when it is unstarred in Favorites', async () => {
    useGameStore.setState((state) => ({
      games: [game],
      filter: { ...state.filter, favoritesOnly: true },
    }));

    await useGameStore.getState().toggleFavorite(game.id);

    expect(toggleFavorite).toHaveBeenCalledWith(game.id);
    expect(useGameStore.getState().games).toEqual([]);
  });

  it('updates tracked playtime when a session-complete event arrives', () => {
    useGameStore.setState((state) => ({
      games: [game],
      filter: { ...state.filter, sortKey: 'recent', sortDir: 'desc' },
    }));

    playtimeListener?.({
      gameId: game.id,
      totalPlaytimeMinutes: 95,
      lastPlayedAt: 10,
      updatedAt: 10,
    });

    expect(useGameStore.getState().games[0]).toMatchObject({
      id: game.id,
      totalPlaytimeMinutes: 95,
      lastPlayedAt: 10,
      updatedAt: 10,
    });
  });
});

const release: NewRelease = {
  id: 'test-release',
  title: 'Test Release',
  summary: 'A test release.',
  releaseDate: '2025-01-01',
  coverArtUrl: null,
  trailerUrl: 'https://www.youtube.com/results?search_query=test',
  genres: ['Action'],
  platforms: ['PC'],
  developer: 'Test Studio',
};

describe('new releases', () => {
  it('switching to the releases view fetches releases once', async () => {
    releasesGetAll.mockResolvedValueOnce({ releases: [release] });

    useGameStore.getState().setView('releases');
    // setView kicks off an async load; wait a tick for it to resolve.
    await Promise.resolve();
    await Promise.resolve();

    expect(useGameStore.getState().view).toBe('releases');
    expect(releasesGetAll).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().releases).toEqual([release]);
  });

  it('does not re-fetch releases that are already loaded', () => {
    useGameStore.setState({ releases: [release] });
    useGameStore.getState().setView('releases');
    expect(releasesGetAll).not.toHaveBeenCalled();
  });

  it('returns to the library view when a platform is selected', () => {
    useGameStore.setState({ view: 'releases' });
    useGameStore.getState().setLauncherFilter(['steam']);
    expect(useGameStore.getState().view).toBe('library');
  });

  it('captures an error when loading releases fails', async () => {
    releasesGetAll.mockRejectedValueOnce(new Error('offline'));
    await useGameStore.getState().loadReleases();
    expect(useGameStore.getState().releasesError).toBe('offline');
    expect(useGameStore.getState().isLoadingReleases).toBe(false);
  });

  it('delegates trailer opening to the preload bridge', async () => {
    await useGameStore.getState().openTrailer(release.trailerUrl!);
    expect(openTrailer).toHaveBeenCalledWith(release.trailerUrl);
  });
});

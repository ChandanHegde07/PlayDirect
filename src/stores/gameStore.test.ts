import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from './gameStore';
import type { GameRecord } from '../types/game';

const getAll = vi.fn(async () => ({ games: [] as GameRecord[] }));
const toggleFavorite = vi.fn(async () => ({ ok: true }));

vi.stubGlobal('window', {
  playdirect: {
    library: {
      getAll,
      refresh: vi.fn(async () => ({ games: [] })),
      toggleFavorite,
      hide: vi.fn(async () => ({ ok: true })),
      onRefreshProgress: vi.fn(() => () => undefined),
    },
    game: { launch: vi.fn() },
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
  useGameStore.setState({
    games: [],
    isLoading: false,
    isRefreshing: false,
    refreshStatus: {},
    filter: {
      query: '',
      launchers: 'all',
      favoritesOnly: false,
      sortKey: 'name',
      sortDir: 'asc',
    },
  });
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
});

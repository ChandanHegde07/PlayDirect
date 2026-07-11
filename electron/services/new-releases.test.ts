import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureReleases, getNewReleases } from './new-releases';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  // Reset to unconfigured (curated) state between tests.
  configureReleases({});
});

describe('getNewReleases (curated fallback)', () => {
  beforeEach(() => configureReleases({})); // no API key -> curated catalog

  it('returns a non-empty curated catalog when no API key is configured', async () => {
    const releases = await getNewReleases();
    expect(releases.length).toBeGreaterThan(0);
  });

  it('sorts releases newest-first by release date', async () => {
    const releases = await getNewReleases();
    for (let i = 1; i < releases.length; i++) {
      expect(releases[i - 1].releaseDate >= releases[i].releaseDate).toBe(true);
    }
  });

  it('gives every release a title, summary, and https trailer URL', async () => {
    const releases = await getNewReleases();
    for (const r of releases) {
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.summary.length).toBeGreaterThan(0);
      expect(r.trailerUrl).toMatch(/^https:\/\//);
      if (r.coverArtUrl) expect(r.coverArtUrl).toMatch(/^https:\/\//);
    }
  });

  it('uses stable unique ids', async () => {
    const releases = await getNewReleases();
    const ids = releases.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

/** Fake RAWG endpoints: a list request plus per-game detail requests. */
function stubRawgFetch() {
  return vi.fn(async (input: string | URL) => {
    const url = String(input);
    const isDetail = /\/games\/\d+/.test(url);
    const body = isDetail
      ? { description_raw: 'A thrilling adventure across a vast open world.', developers: [{ name: 'Studio X' }] }
      : {
          results: [
            {
              id: 101,
              slug: 'game-a',
              name: 'Game A',
              released: '2025-05-01',
              background_image: 'https://media.rawg.io/a.jpg',
              genres: [{ name: 'Action' }],
              platforms: [{ platform: { name: 'PC' } }],
            },
            {
              id: 102,
              slug: 'game-b',
              name: 'Game B',
              released: '2025-06-15',
              background_image: 'https://media.rawg.io/b.jpg',
              genres: [{ name: 'RPG' }],
              platforms: [{ platform: { name: 'PS5' } }],
            },
          ],
        };
    return { ok: true, status: 200, json: async () => body } as unknown as Response;
  });
}

describe('getNewReleases (live RAWG)', () => {
  beforeEach(() => configureReleases({ apiKey: 'test-key' })); // no cacheDir -> caching skipped

  it('fetches and maps live releases when an API key is configured', async () => {
    const fetchMock = stubRawgFetch();
    vi.stubGlobal('fetch', fetchMock);

    const releases = await getNewReleases();

    // 1 list request + 1 detail request per game.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(releases).toHaveLength(2);
    // Newest-first ordering.
    expect(releases[0].title).toBe('Game B');
    expect(releases[0]).toMatchObject({
      id: 'rawg:102',
      coverArtUrl: 'https://media.rawg.io/b.jpg',
      developer: 'Studio X',
    });
    expect(releases[0].summary).toContain('thrilling adventure');
    expect(releases[0].trailerUrl).toMatch(/^https:\/\/www\.youtube\.com/);
  });

  it('falls back to the curated catalog when the live fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response),
    );

    const releases = await getNewReleases();
    // Curated ids are slugs, never the rawg: prefix.
    expect(releases.length).toBeGreaterThan(0);
    expect(releases.every((r) => !r.id.startsWith('rawg:'))).toBe(true);
  });

  it('orders upcoming releases soonest-first, then recent past releases', async () => {
    const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
    const dates: Record<number, string> = {
      1: iso(45), // upcoming, later  (e.g. August)
      2: iso(10), // upcoming, sooner (e.g. July)
      3: iso(-20), // already released
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        const detailMatch = url.match(/\/games\/(\d+)/);
        const body = detailMatch
          ? { description_raw: 'Summary.', developers: [{ name: 'Dev' }] }
          : {
              results: Object.entries(dates).map(([id, released]) => ({
                id: Number(id),
                slug: `g${id}`,
                name: `Game ${id}`,
                released,
                background_image: null,
                genres: [],
                platforms: [],
              })),
            };
        return { ok: true, status: 200, json: async () => body } as unknown as Response;
      }),
    );

    const releases = await getNewReleases();
    // Soonest upcoming first (id 2), then later upcoming (id 1), then past (id 3).
    expect(releases.map((r) => r.id)).toEqual(['rawg:2', 'rawg:1', 'rawg:3']);
  });
});

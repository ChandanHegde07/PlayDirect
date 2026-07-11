/**
 * New Releases (Discover) data source.
 *
 * Resolution order for `getNewReleases()`:
 *   1. Live fetch from the RAWG API   (when RAWG_API_KEY is configured)
 *   2. On-disk cache                  (12h TTL; also used if the live call fails)
 *   3. Curated fallback catalog       (always available, fully offline)
 *
 * This layering means the feature is "live" when a key is present, but never
 * breaks: no key, no network, or an API outage all degrade gracefully to
 * cached-then-curated data. Nothing above this module (IPC, preload, UI) has to
 * change regardless of which source answers.
 *
 * Get a free key at https://rawg.io/apidocs and run the app with
 * `RAWG_API_KEY=... npm run dev` (or set it in the packaged environment).
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { NewRelease } from '../../src/types/game';

// ---------------------------------------------------------------------------
// Configuration (injected once from the main process at startup)
// ---------------------------------------------------------------------------

interface ReleasesConfig {
  apiKey?: string;
  /** Directory to persist the cache file in (usually app.getPath('userData')). */
  cacheDir?: string;
}

let config: ReleasesConfig = {};

/** Called once from electron/main. Replaces any previous configuration. */
export function configureReleases(next: ReleasesConfig): void {
  config = { ...next };
}

const CACHE_FILE = 'new-releases-cache.json';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const FETCH_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 24;
const DETAIL_CONCURRENCY = 6;

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export interface GetReleasesOptions {
  /** Bypass the cache and force a fresh live fetch. */
  force?: boolean;
}

export async function getNewReleases(options: GetReleasesOptions = {}): Promise<NewRelease[]> {
  // No key configured -> curated catalog (offline, deterministic).
  if (!config.apiKey) return sortForDiscover(curatedReleases());

  if (!options.force) {
    const cached = await readCache();
    if (cached) return cached;
  }

  try {
    const live = await fetchLiveReleases(config.apiKey);
    if (live.length > 0) {
      await writeCache(live);
      return sortForDiscover(live);
    }
  } catch (err) {
    warn('live fetch failed, falling back', err);
  }

  // Live failed: prefer a (possibly stale) cache over the curated list.
  const stale = await readCache(true);
  return stale ?? sortForDiscover(curatedReleases());
}

// ---------------------------------------------------------------------------
// RAWG live fetch
// ---------------------------------------------------------------------------

interface RawgListGame {
  id: number;
  slug: string;
  name: string;
  released: string | null;
  background_image: string | null;
  genres?: { name: string }[];
  platforms?: { platform: { name: string } }[];
}

interface RawgListResponse {
  results?: RawgListGame[];
}

interface RawgGameDetail {
  description_raw?: string;
  developers?: { name: string }[];
}

async function fetchLiveReleases(apiKey: string): Promise<NewRelease[]> {
  const now = Date.now();
  const from = isoDate(now - 60 * 86_400_000); // 60 days ago
  const to = isoDate(now + 60 * 86_400_000); // 60 days ahead (upcoming)

  const listUrl = new URL('https://api.rawg.io/api/games');
  listUrl.searchParams.set('key', apiKey);
  listUrl.searchParams.set('dates', `${from},${to}`);
  listUrl.searchParams.set('ordering', '-released');
  listUrl.searchParams.set('page_size', String(PAGE_SIZE));

  const list = await fetchJson<RawgListResponse>(listUrl.toString());
  const games = list.results ?? [];

  // Enrich each game with a real summary + developer from its detail endpoint.
  return mapLimit(games, DETAIL_CONCURRENCY, async (game) => {
    let summary = '';
    let developer: string | null = null;
    try {
      const detailUrl = new URL(`https://api.rawg.io/api/games/${game.id}`);
      detailUrl.searchParams.set('key', apiKey);
      const detail = await fetchJson<RawgGameDetail>(detailUrl.toString());
      summary = summarize(detail.description_raw ?? '');
      developer = detail.developers?.[0]?.name ?? null;
    } catch (err) {
      warn(`detail fetch failed for ${game.name}`, err);
    }

    return toNewRelease(game, summary, developer);
  });
}

function toNewRelease(game: RawgListGame, summary: string, developer: string | null): NewRelease {
  const title = game.name;
  return {
    id: `rawg:${game.id}`,
    title,
    summary: summary || `${title} — details coming soon.`,
    releaseDate: game.released ?? '',
    coverArtUrl: game.background_image ?? null,
    // Prefer a YouTube search URL: always valid, and opened externally so the
    // renderer CSP / window-open policy stay untouched.
    trailerUrl: trailerSearch(title),
    genres: (game.genres ?? []).map((g) => g.name).slice(0, 4),
    platforms: (game.platforms ?? []).map((p) => p.platform.name),
    developer,
  };
}

// ---------------------------------------------------------------------------
// Disk cache
// ---------------------------------------------------------------------------

interface CacheFile {
  fetchedAt: number;
  releases: NewRelease[];
}

function cachePath(): string | null {
  return config.cacheDir ? path.join(config.cacheDir, CACHE_FILE) : null;
}

/** Returns cached releases, or null. Set `allowStale` to ignore the TTL. */
async function readCache(allowStale = false): Promise<NewRelease[] | null> {
  const file = cachePath();
  if (!file) return null;
  try {
    const parsed = JSON.parse(await readFile(file, 'utf-8')) as CacheFile;
    if (!Array.isArray(parsed.releases) || parsed.releases.length === 0) return null;
    const fresh = Date.now() - parsed.fetchedAt < CACHE_TTL_MS;
    if (!fresh && !allowStale) return null;
    return sortForDiscover(parsed.releases);
  } catch {
    return null; // missing or corrupt cache is not an error
  }
}

async function writeCache(releases: NewRelease[]): Promise<void> {
  const file = cachePath();
  if (!file) return;
  try {
    await mkdir(path.dirname(file), { recursive: true });
    const payload: CacheFile = { fetchedAt: Date.now(), releases };
    await writeFile(file, JSON.stringify(payload), 'utf-8');
  } catch (err) {
    warn('failed to write cache', err);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'PlayDirect/0.1' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Runs `fn` over `items` with a bounded number of concurrent tasks. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) || 0 }, worker));
  return results;
}

/** Condense a long description into a short, card-friendly summary. */
function summarize(raw: string, maxLength = 260): string {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const clipped = text.slice(0, maxLength);
  const lastSpace = clipped.lastIndexOf(' ');
  return `${clipped.slice(0, lastSpace > 0 ? lastSpace : maxLength).trimEnd()}…`;
}

function trailerSearch(title: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} official trailer`)}`;
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Orders releases the way a "what's coming" view should read: upcoming titles
 * first in chronological order (this month, then next month, …), followed by
 * already-released titles most-recent first. Games with an unknown date sink to
 * the bottom.
 */
function sortForDiscover(releases: NewRelease[]): NewRelease[] {
  const today = isoDate(Date.now());
  const upcoming: NewRelease[] = [];
  const released: NewRelease[] = [];
  for (const r of releases) {
    if (r.releaseDate && r.releaseDate >= today) upcoming.push(r);
    else released.push(r);
  }
  upcoming.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)); // soonest first
  released.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)); // most recent first
  return [...upcoming, ...released];
}

function warn(message: string, err?: unknown): void {
  // Deliberately console-only to keep this module free of electron imports so
  // it stays unit-testable in a plain Node/vitest environment.
  console.warn(`[new-releases] ${message}`, err ?? '');
}

// ---------------------------------------------------------------------------
// Curated fallback catalog
// ---------------------------------------------------------------------------

function steamHeader(appId: number): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
}

interface CuratedRelease {
  id: string;
  title: string;
  summary: string;
  releaseDate: string;
  steamAppId: number | null;
  genres: string[];
  platforms: string[];
  developer: string | null;
}

const CURATED: CuratedRelease[] = [
  {
    id: 'monster-hunter-wilds',
    title: 'Monster Hunter Wilds',
    summary:
      'The next mainline Monster Hunter drops you into a living, seamless ecosystem where dynamic weather and roaming herds reshape every hunt. Track colossal beasts across shifting biomes with an all-new Focus combat system.',
    releaseDate: '2025-02-28',
    steamAppId: 2246340,
    genres: ['Action', 'RPG', 'Co-op'],
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    developer: 'Capcom',
  },
  {
    id: 'kingdom-come-deliverance-ii',
    title: 'Kingdom Come: Deliverance II',
    summary:
      'Henry returns in a sprawling, historically grounded RPG set in 15th-century Bohemia. Talk, fight, or sneak your way through a reactive medieval world where every choice and skill is earned.',
    releaseDate: '2025-02-04',
    steamAppId: 1771300,
    genres: ['RPG', 'Open World', 'Simulation'],
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    developer: 'Warhorse Studios',
  },
  {
    id: 'assassins-creed-shadows',
    title: "Assassin's Creed Shadows",
    summary:
      'Feudal Japan comes alive through two playable protagonists: the shinobi Naoe and the legendary samurai Yasuke. Switch between stealth and open combat across a dynamic world of changing seasons.',
    releaseDate: '2025-03-20',
    steamAppId: 3159330,
    genres: ['Action', 'Open World', 'Stealth'],
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    developer: 'Ubisoft',
  },
  {
    id: 'ff7-rebirth-pc',
    title: 'Final Fantasy VII Rebirth',
    summary:
      'Cloud and his companions leave Midgar behind for a breathtaking open world in the second chapter of the Remake trilogy, now on PC. Explore, battle, and uncover the mystery of a fate long foretold.',
    releaseDate: '2025-01-23',
    steamAppId: 2909400,
    genres: ['RPG', 'Action', 'Adventure'],
    platforms: ['PC', 'PS5'],
    developer: 'Square Enix',
  },
  {
    id: 'black-myth-wukong',
    title: 'Black Myth: Wukong',
    summary:
      'A stunning action-RPG rooted in Chinese mythology and Journey to the West. Master the staff, shape-shift into powerful forms, and face breathtaking bosses as the Destined One.',
    releaseDate: '2024-08-20',
    steamAppId: 2358720,
    genres: ['Action', 'RPG', 'Soulslike'],
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    developer: 'Game Science',
  },
  {
    id: 'metaphor-refantazio',
    title: 'Metaphor: ReFantazio',
    summary:
      "From the creators of Persona, a bold fantasy RPG about conquering fear and inequality. Command Archetypes in stylish turn-based combat while a nation decides its next king.",
    releaseDate: '2024-10-11',
    steamAppId: 2679460,
    genres: ['JRPG', 'Turn-Based', 'Fantasy'],
    platforms: ['PC', 'PS5', 'PS4', 'Xbox Series X|S'],
    developer: 'Atlus',
  },
  {
    id: 'silent-hill-2-remake',
    title: 'Silent Hill 2',
    summary:
      'The revered psychological horror classic is rebuilt from the ground up. Return to the fog-drenched town as James Sunderland, drawn by a letter from his late wife into a nightmare of guilt and grief.',
    releaseDate: '2024-10-08',
    steamAppId: 2124490,
    genres: ['Horror', 'Survival', 'Psychological'],
    platforms: ['PC', 'PS5'],
    developer: 'Bloober Team',
  },
  {
    id: 'stalker-2',
    title: 'S.T.A.L.K.E.R. 2: Heart of Chornobyl',
    summary:
      'Return to the Exclusion Zone in a massive open-world survival FPS. Brave anomalies, mutants, and rival factions in one of the largest and most atmospheric worlds ever built on a next-gen engine.',
    releaseDate: '2024-11-20',
    steamAppId: 1643320,
    genres: ['FPS', 'Survival', 'Open World'],
    platforms: ['PC', 'Xbox Series X|S'],
    developer: 'GSC Game World',
  },
  {
    id: 'dragon-age-veilguard',
    title: 'Dragon Age: The Veilguard',
    summary:
      "BioWare's return to Thedas. Rally a band of seven companions to stop ancient elven gods from tearing the world apart, in a fast, cinematic action-RPG full of choice and consequence.",
    releaseDate: '2024-10-31',
    steamAppId: 1845910,
    genres: ['RPG', 'Action', 'Fantasy'],
    platforms: ['PC', 'PS5', 'Xbox Series X|S'],
    developer: 'BioWare',
  },
  {
    id: 'elden-ring-shadow-erdtree',
    title: 'Elden Ring: Shadow of the Erdtree',
    summary:
      "The colossal expansion to FromSoftware's masterpiece. Step into the Land of Shadow to unravel Miquella's story, wield new weapons and spells, and challenge some of the toughest bosses yet.",
    releaseDate: '2024-06-21',
    steamAppId: 2778580,
    genres: ['Soulslike', 'Action', 'RPG'],
    platforms: ['PC', 'PS5', 'PS4', 'Xbox Series X|S'],
    developer: 'FromSoftware',
  },
];

function curatedReleases(): NewRelease[] {
  return CURATED.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    releaseDate: r.releaseDate,
    coverArtUrl: r.steamAppId ? steamHeader(r.steamAppId) : null,
    trailerUrl: trailerSearch(r.title),
    genres: r.genres,
    platforms: r.platforms,
    developer: r.developer,
  }));
}

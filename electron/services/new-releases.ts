/**
 * New Releases (Discover) data source.
 *
 * This returns a curated catalog of recent / upcoming notable releases so the
 * feature works fully offline and deterministically, with no API keys to
 * manage. It is intentionally structured so it can later be swapped for a live
 * source (RAWG, IGDB, Steam storefront, etc.) without touching the IPC layer,
 * preload, or UI: just make `getNewReleases()` async-fetch and map into the
 * same `NewRelease[]` shape.
 *
 * Notes on the data:
 * - `coverArtUrl` uses Steam's public header CDN, which is allowed by the
 *   renderer CSP (`img-src https:`) and is stable per app id.
 * - `trailerUrl` uses a YouTube search URL rather than a hardcoded video id so
 *   the link is always valid and never rots. The URL is opened in the user's
 *   default browser (see the shell:open-external IPC handler), never embedded,
 *   which keeps the app's strict CSP and window-open policy intact.
 */
import type { NewRelease } from '../../src/types/game';

function steamHeader(appId: number): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
}

function trailerSearch(title: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} official trailer`)}`;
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

/**
 * Returns curated new releases sorted newest-first. Async by design so a live
 * data source can be dropped in without changing any caller.
 */
export async function getNewReleases(): Promise<NewRelease[]> {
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
  })).sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
}

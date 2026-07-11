export type LauncherId =
  | 'steam'
  | 'epic'
  | 'ea'
  | 'ubisoft'
  | 'gog'
  | 'riot'
  | 'battlenet'
  | 'standalone';

export interface GameRecord {
  id: string;                 // stable hash: `${launcher}:${appId|path}`
  launcher: LauncherId;
  title: string;
  installDir: string;
  executablePath: string | null;
  launchCommand: string;      // protocol URL or direct exe invocation
  coverArtUrl: string | null;
  version: string | null;
  installedSizeBytes: number | null;
  lastPlayedAt: number | null; // epoch ms
  totalPlaytimeMinutes: number | null;
  isFavorite: boolean;
  isHidden: boolean;
  firstSeenAt: number;
  updatedAt: number;
}

export interface ScanResult {
  launcher: LauncherId;
  games: Omit<GameRecord, 'isFavorite' | 'isHidden' | 'firstSeenAt' | 'updatedAt'>[];
  errors: string[];
}

export interface LauncherIntegration {
  id: LauncherId;
  displayName: string;
  /** Cheap check: is this launcher installed at all on this machine? */
  isInstalled(): Promise<boolean>;
  /** Full scan for installed games owned by this launcher. */
  scan(): Promise<ScanResult>;
  /** Launch a specific game by its GameRecord. */
  launch(game: GameRecord): Promise<void>;
}

/**
 * A newly released or upcoming game surfaced in the Discover view. This is
 * editorial/catalog data (not something the user owns), so it deliberately
 * shares nothing with GameRecord beyond a title and cover.
 */
export interface NewRelease {
  id: string;
  title: string;
  /** One or two sentence hook shown on the card and in the detail modal. */
  summary: string;
  /** ISO date string (YYYY-MM-DD) of the release. */
  releaseDate: string;
  coverArtUrl: string | null;
  /** External trailer URL (opened in the user's browser, never embedded). */
  trailerUrl: string | null;
  genres: string[];
  platforms: string[];
  developer: string | null;
}

export type SortKey = 'name' | 'recent' | 'installDate' | 'platform' | 'size';

export interface LibraryFilter {
  query: string;
  launchers: LauncherId[] | 'all';
  favoritesOnly: boolean;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
}

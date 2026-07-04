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

export type SortKey = 'name' | 'recent' | 'installDate' | 'platform' | 'size';

export interface LibraryFilter {
  query: string;
  launchers: LauncherId[] | 'all';
  favoritesOnly: boolean;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
}

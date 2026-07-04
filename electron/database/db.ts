import Database from 'better-sqlite3';
import path from 'node:path';
import type { GameRecord, LibraryFilter } from '../../src/types/game';

let db: Database.Database | null = null;

export function initDatabase(userDataDir: string): void {
  const dbPath = path.join(userDataDir, 'playdirect.db');
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL'); // avoid blocking reads during writes
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
}

function requireDb(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDatabase() first.');
  return db;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS games (
  id                    TEXT PRIMARY KEY,
  launcher              TEXT NOT NULL,
  title                 TEXT NOT NULL,
  install_dir           TEXT NOT NULL,
  executable_path       TEXT,
  launch_command        TEXT NOT NULL,
  cover_art_url         TEXT,
  version               TEXT,
  installed_size_bytes  INTEGER,
  last_played_at        INTEGER,
  total_playtime_minutes INTEGER,
  is_favorite           INTEGER NOT NULL DEFAULT 0,
  is_hidden             INTEGER NOT NULL DEFAULT 0,
  first_seen_at         INTEGER NOT NULL,
  updated_at            INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_launcher ON games(launcher);
CREATE INDEX IF NOT EXISTS idx_games_title ON games(title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_games_last_played ON games(last_played_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function rowToGame(row: any): GameRecord {
  return {
    id: row.id,
    launcher: row.launcher,
    title: row.title,
    installDir: row.install_dir,
    executablePath: row.executable_path,
    launchCommand: row.launch_command,
    coverArtUrl: row.cover_art_url,
    version: row.version,
    installedSizeBytes: row.installed_size_bytes,
    lastPlayedAt: row.last_played_at,
    totalPlaytimeMinutes: row.total_playtime_minutes,
    isFavorite: !!row.is_favorite,
    isHidden: !!row.is_hidden,
    firstSeenAt: row.first_seen_at,
    updatedAt: row.updated_at,
  };
}

/** Upsert scan results, preserving favorite/hidden flags and first_seen_at for existing rows. */
export function upsertGames(
  games: Omit<GameRecord, 'isFavorite' | 'isHidden' | 'firstSeenAt'>[],
  now: number,
): void {
  const conn = requireDb();
  const upsert = conn.prepare(`
    INSERT INTO games (
      id, launcher, title, install_dir, executable_path, launch_command,
      cover_art_url, version, installed_size_bytes, last_played_at,
      total_playtime_minutes, is_favorite, is_hidden, first_seen_at, updated_at
    ) VALUES (
      @id, @launcher, @title, @installDir, @executablePath, @launchCommand,
      @coverArtUrl, @version, @installedSizeBytes, @lastPlayedAt,
      @totalPlaytimeMinutes, 0, 0, @now, @now
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      install_dir = excluded.install_dir,
      executable_path = excluded.executable_path,
      launch_command = excluded.launch_command,
      cover_art_url = COALESCE(excluded.cover_art_url, games.cover_art_url),
      version = excluded.version,
      installed_size_bytes = excluded.installed_size_bytes,
      last_played_at = COALESCE(excluded.last_played_at, games.last_played_at),
      total_playtime_minutes = COALESCE(excluded.total_playtime_minutes, games.total_playtime_minutes),
      updated_at = excluded.updated_at
  `);

  const txn = conn.transaction((rows: typeof games) => {
    for (const g of rows) {
      upsert.run({ ...g, now });
    }
  });
  txn(games);
}

export function getAllGames(filter?: Partial<LibraryFilter>): GameRecord[] {
  const conn = requireDb();
  let query = 'SELECT * FROM games WHERE is_hidden = 0';
  const params: Record<string, unknown> = {};

  if (filter?.query) {
    query += ' AND title LIKE @query COLLATE NOCASE';
    params.query = `%${filter.query}%`;
  }
  if (filter?.launchers && filter.launchers !== 'all' && filter.launchers.length > 0) {
    query += ` AND launcher IN (${filter.launchers.map((_, idx) => `@l${idx}`).join(',')})`;
    filter.launchers.forEach((l, idx) => (params[`l${idx}`] = l));
  }
  if (filter?.favoritesOnly) {
    query += ' AND is_favorite = 1';
  }

  const sortColumn: Record<NonNullable<LibraryFilter['sortKey']>, string> = {
    name: 'title COLLATE NOCASE',
    recent: 'last_played_at',
    installDate: 'first_seen_at',
    platform: 'launcher',
    size: 'installed_size_bytes',
  };
  const col = sortColumn[filter?.sortKey ?? 'name'];
  const dir = filter?.sortDir === 'desc' ? 'DESC' : 'ASC';
  query += ` ORDER BY ${col} ${dir}`;

  const rows = conn.prepare(query).all(params);
  return rows.map(rowToGame);
}

export function setFavorite(gameId: string, isFavorite: boolean): void {
  requireDb().prepare('UPDATE games SET is_favorite = @fav WHERE id = @id').run({ id: gameId, fav: isFavorite ? 1 : 0 });
}

export function setHidden(gameId: string, isHidden: boolean): void {
  requireDb().prepare('UPDATE games SET is_hidden = @hidden WHERE id = @id').run({ id: gameId, hidden: isHidden ? 1 : 0 });
}

export function setLastPlayed(gameId: string, lastPlayedAt: number): void {
  requireDb()
    .prepare('UPDATE games SET last_played_at = @lastPlayedAt, updated_at = @lastPlayedAt WHERE id = @id')
    .run({ id: gameId, lastPlayedAt });
}

export function addPlaytimeSession(gameId: string, startedAt: number, endedAt: number): GameRecord | null {
  if (endedAt <= startedAt) return getGameById(gameId);

  const sessionMinutes = Math.max(1, Math.round((endedAt - startedAt) / 60_000));
  requireDb()
    .prepare(`
      UPDATE games
      SET total_playtime_minutes = COALESCE(total_playtime_minutes, 0) + @sessionMinutes,
          last_played_at = @endedAt,
          updated_at = @endedAt
      WHERE id = @id
    `)
    .run({ id: gameId, sessionMinutes, endedAt });

  return getGameById(gameId);
}

export function getGameById(gameId: string): GameRecord | null {
  const row = requireDb().prepare('SELECT * FROM games WHERE id = ?').get(gameId);
  return row ? rowToGame(row) : null;
}

import { useState } from 'react';
import type { GameRecord } from '../types/game';
import { useGameStore } from '../stores/gameStore';

const LAUNCHER_LABEL: Record<GameRecord['launcher'], string> = {
  steam: 'Steam',
  epic: 'Epic Games',
  ea: 'EA App',
  ubisoft: 'Ubisoft Connect',
  gog: 'GOG Galaxy',
  riot: 'Riot Client',
  battlenet: 'Battle.net',
  standalone: 'Standalone',
};

function formatSize(bytes: number | null): string {
  if (!bytes) return '—';
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}

function formatLastPlayed(ts: number | null): string {
  if (!ts) return 'Never played';
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  if (days === 0) return 'Played today';
  if (days === 1) return 'Played yesterday';
  return `Played ${days}d ago`;
}

function formatPlaytime(totalMinutes: number | null): string {
  if (!totalMinutes || totalMinutes < 1) return 'No playtime tracked';
  if (totalMinutes < 60) return `${totalMinutes}m played`;

  const hours = totalMinutes / 60;
  return hours >= 10 ? `${Math.round(hours)}h played` : `${hours.toFixed(1)}h played`;
}

export function GameCard({ game }: { game: GameRecord }) {
  const { launchGame, toggleFavorite } = useGameStore();
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  async function handleLaunch() {
    setLaunching(true);
    setLaunchError(null);
    const result = await launchGame(game.id);
    setLaunching(false);
    if (!result.ok) setLaunchError(result.error ?? 'Launch failed');
  }

  return (
    <article className="game-card group relative overflow-hidden">
      <button
        onClick={() => toggleFavorite(game.id)}
        aria-label={game.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        className="favorite-button absolute top-3 right-3 z-20 no-drag"
      >
        <span className={game.isFavorite ? 'text-signal' : 'text-slate-400'}>★</span>
      </button>

      <div className="relative aspect-[3/4] bg-base-800 flex items-center justify-center overflow-hidden">
        {game.coverArtUrl ? (
          <img src={game.coverArtUrl} alt={game.title} className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="cover-placeholder">
            <span>{game.title.slice(0, 1)}</span>
          </div>
        )}
        <div className="cover-shade" />
        <button
          onClick={handleLaunch}
          disabled={launching}
          className="play-overlay no-drag"
          aria-label={`Play ${game.title}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 7 8 5-8 5z" /></svg>
        </button>
      </div>

      <div className="p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="platform-pill">{LAUNCHER_LABEL[game.launcher]}</span>
          <span className="font-mono text-[10px] text-slate-600">{formatSize(game.installedSizeBytes)}</span>
        </div>
        <h3 className="font-display truncate text-[15px] font-semibold tracking-[0.01em] text-slate-100" title={game.title}>
          {game.title}
        </h3>
        <p className="mt-1 text-[11px] text-slate-500">{formatLastPlayed(game.lastPlayedAt)}</p>
        <p className="mt-1 text-[11px] text-slate-600">{formatPlaytime(game.totalPlaytimeMinutes)}</p>
        <button
          onClick={handleLaunch}
          disabled={launching}
          className="play-button mt-4 w-full py-2 no-drag"
        >
          {launching ? 'Launching…' : 'Play now'}
        </button>
        {launchError && <p className="mt-1 text-xs text-signal">{launchError}</p>}
      </div>
    </article>
  );
}

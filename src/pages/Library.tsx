import { useEffect } from 'react';
import { useGameStore } from '../stores/gameStore';
import { GameCard } from '../components/GameCard';
import type { LauncherId } from '../types/game';

const PLATFORM_NAMES: Record<LauncherId, string> = {
  steam: 'Steam',
  epic: 'Epic Games',
  ea: 'EA App',
  ubisoft: 'Ubisoft Connect',
  gog: 'GOG Galaxy',
  riot: 'Riot Client',
  battlenet: 'Battle.net',
  standalone: 'Standalone',
};

export function Library() {
  const { games, filter, isLoading, isRefreshing, refreshStatus, loadLibrary, refreshLibrary } = useGameStore();
  const selectedPlatform = filter.launchers === 'all' ? null : filter.launchers[0];
  const platformName = selectedPlatform ? PLATFORM_NAMES[selectedPlatform] : null;

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  if (isLoading && games.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-slate-500">
        <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-signal" />
        <p className="text-sm">Loading your library…</p>
      </div>
    );
  }

  if (games.length === 0) {
    const isFiltered = selectedPlatform !== null || filter.favoritesOnly || filter.query.trim().length > 0;
    let eyebrow = 'Welcome to PlayDirect';
    let title = 'Bring your games together';
    let description =
      'PlayDirect scans Steam, Epic Games, EA App, Ubisoft Connect, GOG Galaxy, Riot Client, and Battle.net for installed titles.';

    if (platformName) {
      eyebrow = platformName;
      title = `No ${platformName} games installed`;
      description = `No installed games were found for ${platformName}. Install a game there, then scan your library again.`;
    } else if (filter.favoritesOnly) {
      eyebrow = 'Favorites';
      title = 'No favorite games yet';
      description = 'Select the star on any game to keep it close at hand.';
    } else if (filter.query.trim()) {
      eyebrow = 'Search results';
      title = 'No matching games';
      description = `Nothing in your library matches “${filter.query.trim()}”. Try another title or platform.`;
    }

    return (
      <main className="flex flex-1 items-center justify-center px-8 pb-16">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-signal/10 bg-signal/[0.05] shadow-[0_0_60px_rgba(45,212,191,0.08)]">
            <svg className="h-9 w-9 fill-none stroke-signal" viewBox="0 0 24 24" strokeWidth="1.5" aria-hidden="true">
              <path d="M8 8h8l3 2.5 1.5 6.5a2 2 0 0 1-3.4 1.8L15 16.5H9l-2.1 2.3A2 2 0 0 1 3.5 17L5 10.5 8 8Z" />
              <path d="M8 11v3M6.5 12.5h3M15.5 12h.01M18 14h.01" />
            </svg>
          </div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-signal/70">{eyebrow}</p>
          <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">
            {description}
          </p>
          <button
            onClick={() => refreshLibrary()}
            disabled={isRefreshing}
            className="scan-button no-drag mx-auto mt-7 max-w-[190px]"
          >
            {isRefreshing ? 'Scanning…' : isFiltered ? 'Scan again' : 'Find my games'}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-y-auto px-7 pb-8">
      <div className="mb-7 flex items-end justify-between">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-signal/70">
            {platformName ? 'Platform library' : filter.favoritesOnly ? 'Your collection' : 'Your collection'}
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white">
            {platformName ?? (filter.favoritesOnly ? 'Favorites' : 'Game Library')}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {games.length} {games.length === 1 ? 'game' : 'games'} ready to launch
          </p>
        </div>
        <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
          <span className="h-2 w-2 rounded-full bg-signal shadow-[0_0_12px_rgba(94,234,212,0.8)]" />
          Library synced
        </div>
      </div>
      {isRefreshing && (
        <div className="mb-5 rounded-xl border border-signal/10 bg-signal/[0.04] px-4 py-3 text-xs text-slate-400 font-mono">
          {Object.entries(refreshStatus)
            .map(([launcher, status]) => `${launcher}: ${status}`)
            .join(' · ')}
        </div>
      )}
      <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))' }}>
        {games.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </div>
    </main>
  );
}

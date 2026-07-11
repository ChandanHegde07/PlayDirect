import { useGameStore } from '../stores/gameStore';
import type { LauncherId } from '../types/game';

const LAUNCHERS: { id: LauncherId; label: string; short: string }[] = [
  { id: 'steam', label: 'Steam', short: 'S' },
  { id: 'epic', label: 'Epic Games', short: 'E' },
  { id: 'ea', label: 'EA App', short: 'EA' },
  { id: 'ubisoft', label: 'Ubisoft Connect', short: 'U' },
  { id: 'gog', label: 'GOG Galaxy', short: 'G' },
  { id: 'riot', label: 'Riot Client', short: 'R' },
  { id: 'battlenet', label: 'Battle.net', short: 'B' },
];

export function Sidebar() {
  const { filter, view, setView, setLauncherFilter, toggleFavoritesOnly, refreshLibrary, isRefreshing, games } =
    useGameStore();

  const activeLauncher = filter.launchers === 'all' ? null : filter.launchers[0];
  const inLibrary = view === 'library';

  return (
    <aside className="relative z-20 flex w-64 shrink-0 flex-col border-r border-white/[0.06] bg-[#0b0b0b] p-4">
      <div className="drag-region flex items-center gap-3 px-2 pt-2 pb-7">
        <div className="brand-mark" aria-hidden="true">
          <span />
        </div>
        <div>
          <h1 className="font-display text-xl font-semibold tracking-[0.01em] text-white">PlayDirect</h1>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-500">One library</p>
        </div>
      </div>

      <button
        onClick={() => setLauncherFilter('all')}
        className={`nav-item no-drag ${inLibrary && activeLauncher === null && !filter.favoritesOnly ? 'nav-item-active' : ''}`}
      >
        <span className="nav-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h6.5V12H4zM13.5 5.5H20V12h-6.5zM4 15h6.5v3.5H4zM13.5 15H20v3.5h-6.5z" /></svg>
        </span>
        <span className="flex-1">Library</span>
        <span className="nav-count">{games.length}</span>
      </button>

      <button
        onClick={() => toggleFavoritesOnly()}
        className={`nav-item no-drag ${inLibrary && filter.favoritesOnly ? 'nav-item-active' : ''}`}
      >
        <span className="nav-icon star-icon">★</span>
        <span className="flex-1">Favorites</span>
      </button>

      <button
        onClick={() => setView('releases')}
        className={`nav-item no-drag ${view === 'releases' ? 'nav-item-active' : ''}`}
      >
        <span className="nav-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 7 9 5-9 5zM4 5v14" /></svg>
        </span>
        <span className="flex-1">New Releases</span>
        <span className="nav-badge">NEW</span>
      </button>

      <div className="mt-7">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">Platforms</p>
        <nav className="flex flex-col gap-1">
          {LAUNCHERS.map((l) => (
            <button
              key={l.id}
              onClick={() => setLauncherFilter([l.id])}
              className={`nav-item no-drag ${inLibrary && activeLauncher === l.id ? 'nav-item-active' : ''}`}
            >
              <span className="platform-badge">{l.short}</span>
              <span className="truncate">{l.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="mt-auto pt-5">
        <button
          onClick={() => refreshLibrary()}
          disabled={isRefreshing}
          className="scan-button no-drag group"
        >
          <svg className={isRefreshing ? 'animate-spin' : 'group-hover:rotate-180'} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2.34 5.66M20 5v6h-6" />
          </svg>
          {isRefreshing ? 'Scanning library…' : 'Scan for games'}
        </button>
        <p className="mt-3 text-center text-[10px] tracking-[0.12em] text-slate-700">PlayDirect v1.0.2</p>
      </div>
    </aside>
  );
}

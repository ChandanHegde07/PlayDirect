import { useGameStore } from '../stores/gameStore';
import type { SortKey } from '../types/game';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'recent', label: 'Recently played' },
  { key: 'installDate', label: 'Install date' },
  { key: 'platform', label: 'Platform' },
  { key: 'size', label: 'Size' },
];

export function TopBar() {
  const { filter, setQuery, setSort } = useGameStore();

  return (
    <header className="drag-region flex h-[72px] shrink-0 items-center gap-3 border-b border-white/[0.06] px-7">
      <div className="relative flex-1 max-w-lg">
        <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 fill-none stroke-slate-500" viewBox="0 0 24 24" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
        </svg>
        <input
          value={filter.query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search games, launchers and platforms"
          aria-label="Search games"
          className="search-input no-drag w-full py-2.5 pl-10 pr-4 text-sm text-slate-200"
        />
      </div>
      <select
        value={filter.sortKey}
        onChange={(e) => setSort(e.target.value as SortKey, filter.sortDir)}
        aria-label="Sort library"
        className="sort-select no-drag px-3 py-2.5 text-sm text-slate-300"
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.key} value={opt.key}>
            Sort: {opt.label}
          </option>
        ))}
      </select>
    </header>
  );
}

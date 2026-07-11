import { useEffect, useState } from 'react';
import { useGameStore } from '../stores/gameStore';
import { ReleaseCard } from '../components/ReleaseCard';
import { ReleaseModal } from '../components/ReleaseModal';
import type { NewRelease } from '../types/game';

export function NewReleases() {
  const { releases, isLoadingReleases, releasesError, loadReleases, openTrailer } = useGameStore();
  const [selected, setSelected] = useState<NewRelease | null>(null);

  useEffect(() => {
    if (releases.length === 0) void loadReleases();
  }, [releases.length, loadReleases]);

  return (
    <main className="flex-1 overflow-y-auto">
      <header className="drag-region flex items-start justify-between gap-4 border-b border-white/[0.06] px-7 pb-6 pt-7">
        <div className="flex flex-col gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">Discover</p>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-white">New Releases</h2>
          <p className="mt-1 text-sm text-slate-500">
            Fresh and upcoming games — read a quick summary and watch the trailer before you buy.
          </p>
        </div>
        <button
          onClick={() => loadReleases(true)}
          disabled={isLoadingReleases}
          className="releases-refresh no-drag group"
          aria-label="Refresh new releases"
        >
          <svg className={isLoadingReleases ? 'animate-spin' : 'group-hover:rotate-180'} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2.34 5.66M20 5v6h-6" />
          </svg>
          {isLoadingReleases ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <div className="px-7 py-7">
        {isLoadingReleases && releases.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24 text-slate-500">
            <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-signal" />
            <p className="text-sm">Loading new releases…</p>
          </div>
        ) : releasesError ? (
          <div className="mx-auto max-w-md py-24 text-center">
            <h3 className="font-display text-xl font-semibold text-white">Couldn’t load new releases</h3>
            <p className="mt-2 text-sm text-slate-500">{releasesError}</p>
            <button onClick={() => loadReleases()} className="scan-button no-drag mx-auto mt-6 max-w-[190px]">
              Try again
            </button>
          </div>
        ) : (
          <div
            className="grid gap-5"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}
          >
            {releases.map((release) => (
              <ReleaseCard key={release.id} release={release} onOpen={setSelected} />
            ))}
          </div>
        )}

        <footer className="release-attribution">
          <span>
            Release data powered by{' '}
            <button
              type="button"
              className="release-attribution__link no-drag"
              onClick={() => openTrailer('https://rawg.io')}
            >
              RAWG
            </button>
          </span>
          <span className="release-attribution__note">For personal, non-commercial use only.</span>
        </footer>
      </div>

      {selected && <ReleaseModal release={selected} onClose={() => setSelected(null)} />}
    </main>
  );
}

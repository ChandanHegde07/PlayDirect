import { useEffect, useState } from 'react';
import type { NewRelease } from '../types/game';
import { useGameStore } from '../stores/gameStore';

function formatReleaseDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export function ReleaseModal({ release, onClose }: { release: NewRelease; onClose: () => void }) {
  const openTrailer = useGameStore((state) => state.openTrailer);
  const [trailerError, setTrailerError] = useState<string | null>(null);
  const [openingTrailer, setOpeningTrailer] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function handleWatchTrailer() {
    if (!release.trailerUrl) return;
    setOpeningTrailer(true);
    setTrailerError(null);
    const result = await openTrailer(release.trailerUrl);
    setOpeningTrailer(false);
    if (!result.ok) setTrailerError(result.error ?? 'Could not open trailer');
  }

  return (
    <div className="release-modal-backdrop no-drag" onClick={onClose} role="presentation">
      <div
        className="release-modal"
        role="dialog"
        aria-modal="true"
        aria-label={release.title}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="release-modal-close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>

        <div className="relative aspect-[16/9] w-full overflow-hidden bg-base-800">
          {release.coverArtUrl ? (
            <img src={release.coverArtUrl} alt={release.title} className="h-full w-full object-cover" />
          ) : (
            <div className="cover-placeholder">
              <span>{release.title.slice(0, 1)}</span>
            </div>
          )}
          <div className="release-modal-hero-shade" />
          {release.trailerUrl && (
            <button
              onClick={handleWatchTrailer}
              disabled={openingTrailer}
              className="release-trailer-hero no-drag"
              aria-label={`Watch ${release.title} trailer`}
            >
              <span className="release-trailer-hero__icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 7 8 5-8 5z" /></svg>
              </span>
              {openingTrailer ? 'Opening trailer…' : 'Watch trailer'}
            </button>
          )}
        </div>

        <div className="release-modal-body">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">{release.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-400">
            <span>{formatReleaseDate(release.releaseDate)}</span>
            {release.developer && (
              <>
                <span className="text-slate-700">•</span>
                <span>{release.developer}</span>
              </>
            )}
          </div>

          <p className="mt-4 text-sm leading-6 text-slate-300">{release.summary}</p>

          {release.genres.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">Genres</p>
              <div className="flex flex-wrap gap-1.5">
                {release.genres.map((g) => (
                  <span key={g} className="release-tag">{g}</span>
                ))}
              </div>
            </div>
          )}

          {release.platforms.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">Platforms</p>
              <div className="flex flex-wrap gap-1.5">
                {release.platforms.map((p) => (
                  <span key={p} className="release-tag release-tag--muted">{p}</span>
                ))}
              </div>
            </div>
          )}

          {release.trailerUrl && (
            <button
              onClick={handleWatchTrailer}
              disabled={openingTrailer}
              className="scan-button no-drag mt-6"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="fill-current stroke-none">
                <path d="m9 7 8 5-8 5z" />
              </svg>
              {openingTrailer ? 'Opening trailer…' : 'Watch trailer'}
            </button>
          )}
          {trailerError && <p className="mt-2 text-xs text-signal">{trailerError}</p>}
          <p className="mt-3 text-[11px] text-slate-600">The trailer opens in your default web browser.</p>
        </div>
      </div>
    </div>
  );
}

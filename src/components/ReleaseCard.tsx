import type { NewRelease } from '../types/game';

function formatReleaseDate(iso: string): { label: string; upcoming: boolean } {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { label: iso, upcoming: false };

  const upcoming = date.getTime() > Date.now();
  const label = date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  return { label, upcoming };
}

export function ReleaseCard({ release, onOpen }: { release: NewRelease; onOpen: (release: NewRelease) => void }) {
  const { label, upcoming } = formatReleaseDate(release.releaseDate);

  return (
    <article className="release-card group no-drag" onClick={() => onOpen(release)}>
      <div className="relative aspect-[16/9] overflow-hidden bg-base-800">
        {release.coverArtUrl ? (
          <img
            src={release.coverArtUrl}
            alt={release.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className="cover-placeholder">
            <span>{release.title.slice(0, 1)}</span>
          </div>
        )}
        <div className="release-card-shade" />
        <span className={`release-date-pill ${upcoming ? 'release-date-pill--upcoming' : ''}`}>
          {upcoming ? 'Coming' : 'Out now'} · {label}
        </span>
        <span className="release-play-cue" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="m9 7 8 5-8 5z" /></svg>
        </span>
      </div>

      <div className="p-4">
        <h3 className="font-display truncate text-[15px] font-semibold tracking-[0.01em] text-slate-100" title={release.title}>
          {release.title}
        </h3>
        {release.developer && <p className="mt-0.5 text-[11px] text-slate-500">{release.developer}</p>}
        <p className="mt-2 line-clamp-2 text-[12px] leading-5 text-slate-400">{release.summary}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {release.genres.slice(0, 3).map((g) => (
            <span key={g} className="release-tag">{g}</span>
          ))}
        </div>
      </div>
    </article>
  );
}

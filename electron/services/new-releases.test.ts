import { describe, expect, it } from 'vitest';
import { getNewReleases } from './new-releases';

describe('getNewReleases', () => {
  it('returns a non-empty curated catalog', async () => {
    const releases = await getNewReleases();
    expect(releases.length).toBeGreaterThan(0);
  });

  it('sorts releases newest-first by release date', async () => {
    const releases = await getNewReleases();
    for (let i = 1; i < releases.length; i++) {
      expect(releases[i - 1].releaseDate >= releases[i].releaseDate).toBe(true);
    }
  });

  it('gives every release a title, summary, and https trailer URL', async () => {
    const releases = await getNewReleases();
    for (const r of releases) {
      expect(r.title.length).toBeGreaterThan(0);
      expect(r.summary.length).toBeGreaterThan(0);
      expect(r.trailerUrl).toMatch(/^https:\/\//);
      if (r.coverArtUrl) expect(r.coverArtUrl).toMatch(/^https:\/\//);
    }
  });

  it('uses stable unique ids', async () => {
    const releases = await getNewReleases();
    const ids = releases.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

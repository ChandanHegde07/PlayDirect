# Testing Strategy

## Unit tests (Vitest)
Target pure logic with no Electron runtime dependency: the VDF parser (`electron/utils/vdf.test.ts`), ID hashing (`stableGameId`), filter/sort query building, and Zustand store reducers. Run with `npm test`.

The New Releases feature is covered here too, since its service is deliberately free of `electron` imports:
- `electron/services/new-releases.test.ts` — verifies the curated fallback (non-empty, unique ids, https trailer URLs), the live RAWG path with a stubbed global `fetch` (list + per-game detail requests, field mapping), fallback to the curated catalog when the live fetch fails, and the upcoming-first ordering.
- `src/stores/gameStore.test.ts` — covers the New Releases store slice: switching to the releases view triggers a single fetch, already-loaded releases are not re-fetched, navigating back to a platform restores the library view, load errors are captured, and `openTrailer` delegates to the preload bridge.

## Integration tests
Exercise `electron/database/db.ts` against a real temporary SQLite file (not mocked) to verify upsert semantics — especially that `isFavorite`/`isHidden`/`firstSeenAt` survive a re-scan while `title`/`installedSizeBytes`/etc. update. Exercise `launcher-manager.refreshLibrary()` against integrations swapped for fixtures that return canned `ScanResult`s, verifying partial-failure isolation (one integration throwing doesn't drop the others' results).

## End-to-end tests (Playwright + `_electron`)
Launch the actual built Electron binary (`e2e/library.spec.ts`) and drive the real UI: search, sort, launch-button click (against a fixture launcher that no-ops instead of actually starting a game), favorite toggling. Run against `PLAYDIRECT_FIXTURE_LIBRARY=1` so CI doesn't depend on real installed games on the runner. Run with `npm run test:e2e`.

## Manual / exploratory
Each new launcher integration should be validated on a real machine with that launcher actually installed before being marked complete — manifest formats drift between launcher client versions in ways that are hard to fully unit test against without a corpus of real manifest samples.

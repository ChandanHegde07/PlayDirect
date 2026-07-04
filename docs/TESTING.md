# Testing Strategy

## Unit tests (Vitest)
Target pure logic with no Electron runtime dependency: the VDF parser (`electron/utils/vdf.test.ts`), ID hashing (`stableGameId`), filter/sort query building, and Zustand store reducers. Run with `npm test`.

## Integration tests
Exercise `electron/database/db.ts` against a real temporary SQLite file (not mocked) to verify upsert semantics — especially that `isFavorite`/`isHidden`/`firstSeenAt` survive a re-scan while `title`/`installedSizeBytes`/etc. update. Exercise `launcher-manager.refreshLibrary()` against integrations swapped for fixtures that return canned `ScanResult`s, verifying partial-failure isolation (one integration throwing doesn't drop the others' results).

## End-to-end tests (Playwright + `_electron`)
Launch the actual built Electron binary (`e2e/library.spec.ts`) and drive the real UI: search, sort, launch-button click (against a fixture launcher that no-ops instead of actually starting a game), favorite toggling. Run against `PLAYDIRECT_FIXTURE_LIBRARY=1` so CI doesn't depend on real installed games on the runner. Run with `npm run test:e2e`.

## Manual / exploratory
Each new launcher integration should be validated on a real machine with that launcher actually installed before being marked complete — manifest formats drift between launcher client versions in ways that are hard to fully unit test against without a corpus of real manifest samples.

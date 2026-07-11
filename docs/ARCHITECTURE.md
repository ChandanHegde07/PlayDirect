# PlayDirect Architecture

## Process model

PlayDirect follows Electron's standard three-context split, kept strictly separated:

- **Main process** (`electron/main`) — Node.js environment. Owns the SQLite database, all filesystem/registry access, and launcher integrations. Nothing here is reachable from the renderer except through IPC.
- **Preload** (`electron/preload`) — runs in an isolated world with access to a limited slice of Node APIs. Exposes exactly one global, `window.playdirect`, built from `contextBridge.exposeInMainWorld`. This is the only bridge between renderer and main.
- **Renderer** (`src/`) — React + TypeScript + Tailwind. No Node integration, no direct filesystem access, sandboxed (`sandbox: true`). Talks to main exclusively through `window.playdirect.*`.

```
┌─────────────────────┐        IPC (validated)        ┌──────────────────────┐
│      Renderer        │ ─────────────────────────────▶│    Main process      │
│  React / Zustand      │◀───────────────────────────── │  (Node.js)           │
│  (sandboxed, no Node) │        push events             │                      │
└─────────────────────┘                                 │  ┌────────────────┐  │
                                                          │  │ launcher-manager│  │
                                                          │  └────────────────┘  │
                                                          │        │ per-launcher │
                                                          │        ▼             │
                                                          │  integrations/{steam, │
                                                          │  epic, ea, ubisoft,   │
                                                          │  gog, riot, battlenet}│
                                                          │        │             │
                                                          │        ▼             │
                                                          │   SQLite (better-    │
                                                          │   sqlite3, WAL mode) │
                                                          └──────────────────────┘
```

## Why this stack

- **Electron** — only realistic option for a single codebase shipping native-feeling apps to both Windows and macOS with full filesystem/registry access, which game detection fundamentally requires (a pure web app cannot read `libraryfolders.vdf` or the Windows registry).
- **better-sqlite3** over an async driver — game libraries are read far more often than written, and better-sqlite3's synchronous API removes an entire class of race conditions when handling upserts from N concurrent launcher scans; it runs fully in the main process off the renderer's critical path.
- **Zustand** over Redux — the state shape here (a game list + a filter object) doesn't need Redux's action/reducer ceremony; Zustand gives the same predictability with a fraction of the boilerplate.
- **Vite + vite-plugin-electron** — fast HMR for the renderer during development, and a single build pipeline that also compiles the main/preload TypeScript, rather than maintaining a separate webpack config for each process.

## Launcher integration contract

Every launcher (`electron/integrations/<name>/index.ts`) implements the same `LauncherIntegration` interface (`src/types/game.ts`):

```ts
interface LauncherIntegration {
  id: LauncherId;
  displayName: string;
  isInstalled(): Promise<boolean>;
  scan(): Promise<ScanResult>;
  launch(game: GameRecord): Promise<void>;
}
```

Adding a new launcher means writing one new folder implementing this interface and registering it in `electron/services/launcher-manager.ts`'s `ALL_INTEGRATIONS` array — nothing else in the app (database, IPC, UI) needs to change. This is deliberate: the two fully-implemented integrations (Steam, Epic) and five documented stubs (EA, Ubisoft, GOG, Riot, Battle.net) all conform to the same shape.

## Library refresh flow

1. Renderer calls `window.playdirect.library.refresh()`.
2. Main's `refreshLibrary()` runs `Promise.allSettled` over every installed launcher's `scan()` concurrently — I/O-bound work (reading manifest files, querying SQLite/registry) benefits from concurrency, and one launcher's failure never blocks the others.
3. Each launcher pushes `library:refresh-progress` events back to the renderer as it starts/finishes, so the UI can show live per-launcher status instead of one opaque spinner.
4. Results are upserted into SQLite by stable ID (`launcher:hash`), preserving user-set fields (`isFavorite`, `isHidden`, `firstSeenAt`) across re-scans via `ON CONFLICT DO UPDATE` with `COALESCE`.
5. Main returns the fresh, filtered game list; renderer replaces its Zustand `games` array.

## New Releases (Discover) data source

The New Releases view (`src/pages/NewReleases.tsx`) is a read-only discovery surface that is independent of the installed-library pipeline above. It is served by `electron/services/new-releases.ts`, which resolves data through three layers so the feature never breaks:

1. **Live** — fetched from the [RAWG API](https://rawg.io/apidocs) when a key is configured. The game list is enriched with a real summary + developer via each title's detail endpoint, using bounded concurrency and per-request timeouts (`AbortController`).
2. **Disk cache** — merged results are written to `new-releases-cache.json` in `app.getPath('userData')` with a 12h TTL. The cache is reused on subsequent loads and, crucially, used as a (possibly stale) fallback if a live call fails.
3. **Curated fallback** — a built-in offline catalog, used when no key is present or every other source fails.

```
getNewReleases({ force })
   │
   ├─ no API key ─────────────▶ curated catalog
   │
   ├─ cache fresh (<12h) ─────▶ cached releases        (skipped when force=true)
   │
   ├─ live fetch ok ──────────▶ write cache ▶ live releases
   │
   └─ live fetch fails ───────▶ stale cache ▶ else curated catalog
```

Key design points:

- **Zero-config for end users**: the RAWG key is injected at build time via Vite's `define` (`__RAWG_API_KEY__` in `vite.config.ts`, sourced from `.env`), so shipped apps work without any user setup. `RAWG_API_KEY` in the environment still overrides it for local development.
- **Configuration is injected, not imported**: `configureReleases({ apiKey, cacheDir })` is called once from `electron/main/index.ts`. The service deliberately avoids importing `electron`/`electron-log` (it logs via `console`) so it stays unit-testable in a plain Node/Vitest environment.
- **Ordering**: results are sorted upcoming-first (soonest release first), then already-released titles most-recent first, matching how a "what's coming" view should read.
- **IPC surface**: two channels back this view — `releases:get-all` (with an optional `force` to bypass the cache) and `shell:open-external` (used to open trailer/attribution links in the OS browser). Both are declared in `electron/ipc/channels.ts` and exposed through `window.playdirect.releases`.
- **Trailers are opened, never embedded**: to keep the renderer CSP and window-open policy intact, trailers open in the user's default browser rather than in an in-app iframe (see `docs/SECURITY.md`).

## Background monitoring / incremental scanning (roadmap item, architecture reserved)

`refreshLibrary` is written to be callable safely on a timer or filesystem-watcher trigger. The intended production behavior (see `docs/ROADMAP.md`) is: `chokidar` watches each detected launcher's install-root directories; a debounced (~2s) partial re-scan of just the changed launcher fires `refreshLibrary` scoped to that one integration, instead of a full re-scan across all seven.

## Error handling strategy

- Integration-level errors (a malformed manifest, a locked SQLite file, a missing registry key) are collected into `ScanResult.errors` and logged via `electron-log`; they never throw past `scan()` and never abort sibling integrations.
- IPC handlers validate every argument's shape before touching the database or filesystem (see `electron/ipc/handlers.ts`) and return `{ ok: false, error }` shapes rather than letting exceptions cross the IPC boundary unhandled.
- The renderer never crashes on a failed refresh/launch — it surfaces the specific error inline (e.g. per-card launch-failure text) and leaves the rest of the library interactive.

## Logging strategy

`electron-log` writes to the platform-appropriate log directory (`app.getPath('logs')` equivalent) with daily rotation, at `info` level in production and `debug` in development. Renderer-side errors are not logged to disk by default in this scaffold — wiring `electron-log`'s renderer transport is a one-line addition (`electron-log/renderer`) when telemetry is prioritized.

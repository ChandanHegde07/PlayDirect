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

## Background monitoring / incremental scanning (roadmap item, architecture reserved)

`refreshLibrary` is written to be callable safely on a timer or filesystem-watcher trigger. The intended production behavior (see `docs/ROADMAP.md`) is: `chokidar` watches each detected launcher's install-root directories; a debounced (~2s) partial re-scan of just the changed launcher fires `refreshLibrary` scoped to that one integration, instead of a full re-scan across all seven.

## Error handling strategy

- Integration-level errors (a malformed manifest, a locked SQLite file, a missing registry key) are collected into `ScanResult.errors` and logged via `electron-log`; they never throw past `scan()` and never abort sibling integrations.
- IPC handlers validate every argument's shape before touching the database or filesystem (see `electron/ipc/handlers.ts`) and return `{ ok: false, error }` shapes rather than letting exceptions cross the IPC boundary unhandled.
- The renderer never crashes on a failed refresh/launch — it surfaces the specific error inline (e.g. per-card launch-failure text) and leaves the rest of the library interactive.

## Logging strategy

`electron-log` writes to the platform-appropriate log directory (`app.getPath('logs')` equivalent) with daily rotation, at `info` level in production and `debug` in development. Renderer-side errors are not logged to disk by default in this scaffold — wiring `electron-log`'s renderer transport is a one-line addition (`electron-log/renderer`) when telemetry is prioritized.

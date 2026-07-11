# Development Roadmap

## Phase 0 — Scaffold (this deliverable)
- Electron + React + TS + Tailwind project skeleton, secure process model, IPC contract.
- SQLite schema + upsert-based sync logic.
- Steam and Epic integrations fully implemented; EA, Ubisoft, GOG, Riot, Battle.net stubbed with documented detection strategies.
- Library UI: grid, search, sort, launcher filter, favorites.
- New Releases (Discover) view: live RAWG data with disk cache + curated offline fallback, short summaries, and browser-opened trailers (see `docs/ARCHITECTURE.md`).

## Phase 1 — Detection completeness (2–3 weeks)
- Implement EA App (registry + `.mfst`/EA Desktop cache parsing).
- Implement Ubisoft Connect (registry `Installs` key + YAML config parser).
- Implement GOG Galaxy (`better-sqlite3` read-only query against `galaxy-2.0.db`).
- Implement Riot Client executable resolution per title (currently install-path only).
- Implement Battle.net (`.build.info` scanning across known install roots).
- Standalone-game heuristics: common install directories (`Program Files`, `Program Files (x86)`, user-configured extra roots) cross-referenced against a curated signature list to avoid false positives.

## Phase 2 — Live library & background scanning (1–2 weeks)
- `chokidar` watchers on each detected launcher's library folders; debounced incremental re-scan on filesystem change instead of full manual refresh.
- System tray presence + "launch on startup" option.
- Metadata caching layer (cover art, descriptions) with a local cache dir and TTL, so repeated scans don't re-fetch static data. *(Partially delivered: the New Releases service already implements a TTL-based JSON disk cache in `userData`; extend the same pattern to installed-library cover art/metadata.)*

## Phase 3 — Playtime & achievements (2 weeks)
- Steam Web API integration (owned games, playtime, achievements) — requires user-supplied Steam API key stored via `electron-store` (encrypted at rest with `safeStorage`).
- Local playtime tracking fallback for launchers without a public API: track process start/stop of the resolved executable.

## Phase 4 — UX polish (1–2 weeks)
- Light mode theme pass (tokens already namespaced in `tailwind.config.js` for a `light` variant).
- Keyboard navigation across the grid, command-palette style quick-launch (Cmd/Ctrl+K).
- Animated transitions on refresh/launch states (Framer Motion), kept subtle per design guidance.

## Phase 5 — Packaging & release (1 week)
- Code signing certificates wired into CI (`CSC_LINK`/`CSC_KEY_PASSWORD` for Windows, Apple notarization vars for macOS).
- `electron-updater` publish pipeline against GitHub Releases.
- Crash reporting (Sentry or electron's built-in crashReporter) opt-in.

## Phase 6+ — Future expansion (backlog, architecture already accommodates)
- Cloud sync of favorites/hidden state via a thin backend (the `GameRecord` shape is already sync-friendly — one row per game, last-write-wins on `updatedAt`).
- Screenshot management, mod management, controller support, friends list integration.
- Plugin ecosystem: the `LauncherIntegration` interface is the seed of a plugin API — a signed, sandboxed plugin loader could let third parties ship new integrations without a PlayDirect release.
- FPS overlay / performance monitoring: would require a native overlay module (separate from this Electron shell) — flagged as a distinct native-code workstream, not a simple extension of the current app.
- AI-powered gaming assistant: out of scope for the launcher core; would consume the existing game metadata as context for a separate assistant surface.

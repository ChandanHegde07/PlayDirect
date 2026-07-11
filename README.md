# PlayDirect

A cross-platform desktop game launcher built on **Electron**, **React**, and **TypeScript**. PlayDirect scans installed games from Steam, Epic Games, EA App, Ubisoft Connect, GOG Galaxy, Riot Client, and Battle.net into one unified, searchable library, and launches any game with one click.

![PlayDirect Screenshot](images/Direct_Play.png)

---

## Features

- **Unified library view** — all your games, all launchers, one searchable grid
- **New Releases discovery** — browse new and upcoming titles with a short summary, cover art, and a one-click trailer that opens in your browser
- **Search, sort, and filter** — by launcher, favorites, name, recency, install date, or size
- **Favorites** — star the games you play most
- **One-click launch** — directly launches the installed executable via each launcher's protocol
- **Fast detection** — real manifest parsing for Steam and Epic Games; configurable path-based detection for the rest
- **Persistent metadata** — install size, last played timestamp, and favorite state stored in SQLite
- **Auto-refresh** — rescan any time to pick up newly installed games
- **Secure by default** — context-bridge IPC, strict CSP, no Node.js exposure to renderer

---

## Status

This is a working scaffold, not a finished product:

- **Fully implemented**: Steam and Epic Games detection (real manifest parsing, no mocks), full app shell (main/preload/renderer), SQLite persistence, IPC layer, library UI (search/sort/filter/favorites), security hardening, build/packaging config.
- **Stubbed with documented detection strategy**: EA App, Ubisoft Connect, GOG Galaxy, Riot Client (partial — install paths work, executable resolution doesn't yet), Battle.net. See the comment block at the top of each `electron/integrations/<name>/index.ts` for exactly what's needed to finish it, and `docs/ROADMAP.md` Phase 1 for sequencing.

See `docs/ARCHITECTURE.md` for the full design, `docs/SECURITY.md` for the security posture, `docs/ROADMAP.md` for what's next, and `docs/TESTING.md` for the test strategy.

---

## Getting started

```bash
npm install
npm run dev        # starts Vite + Electron in dev mode with HMR
npm run typecheck  # TypeScript compiler, no emit
npm test           # unit tests (Vitest)
npm run test:e2e   # end-to-end tests (Playwright + Electron)
```

Prerequisites:

- Node.js 22+
- npm 9+
- macOS for `.dmg` builds, Windows for `.exe` builds (or use electron-builder `--dir` for cross-platform testing)

---

## Building installers

```bash
npm run build       # tsc -> vite build -> electron-builder
```

Outputs a Windows NSIS `.exe` and a macOS `.dmg` (universal x64 + arm64) under `release/`, per `electron-builder.yml`.

Code signing and notarization are handled through CI environment variables (`CSC_LINK` / `CSC_KEY_PASSWORD` on Windows, `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` on macOS) — nothing is committed to the repo.

Auto-update is wired via `electron-updater` against GitHub Releases. Update the `publish` block in `electron-builder.yml` to point to your own org/repo.

---

## Testing builds (manual install)

PlayDirect is currently distributed as **manual installs** for testers — no auto-update is published yet.

1. Build on the target OS (the `.dmg` must be built on macOS, the `.exe` on Windows):
   ```bash
   npm run build
   ```
2. Grab the installer from the `release/` folder:
   - macOS: `release/PlayDirect-<version>.dmg`
   - Windows: `release/PlayDirect Setup <version>.exe`
3. Share that file with testers. To install:
   - **macOS** — open the `.dmg` and drag PlayDirect to Applications. The build is unsigned, so on first launch use **right-click → Open** (or allow it under System Settings → Privacy & Security).
   - **Windows** — run the `.exe`. The build is unsigned, so click **More info → Run anyway** if SmartScreen appears.
4. To ship a new test build, bump `version` in `package.json`, rebuild, and share the new installer (testers reinstall over the old one).

> Auto-updates are already wired via `electron-updater`; when you're ready to move off manual installs, publish releases to GitHub (e.g. `electron-builder --publish always`) and existing installs will update themselves.

---

## Project layout

```
PlayDirect/
├── electron/
│   ├── main/           # app lifecycle, window creation, security config
│   ├── preload/        # the only bridge exposed to the renderer
│   ├── ipc/            # channel contract + validated handlers
│   ├── services/       # launcher-manager (scans) + new-releases (Discover catalog)
│   ├── integrations/    # one folder per launcher, same interface
│   ├── database/       # better-sqlite3 schema + queries
│   └── utils/          # vdf parser, etc.
├── src/
│   ├── components/      # GameCard, Sidebar, TopBar, ReleaseCard, ReleaseModal
│   ├── pages/           # Library, NewReleases
│   ├── stores/          # Zustand game store
│   └── types/           # shared GameRecord / NewRelease / IPC types
├── e2e/                 # Playwright end-to-end tests
└── docs/                # architecture, security, roadmap, testing
```

---

## Adding a new launcher integration

1. Create `electron/integrations/<name>/index.ts` implementing `LauncherIntegration` from `src/types/game.ts` (`isInstalled`, `scan`, `launch`).
2. Register it in `ALL_INTEGRATIONS` in `electron/services/launcher-manager.ts`.
3. Nothing else changes — database, IPC, and UI are all launcher-agnostic by design.

---

## New Releases (Discover)

The **New Releases** view surfaces new and upcoming games, each with cover art, a short summary, and a trailer.

Data is resolved by `electron/services/new-releases.ts` in this order:

1. **Live** — fetched from the [RAWG API](https://rawg.io/apidocs) when `RAWG_API_KEY` is set.
2. **Cache** — results are cached to `new-releases-cache.json` in the app's `userData` dir (12h TTL) and reused if a live call fails, so the view stays fast and works offline.
3. **Curated fallback** — a built-in catalog used when no key is configured or everything else fails.

Because of this layering the feature always works; adding a key just makes it live. Get a free key at [rawg.io/apidocs](https://rawg.io/apidocs).

**Local development** — put the key in a `.env` file (gitignored):

```bash
cp .env.example .env       # then paste your key into RAWG_API_KEY
npm run dev
```

**Shipping to users (zero config for them)** — the key in `.env` is baked into the packaged main-process bundle at build time via Vite's `define` (see `vite.config.ts`), so downloaded apps work with no setup:

```bash
npm run build              # reads .env, bakes RAWG_API_KEY into the app
```

In CI, set `RAWG_API_KEY` as an environment secret instead of committing `.env`.

> **Security note:** a key baked into a distributed desktop app is extractable by anyone who unpacks it (asar is packaging, not encryption). RAWG's free key is low-risk and rate-limited, but if you need the key truly hidden, route requests through a small backend proxy and point the app at that instead.

> **Licensing:** the New Releases view uses the RAWG free tier, which is for **personal, non-commercial use only** and requires attribution. A "Release data powered by RAWG" credit is shown at the bottom of the New Releases view to satisfy this. For any commercial use, switch to a paid RAWG plan (or another provider) and review their terms.

The in-app **Refresh** button forces a fresh fetch that bypasses the cache. Trailers open in the user's default browser via the `shell:open-external` IPC handler, which only accepts validated `https:` URLs — nothing is embedded, so the app's strict CSP and window-open policy stay intact.

---

## License

MIT

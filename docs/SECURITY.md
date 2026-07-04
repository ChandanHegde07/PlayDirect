# Security Implementation

| Control | Where | Notes |
|---|---|---|
| Context isolation | `electron/main/index.ts` (`contextIsolation: true`) | Renderer JS runs in a separate world from preload; cannot reach preload's closures directly. |
| No Node integration | `electron/main/index.ts` (`nodeIntegration: false`) | Renderer has no `require`, no `process`, no `fs`. |
| Sandboxed renderer | `electron/main/index.ts` (`sandbox: true`) | OS-level sandboxing of the renderer process. |
| Minimal preload surface | `electron/preload/index.ts` | Exposes exactly the methods in `PlayDirectApi` — no generic `ipcRenderer.invoke` passthrough, so the renderer cannot invoke arbitrary channels. |
| IPC input validation | `electron/ipc/handlers.ts` | Every handler checks argument shape (`isNonEmptyString`, etc.) before touching the DB or filesystem; malformed calls throw/return an error rather than executing. |
| Content-Security-Policy | `index.html` | Restricts script/style origins to `'self'`; images allowed from `https:`/`data:` for cover art. |
| External navigation containment | `electron/main/index.ts` (`setWindowOpenHandler`, `will-navigate`) | Any link that isn't the app's own bundle opens in the OS default browser instead of a new/rogue BrowserWindow. |
| Path traversal protection | `electron/integrations/base.ts` (`dirSizeBytes`) | Directory walks are bounded (`maxEntries`), skip symlinks to avoid loop-based DoS, and never write — only read for size calculation. |
| No arbitrary code execution | All integrations | Launching a game always goes through `shell.openExternal` (protocol handlers) or `execFile` with a fixed executable path resolved from a manifest, never `exec`/`spawn` with a shell or string concatenation of user input. |
| Single-instance lock | `electron/main/index.ts` | Prevents two copies of the app writing to the same SQLite file concurrently. |
| Auto-update | `electron-updater` | Update artifacts are only fetched from the configured publish provider (GitHub Releases) and are signature-verified by electron-updater before install. |

## Threat model notes

- **Untrusted manifest content**: `.acf`, `.item`, and future `.yml`/protobuf manifests are treated as untrusted input from third-party launchers already installed on the user's machine. Parsers (`electron/utils/vdf.ts`) are written defensively (bounded loops, try/catch per file) so one corrupted manifest can't crash a scan.
- **Cover art URLs**: currently limited to Steam's own CDN pattern; if third-party metadata sources are added later, sanitize/allowlist the resulting URLs before rendering `<img src>`.
- **Code signing**: Windows and macOS builds are configured (`electron-builder.yml`) to consume signing credentials from CI environment variables only — never committed to the repo.

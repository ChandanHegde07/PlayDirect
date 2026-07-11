# Security Implementation

| Control | Where | Notes |
|---|---|---|
| Context isolation | `electron/main/index.ts` (`contextIsolation: true`) | Renderer JS runs in a separate world from preload; cannot reach preload's closures directly. |
| No Node integration | `electron/main/index.ts` (`nodeIntegration: false`) | Renderer has no `require`, no `process`, no `fs`. |
| Sandboxed renderer | `electron/main/index.ts` (`sandbox: true`) | OS-level sandboxing of the renderer process. |
| Minimal preload surface | `electron/preload/index.ts` | Exposes exactly the methods in `PlayDirectApi` — no generic `ipcRenderer.invoke` passthrough, so the renderer cannot invoke arbitrary channels. |
| IPC input validation | `electron/ipc/handlers.ts` | Every handler checks argument shape (`isNonEmptyString`, etc.) before touching the DB or filesystem; malformed calls throw/return an error rather than executing. |
| Content-Security-Policy | `index.html` | Restricts script/style origins to `'self'`; images allowed from `https:`/`data:` for cover art. Trailers are opened externally rather than embedded, so no `frame-src` relaxation is needed. |
| External navigation containment | `electron/main/index.ts` (`setWindowOpenHandler`, `will-navigate`) | Any link that isn't the app's own bundle opens in the OS default browser instead of a new/rogue BrowserWindow. |
| Validated external opener | `electron/ipc/handlers.ts` (`shell:open-external`) | The New Releases view opens trailer/attribution links via this channel, which accepts **only well-formed `https:` URLs** (parsed with `new URL()`); `file:`, `javascript:`, custom protocols, and malformed input are rejected before reaching `shell.openExternal`. |
| Path traversal protection | `electron/integrations/base.ts` (`dirSizeBytes`) | Directory walks are bounded (`maxEntries`), skip symlinks to avoid loop-based DoS, and never write — only read for size calculation. |
| No arbitrary code execution | All integrations | Launching a game always goes through `shell.openExternal` (protocol handlers) or `execFile` with a fixed executable path resolved from a manifest, never `exec`/`spawn` with a shell or string concatenation of user input. |
| Single-instance lock | `electron/main/index.ts` | Prevents two copies of the app writing to the same SQLite file concurrently. |
| Auto-update | `electron-updater` | Update artifacts are only fetched from the configured publish provider (GitHub Releases) and are signature-verified by electron-updater before install. |

## Threat model notes

- **Untrusted manifest content**: `.acf`, `.item`, and future `.yml`/protobuf manifests are treated as untrusted input from third-party launchers already installed on the user's machine. Parsers (`electron/utils/vdf.ts`) are written defensively (bounded loops, try/catch per file) so one corrupted manifest can't crash a scan.
- **Cover art URLs**: installed-library covers use Steam's own CDN pattern; the New Releases view additionally renders cover art from the RAWG CDN and the Steam CDN (curated fallback). All are HTTPS and constrained by the `img-src https:` CSP directive. If further third-party metadata sources are added, sanitize/allowlist the resulting URLs before rendering `<img src>`.
- **Trailer / external links**: trailer URLs are never embedded or navigated to in-app. They are handed to the `shell:open-external` IPC handler, which validates they are `https:` before opening them in the OS browser, so a malformed or hostile URL cannot trigger in-app navigation or arbitrary protocol execution.
- **Baked-in RAWG API key**: to give end users a zero-config experience, the RAWG key is compiled into the packaged main-process bundle at build time (`__RAWG_API_KEY__` via Vite `define`). This means the key is **extractable** from a distributed build (asar is packaging, not encryption). This is an accepted trade-off for a free, rate-limited, read-only key; it is kept out of source control via `.env` (gitignored). For a secret that must stay private, front the API with a backend proxy instead of shipping the key.
- **Code signing**: Windows and macOS builds are configured (`electron-builder.yml`) to consume signing credentials from CI environment variables only — never committed to the repo.

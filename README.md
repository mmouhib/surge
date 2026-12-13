# ⚡ Surge — a modern torrent client

A full BitTorrent client with a glassy, fast **Vue 3** interface. The engine is
[WebTorrent](https://github.com/webtorrent/webtorrent) running in Node (real TCP/µTP peers, DHT, trackers,
PEX, LSD, UPnP — it talks to the normal BitTorrent swarm, not just WebRTC).

```
Vue 3 + Pinia + Vite  ⇄  WebSocket (1 Hz push) + REST  ⇄  Node · Express · WebTorrent
```

## Run it

**As a desktop app** (Electron):

```bash
npm install
npm run desktop      # builds the UI and opens the Surge window
```

The window has a native title bar with live speeds, a tray icon (Show · Pause all · Resume all · Turtle mode · Quit)
and **keeps downloading when you close it** — quit from the tray menu or with `Ctrl+Q`. Only one copy runs at a time:
launching Surge again, or passing it a magnet link / `.torrent` path (`electron . "magnet:?xt=…"`), hands the
request to the running copy. Window size and position are remembered. Windows may ask once to allow Surge through
the firewall — that is what lets peers connect.

**As a headless web app** (browser UI, e.g. for a server or NAS):

```bash
npm run serve        # builds the UI, then serves everything on http://127.0.0.1:8787
```

Development with hot reload (UI on http://localhost:5173, API on :8787):

```bash
npm run dev
```

The desktop app and the web server share the same data folder, so they show the same torrents (don't run both at once).
Environment: `PORT` (default 8787; the desktop app falls back to a random port if it is taken) · `HOST` (default 127.0.0.1) · `SURGE_DATA` (default `~/.surge`; holds
`settings.json`, `state.json` and saved `.torrent` files). Default download folder: `~/Downloads/Surge`.

## Features

**Downloading**
- Magnet links, info hashes, `.torrent` files and `.torrent` URLs — paste anywhere, drag & drop, or use the dialog
- Preview a `.torrent` and pick files *before* it starts; batch-add several magnets at once
- Per-file priorities (Skip / Normal / High), folder tri-state checkboxes, file filter
- Queueing (max active downloads), force-start, move to top/bottom, sequential mode
- Pause / resume / re-check / re-announce, seed-ratio limit, categories with optional per-category folders
- Global speed limits + one-click **turtle mode** (alternative limits)
- **Stream while downloading**: play video/audio/images in the browser (HTTP Range, seeks re-prioritise pieces) or download a single file
- Create torrents from any file/folder on the machine and seed immediately (private flag, trackers, piece size)
- Open the containing folder, copy magnet, save the `.torrent`
- State survives restarts *and* crashes: piece maps are checkpointed so nothing is re-verified from scratch

**Interface**
- Dark / light / system themes, 5 accent palettes, comfortable or compact rows
- Live throughput chart (smooth 60 fps canvas, hover tooltips), status donut, lifetime stats
- Details drawer: Overview · Files · Peers (client detection, speeds) · Trackers · Piece map
- Command palette (`Ctrl/⌘ K`), multi-select with Shift/Ctrl, context menus, toasts, desktop notifications
- Responsive down to phone width
- **7 languages**: English, Français, Español, Ελληνικά, Русский, Italiano and العربية (full right-to-left layout).
  Picked automatically from your browser/OS, switchable in Settings → Language or the command palette; the tray menu follows too

**Shortcuts** — `Ctrl/⌘+K` palette · `Ctrl/⌘+O` add · paste a magnet anywhere · `/` search · `Del` remove · `Esc` close

## Performance notes

**Piece selection.** WebTorrent's rarest-first picker scans every piece on each request and keeps re-offering pieces
you already have, so its cost grows with the number of pieces. Surge (a) installs a drop-in picker
(`server/picker.js`) that skips finished pieces — identical choices, 2–4× less overhead — and (b) in **Auto** mode
(Settings → Downloads → Piece selection) switches torrents above 4000 pieces to sequential order, where rarest-first
would cap throughput. `Rarest first` and `Sequential` can also be forced, and the per-torrent *Sequential download*
switch always wins. Measured on loopback (256 MB, one seeder — a CPU ceiling, not an internet speed):

| Pieces | Stock rarest | Surge picker | Sequential |
| ---: | ---: | ---: | ---: |
| 1,024 | 20 MB/s | 44 MB/s | 108 MB/s |
| 2,048 | 13 MB/s | 37 MB/s | 124 MB/s |
| 4,096 | 6 MB/s | 27 MB/s | 102 MB/s |
| 8,192 | did not finish (~5) | 16 MB/s | 80 MB/s |

Reproduce with `npm run bench` (`-- --size 256 --pieces 256,128,64,32`); `npm test` property-tests the picker.
Sequential order is less friendly to the swarm than rarest-first; Auto only uses it where rarest-first can't keep up.

**Connections.** 100 per torrent by default (was 55), and a random listening port is chosen once and remembered so
router forwarding / UPnP stays valid between launches (if it is busy, a free port is used for that session).

## Releases

Every push to `main` publishes a **GitHub Release** automatically (`.github/workflows/release.yml`):

| Platform | File |
| --- | --- |
| Windows (x64) | `Surge-Setup-<version>-win-x64.exe` — installer, per-user, choose the folder |
| Debian / Ubuntu (x64) | `surge-torrent_<version>_amd64.deb` — `sudo apt install ./surge-torrent_<version>_amd64.deb` |

- **Version** is `MAJOR.MINOR` from `package.json` plus the commit count on `main` (`1.0.12`, `1.0.13`, …). Bump the minor/major in `package.json` for bigger releases.
- **Changelog** is generated from git history by `scripts/changelog.mjs`: Conventional Commits (`feat:`, `fix(scope):`, `feat!:`) are grouped into sections, plain commits are grouped by their leading verb, and bullet lists in the commit body become detail lines. Add `[skip changelog]` to a commit message to leave it out.
- **Every build is tested before publishing**: the workflow installs the real package on Windows and Ubuntu (under Xvfb) and boots it with `--smoke-test`, which must serve its UI and connect before the release is created. Docs-only pushes (`*.md`) don't release.
- Each release includes `SHA256SUMS.txt`. Installers are **not code-signed**, so Windows SmartScreen will warn on first run.
- Dry run: Actions → Release → *Run workflow* (leave "dry run" ticked) builds and tests without publishing.
- Build locally: `npm run pack:win` or `npm run pack:linux` (output in `release/`).

## Translations

Strings live in `src/i18n/locales/*.json` (flat dotted keys, `{placeholders}`, CLDR plural objects). The translator is a
small dependency-free module (`src/i18n/index.js`) because `vue-i18n` compiles messages with `eval`, which Surge's
Content-Security-Policy forbids. Languages load lazily, so only the active one is downloaded.

```bash
npm run i18n:check          # every language: same keys, same {placeholders}, correct plural forms
```

To add a language: copy `en.json` to `xx.json`, translate the values, add it to `LOCALES` and `loaders` in
`src/i18n/index.js` (and to `electron/strings.cjs` for the tray), then run the check. Open `/?lang=qps` to see a
pseudo-locale that wraps every translated string in ⟦ ⟧ — any English text *not* wrapped was missed.
The translations were produced by AI and checked mechanically, not by native speakers — corrections are welcome.

## Security notes

The server binds to **127.0.0.1** and rejects requests whose `Host`/`Origin` isn't a loopback name, which blocks
other websites (CSRF / DNS-rebinding) from driving it. The API can read your file-system listing and delete
downloaded data, so **don't expose it to a network** (`HOST=0.0.0.0`) without putting authentication in front of it.

## Layout

```
electron/           desktop shell: main process (window, tray, single instance) + preload + tray strings
src/i18n/          translator + locale files · tools/check-locale.cjs validates them
server/engine.js   torrent engine: queue, persistence, per-file priorities, stats
server/app.js      startServer(): REST + WebSocket + range streaming + folder browser
server/index.js    CLI entry for `npm start`
src/stores/        Pinia stores (engine connection, UI prefs)
src/components/    drawer, rows, modals, chart, palette …
src/views/         Torrents · Statistics · Settings
```

Only download and share content you have the right to. Surge is a neutral tool.

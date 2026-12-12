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

**Shortcuts** — `Ctrl/⌘+K` palette · `Ctrl/⌘+O` add · paste a magnet anywhere · `/` search · `Del` remove · `Esc` close

## Security notes

The server binds to **127.0.0.1** and rejects requests whose `Host`/`Origin` isn't a loopback name, which blocks
other websites (CSRF / DNS-rebinding) from driving it. The API can read your file-system listing and delete
downloaded data, so **don't expose it to a network** (`HOST=0.0.0.0`) without putting authentication in front of it.

## Layout

```
electron/           desktop shell: main process (window, tray, single instance) + preload
server/engine.js   torrent engine: queue, persistence, per-file priorities, stats
server/app.js      startServer(): REST + WebSocket + range streaming + folder browser
server/index.js    CLI entry for `npm start`
src/stores/        Pinia stores (engine connection, UI prefs)
src/components/    drawer, rows, modals, chart, palette …
src/views/         Torrents · Statistics · Settings
```

Only download and share content you have the right to. Surge is a neutral tool.

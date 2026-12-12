'use strict'
// Surge desktop shell: runs the engine + UI server in-process and shows it in a native window
// with a tray icon. Closing the window keeps downloads running in the tray.
const { app, BrowserWindow, Tray, Menu, nativeImage, shell, ipcMain, Notification, dialog, screen, session } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { pathToFileURL } = require('node:url')

const STRINGS = require('./strings.cjs')
const ROOT = path.join(__dirname, '..')
const ICON = path.join(__dirname, 'icon.png')
const DATA_DIR = process.env.SURGE_DATA || path.join(os.homedir(), '.surge')
const WANTED_PORT = Number(process.env.PORT) || 8787
const TITLEBAR_H = 36
const THEMES = {
  dark: { color: '#07080d', symbolColor: '#a4aac0' },
  light: { color: '#f3f4f9', symbolColor: '#4b5168' }
}
const isMac = process.platform === 'darwin'
const SMOKE = process.argv.includes('--smoke-test') // CI: boot, verify, write smoke.json, exit
const hideToTray = process.platform !== 'linux' // many Linux desktops have no tray: just quit there

let surge = null
let win = null
let tray = null
let quitting = false
let shuttingDown = false
let trayNoticeShown = false
let rebuildTray = () => {}

// language last chosen in the UI (the renderer reports it); drives the tray menu and notifications
const localeFile = () => path.join(DATA_DIR, 'locale.txt')
let lang = 'en'
try { lang = fs.readFileSync(localeFile(), 'utf8').trim() } catch { /* first run */ }
const L = () => STRINGS[lang] || STRINGS.en

app.setAppUserModelId('app.surge.torrent')
// a smoke test must never collide with (or touch the profile of) a real running copy
if (SMOKE) app.setPath('userData', path.join(DATA_DIR, 'electron-smoke'))

if (!app.requestSingleInstanceLock()) {
  // another Surge already owns the data folder: hand our arguments over and leave
  app.quit()
} else {
  boot()
}

// ───────────────────────── helpers ─────────────────────────
const fmtSpeed = n => {
  if (!(n >= 1)) return '0 B/s'
  const u = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const v = n / 1024 ** i
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}/s`
}

const stateFile = () => path.join(DATA_DIR, 'window.json')
function loadWindowState () {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
    const visible = typeof s.x === 'number' && typeof s.y === 'number' &&
      screen.getAllDisplays().some(d => {
        const b = d.workArea
        return s.x < b.x + b.width - 80 && s.x + (s.width || 0) > b.x + 80 && s.y >= b.y - 20 && s.y < b.y + b.height - 80
      })
    return { width: s.width, height: s.height, maximized: !!s.maximized, ...(visible ? { x: s.x, y: s.y } : {}) }
  } catch { return {} }
}
let saveTimer
function saveWindowState () {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    if (!win || win.isDestroyed() || win.isMinimized()) return
    const maximized = win.isMaximized()
    const bounds = maximized ? win.getNormalBounds() : win.getBounds()
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true })
      fs.writeFileSync(stateFile(), JSON.stringify({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, maximized }))
    } catch { /* not critical */ }
  }, 400)
}

function notify (title, body) {
  if (Notification.isSupported()) new Notification({ title, body, icon: ICON }).show()
}

// magnet links and .torrent paths passed on the command line (or by the OS)
const targetsFrom = argv => argv.slice(1).filter(a => /^magnet:/i.test(a) || (/\.torrent$/i.test(a) && fs.existsSync(a)))
async function addTargets (list) {
  if (!surge) return
  for (const t of list) {
    try {
      await surge.engine.add(/^magnet:/i.test(t) ? t : fs.readFileSync(t))
    } catch (e) {
      notify(L().addFail, e.message)
    }
  }
}

function showWindow () {
  if (!win || win.isDestroyed()) return createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// ───────────────────────── window ─────────────────────────
function createWindow () {
  const st = loadWindowState()
  win = new BrowserWindow({
    width: st.width || 1320,
    height: st.height || 840,
    x: st.x,
    y: st.y,
    minWidth: 420,
    minHeight: 560,
    show: false,
    title: 'Surge',
    icon: ICON,
    backgroundColor: THEMES.dark.color,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 16, y: 11 } }
      : { titleBarOverlay: { ...THEMES.dark, height: TITLEBAR_H } }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  const origin = `http://127.0.0.1:${surge.port}`
  win.loadURL(`${origin}/`)

  if (SMOKE) win.webContents.once('did-finish-load', () => runSmokeTest(origin))

  win.once('ready-to-show', () => {
    if (st.maximized) win.maximize()
    if (!process.argv.includes('--hidden')) win.show()
  })

  // external links open in the real browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(origin)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url) }
  })

  // paste / copy menu for text fields (the web UI has its own menu for torrent rows)
  win.webContents.on('context-menu', (_e, params) => {
    if (!params.isEditable) return
    Menu.buildFromTemplate([{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { type: 'separator' }, { role: 'selectAll' }]).popup({ window: win })
  })
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && (input.control || input.meta) && input.key.toLowerCase() === 'q') { e.preventDefault(); app.quit() }
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools()
  })

  win.on('resize', saveWindowState)
  win.on('move', saveWindowState)
  win.on('close', e => {
    saveWindowState()
    if (quitting || !hideToTray || !tray) return
    e.preventDefault()
    win.hide()
    if (!trayNoticeShown) {
      trayNoticeShown = true
      notify(L().trayTitle, L().trayBody)
    }
  })
  win.on('closed', () => { win = null })

  if (process.env.SURGE_DEVTOOLS) win.webContents.openDevTools({ mode: 'detach' })
}

// ───────────────────────── tray ─────────────────────────
function createTray () {
  try {
    const img = nativeImage.createFromPath(ICON)
    tray = new Tray(img.isEmpty() ? img : img.resize({ width: 16, height: 16 }))
  } catch { tray = null; return }
  tray.setToolTip('Surge')
  tray.on('click', showWindow)
  const rebuild = () => {
    const s = surge.engine.settings
    const l = L()
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: l.show, click: showWindow },
      { type: 'separator' },
      { label: l.pauseAll, click: () => { for (const r of surge.engine.records.values()) if (!r.paused) surge.engine.pause(r.id) } },
      { label: l.resumeAll, click: () => { for (const r of surge.engine.records.values()) if (r.paused) surge.engine.resume(r.id) } },
      { label: l.turtle, type: 'checkbox', checked: !!s.altSpeedActive, click: i => surge.engine.updateSettings({ altSpeedActive: i.checked }) },
      { type: 'separator' },
      { label: l.quit, click: () => app.quit() }
    ]))
  }
  rebuild()
  rebuildTray = rebuild
  setInterval(() => {
    if (!tray || tray.isDestroyed()) return
    const g = surge.engine.snapshot().global
    tray.setToolTip(`Surge  ↓ ${fmtSpeed(g.downSpeed)}  ↑ ${fmtSpeed(g.upSpeed)}`)
    rebuild()
  }, 2000).unref()
}

// ───────────────────────── smoke test (CI) ─────────────────────────
async function runSmokeTest (origin) {
  const result = { ok: false, version: app.getVersion(), platform: process.platform, packaged: app.isPackaged }
  try {
    const api = await fetch(`${origin}/api/bootstrap`)
    result.api = api.status
    await new Promise(r => setTimeout(r, 2500)) // let the UI mount and connect its WebSocket
    const ui = await win.webContents.executeJavaScript(`({
      shell: !!document.querySelector('.shell'),
      desktop: !!window.surgeDesktop,
      online: !!document.querySelector('.conn.ok'),
      lang: document.documentElement.lang,
      title: document.title
    })`)
    Object.assign(result, ui)
    result.utp = !!surge.engine.client.utp
    result.ok = api.ok && ui.shell && ui.desktop && ui.online
  } catch (err) {
    result.error = String(err && err.stack ? err.stack : err)
  }
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(path.join(DATA_DIR, 'smoke.json'), JSON.stringify(result, null, 2)) } catch { /* reported via exit code */ }
  console.log('SMOKE ' + JSON.stringify(result))
  // shut the engine down like a real quit does; exiting with live sockets can crash native modules
  try { await Promise.race([surge.close(), new Promise(r => setTimeout(r, 8000))]) } catch { /* exiting anyway */ }
  app.exit(result.ok ? 0 : 1)
}

// ───────────────────────── boot ─────────────────────────
async function boot () {
  app.on('second-instance', (_e, argv) => {
    showWindow()
    addTargets(targetsFrom(argv))
  })
  app.on('open-file', (e, file) => { e.preventDefault(); if (/\.torrent$/i.test(file)) addTargets([file]) })
  app.on('open-url', (e, url) => { e.preventDefault(); if (/^magnet:/i.test(url)) { showWindow(); addTargets([url]) } })
  app.on('activate', showWindow)
  app.on('window-all-closed', () => { if (!hideToTray || !tray) app.quit() })

  app.on('before-quit', e => {
    quitting = true
    if (shuttingDown) return
    shuttingDown = true
    e.preventDefault()
    Promise.resolve(surge && surge.close()).catch(() => {}).finally(() => app.exit(0))
  })

  await app.whenReady()

  // the UI only needs notifications + clipboard writes; refuse every other permission request
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(['notifications', 'clipboard-sanitized-write'].includes(permission)))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => ['notifications', 'clipboard-sanitized-write'].includes(permission))

  if (isMac) {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
  } else {
    Menu.setApplicationMenu(null)
  }

  try {
    const { startServer } = await import(pathToFileURL(path.join(ROOT, 'server', 'app.js')).href)
    surge = await startServer({ host: '127.0.0.1', port: WANTED_PORT, dataDir: DATA_DIR, fallbackToRandomPort: true })
  } catch (err) {
    dialog.showErrorBox('Surge could not start', String(err && err.message ? err.message : err))
    app.exit(1)
    return
  }

  ipcMain.on('surge:locale', (_e, code) => {
    if (!STRINGS[code] || code === lang) return
    lang = code
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(localeFile(), code) } catch { /* not critical */ }
    if (tray && !tray.isDestroyed()) rebuildTray()
  })

  ipcMain.on('surge:theme', (_e, theme) => {
    const t = THEMES[theme] || THEMES.dark
    if (win && !win.isDestroyed()) {
      win.setBackgroundColor(t.color)
      if (!isMac) win.setTitleBarOverlay({ ...t, height: TITLEBAR_H })
    }
  })

  createWindow()
  if (!SMOKE) createTray()
  if (!SMOKE) addTargets(targetsFrom(process.argv))
  if (SMOKE) setTimeout(() => { console.error('SMOKE TIMEOUT'); app.exit(2) }, 60_000).unref()
}

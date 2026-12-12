'use strict'
// Minimal, sandbox-safe bridge: lets the web UI know it runs inside the desktop shell
// and lets it tell the native title bar which theme is active.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('surgeDesktop', {
  platform: process.platform,
  setTheme: theme => ipcRenderer.send('surge:theme', theme === 'light' ? 'light' : 'dark'),
  setLocale: code => ipcRenderer.send('surge:locale', String(code).slice(0, 5))
})

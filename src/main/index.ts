import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { registerIpcHandlers } from './ipc'
import {
  registerAv5AudioHandler,
  registerAv5AudioPrivilege
} from './voice/protocol'
import {
  registerAv5VideoHandler,
  registerAv5VideoPrivilege
} from './avatar/protocol'

// Privileged scheme registration must happen BEFORE app.whenReady().
registerAv5AudioPrivilege()
registerAv5VideoPrivilege()

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 832,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#08090A',
    title: 'AV5LiveStudio',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Security framework (Context/04 §3) — non-negotiable.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Keep navigation inside the app; open external links in the OS browser.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Load the renderer: dev server URL in development, built file in production.
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // Register the typed IPC surface (settings, keys, OBS) before the first
  // window loads, so the renderer can call window.av5.* immediately.
  registerIpcHandlers()
  // Custom av5audio:// protocol that streams per-section audio from userData
  // — Phase 1.4 renderer playback (Context/04 §3).
  registerAv5AudioHandler()
  // Custom av5video:// protocol that streams per-section avatar videos from
  // userData — Phase 1.5 (Context/04 §3).
  registerAv5VideoHandler()

  createWindow()

  app.on('activate', () => {
    // macOS: re-create a window when the dock icon is clicked and none are open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  // macOS apps usually stay active until the user quits explicitly.
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

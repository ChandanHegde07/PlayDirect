import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import log from 'electron-log';
import { autoUpdater } from 'electron-updater';
import { initDatabase } from '../database/db';
import { registerIpcHandlers } from '../ipc/handlers';
import { configureReleases } from '../services/new-releases';

// Single-instance lock: prevent multiple copies fighting over the SQLite file
// and the same launcher-protocol handlers.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    title: 'PlayDirect',
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#070707',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true, // renderer cannot reach Node/Electron internals directly
      nodeIntegration: false, // no `require` in renderer
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  // Any attempt to open a new window (e.g. a rogue link) opens externally
  // instead of spawning an uncontrolled BrowserWindow.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Block in-page navigation away from the app's own renderer bundle.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

app.whenReady().then(() => {
  log.initialize();
  initDatabase(app.getPath('userData'));
  // New Releases data source. The RAWG key is baked in at build time (__RAWG_API_KEY__
  // from .env) so downloaded apps work with zero config; a RAWG_API_KEY env var
  // still overrides it for local development. Falls back to the curated catalog
  // when neither is present.
  const bakedRawgKey = typeof __RAWG_API_KEY__ !== 'undefined' ? __RAWG_API_KEY__ : '';
  configureReleases({
    apiKey: process.env.RAWG_API_KEY || bakedRawgKey || undefined,
    cacheDir: app.getPath('userData'),
  });
  registerIpcHandlers(() => mainWindow);
  createMainWindow();

  if (!process.env.VITE_DEV_SERVER_URL) {
    autoUpdater.checkForUpdatesAndNotify().catch((e) => log.warn('Update check failed', e));
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

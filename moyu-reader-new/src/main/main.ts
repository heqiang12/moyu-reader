
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { LegadoEngine } from './engine/legado_engine';
import { BookSource } from './engine/types';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    titleBarStyle: 'hidden', // Frameless for custom header
    titleBarOverlay: {
        color: '#00000000',
        symbolColor: '#74b1be',
        height: 60
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
  });

  // Check if dev mode

  if (process.env.VITE_DEV_SERVER_URL) {
    const loadDevServer = async () => {
        try {
            await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL!);
            mainWindow.webContents.openDevTools();
        } catch (e: any) {
            console.log('Failed to load URL, retrying in 500ms...', e.message);
            setTimeout(loadDevServer, 500);
        }
    };
    loadDevServer();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
};

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC Handlers
ipcMain.handle('source:check', async (event, source: BookSource) => {
    console.log(`[Main] Checking source: ${source.bookSourceName}`);
    const start = Date.now();
    try {
        const engine = new LegadoEngine(source);
        let currentStep = 'Search';
        
        // 1. Search Verification
        const results = await engine.search('我的');
        if (!results || results.length === 0) {
            throw new Error('Search found minimal results or failed');
        }
        
        // 2. TOC Verification
        currentStep = 'TOC';
        const firstBook = results[0];
        if (!firstBook.url) throw new Error('First search result has no URL');
        
        const chapters = await engine.getToc(firstBook.url);
        if (!chapters || chapters.length === 0) {
            throw new Error('Table of Contents is empty');
        }
        
        // 3. Content Verification
        currentStep = 'Content';
        const firstChapter = chapters[0];
        if (!firstChapter.url) throw new Error('First chapter has no URL');
        
        const content = await engine.getContent(firstChapter.url);
        if (!content || content.length < 50) { // arbitrary length check
            throw new Error('Content too short or empty');
        }

        const latency = Date.now() - start;
        return {
            status: 'valid',
            latency,
            message: `OK: ${results.length} books, ${chapters.length} chapters`
        };
    } catch (e: any) {
        console.error('[Main] Source Check Failed:', e);
        return {
            status: 'invalid',
            latency: 0,
            message: `${e.message || e}`
        };
    }
});
// Import source from URL
ipcMain.handle('source:import-url', async (_event, url: string) => {
    try {
        console.log(`[Main] Importing source from URL: ${url}`);
        const axios = await import('axios');
        const response = await axios.default.get(url, { responseType: 'json', timeout: 10000 });
        return response.data;
    } catch (e) {
        console.error('Import URL failed:', e);
        throw e;
    }
});

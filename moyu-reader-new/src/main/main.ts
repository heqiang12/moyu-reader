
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
        // Try to verify by searching for a common keyword or getting homepage
        // Since verify usually implies search capability, let's try a search if searchUrl exists
        let valid = false;
        
        if (source.searchUrl) {
           const results = await engine.search('我的'); // General keyword
           valid = results.length >= 0; // Even 0 results means the parse didn't throw
        } else if (source.exploreUrl) {
           // TODO: Implement explore check
           valid = true;
        } else {
           // Just check connectivity
           valid = true; // Simplified for now
        }
        
        const latency = Date.now() - start;
        return {
            status: valid ? 'valid' : 'invalid',
            latency
        };
    } catch (e) {
        console.error('[Main] Source Check Failed:', e);
        return {
            status: 'invalid',
            latency: 0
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

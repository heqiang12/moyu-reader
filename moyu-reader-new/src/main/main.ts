
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { LegadoEngine, updateGlobalCookieJar } from './engine/legado_engine';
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

// Import fs promise
import { promises as fs } from 'fs';

// ... (Existing Imports)

// Persistence Path
const SOURCES_FILE = path.join(app.getPath('userData'), 'sources.json');

// IPC Handlers
ipcMain.handle('source:load', async () => {
    try {
        const data = await fs.readFile(SOURCES_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (e) {
        // If file doesn't exist, return empty array
        return [];
    }
});

ipcMain.handle('source:save', async (_event, sources: any[]) => {
    try {
         await fs.writeFile(SOURCES_FILE, JSON.stringify(sources, null, 2), 'utf-8');
    } catch (e: any) {
        console.error('Failed to save sources:', e);
        throw e;
    }
});

// Bookshelf Persistence
const SHELF_FILE = path.join(app.getPath('userData'), 'bookshelf.json');

ipcMain.handle('shelf:load', async () => {
    try {
        const data = await fs.readFile(SHELF_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
});

ipcMain.handle('shelf:save', async (_event, books: any[]) => {
    try {
         await fs.writeFile(SHELF_FILE, JSON.stringify(books, null, 2), 'utf-8');
    } catch (e: any) {
        console.error('Failed to save bookshelf:', e);
        throw e;
    }
});

ipcMain.handle('source:check', async (event, source: BookSource) => {
// ... rest of existing code
    console.log(`[Main] Checking source: ${source.bookSourceName}`);
    const start = Date.now();
    let currentStep = 'Search';
    try {
        const engine = new LegadoEngine(source);
        const keyword = source.ruleSearch?.checkKeyWord || '我的';
        
        // 1. Search Verification
        console.log(`[Main] Step: ${currentStep} with keyword: ${keyword}`);
        const results = await engine.search(keyword);
        if (!results || results.length === 0) {
            throw new Error('Search found minimal results or failed');
        }
        
        // 2. TOC Verification
        currentStep = 'TOC';
        const firstBook = results[0];
        if (!firstBook.url) throw new Error('First search result has no URL');
        
        console.log(`[Main] Step: ${currentStep} for ${firstBook.name}`);
        const chapters = await engine.getToc(firstBook.url);
        if (!chapters || chapters.length === 0) {
            throw new Error('Table of Contents is empty');
        }
        
        // 3. Content Verification
        currentStep = 'Content';
        const firstChapter = chapters[0];
        if (!firstChapter.url) throw new Error('First chapter has no URL');
        
        console.log(`[Main] Step: ${currentStep} for chapter: ${firstChapter.name}`);
        const content = await engine.getContent(firstChapter.url);
        if (!content || content.length < 50) {
            throw new Error('Content too short or empty');
        }

        const latency = Date.now() - start;
        return {
            status: 'valid',
            latency,
            message: `OK: ${results.length} books, ${chapters.length} chapters`
        };
    } catch (e: any) {
        console.error(`[Main] Source Check Failed at [${currentStep}]:`, e);
        return {
            status: 'invalid',
            latency: 0,
            message: `[${currentStep}] ${e.message || e}`
        };
    }
});

// Search functionality
ipcMain.handle('source:search', async (event, source: BookSource, keyword: string) => {
    try {
        const engine = new LegadoEngine(source);
        // Inject bypass function
        engine.setBrowserBypass(async (url: string) => {
            const cookies = await bypassWaf(url);
            if (cookies && cookies.length > 0) {
                // Also update engine jar if this path is taken
                await updateGlobalCookieJar(cookies, url);
                return cookies.map(c => `${c.name}=${c.value}`).join('; ');
            }
            return '';
        });
        const results = await engine.search(keyword);
        return results;
    } catch (e: any) {
        console.error(`[Main] Search failed for ${source.bookSourceName}:`, e.message);
        throw e;
    }
});

// WAF Bypass Helper
// WAF Bypass Helper
async function bypassWaf(url: string): Promise<Electron.Cookie[]> {
    console.log(`[Main] Bypass WAF for: ${url}`);
    
    // Create visible window for debugging
    const win = new BrowserWindow({
        show: true, 
        width: 1024,
        height: 768,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
            // partition: 'persist:bypass' // Use default session to share cookies with electron.net
        }
    });

    const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36';

    try {
        await win.webContents.session.clearStorageData({ storages: ['cookies'] });
        console.log('[Main] Bypass session cleared.');
    } catch (e) {
        console.warn('[Main] Failed to clear session:', e);
    }

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            console.error('[Main] Bypass Timeout (45s)');
            if (!win.isDestroyed()) win.destroy();
            reject(new Error('Bypass Timeout'));
        }, 45000); 

        let checks = 0;
        const maxChecks = 10;
        
        const checkStatus = async () => {
            if (win.isDestroyed()) return;

            const title = win.getTitle();
            const currentUrl = win.webContents.getURL();
            console.log(`[Main] WAF Check ${checks}/${maxChecks}: ${title} (${currentUrl})`);

            const isWaf = /Just a moment|Security Check|WAF|DDoS|Cloudflare|Please wait/i.test(title);
            
            if (!isWaf && checks > 1) { 
                 console.log('[Main] WAF Passed (Title clean). Extracting cookies...');
                 try {
                     const cookies = await win.webContents.session.cookies.get({ url: currentUrl });
                     console.log(`[Main] Got ${cookies.length} cookies.`);
                     
                     clearTimeout(timeout);
                     win.destroy();
                     resolve(cookies);
                     return;
                 } catch (e) {
                     console.error('[Main] Cookie Extraction Error:', e);
                 }
            }

            checks++;
            if (checks < maxChecks) {
                setTimeout(checkStatus, 2000); 
            } else {
                console.warn('[Main] Max checks reached. Returning whatever we have.');
                 try {
                     const cookies = await win.webContents.session.cookies.get({ url: currentUrl });
                     clearTimeout(timeout);
                     win.destroy();
                     resolve(cookies);
                 } catch(e) { reject(e); }
            }
        };

        win.webContents.on('did-finish-load', () => {
             setTimeout(checkStatus, 2000);
        });

        win.webContents.setUserAgent(UA);
        win.loadURL(url);
    });
}

ipcMain.handle('debug:bypass', async (event, url: string) => {
    try {
        const cookies = await bypassWaf(url);
        if (cookies && cookies.length > 0) {
            await updateGlobalCookieJar(cookies, url);
        }
        return cookies.map(c => `${c.name}=${c.value}`).join('; '); // Return string for UI display
    } catch (e: any) {
        console.error("Bypass failed", e);
        throw e;
    }
});


// TOC functionality
ipcMain.handle('book:toc', async (event, source: BookSource, url: string) => {
    try {
        console.log(`[Main] Fetching TOC for ${url}`);
        const engine = new LegadoEngine(source);
        const chapters = await engine.getToc(url);
        return chapters;
    } catch (e: any) {
        console.error(`[Main] TOC failed for ${url}:`, e.message);
        throw e;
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

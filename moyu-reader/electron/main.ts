import { app, BrowserWindow, globalShortcut } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { registerIpcHandlers, store } from './ipc';
import { windowManager } from './services/windowManager';
import { trayManager } from './services/tray';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = process.env.NODE_ENV === 'development' || process.env.VITE_DEV_SERVER_URL;

function getPreloadPath() {
  // 开发模式：使用项目根目录的 preload.mjs（Vite 构建产物）
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    const mjsPath = path.join(process.cwd(), 'dist-electron', 'preload.mjs')
    if (fs.existsSync(mjsPath)) {
      console.log('[Main] Using preload (dev):', mjsPath)
      return mjsPath
    }
  }

  // 生产模式：使用当前目录的 preload.js
  const mjsPath = path.join(__dirname, 'preload.mjs')
  const jsPath = path.join(__dirname, 'preload.js')

  if (fs.existsSync(mjsPath)) {
    console.log('[Main] Using preload:', mjsPath)
    return mjsPath
  }

  console.log('[Main] Using preload:', jsPath)
  return jsPath
}

function createMainWindow() {
  console.log('--- MAIN PROCESS STARTED (Fix Applied) ---')
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false, // 创建时不显示，避免打断用户操作
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    // 延迟加载 URL，等待 Vite 服务器准备好，并实现重试机制
    const loadWithRetry = async (url: string, retries = 30, delay = 2000) => {
      for (let i = 0; i < retries; i++) {
        try {
          await mainWindow.loadURL(url);
          console.log('主窗口加载成功');
          return;
        } catch (err) {
          if (i < retries - 1) {
            console.log(`主窗口加载失败，${delay}ms 后重试... (${i + 1}/${retries})`);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            console.error('主窗口加载失败，已达最大重试次数:', err);
          }
        }
      }
    };
    loadWithRetry(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // 等待页面加载完成后再显示窗口
  mainWindow.once('ready-to-show', () => {
    mainWindow.show(); // 显示窗口但不抢占焦点
  });

  // 开发模式下打开 DevTools（但不抢占焦点）
  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    // 清理窗口管理器
    windowManager.cleanup();
  });

  // 注册到窗口管理器
  windowManager.setMainWindow(mainWindow);

  return mainWindow;
}

function createReaderWindow() {
  const readerWindow = new BrowserWindow({
    width: 600,
    height: 30,
    frame: false,              // 无边框
    transparent: true,         // 透明背景
    alwaysOnTop: true,         // 始终置顶
    skipTaskbar: true,         // 不显示在任务栏
    resizable: true,
    show: false,               // 初始隐藏
    x: 100,                    // 初始位置
    y: 100,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    // 延迟加载 URL，等待 Vite 服务器准备好，并实现重试机制
    const loadWithRetry = async (url: string, retries = 30, delay = 2000) => {
      for (let i = 0; i < retries; i++) {
        try {
          await readerWindow.loadURL(url);
          console.log('阅读窗口加载成功');
          return;
        } catch (err) {
          if (i < retries - 1) {
            console.log(`阅读窗口加载失败，${delay}ms 后重试... (${i + 1}/${retries})`);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            console.error('阅读窗口加载失败，已达最大重试次数:', err);
          }
        }
      }
    };
    loadWithRetry(`${process.env.VITE_DEV_SERVER_URL}#/reader`);
  } else {
    readerWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      hash: 'reader',
    });
  }

  // 鼠标移入窗口时显示
  readerWindow.on('focus', () => {
    windowManager.showReaderWindow();
  });

  // 鼠标移出窗口时延迟隐藏
  readerWindow.on('blur', () => {
    windowManager.hideReaderWindow();
  });

  readerWindow.on('closed', () => {
    windowManager.cleanup();
  });

  // 注册到窗口管理器
  windowManager.setReaderWindow(readerWindow);

  return readerWindow;
}

// 设置老板键（Ctrl + `）
function setupBossKey() {
  // 注册全局快捷键
  const ret = globalShortcut.register('CommandOrControl+`', () => {
    windowManager.toggleReaderWindow();
  });

  if (!ret) {
    console.error('注册老板键失败');
  } else {
    console.log('老板键已注册: Ctrl + `');
  }
}

app.whenReady().then(() => {
  // 注册 IPC 处理器
  registerIpcHandlers();

  // 创建系统托盘
  trayManager.createTray();

  createMainWindow();
  createReaderWindow();

  // 根据初始设置调整阅读窗口大小
  const settings = store.get('settings');
  if (settings) {
    windowManager.resizeReaderWindow(
      settings.charsPerLine || 80,
      settings.fontSize || 16,
      (settings as any).multiLineMode || false
    );
  }

  setupBossKey();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // 注销所有全局快捷键
  globalShortcut.unregisterAll();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  // 清理窗口管理器
  windowManager.cleanup();

  // 注销所有全局快捷键
  globalShortcut.unregisterAll();
});

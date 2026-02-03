import { app, BrowserWindow, ipcMain, globalShortcut, Menu, Tray, nativeImage } from "electron"
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs"
import { join } from "path"
import { ensureBackend, stopBackend } from "./backend"

let mainWindow: BrowserWindow | null = null
let stealthWindow: BrowserWindow | null = null
let tray: Tray | null = null
let trayCreating: Promise<Tray> | null = null
let closeAction: 'ask' | 'exit' | 'hide' = 'ask'
let shortcuts = {
  boss: "Control+Alt+M",
  next: "Control+Alt+Right",
  prev: "Control+Alt+Left",
  opacityUp: "Control+Alt+Up",
  opacityDown: "Control+Alt+Down"
}
type ReadingCursor = {
  bookUrl: string
  origin: string
  chapterIndex: number
  progress?: number
}
let readingCursor: ReadingCursor | null = null
let isQuitting = false

const log = (msg: string) => {
  try {
    const logPath = join(app.getPath("userData"), "debug.log")
    // Simple append
    writeFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`, { flag: 'a' })
  } catch {}
}

const getSettingsPath = () => {
  const dir = join(app.getPath("userData"), "settings")
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return join(dir, "app-settings.json")
}

const loadSettings = () => {
  const path = getSettingsPath()
  if (existsSync(path)) {
    try {
      const data = JSON.parse(readFileSync(path, 'utf-8'))
      log(`Loaded settings: ${JSON.stringify(data)}`)
      if (data.closeAction) closeAction = data.closeAction
      if (data.shortcuts) {
        shortcuts = { ...shortcuts, ...data.shortcuts }
      }
    } catch (e) {
      log(`Error loading settings: ${e}`)
    }
  } else {
    log("No settings file found, using defaults")
  }
}

const saveSettings = () => {
  const path = getSettingsPath()
  try {
    writeFileSync(path, JSON.stringify({ closeAction, shortcuts }), 'utf-8')
    log(`Saved settings: closeAction=${closeAction}, shortcuts=${JSON.stringify(shortcuts)}`)
  } catch {}
}

const showMainWindow = () => {
  if (!mainWindow) return false
  if (!mainWindow.isVisible()) {
    mainWindow.show()
  }
  mainWindow.focus()
  if (stealthWindow && stealthWindow.isVisible()) {
    stealthWindow.setIgnoreMouseEvents(true, { forward: true })
    stealthWindow.hide()
    stealthWindow.webContents.send("stealth:visible", false)
  }
  if (readingCursor) {
    mainWindow.webContents.send("app:initReadingCursor", readingCursor)
  }
  return true
}

const hideMainWindow = () => {
  if (!mainWindow) return false
  void minimizeToTray()
  return true
}

const ensureTray = async () => {
  if (tray) return tray
  if (trayCreating) return trayCreating
  trayCreating = (async () => {
    const iconPath = app.isPackaged
      ? join(process.resourcesPath, "logo.ico")
      : join(__dirname, "../../logo.ico")
    const image = existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty()
    const nextTray = new Tray(image)
    tray = nextTray
    nextTray.setToolTip("Moyu Reader")
    nextTray.on("click", () => {
      showMainWindow()
    })
    nextTray.setContextMenu(Menu.buildFromTemplate([
      { label: "显示主界面", click: () => showMainWindow() },
      { label: "隐藏主界面", click: () => mainWindow?.hide() },
      { type: "separator" },
      { 
        label: "退出应用", 
        click: () => {
          isQuitting = true
          app.quit()
        } 
      }
    ]))
    try {
      if (image.isEmpty()) {
        const icon = await app.getFileIcon(process.execPath)
        nextTray.setImage(icon)
      }
    } catch {}
    trayCreating = null
    return nextTray
  })()
  return trayCreating
}

const minimizeToTray = async () => {
  if (!mainWindow) return false
  await ensureTray()
  mainWindow.hide()
  return true
}

const resolvePreloadPath = () => {
  return join(__dirname, "../preload/preload.js")
}

const resolveDevServerUrl = () => {
  const raw =
    process.env.VITE_DEV_SERVER_URL ||
    process.env.ELECTRON_RENDERER_URL ||
    process.env.RENDERER_URL

  if (raw) {
    return raw.endsWith("/") ? raw : `${raw}/`
  }

  if (app.isPackaged) return ""

  const port = process.env.VITE_PORT || process.env.PORT || "5188"
  return `http://localhost:${port}/`
}

const createWindow = () => {
  const preloadPath = resolvePreloadPath()
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, "logo.ico")
    : join(__dirname, "../../logo.ico")
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: iconPath,
    webPreferences: {
      contextIsolation: true,
      webSecurity: false,
      preload: preloadPath
    }
  })

  const devServerUrl = resolveDevServerUrl()
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl)
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
  }

  mainWindow.on('close', (e) => {
    log(`Window closing. isQuitting=${isQuitting}, closeAction=${closeAction}`)
    if (isQuitting) return
    
    if (closeAction === 'ask') {
      log("Preventing close, asking user")
      e.preventDefault()
      mainWindow?.webContents.send('app:request-close')
    } else if (closeAction === 'hide') {
      log("Preventing close, hiding to tray")
      e.preventDefault()
      void minimizeToTray()
    }
  })

  stealthWindow = new BrowserWindow({
    width: 480,
    height: 80,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    acceptFirstMouse: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      webSecurity: false,
      preload: preloadPath
    }
  })
  stealthWindow.setIgnoreMouseEvents(true, { forward: true })
  if (devServerUrl) {
    const url = new URL(devServerUrl)
    url.searchParams.set("mode", "stealth")
    stealthWindow.loadURL(url.toString())
  } else {
    stealthWindow.loadFile(join(__dirname, "../renderer/index.html"), { search: "mode=stealth" })
  }
}

const registerShortcuts = () => {
  globalShortcut.unregisterAll()
  
  // Boss Key
  if (shortcuts.boss) {
    globalShortcut.register(shortcuts.boss, () => {
      if (!stealthWindow) return
      const visible = stealthWindow.isVisible()
      if (visible) {
        stealthWindow.setIgnoreMouseEvents(true, { forward: true })
        stealthWindow.hide()
      } else {
        stealthWindow.setIgnoreMouseEvents(false)
        stealthWindow.show()
      }
      stealthWindow.webContents.send("stealth:visible", !visible)
    })
  }

  // Next
  if (shortcuts.next) {
    globalShortcut.register(shortcuts.next, () => {
      stealthWindow?.webContents.send("stealth:nav", "next")
    })
  }

  // Prev
  if (shortcuts.prev) {
    globalShortcut.register(shortcuts.prev, () => {
      stealthWindow?.webContents.send("stealth:nav", "prev")
    })
  }

  // Opacity Up (Optional)
  if (shortcuts.opacityUp) {
    globalShortcut.register(shortcuts.opacityUp, () => {
      // Future implementation
    })
  }

  // Opacity Down (Optional)
  if (shortcuts.opacityDown) {
    globalShortcut.register(shortcuts.opacityDown, () => {
      // Future implementation
    })
  }
}

app.whenReady().then(async () => {
  log("App ready")
  loadSettings()
  await ensureBackend()
  ipcMain.on('app:window-move', (event, { x, y }) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) {
      const [cx, cy] = win.getPosition()
      win.setPosition(cx + x, cy + y)
    }
  })
  ipcMain.handle("backend:health", async () => {
    try {
      const controller = new AbortController()
      const id = setTimeout(() => controller.abort(), 3000)
      const res = await fetch("http://localhost:43967/health", { signal: controller.signal })
      clearTimeout(id)
      return res.ok
    } catch {
      return false
    }
  })

  ipcMain.handle("fetch:url", async (_, url: string) => {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      return await res.text()
    } catch (e: any) {
      throw new Error(e.message)
    }
  })
  createWindow()

  ipcMain.handle("app:minimizeToTray", async () => {
    return minimizeToTray()
  })
  ipcMain.handle("app:showMain", async () => {
    return showMainWindow()
  })

  ipcMain.handle("app:hideMain", async () => {
    return hideMainWindow()
  })

  ipcMain.handle("app:getCloseAction", async () => {
    return closeAction
  })

  ipcMain.handle("app:setCloseAction", async (_, action: 'ask' | 'exit' | 'hide') => {
    closeAction = action
    saveSettings()
    return true
  })

  ipcMain.handle("app:confirmClose", async (_, action: 'exit' | 'hide', remember: boolean) => {
    if (remember) {
      closeAction = action
      saveSettings()
    }
    
    if (action === 'exit') {
      isQuitting = true
      app.quit()
    } else {
      void minimizeToTray()
    }
    return true
  })

  ipcMain.handle("app:getShortcuts", async () => {
    return shortcuts
  })

  ipcMain.handle("app:setShortcuts", async (_, newShortcuts: any) => {
    shortcuts = { ...shortcuts, ...newShortcuts }
    saveSettings()
    registerShortcuts()
    return true
  })
  ipcMain.handle("app:openStealth", async (_, cursor: ReadingCursor) => {
    readingCursor = cursor
    if (!stealthWindow) return false
    stealthWindow.setIgnoreMouseEvents(false)
    if (!stealthWindow.isVisible()) {
      stealthWindow.show()
    }
    stealthWindow.webContents.send("stealth:visible", true)
    stealthWindow.webContents.send("stealth:initCursor", cursor)
    return true
  })
  ipcMain.on("app:updateReadingCursor", (_, cursor: ReadingCursor) => {
    readingCursor = cursor
  })
  
  ipcMain.handle("stealth:setPassthrough", async (_, enable: boolean) => {
    if (stealthWindow) {
      stealthWindow.setIgnoreMouseEvents(enable, { forward: true })
      return true
    }
    return false
  })
  ipcMain.handle("stealth:show", async () => {
    if (stealthWindow) {
      stealthWindow.setIgnoreMouseEvents(false)
      stealthWindow.show()
      stealthWindow.webContents.send("stealth:visible", true)
      return true
    }
    return false
  })
  ipcMain.handle("stealth:hide", async () => {
    if (stealthWindow) {
      stealthWindow.setIgnoreMouseEvents(true, { forward: true })
      stealthWindow.hide()
      stealthWindow.webContents.send("stealth:visible", false)
      return true
    }
    return false
  })
  ipcMain.handle("stealth:state", async () => {
    return stealthWindow ? stealthWindow.isVisible() : false
  })
  ipcMain.handle("stealth:setBounds", async (_, bounds: { width?: number; height?: number }) => {
    if (!stealthWindow) return false
    const current = stealthWindow.getBounds()
    const next = {
      ...current,
      width: bounds.width ?? current.width,
      height: bounds.height ?? current.height
    }
    stealthWindow.setBounds(next)
    return true
  })
  
  registerShortcuts()

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    try {
      globalShortcut.unregisterAll()
    } catch {}
    stopBackend()
    app.quit()
  }
})

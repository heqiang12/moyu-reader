import { app, BrowserWindow, ipcMain, globalShortcut, Menu, Tray, nativeImage } from "electron"
import { existsSync } from "fs"
import { join } from "path"
import { ensureBackend, stopBackend } from "./backend"

let mainWindow: BrowserWindow | null = null
let stealthWindow: BrowserWindow | null = null
let tray: Tray | null = null

const showMainWindow = () => {
  if (!mainWindow) return false
  if (!mainWindow.isVisible()) {
    mainWindow.show()
  }
  mainWindow.focus()
  return true
}

const ensureTray = async () => {
  if (tray) return tray
  let icon = nativeImage.createEmpty()
  try {
    icon = await app.getFileIcon(process.execPath)
  } catch {}
  tray = new Tray(icon)
  tray.setToolTip("Moyu Reader")
  tray.on("click", () => {
    showMainWindow()
  })
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "显示主界面", click: () => showMainWindow() },
    { label: "隐藏主界面", click: () => mainWindow?.hide() },
    { type: "separator" },
    { label: "退出", click: () => app.quit() }
  ]))
  return tray
}

const minimizeToTray = async () => {
  if (!mainWindow) return false
  await ensureTray()
  mainWindow.hide()
  return true
}

const resolvePreloadPath = () => {
  const candidates = [
    join(__dirname, "../preload/preload.js"),
    join(__dirname, "../../preload/preload.js"),
    join(app.getAppPath(), "out/preload/preload.js"),
    join(app.getAppPath(), "preload/preload.js")
  ]
  return candidates.find(existsSync) || join(__dirname, "../preload/preload.js")
}

const createWindow = () => {
  const preloadPath = resolvePreloadPath()
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      webSecurity: false,
      preload: preloadPath
    }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? "http://localhost:5173/" : "")
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl)
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
  }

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
    stealthWindow.loadURL(`${devServerUrl}?mode=stealth`)
  } else {
    stealthWindow.loadFile(join(__dirname, "../renderer/index.html"), { search: "mode=stealth" })
  }
}

app.whenReady().then(async () => {
  await ensureBackend()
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
  
  ipcMain.handle("stealth:setPassthrough", async (_, enable: boolean) => {
    if (stealthWindow) {
      stealthWindow.setIgnoreMouseEvents(enable, { forward: true })
      return true
    }
    return false
  })
  ipcMain.handle("stealth:show", async () => {
    if (stealthWindow) {
      stealthWindow.show()
      stealthWindow.webContents.send("stealth:visible", true)
      await minimizeToTray()
      return true
    }
    return false
  })
  ipcMain.handle("stealth:hide", async () => {
    if (stealthWindow) {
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
  
  globalShortcut.register("Control+Alt+M", () => {
    if (!stealthWindow) return
    const visible = stealthWindow.isVisible()
    if (visible) stealthWindow.hide()
    else {
      stealthWindow.show()
      void minimizeToTray()
    }
    stealthWindow.webContents.send("stealth:visible", !visible)
  })
  globalShortcut.register("Control+Alt+Right", () => {
    stealthWindow?.webContents.send("stealth:nav", "next")
  })
  globalShortcut.register("Control+Alt+Left", () => {
    stealthWindow?.webContents.send("stealth:nav", "prev")
  })
  globalShortcut.register("Control+Alt+Up", () => {
    stealthWindow?.webContents.send("stealth:nav", "next")
  })
  globalShortcut.register("Control+Alt+Down", () => {
    stealthWindow?.webContents.send("stealth:nav", "prev")
  })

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

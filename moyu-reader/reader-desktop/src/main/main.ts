import { app, BrowserWindow, ipcMain } from "electron"
import { join } from "path"
import { ensureBackend, stopBackend } from "./backend"

let mainWindow: BrowserWindow | null = null

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      webSecurity: false,
      preload: join(__dirname, "../preload/preload.js")
    }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? "http://localhost:5173/" : "")
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl)
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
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
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    stopBackend()
    app.quit()
  }
})

import { contextBridge, ipcRenderer } from "electron"

const backendBaseUrl = ipcRenderer.sendSync("backend:getBaseUrlSync")

contextBridge.exposeInMainWorld("backend", {
  baseUrl: backendBaseUrl,
  getBaseUrl: () => ipcRenderer.invoke("backend:getBaseUrl"),
  health: () => ipcRenderer.invoke("backend:health"),
  fetchUrl: (url: string) => ipcRenderer.invoke("fetch:url", url)
})

contextBridge.exposeInMainWorld("stealth", {
  setPassthrough: (enable: boolean) => ipcRenderer.invoke("stealth:setPassthrough", enable),
  show: () => ipcRenderer.invoke("stealth:show"),
  hide: () => ipcRenderer.invoke("stealth:hide"),
  state: () => ipcRenderer.invoke("stealth:state"),
  setBounds: (bounds: { width?: number; height?: number }) => ipcRenderer.invoke("stealth:setBounds", bounds),
  onVisible: (handler: (visible: boolean) => void) => {
    const listener = (_: unknown, visible: boolean) => handler(visible)
    ipcRenderer.on("stealth:visible", listener)
    return () => {
      ipcRenderer.removeListener("stealth:visible", listener)
    }
  },
  onNav: (handler: (direction: "next" | "prev") => void) => {
    const listener = (_: unknown, direction: "next" | "prev") => handler(direction)
    ipcRenderer.on("stealth:nav", listener)
    return () => {
      ipcRenderer.removeListener("stealth:nav", listener)
    }
  },
  onInitCursor: (handler: (cursor: any) => void) => {
    const listener = (_: any, cursor: any) => handler(cursor)
    ipcRenderer.on("stealth:initCursor", listener)
    return () => {
      ipcRenderer.removeListener("stealth:initCursor", listener)
    }
  }
})

contextBridge.exposeInMainWorld("app", {
  minimizeToTray: () => ipcRenderer.invoke("app:minimizeToTray"),
  moveWindow: (delta: { x: number, y: number }) => ipcRenderer.send("app:window-move", delta),
  showMain: () => ipcRenderer.invoke("app:showMain"),
  hideMain: () => ipcRenderer.invoke("app:hideMain"),
  getCloseAction: () => ipcRenderer.invoke("app:getCloseAction"),
  setCloseAction: (action: 'ask' | 'exit' | 'hide') => ipcRenderer.invoke("app:setCloseAction", action),
  confirmClose: (action: 'exit' | 'hide', remember: boolean) => ipcRenderer.invoke("app:confirmClose", action, remember),
  onRequestClose: (handler: () => void) => {
    const listener = () => handler()
    ipcRenderer.on("app:request-close", listener)
    return () => {
      ipcRenderer.removeListener("app:request-close", listener)
    }
  },
  getShortcuts: () => ipcRenderer.invoke("app:getShortcuts"),
  setShortcuts: (shortcuts: any) => ipcRenderer.invoke("app:setShortcuts", shortcuts),
  openStealth: (cursor: any) => ipcRenderer.invoke("app:openStealth", cursor),
  updateReadingCursor: (cursor: any) => ipcRenderer.send("app:updateReadingCursor", cursor),
  onInitReadingCursor: (handler: (cursor: any) => void) => {
    const listener = (_: any, cursor: any) => handler(cursor)
    ipcRenderer.on("app:initReadingCursor", listener)
    return () => {
      ipcRenderer.removeListener("app:initReadingCursor", listener)
    }
  }
})

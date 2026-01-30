import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("backend", {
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
    ipcRenderer.on("stealth:visible", (_, visible: boolean) => handler(visible))
  },
  onNav: (handler: (direction: "next" | "prev") => void) => {
    ipcRenderer.on("stealth:nav", (_, direction: "next" | "prev") => handler(direction))
  }
})

contextBridge.exposeInMainWorld("app", {
  minimizeToTray: () => ipcRenderer.invoke("app:minimizeToTray"),
  moveWindow: (delta: { x: number, y: number }) => ipcRenderer.send("app:window-move", delta),
  showMain: () => ipcRenderer.invoke("app:showMain"),
  getCloseAction: () => ipcRenderer.invoke("app:getCloseAction"),
  setCloseAction: (action: 'ask' | 'exit' | 'hide') => ipcRenderer.invoke("app:setCloseAction", action),
  confirmClose: (action: 'exit' | 'hide', remember: boolean) => ipcRenderer.invoke("app:confirmClose", action, remember),
  onRequestClose: (handler: () => void) => {
    ipcRenderer.on("app:request-close", () => handler())
  },
  getShortcuts: () => ipcRenderer.invoke("app:getShortcuts"),
  setShortcuts: (shortcuts: any) => ipcRenderer.invoke("app:setShortcuts", shortcuts)
})

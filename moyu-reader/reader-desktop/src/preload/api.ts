import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("backend", {
  health: () => ipcRenderer.invoke("backend:health"),
  fetchUrl: (url: string) => ipcRenderer.invoke("fetch:url", url)
})

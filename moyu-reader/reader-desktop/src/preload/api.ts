import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("backend", {
  health: () => ipcRenderer.invoke("backend:health")
})

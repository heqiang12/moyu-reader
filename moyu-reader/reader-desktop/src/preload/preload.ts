import "./api"
import { contextBridge } from "electron"

contextBridge.exposeInMainWorld("moyu", {
  platform: process.platform,
  versions: process.versions
})

"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  checkSource: (source) => electron.ipcRenderer.invoke("source:check", source),
  importFromUrl: (url) => electron.ipcRenderer.invoke("source:import-url", url)
});
console.log("Preload script loaded");

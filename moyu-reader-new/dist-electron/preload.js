"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  checkSource: (source) => electron.ipcRenderer.invoke("source:check", source),
  importFromUrl: (url) => electron.ipcRenderer.invoke("source:import-url", url),
  loadSources: () => electron.ipcRenderer.invoke("source:load"),
  saveSources: (sources) => electron.ipcRenderer.invoke("source:save", sources)
});
console.log("Preload script loaded");

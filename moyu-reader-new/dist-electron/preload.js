"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  checkSource: (source) => electron.ipcRenderer.invoke("source:check", source),
  importFromUrl: (url) => electron.ipcRenderer.invoke("source:import-url", url),
  loadSources: () => electron.ipcRenderer.invoke("source:load"),
  saveSources: (sources) => electron.ipcRenderer.invoke("source:save", sources),
  searchSource: (source, keyword) => electron.ipcRenderer.invoke("source:search", source, keyword),
  loadShelf: () => electron.ipcRenderer.invoke("shelf:load"),
  saveShelf: (books) => electron.ipcRenderer.invoke("shelf:save", books),
  getBookToc: (source, url) => electron.ipcRenderer.invoke("book:toc", source, url),
  debugBypass: (url) => electron.ipcRenderer.invoke("debug:bypass", url)
});
console.log("Preload script loaded");

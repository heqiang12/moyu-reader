"use strict";
const electron = require("electron");
const path = require("path");
if (require("electron-squirrel-startup")) {
  electron.app.quit();
}
const createWindow = () => {
  const mainWindow = new electron.BrowserWindow({
    width: 1200,
    height: 800,
    titleBarStyle: "hidden",
    // Frameless for custom header
    titleBarOverlay: {
      color: "#00000000",
      symbolColor: "#74b1be",
      height: 60
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: true,
      // For demo purposes, we might enable this or use ContextBridge
      contextIsolation: false
      // Simpler for local file access in this demo
      // In production Pro Max, we should secure this.
    }
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    const loadDevServer = async () => {
      try {
        await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
        mainWindow.webContents.openDevTools();
      } catch (e) {
        console.log("Failed to load URL, retrying in 500ms...", e.message);
        setTimeout(loadDevServer, 500);
      }
    };
    loadDevServer();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../../dist/index.html"));
  }
};
electron.app.on("ready", createWindow);
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
electron.app.on("activate", () => {
  if (electron.BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

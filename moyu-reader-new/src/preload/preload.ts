import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
    checkSource: (source: any) => ipcRenderer.invoke('source:check', source),
    importFromUrl: (url: string) => ipcRenderer.invoke('source:import-url', url)
});

console.log('Preload script loaded');

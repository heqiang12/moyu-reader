import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
    checkSource: (source: any) => ipcRenderer.invoke('source:check', source),
    importFromUrl: (url: string) => ipcRenderer.invoke('source:import-url', url),
    loadSources: () => ipcRenderer.invoke('source:load'),
    saveSources: (sources: any[]) => ipcRenderer.invoke('source:save', sources)
});

console.log('Preload script loaded');

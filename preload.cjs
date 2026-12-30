const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('poolDesktop', {
  loadData: () => ipcRenderer.invoke('pool:load'),
  saveData: (payload) => ipcRenderer.invoke('pool:save', payload)
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // File operations
  openFiles: () => ipcRenderer.invoke('open-files'),
  getMediaInfo: (path) => ipcRenderer.invoke('get-media-info', path),
  getThumbnail: (path, time) => ipcRenderer.invoke('get-thumbnail', path, time),

  // Export
  exportVideo: (options) => ipcRenderer.invoke('export-video', options),
  onExportProgress: (callback) => {
    ipcRenderer.on('export-progress', (event, percent) => callback(percent));
  },

  // Utils
  showInFolder: (path) => ipcRenderer.invoke('show-in-folder', path),

  // Platform info
  platform: process.platform
});

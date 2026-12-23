'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  window: (action) => ipcRenderer.invoke('window', action),
  save: (files) => ipcRenderer.invoke('save', files),
  reveal: (path) => ipcRenderer.invoke('reveal', path)
});

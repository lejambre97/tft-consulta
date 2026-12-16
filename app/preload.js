const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tft', {
  data: () => ipcRenderer.invoke('data'),
  sites: forcar => ipcRenderer.invoke('sites', forcar),
  cfgGet: () => ipcRenderer.invoke('cfg:get'),
  cfgSet: p => ipcRenderer.invoke('cfg:set', p),
  minhasPartidas: () => ipcRenderer.invoke('minhas-partidas'),
  versao: () => ipcRenderer.invoke('app:version'),
  instalarUpdate: () => ipcRenderer.send('update:install'),
  hide: () => ipcRenderer.send('win:hide'),
  quit: () => ipcRenderer.send('win:quit'),
  on: (ev, fn) => ipcRenderer.on(ev, fn),
});

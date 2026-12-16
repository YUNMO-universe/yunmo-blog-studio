'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

let appVersion = '1.0.0';
try {
  appVersion = ipcRenderer.sendSync('app:version') || appVersion;
} catch {
  // Use the fallback version when the main process is not ready.
}

let menuCallback = null;
ipcRenderer.on('menu', (_event, payload) => {
  if (menuCallback && payload && typeof payload.type === 'string') menuCallback({ type: payload.type });
});

contextBridge.exposeInMainWorld('yunmoDesktop', {
  platform: process.platform,
  version: String(appVersion),
  readSecret: () => ipcRenderer.invoke('vault:read'),
  writeSecret: (value) => ipcRenderer.invoke('vault:write', value),
  deleteSecret: () => ipcRenderer.invoke('vault:delete'),
  readAiKey: () => ipcRenderer.invoke('vault:ai:read'),
  writeAiKey: (value) => ipcRenderer.invoke('vault:ai:write', value),
  deleteAiKey: () => ipcRenderer.invoke('vault:ai:delete'),
  saveFile: (name, mime, base64) => ipcRenderer.invoke('file:save', { name, mime, base64 }),
  pickLocalFiles: (mode) => ipcRenderer.invoke('files:pick', { mode }),
  readLocalPaths: (paths) => ipcRenderer.invoke('files:read', { paths }),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  openExternal: (url) => ipcRenderer.invoke('external:open', url),
  setSystemBars: () => Promise.resolve(),
  onMenu: (callback) => {
    menuCallback = callback;
  },
  offMenu: () => {
    menuCallback = null;
  },
});

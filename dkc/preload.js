'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  openSvgDialog: () => ipcRenderer.invoke('open-svg-dialog'),
  saveGcode: (payload) => ipcRenderer.invoke('save-gcode', payload),
  saveSvg: (payload) => ipcRenderer.invoke('save-svg', payload),
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  getAppInfo: () => ipcRenderer.invoke('app-info'),
  onMenuAction: (callback) => {
    const listener = (event, action) => callback(action)
    ipcRenderer.on('menu-action', listener)
    return () => ipcRenderer.removeListener('menu-action', listener)
  },
  onFileOpen: (callback) => {
    const listener = (event, data) => callback(data)
    ipcRenderer.on('file-open', listener)
    return () => ipcRenderer.removeListener('file-open', listener)
  }
})

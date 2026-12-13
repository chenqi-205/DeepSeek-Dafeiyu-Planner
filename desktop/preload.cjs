const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('fishDesk', {
  mode: 'native',
  interval: 800,
  state: (rev) => ipcRenderer.invoke('fish:state', rev),
  change: (op) => ipcRenderer.invoke('fish:change', op),
  claim: (key) => ipcRenderer.invoke('fish:claim', key),
  canNotify: () => true,
  allowNotify: () => ipcRenderer.invoke('fish:notify-supported'),
  notify: (title, body) => ipcRenderer.invoke('fish:notify', { title, body }),
  resize: (open) => ipcRenderer.send('fish:panel', Boolean(open)),
  route: (mode, edge) => ipcRenderer.send('fish:route', mode, edge),
  reveal: () => ipcRenderer.send('fish:reveal'),
  onEdgeDrop: (cb) => {
    const dropped = (_event, side) => cb(side)
    ipcRenderer.on('fish:edge-drop', dropped)
    return () => ipcRenderer.removeListener('fish:edge-drop', dropped)
  },
  onHover: (cb) => {
    const change = (_evt, flag) => cb(flag)
    ipcRenderer.on('fish:hover', change)
    return () => ipcRenderer.removeListener('fish:hover', change)
  },
  onFace: (cb) => {
    const apply = (_event, dx, pause, edge) => cb(dx, pause, edge)
    ipcRenderer.on('fish:face', apply)
    return () => ipcRenderer.removeListener('fish:face', apply)
  },
  quit: () => ipcRenderer.send('fish:quit'),
  dropDraft: async () => {},
})

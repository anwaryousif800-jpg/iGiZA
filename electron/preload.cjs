const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('GizaDesktop', {
  isDesktop: true,
  platform: process.platform,
  notify: (title, body) => {
    ipcRenderer.send('giza:notify', {
      title: typeof title === 'string' ? title : '',
      body: typeof body === 'string' ? body : '',
    });
  },
  openExternal: (url) => {
    if (typeof url === 'string' && url.trim()) {
      ipcRenderer.send('giza:open-external', url.trim());
    }
  },
  getAutoLaunch: () => ipcRenderer.invoke('giza:get-auto-launch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('giza:set-auto-launch', Boolean(enabled)),
});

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
  getDesktopMeta: () => ipcRenderer.invoke('giza:get-desktop-meta'),
  applyLiveUpdate: (bundleUrl, version, versionCode, allowDowngrade = false) =>
    ipcRenderer.invoke('giza:apply-live-update', {
      bundleUrl: typeof bundleUrl === 'string' ? bundleUrl.trim() : '',
      version: typeof version === 'string' ? version.trim() : '',
      versionCode: Number(versionCode) || 0,
      allowDowngrade: Boolean(allowDowngrade),
    }),
  rollbackLiveUpdate: () => ipcRenderer.invoke('giza:rollback-live-update'),
});

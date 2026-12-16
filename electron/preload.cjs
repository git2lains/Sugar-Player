const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sugarElectron', {
  setDesktopLyricVisible: (visible) => ipcRenderer.send('desktop-lyric:visible', visible),
  setDesktopLyricLocked: (locked) => ipcRenderer.send('desktop-lyric:locked', locked),
  updateDesktopLyric: (payload) => ipcRenderer.send('desktop-lyric:update', payload),
  onMediaKey: (callback) => {
    ipcRenderer.on('media-key', (_event, cmd) => callback(cmd));
  }
});

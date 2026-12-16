const { app, BrowserWindow, globalShortcut, ipcMain } = require('electron');
const path = require('node:path');

let mainWindow = null;
let lyricWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 820,
    minHeight: 600,
    title: 'Sugar Player',
    backgroundColor: '#101216',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (lyricWindow) {
      lyricWindow.close();
      lyricWindow = null;
    }
  });
}

function createDesktopLyricWindow() {
  if (lyricWindow) return lyricWindow;
  lyricWindow = new BrowserWindow({
    width: 680,
    height: 118,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; font-family: sans-serif; }
        #box {
          width: 100vw; height: 100vh; display: flex; flex-direction: column;
          align-items: center; justify-content: center; text-align: center;
          border-radius: 16px; -webkit-app-region: drag; user-select: none;
          padding: 8px 18px; box-sizing: border-box;
        }
        #main { font-weight: 700; font-size: 22px; text-shadow: 0 2px 10px rgba(0,0,0,0.65); }
        #trans { font-size: 14px; margin-top: 4px; text-shadow: 0 2px 8px rgba(0,0,0,0.65); }
      </style>
    </head>
    <body>
      <div id="box">
        <div id="main">Sugar Player</div>
        <div id="trans"></div>
      </div>
      <script>
        window.__updateLyric = function(payload) {
          const box = document.getElementById('box');
          const main = document.getElementById('main');
          const trans = document.getElementById('trans');
          const cfg = payload.config || {};
          main.textContent = payload.lyric || 'Sugar Player';
          trans.textContent = payload.translation || '';
          main.style.color = cfg.highlightColor || '#b8cad8';
          main.style.fontSize = (cfg.fontSize || 22) + 'px';
          trans.style.color = cfg.textColor || '#dde2e8';
          box.style.webkitAppRegion = cfg.locked ? 'no-drag' : 'drag';
          if (cfg.solidBackground) {
            box.style.background = cfg.backgroundColor || '#1e242c';
            box.style.opacity = String(cfg.backgroundOpacity ?? 0.8);
          } else {
            box.style.background = 'rgba(15, 23, 42, ' + ((cfg.backgroundOpacity ?? 0.7) * 0.45) + ')';
            box.style.opacity = '1';
          }
        };
      </script>
    </body>
  </html>`;

  lyricWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  lyricWindow.on('closed', () => {
    lyricWindow = null;
  });
  return lyricWindow;
}

app.whenReady().then(() => {
  createMainWindow();

  globalShortcut.register('MediaPlayPause', () => {
    mainWindow?.webContents.send('media-key', 'toggle');
  });
  globalShortcut.register('MediaNextTrack', () => {
    mainWindow?.webContents.send('media-key', 'next');
  });
  globalShortcut.register('MediaPreviousTrack', () => {
    mainWindow?.webContents.send('media-key', 'previous');
  });

  ipcMain.on('desktop-lyric:visible', (_e, visible) => {
    const win = createDesktopLyricWindow();
    if (visible) win.showInactive();
    else win.hide();
  });

  ipcMain.on('desktop-lyric:locked', (_e, locked) => {
    const win = createDesktopLyricWindow();
    win.setIgnoreMouseEvents(Boolean(locked), { forward: true });
  });

  ipcMain.on('desktop-lyric:update', (_e, payload) => {
    if (!lyricWindow) return;
    lyricWindow.webContents
      .executeJavaScript(`window.__updateLyric && window.__updateLyric(${JSON.stringify(payload)})`)
      .catch(() => {});
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

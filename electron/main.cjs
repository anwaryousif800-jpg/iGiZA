const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, session, nativeImage } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const APP_ID = 'edu.giza.quality.desktop';
const APP_TITLE = 'وحدة ضمان الجودة - معهد الجيزة';
const TRUSTED_GITHUB_PREFIX = 'https://github.com/anwaryousif800-jpg/igiza/';

app.setAppUserModelId(APP_ID);
app.setName(APP_TITLE);

// Ensure localhost always maps cleanly to our IPv4 loopback server on Windows 10/11
// and keep cross-site Firebase Auth OAuth storage/opener channel working reliably
app.commandLine.appendSwitch('host-resolver-rules', 'MAP localhost 127.0.0.1');
app.commandLine.appendSwitch('disable-features', 'ThirdPartyStoragePartitioning');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let tray = null;
let staticServer = null;
let serverOrigin = '';
let isQuitting = false;
let shownTrayHint = false;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, 'icon.png'),
    path.join(__dirname, '..', 'dist', 'giza-logo.png'),
    path.join(__dirname, '..', 'public', 'giza-logo.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function isTrustedGithubUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      rawUrl.toLowerCase().startsWith(TRUSTED_GITHUB_PREFIX)
    );
  } catch {
    return false;
  }
}

function isTrustedAuthUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  // Firebase signInWithPopup opens an initial about:blank (or empty) popup synchronously before navigating to Google OAuth
  if (trimmed === '' || trimmed === 'about:blank' || trimmed.startsWith('about:blank')) return true;
  try {
    const parsed = new URL(trimmed);
    if (serverOrigin && parsed.origin === serverOrigin) return true;
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'google.com' ||
      host === 'accounts.google.com' ||
      host === 'apis.google.com' ||
      host === 'ssl.gstatic.com' ||
      host === 'accounts.youtube.com' ||
      host === 'myaccount.google.com' ||
      host.endsWith('.google.com') ||
      /^([a-z0-9-]+\.)*google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.gstatic.com') ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.youtube.com') ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.web.app')
    );
  } catch {
    return false;
  }
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const indexHtml = path.join(distDir, 'index.html');

    const server = http.createServer((req, res) => {
      try {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Method Not Allowed');
          return;
        }

        const parsedUrl = new URL(req.url || '/', 'http://localhost');
        let pathname = decodeURIComponent(parsedUrl.pathname || '/');
        if (pathname === '/' || pathname === '') {
          pathname = '/index.html';
        }

        const normalizedRel = pathname.replace(/^\/+/, '');
        const candidatePath = path.resolve(distDir, normalizedRel);

        // Strict path traversal guard
        const isInsideDist =
          candidatePath === distDir || candidatePath.startsWith(distDir + path.sep);

        let fileToServe = indexHtml;
        if (isInsideDist && fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
          fileToServe = candidatePath;
        }

        const ext = path.extname(fileToServe).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
          'Content-Type': contentType,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
        });

        if (method === 'HEAD') {
          res.end();
          return;
        }

        fs.createReadStream(fileToServe).pipe(res);
      } catch {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
      }
    });

    server.on('error', reject);
    // Bind strictly to loopback 127.0.0.1 on an ephemeral port
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local loopback server'));
        return;
      }
      resolve({ server, port: addr.port });
    });
  });
}

function getCleanChromeUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\s*Electron\/[\d.]+/gi, '')
    .replace(/\s*GizaQualityPortal\/[\d.]+/gi, '')
    .replace(/\s*react-example\/[\d.]+/gi, '')
    .trim();
}

function stripElectronFromClientHint(rawHeader) {
  if (typeof rawHeader !== 'string' || !rawHeader) return rawHeader;
  const cleaned = rawHeader
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/electron/i.test(part))
    .join(', ');
  return cleaned || '"Chromium";v="132", "Not A(Brand";v="24"';
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

function showDesktopNotification(title, body) {
  if (!Notification.isSupported()) return false;
  const safeTitle = String(title || APP_TITLE).trim().slice(0, 140) || APP_TITLE;
  const safeBody = String(body || '').trim().slice(0, 400);
  const iconPath = resolveIconPath();

  const notification = new Notification({
    title: safeTitle,
    body: safeBody,
    icon: iconPath || undefined,
    silent: false,
  });

  notification.on('click', () => {
    showMainWindow();
  });

  notification.show();
  return true;
}

function createTray() {
  const iconPath = resolveIconPath();
  if (!iconPath) return;

  const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 24, height: 24 });
  tray = new Tray(trayIcon);
  tray.setToolTip(APP_TITLE);

  const rebuildTrayMenu = () => {
    const loginSettings = app.getLoginItemSettings();
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'فتح وحدة ضمان الجودة',
        click: () => showMainWindow(),
      },
      {
        label: 'تشغيل تلقائي مع بدء الويندوز',
        type: 'checkbox',
        checked: Boolean(loginSettings.openAtLogin),
        click: (menuItem) => {
          try {
            app.setLoginItemSettings({ openAtLogin: Boolean(menuItem.checked) });
          } catch {
            // ignore on unsupported environments
          }
          rebuildTrayMenu();
        },
      },
      { type: 'separator' },
      {
        label: 'إنهاء التطبيق بالكامل',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(contextMenu);
  };

  rebuildTrayMenu();
  tray.on('double-click', () => showMainWindow());
  tray.on('click', () => showMainWindow());
}

async function createWindow() {
  const { server, port } = await startStaticServer();
  staticServer = server;
  serverOrigin = `http://localhost:${port}`;

  // Use clean Chromium UA & strip Electron from Client Hints so Google OAuth never rejects desktop login
  const cleanUa = getCleanChromeUserAgent(session.defaultSession.getUserAgent());
  app.userAgentFallback = cleanUa;
  session.defaultSession.setUserAgent(cleanUa);

  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://*/*'] },
    (details, callback) => {
      if (!isTrustedAuthUrl(details.url)) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }
      const headers = { ...details.requestHeaders };
      headers['User-Agent'] = cleanUa;
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === 'sec-ch-ua' || lower === 'sec-ch-ua-full-version-list') {
          headers[key] = stripElectronFromClientHint(headers[key]);
        }
      }
      callback({ requestHeaders: headers });
    }
  );

  // Allow microphone, media, and notifications strictly for our local app origin
  const ALLOWED_PERMISSIONS = new Set([
    'media',
    'microphone',
    'notifications',
    'clipboard-sanitized-write',
  ]);

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const currentUrl = webContents.getURL() || '';
    const isLocalOrigin = currentUrl.startsWith(serverOrigin);
    callback(isLocalOrigin && ALLOWED_PERMISSIONS.has(permission));
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    const isLocalOrigin = requestingOrigin === serverOrigin;
    return isLocalOrigin && ALLOWED_PERMISSIONS.has(permission);
  });

  const iconPath = resolveIconPath();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: APP_TITLE,
    icon: iconPath || undefined,
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.webContents.setUserAgent(cleanUa);
  Menu.setApplicationMenu(null);

  // CRITICAL: Do NOT override webPreferences or set parent: mainWindow on Firebase Auth popups.
  // Inheriting mainWindow's sandboxed webPreferences preserves window.opener & postMessage cleanly.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedGithubUrl(url)) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    if (isTrustedAuthUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          autoHideMenuBar: true,
          title: 'تسجيل الدخول بحساب Google',
          icon: iconPath || undefined,
          backgroundColor: '#ffffff',
        },
      };
    }
    return { action: 'deny' };
  });

  // Ensure Firebase OAuth popup windows also receive clean Chrome UA, Arabic title & safe navigation guard
  mainWindow.webContents.on('did-create-window', (childWindow) => {
    childWindow.setMenuBarVisibility(false);
    childWindow.setTitle('تسجيل الدخول بحساب Google');
    childWindow.webContents.setUserAgent(cleanUa);
    childWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isTrustedAuthUrl(url)) {
        return { action: 'allow' };
      }
      return { action: 'deny' };
    });
    childWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!isTrustedAuthUrl(targetUrl)) {
        event.preventDefault();
      }
    });
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedAuthUrl(targetUrl)) {
      event.preventDefault();
      if (isTrustedGithubUrl(targetUrl)) {
        shell.openExternal(targetUrl).catch(() => {});
      }
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.show();
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
      if (!shownTrayHint) {
        shownTrayHint = true;
        showDesktopNotification(
          APP_TITLE,
          'التطبيق يعمل الآن في الخلفية بجانب الساعة لتصلك الإشعارات والتحديثات فوراً.'
        );
      }
    }
  });

  await mainWindow.loadURL(serverOrigin);
}

ipcMain.on('giza:notify', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return;
  showDesktopNotification(payload.title, payload.body);
});

ipcMain.on('giza:open-external', (_event, rawUrl) => {
  if (isTrustedGithubUrl(rawUrl)) {
    shell.openExternal(rawUrl).catch(() => {});
  }
});

ipcMain.handle('giza:get-auto-launch', () => {
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
});

ipcMain.handle('giza:set-auto-launch', (_event, enabled) => {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
});

app.on('second-instance', () => {
  showMainWindow();
});

app.whenReady().then(async () => {
  createTray();
  await createWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore close errors
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

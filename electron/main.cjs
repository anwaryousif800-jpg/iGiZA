const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, session, nativeImage } = require('electron');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

function loadChannelConfig() {
  const defaults = {
    channel: 'production',
    version: '1.0.0',
    versionCode: 0,
    repo: 'anwaryousif800-jpg/IGIZA',
  };
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'channel.json'), 'utf8');
    const parsed = JSON.parse(raw);
    const channel = String(parsed.channel || '').trim().toLowerCase() === 'beta' ? 'beta' : 'production';
    const version = typeof parsed.version === 'string' && parsed.version.trim() ? parsed.version.trim() : defaults.version;
    const versionCode = Number.isFinite(Number(parsed.versionCode)) ? Math.floor(Number(parsed.versionCode)) : 0;
    const repo = typeof parsed.repo === 'string' && parsed.repo.trim() ? parsed.repo.trim() : defaults.repo;
    return { channel, version, versionCode, repo };
  } catch {
    return defaults;
  }
}

const CHANNEL_CONFIG = loadChannelConfig();
const IS_BETA = CHANNEL_CONFIG.channel === 'beta';
const APP_ID = IS_BETA ? 'edu.giza.quality.desktop.beta' : 'edu.giza.quality.desktop';
const APP_TITLE = IS_BETA
  ? 'وحدة الجودة (بروفا) - معهد الجيزة'
  : 'وحدة ضمان الجودة - معهد الجيزة';
const TRUSTED_GITHUB_PREFIX = `https://github.com/${CHANNEL_CONFIG.repo.toLowerCase()}/`;

app.setAppUserModelId(APP_ID);
app.setName(APP_TITLE);

// Keep Beta ("بروفا") userData, login session, and live-web cache completely isolated from Production
// so both desktop apps can be installed and run side-by-side without interfering with each other.
if (IS_BETA) {
  try {
    const betaUserData = path.join(app.getPath('appData'), 'GizaQualityPortalBeta');
    app.setPath('userData', betaUserData);
  } catch {
    // fallback to default userData if unavailable
  }
}

const GITHUB_OWNER = (CHANNEL_CONFIG.repo.split('/')[0] || 'anwaryousif800-jpg').trim().toLowerCase();
const DESKTOP_HOST = IS_BETA
  ? `beta-desktop.${GITHUB_OWNER}.github.io`
  : `desktop.${GITHUB_OWNER}.github.io`;
const PORT_CANDIDATES = IS_BETA
  ? [47831, 47832, 47833, 47834, 47835]
  : [47821, 47822, 47823, 47824, 47825];
const SECURE_DESKTOP_ORIGINS = PORT_CANDIDATES.map((p) => `http://${DESKTOP_HOST}:${p}`).join(',');

// Map our local-only subdomain (already matched by Firebase Authorized Domains) strictly to 127.0.0.1,
// treat our loopback ports as Secure Contexts (for microphone, notifications & crypto),
// and keep cross-site Firebase Auth OAuth storage/opener channel working reliably.
app.commandLine.appendSwitch(
  'host-resolver-rules',
  `MAP ${DESKTOP_HOST} 127.0.0.1, MAP localhost 127.0.0.1`
);
app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', SECURE_DESKTOP_ORIGINS);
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
let isApplyingLiveUpdate = false;

const BUNDLED_DIST_DIR = path.resolve(__dirname, '..', 'dist');
const MAX_ZIP_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_EXTRACTED_BYTES = 80 * 1024 * 1024;
const MAX_ZIP_FILES = 2000;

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

function getLiveWebRoot() {
  return path.join(app.getPath('userData'), 'live-web');
}

function getLiveCurrentDir() {
  return path.join(getLiveWebRoot(), 'current');
}

function getLiveMetaPath() {
  return path.join(getLiveWebRoot(), 'meta.json');
}

function readLiveUpdateMeta() {
  try {
    const metaPath = getLiveMetaPath();
    if (!fs.existsSync(metaPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (String(parsed.channel || '').toLowerCase() !== CHANNEL_CONFIG.channel) return null;
    const versionCode = Number(parsed.versionCode) || 0;
    const version = typeof parsed.version === 'string' ? parsed.version.trim() : '';
    if (!version || versionCode <= CHANNEL_CONFIG.versionCode) return null;
    const currentIndex = path.join(getLiveCurrentDir(), 'index.html');
    if (!fs.existsSync(currentIndex)) return null;
    return {
      channel: CHANNEL_CONFIG.channel,
      version,
      versionCode,
      appliedAt: typeof parsed.appliedAt === 'string' ? parsed.appliedAt : '',
    };
  } catch {
    return null;
  }
}

function resolveActiveDistDir() {
  const liveMeta = readLiveUpdateMeta();
  if (liveMeta) {
    return getLiveCurrentDir();
  }
  return BUNDLED_DIST_DIR;
}

function getDesktopRuntimeMeta() {
  const liveMeta = readLiveUpdateMeta();
  return {
    channel: CHANNEL_CONFIG.channel,
    isBeta: IS_BETA,
    bundledVersion: CHANNEL_CONFIG.version,
    bundledVersionCode: CHANNEL_CONFIG.versionCode,
    activeVersion: liveMeta ? liveMeta.version : CHANNEL_CONFIG.version,
    activeVersionCode: liveMeta ? liveMeta.versionCode : CHANNEL_CONFIG.versionCode,
    isLiveUpdated: Boolean(liveMeta),
  };
}

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, 'icon.png'),
    path.join(resolveActiveDistDir(), 'giza-logo.png'),
    path.join(BUNDLED_DIST_DIR, 'giza-logo.png'),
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

function isTrustedGithubDownloadRedirect(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'github.com' ||
      host === 'objects.githubusercontent.com' ||
      host === 'release-assets.githubusercontent.com' ||
      host === 'github-releases.githubusercontent.com' ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function downloadBufferFromGithub(rawUrl, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const allowed = redirectsLeft === 5
      ? isTrustedGithubUrl(rawUrl)
      : isTrustedGithubDownloadRedirect(rawUrl);
    if (!allowed) {
      reject(new Error('Untrusted update URL blocked.'));
      return;
    }

    const req = https.get(
      rawUrl,
      {
        headers: {
          'User-Agent': 'GizaQualityDesktopUpdater/1.0',
          Accept: 'application/octet-stream, application/zip, */*',
        },
        timeout: 45000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while downloading update.'));
            return;
          }
          const nextUrl = new URL(res.headers.location, rawUrl).toString();
          downloadBufferFromGithub(nextUrl, redirectsLeft - 1).then(resolve, reject);
          return;
        }

        if (status !== 200) {
          res.resume();
          reject(new Error(`Update download failed (HTTP ${status}).`));
          return;
        }

        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > MAX_ZIP_DOWNLOAD_BYTES) {
            req.destroy();
            reject(new Error('Update bundle exceeds maximum allowed size.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks, total)));
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Update download timed out.'));
    });
    req.on('error', reject);
  });
}

/**
 * Pure Node.js (node:zlib) ZIP extractor with strict path-traversal and zip-bomb guards.
 * Avoids spawning any external shell / PowerShell process when applying live web updates.
 */
function extractZipSafely(zipBuffer, destDir) {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error('Invalid ZIP archive.');
  }

  // Locate End of Central Directory record (signature 0x06054b50)
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('ZIP End of Central Directory not found.');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 0 || totalEntries > MAX_ZIP_FILES) {
    throw new Error('ZIP archive entry count out of allowed range.');
  }

  const resolvedDest = path.resolve(destDir);
  fs.mkdirSync(resolvedDest, { recursive: true });

  let cursor = centralDirOffset;
  let totalExtractedBytes = 0;
  let extractedFiles = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Corrupted ZIP Central Directory header.');
    }

    const flags = zipBuffer.readUInt16LE(cursor + 8);
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    if ((flags & 0x1) !== 0) {
      throw new Error('Encrypted ZIP entries are not supported.');
    }

    const rawName = zipBuffer.toString('utf8', cursor + 46, cursor + 46 + fileNameLen);
    cursor += 46 + fileNameLen + extraLen + commentLen;

    const normalizedName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedName || normalizedName.includes('..') || /^[a-zA-Z]:/.test(normalizedName)) {
      throw new Error(`Unsafe ZIP entry path rejected: ${rawName}`);
    }

    const targetPath = path.resolve(resolvedDest, normalizedName);
    if (targetPath !== resolvedDest && !targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error(`ZIP path traversal blocked: ${rawName}`);
    }

    if (normalizedName.endsWith('/')) {
      fs.mkdirSync(targetPath, { recursive: true });
      continue;
    }

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Corrupted ZIP Local File Header.');
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) {
      throw new Error('ZIP entry data truncated.');
    }

    const compressedSlice = zipBuffer.subarray(dataStart, dataEnd);
    let content;
    if (compressionMethod === 0) {
      content = compressedSlice;
    } else if (compressionMethod === 8) {
      content = zlib.inflateRawSync(compressedSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
    }

    totalExtractedBytes += content.length;
    if (totalExtractedBytes > MAX_ZIP_EXTRACTED_BYTES || (uncompressedSize > 0 && content.length > MAX_ZIP_EXTRACTED_BYTES)) {
      throw new Error('Extracted ZIP bundle exceeds maximum allowed size.');
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, content);
    extractedFiles += 1;
  }

  return extractedFiles;
}

async function applyLiveWebBundleUpdate(bundleUrl, version, versionCode) {
  if (isApplyingLiveUpdate) {
    return { ok: false, error: 'جارٍ تطبيق تحديث آخر بالفعل.' };
  }
  const cleanVersion = typeof version === 'string' ? version.trim().replace(/^(?:beta-)?v?/i, '') : '';
  const cleanCode = Number.isFinite(Number(versionCode)) ? Math.floor(Number(versionCode)) : 0;

  if (!isTrustedGithubUrl(bundleUrl) || !bundleUrl.toLowerCase().endsWith('.zip')) {
    return { ok: false, error: 'رابط حزمة التحديث غير صالح.' };
  }
  if (!cleanVersion || cleanCode <= 0) {
    return { ok: false, error: 'بيانات رقم الإصدار غير مكتملة.' };
  }

  isApplyingLiveUpdate = true;
  const liveRoot = getLiveWebRoot();
  const stagingDir = path.join(liveRoot, 'staging');
  const currentDir = getLiveCurrentDir();
  const backupDir = path.join(liveRoot, 'backup');

  try {
    const zipBuffer = await downloadBufferFromGithub(bundleUrl);
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.mkdirSync(stagingDir, { recursive: true });

    extractZipSafely(zipBuffer, stagingDir);

    // Support archives that zip either dist/* directly or a nested dist/ folder
    let extractedRoot = stagingDir;
    if (!fs.existsSync(path.join(extractedRoot, 'index.html'))) {
      const nestedDist = path.join(stagingDir, 'dist');
      if (fs.existsSync(path.join(nestedDist, 'index.html'))) {
        extractedRoot = nestedDist;
      } else {
        throw new Error('حزمة التحديث لا تحتوي على ملف index.html.');
      }
    }

    fs.rmSync(backupDir, { recursive: true, force: true });
    if (fs.existsSync(currentDir)) {
      fs.renameSync(currentDir, backupDir);
    }

    try {
      if (extractedRoot === stagingDir) {
        fs.renameSync(stagingDir, currentDir);
      } else {
        fs.renameSync(extractedRoot, currentDir);
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }

      const meta = {
        channel: CHANNEL_CONFIG.channel,
        version: cleanVersion,
        versionCode: cleanCode,
        appliedAt: new Date().toISOString(),
      };
      fs.writeFileSync(getLiveMetaPath(), JSON.stringify(meta, null, 2), 'utf8');
      fs.rmSync(backupDir, { recursive: true, force: true });
    } catch (swapErr) {
      // Restore previous working live bundle if swap fails
      if (!fs.existsSync(currentDir) && fs.existsSync(backupDir)) {
        try {
          fs.renameSync(backupDir, currentDir);
        } catch {
          // ignore restore error
        }
      }
      throw swapErr;
    }

    showDesktopNotification(
      APP_TITLE,
      `تم تحديث التطبيق تلقائياً إلى الإصدار v${cleanVersion} بنجاح!`
    );

    if (mainWindow && !mainWindow.isDestroyed() && serverOrigin) {
      // Reload clean root URL so the newly extracted bundle takes effect immediately
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(serverOrigin).catch(() => {});
        }
      }, 250);
    }

    return { ok: true, version: cleanVersion, versionCode: cleanCode };
  } catch (err) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'تعذر تطبيق التحديث التلقائي.',
    };
  } finally {
    isApplyingLiveUpdate = false;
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
    const server = http.createServer((req, res) => {
      try {
        const method = (req.method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD') {
          res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Method Not Allowed');
          return;
        }

        const activeDistDir = resolveActiveDistDir();
        const indexHtml = path.join(activeDistDir, 'index.html');

        const parsedUrl = new URL(req.url || '/', 'http://localhost');
        let pathname = decodeURIComponent(parsedUrl.pathname || '/');
        if (pathname === '/' || pathname === '') {
          pathname = '/index.html';
        }

        const normalizedRel = pathname.replace(/^\/+/, '');
        const candidatePath = path.resolve(activeDistDir, normalizedRel);

        // Strict path traversal guard
        const isInsideDist =
          candidatePath === activeDistDir || candidatePath.startsWith(activeDistDir + path.sep);

        let fileToServe = indexHtml;
        if (isInsideDist && fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
          fileToServe = candidatePath;
        }

        const ext = path.extname(fileToServe).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
          'Content-Type': contentType,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=31536000, immutable',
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

    // Try deterministic loopback ports first so localStorage/IndexedDB (and Firebase login session)
    // persist cleanly across app restarts; fall back to ephemeral port 0 only if all candidates are busy.
    const tryPorts = [...PORT_CANDIDATES, 0];
    let attemptIndex = 0;

    const tryNextPort = () => {
      const targetPort = tryPorts[attemptIndex++];
      const onError = (err) => {
        if (err && err.code === 'EADDRINUSE' && attemptIndex < tryPorts.length) {
          tryNextPort();
        } else {
          reject(err);
        }
      };
      server.once('error', onError);
      server.listen(targetPort, '127.0.0.1', () => {
        server.removeListener('error', onError);
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Failed to bind local loopback server'));
          return;
        }
        resolve({ server, port: addr.port });
      });
    };

    tryNextPort();
  });
}

function getCleanChromeUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\s*Electron\/[\d.]+/gi, '')
    .replace(/\s*GizaQualityPortal(?:Beta)?\/[\d.]+/gi, '')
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
        label: IS_BETA ? 'فتح وحدة الجودة (بروفا)' : 'فتح وحدة ضمان الجودة',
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
  serverOrigin = `http://${DESKTOP_HOST}:${port}`;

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

ipcMain.handle('giza:get-desktop-meta', () => getDesktopRuntimeMeta());

ipcMain.handle('giza:apply-live-update', async (_event, payload) => {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'بيانات التحديث غير صالحة.' };
  }
  return applyLiveWebBundleUpdate(payload.bundleUrl, payload.version, payload.versionCode);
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

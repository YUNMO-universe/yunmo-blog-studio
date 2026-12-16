'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
} = require('electron');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { scanLocalPaths } = require('./localImport.cjs');

const APP_SCHEME = 'app';
const APP_HOST = 'bundle';
const APP_NAME = '云墨博客工作台';
const APP_ID = 'studio.yunmo.blog';
const DEV_URL = process.env.VITE_DEV_SERVER_URL || '';
const IS_DEV = Boolean(DEV_URL);
const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon-256.png');

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://yunmo-universe.github.io",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://yunmo-universe.github.io",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "base-uri 'self' https://yunmo-universe.github.io",
  "form-action 'none'",
  "frame-src 'self' https://yunmo-universe.github.io",
  "object-src 'none'",
  "manifest-src 'self'",
].join('; ');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

app.setName(APP_NAME);
const USER_DATA_DIR = path.join(app.getPath('appData'), 'YunmoBlogStudio');
// Electron requires the directory to exist before setPath is called.
fs.mkdirSync(USER_DATA_DIR, { recursive: true });
app.setPath('userData', USER_DATA_DIR);
app.setPath('sessionData', USER_DATA_DIR);

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;

function jsonResponse(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

async function registerAppProtocol() {
  await protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== APP_HOST) return jsonResponse(404, 'Not found');
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse(405, 'Method not allowed');
      }
      let relative = decodeURIComponent(url.pathname);
      if (!relative || relative === '/') relative = '/index.html';
      relative = relative.replace(/^\/+/, '');
      const filePath = path.resolve(DIST_DIR, relative);
      const basePrefix = `${path.resolve(DIST_DIR)}${path.sep}`;
      if (!filePath.startsWith(basePrefix)) return jsonResponse(403, 'Forbidden');
      const data = await fsp.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const isHtml = ext === '.html';
      const headers = {
        'content-type': MIME_TYPES[ext] || 'application/octet-stream',
        'x-content-type-options': 'nosniff',
        'cache-control': isHtml ? 'no-cache' : 'public, max-age=86400',
      };
      if (isHtml) headers['content-security-policy'] = CSP;
      if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
      return new Response(data, { status: 200, headers });
    } catch (error) {
      if (error && (error.code === 'ENOENT' || error.code === 'EISDIR')) {
        return jsonResponse(404, 'Not found');
      }
      return jsonResponse(500, 'Unable to load application asset');
    }
  });
}

function windowStateFile() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function readWindowState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    const width = Number(parsed.width);
    const height = Number(parsed.height);
    const x = Number(parsed.x);
    const y = Number(parsed.y);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1040 || height < 700) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return (
        x < area.x + area.width &&
        x + width > area.x &&
        y < area.y + area.height &&
        y + height > area.y
      );
    });
    if (!visible) return null;
    return { x, y, width, height, isMaximized: Boolean(parsed.isMaximized) };
  } catch {
    return null;
  }
}

function saveWindowState(window) {
  if (!window || window.isDestroyed()) return;
  try {
    const bounds = window.isMaximized() ? window.getNormalBounds() : window.getBounds();
    fs.writeFileSync(
      windowStateFile(),
      JSON.stringify({ ...bounds, isMaximized: window.isMaximized() }),
      { mode: 0o600 },
    );
  } catch {
    // Window state is a convenience only.
  }
}

function sendMenu(type) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu', { type });
  }
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '新建文章', accelerator: 'CommandOrControl+N', click: () => sendMenu('new-post') },
        { label: '从本地文件生成…', accelerator: 'CommandOrControl+Shift+O', click: () => sendMenu('import-local') },
        { label: '同步博客', accelerator: 'CommandOrControl+Shift+S', click: () => sendMenu('sync') },
        { type: 'separator' },
        { label: '设置', accelerator: 'CommandOrControl+,', click: () => sendMenu('settings') },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '进入全屏', role: 'togglefullscreen' },
        ...(IS_DEV ? [{ type: 'separator' }, { label: '开发者工具', role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: '帮助',
      submenu: [{ label: '关于云墨博客工作台', click: () => sendMenu('about') }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const state = readWindowState();
  const options = {
    width: state ? state.width : 1380,
    height: state ? state.height : 900,
    x: state?.x,
    y: state?.y,
    minWidth: 1040,
    minHeight: 700,
    show: false,
    title: APP_NAME,
    backgroundColor: '#f3fbf8',
    icon: ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  };

  if (!IS_DEV) {
    options.title = APP_NAME;
  }

  mainWindow = new BrowserWindow(options);
  if (state?.isMaximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = IS_DEV ? url.startsWith(DEV_URL) : url.startsWith(`${APP_SCHEME}://${APP_HOST}/`);
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    if (errorCode === -3) return;
    if (IS_DEV) return;
    void dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: APP_NAME,
      message: '无法加载工作台界面',
      detail: `${errorDescription} (${errorCode})`,
      buttons: ['退出'],
    }).then(() => app.quit());
  });

  if (IS_DEV) void mainWindow.loadURL(DEV_URL);
  else void mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
}

function setupIpc() {
  const vaultFile = path.join(app.getPath('userData'), 'vault.bin');
  const aiKeyFile = path.join(app.getPath('userData'), 'ai-key.bin');

  async function readEncryptedSecret(file) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('系统安全存储当前不可用');
    if (!fs.existsSync(file)) return null;
    return safeStorage.decryptString(fs.readFileSync(file));
  }

  async function writeEncryptedSecret(file, value) {
    if (typeof value !== 'string') throw new Error('无效的密钥');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('系统安全存储当前不可用');
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file, safeStorage.encryptString(value), { mode: 0o600 });
  }

  async function deleteEncryptedSecret(file) {
    try {
      await fsp.unlink(file);
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
  }

  ipcMain.on('app:version', (event) => {
    event.returnValue = app.getVersion();
  });

  ipcMain.handle('vault:read', async () => readEncryptedSecret(vaultFile));
  ipcMain.handle('vault:write', async (_event, value) => writeEncryptedSecret(vaultFile, value));
  ipcMain.handle('vault:delete', async () => deleteEncryptedSecret(vaultFile));

  ipcMain.handle('vault:ai:read', async () => readEncryptedSecret(aiKeyFile));
  ipcMain.handle('vault:ai:write', async (_event, value) => writeEncryptedSecret(aiKeyFile, value));
  ipcMain.handle('vault:ai:delete', async () => deleteEncryptedSecret(aiKeyFile));

  ipcMain.handle('file:save', async (_event, payload) => {
    if (!payload || typeof payload.name !== 'string' || typeof payload.mime !== 'string' || typeof payload.base64 !== 'string') {
      throw new Error('无效的文件参数');
    }
    const safeName = path.basename(payload.name).replace(/[\\/:*?"<>|]/g, '_') || 'file';
    const extension = path.extname(safeName).toLowerCase();
    const filters = [];
    if (extension === '.json') filters.push({ name: 'JSON 备份', extensions: ['json'] });
    else if (extension === '.zip') filters.push({ name: 'ZIP 压缩包', extensions: ['zip'] });
    else if (payload.mime.startsWith('image/')) filters.push({ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] });
    filters.push({ name: '所有文件', extensions: ['*'] });

    const result = await dialog.showSaveDialog(mainWindow, {
      title: '保存文件',
      defaultPath: path.join(app.getPath('downloads'), safeName),
      filters,
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fsp.writeFile(result.filePath, Buffer.from(payload.base64, 'base64'));
    return { ok: true, path: result.filePath };
  });


  ipcMain.handle('files:pick', async (_event, payload) => {
    const mode = payload && payload.mode === 'folder' ? 'folder' : 'files';
    const properties = mode === 'folder'
      ? ['openDirectory']
      : ['openFile', 'multiSelections'];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: mode === 'folder' ? '选择本地文件夹' : '选择本地文件',
      buttonLabel: mode === 'folder' ? '解析这个文件夹' : '导入所选文件',
      properties,
      filters: mode === 'folder'
        ? undefined
        : [
            { name: '文档与文本', extensions: ['md', 'markdown', 'txt', 'html', 'htm', 'json', 'csv', 'yml', 'yaml', 'xml', 'docx'] },
            { name: '图片素材', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] },
            { name: '所有文件', extensions: ['*'] },
          ],
    });
    if (result.canceled || !result.filePaths.length) {
      return { canceled: true, files: [], skipped: [], skippedCount: 0, limitReached: false };
    }
    const scan = await scanLocalPaths(result.filePaths);
    return { canceled: false, ...scan };
  });

  ipcMain.handle('files:read', async (_event, payload) => {
    const paths = payload && Array.isArray(payload.paths) ? payload.paths : [];
    return scanLocalPaths(paths);
  });

  ipcMain.handle('external:open', async (_event, url) => {
    if (typeof url !== 'string') throw new Error('无效的链接');
    if (!/^(https?:|mailto:)/i.test(url)) throw new Error('只允许打开 http(s) 或 mailto 链接');
    await shell.openExternal(url);
  });
}

function bootstrap() {
  app.setAppUserModelId(APP_ID);

  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    await registerAppProtocol();
    setupIpc();
    buildMenu();

    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler(() => false);

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

bootstrap();

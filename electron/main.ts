import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  shell,
} from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createStudioServer, type StudioServerHandle } from '../server/app.ts';

let mainWindow: BrowserWindow | null = null;
let studioServer: StudioServerHandle | null = null;

function canWriteDir(dirPath: string): boolean {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.ws-write-probe-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function resolveProjectsDir(): string {
  if (process.env.WS_PROJECTS_DIR) {
    return path.resolve(process.env.WS_PROJECTS_DIR);
  }
  if (app.isPackaged) {
    // Portable directory mode: keep projects/ next to the executable when writable
    const portableDir = path.join(path.dirname(app.getPath('exe')), 'projects');
    if (canWriteDir(portableDir)) {
      return portableDir;
    }
    return path.join(app.getPath('userData'), 'projects');
  }
  return path.join(app.getAppPath(), 'projects');
}

function resolveDistDir(): string {
  return path.join(app.getAppPath(), 'dist');
}

function readSavedTheme(projectsDir: string): 'light' | 'dark' {
  for (const name of ['studio-state.json', 'studio-state.json.bak']) {
    try {
      const raw = fs.readFileSync(path.join(projectsDir, name), 'utf8');
      const parsed = JSON.parse(raw) as { theme?: unknown } | null;
      if (parsed && parsed.theme === 'dark') return 'dark';
      if (parsed && parsed.theme === 'light') return 'light';
    } catch {
      // Ignore missing or unreadable state files on first boot
    }
  }
  return 'light';
}

function resolveWindowIcon(): string | undefined {
  const candidates = [
    ...(process.platform === 'win32'
      ? [path.join(app.getAppPath(), 'build', 'icon.ico')]
      : []),
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(app.getAppPath(), 'dist', 'assets', 'official-icons', 'soul_hex.png'),
    path.join(app.getAppPath(), 'public', 'assets', 'official-icons', 'soul_hex.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function registerIpcHandlers(projectsDir: string): void {
  ipcMain.handle(
    'ws:window-control',
    (_event, action: 'minimize' | 'toggleMaximize' | 'close') => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (action === 'minimize') {
        mainWindow.minimize();
      } else if (action === 'toggleMaximize') {
        if (mainWindow.isMaximized()) {
          mainWindow.unmaximize();
        } else {
          mainWindow.maximize();
        }
      } else if (action === 'close') {
        mainWindow.close();
      }
    },
  );

  ipcMain.handle('ws:window-is-maximized', () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
  });

  ipcMain.handle('ws:set-window-theme', (_event, theme: 'light' | 'dark') => {
    nativeTheme.themeSource = theme;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(theme === 'dark' ? '#141416' : '#ebebf0');
    }
  });

  ipcMain.handle(
    'ws:save-binary-file',
    async (
      _event,
      payload: {
        defaultName: string;
        defaultDir?: string;
        directSave?: boolean;
        title?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
        dataBase64: string;
      },
    ) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return { canceled: true };
      }
      const buffer = Buffer.from(payload.dataBase64, 'base64');
      const rawBase = path.basename(payload.defaultName || 'ws-card.png');
      const safeName =
        !rawBase || rawBase === '.' || rawBase === '..' ? 'ws-card.png' : rawBase;
      const targetDir =
        typeof payload.defaultDir === 'string' && payload.defaultDir.trim()
          ? payload.defaultDir.trim()
          : undefined;

      if (payload.directSave && targetDir) {
        try {
          await fsp.mkdir(targetDir, { recursive: true });
          const filePath = path.join(targetDir, safeName);
          await fsp.writeFile(filePath, buffer);
          return { canceled: false, filePath };
        } catch (err) {
          console.warn('[WS Desktop] Direct save failed, falling back to Save Dialog:', err);
        }
      }

      const defaultPath = targetDir ? path.join(targetDir, safeName) : safeName;
      const dialogTitle =
        typeof payload.title === 'string' && payload.title.trim()
          ? payload.title.trim()
          : '保存文件';
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: dialogTitle,
        defaultPath,
        filters: payload.filters,
      });
      if (canceled || !filePath) {
        return { canceled: true };
      }
      await fsp.writeFile(filePath, buffer);
      return { canceled: false, filePath };
    },
  );

  ipcMain.handle(
    'ws:select-directory',
    async (_event, currentDir?: string, title?: string) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return { canceled: true };
      }
      const dialogTitle =
        typeof title === 'string' && title.trim() ? title.trim() : '选择默认导出文件夹';
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: dialogTitle,
        defaultPath:
          typeof currentDir === 'string' && currentDir.trim() && fs.existsSync(currentDir.trim())
            ? currentDir.trim()
            : undefined,
        properties: ['openDirectory', 'createDirectory'],
      });
    if (canceled || !filePaths?.[0]) {
      return { canceled: true };
    }
    return { canceled: false, dirPath: filePaths[0] };
  });

  ipcMain.handle('ws:open-directory', async (_event, dirPath: string) => {
    if (typeof dirPath !== 'string' || !dirPath.trim()) return;
    const target = dirPath.trim();
    try {
      await fsp.mkdir(target, { recursive: true });
      const stat = await fsp.stat(target);
      if (stat.isDirectory()) {
        await shell.openPath(target);
      }
    } catch (err) {
      console.warn('[WS Desktop] Failed to open directory:', target, err);
    }
  });

  ipcMain.handle('ws:show-item-in-folder', (_event, filePath: string) => {
    if (typeof filePath === 'string' && filePath.trim()) {
      shell.showItemInFolder(filePath);
    }
  });

  ipcMain.handle('ws:open-projects-folder', async () => {
    try {
      await fsp.mkdir(projectsDir, { recursive: true });
      await shell.openPath(projectsDir);
    } catch (err) {
      console.warn('[WS Desktop] Failed to open projects folder:', err);
    }
  });
}

async function createMainWindow(
  startUrl: string,
  initialTheme: 'light' | 'dark',
): Promise<void> {
  const preloadPath = path.join(__dirname, 'preload.cjs');
  const iconPath = resolveWindowIcon();

  const win = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    title: 'WS Card Maker',
    icon: iconPath,
    backgroundColor: initialTheme === 'dark' ? '#141416' : '#ebebf0',
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('maximize', () => {
    win.webContents.send('ws:window-maximized-changed', true);
  });

  win.on('unmaximize', () => {
    win.webContents.send('ws:window-maximized-changed', false);
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  // Never open stray browser tabs or navigate away on accidental file drops/links
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const allowedOrigin = new URL(startUrl).origin;
  win.webContents.on('will-navigate', (event, navUrl) => {
    try {
      if (new URL(navUrl).origin === allowedOrigin) return;
    } catch {
      // Block malformed URLs
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(navUrl)) {
      void shell.openExternal(navUrl);
    }
  });

  // DevTools shortcut in unpackaged dev mode only
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (_event, input) => {
      if (input.control && input.shift && input.key.toLowerCase() === 'i') {
        win.webContents.toggleDevTools();
      }
    });
  }

  await win.loadURL(startUrl);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);

    const projectsDir = resolveProjectsDir();
    const initialTheme = readSavedTheme(projectsDir);
    nativeTheme.themeSource = initialTheme;
    const distDir = resolveDistDir();
    const devServerUrl = process.env.VITE_DEV_SERVER_URL?.trim();

    studioServer = createStudioServer({
      host: '127.0.0.1',
      port: devServerUrl ? Number(process.env.PORT || 3001) : 0,
      projectsDir,
      distDir,
      serveDist: !devServerUrl,
    });

    const { url: localServerUrl } = await studioServer.start();
    registerIpcHandlers(projectsDir);

    await createMainWindow(devServerUrl || localServerUrl, initialTheme);
  }).catch((err) => {
    console.error('[WS Desktop] Fatal startup error:', err);
    dialog.showErrorBox(
      'WS Card Maker 启动失败',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  let isFlushingBeforeQuit = false;
  app.on('before-quit', (event) => {
    if (!studioServer || isFlushingBeforeQuit) return;
    event.preventDefault();
    isFlushingBeforeQuit = true;
    const serverToStop = studioServer;
    studioServer = null;
    // Allow a brief window for renderer pagehide sendBeacon('/api/state') to arrive, then flush disk writes
    const flushAndQuit = async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      await Promise.race([
        serverToStop.stop().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
      app.quit();
    };
    void flushAndQuit();
  });
}

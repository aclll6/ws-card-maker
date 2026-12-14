import { contextBridge, ipcRenderer } from 'electron';

export interface SaveBinaryFileOptions {
  defaultName: string;
  defaultDir?: string;
  directSave?: boolean;
  title?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
  dataBase64: string;
}

export interface SaveBinaryFileResult {
  canceled: boolean;
  filePath?: string;
}

export interface SelectDirectoryResult {
  canceled: boolean;
  dirPath?: string;
}

const desktopApi = {
  isElectron: true as const,
  platform: process.platform,
  windowControl(action: 'minimize' | 'toggleMaximize' | 'close'): Promise<void> {
    return ipcRenderer.invoke('ws:window-control', action);
  },
  isMaximized(): Promise<boolean> {
    return ipcRenderer.invoke('ws:window-is-maximized');
  },
  onMaximizedChange(callback: (maximized: boolean) => void): () => void {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => {
      callback(maximized);
    };
    ipcRenderer.on('ws:window-maximized-changed', listener);
    return () => {
      ipcRenderer.removeListener('ws:window-maximized-changed', listener);
    };
  },
  setWindowTheme(theme: 'light' | 'dark'): Promise<void> {
    return ipcRenderer.invoke('ws:set-window-theme', theme);
  },
  saveBinaryFile(options: SaveBinaryFileOptions): Promise<SaveBinaryFileResult> {
    return ipcRenderer.invoke('ws:save-binary-file', options);
  },
  selectDirectory(currentDir?: string, title?: string): Promise<SelectDirectoryResult> {
    return ipcRenderer.invoke('ws:select-directory', currentDir, title);
  },
  openDirectory(dirPath: string): Promise<void> {
    return ipcRenderer.invoke('ws:open-directory', dirPath);
  },
  showItemInFolder(filePath: string): Promise<void> {
    return ipcRenderer.invoke('ws:show-item-in-folder', filePath);
  },
  openProjectsFolder(): Promise<void> {
    return ipcRenderer.invoke('ws:open-projects-folder');
  },
};

contextBridge.exposeInMainWorld('wsDesktop', desktopApi);

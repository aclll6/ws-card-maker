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

export interface WSDesktopBridge {
  readonly isElectron: true;
  readonly platform: string;
  windowControl: (action: 'minimize' | 'toggleMaximize' | 'close') => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  setWindowTheme: (theme: 'light' | 'dark') => Promise<void>;
  saveBinaryFile: (options: SaveBinaryFileOptions) => Promise<SaveBinaryFileResult>;
  selectDirectory: (currentDir?: string, title?: string) => Promise<SelectDirectoryResult>;
  openDirectory: (dirPath: string) => Promise<void>;
  showItemInFolder: (filePath: string) => Promise<void>;
  openProjectsFolder: () => Promise<void>;
}

declare global {
  interface Window {
    wsDesktop?: WSDesktopBridge;
  }
}

export function isElectronDesktop(): boolean {
  return Boolean(typeof window !== 'undefined' && window.wsDesktop?.isElectron);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export interface SaveFileOutcome {
  saved: boolean;
  canceled: boolean;
  filePath?: string;
}

export interface SaveBlobOptions {
  title?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
  defaultDir?: string;
  directSave?: boolean;
}

/**
 * Save a Blob via Electron's native OS Save Dialog (or direct save into a configured
 * default export folder) when running in Desktop GUI mode, or fall back to browser
 * anchor download when running in Web debug mode.
 */
export async function saveBlobFile(
  blob: Blob,
  defaultName: string,
  options?: SaveBlobOptions,
): Promise<SaveFileOutcome> {
  if (typeof window !== 'undefined' && window.wsDesktop?.saveBinaryFile) {
    const dataBase64 = await blobToBase64(blob);
    const res = await window.wsDesktop.saveBinaryFile({
      defaultName,
      defaultDir: options?.defaultDir,
      directSave: options?.directSave,
      title: options?.title,
      filters: options?.filters,
      dataBase64,
    });
    if (res.canceled) {
      return { saved: false, canceled: true };
    }
    return { saved: true, canceled: false, filePath: res.filePath };
  }

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = defaultName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { saved: true, canceled: false };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

export async function selectExportDirectory(
  currentDir?: string,
  title?: string,
): Promise<string | null> {
  if (typeof window !== 'undefined' && window.wsDesktop?.selectDirectory) {
    const res = await window.wsDesktop.selectDirectory(currentDir, title);
    if (!res.canceled && res.dirPath) {
      return res.dirPath;
    }
  }
  return null;
}

export async function openExportDirectory(dirPath?: string): Promise<void> {
  if (dirPath && typeof window !== 'undefined' && window.wsDesktop?.openDirectory) {
    await window.wsDesktop.openDirectory(dirPath);
  }
}

export async function showSavedFileInFolder(filePath?: string): Promise<void> {
  if (filePath && typeof window !== 'undefined' && window.wsDesktop?.showItemInFolder) {
    await window.wsDesktop.showItemInFolder(filePath);
  }
}

export async function openProjectsFolder(): Promise<void> {
  if (typeof window !== 'undefined' && window.wsDesktop?.openProjectsFolder) {
    await window.wsDesktop.openProjectsFolder();
  }
}

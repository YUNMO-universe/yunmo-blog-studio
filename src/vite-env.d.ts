/// <reference types="vite/client" />

interface LocalSourceFile {
  id: string;
  name: string;
  relativePath: string;
  ext: string;
  kind: 'text' | 'document' | 'image';
  size: number;
  modifiedAt?: number;
  content?: string;
  truncated?: boolean;
  dataUrl?: string;
}

interface AndroidNativeBridge {
  getPlatform(): string;
  getVersionName(): string;
  readSecret(): string | null;
  writeSecret(value: string): boolean;
  deleteSecret(): boolean;
  readAiKey(): string | null;
  writeAiKey(value: string): boolean;
  deleteAiKey(): boolean;
  saveFile(name: string, mime: string, base64: string): string;
  openExternal(url: string): void;
  setSystemBars(dark: boolean): void;
  shareText(text: string): void;
}

interface DesktopMenuEvent {
  type: 'new-post' | 'import-local' | 'sync' | 'settings' | 'about';
}

interface DesktopBridge {
  platform: string;
  version: string;
  readSecret(): Promise<string | null>;
  writeSecret(value: string): Promise<void>;
  deleteSecret(): Promise<void>;
  readAiKey(): Promise<string | null>;
  writeAiKey(value: string): Promise<void>;
  deleteAiKey(): Promise<void>;
  saveFile(name: string, mime: string, base64: string): Promise<{ ok: boolean; path?: string; canceled?: boolean; message?: string }>;
  pickLocalFiles(mode: 'files' | 'folder'): Promise<{
    canceled: boolean;
    files: LocalSourceFile[];
    skipped: { name: string; reason: string }[];
    skippedCount?: number;
    limitReached?: boolean;
  }>;
  readLocalPaths(paths: string[]): Promise<{
    files: LocalSourceFile[];
    skipped: { name: string; reason: string }[];
    skippedCount?: number;
    limitReached?: boolean;
  }>;
  getPathForFile(file: File): string;
  openExternal(url: string): Promise<void>;
  setSystemBars(dark: boolean): Promise<void>;
  onMenu(callback: (event: DesktopMenuEvent) => void): void;
  offMenu(): void;
}

declare global {
  interface Window {
    YunmoNative?: AndroidNativeBridge;
    yunmoDesktop?: DesktopBridge;
    __yunmoHandleBack?: () => boolean;
    __yunmoFlushSave?: () => void;
  }
}

export {};

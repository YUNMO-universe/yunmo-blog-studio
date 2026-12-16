import { bytesToBase64 } from './github';

export const TOKEN_KEY = 'yunmo.writer.token';
export const AI_KEY = 'yunmo.writer.aiKey';

export function hasAndroidBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.YunmoNative);
}

export function hasDesktopBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.yunmoDesktop);
}

export function platformName(): 'android' | 'windows' | 'web' {
  if (hasAndroidBridge()) return 'android';
  if (hasDesktopBridge()) return 'windows';
  return 'web';
}

export async function readToken(): Promise<string | null> {
  if (hasAndroidBridge()) {
    const value = window.YunmoNative!.readSecret();
    return value?.trim() || null;
  }
  if (hasDesktopBridge()) {
    const value = await window.yunmoDesktop!.readSecret();
    return value?.trim() || null;
  }
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function writeToken(value: string): Promise<void> {
  if (hasAndroidBridge()) {
    if (!window.YunmoNative!.writeSecret(value)) throw new Error('无法写入 Android 安全存储。');
    return;
  }
  if (hasDesktopBridge()) {
    await window.yunmoDesktop!.writeSecret(value);
    return;
  }
  window.localStorage.setItem(TOKEN_KEY, value);
}

export async function deleteToken(): Promise<void> {
  if (hasAndroidBridge()) {
    window.YunmoNative!.deleteSecret();
    return;
  }
  if (hasDesktopBridge()) {
    await window.yunmoDesktop!.deleteSecret();
    return;
  }
  window.localStorage.removeItem(TOKEN_KEY);
}

export async function readAiKey(): Promise<string | null> {
  if (hasAndroidBridge()) {
    const value = window.YunmoNative!.readAiKey();
    return value?.trim() || null;
  }
  if (hasDesktopBridge()) {
    const value = await window.yunmoDesktop!.readAiKey();
    return value?.trim() || null;
  }
  try {
    return window.localStorage.getItem(AI_KEY);
  } catch {
    return null;
  }
}

export async function writeAiKey(value: string): Promise<void> {
  if (hasAndroidBridge()) {
    if (!window.YunmoNative!.writeAiKey(value)) throw new Error('无法写入 Android 安全存储。');
    return;
  }
  if (hasDesktopBridge()) {
    await window.yunmoDesktop!.writeAiKey(value);
    return;
  }
  window.localStorage.setItem(AI_KEY, value);
}

export async function deleteAiKey(): Promise<void> {
  if (hasAndroidBridge()) {
    window.YunmoNative!.deleteAiKey();
    return;
  }
  if (hasDesktopBridge()) {
    await window.yunmoDesktop!.deleteAiKey();
    return;
  }
  window.localStorage.removeItem(AI_KEY);
}

export interface SaveResult {
  ok: boolean;
  path?: string;
  canceled?: boolean;
  message?: string;
}

export async function saveBytesWithBridge(name: string, mime: string, base64: string): Promise<SaveResult> {
  if (hasAndroidBridge()) {
    const result = window.YunmoNative!.saveFile(name, mime, base64);
    if (result.startsWith('OK:')) return { ok: true, path: result.slice(3) };
    if (result.startsWith('CANCEL:')) return { ok: false, canceled: true, message: result.slice(7) };
    return { ok: false, message: result.replace(/^ERR:/, '') || '保存失败' };
  }
  if (hasDesktopBridge()) {
    return window.yunmoDesktop!.saveFile(name, mime, base64);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return { ok: true };
}

export async function saveBlobWithBridge(name: string, blob: Blob): Promise<SaveResult> {
  const buffer = await blob.arrayBuffer();
  const base64 = bytesToBase64(new Uint8Array(buffer));
  return saveBytesWithBridge(name, blob.type || 'application/octet-stream', base64);
}

export function openExternal(url: string): void {
  if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) return;
  if (hasAndroidBridge()) {
    window.YunmoNative!.openExternal(url);
    return;
  }
  if (hasDesktopBridge()) {
    void window.yunmoDesktop!.openExternal(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function setNativeSystemBars(dark: boolean): void {
  if (hasAndroidBridge()) window.YunmoNative!.setSystemBars(dark);
}

export function shareTextNative(text: string): void {
  if (hasAndroidBridge()) window.YunmoNative!.shareText(text);
}

export function onDesktopMenu(
  callback: (type: 'new-post' | 'import-local' | 'sync' | 'settings' | 'about') => void,
): () => void {
  if (!hasDesktopBridge()) return () => undefined;
  window.yunmoDesktop!.onMenu((event) => callback(event.type));
  return () => window.yunmoDesktop!.offMenu();
}

export function applyThemeToDocument(theme: 'system' | 'light' | 'dark'): boolean {
  const prefersDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && Boolean(prefersDark));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#05110f' : '#f5fbf9');
  setNativeSystemBars(dark);
  return dark;
}

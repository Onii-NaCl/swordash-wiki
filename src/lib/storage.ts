import type { SessionInfo, ThemeId } from '../types/wiki';

const K_THEME = 'sw_wiki_theme';
const K_BLUR = 'sw_wiki_blur';
const K_FONT = 'sw_wiki_font';
const K_SIDEBAR = 'sw_wiki_sidebar_collapsed';
const K_SESSION = 'sw_wiki_session';
const K_PROGRESS = 'sw_wiki_progress';
const K_WALLPAPER = 'sw_wiki_wallpaper';

export function loadWallpaper(): string {
  try {
    return localStorage.getItem(K_WALLPAPER) || '';
  } catch {
    return '';
  }
}

export function saveWallpaper(url: string) {
  try {
    if (!url.trim()) localStorage.removeItem(K_WALLPAPER);
    else localStorage.setItem(K_WALLPAPER, url.trim());
  } catch { /* ignore */ }
}

// IndexedDB storage for device-uploaded wallpaper images (works on PC & mobile without 5MB localStorage limit)
const IDB_NAME = 'sw_wiki_prefs';
const IDB_STORE = 'kv';
const IDB_KEY_WALLPAPER = 'wallpaper_blob';

function openPrefsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB.'));
  });
}

export async function saveWallpaperBlob(blob: Blob): Promise<void> {
  const db = await openPrefsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, IDB_KEY_WALLPAPER);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không lưu được ảnh nền.'));
  });
  db.close();
}

export async function loadWallpaperBlob(): Promise<Blob | null> {
  try {
    const db = await openPrefsDb();
    const res = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY_WALLPAPER);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function clearWallpaperBlob(): Promise<void> {
  try {
    const db = await openPrefsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY_WALLPAPER);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
}

export async function compressImageFile(file: File, maxSide = 1920, quality = 0.86): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được định dạng ảnh này.'));
      el.src = url;
    });
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) throw new Error('Kích thước ảnh không hợp lệ.');
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);
    const outType = file.type === 'image/png' && file.size < 1_500_000 ? 'image/png' : 'image/webp';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outType, quality));
    return blob ?? file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function loadTheme(): ThemeId | null {
  try {
    return (localStorage.getItem(K_THEME) as ThemeId) || null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: ThemeId) {
  try {
    localStorage.setItem(K_THEME, theme);
  } catch { /* ignore */ }
}

export function loadBlur(): boolean {
  try {
    return localStorage.getItem(K_BLUR) !== 'off';
  } catch {
    return true;
  }
}

export function saveBlur(on: boolean) {
  try {
    localStorage.setItem(K_BLUR, on ? 'on' : 'off');
  } catch { /* ignore */ }
}

export function loadFontSize(): 'sm' | 'md' | 'lg' {
  try {
    const v = localStorage.getItem(K_FONT);
    return v === 'sm' || v === 'lg' ? v : 'md';
  } catch {
    return 'md';
  }
}

export function saveFontSize(sz: 'sm' | 'md' | 'lg') {
  try {
    localStorage.setItem(K_FONT, sz);
  } catch { /* ignore */ }
}

export function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(K_SIDEBAR) === '1';
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(c: boolean) {
  try {
    localStorage.setItem(K_SIDEBAR, c ? '1' : '0');
  } catch { /* ignore */ }
}

export function loadSession(): SessionInfo | null {
  try {
    const raw = localStorage.getItem(K_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionInfo;
    if (!parsed?.token || !parsed?.actor?.id) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(K_SESSION);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(info: SessionInfo | null) {
  try {
    if (!info) localStorage.removeItem(K_SESSION);
    else localStorage.setItem(K_SESSION, JSON.stringify(info));
  } catch { /* ignore */ }
}

export type ProgressMap = Record<string, boolean | number>;

export function loadProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(K_PROGRESS);
    return raw ? (JSON.parse(raw) as ProgressMap) : {};
  } catch {
    return {};
  }
}

export function saveProgress(map: ProgressMap) {
  try {
    localStorage.setItem(K_PROGRESS, JSON.stringify(map));
  } catch { /* ignore */ }
}

export function genId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function normalizeVi(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

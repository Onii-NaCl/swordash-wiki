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

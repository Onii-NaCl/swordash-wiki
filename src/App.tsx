import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  Eye,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import type {
  CardGridData,
  CardGridItem,
  CustomFieldDef,
  SessionInfo,
  ThemeId,
  WikiBlock,
  WikiPage,
  WikiSettings,
  WikiSnapshot,
} from './types/wiki';
import { DEFAULT_PAGES, DEFAULT_SETTINGS } from './config/defaultSeed';
import { THEME_OPTIONS } from './config/themes';
import {
  clearWallpaperBlob,
  genId,
  loadBlur,
  loadFontSize,
  loadProgress,
  loadSession,
  loadSidebarCollapsed,
  loadTheme,
  loadWallpaper,
  loadWallpaperBlob,
  saveBlur,
  saveFontSize,
  saveProgress,
  saveSession,
  saveSidebarCollapsed,
  saveTheme,
  saveWallpaper,
  saveWallpaperBlob,
  type ProgressMap,
} from './lib/storage';
import {
  ApiError,
  deleteBlock,
  deletePage,
  fetchAllWiki,
  importWikiSnapshot,
  isSupabaseConfigured,
  loginWithCode,
  reorderBlocks,
  reorderPages,
  resetWikiRemote,
  subscribeWikiRealtime,
  updateWikiSettings,
  upsertBlock,
  upsertPage,
  verifySession,
} from './lib/wikiClient';
import { PrimarySidebar } from './components/shell/PrimarySidebar';
import { BrandModal } from './components/shell/BrandModal';
import { DetailDrawer } from './components/shell/DetailDrawer';
import { GlobalSearchModal } from './components/shell/GlobalSearchModal';
import { PageMetaModal } from './components/shell/PageMetaModal';
import { PageCanvas } from './components/builder/PageCanvas';
import { BlockPickerModal } from './components/builder/BlockPickerModal';
import { BlockEditorPanel } from './components/builder/BlockEditorPanel';
import { SettingsPage } from './pages/SettingsPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ItemEditorPage } from './pages/ItemEditorPage';
import { BulkEditorPage } from './pages/BulkEditorPage';
import { WikiIcon } from './lib/icons';
import type { BlockMeta } from './config/blockRegistry';

type ParsedRoute =
  | { kind: 'settings' }
  | { kind: 'bulk' }
  | { kind: 'item-detail'; blockId: string; itemId: string }
  | { kind: 'item-editor-new'; blockId: string }
  | { kind: 'item-editor-edit'; blockId: string; itemId: string }
  | { kind: 'page'; pageId: string };

function parseHashRoute(): ParsedRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw || raw === 'home') return { kind: 'page', pageId: 'home' };
  if (raw === 'settings') return { kind: 'settings' };
  if (raw === 'editor/bulk') return { kind: 'bulk' };

  const parts = raw.split('/').map((s) => decodeURIComponent(s));
  if (parts[0] === 'item' && parts.length >= 3) {
    return { kind: 'item-detail', blockId: parts[1], itemId: parts[2] };
  }
  if (parts[0] === 'editor' && parts[1] === 'item' && parts[2] === 'add' && parts[3]) {
    return { kind: 'item-editor-new', blockId: parts[3] };
  }
  if (parts[0] === 'editor' && parts[1] === 'item' && parts.length >= 4) {
    return { kind: 'item-editor-edit', blockId: parts[2], itemId: parts[3] };
  }
  return { kind: 'page', pageId: raw };
}

export default function App() {
  const [pages, setPages] = useState<WikiPage[]>(DEFAULT_PAGES);
  const [blocks, setBlocks] = useState<WikiBlock[]>([]);
  const [settings, setSettings] = useState<WikiSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [route, setRoute] = useState<ParsedRoute>(() => parseHashRoute());
  const [collapsed, setCollapsed] = useState<boolean>(() => loadSidebarCollapsed());
  const [mobileOpen, setMobileOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeId>(() => loadTheme() ?? 'swordash-day');
  const [blurOn, setBlurOn] = useState<boolean>(() => loadBlur());
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>(() => loadFontSize());
  const [wallpaperUrl, setWallpaperUrl] = useState<string>(() => loadWallpaper());
  const [wallpaperBlobUrl, setWallpaperBlobUrl] = useState<string>('');
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());

  const [session, setSession] = useState<SessionInfo | null>(() => loadSession());
  const [editMode, setEditMode] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [pageModal, setPageModal] = useState<{ open: boolean; target: WikiPage | null }>({ open: false, target: null });
  const [pickerTarget, setPickerTarget] = useState<{ parentBlockId: string | null; tabKey: string | null } | null>(null);
  const [editingBlock, setEditingBlock] = useState<WikiBlock | null>(null);

  const [toast, setToast] = useState<{ msg: string; isErr: boolean } | null>(null);

  // Refs for debounced Realtime + skipping self-echoes right after optimistic saves
  const lastLocalMutateRef = useRef<number>(0);
  const rtTimerRef = useRef<number | null>(null);

  const markLocalMutate = useCallback(() => {
    lastLocalMutateRef.current = Date.now();
  }, []);

  const showToast = useCallback((msg: string, isErr = false) => {
    setToast({ msg, isErr });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3200);
  }, []);

  // Visual prefs sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-blur', blurOn ? 'on' : 'off');
    saveBlur(blurOn);
  }, [blurOn]);

  useEffect(() => {
    document.documentElement.setAttribute('data-font-size', fontSize);
    saveFontSize(fontSize);
  }, [fontSize]);

  // Load device-uploaded wallpaper blob from IndexedDB on mount
  const blobUrlRef = useRef<string>('');
  useEffect(() => {
    let active = true;
    loadWallpaperBlob().then((blob) => {
      if (!active || !blob) return;
      const objUrl = URL.createObjectURL(blob);
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = objUrl;
      setWallpaperBlobUrl(objUrl);
    });
    return () => {
      active = false;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = '';
      }
    };
  }, []);

  const wallpaperMode: 'none' | 'device' | 'url' = wallpaperBlobUrl
    ? 'device'
    : wallpaperUrl.trim() && /^https?:\/\//i.test(wallpaperUrl.trim())
      ? 'url'
      : 'none';
  const activeWallpaper = wallpaperMode === 'device' ? wallpaperBlobUrl : wallpaperMode === 'url' ? wallpaperUrl.trim() : '';

  useEffect(() => {
    saveWallpaper(wallpaperUrl.trim());
    if (activeWallpaper) {
      document.documentElement.style.setProperty('--wallpaper-url', `url("${activeWallpaper.replace(/"/g, '%22')}")`);
      document.body.classList.add('has-wallpaper');
    } else {
      document.documentElement.style.setProperty('--wallpaper-url', 'none');
      document.body.classList.remove('has-wallpaper');
    }
  }, [activeWallpaper, wallpaperUrl]);

  const handleUploadWallpaperFile = useCallback(async (blob: Blob) => {
    await saveWallpaperBlob(blob);
    const objUrl = URL.createObjectURL(blob);
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    blobUrlRef.current = objUrl;
    setWallpaperBlobUrl(objUrl);
    setWallpaperUrl('');
    showToast('Đã lưu ảnh nền từ thiết bị.');
  }, [showToast]);

  const handleChangeWallpaperUrl = useCallback((url: string) => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = '';
    }
    setWallpaperBlobUrl('');
    void clearWallpaperBlob();
    setWallpaperUrl(url);
    showToast(url ? 'Đã áp ảnh nền từ URL.' : 'Đã bỏ ảnh nền.');
  }, [showToast]);

  const handleClearWallpaper = useCallback(async () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = '';
    }
    setWallpaperBlobUrl('');
    setWallpaperUrl('');
    await clearWallpaperBlob();
    showToast('Đã bỏ ảnh nền.');
  }, [showToast]);

  useEffect(() => {
    document.title = settings.siteTitle || 'Swordash Wiki';
  }, [settings.siteTitle]);

  useEffect(() => {
    const iconHref = settings.siteIconUrl?.trim() || './favicon.jpg';
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]');
    links.forEach((lnk) => {
      lnk.href = iconHref;
    });
  }, [settings.siteIconUrl]);

  // Hash navigation + Ctrl+K
  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const navigateHash = useCallback((hashPath: string) => {
    const clean = hashPath.replace(/^#?\/?/, '');
    window.location.hash = `#/${clean}`;
    setRoute(parseHashRoute());
    setEditingBlock(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigatePage = useCallback((pageId: string) => {
    navigateHash(pageId);
  }, [navigateHash]);

  // Initial fetch + debounced Realtime sync
  const reloadWiki = useCallback(async () => {
    try {
      const res = await fetchAllWiki();
      setPages(res.pages);
      setBlocks(res.blocks);
      setSettings(res.settings);
      if (!loadTheme() && res.settings.defaultTheme) {
        setTheme(res.settings.defaultTheme);
      }
      setLoadErr(null);
    } catch (e) {
      setLoadErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadWiki();
    const unsub = subscribeWikiRealtime(() => {
      // Skip immediate echo from our own optimistic mutation
      if (Date.now() - lastLocalMutateRef.current < 1200) return;
      if (rtTimerRef.current) window.clearTimeout(rtTimerRef.current);
      rtTimerRef.current = window.setTimeout(() => {
        rtTimerRef.current = null;
        void reloadWiki();
      }, 400);
    });
    return () => {
      if (rtTimerRef.current) window.clearTimeout(rtTimerRef.current);
      unsub();
    };
  }, [reloadWiki]);

  // Verify existing session token on mount
  useEffect(() => {
    if (!session || !isSupabaseConfigured) return;
    verifySession(session.token)
      .then((res) => {
        if (res?.actor) {
          const next = { ...session, actor: res.actor };
          setSession(next);
          saveSession(next);
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          setSession(null);
          saveSession(null);
          setEditMode(false);
          showToast('Mã truy cập của bạn đã hết hạn hoặc bị thu hồi.', true);
        }
      });
  }, []);

  const handleAuthExpired = useCallback(() => {
    setSession(null);
    saveSession(null);
    setEditMode(false);
    setEditingBlock(null);
    showToast('Phiên chỉnh sửa đã hết hạn hoặc mã bị thu hồi.', true);
  }, [showToast]);

  const guardErr = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) handleAuthExpired();
    else showToast((err as Error).message, true);
  };

  const handleToggleProgress = useCallback((key: string) => {
    setProgress((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveProgress(next);
      return next;
    });
  }, []);

  // Auth actions
  const handleLogin = async (code: string) => {
    try {
      const info = await loginWithCode(code);
      setSession(info);
      saveSession(info);
      setEditMode(true);
      showToast(`Chào ${info.actor.label}! Đã mở quyền ${info.actor.role === 'admin' ? 'Quản trị viên' : 'Editor'}.`);
    } catch (e) {
      showToast((e as Error).message, true);
    }
  };

  const handleLogout = () => {
    setSession(null);
    saveSession(null);
    setEditMode(false);
    setEditingBlock(null);
    if (route.kind === 'bulk' || route.kind === 'item-editor-new' || route.kind === 'item-editor-edit') {
      navigatePage('home');
    }
    showToast('Đã đăng xuất về chế độ Chỉ đọc.');
  };

  // Page CRUD (optimistic)
  const handleSavePage = async (page: Partial<WikiPage> & { id: string; title: string }) => {
    if (!session) return;
    markLocalMutate();
    const fullPage: WikiPage = {
      id: page.id,
      slug: page.slug ?? page.id,
      title: page.title,
      subtitle: page.subtitle ?? '',
      icon: page.icon ?? 'layout-grid',
      navGroup: page.navGroup ?? 'Chung',
      sortOrder: page.sortOrder ?? pages.length,
      showCategoryRail: Boolean(page.showCategoryRail),
      updatedAt: new Date().toISOString(),
      updatedBy: session.actor.label,
    };
    const prevPages = pages;
    setPages((prev) => {
      const exists = prev.some((p) => p.id === fullPage.id);
      const next = exists ? prev.map((p) => (p.id === fullPage.id ? fullPage : p)) : [...prev, fullPage];
      return next.sort((a, b) => a.sortOrder - b.sortOrder);
    });
    setPageModal({ open: false, target: null });
    try {
      await upsertPage(session.token, fullPage);
      navigatePage(fullPage.id);
      showToast(`Đã lưu mục "${fullPage.title}".`);
    } catch (e) {
      setPages(prevPages);
      guardErr(e);
    }
  };

  const handleDeletePage = async (page: WikiPage) => {
    if (!session) return;
    if (!window.confirm(`Xóa mục "${page.title}" và toàn bộ khối bên trong?`)) return;
    markLocalMutate();
    const prevPages = pages;
    const prevBlocks = blocks;
    setPages((prev) => prev.filter((p) => p.id !== page.id));
    setBlocks((prev) => prev.filter((b) => b.pageId !== page.id));
    try {
      await deletePage(session.token, page.id);
      if (route.kind === 'page' && route.pageId === page.id) {
        navigatePage(prevPages.find((p) => p.id !== page.id)?.id ?? 'settings');
      }
      showToast(`Đã xóa mục "${page.title}".`);
    } catch (e) {
      setPages(prevPages);
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  const handleReorderPages = async (ordered: WikiPage[]) => {
    markLocalMutate();
    const prevPages = pages;
    const prevMap = new Map(prevPages.map((p) => [p.id, p]));
    setPages(ordered);
    if (!session) return;
    try {
      const groupChanged = ordered.filter((p) => (prevMap.get(p.id)?.navGroup || 'Chung') !== (p.navGroup || 'Chung'));
      for (const p of groupChanged) {
        await upsertPage(session.token, p);
      }
      await reorderPages(session.token, ordered.map((p, i) => ({ id: p.id, sortOrder: i })));
    } catch (e) {
      setPages(prevPages);
      guardErr(e);
    }
  };

  // Block CRUD (optimistic)
  const handlePickBlock = async (meta: BlockMeta) => {
    if (!session || !pickerTarget || route.kind !== 'page') return;
    const activePg = pages.find((p) => p.id === route.pageId || p.slug === route.pageId) ?? pages[0];
    if (!activePg) return;
    const siblings = blocks.filter(
      (b) => b.pageId === activePg.id && b.parentBlockId === pickerTarget.parentBlockId && b.tabKey === pickerTarget.tabKey,
    );
    const newBlock: WikiBlock = {
      id: genId('blk'),
      pageId: activePg.id,
      parentBlockId: pickerTarget.parentBlockId,
      tabKey: pickerTarget.tabKey,
      type: meta.type,
      title: meta.defaultTitle,
      sortOrder: siblings.length,
      colSpan: meta.defaultColSpan,
      data: meta.createData(),
      updatedAt: new Date().toISOString(),
      updatedBy: session.actor.label,
    };
    setPickerTarget(null);
    markLocalMutate();
    const prevBlocks = blocks;
    setBlocks((prev) => [...prev, newBlock]);
    setEditingBlock(newBlock);
    try {
      await upsertBlock(session.token, newBlock);
      showToast(`Đã thêm khối ${meta.label}.`);
    } catch (e) {
      setBlocks(prevBlocks);
      setEditingBlock(null);
      guardErr(e);
    }
  };

  const handleSaveBlock = async (next: WikiBlock) => {
    if (!session) return;
    markLocalMutate();
    const stamped: WikiBlock = { ...next, updatedAt: new Date().toISOString(), updatedBy: session.actor.label };
    const prevBlocks = blocks;
    setBlocks((prev) => prev.map((b) => (b.id === stamped.id ? stamped : b)));
    setEditingBlock(null);
    try {
      await upsertBlock(session.token, stamped);
      showToast('Đã lưu khối.');
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  const handleDuplicateBlock = async (b: WikiBlock) => {
    if (!session) return;
    markLocalMutate();
    const copy: WikiBlock = {
      ...b,
      id: genId('blk'),
      title: b.title ? `${b.title} (bản sao)` : '',
      sortOrder: b.sortOrder + 1,
      data: structuredClone(b.data),
      updatedAt: new Date().toISOString(),
      updatedBy: session.actor.label,
    };
    const prevBlocks = blocks;
    setBlocks((prev) => [...prev, copy]);
    try {
      await upsertBlock(session.token, copy);
      showToast('Đã nhân bản khối.');
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  const handleDeleteBlock = async (b: WikiBlock) => {
    if (!session) return;
    if (!window.confirm(`Xóa khối "${b.title || b.type}"?`)) return;
    markLocalMutate();
    const prevBlocks = blocks;
    setBlocks((prev) => prev.filter((x) => x.id !== b.id && x.parentBlockId !== b.id));
    if (editingBlock?.id === b.id) setEditingBlock(null);
    try {
      await deleteBlock(session.token, b.id);
      showToast('Đã xóa khối.');
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  const handleReorderBlocks = async (ordered: WikiBlock[]) => {
    markLocalMutate();
    const prevBlocks = blocks;
    const orderMap = new Map(ordered.map((b, i) => [b.id, i]));
    setBlocks((prev) => prev.map((b) => (orderMap.has(b.id) ? { ...b, sortOrder: orderMap.get(b.id)! } : b)));
    if (!session) return;
    try {
      await reorderBlocks(session.token, ordered.map((b, i) => ({ id: b.id, sortOrder: i })));
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  const handleMoveCard = async (
    srcBlockId: string,
    itemId: string,
    dstBlockId: string,
    targetItemId: string | null,
  ) => {
    if (!session) return;
    const srcBlock = blocks.find((b) => b.id === srcBlockId);
    const dstBlock = blocks.find((b) => b.id === dstBlockId);
    if (!srcBlock || !dstBlock || srcBlock.type !== 'card-grid' || dstBlock.type !== 'card-grid') return;

    const srcData = srcBlock.data as unknown as CardGridData;
    const srcItems = srcData.items ?? [];
    const oldIdx = srcItems.findIndex((it) => it.id === itemId);
    if (oldIdx < 0) return;

    // Reorder within the same block
    if (srcBlockId === dstBlockId) {
      const newIdx = targetItemId ? srcItems.findIndex((it) => it.id === targetItemId) : srcItems.length - 1;
      if (newIdx < 0 || newIdx === oldIdx) return;
      const nextItems = [...srcItems];
      const [moved] = nextItems.splice(oldIdx, 1);
      nextItems.splice(newIdx, 0, moved);
      await saveBlockDataOptimistic(srcBlock, { ...srcData, items: nextItems });
      return;
    }

    // Move across different card-grid blocks on the page
    const movedItem = srcItems[oldIdx];
    const nextSrcItems = srcItems.filter((it) => it.id !== itemId);
    const dstData = dstBlock.data as unknown as CardGridData;
    const dstItems = (dstData.items ?? []).filter((it) => it.id !== itemId);
    const insertIdx = targetItemId ? dstItems.findIndex((it) => it.id === targetItemId) : -1;
    const nextDstItems =
      insertIdx >= 0
        ? [...dstItems.slice(0, insertIdx), movedItem, ...dstItems.slice(insertIdx)]
        : [...dstItems, movedItem];

    markLocalMutate();
    const now = new Date().toISOString();
    const updatedSrc: WikiBlock = {
      ...srcBlock,
      data: { ...srcData, items: nextSrcItems } as unknown as Record<string, unknown>,
      updatedAt: now,
      updatedBy: session.actor.label,
    };
    const updatedDst: WikiBlock = {
      ...dstBlock,
      data: { ...dstData, items: nextDstItems } as unknown as Record<string, unknown>,
      updatedAt: now,
      updatedBy: session.actor.label,
    };
    const prevBlocks = blocks;
    setBlocks((prev) =>
      prev.map((b) => (b.id === updatedSrc.id ? updatedSrc : b.id === updatedDst.id ? updatedDst : b)),
    );
    try {
      await upsertBlock(session.token, updatedDst);
      await upsertBlock(session.token, updatedSrc);
      showToast(`Đã chuyển "${movedItem.title}" sang "${dstBlock.title || 'Lưới thẻ'}".`);
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
    }
  };

  // Single-item / Schema / Bulk helpers (optimistic + 1 single block.upsert)
  const saveBlockDataOptimistic = async (block: WikiBlock, nextData: CardGridData, successMsg?: string) => {
    if (!session) return;
    markLocalMutate();
    const updated: WikiBlock = {
      ...block,
      data: nextData as unknown as Record<string, unknown>,
      updatedAt: new Date().toISOString(),
      updatedBy: session.actor.label,
    };
    const prevBlocks = blocks;
    setBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    try {
      await upsertBlock(session.token, updated);
      if (successMsg) showToast(successMsg);
    } catch (e) {
      setBlocks(prevBlocks);
      guardErr(e);
      throw e;
    }
  };

  const handleSaveSingleItem = async (block: WikiBlock, item: CardGridItem, addAnother: boolean) => {
    const curData = block.data as unknown as CardGridData;
    const curItems = curData.items ?? [];
    const exists = curItems.some((x) => x.id === item.id);
    const nextItems = exists ? curItems.map((x) => (x.id === item.id ? item : x)) : [...curItems, item];
    await saveBlockDataOptimistic(block, { ...curData, items: nextItems }, `Đã lưu "${item.title}".`);
    if (!addAnother) {
      navigateHash(`item/${encodeURIComponent(block.id)}/${encodeURIComponent(item.id)}`);
    }
  };

  const handleDeleteSingleItem = async (block: WikiBlock, item: CardGridItem) => {
    if (!window.confirm(`Xóa vật phẩm "${item.title}"?`)) return;
    const curData = block.data as unknown as CardGridData;
    const nextItems = (curData.items ?? []).filter((x) => x.id !== item.id);
    await saveBlockDataOptimistic(block, { ...curData, items: nextItems }, `Đã xóa "${item.title}".`);
    navigatePage(block.pageId);
  };

  const handleSaveSchema = async (block: WikiBlock, fieldSchema: CustomFieldDef[]) => {
    const curData = block.data as unknown as CardGridData;
    await saveBlockDataOptimistic(block, { ...curData, fieldSchema }, 'Đã lưu cấu trúc trường tùy chỉnh.');
  };

  const handleSaveBulkItems = async (block: WikiBlock, nextItems: CardGridItem[]) => {
    const curData = block.data as unknown as CardGridData;
    await saveBlockDataOptimistic(block, { ...curData, items: nextItems });
  };

  // Export / Import / Reset
  const handleExportJson = () => {
    const snapshot: WikiSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      pages,
      blocks,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swordash-wiki-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file backup JSON.');
  };

  const handleImportJson = async (snapshot: WikiSnapshot) => {
    if (!session) return;
    try {
      markLocalMutate();
      await importWikiSnapshot(session.token, snapshot);
      await reloadWiki();
      showToast('Đã nhập dữ liệu từ file JSON.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleResetWiki = async () => {
    if (!session) return;
    handleExportJson();
    try {
      markLocalMutate();
      await resetWikiRemote(session.token, 'RESET');
      await reloadWiki();
      navigatePage('home');
      showToast('Đã đặt lại Wiki về 8 mục khung trống.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleUpdateSiteSettings = async (next: Partial<WikiSettings>) => {
    if (!session) return;
    try {
      markLocalMutate();
      const merged = { ...settings, ...next };
      setSettings(merged);
      await updateWikiSettings(session.token, merged);
      showToast('Đã cập nhật thông tin Wiki.');
    } catch (e) {
      guardErr(e);
    }
  };

  // Resolve active entities for current route
  const isSettings = route.kind === 'settings';
  const isBulk = route.kind === 'bulk';
  const activePage = useMemo(() => {
    if (route.kind !== 'page') return null;
    return pages.find((p) => p.id === route.pageId || p.slug === route.pageId) ?? pages[0] ?? null;
  }, [route, pages]);

  const targetBlock = useMemo(() => {
    if (route.kind === 'item-detail' || route.kind === 'item-editor-new' || route.kind === 'item-editor-edit') {
      return blocks.find((b) => b.id === route.blockId) ?? null;
    }
    return null;
  }, [route, blocks]);

  const targetItem = useMemo(() => {
    if (!targetBlock) return null;
    if (route.kind !== 'item-detail' && route.kind !== 'item-editor-edit') return null;
    const items = ((targetBlock.data as unknown as CardGridData).items ?? []);
    return items.find((i) => i.id === route.itemId) ?? null;
  }, [targetBlock, route]);

  const targetParentPage = useMemo(() => {
    if (!targetBlock) return null;
    return pages.find((p) => p.id === targetBlock.pageId) ?? null;
  }, [targetBlock, pages]);

  const canEdit = Boolean(session);
  const detailOpen = Boolean(editingBlock);
  const cycleTheme = () => {
    const idx = THEME_OPTIONS.findIndex((t) => t.id === theme);
    setTheme(THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id);
  };

  const breadcrumbIcon =
    isSettings ? 'settings'
      : isBulk ? 'table'
        : route.kind === 'page' ? activePage?.icon
          : targetParentPage?.icon ?? 'sword';

  const breadcrumbText =
    isSettings ? 'Cài đặt'
      : isBulk ? 'Sửa hàng loạt'
        : route.kind === 'item-detail' ? targetItem?.title ?? 'Chi tiết vật phẩm'
          : route.kind === 'item-editor-new' ? 'Thêm vật phẩm mới'
            : route.kind === 'item-editor-edit' ? `Sửa: ${targetItem?.title ?? 'Vật phẩm'}`
              : activePage?.title ?? settings.siteTitle;

  return (
    <div className="sw-shell">
      <PrimarySidebar
        siteTitle={settings.siteTitle}
        siteSubtitle={settings.siteSubtitle}
        siteIconUrl={settings.siteIconUrl}
        pages={pages}
        activePageId={route.kind === 'page' ? (activePage?.id ?? '') : (targetParentPage?.id ?? '')}
        isSettingsActive={isSettings}
        isBulkActive={isBulk}
        canEdit={canEdit}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        editMode={canEdit && editMode && route.kind === 'page'}
        onToggleCollapse={() => {
          const next = !collapsed;
          setCollapsed(next);
          saveSidebarCollapsed(next);
        }}
        onCloseMobile={() => setMobileOpen(false)}
        onEditBrand={() => setBrandModalOpen(true)}
        onSelectPage={navigatePage}
        onOpenBulkEditor={() => navigateHash('editor/bulk')}
        onOpenSettings={() => navigateHash('settings')}
        onAddPage={() => setPageModal({ open: true, target: null })}
        onEditPage={(p) => setPageModal({ open: true, target: p })}
        onDeletePage={(p) => void handleDeletePage(p)}
        onReorderPages={(ord) => void handleReorderPages(ord)}
      />

      <div className={`sw-main-wrap ${collapsed ? 'is-collapsed' : ''} ${detailOpen ? 'has-detail' : ''}`}>
        <header className="sw-topbar">
          <div className="sw-topbar-left">
            <button
              type="button"
              className="sw-btn sw-btn-icon sw-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu"
            >
              <Menu size={17} />
            </button>
            <div className="sw-breadcrumb">
              <WikiIcon name={breadcrumbIcon} size={16} />
              <span>{breadcrumbText}</span>
            </div>
          </div>

          <div className="sw-topbar-right">
            <button type="button" className="sw-btn sw-btn-sm" onClick={() => setSearchOpen(true)} title="Tìm kiếm">
              <Search size={14} /> <span className="sw-search-label">Tìm kiếm</span>
            </button>

            {canEdit && route.kind === 'page' && (
              <button
                type="button"
                className={`sw-btn sw-btn-sm ${editMode ? 'sw-btn-primary' : ''}`}
                onClick={() => {
                  const next = !editMode;
                  setEditMode(next);
                  if (!next) setEditingBlock(null);
                }}
              >
                {editMode ? <Eye size={14} /> : <Edit3 size={14} />}
                <span>{editMode ? 'Đang sửa' : 'Chỉnh sửa'}</span>
              </button>
            )}

            <button type="button" className="sw-btn sw-btn-icon" onClick={cycleTheme} title="Đổi theme nhanh">
              {theme === 'swordash-day' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button type="button" className="sw-btn sw-btn-icon" onClick={() => navigateHash('settings')} title="Cài đặt">
              <Settings size={16} />
            </button>
          </div>
        </header>

        <main className="sw-content-scroll">
          {!isSupabaseConfigured && (
            <div className="sw-banner sw-banner-warn">
              Chưa cấu hình biến môi trường Supabase (<code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>).
            </div>
          )}
          {loadErr && (
            <div className="sw-banner sw-banner-warn">Không tải được dữ liệu từ Supabase: {loadErr}</div>
          )}

          {loading ? (
            <div className="sw-glass-panel" style={{ alignItems: 'center', justifyContent: 'center' }}>
              <div className="sw-muted">Đang tải dữ liệu wiki...</div>
            </div>
          ) : isSettings ? (
            <>
              <div className="sw-page-hero">
                <div>
                  <h1 className="sw-page-title">Cài đặt</h1>
                  <p className="sw-page-subtitle">Theme, ảnh nền kính mờ, mã truy cập Quản trị viên / Editor, nhật ký & sao lưu</p>
                </div>
              </div>
              <SettingsPage
                theme={theme}
                blurOn={blurOn}
                fontSize={fontSize}
                wallpaperPreview={activeWallpaper}
                wallpaperMode={wallpaperMode}
                wallpaperUrl={wallpaperUrl}
                settings={settings}
                session={session}
                onChangeTheme={setTheme}
                onChangeBlur={setBlurOn}
                onChangeFontSize={setFontSize}
                onUploadWallpaperFile={handleUploadWallpaperFile}
                onChangeWallpaperUrl={handleChangeWallpaperUrl}
                onClearWallpaper={handleClearWallpaper}
                onUpdateSiteSettings={handleUpdateSiteSettings}
                onLogin={handleLogin}
                onLogout={handleLogout}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                onResetWiki={handleResetWiki}
                onAuthExpired={handleAuthExpired}
                onToast={showToast}
              />
            </>
          ) : isBulk ? (
            canEdit ? (
              <BulkEditorPage
                pages={pages}
                blocks={blocks}
                onSaveBlockItems={handleSaveBulkItems}
                onOpenItemEditor={(bId, iId) =>
                  navigateHash(iId ? `editor/item/${encodeURIComponent(bId)}/${encodeURIComponent(iId)}` : `editor/item/add/${encodeURIComponent(bId)}`)
                }
                onToast={showToast}
              />
            ) : (
              <div className="sw-glass-card sw-empty">
                Vui lòng nhập mã Editor hoặc Quản trị viên trong <strong>Cài đặt</strong> để mở trình Sửa hàng loạt.
              </div>
            )
          ) : route.kind === 'item-detail' ? (
            targetBlock && targetItem ? (
              <ItemDetailPage
                page={targetParentPage}
                block={targetBlock}
                item={targetItem}
                progress={progress}
                canEdit={canEdit}
                onBack={() => navigatePage(targetBlock.pageId)}
                onToggleProgress={handleToggleProgress}
                onEdit={() => navigateHash(`editor/item/${encodeURIComponent(targetBlock.id)}/${encodeURIComponent(targetItem.id)}`)}
                onDelete={() => void handleDeleteSingleItem(targetBlock, targetItem)}
                onToast={showToast}
              />
            ) : (
              <div className="sw-glass-card sw-empty">
                Không tìm thấy vật phẩm này.{' '}
                <button type="button" className="sw-btn sw-btn-sm" onClick={() => navigatePage('home')}>Về Trang chủ</button>
              </div>
            )
          ) : route.kind === 'item-editor-new' || route.kind === 'item-editor-edit' ? (
            canEdit && targetBlock ? (
              <ItemEditorPage
                key={`${route.kind}:${targetBlock.id}:${targetItem?.id ?? 'new'}`}
                page={targetParentPage}
                block={targetBlock}
                existingItem={route.kind === 'item-editor-edit' ? targetItem : null}
                sessionToken={session?.token ?? null}
                onBack={() =>
                  route.kind === 'item-editor-edit' && targetItem
                    ? navigateHash(`item/${encodeURIComponent(targetBlock.id)}/${encodeURIComponent(targetItem.id)}`)
                    : navigatePage(targetBlock.pageId)
                }
                onSaveItem={(item, addAnother) => handleSaveSingleItem(targetBlock, item, addAnother)}
                onSaveSchema={(schema) => handleSaveSchema(targetBlock, schema)}
                onToast={showToast}
              />
            ) : (
              <div className="sw-glass-card sw-empty">
                {canEdit ? 'Không tìm thấy khối lưới thẻ.' : 'Vui lòng nhập mã Editor hoặc Admin trong Cài đặt để thêm/sửa vật phẩm.'}
              </div>
            )
          ) : activePage ? (
            <>
              <div className="sw-page-hero">
                <div>
                  <h1 className="sw-page-title">{activePage.title}</h1>
                  {activePage.subtitle && <p className="sw-page-subtitle">{activePage.subtitle}</p>}
                </div>
                {canEdit && editMode && (
                  <button type="button" className="sw-btn sw-btn-sm" onClick={() => setPageModal({ open: true, target: activePage })}>
                    <Edit3 size={13} /> Sửa tiêu đề / icon mục
                  </button>
                )}
              </div>

              <PageCanvas
                page={activePage}
                allBlocks={blocks}
                editMode={canEdit && editMode}
                progress={progress}
                selectedCardId={null}
                onToggleProgress={handleToggleProgress}
                onSelectCard={(block, item) =>
                  navigateHash(`item/${encodeURIComponent(block.id)}/${encodeURIComponent(item.id)}`)
                }
                onAddItem={(blockId) => navigateHash(`editor/item/add/${encodeURIComponent(blockId)}`)}
                onNavigatePage={navigatePage}
                onAddBlock={(parentBlockId, tabKey) => setPickerTarget({ parentBlockId, tabKey })}
                onEditBlock={(b) => setEditingBlock(b)}
                onDuplicateBlock={(b) => void handleDuplicateBlock(b)}
                onDeleteBlock={(b) => void handleDeleteBlock(b)}
                onReorderBlocks={(ord) => void handleReorderBlocks(ord)}
                onMoveCard={(srcId, itId, dstId, tgtId) => void handleMoveCard(srcId, itId, dstId, tgtId)}
              />
            </>
          ) : (
            <div className="sw-glass-card sw-empty">Chưa có mục nào. Vào Cài đặt → Nhập mã để tạo mục đầu tiên.</div>
          )}
        </main>
      </div>

      {/* Right Panel reserved for lightweight Block Settings in Edit Mode */}
      <DetailDrawer
        open={detailOpen}
        title={editingBlock ? `Cài đặt khối: ${editingBlock.title || editingBlock.type}` : ''}
        subtitle={editingBlock ? `Loại: ${editingBlock.type}` : undefined}
        onClose={() => setEditingBlock(null)}
      >
        {editingBlock && (
          <BlockEditorPanel
            key={editingBlock.id}
            block={editingBlock}
            pages={pages}
            sessionToken={session?.token ?? null}
            onSave={handleSaveBlock}
            onCancel={() => setEditingBlock(null)}
            onOpenItemEditor={(bId, iId) => {
              setEditingBlock(null);
              navigateHash(
                iId ? `editor/item/${encodeURIComponent(bId)}/${encodeURIComponent(iId)}` : `editor/item/add/${encodeURIComponent(bId)}`,
              );
            }}
            onOpenBulkEditor={() => {
              setEditingBlock(null);
              navigateHash('editor/bulk');
            }}
            onToast={showToast}
          />
        )}
      </DetailDrawer>

      <GlobalSearchModal open={searchOpen} pages={pages} blocks={blocks} onClose={() => setSearchOpen(false)} onJump={navigatePage} />

      {pageModal.open && (
        <PageMetaModal
          initial={pageModal.target}
          nextOrder={pages.length}
          onCancel={() => setPageModal({ open: false, target: null })}
          onSave={handleSavePage}
        />
      )}

      {brandModalOpen && (
        <BrandModal
          settings={settings}
          sessionToken={session?.token ?? null}
          onSave={handleUpdateSiteSettings}
          onClose={() => setBrandModalOpen(false)}
          onToast={showToast}
        />
      )}

      {pickerTarget && (
        <BlockPickerModal onClose={() => setPickerTarget(null)} onPick={(meta) => void handlePickBlock(meta)} />
      )}

      {toast && <div className={`sw-toast ${toast.isErr ? 'is-error' : ''}`}>{toast.msg}</div>}
    </div>
  );
}

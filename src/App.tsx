import { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Check,
  Edit3,
  ExternalLink,
  Eye,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import type {
  CardGridItem,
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
  genId,
  loadBlur,
  loadFontSize,
  loadProgress,
  loadSession,
  loadSidebarCollapsed,
  loadTheme,
  saveBlur,
  saveFontSize,
  saveProgress,
  saveSession,
  saveSidebarCollapsed,
  saveTheme,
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
import { DetailDrawer } from './components/shell/DetailDrawer';
import { GlobalSearchModal } from './components/shell/GlobalSearchModal';
import { PageMetaModal } from './components/shell/PageMetaModal';
import { PageCanvas } from './components/builder/PageCanvas';
import { BlockPickerModal } from './components/builder/BlockPickerModal';
import { BlockEditorPanel } from './components/builder/BlockEditorPanel';
import { SettingsPage } from './pages/SettingsPage';
import { WikiIcon } from './lib/icons';
import type { BlockMeta } from './config/blockRegistry';

function readHashRoute(): string {
  const h = window.location.hash.replace(/^#\/?/, '').trim();
  return h || 'home';
}

export default function App() {
  const [pages, setPages] = useState<WikiPage[]>(DEFAULT_PAGES);
  const [blocks, setBlocks] = useState<WikiBlock[]>([]);
  const [settings, setSettings] = useState<WikiSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [route, setRoute] = useState<string>(() => readHashRoute());
  const [collapsed, setCollapsed] = useState<boolean>(() => loadSidebarCollapsed());
  const [mobileOpen, setMobileOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeId>(() => loadTheme() ?? 'swordash-day');
  const [blurOn, setBlurOn] = useState<boolean>(() => loadBlur());
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>(() => loadFontSize());
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());

  const [session, setSession] = useState<SessionInfo | null>(() => loadSession());
  const [editMode, setEditMode] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [pageModal, setPageModal] = useState<{ open: boolean; target: WikiPage | null }>({ open: false, target: null });
  const [pickerTarget, setPickerTarget] = useState<{ parentBlockId: string | null; tabKey: string | null } | null>(null);
  const [editingBlock, setEditingBlock] = useState<WikiBlock | null>(null);
  const [selectedCard, setSelectedCard] = useState<{ block: WikiBlock; item: CardGridItem } | null>(null);

  const [toast, setToast] = useState<{ msg: string; isErr: boolean } | null>(null);

  const showToast = useCallback((msg: string, isErr = false) => {
    setToast({ msg, isErr });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3200);
  }, []);

  // Sync visual preferences to <html>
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

  useEffect(() => {
    document.title = settings.siteTitle || 'Swordash Wiki';
  }, [settings.siteTitle]);

  // Hash navigation + Ctrl+K
  useEffect(() => {
    const onHash = () => setRoute(readHashRoute());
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

  const navigate = useCallback((target: string) => {
    window.location.hash = `#/${target}`;
    setRoute(target);
    setSelectedCard(null);
    setEditingBlock(null);
  }, []);

  // Fetch + Realtime subscribe
  const reloadWiki = useCallback(async () => {
    try {
      const res = await fetchAllWiki();
      if (res.pages.length > 0) setPages(res.pages);
      else setPages([]);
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
      void reloadWiki();
    });
    return unsub;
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

  const isSettings = route === 'settings';
  const activePage = useMemo(() => {
    if (isSettings) return null;
    return pages.find((p) => p.id === route || p.slug === route) ?? pages[0] ?? null;
  }, [isSettings, pages, route]);

  const handleToggleProgress = (key: string) => {
    setProgress((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveProgress(next);
      return next;
    });
  };

  const guardErr = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) handleAuthExpired();
    else showToast((err as Error).message, true);
  };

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
    showToast('Đã đăng xuất về chế độ Chỉ đọc.');
  };

  // Page CRUD
  const handleSavePage = async (page: Partial<WikiPage> & { id: string; title: string }) => {
    if (!session) return;
    try {
      await upsertPage(session.token, page);
      setPageModal({ open: false, target: null });
      await reloadWiki();
      navigate(page.id);
      showToast(`Đã lưu mục "${page.title}".`);
    } catch (e) {
      guardErr(e);
    }
  };

  const handleDeletePage = async (page: WikiPage) => {
    if (!session) return;
    if (!window.confirm(`Xóa mục "${page.title}" và toàn bộ khối bên trong?`)) return;
    try {
      await deletePage(session.token, page.id);
      await reloadWiki();
      if (activePage?.id === page.id) navigate(pages.find((p) => p.id !== page.id)?.id ?? 'settings');
      showToast(`Đã xóa mục "${page.title}".`);
    } catch (e) {
      guardErr(e);
    }
  };

  const handleReorderPages = async (ordered: WikiPage[]) => {
    setPages(ordered);
    if (!session) return;
    try {
      await reorderPages(session.token, ordered.map((p, i) => ({ id: p.id, sortOrder: i })));
    } catch (e) {
      guardErr(e);
      void reloadWiki();
    }
  };

  // Block CRUD
  const handlePickBlock = async (meta: BlockMeta) => {
    if (!session || !activePage || !pickerTarget) return;
    const siblings = blocks.filter(
      (b) => b.pageId === activePage.id && b.parentBlockId === pickerTarget.parentBlockId && b.tabKey === pickerTarget.tabKey,
    );
    const newBlock: WikiBlock = {
      id: genId('blk'),
      pageId: activePage.id,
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
    try {
      await upsertBlock(session.token, newBlock);
      await reloadWiki();
      setSelectedCard(null);
      setEditingBlock(newBlock);
      showToast(`Đã thêm khối ${meta.label}.`);
    } catch (e) {
      guardErr(e);
    }
  };

  const handleSaveBlock = async (next: WikiBlock) => {
    if (!session) return;
    try {
      await upsertBlock(session.token, next);
      await reloadWiki();
      setEditingBlock(null);
      showToast('Đã lưu khối.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleDuplicateBlock = async (b: WikiBlock) => {
    if (!session) return;
    const copy: WikiBlock = {
      ...b,
      id: genId('blk'),
      title: b.title ? `${b.title} (bản sao)` : '',
      sortOrder: b.sortOrder + 1,
      data: structuredClone(b.data),
    };
    try {
      await upsertBlock(session.token, copy);
      await reloadWiki();
      showToast('Đã nhân bản khối.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleDeleteBlock = async (b: WikiBlock) => {
    if (!session) return;
    if (!window.confirm(`Xóa khối "${b.title || b.type}"?`)) return;
    try {
      await deleteBlock(session.token, b.id);
      if (editingBlock?.id === b.id) setEditingBlock(null);
      await reloadWiki();
      showToast('Đã xóa khối.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleReorderBlocks = async (ordered: WikiBlock[]) => {
    const orderMap = new Map(ordered.map((b, i) => [b.id, i]));
    setBlocks((prev) => prev.map((b) => orderMap.has(b.id) ? { ...b, sortOrder: orderMap.get(b.id)! } : b));
    if (!session) return;
    try {
      await reorderBlocks(session.token, ordered.map((b, i) => ({ id: b.id, sortOrder: i })));
    } catch (e) {
      guardErr(e);
      void reloadWiki();
    }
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
      await resetWikiRemote(session.token, 'RESET');
      await reloadWiki();
      navigate('home');
      showToast('Đã đặt lại Wiki về 8 mục khung trống.');
    } catch (e) {
      guardErr(e);
    }
  };

  const handleUpdateSiteSettings = async (next: Partial<WikiSettings>) => {
    if (!session) return;
    try {
      await updateWikiSettings(session.token, { ...settings, ...next });
      await reloadWiki();
      showToast('Đã cập nhật thông tin Wiki.');
    } catch (e) {
      guardErr(e);
    }
  };

  const detailOpen = Boolean(editingBlock || selectedCard);
  const canEdit = Boolean(session);
  const cycleTheme = () => {
    const idx = THEME_OPTIONS.findIndex((t) => t.id === theme);
    setTheme(THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id);
  };

  return (
    <div className="sw-shell">
      <PrimarySidebar
        siteTitle={settings.siteTitle}
        siteSubtitle={settings.siteSubtitle}
        pages={pages}
        activePageId={activePage?.id ?? ''}
        isSettingsActive={isSettings}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        editMode={canEdit && editMode}
        onToggleCollapse={() => {
          const next = !collapsed;
          setCollapsed(next);
          saveSidebarCollapsed(next);
        }}
        onCloseMobile={() => setMobileOpen(false)}
        onSelectPage={navigate}
        onOpenSettings={() => navigate('settings')}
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
              <WikiIcon name={isSettings ? 'settings' : activePage?.icon} size={16} />
              <span>{isSettings ? 'Cài đặt' : activePage?.title ?? settings.siteTitle}</span>
            </div>
          </div>

          <div className="sw-topbar-right">
            <button type="button" className="sw-btn sw-btn-sm" onClick={() => setSearchOpen(true)} title="Tìm kiếm (Ctrl+K)">
              <Search size={14} /> <span className="sw-search-label">Tìm (Ctrl+K)</span>
            </button>

            {canEdit && (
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

            <button type="button" className="sw-btn sw-btn-icon" onClick={() => navigate('settings')} title="Cài đặt">
              <Settings size={16} />
            </button>
          </div>
        </header>

        <main className="sw-content-scroll">
          {!isSupabaseConfigured && (
            <div className="sw-banner sw-banner-warn">
              Chưa cấu hình biến môi trường Supabase (<code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>). Dữ liệu đang ở chế độ xem khung trống.
            </div>
          )}
          {loadErr && (
            <div className="sw-banner sw-banner-warn">Không tải được dữ liệu từ Supabase: {loadErr}</div>
          )}

          {isSettings ? (
            <>
              <div className="sw-page-hero">
                <div>
                  <h1 className="sw-page-title">Cài đặt</h1>
                  <p className="sw-page-subtitle">Theme, mã truy cập Quản trị viên / Editor, nhật ký chỉnh sửa & sao lưu</p>
                </div>
              </div>
              <SettingsPage
                theme={theme}
                blurOn={blurOn}
                fontSize={fontSize}
                settings={settings}
                session={session}
                onChangeTheme={setTheme}
                onChangeBlur={setBlurOn}
                onChangeFontSize={setFontSize}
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
          ) : loading ? (
            <div className="sw-glass-panel" style={{ alignItems: 'center', justifyContent: 'center' }}>
              <div className="sw-muted">Đang tải dữ liệu wiki...</div>
            </div>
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
                selectedCardId={selectedCard?.item.id ?? null}
                onToggleProgress={handleToggleProgress}
                onSelectCard={(block, item) => {
                  setEditingBlock(null);
                  setSelectedCard({ block, item });
                }}
                onNavigatePage={navigate}
                onAddBlock={(parentBlockId, tabKey) => setPickerTarget({ parentBlockId, tabKey })}
                onEditBlock={(b) => {
                  setSelectedCard(null);
                  setEditingBlock(b);
                }}
                onDuplicateBlock={(b) => void handleDuplicateBlock(b)}
                onDeleteBlock={(b) => void handleDeleteBlock(b)}
                onReorderBlocks={(ord) => void handleReorderBlocks(ord)}
              />
            </>
          ) : (
            <div className="sw-empty">Chưa có mục nào. Vào Cài đặt → Nhập mã để tạo mục đầu tiên.</div>
          )}
        </main>
      </div>

      {/* Right Detail Panel (≥1280px pinned / <1280px slide-over drawer) */}
      <DetailDrawer
        open={detailOpen}
        title={editingBlock ? `Chỉnh sửa: ${editingBlock.title || editingBlock.type}` : selectedCard?.item.title ?? ''}
        subtitle={editingBlock ? `Loại khối: ${editingBlock.type}` : selectedCard?.item.subtitle}
        onClose={() => {
          setEditingBlock(null);
          setSelectedCard(null);
        }}
      >
        {editingBlock ? (
          <BlockEditorPanel
            key={editingBlock.id}
            block={editingBlock}
            pages={pages}
            sessionToken={session?.token ?? null}
            onSave={handleSaveBlock}
            onCancel={() => setEditingBlock(null)}
            onToast={showToast}
          />
        ) : selectedCard ? (
          <div>
            {selectedCard.item.imageUrl ? (
              <img
                src={selectedCard.item.imageUrl}
                alt={selectedCard.item.title}
                style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 12, background: 'var(--surface-tile)', padding: 8, marginBottom: 12 }}
              />
            ) : (
              <div style={{ width: '100%', height: 110, borderRadius: 12, background: 'var(--surface-tile)', display: 'grid', placeItems: 'center', marginBottom: 12 }}>
                <WikiIcon name={selectedCard.item.icon || 'star'} size={42} />
              </div>
            )}

            <div className="sw-row" style={{ marginBottom: 12 }}>
              {selectedCard.item.badge && (
                <span className={`sw-badge sw-badge-${selectedCard.item.badgeTone ?? 'gold'}`}>{selectedCard.item.badge}</span>
              )}
              {(selectedCard.item.tags ?? []).map((t) => (
                <span key={t} className="sw-badge sw-badge-neutral">{t}</span>
              ))}
            </div>

            {selectedCard.item.trackable !== false && (
              <button
                type="button"
                className={`sw-btn ${progress[`card:${selectedCard.block.id}:${selectedCard.item.id}`] ? 'sw-btn-olive' : 'sw-btn-primary'}`}
                style={{ width: '100%', marginBottom: 14 }}
                onClick={() => handleToggleProgress(`card:${selectedCard.block.id}:${selectedCard.item.id}`)}
              >
                <Check size={15} />
                {progress[`card:${selectedCard.block.id}:${selectedCard.item.id}`] ? 'Đã đánh dấu (bấm để bỏ)' : 'Đánh dấu đã có / hoàn thành'}
              </button>
            )}

            {(selectedCard.item.stats ?? []).length > 0 && (
              <div className="sw-table-wrap" style={{ marginBottom: 14 }}>
                <table className="sw-table">
                  <tbody>
                    {selectedCard.item.stats.map((st, idx) => (
                      <tr key={idx}>
                        <td className="sw-muted" style={{ fontWeight: 600 }}>{st.label}</td>
                        <td className="sw-mono" style={{ textAlign: 'right', fontWeight: 600 }}>{st.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedCard.item.description && (
              <div className="sw-md">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedCard.item.description}</ReactMarkdown>
              </div>
            )}

            {selectedCard.item.linkUrl && (
              <a className="sw-btn" style={{ marginTop: 14, width: '100%' }} href={selectedCard.item.linkUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> Mở liên kết
              </a>
            )}
          </div>
        ) : null}
      </DetailDrawer>

      <GlobalSearchModal open={searchOpen} pages={pages} blocks={blocks} onClose={() => setSearchOpen(false)} onJump={navigate} />

      {pageModal.open && (
        <PageMetaModal
          initial={pageModal.target}
          nextOrder={pages.length}
          onCancel={() => setPageModal({ open: false, target: null })}
          onSave={handleSavePage}
        />
      )}

      {pickerTarget && (
        <BlockPickerModal onClose={() => setPickerTarget(null)} onPick={(meta) => void handlePickBlock(meta)} />
      )}

      {toast && <div className={`sw-toast ${toast.isErr ? 'is-error' : ''}`}>{toast.msg}</div>}
    </div>
  );
}

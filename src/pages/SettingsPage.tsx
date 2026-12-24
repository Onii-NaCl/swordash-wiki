import { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Download,
  History,
  KeyRound,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccessCodeMeta,
  AuditLogEntry,
  SessionInfo,
  ThemeId,
  WikiSettings,
  WikiSnapshot,
} from '../types/wiki';
import { THEME_OPTIONS } from '../config/themes';
import {
  ApiError,
  createAccessCode,
  deleteAccessCode,
  isSupabaseConfigured,
  listAccessCodes,
  listAuditLogs,
  revokeAccessCode,
  uploadWikiImage,
} from '../lib/wikiClient';
import { compressImageFile } from '../lib/storage';

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SettingsPage({
  theme,
  blurOn,
  fontSize,
  wallpaperPreview,
  wallpaperMode,
  wallpaperUrl,
  settings,
  session,
  onChangeTheme,
  onChangeBlur,
  onChangeFontSize,
  onUploadWallpaperFile,
  onChangeWallpaperUrl,
  onClearWallpaper,
  onUpdateSiteSettings,
  onLogin,
  onLogout,
  onExportJson,
  onImportJson,
  onResetWiki,
  onAuthExpired,
  onToast,
}: {
  theme: ThemeId;
  blurOn: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  wallpaperPreview: string;
  wallpaperMode: 'none' | 'device' | 'url';
  wallpaperUrl: string;
  settings: WikiSettings;
  session: SessionInfo | null;
  onChangeTheme: (t: ThemeId) => void;
  onChangeBlur: (on: boolean) => void;
  onChangeFontSize: (sz: 'sm' | 'md' | 'lg') => void;
  onUploadWallpaperFile: (blob: Blob) => Promise<void>;
  onChangeWallpaperUrl: (url: string) => void;
  onClearWallpaper: () => Promise<void>;
  onUpdateSiteSettings: (next: Partial<WikiSettings>) => Promise<void>;
  onLogin: (code: string) => Promise<void>;
  onLogout: () => void;
  onExportJson: () => void;
  onImportJson: (snapshot: WikiSnapshot) => Promise<void>;
  onResetWiki: () => Promise<void>;
  onAuthExpired: () => void;
  onToast: (msg: string, isErr?: boolean) => void;
}) {
  const [codeInput, setCodeInput] = useState('');
  const [wallInput, setWallInput] = useState(wallpaperUrl);
  const [wallBusy, setWallBusy] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Admin code manager
  const [codes, setCodes] = useState<AccessCodeMeta[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logFilter, setLogFilter] = useState('');
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<'editor' | 'admin'>('editor');
  const [newCustom, setNewCustom] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newExpire, setNewExpire] = useState<string>('0');
  const [createdOnce, setCreatedOnce] = useState<{ label: string; plainCode: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Site metadata form
  const [siteTitle, setSiteTitle] = useState(settings.siteTitle);
  const [siteSubtitle, setSiteSubtitle] = useState(settings.siteSubtitle);
  const [siteIconUrl, setSiteIconUrl] = useState(settings.siteIconUrl || './favicon.jpg');
  const [iconBusy, setIconBusy] = useState(false);
  const [resetText, setResetText] = useState('');

  useEffect(() => {
    setSiteTitle(settings.siteTitle);
    setSiteSubtitle(settings.siteSubtitle);
    setSiteIconUrl(settings.siteIconUrl || './favicon.jpg');
  }, [settings.siteTitle, settings.siteSubtitle, settings.siteIconUrl]);

  useEffect(() => {
    setWallInput(wallpaperUrl);
  }, [wallpaperUrl]);

  const handleWallpaperPick = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onToast('Vui lòng chọn file hình ảnh (PNG, JPG, WebP...).', true);
      return;
    }
    setWallBusy(true);
    try {
      const compressed = await compressImageFile(file, 1920, 0.86);
      await onUploadWallpaperFile(compressed);
      setWallInput('');
    } catch (err) {
      onToast(`Không áp dụng được ảnh nền: ${(err as Error).message}`, true);
    } finally {
      setWallBusy(false);
    }
  };

  const handleSiteIconPick = async (file: File) => {
    if (!session) return;
    setIconBusy(true);
    try {
      const res = await uploadWikiImage(session.token, file);
      setSiteIconUrl(res.url);
      await onUpdateSiteSettings({ siteTitle, siteSubtitle, siteIconUrl: res.url });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onAuthExpired();
      else onToast((err as Error).message, true);
    } finally {
      setIconBusy(false);
    }
  };

  const refreshAdminData = async () => {
    if (!session) return;
    setLoadingAdmin(true);
    try {
      const logList = await listAuditLogs(session.token, 100);
      setLogs(logList);
      if (session.actor.role === 'admin') {
        const codeList = await listAccessCodes(session.token);
        setCodes(codeList);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        onAuthExpired();
      } else {
        onToast((e as Error).message, true);
      }
    } finally {
      setLoadingAdmin(false);
    }
  };

  useEffect(() => {
    if (session) void refreshAdminData();
    else {
      setCodes([]);
      setLogs([]);
    }
  }, [session?.token, session?.actor.role]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setLoggingIn(true);
    try {
      await onLogin(codeInput.trim());
      setCodeInput('');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !newLabel.trim()) return;
    try {
      const res = await createAccessCode(session.token, {
        label: newLabel.trim(),
        role: newRole,
        note: newNote.trim(),
        customCode: newCustom.trim() || undefined,
        expireDays: Number(newExpire) > 0 ? Number(newExpire) : null,
      });
      setCreatedOnce({ label: res.code.label, plainCode: res.plainCode });
      setNewLabel('');
      setNewCustom('');
      setNewNote('');
      setCopied(false);
      onToast(`Đã tạo mã cho "${res.code.label}".`);
      await refreshAdminData();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onAuthExpired();
      else onToast((err as Error).message, true);
    }
  };

  const handleRevoke = async (c: AccessCodeMeta) => {
    if (!session) return;
    if (!window.confirm(`Thu hồi mã của "${c.label}"? Người này sẽ mất quyền chỉnh sửa ngay lập tức.`)) return;
    try {
      await revokeAccessCode(session.token, c.id);
      onToast(`Đã thu hồi mã "${c.label}".`);
      await refreshAdminData();
    } catch (err) {
      onToast((err as Error).message, true);
    }
  };

  const handleDeleteCode = async (c: AccessCodeMeta) => {
    if (!session) return;
    if (!window.confirm(`Xóa vĩnh viễn mã của "${c.label}"?`)) return;
    try {
      await deleteAccessCode(session.token, c.id);
      onToast(`Đã xóa mã "${c.label}".`);
      await refreshAdminData();
    } catch (err) {
      onToast((err as Error).message, true);
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WikiSnapshot;
      await onImportJson(parsed);
    } catch (err) {
      onToast(`File JSON không hợp lệ: ${(err as Error).message}`, true);
    }
  };

  const isAdmin = session?.actor.role === 'admin';
  const filteredLogs = logs.filter((l) =>
    !logFilter.trim() || `${l.actor_label} ${l.action} ${l.target}`.toLowerCase().includes(logFilter.toLowerCase()),
  );

  return (
    <div className="sw-glass-panel" style={{ display: 'block', padding: 18 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* 1. Theme */}
        <section className="sw-block-wrap">
          <div className="sw-block-header">
            <h2 className="sw-block-title"><Palette size={17} /> Giao diện & Chủ đề (Theme)</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 10, marginBottom: 14 }}>
            {THEME_OPTIONS.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  className="sw-nav-tile"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 8,
                    borderColor: active ? 'var(--accent)' : undefined,
                    boxShadow: active ? '0 0 0 2px var(--accent-soft)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', gap: 5 }}>
                    {t.preview.map((hex) => (
                      <span key={hex} style={{ width: 22, height: 22, borderRadius: 6, background: hex, border: '1px solid rgba(0,0,0,0.2)' }} />
                    ))}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t.name}</div>
                    <div className="sw-muted" style={{ fontSize: 11.5 }}>{t.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="sw-row" style={{ gap: 18, marginBottom: 14 }}>
            <label className="sw-row" style={{ fontSize: 13 }}>
              <input type="checkbox" checked={blurOn} onChange={(e) => onChangeBlur(e.target.checked)} />
              <span>Bật hiệu ứng kính mờ (Glass Blur)</span>
            </label>
            <div className="sw-row">
              <span className="sw-muted">Cỡ chữ:</span>
              {(['sm', 'md', 'lg'] as const).map((sz) => (
                <button key={sz} type="button" className={`sw-chip ${fontSize === sz ? 'is-active' : ''}`} onClick={() => onChangeFontSize(sz)}>
                  {sz === 'sm' ? 'Nhỏ' : sz === 'lg' ? 'Lớn' : 'Vừa'}
                </button>
              ))}
            </div>
          </div>

          <div className="sw-wallpaper-box">
            <div className="sw-between" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div className="sw-label" style={{ marginBottom: 3 }}>Ảnh nền tùy chỉnh (tải từ máy tính / điện thoại)</div>
                <div className="sw-muted" style={{ fontSize: 12, marginBottom: 8 }}>
                  Ảnh được nén nhẹ và lưu riêng trên thiết bị này (IndexedDB), không tốn bộ nhớ web hay giới hạn 5 MB.
                </div>
                <div className="sw-row" style={{ gap: 8 }}>
                  <label className="sw-btn sw-btn-primary sw-btn-sm" style={{ cursor: wallBusy ? 'wait' : 'pointer' }}>
                    <Upload size={14} /> {wallBusy ? 'Đang xử lý...' : 'Chọn ảnh từ thiết bị'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={wallBusy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleWallpaperPick(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {wallpaperMode !== 'none' && (
                    <button
                      type="button"
                      className="sw-btn sw-btn-danger sw-btn-sm"
                      onClick={() => {
                        setWallInput('');
                        void onClearWallpaper();
                      }}
                    >
                      <Trash2 size={13} /> Bỏ ảnh nền
                    </button>
                  )}
                  {wallpaperMode === 'device' && <span className="sw-badge sw-badge-sage">Đang dùng ảnh từ thiết bị</span>}
                  {wallpaperMode === 'url' && <span className="sw-badge sw-badge-teal">Đang dùng ảnh URL</span>}
                </div>
              </div>
              {wallpaperPreview && (
                <img src={wallpaperPreview} alt="Xem trước ảnh nền" className="sw-wallpaper-preview" />
              )}
            </div>

            <details style={{ fontSize: 12 }}>
              <summary className="sw-muted" style={{ cursor: 'pointer', userSelect: 'none' }}>
                Tùy chọn nâng cao: dán URL ảnh trực tiếp (https://)
              </summary>
              <div className="sw-row" style={{ marginTop: 8 }}>
                <input
                  className="sw-input"
                  style={{ flex: 1, minWidth: 200 }}
                  value={wallInput}
                  onChange={(e) => setWallInput(e.target.value)}
                  placeholder="https://... (link trực tiếp PNG / JPG / WebP)"
                />
                <button
                  type="button"
                  className="sw-btn sw-btn-sm"
                  onClick={() => onChangeWallpaperUrl(wallInput.trim())}
                  disabled={!wallInput.trim()}
                >
                  Áp URL
                </button>
              </div>
            </details>
          </div>
        </section>

        {/* 2. Access Code Login */}
        <section className="sw-block-wrap">
          <div className="sw-block-header">
            <h2 className="sw-block-title"><KeyRound size={17} /> Quyền chỉnh sửa (Nhập mã truy cập)</h2>
            <span className={`sw-badge ${isSupabaseConfigured ? 'sw-badge-sage' : 'sw-badge-red'}`}>
              {isSupabaseConfigured ? 'Đã kết nối Supabase Realtime' : 'Chưa cấu hình Supabase'}
            </span>
          </div>

          {!session ? (
            <form onSubmit={handleLoginSubmit} className="sw-row" style={{ alignItems: 'flex-end' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <label className="sw-label">Nhập mã Quản trị viên hoặc mã Editor</label>
                <input
                  type="password"
                  className="sw-input"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Nhập mã của bạn..."
                  autoComplete="off"
                />
              </div>
              <button type="submit" className="sw-btn sw-btn-primary" disabled={loggingIn || !codeInput.trim()}>
                <ShieldCheck size={15} /> {loggingIn ? 'Đang kiểm tra...' : 'Xác nhận mã'}
              </button>
            </form>
          ) : (
            <div className="sw-between">
              <div className="sw-row" style={{ gap: 10 }}>
                <span className={`sw-badge ${isAdmin ? 'sw-badge-gold' : 'sw-badge-teal'}`}>
                  {isAdmin ? 'QUẢN TRỊ VIÊN' : 'NGƯỜI CHỈNH SỬA (EDITOR)'}
                </span>
                <strong>{session.actor.label}</strong>
                <span className="sw-muted">Hết hạn phiên: {fmtDate(session.expiresAt)}</span>
              </div>
              <button type="button" className="sw-btn sw-btn-danger" onClick={onLogout}>
                <LogOut size={14} /> Đăng xuất quyền
              </button>
            </div>
          )}
        </section>

        {/* Site metadata (Admin & Editor) */}
        {session && (
          <section className="sw-block-wrap">
            <div className="sw-block-header">
              <h2 className="sw-block-title">Thông tin chung & Icon của Wiki</h2>
            </div>
            <div className="sw-row" style={{ gap: 14, marginBottom: 12, alignItems: 'center' }}>
              <img
                src={siteIconUrl || './favicon.jpg'}
                alt="Logo Wiki"
                style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-strong)', flexShrink: 0 }}
              />
              <div className="sw-row" style={{ flex: 1, gap: 8 }}>
                <label className="sw-btn sw-btn-sm" style={{ cursor: iconBusy ? 'wait' : 'pointer' }}>
                  <Upload size={13} /> {iconBusy ? 'Đang tải...' : 'Đổi icon từ thiết bị'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    disabled={iconBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleSiteIconPick(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="sw-btn sw-btn-sm"
                  onClick={() => {
                    setSiteIconUrl('./favicon.jpg');
                    void onUpdateSiteSettings({ siteTitle, siteSubtitle, siteIconUrl: './favicon.jpg' });
                  }}
                >
                  <RotateCcw size={13} /> Đặt lại Swordash(1).jpg
                </button>
              </div>
            </div>
            <div className="sw-row" style={{ alignItems: 'flex-end' }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="sw-label">Tên trang web</label>
                <input className="sw-input" value={siteTitle} onChange={(e) => setSiteTitle(e.target.value)} />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label className="sw-label">Phụ đề dưới logo</label>
                <input className="sw-input" value={siteSubtitle} onChange={(e) => setSiteSubtitle(e.target.value)} />
              </div>
              <button
                type="button"
                className="sw-btn sw-btn-olive"
                onClick={() => void onUpdateSiteSettings({ siteTitle, siteSubtitle, siteIconUrl })}
              >
                Lưu thông tin
              </button>
            </div>
          </section>
        )}

        {/* 3. Admin Access Code Manager */}
        {isAdmin && (
          <section className="sw-block-wrap">
            <div className="sw-block-header">
              <h2 className="sw-block-title"><ShieldCheck size={17} /> Quản lý mã cấp quyền (chỉ Quản trị viên)</h2>
              <button type="button" className="sw-btn sw-btn-sm" onClick={() => void refreshAdminData()} disabled={loadingAdmin}>
                <RefreshCw size={13} /> Làm mới
              </button>
            </div>

            <form onSubmit={handleCreateCode} style={{ background: 'var(--surface-tile)', padding: 12, borderRadius: 10, marginBottom: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>+ Tạo mã truy cập mới</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginBottom: 8 }}>
                <div>
                  <label className="sw-label">Tên người dùng *</label>
                  <input className="sw-input" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="VD: Minh (phụ trách Pet)" required />
                </div>
                <div>
                  <label className="sw-label">Vai trò</label>
                  <select className="sw-select" value={newRole} onChange={(e) => setNewRole(e.target.value as 'editor' | 'admin')}>
                    <option value="editor">Editor (sửa trang & sidebar)</option>
                    <option value="admin">Admin (toàn quyền + quản lý mã)</option>
                  </select>
                </div>
                <div>
                  <label className="sw-label">Thời hạn</label>
                  <select className="sw-select" value={newExpire} onChange={(e) => setNewExpire(e.target.value)}>
                    <option value="0">Không hết hạn</option>
                    <option value="7">7 ngày</option>
                    <option value="30">30 ngày</option>
                    <option value="90">90 ngày</option>
                  </select>
                </div>
                <div>
                  <label className="sw-label">Mã tự đặt (để trống = tự sinh)</label>
                  <input className="sw-input sw-mono" value={newCustom} onChange={(e) => setNewCustom(e.target.value)} placeholder="≥ 8 ký tự" />
                </div>
              </div>
              <div className="sw-row">
                <input className="sw-input" style={{ flex: 1 }} value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Ghi chú nội bộ (tùy chọn)" />
                <button type="submit" className="sw-btn sw-btn-primary" disabled={!newLabel.trim()}>
                  <Plus size={14} /> Tạo mã
                </button>
              </div>
            </form>

            {createdOnce && (
              <div className="sw-banner sw-banner-ok" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div>
                  <strong>Mã mới cho "{createdOnce.label}" (chỉ hiện 1 lần duy nhất): </strong>
                  <code className="sw-mono" style={{ fontSize: 14, fontWeight: 700, padding: '2px 6px', background: 'rgba(0,0,0,0.08)', borderRadius: 5 }}>
                    {createdOnce.plainCode}
                  </code>
                </div>
                <div className="sw-row">
                  <button
                    type="button"
                    className="sw-btn sw-btn-sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(createdOnce.plainCode);
                      setCopied(true);
                    }}
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Đã copy' : 'Copy mã'}
                  </button>
                  <button type="button" className="sw-btn sw-btn-sm" onClick={() => setCreatedOnce(null)}>Đã lưu xong</button>
                </div>
              </div>
            )}

            <div className="sw-table-wrap">
              <table className="sw-table">
                <thead>
                  <tr>
                    <th>Tên người dùng</th>
                    <th>Vai trò</th>
                    <th>Đuôi mã</th>
                    <th>Lần dùng cuối</th>
                    <th>Hết hạn</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {codes.length === 0 ? (
                    <tr><td colSpan={7} className="sw-muted" style={{ textAlign: 'center' }}>Chưa có mã nào.</td></tr>
                  ) : (
                    codes.map((c) => {
                      const isSelf = c.id === session.actor.id;
                      const revoked = Boolean(c.revoked_at);
                      const expired = Boolean(c.expires_at && new Date(c.expires_at).getTime() <= Date.now());
                      return (
                        <tr key={c.id} style={{ opacity: revoked ? 0.6 : 1 }}>
                          <td>
                            <strong>{c.label}</strong>
                            {isSelf && <span className="sw-badge sw-badge-neutral" style={{ marginLeft: 6 }}>Bạn</span>}
                            {c.note && <div className="sw-muted" style={{ fontSize: 11.5 }}>{c.note}</div>}
                          </td>
                          <td>
                            <span className={`sw-badge ${c.role === 'admin' ? 'sw-badge-gold' : 'sw-badge-teal'}`}>
                              {c.role === 'admin' ? 'Admin' : 'Editor'}
                            </span>
                          </td>
                          <td className="sw-mono">••••{c.code_hint}</td>
                          <td>{fmtDate(c.last_used_at)}</td>
                          <td>{c.expires_at ? fmtDate(c.expires_at) : 'Vĩnh viễn'}</td>
                          <td>
                            {revoked ? (
                              <span className="sw-badge sw-badge-red">Đã thu hồi</span>
                            ) : expired ? (
                              <span className="sw-badge sw-badge-red">Hết hạn</span>
                            ) : (
                              <span className="sw-badge sw-badge-sage">Hoạt động</span>
                            )}
                          </td>
                          <td>
                            <div className="sw-row" style={{ gap: 4 }}>
                              {!revoked && !isSelf && (
                                <button type="button" className="sw-btn sw-btn-sm" onClick={() => void handleRevoke(c)} title="Thu hồi ngay">
                                  <Ban size={12} /> Thu hồi
                                </button>
                              )}
                              {!isSelf && (
                                <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => void handleDeleteCode(c)} title="Xóa">
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 4. Audit Log */}
        {session && (
          <section className="sw-block-wrap">
            <div className="sw-block-header">
              <h2 className="sw-block-title"><History size={17} /> Nhật ký chỉnh sửa</h2>
              <input className="sw-input" style={{ maxWidth: 240 }} placeholder="Lọc theo tên / hành động..." value={logFilter} onChange={(e) => setLogFilter(e.target.value)} />
            </div>
            <div className="sw-table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
              <table className="sw-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người thực hiện</th>
                    <th>Vai trò</th>
                    <th>Hành động</th>
                    <th>Đối tượng</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr><td colSpan={5} className="sw-muted" style={{ textAlign: 'center' }}>Chưa có nhật ký.</td></tr>
                  ) : (
                    filteredLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="sw-mono" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{fmtDate(l.created_at)}</td>
                        <td><strong>{l.actor_label}</strong></td>
                        <td><span className={`sw-badge ${l.actor_role === 'admin' ? 'sw-badge-gold' : 'sw-badge-teal'}`}>{l.actor_role}</span></td>
                        <td className="sw-mono" style={{ fontSize: 12 }}>{l.action}</td>
                        <td>{l.target}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 5. Backup / Import / Reset */}
        <section className="sw-block-wrap">
          <div className="sw-block-header">
            <h2 className="sw-block-title">Sao lưu JSON & Khôi phục</h2>
          </div>
          <div className="sw-row" style={{ marginBottom: isAdmin ? 14 : 0 }}>
            <button type="button" className="sw-btn" onClick={onExportJson}>
              <Download size={14} /> Xuất toàn bộ Wiki (JSON)
            </button>
            {isAdmin && (
              <label className="sw-btn" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Nhập từ JSON (ghi đè)
                <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && void handleImportFile(e.target.files[0])} />
              </label>
            )}
          </div>

          {isAdmin && (
            <div style={{ border: '1px solid var(--danger)', background: 'var(--danger-soft)', borderRadius: 10, padding: 12 }}>
              <div style={{ fontWeight: 700, color: 'var(--danger)', marginBottom: 4 }}>Đặt lại toàn bộ Wiki về 8 mục khung trống</div>
              <div className="sw-muted" style={{ marginBottom: 8 }}>Hệ thống sẽ tự tải xuống 1 bản sao lưu JSON trước khi xóa. Nhập chính xác <code>RESET</code> để mở nút.</div>
              <div className="sw-row">
                <input className="sw-input sw-mono" style={{ maxWidth: 180 }} value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="Gõ RESET" />
                <button
                  type="button"
                  className="sw-btn sw-btn-danger"
                  disabled={resetText !== 'RESET'}
                  onClick={() => {
                    void onResetWiki().then(() => setResetText(''));
                  }}
                >
                  <RotateCcw size={14} /> Đặt lại Wiki
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

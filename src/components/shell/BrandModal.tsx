import { useState } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import type { WikiSettings } from '../../types/wiki';
import { uploadWikiImage } from '../../lib/wikiClient';

const DEFAULT_ICON = './favicon.jpg';

export function BrandModal({
  settings,
  sessionToken,
  onSave,
  onClose,
  onToast,
}: {
  settings: WikiSettings;
  sessionToken: string | null;
  onSave: (next: Partial<WikiSettings>) => Promise<void>;
  onClose: () => void;
  onToast: (msg: string, isErr?: boolean) => void;
}) {
  const [title, setTitle] = useState(settings.siteTitle);
  const [subtitle, setSubtitle] = useState(settings.siteSubtitle);
  const [iconUrl, setIconUrl] = useState(settings.siteIconUrl || DEFAULT_ICON);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (file: File) => {
    if (!sessionToken) {
      onToast('Cần đăng nhập mã để tải icon lên Supabase Storage.', true);
      return;
    }
    setUploading(true);
    try {
      const res = await uploadWikiImage(sessionToken, file);
      setIconUrl(res.url);
      onToast('Đã tải icon mới lên Supabase Storage.');
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setSaving(true);
    try {
      await onSave({
        siteTitle: cleanTitle,
        siteSubtitle: subtitle.trim(),
        siteIconUrl: iconUrl.trim() || DEFAULT_ICON,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <form className="sw-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit} style={{ width: 'min(520px, 100%)' }}>
        <div className="sw-between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Sửa thương hiệu & Icon Wiki</h3>
          <button type="button" className="sw-btn sw-btn-icon" onClick={onClose} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        <div className="sw-row" style={{ gap: 14, marginBottom: 16, alignItems: 'center' }}>
          <img
            src={iconUrl || DEFAULT_ICON}
            alt="Logo preview"
            style={{
              width: 56,
              height: 56,
              borderRadius: 12,
              objectFit: 'cover',
              border: '1px solid var(--border-strong)',
              background: 'var(--surface-tile)',
              flexShrink: 0,
            }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
            <div className="sw-row" style={{ gap: 6 }}>
              <label className="sw-btn sw-btn-primary sw-btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> {uploading ? 'Đang tải...' : 'Tải ảnh từ thiết bị'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                className="sw-btn sw-btn-sm"
                onClick={() => setIconUrl(DEFAULT_ICON)}
                title="Đặt lại icon mặc định Swordash(1).jpg"
              >
                <RotateCcw size={13} /> Mặc định
              </button>
            </div>
            <input
              className="sw-input"
              value={iconUrl}
              onChange={(e) => setIconUrl(e.target.value)}
              placeholder="./favicon.jpg hoặc https://..."
              style={{ fontSize: 12 }}
            />
          </div>
        </div>

        <div className="sw-field">
          <label className="sw-label">Tên trang web *</label>
          <input
            className="sw-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Swordash Wiki"
            maxLength={80}
            required
          />
        </div>

        <div className="sw-field">
          <label className="sw-label">Phụ đề dưới tên web</label>
          <input
            className="sw-input"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Cẩm nang tự thiết kế"
            maxLength={120}
          />
        </div>

        <div className="sw-muted" style={{ fontSize: 12, marginBottom: 14 }}>
          Icon mới sẽ đồng bộ cả logo góc trái sidebar lẫn favicon trên tab trình duyệt của mọi người xem.
        </div>

        <div className="sw-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="sw-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="sw-btn sw-btn-primary" disabled={saving || !title.trim()}>
            {saving ? 'Đang lưu...' : 'Lưu thương hiệu'}
          </button>
        </div>
      </form>
    </div>
  );
}

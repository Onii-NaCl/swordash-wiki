import { useState } from 'react';
import { X } from 'lucide-react';
import type { WikiPage } from '../../types/wiki';
import { IconPicker } from '../../lib/icons';
import { normalizeVi } from '../../lib/storage';

export function PageMetaModal({
  initial,
  nextOrder,
  onCancel,
  onSave,
}: {
  initial: WikiPage | null;
  nextOrder: number;
  onCancel: () => void;
  onSave: (page: Partial<WikiPage> & { id: string; title: string }) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? '');
  const [navGroup, setNavGroup] = useState(initial?.navGroup ?? 'Chung');
  const [icon, setIcon] = useState(initial?.icon ?? 'layout-grid');
  const [showRail, setShowRail] = useState(initial?.showCategoryRail ?? false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    setSaving(true);
    try {
      const slug = initial?.slug ?? (normalizeVi(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `muc-${Date.now()}`);
      const id = initial?.id ?? slug;
      await onSave({
        id,
        slug,
        title: t,
        subtitle: subtitle.trim(),
        navGroup: navGroup.trim() || 'Chung',
        icon,
        sortOrder: initial?.sortOrder ?? nextOrder,
        showCategoryRail: showRail,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sw-modal-backdrop" onClick={onCancel}>
      <form className="sw-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="sw-between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{initial ? 'Chỉnh sửa mục sidebar' : 'Thêm mục sidebar mới'}</h3>
          <button type="button" className="sw-btn sw-btn-icon" onClick={onCancel}><X size={16} /></button>
        </div>

        <div className="sw-field">
          <label className="sw-label">Tên mục</label>
          <input className="sw-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Vũ khí S-tier" required />
        </div>

        <div className="sw-field">
          <label className="sw-label">Mô tả ngắn dưới tiêu đề</label>
          <input className="sw-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Ghi chú ngắn gọn cho mục này" />
        </div>

        <div className="sw-field">
          <label className="sw-label">Nhóm hiển thị trên sidebar</label>
          <input className="sw-input" value={navGroup} onChange={(e) => setNavGroup(e.target.value)} placeholder="Chung / Dữ liệu / Chế độ / Hướng dẫn" />
        </div>

        <div className="sw-field">
          <label className="sw-label">Biểu tượng</label>
          <IconPicker value={icon} onChange={setIcon} />
        </div>

        <label className="sw-row" style={{ marginBottom: 16, fontSize: 13 }}>
          <input type="checkbox" checked={showRail} onChange={(e) => setShowRail(e.target.checked)} />
          <span>Hiện cột <strong>DANH MỤC</strong> bên trái khung nội dung (kiểu Sky Planner)</span>
        </label>

        <div className="sw-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="sw-btn" onClick={onCancel}>Hủy</button>
          <button type="submit" className="sw-btn sw-btn-primary" disabled={saving || !title.trim()}>
            {saving ? 'Đang lưu...' : 'Lưu mục'}
          </button>
        </div>
      </form>
    </div>
  );
}

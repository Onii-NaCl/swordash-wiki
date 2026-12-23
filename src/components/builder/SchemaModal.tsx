import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { CustomFieldDef, CustomFieldType } from '../../types/wiki';
import { SCHEMA_PRESETS } from '../../config/itemPresets';
import { normalizeVi } from '../../lib/storage';

export function SchemaModal({
  blockTitle,
  initialSchema,
  onClose,
  onSave,
}: {
  blockTitle: string;
  initialSchema: CustomFieldDef[];
  onClose: () => void;
  onSave: (schema: CustomFieldDef[]) => Promise<void>;
}) {
  const [fields, setFields] = useState<CustomFieldDef[]>(() =>
    initialSchema.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })),
  );
  const [saving, setSaving] = useState(false);

  const applyPreset = (presetFields: CustomFieldDef[]) => {
    const existingIds = new Set(fields.map((f) => f.id));
    const merged = [...fields];
    for (const pf of presetFields) {
      if (!existingIds.has(pf.id)) merged.push({ ...pf, options: pf.options ? [...pf.options] : undefined });
    }
    setFields(merged);
  };

  const addField = () => {
    setFields((prev) => [
      ...prev,
      { id: `f_${Date.now().toString(36)}`, label: 'Trường mới', type: 'text', showInHero: true },
    ]);
  };

  const updateField = (id: string, patch: Partial<CustomFieldDef>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned = fields
        .map((f) => ({
          ...f,
          label: f.label.trim(),
          id: f.id.trim() || normalizeVi(f.label).replace(/[^a-z0-9]+/g, '_') || `f_${Date.now()}`,
        }))
        .filter((f) => f.label.length > 0);
      await onSave(cleaned);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <div className="sw-modal" onClick={(e) => e.stopPropagation()} style={{ width: 'min(760px, 100%)' }}>
        <div className="sw-between" style={{ marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>Tùy chỉnh trường thông tin (Schema)</h3>
            <div className="sw-muted">Áp dụng cho khối: <strong>{blockTitle}</strong></div>
          </div>
          <button type="button" className="sw-btn sw-btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="sw-field">
          <div className="sw-label">Áp nhanh mẫu có sẵn (gộp thêm trường chưa trùng)</div>
          <div className="sw-row" style={{ gap: 6 }}>
            {SCHEMA_PRESETS.map((p) => (
              <button key={p.id} type="button" className="sw-chip" onClick={() => applyPreset(p.fields)} title={p.description}>
                + {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="sw-between" style={{ marginBottom: 8 }}>
          <span className="sw-label" style={{ margin: 0 }}>Danh sách trường ({fields.length})</span>
          <button type="button" className="sw-btn sw-btn-sm" onClick={addField}>
            <Plus size={13} /> Thêm trường
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
          {fields.length === 0 ? (
            <div className="sw-empty">Chưa có trường tùy chỉnh nào. Chọn 1 mẫu bên trên hoặc bấm "+ Thêm trường".</div>
          ) : (
            fields.map((f) => (
              <div key={f.id} style={{ background: 'var(--surface-tile)', border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                <div className="sw-row" style={{ marginBottom: 6 }}>
                  <input
                    className="sw-input"
                    style={{ flex: 2, minWidth: 140 }}
                    placeholder="Tên hiển thị (VD: Bộ đồ)"
                    value={f.label}
                    onChange={(e) => updateField(f.id, { label: e.target.value })}
                  />
                  <select
                    className="sw-select"
                    style={{ width: 135 }}
                    value={f.type}
                    onChange={(e) => updateField(f.id, { type: e.target.value as CustomFieldType })}
                  >
                    <option value="text">Chữ ngắn</option>
                    <option value="number">Số</option>
                    <option value="select">Danh sách chọn</option>
                    <option value="badge">Huy hiệu chọn</option>
                    <option value="url">Liên kết (URL)</option>
                    <option value="textarea">Đoạn văn dài</option>
                  </select>
                  <button
                    type="button"
                    className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm"
                    onClick={() => setFields((prev) => prev.filter((x) => x.id !== f.id))}
                    title="Xóa trường"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="sw-row" style={{ gap: 12 }}>
                  {(f.type === 'select' || f.type === 'badge') ? (
                    <input
                      className="sw-input"
                      style={{ flex: 1 }}
                      placeholder="Các lựa chọn (ngăn cách dấu phẩy)"
                      value={(f.options ?? []).join(', ')}
                      onChange={(e) =>
                        updateField(f.id, {
                          options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        })
                      }
                    />
                  ) : (
                    <input
                      className="sw-input"
                      style={{ flex: 1 }}
                      placeholder="Gợi ý nhập liệu (tùy chọn)"
                      value={f.placeholder ?? ''}
                      onChange={(e) => updateField(f.id, { placeholder: e.target.value })}
                    />
                  )}
                  <label className="sw-row" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                    <input
                      type="checkbox"
                      checked={f.showInHero !== false}
                      onChange={(e) => updateField(f.id, { showInHero: e.target.checked })}
                    />
                    Hiện trên Hero Card
                  </label>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="sw-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="sw-btn" onClick={onClose}>Hủy</button>
          <button type="button" className="sw-btn sw-btn-primary" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu cấu trúc trường'}
          </button>
        </div>
      </div>
    </div>
  );
}

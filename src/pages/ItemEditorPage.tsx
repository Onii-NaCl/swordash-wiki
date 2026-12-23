import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  Download,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BadgeTone,
  CardGridData,
  CardGridItem,
  CardVariant,
  CustomFieldDef,
  WikiBlock,
  WikiPage,
} from '../types/wiki';
import { createFourRarityVariants } from '../config/itemPresets';
import { IconPicker, WikiIcon } from '../lib/icons';
import { genId } from '../lib/storage';
import { uploadWikiImage } from '../lib/wikiClient';
import { SchemaModal } from '../components/builder/SchemaModal';

export function ItemEditorPage({
  page,
  block,
  existingItem,
  sessionToken,
  onBack,
  onSaveItem,
  onSaveSchema,
  onToast,
}: {
  page: WikiPage | null;
  block: WikiBlock;
  existingItem: CardGridItem | null;
  sessionToken: string | null;
  onBack: () => void;
  onSaveItem: (item: CardGridItem, addAnother: boolean) => Promise<void>;
  onSaveSchema: (schema: CustomFieldDef[]) => Promise<void>;
  onToast: (msg: string, isErr?: boolean) => void;
}) {
  const data = block.data as unknown as CardGridData;
  const schema = data.fieldSchema ?? [];

  const [draft, setDraft] = useState<CardGridItem>(() =>
    existingItem
      ? structuredClone(existingItem)
      : {
          id: genId('itm'),
          title: '',
          subtitle: '',
          icon: 'sword',
          imageUrl: '',
          badge: '',
          badgeTone: 'gold',
          category: '',
          setName: '',
          rarity: '',
          source: '',
          tags: [],
          description: '',
          notes: '',
          stats: [],
          variants: [],
          customFields: {},
          linkUrl: '',
          trackable: true,
        },
  );
  const [tagsRaw, setTagsRaw] = useState((draft.tags ?? []).join(', '));
  const [statsRaw, setStatsRaw] = useState((draft.stats ?? []).map((s) => `${s.label}: ${s.value}`).join('\n'));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showSchema, setShowSchema] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);

  const patch = (p: Partial<CardGridItem>) => setDraft((prev) => ({ ...prev, ...p }));
  const patchCustom = (fieldId: string, val: string) =>
    setDraft((prev) => ({ ...prev, customFields: { ...(prev.customFields ?? {}), [fieldId]: val } }));

  const buildFinalItem = (): CardGridItem => ({
    ...draft,
    title: draft.title.trim(),
    tags: tagsRaw.split(',').map((s) => s.trim()).filter(Boolean),
    stats: statsRaw
      .split('\n')
      .map((ln) => {
        const i = ln.indexOf(':');
        if (i < 0) return null;
        return { label: ln.slice(0, i).trim(), value: ln.slice(i + 1).trim() };
      })
      .filter((x): x is { label: string; value: string } => Boolean(x && x.label)),
  });

  const handleUpload = async (file: File) => {
    if (!sessionToken) {
      onToast('Cần đăng nhập mã để tải ảnh lên Storage.', true);
      return;
    }
    setUploading(true);
    try {
      const res = await uploadWikiImage(sessionToken, file);
      patch({ imageUrl: res.url });
      onToast('Đã tải ảnh lên Supabase Storage.');
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadJson = () => {
    const item = buildFinalItem();
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Item_${item.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submit = async (addAnother: boolean) => {
    const finalItem = buildFinalItem();
    if (!finalItem.title) {
      onToast('Vui lòng nhập Tên vật phẩm.', true);
      return;
    }
    setSaving(true);
    try {
      await onSaveItem(finalItem, addAnother);
      if (addAnother) {
        setDraft({
          id: genId('itm'),
          title: '',
          subtitle: '',
          icon: draft.icon,
          imageUrl: '',
          badge: '',
          badgeTone: draft.badgeTone,
          category: draft.category,
          setName: draft.setName,
          rarity: draft.rarity,
          source: draft.source,
          tags: [],
          description: '',
          notes: '',
          stats: [],
          variants: [],
          customFields: {},
          linkUrl: '',
          trackable: true,
        });
        setTagsRaw('');
        setStatsRaw('');
      }
    } finally {
      setSaving(false);
    }
  };

  const variants = draft.variants ?? [];
  const updateVariant = (id: string, p: Partial<CardVariant>) =>
    patch({ variants: variants.map((v) => (v.id === id ? { ...v, ...p } : v)) });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sw-page-hero" style={{ marginBottom: 0 }}>
        <div>
          <button type="button" className="sw-btn sw-btn-sm" onClick={onBack} style={{ marginBottom: 8 }}>
            <ArrowLeft size={14} /> Quay lại {existingItem ? existingItem.title : page?.title ?? 'lưới'}
          </button>
          <h1 className="sw-page-title">{existingItem ? `Chỉnh sửa: ${existingItem.title}` : 'Thêm vật phẩm mới'}</h1>
          <p className="sw-page-subtitle">Khối: {block.title || 'Lưới thẻ'} — lưu trực tiếp Supabase hoặc tải file Item JSON</p>
        </div>
        <button type="button" className="sw-btn" onClick={() => setShowSchema(true)}>
          <Settings2 size={15} /> Tùy chỉnh trường ({schema.length})
        </button>
      </div>

      {/* Section 1: Details */}
      <section className="sw-glass-card">
        <h2 className="sw-block-title" style={{ marginBottom: 12 }}>Thông tin cơ bản</h2>
        <div className="sw-editor-grid">
          <div className="is-wide">
            <label className="sw-label">Tên vật phẩm *</label>
            <input className="sw-input" value={draft.title} onChange={(e) => patch({ title: e.target.value })} placeholder="VD: Tia chớp / Zealot / Pet Súng hoa cải" autoFocus />
          </div>
          <div>
            <label className="sw-label">Phụ đề ngắn</label>
            <input className="sw-input" value={draft.subtitle} onChange={(e) => patch({ subtitle: e.target.value })} placeholder="Dòng tóm tắt nhỏ dưới tiêu đề" />
          </div>
          <div>
            <label className="sw-label">Loại / Danh mục</label>
            <input className="sw-input" value={draft.category ?? ''} onChange={(e) => patch({ category: e.target.value })} placeholder="VD: Vũ khí, Mũ, Áo giáp, Thẻ..." />
          </div>
          <div>
            <label className="sw-label">Nhóm / Bộ đồ</label>
            <input className="sw-input" value={draft.setName ?? ''} onChange={(e) => patch({ setName: e.target.value })} placeholder="VD: Sailor, Zealot, S-tier..." />
          </div>
          <div>
            <label className="sw-label">Độ hiếm</label>
            <input className="sw-input" value={draft.rarity ?? ''} onChange={(e) => patch({ rarity: e.target.value })} placeholder="VD: Huyền thoại / Sử thi / S-tier" />
          </div>
          <div>
            <label className="sw-label">Nguồn / Cách nhận</label>
            <input className="sw-input" value={draft.source ?? ''} onChange={(e) => patch({ source: e.target.value })} placeholder="VD: Màn 3 / Rương S / Mã ASUNA" />
          </div>
          <div>
            <label className="sw-label">Huy hiệu góc trên ô (Badge)</label>
            <div className="sw-row">
              <input className="sw-input" style={{ flex: 1 }} value={draft.badge ?? ''} onChange={(e) => patch({ badge: e.target.value })} placeholder="VD: S, HOT, NEW" />
              <select className="sw-select" style={{ width: 112 }} value={draft.badgeTone ?? 'gold'} onChange={(e) => patch({ badgeTone: e.target.value as BadgeTone })}>
                <option value="gold">Vàng</option>
                <option value="teal">Xanh ngọc</option>
                <option value="sage">Xanh lá</option>
                <option value="red">Đỏ</option>
                <option value="brown">Tím/Nâu</option>
                <option value="neutral">Xám</option>
              </select>
            </div>
          </div>
          <div>
            <label className="sw-label">Tags lọc (ngăn cách dấu phẩy)</label>
            <input className="sw-input" value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Chí mạng, Hồi máu, Boss..." />
          </div>
          <div>
            <label className="sw-label">Liên kết ngoài (tùy chọn)</label>
            <input className="sw-input" value={draft.linkUrl ?? ''} onChange={(e) => patch({ linkUrl: e.target.value })} placeholder="https://..." />
          </div>
          <label className="sw-row" style={{ fontSize: 13 }}>
            <input type="checkbox" checked={draft.trackable !== false} onChange={(e) => patch({ trackable: e.target.checked })} />
            Cho phép người xem đánh dấu đã sở hữu (dấu tick xanh góc dưới)
          </label>
        </div>
      </section>

      {/* Section 2: Custom Schema Fields */}
      <section className="sw-glass-card">
        <div className="sw-between" style={{ marginBottom: 12 }}>
          <h2 className="sw-block-title">Trường tùy chỉnh theo khối</h2>
          <button type="button" className="sw-btn sw-btn-sm" onClick={() => setShowSchema(true)}>
            <Settings2 size={13} /> Sửa / Áp mẫu Schema
          </button>
        </div>
        {schema.length === 0 ? (
          <div className="sw-empty">
            Khối này chưa có trường tùy chỉnh. Bấm <strong>"Sửa / Áp mẫu Schema"</strong> để chọn mẫu nhanh (Trang bị / T.C.O / Pet / Boss) hoặc tự tạo trường riêng.
          </div>
        ) : (
          <div className="sw-editor-grid">
            {schema.map((f) => {
              const val = draft.customFields?.[f.id] ?? '';
              return (
                <div key={f.id} className={f.type === 'textarea' ? 'is-wide' : undefined}>
                  <label className="sw-label">{f.label}</label>
                  {f.type === 'textarea' ? (
                    <textarea className="sw-textarea" value={val} onChange={(e) => patchCustom(f.id, e.target.value)} placeholder={f.placeholder} />
                  ) : f.type === 'select' || f.type === 'badge' ? (
                    <select className="sw-select" value={val} onChange={(e) => patchCustom(f.id, e.target.value)}>
                      <option value="">— Chọn —</option>
                      {(f.options ?? []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  ) : (
                    <input
                      className="sw-input"
                      type={f.type === 'number' ? 'number' : f.type === 'url' ? 'url' : 'text'}
                      value={val}
                      onChange={(e) => patchCustom(f.id, e.target.value)}
                      placeholder={f.placeholder}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Media (matches editor-item Images section with live preview) */}
      <section className="sw-glass-card">
        <h2 className="sw-block-title" style={{ marginBottom: 12 }}>Hình ảnh & Xem trước trên lưới</h2>
        <div className="sw-editor-grid">
          <div>
            <label className="sw-label">URL ảnh hoặc tải thẳng lên Supabase Storage</label>
            <div className="sw-row" style={{ marginBottom: 10 }}>
              <input className="sw-input" style={{ flex: 1 }} value={draft.imageUrl ?? ''} onChange={(e) => patch({ imageUrl: e.target.value })} placeholder="https://..." />
              <label className="sw-btn sw-btn-primary sw-btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> {uploading ? 'Đang tải...' : 'Tải ảnh'}
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void handleUpload(e.target.files[0])} />
              </label>
            </div>
            <button type="button" className="sw-btn sw-btn-sm" onClick={() => setShowIconPicker((v) => !v)}>
              <WikiIcon name={draft.icon || 'sword'} size={14} /> {showIconPicker ? 'Ẩn bảng icon' : 'Đổi icon dự phòng'}
            </button>
            {showIconPicker && (
              <div style={{ marginTop: 8 }}>
                <IconPicker value={draft.icon || 'sword'} onChange={(icon) => patch({ icon })} />
              </div>
            )}
          </div>
          <div className="sw-row" style={{ gap: 18, alignItems: 'center' }}>
            <div>
              <div className="sw-meta-label">Ô lưới 68×68</div>
              <div className="sw-item-tile" style={{ width: 68, height: 68, cursor: 'default' }}>
                {draft.badge && <span className={`sw-badge sw-tile-badge sw-badge-${draft.badgeTone ?? 'gold'}`}>{draft.badge}</span>}
                {draft.imageUrl ? (
                  <img src={draft.imageUrl} alt="" className="sw-tile-thumb" />
                ) : (
                  <WikiIcon name={draft.icon || 'sword'} size={28} />
                )}
              </div>
            </div>
            <div>
              <div className="sw-meta-label">Khung trang chi tiết</div>
              <div className="sw-item-preview-lg" style={{ width: 112, height: 112 }}>
                {draft.imageUrl ? (
                  <img src={draft.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                  <WikiIcon name={draft.icon || 'sword'} size={42} />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Variants / 4 Rarity Tiers (mirrors editor-item Dyes section) */}
      <section className="sw-glass-card">
        <div className="sw-between" style={{ marginBottom: 12 }}>
          <h2 className="sw-block-title">Biến thể / 4 bậc phẩm chất</h2>
          <div className="sw-row">
            <button type="button" className="sw-btn sw-btn-sm" onClick={() => patch({ variants: createFourRarityVariants() })}>
              <Sparkles size={13} /> Tạo nhanh 4 bậc (Lam/Tím/Vàng/Đỏ)
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-sm"
              onClick={() => patch({ variants: [...variants, { id: genId('var'), label: `Bậc ${variants.length + 1}`, tone: 'gold', summary: '' }] })}
            >
              <Plus size={13} /> Thêm bậc
            </button>
          </div>
        </div>
        {variants.length === 0 ? (
          <div className="sw-empty">Chưa có biến thể nào. Bấm "Tạo nhanh 4 bậc" hoặc "+ Thêm bậc".</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {variants.map((v) => (
              <div key={v.id} style={{ background: 'var(--surface-tile)', border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                <div className="sw-row" style={{ marginBottom: 6 }}>
                  <input className="sw-input" style={{ flex: 1 }} placeholder="Tên bậc (VD: Đỏ)" value={v.label} onChange={(e) => updateVariant(v.id, { label: e.target.value })} />
                  <select className="sw-select" style={{ width: 120 }} value={v.tone ?? 'gold'} onChange={(e) => updateVariant(v.id, { tone: e.target.value as BadgeTone })}>
                    <option value="teal">Lam</option>
                    <option value="brown">Tím</option>
                    <option value="gold">Vàng</option>
                    <option value="red">Đỏ</option>
                    <option value="sage">Xanh lá</option>
                    <option value="neutral">Xám</option>
                  </select>
                  <button type="button" className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm" onClick={() => patch({ variants: variants.filter((x) => x.id !== v.id) })}>
                    <Trash2 size={13} />
                  </button>
                </div>
                <input className="sw-input" style={{ marginBottom: 6 }} placeholder="Tóm tắt hiệu ứng bậc này" value={v.summary} onChange={(e) => updateVariant(v.id, { summary: e.target.value })} />
                <textarea className="sw-textarea" style={{ minHeight: 56 }} placeholder="Chi tiết mở rộng (Markdown, tùy chọn)" value={v.detail ?? ''} onChange={(e) => updateVariant(v.id, { detail: e.target.value })} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 5: Stats & Markdown Description */}
      <section className="sw-glass-card">
        <div className="sw-editor-grid">
          <div className="is-wide">
            <label className="sw-label">Bảng thông số (mỗi dòng dạng <code>Nhãn: Giá trị</code>)</label>
            <textarea className="sw-textarea sw-mono" style={{ minHeight: 90, fontSize: 12.5 }} value={statsRaw} onChange={(e) => setStatsRaw(e.target.value)} placeholder={'ATK nền: 100\nLực chiến: 355\nHồi chiêu: 5s'} />
          </div>
          <div>
            <label className="sw-label">Mô tả chi tiết (Markdown)</label>
            <textarea className="sw-textarea" style={{ minHeight: 160 }} value={draft.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Nội tại, cách dùng, mẹo kết hợp..." />
          </div>
          <div>
            <label className="sw-label">Xem trước mô tả</label>
            <div className="sw-block-wrap sw-md" style={{ minHeight: 160 }}>
              {draft.description ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft.description}</ReactMarkdown> : <span className="sw-muted">Nội dung xem trước hiện tại đây...</span>}
            </div>
          </div>
          <div className="is-wide">
            <label className="sw-label">Ghi chú / Mẹo nâng cao (Markdown, tùy chọn)</label>
            <textarea className="sw-textarea" style={{ minHeight: 74 }} value={draft.notes ?? ''} onChange={(e) => patch({ notes: e.target.value })} />
          </div>
        </div>
      </section>

      {/* Sticky Footer Action Bar */}
      <div className="sw-glass-card sw-between" style={{ padding: '12px 18px', position: 'sticky', bottom: 12, zIndex: 25 }}>
        <button type="button" className="sw-btn" onClick={handleDownloadJson}>
          <Download size={14} /> Tải Item JSON
        </button>
        <div className="sw-row">
          <button type="button" className="sw-btn" onClick={onBack}>Hủy</button>
          {!existingItem && (
            <button type="button" className="sw-btn sw-btn-olive" disabled={saving} onClick={() => void submit(true)}>
              Lưu & Thêm tiếp
            </button>
          )}
          <button type="button" className="sw-btn sw-btn-primary" disabled={saving} onClick={() => void submit(false)}>
            <Save size={14} /> {saving ? 'Đang lưu...' : 'Lưu vật phẩm'}
          </button>
        </div>
      </div>

      {showSchema && (
        <SchemaModal
          blockTitle={block.title || 'Lưới thẻ'}
          initialSchema={schema}
          onClose={() => setShowSchema(false)}
          onSave={onSaveSchema}
        />
      )}
    </div>
  );
}

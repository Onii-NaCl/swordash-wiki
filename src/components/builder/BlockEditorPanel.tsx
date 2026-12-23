import { useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type {
  CalloutData,
  CardGridData,
  CardGridItem,
  ChecklistData,
  CompareData,
  DataTableData,
  FilterBarData,
  GalleryData,
  MarkdownData,
  NavTilesData,
  TabsAccordionData,
  WikiBlock,
  WikiPage,
} from '../../types/wiki';
import { genId } from '../../lib/storage';
import { uploadWikiImage } from '../../lib/wikiClient';

export function BlockEditorPanel({
  block,
  pages,
  sessionToken,
  onSave,
  onCancel,
  onToast,
}: {
  block: WikiBlock;
  pages: WikiPage[];
  sessionToken: string | null;
  onSave: (next: WikiBlock) => Promise<void>;
  onCancel: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [title, setTitle] = useState(block.title);
  const [colSpan, setColSpan] = useState<1 | 2>(block.colSpan);
  const [data, setData] = useState<Record<string, unknown>>(() => structuredClone(block.data));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({ ...block, title, colSpan, data });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="sw-field">
        <label className="sw-label">Tiêu đề khối</label>
        <input className="sw-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Để trống nếu không cần" />
      </div>

      <div className="sw-field">
        <label className="sw-label">Độ rộng trên màn hình lớn</label>
        <div className="sw-row">
          <button type="button" className={`sw-chip ${colSpan === 2 ? 'is-active' : ''}`} onClick={() => setColSpan(2)}>Toàn chiều rộng</button>
          <button type="button" className={`sw-chip ${colSpan === 1 ? 'is-active' : ''}`} onClick={() => setColSpan(1)}>Nửa chiều rộng (1/2)</button>
        </div>
      </div>

      <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} />

      {block.type === 'markdown' && (
        <MarkdownEditor data={data as unknown as MarkdownData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'callout' && (
        <CalloutEditor data={data as unknown as CalloutData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'filter-bar' && (
        <FilterBarEditor data={data as unknown as FilterBarData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'nav-tiles' && (
        <NavTilesEditor data={data as unknown as NavTilesData} pages={pages} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'card-grid' && (
        <CardGridEditor
          data={data as unknown as CardGridData}
          sessionToken={sessionToken}
          onToast={onToast}
          onChange={(d) => setData(d as unknown as Record<string, unknown>)}
        />
      )}
      {block.type === 'data-table' && (
        <DataTableEditor data={data as unknown as DataTableData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'checklist' && (
        <ChecklistEditor data={data as unknown as ChecklistData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'tabs-accordion' && (
        <TabsEditor data={data as unknown as TabsAccordionData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}
      {block.type === 'gallery' && (
        <GalleryEditor
          data={data as unknown as GalleryData}
          sessionToken={sessionToken}
          onToast={onToast}
          onChange={(d) => setData(d as unknown as Record<string, unknown>)}
        />
      )}
      {block.type === 'compare' && (
        <CompareEditor data={data as unknown as CompareData} onChange={(d) => setData(d as unknown as Record<string, unknown>)} />
      )}

      <div className="sw-row" style={{ justifyContent: 'flex-end', marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <button type="button" className="sw-btn" onClick={onCancel}>Đóng</button>
        <button type="button" className="sw-btn sw-btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </div>
    </div>
  );
}

function MarkdownEditor({ data, onChange }: { data: MarkdownData; onChange: (d: MarkdownData) => void }) {
  return (
    <div className="sw-field">
      <label className="sw-label">Nội dung Markdown</label>
      <textarea
        className="sw-textarea"
        style={{ minHeight: 220, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
        value={data.content ?? ''}
        onChange={(e) => onChange({ content: e.target.value })}
        placeholder="Hỗ trợ # Tiêu đề, **đậm**, - danh sách, | bảng |..."
      />
    </div>
  );
}

function CalloutEditor({ data, onChange }: { data: CalloutData; onChange: (d: CalloutData) => void }) {
  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Kiểu hộp</label>
        <select className="sw-select" value={data.variant ?? 'tip'} onChange={(e) => onChange({ ...data, variant: e.target.value as CalloutData['variant'] })}>
          <option value="info">Thông tin (Info)</option>
          <option value="tip">Mẹo (Tip)</option>
          <option value="warning">Lưu ý (Warning)</option>
          <option value="important">Quan trọng (Important)</option>
        </select>
      </div>
      <div className="sw-field">
        <label className="sw-label">Nội dung</label>
        <textarea className="sw-textarea" value={data.body ?? ''} onChange={(e) => onChange({ ...data, body: e.target.value })} />
      </div>
    </>
  );
}

function FilterBarEditor({ data, onChange }: { data: FilterBarData; onChange: (d: FilterBarData) => void }) {
  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Gợi ý trong ô tìm kiếm</label>
        <input className="sw-input" value={data.placeholder ?? ''} onChange={(e) => onChange({ ...data, placeholder: e.target.value })} />
      </div>
      <div className="sw-field">
        <label className="sw-label">Các chip tag lọc (ngăn cách bằng dấu phẩy)</label>
        <input
          className="sw-input"
          value={(data.tags ?? []).join(', ')}
          onChange={(e) => onChange({ ...data, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
          placeholder="S-tier, Chí mạng, Hồi máu, Boss..."
        />
      </div>
    </>
  );
}

function NavTilesEditor({ data, pages, onChange }: { data: NavTilesData; pages: WikiPage[]; onChange: (d: NavTilesData) => void }) {
  const items = data.items ?? [];
  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Số cột gợi ý</label>
        <select className="sw-select" value={data.columns ?? 3} onChange={(e) => onChange({ ...data, columns: Number(e.target.value) as 2 | 3 | 4 })}>
          <option value={2}>2 cột</option>
          <option value={3}>3 cột</option>
          <option value={4}>4 cột</option>
        </select>
      </div>
      <div className="sw-between" style={{ marginBottom: 8 }}>
        <label className="sw-label" style={{ margin: 0 }}>Danh sách ô ({items.length})</label>
        <button
          type="button"
          className="sw-btn sw-btn-sm"
          onClick={() => onChange({
            ...data,
            items: [...items, { id: genId('tile'), title: 'Ô mới', subtitle: '', icon: 'compass', targetType: 'page', target: pages[0]?.id ?? 'home' }],
          })}
        >
          <Plus size={13} /> Thêm ô
        </button>
      </div>
      {items.map((it, idx) => (
        <div key={it.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, marginBottom: 8 }}>
          <div className="sw-between" style={{ marginBottom: 6 }}>
            <strong style={{ fontSize: 12.5 }}>Ô #{idx + 1}</strong>
            <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, items: items.filter((x) => x.id !== it.id) })}>
              <Trash2 size={12} />
            </button>
          </div>
          <input className="sw-input" style={{ marginBottom: 6 }} placeholder="Tiêu đề" value={it.title} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, title: e.target.value } : x) })} />
          <input className="sw-input" style={{ marginBottom: 6 }} placeholder="Mô tả ngắn" value={it.subtitle} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, subtitle: e.target.value } : x) })} />
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <select className="sw-select" style={{ flex: 1 }} value={it.targetType} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, targetType: e.target.value as 'page' | 'url' } : x) })}>
              <option value="page">Trang nội bộ</option>
              <option value="url">Link ngoài</option>
            </select>
            <input className="sw-input" style={{ flex: 1 }} placeholder="Icon (sword, gem...)" value={it.icon} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, icon: e.target.value } : x) })} />
          </div>
          {it.targetType === 'page' ? (
            <select className="sw-select" value={it.target} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, target: e.target.value } : x) })}>
              {pages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          ) : (
            <input className="sw-input" placeholder="https://..." value={it.target} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, target: e.target.value } : x) })} />
          )}
        </div>
      ))}
    </>
  );
}

function CardGridEditor({
  data,
  sessionToken,
  onToast,
  onChange,
}: {
  data: CardGridData;
  sessionToken: string | null;
  onToast: (m: string, isErr?: boolean) => void;
  onChange: (d: CardGridData) => void;
}) {
  const items = data.items ?? [];
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const patchItem = (id: string, patch: Partial<CardGridItem>) => {
    onChange({ ...data, items: items.map((x) => x.id === id ? { ...x, ...patch } : x) });
  };

  const handleUpload = async (id: string, file: File) => {
    if (!sessionToken) {
      onToast('Cần đăng nhập mã để tải ảnh lên Storage.', true);
      return;
    }
    setUploadingId(id);
    try {
      const res = await uploadWikiImage(sessionToken, file);
      patchItem(id, { imageUrl: res.url });
      onToast('Đã tải ảnh lên Storage.');
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Cỡ ô thẻ</label>
        <select className="sw-select" value={data.tileSize ?? 'normal'} onChange={(e) => onChange({ ...data, tileSize: e.target.value as CardGridData['tileSize'] })}>
          <option value="compact">Nhỏ gọn (kiểu lưới icon Sky Planner)</option>
          <option value="normal">Vừa</option>
          <option value="wide">Rộng (hiện phụ đề)</option>
        </select>
      </div>

      <div className="sw-between" style={{ marginBottom: 8 }}>
        <label className="sw-label" style={{ margin: 0 }}>Danh sách thẻ ({items.length})</label>
        <button
          type="button"
          className="sw-btn sw-btn-sm"
          onClick={() => onChange({
            ...data,
            items: [...items, { id: genId('card'), title: 'Thẻ mới', subtitle: '', icon: 'sword', tags: [], description: '', stats: [], trackable: true }],
          })}
        >
          <Plus size={13} /> Thêm thẻ
        </button>
      </div>

      {items.map((it, idx) => (
        <div key={it.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, marginBottom: 10 }}>
          <div className="sw-between" style={{ marginBottom: 6 }}>
            <strong style={{ fontSize: 12.5 }}>Thẻ #{idx + 1}</strong>
            <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, items: items.filter((x) => x.id !== it.id) })}>
              <Trash2 size={12} />
            </button>
          </div>
          <input className="sw-input" style={{ marginBottom: 6 }} placeholder="Tên thẻ" value={it.title} onChange={(e) => patchItem(it.id, { title: e.target.value })} />
          <input className="sw-input" style={{ marginBottom: 6 }} placeholder="Phụ đề ngắn" value={it.subtitle} onChange={(e) => patchItem(it.id, { subtitle: e.target.value })} />
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <input className="sw-input" style={{ flex: 1 }} placeholder="Huy hiệu góc (VD: S-tier)" value={it.badge ?? ''} onChange={(e) => patchItem(it.id, { badge: e.target.value })} />
            <select className="sw-select" style={{ width: 110 }} value={it.badgeTone ?? 'gold'} onChange={(e) => patchItem(it.id, { badgeTone: e.target.value as CardGridItem['badgeTone'] })}>
              <option value="gold">Vàng</option>
              <option value="teal">Xanh ngọc</option>
              <option value="sage">Xanh lá</option>
              <option value="red">Đỏ</option>
              <option value="brown">Nâu</option>
            </select>
          </div>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <input className="sw-input" style={{ flex: 1 }} placeholder="URL ảnh (hoặc bấm Tải ảnh)" value={it.imageUrl ?? ''} onChange={(e) => patchItem(it.id, { imageUrl: e.target.value })} />
            <label className="sw-btn sw-btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={12} /> {uploadingId === it.id ? '...' : 'Tải'}
              <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void handleUpload(it.id, e.target.files[0])} />
            </label>
          </div>
          <input
            className="sw-input"
            style={{ marginBottom: 6 }}
            placeholder="Tags lọc (cách nhau dấu phẩy)"
            value={(it.tags ?? []).join(', ')}
            onChange={(e) => patchItem(it.id, { tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
          />
          <textarea
            className="sw-textarea"
            style={{ minHeight: 68, marginBottom: 6 }}
            placeholder="Mô tả chi tiết (hiển thị trong panel bên phải)"
            value={it.description}
            onChange={(e) => patchItem(it.id, { description: e.target.value })}
          />
          <textarea
            className="sw-textarea"
            style={{ minHeight: 56, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
            placeholder="Thông số (mỗi dòng dạng Nhãn: Giá trị)"
            value={(it.stats ?? []).map((s) => `${s.label}: ${s.value}`).join('\n')}
            onChange={(e) => patchItem(it.id, {
              stats: e.target.value.split('\n').map((ln) => {
                const i = ln.indexOf(':');
                if (i < 0) return null;
                return { label: ln.slice(0, i).trim(), value: ln.slice(i + 1).trim() };
              }).filter((x): x is { label: string; value: string } => Boolean(x && x.label)),
            })}
          />
        </div>
      ))}
    </>
  );
}

function DataTableEditor({ data, onChange }: { data: DataTableData; onChange: (d: DataTableData) => void }) {
  const cols = data.columns ?? [];
  const rows = data.rows ?? [];
  const [pasteBox, setPasteBox] = useState('');

  const handleImportTsv = () => {
    const lines = pasteBox.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length === 0) return;
    const matrix = lines.map((ln) => ln.split('\t'));
    const hdr = matrix[0];
    const newCols = hdr.map((label, i) => ({ id: `c${i + 1}`, label: label.trim() || `Cột ${i + 1}`, type: 'text' as const }));
    const newRows = matrix.slice(1).map((cells) => ({
      id: genId('row'),
      cells: Object.fromEntries(newCols.map((c, i) => [c.id, (cells[i] ?? '').trim()])),
    }));
    onChange({ ...data, columns: newCols, rows: newRows });
    setPasteBox('');
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Dán nhanh TSV từ Google Sheet (dòng đầu là tiêu đề cột)</label>
        <textarea className="sw-textarea" style={{ minHeight: 74, fontFamily: 'var(--font-mono)', fontSize: 11.5 }} value={pasteBox} onChange={(e) => setPasteBox(e.target.value)} placeholder="Tên\tLoại\tGhi chú" />
        <button type="button" className="sw-btn sw-btn-sm" style={{ marginTop: 6 }} onClick={handleImportTsv} disabled={!pasteBox.trim()}>
          Nhập từ TSV
        </button>
      </div>

      <div className="sw-between" style={{ marginBottom: 6 }}>
        <label className="sw-label" style={{ margin: 0 }}>Cột ({cols.length})</label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ ...data, columns: [...cols, { id: genId('col'), label: 'Cột mới', type: 'text' }] })}>
          <Plus size={12} /> Cột
        </button>
      </div>
      {cols.map((c) => (
        <div key={c.id} className="sw-row" style={{ marginBottom: 6 }}>
          <input className="sw-input" style={{ flex: 1 }} value={c.label} onChange={(e) => onChange({ ...data, columns: cols.map((x) => x.id === c.id ? { ...x, label: e.target.value } : x) })} />
          <select className="sw-select" style={{ width: 92 }} value={c.type} onChange={(e) => onChange({ ...data, columns: cols.map((x) => x.id === c.id ? { ...x, type: e.target.value as 'text' | 'number' | 'badge' | 'image' } : x) })}>
            <option value="text">Chữ</option>
            <option value="number">Số</option>
            <option value="badge">Badge</option>
            <option value="image">Ảnh</option>
          </select>
          <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, columns: cols.filter((x) => x.id !== c.id) })}><Trash2 size={12} /></button>
        </div>
      ))}

      <div className="sw-between" style={{ margin: '10px 0 6px' }}>
        <label className="sw-label" style={{ margin: 0 }}>Dòng ({rows.length})</label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ ...data, rows: [...rows, { id: genId('row'), cells: {} }] })}>
          <Plus size={12} /> Dòng
        </button>
      </div>
      {rows.slice(0, 40).map((r, idx) => (
        <div key={r.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8, marginBottom: 6 }}>
          <div className="sw-between" style={{ marginBottom: 4 }}>
            <span className="sw-muted">Dòng #{idx + 1}</span>
            <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, rows: rows.filter((x) => x.id !== r.id) })}><Trash2 size={12} /></button>
          </div>
          {cols.map((c) => (
            <input
              key={c.id}
              className="sw-input"
              style={{ marginBottom: 4 }}
              placeholder={c.label}
              value={r.cells?.[c.id] ?? ''}
              onChange={(e) => onChange({
                ...data,
                rows: rows.map((x) => x.id === r.id ? { ...x, cells: { ...x.cells, [c.id]: e.target.value } } : x),
              })}
            />
          ))}
        </div>
      ))}
      {rows.length > 40 && <div className="sw-muted">Đang hiển thị 40 dòng đầu trong panel sửa (tổng {rows.length} dòng). Dùng TSV để nhập/sửa bảng lớn.</div>}
    </>
  );
}

function ChecklistEditor({ data, onChange }: { data: ChecklistData; onChange: (d: ChecklistData) => void }) {
  const items = data.items ?? [];
  return (
    <>
      <div className="sw-between" style={{ marginBottom: 8 }}>
        <label className="sw-label" style={{ margin: 0 }}>Danh sách mục ({items.length})</label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ items: [...items, { id: genId('chk'), label: 'Mục mới', note: '' }] })}>
          <Plus size={12} /> Thêm
        </button>
      </div>
      {items.map((it) => (
        <div key={it.id} className="sw-row" style={{ marginBottom: 6 }}>
          <input className="sw-input" style={{ flex: 1 }} value={it.label} onChange={(e) => onChange({ items: items.map((x) => x.id === it.id ? { ...x, label: e.target.value } : x) })} />
          <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ items: items.filter((x) => x.id !== it.id) })}><Trash2 size={12} /></button>
        </div>
      ))}
    </>
  );
}

function TabsEditor({ data, onChange }: { data: TabsAccordionData; onChange: (d: TabsAccordionData) => void }) {
  const items = data.items ?? [];
  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Chế độ hiển thị</label>
        <select className="sw-select" value={data.mode ?? 'tabs'} onChange={(e) => onChange({ ...data, mode: e.target.value as 'tabs' | 'accordion' })}>
          <option value="tabs">Tabs ngang</option>
          <option value="accordion">Accordion đóng/mở</option>
        </select>
      </div>
      <div className="sw-between" style={{ marginBottom: 8 }}>
        <label className="sw-label" style={{ margin: 0 }}>Các tab / mục con ({items.length})</label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ ...data, items: [...items, { key: genId('tab'), label: `Tab ${items.length + 1}`, icon: 'folder' }] })}>
          <Plus size={12} /> Thêm tab
        </button>
      </div>
      {items.map((it) => (
        <div key={it.key} className="sw-row" style={{ marginBottom: 6 }}>
          <input className="sw-input" style={{ flex: 1 }} value={it.label} onChange={(e) => onChange({ ...data, items: items.map((x) => x.key === it.key ? { ...x, label: e.target.value } : x) })} />
          <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, items: items.filter((x) => x.key !== it.key) })}><Trash2 size={12} /></button>
        </div>
      ))}
    </>
  );
}

function GalleryEditor({
  data,
  sessionToken,
  onToast,
  onChange,
}: {
  data: GalleryData;
  sessionToken: string | null;
  onToast: (m: string, isErr?: boolean) => void;
  onChange: (d: GalleryData) => void;
}) {
  const items = data.items ?? [];
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (file: File) => {
    if (!sessionToken) {
      onToast('Cần đăng nhập mã để tải ảnh lên Storage.', true);
      return;
    }
    setUploading(true);
    try {
      const res = await uploadWikiImage(sessionToken, file);
      onChange({ ...data, items: [...items, { id: genId('img'), url: res.url, storagePath: res.path, caption: '' }] });
      onToast('Đã tải ảnh lên Supabase Storage.');
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Số cột</label>
        <select className="sw-select" value={data.columns ?? 3} onChange={(e) => onChange({ ...data, columns: Number(e.target.value) as 2 | 3 | 4 })}>
          <option value={2}>2 cột</option>
          <option value={3}>3 cột</option>
          <option value={4}>4 cột</option>
        </select>
      </div>
      <div className="sw-row" style={{ marginBottom: 10 }}>
        <label className="sw-btn sw-btn-primary sw-btn-sm" style={{ cursor: 'pointer' }}>
          <Upload size={13} /> {uploading ? 'Đang tải...' : 'Tải ảnh lên'}
          <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void handleUpload(e.target.files[0])} />
        </label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ ...data, items: [...items, { id: genId('img'), url: '', caption: '' }] })}>
          <Plus size={13} /> Dán URL
        </button>
      </div>
      {items.map((it) => (
        <div key={it.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8, marginBottom: 8 }}>
          <div className="sw-row" style={{ marginBottom: 4 }}>
            <input className="sw-input" style={{ flex: 1 }} placeholder="https://..." value={it.url} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, url: e.target.value } : x) })} />
            <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, items: items.filter((x) => x.id !== it.id) })}><Trash2 size={12} /></button>
          </div>
          <input className="sw-input" placeholder="Chú thích ảnh" value={it.caption} onChange={(e) => onChange({ ...data, items: items.map((x) => x.id === it.id ? { ...x, caption: e.target.value } : x) })} />
        </div>
      ))}
    </>
  );
}

function CompareEditor({ data, onChange }: { data: CompareData; onChange: (d: CompareData) => void }) {
  const rows = data.rows ?? [];
  return (
    <>
      <div className="sw-row" style={{ marginBottom: 8 }}>
        <input className="sw-input" style={{ flex: 1 }} placeholder="Tiêu đề cột A" value={data.leftTitle ?? ''} onChange={(e) => onChange({ ...data, leftTitle: e.target.value })} />
        <input className="sw-input" style={{ flex: 1 }} placeholder="Tiêu đề cột B" value={data.rightTitle ?? ''} onChange={(e) => onChange({ ...data, rightTitle: e.target.value })} />
      </div>
      <div className="sw-between" style={{ marginBottom: 8 }}>
        <label className="sw-label" style={{ margin: 0 }}>Tiêu chí ({rows.length})</label>
        <button type="button" className="sw-btn sw-btn-sm" onClick={() => onChange({ ...data, rows: [...rows, { id: genId('cmp'), label: 'Tiêu chí mới', left: '', right: '' }] })}>
          <Plus size={12} /> Thêm dòng
        </button>
      </div>
      {rows.map((r) => (
        <div key={r.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 8, marginBottom: 6 }}>
          <div className="sw-row" style={{ marginBottom: 4 }}>
            <input className="sw-input" style={{ flex: 1 }} placeholder="Tiêu chí" value={r.label} onChange={(e) => onChange({ ...data, rows: rows.map((x) => x.id === r.id ? { ...x, label: e.target.value } : x) })} />
            <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={() => onChange({ ...data, rows: rows.filter((x) => x.id !== r.id) })}><Trash2 size={12} /></button>
          </div>
          <div className="sw-row">
            <input className="sw-input" style={{ flex: 1 }} placeholder="Giá trị A" value={r.left} onChange={(e) => onChange({ ...data, rows: rows.map((x) => x.id === r.id ? { ...x, left: e.target.value } : x) })} />
            <input className="sw-input" style={{ flex: 1 }} placeholder="Giá trị B" value={r.right} onChange={(e) => onChange({ ...data, rows: rows.map((x) => x.id === r.id ? { ...x, right: e.target.value } : x) })} />
          </div>
        </div>
      ))}
    </>
  );
}

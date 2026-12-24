import { useEffect, useState } from 'react';
import { ExternalLink, Plus, Settings2, Table2, Trash2, Upload } from 'lucide-react';
import type {
  CalloutData,
  CardGridData,
  CharacterModelData,
  ChecklistData,
  CompareData,
  CustomFieldDef,
  DataTableData,
  FilterBarData,
  GalleryData,
  MarkdownData,
  MonsterModelData,
  NavTilesData,
  PetModelData,
  SkinOverrideMeta,
  TabsAccordionData,
  WikiBlock,
  WikiPage,
} from '../../types/wiki';
import { genId } from '../../lib/storage';
import {
  mergeCardItems,
  mergeGalleryItems,
  parseCardItemsJson,
  parseGalleryItemsJson,
} from '../../lib/jsonImport';
import { uploadWikiImage } from '../../lib/wikiClient';
import { SchemaModal } from './SchemaModal';
import { loadHero01Manifest, type Hero01Manifest } from '../blocks/CharacterModelBlock';
import { loadPetManifest, type PetManifest } from '../blocks/PetModelBlock';
import { loadMonsterManifest, type MonsterManifest } from '../blocks/MonsterModelBlock';

export function BlockEditorPanel({
  block,
  pages,
  sessionToken,
  onSave,
  onCancel,
  onOpenItemEditor,
  onOpenBulkEditor,
  onToast,
}: {
  block: WikiBlock;
  pages: WikiPage[];
  sessionToken: string | null;
  onSave: (next: WikiBlock) => Promise<void>;
  onCancel: () => void;
  onOpenItemEditor: (blockId: string, itemId: string | null) => void;
  onOpenBulkEditor: () => void;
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
          blockId={block.id}
          blockTitle={title || 'Lưới thẻ'}
          data={data as unknown as CardGridData}
          onOpenItemEditor={onOpenItemEditor}
          onOpenBulkEditor={onOpenBulkEditor}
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
      {block.type === 'character-model' && (
        <CharacterModelEditor
          data={data as unknown as CharacterModelData}
          onChange={(d) => setData(d as unknown as Record<string, unknown>)}
        />
      )}
      {block.type === 'pet-model' && (
        <PetModelEditor
          data={data as unknown as PetModelData}
          onChange={(d) => setData(d as unknown as Record<string, unknown>)}
        />
      )}
      {block.type === 'monster-model' && (
        <MonsterModelEditor
          data={data as unknown as MonsterModelData}
          onChange={(d) => setData(d as unknown as Record<string, unknown>)}
        />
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
          <option value="info">Thông tin</option>
          <option value="tip">Mẹo</option>
          <option value="warning">Lưu ý</option>
          <option value="important">Quan trọng</option>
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
  blockId,
  blockTitle,
  data,
  onOpenItemEditor,
  onOpenBulkEditor,
  onToast,
  onChange,
}: {
  blockId: string;
  blockTitle: string;
  data: CardGridData;
  onOpenItemEditor: (blockId: string, itemId: string | null) => void;
  onOpenBulkEditor: () => void;
  onToast: (msg: string, isErr?: boolean) => void;
  onChange: (d: CardGridData) => void;
}) {
  const items = data.items ?? [];
  const schema = data.fieldSchema ?? [];
  const [showSchema, setShowSchema] = useState(false);

  const handleSaveSchema = async (nextSchema: CustomFieldDef[]) => {
    onChange({ ...data, fieldSchema: nextSchema });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const incoming = parseCardItemsJson(text);
      const { merged, added, skipped } = mergeCardItems(items, incoming);
      if (added === 0) {
        onToast(`Không có mục mới nào được thêm (đã bỏ qua ${skipped} mục trùng).`);
        return;
      }
      if (!window.confirm(`Xác nhận nhập ${added} mục mới từ "${file.name}" vào khối "${blockTitle}" (bỏ qua ${skipped} mục trùng)?`)) {
        return;
      }
      onChange({ ...data, items: merged });
      onToast(`Đã thêm ${added} mục (bỏ qua ${skipped} mục trùng). Bấm "Lưu khối" để áp dụng.`);
    } catch (err) {
      onToast(`Lỗi nhập JSON: ${(err as Error).message}`, true);
    }
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Cỡ ô hiển thị</label>
        <select
          className="sw-select"
          value={data.tileSize ?? 'icon'}
          onChange={(e) => onChange({ ...data, tileSize: e.target.value as CardGridData['tileSize'] })}
        >
          <option value="icon">Ô icon gọn 68×68</option>
          <option value="compact">Nhỏ gọn 92px</option>
          <option value="normal">Vừa 126px</option>
          <option value="wide">Rộng 204px (có phụ đề)</option>
        </select>
      </div>

      <label className="sw-row" style={{ fontSize: 13, marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={data.showLabels ?? (data.tileSize !== 'icon')}
          onChange={(e) => onChange({ ...data, showLabels: e.target.checked })}
        />
        Hiện tên dưới icon (không áp dụng cỡ ô icon 68px)
      </label>

      <label className="sw-check-row" style={{ fontSize: 13, marginBottom: 14 }}>
        <input
          type="checkbox"
          checked={Boolean(data.dimUnchecked)}
          onChange={(e) => onChange({ ...data, dimUnchecked: e.target.checked })}
        />
        <span>Làm mờ nhẹ ô chưa đánh dấu</span>
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
        <button type="button" className="sw-btn sw-btn-primary" onClick={() => onOpenItemEditor(blockId, null)}>
          <Plus size={14} /> Thêm vật phẩm mới (mở trang sửa riêng)
        </button>
        <label className="sw-btn" style={{ cursor: 'pointer', justifyContent: 'center' }}>
          <Upload size={14} /> Nhập JSON (thêm/gộp)
          <input
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleImportJson(f);
            }}
          />
        </label>
        <button type="button" className="sw-btn" onClick={() => setShowSchema(true)}>
          <Settings2 size={14} /> Tùy chỉnh trường / Schema ({schema.length})
        </button>
        <button type="button" className="sw-btn" onClick={onOpenBulkEditor}>
          <Table2 size={14} /> Mở Bulk Editor (dán TSV / sửa hàng loạt)
        </button>
      </div>

      <div className="sw-label">Danh sách nhanh ({items.length} vật phẩm)</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 260, overflowY: 'auto' }}>
        {items.length === 0 ? (
          <div className="sw-muted">Chưa có vật phẩm nào. Bấm "+ Thêm vật phẩm mới" ở trên.</div>
        ) : (
          items.map((it) => (
            <div
              key={it.id}
              className="sw-between"
              style={{ padding: '6px 8px', borderRadius: 8, background: 'var(--surface-tile)', border: '1px solid var(--border)' }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 190 }}>
                {it.title}
              </span>
              <div className="sw-row" style={{ gap: 4 }}>
                <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Sửa chi tiết" onClick={() => onOpenItemEditor(blockId, it.id)}>
                  <ExternalLink size={12} />
                </button>
                <button
                  type="button"
                  className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm"
                  title="Xóa"
                  onClick={() => onChange({ ...data, items: items.filter((x) => x.id !== it.id) })}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showSchema && (
        <SchemaModal
          blockTitle={blockTitle}
          initialSchema={schema}
          onClose={() => setShowSchema(false)}
          onSave={handleSaveSchema}
        />
      )}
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

export function GalleryEditor({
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

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const incoming = parseGalleryItemsJson(text);
      const { merged, added, skipped } = mergeGalleryItems(items, incoming);
      if (added === 0) {
        onToast(`Không có ảnh mới nào được thêm (đã bỏ qua ${skipped} ảnh trùng).`);
        return;
      }
      onChange({ ...data, items: merged });
      onToast(`Đã thêm ${added} ảnh (bỏ qua ${skipped} ảnh trùng). Bấm "Lưu khối" để áp dụng.`);
    } catch (err) {
      onToast(`Lỗi nhập JSON: ${(err as Error).message}`, true);
    }
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Số cột</label>
        <select className="sw-select" value={data.columns ?? 3} onChange={(e) => onChange({ ...data, columns: Number(e.target.value) as 1 | 2 | 3 | 4 })}>
          <option value={1}>1 cột (Ảnh minh họa Full khung)</option>
          <option value={2}>2 cột</option>
          <option value={3}>3 cột</option>
          <option value={4}>4 cột</option>
        </select>
      </div>
      <div className="sw-row" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        <label className="sw-btn sw-btn-primary sw-btn-sm" style={{ cursor: 'pointer' }}>
          <Upload size={13} /> {uploading ? 'Đang tải...' : 'Tải ảnh lên'}
          <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void handleUpload(e.target.files[0])} />
        </label>
        <label className="sw-btn sw-btn-sm" style={{ cursor: 'pointer' }}>
          <Upload size={13} /> Nhập JSON (thêm/gộp)
          <input
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleImportJson(f);
            }}
          />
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

export function CharacterModelEditor({
  data,
  onChange,
}: {
  data: CharacterModelData;
  onChange: (d: CharacterModelData) => void;
}) {
  const [manifest, setManifest] = useState<Hero01Manifest | null>(null);
  const [ovTab, setOvTab] = useState<'skin' | 'weapon' | 'anim'>('skin');

  useEffect(() => {
    let active = true;
    loadHero01Manifest()
      .then((m) => { if (active) setManifest(m); })
      .catch(() => { /* fallback to plain inputs */ });
    return () => { active = false; };
  }, []);

  const skinOv = data.skinOverrides ?? {};
  const weaponOv = data.weaponOverrides ?? {};
  const animOv = data.animOverrides ?? {};

  const patchOverride = (kind: 'skin' | 'weapon' | 'anim', id: string, p: Partial<SkinOverrideMeta>) => {
    if (kind === 'skin') {
      onChange({ ...data, skinOverrides: { ...skinOv, [id]: { ...(skinOv[id] ?? {}), ...p } } });
    } else if (kind === 'weapon') {
      onChange({ ...data, weaponOverrides: { ...weaponOv, [id]: { ...(weaponOv[id] ?? {}), ...p } } });
    } else {
      onChange({ ...data, animOverrides: { ...animOv, [id]: { ...(animOv[id] ?? {}), ...p } } });
    }
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Bố cục hiển thị</label>
        <select
          className="sw-select"
          value={data.layoutMode ?? 'wardrobe'}
          onChange={(e) => onChange({ ...data, layoutMode: e.target.value as 'wardrobe' | 'compact' })}
        >
          <option value="wardrobe">Tủ đồ đầy đủ</option>
          <option value="compact">Thu gọn</option>
        </select>
      </div>

      <div className="sw-field">
        <label className="sw-label">Skin mặc định</label>
        {manifest ? (
          <select className="sw-select" value={data.defaultSkin || 'a1'} onChange={(e) => onChange({ ...data, defaultSkin: e.target.value })}>
            {manifest.bodySkins.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultSkin || 'a1'} onChange={(e) => onChange({ ...data, defaultSkin: e.target.value })} placeholder="a1 / asuna" />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Vũ khí mặc định</label>
        {manifest ? (
          <select className="sw-select" value={data.defaultWeapon || 'weapon/weapon1'} onChange={(e) => onChange({ ...data, defaultWeapon: e.target.value })}>
            <option value="none">Không cầm vũ khí</option>
            {manifest.weaponSkins.map((w) => (
              <option key={w.id} value={w.id}>{w.name} ({w.id})</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultWeapon || 'weapon/weapon1'} onChange={(e) => onChange({ ...data, defaultWeapon: e.target.value })} placeholder="weapon/weapon23" />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Animation mặc định</label>
        {manifest ? (
          <select className="sw-select" value={data.defaultAnim || 'idle_outdoor'} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })}>
            {manifest.animations.map((a) => (
              <option key={a.name} value={a.name}>{a.name} ({a.group})</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultAnim || 'idle_outdoor'} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })} placeholder="idle_outdoor" />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Chiều cao sân khấu (px)</label>
        <input
          type="number"
          className="sw-input"
          min={280}
          max={720}
          step={20}
          value={data.stageHeight ?? 460}
          onChange={(e) => onChange({ ...data, stageHeight: Number(e.target.value) || 460 })}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, fontSize: 13 }}>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.autoPlay !== false} onChange={(e) => onChange({ ...data, autoPlay: e.target.checked })} />
          <span>Tự chạy animation khi mở trang</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showControlsByDefault !== false} onChange={(e) => onChange({ ...data, showControlsByDefault: e.target.checked })} />
          <span>Mặc định hiện thanh tốc độ &amp; điều khiển</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showPickerByDefault !== false} onChange={(e) => onChange({ ...data, showPickerByDefault: e.target.checked })} />
          <span>Mặc định hiện bảng chọn (Skin / Vũ khí / Animation)</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={Boolean(data.onlyModel)} onChange={(e) => onChange({ ...data, onlyModel: e.target.checked })} />
          <span>Chỉ hiển thị mỗi model (ẩn toàn bộ nút &amp; bảng chọn)</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showModItems !== false} onChange={(e) => onChange({ ...data, showModItems: e.target.checked })} />
          <span>Hiện skin &amp; vũ khí mod</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={Boolean(data.showDouyin)} onChange={(e) => onChange({ ...data, showDouyin: e.target.checked })} />
          <span>Hiện biến thể _douyin</span>
        </label>
      </div>

      {manifest && (
        <div>
          <div className="sw-between" style={{ marginBottom: 6 }}>
            <label className="sw-label" style={{ margin: 0 }}>Tùy biến tên / ghi chú / ẩn mục</label>
            <div className="sw-row" style={{ gap: 4 }}>
              <button type="button" className={`sw-chip ${ovTab === 'skin' ? 'is-active' : ''}`} onClick={() => setOvTab('skin')}>Skin</button>
              <button type="button" className={`sw-chip ${ovTab === 'weapon' ? 'is-active' : ''}`} onClick={() => setOvTab('weapon')}>Vũ khí</button>
              <button type="button" className={`sw-chip ${ovTab === 'anim' ? 'is-active' : ''}`} onClick={() => setOvTab('anim')}>Animation</button>
            </div>
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(ovTab === 'skin'
              ? manifest.bodySkins.map((s) => ({ key: s.id, defaultName: s.name, hasSource: true }))
              : ovTab === 'weapon'
                ? manifest.weaponSkins.map((w) => ({ key: w.id, defaultName: w.name, hasSource: true }))
                : manifest.animations.map((a) => ({ key: a.name, defaultName: a.name, hasSource: false }))
            ).map((item) => {
              const cur = (ovTab === 'skin' ? skinOv[item.key] : ovTab === 'weapon' ? weaponOv[item.key] : animOv[item.key]) ?? {};
              return (
                <div key={item.key} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 7, background: 'var(--surface-tile)' }}>
                  <div className="sw-between" style={{ marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{item.key}</span>
                    <label className="sw-check-row" style={{ fontSize: 11.5 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(cur.hidden)}
                        onChange={(e) => patchOverride(ovTab, item.key, { hidden: e.target.checked })}
                      />
                      <span>Ẩn</span>
                    </label>
                  </div>
                  <input
                    className="sw-input"
                    style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }}
                    placeholder={`Tên hiển thị (${item.defaultName})`}
                    value={cur.displayName ?? ''}
                    onChange={(e) => patchOverride(ovTab, item.key, { displayName: e.target.value })}
                  />
                  {item.hasSource && (
                    <input
                      className="sw-input"
                      style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }}
                      placeholder="Nguồn / cách nhận"
                      value={cur.source ?? ''}
                      onChange={(e) => patchOverride(ovTab, item.key, { source: e.target.value })}
                    />
                  )}
                  <input
                    className="sw-input"
                    style={{ padding: '4px 7px', fontSize: 12 }}
                    placeholder={item.hasSource ? 'Ghi chú / buff' : 'Ghi chú hành động'}
                    value={cur.note ?? ''}
                    onChange={(e) => patchOverride(ovTab, item.key, { note: e.target.value })}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export function PetModelEditor({
  data,
  onChange,
}: {
  data: PetModelData;
  onChange: (d: PetModelData) => void;
}) {
  const [manifest, setManifest] = useState<PetManifest | null>(null);
  const [ovTab, setOvTab] = useState<'pet' | 'anim'>('pet');

  useEffect(() => {
    let active = true;
    loadPetManifest()
      .then((m) => { if (active) setManifest(m); })
      .catch(() => { /* ignore */ });
    return () => { active = false; };
  }, []);

  const petOv = data.petOverrides ?? {};
  const animOv = data.animOverrides ?? {};

  const patchOverride = (kind: 'pet' | 'anim', id: string, p: Partial<SkinOverrideMeta>) => {
    if (kind === 'pet') {
      onChange({ ...data, petOverrides: { ...petOv, [id]: { ...(petOv[id] ?? {}), ...p } } });
    } else {
      onChange({ ...data, animOverrides: { ...animOv, [id]: { ...(animOv[id] ?? {}), ...p } } });
    }
  };

  const allAnims = Array.from(
    new Map(
      Object.values(manifest?.bundles ?? {})
        .flatMap((b) => b.animations)
        .map((a) => [a.name, a])
    ).values()
  );

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Bố cục hiển thị</label>
        <select
          className="sw-select"
          value={data.layoutMode ?? 'wardrobe'}
          onChange={(e) => onChange({ ...data, layoutMode: e.target.value as 'wardrobe' | 'compact' })}
        >
          <option value="wardrobe">Đầy đủ (Lưới icon &amp; Animation)</option>
          <option value="compact">Thu gọn (Dropdown nhanh)</option>
        </select>
      </div>

      <div className="sw-field">
        <label className="sw-label">Pet mặc định</label>
        {manifest ? (
          <select className="sw-select" value={data.defaultPet || 'assist_1'} onChange={(e) => onChange({ ...data, defaultPet: e.target.value })}>
            {manifest.pets.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.groupLabel})</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultPet || 'assist_1'} onChange={(e) => onChange({ ...data, defaultPet: e.target.value })} />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Animation mặc định</label>
        {allAnims.length > 0 ? (
          <select className="sw-select" value={data.defaultAnim || 'idle'} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })}>
            {allAnims.map((a) => (
              <option key={a.name} value={a.name}>{a.name} ({a.group})</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultAnim || 'idle'} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })} />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Chiều cao sân khấu (px)</label>
        <input
          type="number"
          className="sw-input"
          min={280}
          max={720}
          step={20}
          value={data.stageHeight ?? 440}
          onChange={(e) => onChange({ ...data, stageHeight: Number(e.target.value) || 440 })}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, fontSize: 13 }}>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.autoPlay !== false} onChange={(e) => onChange({ ...data, autoPlay: e.target.checked })} />
          <span>Tự chạy animation khi mở trang</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showControlsByDefault !== false} onChange={(e) => onChange({ ...data, showControlsByDefault: e.target.checked })} />
          <span>Mặc định hiện thanh tốc độ &amp; điều khiển</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showPickerByDefault !== false} onChange={(e) => onChange({ ...data, showPickerByDefault: e.target.checked })} />
          <span>Mặc định hiện bảng chọn (Pet / Animation)</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={Boolean(data.onlyModel)} onChange={(e) => onChange({ ...data, onlyModel: e.target.checked })} />
          <span>Chỉ hiển thị mỗi model (ẩn toàn bộ nút &amp; bảng chọn)</span>
        </label>
      </div>

      {manifest && (
        <div>
          <div className="sw-between" style={{ marginBottom: 6 }}>
            <label className="sw-label" style={{ margin: 0 }}>Tùy biến tên / ghi chú / ẩn mục</label>
            <div className="sw-row" style={{ gap: 4 }}>
              <button type="button" className={`sw-chip ${ovTab === 'pet' ? 'is-active' : ''}`} onClick={() => setOvTab('pet')}>Pet</button>
              <button type="button" className={`sw-chip ${ovTab === 'anim' ? 'is-active' : ''}`} onClick={() => setOvTab('anim')}>Animation</button>
            </div>
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(ovTab === 'pet'
              ? manifest.pets.map((p) => ({ key: p.id, defaultName: p.name, hasSource: true }))
              : allAnims.map((a) => ({ key: a.name, defaultName: a.name, hasSource: false }))
            ).map((item) => {
              const cur = (ovTab === 'pet' ? petOv[item.key] : animOv[item.key]) ?? {};
              return (
                <div key={item.key} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 7, background: 'var(--surface-tile)' }}>
                  <div className="sw-between" style={{ marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{item.key}</span>
                    <label className="sw-check-row" style={{ fontSize: 11.5 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(cur.hidden)}
                        onChange={(e) => patchOverride(ovTab, item.key, { hidden: e.target.checked })}
                      />
                      <span>Ẩn</span>
                    </label>
                  </div>
                  <input
                    className="sw-input"
                    style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }}
                    placeholder={`Tên hiển thị (${item.defaultName})`}
                    value={cur.displayName ?? ''}
                    onChange={(e) => patchOverride(ovTab, item.key, { displayName: e.target.value })}
                  />
                  {item.hasSource && (
                    <input
                      className="sw-input"
                      style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }}
                      placeholder="Nguồn / cách nhận"
                      value={cur.source ?? ''}
                      onChange={(e) => patchOverride(ovTab, item.key, { source: e.target.value })}
                    />
                  )}
                  <input
                    className="sw-input"
                    style={{ padding: '4px 7px', fontSize: 12 }}
                    placeholder={item.hasSource ? 'Mô tả kỹ năng / ghi chú' : 'Ghi chú hành động'}
                    value={cur.note ?? ''}
                    onChange={(e) => patchOverride(ovTab, item.key, { note: e.target.value })}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export function MonsterModelEditor({
  data,
  onChange,
}: {
  data: MonsterModelData;
  onChange: (d: MonsterModelData) => void;
}) {
  const [manifest, setManifest] = useState<MonsterManifest | null>(null);
  const [ovTab, setOvTab] = useState<'info' | 'form' | 'anim'>('info');

  useEffect(() => {
    let active = true;
    loadMonsterManifest()
      .then((m) => { if (active) setManifest(m); })
      .catch(() => { /* ignore */ });
    return () => { active = false; };
  }, []);

  const monster = manifest?.monsters.find((m) => m.id === data.monsterId) ?? manifest?.monsters[0] ?? null;
  const mOv = data.monsterOverride ?? {};
  const formOv = data.formOverrides ?? {};
  const animOv = data.animOverrides ?? {};

  const patchForm = (id: string, p: Partial<SkinOverrideMeta>) => {
    onChange({ ...data, formOverrides: { ...formOv, [id]: { ...(formOv[id] ?? {}), ...p } } });
  };
  const patchAnim = (id: string, p: Partial<SkinOverrideMeta>) => {
    onChange({ ...data, animOverrides: { ...animOv, [id]: { ...(animOv[id] ?? {}), ...p } } });
  };

  return (
    <>
      <div className="sw-field">
        <label className="sw-label">Chọn loại quái ban đầu</label>
        {manifest ? (
          <select
            className="sw-select"
            value={data.monsterId || 'base_tank'}
            onChange={(e) => {
              const nextM = manifest.monsters.find((m) => m.id === e.target.value);
              onChange({
                ...data,
                monsterId: e.target.value,
                defaultForm: nextM?.defaultForm || 'default',
                defaultAnim: nextM?.defaultAnim || 'idle',
              });
            }}
          >
            {manifest.monsters.map((m) => (
              <option key={m.id} value={m.id}>
                [{m.tierLabel}] {m.name} ({m.id})
              </option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.monsterId || 'base_tank'} onChange={(e) => onChange({ ...data, monsterId: e.target.value })} />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Dạng mặc định</label>
        {monster && monster.skins.length > 0 ? (
          <select className="sw-select" value={data.defaultForm || monster.defaultForm} onChange={(e) => onChange({ ...data, defaultForm: e.target.value })}>
            {monster.skins.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultForm || 'default'} onChange={(e) => onChange({ ...data, defaultForm: e.target.value })} placeholder="VD: a1, a2, default" />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Animation mặc định</label>
        {monster && monster.animations.length > 0 ? (
          <select className="sw-select" value={data.defaultAnim || monster.defaultAnim} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })}>
            {monster.animations.map((a) => (
              <option key={a.name} value={a.name}>{a.name}</option>
            ))}
          </select>
        ) : (
          <input className="sw-input" value={data.defaultAnim || 'idle'} onChange={(e) => onChange({ ...data, defaultAnim: e.target.value })} placeholder="idle / walk / attack_1" />
        )}
      </div>

      <div className="sw-field">
        <label className="sw-label">Chiều cao sân khấu (px)</label>
        <input
          type="number"
          className="sw-input"
          min={260}
          max={720}
          step={20}
          value={data.stageHeight ?? 420}
          onChange={(e) => onChange({ ...data, stageHeight: Number(e.target.value) || 420 })}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, fontSize: 13 }}>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.autoPlay !== false} onChange={(e) => onChange({ ...data, autoPlay: e.target.checked })} />
          <span>Tự chạy animation khi mở trang</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={data.showControlsByDefault !== false} onChange={(e) => onChange({ ...data, showControlsByDefault: e.target.checked })} />
          <span>Mặc định hiện thanh tốc độ &amp; điều khiển</span>
        </label>
        <label className="sw-check-row">
          <input type="checkbox" checked={Boolean(data.onlyModel)} onChange={(e) => onChange({ ...data, onlyModel: e.target.checked })} />
          <span>Chỉ hiển thị mỗi model (ẩn toàn bộ nút &amp; thông tin)</span>
        </label>
      </div>

      <div className="sw-between" style={{ marginBottom: 6 }}>
        <label className="sw-label" style={{ margin: 0 }}>Tùy biến thông tin quái</label>
        <div className="sw-row" style={{ gap: 4 }}>
          <button type="button" className={`sw-chip ${ovTab === 'info' ? 'is-active' : ''}`} onClick={() => setOvTab('info')}>Thông tin</button>
          <button type="button" className={`sw-chip ${ovTab === 'form' ? 'is-active' : ''}`} onClick={() => setOvTab('form')}>Dạng</button>
          <button type="button" className={`sw-chip ${ovTab === 'anim' ? 'is-active' : ''}`} onClick={() => setOvTab('anim')}>Animation</button>
        </div>
      </div>

      {ovTab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input
            className="sw-input"
            placeholder={`Tên hiển thị (${monster?.name ?? data.monsterId})`}
            value={mOv.displayName ?? ''}
            onChange={(e) => onChange({ ...data, monsterOverride: { ...mOv, displayName: e.target.value } })}
          />
          <input
            className="sw-input"
            placeholder="Khu vực / màn xuất hiện"
            value={mOv.source ?? ''}
            onChange={(e) => onChange({ ...data, monsterOverride: { ...mOv, source: e.target.value } })}
          />
          <textarea
            className="sw-textarea"
            style={{ minHeight: 70 }}
            placeholder="Ghi chú, chiêu thức, mẹo đối phó..."
            value={mOv.note ?? ''}
            onChange={(e) => onChange({ ...data, monsterOverride: { ...mOv, note: e.target.value } })}
          />
        </div>
      )}

      {ovTab === 'form' && (
        <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(monster?.skins ?? []).length === 0 ? (
            <div className="sw-muted" style={{ fontSize: 12 }}>Quái này không có danh sách dạng tĩnh (nếu có dạng runtime, xem trực tiếp trên sân khấu).</div>
          ) : (monster?.skins ?? []).map((fid) => {
            const cur = formOv[fid] ?? {};
            return (
              <div key={fid} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 7, background: 'var(--surface-tile)' }}>
                <div className="sw-between" style={{ marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{fid}</span>
                  <label className="sw-check-row" style={{ fontSize: 11.5 }}>
                    <input type="checkbox" checked={Boolean(cur.hidden)} onChange={(e) => patchForm(fid, { hidden: e.target.checked })} />
                    <span>Ẩn</span>
                  </label>
                </div>
                <input className="sw-input" style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }} placeholder={`Tên dạng (${fid.toUpperCase()})`} value={cur.displayName ?? ''} onChange={(e) => patchForm(fid, { displayName: e.target.value })} />
                <input className="sw-input" style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }} placeholder="Xuất hiện" value={cur.source ?? ''} onChange={(e) => patchForm(fid, { source: e.target.value })} />
                <input className="sw-input" style={{ padding: '4px 7px', fontSize: 12 }} placeholder="Ghi chú riêng cho dạng này" value={cur.note ?? ''} onChange={(e) => patchForm(fid, { note: e.target.value })} />
              </div>
            );
          })}
        </div>
      )}

      {ovTab === 'anim' && (
        <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(monster?.animations ?? []).length === 0 ? (
            <div className="sw-muted" style={{ fontSize: 12 }}>Danh sách animation của quái này sẽ tự nạp trực tiếp từ model Spine 4.1 khi hiển thị.</div>
          ) : (monster?.animations ?? []).map((a) => {
            const cur = animOv[a.name] ?? {};
            return (
              <div key={a.name} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 7, background: 'var(--surface-tile)' }}>
                <div className="sw-between" style={{ marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{a.name}</span>
                  <label className="sw-check-row" style={{ fontSize: 11.5 }}>
                    <input type="checkbox" checked={Boolean(cur.hidden)} onChange={(e) => patchAnim(a.name, { hidden: e.target.checked })} />
                    <span>Ẩn</span>
                  </label>
                </div>
                <input className="sw-input" style={{ marginBottom: 4, padding: '4px 7px', fontSize: 12 }} placeholder={`Tên hiển thị (${a.name})`} value={cur.displayName ?? ''} onChange={(e) => patchAnim(a.name, { displayName: e.target.value })} />
                <input className="sw-input" style={{ padding: '4px 7px', fontSize: 12 }} placeholder="Ghi chú hành động" value={cur.note ?? ''} onChange={(e) => patchAnim(a.name, { note: e.target.value })} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

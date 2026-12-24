import { useMemo, useState } from 'react';
import {
  ClipboardPaste,
  Download,
  ExternalLink,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CardGridData, CardGridItem, WikiBlock, WikiPage } from '../types/wiki';
import { genId, normalizeVi } from '../lib/storage';
import { mergeCardItems, parseCardItemsJson } from '../lib/jsonImport';

type AuditFilter = 'all' | 'no-image' | 'no-desc' | 'no-stats' | 'no-variants';

export function BulkEditorPage({
  pages,
  blocks,
  onSaveBlockItems,
  onOpenItemEditor,
  onToast,
}: {
  pages: WikiPage[];
  blocks: WikiBlock[];
  onSaveBlockItems: (block: WikiBlock, nextItems: CardGridItem[]) => Promise<void>;
  onOpenItemEditor: (blockId: string, itemId: string | null) => void;
  onToast: (msg: string, isErr?: boolean) => void;
}) {
  const cardBlocks = useMemo(() => blocks.filter((b) => b.type === 'card-grid'), [blocks]);
  const pageMap = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);

  const [selectedBlockId, setSelectedBlockId] = useState<string>(cardBlocks[0]?.id ?? '');
  const activeBlock = cardBlocks.find((b) => b.id === selectedBlockId) ?? cardBlocks[0] ?? null;

  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
  const [search, setSearch] = useState('');
  const [draftMap, setDraftMap] = useState<Record<string, CardGridItem[]>>({});
  const [tsvBox, setTsvBox] = useState('');
  const [saving, setSaving] = useState(false);

  const items: CardGridItem[] = activeBlock
    ? draftMap[activeBlock.id] ?? ((activeBlock.data as unknown as CardGridData).items ?? [])
    : [];
  const isDirty = Boolean(activeBlock && draftMap[activeBlock.id]);

  const setBlockItems = (blockId: string, next: CardGridItem[]) => {
    setDraftMap((prev) => ({ ...prev, [blockId]: next }));
  };

  const patchRow = (itemId: string, patch: Partial<CardGridItem>) => {
    if (!activeBlock) return;
    setBlockItems(activeBlock.id, items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)));
  };

  const patchCustom = (itemId: string, fieldId: string, val: string) => {
    if (!activeBlock) return;
    setBlockItems(
      activeBlock.id,
      items.map((it) =>
        it.id === itemId ? { ...it, customFields: { ...(it.customFields ?? {}), [fieldId]: val } } : it,
      ),
    );
  };

  const counts = useMemo(() => ({
    all: items.length,
    'no-image': items.filter((i) => !i.imageUrl?.trim()).length,
    'no-desc': items.filter((i) => !i.description?.trim()).length,
    'no-stats': items.filter((i) => !(i.stats?.length > 0)).length,
    'no-variants': items.filter((i) => !(i.variants && i.variants.length > 0)).length,
  }), [items]);

  const filtered = useMemo(() => {
    const q = normalizeVi(search);
    return items.filter((it) => {
      if (auditFilter === 'no-image' && it.imageUrl?.trim()) return false;
      if (auditFilter === 'no-desc' && it.description?.trim()) return false;
      if (auditFilter === 'no-stats' && it.stats?.length > 0) return false;
      if (auditFilter === 'no-variants' && it.variants && it.variants.length > 0) return false;
      if (q && !normalizeVi(`${it.title} ${it.category ?? ''} ${it.setName ?? ''} ${it.rarity ?? ''} ${it.source ?? ''}`).includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, auditFilter, search]);

  const schema = activeBlock ? ((activeBlock.data as unknown as CardGridData).fieldSchema ?? []) : [];

  const handleSave = async () => {
    if (!activeBlock || !isDirty) return;
    setSaving(true);
    try {
      await onSaveBlockItems(activeBlock, items);
      setDraftMap((prev) => {
        const copy = { ...prev };
        delete copy[activeBlock.id];
        return copy;
      });
      onToast(`Đã lưu ${items.length} vật phẩm vào "${activeBlock.title || 'Lưới thẻ'}".`);
    } finally {
      setSaving(false);
    }
  };

  const handleImportTsv = () => {
    if (!activeBlock || !tsvBox.trim()) return;
    const lines = tsvBox.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      onToast('Cần ít nhất 1 dòng tiêu đề + 1 dòng dữ liệu TSV.', true);
      return;
    }
    const headers = lines[0].split('\t').map((h) => normalizeVi(h));
    const added: CardGridItem[] = lines.slice(1).map((ln) => {
      const cells = ln.split('\t').map((c) => c.trim());
      const it: CardGridItem = {
        id: genId('itm'),
        title: '',
        subtitle: '',
        icon: 'sword',
        imageUrl: '',
        badge: '',
        badgeTone: 'gold',
        tags: [],
        description: '',
        stats: [],
        variants: [],
        customFields: {},
        trackable: true,
      };
      headers.forEach((h, i) => {
        const val = cells[i] ?? '';
        if (!val) return;
        if (h.includes('ten') || h === 'name' || h === 'title') it.title = val;
        else if (h.includes('loai') || h === 'type' || h === 'category') it.category = val;
        else if (h.includes('bo') || h.includes('nhom') || h === 'set') it.setName = val;
        else if (h.includes('hiem') || h.includes('pham chat') || h === 'rarity') it.rarity = val;
        else if (h.includes('nguon') || h.includes('source')) it.source = val;
        else if (h.includes('anh') || h.includes('image') || h.includes('url')) it.imageUrl = val;
        else if (h.includes('mo ta') || h.includes('desc') || h.includes('hieu ung')) it.description = val;
        else if (h.includes('badge') || h.includes('huy hieu')) it.badge = val;
        else if (h.includes('tag')) it.tags = val.split(',').map((s) => s.trim()).filter(Boolean);
        else {
          const cf = schema.find((f) => normalizeVi(f.label) === h || normalizeVi(f.id) === h);
          if (cf) it.customFields![cf.id] = val;
          else it.stats.push({ label: lines[0].split('\t')[i].trim(), value: val });
        }
      });
      if (!it.title) it.title = cells[0] || 'Vật phẩm mới';
      return it;
    });
    setBlockItems(activeBlock.id, [...items, ...added]);
    setTsvBox('');
    onToast(`Đã nạp ${added.length} dòng mới (bấm "Lưu thay đổi" để đẩy lên Supabase).`);
  };

  const handleExportBlockJson = () => {
    if (!activeBlock) return;
    const blob = new Blob([JSON.stringify({ blockId: activeBlock.id, title: activeBlock.title, items }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Block_${activeBlock.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBlockJson = async (file: File) => {
    if (!activeBlock) return;
    try {
      const text = await file.text();
      const incoming = parseCardItemsJson(text);
      const { merged, added, skipped } = mergeCardItems(items, incoming);
      if (added === 0) {
        onToast(`Không có mục mới nào được thêm (đã bỏ qua ${skipped} mục trùng).`);
        return;
      }
      setBlockItems(activeBlock.id, merged);
      onToast(`Đã thêm ${added} mục (bỏ qua ${skipped} mục trùng). Bấm "Lưu thay đổi" để đồng bộ.`);
    } catch (err) {
      onToast(`Lỗi nhập JSON: ${(err as Error).message}`, true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sw-page-hero" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="sw-page-title">Quản lý & Sửa hàng loạt</h1>
          <p className="sw-page-subtitle">Lọc vật phẩm thiếu ảnh/mô tả, sửa nhanh dạng bảng, dán TSV & nhập JSON gộp</p>
        </div>
        {activeBlock && (
          <div className="sw-row">
            <label className="sw-btn sw-btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} /> Nhập JSON khối
              <input
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleImportBlockJson(f);
                }}
              />
            </label>
            <button type="button" className="sw-btn sw-btn-sm" onClick={handleExportBlockJson}>
              <Download size={13} /> Xuất JSON khối
            </button>
            <button type="button" className="sw-btn sw-btn-sm" onClick={() => onOpenItemEditor(activeBlock.id, null)}>
              <Plus size={13} /> Thêm vật phẩm
            </button>
            <button type="button" className="sw-btn sw-btn-primary" disabled={!isDirty || saving} onClick={() => void handleSave()}>
              <Save size={14} /> {saving ? 'Đang lưu...' : isDirty ? 'Lưu thay đổi' : 'Đã đồng bộ'}
            </button>
          </div>
        )}
      </div>

      {cardBlocks.length === 0 ? (
        <div className="sw-glass-card sw-empty">
          Chưa có khối <strong>Lưới thẻ</strong> nào trong wiki. Hãy thêm ít nhất 1 khối ở trang Trang bị / Thẻ T.C.O / Pet trước.
        </div>
      ) : (
        <>
          <section className="sw-glass-card">
            <div className="sw-row" style={{ marginBottom: 12 }}>
              <div style={{ minWidth: 240, flex: 1 }}>
                <label className="sw-label">Chọn khối Lưới thẻ cần quản lý</label>
                <select className="sw-select" value={activeBlock?.id ?? ''} onChange={(e) => setSelectedBlockId(e.target.value)}>
                  {cardBlocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {pageMap.get(b.pageId)?.title ?? b.pageId} → {b.title || 'Lưới thẻ'} ({((b.data as unknown as CardGridData).items ?? []).length})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ minWidth: 200, flex: 1 }}>
                <label className="sw-label">Tìm nhanh trong khối</label>
                <input className="sw-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tên, bộ đồ, nguồn..." />
              </div>
            </div>

            {/* Todo Audit Filter Chips */}
            <div className="sw-row" style={{ gap: 6 }}>
              {([
                ['all', 'Tất cả'],
                ['no-image', 'Thiếu ảnh'],
                ['no-desc', 'Thiếu mô tả'],
                ['no-stats', 'Thiếu thông số'],
                ['no-variants', 'Thiếu biến thể'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`sw-chip ${auditFilter === key ? 'is-active' : ''}`}
                  onClick={() => setAuditFilter(key)}
                >
                  {label} ({counts[key]})
                </button>
              ))}
            </div>
          </section>

          <section className="sw-glass-card">
            <div className="sw-table-wrap">
              <table className="sw-table sw-bulk-table">
                <thead>
                  <tr>
                    <th>Tên</th>
                    <th>Loại</th>
                    <th>Bộ đồ</th>
                    <th>Độ hiếm</th>
                    <th>Nguồn</th>
                    <th>URL ảnh</th>
                    {schema.slice(0, 3).map((f) => <th key={f.id}>{f.label}</th>)}
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={7 + Math.min(3, schema.length)} className="sw-muted" style={{ textAlign: 'center', padding: 18 }}>Không có mục nào khớp bộ lọc.</td></tr>
                  ) : (
                    filtered.map((it) => (
                      <tr key={it.id}>
                        <td><input className="sw-input" value={it.title} onChange={(e) => patchRow(it.id, { title: e.target.value })} /></td>
                        <td><input className="sw-input" value={it.category ?? ''} onChange={(e) => patchRow(it.id, { category: e.target.value })} /></td>
                        <td><input className="sw-input" value={it.setName ?? ''} onChange={(e) => patchRow(it.id, { setName: e.target.value })} /></td>
                        <td><input className="sw-input" value={it.rarity ?? ''} onChange={(e) => patchRow(it.id, { rarity: e.target.value })} /></td>
                        <td><input className="sw-input" value={it.source ?? ''} onChange={(e) => patchRow(it.id, { source: e.target.value })} /></td>
                        <td><input className="sw-input" value={it.imageUrl ?? ''} onChange={(e) => patchRow(it.id, { imageUrl: e.target.value })} placeholder="https://..." /></td>
                        {schema.slice(0, 3).map((f) => (
                          <td key={f.id}>
                            <input
                              className="sw-input"
                              value={it.customFields?.[f.id] ?? ''}
                              onChange={(e) => patchCustom(it.id, f.id, e.target.value)}
                            />
                          </td>
                        ))}
                        <td>
                          <div className="sw-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="sw-btn sw-btn-icon sw-btn-sm"
                              title="Mở trang sửa chi tiết"
                              onClick={() => activeBlock && onOpenItemEditor(activeBlock.id, it.id)}
                            >
                              <ExternalLink size={12} />
                            </button>
                            <button
                              type="button"
                              className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm"
                              title="Xóa dòng"
                              onClick={() => activeBlock && setBlockItems(activeBlock.id, items.filter((x) => x.id !== it.id))}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sw-glass-card">
            <h2 className="sw-block-title" style={{ marginBottom: 6 }}><ClipboardPaste size={16} /> Dán nhanh hàng loạt từ Google Sheet (TSV)</h2>
            <div className="sw-muted" style={{ marginBottom: 8 }}>
              Dòng đầu tiên là tên cột (tự nhận diện: <code>Tên</code>, <code>Loại</code>, <code>Bộ đồ</code>, <code>Độ hiếm</code>, <code>Nguồn</code>, <code>URL ảnh</code>, <code>Mô tả</code>, <code>Tags</code>, hoặc tên trường trong Schema).
            </div>
            <textarea
              className="sw-textarea sw-mono"
              style={{ minHeight: 96, fontSize: 12, marginBottom: 8 }}
              value={tsvBox}
              onChange={(e) => setTsvBox(e.target.value)}
              placeholder={'Tên\tLoại\tBộ đồ\tĐộ hiếm\tMô tả\nKiếm Zealot\tVũ khí\tZealot\tS\tKết liễu dưới 20/30/40/50% HP'}
            />
            <button type="button" className="sw-btn sw-btn-olive" disabled={!tsvBox.trim()} onClick={handleImportTsv}>
              <ClipboardPaste size={14} /> Nạp TSV vào bảng tạm
            </button>
          </section>
        </>
      )}
    </div>
  );
}

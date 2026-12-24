import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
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
  const pageMap = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);

  const pageOrderMap = useMemo(() => {
    const groups: Array<{ name: string; items: WikiPage[] }> = [];
    for (const p of pages) {
      const g = p.navGroup || 'Chung';
      let found = groups.find((x) => x.name === g);
      if (!found) {
        found = { name: g, items: [] };
        groups.push(found);
      }
      found.items.push(p);
    }
    const visual = groups.flatMap((g) => g.items);
    return new Map(visual.map((p, idx) => [p.id, idx]));
  }, [pages]);

  const cardBlocks = useMemo(() => {
    return blocks
      .filter((b) => b.type === 'card-grid')
      .sort((a, b) => {
        const pa = pageOrderMap.get(a.pageId) ?? 9999;
        const pb = pageOrderMap.get(b.pageId) ?? 9999;
        if (pa !== pb) return pa - pb;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return (a.title || '').localeCompare(b.title || '', 'vi');
      });
  }, [blocks, pageOrderMap]);

  const [selectedBlockId, setSelectedBlockId] = useState<string>(cardBlocks[0]?.id ?? '');
  const activeBlock = cardBlocks.find((b) => b.id === selectedBlockId) ?? cardBlocks[0] ?? null;

  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
  const [search, setSearch] = useState('');
  const [draftMap, setDraftMap] = useState<Record<string, CardGridItem[]>>({});
  const [tsvBox, setTsvBox] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [moveTargetId, setMoveTargetId] = useState<string>('');
  const [moving, setMoving] = useState(false);

  const otherBlocks = useMemo(() => {
    const list = cardBlocks.filter((b) => b.id !== activeBlock?.id);
    if (!activeBlock) return list;
    // Put sibling blocks on the same page first for fast intra-page sorting
    return [
      ...list.filter((b) => b.pageId === activeBlock.pageId),
      ...list.filter((b) => b.pageId !== activeBlock.pageId),
    ];
  }, [cardBlocks, activeBlock]);

  const groupedAllBlocks = useMemo(() => {
    const groups: Array<{ pageId: string; label: string; blocks: WikiBlock[] }> = [];
    for (const b of cardBlocks) {
      let g = groups.find((x) => x.pageId === b.pageId);
      if (!g) {
        g = { pageId: b.pageId, label: pageMap.get(b.pageId)?.title ?? b.pageId, blocks: [] };
        groups.push(g);
      }
      g.blocks.push(b);
    }
    return groups;
  }, [cardBlocks, pageMap]);

  const groupedOtherBlocks = useMemo(() => {
    const groups: Array<{ pageId: string; label: string; blocks: WikiBlock[] }> = [];
    for (const b of otherBlocks) {
      let g = groups.find((x) => x.pageId === b.pageId);
      if (!g) {
        const baseTitle = pageMap.get(b.pageId)?.title ?? b.pageId;
        const label = b.pageId === activeBlock?.pageId ? `${baseTitle} (cùng trang)` : baseTitle;
        g = { pageId: b.pageId, label, blocks: [] };
        groups.push(g);
      }
      g.blocks.push(b);
    }
    return groups;
  }, [otherBlocks, pageMap, activeBlock?.pageId]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeBlock?.id]);

  useEffect(() => {
    if (otherBlocks.length === 0) {
      if (moveTargetId !== '') setMoveTargetId('');
    } else if (!otherBlocks.some((b) => b.id === moveTargetId)) {
      setMoveTargetId(otherBlocks[0].id);
    }
  }, [otherBlocks, moveTargetId]);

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
      const pageTitle = pageMap.get(activeBlock.pageId)?.title ?? activeBlock.pageId;
      const blockTitle = activeBlock.title || 'Lưới thẻ';
      const ok = window.confirm(
        `Xác nhận nhập JSON từ "${file.name}" vào:\n\n• Trang: ${pageTitle}\n• Khối: ${blockTitle}\n\nSẽ thêm ${added} mục mới (bỏ qua ${skipped} mục trùng). Tiếp tục?`,
      );
      if (!ok) return;
      setBlockItems(activeBlock.id, merged);
      onToast(`Đã thêm ${added} mục vào "${pageTitle} → ${blockTitle}" (bỏ qua ${skipped} mục trùng). Bấm "Lưu thay đổi" để đồng bộ.`);
    } catch (err) {
      onToast(`Lỗi nhập JSON: ${(err as Error).message}`, true);
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allFilteredSelected = filtered.length > 0 && filtered.every((it) => selectedIds.has(it.id));

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const it of filtered) next.delete(it.id);
      } else {
        for (const it of filtered) next.add(it.id);
      }
      return next;
    });
  };

  const handleBulkDelete = () => {
    if (!activeBlock || selectedIds.size === 0) return;
    const count = selectedIds.size;
    if (!window.confirm(`Xóa ${count} mục đã chọn khỏi khối "${activeBlock.title || 'Lưới thẻ'}"?`)) return;
    setBlockItems(activeBlock.id, items.filter((it) => !selectedIds.has(it.id)));
    setSelectedIds(new Set());
    onToast(`Đã xóa ${count} mục khỏi bản nháp (bấm "Lưu thay đổi" để đồng bộ).`);
  };

  const handleBulkMove = async () => {
    if (!activeBlock || selectedIds.size === 0) return;
    const targetBlock = otherBlocks.find((b) => b.id === moveTargetId);
    if (!targetBlock) return;
    const toMove = items.filter((it) => selectedIds.has(it.id));
    if (toMove.length === 0) return;
    const srcLabel = `${pageMap.get(activeBlock.pageId)?.title ?? activeBlock.pageId} → ${activeBlock.title || 'Lưới thẻ'}`;
    const dstLabel = `${pageMap.get(targetBlock.pageId)?.title ?? targetBlock.pageId} → ${targetBlock.title || 'Lưới thẻ'}`;
    if (!window.confirm(`Chuyển ${toMove.length} mục đã chọn:\n\n• Từ: ${srcLabel}\n• Sang: ${dstLabel}\n\nThao tác sẽ lưu trực tiếp lên Supabase. Tiếp tục?`)) {
      return;
    }
    setMoving(true);
    try {
      const targetExisting = draftMap[targetBlock.id] ?? ((targetBlock.data as unknown as CardGridData).items ?? []);
      const { merged, added, skipped } = mergeCardItems(targetExisting, toMove);
      const remaining = items.filter((it) => !selectedIds.has(it.id));
      await onSaveBlockItems(targetBlock, merged);
      await onSaveBlockItems(activeBlock, remaining);
      setDraftMap((prev) => {
        const copy = { ...prev };
        delete copy[activeBlock.id];
        delete copy[targetBlock.id];
        return copy;
      });
      setSelectedIds(new Set());
      onToast(`Đã chuyển ${added} mục sang "${dstLabel}"${skipped ? ` (bỏ qua ${skipped} mục trùng)` : ''}.`);
    } catch (err) {
      onToast(`Lỗi chuyển mục: ${(err as Error).message}`, true);
    } finally {
      setMoving(false);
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
                  {groupedAllBlocks.map((g) => (
                    <optgroup key={g.pageId} label={g.label}>
                      {g.blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {g.label} → {b.title || 'Lưới thẻ'} ({((b.data as unknown as CardGridData).items ?? []).length})
                        </option>
                      ))}
                    </optgroup>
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
            {selectedIds.size > 0 && (
              <div
                className="sw-row"
                style={{
                  marginBottom: 12,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--surface-tile)',
                  border: '1px solid var(--border)',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div className="sw-row" style={{ gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Đang chọn {selectedIds.size} mục</strong>
                  <button type="button" className="sw-btn sw-btn-sm" onClick={() => setSelectedIds(new Set())}>
                    Bỏ chọn
                  </button>
                  <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={handleBulkDelete}>
                    <Trash2 size={13} /> Xóa đã chọn ({selectedIds.size})
                  </button>
                </div>
                {otherBlocks.length > 0 && (
                  <div className="sw-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <select
                      className="sw-select"
                      style={{ width: 'auto', minWidth: 210, padding: '5px 8px', fontSize: 12.5 }}
                      value={moveTargetId}
                      onChange={(e) => setMoveTargetId(e.target.value)}
                    >
                      {groupedOtherBlocks.map((g) => (
                        <optgroup key={g.pageId} label={g.label}>
                          {g.blocks.map((b) => (
                            <option key={b.id} value={b.id}>
                              {pageMap.get(b.pageId)?.title ?? b.pageId} → {b.title || 'Lưới thẻ'}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="sw-btn sw-btn-primary sw-btn-sm"
                      disabled={moving || !moveTargetId}
                      onClick={() => void handleBulkMove()}
                    >
                      <ArrowRightLeft size={13} /> {moving ? 'Đang chuyển...' : `Chuyển (${selectedIds.size})`}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="sw-table-wrap">
              <table className="sw-table sw-bulk-table">
                <thead>
                  <tr>
                    <th style={{ width: 32, textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        title="Chọn tất cả các dòng đang hiển thị"
                        onChange={toggleSelectAllFiltered}
                      />
                    </th>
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
                    <tr><td colSpan={8 + Math.min(3, schema.length)} className="sw-muted" style={{ textAlign: 'center', padding: 18 }}>Không có mục nào khớp bộ lọc.</td></tr>
                  ) : (
                    filtered.map((it) => (
                      <tr key={it.id}>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(it.id)}
                            onChange={() => toggleSelectRow(it.id)}
                          />
                        </td>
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

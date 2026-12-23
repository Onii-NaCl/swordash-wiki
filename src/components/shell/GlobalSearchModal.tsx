import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { CardGridData, DataTableData, MarkdownData, WikiBlock, WikiPage } from '../../types/wiki';
import { WikiIcon } from '../../lib/icons';
import { normalizeVi } from '../../lib/storage';

interface Hit {
  id: string;
  pageId: string;
  pageTitle: string;
  kind: string;
  title: string;
  snippet: string;
  icon: string;
}

export function GlobalSearchModal({
  open,
  pages,
  blocks,
  onClose,
  onJump,
}: {
  open: boolean;
  pages: WikiPage[];
  blocks: WikiBlock[];
  onClose: () => void;
  onJump: (pageId: string) => void;
}) {
  const [query, setQuery] = useState('');

  const results = useMemo<Hit[]>(() => {
    const q = normalizeVi(query);
    if (!q) return pages.slice(0, 10).map((p) => ({
      id: `p_${p.id}`, pageId: p.id, pageTitle: p.navGroup, kind: 'Trang', title: p.title, snippet: p.subtitle, icon: p.icon,
    }));

    const pageMap = new Map(pages.map((p) => [p.id, p]));
    const hits: Hit[] = [];

    for (const p of pages) {
      if (normalizeVi(`${p.title} ${p.subtitle} ${p.navGroup}`).includes(q)) {
        hits.push({ id: `p_${p.id}`, pageId: p.id, pageTitle: p.navGroup, kind: 'Trang', title: p.title, snippet: p.subtitle, icon: p.icon });
      }
    }

    for (const b of blocks) {
      const p = pageMap.get(b.pageId);
      if (!p) continue;
      if (normalizeVi(b.title).includes(q)) {
        hits.push({ id: `b_${b.id}`, pageId: p.id, pageTitle: p.title, kind: 'Khối', title: b.title || b.type, snippet: b.type, icon: p.icon });
      }
      if (b.type === 'card-grid') {
        const items = (b.data as unknown as CardGridData).items ?? [];
        for (const it of items) {
          if (normalizeVi(`${it.title} ${it.subtitle} ${it.description} ${(it.tags ?? []).join(' ')}`).includes(q)) {
            hits.push({ id: `c_${b.id}_${it.id}`, pageId: p.id, pageTitle: p.title, kind: 'Thẻ', title: it.title, snippet: it.subtitle || it.description.slice(0, 90), icon: it.icon || p.icon });
          }
        }
      } else if (b.type === 'data-table') {
        const rows = (b.data as unknown as DataTableData).rows ?? [];
        for (const r of rows) {
          const joined = Object.values(r.cells ?? {}).join(' · ');
          if (normalizeVi(joined).includes(q)) {
            hits.push({ id: `t_${b.id}_${r.id}`, pageId: p.id, pageTitle: p.title, kind: 'Bảng', title: b.title || 'Dòng bảng', snippet: joined.slice(0, 110), icon: 'table' });
          }
        }
      } else if (b.type === 'markdown') {
        const txt = (b.data as unknown as MarkdownData).content ?? '';
        if (normalizeVi(txt).includes(q)) {
          hits.push({ id: `m_${b.id}`, pageId: p.id, pageTitle: p.title, kind: 'Ghi chú', title: b.title || 'Văn bản', snippet: txt.slice(0, 110), icon: 'book' });
        }
      }
      if (hits.length >= 40) break;
    }
    return hits.slice(0, 40);
  }, [query, pages, blocks]);

  if (!open) return null;

  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <div className="sw-modal" onClick={(e) => e.stopPropagation()} style={{ padding: 14 }}>
        <div className="sw-row" style={{ marginBottom: 10 }}>
          <Search size={16} />
          <input
            autoFocus
            className="sw-input"
            style={{ flex: 1 }}
            placeholder="Tìm trang, thẻ, bảng dữ liệu, ghi chú... (Esc để đóng)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && results[0]) {
                onJump(results[0].pageId);
                onClose();
              }
            }}
          />
          <button type="button" className="sw-btn sw-btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div style={{ maxHeight: 380, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {results.length === 0 ? (
            <div className="sw-empty">Không tìm thấy kết quả phù hợp.</div>
          ) : (
            results.map((h) => (
              <button
                key={h.id}
                type="button"
                className="sw-nav-tile"
                style={{ padding: 10, width: '100%' }}
                onClick={() => { onJump(h.pageId); onClose(); }}
              >
                <div className="sw-nav-tile-icon" style={{ width: 34, height: 34 }}>
                  <WikiIcon name={h.icon} size={16} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="sw-row" style={{ gap: 6 }}>
                    <strong style={{ fontSize: 13.5 }}>{h.title}</strong>
                    <span className="sw-badge sw-badge-neutral">{h.kind}</span>
                    <span className="sw-muted">{h.pageTitle}</span>
                  </div>
                  {h.snippet && (
                    <div className="sw-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {h.snippet}
                    </div>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

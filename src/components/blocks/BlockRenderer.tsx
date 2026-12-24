import { lazy, memo, Suspense, useMemo, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Info,
  Lightbulb,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  CalloutData,
  CardGridData,
  CardGridItem,
  CharacterModelData,
  ChecklistData,
  CompareData,
  DataTableData,
  FilterBarData,
  GalleryData,
  MarkdownData,
  MonsterModelData,
  NavTilesData,
  PetModelData,
  TabsAccordionData,
  WikiBlock,
} from '../../types/wiki';
import { WikiIcon } from '../../lib/icons';
import { normalizeVi, type ProgressMap } from '../../lib/storage';

const CharacterModelBlock = lazy(() => import('./CharacterModelBlock'));
const PetModelBlock = lazy(() => import('./PetModelBlock'));
const MonsterModelBlock = lazy(() => import('./MonsterModelBlock'));

export interface PageFilterState {
  query: string;
  tags: string[];
  setQuery: (q: string) => void;
  toggleTag: (t: string) => void;
  clear: () => void;
}

export function BlockRenderer({
  block,
  editMode,
  filter,
  progress,
  selectedCardId,
  onToggleProgress,
  onSelectCard,
  onAddItem,
  onNavigatePage,
  renderChildTab,
}: {
  block: WikiBlock;
  editMode?: boolean;
  filter: PageFilterState;
  progress: ProgressMap;
  selectedCardId: string | null;
  onToggleProgress: (key: string) => void;
  onSelectCard: (block: WikiBlock, item: CardGridItem) => void;
  onAddItem?: (blockId: string) => void;
  onNavigatePage: (pageId: string) => void;
  renderChildTab?: (parentBlock: WikiBlock, tabKey: string) => React.ReactNode;
}) {
  switch (block.type) {
    case 'nav-tiles':
      return <NavTilesView data={block.data as unknown as NavTilesData} onNavigatePage={onNavigatePage} />;
    case 'filter-bar':
      return <FilterBarView data={block.data as unknown as FilterBarData} filter={filter} />;
    case 'card-grid':
      return (
        <CardGridView
          block={block}
          data={block.data as unknown as CardGridData}
          editMode={Boolean(editMode)}
          filter={filter}
          progress={progress}
          selectedCardId={selectedCardId}
          onToggleProgress={onToggleProgress}
          onSelectCard={onSelectCard}
          onAddItem={onAddItem}
        />
      );
    case 'data-table':
      return <DataTableView data={block.data as unknown as DataTableData} filter={filter} />;
    case 'markdown':
      return <MarkdownView data={block.data as unknown as MarkdownData} />;
    case 'checklist':
      return <ChecklistView blockId={block.id} data={block.data as unknown as ChecklistData} progress={progress} onToggle={onToggleProgress} />;
    case 'tabs-accordion':
      return <TabsAccordionView block={block} data={block.data as unknown as TabsAccordionData} renderChildTab={renderChildTab} />;
    case 'gallery':
      return <GalleryView data={block.data as unknown as GalleryData} />;
    case 'compare':
      return <CompareView data={block.data as unknown as CompareData} />;
    case 'callout':
      return <CalloutView title={block.title} data={block.data as unknown as CalloutData} />;
    case 'character-model':
      return (
        <Suspense fallback={<div className="sw-empty">Đang nạp tủ đồ Spine 4.1...</div>}>
          <CharacterModelBlock
            blockId={block.id}
            data={block.data as unknown as CharacterModelData}
            progress={progress}
            onToggleProgress={onToggleProgress}
          />
        </Suspense>
      );
    case 'pet-model':
      return (
        <Suspense fallback={<div className="sw-empty">Đang nạp Model Pet Spine 4.1...</div>}>
          <PetModelBlock
            blockId={block.id}
            data={block.data as unknown as PetModelData}
            progress={progress}
            onToggleProgress={onToggleProgress}
          />
        </Suspense>
      );
    case 'monster-model':
      return (
        <Suspense fallback={<div className="sw-empty">Đang nạp Model Quái Spine 4.1...</div>}>
          <MonsterModelBlock
            blockId={block.id}
            data={block.data as unknown as MonsterModelData}
          />
        </Suspense>
      );
    default:
      return <div className="sw-muted">Loại khối chưa hỗ trợ: {block.type}</div>;
  }
}

function NavTilesView({ data, onNavigatePage }: { data: NavTilesData; onNavigatePage: (id: string) => void }) {
  const items = data.items ?? [];
  const cols = data.columns ?? 3;
  if (items.length === 0) return <div className="sw-empty">Chưa có ô điều hướng nào. Bật Chỉnh sửa để thêm.</div>;
  return (
    <div className="sw-nav-tiles" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cols === 2 ? 260 : cols === 4 ? 170 : 210}px, 1fr))` }}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="sw-nav-tile"
          onClick={() => {
            if (it.targetType === 'url' && it.target) window.open(it.target, '_blank', 'noopener,noreferrer');
            else if (it.target) onNavigatePage(it.target);
          }}
        >
          <div className="sw-nav-tile-icon">
            <WikiIcon name={it.icon} size={20} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="sw-row" style={{ gap: 6 }}>
              <strong style={{ fontSize: 14 }}>{it.title}</strong>
              {it.badge && <span className="sw-badge sw-badge-gold">{it.badge}</span>}
              {it.targetType === 'url' && <ExternalLink size={12} className="sw-muted" />}
            </div>
            {it.subtitle && <div className="sw-muted" style={{ marginTop: 2 }}>{it.subtitle}</div>}
          </div>
        </button>
      ))}
    </div>
  );
}

function FilterBarView({ data, filter }: { data: FilterBarData; filter: PageFilterState }) {
  const tags = data.tags ?? [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="sw-row">
        <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            className="sw-input"
            style={{ paddingLeft: 32 }}
            placeholder={data.placeholder || 'Tìm nhanh trong trang...'}
            value={filter.query}
            onChange={(e) => filter.setQuery(e.target.value)}
          />
        </div>
        {(filter.query || filter.tags.length > 0) && (
          <button type="button" className="sw-btn sw-btn-sm" onClick={filter.clear}>
            <X size={13} /> Xóa lọc
          </button>
        )}
      </div>
      {tags.length > 0 && (
        <div className="sw-row" style={{ gap: 6 }}>
          {tags.map((tag) => {
            const active = filter.tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                className={`sw-chip ${active ? 'is-active' : ''}`}
                onClick={() => filter.toggleTag(tag)}
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CardDragPreview({ item, tileSize }: { item: CardGridItem; tileSize?: CardGridData['tileSize'] }) {
  const sz = tileSize ?? 'icon';
  return (
    <div className={`sw-item-tile sw-item-tile-overlay size-${sz}`}>
      {item.badge && (
        <span className={`sw-badge sw-tile-badge sw-badge-${item.badgeTone ?? 'gold'}`}>
          {item.badge}
        </span>
      )}
      <div className="sw-tile-art">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} className="sw-tile-thumb" draggable={false} />
        ) : (
          <div className="sw-tile-thumb">
            <WikiIcon name={item.icon || 'star'} size={sz === 'icon' ? 28 : 24} />
          </div>
        )}
      </div>
      {sz !== 'icon' && <div className="sw-tile-name">{item.title}</div>}
    </div>
  );
}

const CardTile = memo(function CardTile({
  item,
  tileSize,
  showLabel,
  dimUnchecked,
  done,
  selected,
  onOpen,
  onToggle,
  onHover,
}: {
  item: CardGridItem;
  tileSize: CardGridData['tileSize'];
  showLabel: boolean;
  dimUnchecked: boolean;
  done: boolean;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onHover: (info: { title: string; x: number; y: number } | null) => void;
}) {
  const showText = showLabel && tileSize !== 'icon';
  const showIconHoverTip = tileSize === 'icon' || !showLabel;

  return (
    <div
      role="button"
      tabIndex={0}
      className={`sw-item-tile ${done ? 'is-tracked' : ''} ${dimUnchecked ? 'is-dimmed' : ''} ${selected ? 'is-selected' : ''}`}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      onMouseEnter={
        showIconHoverTip
          ? (e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onHover({ title: item.title, x: r.left + r.width / 2, y: r.bottom + 6 });
            }
          : undefined
      }
      onMouseLeave={showIconHoverTip ? () => onHover(null) : undefined}
    >
      {item.badge && (
        <span className={`sw-badge sw-tile-badge sw-badge-${item.badgeTone ?? 'gold'}`}>
          {item.badge}
        </span>
      )}
      <div className="sw-tile-art">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} className="sw-tile-thumb" loading="lazy" draggable={false} />
        ) : (
          <div className="sw-tile-thumb">
            <WikiIcon name={item.icon || 'star'} size={tileSize === 'icon' ? 28 : 24} />
          </div>
        )}
      </div>
      {showText && <div className="sw-tile-name">{item.title}</div>}
      {tileSize === 'wide' && showLabel && item.subtitle && (
        <div className="sw-muted" style={{ textAlign: 'center', fontSize: 11.5 }}>{item.subtitle}</div>
      )}
      {item.trackable !== false && (
        <button
          type="button"
          className={`sw-tile-check ${done ? 'is-done' : ''}`}
          title={done ? 'Bỏ đánh dấu' : 'Đánh dấu đã có / xong'}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        >
          <Check size={11} />
        </button>
      )}
    </div>
  );
});

function SortableCardTile({
  dragId,
  item,
  tileSize,
  showLabel,
  dimUnchecked,
  done,
  selected,
  onOpen,
  onToggle,
  onHover,
}: {
  dragId: string;
  item: CardGridItem;
  tileSize: CardGridData['tileSize'];
  showLabel: boolean;
  dimUnchecked: boolean;
  done: boolean;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onHover: (info: { title: string; x: number; y: number } | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: dragId });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const showText = showLabel && tileSize !== 'icon';
  const showIconHoverTip = tileSize === 'icon' || !showLabel;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sw-item-tile is-draggable ${isDragging ? 'is-dragging' : ''} ${done ? 'is-tracked' : ''} ${dimUnchecked ? 'is-dimmed' : ''} ${selected ? 'is-selected' : ''}`}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      onMouseEnter={
        showIconHoverTip && !isDragging
          ? (e) => {
              const r = e.currentTarget.getBoundingClientRect();
              onHover({ title: item.title, x: r.left + r.width / 2, y: r.bottom + 6 });
            }
          : undefined
      }
      onMouseLeave={showIconHoverTip ? () => onHover(null) : undefined}
      {...attributes}
      {...listeners}
    >
      {item.badge && (
        <span className={`sw-badge sw-tile-badge sw-badge-${item.badgeTone ?? 'gold'}`}>
          {item.badge}
        </span>
      )}
      <div className="sw-tile-art">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} className="sw-tile-thumb" loading="lazy" draggable={false} />
        ) : (
          <div className="sw-tile-thumb">
            <WikiIcon name={item.icon || 'star'} size={tileSize === 'icon' ? 28 : 24} />
          </div>
        )}
      </div>
      {showText && <div className="sw-tile-name">{item.title}</div>}
      {tileSize === 'wide' && showLabel && item.subtitle && (
        <div className="sw-muted" style={{ textAlign: 'center', fontSize: 11.5 }}>{item.subtitle}</div>
      )}
      {item.trackable !== false && (
        <button
          type="button"
          className={`sw-tile-check ${done ? 'is-done' : ''}`}
          title={done ? 'Bỏ đánh dấu' : 'Đánh dấu đã có / xong'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        >
          <Check size={11} />
        </button>
      )}
    </div>
  );
}

function DroppableEditableGrid({
  block,
  filtered,
  tileSize,
  showLabel,
  dimUnchecked,
  progress,
  selectedCardId,
  onSelectCard,
  onToggleProgress,
  onAddItem,
  onHover,
}: {
  block: WikiBlock;
  filtered: CardGridItem[];
  tileSize: CardGridData['tileSize'];
  showLabel: boolean;
  dimUnchecked: boolean;
  progress: ProgressMap;
  selectedCardId: string | null;
  onSelectCard: (block: WikiBlock, item: CardGridItem) => void;
  onToggleProgress: (key: string) => void;
  onAddItem?: (blockId: string) => void;
  onHover: (info: { title: string; x: number; y: number } | null) => void;
}) {
  const { setNodeRef, isOver, active } = useDroppable({ id: `drop-block:${block.id}` });
  const isCardDrag = Boolean(active && String(active.id).startsWith('card:'));
  const dragIds = useMemo(() => filtered.map((it) => `card:${block.id}::${it.id}`), [filtered, block.id]);

  return (
    <SortableContext items={dragIds} strategy={rectSortingStrategy}>
      <div
        ref={setNodeRef}
        className={`sw-item-grid size-${tileSize} ${isOver && isCardDrag ? 'is-drop-over' : ''}`}
      >
        {filtered.map((it) => {
          const pKey = `card:${block.id}:${it.id}`;
          return (
            <SortableCardTile
              key={it.id}
              dragId={`card:${block.id}::${it.id}`}
              item={it}
              tileSize={tileSize}
              showLabel={showLabel}
              dimUnchecked={dimUnchecked}
              done={Boolean(progress[pKey])}
              selected={selectedCardId === it.id}
              onOpen={() => onSelectCard(block, it)}
              onToggle={() => onToggleProgress(pKey)}
              onHover={onHover}
            />
          );
        })}
        {onAddItem && (
          <button
            type="button"
            className="sw-item-tile sw-item-tile-add"
            title="Thêm vật phẩm mới (mở trang nhập liệu riêng)"
            onClick={() => onAddItem(block.id)}
          >
            <Plus size={20} />
            {tileSize !== 'icon' && <span className="sw-tile-name">Thêm mới</span>}
          </button>
        )}
      </div>
    </SortableContext>
  );
}

function CardGridView({
  block,
  data,
  editMode,
  filter,
  progress,
  selectedCardId,
  onToggleProgress,
  onSelectCard,
  onAddItem,
}: {
  block: WikiBlock;
  data: CardGridData;
  editMode: boolean;
  filter: PageFilterState;
  progress: ProgressMap;
  selectedCardId: string | null;
  onToggleProgress: (key: string) => void;
  onSelectCard: (block: WikiBlock, item: CardGridItem) => void;
  onAddItem?: (blockId: string) => void;
}) {
  const [tooltip, setTooltip] = useState<{ title: string; x: number; y: number } | null>(null);
  const allItems = data.items ?? [];
  const tileSize = data.tileSize ?? 'icon';
  const showLabel = data.showLabels ?? tileSize !== 'icon';
  const dimUnchecked = Boolean(data.dimUnchecked);

  const filtered = useMemo(() => {
    const q = normalizeVi(filter.query);
    return allItems.filter((it) => {
      if (q) {
        const customStr = Object.values(it.customFields ?? {}).join(' ');
        const hay = `${it.title} ${it.subtitle} ${it.category ?? ''} ${it.setName ?? ''} ${it.rarity ?? ''} ${it.source ?? ''} ${it.description} ${(it.tags ?? []).join(' ')} ${customStr}`;
        if (!normalizeVi(hay).includes(q)) return false;
      }
      if (filter.tags.length > 0 && !filter.tags.every((t) => (it.tags ?? []).includes(t) || it.category === t || it.rarity === t || it.setName === t)) {
        return false;
      }
      return true;
    });
  }, [allItems, filter.query, filter.tags]);

  const trackableItems = allItems.filter((it) => it.trackable !== false);
  const doneCount = trackableItems.filter((it) => Boolean(progress[`card:${block.id}:${it.id}`])).length;

  if (allItems.length === 0 && !editMode) {
    return <div className="sw-empty">Chưa có vật phẩm nào trong lưới này.</div>;
  }

  return (
    <div>
      {trackableItems.length > 0 && (
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <span className="sw-muted sw-mono">{doneCount} / {trackableItems.length} đã đánh dấu</span>
          <div className="sw-progress-track" style={{ flex: 1, maxWidth: 200 }}>
            <div className="sw-progress-fill" style={{ width: `${(doneCount / trackableItems.length) * 100}%` }} />
          </div>
        </div>
      )}
      {filtered.length === 0 && !editMode ? (
        <div className="sw-empty">Không có vật phẩm khớp bộ lọc hiện tại.</div>
      ) : editMode ? (
        <DroppableEditableGrid
          block={block}
          filtered={filtered}
          tileSize={tileSize}
          showLabel={showLabel}
          dimUnchecked={dimUnchecked}
          progress={progress}
          selectedCardId={selectedCardId}
          onSelectCard={onSelectCard}
          onToggleProgress={onToggleProgress}
          onAddItem={onAddItem}
          onHover={setTooltip}
        />
      ) : (
        <div className={`sw-item-grid size-${tileSize}`}>
          {filtered.map((it) => {
            const pKey = `card:${block.id}:${it.id}`;
            return (
              <CardTile
                key={it.id}
                item={it}
                tileSize={tileSize}
                showLabel={showLabel}
                dimUnchecked={dimUnchecked}
                done={Boolean(progress[pKey])}
                selected={selectedCardId === it.id}
                onOpen={() => onSelectCard(block, it)}
                onToggle={() => onToggleProgress(pKey)}
                onHover={setTooltip}
              />
            );
          })}
        </div>
      )}

      {tooltip && (
        <div className="sw-tile-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
          {tooltip.title}
        </div>
      )}
    </div>
  );
}

function DataTableView({ data, filter }: { data: DataTableData; filter: PageFilterState }) {
  const cols = data.columns ?? [];
  const allRows = data.rows ?? [];
  const [localQ, setLocalQ] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const visibleRows = useMemo(() => {
    const q = normalizeVi(`${filter.query} ${localQ}`);
    let rows = allRows.filter((r) => {
      if (q) {
        const joined = cols.map((c) => r.cells?.[c.id] ?? '').join(' ');
        if (!normalizeVi(joined).includes(q)) return false;
      }
      if (filter.tags.length > 0) {
        const joined = normalizeVi(cols.map((c) => r.cells?.[c.id] ?? '').join(' '));
        if (!filter.tags.every((t) => joined.includes(normalizeVi(t)))) return false;
      }
      return true;
    });
    if (sortCol) {
      const colMeta = cols.find((c) => c.id === sortCol);
      rows = [...rows].sort((a, b) => {
        const va = a.cells?.[sortCol] ?? '';
        const vb = b.cells?.[sortCol] ?? '';
        if (colMeta?.type === 'number') {
          const na = parseFloat(va.replace(/[^\d.-]/g, '')) || 0;
          const nb = parseFloat(vb.replace(/[^\d.-]/g, '')) || 0;
          return sortAsc ? na - nb : nb - na;
        }
        return sortAsc ? va.localeCompare(vb, 'vi') : vb.localeCompare(va, 'vi');
      });
    }
    return rows;
  }, [allRows, cols, filter.query, filter.tags, localQ, sortCol, sortAsc]);

  if (cols.length === 0) return <div className="sw-empty">Bảng chưa có cột nào.</div>;

  return (
    <div>
      {data.searchable !== false && allRows.length > 0 && (
        <div className="sw-between" style={{ marginBottom: 8 }}>
          <input
            className="sw-input"
            style={{ maxWidth: 280 }}
            placeholder="Lọc trong bảng này..."
            value={localQ}
            onChange={(e) => setLocalQ(e.target.value)}
          />
          <span className="sw-muted sw-mono">{visibleRows.length} / {allRows.length} dòng</span>
        </div>
      )}
      {allRows.length === 0 ? (
        <div className="sw-empty">Chưa có dòng dữ liệu. Bật Chỉnh sửa để thêm hoặc dán TSV/CSV từ Google Sheet.</div>
      ) : (
        <div className="sw-table-wrap">
          <table className="sw-table">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th
                    key={c.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (sortCol === c.id) setSortAsc(!sortAsc);
                      else { setSortCol(c.id); setSortAsc(true); }
                    }}
                  >
                    <span className="sw-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      {c.label}
                      <ArrowUpDown size={12} style={{ opacity: sortCol === c.id ? 1 : 0.35 }} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.id}>
                  {cols.map((c) => {
                    const val = r.cells?.[c.id] ?? '';
                    if (c.type === 'badge' && val) {
                      return <td key={c.id}><span className="sw-badge sw-badge-gold">{val}</span></td>;
                    }
                    if (c.type === 'image' && val) {
                      return <td key={c.id}><img src={val} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 6 }} /></td>;
                    }
                    return <td key={c.id} className={c.type === 'number' ? 'sw-mono' : undefined}>{val}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MarkdownView({ data }: { data: MarkdownData }) {
  if (!data.content?.trim()) return <div className="sw-empty">Khối văn bản đang trống.</div>;
  return (
    <div className="sw-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.content}</ReactMarkdown>
    </div>
  );
}

function ChecklistView({
  blockId,
  data,
  progress,
  onToggle,
}: {
  blockId: string;
  data: ChecklistData;
  progress: ProgressMap;
  onToggle: (key: string) => void;
}) {
  const items = data.items ?? [];
  if (items.length === 0) return <div className="sw-empty">Chưa có mục checklist nào.</div>;
  const done = items.filter((it) => Boolean(progress[`chk:${blockId}:${it.id}`])).length;
  const pct = Math.round((done / items.length) * 100);
  return (
    <div>
      <div className="sw-between" style={{ marginBottom: 8 }}>
        <span className="sw-muted sw-mono">{done}/{items.length} hoàn thành ({pct}%)</span>
      </div>
      <div className="sw-progress-track" style={{ marginBottom: 12 }}>
        <div className="sw-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it) => {
          const k = `chk:${blockId}:${it.id}`;
          const checked = Boolean(progress[k]);
          return (
            <label
              key={it.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 8,
                background: checked ? 'var(--surface-tile-active)' : 'var(--surface-tile)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
              }}
            >
              <input type="checkbox" checked={checked} onChange={() => onToggle(k)} style={{ marginTop: 3 }} />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500, textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.72 : 1 }}>
                  {it.label}
                </div>
                {it.note && <div className="sw-muted">{it.note}</div>}
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function TabsAccordionView({
  block,
  data,
  renderChildTab,
}: {
  block: WikiBlock;
  data: TabsAccordionData;
  renderChildTab?: (parentBlock: WikiBlock, tabKey: string) => React.ReactNode;
}) {
  const items = data.items ?? [];
  const [activeKey, setActiveKey] = useState(items[0]?.key ?? '');
  const [openKeys, setOpenKeys] = useState<Record<string, boolean>>(() =>
    items[0] ? { [items[0].key]: true } : {},
  );

  if (items.length === 0) return <div className="sw-empty">Chưa có tab/mục con nào.</div>;

  if (data.mode === 'accordion') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((it) => {
          const isOpen = Boolean(openKeys[it.key]);
          return (
            <div key={it.key} style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
              <button
                type="button"
                className="sw-between"
                style={{ width: '100%', padding: '10px 12px', background: 'var(--surface-tile)', border: 0, fontWeight: 600 }}
                onClick={() => setOpenKeys((prev) => ({ ...prev, [it.key]: !prev[it.key] }))}
              >
                <span className="sw-row">
                  <WikiIcon name={it.icon || 'folder'} size={15} />
                  {it.label}
                </span>
                {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              {isOpen && <div style={{ padding: 12 }}>{renderChildTab?.(block, it.key)}</div>}
            </div>
          );
        })}
      </div>
    );
  }

  const currentKey = items.some((i) => i.key === activeKey) ? activeKey : items[0].key;
  return (
    <div>
      <div className="sw-row" style={{ gap: 6, marginBottom: 12, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            className={`sw-chip ${currentKey === it.key ? 'is-active' : ''}`}
            onClick={() => setActiveKey(it.key)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <WikiIcon name={it.icon || 'folder'} size={13} />
            {it.label}
          </button>
        ))}
      </div>
      <div>{renderChildTab?.(block, currentKey)}</div>
    </div>
  );
}

export function GalleryView({ data }: { data: GalleryData }) {
  const items = data.items ?? [];
  const [lightbox, setLightbox] = useState<string | null>(null);
  if (items.length === 0) return <div className="sw-empty">Chưa có hình ảnh nào. Bật Chỉnh sửa để tải ảnh lên hoặc dán URL.</div>;

  const cols = data.columns === 1 || data.columns === 2 || data.columns === 3 || data.columns === 4 ? data.columns : 3;

  return (
    <>
      <div className="sw-gallery-grid" data-cols={cols}>
        {items.map((it) => (
          <figure
            key={it.id}
            className="sw-gallery-item"
            onClick={() => setLightbox(it.url)}
          >
            <img src={it.url} alt={it.caption} />
            {it.caption && (
              <figcaption style={{ padding: '6px 8px', fontSize: 12, color: 'var(--text-secondary)' }}>
                {it.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      {lightbox && (
        <div className="sw-modal-backdrop" onClick={() => setLightbox(null)}>
          <img
            src={lightbox}
            alt=""
            style={{ maxWidth: '94vw', maxHeight: '90vh', borderRadius: 12, boxShadow: 'var(--shadow-panel)' }}
          />
        </div>
      )}
    </>
  );
}

function CompareView({ data }: { data: CompareData }) {
  const rows = data.rows ?? [];
  if (rows.length === 0) return <div className="sw-empty">Chưa có dòng so sánh nào.</div>;
  return (
    <div className="sw-table-wrap">
      <table className="sw-table">
        <thead>
          <tr>
            <th>Tiêu chí</th>
            <th>{data.leftTitle || 'Lựa chọn A'}</th>
            <th>{data.rightTitle || 'Lựa chọn B'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td style={{ fontWeight: 600 }}>{r.label}</td>
              <td>{r.left}</td>
              <td>{r.right}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CalloutView({ title, data }: { title: string; data: CalloutData }) {
  const v = data.variant ?? 'info';
  const Icon = v === 'tip' ? Lightbulb : v === 'warning' ? AlertTriangle : v === 'important' ? ShieldAlert : Info;
  return (
    <div className={`sw-callout is-${v}`}>
      <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ minWidth: 0, flex: 1 }}>
        {title && <div style={{ fontWeight: 700, marginBottom: 4 }}>{title}</div>}
        <div className="sw-md">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.body || ''}</ReactMarkdown>
        </div>
      </div>
    </div>
  );
}

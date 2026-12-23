import { useMemo, useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CardGridData, CardGridItem, WikiBlock, WikiPage } from '../../types/wiki';
import { BlockRenderer, type PageFilterState } from '../blocks/BlockRenderer';
import { getBlockMeta } from '../../config/blockRegistry';
import { WikiIcon } from '../../lib/icons';
import type { ProgressMap } from '../../lib/storage';

function SortableBlockCard({
  block,
  editMode,
  filter,
  progress,
  selectedCardId,
  onToggleProgress,
  onSelectCard,
  onAddItem,
  onNavigatePage,
  onEdit,
  onDuplicate,
  onDelete,
  renderChildTab,
}: {
  block: WikiBlock;
  editMode: boolean;
  filter: PageFilterState;
  progress: ProgressMap;
  selectedCardId: string | null;
  onToggleProgress: (k: string) => void;
  onSelectCard: (b: WikiBlock, it: CardGridItem) => void;
  onAddItem: (blockId: string) => void;
  onNavigatePage: (id: string) => void;
  onEdit: (b: WikiBlock) => void;
  onDuplicate: (b: WikiBlock) => void;
  onDelete: (b: WikiBlock) => void;
  renderChildTab: (parent: WikiBlock, tabKey: string) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };
  const meta = getBlockMeta(block.type);

  return (
    <section
      ref={setNodeRef}
      style={style}
      className={`sw-block-wrap ${block.colSpan === 1 ? 'is-half' : ''} ${editMode ? 'is-editing' : ''}`}
    >
      {(block.title || editMode) && (
        <div className="sw-block-header">
          <h2 className="sw-block-title">
            {editMode && (
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" style={{ cursor: 'grab', width: 26, height: 26 }} title="Kéo để sắp xếp" {...attributes} {...listeners}>
                <GripVertical size={13} />
              </button>
            )}
            <WikiIcon name={meta.icon} size={16} />
            <span>{block.title || (editMode ? meta.label : '')}</span>
          </h2>
          {editMode && (
            <div className="sw-block-tools">
              {block.type === 'card-grid' && (
                <button type="button" className="sw-btn sw-btn-primary sw-btn-sm" onClick={() => onAddItem(block.id)}>
                  <Plus size={12} /> Thêm vật phẩm
                </button>
              )}
              <button type="button" className="sw-btn sw-btn-sm" onClick={() => onEdit(block)}><Pencil size={12} /> Sửa</button>
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Nhân bản" onClick={() => onDuplicate(block)}><Copy size={12} /></button>
              <button type="button" className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm" title="Xóa khối" onClick={() => onDelete(block)}><Trash2 size={12} /></button>
            </div>
          )}
        </div>
      )}
      <BlockRenderer
        block={block}
        editMode={editMode}
        filter={filter}
        progress={progress}
        selectedCardId={selectedCardId}
        onToggleProgress={onToggleProgress}
        onSelectCard={onSelectCard}
        onAddItem={onAddItem}
        onNavigatePage={onNavigatePage}
        renderChildTab={renderChildTab}
      />
    </section>
  );
}

export function PageCanvas({
  page,
  allBlocks,
  editMode,
  progress,
  selectedCardId,
  onToggleProgress,
  onSelectCard,
  onAddItem,
  onNavigatePage,
  onAddBlock,
  onEditBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onReorderBlocks,
}: {
  page: WikiPage;
  allBlocks: WikiBlock[];
  editMode: boolean;
  progress: ProgressMap;
  selectedCardId: string | null;
  onToggleProgress: (k: string) => void;
  onSelectCard: (b: WikiBlock, it: CardGridItem) => void;
  onAddItem: (blockId: string) => void;
  onNavigatePage: (id: string) => void;
  onAddBlock: (parentBlockId: string | null, tabKey: string | null) => void;
  onEditBlock: (b: WikiBlock) => void;
  onDuplicateBlock: (b: WikiBlock) => void;
  onDeleteBlock: (b: WikiBlock) => void;
  onReorderBlocks: (ordered: WikiBlock[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [activeCatBlockId, setActiveCatBlockId] = useState<string>('all');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const pageBlocks = useMemo(
    () => allBlocks.filter((b) => b.pageId === page.id && !b.parentBlockId).sort((a, b) => a.sortOrder - b.sortOrder),
    [allBlocks, page.id],
  );

  const visibleBlocks = useMemo(() => {
    if (!page.showCategoryRail || activeCatBlockId === 'all' || editMode) return pageBlocks;
    return pageBlocks.filter((b) => b.type === 'filter-bar' || b.id === activeCatBlockId);
  }, [page.showCategoryRail, activeCatBlockId, pageBlocks, editMode]);

  const filter: PageFilterState = {
    query,
    tags,
    setQuery,
    toggleTag: (t) => setTags((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]),
    clear: () => { setQuery(''); setTags([]); },
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = pageBlocks.findIndex((b) => b.id === active.id);
    const newIdx = pageBlocks.findIndex((b) => b.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const next = arrayMove(pageBlocks, oldIdx, newIdx).map((b, i) => ({ ...b, sortOrder: i }));
    onReorderBlocks(next);
  };

  const renderChildTab = (parent: WikiBlock, tabKey: string) => {
    const children = allBlocks
      .filter((b) => b.parentBlockId === parent.id && b.tabKey === tabKey)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {children.map((cb) => (
          <div key={cb.id} className={`sw-block-wrap ${editMode ? 'is-editing' : ''}`} style={{ boxShadow: 'none' }}>
            {(cb.title || editMode) && (
              <div className="sw-block-header">
                <h3 className="sw-block-title" style={{ fontSize: 13.5 }}>{cb.title || getBlockMeta(cb.type).label}</h3>
                {editMode && (
                  <div className="sw-block-tools">
                    <button type="button" className="sw-btn sw-btn-sm" onClick={() => onEditBlock(cb)}><Pencil size={12} /> Sửa</button>
                    <button type="button" className="sw-btn sw-btn-danger sw-btn-icon sw-btn-sm" onClick={() => onDeleteBlock(cb)}><Trash2 size={12} /></button>
                  </div>
                )}
              </div>
            )}
            <BlockRenderer
              block={cb}
              editMode={editMode}
              filter={filter}
              progress={progress}
              selectedCardId={selectedCardId}
              onToggleProgress={onToggleProgress}
              onSelectCard={onSelectCard}
              onAddItem={onAddItem}
              onNavigatePage={onNavigatePage}
            />
          </div>
        ))}
        {children.length === 0 && !editMode && <div className="sw-muted">Tab này chưa có nội dung.</div>}
        {editMode && (
          <button type="button" className="sw-btn sw-btn-sm" onClick={() => onAddBlock(parent.id, tabKey)}>
            <Plus size={13} /> Thêm khối con vào tab này
          </button>
        )}
      </div>
    );
  };

  // Sky Planner Category Rail counts (for card-grid blocks)
  const railBlocks = pageBlocks.filter((b) => b.type !== 'filter-bar');

  return (
    <div className="sw-glass-panel">
      {page.showCategoryRail && railBlocks.length > 0 && (
        <nav className="sw-cat-rail" aria-label="Danh mục trong trang">
          <div className="sw-cat-heading">Danh mục</div>
          <button
            type="button"
            className={`sw-cat-item ${activeCatBlockId === 'all' ? 'is-active' : ''}`}
            onClick={() => setActiveCatBlockId('all')}
          >
            <span>Tất cả</span>
            <span className="sw-cat-count">{railBlocks.length}</span>
          </button>
          {railBlocks.map((b) => {
            let countLabel = '';
            if (b.type === 'card-grid') {
              const items = ((b.data as unknown as CardGridData).items ?? []);
              const done = items.filter((it) => Boolean(progress[`card:${b.id}:${it.id}`])).length;
              countLabel = `${done}/${items.length}`;
            }
            return (
              <button
                key={b.id}
                type="button"
                className={`sw-cat-item ${activeCatBlockId === b.id ? 'is-active' : ''}`}
                onClick={() => setActiveCatBlockId(b.id)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {b.title || getBlockMeta(b.type).label}
                </span>
                {countLabel && <span className="sw-cat-count">{countLabel}</span>}
              </button>
            );
          })}
        </nav>
      )}

      <div className="sw-panel-body">
        {visibleBlocks.length === 0 ? (
          <div className="sw-empty">
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Trang "{page.title}" đang trống</div>
            <div style={{ marginBottom: editMode ? 12 : 0 }}>
              {editMode
                ? 'Bấm nút bên dưới để thêm Lưới thẻ, Bảng dữ liệu, Ghi chú, Checklist, Tabs hoặc Thư viện ảnh.'
                : 'Đăng nhập mã Quản trị viên / Editor trong Cài đặt để bắt đầu thiết kế trang này.'}
            </div>
            {editMode && (
              <button type="button" className="sw-btn sw-btn-primary" onClick={() => onAddBlock(null, null)}>
                <Plus size={15} /> Thêm khối đầu tiên
              </button>
            )}
          </div>
        ) : (
          <>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={visibleBlocks.map((b) => b.id)} strategy={rectSortingStrategy}>
                <div className="sw-blocks-grid">
                  {visibleBlocks.map((block) => (
                    <SortableBlockCard
                      key={block.id}
                      block={block}
                      editMode={editMode}
                      filter={filter}
                      progress={progress}
                      selectedCardId={selectedCardId}
                      onToggleProgress={onToggleProgress}
                      onSelectCard={onSelectCard}
                      onAddItem={onAddItem}
                      onNavigatePage={onNavigatePage}
                      onEdit={onEditBlock}
                      onDuplicate={onDuplicateBlock}
                      onDelete={onDeleteBlock}
                      renderChildTab={renderChildTab}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {editMode && (
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
                <button type="button" className="sw-btn sw-btn-primary" onClick={() => onAddBlock(null, null)}>
                  <Plus size={15} /> Thêm khối mới
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

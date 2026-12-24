import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  pointerWithin,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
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
import { BlockRenderer, CardDragPreview, type PageFilterState } from '../blocks/BlockRenderer';
import { getBlockMeta } from '../../config/blockRegistry';
import { WikiIcon } from '../../lib/icons';
import type { ProgressMap } from '../../lib/storage';

function parseCardDragId(id: string): { blockId: string; itemId: string } | null {
  if (!id.startsWith('card:')) return null;
  const rest = id.slice(5);
  const sep = rest.indexOf('::');
  if (sep < 0) return null;
  return { blockId: rest.slice(0, sep), itemId: rest.slice(sep + 2) };
}

function DroppableRailItem({
  block,
  active,
  countLabel,
  editMode,
  onClick,
}: {
  block: WikiBlock;
  active: boolean;
  countLabel: string;
  editMode: boolean;
  onClick: () => void;
}) {
  const canDrop = editMode && block.type === 'card-grid';
  const { setNodeRef, isOver, active: dragActive } = useDroppable({
    id: `drop-rail:${block.id}`,
    disabled: !canDrop,
  });
  const isCardDragOver = Boolean(isOver && dragActive && String(dragActive.id).startsWith('card:'));

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`sw-cat-item ${active ? 'is-active' : ''} ${isCardDragOver ? 'is-drop-over' : ''}`}
      onClick={onClick}
    >
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {block.title || getBlockMeta(block.type).label}
      </span>
      {countLabel && <span className="sw-cat-count">{countLabel}</span>}
    </button>
  );
}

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
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `blk:${block.id}` });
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
  onMoveCard,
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
  onMoveCard: (srcBlockId: string, itemId: string, dstBlockId: string, targetItemId: string | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [activeCatBlockId, setActiveCatBlockId] = useState<string>('all');
  const [draggingCard, setDraggingCard] = useState<{ item: CardGridItem; tileSize?: CardGridData['tileSize'] } | null>(null);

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

  const customCollision: CollisionDetection = (args) => {
    const activeId = String(args.active.id);
    if (activeId.startsWith('blk:')) {
      const onlyBlocks = args.droppableContainers.filter((c) => String(c.id).startsWith('blk:'));
      return closestCenter({ ...args, droppableContainers: onlyBlocks });
    }
    if (activeId.startsWith('card:')) {
      // 1) Left DANH MUC rail drop targets have highest priority when pointer is over them
      const railContainers = args.droppableContainers.filter((c) => String(c.id).startsWith('drop-rail:'));
      const railHit = pointerWithin({ ...args, droppableContainers: railContainers });
      if (railHit.length > 0) return railHit;

      // 2) Card tiles or block drop zones inside hovered card-grid block
      const cardContainers = args.droppableContainers.filter((c) => String(c.id).startsWith('card:'));
      const blockContainers = args.droppableContainers.filter((c) => String(c.id).startsWith('drop-block:'));
      const blockHit = pointerWithin({ ...args, droppableContainers: blockContainers });
      if (blockHit.length > 0) {
        const hitBlockId = String(blockHit[0].id).slice('drop-block:'.length);
        const cardsInBlock = cardContainers.filter((c) => String(c.id).startsWith(`card:${hitBlockId}::`));
        if (cardsInBlock.length > 0) {
          const directCard = pointerWithin({ ...args, droppableContainers: cardsInBlock });
          if (directCard.length > 0) return directCard;
          return blockHit;
        }
        return blockHit;
      }

      return closestCenter({ ...args, droppableContainers: [...cardContainers, ...blockContainers] });
    }
    return closestCenter(args);
  };

  const handleDragStart = (e: DragStartEvent) => {
    const parsed = parseCardDragId(String(e.active.id));
    if (!parsed) {
      setDraggingCard(null);
      return;
    }
    const blk = allBlocks.find((b) => b.id === parsed.blockId);
    if (!blk || blk.type !== 'card-grid') return;
    const data = blk.data as unknown as CardGridData;
    const item = (data.items ?? []).find((it) => it.id === parsed.itemId);
    if (item) setDraggingCard({ item, tileSize: data.tileSize });
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setDraggingCard(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    // Block reorder
    if (activeId.startsWith('blk:') && overId.startsWith('blk:')) {
      const aBlk = activeId.slice(4);
      const oBlk = overId.slice(4);
      const oldIdx = pageBlocks.findIndex((b) => b.id === aBlk);
      const newIdx = pageBlocks.findIndex((b) => b.id === oBlk);
      if (oldIdx < 0 || newIdx < 0) return;
      const next = arrayMove(pageBlocks, oldIdx, newIdx).map((b, i) => ({ ...b, sortOrder: i }));
      onReorderBlocks(next);
      return;
    }

    // Card reorder or cross-block move
    const src = parseCardDragId(activeId);
    if (!src) return;
    const overCard = parseCardDragId(overId);
    if (overCard) {
      onMoveCard(src.blockId, src.itemId, overCard.blockId, overCard.itemId);
      return;
    }
    if (overId.startsWith('drop-block:')) {
      const dstBlockId = overId.slice('drop-block:'.length);
      onMoveCard(src.blockId, src.itemId, dstBlockId, null);
      return;
    }
    if (overId.startsWith('drop-rail:')) {
      const dstBlockId = overId.slice('drop-rail:'.length);
      if (dstBlockId !== src.blockId) {
        onMoveCard(src.blockId, src.itemId, dstBlockId, null);
      }
    }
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
    <DndContext
      sensors={sensors}
      collisionDetection={customCollision}
      onDragStart={handleDragStart}
      onDragCancel={() => setDraggingCard(null)}
      onDragEnd={handleDragEnd}
    >
      <div className="sw-glass-panel">
        {page.showCategoryRail && railBlocks.length > 0 && (
          <nav className="sw-cat-rail" aria-label="Danh mục trong trang">
            <div className="sw-cat-rail-sticky">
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
                  <DroppableRailItem
                    key={b.id}
                    block={b}
                    active={activeCatBlockId === b.id}
                    countLabel={countLabel}
                    editMode={editMode}
                    onClick={() => setActiveCatBlockId(b.id)}
                  />
                );
              })}
            </div>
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
              <SortableContext items={visibleBlocks.map((b) => `blk:${b.id}`)} strategy={rectSortingStrategy}>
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

      <DragOverlay dropAnimation={null}>
        {draggingCard ? <CardDragPreview item={draggingCard.item} tileSize={draggingCard.tileSize} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

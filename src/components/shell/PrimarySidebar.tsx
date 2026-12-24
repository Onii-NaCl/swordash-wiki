import { useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Settings,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { WikiPage } from '../../types/wiki';
import { WikiIcon } from '../../lib/icons';

function BrandBadge({ iconUrl, title }: { iconUrl?: string; title: string }) {
  const [imgErr, setImgErr] = useState(false);
  const src = iconUrl?.trim() || './favicon.jpg';
  const fallback = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('') || 'SW';

  if (imgErr || !src) {
    return <div className="sw-brand-badge">{fallback}</div>;
  }

  return (
    <img
      src={src}
      alt={title}
      className="sw-brand-logo-img"
      onError={() => setImgErr(true)}
    />
  );
}

function SortableNavRow({
  page,
  active,
  iconOnly,
  editMode,
  onSelect,
  onEdit,
  onDelete,
}: {
  page: WikiPage;
  active: boolean;
  iconOnly: boolean;
  editMode: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="sw-nav-item-wrap">
      {editMode && !iconOnly && (
        <button type="button" className="sw-nav-drag" title="Kéo để sắp xếp" {...attributes} {...listeners}>
          <GripVertical size={13} />
        </button>
      )}
      <button
        type="button"
        className={`sw-nav-item ${active ? 'is-active' : ''}`}
        onClick={onSelect}
        title={iconOnly ? page.title : undefined}
        aria-label={page.title}
      >
        <WikiIcon name={page.icon} size={17} />
        {!iconOnly && <span className="sw-nav-label">{page.title}</span>}
      </button>
      {editMode && !iconOnly && (
        <>
          <button type="button" className="sw-nav-drag" title="Sửa mục" onClick={onEdit}>
            <Pencil size={12} />
          </button>
          <button type="button" className="sw-nav-drag" title="Xóa mục" onClick={onDelete}>
            <Trash2 size={12} />
          </button>
        </>
      )}
    </div>
  );
}

export function PrimarySidebar({
  siteTitle,
  siteSubtitle,
  siteIconUrl,
  pages,
  activePageId,
  isSettingsActive,
  isBulkActive,
  canEdit,
  collapsed,
  mobileOpen,
  editMode,
  onToggleCollapse,
  onCloseMobile,
  onEditBrand,
  onSelectPage,
  onOpenBulkEditor,
  onOpenSettings,
  onAddPage,
  onEditPage,
  onDeletePage,
  onReorderPages,
}: {
  siteTitle: string;
  siteSubtitle: string;
  siteIconUrl?: string;
  pages: WikiPage[];
  activePageId: string;
  isSettingsActive: boolean;
  isBulkActive: boolean;
  canEdit: boolean;
  collapsed: boolean;
  mobileOpen: boolean;
  editMode: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onEditBrand: () => void;
  onSelectPage: (id: string) => void;
  onOpenBulkEditor: () => void;
  onOpenSettings: () => void;
  onAddPage: () => void;
  onEditPage: (page: WikiPage) => void;
  onDeletePage: (page: WikiPage) => void;
  onReorderPages: (ordered: WikiPage[]) => void;
}) {
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Never collapse labels inside the open mobile drawer
  const iconOnly = collapsed && !mobileOpen;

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
  const visualPages = groups.flatMap((g) => g.items);

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = visualPages.findIndex((p) => p.id === active.id);
    const newIdx = visualPages.findIndex((p) => p.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const targetGroup = visualPages[newIdx].navGroup || 'Chung';
    const moved = arrayMove(visualPages, oldIdx, newIdx).map((p, i) =>
      p.id === active.id ? { ...p, navGroup: targetGroup, sortOrder: i } : { ...p, sortOrder: i },
    );
    onReorderPages(moved);
  };

  return (
    <>
      {mobileOpen && <div className="sw-sidebar-backdrop" onClick={onCloseMobile} />}
      <aside className={`sw-sidebar ${iconOnly ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`}>
        <div className="sw-sidebar-brand">
          <BrandBadge key={siteIconUrl || 'default'} iconUrl={siteIconUrl} title={siteTitle} />
          {!iconOnly && (
            <div className="sw-brand-meta" style={{ flex: 1 }}>
              <div className="sw-brand-title">{siteTitle}</div>
              <div className="sw-brand-sub">{siteSubtitle}</div>
            </div>
          )}
          {!iconOnly && editMode && canEdit && (
            <button
              type="button"
              className="sw-nav-drag"
              title="Sửa tên, phụ đề & icon web"
              aria-label="Sửa tên, phụ đề và icon web"
              onClick={onEditBrand}
            >
              <Pencil size={13} />
            </button>
          )}
        </div>

        <div className="sw-sidebar-actions">
          {/* Desktop: collapse / expand toggle */}
          <button
            type="button"
            className="sw-nav-item sw-collapse-btn-desktop"
            onClick={onToggleCollapse}
            title={iconOnly ? 'Mở rộng menu' : 'Thu gọn menu'}
            aria-label={iconOnly ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {iconOnly ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            {!iconOnly && <span className="sw-nav-label">Thu gọn menu</span>}
          </button>

          {/* Mobile: close drawer button */}
          <button
            type="button"
            className="sw-nav-item sw-close-btn-mobile"
            onClick={onCloseMobile}
            aria-label="Đóng menu"
          >
            <X size={17} />
            <span className="sw-nav-label">Đóng menu</span>
          </button>
        </div>

        <div className="sw-sidebar-scroll">
          {editMode ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={visualPages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                {groups.map((grp) => {
                  const isClosed = Boolean(closedGroups[grp.name]);
                  return (
                    <div key={grp.name} className="sw-nav-group">
                      {!iconOnly && (
                        <button
                          type="button"
                          className="sw-nav-group-btn"
                          onClick={() => setClosedGroups((prev) => ({ ...prev, [grp.name]: !prev[grp.name] }))}
                        >
                          <span>{grp.name}</span>
                          {isClosed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        </button>
                      )}
                      {(!isClosed || iconOnly) && (
                        <div className="sw-nav-list">
                          {grp.items.map((p) => (
                            <SortableNavRow
                              key={p.id}
                              page={p}
                              active={!isSettingsActive && !isBulkActive && activePageId === p.id}
                              iconOnly={iconOnly}
                              editMode
                              onSelect={() => { onSelectPage(p.id); onCloseMobile(); }}
                              onEdit={() => onEditPage(p)}
                              onDelete={() => onDeletePage(p)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </SortableContext>
            </DndContext>
          ) : (
            groups.map((grp) => {
              const isClosed = Boolean(closedGroups[grp.name]);
              return (
                <div key={grp.name} className="sw-nav-group">
                  {!iconOnly && (
                    <button
                      type="button"
                      className="sw-nav-group-btn"
                      onClick={() => setClosedGroups((prev) => ({ ...prev, [grp.name]: !prev[grp.name] }))}
                    >
                      <span>{grp.name}</span>
                      {isClosed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                  {(!isClosed || iconOnly) && (
                    <div className="sw-nav-list">
                      {grp.items.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`sw-nav-item ${!isSettingsActive && !isBulkActive && activePageId === p.id ? 'is-active' : ''}`}
                          onClick={() => { onSelectPage(p.id); onCloseMobile(); }}
                          title={iconOnly ? p.title : undefined}
                          aria-label={p.title}
                        >
                          <WikiIcon name={p.icon} size={17} />
                          {!iconOnly && <span className="sw-nav-label">{p.title}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {editMode && !iconOnly && (
            <button
              type="button"
              className="sw-btn sw-btn-sm"
              onClick={onAddPage}
              style={{
                width: '100%',
                marginTop: 10,
                background: 'rgba(255,255,255,0.12)',
                color: 'var(--sidebar-text)',
                borderColor: 'rgba(255,255,255,0.22)',
              }}
            >
              <Plus size={14} /> Thêm mục mới
            </button>
          )}
        </div>

        <div className="sw-sidebar-footer">
          {canEdit && (
            <button
              type="button"
              className={`sw-nav-item ${isBulkActive ? 'is-active' : ''}`}
              onClick={() => { onOpenBulkEditor(); onCloseMobile(); }}
              title={iconOnly ? 'Sửa hàng loạt' : undefined}
              aria-label="Sửa hàng loạt"
            >
              <Table2 size={17} />
              {!iconOnly && <span className="sw-nav-label">Sửa hàng loạt</span>}
            </button>
          )}
          <button
            type="button"
            className={`sw-nav-item ${isSettingsActive ? 'is-active' : ''}`}
            onClick={() => { onOpenSettings(); onCloseMobile(); }}
            title={iconOnly ? 'Cài đặt' : undefined}
            aria-label="Cài đặt"
          >
            <Settings size={17} />
            {!iconOnly && <span className="sw-nav-label">Cài đặt</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

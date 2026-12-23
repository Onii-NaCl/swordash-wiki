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
} from 'lucide-react';
import type { WikiPage } from '../../types/wiki';
import { WikiIcon } from '../../lib/icons';

function SortableNavRow({
  page,
  active,
  collapsed,
  editMode,
  onSelect,
  onEdit,
  onDelete,
}: {
  page: WikiPage;
  active: boolean;
  collapsed: boolean;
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
      {editMode && !collapsed && (
        <button type="button" className="sw-nav-drag" title="Kéo để sắp xếp" {...attributes} {...listeners}>
          <GripVertical size={13} />
        </button>
      )}
      <button
        type="button"
        className={`sw-nav-item ${active ? 'is-active' : ''}`}
        onClick={onSelect}
        title={collapsed ? page.title : undefined}
        style={collapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
      >
        <WikiIcon name={page.icon} size={17} />
        {!collapsed && <span className="sw-nav-label">{page.title}</span>}
      </button>
      {editMode && !collapsed && (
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

  // Group pages preserving order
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

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = pages.findIndex((p) => p.id === active.id);
    const newIdx = pages.findIndex((p) => p.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const next = arrayMove(pages, oldIdx, newIdx).map((p, i) => ({ ...p, sortOrder: i }));
    onReorderPages(next);
  };

  return (
    <>
      {mobileOpen && <div className="sw-sidebar-backdrop" onClick={onCloseMobile} />}
      <aside className={`sw-sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`}>
        <div className="sw-sidebar-brand">
          <div className="sw-brand-badge">SW</div>
          {!collapsed && (
            <div className="sw-brand-meta">
              <div className="sw-brand-title">{siteTitle}</div>
              <div className="sw-brand-sub">{siteSubtitle}</div>
            </div>
          )}
        </div>

        <div className="sw-sidebar-actions">
          <button
            type="button"
            className="sw-nav-item"
            onClick={onToggleCollapse}
            style={collapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
            title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            {!collapsed && <span className="sw-nav-label">Thu gọn menu</span>}
          </button>
        </div>

        <div className="sw-sidebar-scroll">
          {editMode ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {pages.map((p) => (
                    <SortableNavRow
                      key={p.id}
                      page={p}
                      active={!isSettingsActive && activePageId === p.id}
                      collapsed={collapsed}
                      editMode
                      onSelect={() => { onSelectPage(p.id); onCloseMobile(); }}
                      onEdit={() => onEditPage(p)}
                      onDelete={() => onDeletePage(p)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            groups.map((grp) => {
              const isClosed = Boolean(closedGroups[grp.name]);
              return (
                <div key={grp.name}>
                  {!collapsed && (
                    <button
                      type="button"
                      className="sw-nav-group-btn"
                      onClick={() => setClosedGroups((prev) => ({ ...prev, [grp.name]: !prev[grp.name] }))}
                    >
                      <span>{grp.name}</span>
                      {isClosed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                  {(!isClosed || collapsed) &&
                    grp.items.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`sw-nav-item ${!isSettingsActive && activePageId === p.id ? 'is-active' : ''}`}
                        onClick={() => { onSelectPage(p.id); onCloseMobile(); }}
                        title={collapsed ? p.title : undefined}
                        style={collapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
                      >
                        <WikiIcon name={p.icon} size={17} />
                        {!collapsed && <span className="sw-nav-label">{p.title}</span>}
                      </button>
                    ))}
                </div>
              );
            })
          )}

          {editMode && !collapsed && (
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
              title={collapsed ? 'Sửa hàng loạt' : undefined}
              style={collapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
            >
              <Table2 size={17} />
              {!collapsed && <span className="sw-nav-label">Sửa hàng loạt</span>}
            </button>
          )}
          <button
            type="button"
            className={`sw-nav-item ${isSettingsActive ? 'is-active' : ''}`}
            onClick={() => { onOpenSettings(); onCloseMobile(); }}
            title={collapsed ? 'Cài đặt' : undefined}
            style={collapsed ? { justifyContent: 'center', padding: '9px 0' } : undefined}
          >
            <Settings size={17} />
            {!collapsed && <span className="sw-nav-label">Cài đặt</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <aside className="sw-detail-panel" aria-label={title}>
      <div className="sw-detail-head">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </div>
          {subtitle && <div className="sw-muted">{subtitle}</div>}
        </div>
        <button type="button" className="sw-btn sw-btn-icon" onClick={onClose} title="Đóng">
          <X size={16} />
        </button>
      </div>
      <div className="sw-detail-body">{children}</div>
    </aside>
  );
}

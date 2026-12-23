import { X } from 'lucide-react';
import { BLOCK_REGISTRY, type BlockMeta } from '../../config/blockRegistry';
import { WikiIcon } from '../../lib/icons';

export function BlockPickerModal({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (meta: BlockMeta) => void;
}) {
  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <div className="sw-modal" onClick={(e) => e.stopPropagation()} style={{ width: 'min(760px, 100%)' }}>
        <div className="sw-between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Chọn loại khối muốn thêm</h3>
          <button type="button" className="sw-btn sw-btn-icon" onClick={onClose}><X size={16} /></button>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 10,
          }}
        >
          {BLOCK_REGISTRY.map((meta) => (
            <button
              key={meta.type}
              type="button"
              className="sw-nav-tile"
              style={{ alignItems: 'flex-start' }}
              onClick={() => onPick(meta)}
            >
              <div className="sw-nav-tile-icon" style={{ width: 38, height: 38 }}>
                <WikiIcon name={meta.icon} size={18} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{meta.label}</div>
                <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 3, lineHeight: 1.35 }}>
                  {meta.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

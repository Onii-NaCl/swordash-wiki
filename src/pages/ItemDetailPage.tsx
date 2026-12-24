import { lazy, Suspense, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  Package,
  Pencil,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  CardGridData,
  CardGridItem,
  CharacterModelData,
  GalleryData,
  MonsterModelData,
  PetModelData,
  WikiBlock,
  WikiPage,
} from '../types/wiki';
import { WikiIcon } from '../lib/icons';
import type { ProgressMap } from '../lib/storage';
import { GalleryView } from '../components/blocks/BlockRenderer';

const CharacterModelBlock = lazy(() => import('../components/blocks/CharacterModelBlock'));
const PetModelBlock = lazy(() => import('../components/blocks/PetModelBlock'));
const MonsterModelBlock = lazy(() => import('../components/blocks/MonsterModelBlock'));

export function ItemDetailPage({
  page,
  block,
  item,
  progress,
  canEdit,
  onBack,
  onToggleProgress,
  onEdit,
  onDelete,
  onToast,
}: {
  page: WikiPage | null;
  block: WikiBlock;
  item: CardGridItem;
  progress: ProgressMap;
  canEdit: boolean;
  onBack: () => void;
  onToggleProgress: (k: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onToast: (msg: string, isErr?: boolean) => void;
}) {
  const data = block.data as unknown as CardGridData;
  const schema = data.fieldSchema ?? [];
  const variants = item.variants ?? [];
  const [activeVarId, setActiveVarId] = useState<string>(variants[0]?.id ?? '');

  const progressKey = `card:${block.id}:${item.id}`;
  const isDone = Boolean(progress[progressKey]);
  const selectedVariant = variants.find((v) => v.id === activeVarId) ?? variants[0] ?? null;

  const copyShareLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#/item/${block.id}/${item.id}`;
    void navigator.clipboard.writeText(url);
    onToast('Đã copy đường dẫn trực tiếp tới vật phẩm.');
  };

  const downloadItemJson = () => {
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Item_${item.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const heroMeta: Array<{ label: string; value: string; icon: React.ReactNode; tone?: string; isUrl?: boolean }> = [];
  if (item.category) heroMeta.push({ label: 'Loại', value: item.category, icon: <Package size={14} /> });
  if (item.trackable !== false) {
    heroMeta.push({
      label: 'Trạng thái',
      value: isDone ? 'Đã có / Hoàn thành' : 'Chưa đánh dấu',
      icon: <Check size={14} />,
      tone: isDone ? 'sage' : undefined,
    });
  }
  if (item.rarity) heroMeta.push({ label: 'Độ hiếm', value: item.rarity, icon: <Sparkles size={14} />, tone: item.badgeTone ?? 'gold' });
  if (item.setName) heroMeta.push({ label: 'Nhóm / Bộ', value: item.setName, icon: <Layers size={14} /> });
  if (item.source) heroMeta.push({ label: 'Nguồn', value: item.source, icon: <MapPin size={14} /> });

  for (const field of schema) {
    if (field.showInHero === false) continue;
    const val = item.customFields?.[field.id];
    if (!val) continue;
    heroMeta.push({
      label: field.label,
      value: val,
      icon: <Tag size={14} />,
      tone: field.type === 'badge' ? 'gold' : undefined,
      isUrl: field.type === 'url',
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Hero Title floating directly on atmospheric backdrop (matches Sky Planner item-detail) */}
      <div className="sw-page-hero" style={{ marginBottom: 0 }}>
        <div>
          <button type="button" className="sw-btn sw-btn-sm" onClick={onBack} style={{ marginBottom: 10 }}>
            <ArrowLeft size={14} /> Quay lại {page?.title ?? 'lưới'}
          </button>
          <h1 className="sw-page-title">{item.title}</h1>
          {item.subtitle && <p className="sw-page-subtitle">{item.subtitle}</p>}
        </div>
        {item.badge && (
          <span className={`sw-badge sw-badge-${item.badgeTone ?? 'gold'}`} style={{ fontSize: 12.5, padding: '4px 12px' }}>
            {item.badge}
          </span>
        )}
      </div>

      {/* Hero Info Card */}
      <section className="sw-glass-card">
        <div className="sw-item-hero-card">
          <div className="sw-item-media">
            {item.imageUrl ? (
              <img src={item.imageUrl} alt={item.title} className="sw-item-preview-lg" />
            ) : (
              <div className="sw-item-preview-lg">
                <WikiIcon name={item.icon || 'sword'} size={58} />
              </div>
            )}
            <div className="sw-item-preview-sm" title="Icon trong lưới">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              ) : (
                <WikiIcon name={item.icon || 'sword'} size={22} />
              )}
            </div>
          </div>

          <div>
            <div className="sw-meta-grid">
              {heroMeta.map((m, i) => (
                <div key={i}>
                  <div className="sw-meta-label">{m.label}</div>
                  <div className="sw-meta-value">
                    {m.icon}
                    {m.isUrl ? (
                      <a href={m.value} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
                        Mở liên kết
                      </a>
                    ) : m.tone ? (
                      <span className={`sw-badge sw-badge-${m.tone}`} style={{ fontSize: 12 }}>{m.value}</span>
                    ) : (
                      <span>{m.value}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {(item.tags ?? []).length > 0 && (
              <div className="sw-row" style={{ marginTop: 14, gap: 6 }}>
                {(item.tags ?? []).map((t) => (
                  <span key={t} className="sw-badge sw-badge-neutral">#{t}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Thin Action Strip (matches Sky Planner action strip under hero info) */}
        <div className="sw-action-strip">
          <div className="sw-row">
            {item.trackable !== false && (
              <button
                type="button"
                className={`sw-btn sw-btn-sm ${isDone ? 'sw-btn-olive' : 'sw-btn-primary'}`}
                onClick={() => onToggleProgress(progressKey)}
              >
                <Check size={14} /> {isDone ? 'Đã đánh dấu' : 'Đánh dấu đã có'}
              </button>
            )}
            <button type="button" className="sw-btn sw-btn-sm" onClick={copyShareLink}>
              <Copy size={13} /> Copy link
            </button>
            <button type="button" className="sw-btn sw-btn-sm" onClick={downloadItemJson}>
              <Download size={13} /> Tải Item JSON
            </button>
            {item.linkUrl && (
              <a className="sw-btn sw-btn-sm" href={item.linkUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={13} /> Nguồn ngoài
              </a>
            )}
          </div>

          {canEdit && (
            <div className="sw-row">
              <button type="button" className="sw-btn sw-btn-primary sw-btn-sm" onClick={onEdit}>
                <Pencil size={13} /> Chỉnh sửa
              </button>
              <button type="button" className="sw-btn sw-btn-danger sw-btn-sm" onClick={onDelete}>
                <Trash2 size={13} /> Xóa
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Variants / 4 Rarity Tiers (matches Sky Planner Dye versions selector card) */}
      {variants.length > 0 && (
        <section className="sw-glass-card">
          <h2 className="sw-block-title" style={{ marginBottom: 4 }}>Biến thể / Bậc phẩm chất</h2>
          <p className="sw-muted" style={{ marginTop: 0, marginBottom: 12 }}>
            Chọn từng bậc để xem thông số & hiệu ứng tương ứng.
          </p>
          <div className="sw-variants-grid">
            {variants.map((v) => {
              const active = selectedVariant?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  className={`sw-variant-card ${active ? 'is-active' : ''}`}
                  onClick={() => setActiveVarId(v.id)}
                >
                  <div className="sw-between" style={{ marginBottom: 6 }}>
                    <span className={`sw-badge sw-badge-${v.tone ?? 'gold'}`}>{v.label}</span>
                    {active && <Check size={14} />}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.4 }}>{v.summary}</div>
                </button>
              );
            })}
          </div>
          {selectedVariant?.detail && (
            <div className="sw-block-wrap" style={{ marginTop: 6 }}>
              <div className="sw-md">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedVariant.detail}</ReactMarkdown>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Extra Custom Fields (compact cards if any hidden-from-hero fields exist) */}
      {schema.some((f) => f.showInHero === false && item.customFields?.[f.id]) && (
        <section className="sw-glass-card">
          <div className="sw-stats-compact-grid">
            {schema
              .filter((f) => f.showInHero === false && item.customFields?.[f.id])
              .map((f) => (
                <div key={`cf_${f.id}`} className="sw-monster-subcard">
                  <div className="sw-meta-label">{f.label}</div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.customFields![f.id]}</div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Specs (formerly Description) & Notes */}
      {(item.description || item.notes) && (
        <section className="sw-glass-card">
          {item.description && (
            <div style={{ marginBottom: item.notes ? 18 : 0 }}>
              <h2 className="sw-block-title" style={{ marginBottom: 8 }}>Thông số</h2>
              <div className="sw-md">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.description}</ReactMarkdown>
              </div>
            </div>
          )}
          {item.notes && (
            <div className="sw-callout is-tip">
              <div className="sw-md">
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Ghi chú / Mẹo sử dụng</div>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.notes}</ReactMarkdown>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Embedded Extra Blocks (Gallery / Character / Pet / Monster Model) */}
      {(item.extraBlocks ?? []).map((eb) => (
        <section key={eb.id} className="sw-glass-card">
          {eb.title && <h2 className="sw-block-title" style={{ marginBottom: 10 }}>{eb.title}</h2>}
          {eb.type === 'gallery' && (
            <GalleryView data={eb.data as unknown as GalleryData} />
          )}
          {eb.type === 'character-model' && (
            <Suspense fallback={<div className="sw-empty">Đang nạp model nhân vật...</div>}>
              <CharacterModelBlock
                blockId={`item_${item.id}_${eb.id}`}
                data={eb.data as unknown as CharacterModelData}
                progress={progress}
                onToggleProgress={onToggleProgress}
              />
            </Suspense>
          )}
          {eb.type === 'pet-model' && (
            <Suspense fallback={<div className="sw-empty">Đang nạp model Pet...</div>}>
              <PetModelBlock
                blockId={`item_${item.id}_${eb.id}`}
                data={eb.data as unknown as PetModelData}
                progress={progress}
                onToggleProgress={onToggleProgress}
              />
            </Suspense>
          )}
          {eb.type === 'monster-model' && (
            <Suspense fallback={<div className="sw-empty">Đang nạp model quái...</div>}>
              <MonsterModelBlock
                blockId={`item_${item.id}_${eb.id}`}
                data={eb.data as unknown as MonsterModelData}
              />
            </Suspense>
          )}
        </section>
      ))}
    </div>
  );
}

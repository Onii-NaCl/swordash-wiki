import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FlipHorizontal2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PetModelData } from '../../types/wiki';
import { normalizeVi, type ProgressMap } from '../../lib/storage';
import { SpineCanvasStage, type SpineBundleSpec } from './SpineCanvasStage';

export interface PetBundleInfo {
  skelFile: string;
  atlasFile: string;
  textureFile: string;
  textureSize: [number, number];
  pma: boolean;
  slotCount: number;
  spineVersion: string;
  animations: Array<{ name: string; group: 'lobby' | 'move' | 'attack' | 'other' }>;
}

export interface PetManifestItem {
  id: string;
  name: string;
  enName?: string;
  petType: 1 | 2;
  groupLabel: string;
  iconFile: string;
  bundle: string | null;
  spineSkin: string | null;
  defaultAnim: string;
  skill?: string;
  source?: string;
  maxEnergy?: number;
}

export interface PetManifest {
  bundles: Record<string, PetBundleInfo>;
  pets: PetManifestItem[];
}

const PET_ANIM_GROUPS: Array<{ id: 'lobby' | 'move' | 'attack' | 'other'; label: string }> = [
  { id: 'lobby', label: 'Sảnh' },
  { id: 'move', label: 'Di chuyển' },
  { id: 'attack', label: 'Tấn công' },
  { id: 'other', label: 'Khác' },
];

let petManifestPromise: Promise<PetManifest> | null = null;
export function loadPetManifest(): Promise<PetManifest> {
  if (!petManifestPromise) {
    petManifestPromise = fetch('./assets/pets/pet_manifest.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`Không tải được pet_manifest.json (HTTP ${res.status})`);
        return res.json() as Promise<PetManifest>;
      })
      .catch((err) => {
        petManifestPromise = null;
        throw err;
      });
  }
  return petManifestPromise;
}

export default function PetModelBlock({
  blockId,
  data,
  progress,
  onToggleProgress,
}: {
  blockId: string;
  data: PetModelData;
  progress: ProgressMap;
  onToggleProgress: (key: string) => void;
}) {
  const [manifest, setManifest] = useState<PetManifest | null>(null);
  const [manifestErr, setManifestErr] = useState('');

  const [selectedPet, setSelectedPet] = useState(data.defaultPet || 'assist_1');
  const [selectedAnim, setSelectedAnim] = useState(data.defaultAnim || 'idle');
  const [animGroup, setAnimGroup] = useState<'lobby' | 'move' | 'attack' | 'other'>('lobby');
  const [typeFilter, setTypeFilter] = useState<'all' | 'a' | 'b'>('all');
  const [search, setSearch] = useState('');

  const [playing, setPlaying] = useState(data.autoPlay !== false);
  const [speed, setSpeed] = useState<number>(1);
  const [loopDelay, setLoopDelay] = useState<number>(1);
  const [animNonce, setAnimNonce] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const ctrlPrefKey = `sw_wiki_pet_ctrl:${blockId}`;
  const [controlsOpen, setControlsOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ctrlPrefKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* ignore */ }
    return data.showControlsByDefault !== false;
  });

  const pickerPrefKey = `sw_wiki_pet_picker:${blockId}`;
  const [pickerOpen, setPickerOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(pickerPrefKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* ignore */ }
    return data.showPickerByDefault !== false;
  });

  useEffect(() => {
    let active = true;
    loadPetManifest()
      .then((m) => {
        if (!active) return;
        setManifest(m);
      })
      .catch((err) => {
        if (!active) return;
        setManifestErr((err as Error).message);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (data.defaultPet) setSelectedPet(data.defaultPet);
  }, [data.defaultPet]);

  useEffect(() => {
    if (data.defaultAnim) setSelectedAnim(data.defaultAnim);
  }, [data.defaultAnim]);

  useEffect(() => {
    try {
      if (localStorage.getItem(ctrlPrefKey) === null) {
        setControlsOpen(data.showControlsByDefault !== false);
      }
    } catch { /* ignore */ }
  }, [ctrlPrefKey, data.showControlsByDefault]);

  useEffect(() => {
    try {
      if (localStorage.getItem(pickerPrefKey) === null) {
        setPickerOpen(data.showPickerByDefault !== false);
      }
    } catch { /* ignore */ }
  }, [pickerPrefKey, data.showPickerByDefault]);

  const toggleControls = () => {
    setControlsOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(ctrlPrefKey, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const togglePicker = () => {
    setPickerOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(pickerPrefKey, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const petOverrides = data.petOverrides ?? {};
  const animOverrides = data.animOverrides ?? {};

  const visiblePets = useMemo(() => {
    if (!manifest) return [];
    return manifest.pets
      .filter((p) => !petOverrides[p.id]?.hidden)
      .map((p) => {
        const ov = petOverrides[p.id];
        return {
          ...p,
          name: ov?.displayName?.trim() || p.name,
          source: ov?.source?.trim() || p.source || '',
          skill: ov?.note?.trim() || p.skill || '',
        };
      });
  }, [manifest, petOverrides]);

  const filteredPets = useMemo(() => {
    const q = normalizeVi(search);
    return visiblePets.filter((p) => {
      if (typeFilter === 'a' && p.petType !== 1) return false;
      if (typeFilter === 'b' && p.petType !== 2) return false;
      if (q && !normalizeVi(`${p.name} ${p.id} ${p.enName ?? ''} ${p.groupLabel} ${p.skill ?? ''}`).includes(q)) return false;
      return true;
    });
  }, [visiblePets, typeFilter, search]);

  const curPet = visiblePets.find((p) => p.id === selectedPet) ?? visiblePets[0];
  const curBundleKey = curPet?.bundle ?? null;
  const curBundle = curBundleKey && manifest?.bundles ? manifest.bundles[curBundleKey] : null;

  const preloadBundles = useMemo<SpineBundleSpec[]>(() => {
    if (!manifest?.bundles) return [];
    return Object.entries(manifest.bundles).map(([bKey, info]) => {
      const firstPet = manifest.pets.find((p) => p.bundle === bKey && p.spineSkin);
      return {
        skelFile: info.skelFile,
        atlasFile: info.atlasFile,
        textureFile: info.textureFile,
        defaultSkin: firstPet?.spineSkin || 'a1',
      };
    });
  }, [manifest]);

  const visibleAnims = useMemo(() => {
    if (!curBundle) return [];
    return curBundle.animations
      .filter((a) => !animOverrides[a.name]?.hidden)
      .map((a) => {
        const ov = animOverrides[a.name];
        return {
          ...a,
          displayName: ov?.displayName?.trim() || a.name,
          note: ov?.note?.trim() || '',
        };
      });
  }, [curBundle, animOverrides]);

  const groupAnims = useMemo(() => {
    const inGroup = visibleAnims.filter((a) => a.group === animGroup);
    return inGroup.length > 0 ? inGroup : visibleAnims;
  }, [visibleAnims, animGroup]);

  const cyclePet = (dir: -1 | 1) => {
    if (visiblePets.length === 0) return;
    const idx = visiblePets.findIndex((p) => p.id === selectedPet);
    const next = (idx + dir + visiblePets.length) % visiblePets.length;
    setSelectedPet(visiblePets[next].id);
  };

  if (manifestErr) {
    return <div className="sw-empty">Lỗi nạp danh sách Pet: {manifestErr}</div>;
  }

  const isCompact = data.layoutMode === 'compact';
  const stageH = data.stageHeight ?? 440;
  const hasSpine = Boolean(curBundle && curPet?.spineSkin);

  if (data.onlyModel) {
    return (
      <div className="sw-wardrobe-layout is-only-model">
        <div className="sw-spine-stage-wrap">
          {hasSpine && curBundle ? (
            <SpineCanvasStage
              basePath="./assets/pets/spine/"
              skinName={curPet!.spineSkin!}
              weaponName="none"
              animName={data.defaultAnim || selectedAnim}
              playing={playing}
              speed={speed}
              loopDelay={loopDelay}
              flipX={flipX}
              zoom={zoom}
              panX={pan.x}
              panY={pan.y}
              height={stageH}
              pma={curBundle.pma}
              skelFile={curBundle.skelFile}
              atlasFile={curBundle.atlasFile}
              textureFile={curBundle.textureFile}
              preloadBundles={preloadBundles}
              loadingText="Đang tải model Pet Spine 4.1..."
              onPanDelta={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
            />
          ) : (
            <div className="sw-pet-drone-stage" style={{ height: stageH }}>
              {curPet?.iconFile && (
                <img
                  src={`./assets/pets/icons/${curPet.iconFile}`}
                  alt={curPet.name}
                  className="sw-pet-drone-img"
                />
              )}
              <div className="sw-pet-drone-pedestal" />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`sw-wardrobe-layout ${isCompact ? 'is-compact' : ''} ${!pickerOpen ? 'is-picker-hidden' : ''}`}>
      {/* Left: Spine 4.1 Animated Pet Stage or Type-B Drone Stage */}
      <div className="sw-spine-stage-card">
        <div className="sw-spine-stage-wrap">
          {hasSpine && curBundle ? (
            <SpineCanvasStage
              basePath="./assets/pets/spine/"
              skinName={curPet!.spineSkin!}
              weaponName="none"
              animName={selectedAnim}
              playing={playing}
              speed={speed}
              loopDelay={loopDelay}
              animNonce={animNonce}
              flipX={flipX}
              zoom={zoom}
              panX={pan.x}
              panY={pan.y}
              height={stageH}
              pma={curBundle.pma}
              skelFile={curBundle.skelFile}
              atlasFile={curBundle.atlasFile}
              textureFile={curBundle.textureFile}
              preloadBundles={preloadBundles}
              loadingText="Đang tải model Pet Spine 4.1..."
              onPanDelta={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
            />
          ) : (
            <div className="sw-pet-drone-stage" style={{ height: stageH }}>
              {curPet?.iconFile && (
                <img
                  src={`./assets/pets/icons/${curPet.iconFile}`}
                  alt={curPet.name}
                  className="sw-pet-drone-img"
                  style={{ transform: flipX ? 'scaleX(-1)' : undefined }}
                />
              )}
              <div className="sw-pet-drone-pedestal" />
              <span className="sw-badge sw-badge-neutral">
                {curPet?.petType === 1 ? 'Model 3D Mesh · Hiển thị UI 2D' : 'Drone Hệ B · Hiển thị UI 2D'}
              </span>
            </div>
          )}

          <div className="sw-spine-stage-actions">
            {hasSpine && (
              <button
                type="button"
                className={`sw-spine-ctrl-toggle ${controlsOpen ? 'is-active' : ''}`}
                onClick={toggleControls}
                title={controlsOpen ? 'Ẩn thanh tốc độ & điều khiển' : 'Hiện thanh tốc độ & điều khiển'}
                aria-label={controlsOpen ? 'Ẩn thanh tốc độ và điều khiển' : 'Hiện thanh tốc độ và điều khiển'}
              >
                <SlidersHorizontal size={14} />
              </button>
            )}
            <button
              type="button"
              className={`sw-spine-ctrl-toggle ${pickerOpen ? 'is-active' : ''}`}
              onClick={togglePicker}
              title={pickerOpen ? 'Thu gọn bảng chọn Pet' : 'Mở bảng chọn Pet'}
              aria-label={pickerOpen ? 'Thu gọn bảng chọn Pet' : 'Mở bảng chọn Pet'}
            >
              {pickerOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            </button>
          </div>
        </div>

        {/* Quick Prev / Next Pet Switcher */}
        <div className="sw-spine-quickbar" style={{ gridTemplateColumns: '1fr' }}>
          <div className="sw-spine-switcher">
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cyclePet(-1)} title="Pet trước">
              <ChevronLeft size={15} />
            </button>
            <div className="sw-spine-switcher-meta">
              <div className="sw-spine-switcher-label">Pet đang xem</div>
              <div className="sw-spine-switcher-val">
                {curPet ? `${curPet.name} (${curPet.groupLabel})` : selectedPet}
              </div>
            </div>
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cyclePet(1)} title="Pet tiếp">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Playback & Camera Controls */}
        {hasSpine && controlsOpen && (
          <div className="sw-spine-controls">
            <div className="sw-row" style={{ gap: 5 }}>
              <button type="button" className="sw-btn sw-btn-sm" onClick={() => setPlaying((v) => !v)}>
                {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? 'Tạm dừng' : 'Phát'}
              </button>
              {[0.5, 1, 1.5].map((sp) => (
                <button key={sp} type="button" className={`sw-chip ${speed === sp ? 'is-active' : ''}`} onClick={() => setSpeed(sp)}>
                  {sp}×
                </button>
              ))}
            </div>
            <div className="sw-row" style={{ gap: 4 }}>
              <span className="sw-muted" style={{ fontSize: 11 }}>Trễ lặp:</span>
              {[0, 0.5, 1, 1.5, 2].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`sw-chip ${loopDelay === d ? 'is-active' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  onClick={() => setLoopDelay(d)}
                  title="Khoảng nghỉ giữa mỗi lần lặp animation tấn công"
                >
                  {d}s
                </button>
              ))}
            </div>
            <div className="sw-row" style={{ gap: 4 }}>
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Lật trái/phải" onClick={() => setFlipX((v) => !v)}>
                <FlipHorizontal2 size={14} />
              </button>
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Thu nhỏ" onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}>
                <ZoomOut size={14} />
              </button>
              <span className="sw-muted sw-mono" style={{ minWidth: 38, textAlign: 'center', fontSize: 11.5 }}>{Math.round(zoom * 100)}%</span>
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Phóng to" onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))}>
                <ZoomIn size={14} />
              </button>
              <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" title="Đặt lại góc nhìn" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setFlipX(false); }}>
                <RotateCcw size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Active Pet Info Box */}
        {curPet && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 10px', borderRadius: 8, background: 'var(--surface-card)', border: '1px solid var(--border)' }}>
            <div>
              <strong>{curPet.name}</strong>
              {curPet.enName && <span className="sw-muted"> ({curPet.enName})</span>}
              {curPet.source && <span> · {curPet.source}</span>}
            </div>
            {curPet.skill && <div className="sw-muted" style={{ marginTop: 3 }}>{curPet.skill}</div>}
          </div>
        )}
      </div>

      {/* Right: Pet Picker Grid & Animations (collapsible) */}
      {pickerOpen && (
        <div className="sw-wardrobe-panel">
          {isCompact ? (
            <div className="sw-field" style={{ marginBottom: 4 }}>
              <label className="sw-label">Chọn nhanh Pet</label>
              <select className="sw-select" value={selectedPet} onChange={(e) => setSelectedPet(e.target.value)}>
                {visiblePets.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.groupLabel})</option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="sw-row" style={{ gap: 6 }}>
                <div style={{ position: 'relative', flex: '1 1 150px' }}>
                  <Search size={13} style={{ position: 'absolute', left: 9, top: 9, opacity: 0.6 }} />
                  <input
                    className="sw-input"
                    style={{ padding: '5px 8px 5px 27px', fontSize: 12.5 }}
                    placeholder="Tìm Pet..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                {([
                  { id: 'all', label: `Tất cả (${visiblePets.length})` },
                  { id: 'a', label: 'Hệ A (Spine)' },
                  { id: 'b', label: 'Hệ B (Drone)' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`sw-chip ${typeFilter === f.id ? 'is-active' : ''}`}
                    onClick={() => setTypeFilter(f.id)}
                    style={{ fontSize: 11.5, padding: '4px 9px' }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="sw-wardrobe-grid">
                {filteredPets.map((p) => {
                  const pKey = `pet:${blockId}:${p.id}`;
                  const owned = Boolean(progress[pKey]);
                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      className={`sw-wardrobe-tile ${selectedPet === p.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedPet(p.id)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedPet(p.id)}
                      title={`${p.name} (${p.id})`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <img
                          src={`./assets/pets/icons/${p.iconFile}`}
                          alt={p.name}
                          className="sw-pet-tile-icon"
                          loading="lazy"
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="sw-wardrobe-tile-name">{p.name}</div>
                          <div className="sw-wardrobe-tile-sub">{p.groupLabel}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`sw-tile-check ${owned ? 'is-done' : ''}`}
                        style={{ top: 6, right: 6, bottom: 'auto' }}
                        title={owned ? 'Bỏ đánh dấu đã có' : 'Đánh dấu đã có'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleProgress(pKey);
                        }}
                      >
                        <Check size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Animation Group & Buttons (only when current pet has Spine) */}
          {hasSpine && curBundle && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div className="sw-label" style={{ marginBottom: 6 }}>Hành động / Animation ({visibleAnims.length})</div>
              <div className="sw-row" style={{ gap: 5, marginBottom: 8 }}>
                {PET_ANIM_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`sw-chip ${animGroup === g.id ? 'is-active' : ''}`}
                    style={{ fontSize: 11.5, padding: '3px 9px' }}
                    onClick={() => setAnimGroup(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <div className="sw-row" style={{ gap: 5, maxHeight: 110, overflowY: 'auto' }}>
                {groupAnims.map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    className={`sw-btn sw-btn-sm ${selectedAnim === a.name ? 'sw-btn-olive' : ''}`}
                    style={{ fontSize: 11.5, padding: '4px 8px' }}
                    title={a.note ? `${a.name}: ${a.note}` : a.name}
                    onClick={() => {
                      setSelectedAnim(a.name);
                      setAnimNonce((n) => n + 1);
                      setPlaying(true);
                    }}
                  >
                    {a.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

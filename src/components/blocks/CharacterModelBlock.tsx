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
import type { CharacterModelData } from '../../types/wiki';
import { normalizeVi, type ProgressMap } from '../../lib/storage';
import { SpineCanvasStage, type SpineBundleSpec } from './SpineCanvasStage';

export interface ManifestSkin {
  id: string;
  bundle?: string;
  spineSkin?: string;
  skinId?: string;
  name: string;
  enName?: string;
  series?: string;
  seriesLabel?: string;
  source?: string;
  note?: string;
  isMod?: boolean;
  isDouyin?: boolean;
}

export interface ManifestBundleInfo {
  skelFile: string;
  atlasFile: string;
  textureFile: string;
  textureSize: [number, number];
  pma: boolean;
  slotCount?: number;
  spineVersion?: string;
}

export interface ManifestWeapon {
  id: string;
  equipId?: string;
  name: string;
  enName?: string;
  source?: string;
  isMod?: boolean;
}

export interface ManifestAnim {
  name: string;
  group: 'lobby' | 'move' | 'attack' | 'skill' | 'ult' | 'other';
}

export interface Hero01Manifest {
  spineVersion: string;
  atlasFile: string;
  skelFile: string;
  textureFile: string;
  textureSize: [number, number];
  pma: boolean;
  slotCount: number;
  bundles?: Record<string, ManifestBundleInfo>;
  bodySkins: ManifestSkin[];
  weaponSkins: ManifestWeapon[];
  animations: ManifestAnim[];
}

const ANIM_GROUPS: Array<{ id: ManifestAnim['group']; label: string }> = [
  { id: 'lobby', label: 'Sảnh' },
  { id: 'move', label: 'Di chuyển' },
  { id: 'attack', label: 'Đánh thường' },
  { id: 'skill', label: 'Kỹ năng' },
  { id: 'ult', label: 'ULT' },
  { id: 'other', label: 'Khác' },
];

let manifestPromise: Promise<Hero01Manifest> | null = null;
export function loadHero01Manifest(): Promise<Hero01Manifest> {
  if (!manifestPromise) {
    manifestPromise = fetch('./assets/spine/hero01_manifest.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`Không tải được hero01_manifest.json (HTTP ${res.status})`);
        return res.json() as Promise<Hero01Manifest>;
      })
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export default function CharacterModelBlock({
  blockId,
  data,
  progress,
  onToggleProgress,
}: {
  blockId: string;
  data: CharacterModelData;
  progress: ProgressMap;
  onToggleProgress: (key: string) => void;
}) {
  const [manifest, setManifest] = useState<Hero01Manifest | null>(null);
  const [manifestErr, setManifestErr] = useState('');

  const [selectedSkin, setSelectedSkin] = useState(data.defaultSkin || 'a1');
  const [selectedWeapon, setSelectedWeapon] = useState(data.defaultWeapon || 'weapon/weapon1');
  const [selectedAnim, setSelectedAnim] = useState(data.defaultAnim || 'idle_outdoor');
  const [animGroup, setAnimGroup] = useState<ManifestAnim['group']>('lobby');

  const [playing, setPlaying] = useState(data.autoPlay !== false);
  const [speed, setSpeed] = useState<number>(1);
  const [loopDelay, setLoopDelay] = useState<number>(1);
  const [animNonce, setAnimNonce] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const ctrlPrefKey = `sw_wiki_spine_ctrl:${blockId}`;
  const [controlsOpen, setControlsOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ctrlPrefKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* ignore */ }
    return data.showControlsByDefault !== false;
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ctrlPrefKey);
      if (saved === null) {
        setControlsOpen(data.showControlsByDefault !== false);
      }
    } catch { /* ignore */ }
  }, [ctrlPrefKey, data.showControlsByDefault]);

  const toggleControls = () => {
    setControlsOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(ctrlPrefKey, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const pickerPrefKey = `sw_wiki_spine_picker:${blockId}`;
  const [pickerOpen, setPickerOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(pickerPrefKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* ignore */ }
    return data.showPickerByDefault !== false;
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(pickerPrefKey);
      if (saved === null) {
        setPickerOpen(data.showPickerByDefault !== false);
      }
    } catch { /* ignore */ }
  }, [pickerPrefKey, data.showPickerByDefault]);

  const togglePicker = () => {
    setPickerOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(pickerPrefKey, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const [panelTab, setPanelTab] = useState<'skin' | 'weapon'>('skin');
  const [originFilter, setOriginFilter] = useState<'all' | 'stock' | 'mod'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    loadHero01Manifest()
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
    if (data.defaultSkin) setSelectedSkin(data.defaultSkin);
  }, [data.defaultSkin]);
  useEffect(() => {
    if (data.defaultWeapon) setSelectedWeapon(data.defaultWeapon);
  }, [data.defaultWeapon]);
  useEffect(() => {
    if (data.defaultAnim) setSelectedAnim(data.defaultAnim);
  }, [data.defaultAnim]);

  const showDouyin = Boolean(data.showDouyin);
  const showMod = data.showModItems !== false;
  const effOriginFilter = showMod ? originFilter : 'all';
  const skinOverrides = data.skinOverrides ?? {};
  const weaponOverrides = data.weaponOverrides ?? {};
  const animOverrides = data.animOverrides ?? {};

  const visibleSkins = useMemo(() => {
    if (!manifest) return [];
    return manifest.bodySkins
      .filter((s) => {
        if (s.isDouyin && !showDouyin) return false;
        if (s.isMod && !showMod) return false;
        if (skinOverrides[s.id]?.hidden) return false;
        return true;
      })
      .map((s) => {
        const ov = skinOverrides[s.id];
        return {
          ...s,
          name: ov?.displayName?.trim() || s.name,
          source: ov?.source?.trim() || s.source || '',
          note: ov?.note?.trim() || s.note || '',
        };
      });
  }, [manifest, showDouyin, showMod, skinOverrides]);

  const visibleWeapons = useMemo(() => {
    if (!manifest) return [];
    return manifest.weaponSkins
      .filter((w) => {
        if (w.isMod && !showMod) return false;
        if (weaponOverrides[w.id]?.hidden) return false;
        return true;
      })
      .map((w) => {
        const ov = weaponOverrides[w.id];
        return {
          ...w,
          name: ov?.displayName?.trim() || w.name,
          source: ov?.source?.trim() || w.source || '',
          note: ov?.note?.trim() || '',
        };
      });
  }, [manifest, showMod, weaponOverrides]);

  const filteredSkins = useMemo(() => {
    const q = normalizeVi(search);
    return visibleSkins.filter((s) => {
      if (effOriginFilter === 'stock' && s.isMod) return false;
      if (effOriginFilter === 'mod' && !s.isMod) return false;
      if (q && !normalizeVi(`${s.name} ${s.id} ${s.enName ?? ''} ${s.seriesLabel ?? ''} ${s.source}`).includes(q)) return false;
      return true;
    });
  }, [visibleSkins, effOriginFilter, search]);

  const filteredWeapons = useMemo(() => {
    const q = normalizeVi(search);
    return visibleWeapons.filter((w) => {
      if (effOriginFilter === 'stock' && w.isMod) return false;
      if (effOriginFilter === 'mod' && !w.isMod) return false;
      if (q && !normalizeVi(`${w.name} ${w.id} ${w.equipId ?? ''} ${w.enName ?? ''} ${w.source}`).includes(q)) return false;
      return true;
    });
  }, [visibleWeapons, effOriginFilter, search]);

  const preloadBundles = useMemo<SpineBundleSpec[]>(() => {
    if (!manifest?.bundles) return [];
    return Object.entries(manifest.bundles).map(([bKey, info]) => {
      const firstSkin = manifest.bodySkins.find((s) => (s.bundle || 'hero01') === bKey && !s.isDouyin);
      return {
        skelFile: info.skelFile,
        atlasFile: info.atlasFile,
        textureFile: info.textureFile,
        defaultSkin: firstSkin?.spineSkin || firstSkin?.id,
      };
    });
  }, [manifest]);

  const curSkinMeta = visibleSkins.find((s) => s.id === selectedSkin) ?? visibleSkins[0];
  const curBundleKey = curSkinMeta?.bundle || 'hero01';
  const curBundle = manifest?.bundles?.[curBundleKey];
  const curSpineSkinName = curSkinMeta?.spineSkin || curSkinMeta?.id || selectedSkin;
  const curWeaponMeta = selectedWeapon === 'none'
    ? null
    : visibleWeapons.find((w) => w.id === selectedWeapon);

  const cycleSkin = (dir: -1 | 1) => {
    if (visibleSkins.length === 0) return;
    const idx = visibleSkins.findIndex((s) => s.id === selectedSkin);
    const next = (idx + dir + visibleSkins.length) % visibleSkins.length;
    setSelectedSkin(visibleSkins[next].id);
  };

  const cycleWeapon = (dir: -1 | 1) => {
    const list = ['none', ...visibleWeapons.map((w) => w.id)];
    const idx = list.indexOf(selectedWeapon);
    const next = (idx + dir + list.length) % list.length;
    setSelectedWeapon(list[next]);
  };

  const visibleAnims = useMemo(() => {
    if (!manifest) return [];
    return manifest.animations
      .filter((a) => !animOverrides[a.name]?.hidden)
      .map((a) => {
        const ov = animOverrides[a.name];
        return {
          ...a,
          displayName: ov?.displayName?.trim() || a.name,
          note: ov?.note?.trim() || '',
        };
      });
  }, [manifest, animOverrides]);

  const groupAnims = useMemo(() => {
    return visibleAnims.filter((a) => a.group === animGroup);
  }, [visibleAnims, animGroup]);

  const stageHeight = Math.min(720, Math.max(280, data.stageHeight || 460));
  const isCompact = data.layoutMode === 'compact';

  if (manifestErr) {
    return (
      <div className="sw-empty" style={{ color: 'var(--danger)' }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Chưa tải được dữ liệu model Spine 4.1</div>
        <div style={{ fontSize: 12.5 }}>{manifestErr}</div>
        <div className="sw-muted" style={{ marginTop: 6 }}>
          Chạy <code>python Swordash/wiki_web/tools/extract_spine_web_assets.py</code> để trích xuất file vào <code>public/assets/spine/</code>.
        </div>
      </div>
    );
  }

  if (data.onlyModel) {
    return (
      <div className="sw-wardrobe-layout is-only-model">
        <div className="sw-spine-stage-wrap">
          <SpineCanvasStage
            skinName={curSpineSkinName}
            weaponName={data.defaultWeapon || selectedWeapon}
            animName={data.defaultAnim || selectedAnim}
            playing={playing}
            speed={speed}
            loopDelay={loopDelay}
            flipX={flipX}
            zoom={zoom}
            panX={pan.x}
            panY={pan.y}
            height={stageHeight}
            pma={curBundle?.pma ?? manifest?.pma ?? false}
            skelFile={curBundle?.skelFile ?? manifest?.skelFile}
            atlasFile={curBundle?.atlasFile ?? manifest?.atlasFile}
            textureFile={curBundle?.textureFile ?? manifest?.textureFile}
            preloadBundles={preloadBundles}
            loadingText="Đang tải model Spine 4.1..."
            onPanDelta={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`sw-wardrobe-layout ${isCompact ? 'is-compact' : ''} ${!pickerOpen ? 'is-picker-hidden' : ''}`}>
      {/* Left: Animated Spine 4.1 Stage + Quick Switchers */}
      <div className="sw-spine-stage-card">
        <div className="sw-spine-stage-wrap">
          <SpineCanvasStage
            skinName={curSpineSkinName}
            weaponName={selectedWeapon}
            animName={selectedAnim}
            playing={playing}
            speed={speed}
            loopDelay={loopDelay}
            animNonce={animNonce}
            flipX={flipX}
            zoom={zoom}
            panX={pan.x}
            panY={pan.y}
            height={isCompact ? Math.min(stageHeight, 380) : stageHeight}
            pma={curBundle?.pma ?? manifest?.pma ?? false}
            skelFile={curBundle?.skelFile ?? manifest?.skelFile}
            atlasFile={curBundle?.atlasFile ?? manifest?.atlasFile}
            textureFile={curBundle?.textureFile ?? manifest?.textureFile}
            preloadBundles={preloadBundles}
            loadingText="Đang tải model Spine 4.1 (Sanny & tủ đồ)..."
            onPanDelta={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
          />
          <div className="sw-spine-stage-actions">
            <button
              type="button"
              className={`sw-spine-ctrl-toggle ${controlsOpen ? 'is-active' : ''}`}
              onClick={toggleControls}
              title={controlsOpen ? 'Ẩn thanh tốc độ & điều khiển' : 'Hiện thanh tốc độ & điều khiển'}
              aria-label={controlsOpen ? 'Ẩn thanh tốc độ và điều khiển' : 'Hiện thanh tốc độ và điều khiển'}
            >
              <SlidersHorizontal size={14} />
            </button>
            <button
              type="button"
              className={`sw-spine-ctrl-toggle ${pickerOpen ? 'is-active' : ''}`}
              onClick={togglePicker}
              title={pickerOpen ? 'Thu gọn bảng chọn Skin / Vũ khí' : 'Mở bảng chọn Skin / Vũ khí'}
              aria-label={pickerOpen ? 'Thu gọn bảng chọn Skin và Vũ khí' : 'Mở bảng chọn Skin và Vũ khí'}
            >
              {pickerOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            </button>
          </div>
        </div>

        {/* Quick Skin & Weapon Arrow Switchers */}
        <div className="sw-spine-quickbar">
          <div className="sw-spine-switcher">
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cycleSkin(-1)} title="Skin trước">
              <ChevronLeft size={15} />
            </button>
            <div className="sw-spine-switcher-meta">
              <div className="sw-spine-switcher-label">Skin đang mặc</div>
              <div className="sw-spine-switcher-val">
                {curSkinMeta ? curSkinMeta.name : selectedSkin}
              </div>
            </div>
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cycleSkin(1)} title="Skin tiếp">
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="sw-spine-switcher">
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cycleWeapon(-1)} title="Vũ khí trước">
              <ChevronLeft size={15} />
            </button>
            <div className="sw-spine-switcher-meta">
              <div className="sw-spine-switcher-label">Vũ khí cầm tay</div>
              <div className="sw-spine-switcher-val">
                {selectedWeapon === 'none' ? 'Không cầm' : curWeaponMeta?.name ?? selectedWeapon}
              </div>
            </div>
            <button type="button" className="sw-btn sw-btn-icon sw-btn-sm" onClick={() => cycleWeapon(1)} title="Vũ khí tiếp">
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Playback & Camera Controls (toggleable by viewer + admin default) */}
        {controlsOpen && (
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
                  title="Khoảng nghỉ giữa mỗi lần lặp animation tấn công / kỹ năng"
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

        {/* Active Skin/Weapon Details */}
        {(curSkinMeta?.note || curSkinMeta?.source || curWeaponMeta?.source) && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 10px', borderRadius: 8, background: 'var(--surface-card)', border: '1px solid var(--border)' }}>
            {curSkinMeta && (
              <div>
                <strong>{curSkinMeta.name}</strong>
                {curSkinMeta.isMod && <span className="sw-badge sw-badge-red" style={{ marginLeft: 6 }}>Mod</span>}
                {curSkinMeta.source && <span> · {curSkinMeta.source}</span>}
                {curSkinMeta.note && <div className="sw-muted" style={{ marginTop: 2 }}>{curSkinMeta.note}</div>}
              </div>
            )}
            {curWeaponMeta && (
              <div style={{ marginTop: 4 }}>
                Vũ khí: <strong>{curWeaponMeta.name}</strong>
                {curWeaponMeta.equipId && <span className="sw-muted sw-mono"> (#{curWeaponMeta.equipId})</span>}
                {curWeaponMeta.isMod && <span className="sw-badge sw-badge-gold" style={{ marginLeft: 6 }}>Mod</span>}
                {curWeaponMeta.source && <span className="sw-muted"> · {curWeaponMeta.source}</span>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Wardrobe Picker or Compact Selector */}
      {pickerOpen && (
      <div className="sw-wardrobe-panel">
        {isCompact ? (
          <>
            <div className="sw-field" style={{ marginBottom: 4 }}>
              <label className="sw-label">Chọn nhanh Skin</label>
              <select className="sw-select" value={selectedSkin} onChange={(e) => setSelectedSkin(e.target.value)}>
                {visibleSkins.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} {s.isMod ? '[Mod]' : ''}</option>
                ))}
              </select>
            </div>
            <div className="sw-field" style={{ marginBottom: 4 }}>
              <label className="sw-label">Chọn nhanh Vũ khí</label>
              <select className="sw-select" value={selectedWeapon} onChange={(e) => setSelectedWeapon(e.target.value)}>
                <option value="none">— Không cầm vũ khí —</option>
                {visibleWeapons.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} {w.isMod ? '[Mod]' : ''}</option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <>
            <div className="sw-wardrobe-tabs">
              <button
                type="button"
                className={`sw-btn sw-btn-sm ${panelTab === 'skin' ? 'sw-btn-primary' : ''}`}
                onClick={() => setPanelTab('skin')}
              >
                Skin ({visibleSkins.length})
              </button>
              <button
                type="button"
                className={`sw-btn sw-btn-sm ${panelTab === 'weapon' ? 'sw-btn-primary' : ''}`}
                onClick={() => setPanelTab('weapon')}
              >
                Vũ khí ({visibleWeapons.length})
              </button>
            </div>

            <div className="sw-row" style={{ gap: 6 }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 130 }}>
                <Search size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  className="sw-input"
                  style={{ paddingLeft: 29, paddingBlock: 6, fontSize: 12.5 }}
                  placeholder={panelTab === 'skin' ? 'Tìm skin...' : 'Tìm vũ khí...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {showMod && (['all', 'stock', 'mod'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`sw-chip ${originFilter === f ? 'is-active' : ''}`}
                  onClick={() => setOriginFilter(f)}
                  style={{ fontSize: 11.5, padding: '4px 9px' }}
                >
                  {f === 'all' ? 'Tất cả' : f === 'stock' ? 'Gốc' : 'Mod'}
                </button>
              ))}
            </div>

            {panelTab === 'skin' ? (
              <div className="sw-wardrobe-grid">
                {filteredSkins.map((s) => {
                  const pKey = `skin:${blockId}:${s.id}`;
                  const owned = Boolean(progress[pKey]);
                  return (
                    <div
                      key={s.id}
                      role="button"
                      tabIndex={0}
                      className={`sw-wardrobe-tile ${selectedSkin === s.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedSkin(s.id)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedSkin(s.id)}
                      title={`${s.name} (${s.id})`}
                    >
                      {showMod && (
                        <div className="sw-row" style={{ gap: 4, marginBottom: 2 }}>
                          {s.isMod ? (
                            <span className="sw-badge sw-badge-red" style={{ fontSize: 9.5, padding: '1px 5px' }}>Mod</span>
                          ) : (
                            <span className="sw-badge sw-badge-neutral" style={{ fontSize: 9.5, padding: '1px 5px' }}>Gốc</span>
                          )}
                        </div>
                      )}
                      <div className="sw-wardrobe-tile-name">{s.name}</div>
                      <div className="sw-wardrobe-tile-sub">{s.seriesLabel || s.id}</div>
                      <button
                        type="button"
                        className={`sw-tile-check ${owned ? 'is-done' : ''}`}
                        style={{ top: 6, right: 6, bottom: 'auto' }}
                        title={owned ? 'Bỏ đánh dấu đã có' : 'Đánh dấu đã có (lưu riêng máy bạn)'}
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
            ) : (
              <div className="sw-wardrobe-grid">
                <div
                  role="button"
                  tabIndex={0}
                  className={`sw-wardrobe-tile ${selectedWeapon === 'none' ? 'is-active' : ''}`}
                  onClick={() => setSelectedWeapon('none')}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedWeapon('none')}
                >
                  <span className="sw-badge sw-badge-neutral" style={{ fontSize: 9.5, padding: '1px 5px', width: 'fit-content' }}>Trống</span>
                  <div className="sw-wardrobe-tile-name">Không cầm</div>
                  <div className="sw-wardrobe-tile-sub">Ẩn vũ khí</div>
                </div>
                {filteredWeapons.map((w) => {
                  const pKey = `weapon:${blockId}:${w.id}`;
                  const owned = Boolean(progress[pKey]);
                  return (
                    <div
                      key={w.id}
                      role="button"
                      tabIndex={0}
                      className={`sw-wardrobe-tile ${selectedWeapon === w.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedWeapon(w.id)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedWeapon(w.id)}
                      title={`${w.name} (${w.id})`}
                    >
                      {showMod && (
                        <div className="sw-row" style={{ gap: 4, marginBottom: 2 }}>
                          {w.isMod ? (
                            <span className="sw-badge sw-badge-gold" style={{ fontSize: 9.5, padding: '1px 5px' }}>Mod</span>
                          ) : (
                            <span className="sw-badge sw-badge-neutral" style={{ fontSize: 9.5, padding: '1px 5px' }}>Gốc</span>
                          )}
                        </div>
                      )}
                      <div className="sw-wardrobe-tile-name">{w.name}</div>
                      <div className="sw-wardrobe-tile-sub">{w.equipId ? `#${w.equipId}` : w.id.replace('weapon/', '')}</div>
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
            )}
          </>
        )}

        {/* Animation Group & Buttons */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <div className="sw-label" style={{ marginBottom: 6 }}>Hành động / Animation ({visibleAnims.length})</div>
          <div className="sw-row" style={{ gap: 5, marginBottom: 8 }}>
            {ANIM_GROUPS.map((g) => (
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
      </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlipHorizontal2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MonsterModelData } from '../../types/wiki';
import { SpineCanvasStage } from './SpineCanvasStage';

export interface MonsterManifestItem {
  id: string;
  name: string;
  tier: 'normal' | 'elite' | 'boss';
  tierLabel: string;
  bundleFile: string;
  skelFile: string;
  atlasFile: string;
  textureFile: string;
  textureSize: [number, number];
  pma: boolean;
  spineVersion: string;
  skins: string[];
  animations: Array<{ name: string; group: 'lobby' | 'move' | 'attack' | 'hit_dead' | 'other' }>;
  defaultForm: string;
  defaultAnim: string;
  stats?: Record<string, string>;
}

export interface MonsterManifest {
  monsters: MonsterManifestItem[];
}

const ANIM_GROUPS: Array<{ id: 'lobby' | 'move' | 'attack' | 'hit_dead' | 'other'; label: string }> = [
  { id: 'lobby', label: 'Đứng yên' },
  { id: 'move', label: 'Di chuyển' },
  { id: 'attack', label: 'Tấn công' },
  { id: 'hit_dead', label: 'Trúng đòn / Chết' },
  { id: 'other', label: 'Khác' },
];

function classifyAnimName(name: string): 'lobby' | 'move' | 'attack' | 'hit_dead' | 'other' {
  const n = name.toLowerCase();
  if (['idle', 'idle_1', 'idle_2', 'stand', 'come', 'born', 'show'].includes(n)) return 'lobby';
  if (/^(walk|run|move|jump|dash|flash|fly|down)/.test(n)) return 'move';
  if (/^(attack|atk|skill|cast|ult|charge|throw|boom|shoot)/.test(n)) return 'attack';
  if (/^(hit|hurt|dead|die|stun|fall|break)/.test(n)) return 'hit_dead';
  return 'other';
}

let monsterManifestPromise: Promise<MonsterManifest> | null = null;
export function loadMonsterManifest(): Promise<MonsterManifest> {
  if (!monsterManifestPromise) {
    monsterManifestPromise = fetch('./assets/monsters/monster_manifest.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`Không tải được monster_manifest.json (HTTP ${res.status})`);
        return res.json() as Promise<MonsterManifest>;
      })
      .catch((err) => {
        monsterManifestPromise = null;
        throw err;
      });
  }
  return monsterManifestPromise;
}

const TIER_BADGE: Record<'normal' | 'elite' | 'boss', string> = {
  normal: 'sw-badge-neutral',
  elite: 'sw-badge-gold',
  boss: 'sw-badge-red',
};

export default function MonsterModelBlock({
  blockId,
  data,
}: {
  blockId: string;
  data: MonsterModelData;
}) {
  const [manifest, setManifest] = useState<MonsterManifest | null>(null);
  const [manifestErr, setManifestErr] = useState('');
  const [runtimeMeta, setRuntimeMeta] = useState<{ skins: string[]; animations: string[] } | null>(null);

  const [selectedForm, setSelectedForm] = useState(data.defaultForm || 'default');
  const [selectedAnim, setSelectedAnim] = useState(data.defaultAnim || 'idle');
  const [animGroup, setAnimGroup] = useState<'lobby' | 'move' | 'attack' | 'hit_dead' | 'other'>('lobby');

  const [playing, setPlaying] = useState(data.autoPlay !== false);
  const [speed, setSpeed] = useState<number>(1);
  const [loopDelay, setLoopDelay] = useState<number>(1);
  const [animNonce, setAnimNonce] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const ctrlPrefKey = `sw_wiki_monster_ctrl:${blockId}`;
  const [controlsOpen, setControlsOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ctrlPrefKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* ignore */ }
    return data.showControlsByDefault !== false;
  });

  useEffect(() => {
    let active = true;
    loadMonsterManifest()
      .then((m) => { if (active) setManifest(m); })
      .catch((err) => { if (active) setManifestErr((err as Error).message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setRuntimeMeta(null);
  }, [data.monsterId]);

  useEffect(() => {
    if (data.defaultForm) setSelectedForm(data.defaultForm);
  }, [data.defaultForm]);

  useEffect(() => {
    if (data.defaultAnim) setSelectedAnim(data.defaultAnim);
  }, [data.defaultAnim]);

  const toggleControls = () => {
    setControlsOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem(ctrlPrefKey, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const handleSkeletonLoaded = useCallback((meta: { skins: string[]; animations: string[] }) => {
    setRuntimeMeta(meta);
  }, []);

  const monster = useMemo(() => {
    if (!manifest) return null;
    return manifest.monsters.find((m) => m.id === data.monsterId) ?? manifest.monsters[0] ?? null;
  }, [manifest, data.monsterId]);

  const formOverrides = data.formOverrides ?? {};
  const animOverrides = data.animOverrides ?? {};
  const monsterOv = data.monsterOverride ?? {};

  const availableForms = useMemo(() => {
    const raw = (monster?.skins?.length ? monster.skins : runtimeMeta?.skins) ?? [];
    return raw
      .filter((fid) => !formOverrides[fid]?.hidden)
      .map((fid) => {
        const ov = formOverrides[fid];
        return {
          id: fid,
          label: ov?.displayName?.trim() || fid.toUpperCase(),
          source: ov?.source?.trim() || '',
          note: ov?.note?.trim() || '',
        };
      });
  }, [monster, runtimeMeta, formOverrides]);

  const availableAnims = useMemo(() => {
    const baseList = monster?.animations?.length
      ? monster.animations
      : (runtimeMeta?.animations ?? []).map((n) => ({ name: n, group: classifyAnimName(n) }));
    return baseList
      .filter((a) => !animOverrides[a.name]?.hidden)
      .map((a) => {
        const ov = animOverrides[a.name];
        return {
          ...a,
          displayName: ov?.displayName?.trim() || a.name,
          note: ov?.note?.trim() || '',
        };
      });
  }, [monster, runtimeMeta, animOverrides]);

  const presentGroups = useMemo(() => {
    const set = new Set(availableAnims.map((a) => a.group));
    return ANIM_GROUPS.filter((g) => set.has(g.id));
  }, [availableAnims]);

  useEffect(() => {
    if (presentGroups.length > 0 && !presentGroups.some((g) => g.id === animGroup)) {
      setAnimGroup(presentGroups[0].id);
    }
  }, [presentGroups, animGroup]);

  const groupAnims = useMemo(() => {
    const inGrp = availableAnims.filter((a) => a.group === animGroup);
    return inGrp.length > 0 ? inGrp : availableAnims;
  }, [availableAnims, animGroup]);

  const curFormMeta = availableForms.find((f) => f.id === selectedForm) ?? availableForms[0] ?? null;
  const activeSpineSkin = curFormMeta?.id || selectedForm || 'default';
  const stageH = data.stageHeight ?? 420;
  const onlyModel = Boolean(data.onlyModel);

  const cycleForm = (dir: -1 | 1) => {
    if (availableForms.length <= 1) return;
    const idx = availableForms.findIndex((f) => f.id === activeSpineSkin);
    const next = (idx + dir + availableForms.length) % availableForms.length;
    setSelectedForm(availableForms[next].id);
  };

  if (manifestErr) {
    return <div className="sw-empty">Lỗi nạp danh sách quái: {manifestErr}</div>;
  }

  if (!monster) {
    return <div className="sw-empty">Đang nạp danh sách quái...</div>;
  }

  const displayName = monsterOv.displayName?.trim() || monster.name;
  const displaySource = curFormMeta?.source || monsterOv.source?.trim() || '';
  const displayNote = curFormMeta?.note || monsterOv.note?.trim() || '';

  const infoCard = (
    <div className="sw-monster-subcard">
      <div className="sw-row" style={{ gap: 8, marginBottom: (displaySource || displayNote || (monster.stats && Object.keys(monster.stats).length > 0)) ? 4 : 0 }}>
        <strong style={{ fontSize: 14.5 }}>{displayName}</strong>
        <span className={`sw-badge ${TIER_BADGE[monster.tier]}`}>{monster.tierLabel}</span>
        {curFormMeta && <span className="sw-badge sw-badge-neutral">{curFormMeta.label}</span>}
      </div>
      {displaySource && (
        <div className="sw-muted" style={{ marginBottom: 4 }}>Xuất hiện: {displaySource}</div>
      )}
      {displayNote && (
        <div style={{ fontSize: 13, marginBottom: 6 }}>{displayNote}</div>
      )}
      {monster.stats && Object.keys(monster.stats).length > 0 && (
        <div className="sw-row" style={{ gap: 10, fontSize: 12 }}>
          {monster.stats.walkSpeed && <span className="sw-muted">Tốc đi: <strong>{monster.stats.walkSpeed}</strong></span>}
          {monster.stats.runSpeed && <span className="sw-muted">Tốc chạy: <strong>{monster.stats.runSpeed}</strong></span>}
          {monster.stats.scale && <span className="sw-muted">Tỉ lệ: <strong>{monster.stats.scale}×</strong></span>}
          {monster.stats.configVariants && <span className="sw-muted">Biến thể dữ liệu: <strong>{monster.stats.configVariants}</strong></span>}
        </div>
      )}
    </div>
  );

  if (onlyModel) {
    return (
      <div className="sw-monster-stage-layout">
        <div className="sw-spine-stage-wrap">
          <SpineCanvasStage
            basePath="./assets/monsters/spine/"
            skinName={activeSpineSkin}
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
            pma={monster.pma}
            skelFile={monster.skelFile}
            atlasFile={monster.atlasFile}
            textureFile={monster.textureFile}
            loadingText={`Đang tải model ${monster.name}...`}
            onSkeletonLoaded={handleSkeletonLoaded}
            onPanDelta={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
          />
        </div>
        {availableForms.length > 1 && (
          <div className="sw-spine-quickbar" style={{ gridTemplateColumns: '1fr' }}>
            <div className="sw-spine-switcher">
              <button
                type="button"
                className="sw-btn sw-btn-icon sw-btn-sm"
                onClick={() => cycleForm(-1)}
                title="Dạng trước"
              >
                &lt;
              </button>
              <div className="sw-spine-switcher-meta">
                <div className="sw-spine-switcher-label">Dạng biến thể</div>
                <div className="sw-spine-switcher-val">{curFormMeta?.label || activeSpineSkin}</div>
              </div>
              <button
                type="button"
                className="sw-btn sw-btn-icon sw-btn-sm"
                onClick={() => cycleForm(1)}
                title="Dạng tiếp"
              >
                &gt;
              </button>
            </div>
          </div>
        )}
        {infoCard}
      </div>
    );
  }

  return (
    <div className="sw-monster-split-layout">
      {/* Left column: Forms + Info + Animations */}
      <div className="sw-monster-left-col">
        {availableForms.length > 1 && (
          <div className="sw-monster-subcard">
            <div className="sw-label" style={{ marginBottom: 6 }}>Dạng biến thể ({availableForms.length})</div>
            <div className="sw-row" style={{ gap: 6 }}>
              {availableForms.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`sw-chip ${activeSpineSkin === f.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedForm(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {infoCard}

        {availableAnims.length > 0 && (
          <div className="sw-monster-subcard">
            <div className="sw-label" style={{ marginBottom: 6 }}>Hành động / Animation ({availableAnims.length})</div>
            {presentGroups.length > 1 && (
              <div className="sw-row" style={{ gap: 5, marginBottom: 8 }}>
                {presentGroups.map((g) => (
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
            )}
            <div className="sw-row" style={{ gap: 5, maxHeight: 160, overflowY: 'auto' }}>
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

      {/* Right column: Spine 4.1 Stage */}
      <div className="sw-spine-stage-card">
        <div className="sw-spine-stage-wrap">
          <SpineCanvasStage
            basePath="./assets/monsters/spine/"
            skinName={activeSpineSkin}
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
            pma={monster.pma}
            skelFile={monster.skelFile}
            atlasFile={monster.atlasFile}
            textureFile={monster.textureFile}
            loadingText={`Đang tải model ${monster.name}...`}
            onSkeletonLoaded={handleSkeletonLoaded}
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
          </div>
        </div>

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
      </div>
    </div>
  );
}

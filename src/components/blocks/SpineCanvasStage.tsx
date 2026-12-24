import { useEffect, useRef, useState } from 'react';
import type * as SpineTypes from '@esotericsoftware/spine-webgl';

export interface SpineAssetBundle {
  skelBytes: ArrayBuffer;
  atlasText: string;
  image: HTMLImageElement;
}

export interface SpineBundleSpec {
  skelFile: string;
  atlasFile: string;
  textureFile: string;
  defaultSkin?: string;
}

const DEFAULT_SPINE_BASE = './assets/spine/';
const cachedBundles = new Map<string, Promise<SpineAssetBundle>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không tải được texture Spine: ${src}`));
    img.src = src;
  });
}

export function loadHero01Assets(
  skelFile = 'unit_hr.skel',
  atlasFile = 'unit_hr.atlas',
  textureFile = 'unit_hr.png',
  basePath = DEFAULT_SPINE_BASE,
): Promise<SpineAssetBundle> {
  const normBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const key = `${normBase}|${skelFile}|${atlasFile}|${textureFile}`;
  const existing = cachedBundles.get(key);
  if (existing) return existing;

  const p = (async () => {
    const [skelRes, atlasRes, image] = await Promise.all([
      fetch(`${normBase}${skelFile}`),
      fetch(`${normBase}${atlasFile}`),
      loadImage(`${normBase}${textureFile}`),
    ]);
    if (!skelRes.ok) throw new Error(`Không tải được ${skelFile} (HTTP ${skelRes.status})`);
    if (!atlasRes.ok) throw new Error(`Không tải được ${atlasFile} (HTTP ${atlasRes.status})`);
    const [skelBytes, atlasText] = await Promise.all([skelRes.arrayBuffer(), atlasRes.text()]);
    return { skelBytes, atlasText, image };
  })().catch((err) => {
    cachedBundles.delete(key);
    throw err;
  });
  cachedBundles.set(key, p);
  return p;
}

interface CompiledSpineRuntime {
  key: string;
  skeleton: SpineTypes.Skeleton;
  state: SpineTypes.AnimationState;
  textures: SpineTypes.GLTexture[];
  safeW: number;
  safeH: number;
  centerX: number;
  centerY: number;
  applySkin: (skin: string, weapon: string) => void;
  applyAnim: (anim: string) => void;
}

function bundleKey(basePath: string, skelFile: string, atlasFile: string, textureFile: string): string {
  const normBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${normBase}|${skelFile}|${atlasFile}|${textureFile}`;
}

export function SpineCanvasStage({
  skinName,
  weaponName,
  animName,
  playing,
  speed,
  flipX,
  zoom,
  panX,
  panY,
  height,
  pma,
  skelFile = 'unit_hr.skel',
  atlasFile = 'unit_hr.atlas',
  textureFile = 'unit_hr.png',
  basePath = DEFAULT_SPINE_BASE,
  preloadBundles,
  loadingText = 'Đang tải model Spine 4.1...',
  onPanDelta,
}: {
  skinName: string;
  weaponName: string;
  animName: string;
  playing: boolean;
  speed: number;
  flipX: boolean;
  zoom: number;
  panX: number;
  panY: number;
  height: number;
  pma: boolean;
  skelFile?: string;
  atlasFile?: string;
  textureFile?: string;
  basePath?: string;
  preloadBundles?: SpineBundleSpec[];
  loadingText?: string;
  onPanDelta: (dx: number, dy: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const propsRef = useRef({
    skinName,
    weaponName,
    animName,
    playing,
    speed,
    flipX,
    zoom,
    panX,
    panY,
    pma,
    basePath,
    skelFile,
    atlasFile,
    textureFile,
  });
  propsRef.current = {
    skinName,
    weaponName,
    animName,
    playing,
    speed,
    flipX,
    zoom,
    panX,
    panY,
    pma,
    basePath,
    skelFile,
    atlasFile,
    textureFile,
  };

  const poolRef = useRef<Map<string, CompiledSpineRuntime>>(new Map());
  const inflightCompileRef = useRef<Map<string, Promise<CompiledSpineRuntime>>>(new Map());
  const activeRef = useRef<CompiledSpineRuntime | null>(null);
  const desiredKeyRef = useRef<string>(bundleKey(basePath, skelFile, atlasFile, textureFile));
  const ensureRuntimeRef = useRef<((spec: SpineBundleSpec, makeActive: boolean) => Promise<void>) | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  // Single persistent WebGL + SceneRenderer lifecycle per canvas / basePath
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let rafId = 0;
    let renderer: SpineTypes.SceneRenderer | null = null;
    const pool = new Map<string, CompiledSpineRuntime>();
    const inflight = new Map<string, Promise<CompiledSpineRuntime>>();
    poolRef.current = pool;
    inflightCompileRef.current = inflight;
    activeRef.current = null;

    (async () => {
      try {
        setStatus('loading');
        setErrorMsg('');
        const spine = await import('@esotericsoftware/spine-webgl');
        if (cancelled) return;

        const glCtx = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: propsRef.current.pma, antialias: true })
          ?? canvas.getContext('webgl', { alpha: true, premultipliedAlpha: propsRef.current.pma, antialias: true });
        if (!glCtx) {
          throw new Error('Trình duyệt / thiết bị này không hỗ trợ WebGL để hiển thị model 2D.');
        }

        const managed = new spine.ManagedWebGLRenderingContext(glCtx as unknown as WebGLRenderingContext);
        renderer = new spine.SceneRenderer(canvas, managed, true);

        const compileRuntime = (spec: SpineBundleSpec): Promise<CompiledSpineRuntime> => {
          const key = bundleKey(basePath, spec.skelFile, spec.atlasFile, spec.textureFile);
          const ready = pool.get(key);
          if (ready) return Promise.resolve(ready);
          const pending = inflight.get(key);
          if (pending) return pending;

          const prom = (async () => {
            const assets = await loadHero01Assets(spec.skelFile, spec.atlasFile, spec.textureFile, basePath);
            if (cancelled) throw new Error('cancelled');

            const atlas = new spine.TextureAtlas(assets.atlasText);
            const textures: SpineTypes.GLTexture[] = [];
            for (const page of atlas.pages) {
              const glTex = new spine.GLTexture(managed, assets.image, false);
              if (
                page.width > 0 &&
                page.height > 0 &&
                (page.width !== assets.image.width || page.height !== assets.image.height)
              ) {
                const logicalDims = { width: page.width, height: page.height } as HTMLImageElement;
                glTex.getImage = () => logicalDims;
              }
              glTex.setFilters(spine.TextureFilter.Linear, spine.TextureFilter.Linear);
              glTex.setWraps(spine.TextureWrap.ClampToEdge, spine.TextureWrap.ClampToEdge);
              page.setTexture(glTex);
              textures.push(glTex);
            }

            const loader = new spine.AtlasAttachmentLoader(atlas);
            const binary = new spine.SkeletonBinary(loader);
            const skeletonData = binary.readSkeletonData(new Uint8Array(assets.skelBytes));
            const skeleton = new spine.Skeleton(skeletonData);
            const stateData = new spine.AnimationStateData(skeletonData);
            stateData.defaultMix = 0.16;
            const state = new spine.AnimationState(stateData);

            const applySkin = (skin: string, weapon: string) => {
              const combined = new spine.Skin('combined');
              const bodySkin =
                skeletonData.findSkin(skin)
                ?? skeletonData.skins.find((s) => s.name !== 'default' && !s.name.startsWith('weapon/'))
                ?? skeletonData.defaultSkin;
              if (bodySkin) combined.addSkin(bodySkin);
              if (weapon && weapon !== 'none') {
                const wSkin = skeletonData.findSkin(weapon);
                if (wSkin) combined.addSkin(wSkin);
              }
              skeleton.setSkin(combined);
              skeleton.setSlotsToSetupPose();
              state.apply(skeleton);
              skeleton.updateWorldTransform();
            };

            const applyAnim = (anim: string) => {
              const found = skeletonData.findAnimation(anim)
                ?? skeletonData.findAnimation('idle_outdoor')
                ?? skeletonData.findAnimation('idle')
                ?? skeletonData.animations[0];
              if (found) {
                state.setAnimation(0, found.name, true);
              }
            };

            // Measure bounding box on initial visible pose
            const initSkin = spec.defaultSkin ?? propsRef.current.skinName;
            applySkin(initSkin, propsRef.current.weaponName);
            applyAnim(propsRef.current.animName);
            skeleton.scaleX = propsRef.current.flipX ? -1 : 1;
            state.update(0);
            state.apply(skeleton);
            skeleton.updateWorldTransform();

            const offset = new spine.Vector2();
            const size = new spine.Vector2();
            skeleton.getBounds(offset, size);
            const safeW = size.x > 40 ? size.x : 420;
            const safeH = size.y > 40 ? size.y : 680;
            const centerX = offset.x + safeW * 0.5;
            const centerY = offset.y + safeH * 0.52;

            const rt: CompiledSpineRuntime = {
              key,
              skeleton,
              state,
              textures,
              safeW,
              safeH,
              centerX,
              centerY,
              applySkin,
              applyAnim,
            };
            pool.set(key, rt);
            return rt;
          })().finally(() => {
            inflight.delete(key);
          });

          inflight.set(key, prom);
          return prom;
        };

        const activateRuntime = (rt: CompiledSpineRuntime) => {
          activeRef.current = rt;
          const p = propsRef.current;
          rt.applySkin(p.skinName, p.weaponName);
          rt.applyAnim(p.animName);
          rt.skeleton.scaleX = p.flipX ? -1 : 1;
          rt.state.update(0);
          rt.state.apply(rt.skeleton);
          rt.skeleton.updateWorldTransform();
          setStatus('ready');
          setErrorMsg('');
        };

        const ensureRuntime = async (spec: SpineBundleSpec, makeActive: boolean) => {
          const targetKey = bundleKey(basePath, spec.skelFile, spec.atlasFile, spec.textureFile);
          try {
            const rt = await compileRuntime(spec);
            if (cancelled) return;
            if (makeActive && desiredKeyRef.current === targetKey) {
              activateRuntime(rt);
            }
          } catch (err) {
            if (cancelled) return;
            if (makeActive && desiredKeyRef.current === targetKey && !activeRef.current) {
              setStatus('error');
              setErrorMsg((err as Error).message);
            }
          }
        };

        ensureRuntimeRef.current = ensureRuntime;

        let lastTime = performance.now();
        const renderFrame = (now: number) => {
          if (cancelled || !renderer) return;
          const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
          lastTime = now;

          const rt = activeRef.current;
          if (rt) {
            const p = propsRef.current;
            rt.skeleton.scaleX = p.flipX ? -1 : 1;
            if (p.playing) {
              rt.state.update(rawDt * p.speed);
            }
            rt.state.apply(rt.skeleton);
            rt.skeleton.updateWorldTransform();

            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
            const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
            if (canvas.width !== cw || canvas.height !== ch) {
              canvas.width = cw;
              canvas.height = ch;
            }

            glCtx.viewport(0, 0, cw, ch);
            glCtx.clearColor(0, 0, 0, 0);
            glCtx.clear(glCtx.COLOR_BUFFER_BIT);

            const fitScale = Math.min(cw / (rt.safeW * 1.45), ch / (rt.safeH * 1.24));
            const effScale = Math.max(0.05, fitScale * p.zoom);
            const viewW = cw / effScale;
            const viewH = ch / effScale;

            const cam = renderer.camera;
            cam.viewportWidth = viewW;
            cam.viewportHeight = viewH;
            cam.zoom = 1;
            cam.position.x = (p.flipX ? -rt.centerX : rt.centerX) - p.panX / effScale;
            cam.position.y = rt.centerY + p.panY / effScale;
            cam.update();

            renderer.begin();
            renderer.drawSkeleton(rt.skeleton, p.pma);
            renderer.end();
          }

          rafId = requestAnimationFrame(renderFrame);
        };

        rafId = requestAnimationFrame(renderFrame);

        // Compile active bundle immediately
        const cur = propsRef.current;
        desiredKeyRef.current = bundleKey(basePath, cur.skelFile, cur.atlasFile, cur.textureFile);
        await ensureRuntime({ skelFile: cur.skelFile, atlasFile: cur.atlasFile, textureFile: cur.textureFile, defaultSkin: cur.skinName }, true);

        // Background-preload sibling bundles so switching skins/pets across bundles is instant (0ms)
        if (!cancelled && preloadBundles && preloadBundles.length > 0) {
          for (const spec of preloadBundles) {
            if (cancelled) break;
            const k = bundleKey(basePath, spec.skelFile, spec.atlasFile, spec.textureFile);
            if (!pool.has(k)) {
              await ensureRuntime(spec, false);
            }
          }
        }
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg((err as Error).message);
      }
    })();

    return () => {
      cancelled = true;
      ensureRuntimeRef.current = null;
      activeRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      for (const rt of pool.values()) {
        for (const tex of rt.textures) {
          try { tex.dispose(); } catch { /* ignore */ }
        }
      }
      pool.clear();
      inflight.clear();
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
      }
    };
  }, [basePath]);

  // Synchronous bundle swap if already pooled; async compile only if never seen before
  useEffect(() => {
    const key = bundleKey(basePath, skelFile, atlasFile, textureFile);
    desiredKeyRef.current = key;
    const ready = poolRef.current.get(key);
    if (ready) {
      if (activeRef.current?.key !== key) {
        activeRef.current = ready;
        ready.applyAnim(animName);
      }
      ready.applySkin(skinName, weaponName);
      ready.state.update(0);
      ready.state.apply(ready.skeleton);
      ready.skeleton.updateWorldTransform();
      setStatus('ready');
      setErrorMsg('');
      return;
    }
    if (!activeRef.current) {
      setStatus('loading');
    }
    ensureRuntimeRef.current?.({ skelFile, atlasFile, textureFile, defaultSkin: skinName }, true);
  }, [basePath, skelFile, atlasFile, textureFile]);

  // Preload late-arriving preloadBundles when manifest resolves
  useEffect(() => {
    if (!preloadBundles || preloadBundles.length === 0 || !ensureRuntimeRef.current) return;
    let stop = false;
    (async () => {
      for (const spec of preloadBundles) {
        if (stop) break;
        const k = bundleKey(basePath, spec.skelFile, spec.atlasFile, spec.textureFile);
        if (!poolRef.current.has(k)) {
          await ensureRuntimeRef.current?.(spec, false);
        }
      }
    })();
    return () => { stop = true; };
  }, [basePath, preloadBundles]);

  // Instant skin/weapon switch
  useEffect(() => {
    activeRef.current?.applySkin(skinName, weaponName);
  }, [skinName, weaponName]);

  // Instant animation switch
  useEffect(() => {
    activeRef.current?.applyAnim(animName);
  }, [animName]);

  return (
    <div
      className="sw-spine-viewport"
      style={{ height }}
      onPointerDown={(e) => {
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        onPanDelta(dx, dy);
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      }}
      onPointerCancel={() => { dragRef.current.active = false; }}
    >
      <canvas ref={canvasRef} className="sw-spine-canvas" />
      {status === 'loading' && (
        <div className="sw-spine-overlay">{loadingText}</div>
      )}
      {status === 'error' && (
        <div className="sw-spine-overlay" style={{ color: 'var(--danger)' }}>
          {errorMsg || 'Chưa có file model Spine.'}
        </div>
      )}
    </div>
  );
}

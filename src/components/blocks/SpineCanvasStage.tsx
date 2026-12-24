import { useEffect, useRef, useState } from 'react';
import type * as SpineTypes from '@esotericsoftware/spine-webgl';

export interface SpineAssetBundle {
  skelBytes: ArrayBuffer;
  atlasText: string;
  image: HTMLImageElement;
}

const SPINE_BASE = './assets/spine/';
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
): Promise<SpineAssetBundle> {
  const key = `${skelFile}|${atlasFile}|${textureFile}`;
  const existing = cachedBundles.get(key);
  if (existing) return existing;

  const p = (async () => {
    const [skelRes, atlasRes, image] = await Promise.all([
      fetch(`${SPINE_BASE}${skelFile}`),
      fetch(`${SPINE_BASE}${atlasFile}`),
      loadImage(`${SPINE_BASE}${textureFile}`),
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
  skelFile,
  atlasFile,
  textureFile,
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
  onPanDelta: (dx: number, dy: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const propsRef = useRef({ skinName, weaponName, animName, playing, speed, flipX, zoom, panX, panY, pma });
  propsRef.current = { skinName, weaponName, animName, playing, speed, flipX, zoom, panX, panY, pma };

  const runtimeRef = useRef<{
    spine: typeof SpineTypes;
    skeleton: SpineTypes.Skeleton;
    state: SpineTypes.AnimationState;
    applySkin: (skin: string, weapon: string) => void;
    applyAnim: (anim: string) => void;
  } | null>(null);

  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let rafId = 0;
    let renderer: SpineTypes.SceneRenderer | null = null;
    const textures: SpineTypes.GLTexture[] = [];

    (async () => {
      try {
        setStatus('loading');
        setErrorMsg('');
        const [spine, assets] = await Promise.all([
          import('@esotericsoftware/spine-webgl'),
          loadHero01Assets(skelFile, atlasFile, textureFile),
        ]);
        if (cancelled) return;

        const glCtx = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: propsRef.current.pma, antialias: true })
          ?? canvas.getContext('webgl', { alpha: true, premultipliedAlpha: propsRef.current.pma, antialias: true });
        if (!glCtx) {
          throw new Error('Trình duyệt / thiết bị này không hỗ trợ WebGL để hiển thị model 2D.');
        }

        const managed = new spine.ManagedWebGLRenderingContext(glCtx as unknown as WebGLRenderingContext);
        renderer = new spine.SceneRenderer(canvas, managed, true);

        const atlas = new spine.TextureAtlas(assets.atlasText);
        for (const page of atlas.pages) {
          const glTex = new spine.GLTexture(managed, assets.image, false);
          // Spine 4.1 MeshAttachment.updateRegion() divides offsets/originalSize by texture.getImage().width/height
          // while TextureAtlas divides u/v by page.width/height (4065x3888 vs 2048x2048).
          // GLTexture.update() reads private this._image directly, so WebGL upload & restore remain 2048x2048.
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
          const bodySkin = skeletonData.findSkin(skin) ?? skeletonData.defaultSkin;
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

        runtimeRef.current = { spine, skeleton, state, applySkin, applyAnim };

        applySkin(propsRef.current.skinName, propsRef.current.weaponName);
        applyAnim(propsRef.current.animName);
        skeleton.scaleX = propsRef.current.flipX ? -1 : 1;
        state.update(0);
        state.apply(skeleton);
        skeleton.updateWorldTransform();

        // Compute clean framing bounds around idle/setup pose
        const offset = new spine.Vector2();
        const size = new spine.Vector2();
        skeleton.getBounds(offset, size);
        const safeW = size.x > 40 ? size.x : 420;
        const safeH = size.y > 40 ? size.y : 680;
        const centerX = offset.x + safeW * 0.5;
        const centerY = offset.y + safeH * 0.52;

        let lastTime = performance.now();
        setStatus('ready');

        const renderFrame = (now: number) => {
          if (cancelled || !renderer) return;
          const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
          lastTime = now;

          const p = propsRef.current;
          skeleton.scaleX = p.flipX ? -1 : 1;
          if (p.playing) {
            state.update(rawDt * p.speed);
          }
          state.apply(skeleton);
          skeleton.updateWorldTransform();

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

          const fitScale = Math.min(cw / (safeW * 1.45), ch / (safeH * 1.24));
          const effScale = Math.max(0.05, fitScale * p.zoom);
          const viewW = cw / effScale;
          const viewH = ch / effScale;

          const cam = renderer.camera;
          cam.viewportWidth = viewW;
          cam.viewportHeight = viewH;
          cam.zoom = 1;
          cam.position.x = (p.flipX ? -centerX : centerX) - p.panX / effScale;
          cam.position.y = centerY + p.panY / effScale;
          cam.update();

          renderer.begin();
          renderer.drawSkeleton(skeleton, p.pma);
          renderer.end();

          rafId = requestAnimationFrame(renderFrame);
        };

        rafId = requestAnimationFrame(renderFrame);
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg((err as Error).message);
      }
    })();

    return () => {
      cancelled = true;
      runtimeRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      for (const tex of textures) {
        try { tex.dispose(); } catch { /* ignore */ }
      }
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
      }
    };
  }, [skelFile, atlasFile, textureFile]);

  // Instant skin/weapon switch without reloading WebGL textures
  useEffect(() => {
    runtimeRef.current?.applySkin(skinName, weaponName);
  }, [skinName, weaponName]);

  // Instant animation switch
  useEffect(() => {
    runtimeRef.current?.applyAnim(animName);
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
        <div className="sw-spine-overlay">Đang tải model Spine 4.1 (Sanny & tủ đồ)...</div>
      )}
      {status === 'error' && (
        <div className="sw-spine-overlay" style={{ color: 'var(--danger)' }}>
          {errorMsg || 'Chưa có file model Spine tại public/assets/spine/.'}
        </div>
      )}
    </div>
  );
}

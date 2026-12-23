import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import {
  ArrowRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Disc3,
  List,
  RotateCw,
  X,
} from 'lucide-react';
import { GameItem } from '../../../shared/types';
import { pulseElementShake, triggerVrHaptic } from '../../utils/vrFeedback';
import {
  activeEase,
  createBluRayDiscMaterial,
  createBokehPassMaterial,
  createGlossySleeveMaterial,
  createMetalShelfMaterial,
  createPolycarbonateMaterial,
  createReflectionMaterial,
  createShowroomDustMaterial,
  createSpineMaterial,
  createWallMaterial,
  easeOutQuart,
  easeSettle,
  SpringVec,
  TweenVec,
} from './collector-shelf-shaders';
import {
  brushedMetalTexture,
  buildObsidianSheet,
  clamp,
  contactTex,
  creaseTex,
  darkWallTexture,
  getCaseTheme,
  lerp,
  loadGameArtwork,
  matteWallTexture,
  mulberry,
  paintBluRayDisc,
  paintPS5Back,
  paintPS5Cover,
  paintPS5Insert,
  paintPS5Spine,
  shadowTex,
  smooth,
  smudgeTexture,
  WALL_BOUNDS,
} from './collector-shelf-textures';

export type ShelfFilter = 'all' | 'ps5' | 'racing' | 'vr';

export interface CollectorGameShelf3DProps {
  games: GameItem[];
  activeFilter: ShelfFilter;
  onFilterChange: (filter: ShelfFilter) => void;
  onBookGame: (game: GameItem) => void;
  onViewAllGames: () => void;
}

interface ShelfCase {
  game: GameItem;
  index: number;
  shelf: 0 | 1;
  slotXPos: number;
  flipped: boolean;
  opened: boolean;
  interiorLoaded: boolean;
  loadInterior: () => void;
  _lean: number;
  _yaw: number;
  _roll: number;
  rest: [number, number, number];
  restTilt: number;
  base: [number, number, number];
  basePos: [number, number, number];
  gRoot: THREE.Group;
  gHover: THREE.Group;
  gWob: THREE.Group;
  gTilt: THREE.Group;
  gScl: THREE.Group;
  gHinge: THREE.Group;
  backTray: THREE.Mesh;
  frontShell: THREE.Mesh;
  cover: THREE.Mesh;
  back: THREE.Mesh;
  insertMesh: THREE.Mesh;
  discMesh: THREE.Mesh;
  spindleMesh: THREE.Mesh;
  discWellRing: THREE.Mesh;
  coverMat: THREE.ShaderMaterial;
  backMat: THREE.ShaderMaterial;
  spineMat: THREE.ShaderMaterial;
  polyMat: THREE.ShaderMaterial;
  interiorBlueMat: THREE.ShaderMaterial;
  interiorRecessMat: THREE.MeshBasicMaterial;
  insertMat: THREE.MeshBasicMaterial;
  discMat: THREE.ShaderMaterial;
  hit: THREE.Mesh;
  wallSh: THREE.Mesh;
  cs: THREE.Mesh;
  crease: THREE.Mesh;
  refl: THREE.Mesh;
  reflMat: THREE.ShaderMaterial;
  tHover: TweenVec;
  tTilt: TweenVec;
  sWob: SpringVec;
  tActiveP: TweenVec;
  tActiveR: TweenVec;
  tOpen: TweenVec;
  tScale: TweenVec;
  tRefl: TweenVec;
  tFade: TweenVec;
  tSeat: TweenVec;
  vrShake: { amp: number; phase: number; freq: number };
  mFade?: number;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

interface ShelfController {
  hoverByIndex: (idx: number | null) => void;
  selectByIndex: (idx: number) => void;
  clearActive: () => void;
  flipActive: () => void;
  toggleOpenActive: () => void;
  stepMobile: (delta: number) => void;
  jumpMobile: (idx: number) => void;
  inspectMobileCurrent: (openImmediately?: boolean) => void;
  syncGames: (nextGames: GameItem[], signature: string) => void;
}

const FILTER_TABS: ReadonlyArray<{ id: ShelfFilter; label: string }> = [
  { id: 'all', label: 'All Featured' },
  { id: 'ps5', label: 'PS5' },
  { id: 'racing', label: 'Racing Sim' },
  { id: 'vr', label: 'VR Gaming' },
];

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(name);
  } catch {
    return false;
  }
}

function disposeTextureResource(tex: THREE.Texture | null | undefined): void {
  if (!tex) return;
  const img = tex.image as { width?: number; height?: number; tagName?: string } | undefined;
  tex.dispose();
  if (img && img.tagName === 'CANVAS') {
    img.width = 0;
    img.height = 0;
  }
}

function disposeSceneSubtree(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || seenMats.has(mat)) continue;
      seenMats.add(mat);
      const std = mat as THREE.MeshBasicMaterial;
      if (std.map && !seenTexs.has(std.map)) {
        seenTexs.add(std.map);
        disposeTextureResource(std.map);
        std.map = null;
      }
      const shaderMat = mat as THREE.ShaderMaterial;
      if (shaderMat.uniforms) {
        for (const key of Object.keys(shaderMat.uniforms)) {
          const val = shaderMat.uniforms[key]?.value;
          if (val instanceof THREE.Texture) {
            if (!seenTexs.has(val)) {
              seenTexs.add(val);
              disposeTextureResource(val);
            }
            shaderMat.uniforms[key].value = null;
          }
        }
      }
      mat.dispose();
    }
  });
}

export const CollectorGameShelf3D: React.FC<CollectorGameShelf3DProps> = ({
  games,
  activeFilter,
  onFilterChange,
  onBookGame,
  onViewAllGames,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const washCanvasRef = useRef<HTMLCanvasElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<ShelfController | null>(null);

  const [isMobileStage, setIsMobileStage] = useState(false);
  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isCaseOpen, setIsCaseOpen] = useState(false);
  const [mobileIndex, setMobileIndex] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0.08);
  const [ready, setReady] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  const visibleGames = useMemo(() => games.slice(0, 10), [games]);
  const gamesSignature = useMemo(
    () => visibleGames.map((g) => `${g.id}:${g.name}:${g.image}`).join('|'),
    [visibleGames]
  );
  const initialGamesRef = useRef<{ list: GameItem[]; sig: string }>({
    list: visibleGames,
    sig: gamesSignature,
  });
  initialGamesRef.current = { list: visibleGames, sig: gamesSignature };

  // Sync filtered games into the persistent WebGL shelf & dispose outgoing GPU resources
  useEffect(() => {
    setActiveGame(null);
    setIsFlipped(false);
    setIsCaseOpen(false);
    setMobileIndex(0);
    setMobileDrawerOpen(false);
    setMobileDetailsOpen(false);
    controllerRef.current?.syncGames(visibleGames, gamesSignature);
  }, [gamesSignature, visibleGames]);

  // Mount persistent Three.js Obsidian Showroom & renderer once; dispose all GPU resources on unmount
  useEffect(() => {
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    const washEl = washCanvasRef.current;
    if (!stageEl || !canvasEl || !washEl) return;

    let disposed = false;
    let swapToken = 0;
    let lastSyncedSignature: string | null = null;
    let wallRevealed = false;
    let rafId = 0;
    let isVisibleInViewport = true;
    const timers: number[] = [];
    const safeTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!disposed) fn();
      }, ms);
      timers.push(id);
      return id;
    };

    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const K = {
      // Authentic slim PS5 Blu-ray CD box proportions
      caseW: 0.90,
      caseH: 1.24,
      caseD: 0.088,
      lean: -0.175,
      yaw: 0.145,
      bow: 0.0028,
      chamf: 0.0068,
      chamfR: 0.020,
      openAngle: -Math.PI * 0.74,
      shelfTop: [0.22, -1.22] as readonly [number, number],
      plankHalf: 3.36,
      plankThick: 0.095,
      plankDepth: 0.78,
      wallZ: -1.43,
      caseZ: -1.18,
      slot: 1.24,
      activeDuration: REDUCED ? 260 : 660,
      openDuration: REDUCED ? 240 : 620,
      hoverDrop: REDUCED ? 180 : 380,
      hoverLift: REDUCED ? 220 : 860,
      introWallFade: REDUCED ? 220 : 780,
      introFade: REDUCED ? 180 : 400,
      fov: 20,
      boxX: 6.1,
      boxY: 3.55,
      boxCY: 0.02,
      offset: 1.20,
      maxWidthPx: 1480,
      orbitAz: REDUCED ? 0 : 0.082,
      orbitEl: REDUCED ? 0 : 0.046,
      activeX: 0.72,
      activeOpenX: 1.04,
      activeRot: [0.065, 0.255, 0.0] as [number, number, number],
      activeOpenRot: [0.055, -0.09, 0.0] as [number, number, number],
      mTilt: -Math.PI / 7,
      mFlat: -0.06,
      mStepZ: 0.14,
      mStepY: 0.16,
      mY: 0.24,
      mZ0: 0.75,
      mFill: 0.58,
      mDrop: 0.2,
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      setReady(true);
      return;
    }

    const isSwGl = detectSoftwareWebGL(renderer);
    renderer.setPixelRatio(isSwGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x0c0c0a, 1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(K.fov, 1, 0.2, 100);
    const LAY_BG = 0;
    const LAY_FG = 1;

    // Persistent Obsidian studio wall & dark-anodized brushed metal shelves
    const wallBakeTex = darkWallTexture(isSwGl ? 512 : 1024, K.shelfTop, K.plankThick);
    const matteTex = matteWallTexture(isSwGl ? 256 : 512);
    const wallMat = createWallMaterial(wallBakeTex, matteTex);
    const wallGeo = new THREE.PlaneGeometry(
      WALL_BOUNDS.x1 - WALL_BOUNDS.x0,
      WALL_BOUNDS.y1 - WALL_BOUNDS.y0
    );
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, (WALL_BOUNDS.y0 + WALL_BOUNDS.y1) / 2, K.wallZ);
    scene.add(wall);

    const metalTex = brushedMetalTexture(isSwGl ? 512 : 1024);
    const shelfMatH = createMetalShelfMaterial(metalTex, 0);
    const shelfMatV = createMetalShelfMaterial(metalTex, 1);
    const furniture = new THREE.Group();
    scene.add(furniture);

    const plankGeo = new THREE.BoxGeometry(K.plankHalf * 2, K.plankThick, K.plankDepth);
    const uprightGeo = new THREE.BoxGeometry(0.09, 3.68, K.plankDepth);
    const makePlank = (yTop: number) => {
      const m = new THREE.Mesh(plankGeo, shelfMatH);
      m.position.set(0, yTop - K.plankThick / 2, K.wallZ + K.plankDepth / 2);
      return m;
    };
    const makeUpright = (x: number) => {
      const m = new THREE.Mesh(uprightGeo, shelfMatV);
      m.position.set(x, -0.1, K.wallZ + K.plankDepth / 2);
      return m;
    };
    furniture.add(
      makePlank(K.shelfTop[0]),
      makePlank(K.shelfTop[1]),
      makeUpright(-3.40),
      makeUpright(3.40)
    );

    // Subtle low-opacity floating showroom dust with Glacier Blue light flashes
    const dustCount = isSwGl ? 72 : 148;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSizes = new Float32Array(dustCount);
    const dustPhases = new Float32Array(dustCount);
    const dustSpeeds = new Float32Array(dustCount);
    const dustFlashSeeds = new Float32Array(dustCount);
    const dustRng = mulberry(918273);
    for (let i = 0; i < dustCount; i++) {
      // Spread softly across the anodized shelf width, both tiers, and foreground showroom air
      dustPositions[i * 3] = (dustRng() * 2 - 1) * 3.85;
      dustPositions[i * 3 + 1] = -1.88 + dustRng() * (1.98 - -1.88);
      // Depth spans from just in front of the Obsidian wall (-1.34) around the PS5 cases (-1.18) out into the showroom air (+0.78)
      dustPositions[i * 3 + 2] = -1.34 + dustRng() * 2.12;
      dustSizes[i] = 1.65 + Math.pow(dustRng(), 1.6) * 3.15;
      dustPhases[i] = dustRng() * Math.PI * 2;
      dustSpeeds[i] = 0.45 + dustRng() * 0.75;
      dustFlashSeeds[i] = dustRng();
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
    dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dustSpeeds, 1));
    dustGeo.setAttribute('aFlashSeed', new THREE.BufferAttribute(dustFlashSeeds, 1));

    const dustMat = createShowroomDustMaterial(renderer.getPixelRatio(), REDUCED);
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    dustPoints.renderOrder = 3;
    dustPoints.layers.set(LAY_BG);
    dustPoints.raycast = () => {};
    scene.add(dustPoints);

    const SHADOW_TEX = shadowTex();
    const CONTACT_TEX = contactTex();
    const CREASE_TEX = creaseTex();
    const SMUDGE_TEX = smudgeTexture(isSwGl ? 256 : 512);

    // Shared slim PS5 Blu-ray case geometries (allocated once, disposed on unmount)
    const SZW = K.caseW;
    const SZH = K.caseH;
    const SZD = K.caseD;
    const backTrayDepth = 0.044;
    const frontLidDepth = 0.034;
    const cavityDepth = SZD - backTrayDepth - frontLidDepth; // 0.010
    const rimThick = 0.022;

    const backTrayGeo = new THREE.BoxGeometry(SZW, SZH, backTrayDepth);
    const frontShellGeo = new THREE.BoxGeometry(SZW, SZH, frontLidDepth);
    const spineGeo = new THREE.BoxGeometry(0.018, SZH, SZD);
    const rimHorizGeo = new THREE.BoxGeometry(SZW - 0.018, rimThick, cavityDepth);
    const rimVertGeo = new THREE.BoxGeometry(rimThick, SZH - rimThick * 2, cavityDepth);
    const discWellGeo = new THREE.RingGeometry(0.39, 0.415, 48);
    const spindleGeo = new THREE.CylinderGeometry(0.064, 0.072, 0.012, 24);
    const discGeo = new THREE.PlaneGeometry(0.77, 0.77);
    const faceGeo = new THREE.PlaneGeometry(
      SZW * 0.968,
      SZH * 0.968,
      isSwGl ? 18 : 34,
      isSwGl ? 18 : 34
    );
    const insertGeo = new THREE.PlaneGeometry(SZW * 0.935, SZH * 0.945);
    const hitGeo = new THREE.PlaneGeometry(SZW * 1.06, SZH * 0.98);
    const wallShGeo = new THREE.PlaneGeometry(2.1, 2.55);
    const creaseGeo = new THREE.PlaneGeometry(SZW * 1.15, 0.07);
    const reflGeo = new THREE.PlaneGeometry(SZW, 0.56);

    // Bokeh post-pass render target & quad
    const rt = new THREE.WebGLRenderTarget(2, 2, {
      type: isSwGl ? THREE.UnsignedByteType : THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: isSwGl ? 0 : 4,
    });

    const NOISE_N = 256;
    const noiseData = new Uint8Array(NOISE_N * NOISE_N * 4);
    {
      const r = mulberry(4242);
      for (let i = 0; i < NOISE_N * NOISE_N; i++) {
        noiseData[i * 4] = (r() * 255) | 0;
        noiseData[i * 4 + 1] = (r() * 255) | 0;
        noiseData[i * 4 + 2] = (r() * 255) | 0;
        noiseData[i * 4 + 3] = 255;
      }
    }
    const noiseTex = new THREE.DataTexture(noiseData, NOISE_N, NOISE_N);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter;
    noiseTex.needsUpdate = true;

    const passMat = createBokehPassMaterial(rt.texture, noiseTex, isSwGl ? 14 : 28);
    const quadGeo = new THREE.BufferGeometry();
    quadGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
    );
    quadGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const quad = new THREE.Mesh(quadGeo, passMat);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // State
    let NOW = performance.now();
    let MOBILE = stageEl.clientWidth < 768;
    setIsMobileStage(MOBILE);
    let VW = Math.max(1, stageEl.clientWidth);
    let VH = Math.max(1, stageEl.clientHeight);
    let DIST = 12;

    const ORB = { tx: 0, ty: 0, x: 0, y: 0 };
    const TGT = new THREE.Vector3();
    const cases: ShelfCase[] = [];
    const S: {
      anim: 'intro' | 'inactive' | 'animatingForward' | 'active' | 'animatingBackward';
      active: ShelfCase | null;
      lifted: ShelfCase | null;
    } = {
      anim: 'intro',
      active: null,
      lifted: null,
    };

    const M = {
      scroll: 0,
      target: 0,
      index: 0,
      dragging: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      axisLocked: null as 'h' | 'v' | null,
    };
    let snapTimer: number | null = null;

    const blurTw = {
      i: new TweenVec([0]),
      n: new TweenVec([1]),
      want: false,
    };
    const wallFade = new TweenVec([0]);

    // Dark Obsidian feathered inspection sheet canvas state
    const wctx = washEl.getContext('2d');
    const WASH: {
      t: number;
      target: number;
      w: number;
      h: number;
      sheet: HTMLCanvasElement | null;
      travel: number;
      dirty: boolean;
    } = {
      t: 0,
      target: 0,
      w: 1,
      h: 1,
      sheet: null,
      travel: 1,
      dirty: true,
    };

    const washResize = () => {
      if (!washEl || !wctx) return;
      const w = Math.max(1, washEl.clientWidth);
      const h = Math.max(1, washEl.clientHeight);
      if (w === WASH.w && h === WASH.h && WASH.sheet) return;
      washEl.width = w;
      washEl.height = h;
      WASH.w = w;
      WASH.h = h;
      const built = buildObsidianSheet(w, h);
      if (built) {
        WASH.sheet = built.sheet;
        WASH.travel = built.travel;
      }
      WASH.dirty = true;
    };

    const drawWash = () => {
      if (!wctx) return;
      const { w, h, t } = WASH;
      wctx.clearRect(0, 0, w, h);
      if (t <= 0.002 || !WASH.sheet) return;
      wctx.drawImage(WASH.sheet, -(1 - t) * WASH.travel, 0);
    };

    const mPos = (i: number, scroll: number): [number, number, number] => {
      const k = i - (scroll || 0);
      if (k >= 0) return [0, K.mY + k * K.mStepY, K.mZ0 - k * K.mStepZ];
      return [0, K.mY + k * 0.86, K.mZ0 - k * 0.14];
    };

    const caseBase = (b: { index: number; shelf: 0 | 1; slotXPos: number; _lean: number }): [number, number, number] => {
      if (MOBILE) return mPos(b.index, 0);
      return [b.slotXPos, K.shelfTop[b.shelf] + (SZH / 2) * Math.cos(b._lean), K.caseZ];
    };

    const mobileTargetY = () => {
      const tan = Math.tan((K.fov * Math.PI) / 360);
      const D = DIST - K.mZ0;
      const stackTop = K.mY + Math.max(0, cases.length - 1) * K.mStepY + SZH * 0.5 * Math.cos(K.mTilt);
      return Math.max(K.mY + K.mDrop * D * tan, stackTop - 0.8 * D * tan);
    };

    const applyCamera = () => {
      const damp = MOBILE ? 0 : S.active ? 0.36 : 1;
      const az = ORB.x * K.orbitAz * damp;
      const el = 0.0025 - ORB.y * K.orbitEl * damp;
      TGT.set(0, MOBILE ? mobileTargetY() : K.boxCY, 0);
      camera.position.set(
        TGT.x + Math.sin(az) * Math.cos(el) * DIST,
        TGT.y + Math.sin(el) * DIST,
        TGT.z + Math.cos(az) * Math.cos(el) * DIST
      );
      camera.lookAt(TGT);
    };

    const frameCamera = () => {
      const aspect = VW / VH;
      const tan = Math.tan((K.fov * Math.PI) / 360);
      camera.aspect = aspect;
      if (MOBILE) {
        const a = clamp(aspect, 0.42, 0.95);
        DIST = (SZW * 0.5) / (K.mFill * tan * a) + K.mZ0;
        camera.near = Math.max(DIST - 9, 0.1);
        camera.far = DIST + 26;
      } else {
        const distV = K.boxY / (2 * tan);
        const distH = K.boxX / (2 * tan * aspect);
        let d = K.offset * Math.max(distV, distH);
        const projW = (VW * K.boxX) / (2 * d * tan * aspect);
        if (projW > K.maxWidthPx) {
          d = (VW * K.boxX) / (2 * K.maxWidthPx * tan * aspect);
        }
        DIST = d;
        const maxDim = Math.max(K.boxX, K.boxY);
        camera.near = Math.max(DIST - maxDim * 2 - 2, 0.1);
        camera.far = DIST + maxDim * 2 + 16;
      }
      applyCamera();
      camera.updateProjectionMatrix();
    };

    const setLayer = (B: ShelfCase, l: number) => {
      B.gRoot.traverse((o) => o.layers.set(l));
    };

    const pulseVrCase = (B: ShelfCase, mode: 'hover' | 'select' | 'open') => {
      if (B.game.experience !== 'vr') return;
      const worldX = B === S.active ? B.gRoot.position.x : B.slotXPos;
      const spatialPan = MOBILE ? 0 : clamp(worldX / 3.2, -0.82, 0.82);
      triggerVrHaptic(mode, { pan: spatialPan, fromGesture: mode !== 'hover' });
      if (REDUCED) return;
      B.vrShake.amp = mode === 'hover' ? 0.015 : mode === 'open' ? 0.028 : 0.024;
      B.vrShake.freq = mode === 'hover' ? 54 : 64;
      B.vrShake.phase = 0;
    };

    const hoverIn = (B: ShelfCase, dur?: number) => {
      const d = dur === undefined ? K.hoverLift : dur;
      B.tHover.start([B.base[0], B.base[1] + 0.085, B.base[2] + 0.085], d, NOW, easeOutQuart);
      B.tTilt.start([0, 0, 0], d, NOW, easeOutQuart);
      B.sWob.start([0, 0, 0]);
      B.tRefl.start([0], d * 0.45, NOW, easeOutQuart);
      B.loadInterior();
      pulseVrCase(B, 'hover');
    };

    const hoverOut = (B: ShelfCase) => {
      const d = K.hoverDrop;
      B.tHover.start([...B.base], d, NOW, easeSettle);
      B.tTilt.start(MOBILE ? [B.restTilt, 0, 0] : [...B.rest], d, NOW, easeSettle, d * 0.22);
      B.tRefl.start([0.42], d, NOW, easeSettle);
      B.sWob.start([0, 0, 0]);
    };

    const activeZ = (forOpen = false) => {
      const camZ = camera.position.z;
      const fill = MOBILE ? (forOpen ? 0.56 : 0.70) : forOpen ? 0.49 : 0.57;
      const halfH = (SZH * 0.5) / fill;
      const dv = halfH / Math.tan((K.fov * Math.PI) / 360);
      const spreadW = forOpen ? SZW * 1.62 : SZW;
      const halfW = (spreadW * 0.5) / fill;
      const dh = halfW / (Math.tan((K.fov * Math.PI) / 360) * camera.aspect);
      return camZ - Math.max(dv, dh);
    };

    const activeTargetPos = (forOpen: boolean): [number, number, number] => {
      const ay = MOBILE ? mobileTargetY() + (forOpen ? 0.06 : 0) : K.boxCY - 0.02;
      const ax = MOBILE ? (forOpen ? 0.22 : 0) : forOpen ? K.activeOpenX : K.activeX;
      return [ax, ay, activeZ(forOpen)];
    };

    const DRAG = { on: false, moved: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
    const dragReset = () => {
      DRAG.on = false;
      DRAG.moved = 0;
      DRAG.rx = 0;
      DRAG.ry = 0;
    };

    const hideHint = () => {
      if (hintRef.current) {
        hintRef.current.style.opacity = '0';
      }
    };

    const toActive = (B: ShelfCase, openAfterLift = false) => {
      S.anim = 'animatingForward';
      hoverIn(B);
      B.tSeat.start([0], K.activeDuration * 0.55, NOW, easeSettle, K.activeDuration * 0.12);
      B.tActiveP.start(activeTargetPos(openAfterLift), K.activeDuration, NOW, activeEase);
      B.tActiveR.start(
        openAfterLift ? [...K.activeOpenRot] : [...K.activeRot],
        K.activeDuration,
        NOW,
        activeEase
      );
      if (openAfterLift) {
        B.opened = true;
        setIsCaseOpen(true);
        B.tOpen.start([1], K.openDuration, NOW, activeEase, K.activeDuration * 0.35);
      }
      B.gRoot.renderOrder = 10;
      setLayer(B, LAY_FG);
      safeTimeout(() => {
        if (S.active === B) S.anim = 'active';
      }, K.activeDuration);
    };

    const toInactive = (B: ShelfCase) => {
      S.anim = 'animatingBackward';
      B.flipped = false;
      B.opened = false;
      setIsFlipped(false);
      setIsCaseOpen(false);
      B.tOpen.start([0], K.activeDuration * 0.45, NOW, easeOutQuart);
      B.tSeat.start([1], K.activeDuration * 0.62, NOW, easeSettle, K.activeDuration * 0.38);
      B.tHover.start([B.base[0], B.base[1] + 0.06, B.base[2]], K.activeDuration, NOW, easeOutQuart);
      B.tActiveP.start([...B.basePos], K.activeDuration, NOW, activeEase);
      B.tActiveR.start([0, 0, 0], K.activeDuration, NOW, activeEase);
      safeTimeout(() => hoverOut(B), K.activeDuration);
      safeTimeout(() => {
        S.anim = 'inactive';
        setLayer(B, LAY_BG);
        B.gRoot.renderOrder = MOBILE ? 100 - B.index : 0;
        if (S.lifted === B) S.lifted = null;
      }, K.activeDuration + 20);
    };

    const clearActive = () => {
      if (!S.active) return;
      const B = S.active;
      S.active = null;
      setActiveGame(null);
      setIsFlipped(false);
      setIsCaseOpen(false);
      setMobileDetailsOpen(false);
      WASH.target = 0;
      hideHint();
      dragReset();
      stageEl.style.cursor = 'default';
      toInactive(B);
    };

    const setActive = (B: ShelfCase, openImmediately = false) => {
      if (S.anim === 'intro' || S.anim === 'animatingForward' || S.anim === 'animatingBackward') {
        return;
      }
      if (S.active === B) return;
      if (S.active) {
        clearActive();
        return;
      }
      S.active = B;
      S.lifted = B;
      setActiveGame(B.game);
      setIsFlipped(false);
      setIsCaseOpen(openImmediately);
      toActive(B, openImmediately);
      pulseVrCase(B, openImmediately ? 'open' : 'select');
      WASH.target = MOBILE ? 0 : 1;
    };

    const toggleOpenActive = () => {
      const B = S.active;
      if (!B || S.anim !== 'active') return;
      B.loadInterior();

      const nextOpen = !B.opened;
      B.opened = nextOpen;
      setIsCaseOpen(nextOpen);

      if (nextOpen && B.flipped) {
        B.flipped = false;
        setIsFlipped(false);
      }

      // Smoothly recenter any prior manual drag spin so the opened Blu-ray interior faces cleanly
      DRAG.rx = 0;
      DRAG.ry = 0;
      B.sWob.start([0, 0, 0]);

      B.tOpen.start([nextOpen ? 1 : 0], K.openDuration, NOW, activeEase);
      B.tActiveP.start(activeTargetPos(nextOpen), K.openDuration, NOW, activeEase);
      B.tActiveR.start(
        nextOpen ? [...K.activeOpenRot] : [...K.activeRot],
        K.openDuration,
        NOW,
        activeEase
      );
      pulseVrCase(B, 'open');
    };

    const flipActive = () => {
      const B = S.active;
      if (!B || S.anim !== 'active') return;
      B.loadInterior();

      // Close lid smoothly if currently opened before flipping to back cover
      if (B.opened) {
        B.opened = false;
        setIsCaseOpen(false);
        B.tOpen.start([0], K.openDuration * 0.55, NOW, easeOutQuart);
        B.tActiveP.start(activeTargetPos(false), K.activeDuration, NOW, activeEase);
      }

      B.flipped = !B.flipped;
      setIsFlipped(B.flipped);
      DRAG.rx = 0;
      DRAG.ry = 0;
      B.sWob.start([0, 0, 0]);
      B.tActiveR.start(
        [K.activeRot[0], K.activeRot[1] + (B.flipped ? Math.PI : 0), K.activeRot[2]],
        K.activeDuration,
        NOW,
        activeEase
      );
      pulseVrCase(B, 'select');
    };

    const setLifted = (B: ShelfCase | null) => {
      if (S.lifted === B) return;
      if (S.lifted && S.lifted !== S.active) hoverOut(S.lifted);
      S.lifted = B;
      if (B) hoverIn(B);
    };

    const setMobileIdx = (i: number, force = false) => {
      const clamped = clamp(i, 0, Math.max(0, cases.length - 1));
      if (!force && clamped === M.index) return;
      M.index = clamped;
      setMobileIndex(clamped);
    };

    const mobileSnap = (delay: number) => {
      if (snapTimer !== null) window.clearTimeout(snapTimer);
      snapTimer = safeTimeout(() => {
        M.target = clamp(Math.round(M.target), 0, Math.max(0, cases.length - 1));
      }, delay);
    };

    const applyMode = () => {
      furniture.visible = !MOBILE;
      wall.visible = true;
      for (const B of cases) {
        B.basePos = caseBase(B);
        B.restTilt = MOBILE ? K.mTilt : B._lean;
        if (B !== S.active) {
          B.tActiveP.set([...B.basePos]);
          B.tTilt.set(MOBILE ? [K.mTilt, 0, 0] : [...B.rest]);
          B.tHover.set([...B.base]);
        }
        B.hit.position.set(B.basePos[0], B.basePos[1], B.basePos[2] - 0.04);
        B.hit.rotation.x = MOBILE ? K.mTilt : B._lean;
        B.hit.rotation.y = MOBILE ? 0 : B._yaw;
        B.wallSh.visible = !MOBILE;
        B.cs.visible = !MOBILE;
        B.crease.visible = !MOBILE;
        B.refl.visible = !MOBILE;
        B.gRoot.renderOrder = MOBILE ? 100 - B.index : 0;
      }
      if (MOBILE) {
        WASH.target = 0;
        setMobileIdx(M.index, true);
      } else if (S.active) {
        WASH.target = 1;
      }
      frameCamera();
    };

    const resize = () => {
      const nextW = Math.max(1, stageEl.clientWidth);
      const nextH = Math.max(1, stageEl.clientHeight);
      const nextMobile = nextW < 768;
      VW = nextW;
      VH = nextH;
      renderer.setSize(VW, VH, false);
      const pr = renderer.getPixelRatio();
      rt.setSize(Math.max(2, Math.round(VW * pr)), Math.max(2, Math.round(VH * pr)));
      passMat.uniforms.resolution.value.set(VW * pr, VH * pr);
      if (nextMobile !== MOBILE) {
        MOBILE = nextMobile;
        setIsMobileStage(MOBILE);
        applyMode();
      } else {
        frameCamera();
      }
      washResize();
    };

    // Build hinged PS5 Blu-ray CD cases dynamically centered per tier
    const buildCase = (
      game: GameItem,
      index: number,
      total: number,
      artworkMap: Map<string, HTMLImageElement>
    ): ShelfCase => {
      const theme = getCaseTheme(game, index);
      const rnd = mulberry(index * 7919 + 13);
      const singleTier = total <= 5;
      const topCount = singleTier ? total : Math.ceil(total / 2);
      const botCount = total - topCount;
      const shelf: 0 | 1 = singleTier || index < topCount ? 0 : 1;
      const colIdx = shelf === 0 ? index : index - topCount;
      const rowLen = shelf === 0 ? topCount : botCount;
      const slotXPos = (colIdx - (rowLen - 1) / 2) * K.slot;

      const _lean = K.lean + (rnd() - 0.5) * 0.065;
      const _yaw = K.yaw + (rnd() - 0.5) * 0.04;
      const _roll = (rnd() - 0.5) * 0.014;
      const rest: [number, number, number] = [_lean, _yaw, _roll];
      const base: [number, number, number] = [0, 0, 0.01];
      const basePos = caseBase({ index, shelf, slotXPos, _lean });

      const gRoot = new THREE.Group();
      gRoot.position.set(...basePos);
      const gHover = new THREE.Group();
      gHover.position.set(...base);
      const gWob = new THREE.Group();
      const gTilt = new THREE.Group();
      if (MOBILE) {
        gTilt.rotation.set(K.mTilt, 0, 0);
      } else {
        gTilt.rotation.set(rest[0], rest[1], rest[2]);
      }
      const gScl = new THREE.Group();
      gScl.scale.setScalar(0);
      gRoot.add(gHover);
      gHover.add(gWob);
      gWob.add(gTilt);
      gTilt.add(gScl);
      scene.add(gRoot);

      const artImg = artworkMap.get(game.id);
      const texW = isSwGl ? 512 : 768;
      const texH = isSwGl ? 704 : 1056;
      const coverTex = new THREE.CanvasTexture(paintPS5Cover(game, index, artImg, texW, texH));
      coverTex.colorSpace = THREE.SRGBColorSpace;
      coverTex.anisotropy = isSwGl ? 1 : 8;

      const spineTex = new THREE.CanvasTexture(paintPS5Spine(game, index, 112, texH));
      spineTex.colorSpace = THREE.SRGBColorSpace;
      spineTex.anisotropy = isSwGl ? 1 : 8;

      const textures: THREE.Texture[] = [coverTex, spineTex];

      // PlayStation Blue polycarbonate shell & interior tray materials
      const polyMat = createPolycarbonateMaterial(theme.shellBlue, SMUDGE_TEX, 1.0, index * 4.3 + 1);
      const interiorBlueMat = createPolycarbonateMaterial(theme.interiorBlue, SMUDGE_TEX, 0.58, index * 6.1 + 3);
      const spineMat = createSpineMaterial(spineTex, SZD);

      // 1. Back Tray Shell (stationary right half when opened)
      const backTray = new THREE.Mesh(backTrayGeo, [
        polyMat,
        polyMat,
        polyMat,
        polyMat,
        interiorBlueMat,
        polyMat,
      ]);
      backTray.position.z = -SZD * 0.5 + backTrayDepth * 0.5;
      gScl.add(backTray);

      // Dedicated glossy PS5 left spine bridge spanning full case depth
      const spineMesh = new THREE.Mesh(spineGeo, [
        polyMat,
        spineMat,
        polyMat,
        polyMat,
        polyMat,
        polyMat,
      ]);
      spineMesh.position.set(-SZW * 0.5 + 0.009, 0, 0);
      gScl.add(spineMesh);

      // Molded PlayStation Blue perimeter clam-shell rim sealing the cavity on top, bottom & right
      const cavityCenterZ = -SZD * 0.5 + backTrayDepth + cavityDepth * 0.5;
      const rimTop = new THREE.Mesh(rimHorizGeo, polyMat);
      rimTop.position.set(0.009, SZH * 0.5 - rimThick * 0.5, cavityCenterZ);
      const rimBot = new THREE.Mesh(rimHorizGeo, polyMat);
      rimBot.position.set(0.009, -SZH * 0.5 + rimThick * 0.5, cavityCenterZ);
      const rimRight = new THREE.Mesh(rimVertGeo, polyMat);
      rimRight.position.set(SZW * 0.5 - rimThick * 0.5, 0, cavityCenterZ);
      gScl.add(rimTop, rimBot, rimRight);

      // Recessed disc well ring + 3D push-button spindle + holographic Blu-ray disc (hidden while closed)
      const discCenterX = 0.015;
      const discCenterY = -0.02;
      const interiorRecessMat = new THREE.MeshBasicMaterial({
        color: 0x001b4d,
        transparent: true,
        opacity: 0,
      });
      const discWellRing = new THREE.Mesh(discWellGeo, interiorRecessMat);
      discWellRing.position.set(discCenterX, discCenterY, -SZD * 0.5 + backTrayDepth + 0.0012);
      discWellRing.visible = false;
      gScl.add(discWellRing);

      const spindleMesh = new THREE.Mesh(spindleGeo, polyMat);
      spindleMesh.rotation.x = Math.PI / 2;
      spindleMesh.position.set(discCenterX, discCenterY, -SZD * 0.5 + backTrayDepth + 0.0055);
      spindleMesh.visible = false;
      gScl.add(spindleMesh);

      const discMat = createBluRayDiscMaterial(coverTex);
      const discMesh = new THREE.Mesh(discGeo, discMat);
      discMesh.position.set(discCenterX, discCenterY, -SZD * 0.5 + backTrayDepth + 0.0042);
      discMesh.visible = false;
      gScl.add(discMesh);

      // Outer glossy PS5 back cover sleeve
      const dims = { bow: K.bow, chamf: K.chamf, chamfR: K.chamfR, w: SZW * 0.968, h: SZH * 0.968 };
      const backMat = createGlossySleeveMaterial(coverTex, SMUDGE_TEX, 0.72, index * 3.1 + 11, dims);
      const back = new THREE.Mesh(faceGeo, backMat);
      back.position.z = -SZD * 0.5 - K.chamf - 0.0008;
      back.rotation.y = Math.PI;
      gScl.add(back);

      // 2. Front Hinged Lid Assembly (pivots smoothly open around left spine axis)
      const gHinge = new THREE.Group();
      gHinge.position.set(-SZW * 0.5, 0, SZD * 0.5 - frontLidDepth);
      gScl.add(gHinge);

      const frontShell = new THREE.Mesh(frontShellGeo, [
        polyMat,
        polyMat,
        polyMat,
        polyMat,
        polyMat,
        interiorBlueMat,
      ]);
      frontShell.position.set(SZW * 0.5, 0, frontLidDepth * 0.5);
      gHinge.add(frontShell);

      const coverMat = createGlossySleeveMaterial(coverTex, SMUDGE_TEX, 1.0, index * 7.3, dims);
      const cover = new THREE.Mesh(faceGeo, coverMat);
      cover.position.set(SZW * 0.5, 0, frontLidDepth + K.chamf + 0.0008);
      gHinge.add(cover);

      const insertMat = new THREE.MeshBasicMaterial({
        map: coverTex,
        transparent: true,
        opacity: 0,
      });
      const insertMesh = new THREE.Mesh(insertGeo, insertMat);
      insertMesh.position.set(SZW * 0.5, 0, -0.0012);
      insertMesh.rotation.y = Math.PI;
      insertMesh.visible = false;
      gHinge.add(insertMesh);

      // 3. Shelf hit plane, cast wall shadow, contact shadow & metal shelf reflection
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(basePos[0], basePos[1], basePos[2] - 0.04);
      hit.rotation.x = MOBILE ? K.mTilt : _lean;
      hit.rotation.y = MOBILE ? 0 : _yaw;
      scene.add(hit);

      const wallShMat = new THREE.MeshBasicMaterial({
        map: SHADOW_TEX,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0x020306,
      });
      const wallSh = new THREE.Mesh(wallShGeo, wallShMat);
      wallSh.position.set(basePos[0] - 0.05, basePos[1] - 0.04, K.wallZ + 0.004);
      scene.add(wallSh);

      const footZ = K.caseZ + (SZH / 2) * Math.sin(-_lean);
      const csBack = footZ - SZD * 0.5 - 0.04;
      const csFront = K.wallZ + K.plankDepth - 0.035;
      const csDepth = Math.max(0.1, csFront - csBack);
      const csGeo = new THREE.PlaneGeometry(SZW * 1.38, csDepth);
      const csMat = new THREE.MeshBasicMaterial({
        map: CONTACT_TEX,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0x020305,
      });
      const cs = new THREE.Mesh(csGeo, csMat);
      cs.rotation.x = -Math.PI / 2;
      cs.position.set(basePos[0], K.shelfTop[shelf] + 0.0022, csBack + csDepth * 0.5);
      scene.add(cs);

      const creaseMat = new THREE.MeshBasicMaterial({
        map: CREASE_TEX,
        color: 0x020305,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const crease = new THREE.Mesh(creaseGeo, creaseMat);
      crease.position.set(basePos[0], K.shelfTop[shelf] + 0.028, footZ + SZD * 0.5 + 0.004);
      scene.add(crease);

      const reflMat = createReflectionMaterial(coverTex);
      const refl = new THREE.Mesh(reflGeo, reflMat);
      refl.rotation.x = -Math.PI / 2;
      refl.position.set(basePos[0], K.shelfTop[shelf] + 0.0012, footZ + 0.22);
      scene.add(refl);

      const perCaseGeometries: THREE.BufferGeometry[] = [csGeo];
      const perCaseMaterials: THREE.Material[] = [
        polyMat,
        interiorBlueMat,
        interiorRecessMat,
        spineMat,
        coverMat,
        backMat,
        insertMat,
        discMat,
        hitMat,
        wallShMat,
        csMat,
        creaseMat,
        reflMat,
      ];

      const B: ShelfCase = {
        game,
        index,
        shelf,
        slotXPos,
        flipped: false,
        opened: false,
        interiorLoaded: false,
        loadInterior: () => {
          if (B.interiorLoaded) return;
          B.interiorLoaded = true;

          const backTex = new THREE.CanvasTexture(paintPS5Back(game, index, artImg, texW, texH));
          backTex.colorSpace = THREE.SRGBColorSpace;
          backTex.anisotropy = isSwGl ? 1 : 8;
          textures.push(backTex);
          backMat.uniforms.uTex.value = backTex;

          const insertTex = new THREE.CanvasTexture(
            paintPS5Insert(game, index, isSwGl ? 384 : 512, isSwGl ? 544 : 720)
          );
          insertTex.colorSpace = THREE.SRGBColorSpace;
          insertTex.anisotropy = isSwGl ? 1 : 8;
          textures.push(insertTex);
          insertMat.map = insertTex;
          insertMat.needsUpdate = true;

          const discTex = new THREE.CanvasTexture(
            paintBluRayDisc(game, index, artImg, isSwGl ? 384 : 512)
          );
          discTex.colorSpace = THREE.SRGBColorSpace;
          discTex.anisotropy = isSwGl ? 1 : 8;
          textures.push(discTex);
          discMat.uniforms.uTex.value = discTex;
        },
        _lean,
        _yaw,
        _roll,
        rest,
        restTilt: MOBILE ? K.mTilt : _lean,
        base,
        basePos,
        gRoot,
        gHover,
        gWob,
        gTilt,
        gScl,
        gHinge,
        backTray,
        frontShell,
        cover,
        back,
        insertMesh,
        discMesh,
        spindleMesh,
        discWellRing,
        coverMat,
        backMat,
        spineMat,
        polyMat,
        interiorBlueMat,
        interiorRecessMat,
        insertMat,
        discMat,
        hit,
        wallSh,
        cs,
        crease,
        refl,
        reflMat,
        tHover: new TweenVec([...base]),
        tTilt: new TweenVec(MOBILE ? [K.mTilt, 0, 0] : [...rest]),
        sWob: new SpringVec([0, 0, 0], 80, 6, 1),
        tActiveP: new TweenVec([...basePos]),
        tActiveR: new TweenVec([0, 0, 0]),
        tOpen: new TweenVec([0]),
        tScale: new TweenVec([0]),
        tRefl: new TweenVec([0.42]),
        tFade: new TweenVec([0]),
        tSeat: new TweenVec([1]),
        vrShake: { amp: 0, phase: 0, freq: 58 },
        geometries: perCaseGeometries,
        materials: perCaseMaterials,
        textures,
      };
      hit.userData.caseItem = B;
      if (MOBILE) {
        wallSh.visible = false;
        cs.visible = false;
        crease.visible = false;
        refl.visible = false;
        gRoot.renderOrder = 100 - index;
      }
      return B;
    };

    // Raycaster & scoped pointer events
    const ray = new THREE.Raycaster();
    ray.layers.enable(LAY_BG);
    ray.layers.enable(LAY_FG);
    const ptr = new THREE.Vector2();

    const getLocalCoords = (clientX: number, clientY: number) => {
      const rect = canvasEl.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      return {
        lx,
        ly,
        w: Math.max(1, rect.width),
        h: Math.max(1, rect.height),
      };
    };

    const getActiveInteractiveMeshes = (B: ShelfCase): THREE.Object3D[] => [
      B.cover,
      B.back,
      B.backTray,
      B.frontShell,
      B.discMesh,
      B.insertMesh,
    ];

    const onPointerMove = (e: PointerEvent) => {
      const { lx, ly, w, h } = getLocalCoords(e.clientX, e.clientY);
      ORB.tx = clamp((lx / w - 0.5) * 2, -1, 1);
      ORB.ty = clamp((ly / h - 0.5) * 2, -1, 1);

      if (hintRef.current) {
        const hx = clamp(lx + 14, 12, w - 210);
        const hy = clamp(ly + 14, 12, h - 46);
        hintRef.current.style.transform = `translate3d(${hx}px,${hy}px,0)`;
      }

      if (S.anim === 'intro' || MOBILE) return;
      ptr.x = (lx / w) * 2 - 1;
      ptr.y = -(ly / h) * 2 + 1;
      ray.setFromCamera(ptr, camera);

      if (S.active) {
        if (DRAG.on) {
          const dx = e.clientX - DRAG.lx;
          const dy = e.clientY - DRAG.ly;
          DRAG.lx = e.clientX;
          DRAG.ly = e.clientY;
          DRAG.moved += Math.abs(dx) + Math.abs(dy);
          DRAG.ry += dx * 0.009;
          DRAG.rx = clamp(DRAG.rx + dy * 0.0062, -0.62, 0.62);
          S.active.sWob.start([DRAG.rx, DRAG.ry, 0]);
          stageEl.style.cursor = 'grabbing';
          return;
        }
        const activeHits = ray.intersectObjects(getActiveInteractiveMeshes(S.active), false);
        if (activeHits.length && S.anim === 'active') {
          if (!REDUCED && activeHits[0].uv) {
            const uv = activeHits[0].uv;
            S.active.sWob.start([
              DRAG.rx + (Math.PI / 50) * (uv.y - 0.5) * 2 * (S.active.flipped ? -1 : 1),
              DRAG.ry + (Math.PI / 40) * ((S.active.flipped ? 1 - uv.x : uv.x) - 0.5) * 2,
              0,
            ]);
          }
          if (hintRef.current) hintRef.current.style.opacity = '1';
          stageEl.style.cursor = 'grab';
        } else {
          hideHint();
          stageEl.style.cursor = 'default';
          S.active.sWob.start([DRAG.rx, DRAG.ry, 0]);
        }
        return;
      }

      if (S.anim !== 'inactive') return;
      const hits = ray.intersectObjects(
        cases.map((b) => b.hit),
        false
      );
      const B = hits.length ? (hits[0].object.userData.caseItem as ShelfCase) : null;
      setLifted(B);
      stageEl.style.cursor = B ? 'pointer' : 'default';
      if (B && hits[0].uv && !REDUCED) {
        const uv = hits[0].uv;
        B.sWob.start([(Math.PI / 52) * (uv.y - 0.5) * 2, (Math.PI / 42) * (uv.x - 0.5) * 2, 0]);
      }
    };

    const onPointerLeave = () => {
      ORB.tx = 0;
      ORB.ty = 0;
      hideHint();
      if (!MOBILE && !S.active && S.anim === 'inactive') {
        setLifted(null);
        stageEl.style.cursor = 'default';
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-shelf-ui="true"]')) return;

      const { lx, ly, w, h } = getLocalCoords(e.clientX, e.clientY);
      ptr.x = (lx / w) * 2 - 1;
      ptr.y = -(ly / h) * 2 + 1;
      ray.setFromCamera(ptr, camera);

      if (S.active) {
        const hitBody = ray.intersectObjects(getActiveInteractiveMeshes(S.active), false);
        if (hitBody.length) {
          DRAG.on = true;
          DRAG.moved = 0;
          DRAG.lx = e.clientX;
          DRAG.ly = e.clientY;
          stageEl.style.cursor = 'grabbing';
          try {
            canvasEl.setPointerCapture(e.pointerId);
          } catch {
            // ignore pointer capture issues
          }
          e.preventDefault();
        } else {
          clearActive();
        }
        return;
      }

      const hits = ray.intersectObjects(
        cases.map((b) => b.hit),
        false
      );
      if (hits.length) {
        const chosen = MOBILE ? cases[M.index] : (hits[0].object.userData.caseItem as ShelfCase);
        if (chosen) setActive(chosen);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!DRAG.on) return;
      DRAG.on = false;
      try {
        canvasEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      stageEl.style.cursor = 'grab';
      // Single tap on the lifted PS5 case opens or closes the case to reveal the Blu-ray disc
      if (DRAG.moved < 10) toggleOpenActive();
    };

    const onPointerCancel = () => {
      DRAG.on = false;
    };

    // Mobile horizontal swipe so normal vertical page scroll is never hijacked
    const onTouchStart = (e: TouchEvent) => {
      if (!MOBILE || S.active || e.touches.length !== 1) return;
      M.dragging = true;
      M.axisLocked = null;
      M.startX = e.touches[0].clientX;
      M.startY = e.touches[0].clientY;
      M.lastX = M.startX;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!MOBILE || !M.dragging || S.active || e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      if (!M.axisLocked) {
        const adx = Math.abs(x - M.startX);
        const ady = Math.abs(y - M.startY);
        if (adx > 8 || ady > 8) {
          M.axisLocked = adx >= ady ? 'h' : 'v';
        }
      }
      if (M.axisLocked === 'h') {
        const dx = M.lastX - x;
        M.target = clamp(M.target + dx / 150, 0, Math.max(0, cases.length - 1));
        mobileSnap(150);
      }
      M.lastX = x;
    };

    const onTouchEnd = () => {
      M.dragging = false;
      M.axisLocked = null;
      if (MOBILE && !S.active) mobileSnap(60);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!S.active) return;
      if (e.key === 'Escape') clearActive();
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        toggleOpenActive();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    };
    const onContextRestored = () => {
      if (!disposed && !rafId) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerleave', onPointerLeave);
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    canvasEl.addEventListener('touchstart', onTouchStart, { passive: true });
    canvasEl.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    canvasEl.addEventListener('webglcontextlost', onContextLost);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored);

    const disposeCase = (B: ShelfCase) => {
      scene.remove(B.gRoot, B.hit, B.wallSh, B.cs, B.crease, B.refl);
      B.hit.userData.caseItem = null;
      B.coverMat.uniforms.uTex.value = null;
      B.coverMat.uniforms.uSmudge.value = null;
      B.backMat.uniforms.uTex.value = null;
      B.backMat.uniforms.uSmudge.value = null;
      B.polyMat.uniforms.uSmudge.value = null;
      B.interiorBlueMat.uniforms.uSmudge.value = null;
      B.spineMat.uniforms.uTex.value = null;
      B.discMat.uniforms.uTex.value = null;
      B.reflMat.uniforms.uTex.value = null;
      B.insertMat.map = null;
      (B.wallSh.material as THREE.MeshBasicMaterial).map = null;
      (B.cs.material as THREE.MeshBasicMaterial).map = null;
      (B.crease.material as THREE.MeshBasicMaterial).map = null;

      for (const tex of B.textures) {
        disposeTextureResource(tex);
      }
      B.textures.length = 0;

      for (const geo of B.geometries) {
        geo.dispose();
      }
      B.geometries.length = 0;

      for (const mat of B.materials) {
        mat.dispose();
      }
      B.materials.length = 0;
    };

    const disposeAllCases = () => {
      for (const B of cases) {
        disposeCase(B);
      }
      cases.length = 0;
      renderer.renderLists.dispose();
    };

    const nextFrame = () =>
      new Promise<void>((resolve) => {
        let done = false;
        const go = () => {
          if (!done) {
            done = true;
            resolve();
          }
        };
        requestAnimationFrame(go);
        safeTimeout(go, 34);
      });

    const syncGames = async (nextGames: GameItem[], signature: string) => {
      if (disposed || signature === lastSyncedSignature) return;
      lastSyncedSignature = signature;
      const myToken = ++swapToken;

      // Immediately release interactive state & dispose outgoing PS5 case GPU resources
      S.active = null;
      S.lifted = null;
      dragReset();
      hideHint();
      WASH.target = 0;
      WASH.dirty = true;
      blurTw.want = false;
      blurTw.i.set([0]);
      blurTw.n.set([1]);
      M.scroll = 0;
      M.target = 0;
      M.index = 0;
      stageEl.style.cursor = 'default';

      disposeAllCases();

      if (nextGames.length === 0) {
        S.anim = 'inactive';
        setReady(true);
        return;
      }

      if (!wallRevealed) {
        setReady(false);
        setLoadingProgress(0.12);
        try {
          await Promise.race([
            document.fonts?.ready ?? Promise.resolve(),
            new Promise((r) => safeTimeout(() => r(undefined), 1400)),
          ]);
        } catch {
          // ignore font wait errors
        }
        if (disposed || myToken !== swapToken) return;
        setLoadingProgress(0.24);
      }

      const artworkMap = await loadGameArtwork(nextGames);
      if (disposed || myToken !== swapToken) return;
      if (!wallRevealed) setLoadingProgress(0.4);

      const built: ShelfCase[] = [];
      for (let i = 0; i < nextGames.length; i++) {
        if (disposed || myToken !== swapToken) {
          for (const partial of built) disposeCase(partial);
          return;
        }
        const b = buildCase(nextGames[i], i, nextGames.length, artworkMap);
        built.push(b);
        if (!wallRevealed) {
          setLoadingProgress(0.4 + (0.58 * (i + 1)) / nextGames.length);
          if (!document.hidden && i % 2 === 1) await nextFrame();
        }
      }

      if (disposed || myToken !== swapToken) {
        for (const partial of built) disposeCase(partial);
        return;
      }

      cases.push(...built);

      applyMode();
      resize();

      NOW = performance.now();
      last = NOW;
      S.anim = 'intro';
      if (!wallRevealed) {
        wallRevealed = true;
        wallFade.start([1], K.introWallFade, NOW, easeOutQuart);
        setLoadingProgress(1);
      } else {
        wallFade.set([1]);
      }

      const stagger = REDUCED ? 0 : 48;
      const isVrOnlyShelf = cases.length > 0 && cases.every((c) => c.game.experience === 'vr');
      if (isVrOnlyShelf && wallRevealed) {
        triggerVrHaptic('shelf', { pan: 0, fromGesture: true });
      }
      cases.forEach((B, i) => {
        B.tScale.set([1]);
        B.tHover.set([...B.base]);
        B.tTilt.set(MOBILE ? [B.restTilt, 0, 0] : [...B.rest]);
        B.tFade.set([0]);
        B.tFade.start([1], K.introFade, NOW, easeOutQuart, i * stagger);
        if (isVrOnlyShelf && !REDUCED) {
          B.vrShake.amp = 0.018;
          B.vrShake.freq = 56;
          B.vrShake.phase = i * 1.1;
        }
      });

      const finishDelay =
        (wallFade.d > 0 ? K.introWallFade : K.introFade) + cases.length * stagger;
      safeTimeout(() => {
        if (myToken === swapToken && S.anim === 'intro') S.anim = 'inactive';
      }, finishDelay);

      if (!rafId && isVisibleInViewport) {
        rafId = requestAnimationFrame(tick);
      }
      await nextFrame();
      if (!disposed && myToken === swapToken) setReady(true);
    };

    // Expose imperative controls for React UI rail, detail buttons & mobile bar
    controllerRef.current = {
      hoverByIndex: (idx) => {
        if (S.anim !== 'inactive' || MOBILE) return;
        setLifted(idx !== null && cases[idx] ? cases[idx] : null);
      },
      selectByIndex: (idx) => {
        const targetCase = cases[idx];
        if (!targetCase) return;
        if (S.active === targetCase) {
          clearActive();
        } else if (S.active) {
          clearActive();
          safeTimeout(() => {
            if (cases[idx]) setActive(cases[idx]);
          }, K.activeDuration + 50);
        } else {
          setActive(targetCase);
        }
      },
      clearActive,
      flipActive,
      toggleOpenActive,
      stepMobile: (delta) => {
        if (!MOBILE || S.active) return;
        M.target = clamp(Math.round(M.target) + delta, 0, Math.max(0, cases.length - 1));
      },
      jumpMobile: (idx) => {
        if (S.active) clearActive();
        M.target = clamp(idx, 0, Math.max(0, cases.length - 1));
      },
      inspectMobileCurrent: (openImmediately = false) => {
        const current = cases[M.index];
        if (!current) return;
        if (S.active) {
          if (openImmediately) toggleOpenActive();
          else clearActive();
        } else {
          setActive(current, openImmediately);
        }
      },
      syncGames: (nextGames, signature) => {
        void syncGames(nextGames, signature);
      },
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(stageEl);

    const io = new IntersectionObserver(
      (entries) => {
        const nextVisible = entries[0]?.isIntersecting ?? true;
        isVisibleInViewport = nextVisible;
        if (nextVisible && !rafId && !disposed) {
          last = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.02 }
    );
    io.observe(stageEl);

    let last = performance.now();
    const tick = (now: number) => {
      if (disposed) return;
      if (!isVisibleInViewport) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      NOW = now;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      // Dark Obsidian inspection sheet slide ease
      {
        const tg = WASH.target;
        const k2 = Math.min(1, dt * (tg > WASH.t ? 5.6 : 8.8));
        if (Math.abs(tg - WASH.t) > 0.0009 || WASH.dirty) {
          WASH.t += (tg - WASH.t) * k2;
          WASH.dirty = false;
          drawWash();
        }
      }

      const k = S.anim === 'intro' ? 1 : Math.min(1, dt * 3.4);
      ORB.x += (ORB.tx - ORB.x) * k;
      ORB.y += (ORB.ty - ORB.y) * k;
      applyCamera();

      wallFade.update(NOW);
      const wf = wallFade.v[0];
      wallMat.uniforms.uOpacity.value = wf;
      shelfMatH.uniforms.uOpacity.value = wf;
      shelfMatV.uniforms.uOpacity.value = wf;
      dustMat.uniforms.uTime.value = NOW * 0.001;
      dustMat.uniforms.uOpacity.value = wf;

      if (MOBILE) {
        if (!S.active) {
          M.scroll += (M.target - M.scroll) * Math.min(1, dt * 9);
        }
        setMobileIdx(Math.round(M.scroll));
        for (const B of cases) {
          B.basePos = mPos(B.index, M.scroll);
          if (B === S.active || S.anim === 'animatingBackward') continue;
          B.tActiveP.v[0] = B.basePos[0];
          B.tActiveP.v[1] = B.basePos[1];
          B.tActiveP.v[2] = B.basePos[2];
          B.tActiveP.d = 0;
          const u = clamp(M.scroll - B.index, 0, 1.6);
          B.tTilt.v[0] = lerp(K.mTilt, K.mFlat, smooth(Math.min(u, 1)));
          B.tTilt.d = 0;
          B.mFade = 1 - smooth(clamp((u - 0.28) / 0.5, 0, 1));
          B.gRoot.visible = B.mFade > 0.01 && B.index - M.scroll < 9.5;
        }
      } else {
        for (const B of cases) {
          B.gRoot.visible = true;
        }
      }

      for (const B of cases) {
        B.tHover.update(NOW);
        B.tTilt.update(NOW);
        B.tActiveP.update(NOW);
        B.tActiveR.update(NOW);
        B.tOpen.update(NOW);
        B.tScale.update(NOW);
        B.tRefl.update(NOW);
        B.tFade.update(NOW);
        B.tSeat.update(NOW);
        B.sWob.update(dt);

        let shakeX = 0;
        let shakeY = 0;
        let shakeRoll = 0;
        if (B.vrShake.amp > 0.0004 && !REDUCED) {
          B.vrShake.phase += dt * B.vrShake.freq;
          B.vrShake.amp *= Math.exp(-dt * 11.5);
          const a = B.vrShake.amp;
          shakeX = Math.sin(B.vrShake.phase) * a;
          shakeY = Math.cos(B.vrShake.phase * 1.37) * a * 0.55;
          shakeRoll = Math.sin(B.vrShake.phase * 0.92) * a * 1.45;
        } else {
          B.vrShake.amp = 0;
        }

        B.gHover.position.set(B.tHover.v[0] + shakeX, B.tHover.v[1] + shakeY, B.tHover.v[2]);
        B.gTilt.rotation.set(B.tTilt.v[0], B.tTilt.v[1], B.tTilt.v[2]);
        B.gWob.rotation.set(B.sWob.v[0], B.sWob.v[1], B.sWob.v[2] + shakeRoll);
        B.gRoot.position.set(B.tActiveP.v[0], B.tActiveP.v[1], B.tActiveP.v[2]);
        B.gRoot.rotation.set(B.tActiveR.v[0], B.tActiveR.v[1], B.tActiveR.v[2]);
        B.gScl.scale.setScalar(B.tScale.v[0]);

        // Hinged PS5 cover open/close + holographic Blu-ray disc rotation
        const openVal = B.tOpen.v[0];
        B.gHinge.rotation.y = K.openAngle * openVal;
        const showInterior = openVal > 0.005;
        B.discMesh.visible = showInterior;
        B.spindleMesh.visible = showInterior;
        B.discWellRing.visible = showInterior;
        B.insertMesh.visible = showInterior;
        if (showInterior && !REDUCED) {
          B.discMesh.rotation.z -= dt * 0.42 * openVal;
          B.discMat.uniforms.uSpin.value = B.discMesh.rotation.z;
        }

        const op =
          B.tFade.v[0] *
          wf *
          (MOBILE && B.mFade !== undefined && B !== S.active ? B.mFade : 1);
        const inspectAmt = clamp(1 - B.tSeat.v[0], 0, 1);
        B.polyMat.uniforms.uOpacity.value = op;
        B.polyMat.uniforms.uInspect.value = inspectAmt;
        B.interiorBlueMat.uniforms.uOpacity.value = op;
        B.interiorBlueMat.uniforms.uInspect.value = inspectAmt;
        B.interiorRecessMat.opacity = op;
        B.spineMat.uniforms.uOpacity.value = op;
        B.coverMat.uniforms.uOpacity.value = op;
        B.coverMat.uniforms.uInspect.value = inspectAmt;
        B.backMat.uniforms.uOpacity.value = op;
        B.backMat.uniforms.uInspect.value = inspectAmt;
        B.insertMat.opacity = op;
        B.discMat.uniforms.uOpacity.value = op;

        if (!MOBILE) {
          const lift = B.tHover.v[1];
          const away = clamp((B.tHover.v[2] - B.base[2]) / 0.085, 0, 1);
          B.wallSh.position.x = B.basePos[0] - 0.08 - away * 0.05;
          B.wallSh.position.y = B.basePos[1] + lift - 0.04 + away * 0.02;
          B.wallSh.scale.setScalar((1 + away * 0.13) * (B.tScale.v[0] || 0.0001));
          const seat = B.tSeat.v[0];
          (B.wallSh.material as THREE.MeshBasicMaterial).opacity = (0.62 - away * 0.18) * op * seat;
          (B.cs.material as THREE.MeshBasicMaterial).opacity = 0.94 * (1 - away * 0.55) * op * seat;
          (B.crease.material as THREE.MeshBasicMaterial).opacity = 0.60 * (1 - away) * op * seat;
          B.reflMat.uniforms.uOpacity.value = B.tRefl.v[0] * op * seat;
          B.refl.position.z =
            K.caseZ + (SZH / 2) * Math.sin(-B._lean) + 0.22 + B.tHover.v[2] * 2;
        }
      }

      const wantBlur = S.anim === 'animatingForward' || S.anim === 'active';
      if (blurTw.want !== wantBlur) {
        blurTw.want = wantBlur;
        blurTw.i.start([wantBlur ? 16 : 0], 440, NOW, (t) => t, 80);
        blurTw.n.start([wantBlur ? 6 : 1], 380, NOW, (t) => t, 80);
      }
      blurTw.i.update(NOW);
      blurTw.n.update(NOW);

      const act =
        S.anim === 'animatingForward' || S.anim === 'active' || S.anim === 'animatingBackward';
      camera.layers.set(LAY_BG);
      renderer.setRenderTarget(rt);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);

      passMat.uniforms.ignoreBlur.value = !act;
      passMat.uniforms.intensity.value = blurTw.i.v[0];
      passMat.uniforms.noiseScale.value = blurTw.n.v[0];
      renderer.clear(true, true, false);
      renderer.render(quadScene, quadCam);

      if (act) {
        renderer.clearDepth();
        camera.layers.set(LAY_FG);
        renderer.render(scene, camera);
      }
    };

    // Initial population using the current filtered games
    resize();
    void syncGames(initialGamesRef.current.list, initialGamesRef.current.sig);

    return () => {
      disposed = true;
      swapToken++;
      controllerRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      io.disconnect();

      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerleave', onPointerLeave);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      canvasEl.removeEventListener('touchstart', onTouchStart);
      canvasEl.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);

      // 1. Dispose all per-game PS5 Blu-ray cases (geometries, materials, canvas textures)
      disposeAllCases();

      // 2. Dispose shared room & PS5 case geometries
      wallGeo.dispose();
      plankGeo.dispose();
      uprightGeo.dispose();
      backTrayGeo.dispose();
      frontShellGeo.dispose();
      spineGeo.dispose();
      rimHorizGeo.dispose();
      rimVertGeo.dispose();
      discWellGeo.dispose();
      spindleGeo.dispose();
      discGeo.dispose();
      faceGeo.dispose();
      insertGeo.dispose();
      hitGeo.dispose();
      wallShGeo.dispose();
      creaseGeo.dispose();
      reflGeo.dispose();
      quadGeo.dispose();
      dustGeo.dispose();

      // 3. Clear uniform bindings & dispose shared materials
      wallMat.uniforms.uBake.value = null;
      wallMat.uniforms.uMatte.value = null;
      wallMat.dispose();
      shelfMatH.uniforms.uMetal.value = null;
      shelfMatH.dispose();
      shelfMatV.uniforms.uMetal.value = null;
      shelfMatV.dispose();
      dustMat.dispose();
      passMat.uniforms.backgroundTexture.value = null;
      passMat.uniforms.noiseTexture.value = null;
      passMat.dispose();

      // 4. Dispose shared textures & offscreen canvas backing stores
      disposeTextureResource(wallBakeTex);
      disposeTextureResource(matteTex);
      disposeTextureResource(metalTex);
      disposeTextureResource(SHADOW_TEX);
      disposeTextureResource(CONTACT_TEX);
      disposeTextureResource(CREASE_TEX);
      disposeTextureResource(SMUDGE_TEX);
      disposeTextureResource(noiseTex);

      // 5. Dispose bokeh WebGLRenderTarget & safety-sweep scene graphs
      rt.dispose();
      disposeSceneSubtree(scene);
      disposeSceneSubtree(quadScene);
      scene.clear();
      quadScene.clear();

      // 6. Release Obsidian wash offscreen canvas & WebGLRenderer resources
      if (WASH.sheet) {
        WASH.sheet.width = 0;
        WASH.sheet.height = 0;
        WASH.sheet = null;
      }
      renderer.renderLists.dispose();
      renderer.dispose();
    };
  }, []);

  const currentMobileGame = visibleGames[mobileIndex] || visibleGames[0] || null;
  const activeMeta = useMemo(() => {
    if (!activeGame) return null;
    const theme = getCaseTheme(
      activeGame,
      Math.max(0, visibleGames.findIndex((g) => g.id === activeGame.id))
    );
    const players =
      activeGame.maxLocalPlayers > 1
        ? `Up to ${activeGame.maxLocalPlayers} Players`
        : 'Single Player';
    return {
      platform: theme.platformShort,
      genre: activeGame.genre || 'Featured Title',
      players,
      edition: theme.editionCode,
    };
  }, [activeGame, visibleGames]);

  const handleBookActive = useCallback(
    (game: GameItem) => {
      controllerRef.current?.clearActive();
      onBookGame(game);
    },
    [onBookGame]
  );

  return (
    <div
      ref={stageRef}
      className="relative w-full h-[680px] sm:h-[780px] lg:h-[850px] rounded-3xl overflow-hidden bg-[#0C0C0A] text-[#FFFFFF] border border-white/[0.08] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.9)] select-none"
    >
      {/* 1. WebGL 3D PS5 Blu-ray Shelf Canvas */}
      {!webglFallback ? (
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full block transition-opacity duration-700 ${
            ready ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ touchAction: 'pan-y' }}
          aria-label="Interactive 3D PS5 Blu-ray game shelf"
        />
      ) : (
        /* Graceful fallback if WebGL is unavailable */
        <div className="absolute inset-0 pt-28 pb-10 px-6 overflow-y-auto bg-[#0C0C0A]">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 max-w-6xl mx-auto">
            {visibleGames.map((game) => (
              <div
                key={game.id}
                className="rounded-xl overflow-hidden bg-[#202020] border border-white/[0.08] shadow-lg flex flex-col"
              >
                {/* Classic white PS5 header bar on fallback card */}
                <div className="bg-[#FFFFFF] px-2.5 py-1 flex items-center justify-between border-b-2 border-[#0046B8]">
                  <span className="font-display font-extrabold text-[11px] tracking-wider text-[#0C0C0A]">
                    PS5
                  </span>
                  <span className="font-mono text-[9px] font-semibold text-[#4B5565] uppercase">
                    {game.platform}
                  </span>
                </div>
                <div className="aspect-[3/4] bg-[#0C0C0A] overflow-hidden">
                  {game.image && (
                    <img
                      src={game.image}
                      alt={game.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-mono text-[#77E7FE]">
                      {game.genre} · {game.maxLocalPlayers}P
                    </p>
                    <h4 className="font-display font-bold text-sm text-[#FFFFFF] line-clamp-1">
                      {game.name}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBookGame(game)}
                    className="w-full min-h-[36px] rounded-lg bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Book This Game
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Top Obsidian Showroom Header Bar */}
      <div
        data-shelf-ui="true"
        className="absolute top-0 left-0 right-0 z-20 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-gradient-to-b from-[#0C0C0A]/95 via-[#0C0C0A]/75 to-transparent"
      >
        <div className="flex items-center justify-between md:justify-start gap-3">
          <div className="text-left">
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] uppercase text-[#77E7FE]">
              Interactive 3D PS5 Library
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#FFFFFF] leading-tight">
              Available Games
            </h2>
          </div>

          {/* Mobile Catalog Drawer Trigger */}
          {isMobileStage && visibleGames.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              aria-label="Open game list"
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#202020] text-[#FFFFFF] border border-[#77E7FE]/30 text-xs font-semibold shadow-sm cursor-pointer active:scale-95 transition-transform"
            >
              {mobileDrawerOpen ? <X className="w-4 h-4 text-[#77E7FE]" /> : <List className="w-4 h-4 text-[#77E7FE]" />}
              <span>Index</span>
            </button>
          )}
        </div>

        {/* Filter Segmented Bar */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div
            role="group"
            aria-label="Filter games by setup"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#202020]/90 border border-white/[0.08] overflow-x-auto max-w-full"
          >
            {FILTER_TABS.map((tab) => {
              const selected = activeFilter === tab.id;
              const isVrTab = tab.id === 'vr';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onPointerEnter={(e) => {
                    if (isVrTab) {
                      triggerVrHaptic('hover', { element: e.currentTarget, fromGesture: false });
                      pulseElementShake(e.currentTarget, 'hover');
                    }
                  }}
                  onClick={(e) => {
                    if (isVrTab) {
                      triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                      pulseElementShake(e.currentTarget, 'burst');
                    }
                    onFilterChange(tab.id);
                  }}
                  className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#77E7FE] ${
                    selected
                      ? 'bg-[#F15419] text-[#FFFFFF] shadow-sm'
                      : 'text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-white/[0.06]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Desktop Dark Obsidian Feathered Inspection Sheet + Detail Panel */}
      <canvas
        ref={washCanvasRef}
        aria-hidden="true"
        className={`absolute left-0 top-0 z-14 h-full w-[min(560px,54%)] pointer-events-none ${
          isMobileStage ? 'hidden' : 'block'
        }`}
      />

      {!isMobileStage && (
        <div
          data-shelf-ui="true"
          className={`absolute left-0 top-1/2 -translate-y-1/2 z-15 w-[min(470px,44%)] pl-8 sm:pl-11 pr-12 py-10 text-left transition-opacity duration-400 ${
            activeGame ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          {activeGame && activeMeta && (
            <div className="max-w-[340px] space-y-4">
              <p className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-[#77E7FE]">
                {activeMeta.platform} · {activeMeta.genre} · {activeMeta.players}
              </p>

              <h3 className="font-display text-3xl lg:text-4xl font-bold text-[#FFFFFF] leading-[1.06] tracking-tight text-balance">
                {activeGame.name}
              </h3>

              <p className="text-sm sm:text-[15px] leading-relaxed text-[#C2C4C8] line-clamp-4">
                {activeGame.description ||
                  `Play ${activeGame.name} on dedicated high-refresh hardware at The Nitro Station, Hubli.`}
              </p>

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    if (activeGame.experience === 'vr') {
                      triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                      pulseElementShake(e.currentTarget, 'burst');
                    }
                    handleBookActive(activeGame);
                  }}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-sm font-semibold shadow-[0_12px_28px_-10px_rgba(241,84,25,0.55)] transition-all duration-200 cursor-pointer active:scale-[0.98] whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 shrink-0" />
                  <span>Book This Game</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (activeGame.experience === 'vr') {
                      pulseElementShake(e.currentTarget, 'burst');
                    }
                    controllerRef.current?.toggleOpenActive();
                  }}
                  className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                    isCaseOpen
                      ? 'bg-[#77E7FE] hover:bg-[#5CD8F2] text-[#0C0C0A] border-[#77E7FE] shadow-[0_10px_24px_-10px_rgba(119,231,254,0.45)]'
                      : 'bg-[#202020] hover:bg-[#2A2A2A] text-[#FFFFFF] border-[#77E7FE]/35'
                  }`}
                >
                  <Disc3 className={`w-4 h-4 shrink-0 ${isCaseOpen ? 'animate-spin text-[#0C0C0A]' : 'text-[#77E7FE]'}`} />
                  <span>{isCaseOpen ? 'Close Case' : 'Open Case & Reveal Disc'}</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      if (activeGame.experience === 'vr') {
                        pulseElementShake(e.currentTarget, 'burst');
                      }
                      controllerRef.current?.flipActive();
                    }}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#202020] hover:bg-[#2A2A2A] text-[#FFFFFF] text-xs sm:text-sm font-semibold border border-white/[0.10] hover:border-[#77E7FE]/40 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5 shrink-0 text-[#77E7FE]" />
                    <span>{isFlipped ? 'Front Cover' : 'Back Cover'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => controllerRef.current?.clearActive()}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#202020] hover:bg-[#2A2A2A] text-[#C2C4C8] hover:text-[#FFFFFF] text-xs sm:text-sm font-semibold border border-white/[0.10] transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap"
                  >
                    Close
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#84878D] pt-1">
                Drag case to inspect in 3D · Tap case or press Space to open disc · Esc to return
              </p>
            </div>
          )}
        </div>
      )}

      {/* 4. Floating Cursor Hint (Desktop Active Case Hover) */}
      <div
        ref={hintRef}
        aria-hidden="true"
        className="hidden md:block absolute left-0 top-0 z-16 px-3.5 py-2 rounded-full bg-[#202020] text-[#FFFFFF] border border-[#77E7FE]/35 text-xs font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.55)] pointer-events-none opacity-0 transition-opacity duration-300 whitespace-nowrap"
      >
        {isCaseOpen ? 'Drag to tilt disc · Tap to close' : 'Drag to turn · Tap to open disc'}
      </div>

      {/* 5. Desktop Bottom Horizontal Quick-Catalogue Rail */}
      {!isMobileStage && visibleGames.length > 0 && (
        <div
          data-shelf-ui="true"
          className={`absolute left-0 right-0 bottom-0 z-15 pt-7 pb-4 border-t border-white/[0.08] bg-gradient-to-t from-[#0C0C0A]/96 via-[#0C0C0A]/80 to-transparent transition-opacity duration-500 ${
            ready ? (activeGame ? 'opacity-30 hover:opacity-95' : 'opacity-100') : 'opacity-0'
          }`}
        >
          <div className="flex items-center justify-between gap-4 px-6 lg:px-9 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(90deg,transparent_0,#000_24px,#000_calc(100%-24px),transparent_100%)]">
            {visibleGames.map((game, i) => {
              const theme = getCaseTheme(game, i);
              const isSelected = activeGame?.id === game.id;
              const isVrGame = game.experience === 'vr';
              return (
                <button
                  key={game.id}
                  type="button"
                  onPointerEnter={(e) => {
                    if (isVrGame) pulseElementShake(e.currentTarget, 'hover');
                    controllerRef.current?.hoverByIndex(i);
                  }}
                  onPointerLeave={() => controllerRef.current?.hoverByIndex(null)}
                  onClick={(e) => {
                    if (isVrGame) pulseElementShake(e.currentTarget, 'burst');
                    controllerRef.current?.selectByIndex(i);
                  }}
                  aria-label={`${game.name}, ${theme.platformShort}, ${game.genre}. Inspect PS5 case in 3D.`}
                  className={`group flex items-center gap-2.5 text-left shrink-0 py-1 px-2 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#77E7FE] ${
                    isSelected
                      ? 'bg-[#202020] ring-1 ring-[#77E7FE]'
                      : 'hover:bg-[#202020]/70'
                  }`}
                >
                  <div
                    className={`w-8 h-11 rounded overflow-hidden bg-[#141412] shrink-0 flex flex-col border transition-colors ${
                      isSelected ? 'border-[#77E7FE]' : 'border-[#0046B8]/70 group-hover:border-[#77E7FE]/60'
                    }`}
                  >
                    <div className="h-[3px] w-full bg-[#FFFFFF] shrink-0" />
                    <div className="flex-1 w-full overflow-hidden">
                      {game.image ? (
                        <img
                          src={game.image}
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                        />
                      ) : (
                        <div
                          className="w-full h-full"
                          style={{ backgroundColor: theme.spineBg }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="block min-w-0 whitespace-nowrap">
                    <span
                      className={`block text-[11px] font-mono transition-colors ${
                        isSelected ? 'text-[#77E7FE]' : 'text-[#84878D] group-hover:text-[#77E7FE]'
                      }`}
                    >
                      {theme.platformShort} · {theme.editionCode}
                    </span>
                    <span
                      className={`block text-xs font-semibold max-w-[128px] truncate transition-colors ${
                        isSelected ? 'text-[#FFFFFF]' : 'text-[#FFFFFF]/90 group-hover:text-[#FFFFFF]'
                      }`}
                    >
                      {game.name}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Mobile 3D Stack Navigation & Bottom Bar */}
      {isMobileStage && visibleGames.length > 0 && currentMobileGame && (
        <>
          {/* Prev / Next arrows for effortless mobile flicking without scroll conflict */}
          {!activeGame && visibleGames.length > 1 && (
            <div
              data-shelf-ui="true"
              className="absolute inset-x-3 top-1/2 -translate-y-1/2 z-16 flex items-center justify-between pointer-events-none"
            >
              <button
                type="button"
                onClick={() => controllerRef.current?.stepMobile(-1)}
                disabled={mobileIndex <= 0}
                aria-label="Previous game"
                className="pointer-events-auto w-11 h-11 rounded-full bg-[#202020]/95 text-[#FFFFFF] border border-[#77E7FE]/30 shadow-lg flex items-center justify-center disabled:opacity-25 cursor-pointer active:scale-95 transition-all"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.stepMobile(1)}
                disabled={mobileIndex >= visibleGames.length - 1}
                aria-label="Next game"
                className="pointer-events-auto w-11 h-11 rounded-full bg-[#202020]/95 text-[#FFFFFF] border border-[#77E7FE]/30 shadow-lg flex items-center justify-center disabled:opacity-25 cursor-pointer active:scale-95 transition-all"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Mobile Details Popover Card (when expanded) */}
          {mobileDetailsOpen && (
            <div
              data-shelf-ui="true"
              className="absolute inset-x-4 bottom-24 z-19 p-5 rounded-2xl bg-[#202020] text-[#FFFFFF] border border-[#77E7FE]/25 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.9)] text-left space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#77E7FE]">
                    {currentMobileGame.platform} · {currentMobileGame.genre} ·{' '}
                    {currentMobileGame.maxLocalPlayers > 1
                      ? `Up to ${currentMobileGame.maxLocalPlayers} Players`
                      : 'Single Player'}
                  </p>
                  <h4 className="font-display text-xl font-bold text-[#FFFFFF] mt-0.5">
                    {currentMobileGame.name}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDetailsOpen(false);
                    if (activeGame) controllerRef.current?.clearActive();
                  }}
                  aria-label="Close details"
                  className="w-9 h-9 rounded-full bg-[#0C0C0A] border border-white/[0.10] flex items-center justify-center text-[#FFFFFF] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[#C2C4C8]">
                {currentMobileGame.description ||
                  `Play ${currentMobileGame.name} on dedicated setups at The Nitro Station.`}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleBookActive(currentMobileGame)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Book This Game</span>
                </button>
                {activeGame && (
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.toggleOpenActive()}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap border ${
                      isCaseOpen
                        ? 'bg-[#77E7FE] text-[#0C0C0A] border-[#77E7FE]'
                        : 'bg-[#0C0C0A] text-[#FFFFFF] border-[#77E7FE]/40'
                    }`}
                  >
                    <Disc3 className="w-3.5 h-3.5" />
                    <span>{isCaseOpen ? 'Close Disc' : 'Open Disc'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Mobile Bottom Bar */}
          <div
            data-shelf-ui="true"
            className={`absolute left-0 right-0 bottom-0 z-18 px-4 pb-4 pt-10 flex items-end justify-between gap-2.5 bg-gradient-to-t from-[#0C0C0A] via-[#0C0C0A]/90 to-transparent transition-opacity duration-500 ${
              ready ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="min-w-0 text-left">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#77E7FE] truncate">
                {mobileIndex + 1}/{visibleGames.length} · {currentMobileGame.platform} ·{' '}
                {currentMobileGame.genre}
              </p>
              <h3 className="font-display text-lg font-bold text-[#FFFFFF] leading-tight truncate">
                {currentMobileGame.name}
              </h3>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  if (currentMobileGame.experience === 'vr') {
                    pulseElementShake(e.currentTarget, 'burst');
                  }
                  if (activeGame && isCaseOpen) {
                    controllerRef.current?.clearActive();
                    setMobileDetailsOpen(false);
                  } else {
                    setMobileDetailsOpen(false);
                    controllerRef.current?.inspectMobileCurrent(true);
                  }
                }}
                className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap ${
                  activeGame && isCaseOpen
                    ? 'bg-[#77E7FE] text-[#0C0C0A] border-[#77E7FE]'
                    : 'bg-[#202020] text-[#FFFFFF] border-[#77E7FE]/35'
                }`}
              >
                <Disc3 className={`w-3.5 h-3.5 ${activeGame && isCaseOpen ? 'text-[#0C0C0A]' : 'text-[#77E7FE]'}`} />
                <span>{activeGame && isCaseOpen ? 'Close' : 'Open Disc'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  if (currentMobileGame.experience === 'vr') {
                    triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                    pulseElementShake(e.currentTarget, 'burst');
                  }
                  if (mobileDetailsOpen) {
                    setMobileDetailsOpen(false);
                    if (activeGame) controllerRef.current?.clearActive();
                  } else {
                    setMobileDetailsOpen(true);
                    if (!activeGame) controllerRef.current?.inspectMobileCurrent(false);
                  }
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#202020] text-[#FFFFFF] border border-white/[0.10] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {mobileDetailsOpen ? 'Hide' : 'Details'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  if (currentMobileGame.experience === 'vr') {
                    triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                    pulseElementShake(e.currentTarget, 'burst');
                  }
                  handleBookActive(currentMobileGame);
                }}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
              >
                Book
              </button>
            </div>
          </div>

          {/* Mobile Scoped Obsidian Catalogue Drawer */}
          {mobileDrawerOpen && (
            <div
              data-shelf-ui="true"
              className="absolute inset-0 z-25 bg-[#0C0C0A] pt-24 pb-6 px-5 flex flex-col overflow-y-auto text-left"
            >
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-white/[0.08]">
                <span className="text-xs font-mono uppercase tracking-wider text-[#C2C4C8]">
                  PS5 Shelf Index ({visibleGames.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onViewAllGames();
                  }}
                  className="text-xs font-semibold text-[#77E7FE] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Full Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {visibleGames.map((g, i) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={(e) => {
                      if (g.experience === 'vr') {
                        triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                      }
                      setMobileDrawerOpen(false);
                      setMobileDetailsOpen(false);
                      controllerRef.current?.jumpMobile(i);
                    }}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <span className="block text-[11px] font-mono uppercase tracking-wider text-[#77E7FE]/85">
                        {g.platform} · {g.genre}
                      </span>
                      <span className="block font-display text-lg font-semibold text-[#FFFFFF]">
                        {g.name}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-[#84878D]">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* 7. Empty State when a Filter Has 0 Games */}
      {visibleGames.length === 0 && (
        <div
          data-shelf-ui="true"
          className="absolute inset-0 z-15 flex flex-col items-center justify-center px-6 text-center space-y-4 bg-[#0C0C0A]"
        >
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#77E7FE]">
            No Titles In This Shelf Filter
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF]">
            Explore All Nitro Station Games
          </h3>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-xs font-semibold cursor-pointer"
            >
              Show All Featured
            </button>
            <button
              type="button"
              onClick={onViewAllGames}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#202020] text-[#FFFFFF] border border-[#77E7FE]/35 text-xs font-semibold cursor-pointer"
            >
              View Full Library
            </button>
          </div>
        </div>
      )}

      {/* 8. Subtle Obsidian Showroom Loader Bar */}
      {!ready && !webglFallback && visibleGames.length > 0 && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#0C0C0A] pointer-events-none transition-opacity duration-500">
          <div className="space-y-3 text-center">
            <div className="w-28 h-0.5 bg-white/[0.12] mx-auto relative overflow-hidden rounded-full">
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#F15419] to-[#77E7FE] origin-left transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${clamp(loadingProgress, 0.06, 1)})` }}
              />
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#C2C4C8]">
              Loading PS5 Blu-ray Cases
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CollectorGameShelf3D;

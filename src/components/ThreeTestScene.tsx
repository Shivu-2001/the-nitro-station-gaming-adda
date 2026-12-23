import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowLeft, ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';

interface ThreeTestSceneProps {
  onBackToWebsite?: () => void;
}

/**
 * Self-contained Three.js verification test scene.
 * Confirms core `three` and `three/addons/*` imports, PBR lighting,
 * OrbitControls, RoomEnvironment IBL, and clean WebGL lifecycle management.
 */
export const ThreeTestScene: React.FC<ThreeTestSceneProps> = ({ onBackToWebsite }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [isRotating, setIsRotating] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webglStatus, setWebglStatus] = useState<'initializing' | 'ready' | 'error'>('initializing');
  const [rendererLabel, setRendererLabel] = useState<string>('');

  const stateRef = useRef({
    isRotating: true,
    wireframe: false,
    resetRequested: false,
  });

  useEffect(() => {
    stateRef.current.isRotating = isRotating;
  }, [isRotating]);

  useEffect(() => {
    stateRef.current.wireframe = wireframe;
  }, [wireframe]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglStatus('error');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const glCtx = renderer.getContext();
    const debugInfo = glCtx.getExtension('WEBGL_debug_renderer_info');
    const rawGpu = debugInfo
      ? String(glCtx.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
      : String(glCtx.getParameter(glCtx.RENDERER));
    setRendererLabel(rawGpu);
    setWebglStatus('ready');

    // Scene & Horizon Fog
    const bgColor = 0x060913;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgColor);
    scene.fog = new THREE.FogExp2(bgColor, 0.045);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(3.4, 2.3, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // Three-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.4);
    keyLight.position.set(4.5, 7, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.3);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(rimLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // Ground plane & soft contact shadow disc
    const floorGeo = new THREE.CircleGeometry(14, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1020,
      roughness: 0.78,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    geometries.push(floorGeo);
    materials.push(floorMat);

    // Subtle procedural grid ring on floor
    const gridHelper = new THREE.GridHelper(12, 24, 0x4f46e5, 0x1e293b);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Composite Multi-Part Test Subject (THREE.Group anchored flush at y = 0)
    const assembly = new THREE.Group();
    scene.add(assembly);

    const darkSlateMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.35,
    });
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.92,
    });
    const coreAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0x6366f1,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const cyanBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.4,
    });
    materials.push(darkSlateMat, brushedMetalMat, coreAccentMat, cyanBeaconMat);

    // 1. Machined Plinth Base (flush on ground y = 0)
    const baseGeo = new THREE.CylinderGeometry(0.95, 1.1, 0.18, 48);
    const baseMesh = new THREE.Mesh(baseGeo, darkSlateMat);
    baseMesh.position.y = 0.09;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    assembly.add(baseMesh);
    geometries.push(baseGeo);

    // 2. Brushed Steel Collar
    const collarGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.12, 48);
    const collarMesh = new THREE.Mesh(collarGeo, brushedMetalMat);
    collarMesh.position.y = 0.24;
    collarMesh.castShadow = true;
    assembly.add(collarMesh);
    geometries.push(collarGeo);

    // 3. Support Stem
    const stemGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.55, 24);
    const stemMesh = new THREE.Mesh(stemGeo, darkSlateMat);
    stemMesh.position.y = 0.56;
    stemMesh.castShadow = true;
    assembly.add(stemMesh);
    geometries.push(stemGeo);

    // 4. Spinning Polyhedral Core & Gimbal Rings
    const rotorGroup = new THREE.Group();
    rotorGroup.position.y = 1.25;
    assembly.add(rotorGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.46, 0);
    const coreMesh = new THREE.Mesh(coreGeo, coreAccentMat);
    coreMesh.castShadow = true;
    rotorGroup.add(coreMesh);
    geometries.push(coreGeo);

    const outerRingGeo = new THREE.TorusGeometry(0.76, 0.045, 20, 64);
    const outerRing = new THREE.Mesh(outerRingGeo, brushedMetalMat);
    outerRing.rotation.x = Math.PI / 3;
    outerRing.castShadow = true;
    rotorGroup.add(outerRing);
    geometries.push(outerRingGeo);

    const innerRingGeo = new THREE.TorusGeometry(0.62, 0.03, 16, 56);
    const innerRing = new THREE.Mesh(innerRingGeo, cyanBeaconMat);
    innerRing.rotation.y = Math.PI / 4;
    rotorGroup.add(innerRing);
    geometries.push(innerRingGeo);

    // 5. Accent Orbit Satellites
    const nodeGeo = new THREE.OctahedronGeometry(0.08, 0);
    geometries.push(nodeGeo);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const node = new THREE.Mesh(nodeGeo, cyanBeaconMat);
      node.position.set(Math.cos(angle) * 0.76, 0, Math.sin(angle) * 0.76);
      outerRing.add(node);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop (paced properly on software WebGL)
    const clock = new THREE.Clock();
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (stateRef.current.resetRequested) {
        stateRef.current.resetRequested = false;
        camera.position.set(3.4, 2.3, 4.2);
        controls.target.set(0, 0.9, 0);
        controls.update();
      }

      if (coreAccentMat.wireframe !== stateRef.current.wireframe) {
        coreAccentMat.wireframe = stateRef.current.wireframe;
        brushedMetalMat.wireframe = stateRef.current.wireframe;
      }

      if (stateRef.current.isRotating) {
        coreMesh.rotation.y += delta * 0.75;
        coreMesh.rotation.x = Math.sin(elapsed * 0.8) * 0.25;
        outerRing.rotation.z += delta * 0.55;
        innerRing.rotation.x -= delta * 0.8;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      envTarget.dispose();
      gridHelper.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-screen bg-[#060913] text-slate-100 overflow-hidden select-none">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Header */}
      <div className="absolute top-4 left-4 z-10 flex items-center gap-3">
        {onBackToWebsite && (
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0b1020]/95 border border-slate-700/70 text-xs font-semibold text-slate-100 hover:border-indigo-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>
        )}
        <div className="px-3.5 py-2 rounded-lg bg-[#0b1020]/95 border border-slate-700/70 text-xs">
          <p className="font-semibold text-white">Three.js Test Scene</p>
          <p className="text-[11px] text-slate-400 font-mono">
            three@{THREE.REVISION} · {webglStatus === 'ready' ? 'WebGL Active' : webglStatus}
          </p>
          {rendererLabel && (
            <p className="text-[10px] text-slate-500 max-w-[260px] truncate">{rendererLabel}</p>
          )}
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2 max-w-[94vw]">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0b1020]/95 border border-slate-700/70 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
        >
          {controlsCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{controlsCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!controlsCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b1020]/95 border border-slate-700/80 shadow-xl">
            <button
              type="button"
              onClick={() => setIsRotating((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isRotating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isRotating ? 'Pause Rotation' : 'Resume Rotation'}</span>
            </button>

            <button
              type="button"
              onClick={() => setWireframe((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                wireframe
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {wireframe ? 'Wireframe: On' : 'Wireframe: Off'}
            </button>

            <button
              type="button"
              onClick={() => {
                stateRef.current.resetRequested = true;
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Camera</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ThreeTestScene;

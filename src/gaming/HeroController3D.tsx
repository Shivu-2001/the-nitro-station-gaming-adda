import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SUPPLIED_PHOTOS } from './catalog';

interface HeroController3DProps {
  heroScrollRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

const _vecA = new THREE.Vector3();
const _colGold = new THREE.Color(0xd4a843);
const _colOrange = new THREE.Color(0xff5514);
const _colYellow = new THREE.Color(0xf5c518);
const _colTmp = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createParticleSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,220,140,0.6)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMicroGripTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#18181c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#25252b';
  for (let y = 0; y < 128; y += 6) {
    for (let x = 0; x < 128; x += 6) {
      ctx.fillRect(x + ((y / 6) % 2) * 3, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Builds a custom 18+ part futuristic DualSense-inspired gaming controller
 * with metallic gold & warm obsidian clearcoat materials and glowing energy lightbars.
 */
function buildHeroController(gripTex: THREE.CanvasTexture) {
  const root = new THREE.Group();

  // Satin matte obsidian pearl main chassis
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x16171c,
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.5,
  });

  // High-roughness tactile micro-grip lower chassis (roughness delta >= 0.4)
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x121216,
    map: gripTex,
    metalness: 0.12,
    roughness: 0.78,
  });

  // Brushed warm metallic gold trim & rings
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a843,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.5,
    envMapIntensity: 1.8,
  });

  // Dark anodized titanium faceplate / triggers
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x262830,
    metalness: 0.82,
    roughness: 0.26,
  });

  // Glossy black crystal buttons
  const buttonCapMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0b0e,
    metalness: 0.2,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  // Glowing Nitro Orange / Warm Gold touchpad lightbar
  const lightbarMat = new THREE.MeshStandardMaterial({
    color: 0xff6b24,
    emissive: 0xff5514,
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });

  const goldEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xf5c518,
    emissive: 0xf5c518,
    emissiveIntensity: 2.1,
    roughness: 0.18,
  });

  // 1. Primary Sculpted Center Bridge (ExtrudeGeometry with generous smooth bevel)
  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(-1.35, 0.58);
  bridgeShape.quadraticCurveTo(0, 0.78, 1.35, 0.58);
  bridgeShape.quadraticCurveTo(1.88, 0.42, 1.82, -0.22);
  bridgeShape.quadraticCurveTo(1.22, -0.58, 0.55, -0.46);
  bridgeShape.lineTo(-0.55, -0.46);
  bridgeShape.quadraticCurveTo(-1.22, -0.58, -1.82, -0.22);
  bridgeShape.quadraticCurveTo(-1.88, 0.42, -1.35, 0.58);

  const bridgeGeo = new THREE.ExtrudeGeometry(bridgeShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.14,
    bevelSegments: 5,
    curveSegments: 24,
  });
  bridgeGeo.center();
  const bridgeMesh = new THREE.Mesh(bridgeGeo, shellMat);
  bridgeMesh.castShadow = true;
  bridgeMesh.receiveShadow = true;
  root.add(bridgeMesh);

  // 2. Sculpted Lower Trim Plate (brushed dark titanium)
  const lowerTrimGeo = new THREE.BoxGeometry(1.58, 0.56, 0.62);
  const lowerTrim = new THREE.Mesh(lowerTrimGeo, titaniumMat);
  lowerTrim.position.set(0, -0.34, 0.04);
  root.add(lowerTrim);

  // 3. Contoured Left & Right Ergonomic Grips (curved TubeGeometry + tapered caps)
  const buildGrip = (side: -1 | 1) => {
    const gripGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.48, 0.18, 0.02),
      new THREE.Vector3(side * 1.88, -0.32, 0.16),
      new THREE.Vector3(side * 2.12, -1.06, 0.34),
      new THREE.Vector3(side * 2.16, -1.62, 0.48),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.37, 20, false);
    const tube = new THREE.Mesh(tubeGeo, shellMat);
    tube.castShadow = true;
    gripGroup.add(tube);

    // Tactile inner grip inlay
    const innerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.46, -0.04, -0.06),
      new THREE.Vector3(side * 1.82, -0.58, 0.08),
      new THREE.Vector3(side * 2.08, -1.36, 0.34),
    ]);
    const innerGrip = new THREE.Mesh(
      new THREE.TubeGeometry(innerCurve, 18, 0.31, 16, false),
      gripMat
    );
    gripGroup.add(innerGrip);

    // Tapered end cap sphere
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 16), shellMat);
    cap.position.set(side * 2.16, -1.62, 0.48);
    cap.scale.set(0.96, 1.08, 0.96);
    gripGroup.add(cap);

    // Warm metallic gold accent collar ring around grip waist
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.024, 12, 32), goldMat);
    ring.position.set(side * 1.88, -0.42, 0.18);
    ring.rotation.x = Math.PI / 2.2;
    ring.rotation.y = side * 0.28;
    gripGroup.add(ring);

    return gripGroup;
  };
  root.add(buildGrip(-1), buildGrip(1));

  // 4. Central Angled Touchpad + Continuous Glowing Energy Lightbar
  const tpShape = new THREE.Shape();
  tpShape.moveTo(-0.76, 0.38);
  tpShape.lineTo(0.76, 0.38);
  tpShape.lineTo(0.62, -0.26);
  tpShape.lineTo(-0.62, -0.26);
  tpShape.closePath();

  const tpGeo = new THREE.ExtrudeGeometry(tpShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  tpGeo.center();
  const touchpad = new THREE.Mesh(tpGeo, buttonCapMat);
  touchpad.position.set(0, 0.32, 0.37);
  touchpad.rotation.x = -0.06;
  root.add(touchpad);

  // Left & Right Glowing Touchpad Lightbars
  const barGeo = new THREE.BoxGeometry(0.055, 0.64, 0.045);
  const barL = new THREE.Mesh(barGeo, lightbarMat);
  barL.position.set(-0.72, 0.31, 0.37);
  barL.rotation.z = -0.21;
  const barR = new THREE.Mesh(barGeo, lightbarMat);
  barR.position.set(0.72, 0.31, 0.37);
  barR.rotation.z = 0.21;
  root.add(barL, barR);

  // Top Touchpad Energy Strip
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.036, 0.045), goldEmissiveMat);
  barTop.position.set(0, 0.64, 0.34);
  root.add(barTop);

  // 5. Dual Concave Analog Thumbsticks with Brushed Gold Collar Rings
  const buildStick = (xPos: number) => {
    const stick = new THREE.Group();
    stick.position.set(xPos, -0.34, 0.37);

    // Recessed gold collar ring
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 14, 32), goldMat);
    stick.add(collar);

    // Base dome
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), titaniumMat);
    dome.scale.set(1, 1, 0.55);
    stick.add(dome);

    // Stalk
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.24, 16), titaniumMat);
    stalk.rotation.x = Math.PI / 2;
    stalk.position.z = 0.14;
    stick.add(stalk);

    // Concave rubber thumb cap + outer tactile lip
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.08, 24), gripMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.26;
    stick.add(cap);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.026, 12, 28), gripMat);
    lip.position.z = 0.295;
    stick.add(lip);

    return stick;
  };
  root.add(buildStick(-0.66), buildStick(0.66));

  // 6. Precision D-Pad (Left Palm Pad)
  const dpadGroup = new THREE.Group();
  dpadGroup.position.set(-1.32, 0.16, 0.36);
  const dpadArmGeo = new THREE.BoxGeometry(0.18, 0.24, 0.09);
  const dOffsets: [number, number, number][] = [
    [0, 0.2, 0],
    [0, -0.2, Math.PI],
    [-0.2, 0, Math.PI / 2],
    [0.2, 0, -Math.PI / 2],
  ];
  dOffsets.forEach(([dx, dy, rot]) => {
    const key = new THREE.Mesh(dpadArmGeo, buttonCapMat);
    key.position.set(dx, dy, 0.03);
    key.rotation.z = rot;
    dpadGroup.add(key);
  });
  const dpadCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), titaniumMat);
  dpadCenter.rotation.x = Math.PI / 2;
  dpadGroup.add(dpadCenter);
  root.add(dpadGroup);

  // 7. Four Sculpted Face Action Buttons with Metallic Gold Bezels (Right Palm Pad)
  const btnGroup = new THREE.Group();
  btnGroup.position.set(1.32, 0.16, 0.36);
  const btnOffsets: [number, number][] = [
    [0, 0.25],
    [0.25, 0],
    [0, -0.25],
    [-0.25, 0],
  ];
  btnOffsets.forEach(([bx, by], idx) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.015, 10, 22), goldMat);
    bezel.position.set(bx, by, 0.02);
    btnGroup.add(bezel);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.09, 20), buttonCapMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(bx, by, 0.045);
    btnGroup.add(cap);

    // Subtle luminous symbol pip on top of button
    const pip = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.009, 8, idx === 0 ? 3 : idx === 3 ? 4 : 16),
      idx % 2 === 0 ? goldEmissiveMat : lightbarMat
    );
    pip.position.set(bx, by, 0.094);
    btnGroup.add(pip);
  });
  root.add(btnGroup);

  // 8. Center Nitro Crest Home Button + Speaker Micro-Dots
  const homeRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.02, 12, 24), goldMat);
  homeRing.position.set(0, -0.24, 0.37);
  const homeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 18), lightbarMat);
  homeCore.rotation.x = Math.PI / 2;
  homeCore.position.set(0, -0.24, 0.365);
  root.add(homeRing, homeCore);

  // 9. L1 / R1 Shoulder Bumpers + Sculpted L2 / R2 Adaptive Triggers
  ([-1, 1] as const).forEach((side) => {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.34), titaniumMat);
    bumper.position.set(side * 1.24, 0.72, 0.08);
    bumper.rotation.z = -side * 0.14;
    root.add(bumper);

    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.38), goldMat);
    trigger.position.set(side * 1.24, 0.78, -0.24);
    trigger.rotation.x = 0.42;
    trigger.rotation.z = -side * 0.14;
    root.add(trigger);
  });

  // 10. Dimensional Orbital Halo Ring surrounding the Controller
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.15, 0.014, 12, 96),
    new THREE.MeshStandardMaterial({
      color: 0xd4a843,
      emissive: 0xd4a843,
      emissiveIntensity: 0.65,
      metalness: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.48,
    })
  );
  haloRing.rotation.x = Math.PI / 2.6;
  haloRing.rotation.y = 0.24;

  const outerArc = new THREE.Mesh(
    new THREE.TorusGeometry(3.65, 0.009, 10, 96, Math.PI * 1.15),
    new THREE.MeshStandardMaterial({
      color: 0xff5514,
      emissive: 0xff5514,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.55,
    })
  );
  outerArc.rotation.x = Math.PI / 2.2;
  outerArc.rotation.z = -0.8;

  return {
    root,
    haloRing,
    outerArc,
    lightbarMat,
    goldEmissiveMat,
  };
}

export const HeroController3D: React.FC<HeroController3DProps> = ({
  heroScrollRef,
  reducedMotion,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => setWebglFallback(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x08080a, 0.048);

    // Studio IBL Reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 0.25, width < 768 ? 9.4 : 7.4);

    // Textures & Hero 3D Controller Assembly
    const gripTex = createMicroGripTexture(renderer.capabilities.getMaxAnisotropy());
    const particleSprite = createParticleSprite();
    const controller = buildHeroController(gripTex);

    const stageGroup = new THREE.Group();
    stageGroup.add(controller.root);
    stageGroup.add(controller.haloRing);
    stageGroup.add(controller.outerArc);
    scene.add(stageGroup);

    // Volumetric Atmospheric Energy Particles (240 golden & Nitro-orange motes)
    const pCount = 240;
    const pPos = new Float32Array(pCount * 3);
    const pColors = new Float32Array(pCount * 3);
    const pSeeds = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const r = 2.6 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.78;
      pPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      pPos[i * 3 + 1] = Math.sin(phi) * r * 0.65;
      pPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r - 1.2;
      pSeeds[i] = Math.random() * Math.PI * 2;

      const mix = Math.random();
      _colTmp.copy(mix < 0.5 ? _colGold : mix < 0.82 ? _colOrange : _colYellow);
      pColors[i * 3] = _colTmp.r;
      pColors[i * 3 + 1] = _colTmp.g;
      pColors[i * 3 + 2] = _colTmp.b;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.14,
      map: particleSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Dramatic Warm Gold & Nitro Orange Cinematic Studio Lighting
    const hemi = new THREE.HemisphereLight(0xffe9c2, 0x0c0b10, 0.55);
    scene.add(hemi);

    const keyGold = new THREE.DirectionalLight(0xffe1a8, 2.4);
    keyGold.position.set(5.5, 6.5, 6.0);
    scene.add(keyGold);

    const rimOrange = new THREE.DirectionalLight(0xff5514, 2.1);
    rimOrange.position.set(-6.0, -2.5, -4.5);
    scene.add(rimOrange);

    const topAccent = new THREE.SpotLight(0xf5c518, 12, 24, Math.PI / 4, 0.7, 1.5);
    topAccent.position.set(0, 7.5, 3.2);
    scene.add(topAccent);

    const mouseRimLight = new THREE.PointLight(0xff6b24, 9, 14, 1.5);
    mouseRimLight.position.set(2.2, 1.2, 3.5);
    scene.add(mouseRimLight);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let elapsed = 0;
    let curRotX = 0.22;
    let curRotY = -0.35;
    let curCamZ = width < 768 ? 9.4 : 7.4;
    let curCamY = 0.25;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      const scrollT = THREE.MathUtils.clamp(heroScrollRef.current, 0, 1);
      const isMobile = window.innerWidth < 768;
      const baseZ = isMobile ? 9.6 : 7.25;

      // Responsive offset so controller sits majestically without colliding with copy
      const targetStageX = isMobile ? 0 : THREE.MathUtils.lerp(1.25, 0.0, scrollT);
      const targetStageY = isMobile ? -0.45 : THREE.MathUtils.lerp(-0.08, 0.05, scrollT);
      stageGroup.position.x = THREE.MathUtils.damp(stageGroup.position.x, targetStageX, 5.5, dt);
      stageGroup.position.y = THREE.MathUtils.damp(
        stageGroup.position.y,
        targetStageY + (reducedMotion ? 0 : Math.sin(elapsed * 1.1) * 0.14),
        5.5,
        dt
      );

      // Scroll-controlled cinematic camera approach into the controller core
      const targetCamZ = THREE.MathUtils.lerp(baseZ, isMobile ? 4.8 : 3.25, scrollT);
      const targetCamY = THREE.MathUtils.lerp(0.22, 0.02, scrollT);
      curCamZ = THREE.MathUtils.damp(curCamZ, targetCamZ, 5.2, dt);
      curCamY = THREE.MathUtils.damp(curCamY, targetCamY, 5.2, dt);
      camera.position.set(
        reducedMotion ? 0 : pointerX * 0.28,
        curCamY + (reducedMotion ? 0 : pointerY * 0.16),
        curCamZ
      );
      _vecA.set(stageGroup.position.x * 0.55, stageGroup.position.y * 0.4, 0);
      camera.lookAt(_vecA);

      // Smooth 3D rotation reacting organically to mouse & scroll
      const idleYaw = reducedMotion ? -0.26 : Math.sin(elapsed * 0.48) * 0.24 - 0.22;
      const targetRotY = idleYaw + (reducedMotion ? 0 : pointerX * 0.45) + scrollT * 0.95;
      const targetRotX = 0.22 + (reducedMotion ? 0 : -pointerY * 0.28) - scrollT * 0.32;
      curRotY = THREE.MathUtils.damp(curRotY, targetRotY, 5.5, dt);
      curRotX = THREE.MathUtils.damp(curRotX, targetRotX, 5.5, dt);

      controller.root.rotation.y = curRotY;
      controller.root.rotation.x = curRotX;
      controller.root.rotation.z = THREE.MathUtils.damp(
        controller.root.rotation.z,
        (reducedMotion ? 0 : -pointerX * 0.08) + scrollT * 0.14,
        5,
        dt
      );

      // Precessing metallic gold dimensional rings
      if (!reducedMotion) {
        controller.haloRing.rotation.z = elapsed * 0.16;
        controller.outerArc.rotation.z = -elapsed * 0.24;
      }

      // Evolving energy lighting as visitor scrolls toward the portal
      const pulse = 1 + Math.sin(elapsed * 2.4) * 0.14;
      controller.lightbarMat.emissiveIntensity = (3.2 + scrollT * 2.4) * pulse;
      controller.goldEmissiveMat.emissiveIntensity = (2.0 + scrollT * 1.8) * pulse;
      rimOrange.intensity = 2.0 + scrollT * 2.2;
      keyGold.intensity = 2.3 + scrollT * 1.1;

      mouseRimLight.position.set(
        stageGroup.position.x + pointerX * 3.4,
        1.1 + pointerY * 2.0,
        3.2
      );

      // Particles react smoothly to mouse movement & scroll drift
      particles.rotation.y = elapsed * (reducedMotion ? 0 : 0.045) + pointerX * 0.16;
      particles.rotation.x = pointerY * 0.12;
      particles.position.z = scrollT * 2.6;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      gripTex.dispose();
      particleSprite.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [heroScrollRef, reducedMotion]);

  if (webglFallback) {
    return (
      <div className="absolute inset-0 bg-[#08080A]">
        <img
          src={SUPPLIED_PHOTOS.showroomHero}
          alt="The Nitro Station gaming showroom atmosphere"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-[#08080A]/50 to-[#08080A]/75" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full pointer-events-none select-none"
    />
  );
};

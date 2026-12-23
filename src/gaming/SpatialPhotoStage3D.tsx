import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface SpatialPhotoStage3DProps {
  primaryImage: string;
  secondaryImage: string;
  scrollProgressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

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

const VERTEX_SHADER = `
  varying vec2 vUv;
  uniform float uProgress;
  uniform vec2 uMouse;
  uniform float uDepthBend;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float radial = length(uv - vec2(0.5));
    // Subtle spatial tunnel curvature as camera dollies forward
    pos.z += radial * radial * uDepthBend * (0.35 + uProgress * 0.95);
    pos.x += uMouse.x * 0.08 * (radial - 0.35);
    pos.y += uMouse.y * 0.05 * (radial - 0.35);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uVelocity;
  uniform vec2 uPlaneAspect;
  uniform vec2 uTexAspectA;
  uniform vec2 uTexAspectB;
  uniform float uHasTexA;
  uniform float uHasTexB;

  varying vec2 vUv;

  vec2 coverUv(vec2 uv, float planeRatio, float texRatio) {
    vec2 centered = uv - 0.5;
    if (planeRatio > texRatio) {
      centered.y *= texRatio / planeRatio;
    } else {
      centered.x *= planeRatio / texRatio;
    }
    return centered + 0.5;
  }

  void main() {
    float p = clamp(uProgress, 0.0, 1.0);
    float planeRatio = uPlaneAspect.x / max(0.001, uPlaneAspect.y);

    // Spatial lens parallax shift driven by pointer and scroll depth
    vec2 centerVec = vUv - 0.5;
    float dist = length(centerVec);
    vec2 parallax = uMouse * (0.018 + dist * 0.012);

    // Progressive optical zoom into corridor focal point
    float zoomA = 1.0 - p * 0.14;
    vec2 uvBaseA = (vUv - 0.5) * zoomA + 0.5 - parallax;
    vec2 uvA = coverUv(uvBaseA, planeRatio, uTexAspectA.x / max(0.001, uTexAspectA.y));

    // Secondary environment emerges smoothly near end of hero runway
    float zoomB = 1.14 - p * 0.16;
    vec2 uvBaseB = (vUv - 0.5) * zoomB + 0.5 - parallax * 1.2;
    vec2 uvB = coverUv(uvBaseB, planeRatio, uTexAspectB.x / max(0.001, uTexAspectB.y));

    // Delicate anamorphic chromatic aberration on scroll acceleration
    float chroma = clamp(abs(uVelocity) * 0.012 + p * 0.0025, 0.0, 0.012);
    vec2 chromaDir = centerVec * chroma;

    vec3 colA = vec3(0.04, 0.04, 0.05);
    if (uHasTexA > 0.5) {
      float rA = texture2D(uTexA, uvA + chromaDir).r;
      float gA = texture2D(uTexA, uvA).g;
      float bA = texture2D(uTexA, uvA - chromaDir).b;
      colA = vec3(rA, gA, bA);
    }

    vec3 colB = colA;
    if (uHasTexB > 0.5) {
      float rB = texture2D(uTexB, uvB + chromaDir * 0.6).r;
      float gB = texture2D(uTexB, uvB).g;
      float bB = texture2D(uTexB, uvB - chromaDir * 0.6).b;
      colB = vec3(rB, gB, bB);
    }

    // Radial architectural portal dissolve from corridor into the real gaming arena
    float irisMask = smoothstep(0.58, 0.98, p + (0.48 - dist) * 0.42);
    vec3 color = mix(colA, colB, irisMask);

    // Subtle warm golden light shaft breathing down the corridor center
    float shaft = exp(-pow((vUv.x - 0.5 - uMouse.x * 0.03) * 4.2, 2.0)) * (0.08 + 0.04 * sin(uTime * 0.8));
    vec3 warmGold = vec3(0.95, 0.72, 0.28);
    vec3 nitroAmber = vec3(1.0, 0.36, 0.08);
    color += mix(warmGold, nitroAmber, p) * shaft * (1.0 - dist * 0.65);

    // Measured cinematic vignette for high-contrast typography legibility
    float vig = smoothstep(0.98, 0.24, dist);
    color *= mix(0.42, 1.04, vig);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const DEPTH_RING_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DEPTH_RING_FRAGMENT = `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 c = abs(vUv - 0.5) * 2.0;
    float edge = max(c.x, c.y);
    float frame = smoothstep(0.962, 0.982, edge) * (1.0 - smoothstep(0.992, 1.0, edge));
    float cornerFade = 1.0 - smoothstep(0.25, 0.95, min(c.x, c.y)) * 0.35;
    float alpha = frame * uOpacity * cornerFade;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Interactive Three.js/WebGL spatial photographic environment.
 * Zero floating 3D objects or models — depth is achieved through perspective camera movement,
 * curved multi-plane photographic shaders, architectural depth framing planes, and subtle light motes.
 */
export const SpatialPhotoStage3D: React.FC<SpatialPhotoStage3DProps> = ({
  primaryImage,
  secondaryImage,
  scrollProgressRef,
  reducedMotion,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || reducedMotion) {
      setFallbackActive(true);
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    const isMobile = window.innerWidth < 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    setFallbackActive(false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x070709, 1);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
    );

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070709, 0.085);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 40);
    camera.position.set(0, 0, 5.0);

    const uniforms = {
      uTexA: { value: null as THREE.Texture | null },
      uTexB: { value: null as THREE.Texture | null },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uVelocity: { value: 0 },
      uDepthBend: { value: 0.72 },
      uPlaneAspect: { value: new THREE.Vector2(width, height) },
      uTexAspectA: { value: new THREE.Vector2(16, 9) },
      uTexAspectB: { value: new THREE.Vector2(16, 9) },
      uHasTexA: { value: 0 },
      uHasTexB: { value: 0 },
    };

    const backdropGeo = new THREE.PlaneGeometry(1, 1, 24, 24);
    const backdropMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      depthWrite: false,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, -1.8);
    scene.add(backdropMesh);

    // Architectural spatial depth aperture planes along the Z axis (no floating objects)
    const apertureGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const apertureSpecs = [
      { z: 0.25, scale: 0.86, opacity: 0.22, color: 0xd6a845 },
      { z: 1.45, scale: 0.78, opacity: 0.16, color: 0xff5412 },
      { z: 2.55, scale: 0.72, opacity: 0.12, color: 0xf4efe4 },
    ];
    const apertureMeshes: THREE.Mesh[] = [];
    const apertureMats: THREE.ShaderMaterial[] = [];

    for (const spec of apertureSpecs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: spec.opacity },
          uColor: { value: new THREE.Color(spec.color) },
        },
        vertexShader: DEPTH_RING_VERTEX,
        fragmentShader: DEPTH_RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(apertureGeo, mat);
      mesh.position.set(0, 0, spec.z);
      mesh.userData.baseZ = spec.z;
      mesh.userData.baseScale = spec.scale;
      scene.add(mesh);
      apertureMeshes.push(mesh);
      apertureMats.push(mat);
    }

    // Fine atmospheric dust motes drifting through light shafts
    const moteCount = isMobile ? 48 : 96;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 8.5;
      motePos[i * 3 + 1] = (Math.random() - 0.5) * 4.8;
      motePos[i * 3 + 2] = -1.2 + Math.random() * 5.2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xe6be68,
      size: isMobile ? 0.025 : 0.032,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    const syncPlaneSizes = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      // Fit backdrop plane cleanly with overscan to prevent edges showing on pointer shift
      const dist = camera.position.z - backdropMesh.position.z;
      const visibleH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const visibleW = visibleH * aspect;
      backdropMesh.scale.set(visibleW * 1.18, visibleH * 1.18, 1);
      uniforms.uPlaneAspect.value.set(w, h);

      for (const mesh of apertureMeshes) {
        const d = Math.max(1.2, 5.0 - (mesh.userData.baseZ as number));
        const vh = 2 * Math.tan(THREE.MathUtils.degToRad(45 * 0.5)) * d;
        const vw = vh * aspect;
        const sc = mesh.userData.baseScale as number;
        mesh.scale.set(vw * sc, vh * sc, 1);
      }
    };

    syncPlaneSizes(width, height);

    const loader = new THREE.TextureLoader();
    const loadedTextures: THREE.Texture[] = [];
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    loader.load(primaryImage, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      loadedTextures.push(tex);
      uniforms.uTexA.value = tex;
      uniforms.uTexAspectA.value.set(tex.image?.width || 16, tex.image?.height || 9);
      uniforms.uHasTexA.value = 1;
    });

    loader.load(secondaryImage, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      loadedTextures.push(tex);
      uniforms.uTexB.value = tex;
      uniforms.uTexAspectB.value.set(tex.image?.width || 16, tex.image?.height || 9);
      uniforms.uHasTexB.value = 1;
    });

    const targetMouse = { x: 0, y: 0 };
    const smoothMouse = { x: 0, y: 0 };
    let smoothProgress = 0;
    let prevProgress = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetMouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouse.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      syncPlaneSizes(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const rawP = Math.max(0, Math.min(1, scrollProgressRef.current));
      smoothProgress = THREE.MathUtils.damp(smoothProgress, rawP, 6.5, dt);
      const velocity = (smoothProgress - prevProgress) / Math.max(0.001, dt);
      prevProgress = smoothProgress;

      smoothMouse.x = THREE.MathUtils.damp(smoothMouse.x, targetMouse.x, 4.5, dt);
      smoothMouse.y = THREE.MathUtils.damp(smoothMouse.y, targetMouse.y, 4.5, dt);

      uniforms.uTime.value = now * 0.001;
      uniforms.uProgress.value = smoothProgress;
      uniforms.uMouse.value.set(smoothMouse.x, smoothMouse.y);
      uniforms.uVelocity.value = THREE.MathUtils.damp(
        uniforms.uVelocity.value,
        velocity,
        8,
        dt
      );

      // Perspective camera dollies smoothly down the architectural corridor
      camera.position.z = 5.0 - smoothProgress * 2.45;
      camera.position.x = smoothMouse.x * 0.24;
      camera.position.y = smoothMouse.y * 0.14;
      const nextFov = 45 + smoothProgress * 9;
      if (Math.abs(camera.fov - nextFov) > 0.04) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(smoothMouse.x * 0.08, smoothMouse.y * 0.04, -1.8);

      // Depth aperture frames travel smoothly past the camera as you advance
      for (let i = 0; i < apertureMeshes.length; i++) {
        const mesh = apertureMeshes[i];
        const baseZ = mesh.userData.baseZ as number;
        mesh.position.z = baseZ + smoothProgress * (1.2 + i * 0.35);
        mesh.position.x = -smoothMouse.x * (0.06 + i * 0.03);
        mesh.position.y = -smoothMouse.y * (0.04 + i * 0.02);
        const fadeOut = 1 - Math.max(0, (mesh.position.z - camera.position.z + 0.9) * 1.1);
        apertureMats[i].uniforms.uOpacity.value = Math.max(
          0,
          apertureSpecs[i].opacity * Math.min(1, fadeOut)
        );
      }

      motes.position.z = smoothProgress * 1.65;
      motes.rotation.z = now * 0.000018;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      backdropGeo.dispose();
      backdropMat.dispose();
      apertureGeo.dispose();
      apertureMats.forEach((m) => m.dispose());
      moteGeo.dispose();
      moteMat.dispose();
      loadedTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [primaryImage, secondaryImage, scrollProgressRef, reducedMotion]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#070709]">
      {/* Immediate photographic backdrop ensures zero blank frames before WebGL textures settle */}
      <img
        src={primaryImage}
        alt="The Nitro Station architectural gaming corridor"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-center opacity-90"
      />
      {!fallbackActive && (
        <div
          ref={mountRef}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        />
      )}
    </div>
  );
};

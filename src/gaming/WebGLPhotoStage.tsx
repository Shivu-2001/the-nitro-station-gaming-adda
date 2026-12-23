import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface SpatialSceneSource {
  id: string;
  image: string;
  accentHex: string;
  /** Transition style into this scene: 0=dolly, 1=portal, 2=widescreen, 3=diagonal-racing, 4=radial-vr */
  transitionStyle: number;
}

export interface SpatialStageState {
  /** Continuous scene position: 0.0 (Hero) -> 1.0 (Portal) -> 2.0 (PS5) -> 3.0 (Racing) -> 4.0 (VR) */
  scenePosition: number;
  /** Scroll velocity impulse [-1..1] for subtle lens breathing */
  velocity: number;
  /** Whether the stage is currently visible behind Acts I–III */
  active: boolean;
}

interface WebGLPhotoStageProps {
  scenes: SpatialSceneSource[];
  stageStateRef: React.MutableRefObject<SpatialStageState>;
  reducedMotion: boolean;
  paused: boolean;
  activeFallbackIndex: number;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uVelocity;
  uniform vec2 uPointer;
  uniform float uDepthOffset;
  uniform float uTransitionStyle;

  varying vec2 vUv;
  varying float vElevation;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Centered coordinates [-0.5 .. 0.5]
    vec2 centered = uv - 0.5;
    float dist = length(centered);

    // Subtle photographic plane curvature driven by scroll velocity & transition mode
    float curve = -dist * dist * (0.28 + abs(uVelocity) * 0.22);

    // Racing mode introduces subtle forward banking shear
    float racingTilt = step(2.5, uTransitionStyle) * step(uTransitionStyle, 3.5);
    pos.z += racingTilt * centered.x * uProgress * 0.24;

    // VR mode introduces subtle spatial radial depth wave
    float vrWave = step(3.5, uTransitionStyle);
    pos.z += vrWave * sin(dist * 7.5 - uTime * 1.1) * 0.045 * (0.35 + uProgress);

    pos.z += curve + uDepthOffset;
    pos.x += uPointer.x * (0.045 + uDepthOffset * 0.08);
    pos.y += uPointer.y * (0.035 + uDepthOffset * 0.06);

    vElevation = pos.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform vec2 uRes;
  uniform vec2 uImgResA;
  uniform vec2 uImgResB;
  uniform float uMix;
  uniform float uTransitionStyle;
  uniform float uZoomA;
  uniform float uZoomB;
  uniform vec2 uPointer;
  uniform float uVelocity;
  uniform float uTime;
  uniform vec3 uAccent;
  uniform float uLightweight;

  varying vec2 vUv;
  varying float vElevation;

  // Aspect-correct cover UV calculation so photography never distorts
  vec2 coverUv(vec2 uv, vec2 screenRes, vec2 imgRes, float zoom, vec2 pan) {
    float screenAspect = screenRes.x / max(screenRes.y, 1.0);
    float imgAspect = imgRes.x / max(imgRes.y, 1.0);
    vec2 scale = vec2(1.0);
    if (screenAspect > imgAspect) {
      scale.y = imgAspect / screenAspect;
    } else {
      scale.x = screenAspect / imgAspect;
    }
    vec2 fitted = (uv - 0.5) * scale / max(zoom, 0.001) + 0.5 + pan;
    return clamp(fitted, vec2(0.002), vec2(0.998));
  }

  // Pseudo-depth displacement derived from image luminance (no external depth map needed)
  vec3 sampleWithParallax(sampler2D tex, vec2 uv, vec2 shift, float chroma) {
    vec4 base = texture2D(tex, uv);
    if (uLightweight > 0.5) {
      return base.rgb;
    }
    float lum = dot(base.rgb, vec3(0.299, 0.587, 0.114));
    vec2 dispUv = clamp(uv + shift * (lum - 0.45), vec2(0.002), vec2(0.998));
    float r = texture2D(tex, clamp(dispUv + vec2(chroma, 0.0), vec2(0.002), vec2(0.998))).r;
    float g = texture2D(tex, dispUv).g;
    float b = texture2D(tex, clamp(dispUv - vec2(chroma, 0.0), vec2(0.002), vec2(0.998))).b;
    return vec3(r, g, b);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    float m = smoothstep(0.0, 1.0, clamp(uMix, 0.0, 1.0));

    // Parallax pan per plane
    vec2 panA = -uPointer * 0.022 + vec2(0.0, -m * 0.015);
    vec2 panB = -uPointer * 0.032 + vec2(0.0, (1.0 - m) * 0.018);

    // Subtle lens distortion at transition peaks
    float peak = sin(m * 3.14159265);
    float chroma = (0.0012 + abs(uVelocity) * 0.0038 + peak * 0.0024) * (1.0 - uLightweight);

    vec2 uvA = coverUv(vUv, uRes, uImgResA, uZoomA, panA);
    vec2 uvB = coverUv(vUv, uRes, uImgResB, uZoomB, panB);

    vec2 depthShift = uPointer * 0.018 + vec2(0.0, uVelocity * 0.01);
    vec3 colA = sampleWithParallax(uTexA, uvA, depthShift, chroma);
    vec3 colB = sampleWithParallax(uTexB, uvB, depthShift * 1.15, chroma);

    // Bespoke transition mask per narrative chapter
    float mask = m;
    float edgeGlow = 0.0;

    if (uTransitionStyle < 1.5) {
      // Portal threshold: luminous doorway expands outward from center-bottom
      float portalDist = length(vec2(centered.x * 1.15, (centered.y + 0.04) * 0.92));
      float threshold = mix(-0.18, 0.98, m);
      mask = smoothstep(threshold + 0.16, threshold - 0.16, portalDist);
      edgeGlow = smoothstep(0.14, 0.0, abs(portalDist - threshold)) * peak;
    } else if (uTransitionStyle < 2.5) {
      // PS5 widescreen depth expand: theatrical vertical cinema shutter reveal
      float band = abs(centered.y) * 1.45 + abs(centered.x) * 0.25;
      float gate = mix(-0.15, 0.92, m);
      mask = smoothstep(gate + 0.18, gate - 0.14, band);
      edgeGlow = smoothstep(0.12, 0.0, abs(band - gate)) * peak * 0.7;
    } else if (uTransitionStyle < 3.5) {
      // Racing simulator: high-speed diagonal aerodynamic slice
      float diag = (vUv.x * 0.82 + (1.0 - vUv.y) * 0.32);
      float sweep = mix(-0.22, 1.32, m);
      mask = smoothstep(sweep + 0.16, sweep - 0.12, diag);
      edgeGlow = smoothstep(0.09, 0.0, abs(diag - sweep)) * peak * 1.1;
    } else {
      // VR Arena: 360-degree spatial radial iris with subtle ripple
      float angle = atan(centered.y, centered.x);
      float ripple = sin(angle * 6.0 + uTime * 0.8) * 0.025 * peak;
      float radial = dist + ripple;
      float iris = mix(-0.15, 0.95, m);
      mask = smoothstep(iris + 0.18, iris - 0.15, radial);
      edgeGlow = smoothstep(0.13, 0.0, abs(radial - iris)) * peak * 0.95;
    }

    vec3 color = mix(colA, colB, clamp(mask, 0.0, 1.0));

    // Subtle architectural accent rim glow right along the transition seam
    color += uAccent * edgeGlow * 0.28;

    // Deep obsidian cinema vignette & readability grade (preserves rich shadow detail)
    float vignette = smoothstep(1.02, 0.28, dist);
    color *= mix(0.42, 0.96, vignette);

    // Subtle bottom & left editorial scrim for crisp WCAG AA contrast under typography
    float bottomScrim = smoothstep(0.0, 0.44, vUv.y);
    float leftScrim = smoothstep(0.0, 0.56, vUv.x);
    color *= mix(0.36, 1.0, bottomScrim);
    color *= mix(0.54, 1.0, leftScrim);

    // Warm cinema shadow lift toward obsidian #070709
    color = max(color, vec3(0.027, 0.027, 0.035));

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const WebGLPhotoStage: React.FC<WebGLPhotoStageProps> = ({
  scenes,
  stageStateRef,
  reducedMotion,
  paused,
  activeFallbackIndex,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const shouldUseStaticFallback = reducedMotion || webglFailed;

  useEffect(() => {
    if (shouldUseStaticFallback || !containerRef.current || scenes.length === 0) {
      return;
    }

    const container = containerRef.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
        depth: true,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererName);
    } catch {
      isSoftwareGl = false;
    }

    const isMobile = window.innerWidth < 768;
    const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.5 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070709');

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(container.clientHeight || window.innerHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 0, 2.35);

    // Load all 5 photographic textures cleanly
    const loader = new THREE.TextureLoader();
    const textures: THREE.Texture[] = [];
    const imgSizes: THREE.Vector2[] = scenes.map(() => new THREE.Vector2(16, 9));

    scenes.forEach((sc, idx) => {
      const tex = loader.load(sc.image, (loaded) => {
        const img = loaded.image as HTMLImageElement | undefined;
        if (img && img.width && img.height) {
          imgSizes[idx].set(img.width, img.height);
        }
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.push(tex);
    });

    const accentColors = scenes.map((s) => new THREE.Color(s.accentHex));

    // Calculate plane dimensions to fill the perspective frustum with margin for parallax
    const getFrustumPlaneSize = () => {
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const height = 2 * Math.tan(vFov / 2) * camera.position.z * 1.18;
      const width = height * camera.aspect;
      return { width, height };
    };

    const initialSize = getFrustumPlaneSize();
    const geometry = new THREE.PlaneGeometry(initialSize.width, initialSize.height, isSoftwareGl ? 16 : 32, isSoftwareGl ? 16 : 32);

    const uniforms = {
      uTexA: { value: textures[0] },
      uTexB: { value: textures[Math.min(1, textures.length - 1)] },
      uRes: { value: new THREE.Vector2(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight) },
      uImgResA: { value: imgSizes[0].clone() },
      uImgResB: { value: imgSizes[Math.min(1, imgSizes.length - 1)].clone() },
      uMix: { value: 0 },
      uTransitionStyle: { value: 1 },
      uZoomA: { value: 1.04 },
      uZoomB: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uVelocity: { value: 0 },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uDepthOffset: { value: 0 },
      uAccent: { value: new THREE.Color('#F5C518') },
      uLightweight: { value: isSoftwareGl || isMobile ? 1.0 : 0.0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
    });

    const photoPlane = new THREE.Mesh(geometry, material);
    scene.add(photoPlane);

    // Secondary subtle foreground depth rim plane (adds genuine perspective parallax in Z-space)
    const rimGeometry = new THREE.PlaneGeometry(initialSize.width * 1.06, initialSize.height * 1.06, 1, 1);
    const rimMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uAccent: { value: new THREE.Color('#F5C518') },
        uIntensity: { value: 0.14 },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        uniform vec3 uAccent;
        uniform float uIntensity;
        uniform vec2 uPointer;
        varying vec2 vUv;
        void main() {
          vec2 center = vec2(0.5 + uPointer.x * 0.12, 0.45 + uPointer.y * 0.08);
          float d = length(vUv - center);
          float halo = smoothstep(0.75, 0.12, d) * uIntensity;
          float edge = smoothstep(0.32, 0.85, length(vUv - 0.5)) * 0.05;
          gl_FragColor = vec4(uAccent, (halo + edge) * 0.55);
        }
      `,
    });
    const rimPlane = new THREE.Mesh(rimGeometry, rimMaterial);
    rimPlane.position.z = 0.42;
    scene.add(rimPlane);

    // Damped pointer tracking (no allocations inside animation loop)
    const targetPointer = new THREE.Vector2(0, 0);
    const currentPointer = new THREE.Vector2(0, 0);
    const blendedAccent = new THREE.Color('#F5C518');

    const handlePointerMove = (e: PointerEvent) => {
      if (isMobile) return;
      targetPointer.set(
        (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1,
        -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1)
      );
    };

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(container.clientHeight || window.innerHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      uniforms.uRes.value.set(w, h);

      const nextSize = getFrustumPlaneSize();
      const sx = nextSize.width / initialSize.width;
      const sy = nextSize.height / initialSize.height;
      photoPlane.scale.set(sx, sy, 1);
      rimPlane.scale.set(sx, sy, 1);
    };

    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize);
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    let rafId = 0;
    let lastRenderTime = 0;
    const minFrameMs = isSoftwareGl ? 33 : 0; // Safe 30fps cap on software WebGL
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      rafId = window.requestAnimationFrame(renderFrame);

      const state = stageStateRef.current;
      if (paused || contextLost || !state.active) {
        return;
      }

      if (minFrameMs > 0 && now - lastRenderTime < minFrameMs) {
        return;
      }
      lastRenderTime = now;

      const elapsed = (now - startTime) * 0.001;
      currentPointer.lerp(targetPointer, 0.06);

      const maxIdx = Math.max(scenes.length - 1, 0);
      const clampedPos = THREE.MathUtils.clamp(state.scenePosition, 0, maxIdx);
      const idxA = Math.min(Math.floor(clampedPos), maxIdx);
      const idxB = Math.min(idxA + 1, maxIdx);
      const localMix = clampedPos - idxA;

      uniforms.uTexA.value = textures[idxA];
      uniforms.uTexB.value = textures[idxB];
      uniforms.uImgResA.value.copy(imgSizes[idxA]);
      uniforms.uImgResB.value.copy(imgSizes[idxB]);
      uniforms.uMix.value = localMix;
      uniforms.uTransitionStyle.value = scenes[idxB]?.transitionStyle ?? 1;

      // Forward scroll camera push-in per chapter
      uniforms.uZoomA.value = 1.03 + localMix * 0.14;
      uniforms.uZoomB.value = 1.12 - localMix * 0.08;
      uniforms.uPointer.value.copy(currentPointer);
      uniforms.uVelocity.value = THREE.MathUtils.lerp(uniforms.uVelocity.value, state.velocity, 0.12);
      uniforms.uTime.value = elapsed;
      uniforms.uProgress.value = localMix;

      blendedAccent.copy(accentColors[idxA]).lerp(accentColors[idxB], localMix);
      uniforms.uAccent.value.copy(blendedAccent);
      rimMaterial.uniforms.uAccent.value.copy(blendedAccent);
      rimMaterial.uniforms.uPointer.value.copy(currentPointer);
      rimMaterial.uniforms.uIntensity.value = 0.08 + Math.sin(localMix * Math.PI) * 0.12;

      // Subtle perspective camera dolly & spatial bank
      const breath = Math.sin(elapsed * 0.45) * 0.015;
      camera.position.z = 2.35 - localMix * 0.16 + breath;
      camera.position.x = currentPointer.x * 0.055;
      camera.position.y = currentPointer.y * 0.035;
      camera.rotation.y = -currentPointer.x * 0.025;
      camera.rotation.x = currentPointer.y * 0.018;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      geometry.dispose();
      material.dispose();
      rimGeometry.dispose();
      rimMaterial.dispose();
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [scenes, shouldUseStaticFallback, paused, stageStateRef]);

  if (shouldUseStaticFallback) {
    const safeIdx = Math.max(0, Math.min(activeFallbackIndex, scenes.length - 1));
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070709]" aria-hidden="true">
        {scenes.map((scene, idx) => (
          <img
            key={scene.id}
            src={scene.image}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
            style={{ opacity: idx === safeIdx ? 0.68 : 0 }}
          />
        ))}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,7,9,0.88) 0%, rgba(7,7,9,0.45) 55%, rgba(7,7,9,0.68) 100%), linear-gradient(180deg, rgba(7,7,9,0.55) 0%, rgba(7,7,9,0.18) 45%, rgba(7,7,9,0.92) 100%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070709]"
      aria-hidden="true"
    />
  );
};

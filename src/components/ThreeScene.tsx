import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';

interface ThreeSceneProps {
  isModalOpen?: boolean;
  activeView?: string;
}

const LAYERS = {
  NONE: 0,
  TORUS_SCENE: 1,
  BLOOM_SCENE: 2,
  ENTIRE_SCENE: 3
} as const;

const CONFIG = {
  bgColor: '#0a0a24',      // dark complementary background tint
  flameColor: '#aee9ff',   // corner-flame color A
  flameColor2: '#c79bff',  // corner-flame color B
  flameAmt: 0.2,           // corner-flame intensity
  colorA: '#aef6cf',       // star tint A (mint)
  colorB: '#5fe6a0',       // star tint B (jade)
  colorC: '#eafff2',       // star tint C (bone)
  opacity: 2,
  pointSize: 50,
  brightness: 1.85,
  drift: 2.35,             // steady tunnel speed
  twinkle: 1,
  spin: 0.03,              // barrel rotation rate
  repelRadius: 5,
  repelStrength: 0.35,
  scrollPush: 8,           // forward camera dive on scroll
  scrollDrift: 6,          // extra drift surge on scroll
  scrollSpin: 0.1,         // extra spin on scroll
  parallax: 0.6            // cursor camera offset
} as const;

const STAR_VERTEX_SHADER = `
uniform float uTime; uniform float uSize; uniform float uDrift; uniform float uDepth; uniform float uTwinkle;
uniform vec3 uCursor; uniform float uRepelRadius; uniform float uRepelStrength; uniform float uActivity;
uniform vec3 uColorA; uniform vec3 uColorB; uniform vec3 uColorC;
attribute float aScale; attribute float aPhase; attribute float aPalette; attribute float aBright;
varying vec3 vColor; varying float vTwinkle;
void main() {
  vec3 pos = position;
  // Endless drift toward +Z with mod-wrap.
  pos.z = mod(pos.z + uDrift + (uDepth * 0.5), uDepth) - (uDepth * 0.5);

  float tw = sin(uTime * 1.6 + aPhase * 6.2831);
  vTwinkle = (1.0 - uTwinkle) + uTwinkle * (0.55 + 0.45 * tw);

  vec4 modelPosition = modelMatrix * vec4(pos, 1.0);

  vec3 toParticle = modelPosition.xyz - uCursor;
  float dist = length(toParticle);
  float falloff = smoothstep(uRepelRadius, 0.0, dist);
  modelPosition.xyz += normalize(toParticle + vec3(0.0001)) * falloff * uRepelStrength * uActivity;

  vec4 viewPosition = viewMatrix * modelPosition;
  gl_Position = projectionMatrix * viewPosition;
  gl_PointSize = uSize * aScale;
  gl_PointSize *= (1.0 / -viewPosition.z);

  vec3 base = aPalette < 0.5 ? uColorA : (aPalette < 1.5 ? uColorB : uColorC);
  vColor = base * aBright;
}
`;

const STAR_FRAGMENT_SHADER = `
uniform float uOpacity; uniform float uBrightness;
varying vec3 vColor; varying float vTwinkle;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float strength = pow(1.0 - d * 2.0, 4.0);
  vec3 color = mix(vec3(0.0), vColor, strength);
  gl_FragColor = vec4(color * uBrightness, strength * uOpacity * vTwinkle);
}
`;

const FINAL_VERTEX_SHADER = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position, 1.0); }
`;

const FINAL_FRAGMENT_SHADER = `
uniform float iTime; uniform sampler2D tDiffuse; uniform sampler2D bloomTexture; uniform sampler2D torusTexture; uniform sampler2D haloTexture;
uniform vec3 uBg; uniform vec3 uFlameA; uniform vec3 uFlameB; uniform float uFlameAmt;
varying vec2 vUv;
vec3 warp3d(vec3 pos, float t){ float curv=.8,a=1.9,b=0.7; pos*=2.;
  pos.x+=curv*sin(t+a*pos.y)+t*b; pos.y+=curv*cos(t+a*pos.x);
  pos.y+=curv*sin(t+a*pos.z)+t*b; pos.z+=curv*cos(t+a*pos.y);
  pos.z+=curv*sin(t+a*pos.x)+t*b; pos.x+=curv*cos(t+a*pos.z);
  return 0.5+0.5*cos(pos.xyz+vec3(1,2,4)); }
void main(){
  vec2 uv = 2.*vUv - 1.;
  vec3 w = pow(warp3d(vec3(uv.x, sin(uv.y), uv.y), iTime*1.5), vec3(1.5));
  vec3 flame = 1.5*uFlameA*w.x; flame*=w.y; flame += uFlameB*w.z;
  flame *= smoothstep(0.25, 1., abs(uv.y));
  float md = smoothstep(-0.7, 1., -uv.y*uv.x); flame *= md*md;
  vec3 bg = uBg * (1.0 - 0.4 * length(uv));
  vec3 halo = texture2D(haloTexture, vUv).xyz;
  gl_FragColor = vec4(bg + flame*uFlameAmt + texture2D(bloomTexture, vUv).xyz + texture2D(torusTexture, vUv).xyz + texture2D(tDiffuse, vUv).xyz + halo, 1.);
}
`;

function hexToVec3(hex: string): THREE.Vector3 {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(
    ((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255,
    (n & 255) / 255
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererInfo = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererInfo);
  } catch {
    return false;
  }
}

/**
 * Starfield Close — Full-Viewport Background Three.js Scene
 * Renders the endless mint/jade/bone starlight tunnel with scroll dive,
 * cursor steering/repulsion, and multi-pass bloom/corner-flame postprocessing.
 */
export const ThreeScene: React.FC<ThreeSceneProps> = ({ isModalOpen = false, activeView }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recomputeScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    recomputeScrollRef.current?.();
  }, [activeView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const getPixelRatio = () =>
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance'
      });
    } catch {
      return;
    }

    const initWidth = window.innerWidth;
    const initHeight = window.innerHeight;
    const initPixelRatio = getPixelRatio();

    renderer.setPixelRatio(initPixelRatio);
    renderer.setSize(initWidth, initHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;

    // Scene & Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.Fog(0x000000, 0, 15);

    // Camera & Layers
    const camera = new THREE.PerspectiveCamera(45, initWidth / initHeight, 0.1, 80);
    camera.position.set(0, 0, 5);
    camera.layers.enable(LAYERS.TORUS_SCENE);
    camera.layers.enable(LAYERS.BLOOM_SCENE);
    camera.layers.enable(LAYERS.ENTIRE_SCENE);
    scene.add(camera);

    // Geometry: 4200-star volume (24 x 16 x 30)
    const count = 4200;
    const depth = 30;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const palette = new Float32Array(count);
    const bright = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 24;
      positions[i3 + 1] = (Math.random() - 0.5) * 16;
      positions[i3 + 2] = (Math.random() - 0.5) * 30;
      palette[i] = Math.floor(Math.random() * 3);
      bright[i] = 0.7 + Math.random() * 0.6;
      scales[i] = 0.5 + Math.pow(Math.random(), 1.4) * 2.5;
      phases[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aScale', new THREE.Float32BufferAttribute(scales, 1));
    geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    geometry.setAttribute('aPalette', new THREE.Float32BufferAttribute(palette, 1));
    geometry.setAttribute('aBright', new THREE.Float32BufferAttribute(bright, 1));

    // Starfield ShaderMaterial
    const starUniforms = {
      uTime: { value: 0 },
      uSize: { value: CONFIG.pointSize },
      uOpacity: { value: 0 },
      uDrift: { value: 0 },
      uDepth: { value: depth },
      uTwinkle: { value: CONFIG.twinkle },
      uCursor: { value: new THREE.Vector3() },
      uRepelRadius: { value: CONFIG.repelRadius },
      uRepelStrength: { value: CONFIG.repelStrength },
      uActivity: { value: 0 },
      uColorA: { value: hexToVec3(CONFIG.colorA) },
      uColorB: { value: hexToVec3(CONFIG.colorB) },
      uColorC: { value: hexToVec3(CONFIG.colorC) },
      uBrightness: { value: CONFIG.brightness }
    };

    const material = new THREE.ShaderMaterial({
      uniforms: starUniforms,
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const points = new THREE.Points(geometry, material);
    points.layers.enable(LAYERS.ENTIRE_SCENE);

    const group = new THREE.Group();
    group.add(points);
    scene.add(group);

    // Postprocessing — Three Composers sharing one RenderPass
    const renderScene = new RenderPass(scene, camera);

    const torusComposer = new EffectComposer(renderer);
    torusComposer.renderToScreen = false;
    torusComposer.setPixelRatio(initPixelRatio);
    torusComposer.setSize(initWidth, initHeight);
    const torusGammaPass = new ShaderPass(GammaCorrectionShader);
    const torusBloomPass = new UnrealBloomPass(
      new THREE.Vector2(initWidth, initHeight),
      0.22,
      0.2,
      0
    );
    const torusCopyPass = new ShaderPass(CopyShader);
    torusComposer.addPass(renderScene);
    torusComposer.addPass(torusGammaPass);
    torusComposer.addPass(torusBloomPass);
    torusComposer.addPass(torusCopyPass);

    const bloomComposer = new EffectComposer(renderer);
    bloomComposer.renderToScreen = false;
    bloomComposer.setPixelRatio(initPixelRatio);
    bloomComposer.setSize(initWidth, initHeight);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initWidth, initHeight),
      0.4,
      0.55,
      0
    );
    const bloomGammaPass = new ShaderPass(GammaCorrectionShader);
    bloomComposer.addPass(renderScene);
    bloomComposer.addPass(bloomPass);
    bloomComposer.addPass(bloomGammaPass);

    const haloFallbackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    haloFallbackTex.needsUpdate = true;

    const finalMaterial = new THREE.ShaderMaterial({
      uniforms: {
        iTime: { value: 0 },
        tDiffuse: { value: null },
        torusTexture: { value: torusComposer.renderTarget1.texture },
        bloomTexture: { value: bloomComposer.renderTarget1.texture },
        haloTexture: { value: haloFallbackTex },
        uBg: { value: hexToVec3(CONFIG.bgColor) },
        uFlameA: { value: hexToVec3(CONFIG.flameColor) },
        uFlameB: { value: hexToVec3(CONFIG.flameColor2) },
        uFlameAmt: { value: CONFIG.flameAmt }
      },
      vertexShader: FINAL_VERTEX_SHADER,
      fragmentShader: FINAL_FRAGMENT_SHADER
    });

    const finalPass = new ShaderPass(finalMaterial, 'tDiffuse');
    finalPass.uniforms.bloomTexture.value = bloomComposer.renderTarget1.texture;
    finalPass.uniforms.torusTexture.value = torusComposer.renderTarget1.texture;

    const finalComposer = new EffectComposer(renderer);
    finalComposer.setPixelRatio(initPixelRatio);
    finalComposer.setSize(initWidth, initHeight);
    finalComposer.addPass(renderScene);
    finalComposer.addPass(finalPass);

    // Interaction State (pre-allocated helpers, zero per-frame allocations)
    const POINTER = {
      ndc: new THREE.Vector2(0, 0),
      world: new THREE.Vector3(0, 0, 0),
      active: false,
      lastMove: 0,
      activity: 0
    };
    const mouseSmooth = { x: 0, y: 0 };
    const _ndcVec = new THREE.Vector3();
    const _rayDir = new THREE.Vector3();
    const _targetWorld = new THREE.Vector3();

    let scrollTarget = 0;
    let scrollSmooth = 0;
    let scrollCurrent = 0;

    const updateScrollTarget = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      scrollTarget = clamp(window.scrollY / maxScroll, 0, 1);
    };
    recomputeScrollRef.current = updateScrollTarget;
    updateScrollTarget();

    const handleMouseMove = (e: MouseEvent) => {
      POINTER.ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      POINTER.ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      POINTER.active = true;
      POINTER.lastMove = performance.now();
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        POINTER.active = false;
      }
    };

    const handleScroll = () => {
      updateScrollTarget();
    };

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const pr = getPixelRatio();

      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);

      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      torusComposer.setPixelRatio(pr);
      torusComposer.setSize(w, h);
      bloomComposer.setPixelRatio(pr);
      bloomComposer.setSize(w, h);
      finalComposer.setPixelRatio(pr);
      finalComposer.setSize(w, h);

      updateScrollTarget();
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseout', handleMouseOut, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    // Animation loop (with software WebGL fence pacing)
    let disposed = false;
    let rafId = 0;
    let timerId: number | null = null;
    const startMs = performance.now();
    let prevTimeSec = startMs / 1000;

    const glCtx = renderer.getContext();
    const scheduleNextFrame = (cb: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }

      if (typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext) {
        const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        glCtx.flush();
        const poll = () => {
          if (disposed) {
            if (sync) glCtx.deleteSync(sync);
            return;
          }
          if (!sync || glCtx.clientWaitSync(sync, 0, 0) !== glCtx.TIMEOUT_EXPIRED) {
            if (sync) glCtx.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!disposed) rafId = requestAnimationFrame(cb);
            }, 80);
          } else {
            timerId = window.setTimeout(poll, 16);
          }
        };
        timerId = window.setTimeout(poll, 16);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(cb);
        }, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const nowMs = performance.now();
      const t = nowMs / 1000;
      const dt = Math.min(0.05, Math.max(0, t - prevTimeSec));
      prevTimeSec = t;

      // Double-damped scroll
      scrollSmooth = lerp(scrollSmooth, scrollTarget, 0.1);
      scrollCurrent = lerp(scrollCurrent, scrollSmooth, 0.06);

      // Smooth pointer NDC
      mouseSmooth.x = lerp(mouseSmooth.x, POINTER.active ? POINTER.ndc.x : 0, 0.06);
      mouseSmooth.y = lerp(mouseSmooth.y, POINTER.active ? POINTER.ndc.y : 0, 0.06);

      // Camera dive & cursor steering
      const camX = mouseSmooth.x * CONFIG.parallax;
      const camY = mouseSmooth.y * CONFIG.parallax;
      const camZ = 5 - scrollCurrent * CONFIG.scrollPush;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(camX, camY, -10);
      camera.updateMatrixWorld();

      // Pointer world-space raycast onto z = 0 plane
      const isRecentlyActive = POINTER.active && nowMs - POINTER.lastMove < 3000;
      POINTER.activity = lerp(POINTER.activity, isRecentlyActive ? 1 : 0, 0.06);

      if (POINTER.active) {
        _ndcVec.set(POINTER.ndc.x, POINTER.ndc.y, 0.5).unproject(camera);
        _rayDir.copy(_ndcVec).sub(camera.position).normalize();
        if (Math.abs(_rayDir.z) > 1e-4) {
          const hitT = -camera.position.z / _rayDir.z;
          if (hitT > 0 && Number.isFinite(hitT)) {
            _targetWorld.copy(camera.position).addScaledVector(_rayDir, hitT);
            POINTER.world.lerp(_targetWorld, 0.12);
          }
        }
      }

      // Update uniforms & motion
      starUniforms.uTime.value = t;
      starUniforms.uDrift.value += dt * (CONFIG.drift + scrollCurrent * CONFIG.scrollDrift);
      starUniforms.uCursor.value.copy(POINTER.world);
      starUniforms.uActivity.value = POINTER.activity;

      const appearProgress = clamp((nowMs - startMs - 300) / 1400, 0, 1);
      starUniforms.uOpacity.value = appearProgress * CONFIG.opacity;

      group.rotation.z += dt * (CONFIG.spin + scrollCurrent * CONFIG.scrollSpin);
      finalPass.uniforms.iTime.value = t;

      // Three-composer layered render
      camera.layers.set(LAYERS.TORUS_SCENE);
      torusComposer.render();
      camera.layers.set(LAYERS.BLOOM_SCENE);
      bloomComposer.render();
      camera.layers.set(LAYERS.ENTIRE_SCENE);
      finalComposer.render();

      scheduleNextFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      recomputeScrollRef.current = null;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);

      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseout', handleMouseOut);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);

      geometry.dispose();
      material.dispose();
      haloFallbackTex.dispose();
      finalMaterial.dispose();

      torusGammaPass.dispose();
      torusBloomPass.dispose();
      torusCopyPass.dispose();
      bloomPass.dispose();
      bloomGammaPass.dispose();
      finalPass.dispose();

      torusComposer.dispose();
      bloomComposer.dispose();
      finalComposer.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none overflow-hidden transition-opacity duration-500 ${
        isModalOpen ? 'opacity-30' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} id="scene" className="w-full h-full block" />
    </div>
  );
};

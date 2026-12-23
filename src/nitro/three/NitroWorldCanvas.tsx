import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FUEL_PRODUCTS,
  FuelProductId,
  NITRO_IMAGES,
  STATION_HOTSPOTS,
  StationLightingMode,
} from '../types';
import { createNitroTextures } from './textures';
import {
  createFuelingRig,
  createHighwayEnvironment,
  createHypercarModel,
  createNitroStationModel,
} from './models';
import { createSampledChoreography, sampleChoreography } from './choreography';

export interface NitroSceneBridge {
  scrollProgress: number;
  selectedFuelId: FuelProductId;
  lightingMode: StationLightingMode;
  fuelingProgress: number; // 0 = docked, 0..1 = nozzle connecting & pumping
  isFuelingActive: boolean;
  hoveredHotspotId: string | null;
  reducedMotion: boolean;
}

export interface ProjectedHotspot {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

interface NitroWorldCanvasProps {
  bridgeRef: React.MutableRefObject<NitroSceneBridge>;
  onHoveredDispenserChange?: (dispenserId: string | null) => void;
  onHotspotsProjected?: (spots: ProjectedHotspot[]) => void;
}

// Reusable module-scope math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _colorNightFog = new THREE.Color(0x05070c);
const _colorDawnFog = new THREE.Color(0x28161a);
const _colorBlue = new THREE.Color(0x00a8ff);
const _colorOrange = new THREE.Color(0xff5a1f);
const _colorStealth = new THREE.Color(0x7c8ca3);
const _colorKeyNight = new THREE.Color(0xa6dcff);
const _colorKeyDawn = new THREE.Color(0xff9c52);
const _pointerNdc = new THREE.Vector2(0, 0);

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

export const NitroWorldCanvas: React.FC<NitroWorldCanvasProps> = ({
  bridgeRef,
  onHoveredDispenserChange,
  onHotspotsProjected,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const hoverCbRef = useRef(onHoveredDispenserChange);
  const hotspotCbRef = useRef(onHotspotsProjected);
  hoverCbRef.current = onHoveredDispenserChange;
  hotspotCbRef.current = onHotspotsProjected;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    // Handle WebGL context loss gracefully
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene & Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);
    scene.fog = new THREE.FogExp2(0x05070c, 0.017);

    // Studio IBL Reflections (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.15,
      360
    );
    camera.position.set(4.3, 1.48, -6.1);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createNitroTextures(maxAniso);

    // Build Unified 3D World
    const highway = createHighwayEnvironment(textures);
    scene.add(highway.group);

    const station = createNitroStationModel(textures);
    scene.add(station.group);

    const car = createHypercarModel(textures, {
      bodyColor: 0x0e1118,
      accentHex: 0x00a8ff,
      includeSpotlights: true,
    });
    scene.add(car.group);

    const fueling = createFuelingRig(textures);
    station.group.add(fueling.group);

    // Balanced 3-Point + Pointer Rim Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x4f90cc, 0x090b10, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xa6dcff, 1.8);
    keyLight.position.set(12, 16, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 48;
      const d = 16;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff5a1f, 1.35);
    rimLight.position.set(-14, 7, -14);
    scene.add(rimLight);

    // Mouse-following interactive spotlight/point light
    const pointerLight = new THREE.PointLight(0x00a8ff, 9, 18, 1.6);
    pointerLight.position.set(2.5, 2.2, 2.5);
    scene.add(pointerLight);

    // Pre-warm shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for interactive fuel dispensers on Layer 1
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const hitTargets = station.dispensers.map((d) => d.hitProxy);
    let lastHoveredDispenser: string | null = null;
    let pointerX = 0;
    let pointerY = 0;
    let lastRaycastTs = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerX = nx;
      pointerY = ny;
      _pointerNdc.set(nx, ny);

      // Throttle raycasting to ~18Hz during Station Reveal & Fuel Showcase
      const now = performance.now();
      const prog = bridgeRef.current.scrollProgress;
      if (now - lastRaycastTs > 55 && prog >= 0.25 && prog <= 0.68) {
        lastRaycastTs = now;
        raycaster.setFromCamera(_pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        const nextId = hits.length > 0 ? String(hits[0].object.userData.dispenserId) : null;
        if (nextId !== lastHoveredDispenser) {
          lastHoveredDispenser = nextId;
          hoverCbRef.current?.(nextId);
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation state (smooth damped values)
    const sampled = createSampledChoreography();
    const currentCamPos = new THREE.Vector3(4.3, 1.48, -6.1);
    const currentCamLook = new THREE.Vector3(-0.35, 0.78, 0.0);
    let currentFov = 40;
    let roadOffset = 0;
    let introTimer = 0;
    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let hotspotFrameCounter = 0;

    const projectedList: ProjectedHotspot[] = STATION_HOTSPOTS.map((h) => ({
      id: h.id,
      x: 0,
      y: 0,
      visible: false,
    }));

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
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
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
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      introTimer += dt;

      const state = bridgeRef.current;
      const reduced = state.reducedMotion;
      const progress = state.scrollProgress;

      // Sample continuous scroll-driven choreography
      sampleChoreography(progress, sampled);

      // Hero cinematic entrance (car glides smoothly forward during first 1.8s at top of page)
      const introEase = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, introTimer / 1.8), 3);
      const heroEntryOffset = progress < 0.08 ? (1 - introEase) * 3.4 : 0;

      // Subtle pointer parallax offset for camera & interactive rim light
      const pxOffset = reduced ? 0 : pointerX * 0.42;
      const pyOffset = reduced ? 0 : pointerY * 0.22;

      const dampLambda = reduced ? 24 : 6.2;
      _vec3A.set(
        sampled.camPos.x + pxOffset,
        sampled.camPos.y + pyOffset,
        sampled.camPos.z
      );
      currentCamPos.x = THREE.MathUtils.damp(currentCamPos.x, _vec3A.x, dampLambda, dt);
      currentCamPos.y = THREE.MathUtils.damp(currentCamPos.y, _vec3A.y, dampLambda, dt);
      currentCamPos.z = THREE.MathUtils.damp(currentCamPos.z, _vec3A.z, dampLambda, dt);

      currentCamLook.x = THREE.MathUtils.damp(currentCamLook.x, sampled.camLook.x, dampLambda, dt);
      currentCamLook.y = THREE.MathUtils.damp(currentCamLook.y, sampled.camLook.y, dampLambda, dt);
      currentCamLook.z = THREE.MathUtils.damp(currentCamLook.z, sampled.camLook.z, dampLambda, dt);

      currentFov = THREE.MathUtils.damp(currentFov, sampled.fov, dampLambda, dt);
      if (Math.abs(camera.fov - currentFov) > 0.02) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      camera.position.copy(currentCamPos);
      camera.lookAt(currentCamLook);

      // Position Hypercar & Station consistently
      car.group.position.set(
        sampled.carPos.x,
        sampled.carPos.y,
        sampled.carPos.z + heroEntryOffset
      );
      car.group.rotation.y = THREE.MathUtils.damp(car.group.rotation.y, sampled.carRotY, 6, dt);

      station.group.position.z = THREE.MathUtils.damp(station.group.position.z, sampled.stationZ, 6, dt);

      // Wheel rotation synchronized to highway speed + intro glide
      const wheelAngularSpeed =
        sampled.highwaySpeed * 12.5 + (heroEntryOffset > 0.02 ? 3.5 : 0);
      if (!reduced && wheelAngularSpeed > 0.01) {
        for (let w = 0; w < car.wheels.length; w++) {
          car.wheels[w].rotation.x -= dt * wheelAngularSpeed;
        }
      }

      // Highway & Parallax motion
      roadOffset += dt * (sampled.highwaySpeed * 9.5);
      highway.updateMotion(roadOffset, sampled.highwaySpeed, dt, introTimer);

      // Sunrise / Night sky & key lighting transition
      highway.skyUniforms.uSunrise.value = THREE.MathUtils.damp(
        highway.skyUniforms.uSunrise.value,
        sampled.sunrise,
        4.5,
        dt
      );
      const sunVal = highway.skyUniforms.uSunrise.value;
      _colorA.copy(_colorNightFog).lerp(_colorDawnFog, sunVal);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_colorA);
        scene.fog.density = THREE.MathUtils.lerp(0.017, 0.0085, sunVal);
      }
      keyLight.color.copy(_colorKeyNight).lerp(_colorKeyDawn, sunVal);
      keyLight.intensity = THREE.MathUtils.lerp(1.75, 2.55, sunVal);
      keyLight.position.set(
        THREE.MathUtils.lerp(12, 8, sunVal),
        THREE.MathUtils.lerp(16, 7.5, sunVal),
        THREE.MathUtils.lerp(10, -28, sunVal)
      );

      // Active Fuel Product Accent Color
      const activeFuel =
        FUEL_PRODUCTS.find((f) => f.id === state.selectedFuelId) || FUEL_PRODUCTS[0];
      _colorA.set(activeFuel.accentHex);

      // Station Lighting Mode Color Adaptation
      if (state.lightingMode === 'nitro-amber') {
        _colorB.copy(_colorOrange);
      } else if (state.lightingMode === 'stealth-carbon') {
        _colorB.copy(_colorStealth);
      } else {
        _colorB.copy(_colorBlue);
      }

      // Blend Station Canopy Accents with Fuel Product color when in Fuel/Fueling chapters
      const inFuelChapters = progress >= 0.41 && progress <= 0.72;
      const stationTargetColor = inFuelChapters ? _colorA : _colorB;
      station.canopyAccentMats[0].color.lerp(stationTargetColor, dt * 5);
      station.canopyAccentMats[0].emissive.lerp(stationTargetColor, dt * 5);
      station.stationLights[0].color.lerp(stationTargetColor, dt * 5);

      // Update Mouse-Following Interactive Light near car/station focal point
      pointerLight.position.set(
        currentCamLook.x + pointerX * 5.2,
        2.1 + pointerY * 1.4,
        currentCamLook.z + 3.2
      );
      pointerLight.color.lerp(inFuelChapters ? _colorA : _colorBlue, dt * 6);

      // Hero Headlight Ignition + Fueling Power Surge + Afterburner Exhaust
      const fuelChargeBoost = state.fuelingProgress * 1.85;
      const headlightPower = (0.45 + introEase * 0.55) * (1.0 + fuelChargeBoost * 0.45);
      car.headlightMat.emissiveIntensity = 3.2 * headlightPower;
      car.headlightLeft.intensity = 12 * headlightPower;
      car.headlightRight.intensity = 12 * headlightPower;
      car.headlightCones.forEach((cone) => {
        (cone.material as THREE.MeshBasicMaterial).opacity = 0.065 * headlightPower;
      });

      // Underglow & Fuel Port Ring respond smoothly to Fuel Selection & Fueling State
      car.underglowMat.color.lerp(_colorA, dt * 6);
      car.underglowMat.emissive.lerp(_colorA, dt * 6);
      car.underglowMat.emissiveIntensity = 1.6 + fuelChargeBoost * 1.6;
      car.fuelPortRingMat.color.lerp(_colorA, dt * 6);
      car.fuelPortRingMat.emissive.lerp(_colorA, dt * 6);
      car.fuelPortRingMat.emissiveIntensity =
        state.fuelingProgress > 0.05 ? 3.8 : 1.1 + Math.sin(introTimer * 2.5) * 0.35;

      // Afterburner exhaust glow during Chapter 7 highway launch
      const abPower = sampled.afterburner;
      car.afterburnerMat.opacity = abPower * (0.72 + Math.sin(introTimer * 35) * 0.18);
      car.afterburnerCones.forEach((cone) => {
        cone.scale.set(1, 1, 0.7 + abPower * (0.9 + Math.sin(introTimer * 28) * 0.25));
      });

      // Animate Fuel Dispensers: 3D rotation in Chapter 4 + conduit particle stream + hover highlight
      for (let d = 0; d < station.dispensers.length; d++) {
        const disp = station.dispensers[d];
        const isHeroBay = d === 0;
        const isHovered = disp.id === lastHoveredDispenser;

        // Rotate Bay 01 monolith smoothly in Chapter 4 showcase
        if (isHeroBay && sampled.dispenserSpin > 0.15 && !reduced) {
          disp.rotatableCore.rotation.y += dt * 0.55 * sampled.dispenserSpin;
        } else {
          disp.rotatableCore.rotation.y = THREE.MathUtils.damp(
            disp.rotatableCore.rotation.y,
            0,
            4.5,
            dt
          );
        }

        // Sync Bay 01 accent with active selected fuel tier
        if (isHeroBay) {
          disp.accentMat.color.lerp(_colorA, dt * 7);
          disp.accentMat.emissive.lerp(_colorA, dt * 7);
          disp.screenMat.emissive.lerp(_colorA, dt * 7);
          (disp.conduitParticles.material as THREE.PointsMaterial).color.lerp(_colorA, dt * 7);
        }

        // Highlight dispenser on hover
        const targetGlow = isHovered ? 4.4 : isHeroBay && inFuelChapters ? 3.2 : 2.1;
        disp.accentMat.emissiveIntensity = THREE.MathUtils.damp(
          disp.accentMat.emissiveIntensity,
          targetGlow,
          8,
          dt
        );

        // Animate fuel energy particles ascending through glass conduit
        const posAttr = disp.conduitParticles.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const pSpeed = (isHeroBay ? activeFuel.particleSpeed : 0.9) * (isHovered ? 1.8 : 1.0);
        for (let i = 0; i < disp.conduitPositions.length / 3; i++) {
          let py = disp.conduitPositions[i * 3 + 1] + dt * 0.65 * pSpeed;
          if (py > 1.35) py = 0.28;
          disp.conduitPositions[i * 3 + 1] = py;
          posAttr.setY(i, py);
        }
        posAttr.needsUpdate = true;
      }

      // Interactive Fueling Rig (Bay 01 nozzle + transparent curved hose + particles)
      // Combine explicit user fuelingProgress with scroll-linked preview in Chapter 5
      const nozzleConnectT = Math.min(1, state.fuelingProgress * 2.4);
      fueling.updateHose(
        nozzleConnectT,
        state.isFuelingActive || state.fuelingProgress > 0.35,
        dt,
        activeFuel.particleSpeed,
        _colorA
      );

      // Project 3D Station Hotspots to screen coordinates during Chapter 3 (Station Reveal)
      hotspotFrameCounter++;
      if (hotspotCbRef.current && hotspotFrameCounter % 2 === 0) {
        const showSpots = progress >= 0.26 && progress <= 0.43;
        const w = window.innerWidth;
        const h = window.innerHeight;
        for (let s = 0; s < STATION_HOTSPOTS.length; s++) {
          const hs = STATION_HOTSPOTS[s];
          if (!showSpots) {
            projectedList[s].visible = false;
            continue;
          }
          _vec3B.set(
            hs.worldPos[0],
            hs.worldPos[1],
            hs.worldPos[2] + station.group.position.z
          );
          _vec3B.project(camera);
          const isInFront = _vec3B.z < 1 && _vec3B.z > -1;
          projectedList[s].x = (_vec3B.x * 0.5 + 0.5) * w;
          projectedList[s].y = (-_vec3B.y * 0.5 + 0.5) * h;
          projectedList[s].visible =
            isInFront &&
            projectedList[s].x > 40 &&
            projectedList[s].x < w - 40 &&
            projectedList[s].y > 76 &&
            projectedList[s].y < h - 40;
        }
        hotspotCbRef.current(projectedList.map((item) => ({ ...item })));
      }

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
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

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
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [bridgeRef]);

  if (webglUnavailable) {
    return (
      <div className="fixed inset-0 z-0 bg-[#050505]">
        <img
          src={NITRO_IMAGES.heroCar}
          alt="Futuristic hypercar inside Nitro Station"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/45 to-[#050505]/70" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none bg-[#050505]"
    />
  );
};

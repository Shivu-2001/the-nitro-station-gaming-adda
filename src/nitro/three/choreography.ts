import * as THREE from 'three';

export interface SceneKeyframe {
  t: number;
  camPos: [number, number, number];
  camLook: [number, number, number];
  fov: number;
  carPos: [number, number, number];
  carRotY: number;
  stationZ: number;
  stationScale: number;
  highwaySpeed: number;
  sunrise: number;
  afterburner: number;
  dispenserSpin: number;
}

export const SCENE_KEYFRAMES: SceneKeyframe[] = [
  // 01. Hero — Enter the Nitro World (front 3/4 dark underground vault)
  {
    t: 0.0,
    camPos: [4.3, 1.48, -6.1],
    camLook: [-0.35, 0.78, 0.0],
    fov: 40,
    carPos: [0.0, 0.0, 0.0],
    carRotY: 0.14,
    stationZ: -38,
    stationScale: 0.92,
    highwaySpeed: 0.0,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 01->02 Hero scroll transition: camera glides toward front headlights
  {
    t: 0.12,
    camPos: [1.85, 1.08, -4.45],
    camLook: [0.0, 0.68, -0.35],
    fov: 45,
    carPos: [0.0, 0.0, 0.0],
    carRotY: 0.04,
    stationZ: -44,
    stationScale: 0.95,
    highwaySpeed: 0.25,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 02. Story — Nighttime highway sprint toward Nitro Station
  {
    t: 0.21,
    camPos: [5.4, 1.48, 5.2],
    camLook: [0.0, 0.78, -3.2],
    fov: 54,
    carPos: [0.0, 0.0, 0.0],
    carRotY: 0.0,
    stationZ: -26,
    stationScale: 1.0,
    highwaySpeed: 1.35,
    sunrise: 0.0,
    afterburner: 0.22,
    dispenserSpin: 0.0,
  },
  // 02->03 Highway arrival into Nitro Station Bay 01
  {
    t: 0.30,
    camPos: [-11.8, 4.4, 11.8],
    camLook: [0.4, 2.1, -0.5],
    fov: 44,
    carPos: [0.0, 0.04, 0.8],
    carRotY: 0.0,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 03. Station Reveal — 3D architectural sweep around the illuminated pavilion
  {
    t: 0.40,
    camPos: [10.6, 3.85, 11.2],
    camLook: [0.6, 2.0, -0.8],
    fov: 43,
    carPos: [0.0, 0.04, 0.8],
    carRotY: 0.0,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 04. Nitro Fuel Experience — Hero 3D rotating dispenser close-up (left side framed)
  {
    t: 0.50,
    camPos: [-5.4, 1.75, 4.15],
    camLook: [-2.15, 1.42, 0.8],
    fov: 38,
    carPos: [0.0, 0.04, 0.8],
    carRotY: 0.0,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 1.0,
  },
  // 05. Interactive Fueling Experience — Close framing of car port + nozzle + conduit
  {
    t: 0.63,
    camPos: [-4.15, 1.42, 4.45],
    camLook: [-1.45, 0.86, 0.88],
    fov: 40,
    carPos: [0.0, 0.04, 0.8],
    carRotY: 0.0,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 0.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 06. Why Nitro Station — Elevated architectural showcase angle
  {
    t: 0.75,
    camPos: [8.8, 5.6, 9.4],
    camLook: [0.0, 1.5, -0.5],
    fov: 42,
    carPos: [0.0, 0.04, 0.8],
    carRotY: 0.0,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 0.08,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
  // 07. Cinematic Brand Story — Car accelerates onto futuristic highway into sunrise
  {
    t: 0.87,
    camPos: [2.6, 1.24, 6.4],
    camLook: [0.0, 0.78, -9.5],
    fov: 60,
    carPos: [0.0, 0.0, -1.6],
    carRotY: 0.0,
    stationZ: 44.0,
    stationScale: 1.0,
    highwaySpeed: 2.25,
    sunrise: 0.82,
    afterburner: 1.0,
    dispenserSpin: 0.0,
  },
  // 08. Final Hero — Sports car parked in front of fully illuminated Nitro Station at dawn
  {
    t: 1.0,
    camPos: [-6.8, 2.25, 10.2],
    camLook: [0.35, 1.75, -0.4],
    fov: 42,
    carPos: [0.0, 0.04, 2.2],
    carRotY: -0.22,
    stationZ: 0.0,
    stationScale: 1.0,
    highwaySpeed: 0.0,
    sunrise: 1.0,
    afterburner: 0.0,
    dispenserSpin: 0.0,
  },
];

export interface SampledChoreography {
  camPos: THREE.Vector3;
  camLook: THREE.Vector3;
  fov: number;
  carPos: THREE.Vector3;
  carRotY: number;
  stationZ: number;
  highwaySpeed: number;
  sunrise: number;
  afterburner: number;
  dispenserSpin: number;
}

export function createSampledChoreography(): SampledChoreography {
  return {
    camPos: new THREE.Vector3(),
    camLook: new THREE.Vector3(),
    fov: 42,
    carPos: new THREE.Vector3(),
    carRotY: 0,
    stationZ: 0,
    highwaySpeed: 0,
    sunrise: 0,
    afterburner: 0,
    dispenserSpin: 0,
  };
}

/**
 * Smoothly interpolates scene keyframes at normalized scroll progress [0..1]
 * without allocating any objects inside the render loop.
 */
export function sampleChoreography(progress: number, out: SampledChoreography): void {
  const p = THREE.MathUtils.clamp(progress, 0, 1);

  let i = 0;
  while (i < SCENE_KEYFRAMES.length - 2 && p > SCENE_KEYFRAMES[i + 1].t) {
    i++;
  }

  const a = SCENE_KEYFRAMES[i];
  const b = SCENE_KEYFRAMES[i + 1];
  const raw = b.t > a.t ? (p - a.t) / (b.t - a.t) : 0;
  // Smootherstep ease for cinematic deceleration/acceleration between chapters
  const t = raw * raw * raw * (raw * (raw * 6 - 15) + 10);

  out.camPos.set(
    THREE.MathUtils.lerp(a.camPos[0], b.camPos[0], t),
    THREE.MathUtils.lerp(a.camPos[1], b.camPos[1], t),
    THREE.MathUtils.lerp(a.camPos[2], b.camPos[2], t)
  );
  out.camLook.set(
    THREE.MathUtils.lerp(a.camLook[0], b.camLook[0], t),
    THREE.MathUtils.lerp(a.camLook[1], b.camLook[1], t),
    THREE.MathUtils.lerp(a.camLook[2], b.camLook[2], t)
  );
  out.fov = THREE.MathUtils.lerp(a.fov, b.fov, t);
  out.carPos.set(
    THREE.MathUtils.lerp(a.carPos[0], b.carPos[0], t),
    THREE.MathUtils.lerp(a.carPos[1], b.carPos[1], t),
    THREE.MathUtils.lerp(a.carPos[2], b.carPos[2], t)
  );
  out.carRotY = THREE.MathUtils.lerp(a.carRotY, b.carRotY, t);
  out.stationZ = THREE.MathUtils.lerp(a.stationZ, b.stationZ, t);
  out.highwaySpeed = THREE.MathUtils.lerp(a.highwaySpeed, b.highwaySpeed, t);
  out.sunrise = THREE.MathUtils.lerp(a.sunrise, b.sunrise, t);
  out.afterburner = THREE.MathUtils.lerp(a.afterburner, b.afterburner, t);
  out.dispenserSpin = THREE.MathUtils.lerp(a.dispenserSpin, b.dispenserSpin, t);
}

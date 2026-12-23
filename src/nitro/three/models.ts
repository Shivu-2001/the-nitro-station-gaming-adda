import * as THREE from 'three';
import { NitroTextureSet } from './textures';

export interface HypercarRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  headlightMat: THREE.MeshStandardMaterial;
  headlightCones: THREE.Mesh[];
  taillightMat: THREE.MeshStandardMaterial;
  underglowMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  fuelPortRingMat: THREE.MeshStandardMaterial;
  afterburnerCones: THREE.Mesh[];
  afterburnerMat: THREE.MeshBasicMaterial;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  fuelPortLocalPos: THREE.Vector3;
}

export interface DispenserRig {
  id: string;
  bayIndex: number;
  group: THREE.Group;
  rotatableCore: THREE.Group;
  accentMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshStandardMaterial;
  conduitParticles: THREE.Points;
  conduitPositions: Float32Array;
  hitProxy: THREE.Mesh;
}

export interface NitroStationRig {
  group: THREE.Group;
  canopyAccentMats: THREE.MeshStandardMaterial[];
  dispensers: DispenserRig[];
  stationLights: THREE.PointLight[];
  signMat: THREE.MeshStandardMaterial;
}

export interface FuelingRig {
  group: THREE.Group;
  nozzleGroup: THREE.Group;
  hoseMesh: THREE.Mesh;
  hoseParticles: THREE.Points;
  hoseParticleProgress: Float32Array;
  hoseMat: THREE.MeshStandardMaterial;
  particleMat: THREE.PointsMaterial;
  nozzleGlowMat: THREE.MeshStandardMaterial;
  updateHose: (connectT: number, flowActive: boolean, dt: number, speedMult: number, accentColor: THREE.Color) => void;
}

export interface HighwayRig {
  group: THREE.Group;
  roadMesh: THREE.Mesh;
  pylons: THREE.InstancedMesh;
  pylonLights: THREE.InstancedMesh;
  buildings: THREE.InstancedMesh;
  speedStreaks: THREE.InstancedMesh;
  speedStreakMat: THREE.MeshBasicMaterial;
  mistPoints: THREE.Points;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uSunrise: { value: number };
    uTime: { value: number };
  };
  updateMotion: (roadOffset: number, speedFactor: number, dt: number, elapsed: number) => void;
}

/**
 * Builds a composite 14+ part futuristic hypercar seated flush at y = 0.
 * Forward direction is -Z (so driving down the highway moves toward -Z).
 */
export function createHypercarModel(
  textures: NitroTextureSet,
  options?: { bodyColor?: number; accentHex?: number; includeSpotlights?: boolean }
): HypercarRig {
  const bodyColor = options?.bodyColor ?? 0x10131a;
  const accentHex = options?.accentHex ?? 0x00a8ff;
  const includeSpotlights = options?.includeSpotlights ?? true;

  const group = new THREE.Group();

  // Primary glossy metallic clearcoat paint
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });

  // Matte forged carbon aero trim (roughness delta >= 0.40)
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    map: textures.carbonMap,
    metalness: 0.28,
    roughness: 0.64,
  });

  // Smoked aerodynamic glass cockpit
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x080c14,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101114,
    metalness: 0.08,
    roughness: 0.86,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a5,
    map: textures.titaniumMap,
    metalness: 0.92,
    roughness: 0.22,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff6ff,
    emissiveIntensity: 3.5,
    roughness: 0.1,
    metalness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b1c,
    emissive: 0xff3b1f,
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });

  const underglowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.4,
    roughness: 0.3,
    metalness: 0.5,
  });

  const fuelPortRingMat = new THREE.MeshStandardMaterial({
    color: 0x00a8ff,
    emissive: 0x00a8ff,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  // 1. Sculpted side-profile extruded chassis silhouette (facing -Z)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.35, 0.24); // front nose lip
  hullShape.lineTo(-1.95, 0.52); // low aggressive hood nose
  hullShape.lineTo(-1.05, 0.72); // hood crest
  hullShape.lineTo(-0.35, 1.06); // windshield peak
  hullShape.lineTo(0.62, 1.05);  // fastback roof
  hullShape.lineTo(1.65, 0.78);  // rear engine deck
  hullShape.lineTo(2.28, 0.74);  // rear tail lip
  hullShape.lineTo(2.34, 0.34);  // diffuser exit
  hullShape.lineTo(1.75, 0.22);  // underbody rear
  hullShape.lineTo(-1.75, 0.20); // flat floor
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 16,
  });
  hullGeo.center();
  // Rotate so the extruded profile runs along Z (front at -Z)
  hullGeo.rotateY(-Math.PI / 2);
  const mainHull = new THREE.Mesh(hullGeo, bodyPaintMat);
  mainHull.position.set(0, 0.65, 0);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  group.add(mainHull);

  // 2. Wide aerodynamic haunches / fenders (left & right)
  const fenderGeo = new THREE.BoxGeometry(0.36, 0.44, 4.32);
  const leftFender = new THREE.Mesh(fenderGeo, bodyPaintMat);
  leftFender.position.set(-0.88, 0.52, 0.02);
  leftFender.castShadow = true;
  group.add(leftFender);

  const rightFender = new THREE.Mesh(fenderGeo, bodyPaintMat);
  rightFender.position.set(0.88, 0.52, 0.02);
  rightFender.castShadow = true;
  group.add(rightFender);

  // 3. Smoked Teardrop Glass Cockpit Canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.02, 0.0);
  canopyShape.quadraticCurveTo(-0.35, 0.48, 0.38, 0.44);
  canopyShape.quadraticCurveTo(1.05, 0.36, 1.38, 0.04);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  canopyGeo.center();
  canopyGeo.rotateY(-Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.96, 0.06);
  group.add(canopyMesh);

  // 4. Carbon Fiber Front Splitter & Side Skirts
  const splitterMesh = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 0.68), carbonMat);
  splitterMesh.position.set(0, 0.21, -2.14);
  group.add(splitterMesh);

  const skirtGeo = new THREE.BoxGeometry(0.14, 0.1, 2.35);
  const leftSkirt = new THREE.Mesh(skirtGeo, carbonMat);
  leftSkirt.position.set(-1.03, 0.22, 0);
  group.add(leftSkirt);

  const rightSkirt = new THREE.Mesh(skirtGeo, carbonMat);
  rightSkirt.position.set(1.03, 0.22, 0);
  group.add(rightSkirt);

  // 5. Rear Carbon Diffuser + Active Aero Wing
  const diffuserMesh = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.2, 0.45), carbonMat);
  diffuserMesh.position.set(0, 0.28, 2.18);
  group.add(diffuserMesh);

  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.045, 0.34), carbonMat);
  wingBlade.position.set(0, 1.12, 2.12);
  wingBlade.rotation.x = 0.12;
  wingBlade.castShadow = true;
  group.add(wingBlade);

  const wingStrutGeo = new THREE.BoxGeometry(0.05, 0.34, 0.22);
  const strutL = new THREE.Mesh(wingStrutGeo, carbonMat);
  strutL.position.set(-0.62, 0.94, 2.08);
  group.add(strutL);
  const strutR = new THREE.Mesh(wingStrutGeo, carbonMat);
  strutR.position.set(0.62, 0.94, 2.08);
  group.add(strutR);

  // 6. Side Intake Ducts + Sculpted Side Mirror Blades
  const intakeGeo = new THREE.BoxGeometry(0.12, 0.26, 0.92);
  const intakeL = new THREE.Mesh(intakeGeo, carbonMat);
  intakeL.position.set(-1.02, 0.56, 0.38);
  group.add(intakeL);
  const intakeR = new THREE.Mesh(intakeGeo, carbonMat);
  intakeR.position.set(1.02, 0.56, 0.38);
  group.add(intakeR);

  // 7. Razor LED Matrix Headlights + Volumetric Beams
  const hlBladeGeo = new THREE.BoxGeometry(0.48, 0.055, 0.18);
  const hlLeft = new THREE.Mesh(hlBladeGeo, headlightMat);
  hlLeft.position.set(-0.72, 0.52, -2.28);
  hlLeft.rotation.y = 0.28;
  group.add(hlLeft);

  const hlRight = new THREE.Mesh(hlBladeGeo, headlightMat);
  hlRight.position.set(0.72, 0.52, -2.28);
  hlRight.rotation.y = -0.28;
  group.add(hlRight);

  // Soft volumetric headlight cones
  const coneGeo = new THREE.ConeGeometry(1.15, 6.2, 20, 1, true);
  coneGeo.translate(0, -3.1, 0);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x8be2ff,
    transparent: true,
    opacity: 0.075,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneL = new THREE.Mesh(coneGeo, coneMat);
  coneL.position.set(-0.72, 0.5, -2.35);
  group.add(coneL);
  const coneR = new THREE.Mesh(coneGeo, coneMat);
  coneR.position.set(0.72, 0.5, -2.35);
  group.add(coneR);

  // Headlight real spotlights (hero car only)
  const headlightLeft = new THREE.SpotLight(0xd8f3ff, includeSpotlights ? 12 : 0, 26, Math.PI / 4.2, 0.65, 1.4);
  headlightLeft.position.set(-0.72, 0.54, -2.2);
  headlightLeft.target.position.set(-1.1, 0.1, -13);
  const headlightRight = new THREE.SpotLight(0xd8f3ff, includeSpotlights ? 12 : 0, 26, Math.PI / 4.2, 0.65, 1.4);
  headlightRight.position.set(0.72, 0.54, -2.2);
  headlightRight.target.position.set(1.1, 0.1, -13);
  if (includeSpotlights) {
    group.add(headlightLeft, headlightLeft.target, headlightRight, headlightRight.target);
  }

  // 8. Full-Width Signature Tail Light Blade
  const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.065, 0.08), taillightMat);
  tailBlade.position.set(0, 0.72, 2.34);
  group.add(tailBlade);

  // 9. Twin Titanium Exhausts + Afterburner Flame Cones (for Chapter 7 launch)
  const exhaustGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.24, 16);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustL = new THREE.Mesh(exhaustGeo, rimMat);
  exhaustL.position.set(-0.34, 0.34, 2.35);
  const exhaustR = new THREE.Mesh(exhaustGeo, rimMat);
  exhaustR.position.set(0.34, 0.34, 2.35);
  group.add(exhaustL, exhaustR);

  const flameGeo = new THREE.ConeGeometry(0.11, 1.3, 14, 1, true);
  flameGeo.translate(0, -0.65, 0);
  flameGeo.rotateX(-Math.PI / 2);
  const afterburnerMat = new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flameL = new THREE.Mesh(flameGeo, afterburnerMat);
  flameL.position.set(-0.34, 0.34, 2.42);
  const flameR = new THREE.Mesh(flameGeo, afterburnerMat);
  flameR.position.set(0.34, 0.34, 2.42);
  group.add(flameL, flameR);

  // 10. Underbody Ambient Neon Diffuser Strips
  const underStripGeo = new THREE.BoxGeometry(0.05, 0.03, 3.2);
  const underL = new THREE.Mesh(underStripGeo, underglowMat);
  underL.position.set(-0.98, 0.16, 0);
  const underR = new THREE.Mesh(underStripGeo, underglowMat);
  underR.position.set(0.98, 0.16, 0);
  group.add(underL, underR);

  // 11. Illuminated Precision Fuel Port Ring (left rear quarter panel, facing -X)
  const fuelPortLocalPos = new THREE.Vector3(-1.07, 0.72, 0.96);
  const fuelRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 12, 24), fuelPortRingMat);
  fuelRing.rotation.y = Math.PI / 2;
  fuelRing.position.copy(fuelPortLocalPos);
  group.add(fuelRing);

  const fuelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 18), carbonMat);
  fuelCore.rotation.z = Math.PI / 2;
  fuelCore.position.set(-1.05, 0.72, 0.96);
  group.add(fuelCore);

  // 12. 4 Multi-Part Turbine-Spoke Wheels with Glowing Brake Calipers
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: [number, number, number][] = [
    [-0.98, 0.36, -1.42],
    [0.98, 0.36, -1.42],
    [-1.0, 0.38, 1.38],
    [1.0, 0.38, 1.38],
  ];

  wheelCoords.forEach(([wx, wy, wz], idx) => {
    const isRear = idx >= 2;
    const radius = isRear ? 0.38 : 0.36;
    const width = isRear ? 0.34 : 0.28;

    const wheelRoot = new THREE.Group();
    wheelRoot.position.set(wx, wy, wz);

    // Spinning sub-group
    const spinGroup = new THREE.Group();

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 28), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.74, radius * 0.74, width + 0.015, 22), rimMat);
    rim.rotation.z = Math.PI / 2;
    spinGroup.add(rim);

    // 5 turbine spokes
    const spokeGeo = new THREE.BoxGeometry(width + 0.025, radius * 1.32, 0.045);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, carbonMat);
      spoke.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(spoke);
    }

    // Center lock nut
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, width + 0.04, 12), underglowMat);
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(hub);

    wheelRoot.add(spinGroup);
    wheels.push(spinGroup);

    // Static brake caliper inside rim
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.12), caliperMat);
    caliper.position.set(wx < 0 ? -0.06 : 0.06, 0.04, -0.14);
    wheelRoot.add(caliper);

    group.add(wheelRoot);
  });

  // 13. Soft radial contact shadow plane grounded at y = 0.015
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.8),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  return {
    group,
    wheels,
    headlightMat,
    headlightCones: [coneL, coneR],
    taillightMat,
    underglowMat,
    caliperMat,
    fuelPortRingMat,
    afterburnerCones: [flameL, flameR],
    afterburnerMat,
    headlightLeft,
    headlightRight,
    fuelPortLocalPos,
  };
}

/**
 * Builds a futuristic Fuel Dispenser Monolith with transparent glowing fuel conduit & animated particles.
 */
function createDispenserUnit(
  id: string,
  bayIndex: number,
  accentHex: number,
  textures: NitroTextureSet
): DispenserRig {
  const group = new THREE.Group();
  const rotatableCore = new THREE.Group();
  group.add(rotatableCore);

  const tiMat = new THREE.MeshStandardMaterial({
    color: 0x22262f,
    map: textures.titaniumMap,
    metalness: 0.9,
    roughness: 0.24,
  });

  const matteCarbon = new THREE.MeshStandardMaterial({
    color: 0x101216,
    map: textures.carbonMap,
    metalness: 0.25,
    roughness: 0.68,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x050a12,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.2,
  });

  // Raised bay island pedestal (grounded at y = 0)
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 2.2), matteCarbon);
  pedestal.position.y = 0.08;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // Pedestal floor glow trim
  const baseGlow = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.03, 2.24), accentMat);
  baseGlow.position.y = 0.025;
  group.add(baseGlow);

  // Main monolith outer columns (brushed titanium)
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.55, 0.68), tiMat);
  leftPillar.position.set(-0.34, 1.43, 0);
  leftPillar.castShadow = true;
  rotatableCore.add(leftPillar);

  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.55, 0.68), tiMat);
  rightPillar.position.set(0.34, 1.43, 0);
  rightPillar.castShadow = true;
  rotatableCore.add(rightPillar);

  // Crown bridge
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.74), tiMat);
  crown.position.set(0, 2.74, 0);
  crown.castShadow = true;
  rotatableCore.add(crown);

  // Crown glowing accent halo
  const halo = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.045, 0.76), accentMat);
  halo.position.set(0, 2.61, 0);
  rotatableCore.add(halo);

  // Recessed central OLED display panel
  const screenBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.46), matteCarbon);
  screenBody.position.set(0, 1.85, 0);
  rotatableCore.add(screenBody);

  const screenGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.72), screenMat);
  screenGlass.position.set(0, 1.88, 0.24);
  rotatableCore.add(screenGlass);

  const screenGlassBack = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.72), screenMat);
  screenGlassBack.rotation.y = Math.PI;
  screenGlassBack.position.set(0, 1.88, -0.24);
  rotatableCore.add(screenGlassBack);

  // Transparent glass energy conduit tube in lower center
  const glassConduit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 1.15, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0xdff6ff,
      metalness: 0.05,
      roughness: 0.08,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      clearcoat: 1.0,
    })
  );
  glassConduit.position.set(0, 0.82, 0);
  rotatableCore.add(glassConduit);

  // Glowing central energy core rod
  const coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.12, 12), accentMat);
  coreRod.position.set(0, 0.82, 0);
  rotatableCore.add(coreRod);

  // Vertical accent strips along pillars
  const stripGeo = new THREE.BoxGeometry(0.03, 2.32, 0.03);
  const stripFL = new THREE.Mesh(stripGeo, accentMat);
  stripFL.position.set(-0.46, 1.4, 0.34);
  const stripFR = new THREE.Mesh(stripGeo, accentMat);
  stripFR.position.set(0.46, 1.4, 0.34);
  rotatableCore.add(stripFL, stripFR);

  // Animated fuel particles rising inside transparent conduit
  const pCount = 28;
  const conduitPositions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const angle = (i / pCount) * Math.PI * 6;
    const rad = 0.04 + (i % 4) * 0.022;
    conduitPositions[i * 3] = Math.cos(angle) * rad;
    conduitPositions[i * 3 + 1] = 0.28 + (i / pCount) * 1.05;
    conduitPositions[i * 3 + 2] = Math.sin(angle) * rad;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(conduitPositions, 3));
  const pMat = new THREE.PointsMaterial({
    color: accentHex,
    map: textures.particleSprite,
    size: 0.09,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const conduitParticles = new THREE.Points(pGeo, pMat);
  rotatableCore.add(conduitParticles);

  // Invisible raycast collision proxy on Layer 1
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.9, 1.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 1.45;
  hitProxy.layers.set(1);
  hitProxy.userData = { dispenserId: id, bayIndex };
  group.add(hitProxy);

  return {
    id,
    bayIndex,
    group,
    rotatableCore,
    accentMat,
    screenMat,
    conduitParticles,
    conduitPositions,
    hitProxy,
  };
}

/**
 * Builds the monumental cantilevered architectural Nitro Station pavilion + 3 bays + sibling sports cars.
 */
export function createNitroStationModel(textures: NitroTextureSet): NitroStationRig {
  const group = new THREE.Group();

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f27,
    map: textures.titaniumMap,
    metalness: 0.88,
    roughness: 0.26,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    map: textures.carbonMap,
    metalness: 0.5,
    roughness: 0.52,
  });

  const glassWallMat = new THREE.MeshPhysicalMaterial({
    color: 0x121d2b,
    metalness: 0.1,
    roughness: 0.08,
    transparent: true,
    opacity: 0.52,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const blueAccentMat = new THREE.MeshStandardMaterial({
    color: 0x00a8ff,
    emissive: 0x00a8ff,
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });

  const orangeAccentMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });

  const signMat = new THREE.MeshStandardMaterial({
    map: textures.signageMap,
    emissiveMap: textures.signageMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.2,
  });

  // 1. Monumental Cantilevered Canopy Roof (width 22, depth 13)
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.72, 13), canopyMat);
  canopyRoof.position.set(0.8, 5.55, -0.8);
  canopyRoof.castShadow = true;
  canopyRoof.receiveShadow = true;
  group.add(canopyRoof);

  // Angled aerodynamic top fascia overhang
  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.24, 14.0), darkMetalMat);
  topCrown.position.set(0.8, 5.95, -0.8);
  group.add(topCrown);

  // Geometric underside LED architectural strips (Electric Blue perimeter + Nitro Orange inner ribs)
  const frontBlueStrip = new THREE.Mesh(new THREE.BoxGeometry(22.1, 0.08, 0.12), blueAccentMat);
  frontBlueStrip.position.set(0.8, 5.18, 5.72);
  group.add(frontBlueStrip);

  const backBlueStrip = new THREE.Mesh(new THREE.BoxGeometry(22.1, 0.08, 0.12), blueAccentMat);
  backBlueStrip.position.set(0.8, 5.18, -7.32);
  group.add(backBlueStrip);

  const sideBlueL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 13.0), blueAccentMat);
  sideBlueL.position.set(-10.22, 5.18, -0.8);
  const sideBlueR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 13.0), blueAccentMat);
  sideBlueR.position.set(11.82, 5.18, -0.8);
  group.add(sideBlueL, sideBlueR);

  // Inner warm Nitro Orange ceiling light ribs above each bay
  [-3.2, 0.0, 3.2].forEach((bx) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 10.6), orangeAccentMat);
    rib.position.set(bx, 5.17, -0.8);
    group.add(rib);
  });

  // Monumental front fascia NITRO STATION sign
  const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.35), signMat);
  signBoard.position.set(0.4, 5.65, 6.24);
  group.add(signBoard);

  // Rear fascia sign (visible during reverse/orbit angles)
  const signBoardBack = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.35), signMat);
  signBoardBack.rotation.y = Math.PI;
  signBoardBack.position.set(0.4, 5.65, -7.84);
  group.add(signBoardBack);

  // 2. Sculpted Support Pillars (grounded at y = 0)
  const pillarPositions: [number, number][] = [
    [-7.6, -2.5],
    [-7.6, 2.5],
    [3.8, -4.2],
    [3.8, 2.5],
  ];
  pillarPositions.forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 5.2, 0.75), canopyMat);
    pillar.position.set(px, 2.6, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const pAccent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 4.6, 0.78), blueAccentMat);
    pAccent.position.set(px, 2.6, pz);
    group.add(pAccent);
  });

  // 3. Glass Hospitality Lounge Pavilion on right flank
  const loungeBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.24, 9.6), darkMetalMat);
  loungeBase.position.set(8.2, 0.12, -1.8);
  group.add(loungeBase);

  const loungeGlassFront = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 4.9), glassWallMat);
  loungeGlassFront.position.set(8.2, 2.68, 3.0);
  group.add(loungeGlassFront);

  const loungeGlassSide = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.9), glassWallMat);
  loungeGlassSide.rotation.y = -Math.PI / 2;
  loungeGlassSide.position.set(5.2, 2.68, -1.8);
  group.add(loungeGlassSide);

  const loungeInteriorWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.8, 0.25), darkMetalMat);
  loungeInteriorWall.position.set(8.2, 2.64, -6.2);
  group.add(loungeInteriorWall);

  // Warm interior architectural lounge light bar
  const warmLoungeStrip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.12), orangeAccentMat);
  warmLoungeStrip.position.set(8.2, 4.4, -5.8);
  group.add(warmLoungeStrip);

  // 4. Polished Station Apron Slab (y = 0.02 so zero Z-fighting with highway at y = 0)
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.04, 16),
    new THREE.MeshStandardMaterial({
      color: 0x0b0d11,
      roughness: 0.18,
      metalness: 0.35,
    })
  );
  apron.position.set(0.8, 0.02, -0.8);
  apron.receiveShadow = true;
  group.add(apron);

  // 5. Three Futuristic Fuel Dispenser Bays
  const dispenserConfigs = [
    { id: 'bay-01', x: -2.95, z: 0.8, hex: 0x00a8ff }, // Hero bay (beside hero car at x = 0)
    { id: 'bay-02', x: 2.95, z: 0.8, hex: 0xff5a1f },
    { id: 'bay-03', x: -2.95, z: -4.2, hex: 0x10b981 },
  ];

  const dispensers: DispenserRig[] = dispenserConfigs.map((cfg, idx) => {
    const unit = createDispenserUnit(cfg.id, idx, cfg.hex, textures);
    unit.group.position.set(cfg.x, 0.04, cfg.z);
    group.add(unit.group);
    return unit;
  });

  // 6. Sibling Sports Cars parked at Bays 02 & 03 so the station feels alive
  const siblingCar1 = createHypercarModel(textures, {
    bodyColor: 0x1c2536,
    accentHex: 0xff5a1f,
    includeSpotlights: false,
  });
  siblingCar1.group.position.set(5.4, 0.04, 0.8);
  siblingCar1.group.rotation.y = 0.06;
  group.add(siblingCar1.group);

  const siblingCar2 = createHypercarModel(textures, {
    bodyColor: 0x262930,
    accentHex: 0x00a8ff,
    includeSpotlights: false,
  });
  siblingCar2.group.position.set(-5.6, 0.04, -3.9);
  siblingCar2.group.rotation.y = -0.08;
  group.add(siblingCar2.group);

  // 7. Station Architectural Point Lights
  const lightBay1 = new THREE.PointLight(0x00a8ff, 8, 16, 1.6);
  lightBay1.position.set(-1.5, 4.6, 1.0);
  const lightBay2 = new THREE.PointLight(0xff5a1f, 7, 16, 1.6);
  lightBay2.position.set(3.2, 4.6, 1.0);
  const lightLounge = new THREE.PointLight(0xff9b54, 6, 14, 1.6);
  lightLounge.position.set(7.6, 3.8, -1.6);
  group.add(lightBay1, lightBay2, lightLounge);

  return {
    group,
    canopyAccentMats: [blueAccentMat, orangeAccentMat],
    dispensers,
    stationLights: [lightBay1, lightBay2, lightLounge],
    signMat,
  };
}

/**
 * Builds the Interactive Fueling Arm, Articulated Nozzle, Transparent Curved Hose & Animated Flow Particles
 * connecting Bay 01 Dispenser (-2.95, 1.35, 0.8) to the Hero Car's fuel port (-1.07, 0.72, 0.96).
 */
export function createFuelingRig(textures: NitroTextureSet): FuelingRig {
  const group = new THREE.Group();

  const anchorStart = new THREE.Vector3(-2.52, 1.48, 0.84);
  const dockedNozzlePos = new THREE.Vector3(-2.46, 1.18, 0.92);
  const connectedNozzlePos = new THREE.Vector3(-1.14, 0.72, 0.96);

  const nozzleGroup = new THREE.Group();
  nozzleGroup.position.copy(dockedNozzlePos);

  const nozzleBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c2028,
    map: textures.titaniumMap,
    metalness: 0.88,
    roughness: 0.25,
  });

  const nozzleGlowMat = new THREE.MeshStandardMaterial({
    color: 0x00a8ff,
    emissive: 0x00a8ff,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  // Sculpted futuristic nozzle body
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), nozzleBodyMat);
  nozzleGroup.add(handle);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.26, 14), nozzleBodyMat);
  spout.rotation.z = Math.PI / 2;
  spout.position.set(0.22, -0.02, 0);
  nozzleGroup.add(spout);

  const glowCollar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 20), nozzleGlowMat);
  glowCollar.rotation.y = Math.PI / 2;
  glowCollar.position.set(0.14, -0.01, 0);
  nozzleGroup.add(glowCollar);

  group.add(nozzleGroup);

  // Transparent energy hose (re-evaluated curve points)
  const curve = new THREE.CatmullRomCurve3([
    anchorStart.clone(),
    new THREE.Vector3(-2.2, 0.95, 0.9),
    new THREE.Vector3(-1.8, 0.65, 0.94),
    dockedNozzlePos.clone(),
  ]);

  const hoseMat = new THREE.MeshStandardMaterial({
    color: 0x77e7fe,
    emissive: 0x00a8ff,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.15,
  });

  let hoseGeo = new THREE.TubeGeometry(curve, 24, 0.036, 10, false);
  const hoseMesh = new THREE.Mesh(hoseGeo, hoseMat);
  group.add(hoseMesh);

  // 52 Animated glowing fuel particles surging through the hose
  const particleCount = 52;
  const hoseParticleProgress = new Float32Array(particleCount);
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    hoseParticleProgress[i] = i / particleCount;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const particleMat = new THREE.PointsMaterial({
    color: 0x00a8ff,
    map: textures.particleSprite,
    size: 0.14,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const hoseParticles = new THREE.Points(pGeo, particleMat);
  group.add(hoseParticles);

  const _tmpPos = new THREE.Vector3();
  const _mid1 = new THREE.Vector3();
  const _mid2 = new THREE.Vector3();
  let lastT = -1;

  const updateHose = (
    connectT: number,
    flowActive: boolean,
    dt: number,
    speedMult: number,
    accentColor: THREE.Color
  ) => {
    const clampedT = THREE.MathUtils.clamp(connectT, 0, 1);

    // Move nozzle from holster to car fuel port along slight arc
    nozzleGroup.position.lerpVectors(dockedNozzlePos, connectedNozzlePos, clampedT);
    nozzleGroup.position.y += Math.sin(clampedT * Math.PI) * 0.24;
    nozzleGroup.rotation.z = THREE.MathUtils.lerp(-0.55, 0.0, clampedT);

    // Rebuild curve tube only when nozzle moves noticeably (zero per-frame thrashing when idle)
    if (Math.abs(clampedT - lastT) > 0.004) {
      lastT = clampedT;
      _mid1.set(
        THREE.MathUtils.lerp(-2.35, -2.08, clampedT),
        THREE.MathUtils.lerp(0.88, 0.72, clampedT),
        0.92
      );
      _mid2.set(
        THREE.MathUtils.lerp(-2.38, -1.58, clampedT),
        THREE.MathUtils.lerp(0.95, 0.56, clampedT),
        0.96
      );
      curve.points[1].copy(_mid1);
      curve.points[2].copy(_mid2);
      curve.points[3].copy(nozzleGroup.position);

      const newGeo = new THREE.TubeGeometry(curve, 22, 0.036, 8, false);
      hoseMesh.geometry.dispose();
      hoseMesh.geometry = newGeo;
    }

    // Update emissive colors & fuel flow particles
    nozzleGlowMat.color.copy(accentColor);
    nozzleGlowMat.emissive.copy(accentColor);
    hoseMat.emissive.copy(accentColor);
    hoseMat.emissiveIntensity = flowActive ? 1.55 : 0.35;
    particleMat.color.copy(accentColor);
    particleMat.opacity = THREE.MathUtils.damp(
      particleMat.opacity,
      flowActive && clampedT > 0.85 ? 0.96 : 0.0,
      7,
      dt
    );

    if (particleMat.opacity > 0.02) {
      const posAttr = hoseParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        hoseParticleProgress[i] = (hoseParticleProgress[i] + dt * 0.85 * speedMult) % 1.0;
        curve.getPointAt(hoseParticleProgress[i], _tmpPos);
        posAttr.setXYZ(i, _tmpPos.x, _tmpPos.y, _tmpPos.z);
      }
      posAttr.needsUpdate = true;
    }
  };

  return {
    group,
    nozzleGroup,
    hoseMesh,
    hoseParticles,
    hoseParticleProgress,
    hoseMat,
    particleMat,
    nozzleGlowMat,
    updateHose,
  };
}

/**
 * Builds the continuous reflective highway, instanced light pylons, parallax skyline,
 * mist particles, speed-blur streaks, and procedural Night-to-Sunrise Sky Dome.
 */
export function createHighwayEnvironment(textures: NitroTextureSet): HighwayRig {
  const group = new THREE.Group();

  // 1. Reflective Wet Asphalt Highway Plane (y = 0)
  const roadGeo = new THREE.PlaneGeometry(26, 260);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.24,
    metalness: 0.42,
    envMapIntensity: 1.35,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -25);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Extended dark terrain ground beyond road edges (prevents void edges)
  const sideGround = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshStandardMaterial({
      color: 0x06070a,
      roughness: 0.92,
      metalness: 0.08,
    })
  );
  sideGround.rotation.x = -Math.PI / 2;
  sideGround.position.set(0, -0.05, -25);
  group.add(sideGround);

  // 2. Instanced Roadside Illuminated Light Pylons (32 pairs = 64 poles)
  const pylonCount = 32;
  const pylonGeo = new THREE.BoxGeometry(0.18, 6.2, 0.28);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    metalness: 0.85,
    roughness: 0.3,
  });
  const pylons = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
  pylons.frustumCulled = false;

  const pylonLightGeo = new THREE.BoxGeometry(0.08, 4.4, 0.08);
  const pylonLightMat = new THREE.MeshBasicMaterial({ color: 0x00a8ff });
  const pylonLights = new THREE.InstancedMesh(pylonLightGeo, pylonLightMat, pylonCount);
  pylonLights.frustumCulled = false;

  const _m4 = new THREE.Matrix4();
  const _pColor = new THREE.Color();
  const pylonZBase: number[] = [];

  for (let i = 0; i < pylonCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const zPos = 45 - Math.floor(i / 2) * 12;
    pylonZBase.push(zPos);

    _m4.makeTranslation(side * 10.6, 3.1, zPos);
    pylons.setMatrixAt(i, _m4);

    _m4.makeTranslation(side * 10.45, 3.2, zPos);
    pylonLights.setMatrixAt(i, _m4);

    // Alternating Electric Blue & Nitro Orange architectural pylons
    _pColor.setHex(i % 4 < 2 ? 0x00a8ff : 0xff5a1f);
    pylonLights.setColorAt(i, _pColor);
  }
  pylons.instanceMatrix.needsUpdate = true;
  pylonLights.instanceMatrix.needsUpdate = true;
  if (pylonLights.instanceColor) pylonLights.instanceColor.needsUpdate = true;
  group.add(pylons, pylonLights);

  // 3. Instanced Parallax Futuristic City Skyline Monoliths (48 buildings)
  const bCount = 48;
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e15,
    metalness: 0.65,
    roughness: 0.36,
  });
  const buildings = new THREE.InstancedMesh(bGeo, bMat, bCount);
  buildings.frustumCulled = false;

  interface BuildingSpec {
    x: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
  }
  const buildingSpecs: BuildingSpec[] = [];
  for (let i = 0; i < bCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 22 + (i % 5) * 9 + Math.sin(i * 3.1) * 4;
    const sx = 4.5 + (i % 4) * 2.2;
    const sy = 14 + ((i * 7) % 28);
    const sz = 5.5 + (i % 3) * 2.4;
    const z = 55 - Math.floor(i / 2) * 10.5;
    buildingSpecs.push({ x: side * dist, z, sx, sy, sz });

    _m4.compose(
      new THREE.Vector3(side * dist, sy / 2 - 0.1, z),
      new THREE.Quaternion(),
      new THREE.Vector3(sx, sy, sz)
    );
    buildings.setMatrixAt(i, _m4);
  }
  buildings.instanceMatrix.needsUpdate = true;
  group.add(buildings);

  // 4. High-Velocity Speed Streaks (60 instanced lines for highway motion blur feel)
  const streakCount = 60;
  const streakGeo = new THREE.BoxGeometry(0.035, 0.035, 4.8);
  const speedStreakMat = new THREE.MeshBasicMaterial({
    color: 0x77e7fe,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedStreaks = new THREE.InstancedMesh(streakGeo, speedStreakMat, streakCount);
  speedStreaks.frustumCulled = false;

  const streakData = Array.from({ length: streakCount }, (_, i) => ({
    x: (Math.sin(i * 19.3) * 0.5 + (i % 2 === 0 ? -0.6 : 0.6)) * 12,
    y: 0.4 + (i % 9) * 0.65,
    z: -80 + (i / streakCount) * 110,
    speed: 1.0 + (i % 5) * 0.25,
  }));
  group.add(speedStreaks);

  // 5. Atmospheric Floating Mist / Smoke Particles (260 soft glowing specks)
  const mistCount = 260;
  const mistPos = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = (Math.random() - 0.5) * 34;
    mistPos[i * 3 + 1] = 0.25 + Math.random() * 6.5;
    mistPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({
    color: 0x99d6ff,
    map: textures.particleSprite,
    size: 0.22,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  group.add(mistPoints);

  // 6. Procedural Night-to-Sunrise Sky Dome Shader
  const skyUniforms = {
    uSunrise: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyGeo = new THREE.SphereGeometry(180, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uSunrise;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        float horizon = pow(1.0 - abs(vWorldDir.y), 4.5);

        // Night sky gradient (Obsidian -> Midnight electric blue)
        vec3 nightTop = vec3(0.015, 0.018, 0.028);
        vec3 nightHorizon = vec3(0.025, 0.065, 0.13);
        vec3 nightCol = mix(nightHorizon, nightTop, smoothstep(0.45, 0.92, h));

        // Dawn / Sunrise sky gradient (Deep sapphire zenith -> Blaze Nitro Orange & Gold horizon)
        vec3 dawnTop = vec3(0.04, 0.09, 0.22);
        vec3 dawnMid = vec3(0.14, 0.22, 0.42);
        vec3 dawnHorizon = vec3(1.0, 0.42, 0.14);
        vec3 dawnGlow = vec3(1.0, 0.72, 0.34);

        vec3 sunDir = normalize(vec3(0.12, 0.14, -1.0));
        float sunAmt = pow(max(dot(normalize(vWorldDir), sunDir), 0.0), 18.0);
        float sunHalo = pow(max(dot(normalize(vWorldDir), sunDir), 0.0), 4.0);

        vec3 dawnCol = mix(dawnHorizon, dawnMid, smoothstep(0.46, 0.68, h));
        dawnCol = mix(dawnCol, dawnTop, smoothstep(0.65, 0.96, h));
        dawnCol += dawnGlow * sunAmt * 1.1 + vec3(1.0, 0.38, 0.12) * sunHalo * 0.45;

        // Subtle electric horizon band in night mode
        nightCol += vec3(0.0, 0.36, 0.65) * horizon * 0.14;

        vec3 finalCol = mix(nightCol, dawnCol, clamp(uSunrise, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Reusable zero-GC math helpers
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();

  const updateMotion = (roadOffset: number, speedFactor: number, dt: number, elapsed: number) => {
    skyUniforms.uTime.value = elapsed;

    // Scroll wet asphalt UV texture smoothly
    textures.asphaltMap.offset.y = -roadOffset * 0.18;
    textures.asphaltRoughness.offset.y = -roadOffset * 0.18;

    // Wrap pylons infinitely along Z when driving
    const span = 192;
    for (let i = 0; i < pylonCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      let z = pylonZBase[i] + roadOffset * 2.2;
      z = ((((z + 135) % span) + span) % span) - 135;

      // Hide pylons overlapping right inside the Nitro Station zone (-9..+9)
      const inStationZone = Math.abs(z) < 11.5;
      const yScale = inStationZone ? 0.001 : 1.0;

      _pos.set(side * 10.6, 3.1 * yScale, z);
      _scale.set(1, yScale, 1);
      _m4.compose(_pos, _quat, _scale);
      pylons.setMatrixAt(i, _m4);

      _pos.set(side * 10.45, 3.2 * yScale, z);
      _m4.compose(_pos, _quat, _scale);
      pylonLights.setMatrixAt(i, _m4);
    }
    pylons.instanceMatrix.needsUpdate = true;
    pylonLights.instanceMatrix.needsUpdate = true;

    // Parallax city skyline drift (slower than road for natural depth parallax!)
    const bSpan = 250;
    for (let i = 0; i < bCount; i++) {
      const b = buildingSpecs[i];
      let z = b.z + roadOffset * 0.72;
      z = ((((z + 185) % bSpan) + bSpan) % bSpan) - 185;
      _pos.set(b.x, b.sy / 2 - 0.1, z);
      _scale.set(b.sx, b.sy, b.sz);
      _m4.compose(_pos, _quat, _scale);
      buildings.setMatrixAt(i, _m4);
    }
    buildings.instanceMatrix.needsUpdate = true;

    // Speed-blur streaks during Story highway & Chapter 7 acceleration
    speedStreakMat.opacity = THREE.MathUtils.damp(
      speedStreakMat.opacity,
      Math.min(0.65, speedFactor * 0.55),
      6,
      dt
    );
    if (speedStreakMat.opacity > 0.01) {
      for (let i = 0; i < streakCount; i++) {
        const s = streakData[i];
        s.z += dt * (28 + speedFactor * 55) * s.speed;
        if (s.z > 28) s.z = -85;
        _pos.set(s.x, s.y, s.z);
        _scale.set(1, 1, 0.8 + speedFactor * 2.4);
        _m4.compose(_pos, _quat, _scale);
        speedStreaks.setMatrixAt(i, _m4);
      }
      speedStreaks.instanceMatrix.needsUpdate = true;
    }

    // Subtle atmospheric mist rotation
    mistPoints.rotation.y = elapsed * 0.018;
    mistPoints.position.y = Math.sin(elapsed * 0.4) * 0.12;
  };

  return {
    group,
    roadMesh,
    pylons,
    pylonLights,
    buildings,
    speedStreaks,
    speedStreakMat,
    mistPoints,
    skyMesh,
    skyUniforms,
    updateMotion,
  };
}

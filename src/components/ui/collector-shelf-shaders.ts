import * as THREE from 'three';

export const easeOutQuart = (t: number): number => 1 - Math.pow(1 - t, 4);
export const easeSettle = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const activeEase = (t: number): number =>
  t < 0.3
    ? 0.3 * Math.pow(t / 0.3, 3)
    : 0.3 + 0.7 * (1 - Math.pow(1 - (t - 0.3) / 0.7, 3));

export class TweenVec {
  v: number[];
  from: number[];
  to: number[];
  t0 = 0;
  d = 0;
  e: (t: number) => number = easeOutQuart;

  constructor(v: number[]) {
    this.v = v.slice();
    this.from = v.slice();
    this.to = v.slice();
  }

  start(
    to: number[],
    d: number,
    now: number,
    e: (t: number) => number = easeOutQuart,
    delay = 0
  ) {
    this.from = this.v.slice();
    this.to = to.slice();
    this.t0 = now + delay;
    this.d = Math.max(d, 1);
    this.e = e;
  }

  set(to: number[]) {
    this.v = to.slice();
    this.from = to.slice();
    this.to = to.slice();
    this.d = 0;
  }

  update(now: number) {
    if (this.d <= 0) return;
    let t = (now - this.t0) / this.d;
    if (t < 0) return;
    if (t >= 1) {
      t = 1;
      this.d = 0;
    }
    const k = this.e(t);
    for (let i = 0; i < this.v.length; i++) {
      this.v[i] = this.from[i] + (this.to[i] - this.from[i]) * k;
    }
  }
}

export class SpringVec {
  v: number[];
  tgt: number[];
  vel: number[];
  k: number;
  c: number;
  m: number;

  constructor(v: number[], tension: number, friction: number, mass = 1) {
    this.v = v.slice();
    this.tgt = v.slice();
    this.vel = v.map(() => 0);
    this.k = tension;
    this.c = friction;
    this.m = mass;
  }

  start(t: number[]) {
    this.tgt = t.slice();
  }

  reset(v: number[]) {
    this.v = v.slice();
    this.tgt = v.slice();
    this.vel = v.map(() => 0);
  }

  update(dt: number) {
    const step = Math.min(dt, 1 / 30);
    for (let i = 0; i < this.v.length; i++) {
      const a = (this.k * (this.tgt[i] - this.v[i]) - this.c * this.vel[i]) / this.m;
      this.vel[i] += a * step;
      this.v[i] += this.vel[i] * step;
    }
  }
}

/* ---------- Dark Obsidian Architectural Studio Wall ---------- */
export function createWallMaterial(
  bakeTex: THREE.Texture,
  matteTex: THREE.Texture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uBake: { value: bakeTex },
      uMatte: { value: matteTex },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uBake;
      uniform sampler2D uMatte;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec3 bake = texture2D(uBake, vUv).rgb;
        float fine = texture2D(uMatte, vUv * 12.0).r;
        float mid  = texture2D(uMatte, vUv * 3.4 + vec2(0.27, 0.41)).r;
        vec3 col = bake * (0.92 + 0.16 * fine) * (0.96 + 0.08 * mid);
        gl_FragColor = vec4(col, uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Brushed Dark-Anodized Metal Showroom Shelves ---------- */
export function createMetalShelfMaterial(
  metalTex: THREE.Texture,
  axis: 0 | 1
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMetal: { value: metalTex },
      uOpacity: { value: 0 },
      uAxis: { value: axis },
    },
    vertexShader: `
      varying vec3 vP;
      varying vec3 vN;
      varying vec3 vWV;
      void main() {
        vP = position;
        vN = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMetal;
      uniform float uOpacity;
      uniform float uAxis;
      varying vec3 vP;
      varying vec3 vN;
      varying vec3 vWV;
      void main() {
        vec3 n = normalize(vN), an = abs(n);
        vec3 V = normalize(vWV);
        vec2 uvH, uvV, uvE;
        if (uAxis < 0.5) {
          uvH = vec2(vP.x * 0.18, vP.z * 0.42);
          uvV = vec2(vP.x * 0.18, vP.y * 0.65);
          uvE = vec2(vP.z * 0.42, vP.y * 0.65);
        } else {
          uvH = vec2(vP.y * 0.14, vP.z * 0.42);
          uvV = vec2(vP.y * 0.14, vP.x * 0.72);
          uvE = vec2(vP.z * 0.42, vP.x * 0.72);
        }
        vec2 uv = mix(mix(uvV, uvH, an.y), uvE, an.x);
        vec3 base = texture2D(uMetal, uv).rgb;

        float up = max(n.y, 0.0), dn = max(-n.y, 0.0), fwd = max(n.z, 0.0), side = abs(n.x);
        float t = 1.48 * up + 0.24 * dn + 1.10 * fwd + 0.62 * side;
        float ao = mix(0.54, 1.0, clamp((vP.z + 0.42) / 0.68, 0.0, 1.0));
        t *= mix(1.0, ao, up);
        t *= mix(0.84, 1.0, 1.0 - pow(clamp(abs(vP.x) / 3.38, 0.0, 1.0), 8.0));

        vec3 col = base * t;

        // Satin metallic specular on deck (warm Blaze Orange showroom key + cool Glacier Blue front lip)
        vec3 L = normalize(vec3(-0.28, 0.85, 0.52));
        vec3 Hv = normalize(L + V);
        float spec = pow(max(dot(n, Hv), 0.0), 38.0) * 0.14;
        col += vec3(0.95, 0.56, 0.36) * spec * (0.4 + 0.6 * up);

        float frontEdge = smoothstep(0.32, 0.50, vP.z * 2.0 + 0.5);
        float arris = frontEdge * pow(clamp(n.z, 0.0, 1.0), 1.4);
        col += vec3(0.14, 0.17, 0.20) * arris;
        // Crisp top-front machined Glacier Blue showroom catchlight line
        float lip = frontEdge * smoothstep(0.025, 0.052, vP.y) * (0.5 + 0.5 * fwd);
        col += vec3(0.18, 0.34, 0.40) * lip * (1.0 - uAxis);

        gl_FragColor = vec4(min(col, vec3(1.0)), uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- High-Gloss Clear-Coat PS5 Plastic Sleeve ---------- */
const SLEEVE_FN = `
  float sleeveCurve(vec2 t) {
    vec2 c = t * 2.0 - 1.0;
    float bulge = (1.0 - c.x * c.x) * (1.0 - 0.45 * c.y * c.y);
    float e = clamp(min(min(t.x, 1.0 - t.x), min(t.y, 1.0 - t.y)) / uER, 0.0, 1.0);
    float roll = sqrt(max(1.0 - (1.0 - e) * (1.0 - e), 0.0));
    return uBow * bulge * roll - uChamf * (1.0 - roll);
  }
`;

const SLEEVE_VS = `
  uniform float uBow, uChamf, uER, uW, uH;
  varying vec2 vUv;
  varying vec3 vT, vB2, vNf;
  varying vec3 vWV;
  ${SLEEVE_FN}
  void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += sleeveCurve(uv);
    mat3 M = mat3(modelMatrix);
    vT = normalize(M * vec3(1.0, 0.0, 0.0));
    vB2 = normalize(M * vec3(0.0, 1.0, 0.0));
    vNf = normalize(M * vec3(0.0, 0.0, 1.0));
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWV = cameraPosition - wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SLEEVE_FS = `
  uniform sampler2D uTex;
  uniform sampler2D uSmudge;
  uniform float uGloss;
  uniform float uOpacity;
  uniform float uSeed;
  uniform float uInspect;
  uniform float uBow, uChamf, uER, uW, uH;
  varying vec2 vUv;
  varying vec3 vT, vB2, vNf;
  varying vec3 vWV;
  ${SLEEVE_FN}
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  void main() {
    vec2 uv = clamp(vUv, 0.0008, 0.9992);
    vec4 tex = texture2D(uTex, uv);

    float d = 0.0018;
    float hx = (sleeveCurve(uv + vec2(d, 0.0)) - sleeveCurve(uv - vec2(d, 0.0))) / (2.0 * d * uW);
    float hy = (sleeveCurve(uv + vec2(0.0, d)) - sleeveCurve(uv - vec2(0.0, d))) / (2.0 * d * uH);

    // Subtle glossy heat-sealed clear-plastic sleeve ripple (very low frequency, zero cloth tooth)
    vec2 g2 = uv * vec2(3.4, 4.8) + uSeed;
    float n1 = vnoise(g2), e = 0.03;
    vec2 ripple = vec2(vnoise(g2 + vec2(e, 0.0)) - n1, vnoise(g2 + vec2(0.0, e)) - n1) / e;

    // Close-inspection procedural fingerprint oil & friction-ridge normal micro-perturbation
    float closeFactor = smoothstep(0.08, 0.95, uInspect);
    vec2 smUv = uv + vec2(fract(uSeed * 0.13) * 0.12 - 0.06, fract(uSeed * 0.29) * 0.16 - 0.08);
    vec3 sm = texture2D(uSmudge, smUv).rgb;
    float oil = sm.r * closeFactor;
    float ridges = sm.g * closeFactor;
    float smStep = 0.0025;
    float rDx = (texture2D(uSmudge, smUv + vec2(smStep, 0.0)).g - sm.g) * closeFactor;
    float rDy = (texture2D(uSmudge, smUv + vec2(0.0, smStep)).g - sm.g) * closeFactor;

    vec3 N = normalize(
      vNf
      - vT * (hx + ripple.x * 0.0014 * uGloss + rDx * 0.055 * uGloss)
      - vB2 * (hy + ripple.y * 0.0014 * uGloss + rDy * 0.055 * uGloss)
    );
    vec3 V = normalize(vWV);

    vec3 L = normalize(vec3(0.46, 0.74, 0.56));
    vec3 F = normalize(vec3(-0.42, -0.10, 0.90));
    float key = max(dot(N, L), 0.0);
    float fill = max(dot(N, F), 0.0);
    float shade = 0.78 + 0.28 * key + 0.14 * fill;
    vec3 col = tex.rgb * shade;

    // Crisp clear-coat plastic specular highlights (slightly softened where skin oil rests)
    vec3 Hv = normalize(L + V);
    vec3 Hf = normalize(F + V);
    float nh = max(dot(N, Hv), 0.0);
    float nf = max(dot(N, Hf), 0.0);
    float crispMask = 1.0 - oil * 0.44;
    col += vec3(0.95, 0.97, 1.0) * (pow(nh, 180.0) * 0.95 * crispMask * uGloss);
    col += vec3(0.86, 0.92, 1.0) * (pow(nh, 24.0) * 0.085 * uGloss);
    col += vec3(0.80, 0.88, 1.0) * (pow(nf, 64.0) * 0.11 * crispMask * uGloss);

    // Clear-coat Fresnel reflection with cool PlayStation blue rim tint
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    col += mix(vec3(0.75, 0.86, 1.0), vec3(0.25, 0.52, 1.0), 0.35) * fres * 0.12 * uGloss;

    // Fingerprint skin-oil broadened specular scatter & ridge gleam under close shelf lighting
    float oilyLobe = pow(nh, 18.0) * 0.22 + pow(nf, 14.0) * 0.14 + pow(1.0 - max(dot(N, V), 0.0), 2.2) * 0.13;
    float smudgeVis = (oil * 0.52 + ridges * 0.82) * oilyLobe * (0.45 + 0.55 * key + 0.35 * fill) * uGloss;
    col += vec3(0.78, 0.88, 1.0) * smudgeVis;

    gl_FragColor = vec4(min(col, vec3(1.0)), uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createGlossySleeveMaterial(
  tex: THREE.Texture,
  smudgeTex: THREE.Texture,
  gloss: number,
  seed: number,
  dims: { bow: number; chamf: number; chamfR: number; w: number; h: number }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTex: { value: tex },
      uSmudge: { value: smudgeTex },
      uGloss: { value: gloss },
      uOpacity: { value: 0 },
      uSeed: { value: seed },
      uInspect: { value: 0 },
      uBow: { value: dims.bow },
      uChamf: { value: dims.chamf },
      uER: { value: dims.chamfR },
      uW: { value: dims.w },
      uH: { value: dims.h },
    },
    vertexShader: SLEEVE_VS,
    fragmentShader: SLEEVE_FS,
  });
}

/* ---------- Glossy PS5 Spine Material ---------- */
const SPINE_VS = `
  uniform float uHD;
  varying vec2 vUv;
  varying vec3 vNw, vTw, vBw, vWV;
  varying float vZ;
  void main() {
    vUv = uv;
    mat3 M = mat3(modelMatrix);
    vNw = normalize(M * normal);
    vTw = normalize(M * vec3(0.0, 0.0, 1.0));
    vBw = normalize(M * vec3(0.0, 1.0, 0.0));
    vZ = position.z / max(uHD, 0.001);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWV = cameraPosition - wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SPINE_FS = `
  uniform sampler2D uTex;
  uniform float uOpacity;
  uniform float uGloss;
  varying vec2 vUv;
  varying vec3 vNw, vTw, vBw, vWV;
  varying float vZ;
  void main() {
    vec4 tex = texture2D(uTex, clamp(vUv, 0.0015, 0.9985));
    float t = clamp(vZ, -1.0, 1.0);
    float ang = 1.05 * sign(t) * pow(abs(t), 1.35);

    vec3 N = normalize(vNw * cos(ang) + vTw * sin(ang));
    vec3 V = normalize(vWV);

    vec3 L = normalize(vec3(0.46, 0.74, 0.56));
    vec3 F = normalize(vec3(-0.42, -0.10, 0.90));
    float shade = 0.76 + 0.30 * max(dot(N, L), 0.0) + 0.14 * max(dot(N, F), 0.0);
    shade *= 1.0 - 0.14 * smoothstep(0.80, 1.0, abs(t));
    vec3 col = tex.rgb * shade;

    vec3 Hv = normalize(L + V), Hf = normalize(F + V);
    float nh = max(dot(N, Hv), 0.0), nf = max(dot(N, Hf), 0.0);
    col += vec3(0.92, 0.96, 1.0) * pow(nh, 150.0) * 0.75 * uGloss;
    col += vec3(0.80, 0.90, 1.0) * pow(nh, 20.0) * 0.06 * uGloss;
    col += vec3(0.80, 0.90, 1.0) * pow(nf, 54.0) * 0.18 * uGloss;
    col += vec3(0.30, 0.56, 1.0) * pow(1.0 - max(dot(N, V), 0.0), 3.2) * 0.12 * uGloss;

    gl_FragColor = vec4(min(col, vec3(1.0)), uOpacity);
    #include <colorspace_fragment>
  }
`;

export function createSpineMaterial(
  tex: THREE.Texture,
  caseD: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTex: { value: tex },
      uOpacity: { value: 0 },
      uGloss: { value: 1.0 },
      uHD: { value: caseD * 0.5 },
    },
    vertexShader: SPINE_VS,
    fragmentShader: SPINE_FS,
  });
}

/* ---------- PlayStation Blue Polycarbonate Shell Shader ---------- */
export function createPolycarbonateMaterial(
  colHex: string,
  smudgeTex: THREE.Texture,
  gloss = 1.0,
  seed = 0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uCol: { value: new THREE.Color(colHex) },
      uSmudge: { value: smudgeTex },
      uOpacity: { value: 0 },
      uGloss: { value: gloss },
      uInspect: { value: 0 },
      uSeed: { value: seed },
    },
    vertexShader: `
      varying vec3 vP;
      varying vec3 vNw;
      varying vec3 vWV;
      varying vec2 vUv;
      void main() {
        vP = position;
        vUv = uv;
        vNw = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uCol;
      uniform sampler2D uSmudge;
      uniform float uOpacity;
      uniform float uGloss;
      uniform float uInspect;
      uniform float uSeed;
      varying vec3 vP;
      varying vec3 vNw;
      varying vec3 vWV;
      varying vec2 vUv;
      void main() {
        vec3 N = normalize(vNw);
        vec3 V = normalize(vWV);
        vec3 L = normalize(vec3(0.48, 0.72, 0.56));
        vec3 F = normalize(vec3(-0.40, -0.15, 0.90));

        float key = max(dot(N, L), 0.0);
        float fill = max(dot(N, F), 0.0);
        float shade = 0.62 + 0.44 * key + 0.22 * fill;

        // Subtle molded clam-shell seam groove along Z = 0 on outer edge
        float seam = 1.0 - 0.28 * exp(-pow(vP.z * 260.0, 2.0));
        vec3 col = uCol * shade * seam;

        // Close-inspection procedural fingerprint oil smudge on glossy blue polycarbonate
        float closeFactor = smoothstep(0.08, 0.95, uInspect);
        vec2 polyUv = vUv + vec2(fract(uSeed * 0.17) * 0.18, fract(uSeed * 0.31) * 0.18);
        vec3 sm = texture2D(uSmudge, polyUv).rgb;
        float oil = sm.r * closeFactor;
        float ridges = sm.g * closeFactor;

        // Translucent-feel cobalt rim glow + sharp glossy polycarbonate specular
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        col += vec3(0.14, 0.46, 1.0) * fres * (0.34 + 0.22 * key) * uGloss;

        vec3 Hv = normalize(L + V);
        vec3 Hf = normalize(F + V);
        float nh = max(dot(N, Hv), 0.0);
        float nf = max(dot(N, Hf), 0.0);
        float crispMask = 1.0 - oil * 0.48;
        col += vec3(0.86, 0.94, 1.0) * pow(nh, 120.0) * 0.72 * crispMask * uGloss;
        col += vec3(0.55, 0.78, 1.0) * pow(nf, 42.0) * 0.16 * crispMask * uGloss;

        // Broadened milky-blue skin-oil reflection & subtle friction ridge catchlight on blue plastic
        float oilyLobe = pow(nh, 16.0) * 0.28 + pow(nf, 12.0) * 0.18 + pow(1.0 - max(dot(N, V), 0.0), 2.0) * 0.16;
        float smudgeVis = (oil * 0.58 + ridges * 0.92) * oilyLobe * (0.50 + 0.50 * key + 0.30 * fill) * uGloss;
        col += vec3(0.52, 0.76, 1.0) * smudgeVis;

        gl_FragColor = vec4(min(col, vec3(1.0)), uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Holographic PS5 Blu-ray Disc Shader ---------- */
export function createBluRayDiscMaterial(discTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTex: { value: discTex },
      uOpacity: { value: 0 },
      uSpin: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNw;
      varying vec3 vTw;
      varying vec3 vBw;
      varying vec3 vWV;
      void main() {
        vUv = uv;
        mat3 M = mat3(modelMatrix);
        vNw = normalize(M * normal);
        vTw = normalize(M * vec3(1.0, 0.0, 0.0));
        vBw = normalize(M * vec3(0.0, 1.0, 0.0));
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uOpacity;
      uniform float uSpin;
      varying vec2 vUv;
      varying vec3 vNw;
      varying vec3 vTw;
      varying vec3 vBw;
      varying vec3 vWV;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);

        // Hard circular disc silhouette + authentic center spindle hole
        if (r > 0.992 || r < 0.172) discard;

        vec4 tex = texture2D(uTex, vUv);
        vec3 N = normalize(vNw);
        vec3 V = normalize(vWV);
        vec3 L = normalize(vec3(0.45, 0.72, 0.58));
        vec3 Hv = normalize(L + V);

        float ang = atan(p.y, p.x);

        // Metallic mirror ring (0.30..0.37), outer bevel (0.95..0.99), clear inner hub (0.17..0.30)
        float mirrorBand = smoothstep(0.285, 0.305, r) * (1.0 - smoothstep(0.362, 0.382, r));
        float outerLip = smoothstep(0.945, 0.968, r);
        float clearHub = 1.0 - smoothstep(0.275, 0.300, r);
        float printedZone = smoothstep(0.365, 0.385, r) * (1.0 - smoothstep(0.948, 0.968, r));

        // Anisotropic radial butterfly shimmer responding to viewing angle + spin
        vec3 projH = normalize(Hv - N * dot(Hv, N) + vec3(0.0001));
        float hAng = atan(dot(projH, vBw), dot(projH, vTw));
        float aniso = pow(abs(sin(ang - hAng)), 6.0);
        float anisoSharp = pow(abs(sin(ang - hAng)), 18.0);

        // Iridescent holographic diffraction rainbow
        float viewDot = max(dot(N, V), 0.0);
        float phase = (ang * 2.0 + viewDot * 5.2 + r * 3.8 + uSpin * 1.4);
        vec3 rainbow = 0.55 + 0.45 * cos(phase + vec3(0.0, 2.094, 4.188));

        float key = max(dot(N, L), 0.0);
        float baseShade = 0.80 + 0.28 * key;

        vec3 col = tex.rgb * baseShade;

        // Subtle gloss + radial metallic shimmer across printed Blu-ray label
        col += mix(vec3(0.88, 0.94, 1.0), rainbow, 0.35) * aniso * 0.16 * printedZone;
        col += vec3(1.0) * pow(max(dot(N, Hv), 0.0), 140.0) * 0.45 * printedZone;

        // Bright holographic mirror clamping ring & outer silver bevel
        vec3 mirrorCol = vec3(0.76, 0.80, 0.88) * (0.65 + 0.55 * aniso)
          + rainbow * (0.28 + 0.42 * aniso)
          + vec3(1.0) * anisoSharp * 0.55;
        col = mix(col, mirrorCol, clamp(mirrorBand + outerLip * 0.85, 0.0, 1.0));

        // Translucent polycarbonate clear inner hub ring
        vec3 hubCol = vec3(0.16, 0.38, 0.78) * 0.55 + vec3(0.75, 0.88, 1.0) * (0.25 + 0.35 * aniso);
        col = mix(col, hubCol, clearHub);

        float alpha = uOpacity * mix(1.0, 0.52, clearHub);
        float edgeAA = smoothstep(0.992, 0.980, r) * smoothstep(0.172, 0.184, r);

        gl_FragColor = vec4(min(col, vec3(1.0)), alpha * edgeAA);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Shelf Deck Reflection Shader ---------- */
export function createReflectionMaterial(coverTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTex: { value: coverTex },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying vec2 vUv;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yxz + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      void main() {
        float mappedY = mix(0.0, 0.24, 1.0 - vUv.y);
        float edge = min(
          min(smoothstep(0.0, 0.06, vUv.y), smoothstep(0.0, 0.14, 1.0 - vUv.y)),
          min(smoothstep(0.0, 0.06, vUv.x), smoothstep(0.0, 0.06, 1.0 - vUv.x))
        );
        float b = 0.004 + 0.022 * (1.0 - edge);
        vec4 col = (
          texture2D(uTex, vec2(vUv.x + b, mappedY)) +
          texture2D(uTex, vec2(vUv.x - b, mappedY)) +
          texture2D(uTex, vec2(vUv.x, mappedY + b * 0.5)) +
          texture2D(uTex, vec2(vUv.x, mappedY - b * 0.5))
        ) * 0.25;
        // Blend subtle cobalt reflection from blue bottom case rim
        vec3 tinted = mix(col.rgb, vec3(0.08, 0.34, 0.82), 0.18 * vUv.y);
        float fade = vUv.y * vUv.y * 1.55;
        float sp = hash(vUv * 220.0);
        gl_FragColor = vec4(tinted, uOpacity * fade * (1.0 - sp * 0.28) * edge);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Golden-Angle Bokeh Depth Blur Pass ---------- */
export function createBokehPassMaterial(
  rtTex: THREE.Texture,
  noiseTex: THREE.Texture,
  sampleCount: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      backgroundTexture: { value: rtTex },
      noiseTexture: { value: noiseTex },
      noiseScale: { value: 6 },
      intensity: { value: 0 },
      ignoreBlur: { value: true },
      samples: { value: sampleCount },
      resolution: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D backgroundTexture;
      uniform sampler2D noiseTexture;
      uniform float noiseScale;
      uniform float intensity;
      uniform bool ignoreBlur;
      uniform float samples;
      uniform vec2 resolution;
      varying vec2 vUv;
      const float pi = 3.14159265359;
      const float goldenAngle = pi * (3.0 - sqrt(5.0));

      vec4 goldenBlur(vec2 uv, sampler2D tex) {
        float noise = texture2D(noiseTexture, uv * noiseScale).r;
        float angle = pi + (noise - 0.5) * 2.0 * pi * 2.0;
        vec2 polar = vec2(cos(angle), sin(angle));
        vec4 sum = vec4(0.0);
        vec2 a = vec2(1024.0) * vec2(1.0, resolution.x / max(resolution.y, 1.0));
        for (int i = 1; i <= 32; i++) {
          if (float(i) > samples) break;
          float r = intensity * sqrt(float(i) / samples);
          float theta = float(i) * goldenAngle;
          vec2 off = vec2(
            polar.x * cos(theta) - polar.y * sin(theta),
            polar.y * cos(theta) + polar.x * sin(theta)
          );
          sum += texture2D(tex, uv + (off * r / a));
        }
        return sum / max(samples, 1.0);
      }

      void main() {
        gl_FragColor = texture2D(backgroundTexture, vUv);
        if (!ignoreBlur) gl_FragColor = goldenBlur(vUv, backgroundTexture);
        gl_FragColor.a = 1.0;
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ---------- Floating Showroom Dust & Glacier Blue Light-Flash Particles ---------- */
export function createShowroomDustMaterial(
  pixelRatio: number,
  reducedMotion: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uMotion: { value: reducedMotion ? 0 : 1 },
      uGlacierColor: { value: new THREE.Color('#77E7FE') },
      uBoundsY: { value: new THREE.Vector2(-1.88, 1.98) },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aFlashSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uMotion;
      uniform vec2 uBoundsY;
      varying float vFlash;
      varying float vAlpha;

      void main() {
        float t = uTime * uMotion;
        vec3 p = position;

        // Slow upward thermal drift with seamless vertical wrapping
        float spanY = max(uBoundsY.y - uBoundsY.x, 0.001);
        float yLocal = mod((p.y - uBoundsY.x) + t * 0.042 * aSpeed, spanY);
        p.y = uBoundsY.x + yLocal;

        // Gentle organic lateral & depth showroom air-current drift
        p.x += sin(t * 0.24 * aSpeed + aPhase + p.y * 0.90) * 0.14
             + cos(t * 0.11 * aSpeed + aFlashSeed * 6.2831) * 0.06;
        p.z += cos(t * 0.19 * aSpeed + aPhase * 1.30 + p.x * 0.45) * 0.11;

        // Soft fade near top and bottom bounds so wrapped motes never pop
        float yNorm = yLocal / spanY;
        float edgeFade = smoothstep(0.0, 0.15, yNorm) * smoothstep(1.0, 0.85, yNorm);

        // Asynchronous Glacier Blue light flashes as motes catch overhead showroom beams
        float fFreq = 0.55 + aFlashSeed * 0.95;
        float waveA = 0.5 + 0.5 * sin(t * fFreq + aPhase * 2.70);
        float waveB = 0.5 + 0.5 * sin(t * (fFreq * 0.41) + aFlashSeed * 19.70 + aPhase);
        float flashPeak = pow(waveA * waveB, 11.0);
        float glintBias = smoothstep(0.42, 0.98, aFlashSeed);
        vFlash = clamp(flashPeak * (0.45 + 1.45 * glintBias), 0.0, 1.0);

        // Subtle low-opacity ambient dust base, lifting briefly on Glacier Blue glint
        float breathe = 0.5 + 0.5 * sin(t * 0.60 + aPhase);
        vAlpha = edgeFade * (0.11 + 0.08 * breathe + 0.56 * vFlash);

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mvPos.z, 1.0);
        float sizePx = aSize * (1.0 + vFlash * 0.65) * uPixelRatio * (11.5 / dist);
        gl_PointSize = clamp(sizePx, 1.2 * uPixelRatio, 15.0 * uPixelRatio);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uGlacierColor;
      varying float vFlash;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;

        // Soft suspended-dust halo + optical pinpoint core
        float softDisc = pow(1.0 - d, 2.2);
        float crispCore = exp(-d * d * 9.5);

        // Subtle miniature cross-sparkle flare visible during Glacier Blue flashes
        float crossFlare = (
          exp(-abs(c.x) * 18.0) * exp(-abs(c.y) * 5.2) +
          exp(-abs(c.y) * 18.0) * exp(-abs(c.x) * 5.2)
        ) * 0.5;

        float shape = mix(
          softDisc * 0.72 + crispCore * 0.38,
          softDisc * 0.55 + crispCore * 0.88 + crossFlare * 0.46,
          vFlash
        );

        vec3 baseDust = vec3(0.76, 0.85, 0.92);
        vec3 flashTint = mix(uGlacierColor, vec3(0.92, 0.98, 1.0), crispCore * 0.52);
        vec3 col = mix(baseDust, flashTint, clamp(0.20 + vFlash * 0.80, 0.0, 1.0));

        gl_FragColor = vec4(col, shape * vAlpha * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}


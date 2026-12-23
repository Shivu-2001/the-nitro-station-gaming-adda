import * as THREE from 'three';

export interface NitroTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  titaniumMap: THREE.CanvasTexture;
  signageMap: THREE.CanvasTexture;
  particleSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createNitroTextures(maxAnisotropy: number): NitroTextureSet {
  // 1. Wet dark reflective highway & station asphalt albedo
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const aCtx = asphaltCanvas.getContext('2d')!;
  aCtx.fillStyle = '#090a0d';
  aCtx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 12 + Math.floor(Math.random() * 18);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    aCtx.fillRect(x, y, 2, 2);
  }

  // Subtle reflective wheel tracks
  const trackGradL = aCtx.createLinearGradient(130, 0, 210, 0);
  trackGradL.addColorStop(0, 'rgba(0,0,0,0)');
  trackGradL.addColorStop(0.5, 'rgba(255,255,255,0.035)');
  trackGradL.addColorStop(1, 'rgba(0,0,0,0)');
  aCtx.fillStyle = trackGradL;
  aCtx.fillRect(130, 0, 80, 512);

  const trackGradR = aCtx.createLinearGradient(302, 0, 382, 0);
  trackGradR.addColorStop(0, 'rgba(0,0,0,0)');
  trackGradR.addColorStop(0.5, 'rgba(255,255,255,0.035)');
  trackGradR.addColorStop(1, 'rgba(0,0,0,0)');
  aCtx.fillStyle = trackGradR;
  aCtx.fillRect(302, 0, 80, 512);

  // Outer electric-blue subtle lane edge lines
  aCtx.fillStyle = 'rgba(0, 168, 255, 0.35)';
  aCtx.fillRect(42, 0, 5, 512);
  aCtx.fillRect(465, 0, 5, 512);

  // Dashed center highway line
  aCtx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  aCtx.fillRect(253, 40, 6, 160);
  aCtx.fillRect(253, 296, 6, 160);

  const asphaltMap = new THREE.CanvasTexture(asphaltCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(1, 22);
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Wet asphalt roughness variation (linear space)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#383838';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 45; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const rad = 18 + Math.random() * 44;
    const g = rCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    g.addColorStop(0, 'rgba(18, 18, 18, 0.85)');
    g.addColorStop(1, 'rgba(56, 56, 56, 0)');
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }
  const asphaltRoughness = new THREE.CanvasTexture(roughCanvas);
  asphaltRoughness.wrapS = THREE.RepeatWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(2, 24);
  asphaltRoughness.anisotropy = maxAnisotropy;

  // 3. Forged / Twill Carbon Fiber texture
  const carbonCanvas = document.createElement('canvas');
  carbonCanvas.width = 128;
  carbonCanvas.height = 128;
  const cCtx = carbonCanvas.getContext('2d')!;
  cCtx.fillStyle = '#14161b';
  cCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const shift = (y / 8) % 2 === 0 ? 0 : 4;
      cCtx.fillStyle = '#20242c';
      cCtx.fillRect((x + shift) % 128, y, 4, 4);
      cCtx.fillStyle = '#0e1014';
      cCtx.fillRect((x + shift + 4) % 128, y + 4, 4, 4);
    }
  }
  const carbonMap = new THREE.CanvasTexture(carbonCanvas);
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);
  carbonMap.anisotropy = maxAnisotropy;

  // 4. Brushed dark titanium texture
  const tiCanvas = document.createElement('canvas');
  tiCanvas.width = 256;
  tiCanvas.height = 256;
  const tCtx = tiCanvas.getContext('2d')!;
  tCtx.fillStyle = '#262930';
  tCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 34 + Math.floor(Math.random() * 14);
    tCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    tCtx.fillRect(0, y, 256, 1);
  }
  const titaniumMap = new THREE.CanvasTexture(tiCanvas);
  titaniumMap.colorSpace = THREE.SRGBColorSpace;
  titaniumMap.wrapS = THREE.RepeatWrapping;
  titaniumMap.wrapT = THREE.RepeatWrapping;
  titaniumMap.repeat.set(3, 1);
  titaniumMap.anisotropy = maxAnisotropy;

  // 5. NITRO STATION architectural illuminated fascia sign
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = '#08090c';
  sCtx.fillRect(0, 0, 1024, 256);

  // Subtle top electric blue + bottom nitro orange precision bars
  const blueBar = sCtx.createLinearGradient(64, 0, 960, 0);
  blueBar.addColorStop(0, 'rgba(0, 168, 255, 0)');
  blueBar.addColorStop(0.2, '#00A8FF');
  blueBar.addColorStop(0.8, '#00A8FF');
  blueBar.addColorStop(1, 'rgba(0, 168, 255, 0)');
  sCtx.fillStyle = blueBar;
  sCtx.fillRect(64, 26, 896, 6);

  const orangeBar = sCtx.createLinearGradient(64, 0, 960, 0);
  orangeBar.addColorStop(0, 'rgba(255, 90, 31, 0)');
  orangeBar.addColorStop(0.25, '#FF5A1F');
  orangeBar.addColorStop(0.75, '#FF5A1F');
  orangeBar.addColorStop(1, 'rgba(255, 90, 31, 0)');
  sCtx.fillStyle = orangeBar;
  sCtx.fillRect(64, 224, 896, 6);

  // Crisp architectural wordmark
  sCtx.font = '800 94px "Outfit", system-ui, sans-serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.shadowColor = 'rgba(0, 168, 255, 0.55)';
  sCtx.shadowBlur = 18;
  sCtx.fillStyle = '#FFFFFF';
  sCtx.fillText('NITRO STATION', 512, 130);

  const signageMap = new THREE.CanvasTexture(signCanvas);
  signageMap.colorSpace = THREE.SRGBColorSpace;
  signageMap.anisotropy = maxAnisotropy;

  // 6. Radial soft glow particle sprite
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 64;
  pCanvas.height = 64;
  const pCtx = pCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
  pGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const particleSprite = new THREE.CanvasTexture(pCanvas);
  particleSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Ground contact shadow texture
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 256;
  csCanvas.height = 256;
  const csCtx = csCanvas.getContext('2d')!;
  const csGrad = csCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
  csGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csCanvas);

  return {
    asphaltMap,
    asphaltRoughness,
    carbonMap,
    titaniumMap,
    signageMap,
    particleSprite,
    contactShadow,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughness.dispose();
      carbonMap.dispose();
      titaniumMap.dispose();
      signageMap.dispose();
      particleSprite.dispose();
      contactShadow.dispose();
    },
  };
}

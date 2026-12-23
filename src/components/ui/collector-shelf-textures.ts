import * as THREE from 'three';
import { GameItem } from '../../../shared/types';

export const TAU = Math.PI * 2;
const DISPLAY = 'Outfit, "Plus Jakarta Sans", -apple-system, sans-serif';
const SANS = '"Plus Jakarta Sans", -apple-system, "Helvetica Neue", Arial, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCanvas(w: number, h?: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h === undefined ? w : h;
  return c;
}

function lg(
  g: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: [number, string][]
) {
  const t = g.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) t.addColorStop(s[0], s[1]);
  return t;
}

function rg(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r0: number,
  r1: number,
  stops: [number, string][]
) {
  const t = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const s of stops) t.addColorStop(s[0], s[1]);
  return t;
}

function tracked(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  track: number,
  align: 'left' | 'center' | 'right' = 'left'
) {
  let w = 0;
  for (const ch of text) w += g.measureText(ch).width + track;
  w -= track;
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const prev = g.textAlign;
  g.textAlign = 'left';
  for (const ch of text) {
    g.fillText(ch, cx, y);
    cx += g.measureText(ch).width + track;
  }
  g.textAlign = prev;
  return w;
}

function fitTracked(
  g: CanvasRenderingContext2D,
  text: string,
  w: number,
  weight: string,
  family: string,
  track: number,
  maxPx = 120
) {
  let lo = 8;
  let hi = maxPx;
  const meas = (px: number) => {
    g.font = `${weight} ${px}px ${family}`;
    let t = 0;
    for (const ch of text) t += g.measureText(ch).width + track * px;
    return t - track * px;
  };
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2;
    if (meas(m) > w) hi = m;
    else lo = m;
  }
  g.font = `${weight} ${lo}px ${family}`;
  return lo;
}

export interface PS5CaseTheme {
  shellBlue: string;
  interiorBlue: string;
  spineBg: string;
  accentHex: string;
  platformLabel: string;
  platformShort: string;
  headerRightTag: string;
  hardwareSpec: string;
  editionCode: string;
}

const EDITION_NUMS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'];

export function getCaseTheme(game: GameItem, index: number): PS5CaseTheme {
  const exp = game.experience === 'racing' ? 'racing' : game.experience === 'vr' ? 'vr' : 'ps5';
  const shellBlue = '#0046B8';
  const interiorBlue = '#002E7D';
  const spineBg = exp === 'racing' ? '#16110E' : exp === 'vr' ? '#0C1820' : '#003791';
  const accentHex = exp === 'racing' ? '#F15419' : exp === 'vr' ? '#77E7FE' : '#F15419';
  const platformLabel =
    exp === 'racing' ? 'RACING SIMULATOR' : exp === 'vr' ? 'VR GAMING ARENA' : 'PLAYSTATION 5';
  const platformShort = exp === 'racing' ? 'SIM RIG' : exp === 'vr' ? 'VR' : 'PS5';
  const headerRightTag =
    exp === 'racing' ? 'SIM RIG' : exp === 'vr' ? 'VR READY' : 'ULTRA HD BLU-RAY';
  const hardwareSpec =
    exp === 'racing'
      ? 'FORCE-FEEDBACK COCKPIT · 4K 120HZ'
      : exp === 'vr'
        ? 'ROOM-SCALE VR HEADSET · 6DOF TRACKING'
        : 'DUALSENSE HAPTICS · 4K HDR 120HZ';

  return {
    shellBlue,
    interiorBlue,
    spineBg,
    accentHex,
    platformLabel,
    platformShort,
    headerRightTag,
    hardwareSpec,
    editionCode: `DISC ${EDITION_NUMS[index % EDITION_NUMS.length] || String(index + 1)}`,
  };
}

function splitGameTitle(name: string): [string, string] {
  const clean = name.trim().toUpperCase();
  if (clean.length <= 14) return [clean, ''];
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 2 && colonIdx < clean.length - 2) {
    return [clean.slice(0, colonIdx).trim(), clean.slice(colonIdx + 1).trim()];
  }
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean, ''];
  let bestSplit = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

/**
 * Loads game cover artwork safely with CORS so WebGL textures never taint.
 * Falls back cleanly to bespoke procedural PS5 cover art if blocked or timed out.
 */
export function loadGameArtwork(
  games: GameItem[]
): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  return Promise.all(
    games.map(
      (game) =>
        new Promise<void>((resolve) => {
          if (!game.image) {
            resolve();
            return;
          }
          let settled = false;
          const finish = (img?: HTMLImageElement) => {
            if (settled) return;
            settled = true;
            if (img && img.naturalWidth > 0) {
              map.set(game.id, img);
            }
            resolve();
          };
          const timer = window.setTimeout(() => finish(), 3500);
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.referrerPolicy = 'no-referrer';
          im.onload = () => {
            window.clearTimeout(timer);
            finish(im);
          };
          im.onerror = () => {
            window.clearTimeout(timer);
            finish();
          };
          im.src = game.image;
        })
    )
  ).then(() => map);
}

/**
 * Draws a crisp geometric PS-inspired icon glyph next to the PS5 wordmark
 */
function drawPSMark(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  // Geometric stylized P-stem + angled base wave inspired by PlayStation header lockup
  g.beginPath();
  g.roundRect(-size * 0.14, -size * 0.44, size * 0.24, size * 0.88, size * 0.04);
  g.fill();

  g.beginPath();
  g.moveTo(size * 0.10, -size * 0.42);
  g.quadraticCurveTo(size * 0.56, -size * 0.38, size * 0.50, -size * 0.02);
  g.quadraticCurveTo(size * 0.46, size * 0.16, size * 0.10, size * 0.12);
  g.lineTo(size * 0.10, -size * 0.06);
  g.quadraticCurveTo(size * 0.28, -size * 0.04, size * 0.29, -size * 0.15);
  g.quadraticCurveTo(size * 0.30, -size * 0.25, size * 0.10, -size * 0.25);
  g.closePath();
  g.fill();

  // Horizontal angled console sweep beneath
  g.beginPath();
  g.moveTo(-size * 0.52, size * 0.26);
  g.lineTo(-size * 0.18, size * 0.15);
  g.lineTo(-size * 0.18, size * 0.33);
  g.lineTo(-size * 0.44, size * 0.42);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(size * 0.16, size * 0.20);
  g.lineTo(size * 0.54, size * 0.11);
  g.lineTo(size * 0.58, size * 0.27);
  g.lineTo(size * 0.16, size * 0.37);
  g.closePath();
  g.fill();
  g.restore();
}

/* ---------- Authentic PS5 Blu-ray Front Cover ---------- */
export function paintPS5Cover(
  game: GameItem,
  index: number,
  img: HTMLImageElement | undefined,
  W: number,
  H: number
): HTMLCanvasElement {
  const theme = getCaseTheme(game, index);
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;

  const headerH = Math.round(H * 0.104);
  const blueRuleH = Math.max(4, Math.round(H * 0.011));
  const artY = headerH + blueRuleH;
  const artH = H - artY;

  // 1. Full-bleed game artwork below the PS5 header bar
  g.save();
  g.beginPath();
  g.rect(0, artY, W, artH);
  g.clip();

  if (img && img.naturalWidth > 0) {
    const k = Math.max(W / img.naturalWidth, artH / img.naturalHeight);
    const dw = img.naturalWidth * k;
    const dh = img.naturalHeight * k;
    g.drawImage(img, (W - dw) / 2, artY + (artH - dh) / 2, dw, dh);
  } else {
    g.fillStyle = '#0A0D14';
    g.fillRect(0, artY, W, artH);
    g.fillStyle = rg(g, W * 0.5, artY + artH * 0.45, W * 0.05, W * 0.9, [
      [0, theme.accentHex],
      [0.58, '#101829'],
      [1, '#080A0F'],
    ]);
    g.fillRect(0, artY, W, artH);
    g.strokeStyle = 'rgba(245,247,250,0.14)';
    g.lineWidth = W * 0.005;
    g.beginPath();
    g.arc(W * 0.5, artY + artH * 0.42, W * 0.28, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(W * 0.5, artY + artH * 0.42, W * 0.17, 0, TAU);
    g.stroke();
  }

  // Subtle top lip shadow under the blue bar
  g.fillStyle = lg(g, 0, artY, 0, artY + H * 0.05, [
    [0, 'rgba(0,0,0,0.45)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  g.fillRect(0, artY, W, H * 0.05);

  // Calibrated bottom cinematic vignette so retail title & Nitro Station seal read crisply
  g.fillStyle = lg(g, 0, H * 0.58, 0, H, [
    [0, 'rgba(8,10,14,0)'],
    [0.42, 'rgba(8,10,14,0.48)'],
    [0.78, 'rgba(8,10,14,0.86)'],
    [1, 'rgba(8,10,14,0.95)'],
  ]);
  g.fillRect(0, H * 0.58, W, H * 0.42);
  g.restore();

  // 2. Classic White PS5 Header Bar
  g.fillStyle = lg(g, 0, 0, 0, headerH, [
    [0, '#FFFFFF'],
    [0.72, '#F4F6FA'],
    [1, '#E6EAF2'],
  ]);
  g.fillRect(0, 0, W, headerH);

  // PlayStation-style emblem + bold PS5 wordmark
  drawPSMark(g, W * 0.095, headerH * 0.52, headerH * 0.54, '#0B0D12');

  g.fillStyle = '#0B0D12';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(headerH * 0.52)}px ${DISPLAY}`;
  tracked(g, 'PS5', W * 0.155, headerH * 0.54, headerH * 0.035, 'left');

  // Right side edition indicator on white PS5 header
  if (game.experience === 'racing' || game.experience === 'vr') {
    const tagText = theme.headerRightTag;
    g.font = `700 ${Math.round(headerH * 0.22)}px ${MONO}`;
    const tagW = g.measureText(tagText).width + W * 0.05;
    const tagH = headerH * 0.44;
    const tx = W * 0.945 - tagW;
    const ty = (headerH - tagH) / 2;
    g.fillStyle = theme.accentHex;
    g.beginPath();
    g.roundRect(tx, ty, tagW, tagH, tagH * 0.22);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.textAlign = 'center';
    g.fillText(tagText, tx + tagW / 2, ty + tagH * 0.54);
  } else {
    g.fillStyle = '#4B5565';
    g.textAlign = 'right';
    g.font = `600 ${Math.round(headerH * 0.19)}px ${MONO}`;
    tracked(g, 'ULTRA HD BLU-RAY', W * 0.948, headerH * 0.54, headerH * 0.015, 'right');
  }

  // 3. Signature PlayStation Cobalt Blue Divider Strip
  g.fillStyle = lg(g, 0, headerH, W, headerH, [
    [0, '#003791'],
    [0.5, '#0A5BFF'],
    [1, '#003791'],
  ]);
  g.fillRect(0, headerH, W, blueRuleH);

  // 4. Bottom Retail Title Lockup & Metadata
  const [t1, t2] = splitGameTitle(game.name);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.shadowColor = 'rgba(0,0,0,0.72)';
  g.shadowBlur = W * 0.028;
  g.shadowOffsetY = W * 0.008;

  if (t2) {
    const s1 = fitTracked(g, t1, W * 0.84, '800', DISPLAY, 0.04, Math.round(W * 0.095));
    g.fillStyle = '#F7F9FC';
    tracked(g, t1, W * 0.5, H * 0.775, s1 * 0.04, 'center');
    const s2 = fitTracked(g, t2, W * 0.84, '800', DISPLAY, 0.04, Math.round(W * 0.088));
    g.fillStyle = '#F7F9FC';
    tracked(g, t2, W * 0.5, H * 0.775 + s2 * 1.04, s2 * 0.04, 'center');
  } else {
    const s1 = fitTracked(g, t1, W * 0.86, '800', DISPLAY, 0.04, Math.round(W * 0.102));
    g.fillStyle = '#F7F9FC';
    tracked(g, t1, W * 0.5, H * 0.822, s1 * 0.04, 'center');
  }

  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;

  // Genre & local players subline
  const playersLine =
    game.maxLocalPlayers > 1 ? `1–${game.maxLocalPlayers} PLAYERS` : '1 PLAYER';
  const metaLine = `${(game.genre || 'FEATURED').toUpperCase()}  ·  ${playersLine}`;
  g.fillStyle = 'rgba(224,232,245,0.84)';
  g.font = `600 ${Math.round(W * 0.024)}px ${MONO}`;
  tracked(g, metaLine, W * 0.5, H * 0.888, W * 0.024 * 0.12, 'center');

  // Bottom retail bar: Left rating-style NS box + Right Nitro Station imprint
  const bx = W * 0.06;
  const by = H * 0.916;
  const bw = W * 0.118;
  const bh = H * 0.056;
  g.fillStyle = '#F5F7FA';
  g.fillRect(bx, by, bw, bh);
  g.fillStyle = '#0B0D12';
  g.fillRect(bx + 2, by + 2, bw - 4, bh * 0.34);
  g.fillStyle = '#FFFFFF';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(W * 0.015)}px ${MONO}`;
  g.fillText('NITRO', bx + bw / 2, by + bh * 0.20);
  g.fillStyle = '#0B0D12';
  g.font = `800 ${Math.round(W * 0.030)}px ${DISPLAY}`;
  g.fillText('NS', bx + bw / 2, by + bh * 0.68);

  // Right side subtle studio / 4K HDR label
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(245,247,250,0.92)';
  g.font = `700 ${Math.round(W * 0.023)}px ${DISPLAY}`;
  tracked(g, 'THE NITRO STATION', W * 0.94, H * 0.945, W * 0.023 * 0.18, 'right');
  g.fillStyle = 'rgba(161,168,181,0.85)';
  g.font = `600 ${Math.round(W * 0.017)}px ${MONO}`;
  tracked(g, 'HUBLI LOUNGE EDITION · 4K HDR', W * 0.94, H * 0.968, W * 0.017 * 0.1, 'right');

  return c;
}

/* ---------- Authentic PS5 Retail Spine ---------- */
export function paintPS5Spine(
  game: GameItem,
  index: number,
  W: number,
  H: number
): HTMLCanvasElement {
  const theme = getCaseTheme(game, index);
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;

  // Deep PlayStation blue / cobalt spine body
  g.fillStyle = lg(g, 0, 0, W, 0, [
    [0, '#00286B'],
    [0.5, theme.spineBg],
    [1, '#002460'],
  ]);
  g.fillRect(0, 0, W, H);

  // Classic White PS5 Top Cap matching the front cover header height
  const capH = Math.round(H * 0.104);
  g.fillStyle = '#F5F7FA';
  g.fillRect(0, 0, W, capH);

  g.fillStyle = '#0B0D12';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(W * 0.34)}px ${DISPLAY}`;
  g.fillText('PS5', W * 0.5, capH * 0.54);

  // Cobalt divider rule under white cap
  g.fillStyle = '#0A5BFF';
  g.fillRect(0, capH, W, Math.max(3, Math.round(H * 0.011)));

  // Vertical crisp white title along the spine
  g.save();
  g.translate(W * 0.52, H * 0.155);
  g.rotate(Math.PI / 2);
  g.fillStyle = '#F5F7FA';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const titleUpper = game.name.toUpperCase();
  const ts = fitTracked(g, titleUpper, H * 0.62, '700', DISPLAY, 0.06, Math.round(W * 0.46));
  tracked(g, titleUpper, 0, 0, ts * 0.06, 'left');
  g.restore();

  // Bottom Nitro Station badge & catalog code
  g.fillStyle = 'rgba(245,247,250,0.4)';
  g.fillRect(W * 0.22, H * 0.87, W * 0.56, Math.max(2, H * 0.002));

  g.fillStyle = '#F5F7FA';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(W * 0.30)}px ${DISPLAY}`;
  g.fillText('NS', W * 0.5, H * 0.916);

  g.fillStyle = 'rgba(200,214,240,0.75)';
  g.font = `600 ${Math.round(W * 0.17)}px ${MONO}`;
  g.fillText(theme.platformShort, W * 0.5, H * 0.958);

  return c;
}

/* ---------- Authentic PS5 Retail Back Cover ---------- */
export function paintPS5Back(
  game: GameItem,
  index: number,
  img: HTMLImageElement | undefined,
  W: number,
  H: number
): HTMLCanvasElement {
  const theme = getCaseTheme(game, index);
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;
  const r = mulberry((game.id.length + index + 1) * 911 + 19);

  // Deep obsidian-cobalt gradient back plate
  g.fillStyle = lg(g, 0, 0, 0, H, [
    [0, '#0D1320'],
    [0.55, '#0A0E17'],
    [1, '#080A10'],
  ]);
  g.fillRect(0, 0, W, H);

  // Top PlayStation Blue technical header bar
  const bandH = Math.round(H * 0.082);
  g.fillStyle = lg(g, 0, 0, W, 0, [
    [0, '#003791'],
    [0.5, '#0046B8'],
    [1, '#002F7D'],
  ]);
  g.fillRect(0, 0, W, bandH);
  g.fillStyle = '#F5F7FA';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(bandH * 0.38)}px ${DISPLAY}`;
  tracked(g, 'PS5', W * 0.08, bandH * 0.52, W * 0.005, 'left');
  g.font = `600 ${Math.round(bandH * 0.22)}px ${MONO}`;
  g.fillStyle = 'rgba(235,242,255,0.88)';
  tracked(
    g,
    `${theme.platformLabel} · LOUNGE EDITION`,
    W * 0.24,
    bandH * 0.53,
    W * 0.003,
    'left'
  );

  // Three crisp gameplay artwork thumbnails
  const crops: [number, number, number][] = [
    [0.05, 0.08, 0.44],
    [0.28, 0.26, 0.44],
    [0.50, 0.46, 0.44],
  ];
  for (let i = 0; i < 3; i++) {
    const x = W * (0.08 + i * 0.29);
    const y = H * 0.118;
    const w = W * 0.26;
    const h = w * 0.86;
    g.save();
    g.fillStyle = '#141B2B';
    g.fillRect(x, y, w, h);
    if (img && img.naturalWidth > 0) {
      const cw = img.naturalWidth * crops[i][2];
      const ch = Math.min(img.naturalHeight, cw * (h / w));
      const sx = Math.max(0, Math.min(img.naturalWidth - cw, img.naturalWidth * crops[i][0]));
      const sy = Math.max(0, Math.min(img.naturalHeight - ch, img.naturalHeight * crops[i][1]));
      g.drawImage(img, sx, sy, cw, ch, x, y, w, h);
    } else {
      g.fillStyle = lg(g, x, y, x + w, y + h, [
        [0, theme.accentHex],
        [1, '#0C1220'],
      ]);
      g.fillRect(x, y, w, h);
    }
    g.strokeStyle = 'rgba(255,255,255,0.20)';
    g.lineWidth = Math.max(1.5, W * 0.003);
    g.strokeRect(x, y, w, h);
    g.restore();
  }

  // Title + Synopsis
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#F5F7FA';
  g.font = `800 ${Math.round(W * 0.048)}px ${DISPLAY}`;
  g.fillText(game.name, W * 0.08, H * 0.365, W * 0.84);

  g.fillStyle = '#3B82F6';
  g.fillRect(W * 0.08, H * 0.382, W * 0.16, Math.max(2, H * 0.003));

  g.font = `400 ${Math.round(W * 0.027)}px ${SANS}`;
  g.fillStyle = 'rgba(220,228,242,0.86)';
  const desc =
    game.description ||
    `Play ${game.name} on dedicated high-refresh setups at The Nitro Station, Hubli.`;
  const words = desc.split(/\s+/);
  let line = '';
  let y = H * 0.43;
  const maxLines = 5;
  let lineCount = 0;
  for (const w0 of words) {
    const t = line ? `${line} ${w0}` : w0;
    if (g.measureText(t).width > W * 0.84) {
      g.fillText(line, W * 0.08, y);
      line = w0;
      y += W * 0.044;
      lineCount++;
      if (lineCount >= maxLines - 1) break;
    } else {
      line = t;
    }
  }
  if (line) g.fillText(line, W * 0.08, y);

  // PlayStation Technical Spec Grid Box
  const specY = H * 0.625;
  const specH = H * 0.128;
  g.fillStyle = 'rgba(255,255,255,0.04)';
  g.fillRect(W * 0.08, specY, W * 0.84, specH);
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = Math.max(1.5, W * 0.0025);
  g.strokeRect(W * 0.08, specY, W * 0.84, specH);

  const cols = [
    { label: 'PLAYERS', value: game.maxLocalPlayers > 1 ? `1–${game.maxLocalPlayers} LOCAL` : '1 PLAYER' },
    { label: 'GENRE', value: (game.genre || 'ACTION').toUpperCase().slice(0, 12) },
    { label: 'OUTPUT', value: '4K · 120HZ' },
  ];
  cols.forEach((col, ci) => {
    const cx = W * 0.08 + (W * 0.84 * ci) / 3;
    const cw = (W * 0.84) / 3;
    if (ci > 0) {
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.beginPath();
      g.moveTo(cx, specY + specH * 0.15);
      g.lineTo(cx, specY + specH * 0.85);
      g.stroke();
    }
    g.textAlign = 'center';
    g.fillStyle = 'rgba(161,168,181,0.78)';
    g.font = `600 ${Math.round(W * 0.018)}px ${MONO}`;
    g.fillText(col.label, cx + cw / 2, specY + specH * 0.36);
    g.fillStyle = '#F5F7FA';
    g.font = `700 ${Math.round(W * 0.024)}px ${DISPLAY}`;
    g.fillText(col.value, cx + cw / 2, specY + specH * 0.72);
  });

  // Hardware feature strip
  g.textAlign = 'left';
  g.fillStyle = 'rgba(161,168,181,0.82)';
  g.font = `600 ${Math.round(W * 0.018)}px ${MONO}`;
  g.fillText(theme.hardwareSpec, W * 0.08, H * 0.788);

  // Bottom Nitro Station roundel + barcode
  g.save();
  g.translate(W * 0.135, H * 0.88);
  g.strokeStyle = 'rgba(245,247,250,0.55)';
  g.lineWidth = W * 0.0035;
  g.beginPath();
  g.arc(0, 0, W * 0.052, 0, TAU);
  g.stroke();
  g.fillStyle = '#F5F7FA';
  g.font = `800 ${Math.round(W * 0.032)}px ${DISPLAY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('NS', 0, W * 0.002);
  g.restore();

  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#F5F7FA';
  g.font = `700 ${Math.round(W * 0.022)}px ${DISPLAY}`;
  tracked(g, 'THE NITRO STATION', W * 0.21, H * 0.868, W * 0.004, 'left');
  g.fillStyle = 'rgba(161,168,181,0.78)';
  g.font = `500 ${Math.round(W * 0.018)}px ${SANS}`;
  g.fillText(`Hubli · ${theme.editionCode}`, W * 0.21, H * 0.896);

  // Authentic white retail barcode
  const bx = W * 0.62;
  const by = H * 0.835;
  const bw = W * 0.30;
  const bh = H * 0.090;
  g.fillStyle = '#F5F7FA';
  g.fillRect(bx, by, bw, bh);
  g.fillStyle = '#0B0D12';
  let px = bx + bw * 0.06;
  while (px < bx + bw * 0.94) {
    const bwBar = W * (0.0022 + (r() < 0.3 ? 0.006 : 0.0022) * r() * 2.8);
    g.fillRect(px, by + bh * 0.11, bwBar, bh * 0.64);
    px += bwBar + W * (0.002 + r() * 0.004);
  }
  g.font = `600 ${Math.round(W * 0.015)}px ${MONO}`;
  g.textAlign = 'center';
  g.fillText(`PPSA-NS-${1040 + index * 137}`, bx + bw / 2, by + bh * 0.92);

  return c;
}

/* ---------- Interior Left Session Guide Insert Card ---------- */
export function paintPS5Insert(
  game: GameItem,
  index: number,
  W: number,
  H: number
): HTMLCanvasElement {
  const theme = getCaseTheme(game, index);
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;

  // Deep PlayStation blue interior tray background visible around the paper booklet
  g.fillStyle = '#002B75';
  g.fillRect(0, 0, W, H);

  // Printed quick-start leaflet tucked inside left clips
  const padX = W * 0.065;
  const padY = H * 0.048;
  const cardW = W - padX * 2;
  const cardH = H - padY * 2;

  g.fillStyle = lg(g, padX, padY, padX + cardW, padY + cardH, [
    [0, '#131722'],
    [1, '#0B0E15'],
  ]);
  g.fillRect(padX, padY, cardW, cardH);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = Math.max(2, W * 0.004);
  g.strokeRect(padX, padY, cardW, cardH);

  // Top white PS5 leaflet header
  const stripH = cardH * 0.092;
  g.fillStyle = '#F5F7FA';
  g.fillRect(padX, padY, cardW, stripH);
  g.fillStyle = '#0046B8';
  g.fillRect(padX, padY + stripH, cardW, Math.max(3, cardH * 0.008));

  g.fillStyle = '#0B0D12';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(stripH * 0.44)}px ${DISPLAY}`;
  g.fillText('PS5', padX + cardW * 0.07, padY + stripH * 0.52);

  g.fillStyle = '#4B5565';
  g.textAlign = 'right';
  g.font = `700 ${Math.round(stripH * 0.24)}px ${MONO}`;
  g.fillText('SESSION INSERT', padX + cardW * 0.93, padY + stripH * 0.52);

  // Game title & quick lounge specs
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#E11D2E';
  g.font = `700 ${Math.round(W * 0.025)}px ${MONO}`;
  tracked(g, 'THE NITRO STATION · HUBLI', padX + cardW * 0.07, padY + cardH * 0.18, W * 0.003, 'left');

  g.fillStyle = '#F5F7FA';
  g.font = `800 ${Math.round(W * 0.056)}px ${DISPLAY}`;
  g.fillText(game.name, padX + cardW * 0.07, padY + cardH * 0.255, cardW * 0.86);

  // Subtle horizontal hairline
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(padX + cardW * 0.07, padY + cardH * 0.285, cardW * 0.86, 2);

  const items: [string, string][] = [
    ['SETUP', theme.platformLabel],
    ['GENRE', (game.genre || 'Featured Title').toUpperCase()],
    ['LOCAL PLAY', game.maxLocalPlayers > 1 ? `Up to ${game.maxLocalPlayers} Players` : 'Single Player'],
    ['HARDWARE', theme.hardwareSpec],
  ];

  items.forEach(([k, v], idx) => {
    const iy = padY + cardH * (0.36 + idx * 0.115);
    g.fillStyle = 'rgba(161,168,181,0.72)';
    g.font = `600 ${Math.round(W * 0.021)}px ${MONO}`;
    g.fillText(k, padX + cardW * 0.07, iy);
    g.fillStyle = '#F5F7FA';
    g.font = `600 ${Math.round(W * 0.028)}px ${SANS}`;
    g.fillText(v, padX + cardW * 0.07, iy + W * 0.044, cardW * 0.86);
  });

  // Footer booking reminder box
  const footY = padY + cardH * 0.82;
  g.fillStyle = 'rgba(225,29,46,0.14)';
  g.fillRect(padX + cardW * 0.07, footY, cardW * 0.86, cardH * 0.11);
  g.strokeStyle = 'rgba(225,29,46,0.45)';
  g.lineWidth = 2;
  g.strokeRect(padX + cardW * 0.07, footY, cardW * 0.86, cardH * 0.11);
  g.fillStyle = '#F5F7FA';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(W * 0.025)}px ${DISPLAY}`;
  g.fillText('READY TO PLAY · BOOK YOUR SLOT', padX + cardW * 0.5, footY + cardH * 0.055);

  // Two molded PlayStation Blue plastic booklet clips on the right edge
  g.fillStyle = '#0046B8';
  const clipW = W * 0.075;
  const clipH = H * 0.09;
  g.beginPath();
  g.roundRect(W - clipW - W * 0.015, H * 0.22, clipW, clipH, W * 0.015);
  g.roundRect(W - clipW - W * 0.015, H * 0.69, clipW, clipH, W * 0.015);
  g.fill();
  g.strokeStyle = 'rgba(120,180,255,0.45)';
  g.lineWidth = 2;
  g.stroke();

  return c;
}

/* ---------- Circular PS5 Blu-ray Game Disc Label ---------- */
export function paintBluRayDisc(
  game: GameItem,
  index: number,
  img: HTMLImageElement | undefined,
  px: number
): HTMLCanvasElement {
  const theme = getCaseTheme(game, index);
  const c = createCanvas(px, px);
  const g = c.getContext('2d')!;
  const cx = px / 2;
  const cy = px / 2;
  const R = px * 0.49;

  // Clip to disc outer circle
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.clip();

  // 1. Full-bleed game artwork printed onto the Blu-ray disc surface
  if (img && img.naturalWidth > 0) {
    const k = Math.max(px / img.naturalWidth, px / img.naturalHeight);
    const dw = img.naturalWidth * k;
    const dh = img.naturalHeight * k;
    g.drawImage(img, (px - dw) / 2, (px - dh) / 2, dw, dh);
  } else {
    g.fillStyle = rg(g, cx, cy, R * 0.2, R, [
      [0, theme.accentHex],
      [0.65, '#0F1B33'],
      [1, '#070B14'],
    ]);
    g.fillRect(0, 0, px, px);
  }

  // Subtle concentric radial vignette so top title & bottom PS5 badge read cleanly
  g.fillStyle = rg(g, cx, cy, R * 0.34, R, [
    [0, 'rgba(6,10,18,0.45)'],
    [0.52, 'rgba(6,10,18,0.18)'],
    [0.86, 'rgba(6,10,18,0.58)'],
    [1, 'rgba(6,10,18,0.82)'],
  ]);
  g.fillRect(0, 0, px, px);

  // Bottom authentic white-and-blue PS5 Blu-ray arc band
  g.fillStyle = lg(g, 0, cy + R * 0.44, 0, cy + R, [
    [0, 'rgba(0,55,145,0.92)'],
    [0.35, 'rgba(0,70,184,0.96)'],
    [1, 'rgba(245,247,250,0.98)'],
  ]);
  g.fillRect(0, cy + R * 0.48, px, R * 0.54);

  // Crisp white lower band for PS5 emblem
  g.fillStyle = '#F5F7FA';
  g.fillRect(0, cy + R * 0.60, px, R * 0.42);
  g.fillStyle = '#0A5BFF';
  g.fillRect(0, cy + R * 0.585, px, R * 0.028);

  // PS5 wordmark on bottom disc face
  g.fillStyle = '#0B0D12';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.round(px * 0.072)}px ${DISPLAY}`;
  tracked(g, 'PS5', cx, cy + R * 0.72, px * 0.008, 'center');

  g.fillStyle = '#3B4557';
  g.font = `700 ${Math.round(px * 0.022)}px ${MONO}`;
  tracked(g, 'ULTRA HD BLU-RAY', cx, cy + R * 0.84, px * 0.004, 'center');

  // Top game title label above center hub
  g.fillStyle = 'rgba(8,11,18,0.68)';
  g.fillRect(0, cy - R * 0.82, px, R * 0.30);

  g.fillStyle = '#F7F9FC';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const titleUpper = game.name.toUpperCase();
  const ts = fitTracked(g, titleUpper, px * 0.56, '800', DISPLAY, 0.04, Math.round(px * 0.056));
  tracked(g, titleUpper, cx, cy - R * 0.67, ts * 0.04, 'center');

  g.fillStyle = 'rgba(200,214,240,0.86)';
  g.font = `600 ${Math.round(px * 0.022)}px ${MONO}`;
  tracked(g, 'THE NITRO STATION', cx, cy - R * 0.55, px * 0.004, 'center');

  // Outer fine silver copyright ring
  g.strokeStyle = 'rgba(230,238,255,0.52)';
  g.lineWidth = px * 0.008;
  g.beginPath();
  g.arc(cx, cy, R * 0.955, 0, TAU);
  g.stroke();

  // Inner metallic stacking ring
  g.strokeStyle = 'rgba(220,230,248,0.75)';
  g.lineWidth = px * 0.012;
  g.beginPath();
  g.arc(cx, cy, R * 0.36, 0, TAU);
  g.stroke();

  g.restore();
  return c;
}

/* ---------- Brushed Dark-Anodized Metal Shelf Texture ---------- */
export function brushedMetalTexture(px: number): THREE.CanvasTexture {
  const W = px;
  const Hh = Math.round(px * 0.5);
  const c = createCanvas(W, Hh);
  const g = c.getContext('2d')!;
  const r = mulberry(1408);

  // Deep anodized titanium-graphite base
  g.fillStyle = '#181C24';
  g.fillRect(0, 0, W, Hh);

  // Subtle horizontal brushed-aluminum tonal bands
  for (let i = 0; i < 18; i++) {
    const shade = r() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${shade},${shade + (shade ? 0 : 4)},${shade + (shade ? 0 : 12)},${0.015 + r() * 0.025})`;
    g.fillRect(0, r() * Hh, W, Hh * (0.02 + r() * 0.08));
  }

  // Fine horizontal micro-brushed striations
  for (let i = 0; i < 680; i++) {
    const y = r() * Hh;
    const bright = r() < 0.45;
    g.strokeStyle = bright
      ? `rgba(195,210,235,${0.03 + r() * 0.07})`
      : `rgba(5,7,11,${0.12 + r() * 0.22})`;
    g.lineWidth = 0.6 + r() * 1.1;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y + (r() - 0.5) * 1.5);
    g.stroke();
  }

  // Micro metallic sparkle grain
  for (let i = 0; i < 3600; i++) {
    const bright = r() < 0.4;
    g.fillStyle = bright
      ? `rgba(210,224,248,${0.03 + r() * 0.06})`
      : `rgba(4,6,10,${0.08 + r() * 0.14})`;
    g.fillRect(r() * W, r() * Hh, 2 + r() * 12, 1);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* ---------- Dark Obsidian Architectural Studio Wall ---------- */
export const WALL_BOUNDS = { x0: -9.15, x1: 9.15, y0: -9.67, y1: 8.63 };

export function matteWallTexture(px: number): THREE.CanvasTexture {
  const c = createCanvas(px, px);
  const g = c.getContext('2d')!;
  const r = mulberry(4049);

  g.fillStyle = '#808080';
  g.fillRect(0, 0, px, px);

  // Subtle architectural matte plaster clouds
  for (let i = 0; i < 48; i++) {
    const v = r() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.012 + r() * 0.025})`;
    g.beginPath();
    g.ellipse(
      r() * px,
      r() * px,
      px * (0.06 + r() * 0.26),
      px * (0.05 + r() * 0.22),
      r() * TAU,
      0,
      TAU
    );
    g.fill();
  }

  const img = g.getImageData(0, 0, px, px);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 22;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

export function darkWallTexture(
  px: number,
  shelfTops: readonly [number, number],
  plankThick: number
): THREE.CanvasTexture {
  const c = createCanvas(px, px);
  const g = c.getContext('2d')!;
  const Ww = WALL_BOUNDS.x1 - WALL_BOUNDS.x0;
  const Hh = WALL_BOUNDS.y1 - WALL_BOUNDS.y0;
  const img = g.createImageData(px, px);
  const d = img.data;
  const PT = shelfTops;
  const PB = [shelfTops[0] - plankThick, shelfTops[1] - plankThick];
  const r = mulberry(11);

  for (let j = 0; j < px; j++) {
    const y = WALL_BOUNDS.y1 - ((j + 0.5) / px) * Hh;
    for (let i = 0; i < px; i++) {
      const x = WALL_BOUNDS.x0 + ((i + 0.5) / px) * Ww;

      // Deep Obsidian base with calibrated architectural showroom spotlights above both shelf bays
      const ax = x / 4.2;
      const ay = (y - 0.35) / 3.4;
      const spot = Math.exp(-(ax * ax * 0.55 + ay * ay * 0.38));
      let L = 12 + 24 * spot;

      // Soft warm-cool LED strip bounce just above each shelf deck
      const inPlank = 1 - smooth((Math.abs(x) - 3.34) / 1.4);
      for (const pt of PT) {
        const dy = y - pt;
        if (dy >= 0 && dy < 1.9) {
          L += 16 * Math.pow(1 - dy / 1.9, 2.4) * inPlank;
        }
      }

      // Subtle under-shelf shadow falloff
      for (const pb of PB) {
        const dy = pb - y;
        if (dy > 0 && dy < 1.6) {
          L *= 1 - 0.52 * Math.pow(1 - dy / 1.6, 2.2) * inPlank;
        }
      }

      // Vertical upright shadows
      for (const ux of [-3.4, 3.4]) {
        const dx = x - ux;
        const s = Math.exp(-Math.pow((dx + (ux < 0 ? 0.24 : -0.08)) / 0.38, 2));
        const band = smooth((y + 3.4) / 1.4) * (1 - smooth((y - 1.9) / 1.5));
        L *= 1 - 0.42 * s * band;
      }

      const o = (j * px + i) * 4;
      const n = (r() - 0.5) * 2.4;
      // Subtle dual-tone showroom wall grazing light: Blaze Orange upper-left, Glacier Blue right/bay bounce
      const warmSpot = Math.exp(-Math.pow((x + 2.6) / 3.4, 2) - Math.pow((y - 1.35) / 2.6, 2));
      const coolSpot = Math.exp(-Math.pow((x - 2.6) / 3.6, 2) - Math.pow((y + 0.65) / 2.8, 2));
      // Deep Obsidian base (#0C0C0A) with restrained orange & glacier blue architectural illumination
      const rCh = (L + n) * 0.98 + warmSpot * 22 + coolSpot * 2;
      const gCh = (L + n) * 0.96 + warmSpot * 7.5 + coolSpot * 13;
      const bCh = (L + n) * 0.90 + warmSpot * 2.5 + coolSpot * 18;
      d[o] = clamp(rCh, 10, 255);
      d[o + 1] = clamp(gCh, 10, 255);
      d[o + 2] = clamp(bCh, 8, 255);
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

/* ---------- Shadow Sprites ---------- */
export function shadowTex(): THREE.CanvasTexture {
  const P = 256;
  const c = createCanvas(P);
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.filter = `blur(${P * 0.135}px)`;
  const pad = P * 0.225;
  g.fillRect(pad, pad, P - pad * 2, P - pad * 2);
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function contactTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 96;
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;
  g.fillStyle = lg(g, 0, 0, 0, H, [
    [0, 'rgba(0,0,0,1)'],
    [0.06, 'rgba(0,0,0,.98)'],
    [0.16, 'rgba(0,0,0,.80)'],
    [0.38, 'rgba(0,0,0,.42)'],
    [0.70, 'rgba(0,0,0,.13)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = lg(g, 0, 0, W, 0, [
    [0, 'rgba(0,0,0,1)'],
    [0.05, 'rgba(0,0,0,.70)'],
    [0.11, 'rgba(0,0,0,.24)'],
    [0.18, 'rgba(0,0,0,0)'],
    [0.82, 'rgba(0,0,0,0)'],
    [0.89, 'rgba(0,0,0,.24)'],
    [0.95, 'rgba(0,0,0,.70)'],
    [1, 'rgba(0,0,0,1)'],
  ]);
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function creaseTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const c = createCanvas(W, H);
  const g = c.getContext('2d')!;
  g.fillStyle = lg(g, 0, H, 0, 0, [
    [0, 'rgba(0,0,0,1)'],
    [0.22, 'rgba(0,0,0,.66)'],
    [0.55, 'rgba(0,0,0,.22)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = lg(g, 0, 0, W, 0, [
    [0, 'rgba(0,0,0,1)'],
    [0.14, 'rgba(0,0,0,.35)'],
    [0.30, 'rgba(0,0,0,0)'],
    [0.70, 'rgba(0,0,0,0)'],
    [0.86, 'rgba(0,0,0,.35)'],
    [1, 'rgba(0,0,0,1)'],
  ]);
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Sleek Dark Obsidian Feathered Inspection Sheet ---------- */
export function buildObsidianSheet(
  w: number,
  h: number
): { sheet: HTMLCanvasElement; travel: number } | null {
  if (w < 8 || h < 8) return null;
  const cv = createCanvas(w, h);
  const g = cv.getContext('2d')!;

  // Smooth architectural dark Obsidian panel (#0C0C0A) with soft feathered right shadow fade
  const panelEnd = Math.round(w * 0.78);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(12,12,10,0.97)');
  grad.addColorStop(0.68, 'rgba(18,18,16,0.94)');
  grad.addColorStop(0.78, 'rgba(18,18,16,0.88)');
  grad.addColorStop(0.86, 'rgba(12,12,10,0.42)');
  grad.addColorStop(1, 'rgba(12,12,10,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  // Subtle Glacier Blue architectural vertical hairline separating info panel from 3D stage
  const lineGrad = g.createLinearGradient(0, h * 0.08, 0, h * 0.92);
  lineGrad.addColorStop(0, 'rgba(119,231,254,0)');
  lineGrad.addColorStop(0.2, 'rgba(119,231,254,0.18)');
  lineGrad.addColorStop(0.8, 'rgba(119,231,254,0.12)');
  lineGrad.addColorStop(1, 'rgba(119,231,254,0)');
  g.fillStyle = lineGrad;
  g.fillRect(panelEnd, 0, 1, h);

  // Restrained Blaze Orange top-left + Glacier Blue lower-left studio sheen
  const warmSheen = g.createRadialGradient(w * 0.14, h * 0.18, 10, w * 0.14, h * 0.18, w * 0.6);
  warmSheen.addColorStop(0, 'rgba(241,84,25,0.09)');
  warmSheen.addColorStop(1, 'rgba(241,84,25,0)');
  g.fillStyle = warmSheen;
  g.fillRect(0, 0, panelEnd, h);

  const coolSheen = g.createRadialGradient(w * 0.24, h * 0.82, 10, w * 0.24, h * 0.82, w * 0.55);
  coolSheen.addColorStop(0, 'rgba(119,231,254,0.07)');
  coolSheen.addColorStop(1, 'rgba(119,231,254,0)');
  g.fillStyle = coolSheen;
  g.fillRect(0, 0, panelEnd, h);

  return { sheet: cv, travel: w + 32 };
}

/* ---------- Procedural Fingerprint Smudge & Skin-Oil Micro-Roughness Map ---------- */
/**
 * Generates a tileable 3-channel surface imperfection texture for glossy PS5 cases:
 *  - R: Soft skin-oil smudge film mask (elliptical thumb & fingertip prints)
 *  - G: Fine concentric fingerprint friction ridges inside each print
 *  - B: Subtle micro-handling sheen & hairline sleeve swirls
 */
export function smudgeTexture(px: number): THREE.CanvasTexture {
  const c = createCanvas(px, px);
  const g = c.getContext('2d')!;
  const img = g.createImageData(px, px);
  const d = img.data;
  const r = mulberry(7331);

  // Authentic case-handling print placements (right clasp thumb, lower-right grip, top corners, spine pinch)
  const prints: ReadonlyArray<{
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    rot: number;
    freq: number;
    strength: number;
    whorl: number;
  }> = [
    // Primary right-edge thumbprint near PS5 snap-clasp
    { cx: 0.84, cy: 0.50, rx: 0.115, ry: 0.165, rot: -0.28, freq: 145, strength: 0.95, whorl: 0.22 },
    // Secondary right-lower corner pinch print
    { cx: 0.78, cy: 0.79, rx: 0.088, ry: 0.125, rot: 0.34, freq: 158, strength: 0.78, whorl: -0.18 },
    // Upper-right cover fingertip smudge
    { cx: 0.74, cy: 0.22, rx: 0.082, ry: 0.118, rot: -0.52, freq: 162, strength: 0.72, whorl: 0.16 },
    // Left-lower grip smudge near spine edge
    { cx: 0.17, cy: 0.66, rx: 0.095, ry: 0.135, rot: 0.24, freq: 150, strength: 0.76, whorl: -0.24 },
    // Subtle center-right smudge smear
    { cx: 0.62, cy: 0.44, rx: 0.125, ry: 0.078, rot: 0.65, freq: 132, strength: 0.52, whorl: 0.12 },
    // Upper-left thumb tip
    { cx: 0.24, cy: 0.26, rx: 0.075, ry: 0.105, rot: -0.40, freq: 168, strength: 0.62, whorl: 0.20 },
  ];

  const printCos = prints.map((p) => Math.cos(p.rot));
  const printSin = prints.map((p) => Math.sin(p.rot));

  for (let j = 0; j < px; j++) {
    const v = (j + 0.5) / px;
    for (let i = 0; i < px; i++) {
      const u = (i + 0.5) / px;

      let oil = 0;
      let ridgeSum = 0;

      for (let k = 0; k < prints.length; k++) {
        const p = prints[k];
        // Toroidal wrap distance so UV offsets tile seamlessly without hard seams
        let dx = u - p.cx;
        let dy = v - p.cy;
        if (dx > 0.5) dx -= 1;
        else if (dx < -0.5) dx += 1;
        if (dy > 0.5) dy -= 1;
        else if (dy < -0.5) dy += 1;

        const rxLocal = (dx * printCos[k] - dy * printSin[k]) / p.rx;
        const ryLocal = (dx * printSin[k] + dy * printCos[k]) / p.ry;
        const distSq = rxLocal * rxLocal + ryLocal * ryLocal;
        if (distSq >= 1.35) continue;

        const dist = Math.sqrt(distSq);
        // Organic irregular oil boundary using subtle angular harmonic modulation
        const ang = Math.atan2(ryLocal, rxLocal);
        const edgeWarp = 1.0 + 0.10 * Math.sin(ang * 3.0 + k * 2.1) + 0.06 * Math.cos(ang * 5.0 - k);
        const normD = dist / edgeWarp;
        if (normD >= 1.0) continue;

        const falloff = Math.pow(1.0 - normD * normD, 1.85);
        const printOil = falloff * p.strength;

        // Concentric looped fingerprint friction ridges
        const coreDx = rxLocal;
        const coreDy = ryLocal + 0.18;
        const coreR = Math.sqrt(coreDx * coreDx * 1.15 + coreDy * coreDy * 0.78);
        const ridgePhase =
          coreR * p.freq * 0.22 +
          Math.sin(ang * 2.0 + coreR * 3.5) * p.whorl * 2.4 +
          coreDx * 2.1;
        const ridgeWave = 0.5 + 0.5 * Math.sin(ridgePhase * TAU);
        // Sharpen ridge crests slightly for optical realism
        const ridgeSharp = Math.pow(ridgeWave, 1.65) * printOil;

        oil = Math.max(oil, printOil);
        ridgeSum = Math.max(ridgeSum, ridgeSharp);
      }

      // Subtle micro-handling sheen + soft noise
      const microNoise = (r() - 0.5) * 0.12;
      const sheenWave =
        0.5 +
        0.25 * Math.sin((u * 7.0 + v * 5.0) * TAU) * Math.cos((u * 3.0 - v * 9.0) * TAU);
      const micro = clamp(sheenWave * 0.45 + oil * 0.4 + microNoise, 0, 1);

      const o = (j * px + i) * 4;
      d[o] = clamp((oil + microNoise * 0.25) * 255, 0, 255);
      d[o + 1] = clamp(ridgeSum * 255, 0, 255);
      d[o + 2] = clamp(micro * 255, 0, 255);
      d[o + 3] = 255;
    }
  }

  g.putImageData(img, 0, 0);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  return t;
}


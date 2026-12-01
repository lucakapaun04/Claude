import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- math / timing helpers ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = t => Math.pow(clamp(t), 3);
export const easeInOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// deterministic pseudo random
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
export const noise1 = (t, seed = 0) => Math.sin(t * 1.7 + seed) * .5 + Math.sin(t * 3.1 + seed * 2.3) * .3 + Math.sin(t * 7.3 + seed * .7) * .2;

// ---------- geometry cache ----------
const geoCache = new Map();
export function rbox(w, h, d, r = 0.08, seg = 3) {
  const k = `${w}|${h}|${d}|${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)));
  return geoCache.get(k);
}
export function box(w, h, d) { const k = `b${w}|${h}|${d}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d)); return geoCache.get(k); }

// ---------- materials ----------
const matCache = new Map();
export function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: .75, metalness: 0, ...opts }));
  return matCache.get(k);
}
export function mesh(geo, material, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; return m;
}

// ---------- canvas textures ----------
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}

export function cobbleTex(base = '#7d7068', seed = 3) {
  const r = rng(seed);
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#3c3530'; g.fillRect(0, 0, w, h);
    const s = 32;
    for (let y = 0; y < h; y += s) for (let x = -s; x < w; x += s) {
      const ox = (y / s) % 2 ? s / 2 : 0; const l = 0.75 + r() * .35;
      const c = new THREE.Color(base).multiplyScalar(l);
      g.fillStyle = '#' + c.getHexString();
      g.beginPath(); g.roundRect(x + ox + 2, y + 2, s - 4, s - 4, 7); g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function plankTex(base = '#8a6040', seed = 5) {
  const r = rng(seed);
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      const c = new THREE.Color(base).multiplyScalar(.85 + r() * .3);
      g.fillStyle = '#' + c.getHexString(); g.fillRect(0, y + 2, w, 60);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 3);
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y + 8 + r() * 50, w, 2); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function stoneTex(base = '#6b6a70', seed = 9) {
  const r = rng(seed);
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#2a292d'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 48) for (let x = -64; x < w; x += 96) {
      const ox = (y / 48) % 2 ? 48 : 0;
      const c = new THREE.Color(base).multiplyScalar(.7 + r() * .45);
      g.fillStyle = '#' + c.getHexString(); g.fillRect(x + ox + 3, y + 3, 90, 42);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function skyTex(stops) {
  return canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function starSkyTex() {
  const r = rng(77);
  return canvasTex(2048, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#02040c'); gr.addColorStop(.45, '#0a1430'); gr.addColorStop(.52, '#1a2a50'); gr.addColorStop(1, '#05070e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const y = r() * h * .48; g.fillStyle = `rgba(255,255,255,${.3 + r() * .7})`; g.fillRect(r() * w, y, r() < .1 ? 3 : 1.6, r() < .1 ? 3 : 1.6); }
  });
}

export function glowSpriteTex(color = '#ffffff') {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, color); gr.addColorStop(.25, color + 'aa'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function smokeTex() {
  const r = rng(11);
  return canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 40; i++) {
      const x = 128 + (r() - .5) * 120, y = 128 + (r() - .5) * 120, rad = 30 + r() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  });
}

// text sign texture
export function signTex(lines, { w = 1024, h = 512, bg = '#1d4d2b', fg = '#f3f0e0', border = '#f3f0e0', font = 'Bebas', weight = '', rust = false } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = border; g.lineWidth = h * .03; g.strokeRect(h * .04, h * .04, w - h * .08, h - h * .08); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const size = ln.size || (h * .7 / n);
      g.font = `${ln.weight || weight} ${size}px ${ln.font || font}`;
      g.fillStyle = ln.color || fg;
      g.fillText(ln.text, w / 2, h * (i + .5) / n + (ln.dy || 0));
    });
    if (rust) {
      const r = rng(4);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${90 + r() * 60},${40 + r() * 30},20,${r() * .5})`; g.beginPath(); g.arc(r() * w, r() * h, r() * 14, 0, 7); g.fill(); }
    }
  });
}

// ---------- seven segment numbers ----------
const SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcfgd' };
export function drawSevenSeg(g, text, x, y, dh, color, { glow = 1, lit = 1, ghost = 0.0 } = {}) {
  // dh = digit height. returns width used
  const dw = dh * .52, th = dh * .11, gap = dh * .2;
  let cx = x;
  const segs = (d, ox, on) => {
    const S = {
      a: [ox + th * .6, y, dw - th * 1.2, th], d: [ox + th * .6, y + dh - th, dw - th * 1.2, th], g: [ox + th * .6, y + dh / 2 - th / 2, dw - th * 1.2, th],
      f: [ox, y + th * .6, th, dh / 2 - th * .9], b: [ox + dw - th, y + th * .6, th, dh / 2 - th * .9],
      e: [ox, y + dh / 2 + th * .3, th, dh / 2 - th * .9], c: [ox + dw - th, y + dh / 2 + th * .3, th, dh / 2 - th * .9],
    };
    for (const k of 'abcdefg') {
      const isOn = on.includes(k); if (!isOn && !ghost) continue;
      const [sx, sy, sw, sh] = S[k];
      g.globalAlpha = isOn ? lit : ghost;
      g.beginPath(); g.roundRect(sx, sy, sw, sh, th * .45); g.fill();
    }
    g.globalAlpha = 1;
  };
  g.fillStyle = color;
  for (const ch of text) {
    if (ch === ',' || ch === '.') {
      g.beginPath(); g.roundRect(cx + th * .1, y + dh - th * 1.2, th * 1.1, th * 1.2, th * .3); g.fill();
      if (ch === ',') { g.beginPath(); g.moveTo(cx + th * .6, y + dh); g.lineTo(cx + th * 1.2, y + dh); g.lineTo(cx, y + dh + th * 1.1); g.fill(); }
      cx += th * 2 + gap * .5; continue;
    }
    if (ch === ' ') { cx += dw * .5; continue; }
    if (ch === ':') { g.beginPath(); g.roundRect(cx, y + dh * .25, th, th, th * .3); g.roundRect(cx, y + dh * .65, th, th, th * .3); g.fill(); cx += th + gap; continue; }
    segs(ch, cx, SEG[ch] || ''); cx += dw + gap;
  }
  return cx - x - gap;
}
export function measureSevenSeg(text, dh) {
  const dw = dh * .52, th = dh * .11, gap = dh * .2; let w = 0;
  for (const ch of text) { if (ch === ',' || ch === '.') w += th * 2 + gap * .5; else if (ch === ' ') w += dw * .5; else if (ch === ':') w += th + gap; else w += dw + gap; }
  return w - gap;
}

// number hologram texture (with baked glow)
const numCache = new Map();
export function numberTex(text, color, glowColor) {
  const k = text + color;
  if (numCache.has(k)) return numCache.get(k);
  const H = 256, dh = 150, pad = 70;
  const W = Math.ceil(measureSevenSeg(text, dh) + pad * 2);
  const t = canvasTex(W, H, (g) => {
    const x = pad, y = (H - dh) / 2;
    g.shadowColor = glowColor || color; g.shadowBlur = 48; drawSevenSeg(g, text, x, y, dh, color);
    g.shadowBlur = 22; drawSevenSeg(g, text, x, y, dh, color);
    g.shadowBlur = 0; drawSevenSeg(g, text, x, y, dh, '#ffffff', { lit: .55 });
  });
  t.userData = { aspect: W / H };
  numCache.set(k, t); return t;
}

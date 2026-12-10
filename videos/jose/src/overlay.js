// 2D overlay: dissolves, warm film finish, place/date labels, title cards, handwritten letter, one-word captions (serif).
import { clamp, rng } from './lib.js';

let W, H, grain, WORDS = [];
export function initOverlay(w, h, tl) {
  W = w; H = h;
  WORDS = [];
  tl.cards.forEach(c => {
    const sp = c.spoken.split(/\s+/).filter(Boolean), sh = (c.text || c.spoken).split(/\s+/).filter(Boolean);
    const shown = sh.length === sp.length ? sh : sp;
    const wt = sp.map(w => w.replace(/[^A-Za-z0-9']/g, '').length + 1.6 + (/[.,!?…]$/.test(w) ? 2.6 : 0));
    const tot = wt.reduce((a, b) => a + b, 0); let acc = 0; const dur = c.end - c.start;
    sp.forEach((w, j) => { const st = c.start + dur * acc / tot; acc += wt[j]; WORDS.push({ w: shown[j].replace(/[,.;:]+$/, ''), start: st, end: c.start + dur * acc / tot }); });
  });
  WORDS.forEach((w, i) => { w.hide = Math.min(WORDS[i + 1] ? WORDS[i + 1].start : w.end + .35, w.end + .35); });
  grain = document.createElement('canvas'); grain.width = grain.height = 512;
  const g = grain.getContext('2d'); const id = g.createImageData(512, 512); const r = rng(99);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
}

export function drawOverlay(ctx, gl, t, fx, prev) {
  const k = W / 1080;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.drawImage(gl, 0, 0, W, H);
  if (prev && prev.a > 0) { ctx.globalAlpha = prev.a; ctx.drawImage(prev.canvas, 0, 0, W, H); ctx.globalAlpha = 1; }
  // warm film finish: soft highlight bloom tint + gentle vignette
  ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = fx.tint || 'rgba(255,200,140,.10)'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
  const vg = ctx.createRadialGradient(W / 2, H * .48, H * .22, W / 2, H * .5, H * .78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(10,5,0,${fx.vignette ?? .42})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = .045; ctx.globalCompositeOperation = 'overlay';
  const r = rng(Math.floor(t * 24) + 1); const ox = -r() * 512, oy = -r() * 512;
  for (let y = oy; y < H; y += 512) for (let x = ox; x < W; x += 512) ctx.drawImage(grain, x, y);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (fx.black) { ctx.fillStyle = `rgba(0,0,0,${fx.black})`; ctx.fillRect(0, 0, W, H); }
  if (fx.white) { ctx.fillStyle = `rgba(255,246,228,${fx.white})`; ctx.fillRect(0, 0, W, H); }
  if (fx.place) drawPlace(ctx, fx.place, k);
  if (fx.title) drawTitle(ctx, fx.title, k);
  if (fx.letter) drawLetter(ctx, fx.letter, k);
  if (!fx.noCaps) { const w = WORDS.find(w => t >= w.start - .02 && t < w.hide); if (w && w.w) drawWord(ctx, w, t, k, fx.capY); }
}

function drawPlace(ctx, p, k) {
  ctx.save(); ctx.globalAlpha = p.a ?? 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const y = H * (p.y ?? .16);
  ctx.font = `600 ${40 * k}px Cinzel`; const tw = ctx.measureText(p.text).width;
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18 * k; ctx.fillStyle = '#f6e7c4'; ctx.fillText(p.text, W / 2, y);
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(232,200,130,.85)'; ctx.lineWidth = 2 * k;
  const L = 70 * k * (p.line ?? 1);
  ctx.beginPath(); ctx.moveTo(W / 2 - tw / 2 - 24 * k - L, y); ctx.lineTo(W / 2 - tw / 2 - 24 * k, y); ctx.moveTo(W / 2 + tw / 2 + 24 * k, y); ctx.lineTo(W / 2 + tw / 2 + 24 * k + L, y); ctx.stroke();
  if (p.sub) { ctx.font = `italic 600 ${34 * k}px Play`; ctx.fillStyle = '#e8d6b0'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 14 * k; ctx.fillText(p.sub, W / 2, y + 56 * k); }
  ctx.restore();
}
function drawTitle(ctx, ti, k) {
  ctx.save(); ctx.globalAlpha = ti.a ?? 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const y = H * (ti.y ?? .2);
  ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 26 * k;
  ctx.font = `600 ${38 * k}px Cinzel`; ctx.fillStyle = '#e9d39a'; ctx.fillText(ti.pre || 'SAN', W / 2, y - 92 * k);
  ctx.font = `800 ${84 * k}px Cinzel`; ctx.fillStyle = '#fff4dc';
  const lines = ti.main.split('\n'); lines.forEach((l, i) => ctx.fillText(l, W / 2, y + i * 96 * k));
  const yb = y + (lines.length - 1) * 96 * k + 80 * k;
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(233,211,154,.9)'; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(W / 2 - 220 * k, yb - 26 * k); ctx.lineTo(W / 2 + 220 * k, yb - 26 * k); ctx.stroke();
  ctx.fillStyle = '#e9d39a'; ctx.beginPath(); ctx.moveTo(W / 2, yb - 36 * k); ctx.lineTo(W / 2 + 10 * k, yb - 26 * k); ctx.lineTo(W / 2, yb - 16 * k); ctx.lineTo(W / 2 - 10 * k, yb - 26 * k); ctx.fill();
  ctx.shadowBlur = 18 * k; ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.font = `600 ${40 * k}px Cinzel`; ctx.fillStyle = '#f0e0b8'; ctx.fillText(ti.sub || '', W / 2, yb + 22 * k);
  if (ti.sub2) { ctx.font = `italic 600 ${36 * k}px Play`; ctx.fillStyle = '#e8d6b0'; ctx.fillText(ti.sub2, W / 2, yb + 84 * k); }
  ctx.restore();
}
function drawLetter(ctx, L, k) {
  const w = 840 * k, x = (W - w) / 2, y = H * (L.y ?? .1);
  const lines = L.lines, lh = 64 * k, h = 120 * k + lines.length * lh;
  ctx.save(); ctx.globalAlpha = L.a ?? 1; ctx.translate(W / 2, y + h / 2); ctx.rotate(-.015); ctx.translate(-W / 2, -(y + h / 2));
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40 * k; ctx.shadowOffsetY = 10 * k;
  const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#f2e6c8'); gr.addColorStop(1, '#e4d2a8'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  const eg = ctx.createRadialGradient(W / 2, y + h / 2, h * .2, W / 2, y + h / 2, w * .75); eg.addColorStop(0, 'rgba(120,80,30,0)'); eg.addColorStop(1, 'rgba(120,80,30,.28)'); ctx.fillStyle = eg; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(120,90,50,.18)'; ctx.lineWidth = 1.5 * k; for (let ly = y + 108 * k; ly < y + h - 20 * k; ly += lh) { ctx.beginPath(); ctx.moveTo(x + 40 * k, ly); ctx.lineTo(x + w - 40 * k, ly); ctx.stroke(); }
  ctx.fillStyle = '#2a2440'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = `600 ${52 * k}px Hand`;
  // typewriter-like reveal by characters
  let budget = L.chars ?? 1e9;
  lines.forEach((ln, i) => { if (budget <= 0) return; const s = ln.slice(0, Math.max(0, Math.floor(budget))); budget -= ln.length; ctx.fillText(s, x + 50 * k, y + 100 * k + i * lh); });
  ctx.restore();
}
function drawWord(ctx, w, t, k, capY) {
  const age = t - w.start; const a = clamp(age / .1) * clamp((w.hide - t) / .08);
  const sc = .94 + .06 * clamp(age / .14);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * (capY ?? .64)); ctx.scale(sc, sc);
  const size = 88 * k; ctx.font = `800 ${size}px Play`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 22 * k; ctx.shadowOffsetY = 4 * k;
  ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(20,12,6,.85)'; ctx.strokeText(w.w, 0, 0);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = '#fffaf0'; ctx.fillText(w.w, 0, 0);
  ctx.restore();
}

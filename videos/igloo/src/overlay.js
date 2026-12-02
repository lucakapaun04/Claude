import { clamp, rng, easeOut, lerp } from './lib.js';

let W, H, K, cards, grain;
const COLORS = { g: '#3df08a', r: '#ff4f4f', y: '#ffd23a', w: '#ffffff', b: '#6fd0ff' };

export function initOverlay(w, h, tl) {
  W = w; H = h; K = W / 1080;
  cards = tl.cards.map((c, i, a) => ({ ...c, show: c.start - .05, hide: Math.min((a[i + 1]?.start ?? 999) - .05, c.end + .45) }));
  grain = document.createElement('canvas'); grain.width = grain.height = 512;
  const g = grain.getContext('2d'); const id = g.createImageData(512, 512); const r = rng(99);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
}

function parse(text) {
  const words = []; let color = null;
  const re = /\[(\/?)([grywb])\]|([^\s\[]+)|(\s+)/g; let m;
  while ((m = re.exec(text))) {
    if (m[2]) { color = m[1] ? null : m[2]; continue; }
    if (m[3]) { const last = words[words.length - 1]; if (last && last.glue) last.parts.push({ s: m[3], c: color }); else words.push({ parts: [{ s: m[3], c: color }], glue: true }); }
    if (m[4] && words.length) words[words.length - 1].glue = false;
  }
  return words;
}

function drawSubtitle(ctx, card, t) {
  const age = t - card.show;
  const words = parse(card.text); words.forEach(w => w.parts.forEach(p => p.s = p.s.toUpperCase()));
  const plain = words.map(w => w.parts.map(p => p.s).join('')).join(' ');
  const size = (plain.length > 24 ? 66 : 76) * K;
  ctx.font = `900 ${size}px Mont`;
  const maxW = W * .86, space = size * .28;
  const lines = [[]]; let lw = 0;
  for (const w of words) {
    const ww = w.parts.reduce((a, p) => a + ctx.measureText(p.s).width, 0); w.width = ww;
    if (lw + ww > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
    lines[lines.length - 1].push(w); lw += ww + space;
  }
  const pop = easeOut(clamp(age / .13));
  const sc = .8 + .2 * pop + (age < .13 ? Math.sin(age / .13 * Math.PI) * .06 : 0);
  const alpha = clamp(age / .05) * clamp((card.hide - t) / .07);
  const cy = H * .715, lh = size * 1.1;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(W / 2, cy); ctx.scale(sc, sc);
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  lines.forEach((ln, li) => {
    const total = ln.reduce((a, w) => a + w.width, 0) + space * (ln.length - 1);
    let x = -total / 2; const y = (li - (lines.length - 1) / 2) * lh;
    for (const w of ln) {
      for (const p of w.parts) {
        const pw = ctx.measureText(p.s).width;
        ctx.lineWidth = size * .22; ctx.strokeStyle = 'rgba(0,0,0,.95)'; ctx.strokeText(p.s, x, y + size * .04);
        if (p.c) { ctx.shadowColor = COLORS[p.c]; ctx.shadowBlur = 24 * K; }
        ctx.fillStyle = p.c ? COLORS[p.c] : '#ffffff'; ctx.fillText(p.s, x, y); ctx.shadowBlur = 0;
        x += pw;
      }
      x += space;
    }
  });
  ctx.restore();
}

// ------------------------------------------------------------------ annotation primitives
function pill(ctx, x, y, text, color, size = 46, sub = null, alpha = 1, scale = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.font = `900 ${size * K}px Mont`; const tw = ctx.measureText(text).width;
  let sw = 0; if (sub) { ctx.font = `800 ${size * .48 * K}px Mont`; sw = ctx.measureText(sub).width; }
  const w = Math.max(tw, sw) + 44 * K, h = (sub ? size * 1.75 : size * 1.3) * K;
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 18 * K; ctx.shadowOffsetY = 6 * K;
  ctx.fillStyle = 'rgba(18,16,14,.88)'; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 18 * K); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.lineWidth = 5 * K; ctx.strokeStyle = color; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.font = `900 ${size * K}px Mont`; ctx.fillText(text, 0, sub ? -size * .28 * K : 2 * K);
  if (sub) { ctx.font = `800 ${size * .48 * K}px Mont`; ctx.fillStyle = '#ffffff'; ctx.fillText(sub, 0, size * .52 * K); }
  ctx.restore();
}

function arrowHead(ctx, x, y, ang, s) {
  ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s);
  ctx.lineTo(x + Math.cos(ang + 2.5) * s, y + Math.sin(ang + 2.5) * s); ctx.lineTo(x + Math.cos(ang - 2.5) * s, y + Math.sin(ang - 2.5) * s); ctx.closePath(); ctx.fill();
}

function dim(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const { x: x1, y: y1 } = a.a, { x: x2, y: y2 } = a.b; const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const e = easeOut(p); const ax = lerp(mx, x1, e), ay = lerp(my, y1, e), bx = lerp(mx, x2, e), by = lerp(my, y2, e);
  const ang = Math.atan2(y2 - y1, x2 - x1); const c = a.color || '#ffd23a';
  ctx.save(); ctx.lineCap = 'round';
  for (const [lw, col] of [[14 * K, 'rgba(0,0,0,.75)'], [6 * K, c]]) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const s = (lw > 8 ? 34 : 27) * K; arrowHead(ctx, ax - Math.cos(ang) * 6 * K, ay - Math.sin(ang) * 6 * K, ang + Math.PI, s); arrowHead(ctx, bx + Math.cos(ang) * 6 * K, by + Math.sin(ang) * 6 * K, ang, s);
    if (a.ticks !== false) { const nx = -Math.sin(ang) * 30 * K, ny = Math.cos(ang) * 30 * K; for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.globalAlpha = e; ctx.beginPath(); ctx.moveTo(x - nx, y - ny); ctx.lineTo(x + nx, y + ny); ctx.stroke(); ctx.globalAlpha = 1; } }
  }
  ctx.restore();
  if (a.label) pill(ctx, mx + (a.lx || 0) * K, my + (a.ly || 0) * K, a.label, c, a.size || 54, a.sub, clamp((p - .35) / .3), .7 + .3 * easeOut(clamp((p - .35) / .3)));
}

function fatArrow(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const { x: x1, y: y1 } = a.a; const x2 = lerp(x1, a.b.x, easeOut(p)), y2 = lerp(y1, a.b.y, easeOut(p));
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 2) return; const ang = Math.atan2(y2 - y1, x2 - x1);
  const w = (a.w || 34) * K, hw = w * 1.9, hl = Math.min(L * .6, w * 2.2);
  ctx.save(); ctx.translate(x1, y1); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(0, -w / 2); ctx.lineTo(L - hl, -w / 2); ctx.lineTo(L - hl, -hw / 2); ctx.lineTo(L, 0); ctx.lineTo(L - hl, hw / 2); ctx.lineTo(L - hl, w / 2); ctx.lineTo(0, w / 2); ctx.closePath();
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 16 * K;
  const gr = ctx.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, (a.color || '#ff4f4f') + '55'); gr.addColorStop(.5, a.color || '#ff4f4f'); gr.addColorStop(1, a.color || '#ff4f4f');
  ctx.fillStyle = gr; ctx.fill(); ctx.shadowBlur = 0; ctx.lineWidth = 4 * K; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
  ctx.restore();
  if (a.label && p > .5) pill(ctx, a.b.x + (a.lx || 0) * K, a.b.y + (a.ly || 0) * K, a.label, a.color || '#ff4f4f', a.size || 40, null, clamp((p - .5) / .3));
}

function pathArrow(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0 || a.pts.length < 2) return;
  const pts = a.pts; const seg = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); L += d; }
  const upto = L * easeOut(p);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const trace = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); let acc = 0; let end = pts[0]; let ang = 0;
    for (let i = 1; i < pts.length; i++) { const d = seg[i - 1]; if (acc + d >= upto) { const u = (upto - acc) / d; end = { x: lerp(pts[i - 1].x, pts[i].x, u), y: lerp(pts[i - 1].y, pts[i].y, u) }; ang = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x); ctx.lineTo(end.x, end.y); return { end, ang }; } ctx.lineTo(pts[i].x, pts[i].y); acc += d; ang = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x); end = pts[i]; }
    return { end, ang }; };
  const w = (a.w || 12) * K;
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = w + 8 * K; const { end, ang } = trace(); ctx.stroke();
  ctx.strokeStyle = a.color || '#ffd23a'; ctx.lineWidth = w; ctx.setLineDash(a.dash ? [w * 2.2, w * 1.4] : []); ctx.lineDashOffset = -t * 120 * K; trace(); ctx.stroke(); ctx.setLineDash([]);
  if (a.head !== false) { ctx.fillStyle = 'rgba(0,0,0,.6)'; arrowHead(ctx, end.x, end.y, ang, w * 3.2); ctx.fillStyle = a.color || '#ffd23a'; arrowHead(ctx, end.x, end.y, ang, w * 2.5); }
  ctx.restore();
}

function callout(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const ex = a.at.x + (a.dx || 0) * K, ey = a.at.y + (a.dy || 0) * K; const c = a.color || '#ffd23a';
  ctx.save(); ctx.lineCap = 'round';
  const e = easeOut(clamp(p / .5));
  ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 10 * K; ctx.beginPath(); ctx.moveTo(a.at.x, a.at.y); ctx.lineTo(lerp(a.at.x, ex, e), lerp(a.at.y, ey, e)); ctx.stroke();
  ctx.strokeStyle = c; ctx.lineWidth = 5 * K; ctx.stroke();
  ctx.fillStyle = c; ctx.beginPath(); ctx.arc(a.at.x, a.at.y, 11 * K * e, 0, 7); ctx.fill(); ctx.lineWidth = 4 * K; ctx.strokeStyle = '#000'; ctx.stroke();
  ctx.restore();
  const q = clamp((p - .35) / .35); if (q > 0) pill(ctx, ex, ey, a.text, c, a.size || 44, a.sub, q, .7 + .3 * easeOut(q));
}

function xmark(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const s = (a.size || 260) * K * (1.5 - .5 * easeOut(clamp(p / .35))); const al = clamp(p / .15);
  ctx.save(); ctx.translate(a.at.x, a.at.y); ctx.rotate(-.08); ctx.globalAlpha = al; ctx.lineCap = 'round';
  for (const [lw, col] of [[64 * K, 'rgba(0,0,0,.55)'], [44 * K, '#ff3b3b']]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, s / 2); ctx.moveTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2); ctx.stroke();
  }
  ctx.restore();
}

function check(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const s = (a.size || 200) * K * (.6 + .4 * easeOut(clamp(p / .3)));
  ctx.save(); ctx.translate(a.at.x, a.at.y); ctx.globalAlpha = clamp(p / .15); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, col] of [[56 * K, 'rgba(0,0,0,.55)'], [38 * K, '#3df08a']]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-s * .45, 0); ctx.lineTo(-s * .1, s * .35); ctx.lineTo(s * .5, -s * .4); ctx.stroke(); }
  ctx.restore();
}

function warn(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  const s = 300 * K * (.5 + .5 * easeOut(clamp(p / .25))) * (1 + Math.sin(t * 18) * .03);
  const x = a.at ? a.at.x : W / 2, y = a.at ? a.at.y : H * .24;
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = clamp(p / .1);
  ctx.shadowColor = '#ff3030'; ctx.shadowBlur = 50 * K;
  ctx.fillStyle = '#ffcc1a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 16 * K; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -s * .55); ctx.lineTo(s * .58, s * .45); ctx.lineTo(-s * .58, s * .45); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
  ctx.fillStyle = '#111'; ctx.font = `900 ${s * .62}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, s * .12);
  ctx.restore();
}

function qmark(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  const s = (a.size || 240) * K * (.4 + .6 * easeOut(clamp(p / .3)));
  ctx.save(); ctx.translate(a.at.x, a.at.y + Math.sin(t * 5) * 8 * K); ctx.rotate(Math.sin(t * 3) * .12); ctx.globalAlpha = clamp(p / .15);
  ctx.font = `900 ${s}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = s * .14; ctx.strokeStyle = '#000'; ctx.strokeText('?', 0, 0); ctx.fillStyle = a.color || '#ffd23a'; ctx.shadowColor = a.color || '#ffd23a'; ctx.shadowBlur = 30 * K; ctx.fillText('?', 0, 0);
  ctx.restore();
}

function gauge(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const w = 600 * K, h = 52 * K, x = (W - w) / 2, y = (a.y || .13) * H;
  ctx.save(); ctx.globalAlpha = easeOut(clamp(p / .3));
  ctx.fillStyle = 'rgba(18,16,14,.88)'; ctx.beginPath(); ctx.roundRect(x - 26 * K, y - 82 * K, w + 52 * K, h + 112 * K, 24 * K); ctx.fill();
  ctx.font = `900 ${40 * K}px Mont`; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(a.label || 'DOME WEIGHT', x, y - 40 * K);
  ctx.textAlign = 'right'; ctx.fillStyle = a.v > .66 ? '#ff4f4f' : a.v > .4 ? '#ffd23a' : '#3df08a'; ctx.fillText(a.text || '', x + w, y - 40 * K);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  const gr = ctx.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#3df08a'); gr.addColorStop(.5, '#ffd23a'); gr.addColorStop(1, '#ff4f4f');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * clamp(a.v)), h, h / 2); ctx.fill();
  ctx.restore();
}

function legend(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const x = (a.x ?? .06) * W, y0 = (a.y ?? .08) * H, rowH = 74 * K, n = a.items.length;
  ctx.save(); ctx.globalAlpha = easeOut(clamp(p / .2));
  ctx.fillStyle = 'rgba(18,16,14,.85)'; ctx.beginPath(); ctx.roundRect(x - 22 * K, y0 - 30 * K, 560 * K, rowH * n + 60 * K + (a.title ? 60 * K : 0), 24 * K); ctx.fill();
  let y = y0 + 10 * K;
  if (a.title) { ctx.font = `900 ${38 * K}px Mont`; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(a.title, x, y + 8 * K); y += 60 * K; }
  // items listed top (light) to bottom (heavy)
  a.items.forEach((it, i) => {
    const q = a.reveal ? clamp(a.reveal(i)) : 1; if (q <= 0) return;
    ctx.globalAlpha = easeOut(q);
    ctx.fillStyle = it.color; ctx.beginPath(); ctx.roundRect(x, y + i * rowH, 56 * K, 52 * K, 10 * K); ctx.fill(); ctx.lineWidth = 3 * K; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${34 * K}px Mont`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(it.name, x + 76 * K, y + i * rowH + 18 * K);
    if (it.sub) { ctx.font = `800 ${24 * K}px Mont`; ctx.fillStyle = it.subColor || '#c9c2b5'; ctx.fillText(it.sub, x + 76 * K, y + i * rowH + 46 * K); }
  });
  ctx.restore();
}

function bigText(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const y = (a.y ?? .2) * H, sc = .75 + .25 * easeOut(clamp(p / .25)) + (p < .25 ? Math.sin(p / .25 * Math.PI) * .06 : 0);
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.globalAlpha = clamp(p / .1) * (a.alpha ?? 1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const size = (a.size || 150) * K; ctx.font = `${size}px Bebas`; ctx.letterSpacing = `${(a.spacing ?? 6) * K}px`;
  ctx.lineWidth = size * .12; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(a.text, 0, 0);
  const gr = ctx.createLinearGradient(0, -size / 2, 0, size / 2); gr.addColorStop(0, '#fff6d6'); gr.addColorStop(.55, a.color || '#ffd23a'); gr.addColorStop(1, '#c8901e');
  ctx.shadowColor = a.color || '#ffd23a'; ctx.shadowBlur = 40 * K; ctx.fillStyle = gr; ctx.fillText(a.text, 0, 0); ctx.shadowBlur = 0;
  if (a.sub) { ctx.letterSpacing = `${4 * K}px`; ctx.font = `900 ${(a.subSize || 42) * K}px Mont`; ctx.lineWidth = 10 * K; ctx.strokeText(a.sub, 0, size * .62); ctx.fillStyle = '#ffffff'; ctx.fillText(a.sub, 0, size * .62); }
  ctx.restore();
}

function crack(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  const r = rng(a.seed || 3); let x = a.at.x, y = a.at.y; const L = (a.len || 160) * K * easeOut(p);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pts = [[x, y]]; let acc = 0, ang = a.angle ?? -Math.PI / 2;
  while (acc < L) { const s = 18 * K; ang += (r() - .5) * 1.1; x += Math.cos(ang) * s; y += Math.sin(ang) * s; acc += s; pts.push([x, y]); }
  for (const [lw, col] of [[11 * K, 'rgba(0,0,0,.85)'], [4 * K, '#ff5a3a']]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke(); }
  ctx.restore();
}

function counter(ctx, a) {
  const p = clamp(a.p); if (p <= 0) return;
  ctx.save(); ctx.globalAlpha = clamp(p / .15); ctx.translate(a.at.x, a.at.y); const s = 1 + (a.pulse || 0) * .25; ctx.scale(s, s);
  ctx.font = `${(a.size || 140) * K}px Bebas`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 16 * K; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(a.text, 0, 0);
  ctx.fillStyle = a.color || '#ffd23a'; ctx.shadowColor = a.color || '#ffd23a'; ctx.shadowBlur = 30 * K; ctx.fillText(a.text, 0, 0);
  if (a.sub) { ctx.shadowBlur = 0; ctx.font = `900 ${34 * K}px Mont`; ctx.lineWidth = 9 * K; ctx.strokeText(a.sub, 0, (a.size || 140) * .55 * K); ctx.fillStyle = '#fff'; ctx.fillText(a.sub, 0, (a.size || 140) * .55 * K); }
  ctx.restore();
}

function confetti(ctx, c) {
  const r = rng(17); const age = c.age; if (age < 0 || age > 3) return;
  const cols = ['#ffd23a', '#ff4f6d', '#3df08a', '#6fd0ff', '#ffffff', '#c77dff'];
  for (let i = 0; i < 140; i++) {
    const x0 = W * (.5 + (r() - .5) * .3), vx = (r() - .5) * 1600 * K, vy = -(900 + r() * 1300) * K, rot = r() * 10, col = cols[i % 6];
    const x = x0 + vx * age, y = H * .42 + vy * age + 1500 * K * age * age; if (y > H + 40) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot + age * 8 * (r() - .5)); ctx.globalAlpha = clamp((3 - age) / .6); ctx.fillStyle = col; ctx.fillRect(-10 * K, -5 * K, 20 * K, 10 * K * Math.abs(Math.cos(age * 9 + rot))); ctx.restore();
  }
}

function rewind(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  ctx.save(); ctx.globalAlpha = p * .9;
  ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let y = (t * 900) % 12; y < H; y += 12 * K) ctx.fillRect(0, y, W, 3 * K);
  const x = W * .12, y = H * .1; ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 12 * K;
  for (const dx of [0, 52 * K]) { ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.lineTo(x + dx + 52 * K, y - 34 * K); ctx.lineTo(x + dx + 52 * K, y + 34 * K); ctx.closePath(); ctx.fill(); }
  ctx.font = `900 ${46 * K}px Mont`; ctx.textBaseline = 'middle'; ctx.fillText('REWIND', x + 130 * K, y + 3 * K);
  ctx.restore();
}


function thermo(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  const x = a.at ? a.at.x : W * .86, y = a.at ? a.at.y : H * .3, h = 420 * K, w = 54 * K, s = .7 + .3 * easeOut(clamp(p / .3));
  const v = a.v, f = clamp((v + 10) / 110);
  const col = v < 20 ? '#6fd0ff' : v < 55 ? '#ffd23a' : '#ff4f4f';
  ctx.save(); ctx.globalAlpha = clamp(p / .15); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(18,16,14,.88)'; ctx.beginPath(); ctx.roundRect(-w * 1.5, -h / 2 - 40 * K, w * 3, h + 180 * K, 30 * K); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, w / 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, h / 2 + 22 * K, w * .9, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 24 * K;
  const fh = (h - 20 * K) * f; ctx.beginPath(); ctx.roundRect(-w / 2 + 9 * K, h / 2 - fh, w - 18 * K, fh + 10 * K, (w - 18 * K) / 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, h / 2 + 22 * K, w * .9 - 9 * K, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.font = `${76 * K}px Bebas`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  ctx.fillText(`${Math.round(v)}°C`, 0, h / 2 + 112 * K);
  ctx.restore();
}
function frost(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  ctx.save(); ctx.globalAlpha = p;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * .22, W / 2, H / 2, H * .7); g.addColorStop(0, 'rgba(160,210,255,0)'); g.addColorStop(1, 'rgba(200,235,255,.75)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(5); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = ((r() * H) + t * 60 * K * (1 + r())) % H, s = (10 + r() * 18) * K; ctx.lineWidth = 3 * K;
    if (Math.hypot(x - W / 2, (y - H / 2) * .6) < W * .3) continue;
    for (let k = 0; k < 3; k++) { const ang = k * Math.PI / 3 + t; ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * s, y - Math.sin(ang) * s); ctx.lineTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s); ctx.stroke(); }
  }
  ctx.restore();
}
function comic(ctx, a, t) {
  const p = clamp(a.p); if (p <= 0) return;
  const sc = (.5 + .5 * easeOut(clamp(p / .25))) * (1 + (a.wobble ? Math.sin(t * 30) * .04 : 0));
  ctx.save(); ctx.translate(a.at.x, a.at.y); ctx.rotate(a.rot || 0); ctx.scale(sc, sc); ctx.globalAlpha = clamp(p / .1) * (a.alpha ?? 1);
  const size = (a.size || 110) * K; ctx.font = `${size}px Bebas`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = size * .16; ctx.strokeStyle = '#000'; ctx.strokeText(a.text, 0, 0);
  ctx.fillStyle = a.color || '#fff'; ctx.fillText(a.text, 0, 0);
  ctx.restore();
}
function pillAnn(ctx, a) { const p = clamp(a.p); if (p > 0) pill(ctx, a.at.x, a.at.y, a.text, a.color || '#ffd23a', a.size || 40, a.sub, p, .7 + .3 * easeOut(p)); }
const DRAW = { thermo, frost, comic, pill: pillAnn, dim, arrow: fatArrow, path: pathArrow, label: callout, x: xmark, check, warn, q: qmark, gauge, legend, big: bigText, crack, counter, rewind };

export function drawOverlay(ctx, gl, t, fx) {
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.drawImage(gl, 0, 0, W, H);
  if (fx.tint) { ctx.fillStyle = fx.tint; ctx.fillRect(0, 0, W, H); }
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${fx.vignette ?? .32})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = .045; ctx.globalCompositeOperation = 'overlay';
  const r = rng(Math.floor(t * 30) + 1); const ox = -r() * 512, oy = -r() * 512;
  for (let y = oy; y < H; y += 512) for (let x = ox; x < W; x += 512) ctx.drawImage(grain, x, y);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (const a of fx.anns) { ctx.save(); DRAW[a.type](ctx, a, t); ctx.restore(); }
  if (fx.confetti) confetti(ctx, fx.confetti);
  if (fx.flash) { ctx.fillStyle = `rgba(255,255,255,${fx.flash})`; ctx.fillRect(0, 0, W, H); }
  if (fx.redFlash) { ctx.fillStyle = `rgba(255,30,30,${fx.redFlash})`; ctx.fillRect(0, 0, W, H); }
  if (fx.black) { ctx.fillStyle = `rgba(0,0,0,${fx.black})`; ctx.fillRect(0, 0, W, H); }
  for (const c of cards) if (t >= c.show && t < c.hide) drawSubtitle(ctx, c, t);
}

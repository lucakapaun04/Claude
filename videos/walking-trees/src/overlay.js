import { clamp, rng, easeOut } from './lib.js';

let W, H, cards, grain, tmp, tctx, WORDS = [];
const COLORS = { g: '#36f07a', r: '#ff4a4a', y: '#ffd02a', w: '#ffffff', s: '#c9ced8' };

export function initOverlay(w, h, tl) {
  W = w; H = h;
  const arr = tl.cards.filter(c => c.who !== 'S');
  cards = arr.map((c, i) => ({ ...c, show: c.start - .04, hide: Math.min((arr[i + 1]?.start ?? 99) - .04, c.end + .55) }));
  // word-by-word captions: split each spoken chunk, weight by letters (+ a beat after punctuation)
  WORDS = [];
  arr.forEach((c, i) => {
    const ws = (c.spoken || c.text.replace(/\[\/?[a-z]\]/g, '')).split(/\s+/).filter(Boolean);
    const wt = ws.map(w => w.replace(/[^A-Za-z0-9']/g, '').length + 1.5 + (/[.,!?…]$/.test(w) ? 2.5 : 0));
    const tot = wt.reduce((a, b) => a + b, 0); let acc = 0; const dur = c.end - c.start;
    ws.forEach((w, j) => { const st = c.start + dur * acc / tot; acc += wt[j]; WORDS.push({ w: w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9'!?]+$/g, ''), start: st, end: c.start + dur * acc / tot }); });
  });
  WORDS.forEach((w, i) => { w.hide = Math.min(WORDS[i + 1] ? WORDS[i + 1].start : w.end + .3, w.end + .3); });
  grain = document.createElement('canvas'); grain.width = 512; grain.height = 512;
  const g = grain.getContext('2d'); const id = g.createImageData(512, 512); const r = rng(99);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tctx = tmp.getContext('2d');
}

function parse(text) {
  // "[r]8,412[/r] LEFT" -> [{w:'8,412', c:'r'}, {w:'LEFT'}]
  const words = []; let color = null;
  const re = /\[(\/?)([gryws])\]|([^\s\[]+)|(\s+)/g; let m;
  while ((m = re.exec(text))) {
    if (m[2]) { color = m[1] ? null : m[2]; continue; }
    if (m[3]) { if (words.length && !words[words.length - 1].space && words[words.length - 1].glue) words[words.length - 1].parts.push({ s: m[3], c: color }); else words.push({ parts: [{ s: m[3], c: color }], glue: true }); }
    if (m[4]) { if (words.length) words[words.length - 1].glue = false; }
  }
  return words;
}

function drawSubtitle(ctx, card, t) {
  const age = t - card.show;
  const words = parse(card.text);
  const plain = words.map(w => w.parts.map(p => p.s).join('')).join(' ');
  const solo = /^\$?[\d,]+\.?$/.test(plain);
  let size = (solo ? 170 : (plain.length > 30 ? 64 : 74)) * W / 1080;
  ctx.font = `900 ${size}px Mont`;
  const maxW = W * .84, space = size * .28;
  // wrap
  const lines = [[]]; let lw = 0;
  for (const w of words) {
    const ww = w.parts.reduce((a, p) => a + ctx.measureText(p.s).width, 0); w.width = ww;
    if (lw + ww > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
    lines[lines.length - 1].push(w); lw += ww + space;
  }
  const pop = easeOut(clamp(age / .14));
  const sc = .78 + .22 * pop + (age < .14 ? Math.sin(age / .14 * Math.PI) * .06 : 0);
  const alpha = clamp(age / .06) * clamp((card.hide - t) / .08);
  const cy = H * .70, lh = size * 1.12;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(W / 2, cy); ctx.scale(sc, sc);
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  lines.forEach((ln, li) => {
    const total = ln.reduce((a, w) => a + w.width, 0) + space * (ln.length - 1);
    let x = -total / 2; const y = (li - (lines.length - 1) / 2) * lh;
    for (const w of ln) {
      for (const p of w.parts) {
        const pw = ctx.measureText(p.s).width;
        ctx.lineWidth = size * .2; ctx.strokeStyle = 'rgba(0,0,0,.95)'; ctx.strokeText(p.s, x, y + size * .04);
        if (p.c) { ctx.shadowColor = COLORS[p.c]; ctx.shadowBlur = solo ? 50 : 26; }
        ctx.fillStyle = p.c ? COLORS[p.c] : '#ffffff'; ctx.fillText(p.s, x, y);
        ctx.shadowBlur = 0;
        x += pw;
      }
      x += space;
    }
  });
  ctx.restore();
}

export function drawOverlay(ctx, gl, t, fx) {
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
  if (fx.desat) { ctx.filter = `saturate(${1 - fx.desat}) contrast(1.15) brightness(.95)`; }
  ctx.drawImage(gl, 0, 0, W, H); ctx.filter = 'none';
  if (fx.zoom > 0) { // zoom-blur transition at each cut
    tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0); const z = fx.zoom;
    for (let i = 1; i <= 6; i++) { const sc = 1 + z * .045 * i; ctx.globalAlpha = .16 * z; ctx.drawImage(tmp, W / 2 - W * sc / 2, H / 2 - H * sc / 2, W * sc, H * sc); }
    ctx.globalAlpha = 1;
  }
  // glitch: RGB split + slice displacement
  if (fx.glitch > 0) {
    tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0);
    const r = rng(Math.floor(t * 60) + 7);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .35 * fx.glitch;
    ctx.drawImage(tmp, 14 * fx.glitch, 0); ctx.drawImage(tmp, -14 * fx.glitch, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (let i = 0; i < 9; i++) { const y = r() * H, h = 20 + r() * 120, dx = (r() - .5) * 160 * fx.glitch; ctx.drawImage(tmp, 0, y, W, h, dx, y, W, h); }
    ctx.fillStyle = `rgba(255,0,60,${.08 * fx.glitch})`; ctx.fillRect(0, 0, W, H);
  }
  if (fx.redTint) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(255,${255 - fx.redTint * 200},${255 - fx.redTint * 200},1)`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${fx.vignette})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // grain
  ctx.globalAlpha = .06; ctx.globalCompositeOperation = 'overlay';
  const r = rng(Math.floor(t * 30) + 1); const ox = -r() * 512, oy = -r() * 512;
  for (let y = oy; y < H; y += 512) for (let x = ox; x < W; x += 512) ctx.drawImage(grain, x, y);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (fx.flash) { ctx.fillStyle = `rgba(255,255,255,${fx.flash})`; ctx.fillRect(0, 0, W, H); }
  if (fx.black) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
  // cartoon floating texts
  for (const tx of fx.texts || []) {
    ctx.save(); ctx.translate(tx.x * W, tx.y * H); ctx.rotate(tx.rot || 0); ctx.scale(tx.s || 1, tx.s || 1);
    ctx.globalAlpha = tx.a ?? 1; ctx.font = `900 ${tx.size * W / 1080}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = tx.size * W / 1080 * .22; ctx.strokeStyle = tx.stroke || '#000'; ctx.strokeText(tx.text, 0, 0);
    ctx.fillStyle = tx.color || '#fff'; ctx.fillText(tx.text, 0, 0); ctx.restore();
  }
  if (fx.message > 0) drawMessage(ctx, fx.message, fx.msgLines || 1, t);
  for (const b of fx.bubbles || []) drawBubble(ctx, b);
  if (fx.phone) drawPhone(ctx, fx.phone, t);
  if (fx.report) drawReport(ctx, fx.report);
  if (fx.sheet) drawSheet(ctx, fx.sheet);
  if (fx.white) { ctx.fillStyle = `rgba(255,255,255,${fx.white})`; ctx.fillRect(0, 0, W, H); }
  // subtitles
  if (!fx.black) { const w = WORDS.find(w => t >= w.start - .02 && t < w.hide); if (w && w.w) drawWord(ctx, w, t); }
  // end card
  if (fx.black && fx.endcard > 0) {
    const a = clamp(fx.endcard * 4);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${230 * W / 1080}px Bebas`;
    const r2 = rng(Math.floor(t * 30));
    const j = () => (r2() - .5) * 18 * (1 - fx.endcard * .7);
    ctx.fillStyle = '#ff2040'; ctx.fillText('PART 2?', W / 2 + j() - 6, H / 2 + j());
    ctx.fillStyle = '#20e0ff'; ctx.fillText('PART 2?', W / 2 + j() + 6, H / 2 + j());
    ctx.fillStyle = '#ffffff'; ctx.fillText('PART 2?', W / 2, H / 2);
    ctx.restore();
  }
}

function drawMessage(ctx, a, lines, t) {
  const k = W / 1080; const w = 940 * k, h = (lines > 1 ? 470 : 230) * k, x = (W - w) / 2, y = H * .13;
  const pop = Math.min(1, a * 1.2); const sc = .7 + .3 * (1 - Math.pow(1 - pop, 3));
  ctx.save(); ctx.globalAlpha = Math.min(1, a * 2); ctx.translate(W / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -(y + h / 2));
  ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = 70 * k;
  const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(60,40,0,.88)'); gr.addColorStop(1, 'rgba(25,15,0,.9)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x, y, w, h, 40 * k); ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = 10 * k; ctx.strokeStyle = '#ffd84a'; ctx.stroke();
  ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(255,240,180,.7)'; ctx.beginPath(); ctx.roundRect(x + 18 * k, y + 18 * k, w - 36 * k, h - 36 * k, 28 * k); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffe27a'; ctx.shadowColor = '#ffb800'; ctx.shadowBlur = 24 * k;
  ctx.font = `900 ${82 * k}px Mont`; ctx.fillText('CONGRATULATIONS.', W / 2, y + 112 * k);
  if (lines > 1) {
    ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.font = `900 ${58 * k}px Mont`;
    const l2 = Math.min(1, (lines - 1)); ctx.globalAlpha *= l2;
    ['YOU WERE THE ONLY', 'PERSON WHO PASSED', 'THE TEST.'].forEach((s, i) => ctx.fillText(s, W / 2, y + (218 + i * 78) * k));
  }
  ctx.restore();
}

function drawBubble(ctx, b) {
  const k = W / 1080; ctx.save(); ctx.globalAlpha = b.a ?? 1;
  ctx.font = `900 ${(b.size || 58) * k}px Mont`; const tw = ctx.measureText(b.text).width;
  const w = tw + 70 * k, h = (b.size || 58) * k * 1.9, x = b.x * W - w / 2, y = b.y * H - h / 2;
  const sc = b.s ?? 1; ctx.translate(b.x * W, b.y * H); ctx.scale(sc, sc); ctx.translate(-b.x * W, -b.y * H);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 8 * k;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 34 * k); ctx.fill(); ctx.stroke();
  const tx = b.x * W + (b.tail ?? -.25) * w; ctx.beginPath(); ctx.moveTo(tx - 22 * k, y + h - 4 * k); ctx.lineTo(tx + 10 * k, y + h + 46 * k); ctx.lineTo(tx + 26 * k, y + h - 4 * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(tx - 22 * k, y + h); ctx.lineTo(tx + 10 * k, y + h + 46 * k); ctx.lineTo(tx + 26 * k, y + h); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, b.x * W, y + h / 2 + 3 * k);
  ctx.restore();
}
function drawPhone(ctx, p, t) {
  const k = W / 1080; const w = 560 * k, h = 600 * k, x = (p.x ?? .5) * W - w / 2, y = (p.y ?? .3) * H - h / 2;
  ctx.save(); ctx.globalAlpha = p.a ?? 1; const sc = p.s ?? 1; ctx.translate(x + w / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 40 * k; ctx.fillStyle = '#16181d'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 60 * k); ctx.fill(); ctx.shadowBlur = 0;
  const ix = x + 22 * k, iy = y + 22 * k, iw = w - 44 * k, ih = h - 44 * k;
  const gr = ctx.createLinearGradient(0, iy, 0, iy + ih); gr.addColorStop(0, '#1f6feb'); gr.addColorStop(1, '#0b3d91'); ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, 44 * k); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `800 ${40 * k}px Mont`; ctx.textAlign = 'center'; ctx.fillText('MY BANK', x + w / 2, iy + 80 * k);
  ctx.font = `800 ${30 * k}px Mont`; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText('BALANCE', x + w / 2, iy + 170 * k);
  const flash = p.flash || 0; ctx.fillStyle = flash > 0 ? `rgb(255,${Math.round(255 - 200 * flash)},${Math.round(255 - 200 * flash)})` : '#ffffff';
  ctx.font = `900 ${(p.big ? 92 : 104) * k}px Mont`; ctx.fillText(p.balance, x + w / 2, iy + 290 * k);
  if (p.delta) { ctx.globalAlpha = (p.a ?? 1) * Math.min(1, p.deltaA ?? 1); ctx.fillStyle = p.delta.startsWith('+') ? '#3dff7a' : '#ff4a4a'; ctx.font = `900 ${70 * k}px Mont`; ctx.fillText(p.delta, x + w / 2, iy + 400 * k - (p.deltaY || 0) * 60 * k); }
  ctx.restore();
}

function paper(ctx, x, y, w, h, k, rot) {
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30 * k; ctx.fillStyle = '#fffdf4'; ctx.fillRect(x, y, w, h); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(80,120,200,.25)'; ctx.lineWidth = 2 * k; for (let ly = y + 110 * k; ly < y + h - 20 * k; ly += 56 * k) { ctx.beginPath(); ctx.moveTo(x + 30 * k, ly); ctx.lineTo(x + w - 30 * k, ly); ctx.stroke(); }
}
function drawReport(ctx, r) {
  const k = W / 1080; const w = 760 * k, h = 640 * k, x = (W - w) / 2, y = H * (r.y ?? .14);
  ctx.save(); ctx.globalAlpha = r.a ?? 1; const sc = r.s ?? 1; ctx.translate(W / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -(y + h / 2));
  paper(ctx, x, y, w, h, k, -.03);
  ctx.fillStyle = '#1f3a5f'; ctx.font = `900 ${58 * k}px Mont`; ctx.textAlign = 'center'; ctx.fillText('REPORT CARD', W / 2, y + 85 * k);
  ctx.font = `800 ${30 * k}px Mont`; ctx.fillStyle = '#666'; ctx.fillText('STUDENT: BISCUIT  •  MRS. HIGGINS', W / 2, y + 135 * k);
  const rows = [['READING', 'A', '#2a9d4a'], ['WRITING', 'B', '#2a9d4a'], ['MATH', 'F', '#d62828']];
  rows.forEach(([sub, gr, col], i) => {
    if (i >= (r.n || 0)) return; const ry = y + (240 + i * 120) * k;
    ctx.textAlign = 'left'; ctx.fillStyle = '#222'; ctx.font = `900 ${60 * k}px Mont`; ctx.fillText(sub, x + 70 * k, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = col; ctx.font = `900 ${84 * k}px Mont`; ctx.fillText(gr, x + w - 80 * k, ry + 8 * k);
  });
  if ((r.n || 0) >= 3 && r.stamp > 0) {
    const st = r.stamp; ctx.save(); ctx.translate(x + w - 150 * k, y + 470 * k); ctx.rotate(-.25); const ss = 2.2 - 1.2 * Math.min(1, st * 4); ctx.scale(ss, ss);
    ctx.globalAlpha *= Math.min(1, st * 4); ctx.strokeStyle = '#d62828'; ctx.lineWidth = 10 * k; ctx.beginPath(); ctx.arc(0, 0, 70 * k, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d62828'; ctx.font = `900 ${34 * k}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SEE ME', 0, 0); ctx.restore();
  }
  ctx.restore();
}
function drawSheet(ctx, s) {
  const k = W / 1080; const w = 760 * k, h = 520 * k, x = (W - w) / 2, y = H * (s.y ?? .12);
  ctx.save(); ctx.globalAlpha = s.a ?? 1; paper(ctx, x, y, w, h, k, .025);
  ctx.fillStyle = '#1f3a5f'; ctx.font = `900 ${50 * k}px Mont`; ctx.textAlign = 'center'; ctx.fillText('HOMEWORK', W / 2, y + 80 * k);
  ctx.textAlign = 'left'; ctx.fillStyle = '#222'; ctx.font = `900 ${110 * k}px Mont`; ctx.fillText('2 + 2 =', x + 70 * k, y + 300 * k);
  const wr = s.written || 0;
  if (wr > 0) { const word = 'BONE'; const nch = Math.ceil(wr * word.length); ctx.fillStyle = '#e07a1a'; ctx.font = `900 ${118 * k}px Mont`; ctx.save(); ctx.translate(x + 500 * k, y + 300 * k); ctx.rotate(-.06); ctx.fillText(word.slice(0, nch), 0, 0); ctx.restore(); }
  if (s.paw) { ctx.fillStyle = 'rgba(120,70,30,.75)'; const px = x + w - 140 * k, py = y + h - 110 * k; [[0, 0, 34], [-42, -44, 16], [-12, -60, 16], [22, -60, 16], [50, -42, 16]].forEach(([a, b, r]) => { ctx.beginPath(); ctx.ellipse(px + a * k, py + b * k, r * k, r * 1.2 * k, 0, 0, 7); ctx.fill(); }); }
  ctx.restore();
}

function drawWord(ctx, w, t) {
  const k = W / 1080, age = t - w.start; const pop = Math.min(1, Math.max(0, age / .09));
  const sc = .82 + .18 * (1 - Math.pow(1 - pop, 3)) + (age < .12 ? Math.sin(age / .12 * Math.PI) * .05 : 0);
  const size = 92 * k; ctx.save(); ctx.translate(W / 2, H * .62); ctx.scale(sc, sc);
  ctx.font = `800 ${size}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 10 * k; ctx.shadowOffsetY = 5 * k;
  ctx.lineWidth = 13 * k; ctx.strokeStyle = '#1a1a1a'; ctx.strokeText(w.w, 0, 0);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = '#ffffff'; ctx.fillText(w.w, 0, 0);
  ctx.restore();
}

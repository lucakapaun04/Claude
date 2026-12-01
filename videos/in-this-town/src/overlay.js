import { clamp, rng, easeOut } from './lib.js';

let W, H, cards, grain, tmp, tctx;
const COLORS = { g: '#3dff7a', r: '#ff3030', y: '#ffd21f', w: '#ffffff' };

export function initOverlay(w, h, tl) {
  W = w; H = h;
  cards = tl.cards.map((c, i) => ({ ...c, show: c.start - .04, hide: Math.min((tl.cards[i + 1]?.start ?? 99) - .04, c.end + .55) }));
  grain = document.createElement('canvas'); grain.width = 512; grain.height = 512;
  const g = grain.getContext('2d'); const id = g.createImageData(512, 512); const r = rng(99);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
  tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tctx = tmp.getContext('2d');
}

function parse(text) {
  // "[r]8,412[/r] LEFT" -> [{w:'8,412', c:'r'}, {w:'LEFT'}]
  const words = []; let color = null;
  const re = /\[(\/?)([gryw])\]|([^\s\[]+)|(\s+)/g; let m;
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
  const solo = /^[\d,]+$/.test(plain);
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
  // subtitles
  if (!fx.black) for (const c of cards) if (t >= c.show && t < c.hide) drawSubtitle(ctx, c, t);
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

import { clamp, easeOut, easeInOut, lerp } from './lib.js';

let W, H, K, cards;
export function initOverlay(w, h, tl) { W = w; H = h; K = W / 1080; cards = tl.cards.map((c, i, a) => ({ ...c, hide: (a[i + 1]?.start ?? c.end + .5) })); }

function caption(ctx, text, age) {
  const size = 66 * K, y = H * .6;
  ctx.save(); ctx.font = `800 ${size}px Mont`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const s = 1 + .08 * Math.max(0, 1 - age / .08); ctx.translate(W / 2, y); ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14 * K; ctx.shadowOffsetY = 4 * K;
  ctx.lineWidth = 9 * K; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(text, 0, 0);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = '#ffffff'; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// fake profile screen with a finger tapping "Folgen"
function followScreen(ctx, f, t, avatar) {
  const u = f.u; // 0..1 over the shot
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1f6fd6'); bg.addColorStop(1, '#2e86e8'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const zoom = 1 + .06 * easeInOut(u);
  ctx.save(); ctx.translate(W / 2, H * .55); ctx.scale(zoom, zoom); ctx.rotate(-.04 + .02 * u);
  const pw = 640 * K, ph = 1240 * K; ctx.translate(-pw / 2, -ph / 2);
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 50 * K; ctx.fillStyle = '#0d0d10'; ctx.beginPath(); ctx.roundRect(0, 0, pw, ph, 60 * K); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#161618'; ctx.beginPath(); ctx.roundRect(14 * K, 14 * K, pw - 28 * K, ph - 28 * K, 48 * K); ctx.fill();
  // avatar
  const ax = pw / 2, ay = 210 * K, ar = 92 * K;
  ctx.save(); ctx.beginPath(); ctx.arc(ax, ay, ar, 0, 7); ctx.clip(); if (avatar) ctx.drawImage(avatar, ax - ar, ay - ar, ar * 2, ar * 2); ctx.restore();
  ctx.lineWidth = 6 * K; ctx.strokeStyle = '#2e86e8'; ctx.beginPath(); ctx.arc(ax, ay, ar + 3 * K, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.font = `800 ${38 * K}px Mont`; ctx.fillText('PaulHatTipps', ax, ay + ar + 58 * K);
  ctx.fillStyle = '#9a9aa2'; ctx.font = `800 ${22 * K}px Mont`; ctx.fillText('@paulhattipps', ax, ay + ar + 92 * K);
  // stats
  [['12', 'Folge ich'], ['2,4 Mio.', 'Follower'], ['48 Mio.', 'Likes']].forEach(([n, l], i) => { const x = pw * (.22 + i * .28); ctx.fillStyle = '#fff'; ctx.font = `800 ${30 * K}px Mont`; ctx.fillText(n, x, ay + ar + 150 * K); ctx.fillStyle = '#9a9aa2'; ctx.font = `800 ${20 * K}px Mont`; ctx.fillText(l, x, ay + ar + 180 * K); });
  // follow button (turns grey after the tap)
  const tap = f.tap; const done = tap > .5; const bx = pw / 2 - 150 * K, by = ay + ar + 215 * K, bw = 300 * K, bh = 70 * K; const press = tap > .3 && tap < .7 ? .94 : 1;
  ctx.save(); ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(press, press);
  ctx.fillStyle = done ? '#3a3a40' : '#fe2c55'; ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 12 * K); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = `800 ${30 * K}px Mont`; ctx.textBaseline = 'middle'; ctx.fillText(done ? 'Gefolgt' : 'Folgen', 0, 2 * K); ctx.restore();
  // video grid
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < 9; i++) { const gx = 20 * K + (i % 3) * (pw - 40 * K) / 3, gy = by + bh + 50 * K + Math.floor(i / 3) * 250 * K; ctx.fillStyle = ['#2a2a30', '#32323a', '#26262c'][i % 3]; ctx.fillRect(gx + 3 * K, gy, (pw - 40 * K) / 3 - 6 * K, 245 * K); }
  ctx.restore();
  // finger (comes in from the bottom, taps the button, stays)
  const fx = W / 2 + 10 * K, target = H * .55 + (-1240 / 2 + 210 + 92 + 215 + 35) * K * zoom;
  const fy = lerp(H + 200 * K, target, easeOut(clamp(f.finger))) + (tap > .2 && tap < .6 ? 18 * K : 0);
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(-.12);
  const fw = 120 * K; const gr = ctx.createLinearGradient(-fw / 2, 0, fw / 2, 0); gr.addColorStop(0, '#d79a78'); gr.addColorStop(.5, '#f1c1a0'); gr.addColorStop(1, '#c98b6a');
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30 * K; ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(-fw / 2, 0, fw, H * .7, fw / 2); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,235,225,.8)'; ctx.beginPath(); ctx.roundRect(-fw * .32, 14 * K, fw * .64, fw * .75, fw * .3); ctx.fill();
  ctx.strokeStyle = 'rgba(150,90,70,.35)'; ctx.lineWidth = 3 * K; for (const y of [fw * 1.25, fw * 1.4]) { ctx.beginPath(); ctx.moveTo(-fw * .35, y); ctx.quadraticCurveTo(0, y + 8 * K, fw * .35, y); ctx.stroke(); }
  ctx.restore();
}

export function drawOverlay(ctx, gl, t, fx) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (fx.follow) { followScreen(ctx, fx.follow, t, fx.avatar); }
  else {
    ctx.drawImage(gl, 0, 0, W, H);
    if (fx.red) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(255,${Math.round(255 - 150 * fx.red)},${Math.round(255 - 150 * fx.red)},1)`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(255,40,40,${.12 * fx.red})`; ctx.fillRect(0, 0, W, H); }
  }
  if (!fx.follow) { const c = [...cards].reverse().find(c => t >= c.start - .02 && t < c.hide); if (c) caption(ctx, c.text, Math.max(0, t - c.start)); }
  if (fx.black) { ctx.fillStyle = `rgba(0,0,0,${fx.black})`; ctx.fillRect(0, 0, W, H); }
}

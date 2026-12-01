import * as THREE from 'three';
import { canvasTex, rng } from './lib.js';

const rep = (t, x = 1, y = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };

function speckle(g, w, h, r, n, a, size = 2) {
  for (let i = 0; i < n; i++) { const v = r() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * a})`; g.fillRect(r() * w, r() * h, size * (r() + .3), size * (r() + .3)); }
}

export function brickTex() {
  const r = rng(21);
  return rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b9a58a'; g.fillRect(0, 0, w, h);
    const bh = 16, bw = 64;
    for (let y = 0; y < h; y += bh) for (let x = -bw; x < w; x += bw) {
      const ox = (y / bh) % 2 ? bw / 2 : 0; const l = .82 + r() * .3;
      const c = new THREE.Color('#c98a5a').multiplyScalar(l).lerp(new THREE.Color('#d8b08a'), r() * .35);
      g.fillStyle = '#' + c.getHexString(); g.fillRect(x + ox + 1.5, y + 1.5, bw - 3, bh - 3);
    }
    speckle(g, w, h, r, 2500, .12);
  }), 40, 6);
}

export function concreteTex(base = '#c9bca5', seed = 4) {
  const r = rng(seed);
  return rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const c = new THREE.Color(base).multiplyScalar(.75 + r() * .4); g.fillStyle = '#' + c.getHexString(); g.globalAlpha = .35; g.beginPath(); g.ellipse(r() * w, r() * h, 4 + r() * 14, 3 + r() * 9, r() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    // pour lines (courses)
    for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(70,55,40,.18)'; g.fillRect(0, y, w, 3); }
    speckle(g, w, h, r, 3000, .15);
  }), 24, 6);
}

export function groundTex() {
  const r = rng(31);
  return rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b8a27a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const c = new THREE.Color(r() < .35 ? '#8f9a5a' : '#a78f66').multiplyScalar(.85 + r() * .3); g.fillStyle = '#' + c.getHexString(); g.globalAlpha = .4; g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 16, 0, 7); g.fill(); }
    g.globalAlpha = 1; speckle(g, w, h, r, 4000, .2);
  }));
}

export function earthTex() {
  const r = rng(32);
  return rep(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7a5c3e'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { g.fillStyle = `rgba(40,25,10,${.1 + r() * .15})`; g.fillRect(0, y + r() * 10, w, 6 + r() * 8); }
    speckle(g, w, h, r, 2500, .3);
  }));
}

export function pavingTex() {
  const r = rng(41);
  return rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6e6a66'; g.fillRect(0, 0, w, h);
    const s = 32;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      const c = new THREE.Color('#a49d94').multiplyScalar(.8 + r() * .35); g.fillStyle = '#' + c.getHexString(); g.beginPath(); g.roundRect(x + 2, y + 2, s - 4, s - 4, 5); g.fill();
    }
    speckle(g, w, h, r, 2500, .15);
  }));
}

export function marbleTex(base = '#efe8dc', vein = 'rgba(120,110,100,.35)', seed = 5) {
  const r = rng(seed);
  return rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = vein; g.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 12; k++) { x += (r() - .3) * 50; y += (r() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
  }));
}

// granite: speckled
export function graniteTex(base, seed = 6) {
  const r = rng(seed);
  return rep(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = r(); g.fillStyle = v < .4 ? 'rgba(20,20,25,.6)' : v < .7 ? 'rgba(255,255,255,.5)' : 'rgba(150,90,80,.4)'; g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5); }
  }), 2, 6);
}

export function woodTex() {
  const r = rng(51);
  return rep(canvasTex(128, 512, (g, w, h) => {
    g.fillStyle = '#9a6a3e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,35,15,${.1 + r() * .2})`; g.fillRect(r() * w, 0, 1 + r() * 3, h); }
  }));
}

export function paperTex() {
  const r = rng(61);
  return rep(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h);
    // quilted diamond emboss
    g.strokeStyle = 'rgba(150,150,170,.25)'; g.lineWidth = 2;
    for (let i = -h; i < w + h; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    speckle(g, w, h, r, 600, .05);
  }), 30, 4);
}

// interior wall decoration of the rotunda (unwrapped cylinder, 8 bays)
export function interiorTex() {
  const W = 4096, H = 1024, r = rng(71);
  return canvasTex(W, H, (g) => {
    // H spans y = 0 .. 21.65 m (top row = top)
    const Y = m => H - m / 21.65 * H;
    const bay = W / 8;
    // attic zone (12.6 – 21.65)
    g.fillStyle = '#e7dccb'; g.fillRect(0, 0, W, Y(12.6));
    for (let i = 0; i < 64; i++) {
      const x = i * W / 64;
      g.fillStyle = i % 4 === 2 ? '#7a2e2e' : '#d9cdb8'; g.fillRect(x + 6, Y(19.6), W / 64 - 12, Y(14.4) - Y(19.6));
      g.strokeStyle = '#b5a68e'; g.lineWidth = 3; g.strokeRect(x + 6, Y(19.6), W / 64 - 12, Y(14.4) - Y(19.6));
    }
    // blind windows
    for (let b = 0; b < 8; b++) for (let k = 0; k < 3; k++) { const x = b * bay + bay * (.28 + k * .22); g.fillStyle = '#3a332c'; g.fillRect(x - 22, Y(19.0), 44, Y(15.2) - Y(19.0)); g.strokeStyle = '#f3ead8'; g.lineWidth = 6; g.strokeRect(x - 22, Y(19.0), 44, Y(15.2) - Y(19.0)); }
    // cornices
    const cornice = (m, t) => { const gr = g.createLinearGradient(0, Y(m + t), 0, Y(m)); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(1, '#9d907c'); g.fillStyle = gr; g.fillRect(0, Y(m + t), W, Y(m) - Y(m + t)); };
    // main order (0 – 12.6): marble revetment panels
    for (let x = 0; x < W; x += 128) for (let y = Y(12.0); y < Y(0); y += 96) {
      const c = new THREE.Color(['#ece3d3', '#d8c7a8', '#efe6d8'][Math.floor(r() * 3)]); g.fillStyle = '#' + c.getHexString(); g.fillRect(x + 2, y + 2, 124, 92);
    }
    for (let b = 0; b < 8; b++) {
      const cx = b * bay + bay / 2;
      if (b === 0) { // entrance (faces the portico)
        const gr = g.createLinearGradient(0, Y(11), 0, Y(0)); gr.addColorStop(0, '#2a2018'); gr.addColorStop(1, '#4a3a28');
        g.fillStyle = gr; g.fillRect(cx - 150, Y(11.0), 300, Y(0) - Y(11.0)); continue;
      }
      // niche: dark recess with semicircular or rectangular head
      const nw = b % 2 ? 330 : 300; const gr = g.createLinearGradient(cx - nw / 2, 0, cx + nw / 2, 0);
      gr.addColorStop(0, '#5b4b3a'); gr.addColorStop(.5, '#8c7a62'); gr.addColorStop(1, '#4a3c2e');
      g.fillStyle = gr; g.beginPath();
      if (b === 4) { g.rect(cx - nw / 2, Y(10.6), nw, Y(0) - Y(10.6)); g.arc(cx, Y(10.6), nw / 2, Math.PI, 0); } else g.rect(cx - nw / 2, Y(11.2), nw, Y(0) - Y(11.2));
      g.fill();
      // aedicula between bays
      const ax = b * bay;
      g.fillStyle = '#c99d5a'; g.fillRect(ax - 70, Y(5.8), 140, Y(0.6) - Y(5.8));
      g.fillStyle = '#7a2e2e'; g.fillRect(ax - 44, Y(5.0), 88, Y(1.6) - Y(5.0));
      g.fillStyle = '#efe6d6'; g.beginPath(); g.moveTo(ax - 90, Y(5.8)); g.lineTo(ax, Y(7.2)); g.lineTo(ax + 90, Y(5.8)); g.closePath(); g.fill();
    }
    cornice(12.0, .6); cornice(20.8, .85);
    g.fillStyle = '#8a7c66'; g.fillRect(0, Y(0.6), W, Y(0) - Y(0.6));
  });
}

// floor: grid of squares with inscribed circles and squares (porphyry, granite, giallo)
export function floorTex() {
  const S = 2048;
  return canvasTex(S, S, (g) => {
    g.fillStyle = '#d9cfbd'; g.fillRect(0, 0, S, S);
    const n = 9, c = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * c, y = j * c, alt = (i + j) % 2;
      g.fillStyle = '#e8d4a2'; g.fillRect(x + 6, y + 6, c - 12, c - 12);                 // giallo antico frame
      if (alt) { g.fillStyle = '#7d2b2b'; g.beginPath(); g.arc(x + c / 2, y + c / 2, c * .36, 0, 7); g.fill(); }   // porphyry disc
      else { g.fillStyle = '#5d625f'; g.fillRect(x + c * .16, y + c * .16, c * .68, c * .68); g.fillStyle = '#7d2b2b'; g.fillRect(x + c * .3, y + c * .3, c * .4, c * .4); }
      g.strokeStyle = '#efe6d6'; g.lineWidth = 6; g.strokeRect(x + 6, y + 6, c - 12, c - 12);
    }
  });
}

export function pumiceTex() {
  const r = rng(81);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9b958c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(40,36,32,${.3 + r() * .5})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill(); }
  });
}

export function inscriptionTex() {
  return canvasTex(2048, 128, (g, w, h) => {
    g.fillStyle = '#d8cdb8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b241c'; g.font = '84px Bebas'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('M · AGRIPPA · L · F · COS · TERTIVM · FECIT', w / 2, h / 2 + 4);
  });
}

export function skyGradTex(stops) {
  return canvasTex(8, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function cloudTex() {
  const r = rng(91);
  return canvasTex(512, 256, (g, w, h) => {
    for (let i = 0; i < 70; i++) {
      const x = w * .15 + r() * w * .7, y = h * .35 + r() * h * .35, rad = 30 + r() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  });
}

export function latticeTex() {
  return canvasTex(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#f2c230'; g.lineWidth = 14;
    g.strokeRect(7, -10, w - 14, h + 20);
    for (let y = 0; y < h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 64); g.lineTo(0, y + 128); g.stroke(); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
}

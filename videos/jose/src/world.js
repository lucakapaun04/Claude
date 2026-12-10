// Sets: Sahuayo (plaza, church, adobe streets, cemetery, mountains), church interior (+ home room), battlefield.
import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, rng, cobbleTex, plankTex, glowSpriteTex, smokeTex, v3 } from './lib.js';

const glowCache = {};
export function glow(color, size, opacity = 1) {
  glowCache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
function dome(r = 600) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); m.renderOrder = -10; return m;
}
const SKY = {};
function skyCanvas(stops, stars = 0, sunPos = null, sunCol = '#fff2c8', seed = 3) {
  return canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(seed);
    for (let i = 0; i < stars; i++) { const y = r() * h * .45; g.fillStyle = `rgba(255,255,255,${.25 + r() * .75})`; const s = r() < .08 ? 2.2 : 1.1; g.fillRect(r() * w, y, s, s); }
    if (sunPos) { const [sx, sy, sr] = sunPos; const rg = g.createRadialGradient(sx * w, sy * h, 0, sx * w, sy * h, sr * h); rg.addColorStop(0, sunCol); rg.addColorStop(.08, sunCol); rg.addColorStop(.2, sunCol + '66'); rg.addColorStop(1, sunCol + '00'); g.fillStyle = rg; g.fillRect(0, 0, w, h); }
    // soft clouds
    if (!stars) for (let i = 0; i < 26; i++) { const cx = r() * w, cy = h * (.15 + r() * .28), rr = 30 + r() * 80; const cg = g.createRadialGradient(cx, cy, 0, cx, cy, rr); cg.addColorStop(0, 'rgba(255,250,240,.38)'); cg.addColorStop(1, 'rgba(255,250,240,0)'); g.fillStyle = cg; g.beginPath(); g.ellipse(cx, cy, rr * 2.2, rr * .6, 0, 0, 7); g.fill(); }
  });
}
function sunLight(scene, size = 60) {
  const d = new THREE.DirectionalLight('#fff', 3); d.castShadow = true; d.shadow.mapSize.set(4096, 4096);
  const c = d.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 400; d.shadow.bias = -.0005; d.shadow.normalBias = .04;
  scene.add(d, d.target); return d;
}
export function moodSet(R, m) {
  const M = R.moods[m]; R.sun.color.set(M.sun[0]); R.sun.intensity = M.sun[1]; R.sun.position.copy(M.sun[2]); R.sun.target.position.copy(M.sun[3] || v3(0, 0, 0));
  R.hemi.color.set(M.hemi[0]); R.hemi.groundColor.set(M.hemi[1]); R.hemi.intensity = M.hemi[2];
  R.scene.fog.color.set(M.fog[0]); R.scene.fog.near = M.fog[1]; R.scene.fog.far = M.fog[2];
  if (R.sky) { SKY[m] ||= M.sky(); R.sky.material.map = SKY[m]; R.sky.material.needsUpdate = true; }
  R.exposure = M.exp || 1; R.mood = m;
  (R.lamps || []).forEach(l => l.set(!!M.lamps));
}

// ---------------------------------------------------------------- props
export function makeLantern(on = true, light = true, inten = 6) {
  const g = new THREE.Group(); const iron = mat('#1a1612', { roughness: .5, metalness: .5 });
  g.add(mesh(new THREE.CylinderGeometry(.06, .1, .06, 4), iron, 0, .26, 0)); g.add(mesh(new THREE.CylinderGeometry(.1, .08, .04, 4), iron, 0, -.02, 0));
  const glass = mesh(new THREE.CylinderGeometry(.085, .075, .24, 4), new THREE.MeshStandardMaterial({ toneMapped: false, color: '#ffd28a', emissive: '#ffb050', emissiveIntensity: 2.2, transparent: true, opacity: .9 }), 0, .12, 0); g.add(glass);
  g.add(mesh(new THREE.TorusGeometry(.05, .006, 4, 10), iron, 0, .34, 0));
  const gl = glow('#ffb860', .9, .9); gl.position.y = .12; g.add(gl);
  let pl = null; if (light) { pl = new THREE.PointLight('#ffa850', inten, 9, 1.6); pl.position.y = .12; g.add(pl); }
  g.userData.on = on; g.userData.set = (v) => { g.userData.on = v; glass.material.emissiveIntensity = v ? 2.2 : 0; gl.visible = v; if (pl) pl.intensity = v ? inten : 0; };
  g.userData.flick = (t, seed = 0) => { if (!g.userData.on) return; const f = 1 + Math.sin(t * 17 + seed) * .06 + Math.sin(t * 7.3 + seed * 2) * .05; if (pl) pl.intensity = inten * f; gl.material.opacity = .85 * f; };
  return g;
}
export function makeCandle(h = .25, light = false, inten = 1.5) {
  const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(.025, .027, h, 12), mat('#f3ead6', { roughness: .4, emissive: '#ffcc88', emissiveIntensity: .12 }), 0, h / 2, 0));
  const fl = mesh(new THREE.SphereGeometry(.018, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }), 0, h + .03, 0); fl.scale.set(.7, 1.8, .7); g.add(fl);
  const gl = glow('#ffb860', .32, .8); gl.position.y = h + .03; g.add(gl);
  if (light) { const pl = new THREE.PointLight('#ffae5a', inten, 5, 1.8); pl.position.y = h + .06; g.add(pl); g.userData.pl = pl; }
  g.userData.flick = (t, seed = 0) => { const f = 1 + Math.sin(t * 19 + seed) * .08 + Math.sin(t * 8.7 + seed * 3) * .05; fl.scale.set(.7, 1.8 * f, .7); gl.material.opacity = .75 * f; if (g.userData.pl) g.userData.pl.intensity = inten * f; };
  return g;
}
export function cristeroFlagTex() {
  return canvasTex(768, 512, (g, w, h) => {
    g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, w / 3, h); g.fillStyle = '#f4efe2'; g.fillRect(w / 3, 0, w / 3, h); g.fillStyle = '#b8282c'; g.fillRect(w * 2 / 3, 0, w / 3, h);
    // Our Lady of Guadalupe, simplified with reverence: golden mandorla, blue-green star mantle, rose robe
    const cx = w / 2, cy = h * .47;
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; g.strokeStyle = 'rgba(214,168,58,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 92); g.lineTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 150); g.stroke(); }
    g.fillStyle = '#f2cf6a'; g.beginPath(); g.ellipse(cx, cy, 58, 128, 0, 0, 7); g.fill();
    g.fillStyle = '#c4566a'; g.beginPath(); g.moveTo(cx - 22, cy - 60); g.quadraticCurveTo(cx - 40, cy + 40, cx - 30, cy + 104); g.lineTo(cx + 30, cy + 104); g.quadraticCurveTo(cx + 40, cy + 40, cx + 22, cy - 60); g.closePath(); g.fill();
    g.fillStyle = '#2f6f74'; g.beginPath(); g.moveTo(cx, cy - 104); g.quadraticCurveTo(cx - 52, cy - 70, cx - 46, cy + 30); g.quadraticCurveTo(cx - 44, cy + 96, cx - 34, cy + 108); g.lineTo(cx - 18, cy + 108); g.quadraticCurveTo(cx - 28, cy + 10, cx - 14, cy - 62); g.quadraticCurveTo(cx, cy - 78, cx + 14, cy - 62); g.quadraticCurveTo(cx + 28, cy + 10, cx + 18, cy + 108); g.lineTo(cx + 34, cy + 108); g.quadraticCurveTo(cx + 44, cy + 96, cx + 46, cy + 30); g.quadraticCurveTo(cx + 52, cy - 70, cx, cy - 104); g.fill();
    g.fillStyle = '#f2d98a'; for (let i = 0; i < 14; i++) { const sx = cx + (i % 2 ? 1 : -1) * (26 + (i % 3) * 6), sy = cy - 60 + Math.floor(i / 2) * 22; g.beginPath(); g.arc(sx, sy, 2.4, 0, 7); g.fill(); }
    g.fillStyle = '#c99a70'; g.beginPath(); g.ellipse(cx, cy - 76, 11, 13, -.2, 0, 7); g.fill();
    g.fillStyle = '#c99a70'; g.beginPath(); g.ellipse(cx, cy - 34, 7, 12, 0, 0, 7); g.fill();
    g.fillStyle = '#1f1a2a'; g.beginPath(); g.moveTo(cx - 28, cy + 110); g.quadraticCurveTo(cx, cy + 122, cx + 28, cy + 110); g.quadraticCurveTo(cx, cy + 116, cx - 28, cy + 110); g.fill();
    g.fillStyle = '#7a1a1a'; g.font = '700 30px Cinzel'; g.textAlign = 'center'; g.fillText('¡VIVA CRISTO REY!', cx, h - 18);
    g.strokeStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
}
export function makeFlag(scale = 1) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.018, .018, 2.6, 8), mat('#5a3a1e', { roughness: .6 }), 0, 1.3, 0));
  g.add(mesh(new THREE.SphereGeometry(.035, 10, 8), mat('#c9a24a', { metalness: .8, roughness: .3 }), 0, 2.62, 0));
  const geo = new THREE.PlaneGeometry(1.2, .8, 24, 12); geo.translate(.6, 0, 0);
  const cloth = mesh(geo, new THREE.MeshStandardMaterial({ map: cristeroFlagTex(), side: THREE.DoubleSide, roughness: .85 }), .02, 2.15, 0); g.add(cloth);
  const base = geo.attributes.position.array.slice();
  g.userData.wave = (t, amt = 1) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; const k = x / 1.2; p.setZ(i, Math.sin(x * 4.2 - t * 5.5 + y * 1.2) * .12 * k * amt + Math.sin(x * 9 - t * 9) * .02 * k * amt); p.setY(i, y - k * k * .06 * (1.2 - amt)); } p.needsUpdate = true; geo.computeVertexNormals(); };
  g.scale.setScalar(scale); g.traverse(m => m.isMesh && (m.castShadow = true)); return g;
}
export function makeBugle() {
  const g = new THREE.Group(); const brass = mat('#d4a84a', { metalness: .9, roughness: .25 });
  const curve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0, 0, .25), v3(.06, 0, .32), v3(.1, 0, .2), v3(.08, 0, -.05), v3(.03, 0, -.1)]);
  g.add(mesh(new THREE.TubeGeometry(curve, 40, .012, 8), brass));
  const bell = mesh(new THREE.CylinderGeometry(.065, .014, .14, 20, 1, true), brass, .03, 0, -.16); bell.rotation.x = -Math.PI / 2; bell.material.side = THREE.DoubleSide; g.add(bell);
  g.add(mesh(new THREE.TorusGeometry(.02, .004, 6, 12), mat('#9a2a22'), .02, 0, .1));
  return g;
}
export function makeRifle() {
  const g = new THREE.Group(); g.add(mesh(rbox(.05, .08, .55, .02), mat('#5a3a1e', { roughness: .6 }), 0, 0, 0)); g.add(mesh(new THREE.CylinderGeometry(.012, .012, .7, 8).rotateX(Math.PI / 2), mat('#222', { metalness: .7, roughness: .4 }), 0, .03, .55));
  return g;
}
export function makeCross(h = 1.2, color = '#5a3a22', w = .08) {
  const g = new THREE.Group(); const m = mat(color, { roughness: .8 });
  g.add(mesh(box(w, h, w), m, 0, h / 2, 0)); g.add(mesh(box(h * .55, w, w), m, 0, h * .72, 0)); return g;
}
function marigolds(n, spread, seed) {
  const g = new THREE.Group(); const r = rng(seed);
  for (let i = 0; i < n; i++) { const f = mesh(new THREE.SphereGeometry(.05 + r() * .03, 8, 6), mat(r() < .7 ? '#f59a1a' : '#e8c020', { roughness: .7 }), (r() - .5) * spread, .04, (r() - .5) * spread * .6); g.add(f); }
  return g;
}
export { marigolds };

// ---------------------------------------------------------------- Sahuayo
function adobeTex(base, seed) {
  const r = rng(seed);
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '60,40,20'},${r() * .06})`; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 60, 6 + r() * 30, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(70,45,25,.18)'; g.fillRect(0, h * .9, w, h * .1);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(150,110,80,${r() * .25})`; g.fillRect(r() * w, h * (.6 + r() * .4), 20 + r() * 40, 8 + r() * 14); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function tileTex() {
  const t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8a3a22'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 24) { g.fillStyle = `hsl(${12 + (x * y) % 9},${50 + (x + y) % 15}%,${30 + ((x * 7 + y * 3) % 12)}%)`; g.beginPath(); g.roundRect(x + 1, y + 1, 22, 30, 9); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + 28, 24, 4); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const WALLS = ['#d9a066', '#e6c79a', '#c9705a', '#7fa3b8', '#e8dcc6', '#d98a8a', '#b9c48a', '#e0b050'];
function house(w, d, h, color, seed, opts = {}) {
  const g = new THREE.Group(); const r = rng(seed);
  const tex = adobeTex(color, seed); tex.repeat.set(w / 6, h / 6);
  const wall = new THREE.MeshStandardMaterial({ map: tex, roughness: .95 });
  g.add(mesh(box(w, h, d), wall, 0, h / 2, 0));
  g.add(mesh(box(w + .1, .45, d + .1), mat(new THREE.Color(color).multiplyScalar(.7).getStyle(), { roughness: .95 }), 0, .22, 0)); // skirting
  // pitched tile roof towards the street (+z)
  const tt = tileTex(); tt.repeat.set(w / 2, 1.5);
  const roof = mesh(box(w + .6, .18, d * .6), new THREE.MeshStandardMaterial({ map: tt, roughness: .8 }), 0, h + .45, d * .22); roof.rotation.x = .28; g.add(roof);
  g.add(mesh(box(w + .3, .3, .3), mat('#5a3a22'), 0, h - .1, d / 2 + .12)); // beam row
  for (let x = -w / 2 + .5; x < w / 2; x += .7) g.add(mesh(box(.12, .12, .5), mat('#4a2e1a'), x, h - .35, d / 2 + .25));
  // door + windows
  const dx = (r() - .5) * (w - 3); const doorM = new THREE.MeshStandardMaterial({ map: plankTex(['#5a3420', '#3e5a6a', '#6a2a22', '#2e4a3a'][seed % 4], seed), roughness: .8 });
  g.add(mesh(box(1.3, 2.3, .12), doorM, dx, 1.15, d / 2 + .02)); g.add(mesh(box(1.6, .2, .2), mat('#d9c9a8'), dx, 2.4, d / 2 + .05));
  for (const wx of [dx - 2.4, dx + 2.4]) {
    if (Math.abs(wx) > w / 2 - .8) continue;
    const win = new THREE.Group(); win.position.set(wx, 1.7, d / 2 + .02); g.add(win);
    const lit = new THREE.MeshStandardMaterial({ color: '#1e1610', emissive: '#ffa850', emissiveIntensity: 0 }); win.add(mesh(box(1.0, 1.2, .06), lit)); win.userData.lit = lit;
    win.add(mesh(box(1.25, .14, .2), mat('#e8dcc4'), 0, -.66, .06)); win.add(mesh(box(1.25, .14, .14), mat('#e8dcc4'), 0, .66, .04));
    for (let i = -2; i <= 2; i++) win.add(mesh(new THREE.CylinderGeometry(.015, .015, 1.2, 6), mat('#1a1410', { metalness: .5 }), i * .2, 0, .08));
    (g.userData.wins ||= []).push(win);
    if (r() < .6) { const pot = mesh(new THREE.CylinderGeometry(.16, .12, .24, 10), mat('#b8582e'), 0, -.48, .22); win.add(pot); const pl = mesh(new THREE.SphereGeometry(.2, 8, 6), mat(r() < .5 ? '#3e7a3a' : '#c84a6a'), 0, -.28, .22); pl.scale.y = .8; win.add(pl); }
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
function churchFacade() {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: adobeTex('#d8b48a', 41), roughness: .9 });
  const trim = mat('#efe2c8', { roughness: .8 });
  const W = 14, H = 14;
  g.add(mesh(box(W, H, 3), stone, 0, H / 2, 0));
  g.add(mesh(box(W * .55, 5, 3), stone, 0, H + 2.3, 0)); // gable block
  const tri = new THREE.Shape(); tri.moveTo(-4, 0); tri.lineTo(4, 0); tri.quadraticCurveTo(1.5, 1.4, 0, 3); tri.quadraticCurveTo(-1.5, 1.4, -4, 0);
  g.add(mesh(new THREE.ExtrudeGeometry(tri, { depth: 3, bevelEnabled: false }).translate(0, H + 4.8, -1.5), stone));
  // towers
  for (const s of [-1, 1]) {
    const t = new THREE.Group(); t.position.set(s * (W / 2 + 1.6), 0, 0); g.add(t);
    t.add(mesh(box(4.2, 19, 4.2), stone, 0, 9.5, 0)); t.add(mesh(box(4.6, .5, 4.6), trim, 0, 19.2, 0));
    // belfry
    const bf = new THREE.Group(); bf.position.y = 19.4; t.add(bf);
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) bf.add(mesh(box(.7, 4, .7), stone, x, 2, z));
    bf.add(mesh(box(4.2, .6, 4.2), trim, 0, 4.2, 0));
    for (const rot of [0, Math.PI / 2]) { const ar = mesh(new THREE.TorusGeometry(1.35, .25, 6, 16, Math.PI), stone, 0, 2.8, 0); ar.rotation.y = rot; ar.scale.z = 6; bf.add(ar); }
    const bell = mesh(new THREE.CylinderGeometry(.35, .75, 1.1, 16, 1, true), mat('#8a6a2a', { metalness: .8, roughness: .35, side: THREE.DoubleSide }), 0, 2.3, 0); bf.add(bell); t.userData.bell = bell; (g.userData.bells ||= []).push(bell);
    bf.add(mesh(new THREE.SphereGeometry(2.0, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c9a06a', { roughness: .7 }), 0, 4.5, 0));
    bf.add(mesh(new THREE.CylinderGeometry(.3, .4, .8, 10), trim, 0, 6.7, 0));
    const cr = makeCross(1.5, '#2a2218', .14); cr.position.y = 7.0; bf.add(cr);
  }
  // portal
  g.add(mesh(box(4.4, 6.4, .4), trim, 0, 3.2, 1.55));
  const arch = mesh(new THREE.CylinderGeometry(1.6, 1.6, .45, 24, 1, false, -Math.PI / 2, Math.PI), trim, 0, 5.4, 1.6); arch.rotation.x = Math.PI / 2; arch.rotation.z = Math.PI / 2; g.add(arch);
  const doors = new THREE.Group(); doors.position.set(0, 0, 1.78); g.add(doors);
  const doorM = new THREE.MeshStandardMaterial({ map: plankTex('#4a2c18', 77), roughness: .8 });
  for (const s of [-1, 1]) { const d = mesh(box(1.6, 5.2, .15), doorM, s * .82, 2.6, 0); doors.add(d); for (let i = 0; i < 4; i++) doors.add(mesh(new THREE.SphereGeometry(.05, 8, 6), mat('#2a2218', { metalness: .6 }), s * .82, 1 + i * 1.2, .1)); }
  g.userData.doors = doors;
  // rose window + niches
  const roseT = canvasTex(256, 256, (g, w, h) => { const c = ['#2a4a8a', '#8a2a3a', '#c8a03a', '#2a6a5a']; for (let i = 0; i < 16; i++) { g.fillStyle = c[i % 4]; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 128, i / 16 * 6.283, (i + 1) / 16 * 6.283); g.fill(); } g.strokeStyle = '#1a1410'; g.lineWidth = 6; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(i / 16 * 6.283) * 128, 128 + Math.sin(i / 16 * 6.283) * 128); g.stroke(); } for (const rr of [40, 85]) { g.beginPath(); g.arc(128, 128, rr, 0, 7); g.stroke(); } g.fillStyle = '#e8c86a'; g.beginPath(); g.arc(128, 128, 22, 0, 7); g.fill(); });
  const rose = mesh(new THREE.CircleGeometry(1.3, 24), new THREE.MeshStandardMaterial({ map: roseT, emissive: '#ffffff', emissiveMap: roseT, emissiveIntensity: .15, roughness: .3 }), 0, 9.6, 1.52); g.add(rose); g.userData.rose = rose;
  g.add(mesh(new THREE.TorusGeometry(1.35, .16, 8, 28), trim, 0, 9.6, 1.55));
  for (const s of [-1, 1]) { g.add(mesh(box(1.4, 2.6, .3), mat('#b89870'), s * 4, 7.2, 1.55)); g.add(mesh(new THREE.CapsuleGeometry(.28, .9, 4, 10), mat('#efe6d6'), s * 4, 7.1, 1.62)); }
  for (const y of [6.8, 12.6]) g.add(mesh(box(W + .4, .35, 3.3), trim, 0, y, .05));
  // nave behind
  g.add(mesh(box(W - 1, 12, 30), stone, 0, 6, -16));
  const roofM = mat('#b8a080', { roughness: .9 }); g.add(mesh(new THREE.CylinderGeometry(6.5, 6.5, 30, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), roofM, 0, 12, -16));
  const cup = mesh(new THREE.SphereGeometry(4.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c87a4a', { roughness: .6 }), 0, 17.5, -26); g.add(cup); g.add(mesh(new THREE.CylinderGeometry(4.6, 4.6, 3, 24), stone, 0, 16.5, -26));
  const cc = makeCross(2, '#2a2218', .18); cc.position.set(0, 22, -26); g.add(cc);
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
function tree(kind, seed) {
  const g = new THREE.Group(); const r = rng(seed);
  if (kind === 'palm') {
    const tr = mesh(new THREE.CylinderGeometry(.18, .28, 7, 10), mat('#8a6a4a'), 0, 3.5, 0); tr.rotation.z = (r() - .5) * .15; g.add(tr);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; const f = mesh(rbox(.5, .06, 3.2, .03), mat('#4a7a3a'), Math.cos(a) * 1.3, 6.9, Math.sin(a) * 1.3); f.rotation.set(0, -a + Math.PI / 2, 0); f.rotateX(.5); g.add(f); }
  } else if (kind === 'cypress') {
    g.add(mesh(new THREE.CylinderGeometry(.12, .16, 1, 8), mat('#4a3424'), 0, .5, 0));
    const c = mesh(new THREE.SphereGeometry(1, 14, 12), mat('#2e4a2e', { roughness: .9 }), 0, 3.6, 0); c.scale.set(.85, 3.3, .85); g.add(c);
  } else {
    const col = kind === 'jacaranda' ? ['#8a6ac8', '#9a7ad8', '#7a5ab8'] : ['#4a7a3a', '#5a8a44', '#3e6a32'];
    g.add(mesh(new THREE.CylinderGeometry(.2, .32, 3.4, 10), mat('#5a4030'), 0, 1.7, 0));
    for (let i = 0; i < 7; i++) { const b = mesh(new THREE.IcosahedronGeometry(1.2 + r() * .7, 1), mat(col[i % 3], { roughness: .9, flatShading: true }), (r() - .5) * 2.6, 3.6 + r() * 1.6, (r() - .5) * 2.6); g.add(b); }
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g;
}
function mountains(scene, R0 = 330, col = ['#5e7a58', '#6e865e', '#52684e'], seed = 4) {
  const r = rng(seed);
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2 + r() * .2; const h = 30 + r() * 55; const m = mesh(new THREE.ConeGeometry(60 + r() * 60, h, 7, 1), mat(col[i % 3], { roughness: 1, flatShading: true }), Math.cos(a) * R0, h / 2 - 6, Math.sin(a) * R0, false, false); m.rotation.y = r() * 3; m.scale.z = .6 + r() * .5; scene.add(m); }
}
export function papelPicado(a, b, n = 18, seed = 1) {
  const g = new THREE.Group(); const cols = ['#e84a6a', '#f0a030', '#3ab0d8', '#8ac040', '#b060d0', '#f4e04a'];
  const line = new THREE.CatmullRomCurve3([a, a.clone().lerp(b, .5).add(v3(0, -.8, 0)), b]);
  g.add(mesh(new THREE.TubeGeometry(line, 20, .01, 4), mat('#222'), 0, 0, 0, false, false));
  for (let i = 0; i < n; i++) { const p = line.getPoint((i + .5) / n); const f = mesh(new THREE.PlaneGeometry(.42, .5), new THREE.MeshStandardMaterial({ color: cols[(i + seed) % 6], side: THREE.DoubleSide, transparent: true, opacity: .95, roughness: .8 }), p.x, p.y - .27, p.z, false, false); f.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; g.add(f); }
  return g;
}

export function buildTown() {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#d8c8b0', 60, 380);
  const hemi = new THREE.HemisphereLight('#fff', '#6a5038', 1); scene.add(hemi); const sun = sunLight(scene, 70);
  const sky = dome(); scene.add(sky);
  const gt = canvasTex(512, 512, (g, w, h) => { const r = rng(31); g.fillStyle = '#8a8a52'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(${r() < .5 ? '90,110,50' : '170,140,90'},${r() * .3})`; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 14, 2 + r() * 8, r() * 3, 0, 7); g.fill(); } }); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(60, 60);
  const ground = mesh(new THREE.CircleGeometry(420, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }), 0, -.02, 0, false, true); scene.add(ground);
  const cob = cobbleTex('#a89078', 5); cob.repeat.set(12, 12);
  scene.add(mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: cob, roughness: .95 }), 0, 0, 0, false, true));
  const cob2 = cobbleTex('#9a8068', 6); cob2.repeat.set(3, 30);
  scene.add(mesh(new THREE.PlaneGeometry(8, 100).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: cob2, roughness: .95 }), 0, .005, 68, false, true));
  // church on north side of the plaza
  const church = churchFacade(); church.position.set(0, 0, -22); scene.add(church);
  // plaza: kiosk (bandstand), benches, trees
  const kiosk = new THREE.Group(); kiosk.position.set(0, 0, 2); scene.add(kiosk);
  kiosk.add(mesh(new THREE.CylinderGeometry(3.4, 3.6, .8, 8), mat('#d8c8a8'), 0, .4, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; kiosk.add(mesh(new THREE.CylinderGeometry(.09, .09, 3.2, 8), mat('#2a3a2a', { metalness: .4 }), Math.cos(a) * 3, 2.4, Math.sin(a) * 3)); }
  kiosk.add(mesh(new THREE.ConeGeometry(4, 1.8, 8), mat('#3a5a4a', { roughness: .6 }), 0, 4.9, 0));
  const r = rng(12);
  for (const [x, z, k] of [[-12, -8, 'jacaranda'], [12, -8, 'jacaranda'], [-13, 10, 'ash'], [13, 11, 'ash'], [-8, 15, 'palm'], [8, 15, 'palm'], [-15, 0, 'palm'], [15, -1, 'ash']]) { const t = tree(k, x * 7 + z); t.position.set(x, 0, z); scene.add(t); }
  for (const [x, z, ry] of [[-6, -6, 0], [6, -6, 0], [-6, 9, Math.PI], [6, 9, Math.PI]]) { const b = new THREE.Group(); b.add(mesh(rbox(2.2, .1, .5, .03), mat('#5a3a22'), 0, .5, 0)); b.add(mesh(rbox(2.2, .5, .08, .03), mat('#5a3a22'), 0, .8, -.22)); b.position.set(x, 0, z); b.rotation.y = ry; scene.add(b); }
  // houses: around the plaza (west/east/south) and along the south street
  const houses = [];
  const addH = (x, z, ry, w, i) => { const h = house(w, 7, 4.2 + (i % 3) * .5, WALLS[i % WALLS.length], i + 3); h.position.set(x, 0, z); h.rotation.y = ry; scene.add(h); houses.push(h); return h; };
  let i = 0;
  for (let z = -14; z <= 14; z += 9.5) { addH(-24, z, Math.PI / 2, 9, i++); addH(24, z, -Math.PI / 2, 9, i++); }
  for (const x of [-15, 15]) addH(x, 25, Math.PI, 11, i++);
  for (let z = 30; z <= 98; z += 10.5) { addH(-8.5, z, Math.PI / 2, 10, i++); addH(8.5, z, -Math.PI / 2, 10, i++); }
  // lamps on walls along the street + plaza
  const lamps = [];
  for (let z = 24; z <= 100; z += 10.5) for (const s of [-1, 1]) { const l = makeLantern(true, (Math.round(z) % 21 < 11) === (s > 0)); l.position.set(s * 4.7, 3.0, z + s * 2); scene.add(l); lamps.push(l); }
  for (const [x, z] of [[-17, -12], [17, -12], [-17, 14], [17, 14]]) { const post = new THREE.Group(); post.add(mesh(new THREE.CylinderGeometry(.07, .1, 3.2, 8), mat('#1a1612'), 0, 1.6, 0)); const l = makeLantern(true, true); l.position.y = 3.3; post.add(l); post.position.set(x, 0, z); scene.add(post); lamps.push(l); }
  // cemetery at the end of the street (z ~ 112)
  const cem = new THREE.Group(); cem.position.set(0, 0, 118); scene.add(cem);
  const wallM = new THREE.MeshStandardMaterial({ map: adobeTex('#cdbb9c', 91), roughness: .95 });
  for (const s of [-1, 1]) { cem.add(mesh(box(16, 2.2, .6), wallM, s * 10.5, 1.1, -8)); cem.add(mesh(box(.6, 2.2, 22), wallM, s * 18.5, 1.1, 3)); }
  cem.add(mesh(box(37, 2.2, .6), wallM, 0, 1.1, 14));
  for (const s of [-1, 1]) cem.add(mesh(box(1.1, 4.2, 1.1), wallM, s * 2.4, 2.1, -8));
  const garch = mesh(new THREE.TorusGeometry(2.4, .4, 8, 18, Math.PI), wallM, 0, 4.0, -8); cem.add(garch);
  const gc = makeCross(1.0, '#3a2a1e', .1); gc.position.set(0, 6.3, -8); cem.add(gc);
  const crosses = [];
  for (let k = 0; k < 34; k++) { const x = -15 + (k % 9) * 3.6 + (r() - .5), z = -4 + Math.floor(k / 9) * 4.2 + (r() - .5); if (Math.abs(x) < 3 && z < 2) continue; if (Math.abs(x - 5.5) < 3.6 && z > -1.5) continue; const c = makeCross(.9 + r() * .6, r() < .6 ? '#5a3e28' : '#e8e0d0', .08); c.position.set(x, 0, z); c.rotation.set((r() - .5) * .12, (r() - .5) * .3, (r() - .5) * .12); cem.add(c); crosses.push(c);
    if (r() < .5) { const mound = mesh(new THREE.SphereGeometry(.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8a6a4a'), x, 0, z + .9); mound.scale.set(.7, .3, 1.3); cem.add(mound); } }
  for (const [x, z] of [[-16, -5], [16, -5], [-16, 6], [16, 7], [-6, 12], [7, 12]]) { const t = tree('cypress', x * 3 + z); t.position.set(x, 0, z); cem.add(t); }
  const grave = new THREE.Group(); grave.position.set(5.5, 0, 2.5); cem.add(grave);
  const gm = mesh(new THREE.SphereGeometry(.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#7a5a3e'), 0, 0, 0); gm.scale.set(.7, .3, 1.4); grave.add(gm);
  const gcross = makeCross(1.1, '#5a3e28', .08); gcross.position.set(0, 0, -1.2); grave.add(gcross);
  const flowers = marigolds(26, 1.2, 9); flowers.position.set(0, .12, .1); grave.add(flowers);
  // fields + agave around town
  const agaveM = mat('#6a8a7a', { roughness: .8 });
  for (let k = 0; k < 160; k++) { const a = r() * 6.28, d = 45 + r() * 120; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 30 && z > -40 && z < 140) continue; const ag = new THREE.Group(); for (let j = 0; j < 7; j++) { const l = mesh(new THREE.ConeGeometry(.12, 1.3, 4), agaveM, 0, .5, 0, true, false); l.rotation.set(.6, j / 7 * 6.28, 0); l.position.set(Math.sin(j / 7 * 6.28) * .25, .4, Math.cos(j / 7 * 6.28) * .25); ag.add(l); } ag.position.set(x, 0, z); scene.add(ag); }
  for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = 50 + r() * 100; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 30 && z > -40 && z < 140) continue; const t = tree(r() < .3 ? 'palm' : 'ash', k + 300); t.position.set(x, 0, z); t.scale.setScalar(.9 + r() * .5); scene.add(t); }
  mountains(scene);
  // papel picado (for the final celebration)
  const picado = new THREE.Group(); scene.add(picado);
  for (let z = -16; z <= 16; z += 4) picado.add(papelPicado(v3(-22, 6, z), v3(22, 6, z + 1), 34, z));
  // federal decree poster on the church door (Calles Law)
  const decree = mesh(new THREE.PlaneGeometry(1.0, 1.4), new THREE.MeshStandardMaterial({ map: canvasTex(300, 420, (g, w, h) => { g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2018'; g.font = '700 30px Cinzel'; g.textAlign = 'center'; g.fillText('DECRETO', w / 2, 60); g.font = '600 18px Cinzel'; g.fillText('CULTO PÚBLICO', w / 2, 100); g.fillText('SUSPENDIDO', w / 2, 126); g.fillStyle = 'rgba(40,30,20,.5)'; for (let y = 160; y < 380; y += 22) g.fillRect(30, y, w - 60 - (y % 3) * 20, 6); g.fillStyle = '#8a2020'; g.beginPath(); g.arc(w - 70, h - 60, 30, 0, 7); g.fill(); g.fillStyle = '#c04040'; g.beginPath(); g.arc(w - 70, h - 60, 22, 0, 7); g.fill(); }), roughness: .9 }), 0, 0, 0, false, false);
  decree.position.set(.0, 2.6, -22 + 1.88); scene.add(decree);
  const chain = new THREE.Group(); for (let k = 0; k < 14; k++) { const l = mesh(new THREE.TorusGeometry(.06, .015, 6, 10), mat('#3a3a3a', { metalness: .8, roughness: .4 }), -.9 + k * .13, 2.0 + Math.sin(k / 13 * Math.PI) * -.15, 0); l.rotation.y = k % 2 ? Math.PI / 2 : 0; chain.add(l); } chain.position.set(0, 0, -22 + 1.92); scene.add(chain);
  const R = {
    scene, hemi, sun, sky, church, houses, lamps: lamps.map(l => ({ set: v => l.userData.set(v), l })), lampObjs: lamps, cem, crosses, grave, flowers, picado, decree, chain, kiosk,
    moods: {
      day: { sun: ['#fff0d8', 3.0, v3(60, 90, 50)], hemi: ['#e8f0ff', '#8a6a48', 1.25], fog: ['#cfd8e0', 90, 420], sky: () => skyCanvas([[0, '#5a8ac8'], [.4, '#9cc0e0'], [.5, '#e8e0d0'], [1, '#c8b090']]), exp: 1.0 },
      golden: { sun: ['#ffc080', 3.2, v3(-80, 32, 40)], hemi: ['#ffd8b0', '#6a4a30', 1.0], fog: ['#e8b888', 70, 380], sky: () => skyCanvas([[0, '#4a6aa0'], [.32, '#e8a878'], [.5, '#ffd8a0'], [1, '#b88a60']], 0, [.15, .46, .5], '#fff0c0'), exp: 1.05 },
      dawn: { sun: ['#ffc8a8', 2.2, v3(70, 22, -60)], hemi: ['#d8c8e8', '#5a4a48', 1.0], fog: ['#d8b8b8', 60, 360], sky: () => skyCanvas([[0, '#3a4a7a'], [.3, '#a888b0'], [.48, '#ffc8a8'], [1, '#8a7a7a']], 0, [.72, .47, .4], '#ffe8c8'), exp: 1.05 },
      dusk: { sun: ['#ff9a6a', 1.4, v3(-80, 14, 30)], hemi: ['#a8a0d0', '#3a2a2a', .8], fog: ['#6a5a78', 50, 320], sky: () => skyCanvas([[0, '#1a2448'], [.35, '#5a4a78'], [.48, '#e88a6a'], [1, '#3a2a30']], 0), exp: 1.0, lamps: 1 },
      night: { sun: ['#8aa8ff', .55, v3(-40, 80, -30)], hemi: ['#4a5a98', '#120e14', .42], fog: ['#141a30', 30, 260], sky: () => skyCanvas([[0, '#03050e'], [.4, '#0c1430'], [.5, '#1c2a50'], [1, '#05070e']], 900), exp: 1.0, lamps: 1 },
    },
  };
  return R;
}

// ---------------------------------------------------------------- church interior (+ home room at x = 60)
export function buildInterior() {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#2a2018', 20, 90);
  const hemi = new THREE.HemisphereLight('#ffe8c8', '#3a2a1e', .6); scene.add(hemi); const sun = sunLight(scene, 40);
  const stone = new THREE.MeshStandardMaterial({ map: adobeTex('#d8c4a4', 51), roughness: .9 });
  const floorT = cobbleTex('#8a7058', 8); floorT.repeat.set(6, 18);
  const L = 40, Wd = 13, Ht = 13;
  scene.add(mesh(new THREE.PlaneGeometry(Wd, L).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorT, roughness: .9 }), 0, 0, -L / 2 + 6, false, true));
  for (const s of [-1, 1]) { const w = mesh(box(.6, Ht, L), stone, s * Wd / 2, Ht / 2, -L / 2 + 6); scene.add(w); }
  scene.add(mesh(box(Wd, Ht, .6), stone, 0, Ht / 2, -L + 6)); scene.add(mesh(box(Wd, Ht, .6), stone, 0, Ht / 2, 6.3));
  const vault = mesh(new THREE.CylinderGeometry(Wd / 2, Wd / 2, L, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8dcc6', roughness: .9, side: THREE.DoubleSide }), 0, Ht, -L / 2 + 6, false, true); scene.add(vault);
  // pilasters + arches
  for (let z = 4; z > -L + 6; z -= 6) for (const s of [-1, 1]) { scene.add(mesh(box(.9, Ht, .9), mat('#e6d6b8'), s * (Wd / 2 - .5), Ht / 2, z)); }
  for (let z = 4; z > -L + 6; z -= 6) { const a = mesh(new THREE.TorusGeometry(Wd / 2 - .5, .35, 8, 28, Math.PI), mat('#e6d6b8'), 0, Ht, z); scene.add(a); }
  // high windows + light shafts
  const shafts = [];
  for (let z = 1; z > -L + 8; z -= 6) for (const s of [-1, 1]) {
    const win = mesh(new THREE.PlaneGeometry(1.4, 2.6), new THREE.MeshBasicMaterial({ color: '#fff2d0', toneMapped: false }), s * (Wd / 2 - .32), 9.5, z); win.rotation.y = -s * Math.PI / 2; scene.add(win);
    const sh = mesh(new THREE.CylinderGeometry(.8, 2.2, 13, 16, 1, true).translate(0, -6.5, 0), new THREE.MeshBasicMaterial({ color: '#ffe0a8', transparent: true, opacity: .05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }), s * (Wd / 2 - .4), 9.6, z, false, false);
    sh.rotation.z = s * .55; scene.add(sh); shafts.push(sh, win);
  }
  // altar + golden retablo
  const altar = new THREE.Group(); altar.position.set(0, 0, -L + 7); scene.add(altar);
  altar.add(mesh(box(8, .5, 4), mat('#cbb89a'), 0, .25, 1)); altar.add(mesh(rbox(3.2, 1.1, 1.1, .05), mat('#efe6d6'), 0, 1.05, 1.6));
  altar.add(mesh(box(.04, .04, .04), mat('#fff'), 0, 0, 0));
  const gold = mat('#c9a04a', { metalness: .85, roughness: .35 });
  const ret = new THREE.Group(); ret.position.set(0, 0, .2); altar.add(ret);
  ret.add(mesh(box(9, 10, .5), mat('#6a4a2a', { roughness: .6 }), 0, 5.5, 0));
  for (const x of [-3.8, -1.3, 1.3, 3.8]) ret.add(mesh(new THREE.CylinderGeometry(.22, .25, 8.5, 12), gold, x, 5.2, .4));
  for (const y of [1.2, 5.6, 9.8]) ret.add(mesh(box(9.2, .35, .6), gold, 0, y, .35));
  for (const [x, y] of [[-2.55, 3.4], [2.55, 3.4], [-2.55, 7.7], [2.55, 7.7]]) { ret.add(mesh(box(1.6, 2.6, .2), mat('#2a1e18'), x, y, .32)); ret.add(mesh(new THREE.CapsuleGeometry(.3, .9, 4, 10), mat('#d8ccb8'), x, y - .2, .5)); }
  const crucifix = makeCross(3.2, '#3a2416', .18); crucifix.position.set(0, 3.2, .6); ret.add(crucifix);
  const glowAlt = glow('#ffd890', 7, .25); glowAlt.position.set(0, 6, 1); ret.add(glowAlt);
  const candles = [];
  for (let k = 0; k < 8; k++) { const c = makeCandle(.5, k === 2 || k === 5, 2.4); c.position.set(-1.4 + k * .4, 1.6, 1.4); altar.add(c); candles.push(c); }
  for (let k = 0; k < 2; k++) { const st = new THREE.Group(); st.add(mesh(new THREE.CylinderGeometry(.05, .15, 1.6, 10), gold, 0, .8, 0)); const c = makeCandle(.6, true, 3); c.position.y = 1.6; st.add(c); candles.push(c); st.position.set(k ? 2.6 : -2.6, .5, 2.2); altar.add(st); }
  // pews (worship mood)
  const pews = new THREE.Group(); scene.add(pews);
  const pewM = new THREE.MeshStandardMaterial({ map: plankTex('#6a4228', 31), roughness: .7 });
  for (let z = 2; z > -L + 14; z -= 2.1) for (const s of [-1, 1]) { const p = new THREE.Group(); p.add(mesh(box(4.2, .1, .6), pewM, 0, .5, 0)); p.add(mesh(box(4.2, .8, .1), pewM, 0, .85, -.3)); for (const x of [-2, 2]) p.add(mesh(box(.1, .95, .65), pewM, x, .47, 0)); p.position.set(s * 3.2, 0, z); pews.add(p); }
  // stable mood: hay, broken pews, tethered horses' trough
  const stable = new THREE.Group(); scene.add(stable);
  const hayM = mat('#c8a860', { roughness: 1 }); const r = rng(5);
  for (let k = 0; k < 26; k++) { const h = mesh(new THREE.SphereGeometry(.8 + r() * .6, 10, 8), hayM, (r() - .5) * 10, 0, -2 - r() * 28); h.scale.set(1.4, .45, 1.1); stable.add(h); }
  for (let k = 0; k < 6; k++) { const b = mesh(rbox(1.2, .7, .8, .05), hayM, -5 + (k % 2) * .4, .35 + Math.floor(k / 2) * 0, -6 - k * 3); stable.add(b); }
  for (let k = 0; k < 7; k++) { const p = mesh(box(3.6, .1, .55), pewM, 4.5, .3 + k * .14, -10 - k * .3); p.rotation.set(r() * .3, .4 + r() * .4, r() * .4); stable.add(p); }
  stable.add(mesh(rbox(3, .6, .7, .05), mat('#5a3a22'), -4.8, .3, -16));
  // shrine mood: side altar with reliquary
  const shrine = new THREE.Group(); shrine.position.set(-5.6, 0, -11); shrine.rotation.y = Math.PI / 2; scene.add(shrine);
  shrine.add(mesh(box(4.6, 7, .4), mat('#6a4a2a'), 0, 3.5, -.3));
  for (const x of [-1.9, 1.9]) shrine.add(mesh(new THREE.CylinderGeometry(.16, .18, 6, 12), gold, x, 3.2, 0));
  shrine.add(mesh(box(4.8, .3, .6), gold, 0, 6.3, 0));
  shrine.add(mesh(box(3.2, 1.0, 1.4), mat('#efe6d6'), 0, .5, .6));
  const rel = new THREE.Group(); rel.position.set(0, 1.0, .6); shrine.add(rel);
  rel.add(mesh(rbox(2.6, .9, 1.0, .04), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: .9, roughness: .05, thickness: .2, transparent: true, opacity: .35 }), 0, .45, 0));
  rel.add(mesh(box(2.7, .08, 1.1), gold, 0, .02, 0)); rel.add(mesh(box(2.7, .08, 1.1), gold, 0, .92, 0));
  for (const x of [-1.3, 1.3]) for (const z of [-.5, .5]) rel.add(mesh(box(.06, .9, .06), gold, x, .47, z));
  rel.add(mesh(rbox(2.0, .3, .6, .1), mat('#e8dcc8', { roughness: .8 }), 0, .2, 0));
  const pic = mesh(new THREE.PlaneGeometry(1.6, 2.2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7 }), 0, 3.6, -.06); shrine.add(pic); shrine.userData.pic = pic;
  shrine.add(mesh(box(1.8, 2.4, .08), gold, 0, 3.6, -.11));
  const shrineCandles = [];
  for (let k = 0; k < 14; k++) { const c = makeCandle(.18 + (k % 3) * .08, k % 5 === 0, 1.4); c.position.set(-1.6 + (k % 7) * .53, k < 7 ? 1.0 : 0.0, k < 7 ? 1.25 : 1.6); shrine.add(c); shrineCandles.push(c); }
  const shrineFlowers = new THREE.Group(); shrine.add(shrineFlowers);
  for (const x of [-1.9, 1.9]) { const vase = mesh(new THREE.CylinderGeometry(.18, .12, .5, 12), mat('#e8e0d0'), x, 1.25, .9); shrine.add(vase); const fl = marigolds(18, .7, x > 0 ? 3 : 4); fl.position.set(x, 1.55, .9); shrine.add(fl); const wf = marigolds(10, .6, 7); wf.children.forEach(m => m.material = mat('#f4f0e8')); wf.position.set(x, 1.6, .85); shrine.add(wf); }
  const shrineGlow = glow('#ffd890', 6, .35); shrineGlow.position.set(0, 2.5, 1); shrine.add(shrineGlow);
  // prisoner corner: candle on a crate, paper
  const cell = new THREE.Group(); cell.position.set(4.6, 0, -20); scene.add(cell);
  cell.add(mesh(rbox(.9, .6, .7, .04), mat('#6a4a2e', { roughness: .8 }), 0, .3, 0));
  const cellCandle = makeCandle(.22, true, 3.0); cellCandle.position.set(.25, .6, -.1); cell.add(cellCandle);
  const paper = mesh(new THREE.PlaneGeometry(.32, .42).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: canvasTex(256, 336, (g, w, h) => { g.fillStyle = '#efe4c6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(30,30,60,.75)'; g.lineWidth = 2; for (let y = 30; y < h - 20; y += 18) { g.beginPath(); g.moveTo(20, y); for (let x = 20; x < w - 20 - (y % 5) * 8; x += 6) g.lineTo(x, y + Math.sin(x * .7 + y) * 2); g.stroke(); } }), roughness: .9 }), -.08, .605, .05); paper.rotation.z = .15; cell.add(paper);
  const pencil = mesh(new THREE.CylinderGeometry(.006, .006, .16, 6).rotateZ(Math.PI / 2), mat('#c8a040'), .05, .612, .15); pencil.rotation.y = .5; cell.add(pencil);
  // home room at x = 60: adobe walls, window, home altar with Our Lady of Guadalupe image, table
  const home = new THREE.Group(); home.position.set(60, 0, 0); scene.add(home);
  const hw = new THREE.MeshStandardMaterial({ map: adobeTex('#d8b890', 71), roughness: .95 });
  home.add(mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: (() => { const t = cobbleTex('#9a6a4a', 12); t.repeat.set(4, 4); return t; })(), roughness: .9 }), 0, 0, 0, false, true));
  home.add(mesh(box(10, 4, .3), hw, 0, 2, -4)); home.add(mesh(box(.3, 4, 10), hw, -5, 2, 1)); home.add(mesh(box(.3, 4, 10), hw, 5, 2, 1));
  home.add(mesh(box(10, .3, 10), mat('#5a3a22'), 0, 4.1, 1)); for (let x = -4.5; x <= 4.5; x += 1) home.add(mesh(box(.2, .25, 10), mat('#4a2e1a'), x, 3.85, 1));
  const hwin = mesh(new THREE.PlaneGeometry(1.4, 1.6), new THREE.MeshBasicMaterial({ color: '#ffe8c0', toneMapped: false }), 4.84, 2.3, -1); hwin.rotation.y = -Math.PI / 2; home.add(hwin);
  const homeAltar = new THREE.Group(); homeAltar.position.set(0, 0, -3.6); home.add(homeAltar);
  homeAltar.add(mesh(rbox(1.8, 1.0, .7, .04), mat('#6a4428', { roughness: .7 }), 0, .5, 0));
  homeAltar.add(mesh(box(1.9, .03, .75), mat('#efe6d6'), 0, 1.01, 0));
  const img = mesh(new THREE.PlaneGeometry(.75, 1.05), new THREE.MeshStandardMaterial({ map: (() => { const t = cristeroFlagTex(); t.offset.set(.36, .06); t.repeat.set(.28, .86); return t; })(), roughness: .8 }), 0, 1.75, -.25); homeAltar.add(img);
  homeAltar.add(mesh(box(.85, 1.15, .05), gold, 0, 1.75, -.28));
  const homeCandles = []; for (const x of [-.6, -.35, .35, .6]) { const c = makeCandle(.22 + Math.abs(x) * .1, Math.abs(x) < .4, 2.2); c.position.set(x, 1.02, .1); homeAltar.add(c); homeCandles.push(c); }
  const hf = marigolds(14, .5, 21); hf.position.set(0, 1.04, .15); homeAltar.add(hf);
  const table = new THREE.Group(); table.position.set(2.4, 0, .8); home.add(table);
  table.add(mesh(rbox(1.8, .1, 1.0, .02), mat('#7a5232'), 0, .8, 0)); for (const [x, z] of [[-.8, -.4], [.8, -.4], [-.8, .4], [.8, .4]]) table.add(mesh(box(.08, .8, .08), mat('#6a4428'), x, .4, z));
  const coins = new THREE.Group(); table.add(coins); for (let k = 0; k < 9; k++) coins.add(mesh(new THREE.CylinderGeometry(.03, .03, .006, 14), mat('#c8c0a8', { metalness: .9, roughness: .3 }), -.2 + (k % 3) * .07, .86 + Math.floor(k / 3) * .007, .1 + (k % 2) * .03));
  const homeLetter = mesh(new THREE.PlaneGeometry(.3, .4).rotateX(-Math.PI / 2), paper.material, .4, .858, 0); table.add(homeLetter);
  home.traverse(m => { if (m.isMesh && m.castShadow === undefined) m.castShadow = true; });
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 900 }, (_, k) => k % 3 === 1 ? r() * 10 : (k % 3 === 0 ? (r() - .5) * 12 : -r() * 34 + 4)), 3)), new THREE.PointsMaterial({ color: '#ffe8b8', size: .05, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);
  const R = {
    scene, hemi, sun, altar, ret, candles, pews, stable, shrine, shrineCandles, shrineGlow, rel, cell, cellCandle, paper, home, homeAltar, homeCandles, table, coins, homeLetter, shafts, dust, hwin,
    moods: {
      worship: { sun: ['#ffd8a0', 1.6, v3(30, 30, 10), v3(0, 0, -10)], hemi: ['#ffe2b8', '#4a3424', .75], fog: ['#3a2a1e', 30, 90], exp: 1.0 },
      stable: { sun: ['#8aa8e0', .9, v3(30, 30, 10), v3(0, 0, -10)], hemi: ['#5a6a9a', '#1a1410', .3], fog: ['#0e1018', 14, 60], exp: 1.0 },
      shrine: { sun: ['#ffe0b0', 2.0, v3(30, 30, 10), v3(0, 0, -10)], hemi: ['#ffe8c8', '#5a4430', .95], fog: ['#4a3828', 30, 100], exp: 1.05 },
      home: { sun: ['#ffd8a8', 2.4, v3(80, 12, -10), v3(60, 0, -2)], hemi: ['#ffe0c0', '#4a3020', .55], fog: ['#3a2a1e', 30, 90], exp: 1.0 },
      homeNight: { sun: ['#7a90d0', .6, v3(80, 12, -10), v3(60, 0, -2)], hemi: ['#5a5a8a', '#1a1210', .3], fog: ['#120e14', 20, 80], exp: 1.0 },
    },
  };
  return R;
}

// ---------------------------------------------------------------- battlefield / hills
export function buildHills() {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#c8a888', 30, 260);
  const hemi = new THREE.HemisphereLight('#ffe8c8', '#6a4a30', 1); scene.add(hemi); const sun = sunLight(scene, 50);
  const sky = dome(); scene.add(sky);
  const geo = new THREE.PlaneGeometry(500, 500, 120, 120).rotateX(-Math.PI / 2); const P = geo.attributes.position;
  const hgt = (x, z) => Math.sin(x * .03) * 3 + Math.cos(z * .025 + 1) * 4 + Math.sin((x + z) * .06) * 1.2 + Math.max(0, Math.hypot(x, z) - 90) * .25 - 2;
  for (let i = 0; i < P.count; i++) P.setY(i, hgt(P.getX(i), P.getZ(i)));
  geo.computeVertexNormals();
  const gtex = canvasTex(512, 512, (g, w, h) => { const r = rng(17); g.fillStyle = '#9a8c58'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${r() < .5 ? '120,110,60' : '190,160,100'},${r() * .35})`; g.fillRect(r() * w, r() * h, 3 + r() * 10, 2 + r() * 5); } });
  gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(40, 40);
  scene.add(mesh(geo, new THREE.MeshStandardMaterial({ map: gtex, roughness: 1 }), 0, 0, 0, false, true));
  const r = rng(23);
  // grass tufts (instanced)
  const tuft = new THREE.IcosahedronGeometry(.3, 0); const inst = new THREE.InstancedMesh(tuft, mat('#ffffff', { roughness: 1, flatShading: true }), 4000); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); const tc = ['#9a9a58', '#b0a060', '#7a8a4a', '#a89058'].map(c => new THREE.Color(c));
  for (let i = 0; i < 4000; i++) { const x = (r() - .5) * 160, z = (r() - .5) * 160; q.setFromEuler(new THREE.Euler(0, r() * 3, 0)); const sc = .5 + r() * 1.1; m4.compose(v3(x, hgt(x, z) + .05, z), q, v3(sc, sc * .45, sc)); inst.setMatrixAt(i, m4); inst.setColorAt(i, tc[i % 4]); }
  inst.receiveShadow = true; scene.add(inst);
  const rockM = mat('#8a7a68', { roughness: 1, flatShading: true });
  for (let i = 0; i < 90; i++) { const x = (r() - .5) * 140, z = (r() - .5) * 140; const s = .4 + r() * 1.6; const rk = mesh(new THREE.DodecahedronGeometry(s, 0), rockM, x, hgt(x, z) + s * .3, z); rk.rotation.set(r() * 3, r() * 3, 0); rk.scale.y = .6; scene.add(rk); }
  const agaveM = mat('#6a8a7a', { roughness: .8 });
  for (let i = 0; i < 70; i++) { const x = (r() - .5) * 150, z = (r() - .5) * 150; if (Math.abs(x) < 6 && Math.abs(z) < 30) continue; const ag = new THREE.Group(); for (let j = 0; j < 8; j++) { const l = mesh(new THREE.ConeGeometry(.14, 1.5, 4), agaveM, Math.sin(j / 8 * 6.28) * .25, .5, Math.cos(j / 8 * 6.28) * .25); l.rotation.set(.65, j / 8 * 6.28, 0); ag.add(l); } ag.position.set(x, hgt(x, z), z); scene.add(ag); }
  for (let i = 0; i < 30; i++) { const x = (r() - .5) * 160, z = (r() - .5) * 160; if (Math.abs(x) < 10 && Math.abs(z) < 30) continue; const t = new THREE.Group(); t.add(mesh(new THREE.CylinderGeometry(.15, .25, 2.4, 7), mat('#4a3424'), 0, 1.2, 0)); for (let k = 0; k < 5; k++) { const b = mesh(new THREE.IcosahedronGeometry(1 + r() * .8, 0), mat(['#5a6a3a', '#6a7a44'][k % 2], { flatShading: true }), (r() - .5) * 2.6, 2.6 + r(), (r() - .5) * 2.6); b.scale.y = .55; t.add(b); } t.position.set(x, hgt(x, z), z); scene.add(t); }
  mountains(scene, 260, ['#7a6a5a', '#8a7a62', '#6a5a52'], 9);
  // smoke + dust sprites
  const smokeM = new THREE.SpriteMaterial({ map: smokeTex(), color: '#d8c8b0', transparent: true, depthWrite: false, opacity: .5 });
  const smoke = Array.from({ length: 40 }, () => { const s = new THREE.Sprite(smokeM.clone()); s.visible = false; scene.add(s); return s; });
  const flashes = Array.from({ length: 8 }, () => { const g = glow('#ffd080', 1.4, 1); g.visible = false; scene.add(g); return g; });
  const R = {
    scene, hemi, sun, sky, hgt, smoke, flashes,
    moods: {
      morning: { sun: ['#ffe0b8', 3.0, v3(60, 40, 60)], hemi: ['#ffeed8', '#7a5a3a', 1.0], fog: ['#c8b8a0', 80, 330], sky: () => skyCanvas([[0, '#5a88c0'], [.38, '#b8d0e0'], [.5, '#f0dcc0'], [1, '#b89870']], 0, [.7, .45, .25], '#fff8e0', 8), exp: 1.0 },
      battle: { sun: ['#ffb070', 2.6, v3(-70, 26, 40)], hemi: ['#f0c8a0', '#5a3a28', .9], fog: ['#b08a68', 55, 240], sky: () => skyCanvas([[0, '#4a5a80'], [.32, '#c89878'], [.5, '#f0b880'], [1, '#8a6a50']], 0, [.2, .47, .35], '#ffe0a0', 9), exp: 1.0 },
      dusk: { sun: ['#ff8a5a', 1.6, v3(-80, 12, 30)], hemi: ['#a090c0', '#3a2a28', .7], fog: ['#5a4a68', 30, 240], sky: () => skyCanvas([[0, '#1a2448'], [.33, '#6a4a78'], [.48, '#f0906a'], [1, '#2a2030']], 0, [.18, .49, .3], '#ffc080', 10), exp: 1.0 },
      sunrise: { sun: ['#ffcf98', 3.0, v3(80, 18, -40)], hemi: ['#ffe2c8', '#6a4a3a', 1.0], fog: ['#d8b090', 70, 320], sky: () => skyCanvas([[0, '#4a6aa8'], [.3, '#d8a890'], [.47, '#ffd8a8'], [1, '#a88060']], 0, [.75, .47, .4], '#fff0c8', 11), exp: .9 },
    },
  };
  return R;
}

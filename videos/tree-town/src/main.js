import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh, smokeTex } from './lib.js';
import { makeChar, townsperson, CLOCK } from './chars.js';
import { buildCanopy, buildDescent, buildPotFloor, buildKitchen, glow } from './treeset.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(46, W / H, .1, 12000);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .3, .45, .9));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildCanopy(), fog = buildDescent(), soil = buildPotFloor(), kit = buildKitchen();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };
const PL = town.platforms; const K = new THREE.Vector3(0, 3, -58), K2 = new THREE.Vector3(0, 3, 58);
const out_ = (i, d0 = 3, dy = .25, side = 0) => { const d = 2.2 + d0 * .75; return out2(i, d, dy, side); };
const out2 = (i, d = 3, dy = .25, side = 0) => { const p = PL[i]; const o = v3(Math.cos(p.a), 0, Math.sin(p.a)); const s = v3(-Math.sin(p.a), 0, Math.cos(p.a)); return p.pos.clone().addScaledVector(o, d).addScaledVector(s, side).add(v3(0, dy, 0)); };
const deckCam = (i, d = 13, up = 5.5, side = 6) => out2(i, d, up, side + 2.5);
const deckTgt = (i, d = 4.2, up = 2.0) => out2(i, d, up, 2.4);
const clearDeck = (...is) => is.forEach(i => PL[i].leaves.forEach(l => l.visible = false));
function deckShot(i, k = 1, fov = 44) { clearDeck(i); const c = deckCam(i, lerp(9, 13, k), lerp(3.8, 5.5, k), lerp(4.5, 6, k)); look(c, deckTgt(i), fov); return c; }
const faceTo = (ch, p) => { ch.root.rotation.y = Math.atan2(p.x - ch.root.position.x, p.z - ch.root.position.z); };
const faceOut = i => Math.atan2(Math.cos(PL[i].a), Math.sin(PL[i].a));   // rotation.y so a character faces outward from the trunk

// ---------------- cast
const KAI = { skin: '#f0c49a', shirt: '#4caf50', sleeve: '#4caf50', pants: '#6a4a2a', overalls: '#7a5232', shoes: '#f2f2f2', hair: '#5a3518', hairStyle: 'tufts', iris: '#3a8a4a', freckles: true, blush: true, emblem: '#ffd23f', emblemBg: '#2e7d32', scale: .86, seed: 4 };
const ELDER = (c) => ({ skin: '#f0cfb0', shirt: c, sleeve: c, pants: c, shoes: '#4a3020', hair: '#e8e8ec', hairStyle: 'bun', iris: '#4a3a2a', glasses: true, scale: .95 });
const EMMA = { skin: '#f6d2b4', shirt: '#ffd23f', sleeve: '#ffd23f', pants: '#3a5aa8', shoes: '#ff6fa5', hair: '#c0602a', hairStyle: 'pigtails', iris: '#3a7ad0', freckles: true, blush: true };
const kai = makeChar(KAI); town.scene.add(kai.root);
const kaiF = makeChar(KAI); fog.scene.add(kaiF.root);
const kaiS = makeChar(KAI); soil.scene.add(kaiS.root);
const kaiK = makeChar(KAI); kit.scene.add(kaiK.root);
const band = c => { c.head.add(mesh(rbox(.98, .14, .9, .06), mat('#d62828'), 0, .72, 0)); };
[kai, kaiF, kaiS, kaiK].forEach(band);
const elders = ['#7a5a9a', '#5a7a9a', '#9a6a4a'].map(c => { const e = makeChar(ELDER(c)); e.head.add(mesh(rbox(.7, .5, .2, .1), mat('#f0f0f4'), 0, .1, .42)); e.torso.add(mesh(rbox(1.16, .9, .66, .14), mat(c), 0, -.25, 0)); town.scene.add(e.root); return e; });
const folks = [0, 1, 2, 3, 4, 5, 6].map(i => { const p = townsperson(i + 300, { scale: i < 2 ? .7 : 1 }); town.scene.add(p.root); return p; });
const emma = makeChar(EMMA); emma.root.scale.setScalar(300); kit.scene.add(emma.root);
const emmaSky = makeChar(EMMA); emmaSky.root.scale.setScalar(70); town.scene.add(emmaSky.root);
const all = [kai, kaiF, kaiS, kaiK, ...elders, ...folks, emma, emmaSky];
const smells = []; for (let i = 0; i < 6; i++) { const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#ffe8c8', transparent: true, depthWrite: false })); sm.visible = false; town.scene.add(sm); smells.push(sm); }
// props
const rod = mesh(new THREE.CylinderGeometry(.04, .06, 3.4, 6), mat('#6a4a2a'), 0, -1.2, 1.2); rod.rotation.x = 1.0; folks[3].arms[1].add(rod);
const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(0, -40, 0)]), new THREE.LineBasicMaterial({ color: '#eeeeee' })); town.scene.add(line);
const coil = mesh(new THREE.TorusGeometry(.35, .1, 8, 20), mat('#c8a878'), 0, -1.0, .3); kai.arms[0].add(coil);
const ropeT = mesh(new THREE.CylinderGeometry(.06, .06, 200, 6), mat('#c8a878'), 0, 0, 0); town.scene.add(ropeT);
const signLow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.6), mat('#fff', { map: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 186; const g = c.getContext('2d'); g.fillStyle = '#8a1c1c'; g.fillRect(0, 0, 512, 186); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 170); g.fillStyle = '#fff'; g.font = '900 54px Mont'; g.textAlign = 'center'; g.fillText('DO NOT CLIMB', 256, 84); g.fillText('BELOW!', 256, 150); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
const LOW = PL.reduce((m, p, i) => p.pos.y < PL[m].pos.y ? i : m, 0);
signLow.position.copy(out2(LOW, 3.2, 3.6, -2.4)); signLow.lookAt(out2(LOW, 10, 4.2, 7.5)); town.scene.add(signLow);
const bakeryHouse = PL[3].house; const bakeryHome = bakeryHouse.position.clone();
const drops = []; for (let i = 0; i < 40; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: .7, roughness: .05 })); d.scale.set(1.2, 1.8, 1.2); d.visible = false; town.scene.add(d); drops.push(d); }
const rivers = PL.slice(0, 8).map(p => { const r = new THREE.Mesh(new THREE.PlaneGeometry(.6, 20), new THREE.MeshBasicMaterial({ color: '#9ad8ff', transparent: true, opacity: 0, side: THREE.DoubleSide })); r.position.copy(p.pos).add(v3(0, -8, 0)); r.lookAt(0, r.position.y, 0); town.scene.add(r); return r; });
const landPuff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, depthWrite: false, color: '#c8a878' })); soil.scene.add(landPuff);
const cloudFront = []; for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#ffffff', transparent: true, opacity: .9, depthWrite: false })); s.scale.setScalar(90); town.scene.add(s); cloudFront.push(s); }
// plant canopy above the pot in the kitchen (with tiny houses) for the "houseplant" reveal
{ const lg = new THREE.IcosahedronGeometry(1, 1); const lm = mat('#4caf50', { roughness: .9 }); const r = rng(3); for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = r() * 160; const l = new THREE.Mesh(lg, lm); l.position.set(Math.cos(a) * d, 280 + r() * 140, Math.sin(a) * d); l.scale.setScalar(50 + r() * 50); kit.scene.add(l); }
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = 40 + r() * 100; const h = mesh(rbox(10, 8, 9, .5), mat(['#e76f51', '#e9c46a', '#2a9d8f', '#8ecae6'][i % 4]), Math.cos(a) * d, 240 + r() * 80, Math.sin(a) * d); kit.scene.add(h); } }

// ---------------- helpers
const LAST = { target: new THREE.Vector3() };
function look(pos, target, fov = 46, roll = 0) { LAST.target.copy(target); cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
const place = (o, p, rotY, extraY = 0) => { o.root.visible = true; o.root.position.copy(p).add(v3(0, extraY, 0)); o.root.rotation.set(0, rotY, 0); };
function faceFrame(ch) { ch.root.updateMatrixWorld(true); const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceCam = (ch, d, side = 0, up = 0, fov = 40) => { if (ch.cfg.scale <= 1.2) { d = Math.max(d, 3.4); fov = Math.max(fov, 42); } const f = faceFrame(ch); const sv = v3(-f.n.z, 0, f.n.x); look(f.c.clone().addScaledVector(f.n, d).addScaledVector(sv, side).add(v3(0, up, 0)), f.c.clone().add(v3(0, -.3, 0)), fov); };
function emmaCam(ang = .85, dist = 680, up = 30, fov = 52) { const f = faceFrame(emma); const n = f.n.clone().setY(0).normalize().applyAxisAngle(v3(0, 1, 0), ang); look(f.c.clone().addScaledVector(n, dist).add(v3(0, up, 0)), f.c.clone().add(v3(0, -60, 0)), fov); }
function setScene(R) { rp.scene = R.scene; }
function mood(m) { // 'day' | 'dusk' | 'night' | 'rain'
  const S = { day: ['#e8f4ff', 1.4, 3.0, '#fff0d8', '#d8ecff', '#ffffff'], dusk: ['#ffc8a0', 1.0, 1.6, '#ff9a5a', '#e8b8a0', '#ffd8c0'], night: ['#6a7ac0', 1.0, .35, '#9ab0ff', '#2a3460', '#8a98c8'], rain: ['#9aa8b8', .9, .5, '#c8d0e0', '#8a98a8', '#c8d0d8'] }[m];
  town.hemi.color.set(S[0]); town.hemi.intensity = S[1]; town.sun.intensity = S[2]; town.sun.color.set(S[3]); town.scene.fog.color.set(S[4]); town.sea.material.color.set(S[5]); town.sea.material.emissive.set(m === 'night' ? '#1a2448' : '#eaf2ff');
  town.sky.material.color.set(m === 'night' ? '#2a3058' : m === 'dusk' ? '#ffb890' : m === 'rain' ? '#8a98a8' : '#ffffff'); town.clouds.forEach(c => c.material.color.set(S[5]));
}
const fx = {};
function resetAll(t) {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .25, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, report: null, sheet: null, message: 0, msgLines: 1, white: 0 });
  all.forEach(c => { c.root.visible = false; c.pose({}); c.money.visible = false; }); emma.root.scale.setScalar(300); emmaSky.root.scale.setScalar(70);
  smells.forEach(m => m.visible = false); mood('day'); PL.forEach(p => p.leaves.forEach(l => l.visible = true)); town.setHealth(1); town.update(t, 0); fog.rope.visible = true; rock.visible = false; kit.hemi.intensity = 1.5; line.visible = false; ropeT.visible = false; coil.visible = false; town.fall.forEach(f => f.m.visible = false); drops.forEach(d => d.visible = false); rivers.forEach(r => r.material.opacity = 0);
  bakeryHouse.position.copy(bakeryHome); bakeryHouse.rotation.set(0, 0, 0); bakeryHouse.visible = true; if (typeof cookie !== 'undefined') cookie.visible = false; landPuff.visible = false; cloudFront.forEach(c => c.visible = false);
  kit.can.visible = false; kit.pour.forEach(d => d.visible = false); kit.steam.forEach((s, i) => { s.position.set(Math.sin(t + i) * 10, 80 + ((t * 20 + i * 25) % 150), 0); s.material.opacity = .3 * (1 - ((t * 20 + i * 25) % 150) / 150); });
}
function falling(t, k = 1) { town.fall.forEach((f, i) => { f.m.visible = true; f.m.position.set(f.x + Math.sin(t + f.ph) * 3, f.y0 - ((t * f.sp + f.ph * 10) % 50), f.z); f.m.rotation.set(t * 2 + f.ph, t + f.ph, 0); }); }
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));
const orbit = (t, rad, h, look_ = v3(0, 70, 0), fov = 50, sp = .05, a0 = 0) => { const a = a0 + t * sp; look(v3(Math.cos(a) * rad, h, Math.sin(a) * rad), look_, fov); };
function villagers(t, n = 7) { folks.slice(0, n).forEach((p, i) => { const pi = [0, 2, 4, 6, 8, 10, 12][i]; place(p, out_(pi, 2.4 + (i % 2), .25, (i % 3) - 1), faceOut(pi) + Math.PI * .8); p.pose({ armR: i % 2 ? -.3 : 0 }); p.setExpr(['happy', 'neutral', 'kind'][i % 3]); }); }

// ---------------- shots
SL('hook', (t, u, lt) => { setScene(town); villagers(t); const e = easeOut(u); look(V(v3(220, 190, 260), v3(120, 110, 150), e), v3(0, 75, 0), 46); });
SL('notme', (t, u, lt) => {
  setScene(town); villagers(t);
  if (t < C('notme', 1)) { const p = out2(2, 4.4, .25, 2.4); place(kai, p, 0); const c = deckShot(2, .4); faceTo(kai, c); kai.setExpr('neutral'); }
  else orbit(t, 170, 50, v3(0, 80, 0), 50, .04, 1.2);
});
SL('tree', (t, u, lt) => { setScene(town); villagers(t); const e = easeInOut(u); look(V(v3(30, 36, 70), v3(40, 120, 90), e), V(v3(0, 40, 0), v3(0, 95, 0), e), 50); });
SL('houses', (t, u, lt) => {
  setScene(town); villagers(t); const cards = [0, 1, 2, 3].map(n => C('houses', n)); const ci = cards.filter(c => t >= c).length - 1; const k = t - cards[ci];
  if (ci === 0) { const p = PL[4].pos; look(p.clone().add(v3(Math.cos(PL[4].a) * 22 - k * 3, 8, Math.sin(PL[4].a) * 22 + 6)), p.clone().add(v3(0, 3, 0)), 46); }
  else if (ci === 1) { const pts = town.bridges[1] || town.bridges[0]; const j = Math.min(30, Math.floor(10 + k * 6)); const p = pts[j]; place(folks[2], pts[Math.min(39, j + 4)], 0); folks[2].pose({ walk: t * 6 }); look(p.clone().add(v3(0, 3, 0)), pts[39].clone().add(v3(0, 2, 0)), 52); }
  else if (ci === 2) orbit(t, 70, 78, v3(0, 72, 0), 52, .12, 2.0);
  else { const p = out_(6, 5.6, 1.6); look(p, p.clone().add(v3(Math.cos(PL[6].a) * 30, -40, Math.sin(PL[6].a) * 30)), 60); }
});
SL('fun', (t, u, lt) => {
  setScene(town); villagers(t);
  if (t < C('fun', 1)) { const k = clamp(lt / 1.4); const p = town.zipA.clone().lerp(town.zipB, easeIn(k)).add(v3(0, -2.6, 0)); place(folks[0], p, Math.atan2(town.zipB.x - town.zipA.x, town.zipB.z - town.zipA.z)); folks[0].pose({ armL: -3, armR: -3, legL: -.4, legR: .3 }); folks[0].setExpr('laugh'); look(p.clone().add(v3(8, 2, 8)), p.clone().add(v3(0, 1.5, 0)), 50); }
  else { const p = out2(6, 5.9, .25, 2.6); place(folks[3], p, faceOut(6)); folks[3].pose({ legL: -1.45, legR: -1.45, armR: -1.2, armL: -1.0 }); folks[3].root.position.y -= .9; folks[3].setExpr('happy');
    line.visible = true; const tip = new THREE.Vector3(); rod.localToWorld(tip.set(0, 1.7, 0)); line.geometry.setFromPoints([tip, tip.clone().add(v3(0, -38, 0))]); clearDeck(6); look(out2(6, 9, 2.0, 8.5), out2(6, 5.8, 0, 2.6), 46); }
});
SL('cinnamon', (t, u, lt) => {
  setScene(town); villagers(t); clearDeck(3); const c0 = deckCam(3, 11, 3.2, 5);
  folks.slice(0, 3).forEach((f, i) => { place(f, out2(3, 4.2, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(f, c0); f.pose({ armR: -1.6 - Math.sin(t * 3 + i) * .3, pitch: -.15 + Math.sin(t * 2 + i) * .1 }); f.setExpr('happy'); });
  smells.forEach((sm, i) => { sm.visible = true; const k = ((t * .5 + i * .17) % 1); sm.position.copy(out2(3, 1.6, 4 + k * 5, Math.sin(k * 8 + i) * 1.2)); sm.material.opacity = Math.sin(k * Math.PI) * .45; sm.scale.setScalar(1.2 + k * 2); });
  const e = easeInOut(u); look(V(c0, out2(3, 9, 2.6, 4.5), e), deckTgt(3, 3.6, 2.4), 46);
});
SL('rule', (t, u, lt) => {
  setScene(town); clearDeck(LOW); const c0 = deckCam(LOW, 10, 4.2, 5); elders.forEach((e, i) => { place(e, out2(LOW, 4.0, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(e, c0); e.setExpr('deadpan'); }); elders[1].pose({ armR: -2.8, armRz: .2 });
  if (t < C('rule', 1)) look(c0, deckTgt(LOW, 4.0, 2.2), 44); else look(signLow.position.clone().add(v3(Math.cos(PL[LOW].a) * 8, 1, Math.sin(PL[LOW].a) * 8 + 3)), signLow.position, 40);
});
SL('elders', (t, u, lt) => {
  setScene(town); clearDeck(LOW); const c0 = deckCam(LOW, 10, 4.2, 5); elders.forEach((e, i) => { place(e, out2(LOW, 4.0, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(e, c0); e.pose({ pitch: .35 }); e.setExpr('deadpan', { lookY: 1 }); });
  if (t < C('elders', 1)) look(c0, deckTgt(LOW, 4.0, 2.2), 44);
  else { const p = out_(LOW, 6, -1); look(p, p.clone().add(v3(Math.cos(PL[LOW].a) * 6, -50, Math.sin(PL[LOW].a) * 6)), 62); }
});
SL('kai', (t, u, lt) => {
  setScene(town); villagers(t); const pts = town.bridges[0]; const p = pts[20]; place(kai, p.clone().add(v3(0, .15, 0)), Math.atan2(pts[39].x - pts[0].x, pts[39].z - pts[0].z) + Math.PI / 2); kai.setExpr(t < C('kai', 1) ? 'happy' : 'neutral', { lookY: t < C('kai', 1) ? 0 : 1 }); kai.pose({ pitch: t < C('kai', 1) ? 0 : .5, armL: -.3, armR: -.3 });
  faceCam(kai, 6.5, 2.0, 1.2, 46); fx.texts.push({ text: 'KAI, 12', x: .5, y: .17, size: 96, color: '#ffd23f', s: easeOut(clamp(lt / .2)) });
});
SL('shortcuts', (t, u, lt) => {
  setScene(town); villagers(t); const tc = C('shortcuts', 1);
  if (t < tc) { const pts = town.bridges[2] || town.bridges[0]; const k = clamp(lt / (tc - L.shortcuts)); const j = Math.min(38, Math.floor(4 + k * 32)); const p = pts[j], n = pts[j + 1]; place(kai, p.clone().add(v3(0, .15, 0)), Math.atan2(n.x - p.x, n.z - p.z)); kai.pose({ walk: t * 13, run: true }); kai.setExpr('laugh'); const side = v3(-(n.z - p.z), 0, n.x - p.x).normalize(); look(p.clone().addScaledVector(side, 8).add(v3(0, 3.5, 0)), p.clone().add(v3(0, 1.4, 0)), 48); }
  else { const k = clamp((t - tc) / 1.6); const p = town.zipA.clone().lerp(town.zipB, easeIn(k)).add(v3(0, -2.6, 0)); place(kai, p, Math.atan2(town.zipB.x - town.zipA.x, town.zipB.z - town.zipA.z)); kai.pose({ armL: -3, armR: -3, legL: -.5, legR: .4 }); kai.setExpr('laugh'); look(p.clone().add(v3(7, 1.5, 7)), p.clone().add(v3(0, 1.4, 0)), 50); }
});
SL('dying', (t, u, lt) => { setScene(town); mood('rain'); town.setHealth(lerp(1, .35, ss(0, 1.2, lt))); orbit(t, 110, 92, v3(0, 90, 0), 50, -.04, .5); });
SL('brown', (t, u, lt) => {
  setScene(town); mood('rain'); town.setHealth(.3); falling(t);
  if (t < C('brown', 1)) look(v3(26, 70, 40), v3(0, 82, 0), 50);
  else { const crack = (t - C('brown', 1)); const p = PL[7].pos; look(p.clone().add(v3(14, 6, 14)).add(shake(t, crack > .3 && crack < 1 ? .5 : .05, 3)), p.clone().add(v3(-4, 0, 0)), 46); fx.flash = crack > .3 && crack < .36 ? .25 : 0; }
});
SL('bakery', (t, u, lt) => {
  setScene(town); mood('rain'); town.setHealth(.3); falling(t); villagers(t, 4);
  if (t < C('bakery', 1)) { const k = clamp((lt - .6) / 1.4); bakeryHouse.position.copy(bakeryHome).add(v3(0, -easeIn(k) * 70, 0)); bakeryHouse.rotation.set(k * .6, 0, k * .9); const p = PL[3].pos; look(p.clone().add(v3(Math.cos(PL[3].a) * 30, 10, Math.sin(PL[3].a) * 30 + 10)), p.clone().add(v3(0, -k * 25, 0)), 48); }
  else { bakeryHouse.visible = false; clearDeck(3); const c0 = deckCam(3, 11, 3, 5); folks.slice(0, 3).forEach((f, i) => { place(f, out2(3, 4.4, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(f, c0); f.pose({ pitch: .4 }); f.setExpr('shocked', { lookY: 1 }); }); look(c0, deckTgt(3, 4.4, 2.2), 44); }
});
SL('groan', (t, u, lt) => { setScene(town); mood('dusk'); town.setHealth(.28); bakeryHouse.visible = false; falling(t); look(v3(150, 70, 120).add(shake(t, .8, 2)), v3(0, 75, 0), 46); });
SL('pray', (t, u, lt) => {
  setScene(town); mood('dusk'); town.setHealth(.28); bakeryHouse.visible = false;
  clearDeck(LOW); const c0 = deckCam(LOW, 10, 4.2, 5);
  if (t < C('pray', 1)) { elders.forEach((e, i) => { place(e, out2(LOW, 4.0, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(e, c0); e.pose({ armL: -1.2, armR: -1.2, armLz: .62, armRz: -.62, yaw: Math.sin(t * 1.5 + i) * .15 }); e.setExpr('deadpan'); }); look(c0, deckTgt(LOW, 4.0, 2.2), 44); }
  else if (t < C('pray', 2)) { falling(t); const k = t - C('pray', 1); look(v3(60 - k * 6, 72, 90), v3(0, 80, 0), 50); fx.flash = k > .5 && k < .56 ? .2 : 0; }
  else { clearDeck(LOW); const p = out2(LOW, 4.6, .25, 3.0); place(kai, p, 0); const c1 = out2(LOW, 8.5, 3.2, 6.5); faceTo(kai, c1); coil.visible = true; kai.pose({ armL: -.9 }); kai.setExpr('determined'); look(c1, p.clone().add(v3(0, 2.0, 0)), 42); }
});
SL('rope', (t, u, lt) => {
  setScene(town); mood('night'); town.setHealth(.28); bakeryHouse.visible = false; clearDeck(LOW); const p = out2(LOW, 6.0, .25, 2.6);
  const k = clamp((lt - 1.2) / 2.5); place(kai, p.clone().add(v3(0, -easeIn(k) * 10, 0)), faceOut(LOW) + Math.PI); kai.pose(k > 0 ? { armL: -2.9, armR: -2.6, legL: -.3 } : { armL: -1.2, armR: -1.2, pitch: .4 }); kai.setExpr('determined');
  ropeT.visible = true; ropeT.position.copy(p).add(v3(0, 1.2 - 100, 0));
  if (t < C('rope', 1)) look(out2(LOW, 10, 3.5, 8.5), p.clone().add(v3(0, 1, 0)), 44);
  else look(out2(LOW, 16, 4, 11), p.clone().add(v3(0, -8, 0)), 50);
});
function ropeDown(t, y, extra = {}) { setScene(fog); place(kaiF, v3(.4, y, -.2), Math.PI); kaiF.pose({ armL: -2.9, armR: -2.6, legL: -.2 + Math.sin(t * 3) * .1, legR: .1, ...extra }); }
SL('cold', (t, u, lt) => { const y = -lt * 6; ropeDown(t, y); kaiF.setExpr('nervous'); look(v3(4.5, y + 3.5, 6.5), v3(0, y + 1.2, 0), 50); fx.desat = .2; });
SL('fray', (t, u, lt) => {
  const y = -30; ropeDown(t, y); kaiF.setExpr(t < C('fray', 1) ? 'nervous' : 'shocked', { lookY: -1 }); kaiF.pose({ armL: -2.9, armR: -2.6, pitch: -.5 });
  if (t < C('fray', 1)) look(v3(1.2, y + 6.5, 1.6), v3(0, y + 5, 0), 36); else look(v3(3.5, y + .5, 5.5).add(shake(t, .15, 2)), v3(0, y + 3.5, 0), 48);
  fx.flash = t > C('fray', 1) + .9 && t < C('fray', 1) + .96 ? .4 : 0;
});
SL('fell', (t, u, lt) => { const y = -30 - lt * lt * 25; setScene(fog); place(kaiF, v3(0, y, 0), lt * 3); kaiF.root.rotation.x = lt * 2.2; kaiF.pose({ armL: -2.6, armR: -2.4, armLz: -.6, armRz: .6, legL: -.6 }); kaiF.setExpr('jaw'); fog.rope.visible = false; look(v3(0, y + 9, .01), v3(0, y, 0), 58, lt * 2); });
SL('soft', (t, u, lt) => {
  setScene(soil); const k = clamp(lt / .5); const p = v3(30, 0, 40); place(kaiS, p.clone().add(v3(0, (1 - easeIn(k)) * 18, 0)), -.6); kaiS.pose(k < 1 ? { armL: -2.6, armR: -2.4 } : { legL: -1.4, legR: -1.4, lean: -.4 }); kaiS.setExpr('shocked'); if (k >= 1) kaiS.root.position.y = -.4;
  landPuff.visible = k >= 1 && lt < 1.6; landPuff.position.copy(p).add(v3(0, 1, 0)); landPuff.scale.setScalar(4 + (lt - .5) * 8); landPuff.material.opacity = Math.max(0, .8 - (lt - .5));
  look(v3(40, 6, 54), v3(30, 2, 40), 50); fx.flash = k >= 1 && lt < .58 ? .2 : 0;
});
SL('ground', (t, u, lt) => {
  setScene(soil); const p = v3(30, 0, 40); place(kaiS, p, -.6);
  if (t < C('ground', 1)) { kaiS.setExpr('amazed'); look(v3(60, 22, 80), v3(20, 2, 20), 52); }
  else if (t < C('ground', 2)) { kaiS.pose({ lean: .5, armR: -1.6, pitch: .5 }); kaiS.setExpr('amazed', { lookY: 1 }); look(v3(34, 3, 45), v3(29, .5, 39), 46); }
  else { kaiS.pose({ lean: .5, armR: -1.6, pitch: .5 }); kaiS.setExpr('neutral', { lookY: 1 }); look(v3(31.5, 1.5, 42), v3(29.5, 0, 39.5), 40); }
});
SL('stones', (t, u, lt) => {
  setScene(soil); const p = v3(40, 0, 60); place(kaiS, p, -.8); const lift = t > C('stones', 1);
  kaiS.pose(lift ? { armL: -3, armR: -3, armLz: -.3, armRz: .3 } : {}); kaiS.setExpr(lift ? 'laugh' : 'amazed');
  if (!rock.parent || rock.parent === soil.scene) { /* keep */ }
  rock.visible = true; if (lift) { rock.position.copy(p).add(v3(0, 4.8, 0)); } else rock.position.copy(p).add(v3(1.6, 1.8, 2));
  look(v3(52, 5, 72), v3(40, 2.5, 60), 46);
});
const rock = mesh(new THREE.DodecahedronGeometry(2.0, 0), mat('#f4f2ec', { roughness: .8 }), 0, 0, 0); soil.scene.add(rock);
SL('wall', (t, u, lt) => {
  setScene(soil); rock.visible = false; const k = clamp(lt / 3); const p = v3(lerp(60, 110, k), 0, lerp(80, 100, k)); place(kaiS, p, .9); kaiS.pose({ walk: t * 6 }); kaiS.setExpr(t > C('wall', 2) ? 'amazed' : 'determined', { lookY: t > C('wall', 2) ? -1 : 0 });
  if (t < C('wall', 2)) look(p.clone().add(v3(-22, 10, -6)), p.clone().add(v3(30, 8, 10)), 52); else { kaiS.pose({ pitch: -.5 }); look(p.clone().add(v3(-10, 1.5, -3)), p.clone().add(v3(20, 40, 8)), 62); }
});
SL('edge', (t, u, lt) => {
  if (t < C('edge', 1)) { setScene(soil); rock.visible = false; const k = clamp(lt / 1.3); const p = v3(122, k * 60, 108); place(kaiS, p, .9); kaiS.pose({ armL: -3 + Math.sin(t * 8) * .3, armR: -3 - Math.sin(t * 8) * .3, legL: Math.sin(t * 8) * .4 }); kaiS.setExpr('determined'); look(p.clone().add(v3(-16, 4, -10)), p.clone().add(v3(0, 3, 0)), 50); }
  else { setScene(kit); place(kaiK, K, Math.PI); kaiK.setExpr('neutral'); look(v3(8, 9, -18), v3(0, 4, -75), 46); }
});
SL('kitchen', (t, u, lt) => { setScene(kit); place(kaiK, K, Math.PI); kaiK.pose({ armL: -.3, armR: -.3 }); kaiK.setExpr('jaw'); const e = easeInOut(u); look(V(v3(6, 9, -20), v3(40, 70, -30), e), V(v3(0, 6, -80), v3(0, 60, -400), e), 50); });
SL('giant', (t, u, lt) => {
  setScene(kit); place(kaiK, K, Math.PI); kaiK.setExpr('jaw'); const ci = t < C('giant', 1) ? 0 : t < C('giant', 2) ? 1 : 2;
  if (ci === 0) look(v3(60, 80, -20), v3(-100, 150, -400), 60); else if (ci === 1) look(v3(-40, 40, -60), v3(-300, 360, -300), 50); else look(v3(150, 20, -40), v3(260, -20, -80), 46);
});
SL('ant', (t, u, lt) => {
  setScene(kit); place(kaiK, v3(185 + lt * 3, -90, -40), 1.2); kaiK.setExpr('amazed', { lookY: -1 }); kaiK.pose({ walk: t * 6, pitch: -.55 });
  const e = easeInOut(u); look(V(v3(176, -86, -10), v3(150, -70, 30), e), V(v3(195, -80, -50), v3(250, -30, -80), e), 56);
});
SL('plant', (t, u, lt) => { setScene(kit); place(kaiK, K, 0); kaiK.pose({ pitch: -.6 }); kaiK.setExpr('shocked', { lookY: -1 }); const e = easeInOut(u); look(V(v3(420, 80, 120), v3(560, 160, 260), e), V(v3(0, 60, 0), v3(0, 250, 0), e), 56); });
SL('pot', (t, u, lt) => { setScene(kit); place(kaiK, K, Math.PI); kaiK.setExpr('jaw'); const e = easeInOut(u); look(V(v3(560, 120, 420), v3(1100, 380, 1100), e), v3(0, 80, 0), 46); });
SL('emma', (t, u, lt) => { setScene(kit); look(V(v3(-10, -38, -160), v3(-8, -38, -128), easeInOut(u)), v3(0, -38, -58), 40); });
function emmaAt(z, y = -630, rot = 0) { emma.root.visible = true; emma.root.position.set(40, y, z); emma.root.rotation.set(0, rot, 0); }
SL('shaking', (t, u, lt) => { setScene(kit); place(kaiK, K2, 0); kaiK.setExpr('shocked'); kaiK.pose({ armL: -.6, armR: -.6 }); look(v3(30, 10, 100).add(shake(t, 2.5, 1)), v3(0, 4, 50), 46); });
SL('footsteps', (t, u, lt) => { setScene(kit); emmaAt(lerp(2600, 900, easeOut(u)), -630, Math.PI); emma.pose({ walk: t * 4 }); look(v3(20, 12, 120).add(shake(t, 3, 2)), v3(40, 120, 900), 56); });
SL('shadow', (t, u, lt) => {
  setScene(kit); emmaAt(560, -680, Math.PI); emma.pose({ lean: .12, pitch: .25, armL: -.6, armR: -.6 }); emma.setExpr('neutral', { lookY: 1 }); place(kaiK, K2, 0); kaiK.pose({ pitch: -.7 }); kaiK.setExpr('shocked', { lookY: -1 });
  kit.hemi.intensity = lerp(1.5, .7, clamp(lt / .8)); if (t < C('shadow', 1)) look(v3(14, 6, 76), v3(0, 4, 60), 50); else emmaCam(.42, 820, 120, 50);
});
SL('girl', (t, u, lt) => { setScene(kit); kit.hemi.intensity = .9; emmaAt(560, -680, Math.PI); emma.pose({ lean: .12, pitch: .25, armL: -1.1, armR: -1.1, armLz: .25, armRz: -.25 }); emma.setExpr('shocked', { lookY: 1 }); emmaCam(-.42, 800, 120, 50); });
SL('thunder', (t, u, lt) => { setScene(kit); kit.hemi.intensity = .9; emmaAt(560, -680, Math.PI); emma.pose({ lean: .12, pitch: .25 }); emma.setExpr('amazed', { lookY: 1 }); place(kaiK, K2, 0); kaiK.pose({ armL: -.8, armR: -.8, armLz: -.5, armRz: .5 }); kaiK.setExpr('shocked'); emmaCam(.5, 860, 130, 52); cam.position.add(shake(t, t > C('thunder', 1) ? 4 : .3, 5)); if (t > C('thunder', 1)) fx.bubbles.push({ text: '...tiny person?', x: .5, y: .2, size: 64, s: easeOut(clamp((t - C('thunder', 1)) / .15)), tail: 0 }); });
SL('water', (t, u, lt) => {
  setScene(kit); kit.hemi.intensity = .9; emmaAt(560, -680, Math.PI); emma.pose({ lean: .12, pitch: .25 }); emma.setExpr('amazed', { lookY: 1 }); place(kaiK, K2, 0);
  const c1 = C('water', 1), c2 = C('water', 2);
  if (t < c1) { kaiK.pose({ armR: -2.6, armRz: .4, pitch: .2 }); kaiK.setExpr('neutral'); faceCam(kaiK, 4.2, -1.2, .6, 42); }
  else if (t < c2) { kaiK.root.rotation.y = Math.PI * .8; kaiK.pose({ armR: -1.2, pitch: .3 }); kaiK.setExpr('determined'); look(v3(16, 8, 80), v3(0, 0, 40), 48); }
  else { kaiK.pose({ armL: -2.9, armR: -2.9, armLz: -.4, armRz: .4, y: Math.abs(Math.sin(t * 10)) * .3 }); kaiK.setExpr('jaw'); faceCam(kaiK, 5.5, 0, 1.6, 46); fx.bubbles.push({ text: 'WATER!', x: .5, y: .2, size: 110, s: easeOut(clamp((t - c2) / .1)), tail: 0 }); }
});
SL('ran', (t, u, lt) => { setScene(kit); kit.hemi.intensity = 1.2; const turn = lt > .6; emmaAt(560 + (turn ? (lt - .6) * 700 : 0), turn ? -630 : -680, turn ? 0 : Math.PI); emma.pose(turn ? { walk: t * 6, run: true } : { lean: .12, pitch: .25 }); emma.setExpr(lt < .45 ? 'sleep' : 'amazed', { lookY: 1 }); if (!turn) emmaCam(-.42, 800, 120, 50); else look(v3(-60, 30, 120), v3(40, 150, 900), 56); });
SL('rain', (t, u, lt) => { setScene(town); mood('night'); town.setHealth(.3); bakeryHouse.visible = false; town.update(t, 1); villagers(t, 5); folks.slice(0, 5).forEach(f => { f.pose({ pitch: -.5, armL: -2.5, armR: -2.5, armLz: -.4, armRz: .4 }); f.setExpr('amazed', { lookY: -1 }); }); if (t < C('rain', 1)) look(v3(120, 110, 140), v3(0, 80, 0), 50); else { clearDeck(2); const c0 = deckCam(2, 11, 2.5, 5); folks.slice(0, 3).forEach((f, i) => { place(f, out2(2, 4.4, .25, (i - 1) * 1.6 + 2.4), 0); faceTo(f, c0); }); look(c0, deckTgt(2, 4.4, 2.6), 44); } });
SL('drops', (t, u, lt) => {
  setScene(town); mood('rain'); town.setHealth(lerp(.3, .6, u)); bakeryHouse.visible = false; town.update(t, 1);
  drops.forEach((d, i) => { const r = rng(i + 50); d.visible = true; d.position.set((r() - .5) * 60, 130 - ((t * 45 + r() * 120) % 120), (r() - .5) * 60); d.scale.set(.9, 1.5, .9); if (d.position.distanceTo(cam.position) < 25) d.visible = false; });
  rivers.forEach(r => r.material.opacity = .6 * clamp((t - C('drops', 1)) * 2));
  if (t < C('drops', 1)) look(v3(30, 75, 40), v3(0, 85, 0), 54); else look(v3(-40, 60, 50), v3(0, 60, 0), 50);
});
SL('green', (t, u, lt) => { setScene(town); mood('day'); town.setHealth(lerp(.6, 1, ss(0, 1.5, lt))); bakeryHouse.visible = false; villagers(t); elders.forEach((e, i) => { place(e, out_(LOW, 2.6, .25, (i - 1) * 1.6), faceOut(LOW) + Math.PI); e.pose({ armL: -2.7, armR: -2.7, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8 + i)) * .2 }); e.setExpr('laugh'); });
  if (t < C('green', 1)) orbit(t, 130, 95, v3(0, 90, 0), 50, .05, 2.2); else { elders.forEach(e => e.root.visible = false); const pts = town.bridges[0]; const mid = pts[20]; folks.forEach((f, i) => { const p = pts[8 + i * 4] || pts[30]; place(f, p.clone().add(v3(0, .15, 0)), Math.atan2(-1, .3) + Math.sin(t * 3 + i)); f.pose({ armL: -2.7 + Math.sin(t * 9 + i) * .4, armR: -2.7 - Math.sin(t * 9 + i) * .4, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 7 + i)) * .35, tilt: Math.sin(t * 5 + i) * .15 }); f.setExpr('laugh'); }); look(mid.clone().add(v3(9, 4.5, 12)), mid.clone().add(v3(0, 1.5, 0)), 50); } });
SL('truth', (t, u, lt) => { setScene(town); clearDeck(9); bakeryHouse.visible = false; villagers(t); const p = out2(9, 5.9, .25, 2.6); place(kai, p, faceOut(9)); kai.pose({ legL: -1.45, legR: -1.45 }); kai.root.position.y -= .85; const c0 = out2(9, 9.5, 2.0, 6.5); faceTo(kai, c0); kai.setExpr('smug'); look(c0, p.clone().add(v3(0, 1.2, 0)), 42); });
SL('sunday', (t, u, lt) => {
  setScene(town); mood('rain'); town.update(t, .6); bakeryHouse.visible = false; villagers(t, 4); clearDeck(9, 8, 10);
  const p = out2(9, 5.6, .25, 2.6); place(kai, p, faceOut(9)); kai.pose(t > C('sunday', 2) ? { armR: -2.9, armRz: -.4 + Math.sin(t * 8) * .4 } : { pitch: -.4 }); kai.setExpr('happy', { lookY: -1 });
  const dir = v3(Math.cos(PL[9].a), 0, Math.sin(PL[9].a)); const eyePos = p.clone().addScaledVector(dir, 420).add(v3(0, -140, 0));
  emmaSky.root.visible = t > C('sunday', 1) - .2; emmaSky.root.position.copy(eyePos); emmaSky.root.lookAt(p.x, eyePos.y, p.z); emmaSky.pose({ pitch: -.1, armR: t > C('sunday', 2) ? -2.8 : 0, armRz: t > C('sunday', 2) ? Math.sin(t * 6) * .4 + .3 : .06 }); emmaSky.setExpr('happy');
  cloudFront.forEach((c, i) => { c.visible = true; const a = i / 10 * Math.PI * 2; c.position.copy(eyePos).add(v3(0, 140, 0)).add(v3(Math.cos(a) * 160, Math.sin(a) * 110, 0).applyAxisAngle(v3(0, 1, 0), Math.atan2(dir.x, dir.z))).addScaledVector(dir, -60); c.material.opacity = .85; });
  const back = out2(9, 1.4, 3.4, 4.6);
  if (t < C('sunday', 1)) look(back, p.clone().add(v3(0, 2, 0)).addScaledVector(dir, 6), 50);
  else { const e = easeInOut(clamp((t - C('sunday', 1)) / 3)); look(V(back, out2(9, -1, 9, 7), e), V(p.clone().add(v3(0, 2, 0)).addScaledVector(dir, 6), eyePos.clone().add(v3(0, 150, 0)), e), lerp(50, 56, e)); }
});
// cookies: a giant cookie floats down through the clouds onto the deck; kids cheer
const cookie = new THREE.Group(); { const cm = new THREE.MeshPhysicalMaterial({ color: '#d9a05b', roughness: .7, clearcoat: .2 }); cookie.add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, .7, 40), cm)); const r = rng(7); for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = r() * 2.6; const ch = new THREE.Mesh(new THREE.SphereGeometry(.3, 10, 8), new THREE.MeshStandardMaterial({ color: '#4a2a14' })); ch.position.set(Math.cos(a) * d, .36, Math.sin(a) * d); ch.scale.y = .5; cookie.add(ch); } cookie.traverse(o => o.castShadow = true); town.scene.add(cookie); }
SL('cookies', (t, u, lt) => {
  setScene(town); mood('day'); bakeryHouse.visible = false; clearDeck(9); cookie.visible = true;
  const p = out2(9, 5.0, .25, 1.0); const land = clamp((lt - .3) / 1.8); cookie.position.copy(p).add(v3(0, .6 + (1 - easeOut(land)) * 30, 0)); cookie.rotation.set(.2 * (1 - land), lt * 1.2 * (1 - land), 0);
  const kids = [kai, folks[0], folks[1]]; kids.forEach((k, i) => { place(k, out2(9, 3.0 + i * 1.4, .25, -1.6 + i * .3 + (i === 0 ? 4.6 : 0)), 0); faceTo(k, out2(9, 12, 3, 7)); const cheer = lt > 2.0; k.pose(cheer ? { armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8 + i)) * .3 } : { pitch: -.5 }); k.setExpr(cheer ? 'laugh' : 'amazed', { lookY: -1 }); });
  const e = easeInOut(u); look(V(out2(9, 12, 4, 7), out2(9, 16, 8, 9), e), p.clone().add(v3(0, 2.5 + (1 - land) * 6, 0)), 50);
  fx.white = ss(END - .8, END - .05, t) * .7;
}, END + .01);

window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001); resetAll(t);
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  const u = clamp((t - s.t0) / (s.t1 - s.t0)); CLOCK.t = t;
  s.fn(t, u);
  all.forEach(c => { if (c.root.visible) c.update(t); });
  { const tg = LAST.target, d = tg.clone().sub(cam.position); const dist = d.length();
    cam.position.addScaledVector(d, .07 * easeInOut(u)); cam.position.add(v3(noise1(t * .9, 11), noise1(t * .8, 23) * .6, noise1(t * .7, 37)).multiplyScalar(dist * .006));
    cam.up.set(0, 1, 0); const roll = cam.rotation.z; cam.lookAt(tg); }
  const sinceCut = t - s.t0; fx.zoom = s.t0 > 0 && sinceCut < .22 ? 1 - sinceCut / .22 : 0;
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render(); drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;

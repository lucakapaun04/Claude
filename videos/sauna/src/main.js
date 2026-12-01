import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, noise1 } from './lib.js';
import { buildWorld, A, H, SL, TOPY, STOVE, VENT_IN, VENT_OUT, BENCH_HI, BENCH_LO, DOOR } from './sauna.js';
import { drawOverlay, initOverlay } from './overlay.js';

const Q = new URLSearchParams(location.search);
const WD = +Q.get('w') || 1080, HT = +Q.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(WD, HT);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(45, WD / HT, .05, 2000);
const W = buildWorld(renderer);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(W.scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(WD / 2, HT / 2), .3, .5, .9); composer.addPass(bloom);
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = WD; out.height = HT; document.body.appendChild(out);
const ctx = out.getContext('2d');
await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(WD, HT, tl);

const L = tl.lines, CARDS = tl.cards;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const END = +(tl.end + 1.4).toFixed(2); window.END = END;

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 45) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
const V = (a, b, u) => a.clone().lerp(b, u);
const orbit = (c, r, y, a) => v3(c.x + r * Math.sin(a), y, c.z + r * Math.cos(a));
const shake = (t, amt) => v3(noise1(t * 11, 1) * amt, noise1(t * 11, 4) * amt, noise1(t * 11, 7) * amt);
function proj(p) { const v = p.clone().project(cam); return { x: (v.x * .5 + .5) * WD, y: (-v.y * .5 + .5) * HT }; }
const bounce = (u) => { u = clamp(u); return u < .7 ? easeIn(u / .7) : 1 - Math.sin((u - .7) / .3 * Math.PI) * .1 * (1 - (u - .7) / .3); };
const popS = (u) => { u = clamp(u); return u < .6 ? easeOut(u / .6) * 1.15 : 1.15 - .15 * easeInOut((u - .6) / .4); };
const fx = {}; const A_ = (o) => fx.anns.push(o);
const DAY = v3(-.6, 1, .7), DUSK = v3(-1, .35, -.5);

// every animatable piece remembers where it belongs
const pieces = (kind, walls) => {
  const list = []; for (const { g, wall } of W.layers[kind]) if (!walls || walls.includes(wall)) for (const m of g.children) { if (!m.userData.home) m.userData.home = m.position.clone(); list.push(m); }
  return list;
};
const ALL = ['stud', 'insul', 'foil', 'pan', 'clad'];
function layerVis(kind, on, walls) { for (const { g, wall } of W.layers[kind]) g.visible = on && (!walls || walls.includes(wall)); }
function resetPieces() { for (const k of ALL) for (const m of pieces(k)) { m.position.copy(m.userData.home); m.scale.set(1, 1, 1); m.visible = true; } }
// pop/drop a list of meshes in sequence over u in [0,1]
function build(list, u, { drop = 0, pop = false, spread = .75, dur = .25, axis = 'y' } = {}) {
  const n = list.length;
  list.forEach((m, i) => {
    const q = clamp((u - i / n * spread) / dur); m.visible = q > 0;
    if (!m.visible) return;
    m.position.copy(m.userData.home); if (drop) m.position.y += (1 - bounce(q)) * drop;
    if (pop) m.scale.setScalar(Math.max(.01, popS(q)));
    if (axis === 'x' && !pop && !drop) m.scale.set(Math.max(.01, easeOut(q)), 1, 1);
    if (axis === 'yscale') m.scale.set(1, Math.max(.01, easeOut(q)), 1);
  });
}
const STAGES = ['site', 'slab', 'frame', 'insul', 'foil', 'pan', 'shell', 'stove', 'benches', 'vents', 'door', 'light'];
function stage(name, o = {}) {
  const k = STAGES.indexOf(name);
  resetPieces();
  W.gravel.visible = k >= 1; W.slab.visible = k >= 1; W.slab.scale.y = 1; W.slab.position.y = SL / 2; W.slab.material = W.slab.userData.dry || (W.slab.userData.dry = W.slab.material);
  W.form.visible = false;
  layerVis('stud', k >= 2); layerVis('insul', k >= 3); layerVis('foil', k >= 4); layerVis('pan', k >= 5); layerVis('clad', k >= 6);
  W.roof.visible = k >= 6; W.chimney.visible = k >= 7; W.stove.visible = k >= 7; W.stove.position.y = SL; W.stones.forEach(s => { s.visible = k >= 7; s.position.copy(s.userData.home); s.scale.setScalar(1); });
  W.benches.visible = k >= 8; W.backrest.visible = true; W.benchHi.position.set(0, 0, 0); W.benchLo.position.set(0, 0, 0);
  W.ventIn.visible = W.ventOut.visible = k >= 9; W.ventIn.scale.setScalar(1); W.ventOut.scale.setScalar(1);
  W.doorPivot.visible = k >= 10; W.doorPivot.rotation.y = 0; W.doorPivot.position.y = SL;
  W.led.visible = k >= 11; W.ledLight.intensity = k >= 11 ? .8 : 0; W.floorBoards.visible = k >= 5;
  if (o.cut === 'front' || o.cut === 'open') { for (const kind of ALL) for (const { g, wall } of W.layers[kind]) if (wall === 'front') g.visible = false; W.doorPivot.visible = false; }
  if (o.cut === 'corner') { for (const kind of ALL) for (const { g, wall } of W.layers[kind]) if (wall === 'front' || wall === 'right') g.visible = false; W.doorPivot.visible = false; W.ventOut.visible = false; }
  if (o.cut === 'open') { W.roof.visible = false; for (const kind of ALL) for (const { g, wall } of W.layers[kind]) if (wall === 'ceil') g.visible = false; W.chimney.visible = false; }
}
function interior(warm = 1) { W.room.intensity = lerp(.55, 1.1, warm); W.room.color.set(warm > .5 ? '#ffd9a8' : '#dfe9ff'); W.hemi.intensity = .5; }

function resetAll(t) {
  Object.assign(fx, { anns: [], flash: 0, redFlash: 0, black: 0, vignette: .3, confetti: null, tint: null });
  W.sky.material.map = W.skyDay; W.scene.fog.color.set('#dfe9e6'); W.setSun(DAY); W.hemi.intensity = 1.1; W.hemi.color.set('#e4f0ff');
  W.scene.environmentIntensity = .35; renderer.toneMappingExposure = 1.0; bloom.strength = .3;
  W.room.intensity = 0; W.stoveLight.intensity = 0; W.officeLight.intensity = 0; W.ledLight.intensity = 0;
  W.fireM.emissiveIntensity = 2.5; W.hotStone.emissiveIntensity = 0;
  W.builder.root.visible = W.bather.root.visible = false; W.beanie.visible = false;
  W.chickens.forEach(c => c.visible = false); W.office.visible = false; W.bucket.visible = W.ladle.visible = false;
  W.ledM.color.set('#ffb35c'); W.rain.visible = false; W.heat.visible = false; W.slice.visible = false; W.windowGlow.material.opacity = 0;
  W.emit([]);
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const place = (ch, x, z, ry, y = SL) => { ch.root.visible = true; ch.root.position.set(x, y, z); ch.root.rotation.set(0, ry, 0); };
const sit = (ch, x, z, ry = 0, y = BENCH_HI) => { place(ch, x, z, ry, y - .56 + .06); ch.pose({ legL: -1.45, legR: -1.45, armL: -.3, armR: -.3 }); };

// ================================================================== HOOK (0 – 3.6)
S(0, C('hook', 2), (t, u) => {
  stage('site');
  look(V(v3(9, 3.2, 14), v3(5, 2.4, 8.5), easeInOut(u)), v3(0, .6, 0), 42);
  place(W.builder, -1.4, 1.2, .5, 0); W.builder.pose({ armR: -2.6, armL: -.2 }); W.builder.setExpr('happy');
  A_({ type: 'q', at: proj(v3(0, 1.6, 0)), p: (t - C('hook', 1)) / .3, size: 230 });
});
S(C('hook', 2), L.found, (t, u, lt) => {
  stage('site');
  look(v3(5, 2.4, 8.5).add(shake(t, .03)), v3(0, .6, 0), 42);
  place(W.builder, -1.4, 1.2, .5, 0); W.builder.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3 }); W.builder.setExpr('shocked');
  A_({ type: 'thermo', v: lerp(20, 110, easeIn(clamp(lt / .9))), p: lt / .2, at: { x: WD * .8, y: HT * .24 } });
  fx.redFlash = .12 * ss(.4, .9, lt);
  A_({ type: 'comic', text: 'HOT!', at: { x: WD * .32, y: HT * .2 }, rot: -.15, p: (lt - .45) / .2, color: '#ff5a3a', size: 170, wobble: true });
});

// ================================================================== FOUNDATION (3.7 – 7.1)
S(L.found, C('found', 2), (t, u, lt) => {        // gravel + formwork
  stage('site'); W.gravel.visible = true; W.gravel.scale.set(1, Math.max(.01, easeOut(clamp(lt / .4))), 1);
  W.form.visible = true; W.form.children.forEach((b, i) => { const q = clamp((lt - .25 - i * .07) / .3); b.visible = q > 0; b.scale.setScalar(Math.max(.01, popS(q))); });
  look(V(v3(4.5, 5, 6), v3(4, 4.5, 5.2), u), v3(0, 0, 0), 44);
  place(W.builder, 2.3, -.8, -1.2, 0); W.builder.pose({ armR: -2 + Math.abs(Math.sin(t * 8)) * 1.2, armL: -.4 }); W.builder.setExpr('determined');
});
S(C('found', 2), C('found', 3), (t, u, lt) => {  // concrete pours in
  stage('site'); W.gravel.visible = true; W.form.visible = true; W.slab.visible = true;
  const f = easeInOut(u); W.slab.scale.y = Math.max(.02, f); W.slab.position.y = SL * f / 2 + .05; W.slab.material = W.wet;
  look(V(v3(3.6, 4.2, 4.6), v3(3.2, 3.6, 4.2), u), v3(0, 0, 0), 44);
  place(W.builder, 2.3, -.8, -1.2, 0); W.builder.pose({ armL: -1.2, armR: -1.2 }); W.builder.setExpr('happy');
});
S(C('found', 3), L.frame, (t, u, lt) => {        // flat, solid: no rot, no sinking
  stage('slab'); W.form.visible = lt < .3;
  look(V(v3(0, 1.6, 6.5), v3(0, 1.4, 5.8), u), v3(0, .2, 0), 40);
  A_({ type: 'check', at: { x: WD * .3, y: HT * .25 }, p: lt / .25, size: 150 }); A_({ type: 'pill', at: { x: WD * .3, y: HT * .34 }, text: 'NO ROT', color: '#3df08a', p: (lt - .1) / .25, size: 46 });
  A_({ type: 'check', at: { x: WD * .7, y: HT * .25 }, p: (lt - .3) / .25, size: 150 }); A_({ type: 'pill', at: { x: WD * .7, y: HT * .34 }, text: 'NO SINKING', color: '#3df08a', p: (lt - .4) / .25, size: 46 });
  A_({ type: 'dim', a: proj(v3(-1.6, SL + .05, 1.6)), b: proj(v3(1.6, SL + .05, 1.6)), p: (lt - .2) / .4, label: 'FLAT', color: '#ffd23a', ly: 80, size: 46 });
});

// ================================================================== FRAME (7.1 – 8.9)
S(L.frame, L.congrats1, (t, u, lt) => {
  stage('frame'); layerVis('stud', true);
  const list = pieces('stud'); build(list, easeOut(u * 1.15), { drop: 1.2, spread: .8, dur: .18 });
  look(orbit(v3(0, 0, 0), 7.4, 3.6, .6 + u * .5), v3(0, 1.1, 0), 44);
  place(W.builder, -2.4, 1.6, .8, 0); W.builder.pose({ armR: -2 + Math.abs(Math.sin(t * 9)) * 1.4 }); W.builder.setExpr('determined');
});

// ================================================================== CONGRATS + CHICKEN COOP (8.9 – 12.2)
S(L.congrats1, C('coop', 1), (t, u, lt) => {
  stage('frame');
  look(V(v3(5.5, 3.2, 6.8), v3(5, 3, 6.2), u), v3(0, 1.1, 0), 44);
  place(W.builder, 1.9, 2.0, -.4, 0); W.builder.pose({ armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9)) * .12 }); W.builder.setExpr('laugh');
  fx.confetti = { age: lt - .05 };
});
S(C('coop', 1), L.warm, (t, u, lt) => {
  stage('frame');
  look(V(v3(2.8, 1.2, 4.6), v3(2.4, 1.1, 4.0), u), v3(0, .5, 0), 44);
  W.chickens.forEach((c, i) => { const q = clamp((lt - i * .12) / .3); c.visible = q > 0; c.position.set(-.6 + i * .6, SL + Math.abs(Math.sin(t * 9 + i * 2)) * .08, -.2 + (i % 2) * .5); c.rotation.y = .8 + Math.sin(t * 3 + i) * .5; c.scale.setScalar(Math.max(.01, popS(q)) * 1.2); c.userData.head.rotation.x = Math.sin(t * 14 + i) * .3; });
  place(W.builder, 2.1, .3, -1.2, 0); W.builder.pose({ armL: -1.6, armR: -1.6 }); W.builder.setExpr('jaw');
  A_({ type: 'comic', text: 'BAWK!', at: { x: WD * .3, y: HT * .26 }, rot: -.2, p: (lt - .2) / .2, color: '#ffd23a', size: 150, wobble: true });
});

// ================================================================== WARM (12.2 – 14.8)
S(L.warm, C('warm', 2), (t, u, lt) => {
  stage('frame');
  look(V(v3(-4.5, 2.6, 5.5), v3(-4, 2.4, 5), u), v3(0, 1.1, 0), 44);
  place(W.builder, 1.9, -1.4, -.9, 0); W.builder.pose({ armL: -.6, armR: -1.6, armRz: .6 }); W.builder.setExpr('determined');
  A_({ type: 'thermo', v: lerp(10, 60, easeInOut(u)), p: lt / .25, at: { x: WD * .8, y: HT * .24 } });
});
S(C('warm', 2), L.insul, (t, u, lt) => {
  stage('frame');
  look(v3(-4, 2.4, 5).add(shake(t, .02)), v3(0, 1.1, 0), 44);
  place(W.builder, 1.9, -1.4, -.9, 0); W.builder.pose({ armL: -2.6, armR: -2.6 }); W.builder.setExpr('shocked');
  A_({ type: 'thermo', v: lerp(60, 90, easeOut(clamp(lt / .4))), p: 1, at: { x: WD * .8, y: HT * .24 } });
  A_({ type: 'comic', text: 'REALLY WARM', at: { x: WD * .4, y: HT * .17 }, rot: -.08, p: lt / .2, color: '#ff5a3a', size: 130, wobble: true });
});

// ================================================================== INSULATION (14.8 – 17.6)
S(L.insul, C('insul', 1) + .4, (t, u, lt) => {
  stage('frame'); layerVis('insul', true); for (const { g, wall } of W.layers.insul) if (wall === 'ceil') g.visible = false;
  build(pieces('insul', ['back', 'left', 'right', 'front']), u * 1.1, { pop: true, spread: .85, dur: .2 });
  look(orbit(v3(0, 0, 0), 6.8, 3.8, 1.0 + u * .4), v3(0, 1.0, 0), 44);
});
S(C('insul', 1) + .4, L.foil, (t, u, lt) => {
  stage('insul');
  build(pieces('insul', ['ceil']), u * 1.15, { drop: 1.0, spread: .7, dur: .25 });
  look(V(v3(3.2, 5.6, 4.6), v3(2.8, 5.2, 4.2), u), v3(0, 2, 0), 44);
  A_({ type: 'label', at: proj(v3(-.6, TOPY + .1, .6)), text: 'INSULATION', sub: 'KEEPS THE HEAT IN', dx: -40, dy: -300, p: (lt - .4) / .4, color: '#ffd23a', size: 46 });
});

// ================================================================== FOIL (17.6 – 21.4)
S(L.foil, C('foil', 2), (t, u, lt) => {          // foil unrolls on the inside
  stage('insul', { cut: 'open' }); layerVis('foil', true); for (const { g, wall } of W.layers.foil) if (wall === 'front' || wall === 'ceil') g.visible = false;
  const fl = pieces('foil', ['back', 'left', 'right']); build(fl, u * 1.1, { spread: .8, dur: .22, axis: 'yscale' });
  fl.forEach(m => { const s = m.scale.y; m.position.y = m.userData.home.y + (1 - s) * (H / 2); });
  look(V(v3(.6, 4.6, 4.4), v3(.4, 4.2, 4.0), u), v3(0, 1.0, -.3), 46);
});
S(C('foil', 2), L.wood, (t, u, lt) => {          // exploded wall: steam bounces off the foil
  stage('site'); W.slice.visible = true;
  const ex = easeInOut(clamp(lt / .6));
  const order = [0, 1, 2, 3, 4]; const zs = [-.35, -.2, -.2, -.05, .1];
  W.sliceLayers.forEach((g, i) => g.position.set(0, 0, zs[order[i]] * (1 + ex * 2.2)));
  W.setSun(v3(.4, 1, .9), '#fff2dc', 3, v3(30, 1, 0));
  look(v3(30 + 1.9, 1.5, 2.5), v3(30, .9, -.2), 42);
  const fz = zs[3] * (1 + ex * 2.2);
  const st = (k) => { const y = .5 + k * .4; return [proj(v3(30 - .2, y, 1.4)), proj(v3(30 - .05, y + .05, fz + .03)), proj(v3(30 + .15, y + .25, 1.1))]; };
  for (let k = 0; k < 3; k++) A_({ type: 'path', pts: st(k), p: (lt - .5 - k * .15) / .6, color: '#e8f4ff', w: 10, dash: true });
  W.emit([{ t, t0: 0, o: v3(30, .9, 1.4), n: 18, life: 1.6, spread: .8, rise: .6, size: .25, alpha: .35 }]);
  A_({ type: 'label', at: proj(v3(30, 1.5, fz)), text: 'FOIL', sub: 'STEAM STAYS OUT OF THE WALL', dx: -60, dy: -280, p: (lt - .7) / .4, color: '#6fd0ff', size: 50 });
  A_({ type: 'x', at: proj(v3(30, .45, zs[2] * (1 + ex * 2.2))), p: (lt - 1.6) / .25, size: 150 });
});

// ================================================================== SOFT WOOD (21.4 – 25.1)
S(L.wood, C('wood', 2), (t, u, lt) => {
  stage('foil', { cut: 'open' }); layerVis('pan', true); for (const { g, wall } of W.layers.pan) if (wall === 'front') g.visible = false;
  const pl = pieces('pan', ['back', 'left', 'right', 'ceil']).sort((a, b) => a.userData.home.y - b.userData.home.y);
  build(pl, u * 1.12, { spread: .85, dur: .12, pop: true });
  look(V(v3(.4, 3.4, 4.6), v3(.3, 3.0, 4.2), u), v3(0, 1.0, -.4), 46);
});
S(C('wood', 2), L.roof, (t, u, lt) => {          // hand test: wood vs metal
  stage('pan', { cut: 'front' }); interior(.8);
  look(V(v3(.9, 1.5, 4.0), v3(.8, 1.5, 3.7), u), v3(-.1, 1.3, -.6), 50);
  place(W.bather, -.45, -A + .5, Math.PI, SL); W.bather.pose({ armR: -1.6, armL: -.2 }); W.bather.setExpr('happy');
  A_({ type: 'label', at: proj(v3(-.62, SL + 1.1, -A + .01)), text: 'STAYS TOUCHABLE', sub: 'SOFT WOOD = LOW HEAT', dx: 0, dy: -380, p: lt / .4, color: '#3df08a', size: 44 });
  A_({ type: 'check', at: { x: WD * .5, y: HT * .14 }, p: (lt - .5) / .3, size: 130 });
});

// ================================================================== ROOF (25.1 – 27.2)
S(L.roof, L.problem, (t, u, lt) => {
  stage('pan'); W.sky.material.map = W.skyStorm; W.setSun(DAY, '#d0d8e4', 1.4); W.hemi.intensity = .9;
  layerVis('clad', true); build(pieces('clad'), lt / .6, { pop: true, spread: .9, dur: .1 });
  W.roof.visible = true; const rq = clamp((t - C('roof', 1) + .45) / .4); W.roof.position.y = (1 - bounce(rq)) * 4; W.roof.visible = rq > 0;
  W.rain.visible = true; W.rain.userData.update(t, rq >= .7);
  look(V(v3(5.2, 3.6, 7), v3(4.8, 3.4, 6.4), u), v3(0, 1.6, 0), 44);
  A_({ type: 'check', at: { x: WD * .5, y: HT * .16 }, p: (t - C('roof', 1) - .2) / .3, size: 130 });
});
W.roof.position.y = 0;

// ================================================================== PROBLEM: COLD (27.2 – 29.7)
S(L.problem, L.cold, (t, u, lt) => {
  stage('shell'); W.roof.position.y = 0;
  look(v3(5.5, 3, 7).add(shake(t, .05 * (1 - u))), v3(0, 1.5, 0), 44);
  A_({ type: 'warn', p: lt / .25, at: { x: WD / 2, y: HT * .2 } }); fx.redFlash = Math.max(0, .25 - lt);
});
S(L.cold, L.stove, (t, u, lt) => {
  stage('shell', { cut: 'front' }); interior(0); W.room.intensity = 1.6;
  place(W.builder, -.1, -.1, 0); W.beanie.visible = true; W.builder.pose({ armL: -1.2, armR: -1.2, armLz: .9, armRz: -.9, y: Math.sin(t * 60) * .01 });
  W.builder.root.position.x += Math.sin(t * 70) * .012; W.builder.setExpr('shocked');
  look(v3(.1, 1.4, 4.2), v3(0, 1.15, -.4), 50);
  A_({ type: 'frost', p: lt / .3 }); A_({ type: 'thermo', v: 5, p: lt / .2, at: { x: WD * .82, y: HT * .24 } });
  A_({ type: 'comic', text: 'BRRR', at: { x: WD * .3, y: HT * .25 }, rot: -.15, p: (lt - .2) / .2, color: '#9fe0ff', size: 140, wobble: true });
});

// ================================================================== STOVE + STONES (29.7 – 34.9)
S(L.stove, C('stove', 1), (t, u, lt) => {
  stage('shell', { cut: 'front' }); interior(.2);
  W.stove.visible = true; const q = clamp(lt / .5); W.stove.position.y = SL + (1 - bounce(q)) * 1.6; W.chimney.visible = q >= .7;
  look(V(v3(.3, 1.5, 3.9), v3(.1, 1.4, 3.5), u), v3(-.5, .7, .3), 48);
  A_({ type: 'label', at: proj(v3(STOVE.x, SL + .5, STOVE.z + .25)), text: 'STOVE', dx: 200, dy: -300, p: (lt - .45) / .3, color: '#ffd23a', size: 48 });
});
S(C('stove', 1), L.stones, (t, u, lt) => {
  stage('stove', { cut: 'front' }); interior(.3);
  W.stones.forEach((s, i) => { const q = clamp((u * 1.1 - i / W.stones.length * .75) / .2); s.visible = q > 0; s.position.copy(s.userData.home); s.position.y += (1 - bounce(q)) * .8; });
  look(V(v3(STOVE.x + 1.1, SL + 1.6, STOVE.z + 2.0), v3(STOVE.x + 1.0, SL + 1.5, STOVE.z + 1.8), u), v3(STOVE.x, SL + .75, STOVE.z), 44);
  A_({ type: 'counter', at: { x: WD / 2, y: HT * .15 }, text: 'HEAVY STONES', p: (t - C('stove', 2)) / .25, size: 120, color: '#ffd23a' });
});
S(L.stones, C('stones', 2), (t, u, lt) => {      // stones glow, soak up heat
  stage('stove', { cut: 'front' }); interior(.6);
  const g = ss(0, 1, u); W.hotStone.emissiveIntensity = 1.6 * g; W.stoveLight.intensity = .8 + 1.2 * g; W.fireM.emissiveIntensity = 3 + Math.sin(t * 20) * .4;
  look(V(v3(STOVE.x + .9, SL + 1.4, STOVE.z + 1.6), v3(STOVE.x + .8, SL + 1.3, STOVE.z + 1.4), u), v3(STOVE.x, SL + .7, STOVE.z), 44);
  for (let k = 0; k < 3; k++) A_({ type: 'arrow', a: proj(v3(STOVE.x - .15 + k * .15, SL + .3, STOVE.z + .3)), b: proj(v3(STOVE.x - .15 + k * .15, SL + .78, STOVE.z + .1)), p: (lt - k * .1) / .5, color: '#ff6a3a', w: 26 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .14 }, text: 'HEAT IN', color: '#ff6a3a', size: 54, p: (lt - .3) / .3 });
});
S(C('stones', 2), L.benches, (t, u, lt) => {     // ...and keep it: room warms up
  stage('stove', { cut: 'front' }); interior(1);
  W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 2; W.fireM.emissiveIntensity = 3 + Math.sin(t * 20) * .4;
  look(V(v3(.3, 1.5, 4.4), v3(.2, 1.45, 4.0), u), v3(-.2, 1.1, -.2), 50);
  A_({ type: 'thermo', v: lerp(5, 80, easeInOut(u)), p: 1, at: { x: WD * .82, y: HT * .24 } });
  W.emit([{ t, t0: 0, o: v3(STOVE.x, SL + 1.0, STOVE.z), n: 14, life: 2.2, spread: .3, rise: 1.2, size: .35, alpha: .18, color: '#ffd0a0' }]);
  A_({ type: 'comic', text: 'AAAH', at: { x: WD * .3, y: HT * .22 }, rot: -.1, p: (lt - .9) / .2, color: '#ffb35a', size: 120 });
  place(W.builder, .35, -.2, -.3); W.beanie.visible = lt < 1.0; W.builder.pose({ armL: -2.7, armR: -2.7, armLz: -.3, armRz: .3 }); W.builder.setExpr(lt > .9 ? 'happy' : 'determined');
});

// ================================================================== BENCHES (35.0 – 38.3)
S(L.benches, C('benches', 1), (t, u, lt) => {    // heat gradient: hot air rises
  stage('stove', { cut: 'front' }); interior(1); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6;
  W.heat.visible = true; W.heat.material.uniforms.op.value = .45 * ss(0, .3, lt);
  look(v3(.1, 1.45, 4.4), v3(0, 1.35, -.3), 52);
  for (let k = 0; k < 3; k++) A_({ type: 'arrow', a: proj(v3(-.6 + k * .6, SL + .4, 0)), b: proj(v3(-.6 + k * .6, TOPY - .25, 0)), p: (lt - k * .12) / .6, color: '#ff6a3a', w: 30 });
  A_({ type: 'pill', at: proj(v3(.9, TOPY - .2, 0)), text: '≈ 90°C', color: '#ff4f4f', size: 46, p: (lt - .3) / .3 });
  A_({ type: 'pill', at: proj(v3(.9, SL + .2, 0)), text: '≈ 40°C', color: '#6fd0ff', size: 46, p: (lt - .45) / .3 });
});
S(C('benches', 1), L.stuffy, (t, u, lt) => {     // benches slide in up high
  stage('benches', { cut: 'front' }); interior(1); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6;
  const q1 = clamp(lt / .4), q2 = clamp((lt - .25) / .4);
  W.benchHi.position.set((1 - easeOut(q1)) * -3, 0, 0); W.benchLo.position.set((1 - easeOut(q2)) * 3, 0, 0); W.backrest.visible = lt > .5;
  W.heat.visible = true; W.heat.material.uniforms.op.value = .3 * (1 - ss(.8, 1.6, lt));
  look(V(v3(.3, 1.5, 4.4), v3(.2, 1.45, 4.0), u), v3(0, 1.1, -.5), 50);
  A_({ type: 'label', at: proj(v3(.5, BENCH_HI + .02, -A + .3)), text: 'SIT UP HERE', sub: 'WHERE IT\'S HOTTEST', dx: 0, dy: -330, p: (t - C('benches', 2)) / .35, color: '#ffd23a', size: 48 });
});

// ================================================================== STUFFY + VENTS (38.3 – 45.8)
S(L.stuffy, L.vents, (t, u, lt) => {
  stage('benches', { cut: 'corner' }); interior(.9); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6;
  sit(W.bather, .1, -A + .3, 0); W.bather.pose({ legL: -1.5, legR: -1.5, armR: -2.2 + Math.sin(t * 16) * .5, armL: -.3 }); W.bather.setExpr('sad');
  look(v3(2.9, 1.7, 1.9), v3(-.1, 1.3, -.7), 46);
  fx.tint = `rgba(140,150,90,${.22 * ss(0, .4, lt)})`;
  W.emit([{ t, t0: 0, o: v3(0, 1.6, -.2), n: 20, life: 3, spread: 1.6, rise: .3, size: .7, alpha: .22, color: '#c8c8a0' }]);
  A_({ type: 'comic', text: 'STUFFY...', at: { x: WD * .5, y: HT * .1 }, rot: -.06, p: (t - C('stuffy', 1)) / .2, color: '#c9d48a', size: 130, wobble: true });
});
S(L.vents, C('vents', 2), (t, u, lt) => {       // low vent next to the stove
  stage('benches', { cut: 'front' }); interior(.9); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6;
  W.ventIn.visible = true; W.ventIn.scale.setScalar(Math.max(.01, popS(clamp((lt - .2) / .4))));
  look(V(v3(1.1, 1.0, 1.9), v3(1.0, .95, 1.7), u), v3(-A, VENT_IN.y + .1, VENT_IN.z), 50);
  A_({ type: 'label', at: proj(v3(VENT_IN.x, VENT_IN.y, VENT_IN.z)), text: 'VENT · LOW', sub: 'NEXT TO THE STOVE', dx: 120, dy: -360, p: (lt - .4) / .35, color: '#6fd0ff', size: 46 });
});
S(C('vents', 2), L.air, (t, u, lt) => {         // high vent on the opposite wall
  stage('benches', { cut: 'front' }); interior(.9); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6;
  W.ventIn.visible = true; W.ventOut.visible = true; W.ventOut.scale.setScalar(Math.max(.01, popS(clamp((t - C('vents', 3)) / .4))));
  look(V(v3(-.3, 2.0, 2.1), v3(-.2, 2.0, 1.9), u), v3(A, VENT_OUT.y, VENT_OUT.z), 46);
  A_({ type: 'label', at: proj(v3(VENT_OUT.x, VENT_OUT.y, VENT_OUT.z)), text: 'VENT · HIGH', sub: 'OPPOSITE WALL', dx: -160, dy: 300, p: (t - C('vents', 3) - .2) / .35, color: '#ff6a5a', size: 46 });
});
S(L.air, L.door, (t, u, lt) => {                // airflow
  stage('vents', { cut: 'open' }); interior(1); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.6; W.hemi.intensity = .9;
  look(V(v3(.5, 5.8, 3.4), v3(.4, 5.6, 3.1), u), v3(0, .8, -.2), 46);
  const pin = [v3(-A - .8, VENT_IN.y, VENT_IN.z), v3(-A + .1, VENT_IN.y, VENT_IN.z), v3(STOVE.x, SL + .9, STOVE.z - .2), v3(-.3, TOPY - .3, 0), v3(.5, TOPY - .5, -.3)];
  const pout = [v3(.5, TOPY - .5, -.3), v3(A - .1, VENT_OUT.y, VENT_OUT.z), v3(A + .9, VENT_OUT.y + .2, VENT_OUT.z)];
  A_({ type: 'path', pts: pin.map(proj), p: lt / .8, color: '#6fd0ff', w: 16, dash: true });
  A_({ type: 'path', pts: pout.map(proj), p: (t - C('air', 1)) / .5, color: '#ff6a5a', w: 16, dash: true });
  A_({ type: 'pill', at: proj(pin[0]).x !== undefined ? { x: proj(pin[0]).x + 60, y: proj(pin[0]).y + 90 } : { x: 0, y: 0 }, text: 'IN', color: '#6fd0ff', size: 46, p: lt / .3 });
  A_({ type: 'pill', at: { x: proj(pout[2]).x - 40, y: proj(pout[2]).y - 80 }, text: 'OUT', color: '#ff6a5a', size: 46, p: (t - C('air', 1)) / .3 });
});

// ================================================================== DOOR (45.8 – 49.5)
S(L.door, C('door', 1), (t, u, lt) => {
  stage('vents'); W.doorPivot.visible = true; const q = clamp(lt / .5); W.doorPivot.position.y = SL + (1 - bounce(q)) * 2;
  look(V(v3(1.6, 1.5, 4.6), v3(1.4, 1.5, 4.2), u), v3(.3, 1.2, A), 44);
});
S(C('door', 1), L.light, (t, u, lt) => {
  stage('door'); W.doorPivot.rotation.y = 1.2 * easeInOut(clamp((lt - .2) / .7)) * (lt < 2.2 ? 1 : 1);
  look(V(v3(3.9, 2.0, 5.8), v3(3.6, 1.9, 5.4), u), v3(.3, 1.1, A), 44);
  const hinge = v3(DOOR.x1, SL + 1.4, A + .15), a1 = .15, a2 = 1.1;
  const arc = []; for (let i = 0; i <= 12; i++) { const a = lerp(a1, a2, i / 12); arc.push(proj(v3(DOOR.x1 - Math.cos(a) * .65, SL + 1.4, A + .2 + Math.sin(a) * .65))); }
  A_({ type: 'path', pts: arc, p: (lt - .3) / .6, color: '#ffd23a', w: 14 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .16 }, text: 'OPENS OUTWARDS', color: '#ffd23a', size: 56, p: (lt - .5) / .3 });
  if (t > C('door', 2)) { place(W.bather, .4, 1.5, 0, 0); W.bather.pose({ walk: t * 8 }); W.bather.root.position.z += (t - C('door', 2)) * .9; W.bather.setExpr('happy'); }
});

// ================================================================== LIGHT (49.5 – 53.3)
S(L.light, C('light', 1), (t, u, lt) => {
  stage('light', { cut: 'corner' }); interior(.25); W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.2;
  const on = ss(.2, .5, lt); W.ledM.color.set('#ffb35c').multiplyScalar(on); W.ledLight.intensity = 1.0 * on; W.room.intensity *= .6;
  look(V(v3(.2, 1.45, 4.3), v3(.1, 1.4, 3.9), u), v3(0, 1.1, -.6), 50);
  sit(W.bather, .3, -A + .3, 0); W.bather.setExpr('kind'); look(V(v3(3.0, 1.5, 2.1), v3(2.8, 1.45, 1.9), u), v3(-.1, 1.1, -.6), 48);
});
S(C('light', 1), L.water, (t, u, lt) => {
  stage('light', { cut: 'front' }); interior(.25); W.led.visible = false; W.ledLight.intensity = 0; W.room.intensity = 0;
  W.office.visible = true; W.officeLight.intensity = 3.5 + (Math.sin(t * 90) > .7 ? -1.5 : 0); W.stoveLight.intensity = 2;
  look(v3(.1, 1.45, 4.2), v3(0, 1.25, -.6), 50);
  sit(W.bather, .3, -A + .3, 0); W.bather.pose({ legL: -1.5, legR: -1.5, armL: -2.6, armR: -2.6, armLz: -.4, armRz: .4 }); W.bather.setExpr('shocked');
  fx.tint = 'rgba(200,230,255,.08)';
  A_({ type: 'x', at: proj(v3(0, TOPY - .1, 0)), p: (t - C('light', 3)) / .25, size: 260 });
});
// warm tint for the LED shot
W.ledM.color.set('#ffb35c');

// ================================================================== WATER ON THE STONES (53.3 – 57.1)
const splashT = () => C('water', 2) + .35;
S(L.water, C('water', 2), (t, u, lt) => {
  stage('light', { cut: 'front' }); interior(.3); W.led.visible = true; W.ledM.color.set('#ffb35c'); W.ledLight.intensity = 1.0; W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.2;
  W.bucket.visible = true; const q = clamp(lt / .45); W.bucket.scale.setScalar(Math.max(.01, popS(q)));
  look(V(v3(.4, 1.3, 2.4), v3(.3, 1.2, 2.2), u), v3(-.3, .5, .3), 48);
  place(W.bather, .55, .0, -.9); W.bather.pose({ armR: -1.3, armL: -.2 }); W.bather.setExpr('happy');
  W.ladle.visible = true; W.ladle.position.set(-.15, SL + .5, .35); W.ladle.rotation.set(-.6, -.6, 0);
});
S(C('water', 2), L.congrats2, (t, u, lt) => {
  stage('light', { cut: 'front' }); interior(.4); W.led.visible = true; W.ledM.color.set('#ffb35c'); W.ledLight.intensity = 1.0; W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.2;
  W.bucket.visible = true;
  const s = t - splashT();
  look(v3(STOVE.x + .25, SL + 1.55, STOVE.z + 2.0).add(shake(t, s > 0 ? .02 * Math.exp(-s * 2) : 0)), v3(STOVE.x + .1, SL + .95, STOVE.z), 50);
  place(W.bather, STOVE.x + 1.05, STOVE.z - .15, -1.75); W.bather.pose({ armR: -1.2 - .6 * ss(-.4, 0, s), armL: -.2 }); W.bather.setExpr(s > .2 ? 'laugh' : 'happy');
  W.ladle.visible = true; W.ladle.position.set(STOVE.x + .62, SL + 1.12, STOVE.z - .05); W.ladle.rotation.set(-.3 + .9 * ss(-.4, 0, s), 1.45, 0);
  if (s > 0) {
    W.emit([{ t, t0: splashT(), o: v3(STOVE.x, SL + .95, STOVE.z), n: 60, life: 2.4, spread: .5, rise: 1.6, size: .5, alpha: .75, burst: true }]);
    A_({ type: 'comic', text: 'TSSSSS!', at: { x: WD * .5, y: HT * .2 }, rot: -.08, p: s / .15, color: '#ffffff', size: 160, wobble: true });
  }
  A_({ type: 'thermo', v: s > 0 ? 80 + 20 * ss(0, .8, s) : 80, p: 1, at: { x: WD * .84, y: HT * .26 } });
});

// ================================================================== CONGRATS + REVEAL + OUTRO (57.1 – END)
function dusk() { W.sky.material.map = W.skyDusk; W.setSun(DUSK, '#ffb070', 2.4); W.hemi.color.set('#ffd8b0'); W.hemi.intensity = .8; W.scene.fog.color.set('#e9c9a2'); bloom.strength = .45; }
function glowing(t) { W.windowGlow.material.opacity = .9; W.emit([{ t, t0: 0, o: W.chimneyTop, n: 22, life: 3.2, spread: .3, rise: 3, size: .8, alpha: .5 }]); }
S(L.congrats2, L.reveal, (t, u, lt) => {
  stage('light'); dusk(); glowing(t);
  look(V(v3(7, 5, 10), v3(4.2, 2.6, 6.8), easeInOut(u)), v3(0, 1.6, 0), 44);
  fx.confetti = { age: lt - .05 };
});
S(L.reveal, L.outro, (t, u, lt) => {
  stage('light'); dusk(); glowing(t);
  look(V(v3(4.2, 1.2, 6.8), v3(3.6, 1.0, 6.0), easeOut(u)), v3(0, 1.9, 0), 46);
  A_({ type: 'big', text: 'SAUNA', sub: 'YOU BUILT IT', p: (t - C('reveal', 1) + .05) / .35, y: .16, size: 230 });
  fx.flash = Math.max(0, .3 - lt);
});
S(L.outro, C('outro', 2), (t, u, lt) => {        // relax on the top bench
  stage('light', { cut: 'corner' }); interior(.3); W.ledLight.intensity = 1.0; W.hotStone.emissiveIntensity = 1.6; W.stoveLight.intensity = 1.2; W.bucket.visible = true;
  sit(W.bather, 0, -A + .3, 0); W.bather.pose({ legL: -1.5, legR: -1.5, armL: -2.9, armR: -2.9, armLz: -.5, armRz: .5, pitch: -.15 }); W.bather.setExpr('sleep');
  look(V(v3(2.9, 1.6, 2.0), v3(2.6, 1.55, 1.8), u), v3(-.1, 1.3, -.7), 46);
  W.emit([{ t, t0: 0, o: v3(0, 1.4, -.3), n: 18, life: 3, spread: 2, rise: .6, size: .6, alpha: .18 }]);
});
S(C('outro', 2), END + .01, (t, u, lt) => {      // ...try not to melt: pull out to the lake at dusk
  stage('light'); dusk(); glowing(t);
  const e = easeInOut(ss(0, 1, u));
  look(V(v3(3.4, 1.6, 5.0), v3(9, 7.5, 16), e), V(v3(0, 1.6, 0), v3(0, 1.2, -6), e), 46);
  fx.black = ss(END - .5, END, t);
});

// ------------------------------------------------------------------ frame
window.renderFrame = (t, type = 'image/jpeg') => {
  resetAll(t);
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)), t - s.t0);
  composer.render();
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .92).split(',')[1];
};
window.shotMids = () => shots.map(s => ((s.t0 + s.t1) / 2).toFixed(2)).join(',');
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0, .01); composer.render(); }
window.W = W; window.ready = true;

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, noise1, rng } from './lib.js';
import { buildWorld, R, YC, RO, HD, TOP, ROC, FD, P3, RINGS, NCOF, U, Y_OC_IN, YO, RDO } from './pantheon.js';
import { drawOverlay, initOverlay } from './overlay.js';

const Q = new URLSearchParams(location.search);
const WD = +Q.get('w') || 1080, HT = +Q.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(WD, HT); renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(45, WD / HT, .3, 4000);
const composer = new EffectComposer(renderer);
const W = buildWorld();
composer.addPass(new RenderPass(W.scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(WD / 2, HT / 2), .28, .5, .92); composer.addPass(bloom);
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = WD; out.height = HT; document.body.appendChild(out);
const ctx = out.getContext('2d');
await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(WD, HT, tl);

// ------------------------------------------------------------------ timing from the voiceover
const L = tl.lines, CARDS = tl.cards;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const CE = (id) => { const a = CARDS.filter(c => c.id === id); return a[a.length - 1].end; };
export const END = +(tl.end + .95).toFixed(2);
window.END = END;

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 45) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
const V = (a, b, u) => a.clone().lerp(b, u);
const orbitPos = (c, rad, y, ang) => v3(c.x + rad * Math.sin(ang), y, c.z + rad * Math.cos(ang));
const shake = (t, amt) => v3(noise1(t * 9, 1) * amt, noise1(t * 9, 4) * amt, noise1(t * 9, 7) * amt);
function proj(p) { const v = p.clone().project(cam); return { x: (v.x * .5 + .5) * WD, y: (-v.y * .5 + .5) * HT }; }
const bounce = (u) => { u = clamp(u); return u < .7 ? easeIn(u / .7) : 1 - Math.sin((u - .7) / .3 * Math.PI) * .08 * (1 - (u - .7) / .3); };  // drop with small bounce
const pop = (u) => { u = clamp(u); return u < .6 ? easeOut(u / .6) * 1.12 : 1.12 - .12 * easeInOut((u - .6) / .4); };
const fx = {};
const DAY_SUN = v3(-.45, 1, .75), GOLD_SUN = v3(-.9, .42, .75);

// ------------------------------------------------------------------ building stages
const plugAll = () => 0, plugNone = () => 1;
function stage(name, o = {}) {
  const order = ['empty', 'trench', 'found', 'walls', 'dome', 'coffered', 'oculus', 'final'];
  const k = order.indexOf(name);
  W.lid.visible = k < 1; W.lid.position.y = 0; W.trench.visible = k >= 1;
  W.setFound(k >= 2 ? 1 : 0);
  W.floor.visible = k >= 3;
  W.setBuild(k >= 4 ? TOP + 2 : k >= 3 ? HD : 0);
  W.ocOpen = k >= 6;
  W.setCoffers(k >= 5 ? plugNone : plugAll);
  W.portico.group.visible = k >= 7; W.portico.leaves.forEach(l => l.rotation.y = 0);
  if (k >= 7) setFinalLook(1); else setFinalLook(0);
}
function setFinalLook(f) {
  W.M.domeOut.color.set('#ffffff').lerp(new THREE.Color('#9aa4ad'), f);
  W.M.steps.color.set('#ffffff').lerp(new THREE.Color('#f2eee6'), f);
  W.skin.visible = W.floorDeco.visible = W.niCols.visible = W.ocRim.visible = W.drainDots.visible = f > 0;
  W.paving.visible = f > 0;
  for (const c of W.cornices) c.visible = c.visible && true;
}
function workers(list, t) {
  // list: [x, z, rotY, pose?]
  W.workers.forEach((w, i) => {
    const it = list[i]; w.root.visible = !!it; if (!it) return;
    const [x, z, ry, mode = 'idle', y = 0] = it; w.root.position.set(x, y, z); w.root.rotation.set(0, ry, 0);
    const ph = t * 6 + i * 1.7;
    if (mode === 'walk') { w.root.position.x += Math.sin(ry) * ((t * 1.2 + i) % 6); w.root.position.z += Math.cos(ry) * ((t * 1.2 + i) % 6); w.pose({ walk: ph }); }
    else if (mode === 'hammer') w.pose({ armR: -2.2 + Math.abs(Math.sin(ph)) * 1.6, armL: -.4 });
    else if (mode === 'carry') w.pose({ walk: ph, armL: -2.8, armR: -2.8 });
    else if (mode === 'look') { w.pose({ pitch: -.5, armL: -.2, armR: -.2 }); w.setExpr('amazed'); }
    else if (mode === 'shock') { w.pose({ armL: -2.6, armR: -2.6, armLz: -.4, armRz: .4 }); w.setExpr('shocked'); }
    else w.pose({});
    if (mode !== 'look' && mode !== 'shock') w.setExpr(i % 3 ? 'determined' : 'happy');
  });
}
function cranes(t, on = true) { W.cranes.forEach((c, i) => { c.group.visible = on; c.set(t, i * 2.1); }); }

// arches & voids for the x-ray scene
const archGroup = new THREE.Group(); W.scene.add(archGroup);
{
  const brickGlow = new THREE.MeshStandardMaterial({ color: '#ff8a3c', emissive: '#ff5a10', emissiveIntensity: .9, roughness: .6 });
  const voidM = new THREE.MeshStandardMaterial({ color: '#2a1c14', roughness: 1 });
  const archGeo = (ro, ri, depth) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI, false); s.absarc(0, 0, ri, Math.PI, 0, true); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, -depth / 2); return g; };
  const mid = (R + RO) / 2, dep = RO - R - .4;
  for (let b = 0; b < 8; b++) {
    const a = b * Math.PI / 4, wdt = b % 2 ? 4.4 : 3.8;
    const g = new THREE.Group(); g.rotation.y = a; archGroup.add(g);
    const vd = new THREE.Mesh(new THREE.BoxGeometry(wdt * 2, 10.6, dep), voidM); vd.position.set(0, 5.3, mid); g.add(vd);
    const a1 = new THREE.Mesh(archGeo(wdt + 1.6, wdt + .2, dep), brickGlow); a1.position.set(0, 10.6, mid); g.add(a1);
    const a2 = new THREE.Mesh(archGeo(4.2, 3.0, dep), brickGlow); a2.position.set(0, 19.6, mid); a2.rotation.y = 0; g.add(a2);
    const g2 = new THREE.Group(); g2.rotation.y = a + Math.PI / 8; archGroup.add(g2);
    const a3 = new THREE.Mesh(archGeo(3.6, 2.5, dep), brickGlow); a3.position.set(0, 24.2, mid); g2.add(a3);
  }
}
let xrayOn = null;
function xray(on, op = .18) {
  const mats = [W.M.drum, W.M.inner, W.M.domeOut, W.M.steps, W.M.cut, W.cofMat, W.plugMat];
  if (xrayOn !== on) { mats.forEach(m => { m.transparent = on; m.depthWrite = !on; m.needsUpdate = true; }); xrayOn = on; }
  mats.forEach(m => m.opacity = on ? op : 1);
  archGroup.visible = on;
}

function resetAll(t) {
  Object.assign(fx, { anns: [], flash: 0, redFlash: 0, black: 0, vignette: .32, confetti: null, tint: null, cut: 0, capStyle: 'concrete' });
  W.capReveal = null; W.drains = false;
  W.sky.material.map = W.skyTexDay; W.scene.fog.color.set('#d7d2c4'); W.scene.fog.near = 260; W.scene.fog.far = 1300;
  W.setSun(DAY_SUN, '#fff0d8', 3.1); W.hemi.intensity = 1.25; W.hemi.color.set('#dfeeff'); W.hemi.groundColor.set('#8a7456');
  renderer.toneMappingExposure = 1.0; bloom.strength = .28;
  U.flare.value = 0; U.sag.value = 0; U.sink.value = 0;
  xray(false);
  W.torch.intensity = 0; W.torchStick.visible = false;
  W.centering.visible = false; W.setScaffold(0, false); cranes(t, false);
  W.workers.forEach(w => w.root.visible = false); W.foreman.root.visible = false;
  for (const k in W.props) if (W.props[k].isObject3D) W.props[k].visible = false;
  W.city.visible = true; W.gOuter.visible = true;
  W.portico.columns.forEach(c => { c.visible = true; c.position.y = 1.3; c.rotation.set(0, 0, 0); });
  W.portico.ent.position.y = 0; W.portico.ent.visible = true; W.portico.block.position.y = 0; W.portico.block.visible = true; W.portico.podium.visible = true; W.portico.doors.visible = true;
  W.skin.material.transparent = false; W.skin.material.opacity = 1; W.floorDeco.scale.setScalar(1); W.niCols.position.y = 0;
  W.ocCap.position.y = 0; W.ocCap.rotation.set(0, 0, 0);
  W.shell.position.y = 0;
}
function finishBuild() {   // after the shot set h/ocOpen
  W.ocCap.visible = (W.h ?? 0) >= TOP - .05 && !W.ocOpen;
  W.gInner.visible = !W.floor.visible;
}

const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const A = (o) => fx.anns.push(o);

// ================================================================== 1. HOOK  (0 – 6.4)
// finished temple, rewinds to an empty field
S(0, C('hook', 1) + .25, (t, u) => {
  stage('final'); W.setSun(GOLD_SUN, '#ffc98a', 3.0); W.sky.material.map = W.skyTexGold; W.hemi.color.set('#ffe2bf');
  const e = easeInOut(u);
  look(V(v3(-78, 34, 178), v3(-56, 24, 146), e), v3(0, 19, 14), 42);
  fx.anns.push({ type: 'big', text: 'THE PANTHEON', sub: 'BUILT WITHOUT MACHINES', p: ss(.15, .45, t), y: .16, size: 150 });
});
S(C('hook', 1) + .25, C('hook', 2), (t, u) => {   // rewind: everything un-builds
  stage('final'); const k = easeIn(u);
  W.portico.columns.forEach((c, i) => { const q = clamp(k * 3 - i * .08); c.position.y = 1.3 + q * q * 60; c.visible = q < .98; });
  W.portico.ent.position.y = clamp(k * 2.5) * 80; W.portico.block.visible = W.portico.podium.visible = W.portico.doors.visible = k < .35;
  setFinalLook(k < .3 ? 1 : 0);
  W.setBuild(lerp(TOP + 2, 0, clamp((k - .2) / .65)));
  W.setFound(1 - clamp((k - .82) / .15)); W.floor.visible = k < .7;
  W.ocOpen = k < .25; W.lid.visible = k > .97; W.trench.visible = true;
  look(v3(-56 + k * 20, 24 + k * 40, 146 - k * 10), v3(0, 16 - k * 10, 10), 42);
  fx.anns.push({ type: 'rewind', p: 1 }); fx.tint = 'rgba(80,120,255,.08)';
});
// modern machinery? crossed out
const site = () => { stage('empty'); };
S(C('hook', 2), C('hook', 3), (t, u, lt) => {
  site(); const P = W.props.towerCrane; P.visible = true; P.position.set(0, 0, 0); P.rotation.y = .7 + u * .2;
  const d = bounce(lt / .45); P.position.y = (1 - d) * 50;
  look(v3(55, 22, 75), v3(0, 22, 0), 50);
  A({ type: 'x', at: proj(v3(0, 24, 0)), p: (lt - .55) / .35, size: 420 });
});
S(C('hook', 3), C('hook', 4), (t, u, lt) => {
  site(); const P = W.props.rebar; P.visible = true; P.position.set(0, (1 - bounce(lt / .4)) * 30, 0); P.rotation.y = .5;
  look(v3(16, 14, 30), v3(0, 8, 0), 50);
  A({ type: 'x', at: proj(v3(0, 8.5, 0)), p: (lt - .45) / .3, size: 380 });
});
S(C('hook', 4), L.found, (t, u, lt) => {
  site(); const P = W.props.ibeam; P.visible = true; P.position.set(0, 1.2 + (1 - bounce(lt / .4)) * 26, 0); P.rotation.set(0, .9, 0);
  look(v3(14, 7, 20), v3(0, 2, 0), 50);
  A({ type: 'x', at: proj(v3(0, 2, 0)), p: (lt - .6) / .3, size: 380 });
  if (lt > 1.15) { const k = ss(1.15, 1.6, lt); P.position.y += k * k * 60; }
});

// ================================================================== 2. FOUNDATION  (6.7 – 8.9)
S(L.found, C('found', 2), (t, u, lt) => {      // stake + rope trace the circle
  stage('empty');
  look(V(v3(0, 95, 70), v3(10, 85, 62), u), v3(0, 0, 4), 44);
  const ang = easeInOut(clamp(u * 1.15)) * Math.PI * 2;
  const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * ang; pts.push(proj(v3((FR) * Math.sin(a), .2, FR * Math.cos(a)))); }
  A({ type: 'path', pts, p: 1, color: '#ffd23a', w: 9, head: false });
  A({ type: 'path', pts: [proj(v3(0, .2, 0)), proj(v3(FR * Math.sin(ang), .2, FR * Math.cos(ang)))], p: 1, color: '#ffffff', w: 4, head: false });
  workers([[FR * Math.sin(ang), FR * Math.cos(ang), ang + Math.PI / 2, 'walk'], [0, 0, 0, 'idle'], [-30, 20, 1, 'idle'], [32, -8, -1, 'idle']], t);
});
const FR = (21.0 + 28.3) / 2;
S(C('found', 2), L.wall, (t, u, lt) => {       // dig, then pour in layers
  stage('trench'); const dig = ss(0, .4, u), fill = ss(.38, 1, u);
  W.lid.visible = dig < 1; W.lid.position.y = -FD * dig;
  W.setFound(fill >= 1 ? 1 : (Math.floor(fill * 6) + easeOut((fill * 6) % 1)) / 6);
  look(V(v3(48, 28, 52), v3(42, 24, 46), u), v3(10, -3, 8), 46);
  workers([[18, 31, 2.5, 'hammer'], [30, 10, -1.5, 'hammer'], [-12, 32, 3.1, 'carry'], [31, 18, -.8, 'idle'], [8, 30.5, 3.5, 'hammer']], t);
  cranes(t, true);
  A({ type: 'dim', a: proj(v3(FR0x(), .3, 0)), b: proj(v3(FR1x(), .3, 0)), p: ss(.45, .75, u), label: '7.3 M', sub: 'RING FOUNDATION', ly: -95 });
});
function FR0x() { return 21.0; } function FR1x() { return 28.3; }

// ================================================================== 3. WALL  (8.9 – 12.0)
S(L.wall, C('wall', 2), (t, u, lt) => {
  stage('found'); W.floor.visible = true; const h = easeInOut(u) * HD; W.setBuild(Math.max(.05, h)); W.setScaffold(h, true); cranes(t, true);
  const a = .5 + u * .55; look(orbitPos(v3(0, 0, 0), 112, 52 + u * 10, a), v3(0, 6 + u * 8, 0), 44);
  workers([[24 * Math.sin(.9), 24 * Math.cos(.9), 1, 'hammer', h], [24.5 * Math.sin(.6), 24.5 * Math.cos(.6), .6, 'carry', h], [35, 30, 2, 'walk'], [-30, 35, 1, 'walk'], [25 * Math.sin(1.2), 25 * Math.cos(1.2), 1.2, 'hammer', h]], t);
});
S(C('wall', 2), L.congrats1, (t, u, lt) => {     // quarter cut: wall thickness
  stage('walls'); W.setScaffold(HD, true); fx.cut = 2;
  look(V(v3(84, 64, 92), v3(76, 58, 84), u), v3(4, 12, 4), 42);
  A({ type: 'dim', a: proj(v3(R, HD + .3, 0)), b: proj(v3(RO, HD + .3, 0)), p: ss(.1, .45, u), label: '≈ 6 M', sub: 'SOLID CONCRETE', ly: -120, lx: -150, size: 64 });
});

// ================================================================== 4. CONGRATS + TOILET ROLL  (12.0 – 15.3)
S(L.congrats1, C('roll', 1), (t, u, lt) => {
  stage('walls'); W.setScaffold(HD, false);
  look(V(v3(70, 78, 92), v3(64, 72, 84), u), v3(0, 10, 0), 44);
  fx.confetti = { age: lt - .05 };
  if (t > C('roll', 0)) workers([[30, 30, .8, 'shock'], [33, 27, .6, 'look']], t);
});
S(C('roll', 1), L.roof, (t, u, lt) => {
  stage('found'); W.floor.visible = true;
  const k = clamp(lt / .25); const roll = W.props.roll; roll.visible = true; roll.scale.set(1, lt < .25 ? .2 + .8 * easeOut(k) : pop(clamp((lt - .25) / .4 + .6)), 1);
  roll.rotation.y = .3;
  look(V(v3(70, 60, 92), v3(76, 54, 96), u), v3(0, 12, 0), 44);
  fx.flash = Math.max(0, .7 - lt * 3);
});

// ================================================================== 5. ROOF?  (15.3 – 19.9)
S(L.roof, L.notany, (t, u, lt) => {    // inside, looking up at the open sky
  stage('walls');
  look(v3(0, 2, 6), v3(0, 40, -14), 62);
  workers([[1.5, -4, 3.2, 'look'], [-2.5, -6, 2.6, 'look'], [3, -8, 3.6, 'look']], t);
  A({ type: 'q', at: { x: WD / 2, y: HT * .25 }, p: (t - C('roof', 1) + .1) / .3, size: 300 });
});
S(L.notany, L.dome, (t, u, lt) => {     // an ordinary gable roof... rejected
  stage('walls'); const g = W.props.gable; g.visible = true; g.position.set(0, HD + (1 - bounce(lt / .35)) * 30, 0); g.rotation.y = .4;
  look(v3(80, 50, 95), v3(0, 22, 0), 44);
  A({ type: 'x', at: proj(v3(0, HD + 6, 0)), p: (lt - .45) / .3, size: 420 });
});
S(L.dome, L.start, (t, u, lt) => {      // hologram dome, 43 m wide
  stage('walls'); fx.cut = 2; const hg = W.props.holo; hg.visible = true; const k = easeOut(clamp(lt / .7)); hg.scale.set(1, k, 1);
  hg.userData.lower.visible = lt > .9; hg.userData.lower.material.opacity = .22 * ss(.9, 1.4, lt);
  look(V(v3(60, 52, 78), v3(52, 46, 70), u), v3(0, 18, 0), 46);
  A({ type: 'dim', a: proj(v3(-R, YC + .3, 0)), b: proj(v3(R, YC + .3, 0)), p: (t - C('dome', 1)) / .5, label: '43.3 M', sub: 'WIDE', ly: -150, size: 66 });
  A({ type: 'dim', a: proj(v3(0, .4, 0)), b: proj(v3(0, 2 * R, 0)), p: (t - C('dome', 1) - .45) / .5, label: '43.3 M', sub: 'TALL', lx: -150, ly: 120, color: '#6fd0ff', size: 50 });
});

// ================================================================== 6. BUILDING THE DOME  (20.0 – 22.4)
S(L.start, C('start', 1), (t, u, lt) => {   // timber centering goes up
  stage('walls'); fx.cut = 2; W.centering.visible = true; const k = easeOut(u * 1.1);
  W.cRibs.forEach((r, i) => { const q = clamp(k * 1.6 - i / 24 * .6); r.visible = q > 0; r.scale.set(1, Math.max(.01, q), 1); });
  look(V(v3(50, 60, 62), v3(44, 64, 54), u), v3(0, 22, 0), 46);
  A({ type: 'label', at: proj(P3(Math.PI * .1, .9, R - .5)), text: 'TIMBER FORMWORK', dx: -160, dy: -260, p: (lt - .25) / .5, color: '#ffd23a', size: 40 });
});
S(C('start', 1), L.problem1, (t, u, lt) => {   // concrete rings climb over it
  stage('walls'); W.centering.visible = true; const h = lerp(HD, TOP + 2, easeInOut(u)); W.setBuild(h); cranes(t, true); W.setScaffold(HD, true);
  const a = 1.0 + u * .5; look(orbitPos(v3(0, 0, 0), 96, 46 + u * 6, a), v3(0, 24, 0), 46);
});

// ================================================================== 7. THRUST  (22.4 – 26.9)
S(L.problem1, L.thrust, (t, u, lt) => {
  stage('dome'); fx.redFlash = Math.max(0, .35 - lt * .7) + (lt > .1 && lt < .2 ? .2 : 0);
  const sh = shake(t, 1.2 * (1 - u)); look(v3(78, 40, 88).add(sh), v3(0, 22, 0), 44);
  A({ type: 'warn', p: lt / .3, at: { x: WD / 2, y: HT * .22 } });
});
const SEC_CAM = (u) => look(V(v3(140, 26, 6), v3(132, 24, 4), u), v3(0, 20, 0), 42);    // straight onto the half section
S(L.thrust, L.thick, (t, u, lt) => {
  stage('dome'); fx.cut = 1; SEC_CAM(u);
  const pushT = C('thrust', 1), apartT = C('thrust', 2);
  // weight arrows on the dome
  for (const [i, e] of [[0, 70], [1, 45], [2, 20]]) for (const s of [-1, 1]) {
    const p = P3(s > 0 ? 0 : Math.PI, e * Math.PI / 180, R + 3);
    A({ type: 'arrow', a: proj(v3(0, p.y + 11, p.z)), b: proj(v3(0, p.y + 2, p.z)), p: (lt - i * .12) / .4, color: '#ff4f4f', w: 30 });
  }
  if (lt < pushT - L.thrust + .1) A({ type: 'big', text: 'WEIGHT', p: (lt - .3) / .3, y: .17, size: 110, color: '#ff6a5a' });
  // outward thrust at the springing
  for (const s of [-1, 1]) { A({ type: 'arrow', a: proj(v3(0, 27, s * 14)), b: proj(v3(0, 27, s * 31)), p: (t - pushT) / .45, color: '#ff4f4f', w: 44 }); A({ type: 'pill', at: proj(v3(0, 33.5, s * 22)), text: 'THRUST', color: '#ff4f4f', size: 40, p: (t - pushT - .3) / .3 }); }
  const f = ss(apartT - .1, apartT + .7, t);
  U.flare.value = .13 * f; U.sag.value = 3.2 * f;
  if (f > 0) for (const s of [-1, 1]) { A({ type: 'crack', at: proj(v3(0, .5, s * 24.5)), len: 220, angle: -Math.PI / 2 + s * .1, p: (f - .3) / .5, seed: s > 0 ? 3 : 8 }); A({ type: 'crack', at: proj(v3(0, 30 + 3 * f, s * 20)), len: 140, angle: -Math.PI / 2 - s * .9, p: (f - .5) / .5, seed: s > 0 ? 5 : 2 }); }
  if (f > .3) fx.anns.push({ type: 'warn', p: (f - .3) / .3, at: { x: WD / 2, y: HT * .18 } });
});

// ================================================================== 8. THICK WALLS  (26.9 – 29.3)
S(L.thick, C('thick', 2) - .05, (t, u, lt) => {
  stage('dome'); fx.cut = 1; SEC_CAM(1 - u * .2);
  const f = 1 - easeOut(clamp(lt / .5)); U.flare.value = .13 * f * Math.cos(lt * 14) * (lt < .9 ? 1 : 0); U.sag.value = 3.2 * Math.max(0, f);
  for (const s of [-1, 1]) A({ type: 'arrow', a: proj(v3(0, 27, s * 14)), b: proj(v3(0, 27, s * 31)), p: 1 - lt / .4, color: '#ff4f4f', w: 40 });
  if (lt > .4) fx.capStyle = 'wallhi';
  for (const s of [-1, 1]) A({ type: 'arrow', a: proj(v3(0, 1, s * 24.75)), b: proj(v3(0, 25, s * 24.75)), p: (lt - .45) / .4, color: '#3df08a', w: 44 });
  A({ type: 'check', at: { x: WD / 2, y: HT * .2 }, p: (lt - .9) / .3 });
});
S(C('thick', 2) - .05, L.arches, (t, u, lt) => {     // close on one wall, absurdly thick
  stage('dome'); fx.cut = 1; fx.capStyle = 'wallhi'; look(V(v3(44, 15, 22), v3(38, 15, 21), u), v3(0, 15, 21), 42);
  A({ type: 'dim', a: proj(v3(.1, 17, R)), b: proj(v3(.1, 17, RO)), p: lt / .35, label: '6 M', sub: 'RIDICULOUSLY THICK', ly: -170, size: 74, color: '#ffffff' });
});

// ================================================================== 9. HIDDEN ARCHES  (29.3 – 33.3)
S(L.arches, C('arches', 2), (t, u, lt) => {
  stage('dome'); const k = ss(0, .6, lt); xray(true, 1 - .7 * k); W.city.visible = false;
  look(orbitPos(v3(0, 0, 0), 92, 30, 1.05 + u * .45), v3(0, 14, 0), 46);
  A({ type: 'label', at: proj(v3(24.75 * Math.sin(Math.PI / 2), 14.6, 24.75 * Math.cos(Math.PI / 2))), text: 'HIDDEN BRICK ARCHES', dx: -40, dy: -330, p: (t - C('arches', 1)) / .5, color: '#ffb35a', size: 40 });
});
S(C('arches', 2), L.heavy, (t, u, lt) => {        // load flows around an opening
  stage('dome'); xray(true, .3); W.city.visible = false;
  const cpos = v3(78, 14, 0); look(V(cpos, cpos.clone().add(v3(-5, 0, 0)), u), v3(24, 13, 0), 40);
  const r = 24.75 + .5, wdt = 4.4 + .9;
  const pt = (z, y) => proj(v3(r, y, z));
  for (const s of [-1, 1]) {
    const pts = [pt(s * .6, 27.5), pt(s * .6, 17.5)]; for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 - i / 10 * Math.PI / 2; pts.push(pt(s * wdt * Math.cos(a), 10.6 + wdt * Math.sin(a))); } pts.push(pt(s * wdt, 1));
    A({ type: 'path', pts, p: lt / 1.3, color: '#ffd23a', w: 14, dash: true });
  }
  A({ type: 'label', at: pt(0, 5), text: 'OPENING', dx: 0, dy: 330, p: (lt - .6) / .4, color: '#ffffff', size: 38 });
});

// ================================================================== 10. HEAVY  (33.3 – 35.5)
S(L.heavy, L.lighter, (t, u, lt) => {
  stage('dome'); const hit = C('heavy', 2);
  if (t < hit) A({ type: 'check', at: { x: WD / 2, y: HT * .2 }, p: lt / .25 });
  const q = t - hit; U.sink.value = q > 0 ? Math.min(1, q / .12) * .9 * (1 - .3 * Math.exp(-q * 6) * Math.cos(q * 30)) : 0;
  look(v3(70, 34, 84).add(shake(t, q > 0 ? 1.6 * Math.exp(-q * 3) : 0)), v3(0, 22, 0), 44);
  if (q > 0) A({ type: 'counter', at: { x: WD / 2, y: HT * .2 }, text: '≈ 4,500 T', sub: 'OF CONCRETE OVERHEAD', p: q / .2, color: '#ff5a4a', size: 150, pulse: Math.exp(-q * 5) });
  fx.redFlash = q > 0 ? .25 * Math.exp(-q * 5) : 0;
});

// ================================================================== 11. LIGHTER MATERIALS  (35.5 – 40.6)
const BAND_LEGEND = () => [...W.BANDS].reverse().map(b => ({ color: b.color, name: b.name, sub: { PUMICE: 'VOLCANIC · LIGHTEST', TRAVERTINE: 'LIMESTONE · HEAVIEST' }[b.name] }));
S(L.lighter, C('lighter', 2), (t, u, lt) => {
  stage('dome'); fx.cut = 1; fx.capStyle = 'bands';
  const rev = i => ss(i * .3, i * .3 + .2, lt + .05); W.capReveal = i => rev(i);
  look(V(v3(78, 16, 15), v3(72, 22, 14), u), v3(0, 20, 14), 42);
  A({ type: 'legend', items: BAND_LEGEND(), p: lt / .3, reveal: i => rev(4 - i), x: .5, y: .3, title: 'CONCRETE MIX' });
  A({ type: 'arrow', a: proj(v3(0, 3, 19.6)), b: proj(v3(0, 39, 19.6)), p: (lt - .4) / 1.0, color: '#3df08a', w: 30, label: 'LIGHTER', ly: -50, size: 36 });
});
S(C('lighter', 2), C('lighter', 4), (t, u, lt) => {   // heavy stones swapped out for lighter ones in the dome band
  stage('dome'); fx.cut = 1; fx.capStyle = 'bands';
  look(V(v3(58, 34, 14), v3(52, 36, 12), u), v3(0, 33, 14), 42);
  const swap = ss(.3, .9, u);
  A({ type: 'label', at: proj(v3(0, 24, 24)), text: 'HEAVY STONE', sub: 'BOTTOM', dx: 120, dy: 260, p: lt / .4, color: '#ff6a5a', size: 40 });
  A({ type: 'label', at: proj(v3(0, 40.5, 8)), text: 'LIGHT STONE', sub: 'TOP', dx: 60, dy: -260, p: (lt - .6) / .4, color: '#3df08a', size: 40 });
  A({ type: 'gauge', v: .95 - swap * .25, p: lt / .3, y: .1, text: swap > .5 ? 'LIGHTER' : 'HEAVY' });
});
S(C('lighter', 4), L.pumice, (t, u, lt) => {
  stage('dome'); fx.cut = 1; fx.capStyle = 'bands';
  look(V(v3(78, 18, 15), v3(70, 30, 13), easeInOut(u)), v3(0, 22 + u * 10, 14), 42);
  A({ type: 'legend', items: BAND_LEGEND(), p: 1, x: .5, y: .3, title: 'CONCRETE MIX' });
  A({ type: 'arrow', a: proj(v3(0, 3, 19.6)), b: proj(v3(0, 39, 19.6)), p: 1, color: '#3df08a', w: 30, label: 'LIGHTER', ly: -50, size: 36 });
});

// ================================================================== 12. PUMICE  (40.7 – 43.2)
S(L.pumice, C('pumice', 1), (t, u, lt) => {
  stage('dome'); fx.cut = 1; fx.capStyle = 'bands';
  look(V(v3(34, 44, 6), v3(28, 45, 5), u), v3(0, 42, 4), 40);
  A({ type: 'label', at: proj(v3(0, 42.6, 7)), text: 'PUMICE', sub: 'LIGHTWEIGHT VOLCANIC ROCK', dx: 20, dy: -300, p: lt / .4, color: '#c9c2ff', size: 54 });
});
S(C('pumice', 1), L.whystop, (t, u, lt) => {     // pumice floats, travertine sinks
  stage('dome'); const T = W.props.tub; T.visible = true; W.city.visible = false;
  W.setSun(v3(-.5, 1, .6), '#fff0d8', 3, v3(400, 2, 0), 12);
  const { pum, trav } = T.userData;
  const drop = clamp(lt / .5);
  pum.position.set(-1, lerp(9, 2.75, bounce(drop)) + Math.sin(t * 3) * .06 * (drop >= 1), -.2); pum.rotation.set(t * .2, t * .3, 0);
  const td = clamp((lt - .25) / .5); trav.visible = true; trav.position.set(1.2, td < 1 ? lerp(9, 2.6, easeIn(td)) : Math.max(.8, 2.6 - (lt - .75) * 4), .4);
  look(v3(400 + 3, 8.5, 9.5), v3(400, 2.2, 0), 40);
  A({ type: 'label', at: proj(v3(399, 3.1, -.2)), text: 'FLOATS!', dx: -150, dy: -330, p: (lt - .5) / .4, color: '#3df08a', size: 60 });
  A({ type: 'label', at: proj(v3(401.2, 1.5, .4)), text: 'SINKS', dx: 170, dy: -200, p: (lt - .9) / .4, color: '#ff6a5a', size: 44 });
});

// ================================================================== 13. THINNER  (43.2 – 46.6)
S(L.whystop, L.thinner, (t, u, lt) => {
  stage('dome'); const e = easeIn(u); look(V(v3(110, 60, 120), v3(40, 50, 44), e), v3(0, 34, 0), 44);
  A({ type: 'q', at: { x: WD * .72, y: HT * .24 }, p: lt / .25, size: 260 });
});
S(L.thinner, L.coffers, (t, u, lt) => {
  stage('dome'); fx.cut = 1;
  // measuring bar sliding up the dome: thickness from ~6 m down to ~1.2 m
  const m = easeInOut(ss(.12, .9, u)); const e = lerp(8, 76, m) * Math.PI / 180;
  const ip = P3(0, e, R); const dir = v3(0, Math.sin(e), Math.cos(e));
  // outer surface along the same radial line from the sphere centre
  let s0 = 0; for (let s = 0; s < 12; s += .02) { const q = ip.clone().addScaledVector(dir, s); if (Math.hypot(q.z, q.y - YO) > RDO && q.y > HD + 1 || (q.y <= HD + 1 && q.z > RO)) { s0 = s; break; } }
  const op = ip.clone().addScaledVector(dir, s0);
  const mid = ip.clone().lerp(op, .5); look(v3(26, mid.y + 1.5, mid.z - 1), v3(0, mid.y, mid.z - 1), 42);
  A({ type: 'dim', a: proj(ip), b: proj(op), p: lt / .3, label: `${s0.toFixed(1)} M`, ly: -110, size: 64, color: '#3df08a', ticks: false });
  A({ type: 'counter', at: { x: WD / 2, y: HT * .12 }, text: 'THINNER ↑', p: (lt - .2) / .3, color: '#3df08a', size: 110 });
});

// ================================================================== 14. COFFERS  (46.7 – 51.1)
// each ring (bottom = 0) pops its 28 plugs in a wave; returns removal progress
const cofT0 = () => C('coffers', 1) - .15;
const cofProg = (t) => (k, c) => { const t0 = cofT0() + (4 - k) * .42 + ((c * 7) % NCOF) / NCOF * .35; return clamp((t - t0) / .7); };
function interiorLights(on = 1) { W.hemi.intensity = .55 + .5 * on; W.torch.intensity = 0; }
S(L.coffers, C('coffers', 3), (t, u, lt) => {
  stage('dome'); W.setCoffers(cofProg(t)); interiorLights();
  W.torch.position.set(0, 10, 0); W.torch.intensity = 220; W.torch.distance = 70; W.torch.decay = 1.2; W.torch.color.set('#ffe0b0');
  const a = .2 + u * .25; look(v3(Math.sin(a) * 6, 4, Math.cos(a) * 6), v3(-Math.sin(a) * 8, 38, -Math.cos(a) * 8), 70);
  A({ type: 'label', at: { x: WD * .5, y: HT * .32 }, text: 'COFFERS', sub: '140 RECESSED SQUARES', dx: 0, dy: -150, p: (t - C('coffers', 1)) / .5, color: '#ffd23a', size: 54 });
});
S(C('coffers', 3), L.better, (t, u, lt) => {   // quarter cut: the material flying out
  stage('dome'); W.setCoffers(cofProg(t)); fx.cut = 2;
  look(V(v3(58, 30, 62), v3(52, 34, 56), u), v3(0, 32, 0), 44);
  A({ type: 'gauge', v: .75 - .2 * ss(0, 1, u), p: lt / .3, y: .1, text: '−' });
});

// ================================================================== 15. BETTER & LIGHTER  (51.1 – 54.8)
S(L.better, C('better', 2), (t, u, lt) => {
  stage('coffered'); W.torch.position.set(0, 10, 0); W.torch.intensity = 520; W.torch.distance = 70; W.torch.decay = 1.2; W.torch.color.set('#ffe0b0'); interiorLights();
  const a = 1.2 + u * .5; look(v3(Math.sin(a) * 15, 3, Math.cos(a) * 15), v3(-Math.sin(a) * 2, 32, -Math.cos(a) * 2), 72);
  A({ type: 'check', at: { x: WD * .5, y: HT * .16 }, p: (t - C('better', 1)) / .3, size: 170 });
});
S(C('better', 2), L.problem2, (t, u, lt) => {
  stage('coffered'); fx.cut = 2;
  look(V(v3(60, 26, 64), v3(56, 30, 60), u), v3(0, 28, 0), 44);
  A({ type: 'gauge', v: lerp(.62, .45, ss(.1, .7, u)), p: 1, y: .1, text: 'LESS' });
});

// ================================================================== 16. LIGHT PROBLEM  (54.8 – 58.2)
function darkInterior() { W.hemi.intensity = .28; W.torchStick.visible = true; W.torch.intensity = 260; W.torch.distance = 40; W.torch.decay = 1.6; W.torch.color.set('#ffa040'); renderer.toneMappingExposure = 1.1; }
S(L.problem2, L.light, (t, u, lt) => {
  stage('coffered'); darkInterior();
  const w = W.workers[0]; workers([[0, 4, Math.PI, 'look']], t); w.setExpr('shocked');
  W.torchStick.position.set(.6, 1.5, 3.4); W.torch.position.set(.6, 2.3, 3.0); W.torch.intensity = 5; W.torch.decay = 2; W.flame.scale.set(.9 + Math.sin(t * 20) * .08, 1.3, 1);
  look(v3(.8, 1.55, -.2), v3(.1, 1.35, 4), 44);
  A({ type: 'warn', p: lt / .3, at: { x: WD / 2, y: HT * .2 } });
});
S(L.light, L.oculus, (t, u, lt) => {
  stage('coffered'); darkInterior();
  workers([[0, 4, Math.PI + Math.sin(t * 2) * .6, 'look']], t);
  W.torchStick.position.set(.55, 1.6, 3.6); W.torch.position.set(.55, 2.6, 3.6);
  look(V(v3(10, 2, 16), v3(8, 3, 14), u), v3(0, 30, -6), 66);
  A({ type: 'q', at: { x: WD * .5, y: HT * .22 }, p: (t - C('light', 1)) / .3, size: 260, color: '#ffd23a' });
});

// ================================================================== 17. OCULUS  (58.2 – 63.2)
S(L.oculus, C('oculus', 2), (t, u, lt) => {
  stage('coffered'); look(V(v3(40, 96, 52), v3(34, 90, 46), u), v3(0, 40, 0), 40);
  const cutP = ss(.2, .75, u); const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2 * cutP; pts.push(proj(v3((ROC + .3) * Math.sin(a), TOP + .2, (ROC + .3) * Math.cos(a)))); }
  A({ type: 'path', pts, p: 1, color: '#ffd23a', w: 10, head: false, dash: true });
});
S(C('oculus', 2), C('oculus', 3) + .5, (t, u, lt) => {
  stage('coffered'); const lift = easeIn(clamp(lt / .9)); W.ocCap.position.y = lift * 30; W.ocCap.rotation.set(lift * .4, 0, lift * .3);
  look(v3(22, 76, 30), v3(0, 43, 0), 40);
  A({ type: 'dim', a: proj(v3(-ROC, Y_OC_IN + 1.5, 0)), b: proj(v3(ROC, Y_OC_IN + 1.5, 0)), p: (t - C('oculus', 3) - .1) / .4, label: '≈ 9 M', sub: 'THE OCULUS', ly: -140, size: 70 });
});
S(C('oculus', 3) + .5, L.skylight, (t, u, lt) => {     // sunbeam bursts in
  stage('oculus'); interiorLights(.4); W.hemi.intensity = .45;
  W.setSun(DAY_SUN, '#fff0d8', 3.6 * ss(0, .3, lt) + .1);
  const b = W.props.beam; b.visible = true; b.position.set(0, TOP, 0); b.quaternion.setFromUnitVectors(v3(0, 1, 0), DAY_SUN.clone().normalize()); b.material.opacity = .22 * ss(0, .3, lt);
  look(v3(-12, 2, 14), v3(4, 30, -6), 68); fx.flash = Math.max(0, .5 - lt * 1.5);
});

// ================================================================== 18. SKYLIGHT  (63.2 – 67.0)
S(L.skylight, C('skylight', 2), (t, u, lt) => {
  stage('coffered'); W.ocCap.visible = false; W.ocOpen = true;
  const lift = clamp(.9 + lt * .4); W.ocCap.visible = lt < .8; W.ocCap.position.y = 30 + lt * 30;
  look(V(v3(60, 70, 74), v3(56, 66, 70), u), v3(0, 30, 0), 44);
  A({ type: 'gauge', v: lerp(.45, .32, ss(.1, .6, u)), p: 1, y: .1, text: 'EVEN LESS' });
});
S(C('skylight', 2), L.rain, (t, u, lt) => {      // sun disc sweeps the coffers
  stage('oculus'); interiorLights(.4); W.hemi.intensity = .5;
  const sd = v3(Math.sin(lerp(-1.2, -.5, u)) * .9, 1.0, Math.cos(lerp(-1.2, -.5, u)) * .9);
  W.setSun(sd, '#fff0d8', 3.8);
  const b = W.props.beam; b.visible = true; b.position.set(0, TOP, 0); b.quaternion.setFromUnitVectors(v3(0, 1, 0), sd.clone().normalize()); b.material.opacity = .2;
  const a = 3.6 + u * .3; look(v3(Math.sin(a) * 14, 2.5, Math.cos(a) * 14), v3(0, 26, 0), 72);
  A({ type: 'label', at: proj(v3(0, TOP - 1, 0)), text: 'NATURAL SKYLIGHT', dx: 0, dy: -110, p: (t - C('skylight', 3)) / .4, color: '#ffd23a', size: 44 });
});

// ================================================================== 19. RAIN  (67.0 – 71.6)
function storm() { W.sky.material.map = W.skyTexStorm; W.scene.fog.color.set('#7b8088'); W.setSun(DAY_SUN, '#c8d2e0', 1.2); W.hemi.intensity = .9; W.hemi.color.set('#b8c4d4'); W.props.clouds.visible = true; }
S(L.rain, C('rain', 2), (t, u, lt) => {
  stage('oculus'); storm(); const rn = W.props.rain; rn.visible = true; rn.userData.update(t, 0, 0, 70, 75, 0, 2.2);
  W.props.clouds.position.x = -20 + u * 20;
  look(V(v3(66, 56, 80), v3(60, 52, 74), u), v3(0, 32, 0), 44);
  A({ type: 'label', at: proj(v3(0, TOP, 0)), text: 'OPEN TO THE SKY', dx: 0, dy: -190, p: (t - C('rain', 1)) / .4, color: '#6fd0ff', size: 40 });
});
S(C('rain', 2), L.drain, (t, u, lt) => {
  stage('oculus'); storm(); W.hemi.intensity = .55; const rn = W.props.rain; rn.visible = true; rn.userData.update(t, 0, 0, ROC - .3, TOP, 0, 1.4);
  const pd = W.props.puddle; pd.visible = true; pd.scale.setScalar(.5 + 4.5 * ss(0, 1, u));
  look(v3(10, 4.5, 14), v3(0, 5, -2), 60); W.hemi.intensity = 1.1;
});
S(L.drain, L.finish, (t, u, lt) => {          // section through the floor: drain holes and channel
  stage('oculus'); fx.cut = 1; W.drains = true; W.props.puddle.visible = false;
  { const e = easeInOut(ss(.1, .85, u)); const tg = V(v3(0, -.8, 4.5), v3(0, -2.8, 11), e); look(tg.clone().add(v3(lerp(16, 34, e), .6, 0)), tg, 42); } W.city.visible = false;
  const rn = W.props.rain; rn.visible = true; rn.userData.update(t, -2, 0, 2.5, 30, 0, 1.4);
  const path = [[8, .1], [3, .1], [3, -1.45], [17.6, -1.45], [17.6, -6.2], [40, -6.2]].map(([z, y]) => proj(v3(.2, y, z)));
  A({ type: 'path', pts: path, p: (lt - .25) / 1.3, color: '#6fd0ff', w: 14, dash: true });
  A({ type: 'label', at: proj(v3(.2, -.4, 3)), text: 'DRAIN HOLES', dx: -260, dy: -330, p: (t - C('drain', 1)) / .4, color: '#6fd0ff', size: 44 });
});

// ================================================================== 20. FINISH: columns, entrance, marble  (71.6 – 77.3)
const colT0 = () => C('finish', 1) - .1, colDur = () => C('finish', 3) - colT0();
S(L.finish, C('finish', 3), (t, u, lt) => {
  stage('final'); W.portico.ent.visible = false; W.portico.doors.visible = false; W.paving.visible = true;
  let landed = 0;
  W.portico.columns.forEach((c, i) => { const t0 = colT0() + i / 16 * colDur() * .82; const q = clamp((t - t0) / .32); c.position.y = 1.3 + (1 - bounce(q)) * 45; c.visible = t > t0 - .05; if (q >= .7) landed++; });
  look(V(v3(-46, 24, 128), v3(-40, 21, 118), u), v3(0, 11, 42), 42);
  if (t > colT0()) A({ type: 'counter', at: { x: WD / 2, y: HT * .14 }, text: `${landed} / 16`, sub: 'GRANITE COLUMNS', p: 1, size: 160, color: '#ffd23a', pulse: 0 });
});
S(C('finish', 3), C('finish', 4), (t, u, lt) => {
  stage('final'); W.paving.visible = true;
  const k = bounce(clamp(lt / .55)); W.portico.ent.position.y = (1 - k) * 40;
  const d = easeInOut(ss(.4, 1, u)); W.portico.leaves.forEach((l, i) => l.rotation.y = (i ? -1 : 1) * d * 1.3);
  look(V(v3(18, 8, 96), v3(12, 10, 90), u), v3(0, 14, 40), 46);
  A({ type: 'label', at: proj(v3(0, 21, 49)), text: 'MONUMENTAL ENTRANCE', dx: 0, dy: -330, p: (lt - .3) / .4, color: '#ffd23a', size: 40 });
});
S(C('finish', 4), L.congrats2, (t, u, lt) => {     // marble interior sweeps in
  stage('final'); W.ocOpen = true;
  const k = easeInOut(clamp(lt / 1.2));
  W.floorDeco.scale.setScalar(Math.max(.01, k)); W.skin.material.transparent = true; W.skin.material.opacity = k; W.niCols.position.y = (1 - k) * -11;
  W.setSun(DAY_SUN, '#fff0d8', 3.6); const b = W.props.beam; b.visible = true; b.position.set(0, TOP, 0); b.quaternion.setFromUnitVectors(v3(0, 1, 0), DAY_SUN.clone().normalize()); b.material.opacity = .18;
  W.hemi.intensity = .9;
  const a = Math.PI + .3 - u * .5; look(v3(Math.sin(a) * 15, 4, Math.cos(a) * 15), v3(-Math.sin(a) * 10, 11, -Math.cos(a) * 10), 62);
  A({ type: 'label', at: proj(v3(0, .1, -9)), text: 'MARBLE', sub: 'PORPHYRY · GRANITE · GIALLO ANTICO', dx: 0, dy: -420, p: (lt - .35) / .4, color: '#ffd23a', size: 48 });
});

// ================================================================== 21. REVEAL  (77.3 – 89.8)
function golden() { W.setSun(GOLD_SUN, '#ffbf78', 3.4); W.sky.material.map = W.skyTexGold; W.hemi.color.set('#ffdcb8'); W.hemi.intensity = 1.0; W.scene.fog.color.set('#e8c9a0'); bloom.strength = .38; }
S(L.congrats2, L.reveal, (t, u, lt) => {
  stage('final'); golden(); const e = easeInOut(u);
  look(V(v3(-110, 60, 150), v3(-70, 34, 132), e), v3(0, 18, 20), 44);
  fx.confetti = { age: lt - .1 };
});
S(L.reveal, L.legacy, (t, u, lt) => {
  stage('final'); golden(); const e = easeOut(u);
  look(V(v3(-52, 5, 158), v3(-40, 7, 134), e), v3(0, 25, 18), 40);
  A({ type: 'big', text: 'THE PANTHEON', sub: 'ROME · c. 125 AD', p: (t - C('reveal', 1) + .05) / .4, y: .15, size: 170 });
  fx.flash = Math.max(0, .35 - lt * 1.2);
});
S(L.legacy, C('legacy', 2), (t, u, lt) => {     // orbit + years ticker
  stage('final'); golden();
  const a = -.55 + u * .75; look(orbitPos(v3(0, 0, 12), 140, 46, a), v3(0, 18, 12), 44);
  const yrs = Math.round(lerp(0, 1900, easeOut(ss(.1, .9, u))));
  A({ type: 'counter', at: { x: WD / 2, y: HT * .13 }, text: `${yrs.toLocaleString('en-US')} YEARS`, sub: 'AND STILL STANDING', p: lt / .25, size: 150, color: '#ffd23a' });
});
S(C('legacy', 2), C('legacy', 4), (t, u, lt) => {   // looking up at the dome & oculus
  stage('final'); W.setSun(v3(-.4, 1, .5), '#ffe0b0', 3.4); W.hemi.intensity = .95; W.sky.material.map = W.skyTexGold;
  const b = W.props.beam; b.visible = true; b.position.set(0, TOP, 0); b.quaternion.setFromUnitVectors(v3(0, 1, 0), v3(-.4, 1, .5).normalize()); b.material.opacity = .2;
  const a = u * .5; look(v3(Math.sin(a) * 3, 1.8, Math.cos(a) * 3), v3(Math.sin(a + 2) * 4, 40, Math.cos(a + 2) * 4), 78);
  A({ type: 'big', text: '#1', sub: 'LARGEST UNREINFORCED CONCRETE DOME', p: (t - C('legacy', 2)) / .3, y: .2, size: 230, subSize: 36 });
});
S(C('legacy', 4), L.outro, (t, u, lt) => {     // top-down aerial on the dome
  stage('final'); golden();
  look(orbitPos(v3(0, 0, 10), 120, 120 - u * 10, .9 + u * .35), v3(0, 22, 6), 42);
  A({ type: 'dim', a: proj(v3(-R, TOP + 1, 0)), b: proj(v3(R, TOP + 1, 0)), p: lt / .4, label: '43.3 M', sub: 'NO STEEL. NO REBAR.', ly: -170, size: 70 });
});
S(L.outro, END + .01, (t, u, lt) => {          // the foreman approves
  stage('final'); golden();
  const f = W.foreman; f.root.visible = true; f.root.position.set(-3, 0, 72); f.root.rotation.y = -.25;
  const nod = t > C('outro', 2) ? Math.sin((t - C('outro', 2)) * 8) * .12 : 0;
  f.pose({ armR: -2.9 * ss(C('outro', 1), C('outro', 1) + .3, t), armRz: .2, armL: -.3, pitch: nod, y: 0 }); f.setExpr(t > C('outro', 1) ? 'smug' : 'happy');
  const e = easeInOut(ss(L.outro, END - .2, t));
  const p0 = v3(-1.8, 2.0, 76.5), p1 = v3(-44, 52, 178);
  look(V(p0, p1, e), V(v3(-2.6, 1.6, 71.8), v3(0, 20, 16), easeInOut(ss(L.outro + .4, END - .2, t))), lerp(44, 42, e));
  fx.black = ss(END - .35, END, t);
});

// ------------------------------------------------------------------ frame
window.renderFrame = (t, type = 'image/jpeg') => {
  resetAll(t);
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)), t - s.t0);
  finishBuild();
  if (fx.cut === 1) { W.city.visible = false; if (!fx.keepSun) W.setSun(v3(.75, 1, .3), '#fff0d8', 3.2); }
  W.setCut(fx.cut, fx.capStyle);
  if (Q.get('nobeam')) W.props.beam.visible = false;
  if (Q.get('dbg')) { const d = Q.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 45); }
  composer.render();
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .92).split(',')[1];
};
window.shotList = () => shots.map(s => [s.t0.toFixed(2), s.t1.toFixed(2)]);
window.shotMids = () => shots.map(s => ((s.t0 + s.t1) / 2).toFixed(2)).join(',');
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0, .01); finishBuild(); W.setCut(fx.cut, fx.capStyle); composer.render(); }
window.W = W; window.cam = cam; window.THREE = THREE; window.ready = true;

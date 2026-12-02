import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, noise1 } from './lib.js';
import { buildWorld, R, HD, TH, BH, PHI_TOP, TUN } from './igloo.js';
import { drawOverlay, initOverlay } from './overlay.js';

const Q = new URLSearchParams(location.search);
const WD = +Q.get('w') || 1080, HT = +Q.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(WD, HT); renderer.localClippingEnabled = true;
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

function look(pos, target, fov = 45) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
const V = (a, b, u) => a.clone().lerp(b, u);
const orbit = (c, r, y, a) => v3(c.x + r * Math.sin(a), y, c.z + r * Math.cos(a));
const shake = (t, amt) => v3(noise1(t * 11, 1) * amt, noise1(t * 11, 4) * amt, noise1(t * 11, 7) * amt);
function proj(p) { const v = p.clone().project(cam); return { x: (v.x * .5 + .5) * WD, y: (-v.y * .5 + .5) * HT }; }
const bounce = (u) => { u = clamp(u); return u < .7 ? easeIn(u / .7) : 1 - Math.sin((u - .7) / .3 * Math.PI) * .1 * (1 - (u - .7) / .3); };
const popS = (u) => { u = clamp(u); return u < .6 ? easeOut(u / .6) * 1.15 : 1.15 - .15 * easeInOut((u - .6) / .4); };
const fx = {}; const A_ = (o) => fx.anns.push(o);
const DAY = v3(-.7, .8, .9), LOW = v3(-1, .35, .4);
const NB = W.blocks.length;
const nAtPhi = (p) => W.blocks.filter(b => b.userData.phi < p).length;
const N_BOWL = nAtPhi(.62);
const isDoor = (b) => { const th = ((b.userData.th + Math.PI) % (Math.PI * 2)) - Math.PI; return Math.abs(th) < .36 && b.userData.phi < .32; };

// ------------------------------------------------------------------ state
function blocks(n, { dropLast = 0, u = 1, door = false } = {}) {
  W.blocks.forEach((b, i) => {
    b.visible = i < n && !(door && isDoor(b));
    b.position.copy(b.userData.home); b.quaternion.copy(b.userData.q); b.material = W.iceOn ? W.iceMat : W.blockMat;
    if (dropLast && i >= n - dropLast && i < n) { const q = clamp(u * dropLast - (i - (n - dropLast))); b.position.y += (1 - bounce(q)) * 1.2; b.visible = b.visible && q > 0; }
  });
}
const STAGES = ['field', 'circle', 'bowl', 'dome', 'key', 'chink', 'door', 'bench', 'lamp', 'vent'];
function stage(name, o = {}) {
  const k = STAGES.indexOf(name); W.iceOn = k >= 8;
  blocks(k >= 3 ? NB : k >= 2 ? N_BOWL : 0, { door: k >= 6 });
  W.key.visible = k >= 4; W.key.position.copy(W.keyHome); W.key.material = W.iceOn ? W.iceMat : W.blockMat;
  W.shell.visible = W.inner.visible = k >= 5; W.setShellMat(W.iceOn ? W.iceMat : W.blockMat); W.shell.scale.setScalar(1);
  W.tunnel.visible = W.entrance.visible = k >= 6; W.tunnel.scale.set(1, 1, 1);
  W.bench.visible = W.fur.visible = k >= 7; W.bench.scale.set(1, 1, 1);
  W.lamp.visible = k >= 8; W.lampLight.intensity = k >= 8 ? 1.6 : 0; W.lampLight.position.set(.85, .9, -.15);
  W.vent.visible = k >= 9;
  W.setCut(!!o.cut);
}
function resetAll(t) {
  Object.assign(fx, { anns: [], flash: 0, redFlash: 0, black: 0, vignette: .3, confetti: null, tint: null });
  W.sky.material.map = W.skyDay; W.scene.fog.color.set('#dfe8f2'); W.setSun(DAY, '#fff4e6', 2.1); W.hemi.intensity = .75; W.hemi.color.set('#cfe2ff');
  renderer.toneMappingExposure = .82; bloom.strength = .12; W.sled.visible = true; W.aurora.visible = false; W.aurora.children.forEach(m => m.material.uniforms.t.value = t);
  W.guy.root.visible = false; W.saw.visible = false; W.carry.visible = false; W.cutLines.visible = false; W.fluff.visible = false;
  W.sparkles.forEach(s => s.visible = false); W.iceMat.emissive.set('#000000');
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const sitBench = (t, expr, arms = false) => { const g = place(-.35, -.42, 0, .55 + .06 - .56); g.pose({ legL: -1.45, legR: -1.45, armL: arms ? -2.9 : -.3, armR: arms ? -2.9 : -.3, armLz: arms ? -.5 : 0, armRz: arms ? .5 : 0 }); g.setExpr(expr); return g; };
const place = (x, z, ry, y = 0) => { const g = W.guy; g.root.visible = true; g.root.position.set(x, y, z); g.root.rotation.set(0, ry, 0); return g; };

// ================================================================== 1. HARD SNOW (0.2 – 4.8)
S(0, C('snow', 2), (t, u, lt) => {               // fluffy snow: he sinks
  stage('field'); W.fluff.visible = true;
  const g = place(-3, 2.5, .4, -.55 * easeOut(clamp((lt - .6) / .6))); g.pose({ armL: -2.4, armR: -2.4, armLz: -.5, armRz: .5 }); g.setExpr(lt > 1 ? 'shocked' : 'happy');
  look(V(v3(-.6, 1.9, 8.4), v3(-.9, 1.7, 7.6), u), v3(-3, .6, 2.5), 42);
  A_({ type: 'comic', text: 'NOPE', at: { x: WD * .5, y: HT * .2 }, rot: -.1, p: (lt - 1.2) / .2, color: '#ff5a3a', size: 160, wobble: true });
});
S(C('snow', 2), L.blocks, (t, u, lt) => {        // hard snow: he stands on it
  stage('field');
  const g = place(-1, 2.2, .3, .02 + Math.abs(Math.sin(lt * 7)) * .12 * (lt < 1 ? 1 : 0)); g.pose({ armL: -2.7, armR: -2.7, armLz: -.3, armRz: .3 }); g.setExpr('laugh');
  look(V(v3(1.4, 1.5, 8.0), v3(1.2, 1.4, 7.4), u), v3(-1, .7, 2.2), 42);
  A_({ type: 'check', at: { x: WD * .5, y: HT * .17 }, p: (t - C('snow', 4)) / .25, size: 170 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .27 }, text: 'PACKED HARD', color: '#3df08a', p: (t - C('snow', 4) - .1) / .25, size: 48 });
});

// ================================================================== 2. BLOCKS (4.9 – 9.2)
S(L.blocks, C('blocks', 2), (t, u, lt) => {      // saw + block lifts out
  stage('field'); W.cutLines.visible = true; W.saw.visible = true;
  const g = place(-2.0, 1.6, .15); g.pose({ armR: -1.2 + Math.sin(t * 16) * .35, armL: -.6, pitch: .4, lean: .2 }); g.setExpr('determined');
  W.carry.visible = true; const q = ss(.4, 1, u); W.carry.position.set(-2.0, BH / 2 - .02 + q * .5, 2.36); W.carry.rotation.set(0, 0, 0);
  look(V(v3(.8, 2.0, 5.6), v3(.6, 1.9, 5.2), u), v3(-2, .4, 2.5), 44);
});
S(C('blocks', 2), L.circle, (t, u, lt) => {      // lighter than you think: mostly air
  stage('field'); W.cutLines.visible = true;
  const g = place(-1.2, 2.6, .3); const lift = easeOut(clamp(lt / .5));
  g.pose({ armL: -3.0 * lift, armR: -3.0 * lift, armLz: -.1, armRz: .1 }); g.setExpr(lt > .4 ? 'laugh' : 'determined');
  W.carry.visible = true; W.carry.position.set(-1.2 + .02, .9 + 1.0 * lift, 2.6 + .05); W.carry.rotation.set(0, .3, 0);
  look(V(v3(.8, 1.6, 7.4), v3(.6, 1.55, 7.0), u), v3(-1.2, 1.2, 2.5), 44);
  A_({ type: 'pill', at: proj(v3(-1.2, 2.25, 2.6)), text: 'MOSTLY AIR', color: '#6fd0ff', p: (t - C('blocks', 5)) / .3, size: 54 });
  A_({ type: 'comic', text: 'LIGHT!', at: { x: WD * .3, y: HT * .2 }, rot: -.12, p: (t - C('blocks', 3)) / .2, color: '#ffd23a', size: 130 });
});

// ================================================================== 3. CIRCLE (9.2 – 12.0)
S(L.circle, L.spiral, (t, u, lt) => {
  stage('field');
  look(V(v3(0, 6.6, 5.2), v3(0, 6.0, 4.6), u), v3(0, 0, 0), 44);
  const ang = easeInOut(clamp(lt / 1.4)) * Math.PI * 2, rr = R + TH / 2;
  const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * ang; pts.push(proj(v3(rr * Math.sin(a), .02, rr * Math.cos(a)))); }
  A_({ type: 'path', pts, p: 1, color: '#2f6fd1', w: 10, head: false });
  const g = place(rr * Math.sin(ang), rr * Math.cos(ang), ang + Math.PI / 2); g.pose({ walk: t * 9 }); g.setExpr('happy');
  A_({ type: 'dim', a: proj(v3(-R, .05, 0)), b: proj(v3(R, .05, 0)), p: (t - C('circle', 2)) / .4, label: '3 M', color: '#ffd23a', ly: -90, size: 60 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .15 }, text: 'YOUR FLOOR', color: '#3df08a', p: (t - C('circle', 3)) / .3, size: 54 });
});

// ================================================================== 4. SPIRAL (12.0 – 15.8)
S(L.spiral, C('spiral', 2), (t, u, lt) => {      // first spiral row with the path
  stage('field'); const n = Math.floor(lerp(0, nAtPhi(.25), easeOut(u))); blocks(n + 1, { dropLast: 3, u: (u * 40) % 1 });
  look(orbit(v3(0, 0, 0), 5.4, 3.6, .3 + u * .6), v3(0, .2, 0), 44);
  const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2.4; const rr = R + TH / 2; const y = .1 + a / (Math.PI * 2) * .3; pts.push(proj(v3(rr * Math.sin(a), y + .2, rr * Math.cos(a)))); }
  A_({ type: 'path', pts, p: (t - C('spiral', 1)) / .7, color: '#ffd23a', w: 10, dash: true });
});
S(C('spiral', 2), L.congrats1, (t, u, lt) => {   // rows lean inwards
  stage('field'); const n = Math.floor(lerp(nAtPhi(.25), N_BOWL, easeOut(u))); blocks(n, { dropLast: 3, u: (u * 30) % 1 });
  look(V(v3(4.6, .9, 1.4), v3(4.2, .9, 1.3), u), v3(0, .6, 0), 40);
  for (const [p, i] of [[.15, 0], [.35, 1], [.55, 2]]) {
    const r0 = (R + TH / 2) * Math.cos(p), y0 = (HD + TH / 2) * Math.sin(p);
    A_({ type: 'arrow', a: proj(v3(r0 + .5, y0 + .05, 0)), b: proj(v3(r0 + .05, y0 + .15, 0)), p: (lt - .2 - i * .25) / .35, color: '#ffd23a', w: 22 });
  }
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .15 }, text: 'LEAN INWARDS', color: '#ffd23a', p: (t - C('spiral', 3)) / .3, size: 54 });
});

// ================================================================== 5. COLD BOWL (15.8 – 18.7)
S(L.congrats1, L.problem, (t, u, lt) => {
  stage('bowl');
  look(V(v3(2.8, 4.6, 3.8), v3(2.5, 4.2, 3.4), u), v3(0, .3, 0), 44);
  const g = place(0, 0, .5); const cold = t > C('bowl', 1);
  g.pose(cold ? { armL: -1.2, armR: -1.2, armLz: .9, armRz: -.9, y: Math.sin(t * 60) * .008 } : { armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9)) * .1 });
  g.setExpr(cold ? 'shocked' : 'laugh');
  if (!cold) fx.confetti = { age: lt - .05 };
  if (cold) { A_({ type: 'frost', p: (t - C('bowl', 1)) / .3 }); A_({ type: 'comic', text: 'BRRR', at: { x: WD * .5, y: HT * .18 }, rot: -.1, p: (t - C('bowl', 1) - .1) / .2, color: '#9fe0ff', size: 150, wobble: true }); }
});

// ================================================================== 6. PROBLEM: ROOF? (18.7 – 21.0)
S(L.problem, L.close, (t, u, lt) => {
  stage('bowl');
  look(V(v3(.4, 6.2, 2.6), v3(.3, 5.8, 2.3), u).add(shake(t, lt < .3 ? .04 : 0)), v3(0, .4, 0), 44);
  A_({ type: 'warn', p: lt / .25, at: { x: WD / 2, y: HT * .17 } }); fx.redFlash = Math.max(0, .22 - lt);
  const top = (HD + TH / 2) * Math.sin(.62), rr = (R + TH / 2) * Math.cos(.62);
  const pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; pts.push(proj(v3(rr * Math.sin(a), top, rr * Math.cos(a)))); }
  A_({ type: 'path', pts, p: (t - C('problem', 1)) / .5, color: '#ff4f4f', w: 9, head: false, dash: true });
  A_({ type: 'q', at: proj(v3(0, top + .3, 0)), p: (t - C('problem', 2)) / .3, size: 240 });
});

// ================================================================== 7. KEEP SPIRALING (21.0 – 26.0)
S(L.close, C('close', 2), (t, u, lt) => {        // "You don't." quick no
  stage('bowl');
  look(v3(3.4, 2.2, 4.2), v3(0, .7, 0), 44);
  A_({ type: 'x', at: { x: WD * .5, y: HT * .24 }, p: (lt - .15) / .25, size: 220 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .36 }, text: 'NO ROOF NEEDED', color: '#ffffff', p: (lt - .4) / .3, size: 48 });
});
S(C('close', 2), L.key, (t, u, lt) => {          // time-lapse: the spiral closes itself
  stage('field'); const n = Math.floor(lerp(N_BOWL, NB, easeInOut(u))); blocks(n, { dropLast: 4, u: (u * 60) % 1 });
  look(orbit(v3(0, 0, 0), 5.6, 2.8 + u * 1.6, .8 + u * 1.3), v3(0, .8, 0), 44);
  A_({ type: 'counter', at: { x: WD / 2, y: HT * .14 }, text: `BLOCK ${n}`, p: 1, size: 110, color: '#ffd23a' });
});

// ================================================================== 8. KEY BLOCK (26.0 – 28.9)
S(L.key, L.strong, (t, u, lt) => {
  stage('dome'); W.key.visible = true; const q = clamp((t - C('key', 1)) / .5); W.key.position.copy(W.keyHome); W.key.position.y += (1 - bounce(q)) * 2.2; W.key.visible = q > 0;
  look(V(v3(2.4, 3.6, 3.4), v3(2.2, 3.4, 3.1), u).add(shake(t, q >= .7 && q < 1 ? .03 : 0)), v3(0, 1.6, 0), 44);
  A_({ type: 'comic', text: 'CLICK!', at: { x: WD * .3, y: HT * .2 }, rot: -.1, p: (t - C('key', 2)) / .2, color: '#3df08a', size: 140 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .3 }, text: 'KEY BLOCK', sub: 'LOCKS THE DOME', color: '#3df08a', p: (t - C('key', 2) - .2) / .3, size: 50 });
});

// ================================================================== 9. STRONG ENOUGH TO STAND ON (28.9 – 31.7)
S(L.strong, L.gaps, (t, u, lt) => {
  stage('key');
  const g = place(-.1, 0, .4, HD + TH * 1.1 + .02); const jump = t > C('strong', 2) ? Math.abs(Math.sin((t - C('strong', 2)) * 7)) * .25 : 0;
  g.root.position.y += jump; g.pose({ armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3 }); g.setExpr(t > C('strong', 1) ? 'laugh' : 'smug');
  look(V(v3(3.6, 1.4, 5.4), v3(3.3, 1.5, 5.0), u), v3(0, 1.6, 0), 44);
  A_({ type: 'check', at: { x: WD * .5, y: HT * .15 }, p: (t - C('strong', 2)) / .25, size: 150 });
  A_({ type: 'comic', text: 'SOLID!', at: { x: WD * .5, y: HT * .25 }, rot: -.06, p: (t - C('strong', 3)) / .2, color: '#ffd23a', size: 120 });
});

// ================================================================== 10. FILL THE GAPS (31.7 – 34.8)
S(L.gaps, L.door, (t, u, lt) => {
  const fillT = C('gaps', 1) + .2;
  stage(t < fillT ? 'key' : 'chink'); const k = ss(fillT, fillT + .6, t);
  W.shell.visible = k > 0; W.shell.scale.setScalar(.97 + .03 * k);
  look(V(v3(-1.2, 1.0, 3.6), v3(-1.1, 1.0, 3.3), u), v3(-.6, .7, 1.2), 44);
  for (let i = 0; i < 4; i++) {
    const y = .35 + i * .3, p0 = v3(-2.6 + i * .1, y + .1, 3.0), p1 = v3(-.9, y, 1.45);
    const blocked = t > C('gaps', 2) + .1;
    A_({ type: 'path', pts: blocked ? [proj(p0), proj(p0.clone().lerp(p1, .7))] : [proj(p0), proj(p1)], p: (lt - i * .12) / .5, color: '#6fd0ff', w: 9, dash: true });
  }
  if (t > C('gaps', 2) + .1) A_({ type: 'x', at: proj(v3(-1.2, .8, 1.9)), p: (t - C('gaps', 2) - .1) / .25, size: 200 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .14 }, text: 'FILL THE GAPS', color: '#ffffff', p: (t - C('gaps', 1)) / .3, size: 52 });
});

// ================================================================== 11. DOOR: TUNNEL BELOW THE FLOOR (34.8 – 40.8)
S(L.door, C('door', 3), (t, u, lt) => {         // tunnel grows out of the dome
  stage('door'); W.tunnel.scale.set(1, 1, Math.max(.02, easeOut(clamp(lt / 1.0)))); W.tunnel.position.z = 0;
  look(V(v3(3.4, 1.6, 6.4), v3(3.1, 1.5, 6.0), u), v3(0, .4, 2.0), 44);
});
S(C('door', 3), L.trap, (t, u, lt) => {         // section: it starts below the floor
  stage('door', { cut: true }); W.sled.visible = false;
  look(V(v3(9.6, .9, 1.6), v3(9.0, .85, 1.6), u), v3(0, .2, 1.6), 42);
  A_({ type: 'dim', a: proj(v3(.05, 0, TUN.z1 - .3)), b: proj(v3(.05, TUN.floor, TUN.z1 - .3)), p: lt / .4, label: 'BELOW', color: '#ffd23a', lx: 150, size: 44 });
});
S(L.trap, L.bench, (t, u, lt) => {              // cold air sinks into the tunnel
  stage('door', { cut: true }); W.sled.visible = false; W.setSun(LOW, '#fff4e6', 2.0);
  look(V(v3(9.0, .9, 1.6), v3(8.6, .85, 1.6), u), v3(0, .1, 1.6), 42);
  for (let i = 0; i < 3; i++) { const z = TUN.z1 + .4 - i * .45; A_({ type: 'arrow', a: proj(v3(.05, .5 + i * .1, z)), b: proj(v3(.05, TUN.floor + .15, z - .2)), p: (lt - i * .15) / .5, color: '#6fd0ff', w: 26 }); }
  A_({ type: 'pill', at: proj(v3(.05, 1.0, TUN.z1 - .2)), text: 'COLD AIR TRAP', color: '#6fd0ff', p: (t - C('trap', 1)) / .3, size: 48 });
  A_({ type: 'thermo', v: lerp(-30, -5, ss(C('trap', 3), C('trap', 3) + .8, t)), p: (t - C('trap', 3)) / .3, at: { x: WD * .5, y: HT * .2 } });
});

// ================================================================== 12. BENCH (40.8 – 44.7)
S(L.bench, C('bench', 2), (t, u, lt) => {
  stage('bench', { cut: true }); const q = easeOut(clamp(lt / .6)); W.bench.scale.set(1, Math.max(.01, q), 1); W.bench.position.y = .275 * q; W.fur.visible = q >= 1;
  look(V(v3(7.4, 1.3, .3), v3(7.0, 1.25, .3), u), v3(0, .8, .1), 42); W.sled.visible = false;
  A_({ type: 'pill', at: proj(v3(0, .8, -.6)), text: 'SNOW BENCH', color: '#ffd23a', p: (lt - .5) / .3, size: 48 });
});
S(C('bench', 2), L.lamp, (t, u, lt) => {         // warm air collects up high
  stage('bench', { cut: true });
  sitBench(t, 'happy');
  look(V(v3(7.4, 1.3, .3), v3(7.0, 1.25, .3), u), v3(0, .8, .1), 42); W.sled.visible = false;
  for (let i = 0; i < 3; i++) A_({ type: 'arrow', a: proj(v3(.05, .1, -1 + i * .8)), b: proj(v3(.05, 1.6, -.8 + i * .7)), p: (lt - i * .12) / .5, color: '#ff6a3a', w: 26 });
  A_({ type: 'pill', at: proj(v3(.05, 1.85, 0)), text: 'WARM AIR UP HERE', color: '#ff6a3a', p: (t - C('bench', 3)) / .3, size: 44 });
  A_({ type: 'pill', at: proj(v3(.05, -1.25, TUN.z0 + .9)), text: 'COLD AIR DOWN HERE', color: '#6fd0ff', p: (t - C('bench', 3) - .3) / .3, size: 40 });
});

// ================================================================== 13. LAMP + ICE SHELL (44.7 – 49.5)
S(L.lamp, C('lamp', 2), (t, u, lt) => {
  stage('bench', { cut: true }); W.lamp.visible = true; const on = ss(.2, .5, lt); W.lampLight.intensity = 1.8 * on; W.flame.scale.set(.18 * on + .001, .28 * on + .001, 1);
  W.hemi.intensity = .7;
  look(V(v3(4.6, 1.2, .5), v3(4.2, 1.15, .4), u), v3(.3, .8, -.2), 44); W.sled.visible = false;
  sitBench(t, 'kind');
});
S(C('lamp', 2), L.vent, (t, u, lt) => {          // walls melt a tiny bit, then freeze: ice shell
  const iceT = C('lamp', 3);
  stage(t > iceT ? 'lamp' : 'bench', { cut: true }); W.lamp.visible = true; W.lampLight.intensity = 1.8; W.hemi.intensity = .7;
  const melt = ss(0, .6, lt) * (1 - ss(iceT - L.lamp, iceT - L.lamp + .3, t - L.lamp)); fx.tint = melt > 0 ? `rgba(255,170,90,${.12 * melt})` : null;
  if (t > iceT) { const k = ss(iceT, iceT + .6, t); W.iceMat.emissive.set('#0b1c33').multiplyScalar(k); W.sparkles.forEach((s, i) => { s.visible = true; const f = Math.max(0, Math.sin(t * 6 + s.userData.ph)); s.scale.setScalar(.12 * f * k + .001); }); }
  look(V(v3(6.2, 1.4, .6), v3(5.8, 1.35, .5), u), v3(0, 1.0, 0), 44); W.sled.visible = false;
  if (t < iceT) A_({ type: 'comic', text: 'DRIP...', at: { x: WD * .5, y: HT * .2 }, rot: -.06, p: (lt - .2) / .2, color: '#ffb35a', size: 120 });
  A_({ type: 'pill', at: { x: WD * .5, y: HT * .16 }, text: 'ICE SHELL', sub: 'STRONGER + WINDPROOF', color: '#6fd0ff', p: (t - iceT - .2) / .3, size: 54 });
});

// ================================================================== 14. VENT (49.5 – 53.0)
S(L.vent, L.congrats2, (t, u, lt) => {
  stage('vent'); W.vent.visible = t > C('vent', 1) + .1;
  look(V(v3(2.4, 4.4, 3.6), v3(2.2, 4.2, 3.3), u), v3(0, 1.8, 0), 44);
  const v0 = W.vent.position;
  for (let i = 0; i < 3; i++) A_({ type: 'arrow', a: proj(v3(v0.x, v0.y + .1, v0.z)), b: proj(v3(v0.x + (i - 1) * .3, v0.y + 1.1, v0.z + .1)), p: (t - C('vent', 3) - i * .1) / .4, color: '#6fd0ff', w: 22 });
  A_({ type: 'label', at: proj(v3(v0.x, v0.y + .1, v0.z)), text: 'AIR HOLE', dx: -200, dy: -260, p: (t - C('vent', 1) - .2) / .3, color: '#ffd23a', size: 46 });
});

// ================================================================== 15. REVEAL (53.0 – END)
function night(t, k = 1) { renderer.toneMappingExposure = 1.0;  W.sky.material.map = W.skyNight; W.scene.fog.color.set('#16223f'); W.setSun(LOW, '#8fb0ff', .5); W.hemi.color.set('#7f9be0'); W.hemi.intensity = .45; W.aurora.visible = true; W.aurora.children.forEach(m => m.material.uniforms.op.value = k); bloom.strength = .5; }
function glow() { W.lampLight.intensity = 2.5; W.iceMat.emissive.set('#ff9a40').multiplyScalar(.16); }
S(L.congrats2, L.reveal, (t, u, lt) => {
  stage('vent'); W.sky.material.map = W.skyDusk; W.setSun(LOW, '#ffb080', 2.2); W.hemi.color.set('#ffd0c0');
  look(V(v3(4.6, 3.2, 6.8), v3(3.8, 2.2, 5.8), easeInOut(u)), v3(0, .9, .6), 44);
  fx.confetti = { age: lt - .05 };
});
S(L.reveal, L.outro, (t, u, lt) => {
  stage('vent'); night(t); glow();
  look(V(v3(3.2, .5, 7.4), v3(2.8, .6, 6.6), easeOut(u)), v3(0, 1.8, -2), 46);
  A_({ type: 'big', text: 'IGLOO', sub: 'YOU BUILT IT', p: (t - C('reveal', 1) + .05) / .35, y: .14, size: 250 });
  fx.flash = Math.max(0, .3 - lt);
});
S(L.outro, C('outro', 2), (t, u, lt) => {        // outside: minus 30
  stage('vent'); night(t); glow();
  const g = place(1.6, 3.2, -.4); g.pose({ armL: -1.2, armR: -1.2, armLz: .9, armRz: -.9, y: Math.sin(t * 60) * .008 }); g.setExpr('shocked');
  look(v3(2.6, 1.4, 6.0), v3(.8, 1.1, 1.8), 46);
  A_({ type: 'thermo', v: -30, p: lt / .25, at: { x: WD * .8, y: HT * .25 } }); A_({ type: 'frost', p: lt / .3 });
});
S(C('outro', 2), C('outro', 4), (t, u, lt) => {  // inside: around zero
  stage('vent', { cut: true }); night(t); glow(); W.lampLight.intensity = 2;
  sitBench(t, 'laugh', true);
  look(V(v3(6.2, 1.3, .4), v3(5.8, 1.25, .3), u), v3(0, .9, 0), 44); W.sled.visible = false;
  A_({ type: 'thermo', v: lerp(-30, 0, easeOut(clamp(lt / .7))), p: 1, at: { x: WD * .8, y: HT * .25 } });
});
S(C('outro', 4), END + .01, (t, u, lt) => {      // "feels like a sauna" — pull back under the aurora
  stage('vent'); night(t); glow();
  const e = easeInOut(u);
  look(V(v3(2.4, 1.0, 5.4), v3(7, 3.4, 15), e), V(v3(0, 1.0, 0), v3(0, 6, -20), e), 46);
  A_({ type: 'comic', text: 'SAUNA!', at: { x: WD * .5, y: HT * .2 }, rot: -.08, p: (t - C('outro', 5)) / .2, color: '#ffb35a', size: 150 });
  fx.black = ss(END - .5, END, t);
});

// ------------------------------------------------------------------ frame
window.renderFrame = (t, type = 'image/jpeg') => {
  resetAll(t);
  W.guy.body.rotation.x = 0; W.guy.body.position.y = 0;
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)), t - s.t0);
  composer.render();
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .92).split(',')[1];
};
window.shotMids = () => shots.map(s => ((s.t0 + s.t1) / 2).toFixed(2)).join(',');
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0, .01); composer.render(); }
window.W = W; window.ready = true;

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh } from './lib.js';
import { makeChar, townsperson, setMoney, GOLD, GREEN, JAKE, MOM2, MANAGER, POLITICIAN, SALESMAN, TEACHER, GF } from './chars.js';
import { buildTown, buildBedroom, buildBankInside, glow } from './sets.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(40, W / H, .05, 900);
const composer = new EffectComposer(renderer);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .3, .4, .9));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildTown(), room = buildBedroom(), bankIn = buildBankInside();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const CE = (id, n = 0) => CARDS.filter(c => c.id === id)[n].end;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };

// hide the previous project's cast
[town.boy, town.rich, ...town.people].forEach(c => c.root.visible = false);
// cast
const RED = '#ff3b3b';
const jake = makeChar({ ...JAKE, shades: true }); town.scene.add(jake.root);
{ const se = jake.setExpr; jake.setExpr = (e, x = {}) => se(e, { noShades: !jake.shades.visible, ...x }); }
const jakeR = makeChar(JAKE); room.scene.add(jakeR.root);
const jakeB = makeChar(JAKE); bankIn.scene.add(jakeB.root);
const mom = makeChar(MOM2); room.scene.add(mom.root);
const manager = makeChar(MANAGER); bankIn.scene.add(manager.root);
const pols = [0, 1, 2].map(() => { const p = makeChar(POLITICIAN); town.scene.add(p.root); return p; });
const salesman = makeChar(SALESMAN); town.scene.add(salesman.root);
const teacher = makeChar(TEACHER); town.scene.add(teacher.root);
const gf = makeChar(GF); town.scene.add(gf.root);
const folks = [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const p = townsperson(i + 40, { money: '-$10', moneyColor: RED, moneyH: .7 }); town.scene.add(p.root); return p; });
const all = [jake, jakeR, jakeB, mom, manager, ...pols, salesman, teacher, gf, ...folks];
// suitcases for the politicians
pols.forEach(p => { const s = mesh(rbox(.75, .55, .25, .06), mat('#3a2418'), 0, -1.2, .1); p.arms[1].add(s); p.case = s; });
// idea bulb
const bulb = new THREE.Group(); bulb.add(new THREE.Mesh(new THREE.SphereGeometry(.28, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff3a0', toneMapped: false }))); bulb.add(mesh(new THREE.CylinderGeometry(.13, .13, .2, 12), mat('#999', { metalness: .8 }), 0, -.3, 0)); const bg = glow('#ffe27a', 2.6, .9); bulb.add(bg); room.scene.add(bulb);
// notepad for Jake in the bank
const pad = mesh(rbox(.4, .5, .04, .02), mat('#ffef9a'), 0, -1.05, .25); jakeB.arms[1].add(pad);
// bedroom mess
const mess = new THREE.Group(); room.scene.add(mess);
{ const r = rng(5); const cols = ['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8d99ae', '#ffd166'];
  for (let i = 0; i < 22; i++) { const m = mesh(rbox(.5 + r() * .7, .12 + r() * .2, .4 + r() * .6, .08), mat(cols[i % 6]), (r() - .5) * 8, .1, (r() - .3) * 7); m.rotation.y = r() * 3; mess.add(m); }
  for (let i = 0; i < 4; i++) { const pz = mesh(box3(1, .1, 1), mat('#d9a25f'), 1.5 + i * .3, .06 + i * .1, 2.6 - i * .1); pz.rotation.y = i * .4; mess.add(pz); }
  for (let i = 0; i < 6; i++) { const c = mesh(new THREE.CylinderGeometry(.08, .08, .26, 10), mat('#c0392b'), -3 + r() * 6, .13, -1 + r() * 4); mess.add(c); } }
function box3(a, b, c) { return new THREE.BoxGeometry(a, b, c); }
room.jar.visible = false; room.cal.visible = false; room.boy.root.visible = false;

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 40, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceShot = (ch, dist, fov = 36, off = v3(0, 0, 0), tOff = v3(0, 0, 0)) => { const f = faceFrame(ch); look(f.c.clone().addScaledVector(f.n, dist).add(off), f.c.clone().add(tOff), fov); };
const place = (ch, x, z, rotY, y = 0) => { ch.root.visible = true; ch.root.position.set(x, y, z); ch.root.rotation.set(0, rotY, 0); };
const sit = { legL: -1.45, legR: -1.45, armL: -.6, armR: -.6 };
const shrug = { armL: -.35, armR: -.35, armLz: -1.0, armRz: 1.0 };
function pop(ch, lt0, text = '-$10', color = RED, h = .75) {
  if (lt0 < 0 || lt0 > 1.5) { ch.money.visible = false; return; }
  ch.money.visible = true; setMoney(ch.money, text, color, h * (.5 + .5 * easeOut(clamp(lt0 / .14))) * (1 + Math.sin(clamp(lt0 / .3) * Math.PI) * .15));
  ch.money.position.y = 3.45 + easeOut(clamp(lt0 / 1.3)) * .8; ch.money.material.opacity = 1 - ss(1.0, 1.5, lt0);
}
const money$ = n => '$' + Math.round(n).toLocaleString('en-US');
function phone(balance, deltaT, extra = {}) { fx.phone = { balance, delta: deltaT >= 0 ? '-$10' : null, deltaA: 1 - ss(.9, 1.3, deltaT), deltaY: easeOut(clamp(deltaT / 1.2)), flash: deltaT >= 0 ? 1 - clamp(deltaT / .5) : 0, a: 1, s: 1, x: .5, y: .3, ...extra }; }
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll() {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .22, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, message: 0, msgLines: 1, white: 0 });
  all.forEach(c => { c.root.visible = false; c.money.visible = false; c.money.material.opacity = 1; c.money.position.set(0, 3.45, 0); c.pose({}); c.root.scale.setScalar(c.cfg.scale); if (c.shades) c.shades.visible = false; });
  bulb.visible = false; town.rain.visible = false; town.cash.visible = false; bankIn.envelope.position.set(0, 1.74, -1.6); bankIn.envelope.visible = false;
  pols.forEach(p => p.case.visible = true);
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));

// ------------------------------------------------------------------ shots
SL('rule', (t, u, lt) => {
  setScene(town); const [a, b] = folks;
  place(a, -1.0, 4, Math.PI / 2); place(b, 1.0, 4, -Math.PI / 2); folks.slice(2, 6).forEach((p, i) => { place(p, -4 + i * 2.6, -3 - (i % 2) * 3, (i % 2 ? .4 : -.4)); p.pose({ walk: t * 6 + i }); });
  const said = .35, popT = 1.15;
  b.pose({ armR: -1.1, armRz: .3, y: 0 }); b.setExpr(lt < popT ? 'fake' : 'shocked', { lookY: lt > popT ? -1 : 0 }); a.setExpr('happy');
  if (t < C('rule', 1)) {
    pop(b, lt - popT); if (lt > said && lt < popT + .3) fx.bubbles.push({ text: 'I LOVE YOUR SHIRT!', x: .62, y: .26, s: easeOut(clamp((lt - said) / .15)), tail: .2 });
    look(v3(.6, 2.3, 9.4), v3(.2, 2.5, 4), 42);
  } else { const k = t - C('rule', 1); b.setExpr('shocked'); look(v3(2.2, 2.5, 8.2), v3(1, 2.6, 4), 40); phone(k < .5 ? '$1,250' : '$1,240', k - .5, { s: easeOut(clamp(k / .25)), y: .32 }); fx.desat = .2; }
});
SL('why', (t, u, lt) => {
  setScene(town); folks.slice(0, 3).forEach((p, i) => { place(p, -1.3 + i * 1.3, 6, 0); p.pose({ ...shrug, y: Math.max(0, Math.sin(lt * 8 + i)) * .05 }); p.setExpr('deadpan', { look: i - 1 }); });
  look(v3(0, 2.4, 15), v3(0, 2.3, 6), 40);
  folks.slice(0, 3).forEach((p, i) => { if (lt > i * .15) fx.texts.push({ text: '?', x: .5 + (i - 1) * .27, y: .27 - Math.sin(lt * 5 + i) * .01, size: 140, color: '#ffd23f', s: easeOut(clamp((lt - i * .15) / .15)) }); });
});
SL('politicians', (t, u, lt) => {
  setScene(town);
  if (t < C('politicians', 1)) {
    pols.forEach((p, i) => { place(p, -1.6 + i * 1.6, 7 - lt * 2.2 - (i % 2) * .6, Math.PI); p.pose({ walk: t * 7 + i, armR: -.1 }); p.setExpr('nervous'); });
    look(v3(.4, 2.0, 12.5), v3(0, 2.1, -6), 44);
    fx.texts.push({ text: 'BYE!', x: .7, y: .25, size: 90, color: '#ffffff', a: clamp(lt * 3), rot: .1 });
  } else {
    place(salesman, 6.2, -11.2, -Math.PI / 2 + .5); salesman.pose({ armL: -2.4, armR: -2.4, armLz: .5, armRz: -.5, pitch: .2 }); salesman.setExpr('cry');
    const k = t - C('politicians', 1); look(V(v3(1.0, 2.6, -4), v3(1.6, 2.8, -6), easeOut(clamp(k / 2))), v3(9.5, 3.0, -12), 44);
  }
});
SL('jake', (t, u, lt) => {
  setScene(town); place(jake, 0, 10, 0); jake.pose({ armL: -.1, armR: -.1 }); jake.setExpr(t < C('jake', 1) ? 'neutral' : 'scheme');
  const e = easeInOut(u); look(V(v3(0, 2.3, 18), v3(.3, 2.5, 14.4), e), v3(0, 2.4, 10), 40);
  fx.texts.push({ text: 'JAKE, 17', x: .5, y: .2, size: 96, color: '#ffd23f', s: easeOut(clamp(lt / .2)) });
});
function bedroom(t) { setScene(room); place(jakeR, -.4, .4, Math.PI / 2); place(mom, 3.9, 1.6, -Math.PI / 2); }
SL('mom', (t, u, lt) => {
  bedroom(t); jakeR.pose({ armR: -1.2, pitch: .3 }); jakeR.setExpr('neutral', { lookY: 1 }); mom.pose({ armLz: .9, armRz: -.9, armL: -.3, armR: -.3 }); mom.setExpr('deadpan');
  if (t < C('mom', 1)) look(v3(1.5, 3.8, 6.0), v3(1.0, 1.4, .6), 46);
  else { faceShot(mom, 3.4, 36); fx.bubbles.push({ text: 'DID YOU CLEAN YOUR ROOM?', x: .5, y: .2, size: 50, s: easeOut(clamp((t - C('mom', 1)) / .15)), tail: 0 }); }
});
SL('yes', (t, u, lt) => {
  bedroom(t); jakeR.pose({ armR: -2.6, armRz: .2, armL: -.1 }); jakeR.setExpr('happy'); mom.setExpr('deadpan');
  faceShot(jakeR, lerp(3.6, 3.1, u), 38, v3(0, .1, 0), v3(0, .1, 0)); fx.bubbles.push({ text: 'YES!', x: .62, y: .22, size: 80, s: easeOut(clamp(lt / .12)), tail: -.3 });
});
SL('ten1', (t, u, lt) => {
  bedroom(t); jakeR.pose({ armR: -.4, pitch: lt > .4 ? .35 : 0 }); jakeR.setExpr(lt < .35 ? 'happy' : 'shocked'); pop(jakeR, lt - .05);
  faceShot(jakeR, 4.2, 40, v3(0, .6, 0), v3(0, .55, 0)); fx.flash = lt < .06 ? .2 : 0;
  if (lt > .45) phone('$990', lt - .7, { s: .62, x: .5, y: .78, a: clamp((lt - .45) * 5) });
});
SL('cleanest', (t, u, lt) => {
  bedroom(t); jakeR.pose({ armL: -1.6, armR: -1.6, armLz: -.9, armRz: .9, y: Math.abs(Math.sin(t * 6)) * .05 }); jakeR.setExpr('happy'); mom.setExpr('deadpan');
  look(V(v3(2.2, 4.6, 6.4), v3(1.4, 4.0, 5.6), easeInOut(u)), v3(-.6, 1.2, -.4), 50);
  if (t > C('cleanest', 1)) for (let i = 0; i < 4; i++) fx.texts.push({ text: '✦', x: .25 + i * .17, y: .3 + Math.sin(t * 6 + i) * .03, size: 70, color: '#fff7a0', a: .5 + .5 * Math.sin(t * 9 + i * 2) });
});
SL('ten2', (t, u, lt) => {
  bedroom(t); jakeR.pose({ armL: -1.6, armR: -1.6, armLz: -.9, armRz: .9 }); jakeR.setExpr(lt < .3 ? 'happy' : 'nervous'); mom.setExpr('deadpan'); mom.pose({ armLz: .9, armRz: -.9, armL: -.3, armR: -.3 }); pop(jakeR, lt - .05);
  if (lt < .9) faceShot(jakeR, 4.2, 40, v3(0, .6, 0), v3(0, .55, 0)); else faceShot(mom, 2.8, 36);
  phone('$980', lt - .3, { s: .55, x: .5, y: .8, a: lt < .9 ? 1 : 0 });
});
SL('idea', (t, u, lt) => {
  bedroom(t); mom.root.visible = false; jakeR.pose({ armR: -2.2, armRz: .4, pitch: -.15 }); jakeR.setExpr(lt < .5 ? 'neutral' : 'amazed', { lookY: -1 });
  bulb.visible = lt > .4; const f = faceFrame(jakeR); bulb.position.copy(f.c).add(v3(0, 1.2 + Math.sin(t * 6) * .04, 0)); bulb.scale.setScalar(easeOut(clamp((lt - .4) / .2)));
  look(f.c.clone().addScaledVector(f.n, 3.6).add(v3(0, .7, 0)), f.c.clone().add(v3(0, .7, 0)), 38); fx.flash = lt > .4 && lt < .5 ? .3 : 0;
});
SL('others', (t, u, lt) => {
  bedroom(t); mom.root.visible = false; jakeR.pose({ armL: -1.3, armR: -1.3, armLz: .35 + Math.sin(t * 14) * .08, armRz: -.35 - Math.sin(t * 14) * .08, pitch: .1 }); jakeR.setExpr('scheme');
  const f = faceFrame(jakeR); look(f.c.clone().addScaledVector(f.n, lerp(3.0, 2.4, u)).add(v3(0, -.8, 0)), f.c.clone().add(v3(0, -.2, 0)), 40, .06);
});
SL('bank', (t, u, lt) => {
  if (t < C('bank', 1)) { setScene(town); place(jake, lerp(1.5, 5.8, u * 1.6), 12.4, Math.PI / 2); jake.pose({ walk: t * 7 }); jake.setExpr('scheme'); look(v3(-.6, 2.6, 21), v3(8, 4, 12), 42); }
  else { setScene(bankIn); place(manager, 0, -2.8, 0, .05); manager.pose(sit); manager.setExpr('fake'); place(jakeB, 0, .6, Math.PI, .05); jakeB.pose({ ...sit, armR: -1.1 }); jakeB.setExpr('neutral');
    look(v3(4.8, 4.3, 3.8), v3(0, 1.6, -1), 52); fx.bubbles.push({ text: 'ANY HIDDEN FEES?', x: .62, y: .26, size: 54, s: easeOut(clamp((t - C('bank', 1)) / .15)), tail: .25 }); }
});
function bankSeats() { setScene(bankIn); place(manager, 0, -2.8, 0, .05); place(jakeB, 0, .6, Math.PI, .05); jakeB.pose({ ...sit, armR: -1.1 }); manager.pose(sit); }
SL('no', (t, u, lt) => { bankSeats(); manager.setExpr('fake'); faceShot(manager, 2.2, 36, v3(1.9, .2, 0), v3(.2, 0, 0)); fx.bubbles.push({ text: 'NO HIDDEN FEES!', x: .5, y: .22, size: 60, s: easeOut(clamp(lt / .12)), tail: 0 }); });
SL('ten3', (t, u, lt) => { bankSeats(); manager.setExpr(lt < .3 ? 'fake' : 'shocked'); pop(manager, lt - .05); faceShot(manager, 2.6, 42, v3(2.4, .7, 0), v3(.2, .55, 0)); fx.flash = lt < .06 ? .2 : 0; });
SL('smiled', (t, u, lt) => { bankSeats(); jakeB.setExpr('scheme'); jakeB.pose({ ...sit, armR: -1.5, armL: -1.0 }); faceShot(jakeB, lerp(3.4, 2.8, u), 36, v3(-.3, .1, 0)); });
SL('three', (t, u, lt) => {
  bankSeats(); manager.setExpr('nervous'); manager.pose({ ...sit, armL: -2.4, armR: -2.4, armLz: .5, armRz: -.5 });
  const dur = nextOf('three') - L.three; const n = Math.min(30, Math.floor(lt / dur * 30 * 1.1) + 1); const ph = (lt / dur * 30 * 1.1) % 1;
  pop(manager, ph * .35); faceShot(manager, 2.6, 42, v3(2.4 + .4 * Math.sin(n), .7, 0).add(shake(t, .04, n)), v3(.2, .55, 0));
  fx.texts.push({ text: `-$${Math.min(300, n * 10)}`, x: .5, y: .2, size: 130, color: '#ff3b3b', s: 1 + (1 - ph) * .08 });
});
SL('offer', (t, u, lt) => {
  bankSeats(); manager.setExpr('plead'); manager.pose({ ...sit, armR: -1.4, armL: -1.4 }); jakeB.setExpr(t < C('offer', 1) ? 'neutral' : 'amazed');
  const k = easeInOut(clamp((t - C('offer', 1)) / 1.2)); bankIn.envelope.position.set(0, 1.74, lerp(-1.6, -.75, k));
  bankIn.envelope.visible = true;
  if (t < C('offer', 1)) faceShot(manager, 2.2, 36, v3(1.9, .2, 0), v3(.2, 0, 0));
  else look(v3(3.4, 4.0, 1.6), v3(0, 1.7, -1.0), 44);
});
SL('business', (t, u, lt) => {
  setScene(town); place(jake, lerp(6.8, 3.6, easeOut(clamp(lt / 2))), 12.6, -Math.PI / 2 + .5); jake.pose({ walk: lt < 2 ? t * 6 : 0, armR: -.5 }); jake.shades.visible = true; jake.setExpr('smug', { noShades: false });
  town.rain.visible = true; town.rain.position.set(4.5, 0, 12.5); town.rain.userData.update(t, 9, 1.4);
  look(v3(-.8, 2.2, 17), v3(4.5, 2.6, 12.4), 42);
});
SL('interviews', (t, u, lt) => {
  setScene(town); place(jake, -.95, 31.3, 0); jake.pose({ armR: -1.2, armL: -.2 }); jake.setExpr('scheme');
  const tS = L.interviews + (C('interviews', 1) - L.interviews) * .62, tT = C('interviews', 1);
  const guest = t < tS ? pols[0] : t < tT ? salesman : teacher; const g0 = t < tS ? L.interviews : t < tT ? tS : tT;
  place(guest, .95, 31.3, 0); guest.pose({ ...(t - g0 > .6 ? { armL: -2.3, armR: -2.3, armLz: .5, armRz: -.5 } : {}) }); guest.setExpr(t - g0 > .4 ? 'nervous' : 'fake'); if (guest.case) guest.case.visible = false;
  const ph = ((t - g0) * 3.2) % 1; pop(guest, (t - g0) < .3 ? -1 : ph * .4);
  look(v3(0, 2.6, 38.5).add(shake(t, .02)), v3(0, 2.5, 31.3), 40); fx.flash = t - g0 < .05 ? .2 : 0;
});
SL('richest', (t, u, lt) => {
  setScene(town); town.cash.visible = true; town.cash.position.set(0, 0, 20); place(jake, 0, 20, 0, 1.05); jake.shades.visible = true; jake.pose({ armL: -2.7, armR: -2.7, armLz: -.4, armRz: .4, y: Math.abs(Math.sin(t * 7)) * .12 }); jake.setExpr('laugh', { noShades: false });
  jake.money.visible = true; setMoney(jake.money, '$84,310', GOLD, .95); jake.money.position.y = 3.7;
  folks.forEach((p, i) => { const a = -1.2 + i * .35; place(p, Math.sin(a) * 6, 20 + Math.cos(a) * 6, 0); p.root.rotation.y = Math.atan2(-Math.sin(a), -Math.cos(a)); p.pose({ pitch: -.3 }); p.setExpr('jaw', { lookY: -1 }); });
  const e = easeInOut(u); look(V(v3(0, 4.6, 30), v3(0, 4.0, 28), e), v3(0, 3.0, 20), 44);
});
SL('perfect', (t, u, lt) => {
  setScene(town); place(jake, -3.6, -15.3, 1.2); jake.shades.visible = true; jake.pose({ armL: -.3, armLz: -.5, armR: -2.8, armRz: .5, tilt: -.06 }); jake.setExpr('smug');
  look(v3(1.0, 2.2, -9.6), v3(-4.2, 2.0, -16.2), 40);
});
const CZ = 47.5;
function couple() { setScene(town); place(jake, -.8, CZ, Math.PI / 2 - .55); place(gf, .85, CZ, -Math.PI / 2 + .55); }
const jakeCam = (d = 3.0, up = 0) => { const f = faceFrame(jake); look(f.c.clone().add(v3(d * .55, .15 + up, d * .85)), f.c.clone().add(v3(0, up * .8, 0)), 36); };
const gfCam = (d = 3.0, up = 0) => { const f = faceFrame(gf); look(f.c.clone().add(v3(-d * .55, .15 + up, d * .85)), f.c.clone().add(v3(0, up * .8, 0)), 36); };
SL('haircut', (t, u, lt) => {
  couple(); jake.setExpr('happy'); gf.setExpr('hopeful'); gf.pose({ armL: -.4, armR: -2.6, armRz: .6, pitch: -.05 });
  if (t < C('haircut', 1)) { look(v3(-.2, 2.4, CZ + 6.2), v3(0, 2.4, CZ), 40); }
  else { const k = t - C('haircut', 1); gfCam(lerp(4.2, 3.2, easeOut(clamp(k / .3))), .5); fx.flash = k < .05 ? .25 : 0;
    fx.bubbles.push({ text: 'DO YOU LIKE MY NEW HAIRCUT?', x: .5, y: .2, size: 46, s: easeOut(clamp(k / .15)), tail: 0 }); }
});
SL('account', (t, u, lt) => {
  couple(); jake.pose({ armR: -1.2, pitch: .25 }); jake.setExpr('neutral', { lookY: 1 }); gf.setExpr('hopeful');
  jakeCam(3.8, .3); phone('$84,310', -1, { s: easeOut(clamp(lt / .2)) * .9, y: .3, big: true });
});
SL('her', (t, u, lt) => {
  couple(); jake.setExpr('neutral', { look: 0 }); gf.setExpr('hopeful'); gf.pose({ armL: -.4, armR: -.4, y: Math.sin(lt * 10) > .8 ? .02 : 0 });
  if (lt < .7) jakeCam(3.0); else gfCam(3.0, .15);
});
SL('worth', (t, u, lt) => {
  couple(); jake.setExpr(lt < .8 ? 'neutral' : 'kind'); gf.setExpr('hopeful');
  look(V(v3(0, 2.4, CZ + 5.5), v3(0, 2.4, CZ + 4.2), easeInOut(u)), v3(0, 2.4, CZ), 38);
});
SL('love', (t, u, lt) => {
  couple(); const said = CE('love') - L.love; const popT = said + .15;
  jake.setExpr(lt < popT + .3 ? 'happy' : 'laugh'); jake.pose(lt < popT ? { armR: -2.5, armRz: .3 } : { ...shrug, y: 0 });
  gf.setExpr('laugh'); gf.pose(lt > popT + .4 ? { armL: -1.4, armR: -1.4, armLz: .3, armRz: -.3, lean: .1 } : { armR: -2.6, armRz: .6 });
  pop(jake, lt - popT);
  if (lt < popT + 1.6) look(v3(-.3, 2.7, CZ + 5.0), v3(-.2, 3.0, CZ), 40);
  else { const e = easeInOut(clamp((lt - popT - 1.6) / 1.2)); look(V(v3(-.3, 2.7, CZ + 5.0), v3(-.2, 3.4, CZ + 7.5), e), v3(0, 2.6, CZ), 40); }
  if (lt > .05 && lt < said + .5) fx.bubbles.push({ text: 'I LOVE IT!', x: .4, y: .2, size: 74, s: easeOut(clamp(lt / .12)), tail: -.15 });
  if (lt > popT) phone('$84,300', lt - popT, { s: .5, x: .5, y: .78, a: clamp((lt - popT) * 4) * (1 - ss(popT + 1.8, popT + 2.2, lt)) });
}, END + .01);

window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001);
  resetAll();
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)));
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render();
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) { resetAll(); s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;

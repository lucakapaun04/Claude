import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh } from './lib.js';
import { makeChar, townsperson } from './chars.js';
import { buildTown } from './sets.js';
import { buildInterior, buildBedroom } from './nightsets.js';
import { buildTowerRoom, makeClockTower, envelope, glow } from './towerset.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(46, W / H, .05, 900);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .4, .5, .85));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildTown(), home = buildInterior(), room = buildBedroom(), tower = buildTowerRoom();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };

// clean up the sets borrowed from earlier videos
[town.boy, town.rich, ...town.people].forEach(c => c.root.visible = false); [town.tv, town.car, town.sneakers].forEach(o => o && (o.visible = false));
[home.mom, home.dad, home.thing].forEach(c => c.root.visible = false); room.son.root.visible = false;
town.hemi.color.set('#ffe2c8'); town.sun.color.set('#ffc890'); town.sun.intensity = 3.0; town.scene.fog.color.set('#f0d0b8');
const clockTower = makeClockTower(); clockTower.position.set(0, 0, 68); clockTower.rotation.y = Math.PI; town.scene.add(clockTower);

// ---------------- cast
const NOAH = { skin: '#f0c8a0', shirt: '#2f6fb5', sleeve: '#2f6fb5', pants: '#3a3a44', shoes: '#e8e8e8', hair: '#4a2e1a', hairStyle: 'spiky', iris: '#3a7ad0', hoodBack: true, pocket: '#28609e', scale: .95, seed: 21 };
const OLD = { ...NOAH, hair: '#e8e8ee', skin: '#eccaa8', old: true, browColor: '#c8c8d0', scale: .9 };
const MAYOR = { skin: '#e8b890', shirt: '#2a2a3a', sleeve: '#2a2a3a', pants: '#24242e', shoes: '#111', hair: '#9a9aa2', hairStyle: 'slick', iris: '#3a2a1a', tie: '#9a1c1c', lapels: '#22222e', mustache: true, scale: 1.05 };
const MOMC = { skin: '#f3cfb0', shirt: '#b5654a', sleeve: '#b5654a', pants: '#3a3a48', shoes: '#4a3020', hair: '#6a4028', hairStyle: 'long', iris: '#3a7ad0' };
const DADC = { skin: '#e8b890', shirt: '#4a6a8a', sleeve: '#4a6a8a', pants: '#3a3530', shoes: '#2a2018', hair: '#3a2a20', hairStyle: 'short', iris: '#3a2a1a', scale: 1.05 };
const noahHome = makeChar(NOAH); home.scene.add(noahHome.root);
const noahRoom = makeChar(NOAH); room.scene.add(noahRoom.root);
const noahTown = makeChar(NOAH); town.scene.add(noahTown.root);
const noahTower = makeChar(NOAH); tower.scene.add(noahTower.root);
const old = makeChar(OLD); tower.scene.add(old.root);
const mayor = makeChar(MAYOR); town.scene.add(mayor.root);
const mom = makeChar(MOMC); home.scene.add(mom.root); const dad = makeChar(DADC); home.scene.add(dad.root);
const folks = [0, 1, 2, 3, 4, 5].map(i => { const p = townsperson(i + 120); town.scene.add(p.root); return p; });
const all = [noahHome, noahRoom, noahTown, noahTower, old, mayor, mom, dad, ...folks];
// cloak + hood for the old man
const cloakM = mat('#3a2a3a', { roughness: 1 });
old.torso.add(mesh(rbox(1.3, 2.2, .2, .08), cloakM, 0, .1, -.38)); for (const sx of [-.62, .62]) old.torso.add(mesh(rbox(.16, 1.9, .7, .06), cloakM, sx, .2, -.05));
const hood = new THREE.Group(); hood.position.set(0, .2, -.5); old.head.add(hood);
hood.add(mesh(rbox(1.16, .2, 1.08, .1), cloakM, 0, .88, .5)); hood.add(mesh(rbox(1.16, 1.0, .22, .1), cloakM, 0, .4, .02)); for (const sx of [-.57, .57]) hood.add(mesh(rbox(.14, .95, 1.04, .06), cloakM, sx, .4, .5));
// pen
const penOld = mesh(new THREE.CylinderGeometry(.03, .015, .55, 8), mat('#1a1a1a'), 0, -1.1, .3); penOld.rotation.x = 1.2; old.arms[1].add(penOld);
const penNoah = mesh(new THREE.CylinderGeometry(.03, .015, .55, 8), mat('#1a1a1a'), 0, -1.1, .3); penNoah.rotation.x = 1.2; noahTower.arms[1].add(penNoah);
// envelopes
const doorEnv = envelope('NOAH'); home.scene.add(doorEnv);
const handEnv = envelope('NOAH'); noahHome.arms[1].add(handEnv); handEnv.position.set(0, -1.05, .35); handEnv.rotation.x = Math.PI / 2;
const sealEnv = envelope('NOAH'); tower.scene.add(sealEnv);
const doorGlowL = new THREE.PointLight('#ffd8a0', 4, 5, 1.5); doorGlowL.position.set(6.4, .3, 2.9); home.scene.add(doorGlowL);
const folkEnvs = folks.map(p => { const e = envelope(); p.arms[1].add(e); e.position.set(0, -1.05, .35); e.rotation.x = Math.PI / 2; return e; });
// birthday cake in Noah's room
const cake = new THREE.Group(); cake.add(mesh(new THREE.CylinderGeometry(.35, .35, .3, 20), mat('#f4e2c8'), 0, .15, 0)); cake.add(mesh(new THREE.CylinderGeometry(.36, .36, .06, 20), mat('#e07a9a'), 0, .3, 0));
for (const x of [-.08, .08]) { cake.add(mesh(new THREE.CylinderGeometry(.025, .025, .22, 8), mat('#5aa0ff'), x, .42, 0)); const f = glow('#ffb040', .25, 1); f.position.set(x, .58, 0); cake.add(f); }
cake.position.set(.4, 1.62, -3.6); room.scene.add(cake); const roomFill = new THREE.PointLight('#ffc890', 5, 7, 1.4); roomFill.position.set(.8, 2.8, .8); room.scene.add(roomFill); const cakeLight = new THREE.PointLight('#ffb060', 3, 4, 1.5); cakeLight.position.set(.4, 2.3, -3.4); room.scene.add(cakeLight);

// ---------------- helpers
function look(pos, target, fov = 46, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
const place = (o, x, z, rotY, y = 0) => { o.root.visible = true; o.root.position.set(x, y, z); o.root.rotation.set(0, rotY, 0); };
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceCam = (ch, d, side = 0, up = 0, fov = 40) => { const f = faceFrame(ch); const sideV = v3(-f.n.z, 0, f.n.x); look(f.c.clone().addScaledVector(f.n, d).addScaledVector(sideV, side).add(v3(0, up, 0)), f.c.clone().add(v3(0, -.35, 0)), fov); };
const sit = { legL: -1.45, legR: -1.45, armL: -.6, armR: -.6 };
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll(t) {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .4, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, report: null, sheet: null, letter: null, message: 0, msgLines: 1, white: 0 });
  all.forEach(c => { c.root.visible = false; c.pose({}); c.money.visible = false; c.money.material && (c.money.material.opacity = 1); });
  doorEnv.visible = false; handEnv.visible = false; sealEnv.visible = false; folkEnvs.forEach(e => e.visible = false); hood.rotation.x = 0; hood.visible = true;
  penOld.visible = true; penNoah.visible = false; home.doorPivot.rotation.y = 0; tower.update(t); tower.drift.forEach(d => d.visible = true);
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));
const TODAY = 'DECEMBER 3';

// ---------------- shots
function homeLight(l = 1) { home.hemi.intensity = .95 * l; home.lampLight.intensity = 6 * l; doorGlowL.intensity = 4 * l; }
function slideEnv(k) { doorEnv.visible = true; doorEnv.position.set(lerp(7.25, 5.9, easeOut(k)), .02, 2.85 + Math.sin(k * 3) * .05); doorEnv.rotation.y = -.3 + k * .4; }
SL('hook', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(.8); home.setTime(11, 59, 58);
  slideEnv(clamp((lt - .4) / 2.2)); const e = easeInOut(u); look(V(v3(3.6, .5, 4.2), v3(4.4, .45, 3.6), e), v3(6.6, .25, 2.85), 44);
});
SL('date', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(.7); slideEnv(1); look(v3(3.8, 1.6, 4.4), v3(6.2, .3, 2.9), 46); fx.desat = .3;
  fx.letter = { to: 'TO: YOU', date: t > C('date', 1) - .1 ? 'OCTOBER 14, 2079' : null, big: true, a: easeOut(clamp(lt / .3)), s: .9 + .1 * easeOut(clamp(lt / .3)), seal: true };
});
SL('never', (t, u, lt) => {
  setScene(town); folks.slice(0, 4).forEach((p, i) => { place(p, -2.4 + i * 1.6, 8 + (i % 2) * 1.2, Math.PI + (i - 1.5) * .2); folkEnvs[i].visible = true; p.pose({ armR: -1.2, pitch: .35 }); p.setExpr(i % 2 ? 'sad' : 'shocked', { lookY: 1 }); });
  look(v3(0, 2.4, 1.6), v3(0, 2.0, 8.6), 48);
});
SL('noah', (t, u, lt) => {
  setScene(room); room.hemi.intensity = .8; place(noahRoom, -.8, -1.6, .4); noahRoom.pose({ armR: -.4 }); noahRoom.setExpr(t < C('noah', 1) ? 'neutral' : 'kind', { look: .6 }); room.lampLight.intensity = 2.5;
  const e = easeInOut(u); look(V(v3(1.4, 2.6, 4.2), v3(1.0, 2.5, 3.2), e), v3(-.3, 2.0, -1.6), 44);
  fx.texts.push({ text: 'NOAH, 18', x: .5, y: .17, size: 96, color: '#ffd23f', s: easeOut(clamp(lt / .2)) });
});
SL('midnight', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(.8); const k0 = .8;
  home.setTime(lt < k0 ? 11 : 12, lt < k0 ? 59 : 0, lt < k0 ? 59 : 0); place(noahHome, 5.0, -.4, Math.PI / 2 + .9); noahHome.setExpr(lt > 1.2 ? 'shocked' : 'neutral'); noahHome.pose({});
  slideEnv(clamp((lt - k0 - .2) / 1.0));
  if (lt < k0) { const f = home.clock.position; look(v3(f.x - 1.7, f.y, f.z + .1), f, 34); fx.texts.push({ text: '11:59', x: .5, y: .17, size: 120, color: '#ffffff' }); }
  else { look(v3(1.8, 2.6, 6.2), v3(5.8, .8, 1.6), 46); fx.texts.push({ text: '12:00', x: .5, y: .17, size: 120, color: '#ff4a4a', s: lt < k0 + .15 ? 1.15 : 1 }); }
});
function couch() { place(noahHome, -1.0, 2.55, Math.PI, .05); noahHome.pose({ ...sit, armR: -1.1, pitch: .35 }); handEnv.visible = true; }
SL('empty', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(1); couch(); noahHome.setExpr(t < C('empty', 1) ? 'neutral' : 'shocked', { lookY: 1 });
  look(v3(.6, 3.2, -1.6), v3(-1.0, 1.7, 2.4), 44);
  if (t > C('empty', 1) - .1) fx.letter = { to: 'TO: NOAH', date: null, a: easeOut(clamp((t - C('empty', 1) + .1) / .25)), s: 1 };
});
SL('nodate', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(1); couch(); noahHome.setExpr('shocked');
  faceCam(noahHome, 3.0, .6, .1); fx.letter = { to: 'TO: NOAH', date: null, a: 1, s: 1, rot: -.02 + Math.sin(t * 30) * .006, y: .08 };
});
SL('parents', (t, u, lt) => {
  setScene(home); home.tvLight.intensity = 0; homeLight(1); couch(); noahHome.setExpr('sad', { lookY: 1 });
  place(mom, -2.6, 1.4, Math.PI / 2 + .4); mom.pose({ armL: -2.2, armR: -2.2, armLz: .4, armRz: -.4, lean: .15 }); mom.setExpr('cry');
  place(dad, 2.0, 1.0, -Math.PI / 2 - 1.4); dad.pose({ pitch: .3 }); dad.setExpr('sad');
  if (t < C('parents', 1)) faceCam(mom, 3.6, -.8, .2); else look(v3(-1.4, 3.4, -2.6), v3(.6, 1.6, 1.8), 46);
});
SL('town', (t, u, lt) => {
  setScene(town); const tc = C('town', 1);
  if (t < tc) { const e = easeOut(u * 1.6); look(V(v3(18, 28, 30), v3(10, 14, 22), e), v3(0, 2, 4), 46); }
  else { const k = t - tc; place(noahTown, -4.8, lerp(4, 8.5, k / 3), 0); noahTown.pose({ walk: t * 6, pitch: .2 }); noahTown.setExpr('sad');
    folks.slice(0, 4).forEach((p, i) => { const s = clamp((k - i * .2) / 1.6); place(p, lerp(-4.6, 4.6, easeInOut(s)), 12 + i * 1.6 - k * .4, Math.PI - (s > 0 && s < 1 ? 1.2 : 0)); p.pose(s > 0 && s < 1 ? { walk: t * 7 } : {}); p.setExpr('deadpan', { look: -1 }); });
    look(v3(0, 4.6, -3.5), v3(0, 1.4, 9), 46); }
});
SL('mayor', (t, u, lt) => {
  setScene(town); place(noahTown, -6.2, .7, Math.PI / 2); noahTown.setExpr('neutral'); noahTown.pose({});
  const knock = t < C('mayor', 1); place(mayor, -4.9, 0, -Math.PI / 2); mayor.pose(knock ? { armR: -1.5 + Math.abs(Math.sin(t * 9)) * .3 } : { armR: -.2 }); mayor.setExpr(t > C('mayor', 2) - .2 ? 'stern' in {} ? 'deadpan' : 'deadpan' : 'neutral');
  if (t < C('mayor', 2)) look(v3(-.6, 2.6, 6.2), v3(-5.6, 2.0, .3), 44);
  else { faceCam(mayor, 3.2, .7, .1, 40); fx.bubbles.push({ text: 'FOLLOW ME.', x: .5, y: .2, size: 76, s: easeOut(clamp((t - C('mayor', 2)) / .12)), tail: 0 }); }
});
SL('tower', (t, u, lt) => {
  setScene(town); const tc = C('tower', 1);
  const z = lerp(44, 56, clamp(lt / 3.6)); place(mayor, .8, z, 0); mayor.pose({ walk: t * 5 }); place(noahTown, -.9, z - .8, 0); noahTown.pose({ walk: t * 5 }); noahTown.setExpr('nervous');
  if (t < tc) look(v3(4, 2.0, 36), v3(0, 9, 60), 48);
  else { const e = easeInOut((t - tc) / (nextOf('tower') - tc)); look(v3(2.5, 1.6, 47), V(v3(0, 8, 68), v3(0, 24, 68), e), 50); }
});
SL('room', (t, u, lt) => {
  setScene(tower); place(noahTower, 0, 6.0, Math.PI); noahTower.pose({ pitch: -.25 }); noahTower.setExpr('amazed', { lookY: -1 }); place(old, 0, 1.8, Math.PI, .05); old.pose({ ...sit, armR: -1.2, pitch: .4 }); old.setExpr('neutral', { lookY: 1 });
  const e = easeInOut(u); look(V(v3(0, 2.4, 7.6), v3(0, 8.5, 7.4), e), V(v3(0, 3.5, 0), v3(0, 3, -2), e), 54);
});
function deskScene(t) { setScene(tower); place(old, 0, 1.8, Math.PI, .05); old.pose({ ...sit, armR: -1.25 + Math.sin(t * 9) * .05, pitch: .45 }); old.setExpr('neutral', { lookY: 1 }); place(noahTower, .3, 5.4, Math.PI); noahTower.pose({}); }
SL('oldman', (t, u, lt) => { deskScene(t); noahTower.setExpr('amazed'); look(V(v3(3.4, 3.4, 5.4), v3(2.6, 3.0, 4.4), easeInOut(u)), v3(0, 2.0, .9), 44); });
SL('late', (t, u, lt) => {
  deskScene(t); noahTower.setExpr('shocked');
  look(v3(2.4, 2.8, 5.0), v3(0, 2.3, 1.6), 44); if (t > C('late', 1)) fx.bubbles.push({ text: "YOU'RE LATE.", x: .5, y: .2, size: 74, s: easeOut(clamp((t - C('late', 1)) / .12)), tail: 0 });
});
SL('familiar', (t, u, lt) => { deskScene(t); noahTower.setExpr('nervous'); faceCam(noahTower, lerp(3.4, 2.8, u), .5, .1); });
SL('hood', (t, u, lt) => {
  deskScene(t); const k = easeInOut(clamp(lt / .9)); old.pose({ ...sit, armL: -2.6 * (1 - Math.abs(k - .5) * 2) - .4, armR: -.6, pitch: lerp(.45, -.1, k) });
  hood.rotation.x = -easeIn(clamp((lt - .5) / .6)) * 2.4; noahTower.setExpr('shocked');
  look(v3(.5, 3.9, 4.4), v3(0, 2.8, 1.8), 44);
});
SL('face', (t, u, lt) => {
  deskScene(t); hood.rotation.x = -2.4; old.pose({ ...sit, pitch: -.1 }); old.setExpr('kind'); noahTower.setExpr('jaw');
  if (t < C('face', 1)) { const f = faceFrame(old); look(f.c.clone().add(v3(0, .05, -2.6)), f.c.clone().add(v3(0, -.2, 0)), 38); fx.flash = lt < .07 ? .4 : 0; }
  else faceCam(noahTower, 2.4, .3, .05, 38);
});
function standing(t) { setScene(tower); place(old, .6, 2.6, Math.PI + .4); place(noahTower, -.5, 3.9, .5); hood.rotation.x = -2.4; old.setExpr('kind'); }
SL('pen', (t, u, lt) => {
  standing(t); const k = easeInOut(clamp(lt / 1.2)); old.pose({ armR: -1.3 * k - .2 }); noahTower.pose({ armR: -1.1 * k }); noahTower.setExpr('amazed');
  if (t > C('pen', 1) - .1) { penOld.visible = false; penNoah.visible = true; fx.bubbles.push({ text: 'YOUR TURN.', x: .5, y: .2, size: 76, s: easeOut(clamp((t - C('pen', 1)) / .12)), tail: 0 }); }
  look(v3(-2.7, 2.6, .95), v3(.05, 2.0, 3.25), 46);
});
SL('seal', (t, u, lt) => {
  standing(t); penOld.visible = false; penNoah.visible = true; place(old, .2, 1.7, Math.PI); old.pose({ armL: -1.2, armR: -1.2, pitch: .4 }); old.setExpr('kind', { lookY: 1 }); noahTower.setExpr('nervous'); noahTower.pose({ armR: -.6 });
  sealEnv.visible = true; sealEnv.position.set(.2, 1.7, .7);
  if (t < C('seal', 1)) look(v3(2.6, 3.2, 3.6), v3(.2, 1.8, .9), 44);
  else fx.letter = { to: 'THE LAST LETTER', date: t > C('seal', 1) - .05 ? TODAY : null, name: t > C('seal', 2) + .4 ? 'NOAH' : null, big: true, seal: true, a: 1, s: 1, y: .1 };
  if (t >= C('seal', 1)) look(v3(2.6, 3.2, 3.6), v3(.2, 1.8, .9), 44);
});
SL('gone', (t, u, lt) => {
  setScene(tower); place(noahTower, -.5, 3.9, .5); noahTower.pose({ armR: -.6 }); noahTower.setExpr('shocked'); penNoah.visible = true;
  const vanish = lt > .35; if (!vanish) { place(old, .2, 1.7, Math.PI); old.setExpr('kind'); }
  tower.drift.forEach(d => { d.position.lerp(v3(.2, 2.5, 1.7), vanish ? 0 : .3); }); fx.flash = lt > .3 && lt < .45 ? .55 : 0;
  sealEnv.visible = true; sealEnv.position.set(.2, 1.7, .7); look(v3(-2.6, 2.8, 6.2), v3(.1, 2.0, 2.0), 48);
});
SL('understood', (t, u, lt) => { setScene(tower); place(noahTower, -.5, 3.9, .5); noahTower.pose({ armR: -.6, pitch: .2 }); noahTower.setExpr('sad', { lookY: 1 }); penNoah.visible = true; sealEnv.visible = true; sealEnv.position.set(.2, 1.7, .7); faceCam(noahTower, lerp(3.0, 2.2, easeInOut(u)), -.5, .1); });
SL('writer', (t, u, lt) => {
  setScene(tower); place(noahTower, 0, 1.8, Math.PI, .05); noahTower.pose({ ...sit, armR: -1.25 + Math.sin(t * 9) * .05, pitch: .45 }); noahTower.setExpr('determined', { lookY: 1 }); penNoah.visible = true;
  const e = easeInOut(clamp(lt / (END - L.writer))); look(V(v3(2.2, 2.8, 5.4), v3(0, 8.0, 7.4), e), V(v3(0, 2.0, 1.4), v3(0, 4.5, -4), e), lerp(44, 56, e));
  fx.white = 0; fx.black = ss(END - .5, END - .05, t);
}, END + .01);

window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001); resetAll(t);
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)));
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render(); drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;

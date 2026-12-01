import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1 } from './lib.js';
import { makeChar, townsperson, SON } from './chars.js';
import { buildStreet, buildInterior, buildBedroom, makeKnocker, glow, silCapTex, silCapEyesTex } from './sets.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(40, W / H, .05, 900);
const composer = new EffectComposer(renderer);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .55, .45, .85));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const street = buildStreet(), house = buildInterior(), bed = buildBedroom();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : tl.end + .3; };

// knockers at every door on the street (house fronts at x = +-7)
const knockers = [];
street.houses.forEach((h, i) => { const k = makeKnocker(); const side = Math.sign(h.position.x); k.root.position.set(side * 6.15, 0, h.position.z); k.root.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; street.scene.add(k.root); knockers.push(k); });
const famKnocker = makeKnocker(); famKnocker.root.position.set(-5.9, 0, 0); famKnocker.root.rotation.y = -Math.PI / 2; street.scene.add(famKnocker.root);
const walkerKey = new THREE.PointLight('#ffd9a8', 0, 10, 1.4); street.scene.add(walkerKey);
const walker = townsperson(31, { noMoney: true, hat: 'cap', hatColor: '#e0262b', shirt: '#e9b44c', sleeve: '#e9b44c', hairStyle: 'short' }); street.scene.add(walker.root);
// porch props for the "weeks" time-lapse
const papers = []; for (let i = 0; i < 9; i++) { const r = rng(i + 3); const p = new THREE.Mesh(new THREE.BoxGeometry(.45, .12, .3), new THREE.MeshStandardMaterial({ color: '#d8d4c8' })); p.position.set(-6.1 + r() * .6, .36 + i * .02, -1 + r() * 2); p.rotation.y = r() * 3; street.scene.add(p); papers.push(p); }
const eyes = [glow('#ffffff', .13, 0), glow('#ffffff', .13, 0)]; eyes.forEach(e => street.family.add(e));

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 40, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceShot = (ch, dist, fov = 34, off = v3(0, 0, 0), tOff = v3(0, 0, 0)) => { const f = faceFrame(ch); look(f.c.clone().addScaledVector(f.n, dist).add(off), f.c.clone().add(tOff), fov); };
const place = (ch, x, z, rotY, y = 0) => { ch.root.position.set(x, y, z); ch.root.rotation.set(0, rotY, 0); };
const sit = { legL: -1.45, legR: -1.45, armL: -.5, armR: -.5 };
const flicker = (t, rate = 1) => (Math.sin(t * 37 * rate) * Math.sin(t * 13.3 * rate) > .35 ? .15 : 1);
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll() {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .62, redTint: 0, endcard: 0, texts: [], message: 0, msgLines: 1, white: 0 });
  knockers.forEach(k => { k.root.visible = false; k.pose({}); }); walkerKey.intensity = 0; famKnocker.root.visible = false; famKnocker.pose({}); walker.root.visible = false;
  street.famSil.forEach(s => s.visible = false); street.famSil[4].material.map = silCapTex; street.famWin.forEach(w => w.material.color.set('#ffd08a')); street.famDoorPivot.rotation.y = 0; street.doorGlass.material.color.set('#ffcf8a'); street.porchLight.intensity = 6; street.porchLight.position.set(0, 2.9, 5.4);
  street.hemi.color.set('#3a5a9a'); street.hemi.intensity = .55; street.moon.intensity = .9; street.scene.fog.color.set('#0a1226'); street.scene.fog.density = .03;
  street.houses.forEach(h => h.userData.windows.forEach(w => { if (w.userData.on === undefined) w.userData.on = w.material.emissiveIntensity > 0; w.material.emissiveIntensity = w.userData.on ? 1.6 : 0; w.material.color.set(w.userData.on ? '#ffcf7a' : '#10141c'); }));
  papers.forEach(p => p.visible = false); eyes.forEach(e => e.material.opacity = 0); street.fog.forEach(f => f.visible = true);
  house.doorPivot.rotation.y = 0; house.tvLight.intensity = 10; house.lampLight.intensity = 4; house.upLight.intensity = 0; house.hallLight.intensity = 5; house.sonDoorLight.material.opacity = 1; house.hemi.intensity = .7;
  [house.mom, house.dad, house.thing].forEach(c => { c.root.visible = true; c.pose({}); });
  bed.son.root.visible = true; bed.son.root.rotation.set(0, 0, 0); bed.phoneLight.intensity = 0; bed.lampLight.intensity = 3; bed.phone.visible = true;
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));
const tv = t => { house.tvScreen.material.color.setHSL(.6 + .05 * Math.sin(t * 3), .5, .45 + .15 * Math.sin(t * 11) * Math.sin(t * 4.3)); house.tvLight.intensity = 8 + 4 * Math.sin(t * 11) * Math.sin(t * 4.3); };
function couch(t, momYaw = 0, dadYaw = 0, expr = 'tired') {
  place(house.mom, -1.9, 2.55, Math.PI, .05); place(house.dad, -.1, 2.55, Math.PI, .05);
  house.mom.pose({ ...sit, yaw: momYaw }); house.dad.pose({ ...sit, yaw: dadYaw }); house.mom.setExpr(expr); house.dad.setExpr(expr);
}
const knocksAt = t0 => [t0, t0 + .42, t0 + .84];
function doorKnockShake(t, t0) { return knocksAt(t0).reduce((a, k) => a + (t > k && t < k + .12 ? Math.sin((t - k) * 90) * .012 : 0), 0); }

// ------------------------------------------------------------------ shots
SL('rule', (t, u) => {
  setScene(street); const e = easeOut(u);
  look(V(v3(18, 30, 48), v3(6, 9, 22), e), V(v3(0, 0, 0), v3(-6, 3, 0), e), 46);
});
SL('notillegal', (t, u, lt) => {
  setScene(street);
  if (t < C('notillegal', 1)) look(v3(4.5, 1.6, 9).add(shake(t, .01)), v3(-7, 4, -2), 44);
  else { const e = easeInOut(clamp((t - C('notillegal', 1)) / 2.2)); street.famWin[3].material.color.set('#0a0c14'); look(V(v3(3, 2.2, 7), v3(-1.5, 4.2, 2.5), e), v3(-7, 5.2, 0), 40); }
});
SL('knock1159', (t, u, lt) => {
  if (t < C('knock1159', 1)) {
    setScene(house); couch(t); tv(t); const k = clamp(lt / (C('knock1159', 1) - L.knock1159));
    house.setTime(11, 58, 54 + Math.floor(k * 6.99)); const f = house.clock.position;
    look(v3(f.x - 1.9, f.y, f.z + .15), f, 34);
  } else {
    setScene(street); const k2 = t - C('knock1159', 1);
    knockers.forEach((k, i) => { k.root.visible = (Math.sin(i * 7.3) * .5 + .5) * .9 < k2 * .8; }); famKnocker.root.visible = true;
    look(v3(-1.6, 1.5, 22 - k2 * 2), v3(-6.6, 2.0, -12), 44);
  }
});
SL('three', (t, u, lt) => {
  setScene(street); street.fog.forEach(f => f.visible = false); street.scene.fog.density = .012; famKnocker.root.visible = true;
  const k0 = L.three + .05; const kn = knocksAt(k0).filter(k => t > k).length; const hit = knocksAt(k0).some(k => t > k && t < k + .15);
  famKnocker.pose({ armR: hit ? -1.65 : -1.35, armRz: .1 }); street.famDoorPivot.position.x = -.7 + doorKnockShake(t, k0) * 3;
  look(v3(-1.0, 2.2, -3.8).add(shake(t, hit ? .03 : .005, 2)), v3(-6.3, 2.0, 0), 36);
  for (let i = 0; i < kn; i++) fx.texts.push({ text: 'KNOCK.', x: .5, y: .16 + i * .075, size: 84, color: '#ffffff', a: i === kn - 1 && hit ? 1 : .6 });
});
SL('awake', (t, u, lt) => {
  if (t < C('awake', 1)) { setScene(house); tv(t); couch(t, .35, .25, 'shocked'); look(v3(-1, 2.4, -3.2), v3(-1, 1.9, 2.6), 46); }
  else { setScene(street); famKnocker.root.visible = true; const k = t - C('awake', 1); place(famKnocker, -5.9 + k * 1.6, k * .6, Math.PI / 2 - .3); famKnocker.pose({ walk: t * 5 }); famKnocker.root.scale.setScalar(1.3); look(v3(3.5, 1.6, 6), v3(-4, 2.4, 0), 44); }
});
SL('asleep', (t, u, lt) => {
  setScene(street); street.fog.forEach(f => f.visible = false); street.scene.fog.density = .012; famKnocker.root.visible = true; place(famKnocker, -6.2, .2, -Math.PI / 2);
  if (t < C('asleep', 1)) { street.famWin[4].material.color.set('#0a0c14'); look(v3(-1.8, 1.4, 6.5), v3(-7, 4.6, 1.5), 40); }
  else { const k = clamp((t - C('asleep', 1)) / 2.2); famKnocker.pose({ lean: .25 * k, pitch: .2, tilt: .15 * k }); look(v3(-1.2 - k * .8, 2.4, -3.6 + k * .9), v3(-6.3, 2.4, .1), 36); }
});
SL('tuesday', (t, u, lt) => {
  setScene(bed); const S = bed.son; place(S, -1.6, -.3, Math.PI / 2 + .4); S.pose({ armR: -1.2, armL: -.1, pitch: .35 }); S.setExpr('smirk', { lookY: 1 }); bed.phoneLight.intensity = 3; bed.phoneLight.position.copy(S.root.position).add(v3(.4, 2.0, .4));
  faceShot(S, lerp(4.2, 3.4, u), 38, v3(0, .3, 0), v3(0, -.2, 0));
  fx.texts.push({ text: 'TUESDAY — 11:41 PM', x: .5, y: .16, size: 64, color: '#ffffff', a: clamp(lt * 3) * .9 });
});
SL('pretend', (t, u, lt) => {
  if (t < C('pretend', 1)) {
    setScene(bed); const S = bed.son; S.root.position.set(-2.4, 1.3, -1.0); S.root.rotation.set(-Math.PI / 2, 0, 0); S.pose({ armL: 0, armR: 0 }); bed.phone.visible = false;
    const k = t - L.pretend; S.setExpr(k < .6 ? 'tired' : k < 1.2 ? 'sleep' : 'peek', { lookY: -1 });
    look(v3(-2.4, 4.0, -.6), v3(-2.4, 1.6, -3.1), 40);
  } else { setScene(house); tv(t); couch(t); look(v3(2.6, 3.6, 5.6), v3(-1.4, 1.6, -4.5), 46); }
});
SL('heard', (t, u, lt) => {
  setScene(house); tv(t); const k0 = L.heard + 1.0; const turned = t > k0 + .2;
  couch(t, turned ? -.9 : 0, turned ? -1.0 : 0, turned ? 'shocked' : 'tired');
  if (t < k0) { house.setTime(11, 59, Math.floor((t - L.heard) * 2)); const f = house.clock.position; look(v3(f.x - 1.7, f.y, f.z + .1), f, 34); }
  else look(v3(-4.6, 2.4, -1.2).add(shake(t, .01)), v3(-1, 2.0, 2.6), 42);
  house.doorPivot.position.z = 3.6 + doorKnockShake(t, k0) * 2;
});
SL('voice', (t, u, lt) => {
  setScene(house); tv(t); couch(t, -1.0, -1.0, 'shocked');
  if (t < C('voice', 1)) { house.doorGlass.material.color.set('#05070c'); look(v3(4.2, 1.9, 2.0), v3(7, 1.8, 2.85), 38); }
  else { house.mom.setExpr('worried' in {} ? 'sad' : 'sad'); const f = faceFrame(house.mom); look(f.c.clone().add(v3(1.6, .1, -1.3)), f.c, 34); }
});
SL('opened', (t, u, lt) => {
  setScene(house); tv(t); house.mom.root.visible = true; place(house.mom, 5.6, 2.2, Math.PI / 2 - .2); house.dad.root.visible = false;
  const open = easeInOut(ss(.6, 2.0, lt)); house.doorPivot.rotation.y = -open * 1.6;
  house.mom.pose({ armR: -1.3 * (1 - open * .6), lean: .05 }); house.mom.setExpr('sad');
  look(v3(3.4, 3.0, 5.4), v3(6.6, 1.6, 2.6), 42);
});
SL('nobody', (t, u, lt) => {
  setScene(street); street.famDoorPivot.rotation.y = -1.4; street.porchLight.intensity = 6 * flicker(t);
  look(v3(-7.6, 1.85, .1).add(shake(t, .01)), v3(0, 1.6, .3), 50);
});
SL('turned', (t, u, lt) => {
  setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false;
  const turn = easeInOut(clamp(lt / .8)); place(house.mom, 5.6, 2.2, Math.PI / 2 - .2 + turn * Math.PI * .85); house.mom.setExpr('shocked');
  const reveal = t > C('turned', 1);
  place(house.thing, 3.3, .2, 0); house.thing.root.rotation.y = Math.atan2(5.6 - 3.3, 2.2 - .2); house.thing.root.visible = reveal; house.thing.setExpr('creepy');
  if (!reveal) look(v3(6.6, 2.6, 4.3), v3(4.5, 2.1, 1.0), 40);
  else { const e = easeOut(clamp((t - C('turned', 1)) / 1.5)); look(V(v3(5.0, 2.7, 4.6), v3(4.7, 2.6, 3.7), e), v3(3.3, 2.2, .2), lerp(44, 38, e)); }
});
SL('smiling', (t, u, lt) => {
  setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false; place(house.mom, 5.6, 2.2, Math.PI * 1.35);
  place(house.thing, 3.3, .2, Math.atan2(5.6 - 3.3, 2.2 - .2)); house.thing.setExpr('creepy'); house.thing.pose({ roll: .12 });
  faceShot(house.thing, lerp(2.4, 2.0, u), 30); fx.flash = lt < .06 ? .25 : 0;
});
SL('asked', (t, u, lt) => {
  setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false; place(house.mom, 5.6, 2.2, Math.PI * 1.35); house.mom.setExpr('sad');
  place(house.thing, 3.3, .2, Math.atan2(5.6 - 3.3, 2.2 - .2)); house.thing.setExpr('creepy'); house.thing.pose({ roll: .12 + lt * .03 });
  if (t < C('asked', 1)) { const f = faceFrame(house.mom); look(f.c.clone().addScaledVector(f.n, 2.8).add(v3(.5, .1, 0)), f.c, 34); }
  else { faceShot(house.thing, lerp(3.2, 2.6, clamp((t - C('asked', 1)) / 1.5)), 32); }
});
SL('scream', (t, u, lt) => {
  setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false; place(house.mom, 5.6, 2.2, Math.PI * 1.35); house.mom.setExpr('scream'); house.mom.pose({ pitch: -.35 });
  place(house.thing, 3.3, .2, Math.atan2(5.6 - 3.3, 2.2 - .2)); house.thing.setExpr('creepy');
  house.sonDoorLight.material.opacity = flicker(t, 1.4); house.upLight.intensity = 16 * flicker(t, 1.4); house.lampLight.intensity = 4 * flicker(t, .8);
  const e = easeInOut(u); look(V(v3(5.2, 1.6, 1.2), v3(5.6, 2.6, 1.8), e).add(shake(t, .02, 4)), V(v3(5.0, 3.0, -3), v3(4.3, 5.0, -5.9), e), 42);
});
SL('realson', (t, u, lt) => {
  if (t < C('realson', 1)) {
    setScene(bed); const S = bed.son; place(S, -2.4, -1.4, 0, .9); S.pose({ legL: -1.5, legR: -1.5, armL: -2.2, armR: -2.2, armLz: .5, armRz: -.5, lean: -.2 }); S.setExpr('scream'); bed.phone.visible = false;
    bed.lampLight.intensity = 3 * flicker(t, 1.6); faceShot(S, 2.6, 36, v3(.6, .2, 0)); fx.flash = flicker(t, 2) < 1 ? .08 : 0;
  } else { setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false; place(house.mom, 5.6, 2.2, Math.PI * 1.35); house.mom.setExpr('cry'); const f = faceFrame(house.mom); look(f.c.clone().addScaledVector(f.n, 2.0).add(v3(0, .05, 0)), f.c, 32); }
});
SL('thing', (t, u, lt) => {
  setScene(house); house.doorPivot.rotation.y = -1.6; house.dad.root.visible = false; place(house.mom, 5.6, 2.2, Math.PI * 1.35);
  place(house.thing, 3.3, .2, Math.atan2(5.6 - 3.3, 2.2 - .2)); house.lampLight.intensity = 4 * flicker(t, .6); house.tvLight.intensity = 0;
  const tc = C('thing', 1); const stop = t > tc + .9;
  house.thing.setExpr(stop ? 'creepyflat' : 'creepy'); house.thing.pose({ roll: .15 });
  if (t < tc) look(v3(6.4, 2.4, 3.4), v3(3.6, 2.1, .6), 40);
  else faceShot(house.thing, lerp(2.4, 1.5, easeIn(clamp((t - tc) / 1.8))), 30);
  fx.black = t > tl.cards.filter(c => c.id === 'thing')[1].end + .15 ? 1 : 0;
});
function morning() { street.hemi.color.set('#8a96a8'); street.hemi.intensity = 1.1; street.moon.intensity = .4; street.scene.fog.color.set('#6a7486'); street.scene.fog.density = .025; street.houses.forEach(h => h.userData.windows.forEach(w => { w.material.emissiveIntensity = 0; w.material.color.set('#2a3040'); })); street.famWin.forEach(w => w.material.color.set('#2a2e38')); }
SL('gone', (t, u, lt) => {
  setScene(street); morning(); street.famDoorPivot.rotation.y = -1.4; street.porchLight.intensity = 1.5 * flicker(t, .5);
  look(v3(2.5 - u * .6, 2.0, 7.5), v3(-7, 2.6, 0), 42);
});
SL('weeks', (t, u, lt) => {
  setScene(street); const k = u; const day = Math.floor(k * 10) % 2 === 0;
  if (day) morning(); else { street.houses.forEach(h => h.userData.windows.forEach(w => { w.material.emissiveIntensity = 0; })); street.famWin.forEach(w => w.material.color.set('#0a0c14')); street.porchLight.intensity = 0; }
  street.famDoorPivot.rotation.y = -1.4; papers.forEach((p, i) => p.visible = i < Math.floor(k * 9) + 1);
  look(v3(-2.6, 1.6, 3.2), v3(-6.8, 1.0, -.2), 40);
  fx.texts.push({ text: `WEEK ${1 + Math.floor(k * 5)}`, x: .5, y: .16, size: 64, color: '#ffffff', a: .85 });
});
SL('strange', (t, u, lt) => {
  setScene(street); street.famWin.forEach(w => w.material.color.set('#151a26')); street.porchLight.intensity = 0; papers.forEach(p => p.visible = true);
  walker.root.visible = true; const stop = clamp(lt / 1.1); place(walker, -4.4, lerp(-1.5, 2.4, easeOut(stop)), 0);
  walker.pose(stop < 1 ? { walk: t * 7 } : { pitch: -.3, yaw: -.9 }); walker.setExpr(stop >= 1 ? 'shocked' : 'neutral', { look: stop >= 1 ? -1 : 0 });
  walkerKey.intensity = 9; walkerKey.position.set(-3.0, 3.2, walker.root.position.z + 2.6);
  look(V(v3(-2.2, 2.4, 9.0), v3(-2.6, 2.6, 7.4), easeInOut(u)), v3(-4.6, 2.5, 2.0), 38);
});
function famWindowsNight(t, n) {
  street.porchLight.intensity = 0; papers.forEach(p => p.visible = true);
  street.famWin.forEach((w, i) => { w.material.color.set(i < n || i === 4 ? '#b8c8e8' : '#151a26'); });
  for (let i = 0; i < 4; i++) street.famSil[i].visible = n > i;
}
SL('four', (t, u, lt) => {
  setScene(street);
  const n = t < C('four', 1) ? 0 : Math.min(4, 1 + Math.floor((t - C('four', 1)) / .45)); famWindowsNight(t, n);
  street.famWin[4].material.color.set('#151a26');
  const e = easeInOut(u); look(V(v3(8, 4.2, 6), v3(5.5, 4.2, 4), e), v3(-7, 4.0, 0), 50);
});
SL('yesterday', (t, u, lt) => { setScene(street); famWindowsNight(t, 4); street.famWin[4].material.color.set('#151a26'); look(V(v3(5.5, 4.2, 4), v3(3.5, 4.4, 1.0), u), v3(-7, 4.4, -1.5), 46); });
SL('fifth', (t, u, lt) => {
  setScene(street); famWindowsNight(t, 4); street.famWin[4].material.color.set('#b8c8e8'); street.famSil[4].visible = lt > .1 && !(lt < .4 && Math.sin(lt * 80) < 0);
  const z = easeOut(clamp(lt / .25)); const wp = v3(-6.98, 5.3, -3.4);
  look(V(v3(3.5, 4.4, 1.0), v3(-3.2, 5.0, -2.4), z).add(shake(t, .02 * (1 - u), 3)), wp, lerp(44, 34, z)); fx.flash = lt < .07 ? .3 : 0;
});
SL('whois', (t, u, lt) => {
  setScene(street); famWindowsNight(t, 4); street.famWin[4].material.color.set('#b8c8e8'); street.famSil[4].visible = true;
  const eo = ss(.8, 1.2, lt); street.famSil[4].material.map = eo > .3 ? silCapEyesTex : silCapTex; eyes[0].position.set(3.4, 5.86, 4.08); eyes[0].scale.setScalar(.5); eyes[0].material.opacity = 0;
  look(V(v3(-3.2, 5.1, -2.4), v3(-4.0, 5.45, -3.1), easeInOut(u)), v3(-6.98, 5.5, -3.4), 30);
});
SL('tonight', (t, u, lt) => {
  setScene(street); const h = street.houses[9]; const ws = h.userData.windows;
  const off = Math.floor(clamp((lt - .6) / 2.2) * (ws.length + .99));
  ws.forEach((w, i) => { const on = i >= off; w.material.emissiveIntensity = on ? 1.6 : 0; w.material.color.set(on ? '#ffcf7a' : '#10141c'); });
  const hp = h.position; look(V(v3(1.0, 2.4, -6.5), v3(-1.5, 3.0, -4.0), easeInOut(u)), v3(7, 3.4, -10.5), 44);
});
S(tl.end + .3, END + .01, (t, u) => {
  setScene(house); house.setTime(11, 59, 0); couch(t);
  const lt = t - tl.end - .3;
  if (lt < 1.3) { const f = house.clock.position; look(v3(f.x - 2.4, f.y, f.z + .05), f, 34); fx.texts.push({ text: '11:59', x: .5, y: .2, size: 120, color: '#ff4a4a', a: clamp(lt * 4) }); }
  else fx.black = 1;
});

window.renderFrame = (t, type = 'image/jpeg') => {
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

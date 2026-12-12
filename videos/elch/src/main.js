import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, noise1 } from './lib.js';
import { buildWorld } from './world.js';
import { drawOverlay, initOverlay } from './overlay.js';

const Q = new URLSearchParams(location.search);
const WD = +Q.get('w') || 1080, HT = +Q.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(WD, HT);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(40, WD / HT, .02, 800);
const W = buildWorld(renderer);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(W.scene, cam)); composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = WD; out.height = HT; document.body.appendChild(out);
const ctx = out.getContext('2d');
await document.fonts.load('800 40px Mont');
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(WD, HT, tl);
const L = tl.lines, CARDS = tl.cards;
const Wd = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const FOLLOW = +(tl.end + .05).toFixed(2), END = +(FOLLOW + 2.2).toFixed(2); window.END = END;

function look(pos, target, fov = 40) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
const V = (a, b, u) => a.clone().lerp(b, u);
const bounce = (u) => { u = clamp(u); return u < .7 ? easeIn(u / .7) : 1 - Math.sin((u - .7) / .3 * Math.PI) * .1 * (1 - (u - .7) / .3); };
const fx = {};
const M = W.man, SPOT = v3(.15, 0, 1.55);           // where the toast lands
const hand = (i) => { M.root.updateMatrixWorld(true); return M.handWorld(i); };

function resetAll() {
  Object.assign(fx, { red: 0, black: 0, follow: null });
  M.root.visible = true; M.root.position.set(0, 0, 1.0); M.root.rotation.set(0, 0, 0); M.pose(); M.setExpr('neutral');
  for (const k of ['toast1', 'toast2', 'carpet', 'carpetRoll', 'glasses', 'phone', 'plant', 'lamp', 'raccoon', 'pigeon', 'moose']) W[k].visible = false;
  W.toast1.rotation.set(0, 0, 0); W.toast2.rotation.set(0, 0, 0); W.carpet.scale.set(1, 1, 1); W.glasses.scale.setScalar(1);
  W.moose.userData.glasses.visible = false; if (W.moose.userData.glasses.parent !== W.moose.userData.head) W.moose.userData.head.add(W.moose.userData.glasses);
  W.moose.userData.neck.rotation.x = 0; W.moose.userData.legs.forEach((l, i) => { l.rotation.x = 0; l.position.y = .6; });
  W.boxes.forEach(b => b.visible = false);
}
// toast on the floor, jam side down (+ optional second slice on top)
function floorToasts(two = false) { W.toast1.visible = true; W.toast1.position.copy(SPOT).add(v3(0, .012, 0)); W.toast1.rotation.set(Math.PI, 0, .2); if (two) { W.toast2.visible = true; W.toast2.position.copy(SPOT).add(v3(0, .035, 0)); W.toast2.rotation.set(0, .5, 0); } }
function raccoonAt(t, x, z, ry) { const r = W.raccoon; r.visible = true; r.position.set(x, 0, z); r.rotation.y = ry; r.userData.head.rotation.x = .25 + Math.sin(t * 18) * .08; r.userData.tail.rotation.y = Math.sin(t * 3) * .3; }
function mooseAt(t, x, z, ry, walk = 0) { const m = W.moose; m.visible = true; m.position.set(x, 0, z); m.rotation.y = ry; m.userData.legs.forEach((l, i) => { l.rotation.x = walk ? Math.sin(t * 6 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * .3 : 0; }); }
W.boxes = [0, 1, 2].map(() => { const b = W.makeBox(); W.scene.add(b); return b; });

const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });

// ---------------------------------------------------------------- 1. toast falls (0 – 2.5)
S(0, Wd('toast', 4), (t, u) => {                 // mid shot, deadpan, holding toast
  M.pose({ armR: [-1.1, -.15, -.9] }); const h = hand(1); W.toast1.visible = true; W.toast1.position.copy(h).add(v3(-.02, .05, .06)); W.toast1.rotation.set(-.3, 0, .2);
  look(V(v3(.1, 1.5, 3.0), v3(.08, 1.48, 2.8), u), v3(0, 1.3, 1.0), 34);
});
S(Wd('toast', 4), L.carpet, (t, u, lt) => {      // low close-up: it falls jam side down
  const fallT = Wd('toast', 7) - .25; const q = clamp((t - fallT) / .3);
  M.pose({ armR: [-1.1, -.15, -.9] }); const h = hand(1);
  W.toast1.visible = true;
  if (t < fallT) { W.toast1.position.copy(h).add(v3(-.02, .05, .06)); W.toast1.rotation.set(-.3, 0, .2); }
  else { W.toast1.position.copy(h).add(v3(-.02, .05, .06)).lerp(SPOT.clone().add(v3(0, .012, 0)), easeIn(q)); W.toast1.rotation.set(-.3 + q * (Math.PI + .3), 0, .2); }
  look(V(v3(.7, 1.05, 4.3), v3(.65, 1.0, 4.1), u), v3(.1, .9, 1.2), 44);
});
// ---------------------------------------------------------------- 2. most people buy a new carpet (2.5 – 4.9)
S(L.carpet, Wd('carpet', 5), (t, u, lt) => {     // carrying a rolled carpet through the yard
  floorToasts();
  M.root.position.set(lerp(-2.2, .2, u), 0, 1.3); M.root.rotation.y = Math.PI / 2; M.pose({ walk: t * 7, armL: [-2.6, .2, -.9], armR: [-2.6, -.2, -.9] });
  W.carpetRoll.visible = true; W.carpetRoll.position.set(M.root.position.x, 1.98, 1.3); W.carpetRoll.rotation.set(0, 0, Math.PI / 2);
  look(v3(.2, 1.2, 5.4), v3(-.4, 1.0, 1.2), 40);
});
S(Wd('carpet', 5), L.error, (t, u, lt) => {      // new carpet rolls out over the toast
  floorToasts(); W.carpet.visible = true; const k = easeOut(clamp(lt / .6)); W.carpet.scale.set(1, Math.max(.01, k), 1); W.carpet.position.set(.1, .006, .95 + .65 * k);
  W.carpetRoll.visible = k < 1; W.carpetRoll.position.set(.1, .13, .3 + 1.3 * k); W.carpetRoll.rotation.set(0, 0, Math.PI / 2);
  M.root.position.set(-.9, 0, .6); M.root.rotation.y = .5; M.pose({ armL: [-.2, .1, -.2], armR: [-.2, -.1, -.2] });
  look(V(v3(.3, 2.6, 4.2), v3(.25, 2.4, 3.9), u), v3(0, .2, 1.3), 40);
});
// ---------------------------------------------------------------- 3. that is a mistake (red, arms crossed)
S(L.error, L.sorry, (t, u, lt) => {
  floorToasts(); M.pose({ armL: [-1.25, .75, -.35], armR: [-1.25, -.75, -.35] }); M.setExpr('frown');
  look(V(v3(0, 1.55, 3.4), v3(0, 1.55, 3.2), u), v3(0, 1.4, 1.0), 38);
  fx.red = ss(0, .12, lt);
});
// ---------------------------------------------------------------- 4. second slice on top, as an apology
S(L.sorry, Wd('sorry', 5), (t, u, lt) => {       // hands put the second slice on top
  floorToasts(); M.root.position.set(.15, 0, 1.1); M.pose({ bow: 1.05, armR: [-1.0, -.1, -.6], armL: [-.3, .1, -.2], legL: -.2, legR: -.2, kneeL: .3, kneeR: .3 });
  const q = easeInOut(clamp(lt / .9)); W.toast2.visible = true; W.toast2.position.copy(SPOT).add(v3(.05 * (1 - q), .035 + (1 - q) * .45, -.1 * (1 - q))); W.toast2.rotation.set(0, .5 * q, 0);
  look(V(v3(.8, .9, 2.7), v3(.75, .85, 2.6), u), v3(.15, .25, 1.45), 42);
});
S(Wd('sorry', 5), L.raccoon, (t, u, lt) => {     // deep bow to the toast
  floorToasts(true); M.root.position.set(.15, 0, .85); M.pose({ bow: .55 * ss(0, .35, lt) }); M.setExpr('closed');
  look(V(v3(2.6, 1.1, 1.9), v3(2.5, 1.05, 1.85), u), v3(.1, .8, 1.2), 40);
});
// ---------------------------------------------------------------- 5. the smell attracts a raccoon
S(L.raccoon, L.pigeon, (t, u, lt) => {
  floorToasts(true); M.root.position.set(-.6, 0, .55); M.root.rotation.y = .4;
  raccoonAt(t, lerp(1.6, .55, easeOut(clamp(lt / 1.2))), 1.65, -Math.PI / 2 - .1); W.raccoon.userData.legs.forEach((l, i) => l.position.y = .08 + Math.max(0, Math.sin(t * 14 + i * 1.6)) * .03 * (lt < 1.2 ? 1 : 0));
  look(V(v3(.6, 1.0, 5.0), v3(.55, .95, 4.8), u), v3(.35, .3, 1.55), 40);
});
// ---------------------------------------------------------------- 6. the raccoon attracts a pigeon
S(L.pigeon, L.moose, (t, u, lt) => {
  floorToasts(true); raccoonAt(t, .55, 1.65, -Math.PI / 2 - .1);
  const p = W.pigeon; p.visible = true; const q = clamp(lt / .8); const top = v3(.55, .5, 1.65);
  p.position.copy(top.clone().add(v3(.8 * (1 - q), 1.4 * (1 - easeOut(q)), .3 * (1 - q)))); p.rotation.y = -Math.PI / 2;
  p.userData.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * (q < 1 ? Math.sin(t * 40) * .9 : .05));
  look(V(v3(1.0, 1.05, 4.6), v3(.95, 1.0, 4.4), u), v3(.55, .45, 1.6), 40);
});
// ---------------------------------------------------------------- 7. the pigeon attracts a moose looking for its glasses
S(L.moose, Wd('moose', 6), (t, u, lt) => {       // the moose walks in (wide)
  floorToasts(true); raccoonAt(t, .55, 1.65, -Math.PI / 2 - .1); W.pigeon.visible = true; W.pigeon.position.set(.55, .5, 1.65); W.pigeon.rotation.y = -Math.PI / 2; W.pigeon.userData.wings.forEach(w => w.rotation.z = 0);
  M.root.position.set(-.7, 0, .7); M.root.rotation.y = .5;
  mooseAt(t, lerp(5, 2.2, easeOut(clamp(lt / 1.4))), 1.2, -Math.PI / 2, lt < 1.4);
  look(V(v3(.4, 1.6, 7.2), v3(.35, 1.55, 6.9), u), v3(.6, 1.0, 1.3), 40);
});
S(Wd('moose', 6), L.give, (t, u, lt) => {        // squinting, searching for its glasses
  mooseAt(t, 2.0, 1.2, -Math.PI / 2 - .2); W.moose.userData.neck.rotation.x = .35 + Math.sin(t * 2.5) * .12;
  W.moose.userData.head.rotation.y = Math.sin(t * 1.7) * .3;
  W.glasses.visible = true; W.glasses.position.set(.35, .03, 1.95); W.glasses.scale.setScalar(2.2); M.root.visible = false;
  floorToasts(true);
  look(V(v3(-1.5, 2.0, 4.4), v3(-1.4, 1.95, 4.2), u), v3(.5, 1.2, 1.5), 42);
});
// ---------------------------------------------------------------- 8. give the moose the toast
S(L.give, L.favor, (t, u, lt) => {
  mooseAt(t, 1.55, 1.2, -Math.PI / 2 - .25); W.moose.userData.neck.rotation.x = .55;
  M.root.position.set(-.1, 0, 1.35); M.root.rotation.y = Math.PI / 2 - .2; const reach = easeInOut(clamp(lt / .6)); M.pose({ armR: [-1.4 * reach - .1, -.1, -.3] });
  const h = hand(1); W.toast1.visible = true; W.toast1.position.copy(h).add(v3(.03, .04, 0)); W.toast1.rotation.set(0, 0, 0);
  W.toast2.visible = true; W.toast2.position.copy(SPOT).add(v3(0, .012, 0)); W.toast2.rotation.set(Math.PI, 0, 0);
  look(V(v3(.4, 1.6, 6.2), v3(.38, 1.58, 6.0), u), v3(.45, 1.45, 1.3), 40);
});
// ---------------------------------------------------------------- 9. now he owes you a favour (handshake)
S(L.favor, Wd('favor', 3), (t, u, lt) => {       // close: deadpan
  M.root.position.set(-.1, 0, 1.35); M.root.rotation.y = Math.PI / 2 - .2; M.pose({ armR: [-1.2, -.1, -.2], yaw: -.15 });
  mooseAt(t, 1.55, 1.2, -Math.PI / 2 - .25); W.moose.userData.neck.rotation.x = .4 + Math.abs(Math.sin(t * 10)) * .05;
  W.moose.userData.legs[0].rotation.x = -1.0; W.moose.userData.legs[0].position.y = .85;
  look(V(v3(1.5, 1.7, 3.6), v3(1.45, 1.68, 3.45), u), v3(.15, 1.6, 1.3), 42);
});
S(Wd('favor', 3), L.move, (t, u, lt) => {        // handshake, side view
  M.root.position.set(-.1, 0, 1.35); M.root.rotation.y = Math.PI / 2 - .2; const shake = Math.sin(t * 16) * .12; M.pose({ armR: [-1.2 + shake, -.1, -.2] });
  mooseAt(t, 1.55, 1.2, -Math.PI / 2 - .25); W.moose.userData.neck.rotation.x = .3;
  W.moose.userData.legs[0].rotation.x = -1.1 - shake; W.moose.userData.legs[0].position.y = .85;
  look(V(v3(.6, 1.75, 6.8), v3(.55, 1.73, 6.6), u), v3(.6, 1.55, 1.2), 42);
});
// ---------------------------------------------------------------- 10. call him when you move house
S(L.move, Wd('move', 3), (t, u, lt) => {         // phone to the ear
  M.pose({ armR: [-.3, .95, -2.35] }); M.root.updateMatrixWorld(true); W.phone.visible = true; W.phone.position.copy(M.head.localToWorld(v3(.125, .06, .02))); W.phone.rotation.set(0, Math.PI / 2, -.15);
  look(V(v3(.15, 1.6, 3.2), v3(.15, 1.6, 3.05), u), v3(0, 1.48, 1.0), 38);
});
S(Wd('move', 3), FOLLOW, (t, u, lt) => {         // the moose carries the moving boxes
  const x = lerp(-1.8, 1.6, u);
  mooseAt(t, x, 1.0, Math.PI / 2, 1);
  const ant = (i) => { W.moose.updateMatrixWorld(true); return W.moose.userData.head.localToWorld(v3(0, .55 + i * .38, .05)); };
  W.boxes.forEach((b, i) => { b.visible = true; b.position.copy(ant(i)); b.rotation.set(0, Math.PI / 2 + (i - 1) * .12, 0); });
  W.lamp.visible = true; W.lamp.position.copy(ant(3)).add(v3(0, -.05, 0));
  M.root.position.set(x - 1.4, 0, 1.25); M.root.rotation.y = Math.PI / 2; M.pose({ walk: t * 7, armL: [-1.1, .1, -1.0], armR: [-1.1, -.1, -1.0] });
  W.plant.visible = true; W.plant.position.copy(hand(0)).lerp(hand(1), .5).add(v3(.15, -.05, 0));
  look(v3(.1, 2.0, 10.5), v3(0, 1.9, 1.0), 40);
});
// ---------------------------------------------------------------- 11. follow screen
let avatar = null;
S(FOLLOW, END + .01, (t, u, lt) => {
  fx.follow = { u, finger: (lt - .25) / .55, tap: clamp((lt - .85) / .5) };
  fx.black = ss(END - .25, END, t);
});
function makeAvatar() {
  resetAll(); M.pose(); look(v3(0, 1.82, 1.8), v3(0, 1.8, 1.0), 24);
  composer.render(); const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d');
  const src = renderer.domElement; const s = src.width * .62; g.drawImage(src, (src.width - s) / 2, (src.height - s) / 2 + src.height * .045, s, s, 0, 0, 400, 400); return c;
}

window.renderFrame = (t, type = 'image/jpeg') => {
  resetAll();
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)), t - s.t0);
  if (!fx.follow) composer.render();
  fx.avatar = avatar;
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .92).split(',')[1];
};
window.shotMids = () => shots.map(s => ((s.t0 + s.t1) / 2).toFixed(2)).join(',');
avatar = makeAvatar();
for (const s of shots) { resetAll(); s.fn(s.t0 + .01, 0, .01); if (!fx.follow) composer.render(); }
window.W = W; window.ready = true;

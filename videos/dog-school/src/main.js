import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh, smokeTex } from './lib.js';
import { makeChar, townsperson } from './chars.js';
import { buildTown, buildBedroom, buildClassroom, glow } from './sets.js';
import { makeDog, BISCUIT, POODLE, DOG_VARIANTS } from './dogs.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(46, W / H, .05, 900);
// multisampled render target so the post-processed image keeps smooth edges
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .25, .4, .92));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildTown(), home = buildBedroom(), school = buildClassroom();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const CE = (id, n = 0) => CARDS.filter(c => c.id === id)[n].end;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };
[town.boy, town.rich, ...town.people].forEach(c => c.root.visible = false); [town.tv, town.car, town.sneakers].forEach(o => o.visible = false);
home.boy.root.visible = false; home.jar.visible = false; home.cal.visible = false;
town.sun.shadow.mapSize.set(4096, 4096);

// ---------------- cast
const LEO = { skin: '#f2c49b', shirt: '#f4a261', sleeve: '#f4a261', pants: '#2b6cb0', shorts: true, shoes: '#e63946', hair: '#5a3a22', hairStyle: 'short', iris: '#4a2c1a', freckles: true, blush: true, scale: .86, noMoney: true };
const HIGGINS = { skin: '#f2cfb4', shirt: '#4f9a6a', sleeve: '#4f9a6a', pants: '#5a4a6a', shoes: '#4a2a1a', hair: '#c8c8d0', hairStyle: 'bun', iris: '#3a5a7a', glasses: true, noMoney: true, scale: .95 };
const leo = makeChar(LEO); town.scene.add(leo.root);
const leoH = makeChar(LEO); home.scene.add(leoH.root);
const higgins = makeChar(HIGGINS); school.scene.add(higgins.root);
const pointer = mesh(new THREE.CylinderGeometry(.025, .025, 1.3, 8), mat('#6a4020'), 0, -1.2, .5); pointer.rotation.x = 1.2; higgins.arms[1].add(pointer);
const biscuit = makeDog(BISCUIT); town.scene.add(biscuit.root);
const biscuitH = makeDog(BISCUIT); home.scene.add(biscuitH.root);
const biscuitS = makeDog(BISCUIT); school.scene.add(biscuitS.root);
const poodle = makeDog(POODLE); town.scene.add(poodle.root);
const pack = []; for (let i = 0; i < 44; i++) { const d = makeDog({ ...DOG_VARIANTS[i % DOG_VARIANTS.length], size: DOG_VARIANTS[i % DOG_VARIANTS.length].size * (.9 + (i % 5) * .05) }); d.seed = i; town.scene.add(d.root); pack.push(d); }
const pupils = school.deskPos.map(([x, z], i) => { if (i === 7) return biscuitS; const d = makeDog({ ...DOG_VARIANTS[i % DOG_VARIANTS.length], size: .85 }); school.scene.add(d.root); return d; });
const owners = [0, 1, 2, 3, 4, 5].map(i => { const p = townsperson(i + 70, { noMoney: true }); town.scene.add(p.root); return p; });
const allChars = [leo, leoH, higgins, ...owners];
const allDogs = [biscuit, biscuitH, poodle, ...pack, ...pupils.filter(d => d !== biscuitS), biscuitS];
// props
const book = mesh(rbox(.5, .35, .08, .02), mat('#e63946'), 0, 1.25, .75); const pencil = mesh(new THREE.CylinderGeometry(.04, .04, .6, 8), mat('#ffd23f'), 0, 1.1, .9); pencil.rotation.x = Math.PI / 2;
const puffTex = smokeTex(); const puffs = []; for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, color: '#ffffff' })); s.visible = false; town.scene.add(s); puffs.push(s); }
const homePuff = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); home.scene.add(homePuff);
const stool = new THREE.Group(); stool.position.set(3.3, 0, -2.8); home.scene.add(stool); stool.add(new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .1, 16), mat('#e76f51'))); stool.children[0].position.y = .58; for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .58, 6), mat('#6a4020')); const a = i * 2.1; l.position.set(Math.cos(a) * .3, .29, Math.sin(a) * .3); stool.add(l); }
function box(a, b, c) { return new THREE.BoxGeometry(a, b, c); }

// ---------------- helpers
function look(pos, target, fov = 46, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
const place = (o, x, z, rotY, y = 0) => { o.root.visible = true; o.root.position.set(x, y, z); o.root.rotation.set(0, rotY, 0); };
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll() {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .18, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, report: null, sheet: null, message: 0, msgLines: 1, white: 0 });
  allChars.forEach(c => { c.root.visible = false; c.pose({}); c.money.visible = false; }); allDogs.forEach(d => { d.root.visible = false; d.pose({}); d.pack.visible = false; d.root.scale.setScalar(d.cfg.size); });
  puffs.forEach(p => p.visible = false); homePuff.visible = false; town.rain.visible = false; book.removeFromParent(); pencil.removeFromParent();
  home.door.rotation.y = 0; home.deskLamp.intensity = 0; home.hemi.color.set('#fff6e8'); home.hemi.intensity = 1.3; home.sunL.color.set('#fff3d6'); home.win.material.color.set('#9fdcff');
}
function birds(t) { town.birds.forEach((b, i) => { const a = t * .3 + i * 1.1; b.position.set(Math.sin(a) * 30, 22 + i, Math.cos(a) * 30 + 10); b.rotation.set(0, -a, Math.sin(t * 12 + i) * .5); }); }
function runDog(d, x, z, dir, t, speed = 1) { place(d, x, z, dir); d.pose({ run: 1, phase: t * 13 * speed + d.cfg.size * 3, t, wag: 14, earUp: .3, tailUp: .3 }); d.setExpr('happy'); }
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => { birds(t); fn(t, u, t - L[id]); });
// yard spots in front of the houses (both sides of the street)
const yards = []; for (let i = 0; i < 14; i++) { const side = i % 2 ? 1 : -1; yards.push([side * (4.6 + (i % 3) * .3), 1.5 + (i >> 1) * 2.3, side > 0 ? -Math.PI / 2 + .5 : Math.PI / 2 - .5]); }
function poof(list, t0, t, at) { list.forEach((p, i) => { if (i >= puffs.length) return; const k = (t - t0) / .7; const s = puffs[i]; s.visible = k > 0 && k < 1; s.position.set(at[i][0], .8 + k * .6, at[i][1]); s.scale.setScalar(.8 + k * 2.2); s.material.opacity = (1 - k) * .9; }); }

// ---------------- shots
SL('hook', (t, u, lt) => {
  setScene(town); const tc = C('hook', 1);
  pack.slice(0, 14).forEach((d, i) => { const [x, z, r] = yards[i % yards.length]; const gone = t > tc + .25 + (i % 6) * .06; if (!gone) { place(d, x + Math.sin(i) * .6, z + Math.cos(i) * .8, r + Math.sin(t + i) * .4); d.pose({ t, wag: 8, sit: i % 3 === 0 ? 1 : 0, earUp: .1 }); d.setExpr('happy'); } });
  owners.slice(0, 4).forEach((p, i) => { const [x, z] = yards[(i * 3) % yards.length]; place(p, x + (x > 0 ? 1.2 : -1.2), z - 1.5, x > 0 ? -Math.PI / 2 : Math.PI / 2); p.setExpr(t > tc + .4 ? 'shocked' : 'happy'); p.pose(t > tc + .4 ? { armL: -.4, armR: -.4, armLz: -1, armRz: 1 } : {}); });
  poof(pack.slice(0, 12), tc + .25, t, pack.slice(0, 12).map((d, i) => { const [x, z] = yards[i % yards.length]; return [x + Math.sin(i) * .6, z + Math.cos(i) * .8]; }));
  const e = easeOut(clamp(lt / 3)); look(V(v3(0, 24, 40), v3(0, 6.0, 19), e), V(v3(0, 0, 4), v3(0, 1.0, 5), e), 48);
  fx.texts.push({ text: t < tc + .2 ? '7:59' : '8:00', x: .5, y: .17, size: 120, color: t < tc + .2 ? '#ffffff' : '#ffd23f', s: t > tc + .2 && t < tc + .4 ? 1.15 : 1 });
});
SL('hour', (t, u, lt) => {
  setScene(town); owners.slice(0, 4).forEach((p, i) => { const [x, z] = yards[(i * 3) % yards.length]; place(p, x + (x > 0 ? 1.2 : -1.2), z - 1.5, x > 0 ? -Math.PI / 2 : Math.PI / 2); p.setExpr('shocked'); p.pose({ armL: -.4, armR: -.4, armLz: -1, armRz: 1 }); });
  look(v3(0, 6.0, 19), v3(0, 1.0, 5), 48);
  fx.texts.push({ text: '⏱ 1 HOUR', x: .5, y: .17, size: 100, color: '#ffd23f', s: easeOut(clamp(lt / .2)) });
});
SL('back', (t, u, lt) => {
  setScene(town); const t1 = C('back', 1), t2 = C('back', 2);
  if (t < t1) { pack.slice(0, 10).forEach((d, i) => { const [x, z, r] = yards[i % yards.length]; const k = clamp((t - L.back) / 1.0 - i * .03); runDog(d, x * k + (1 - k) * 0, z + (1 - k) * 18, Math.PI, t); }); look(v3(9, 6, 24), v3(0, 1, 6), 46); }
  else if (t < t2) { const d = pack[4]; place(d, -6.2, 2.5, Math.PI / 2 + .4); d.pose({ sit: 1, t, wag: 6, wagAmt: .7 }); d.setExpr('sleepy'); place(owners[0], -7.4, 4.0, Math.PI / 2 + .6); owners[0].setExpr('neutral'); look(v3(-2.2, 2.2, 6.8), v3(-6.4, 1.2, 2.8), 44); fx.texts.push({ text: 'Z z z', x: .38, y: .3, size: 70, color: '#ffffff', a: .8 }); }
  else { owners.slice(0, 3).forEach((p, i) => { place(p, -1.6 + i * 1.6, 6, 0); p.pose({ armL: -.35, armR: -.35, armLz: -1, armRz: 1 }); p.setExpr('shocked'); }); [pack[1], pack[5], pack[9]].forEach((d, i) => { place(d, -1.6 + i * 1.6, 7.3, 0); d.pose({ t, wag: 9, sit: 1 }); d.setExpr('happy'); }); look(v3(0, 2.6, 15), v3(0, 1.8, 6.5), 44);
    for (let i = 0; i < 3; i++) fx.texts.push({ text: '?', x: .3 + i * .2, y: .25, size: 120, color: '#ffd23f', s: easeOut(clamp((t - t2 - i * .12) / .15)) }); }
});
SL('leo', (t, u, lt) => {
  setScene(town); place(leo, -5.4, 0, Math.PI / 2 + .6); leo.pose({ armR: -.4 }); leo.setExpr('happy'); place(biscuit, -4.4, 1.2, Math.PI / 2 + .3); biscuit.pose({ t, wag: 14, wagAmt: .8, sit: 1, earUp: .2 }); biscuit.setExpr('happy');
  const e = easeInOut(u); look(V(v3(1.5, 2.4, 9.5), v3(.2, 2.0, 7.0), e), v3(-5, 1.6, .5), 44);
  fx.texts.push({ text: t < C('leo', 1) ? 'LEO' : 'BISCUIT', x: t < C('leo', 1) ? .4 : .6, y: .2, size: 96, color: '#ffd23f', s: easeOut(clamp((t - (t < C('leo', 1) ? L.leo : C('leo', 1))) / .2)) });
});
SL('follow', (t, u, lt) => {
  setScene(town); place(leo, -5.0, .5, Math.PI / 2 + .3); leo.pose({ lean: .25, armR: -1.2, armRz: .3, pitch: .35 }); leo.setExpr('determined', { lookY: 1 }); place(biscuit, -3.9, 1.4, -Math.PI / 2 - .6); biscuit.pose({ t, wag: 5, sit: 1, yaw: .3 }); biscuit.setExpr('neutral');
  look(v3(1.2, 2.0, 6.4), v3(-4.4, 1.4, .9), 44); fx.texts.push({ text: 'MONDAY', x: .5, y: .17, size: 96, color: '#ffffff', s: easeOut(clamp(lt / .2)) });
});
function homeDay() { setScene(home); }
SL('sat', (t, u, lt) => {
  homeDay(); home.setTime(7, 59); place(biscuitH, 3.9, 1.8, Math.PI / 2); biscuitH.pose({ sit: 1, t, wag: 3, wagAmt: .3, pitch: -.2 }); biscuitH.setExpr('focused');
  place(leoH, -1.0, 2.0, Math.PI / 2 - .2); leoH.setExpr('neutral', { look: 1 }); leoH.pose({ armR: -.3 });
  look(v3(-.6, 2.8, 5.6), v3(3.4, 1.4, 1.4), 46);
});
SL('gone', (t, u, lt) => {
  homeDay(); home.setTime(8, 0); const g = lt > .15; home.door.rotation.y = g ? -1.2 * easeOut(clamp((lt - .15) / .2)) : 0;
  if (!g) { place(biscuitH, 3.9, 1.8, Math.PI / 2); biscuitH.pose({ sit: 1 }); }
  homePuff.visible = g && lt < 1.0; homePuff.position.set(3.9, .9, 1.8); homePuff.scale.setScalar(1 + (lt - .15) * 2.5); homePuff.material.opacity = Math.max(0, .9 - (lt - .15));
  place(leoH, -1.0, 2.0, Math.PI / 2 - .2); leoH.setExpr(g ? 'shocked' : 'neutral'); leoH.pose(g ? { armL: -.5, armR: -.5, armLz: -1, armRz: 1 } : {});
  look(v3(-.6, 2.8, 5.6), v3(3.4, 1.4, 1.4), 46); fx.texts.push({ text: '8:00', x: .5, y: .17, size: 120, color: '#ffd23f', s: lt < .2 ? 1.15 : 1 }); fx.flash = lt > .15 && lt < .22 ? .3 : 0;
});
function stampede(t, z0, spread = 1, x0 = 0) { pack.forEach((d, i) => { const r = rng(i + 3); const lane = (r() - .5) * 6 * spread + x0, z = z0 + ((r() * 40 + t * (6 + r() * 2.5)) % 40) - 20; runDog(d, lane, z, 0, t, 1 + r() * .2); }); }
SL('street', (t, u, lt) => {
  setScene(town); const [t1, t2, t3] = [C('street', 1), C('street', 2), C('street', 3)];
  if (t < t1) { place(leo, -5.2, 2.0, Math.PI / 2); leo.pose({ walk: t * 12, run: true }); leo.setExpr('determined'); look(v3(-2.0, 2.3, 7.5), v3(-5.6, 1.8, 1.5), 44); }
  else { stampede(t, 4); place(leo, -5.6, 6, Math.PI / 2 + .3); leo.setExpr('jaw'); leo.pose({ armL: -.3, armR: -.3 });
    if (t < t3) { const e = easeOut(clamp((t - t1) / 2.2)); look(V(v3(-4, 4, 18), v3(-2, 14, 24), e), v3(0, 0, 0), 48); }
    else look(v3(3.2, 1.7, 21), v3(0, 1.0, 2), 46); }
});
SL('kinds', (t, u, lt) => {
  setScene(town); const tc = C('kinds', 1);
  if (t < tc) { const zz = (lt * 6) % 30 - 10; const big = pack[3], small = pack[5]; runDog(big, -1, zz, 0, t); runDog(small, 1.2, zz + .3, 0, t, 1.4); pack.slice(10, 24).forEach((d, i) => runDog(d, -3 + (i % 4) * 2, zz - 3 - Math.floor(i / 4) * 2, 0, t)); look(v3(4.5, 1.8, zz + 4.5), v3(0, 1.0, zz), 44); }
  else { const zz = ((t - tc) * 5) % 30 - 6; place(poodle, 0, zz, 0); poodle.pose({ run: .7, phase: t * 10, t, wag: 4, wagAmt: .2, pitch: -.25 }); poodle.setExpr('grumpy'); pack.slice(10, 20).forEach((d, i) => runDog(d, -3 + (i % 4) * 2, zz - 3 - Math.floor(i / 4) * 2, 0, t)); look(v3(3.2, 1.6, zz + 3.6), v3(0, 1.2, zz), 40); }
});
SL('route', (t, u, lt) => {
  setScene(town); const [t1, t2] = [C('route', 1), C('route', 2)];
  if (t < t1) { stampede(t, -12, .5, 4.5); look(v3(-4, 3.4, -4), v3(8, 2.5, -13), 46); }
  else if (t < t2) { pack.forEach((d, i) => { const a = (t * .8 + i / pack.length * Math.PI * 2); runDog(d, Math.sin(a) * (5 + (i % 3)), 42 + Math.cos(a) * (5 + (i % 3)), a + Math.PI / 2, t); }); look(v3(0, 9, 58), v3(0, 0, 42), 46); }
  else { town.libDoor.rotation.y = 0; pack.forEach((d, i) => { const r = rng(i + 9); const k = ((t - t2) * 1.6 + r()) % 1; const x = lerp(-2, 7.3, k), z = 12 + (r() - .5) * 2.5 * (1 - k); runDog(d, x, z, Math.PI / 2, t); d.root.visible = k < .97; }); look(v3(-3, 3.2, 22), v3(5.5, 2.4, 12), 44); }
});
SL('closed', (t, u, lt) => {
  setScene(town); const e = easeInOut(u); look(V(v3(-2.5, 2.6, 20), v3(-1, 3.2, 17), e), v3(8, 3.6, 12), 46);
  fx.texts.push({ text: 'CLOSED SINCE 2006', x: .5, y: .17, size: 72, color: '#ffffff', a: clamp(lt * 3) });
});
SL('window', (t, u, lt) => {
  setScene(town); const k = easeInOut(clamp(lt / 1.6)); place(leo, lerp(4.8, 6.0, k), 16.2, Math.PI / 2, lerp(0, 1.1, k)); leo.pose(k < 1 ? { walk: t * 8, armL: -2.4, armR: -2.4 } : { armL: -2.2, armR: -2.2, armLz: .3, armRz: -.3 }); leo.setExpr('determined');
  look(v3(-.5, 3.0, 23), v3(6.6, 2.6, 15.6), 44);
});
SL('believe', (t, u, lt) => {
  setScene(town); place(leo, 6.2, 16.2, Math.PI / 2, 1.1); leo.pose({ armL: -1.2, armR: -1.2, armLz: .2, armRz: -.2, yaw: -1.25 * easeOut(clamp(lt / .35)) }); leo.setExpr('jaw');
  look(v3(6.0, 3.5, 19.8), v3(6.5, 3.2, 16.2), 40);
});
function classroom(t, paws = 0) {
  setScene(school); pupils.forEach((d, i) => { const [x, z] = school.deskPos[i]; place(d, x, z, Math.PI); d.pose({ sit: 1, t, wag: 7 + i, wagAmt: .4, pitch: -.15 }); d.setExpr(i % 4 === 1 ? 'focused' : 'neutral'); if (paws && i % 2 === 0) d.legs[1].rotation.x = -2.4; });
  place(higgins, 1.0, -6.6, 0); higgins.pose({ armR: -1.9, armRz: .4 }); higgins.setExpr('happy');
}
SL('desks', (t, u, lt) => { classroom(t); const e = easeInOut(u); look(V(v3(8.0, 7.0, 7.2), v3(6.8, 6.2, 6.2), e), v3(-.5, 1.0, -2.5), 50); });
SL('higgins', (t, u, lt) => { classroom(t); if (t < C('higgins', 1)) look(v3(-1.8, 3.2, -.4), v3(.6, 2.4, -6.6), 42); else { const f = higgins.head.localToWorld(v3(0, .44, 0)); look(v3(-.2, 3.0, -2.4), f.clone().add(v3(0, -.5, 0)), 40); } });
SL('teaching', (t, u, lt) => { classroom(t, 1); look(v3(0, 4.6, 8.5), v3(0, 1.6, -3), 48); });
SL('subjects', (t, u, lt) => {
  classroom(t); const i = Math.min(2, Math.floor(lt / ((nextOf('subjects') - L.subjects) / 3)));
  const d = pupils[[2, 6, 11][i]]; if (i === 0) d.head.add(book); if (i === 1) d.legs[1].add(pencil);
  const p = d.root.position; d.setExpr(i === 2 ? 'shock' : 'focused');
  if (i < 2) look(v3(p.x + 1.8, 2.6, p.z - 3.4), v3(p.x, 1.3, p.z), 40); else look(v3(-1.5, 3.2, -1.4), v3(-.5, 3.4, -7.9), 46);
});
SL('bored', (t, u, lt) => { classroom(t); higgins.pose({ armL: -.3, armR: -.3, armLz: -1, armRz: 1 }); higgins.setExpr('laugh'); look(v3(-2.2, 2.8, -1.6), v3(1, 2.2, -6.6), 42); });
SL('saw', (t, u, lt) => {
  classroom(t); const k = easeInOut(clamp(lt / .8)); biscuitS.pose({ sit: 1, t, yaw: -k * 1.4 }); biscuitS.setExpr(k > .9 ? 'shock' : 'neutral');
  const p = biscuitS.root.position; look(v3(p.x - 2.2, 2.4, p.z + 1.8), v3(p.x + .3, 1.3, p.z), 44);
  fx.texts.push({ text: '!', x: .58, y: .3, size: 140, color: '#ff4a4a', a: k > .9 ? 1 : 0 });
});
SL('embarrassed', (t, u, lt) => {
  classroom(t); biscuitS.pose({ sit: 1, t, yaw: -1.4, pitch: .25, wagAmt: 0 }); biscuitS.ears.forEach((e, i) => e.rotation.z = (i ? 1 : -1) * .5); biscuitS.setExpr('embarrassed');
  const p = biscuitS.root.position; look(v3(p.x + 2.6, 1.9, p.z - .6), v3(p.x, 1.3, p.z), 40);
});
function homeEvening() { setScene(home); home.hemi.color.set('#ffd8a8'); home.hemi.intensity = 1.0; home.sunL.color.set('#ff9a50'); home.win.material.color.set('#ff9a5a'); home.deskLamp.intensity = 6; home.setTime(6, 30); }
SL('backpack', (t, u, lt) => {
  homeEvening(); home.door.rotation.y = -1.2; const k = clamp(lt / 1.4); place(biscuitH, lerp(4.4, 1.8, k), 1.8, -Math.PI / 2); biscuitH.pack.visible = true; biscuitH.pose(k < 1 ? { run: .5, phase: t * 9, t, wag: 8 } : { t, wag: 8, sit: 1 }); biscuitH.setExpr('happy');
  place(leoH, -.6, 1.4, Math.PI / 2 + .3); leoH.setExpr('shocked'); look(v3(-2.6, 4.0, 7.4), v3(1.6, 1.4, 1.2), 46);
});
SL('report', (t, u, lt) => {
  homeEvening(); place(biscuitH, 1.2, 1.8, -Math.PI / 2); biscuitH.pack.visible = true; biscuitH.pose({ t, wag: 6, sit: 1 }); biscuitH.setExpr('neutral');
  place(leoH, -.2, 1.6, Math.PI / 2 + .2); leoH.pose({ armL: -1.3, armR: -1.3, pitch: .3 }); leoH.setExpr('neutral', { lookY: 1 }); look(v3(-2.8, 4.2, 7.4), v3(.6, 1.4, 1.4), 46);
  fx.report = { n: 0, a: easeOut(clamp((lt - .3) / .3)), s: .85 + .15 * easeOut(clamp((lt - .3) / .3)), y: .12 };
});
SL('grades', (t, u, lt) => {
  homeEvening(); place(biscuitH, 1.2, 1.8, -Math.PI / 2); biscuitH.pose({ t, wag: 6, sit: 1, pitch: t > C('grades', 2) ? .3 : 0 }); biscuitH.setExpr(t > C('grades', 2) ? 'embarrassed' : 'happy');
  place(leoH, -.2, 1.6, Math.PI / 2 + .2); leoH.pose({ armL: -1.3, armR: -1.3, pitch: .3 }); leoH.setExpr(t > C('grades', 2) ? 'shocked' : 'happy', { lookY: 1 }); look(v3(-2.8, 4.2, 7.4), v3(.6, 1.4, 1.4), 46);
  const n = t < C('grades', 1) ? 1 : t < C('grades', 2) ? 2 : 3; fx.report = { n, stamp: clamp((t - C('grades', 2) - .25) / .6), y: .12 };
});
function homework(t) { homeEvening(); place(leoH, 2.0, -2.3, 1.0); place(biscuitH, 3.3, -2.8, 1.3, .6); biscuitH.root.scale.setScalar(.82); }
SL('homework', (t, u, lt) => { homework(t); leoH.pose({ armR: -1.4, armL: -1.2, pitch: .25 }); leoH.setExpr('kind', { lookY: 1 }); biscuitH.pose({ sit: 1, t, wag: 5, pitch: .3 }); biscuitH.setExpr('focused', { glasses: true }); look(v3(5.6, 3.0, -.6), v3(2.6, 1.7, -3.0), 46); });
SL('terrible', (t, u, lt) => { homework(t); leoH.pose({ armR: -2.6, armRz: -.2, pitch: .35 }); leoH.setExpr('sad'); biscuitH.pose({ sit: 1, t, roll: .25, wagAmt: .1 }); biscuitH.setExpr('shock', { glasses: true }); look(v3(5.6, 3.0, -.6), v3(2.6, 1.7, -3.0), 46); fx.texts.push({ text: '?', x: .66, y: .3, size: 120, color: '#ffd23f' }); });
SL('bone', (t, u, lt) => {
  homework(t); const w = clamp((lt - .6) / 1.2); const done = w >= 1;
  leoH.pose(done ? { armR: -2.6, armRz: -.3, pitch: .3 } : { armR: -1.4, armL: -1.2, pitch: .25 }); leoH.setExpr(done ? 'laugh' : 'neutral', { lookY: 1 });
  biscuitH.pose({ sit: 1, t, wag: 16, wagAmt: .9, tailUp: .4, earUp: .3 }); biscuitH.setExpr(done ? 'happy' : 'focused', { glasses: true });
  const e = easeInOut(clamp((lt - 2.6) / 2)); look(V(v3(5.6, 3.0, -.6), v3(4.6, 3.8, 2.6), e), v3(2.6, 1.7, -3.0), 46);
  fx.sheet = { written: w, paw: done, a: easeOut(clamp(lt / .3)), y: .1 };
}, END + .01);

window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001); resetAll();
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)));
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render(); drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) { resetAll(); s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;

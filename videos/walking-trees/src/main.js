import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh, smokeTex } from './lib.js';
import { makeChar, townsperson, CLOCK } from './chars.js';
import { buildTown } from './sets.js';
import { makeTree, makeChainsaw, makeTrophy, makeShovel, makeSapling, makePot, makeStump, makeHole, makeFactory, makeSmoke, makeBanner, makeBunting, buildValley } from './ecoset.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(46, W / H, .1, 2000);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .28, .45, .9));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildTown(), valley = buildValley();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };

// ---------------- town dressing
[town.boy, town.rich, ...town.people].forEach(c => c.root.visible = false); [town.tv, town.car, town.sneakers].forEach(o => o && (o.visible = false));
town.sun.shadow.mapSize.set(4096, 4096);
const factory = makeFactory(); factory.position.set(0, 0, -58); town.scene.add(factory);
const smoke = makeSmoke(town.scene, factory.userData.chimneys.map(p => p.clone().add(factory.position)), 16);
const stage = new THREE.Group(); stage.position.set(0, 0, 33); town.scene.add(stage);
stage.add(mesh(rbox(10, .8, 5, .1), mat('#8a5a3a'), 0, .4, 0)); for (const x of [-4.6, 4.6]) stage.add(mesh(box(.3, 6, .3), mat('#5a3a22'), x, 3, -2.2));
const bannerSaw = makeBanner('CHAINSAW CONTEST', '#d62828'); bannerSaw.position.set(0, 5.6, -2.2); stage.add(bannerSaw);
const bannerPlant = makeBanner('TREE PLANTING CONTEST', '#2e9a48'); bannerPlant.position.set(0, 5.6, -2.15); stage.add(bannerPlant);
makeBunting(town.scene, v3(-7, 6.5, 25), v3(7, 6.5, 25)); makeBunting(town.scene, v3(-7, 6.5, -4), v3(7, 6.5, -4)); makeBunting(town.scene, v3(-7, 6.5, -20), v3(7, 6.5, -20));
const trophy = makeTrophy(); trophy.position.set(2.4, .8, .8); stage.add(trophy);
const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#ffcc33', metalness: .9, roughness: .15 })); puddle.position.set(2.4, .82, .8); stage.add(puddle);
const schoolBanner = makeBanner('NO PAPER = NO SCHOOL!', '#ffd23f', '#1a1a1a', 7, 1.4); schoolBanner.position.set(6.4, 6.2, 12); schoolBanner.rotation.y = -Math.PI / 2; town.scene.add(schoolBanner);
const rewardSign = makeBanner('$1,000,000 FOR ONE TREE', '#1f3a5f', '#ffd23f', 3.4, 1.1);
// litter
{ const r = rng(3); const lm = ['#c8c8c8', '#3a6ad8', '#d84a4a', '#e8d8a0']; for (let i = 0; i < 70; i++) { const m = mesh(rbox(.3 + r() * .3, .2, .25 + r() * .2, .06), mat(lm[i % 4]), (r() - .5) * 13, .1, -40 + r() * 80); m.rotation.y = r() * 3; m.userData.litter = true; town.scene.add(m); } }
const litter = []; town.scene.traverse(o => o.userData && o.userData.litter && litter.push(o));
// town trees (they will walk away)
const SPOTS = []; for (let z = -36; z <= 22; z += 7.2) for (const x of [-6.6, 6.6]) if (!(x < 0 && Math.abs(z) < 5)) SPOTS.push([x, z]);
const trees = SPOTS.map(([x, z], i) => { const tr = makeTree({ size: .85 + (i % 3) * .08, seed: i + 1, crown: ['#4caf50', '#43a047', '#5cb85c'][i % 3] }); tr.root.position.set(x, 0, z); tr.home = v3(x, 0, z); town.scene.add(tr.root); return tr; });
const stumps = SPOTS.map(([x, z]) => { const s = makeStump(.7); s.position.set(x, 0, z); town.scene.add(s); return s; });
const holes = SPOTS.map(([x, z]) => { const h = makeHole(1.3); h.position.set(x, .04, z); town.scene.add(h); return h; });
const oak = makeTree({ size: 2.0, seed: 77, crown: '#3d8b3a', crown2: '#4caf50', bark: '#6a4428' }); oak.root.position.set(9, 0, 44); town.scene.add(oak.root);
const oakStump = makeStump(1.7); oakStump.position.set(9, 0, 44); town.scene.add(oakStump);
const saplings = []; { const r = rng(9); for (let i = 0; i < 22; i++) { const s = makeSapling(1.1 + r() * .5); const [x, z] = SPOTS[i % SPOTS.length]; s.position.set(x + (r() - .5), 0, z + (r() - .5)); town.scene.add(s); saplings.push(s); } }
// walking trees in the valley (circle around the stump)
const ring = []; for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; const tr = makeTree({ size: .9 + (i % 4) * .1, seed: 200 + i, crown: ['#4caf50', '#43a047', '#5cb85c', '#66bb6a'][i % 4] }); tr.ring = a; valley.scene.add(tr.root); ring.push(tr); }
const ivyPot = makePot(); town.scene.add(ivyPot); const potStub = makeStump(.06); potStub.position.y = .43; ivyPot.add(potStub);

// ---------------- cast
const IVY = { skin: '#f3cfb0', shirt: '#ffd23f', sleeve: '#ffd23f', pants: '#3a5a8a', overalls: '#3f8f4f', shoes: '#ffffff', hair: '#7a3e1e', hairStyle: 'pigtails', iris: '#3a8a4a', freckles: true, blush: true, emblem: '#ffffff', emblemBg: '#2e7d32', scale: .82, seed: 7 };
const MAYOR = { skin: '#eebd96', shirt: '#2a2d3a', sleeve: '#2a2d3a', pants: '#23252f', shoes: '#111', hair: '#8a8a92', hairStyle: 'short', iris: '#3a2a1a', tie: '#d62828', lapels: '#22242e', mustache: true, scale: 1.0, seed: 3 };
const ivy = makeChar(IVY); town.scene.add(ivy.root);
const ivyV = makeChar(IVY); valley.scene.add(ivyV.root);
const mayor = makeChar(MAYOR); town.scene.add(mayor.root);
mayor.head.add(mesh(new THREE.CylinderGeometry(.42, .42, .7, 20), mat('#151515'), 0, 1.25, 0)); mayor.head.add(mesh(new THREE.CylinderGeometry(.62, .62, .06, 24), mat('#151515'), 0, .92, 0)); mayor.head.add(mesh(new THREE.CylinderGeometry(.43, .43, .12, 20), mat('#d62828'), 0, 1.0, 0));
const folks = Array.from({ length: 10 }, (_, i) => { const p = townsperson(i + 500, { scale: i < 3 ? .72 : 1, noMoney: true }); town.scene.add(p.root); return p; });
const all = [ivy, ivyV, mayor, ...folks];
// props in hands
const saws = folks.slice(3, 7).map(p => { const s = makeChainsaw(); s.position.set(0, -1.05, .55); s.rotation.x = .2; p.arms[1].add(s); return s; });
const goldSaw = makeChainsaw(true); goldSaw.position.set(0, -1.05, .55); mayor.arms[1].add(goldSaw);
const goldShovel = makeShovel(true); goldShovel.position.set(0, -1.0, .4); goldShovel.rotation.x = .3; mayor.arms[1].add(goldShovel);
const ivyShovel = makeShovel(); ivyShovel.position.set(0, -1.0, .4); ivy.arms[1].add(ivyShovel);
const bag = mesh(rbox(.6, .7, .5, .2), mat('#1a1a1a', { roughness: .4 }), 0, 0, 0); town.scene.add(bag);
const cone = new THREE.Group(); cone.add(mesh(new THREE.ConeGeometry(.16, .45, 12).rotateX(Math.PI), mat('#d9a05b'), 0, 0, 0)); const scoop = mesh(new THREE.SphereGeometry(.2, 16, 12), mat('#ff9ec8', { roughness: .3 }), 0, .3, 0); cone.add(scoop); folks[0].arms[1].add(cone); cone.position.set(0, -1.25, .2);
const drips = Array.from({ length: 6 }, () => { const d = mesh(new THREE.SphereGeometry(.05, 8, 6), mat('#ff9ec8'), 0, 0, 0); town.scene.add(d); return d; });
const binoc = new THREE.Group(); for (const x of [-.12, .12]) binoc.add(mesh(new THREE.CylinderGeometry(.08, .08, .3, 12).rotateX(Math.PI / 2), mat('#222'), x, 0, 0)); folks[6].head.add(binoc); binoc.position.set(0, .5, .6);
rewardSign.position.set(0, .4, .5); mayor.arms[0].add(rewardSign); rewardSign.rotation.x = -Math.PI / 2;
const dust = Array.from({ length: 30 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#c8a878', transparent: true, depthWrite: false })); town.scene.add(s); return s; });

// ---------------- helpers
const LAST = { target: new THREE.Vector3() };
function look(pos, target, fov = 46) { LAST.target.copy(target); cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
function faceFrame(ch) { ch.root.updateMatrixWorld(true); const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceCam = (ch, d = 3.6, side = 0, up = 0, fov = 44) => { d = Math.max(d, 3.4); const f = faceFrame(ch); const sv = v3(-f.n.z, 0, f.n.x); look(f.c.clone().addScaledVector(f.n, d).addScaledVector(sv, side).add(v3(0, up, 0)), f.c.clone().add(v3(0, -.35, 0)), fov); };
const place = (o, x, z, rotY = 0, y = 0) => { o.root.visible = true; o.root.position.set(x, y, z); o.root.rotation.set(0, rotY, 0); };
const faceTo = (o, x, z) => { o.root.rotation.y = Math.atan2(x - o.root.position.x, z - o.root.position.z); };
function setScene(R) { rp.scene = R.scene; }
function mood(m) {
  const S = { smog: ['#d8d0c0', 1.3, 2.6, '#ffe0b8', '#b8b0a0', 40, 160, '#c8c0b0'], day: ['#dff1ff', 1.6, 3.4, '#fff1d6', '#cdeaff', 60, 220, '#ffffff'], night: ['#5a6ab0', .9, .35, '#9ab0ff', '#1a2448', 30, 160, '#3a4878'], hot: ['#ffd8a8', 1.5, 4.2, '#ffb060', '#f0c890', 40, 180, '#ffd0a0'] }[m];
  town.hemi.color.set(S[0]); town.hemi.intensity = S[1]; town.sun.intensity = S[2]; town.sun.color.set(S[3]); town.scene.fog.color.set(S[4]); town.scene.fog.near = S[5]; town.scene.fog.far = S[6]; town.sky.material.color.set(S[7]);
}
const fx = {};
let state = {};
function resetAll(t) {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .22, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, message: 0, msgLines: 1, white: 0, zoom: 0 });
  all.forEach(c => { c.root.visible = false; c.pose({}); c.money.visible = false; });
  mood('smog'); smoke.visible(true); smoke.update(t);
  trees.forEach((tr, i) => { tr.root.visible = true; tr.root.position.copy(tr.home); tr.root.rotation.set(0, Math.PI / 2 * Math.sign(tr.home.x) * -1, 0); tr.pose({ t, faceOn: false }); tr.setHealth(1); });
  stumps.forEach(s => s.visible = false); holes.forEach(h => h.visible = false); saplings.forEach(s => s.visible = false);
  oak.root.visible = true; oak.root.rotation.set(0, -1.2, 0); oak.root.position.set(9, 0, 44); oak.pose({ t, faceOn: false }); oakStump.visible = false;
  litter.forEach(l => l.visible = true); bannerSaw.visible = true; bannerPlant.visible = false; trophy.visible = true; trophy.scale.set(1, 1, 1); puddle.visible = false; schoolBanner.visible = false; rewardSign.visible = false;
  saws.forEach(s => s.visible = false); goldSaw.visible = false; goldShovel.visible = false; ivyShovel.visible = false; bag.visible = false; cone.visible = false; drips.forEach(d => d.visible = false); binoc.visible = false; dust.forEach(d => d.visible = false);
  ivyPot.visible = false; ivyPot.children[2].visible = true; potStub.visible = false; stage.add(trophy); trophy.position.set(2.4, .8, .8); trophy.rotation.set(0, 0, 0); town.birds.forEach(b => b.visible = true);
  ring.forEach(tr => { tr.root.visible = true; tr.pose({ t, faceOn: true }); });
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));
function birds(t) { town.birds.forEach((b, i) => { const a = t * .3 + i * 1.1; b.position.set(Math.sin(a) * 30, 22 + i, Math.cos(a) * 30 + 10); b.rotation.set(0, -a, Math.sin(t * 12 + i) * .5); }); }
function crowd(t, list, cx, cz, rad, faceX, faceZ, expr = 'neutral', pose = {}) { list.forEach((p, i) => { const a = (i / list.length - .5) * 1.6; place(p, cx + Math.sin(a) * rad, cz + Math.cos(a) * rad * .6); faceTo(p, faceX, faceZ); p.pose(typeof pose === 'function' ? pose(i) : pose); p.setExpr(expr); }); }
const gone = () => { trees.forEach(tr => tr.root.visible = false); stumps.forEach(s => s.visible = true); holes.forEach(h => h.visible = true); oak.root.visible = false; oakStump.visible = true; town.birds.forEach(b => b.visible = false); };
const IVY_YARD = v3(-5.2, 0, 2.2);

// ---------------- shots
SL('hook', (t, u, lt) => { setScene(town); birds(t); const e = easeOut(u); look(V(v3(30, 46, 60), v3(16, 20, 36), e), V(v3(0, 4, -20), v3(0, 3, -18), e), 48); });
SL('trash', (t, u, lt) => {
  setScene(town); birds(t);
  if (t < C('trash', 1)) { const p = folks[4]; place(p, 6.2, -10, -Math.PI / 2); const k = clamp((lt - .2) / .9); p.pose({ armR: k < .35 ? -2.6 : -1.0, lean: -.05 }); p.setExpr('smug'); bag.visible = true; bag.position.set(lerp(5.6, -1.5, k), 2.6 + Math.sin(k * Math.PI) * 2.4 - k * 2.4, -10 + k * 1.5); bag.rotation.set(k * 6, k * 3, 0); look(v3(-1, 2.8, -2.5), v3(3, 2.2, -10), 46); }
  else { const e = easeInOut(clamp((t - C('trash', 1)) / 1.8)); look(V(v3(10, 8, -26), v3(14, 14, -30), e), v3(0, 16, -58), 50); }
});
SL('contest', (t, u, lt) => {
  setScene(town); birds(t);
  folks.slice(3, 7).forEach((p, i) => { const tr = trees[i * 2 + 8]; place(p, tr.home.x + (tr.home.x > 0 ? -1.6 : 1.6), tr.home.z + .4); faceTo(p, tr.home.x, tr.home.z); saws[i].visible = true; p.pose({ armR: -1.2 + Math.sin(t * 20 + i) * .06, armL: -1.0, lean: .12 }); p.setExpr('scheme'); const s = dust[i * 6]; });
  dust.slice(0, 24).forEach((d, j) => { const i = Math.floor(j / 6); const tr = trees[i * 2 + 8]; const k = ((t * 1.6 + j * .17) % 1); d.visible = true; d.position.set(tr.home.x + (tr.home.x > 0 ? -.8 : .8) + Math.sin(j) * k * 1.5, .9 + k * 1.4, tr.home.z + .4 + Math.cos(j) * k * 1.5); d.scale.setScalar(.3 + k * 1.0); d.material.opacity = (1 - k) * .7; });
  if (t < C('contest', 1)) look(v3(0, 4.5, 33), v3(0, 1.6, 22), 52);
  else { place(mayor, 0, 33.4, Math.PI, .8); mayor.pose({ armL: -2.7, armR: -.3, armLz: -.2 }); mayor.setExpr('laugh'); trophy.position.set(0, 0, 0); mayor.arms[0].add(trophy); trophy.position.set(0, -1.2, .3); trophy.scale.setScalar(.7); crowd(t, folks.slice(0, 6), 0, 26.5, 4.5, 0, 33, 'laugh', i => ({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8 + i)) * .2 })); look(v3(5.5, 5.2, 18.5), v3(0, 2.4, 31), 46); }
});
function ivyGarden(t) { place(ivy, IVY_YARD.x, IVY_YARD.z, Math.PI / 2 - .4); ivyPot.visible = true; ivyPot.position.set(IVY_YARD.x + 1.1, 0, IVY_YARD.z + .3); }
SL('ivy', (t, u, lt) => {
  setScene(town); birds(t); ivyGarden(t); ivyShovel.visible = true; const dig = Math.sin(t * 6); ivy.pose({ armR: -1.0 + dig * .3, armL: -.8, lean: .2 + dig * .05, pitch: .3 }); ivy.setExpr(t < C('ivy', 1) ? 'happy' : 'kind', { lookY: 1 });
  if (t < C('ivy', 1)) look(v3(-.4, 2.4, 8.4), v3(-4.6, 1.3, 2.2), 44); else faceCam(ivy, 3.6, .8, .3, 44);
  fx.texts.push({ text: 'IVY, 11', x: .5, y: .17, size: 92, color: '#ffd23f', s: easeOut(clamp(lt / .2)) });
});
SL('laughed', (t, u, lt) => {
  setScene(town); birds(t);
  if (t < C('laughed', 1)) { ivyGarden(t); ivy.pose({ pitch: .2 }); ivy.setExpr('sad'); crowd(t, folks.slice(0, 5), -1.5, 4, 3.5, IVY_YARD.x, IVY_YARD.z, 'laugh', i => ({ armR: -1.5, armL: -.3 + Math.sin(t * 10 + i) * .3, y: Math.abs(Math.sin(t * 9 + i)) * .1 })); look(v3(2.5, 3.0, 11), v3(-3, 1.5, 2.8), 46); }
  else { ivyPot.visible = true; ivyPot.position.set(IVY_YARD.x + 1.1, 0, IVY_YARD.z + .3); ivyPot.children[2].visible = false; potStub.visible = true; look(v3(-2.6, 1.7, 4.8), v3(-4.1, .4, 2.5), 40); fx.texts.push({ text: 'NEXT MORNING', x: .5, y: .17, size: 80, color: '#ffffff' }); }
});
SL('oak', (t, u, lt) => {
  setScene(town); birds(t); const c1 = C('oak', 1), c2 = C('oak', 2);
  place(mayor, 6.2, 41.8, .9); goldSaw.visible = true; mayor.pose({ armR: -1.2 + Math.sin(t * 22) * .05, armL: -1.0, lean: .1 }); mayor.setExpr('scheme');
  if (t < c1) { look(v3(1.6, 2.6, 36.8), v3(6.4, 2.2, 41.8), 46); dust.forEach((d, j) => { const k = ((t * 1.8 + j * .11) % 1); d.visible = j < 10; d.position.set(7.4 + Math.sin(j) * k * 2, 1 + k * 2, 43 + Math.cos(j) * k * 2); d.scale.setScalar(.4 + k); d.material.opacity = (1 - k) * .8; }); }
  else if (t < c2) { oak.pose({ t, faceOn: false }); look(v3(-12, 8, 28), v3(8, 8, 44), 52); }
  else { const k = easeIn(clamp((t - c2) / 1.2)); oak.root.rotation.set(0, -1.2, -k * 1.45); fx.flash = k > .97 ? .3 : 0; look(v3(-14, 10, 26).add(shake(t, k > .95 ? .6 : 0, 2)), v3(10, 6, 44), 52); fx.texts.push({ text: '300 YEARS', x: .5, y: .17, size: 96, color: '#ffffff', a: clamp((t - c2) * 3) }); }
});
SL('cheered', (t, u, lt) => {
  setScene(town); birds(t); oak.root.rotation.set(0, -1.2, -1.45); crowd(t, folks.slice(0, 8), 2, 36, 5, 9, 44, 'laugh', i => ({ armL: -2.7, armR: -2.7, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8 + i)) * .25 }));
  place(ivy, -3.5, 31, .6); ivy.pose({ pitch: .2 }); ivy.setExpr('cry');
  const e = easeInOut(u); look(V(v3(-6, 3, 26), v3(-7, 3.6, 24.5), e), v3(-1.5, 2, 34), 48);
});
SL('night', (t, u, lt) => { setScene(town); mood('night'); smoke.visible(false); trees.forEach(tr => tr.pose({ t, faceOn: false, sway: Math.sin(t * 9) * .05 })); oak.root.visible = false; oakStump.visible = true; look(v3(0, 6, 30).add(shake(t, .25, 4)), v3(0, 3, -10), 50); });
SL('window', (t, u, lt) => {
  setScene(town); mood('night'); smoke.visible(false); oak.root.visible = false; oakStump.visible = true;
  place(ivy, -6.4, 0, Math.PI / 2); ivy.pose({ armL: -.4, armR: -.4 }); ivy.setExpr(t < C('window', 1) ? 'shocked' : 'jaw');
  if (t < C('window', 1)) look(v3(-2.4, 2.2, 4.2), v3(-6.2, 1.8, .2), 44); else faceCam(ivy, 3.6, .4, .3, 44);
});
SL('roots', (t, u, lt) => {
  setScene(town); mood('night'); smoke.visible(false); oak.root.visible = false; oakStump.visible = true;
  const tr = trees[9]; const k = easeOut(clamp(lt / 1.4)); tr.pose({ t, faceOn: true, lift: -.6 * k + Math.sin(t * 9) * .08 * k, y: k * .9, eyes: 'open' }); tr.face.userData.mouth.scale.setScalar(1);
  holes[9].visible = k > .3; dust.forEach((d, j) => { const kk = ((t * 1.3 + j * .13) % 1); d.visible = j < 14; d.position.set(tr.home.x + Math.sin(j * 2) * (1 + kk * 2), .3 + kk * 1.5, tr.home.z + Math.cos(j * 2) * (1 + kk * 2)); d.scale.setScalar(.6 + kk * 1.5); d.material.opacity = (1 - kk) * .7; d.material.color.set('#6a5a48'); });
  look(v3(tr.home.x - 7, 2.4, tr.home.z + 6).add(shake(t, .15, 2)), tr.home.clone().add(v3(0, 2.4, 0)), 52);
});
SL('walked', (t, u, lt) => {
  setScene(town); mood('night'); smoke.visible(false); oak.root.visible = false; oakStump.visible = true;
  trees.forEach((tr, i) => { const go = clamp((lt - (i % 6) * .15) / 6); tr.root.position.set(tr.home.x * (1 - go * .6), 0, tr.home.z + go * 40); tr.root.rotation.set(0, 0, 0); tr.pose({ t, walk: t * 4 + i, faceOn: true, legsY: 0 }); holes[i].visible = true; });
  if (t < C('walked', 1)) look(v3(15, 8, -4), v3(0, 3, 8), 52); else look(v3(22, 24, -24), v3(0, 2, 18), 52);
});
function hotTown(t) { setScene(town); mood('hot'); gone(); smoke.visible(true); fx.desat = .1; }
SL('morning', (t, u, lt) => { hotTown(t); const e = easeInOut(u); if (t < C('morning', 1)) look(V(v3(0, 18, 34), v3(0, 14, 28), e), v3(0, 0, -10), 52); else look(v3(-3, 2.2, 10), v3(-6.6, 1.0, 4.6), 44); });
SL('hot', (t, u, lt) => {
  hotTown(t); const k = clamp(lt / 3); place(folks[0], 1.5, 6, Math.PI * .8); cone.visible = true; scoop.scale.set(1 + k * .3, 1 - k * .6, 1 + k * .3); folks[0].pose({ armR: -1.3 }); folks[0].setExpr('shocked', { lookY: 1 });
  drips.forEach((d, i) => { d.visible = true; const w = new THREE.Vector3(); cone.localToWorld(w.set(0, .1, 0)); const kk = ((t * 1.4 + i * .17) % 1); d.position.copy(w).add(v3(Math.sin(i) * .1, -kk * 1.3, Math.cos(i) * .1)); });
  faceCam(folks[0], 3.6, .9, -.4, 46); fx.texts.push({ text: '☀ 49°C', x: .5, y: .17, size: 90, color: '#ff6a2a', s: 1 + Math.sin(t * 6) * .03 });
});
SL('trophy', (t, u, lt) => { hotTown(t); const k = clamp(lt / 1.5); trophy.position.set(2.4, .8, .8); trophy.scale.set(1 + k * .4, Math.max(.05, 1 - k * .95), 1 + k * .4); puddle.visible = true; puddle.scale.setScalar(.4 + k * 1.2); place(mayor, -.4, 33.3, .5, .8); mayor.pose({ armL: -.6, armR: -.6, armLz: -.9, armRz: .9 }); mayor.setExpr('shocked', { lookY: 1, look: 1 }); look(v3(4.5, 3.4, 26.8), v3(1.4, 1.8, 33.4), 46); });
SL('paper', (t, u, lt) => { hotTown(t); schoolBanner.visible = true; crowd(t, folks.slice(0, 3), 3.6, 12, 1.8, 7.3, 12, 'amazed', { pitch: -.3 }); look(v3(-4.2, 3.4, 13.5), v3(5.5, 3.6, 12), 50); });
SL('okay', (t, u, lt) => { hotTown(t); schoolBanner.visible = true; crowd(t, folks.slice(0, 3), 4.2, 12, 1.8, 0, 12, 'laugh', i => ({ armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9 + i)) * .4 })); place(ivy, 2.6, 13.6, -1.2); ivy.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9)) * .3 }); ivy.setExpr('laugh'); look(v3(-2.6, 2.6, 13.4), v3(3.6, 1.8, 12.4), 48); });
SL('panic', (t, u, lt) => {
  hotTown(t); folks.forEach((p, i) => { const r = rng(i + 4); const a = t * (1.2 + r() * .8) + i * 2; place(p, Math.sin(a) * (2 + r() * 3), 16 + Math.cos(a * .7) * 6); p.root.rotation.y = a + Math.PI / 2; p.pose({ walk: t * 12 + i, run: true, armL: -2.6, armR: -2.6 }); p.setExpr('shocked'); });
  if (t < C('panic', 1)) look(v3(0, 7, 2), v3(0, 1, 16), 52);
  else { place(mayor, 0, 33.4, Math.PI, .8); rewardSign.visible = true; mayor.pose({ armL: -1.55, armR: -1.55, armLz: .25, armRz: -.25 }); mayor.setExpr('plead'); look(v3(.8, 3.4, 26.5), v3(0, 2.7, 33.4), 44); }
});
SL('nobody', (t, u, lt) => { hotTown(t); place(folks[6], 0, 4, Math.PI); binoc.visible = true; folks[6].pose({ armL: -1.6, armR: -1.6, armLz: .35, armRz: -.35, yaw: Math.sin(t * 2.2) * .6 }); folks[6].setExpr('sad'); look(v3(1.8, 2.8, 9.2), v3(0, 2.4, 3), 44); });
function valleyIvy(x, z, rot) { setScene(valley); place(ivyV, x, z, rot); }
SL('footprints', (t, u, lt) => {
  const c1 = C('footprints', 1), c2 = C('footprints', 2);
  if (t < c1) { valleyIvy(0, lerp(110, 96, u * 1.6), Math.PI); ivyV.pose({ walk: t * 7 }); ivyV.setExpr('determined'); look(v3(4, 3.2, ivyV.root.position.z + 7), v3(0, .5, ivyV.root.position.z - 8), 50); }
  else if (t < c2) { valleyIvy(0, 78, Math.PI); ivyV.pose({ walk: t * 7 }); ivyV.setExpr('determined'); look(v3(2, .9, 70), v3(0, 2.5, 78), 54); }
  else { valleyIvy(0, 60, Math.PI); ivyV.pose({ pitch: .1 }); ivyV.setExpr('amazed'); const e = easeOut(clamp((t - c2) / 1.5)); look(V(v3(1, 3, 66), v3(4, 12, 74), e), v3(0, 4, 0), 52); }
});
function ringPose(t, turn = 0, bow = 0) { ring.forEach((tr, i) => { const a = tr.ring; const R = 15; tr.root.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); const toC = Math.atan2(-Math.cos(a), -Math.sin(a)); const toIvy = Math.atan2(0 - Math.cos(a) * R, 24 - Math.sin(a) * R); tr.root.rotation.set(0, lerp(toC, toIvy, turn), 0); tr.pose({ t, faceOn: true, bow }); }); }
SL('there', (t, u, lt) => { setScene(valley); ringPose(t); const e = easeInOut(u); look(V(v3(10, 30, 70), v3(-6, 24, 58), e), v3(0, 2, 0), 50); });
SL('circle', (t, u, lt) => { setScene(valley); ringPose(t); valleyIvy(0, 26, Math.PI); ivyV.setExpr('amazed'); const a = .3 + u * .5; look(v3(Math.sin(a) * 30, 9, Math.cos(a) * 30), v3(0, 3, 0), 50); });
SL('sprout', (t, u, lt) => { setScene(valley); ringPose(t); valley.glow.material.opacity = .7 + Math.sin(t * 4) * .2; valley.sprout.rotation.y = t * .3; const e = easeInOut(u); look(V(v3(0, 4.4, 9), v3(0, 3.8, 7), e), v3(0, 2.2, 0), 44); });
SL('turned', (t, u, lt) => { setScene(valley); ringPose(t, easeInOut(clamp(lt / 1.0))); valleyIvy(0, 24, Math.PI); ivyV.pose({ armL: -.4, armR: -.4 }); ivyV.setExpr('shocked'); look(v3(4, 3.0, 33), v3(0, 3.2, 14), 52); });
SL('bowed', (t, u, lt) => { setScene(valley); ringPose(t, 1, .45 * easeInOut(clamp(lt / .7))); valleyIvy(0, 24, Math.PI); ivyV.pose({}); ivyV.setExpr('amazed'); look(v3(-9, 6, 34), v3(0, 3, 14), 50); });
function ivyHouseTrees(t) { trees.slice(0, 12).forEach((tr, i) => { tr.root.visible = true; const a = Math.PI * .62 + i / 11 * Math.PI * .76 * 2 - Math.PI * .14; const aa = i < 6 ? Math.PI * .5 + i * .32 : -Math.PI * .5 - (i - 6) * .32; tr.root.position.set(-10.5 + Math.cos(aa) * (6.5 + (i % 3)), 0, Math.sin(aa) * (7 + (i % 2) * 2)); tr.root.rotation.set(0, Math.atan2(-Math.cos(a), -Math.sin(a)), 0); tr.pose({ t, faceOn: true }); }); }
SL('back', (t, u, lt) => { setScene(town); mood('day'); gone(); smoke.visible(false); ivyHouseTrees(t); place(ivy, -6.0, .3, Math.PI / 2); ivy.pose({ pitch: -.3, armL: -.3, armR: -.3 }); ivy.setExpr(t < C('back', 1) ? 'amazed' : 'happy', { lookY: -1 }); look(V(v3(5, 8, 14), v3(6, 10, 17), easeInOut(u)), v3(-7, 2.4, 0), 50); });
SL('onlyme', (t, u, lt) => { setScene(town); mood('hot'); gone(); ivyHouseTrees(t); const e = easeOut(u); look(V(v3(18, 20, 22), v3(28, 38, 40), e), v3(-4, 0, 0), 52); });
SL('knock', (t, u, lt) => { setScene(town); mood('day'); gone(); smoke.visible(false); ivyHouseTrees(t); place(mayor, -5.6, 0, -Math.PI / 2); const kk = t < C('knock', 1); mayor.pose(kk ? { armR: -1.6 + Math.abs(Math.sin(t * 9)) * .3 } : { armR: -.2 }); mayor.setExpr('nervous'); look(v3(-.5, 3.0, 5.6), v3(-6.0, 2.0, .2), 46); });
function doorstep(t) { setScene(town); mood('day'); gone(); smoke.visible(false); ivyHouseTrees(t); place(mayor, -4.5, 0, -Math.PI / 2); place(ivy, -6.0, .1, Math.PI / 2); }
SL('how', (t, u, lt) => { doorstep(t); mayor.pose({ armL: -1.4, armR: -1.4, armLz: .2, armRz: -.2 }); mayor.setExpr('plead'); ivy.setExpr('neutral'); faceCam(mayor, 3.6, -1.2, .3, 44); fx.bubbles.push({ text: 'HOW DO WE GET THEM BACK?', x: .5, y: .2, size: 48, s: easeOut(clamp(lt / .15)), tail: 0 }); });
SL('plant', (t, u, lt) => { doorstep(t); ivyShovel.visible = true; ivy.pose({ armR: -1.5 }); ivy.setExpr('kind'); mayor.setExpr('shocked'); mayor.pose({ armR: -1.2 }); look(v3(-5.2, 2.6, 4.8), v3(-5.2, 2.0, 0), 46); if (t > L.plant + .8) fx.bubbles.push({ text: 'PLANT ONE.', x: .5, y: .2, size: 76, s: easeOut(clamp((t - L.plant - .8) / .12)), tail: 0 }); });
SL('now', (t, u, lt) => {
  setScene(town); mood('day'); gone(); smoke.visible(false); bannerSaw.visible = false; bannerPlant.visible = true; litter.forEach(l => l.visible = false); trophy.visible = false; saplings.forEach(s => s.visible = true);
  if (t < C('now', 1)) { crowd(t, folks.slice(0, 7), 0, 27, 5, 0, 33, 'happy', i => ({ armR: -1.0 + Math.sin(t * 5 + i) * .4, lean: .15 })); look(v3(0, 4.6, 19), v3(0, 3, 30), 50); }
  else { place(mayor, 0, 33.4, Math.PI, .8); goldShovel.visible = true; mayor.pose({ armR: -1.2 + Math.sin(t * 5) * .4, armL: -2.7, armLz: -.2 }); mayor.setExpr('laugh'); mayor.arms[0].add(trophy); trophy.visible = true; trophy.position.set(0, -1.2, .3); trophy.scale.setScalar(.7); look(v3(2.6, 3.2, 26.8), v3(0, 2.8, 33.4), 44); }
});
SL('watching', (t, u, lt) => {
  setScene(town); mood('day'); smoke.visible(false); litter.forEach(l => l.visible = false); bannerSaw.visible = false; bannerPlant.visible = true; saplings.forEach(s => s.visible = true); birds(t);
  trees.forEach(tr => tr.pose({ t, faceOn: true }));
  if (t < C('watching', 1)) { const e = easeInOut(u); look(V(v3(24, 26, 40), v3(14, 14, 30), e), v3(0, 3, 0), 50); }
  else { const tr = trees.find(x => x.home.x > 0 && x.home.z > 0) || trees[1]; const k = t - C('watching', 1); const camP = tr.home.clone().add(v3(-4.6, 3.6, 5.8)); tr.root.rotation.set(0, Math.atan2(camP.x - tr.home.x, camP.z - tr.home.z), 0); tr.pose({ t, faceOn: true, eyes: k > 1.1 && k < 1.65 ? 'wink' : 'open' }); place(ivy, tr.home.x - 2.0, tr.home.z + 2.2); faceTo(ivy, camP.x, camP.z); ivy.pose({ armR: -2.4, armRz: .3 }); ivy.setExpr('smug'); look(camP, tr.home.clone().add(v3(-.6, 3.3, 0)), 50); fx.white = ss(END - .7, END - .05, t) * .6; }
}, END + .01);

window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001); resetAll(t); CLOCK.t = t;
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  const u = clamp((t - s.t0) / (s.t1 - s.t0));
  s.fn(t, u);
  all.forEach(c => { if (c.root.visible) c.update(t); });
  { const tg = LAST.target, d = tg.clone().sub(cam.position); const dist = d.length(); cam.position.addScaledVector(d, .07 * easeInOut(u)); cam.position.add(v3(noise1(t * .9, 11), noise1(t * .8, 23) * .6, noise1(t * .7, 37)).multiplyScalar(dist * .006)); cam.up.set(0, 1, 0); cam.lookAt(tg); }
  fx.zoom = s.t0 > 0 && t - s.t0 < .22 ? 1 - (t - s.t0) / .22 : 0;
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render(); drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) { resetAll(s.t0); s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;
function box(a, b, c) { return new THREE.BoxGeometry(a, b, c); }

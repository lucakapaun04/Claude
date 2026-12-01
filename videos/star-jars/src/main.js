import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1, rbox, mat, mesh, glowSpriteTex } from './lib.js';
import { makeChar, townsperson } from './chars.js';
import { buildStreet } from './nightsets.js';
import { buildForest, makeJar, glow } from './forest.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(46, W / H, .05, 900);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .5, .5, .8));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildStreet(), forest = buildForest();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const ids = Object.keys(L); const nextOf = id => { const i = ids.indexOf(id); return i + 1 < ids.length ? L[ids[i + 1]] : END + .01; };

// ---------------- magical night town (warm windows, lighter purple haze, forest at the end of the street)
town.scene.fog.color.set('#2a2458'); town.scene.fog.density = .016; town.hemi.color.set('#7a70d8'); town.hemi.intensity = .8;
town.fog.forEach(f => f.material.color.set('#a090e0'));
town.houses.forEach(h => h.userData.windows.forEach(w => { w.material.color.set('#ffd08a'); w.material.emissive.set('#ffb050'); w.material.emissiveIntensity = 1.6; }));
{ const r = rng(5); for (let i = 0; i < 70; i++) { const x = (r() - .5) * 70, z = -70 - r() * 40; const g = new THREE.Group(); g.position.set(x, 0, z); const s = 1.4 + r() * 1.4; g.scale.setScalar(s); g.add(mesh(new THREE.CylinderGeometry(.22, .3, 3, 6), mat('#1a1418'), 0, 1.5, 0)); for (let j = 0; j < 3; j++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.9 - j * .45, 2.3, 7), mat('#0e1f26')); c.position.y = 3 + j * 1.3; g.add(c); } town.scene.add(g); } }
// twinkling star field over the town and the forest
function starField(scene, n, seed) {
  const r = rng(seed); const pts = []; for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, e = .25 + r() * 1.1; pts.push(new THREE.Vector3(Math.cos(a) * Math.cos(e) * 200, Math.sin(e) * 200, Math.sin(a) * Math.cos(e) * 200)); }
  const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), new THREE.PointsMaterial({ map: glowSpriteTex('#ffffff'), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); scene.add(p); return p;
}
const townStars = starField(town.scene, 900, 3), forestStars = starField(forest.scene, 700, 9);
// falling star: glowing head + stretched trail
function makeFaller(scene) {
  const g = new THREE.Group(); scene.add(g); const head = glow('#fff6c8', 7, 1); g.add(head);
  const tail = []; for (let i = 0; i < 28; i++) { const sp = glow('#ffe9a8', 5 * (1 - i / 30), .85 * (1 - i / 28)); g.add(sp); tail.push(sp); }
  g.visible = false;
  return { g, set(from, to, k) { g.visible = k > 0 && k < 1; const at = q => from.clone().lerp(to, easeIn(clamp(q))); head.position.copy(at(k)); tail.forEach((sp, i) => sp.position.copy(at(k - (i + 1) * .012))); } };
}
const fallTown = makeFaller(town.scene), fallForest = makeFaller(forest.scene);

// ---------------- cast
const MIA = { skin: '#f3cfb0', shirt: '#7b5cd6', sleeve: '#7b5cd6', pants: '#2b3a6b', shoes: '#ffd23f', hair: '#5a3020', hairStyle: 'pigtails', iris: '#3a7a4a', freckles: true, blush: true, hoodBack: true, pocket: '#6a4cc0', scale: .84 };
const GRAN = { skin: '#f2d2bc', shirt: '#a0526a', sleeve: '#a0526a', pants: '#5a4a6a', shoes: '#4a2a1a', hair: '#ececf2', hairStyle: 'bun', iris: '#4a6a9a', glasses: true, blush: true, scale: .92 };
const mia = makeChar(MIA); town.scene.add(mia.root); const miaF = makeChar(MIA); forest.scene.add(miaF.root);
const gran = makeChar(GRAN); town.scene.add(gran.root); const granF = makeChar(GRAN); forest.scene.add(granF.root);
const folks = [0, 1, 2, 3].map(i => { const p = townsperson(i + 90); town.scene.add(p.root); return p; });
const all = [mia, miaF, gran, granF, ...folks];
// flashlight
const fill = new THREE.PointLight('#ffd9a0', 0, 9, 1.3); forest.scene.add(fill);
const flash = new THREE.SpotLight('#fff2d0', 0, 22, .42, .6, 1.2); forest.scene.add(flash, flash.target);
const torch = mesh(new THREE.CylinderGeometry(.06, .08, .35, 10), mat('#333'), 0, -1.05, .2); torch.rotation.x = Math.PI / 2; miaF.arms[1].add(torch);
const torchT = mesh(new THREE.CylinderGeometry(.06, .08, .35, 10), mat('#333'), 0, -1.05, .2); torchT.rotation.x = Math.PI / 2; mia.arms[1].add(torchT);
// lantern
const lantern = new THREE.Group(); lantern.add(mesh(rbox(.3, .4, .3, .05), new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffb84a', emissiveIntensity: 2.5 }), 0, 0, 0)); lantern.add(mesh(rbox(.36, .06, .36, .02), mat('#3a2a1a'), 0, .23, 0)); lantern.add(glow('#ffc86a', 2.2, .8)); const lanLight = new THREE.PointLight('#ffc070', 6, 8, 1.4); lantern.add(lanLight);
lantern.position.set(0, -1.2, .15); granF.arms[1].add(lantern);
// jars in hands
const miaJar = makeJar({ label: 'MIA', scale: 1 }); forest.scene.add(miaJar);
const emptyJar = makeJar({ star: false, scale: 1 }); forest.scene.add(emptyJar);
const macroJar = makeJar({ scale: 1 }); forest.scene.add(macroJar);
// wish lights rising over the town
const wishes = []; for (let i = 0; i < 26; i++) { const g = glow('#ffe48a', 1.0, 1); town.scene.add(g); wishes.push(g); }

// ---------------- helpers
function look(pos, target, fov = 46, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const V = (a, b, u) => a.clone().lerp(b, u);
const place = (o, x, z, rotY, y = 0) => { o.root.visible = true; o.root.position.set(x, y, z); o.root.rotation.set(0, rotY, 0); };
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll(t) {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .45, redTint: 0, endcard: 0, texts: [], bubbles: [], phone: null, report: null, sheet: null, message: 0, msgLines: 1, white: 0 });
  all.forEach(c => { c.root.visible = false; c.pose({}); c.money.visible = false; });
  fallTown.g.visible = fallForest.g.visible = false; wishes.forEach(w => w.visible = false);
  fill.intensity = 0; flash.intensity = 0; torch.visible = torchT.visible = false; lantern.visible = false;
  [miaJar, emptyJar, macroJar].forEach(j => { j.visible = false; j.removeFromParent(); forest.scene.add(j); j.position.set(0, -50, 0); j.rotation.set(0, 0, 0); });
  townStars.material.opacity = .75 + .25 * Math.sin(t * 2); forestStars.material.opacity = .75 + .25 * Math.sin(t * 2 + 1);
  forest.update(t); forest.treeLight.intensity = 60; forest.treeGlow.material.opacity = .35;
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });
const SL = (id, fn, t1 = nextOf(id)) => S(id === ids[0] ? 0 : L[id], t1, (t, u) => fn(t, u, t - L[id]));
const FOREST_PT = v3(-2, 0, -82);

// ---------------- shots (wide framing throughout)
SL('star', (t, u, lt) => {
  setScene(town); const tc = C('star', 1);
  if (t < tc) { const e = easeOut(clamp(lt / 2.2)); look(V(v3(18, 34, 46), v3(10, 16, 30), e), v3(0, 2, -10), 46); fx.texts.push({ text: '00:00', x: .5, y: .17, size: 120, color: '#ffe27a', s: 1 }); }
  else { const k = clamp((t - tc) / 1.6); look(v3(1.5, 3.0, 22), v3(-1, 10, -40), 48); fallTown.set(v3(14, 46, -120), FOREST_PT.clone().add(v3(0, 4, 0)), k); fx.flash = k > .97 ? .25 : 0; }
});
SL('nobody', (t, u, lt) => {
  setScene(town); folks.forEach((p, i) => { place(p, -2.6 + i * 1.7, 8 + (i % 2) * 1.5, Math.PI); p.pose({ pitch: -.35, armR: i % 2 ? -2.4 : 0 }); p.setExpr('amazed', { lookY: -1 }); });
  look(v3(0, 1.6, 2.5), v3(0, 3.6, 9), 48);
});
SL('meteor', (t, u, lt) => {
  setScene(town); folks.slice(0, 2).forEach((p, i) => { place(p, -1 + i * 2, 6, Math.PI + (i ? -.4 : .4)); p.pose({ armL: -.35, armR: -.35, armLz: -1, armRz: 1 }); p.setExpr('neutral'); });
  look(v3(0, 2.4, -1), v3(0, 2.0, 6), 46); fx.texts.push({ text: '“JUST A METEOR.”', x: .5, y: .2, size: 70, color: '#ffffff', a: clamp(lt * 4) });
});
SL('promise', (t, u, lt) => {
  setScene(town); place(gran, -5.6, .7, Math.PI / 2 + .3, .3); gran.pose({ legL: -1.45, legR: -1.45, armL: -.6, armR: -.6, pitch: -.3 }); gran.setExpr('kind', { lookY: -1 });
  place(mia, -5.1, -.7, Math.PI / 2 + .7, .3); mia.pose({ pitch: -.3 }); mia.setExpr('amazed', { lookY: -1 });
  const e = easeInOut(u); look(V(v3(-.2, 2.3, .4), v3(-1.0, 2.4, .2), e), v3(-5.6, 2.0, 0), 46);
});
SL('mia', (t, u, lt) => {
  setScene(town);
  if (t < C('mia', 1)) { place(mia, -4.6, 0, Math.PI / 2 + .5); mia.pose({ armR: -.4 }); mia.setExpr('happy'); look(v3(.5, 2.2, 6.8), v3(-4.2, 1.8, .4), 42); fx.texts.push({ text: 'MIA, 11', x: .5, y: .17, size: 96, color: '#ffe27a', s: easeOut(clamp(lt / .2)) }); }
  else { const k = clamp((t - C('mia', 1)) / 1.8); place(mia, -1.0, 6, Math.PI); mia.pose({ pitch: -.25, armR: -2.0 }); mia.setExpr('amazed', { lookY: -1 }); look(v3(.6, 2.6, 11.5), v3(-1, 6, -40), 46); fallTown.set(v3(-40, 70, -140), FOREST_PT.clone().add(v3(0, 4, 0)), k); fx.flash = k > .97 ? .2 : 0; }
});
SL('flash', (t, u, lt) => {
  if (t < C('flash', 1)) { setScene(town); place(mia, -1.2, 8, Math.PI); mia.pose({ armR: -1.4 }); torchT.visible = true; mia.setExpr('determined'); look(v3(1.6, 2.1, 3.6), v3(-1.2, 2.0, 8), 42); }
  else { setScene(forest); const k = t - C('flash', 1); place(miaF, 0, lerp(42, 38, clamp(k / 1.5)), Math.PI); miaF.pose({ walk: t * 6, armR: -1.3 }); torch.visible = true; miaF.setExpr('determined');
    const tp = miaF.root.position; flash.intensity = 40; flash.position.copy(tp).add(v3(.4, 1.6, -.4)); flash.target.position.copy(tp).add(v3(0, 0, -8)); look(v3(2.4, 2.8, tp.z + 7), v3(0, 1.8, tp.z - 4), 46); }
});
SL('silent', (t, u, lt) => {
  setScene(forest); const z = lerp(36, 28, u); place(miaF, 0, z, Math.PI); miaF.pose({ walk: t * 6, armR: -1.3 }); torch.visible = true; miaF.setExpr('neutral'); flash.intensity = 40; flash.position.set(.4, 1.6, z - .4); flash.target.position.set(0, 0, z - 8);
  look(v3(-3.5, 4.5, z + 9), v3(0, 1.5, z - 2), 48);
});
SL('light', (t, u, lt) => {
  setScene(forest); place(miaF, 0, 26, Math.PI); miaF.pose({ armR: -1.3, lean: -.05 }); torch.visible = true; miaF.setExpr('amazed'); flash.intensity = 30; flash.position.set(.4, 1.6, 25.6); flash.target.position.set(0, 0, 18);
  forest.treeGlow.material.opacity = .35 * ss(0, .8, lt); look(v3(.9, 2.3, 30.5), v3(0, 3.4, 4), 44);
});
SL('tree', (t, u, lt) => {
  setScene(forest); place(miaF, 0, 13, Math.PI); miaF.pose({ armR: -.6 }); torch.visible = true; miaF.setExpr('amazed', { lookY: -1 });
  const e = easeInOut(u); look(V(v3(1.5, 2.0, 20), v3(4, 6.5, 24), e), V(v3(0, 4, 4), v3(0, 6, 0), e), 50);
});
SL('glowing', (t, u, lt) => { setScene(forest); place(miaF, 0, 9, Math.PI); miaF.setExpr('amazed', { lookY: -1 }); miaF.pose({ pitch: -.3 }); look(V(v3(6, 3, 12), v3(7.5, 4.5, 10), u), v3(0, 8.5, 0), 48); });
SL('jars', (t, u, lt) => { setScene(forest); look(V(v3(5.5, 5.4, 7), v3(4.4, 5.8, 6.2), u), v3(1.5, 6.5, 1), 44); });
SL('thousands', (t, u, lt) => { setScene(forest); place(miaF, 0, 9, Math.PI); miaF.pose({ pitch: -.4 }); miaF.setExpr('amazed', { lookY: -1 }); const a = .4 + u * .6; look(v3(Math.sin(a) * 22, 14 + u * 4, Math.cos(a) * 22), v3(0, 6, 0), 50); });
SL('inside', (t, u, lt) => {
  setScene(forest); macroJar.visible = true; macroJar.position.set(1.4, 5.2, 9.0); macroJar.rotation.y = t * .3; macroJar.userData.glow.scale.setScalar(.55);
  macroJar.userData.glow.material.opacity = .7 * (t > C('inside', 1) ? 1 : .4); macroJar.userData.star.rotation.y = t * 1.5;
  look(v3(1.4, 5.35, 10.9), v3(1.4, 5.2, 9.0), 40);
});
SL('footsteps', (t, u, lt) => { setScene(forest); const k = easeInOut(clamp(lt / .9)); place(miaF, 0, 9, Math.PI + k * Math.PI); miaF.pose({ armR: -1.0 }); torch.visible = true; miaF.setExpr(k > .5 ? 'shocked' : 'amazed'); lantern.visible = true; place(granF, 0, 15, Math.PI); granF.root.visible = true; granF.root.position.y = -100; look(v3(-3.5, 2.6, 4), v3(0, 1.8, 12), 46); });
SL('grandma', (t, u, lt) => { setScene(forest); place(miaF, 0, 9, 0); miaF.setExpr('shocked'); torch.visible = true; miaF.pose({ armR: -1.0 }); const k = clamp(lt / 1.0); place(granF, 0, lerp(16, 12.6, k), Math.PI); granF.pose(k < 1 ? { walk: t * 5, armR: -.9 } : { armR: -.9 }); lantern.visible = true; granF.setExpr('kind'); look(v3(-3.2, 2.6, 6.5), v3(0, 2.0, 12.5), 44); });
function pair(t) { setScene(forest); place(miaF, -.2, 9.6, .25); place(granF, .4, 11.4, Math.PI + .25); lantern.visible = true; granF.pose({ armR: -.9 }); }
const granCam = (d = 1) => { const f = faceFrame(granF); look(f.c.clone().add(v3(2.3 * d, -.1, -2.4 * d)), f.c.clone().add(v3(0, -.5, 0)), 42); };
const miaCam = (d = 1) => { const f = faceFrame(miaF); look(f.c.clone().add(v3(-2.4 * d, -.1, 1.8 * d)), f.c.clone().add(v3(0, -.5, 0)), 42); };
SL('surprised', (t, u, lt) => { pair(t); miaF.setExpr('amazed'); granF.setExpr('happy'); granCam(); });
SL('wish', (t, u, lt) => {
  if (t < C('wish', 1)) { pair(t); granF.setExpr('kind'); miaF.setExpr('neutral'); look(v3(4.5, 2.6, 10.5), v3(0, 2.0, 10.5), 44); }
  else { setScene(town); const k = t - C('wish', 1); wishes.forEach((w, i) => { const r = rng(i + 4); w.visible = true; const st = v3((r() - .5) * 20, 2 + r() * 4, -20 + r() * 50); const p = st.clone().lerp(FOREST_PT.clone().add(v3(0, 18, 0)), clamp((k * .35 + r() * .3))); p.y += Math.sin(k * 2 + i) * .4; w.position.copy(p); }); look(v3(10, 12, 30), v3(-1, 6, -20), 48); }
});
SL('home', (t, u, lt) => {
  setScene(forest);
  if (t < C('home', 1)) { macroJar.visible = true; macroJar.position.set(-1.6, 5.0, 6.6); macroJar.userData.glow.material.opacity = .4 + .5 * ss(.2, .9, lt); macroJar.userData.star.rotation.y = t; look(v3(-1.0, 5.4, 9.0), v3(-1.6, 5.0, 6.6), 42); }
  else { const k = clamp((t - C('home', 1)) / 1.4); look(v3(9, 3.2, 20), v3(0, 9, 0), 48); fallForest.set(v3(-80, 80, -60), v3(1.5, 8, 1.5), k); forest.treeLight.intensity = 60 + (k > .95 ? 80 : 0); fx.flash = k > .97 ? .25 : 0; }
});
SL('oldest', (t, u, lt) => {
  pair(t); const k = clamp(lt / 1.4); place(granF, lerp(.4, 1.5, k), lerp(11.4, 2.6, k), Math.PI + .2); granF.pose(k < 1 ? { walk: t * 5, armR: -.9 } : { armR: -.9, armL: -2.6, armLz: .2 }); granF.setExpr('kind', { lookY: -1 }); miaF.setExpr('neutral');
  if (k >= 1) { miaJar.visible = true; const p = new THREE.Vector3(); granF.arms[0].localToWorld(p.set(0, -1.15, .1)); miaJar.position.copy(p); }
  look(v3(6.5, 3.2, 12.5), v3(.8, 3.0, 3.5), 46);
});
SL('name', (t, u, lt) => { setScene(forest); miaJar.visible = true; miaJar.position.set(0, 3, 14); miaJar.rotation.y = .15; miaJar.userData.glow.material.opacity = .35; miaJar.userData.glow.scale.setScalar(.6); look(v3(.15, 3.05, 15.25), v3(0, 2.98, 14), 40); });
SL('born', (t, u, lt) => { setScene(forest); miaJar.visible = true; miaJar.position.set(0, 3, 14); miaJar.rotation.y = .15 + lt * .2; miaJar.userData.glow.scale.setScalar(.8); miaJar.userData.glow.material.opacity = .6 + .3 * Math.sin(lt * 4); miaJar.userData.star.rotation.y = lt * 2; look(V(v3(.15, 3.1, 15.4), v3(.1, 3.3, 16.1), easeInOut(u)), v3(0, 3.0, 14), 42); fx.flash = lt < .3 ? .2 * (1 - lt / .3) : 0; });
function pair2(t) { setScene(forest); place(miaF, -.2, 12.2, .3); place(granF, .6, 13.8, Math.PI + .3); lantern.visible = true; granF.pose({ armR: -.9, armL: -1.1 }); }
SL('eleven', (t, u, lt) => { pair2(t); granF.setExpr('kind'); miaF.setExpr('amazed'); const p = new THREE.Vector3(); granF.arms[0].localToWorld(p.set(0, -1.15, .2)); miaJar.visible = true; miaJar.position.copy(p); granCam(1.1); });
SL('never', (t, u, lt) => { pair2(t); granF.setExpr('kind'); miaF.setExpr('hopeful'); const p = new THREE.Vector3(); granF.arms[0].localToWorld(p.set(0, -1.15, .2)); miaJar.visible = true; miaJar.position.copy(p); miaCam(1.1); });
SL('empty', (t, u, lt) => {
  pair2(t); const k = easeInOut(clamp(lt / 1.2)); granF.pose({ armR: -.9, armL: -1.4 }); miaF.pose({ armL: -1.4 * k, armR: -1.4 * k }); granF.setExpr('kind'); miaF.setExpr('amazed');
  const a = new THREE.Vector3(); granF.arms[0].localToWorld(a.set(0, -1.15, .2)); const b = new THREE.Vector3(); miaF.arms[0].localToWorld(b.set(.4, -1.05, .3)); emptyJar.visible = true; emptyJar.position.copy(a.lerp(b, k));
  look(v3(2.9, 2.2, 8.9), v3(.2, 1.8, 13.0), 44);
});
function pair3() { setScene(forest); fill.intensity = 7; fill.position.set(2.4, 2.8, 15.2); place(miaF, -.4, 12.4, .88); place(granF, -1.6, 11.6, .75); lantern.visible = true; granF.pose({ armR: -.9, pitch: -.4 }); }
SL('turn', (t, u, lt) => {
  pair3(); miaF.pose({ armL: -1.4, armR: -1.4, pitch: -.4 }); miaF.setExpr('happy', { lookY: -1 }); granF.setExpr('happy');
  const b = new THREE.Vector3(); miaF.arms[0].localToWorld(b.set(.4, -1.05, .3)); emptyJar.visible = true; emptyJar.position.copy(b);
  look(V(v3(4.4, 1.6, 16.4), v3(4.8, 1.5, 17.0), u), v3(-.6, 2.5, 11.4), 52);
});
SL('wishyou', (t, u, lt) => {
  pair3(); miaF.pose({ armL: -1.4, armR: -1.4, pitch: -.5 }); miaF.setExpr('happy', { lookY: -1 }); granF.setExpr('happy', { lookY: -1 }); granF.pose({ armR: -.9, pitch: -.4 });
  const b = new THREE.Vector3(); miaF.arms[0].localToWorld(b.set(.4, -1.05, .3)); emptyJar.visible = true; emptyJar.position.copy(b);
  const e = easeInOut(clamp((lt - 2.4) / 3)); look(V(v3(4.8, 1.5, 17.0), v3(6, 9, 30), e), V(v3(-.6, 2.5, 11.4), v3(0, 7, 2), e), 52);
  const k = clamp((lt - .6) / 1.8); const jp = new THREE.Vector3(); miaF.arms[0].localToWorld(jp.set(.4, -1.05, .3)); fallForest.set(v3(30, 55, 70), jp, k);
  if (k >= 1) { emptyJar.userData.star.visible = true; emptyJar.userData.glow.material.opacity = .9; } else { emptyJar.userData.star.visible = false; emptyJar.userData.glow.material.opacity = 0; }
  fx.flash = k > .97 && k < 1 ? .35 : 0; fx.white = ss(END - .9, END - .05, t) * .6;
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

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeInOut, v3, rng, noise1, mesh, mat, rbox, box, smokeTex } from './lib.js';
import { makeHuman, JOSE, MOTHER, FATHER, BROTHER, GENERAL, cristero, soldier, OFFICER, townsfolk, CLOCK } from './human.js';
import { makeHorse, mount } from './horse.js';
import { buildTown, buildInterior, buildHills, moodSet, makeFlag, makeBugle, makeRifle, makeLantern, makeCandle, glow } from './world.js';
import { initOverlay, drawOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(40, W / H, .05, 2000);
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .32, .55, .82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');
const prevC = document.createElement('canvas'); prevC.width = W; prevC.height = H; const pctx = prevC.getContext('2d');

for (const f of ['800 40px Play', 'italic 600 40px Play', '600 40px Cinzel', '800 40px Cinzel', '600 40px Hand', '700 30px Cinzel']) await document.fonts.load(f);
const town = buildTown(), inside = buildInterior(), hills = buildHills();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const L = tl.lines, CARDS = tl.cards, END = tl.duration;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;

// ---------------------------------------------------------------- cast
const jose = makeHuman(JOSE), joseB = makeHuman({ ...JOSE, huaraches: false, barefoot: true, shirt: '#e2d6bc', pants: '#d8ccb2', seed: 4 });
const mother = makeHuman(MOTHER), father = makeHuman(FATHER), bros = [makeHuman(BROTHER(0)), makeHuman(BROTHER(1))];
const kbros = [0, 1].map(i => makeHuman({ ...BROTHER(i), hat: null, bandolier: false, child: true, scale: 1.08 - i * .04, seed: 33 + i }));
const general = makeHuman(GENERAL), officer = makeHuman(OFFICER);
const crs = Array.from({ length: 8 }, (_, i) => makeHuman(cristero(i)));
const sol = Array.from({ length: 8 }, (_, i) => makeHuman(soldier(i)));
const folk = Array.from({ length: 12 }, (_, i) => makeHuman(townsfolk(i)));
const humans = [jose, joseB, mother, father, ...bros, ...kbros, general, officer, ...crs, ...sol, ...folk];
const hJ = makeHorse({ coat: '#3e2a1e', socks: true, blanket: '#2a4a6a' }), hG = makeHorse({ coat: '#7a4a2a', blaze: true });
const hC = [makeHorse({ coat: '#5a3a24' }), makeHorse({ coat: '#8a6a4a', blanket: '#6a5a2a' }), makeHorse({ coat: '#2e2420', blaze: true }), makeHorse({ coat: '#9a7a5a', blanket: '#3a5a3a' })];
const hS = [makeHorse({ coat: '#6a5040', saddle: false }), makeHorse({ coat: '#4a3a30', saddle: false, blaze: true })];
const horses = [hJ, hG, ...hC, ...hS];
// props
const flagJ = makeFlag(.95), flagC = makeFlag(1.1);
const bugle = makeBugle(); jose.torso.add(bugle); bugle.position.set(.2, .12, .02); bugle.rotation.set(0, Math.PI / 2, .3);
const lanterns = Array.from({ length: 4 }, () => makeLantern(true, true, 3.2));
lanterns.forEach((l, i) => { sol[i].hands[i % 2].add(l); l.position.set(0, -.32, 0); });
const rifles = [...sol.map(s => s.hands[1]), ...crs.slice(0, 6).map(c => c.hands[1])].map(h => { const r = makeRifle(); r.rotation.x = -Math.PI / 2; r.position.set(0, -.05, .02); h.add(r); return r; });
const heldCandles = folk.slice(0, 8).map((f, i) => { const c = makeCandle(.16, i % 3 === 0, 1.2); c.position.set(0, -.08, .05); f.hands[1].add(c); return c; });
const purse = mesh(new THREE.SphereGeometry(.07, 12, 10), mat('#6a4a2a', { roughness: .8 })); purse.scale.set(1, 1.2, .9); officer.hands[0].add(purse); purse.position.set(0, -.12, .02);
// campfire (hills)
const fire = new THREE.Group(); hills.scene.add(fire);
for (let i = 0; i < 5; i++) { const lg = mesh(new THREE.CylinderGeometry(.06, .07, .8, 8), mat('#3a2616'), 0, .08, 0); lg.rotation.set(Math.PI / 2, i / 5 * 6.28, 0); lg.rotation.order = 'YXZ'; fire.add(lg); }
const fireGlow = glow('#ff9a40', 2.4, .9); fireGlow.position.y = .4; fire.add(fireGlow);
const flames = Array.from({ length: 5 }, (_, i) => { const f = mesh(new THREE.ConeGeometry(.12, .5, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffb040' : '#ff7020', toneMapped: false, transparent: true, opacity: .9 }), (i - 2) * .06, .3, (i % 2) * .05); fire.add(f); return f; });
const fireLight = new THREE.PointLight('#ff9040', 0, 14, 1.6); fireLight.position.y = .6; fire.add(fireLight);
const tableCandle = makeCandle(.2, true, 2.6); inside.table.add(tableCandle); tableCandle.position.set(-.5, .85, -.2);
// banner with José's portrait (rendered once into a texture)
const portraitRT = new THREE.WebGLRenderTarget(512, 704, { samples: 4 });
{
  const ps = new THREE.Scene(); ps.background = new THREE.Color('#c99a4a');
  const bgc = document.createElement('canvas'); bgc.width = 64; bgc.height = 256; const bg = bgc.getContext('2d'); const gr = bg.createRadialGradient(32, 90, 4, 32, 120, 150); gr.addColorStop(0, '#fff0c8'); gr.addColorStop(.5, '#e0b060'); gr.addColorStop(1, '#8a5a24'); bg.fillStyle = gr; bg.fillRect(0, 0, 64, 256);
  ps.background = new THREE.CanvasTexture(bgc); ps.background.colorSpace = THREE.SRGBColorSpace;
  ps.add(new THREE.HemisphereLight('#fff4e0', '#6a4a30', 1.4)); const dl = new THREE.DirectionalLight('#ffe8c8', 2.4); dl.position.set(1, 2, 3); ps.add(dl);
  const pj = makeHuman(JOSE); ps.add(pj.root); pj.pose({}); pj.setExpr('calm'); pj.update(0);
  const pc = new THREE.PerspectiveCamera(24, 512 / 704, .05, 20); pc.position.set(0, 1.12, 2.1); pc.lookAt(0, 1.05, 0);
  renderer.setRenderTarget(portraitRT); renderer.render(ps, pc); renderer.setRenderTarget(null);
}
const portraitMat = new THREE.MeshBasicMaterial({ map: portraitRT.texture, toneMapped: false });
const banner = new THREE.Group(); banner.position.set(0, 8.2, -20.2); town.scene.add(banner);
banner.add(mesh(new THREE.PlaneGeometry(3.2, 4.4), portraitMat, 0, 0, .06, false, false));
banner.add(mesh(box(3.5, 4.7, .08), mat('#c9a04a', { metalness: .7, roughness: .35 }), 0, 0, 0));
banner.add(mesh(new THREE.PlaneGeometry(3.4, .7), new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 110; const g = c.getContext('2d'); g.fillStyle = '#7a1a1e'; g.fillRect(0, 0, 512, 110); g.fillStyle = '#f4e4b8'; g.font = '700 46px Cinzel'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAN JOSÉ', 256, 58); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }), 0, -2.75, .07, false, false));
inside.shrine.userData.pic.material = portraitMat;
// falling petals (town celebration)
const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(.12, .09), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: .8 }), 260);
{ const pc = ['#e84a6a', '#f0a030', '#f4e04a', '#ffffff', '#e86aa0'].map(c => new THREE.Color(c)); for (let i = 0; i < 260; i++) petals.setColorAt(i, pc[i % 5]); }
town.scene.add(petals);
// dust in the hills
const dust = Array.from({ length: 30 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#c8aa80', transparent: true, depthWrite: false, opacity: .6 })); hills.scene.add(s); return s; });

// ---------------------------------------------------------------- helpers
const LAST = { target: new THREE.Vector3(), drift: 1 };
function look(pos, target, fov = 40) { LAST.target.copy(target); cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; cam.updateProjectionMatrix(); }
const V = (a, b, u) => a.clone().lerp(b, u);
function headPos(c, dy = 1.0) { c.root.updateMatrixWorld(true); return c.head.localToWorld(v3(0, c.HR * dy, 0)); }
function faceDir(c) { const h = headPos(c); return c.head.localToWorld(v3(0, c.HR, 1)).sub(h).normalize(); }
function faceCam(c, d = 1.6, side = 0, up = 0, fov = 30, tdy = 0) { d = Math.max(d, c.opts.child ? 1.8 : 1.95); const h = headPos(c), n = faceDir(c); n.y = 0; n.normalize(); const sv = v3(-n.z, 0, n.x); look(h.clone().addScaledVector(n, d).addScaledVector(sv, side).add(v3(0, up, 0)), h.clone().add(v3(0, tdy, 0)), fov); }
const place = (o, R, x, z, ry = 0, y = 0) => { R.scene.add(o.root); o.root.visible = true; o.root.position.set(x, y, z); o.root.rotation.set(0, ry, 0); return o; };
const faceTo = (o, x, z) => { o.root.rotation.y = Math.atan2(x - o.root.position.x, z - o.root.position.z); };
const onH = (h, R, x, z, ry, rider) => { place(h, R, x, z, ry, R.hgt ? R.hgt(x, z) : 0); if (rider) { mount(h, rider); rider.root.visible = true; rider.pose({ ride: 1, arms: [[-.55, .15], [-.55, .15]], elbows: [.9, .9] }); } return h; };
const walkPh = (dist, stride = .62) => dist / stride * Math.PI;
const hg = (x, z) => hills.hgt(x, z);
let R = town; const fx = {};
const fills = [town, inside, hills].map(r => { const l = new THREE.PointLight('#ffe8d0', 0, 9, 1.4); r.scene.add(l); return l; });
function setScene(r, mood) { R = r; rp.scene = r.scene; moodSet(r, mood); renderer.toneMappingExposure = r.exposure; }
function resetAll(t) {
  Object.assign(fx, { black: 0, white: 0, place: null, title: null, letter: null, noCaps: false, capY: .64, vignette: .42, tint: null });
  humans.forEach(c => { c.root.visible = false; c.pose({}); c.setExpr('neutral'); });
  horses.forEach(h => { h.root.visible = false; h.pose('stand', 0, t); });
  [flagJ, flagC].forEach((f, i) => { f.visible = false; f.parent && f.parent.remove(f); f.scale.setScalar(i ? 1.1 : .95); });
  bugle.visible = false; lanterns.forEach(l => l.visible = false); rifles.forEach(r => r.visible = false); heldCandles.forEach(c => c.visible = false); purse.visible = false;
  town.picado.visible = false; banner.visible = false; petals.visible = false; town.decree.visible = false; town.chain.visible = false;
  town.houses.forEach(h => (h.userData.wins || []).forEach(w => w.userData.lit.emissiveIntensity = 0));
  inside.pews.visible = false; inside.stable.visible = false; inside.shrine.visible = false; inside.cell.visible = false; inside.coins.visible = false; inside.homeLetter.visible = false;
  inside.shafts.forEach(s => s.visible = true);
  fire.visible = false; fireLight.intensity = 0; dust.forEach(d => d.visible = false); hills.smoke.forEach(s => s.visible = false); hills.flashes.forEach(f => f.visible = false);
  town.church.userData.bells.forEach(b => b.rotation.set(0, 0, 0));
}
function lightsFlicker(t) {
  [...town.lampObjs, ...lanterns].forEach((l, i) => l.userData.flick(t, i));
  [...inside.candles, ...inside.shrineCandles, inside.cellCandle, ...inside.homeCandles, ...heldCandles, tableCandle].forEach((c, i) => c.userData.flick(t, i));
}
function litWindows(n = .9) { town.houses.forEach((h, i) => (h.userData.wins || []).forEach((w, j) => { if ((i + j) % 3 !== 0) w.userData.lit.emissiveIntensity = n * (.7 + ((i * 7 + j) % 5) * .1); })); }
function flagOn(f, x, y, z, ry, t, amt = 1) { R.scene.add(f); f.visible = true; f.position.set(x, y, z); f.rotation.set(0, ry, 0); f.userData.wave(t, amt); }
function handFlag(c, f, t, ry, amt = 1, dy = -1.15) { c.root.updateMatrixWorld(true); const p = c.hands[1].localToWorld(v3(0, -.05, 0)); flagOn(f, p.x, p.y + dy * f.scale.y, p.z, ry, t, amt); }
function smokeField(t, cx, cz, n = 18, spread = 30, seed = 1, col = '#d8c8b0') {
  const r = rng(seed); hills.smoke.slice(0, n).forEach((s, i) => { const x = cx + (r() - .5) * spread, z = cz + (r() - .5) * spread; const k = (t * .05 + r()) % 1; s.visible = true; s.position.set(x + k * 4, hg(x, z) + 1 + k * 5, z); const sc = 4 + r() * 6 + k * 6; s.scale.set(sc, sc * .7, 1); s.material.opacity = .28 * Math.sin(k * Math.PI); s.material.color.set(col); });
}
function muzzle(t, pts, seed = 3) { pts.forEach((p, i) => { const f = hills.flashes[i]; if (!f) return; const ph = (t * 1.7 + i * .37 + seed) % 2.3; f.visible = ph < .07; f.position.copy(p); f.scale.setScalar(.9 + (i % 3) * .3); }); }
function kickDust(t, h, i0 = 0) { h.root.updateMatrixWorld(true); const p = h.root.position; for (let k = 0; k < 6; k++) { const d = dust[(i0 + k) % dust.length]; const a = ((t * 2 + k / 6) % 1); d.visible = true; d.position.set(p.x + Math.sin(h.root.rotation.y) * (-1.2 - a * 2) + (k - 3) * .15, p.y + .3 + a * .8, p.z + Math.cos(h.root.rotation.y) * (-1.2 - a * 2)); const s = 1 + a * 2.5; d.scale.set(s, s, 1); d.material.opacity = .45 * (1 - a); } }
function placeLabel(text, t, t0, t1, sub, y) { const a = clamp((t - t0) / .6) * clamp((t1 - t) / .6); fx.place = { text, a, sub, y, line: easeOut(clamp((t - t0) / 1.2)) }; }

// ---------------------------------------------------------------- shots
const shots = []; const S = (t0, t1, fn, dis = .3) => shots.push({ t0, t1, fn, dis });
const cemZ = 118;
// cemetery night tableau (used by hook and climax)
function cemetery(t, u) {
  setScene(town, 'night'); litWindows(.6);
  place(joseB, town, 0, cemZ - 5.2, Math.PI); joseB.pose({ arms: [[0, .12], [0, .12]], elbows: [.2, .2], nod: -.08 });
  place(officer, town, .15, cemZ - 6.9, 0); officer.pose({ arms: [[-.2, .15], [-.5, .25]], elbows: [.4, 1.1] });
  [[-1.5, -6.6], [1.6, -6.4], [-2.4, -4.6], [2.3, -4.4]].forEach(([x, z], i) => { place(sol[i], town, x, cemZ + z, 0); faceTo(sol[i], 0, cemZ - 5.2); lanterns[i].visible = true; sol[i].pose({ arms: i % 2 ? [[0, .1], [-.5, .15]] : [[-.5, .15], [0, .1]], elbows: [.6, .6] }); });
}
// 0 hook: over-the-shoulder, push to José's lantern-lit face
S(0, C('hook', 1), (t, u) => { cemetery(t, u); fx.noCaps = false; joseB.setExpr('calm'); officer.setExpr('stern'); look(V(v3(-.75, 1.7, cemZ - 9.2), v3(-.45, 1.55, cemZ - 8.1), easeInOut(u)), v3(0, 1.2, cemZ - 5.2), 32); fx.black = 1 - clamp(t / 1.2); }, 0);
S(C('hook', 1), C('refused'), (t, u) => { cemetery(t, u); officer.pose({ arms: [[-.2, .15], [-.9, .3]], elbows: [.4, .9], talk: 1 }); officer.setExpr('stern'); faceCam(officer, 1.5, -.35, .02, 28); });
S(C('refused'), C('refused', 1), (t, u) => { cemetery(t, u); const k = t - C('refused'); joseB.pose({ yaw: Math.sin(k * 5.5) * .16 * clamp(1 - k), nod: -.05 }); joseB.setExpr('firm'); faceCam(joseB, 1.25, .25, .0, 28); });
// title: dawn over the church
S(C('refused', 1), C('born'), (t, u) => { setScene(town, 'dawn'); look(V(v3(9, 2.2, 16), v3(7, 6, 10), easeInOut(u)), V(v3(0, 9, -22), v3(0, 13, -22), easeInOut(u)), 46);
  fx.title = { main: 'JOSÉ SÁNCHEZ\nDEL RÍO', sub: '1913 · 1928', a: clamp((t - C('refused', 1) - .3) / .8), y: .17 }; fx.noCaps = true; }, .9);
// born: aerial descending over Sahuayo
S(C('born'), C('born', 1), (t, u) => { setScene(town, 'day'); look(V(v3(26, 46, 110), v3(18, 30, 80), easeInOut(u)), v3(0, 4, -10), 42); placeLabel('SAHUAYO, MICHOACÁN', t, C('born'), C('born', 1), '1913'); }, .8);
S(C('born', 1), C('grew'), (t, u) => { setScene(town, 'day'); const k = t - C('born', 1);
  folk.slice(0, 9).forEach((f, i) => { const r = rng(i + 5); const x0 = -9 + r() * 10, z0 = 2 + r() * 10, dir = r() * 6.28, d = k * (.7 + r() * .4); place(f, town, x0 + Math.sin(dir) * d, z0 + Math.cos(dir) * d, dir); f.pose({ walk: walkPh(d) + i }); f.setExpr(i % 2 ? 'smile' : 'calm'); });
  place(jose, town, -3 + k * 1.6, 12 - k * .6, Math.PI / 2 - .35); jose.pose({ walk: walkPh(k * 1.7) * 1.3, walkAmt: 1.2 }); jose.setExpr('smile');
  look(V(v3(-9, 1.6, 17), v3(-6.5, 1.7, 16.5), easeInOut(u)), V(v3(-3, 2.2, 6), v3(0, 2.4, 4), u), 44); });
// grew: brothers in the plaza / home altar
S(C('grew'), C('grew', 1), (t, u) => { setScene(town, 'golden'); const k = t - C('grew');
  [jose, kbros[0], kbros[1]].forEach((b, i) => { place(b, town, -5 + i * 1.1 + k * .2, 10 - k * 1.3 - (i % 2) * .5, Math.PI + .1); b.pose({ walk: walkPh(k * 1.3) + i * .8 }); b.setExpr('smile'); });
  look(V(v3(-2.6, 1.0, 3.6), v3(-2.9, 1.05, 4.2), u), v3(-4.2, 1.0, 9), 40); });
S(C('grew', 1), C('changed'), (t, u) => { setScene(inside, 'home'); inside.shafts.forEach(s => s.visible = false);
  place(mother, inside, 60, -2.2, Math.PI); mother.pose({ kneel: 1, arms: [[-1.0, .05], [-1.0, .05]], elbows: [1.4, 1.4], nod: .15, eyesClosed: .9 }); mother.setExpr('tender');
  [jose, kbros[0], kbros[1]].forEach((b, i) => { place(b, inside, 59.2 + i * .8 + (i ? .4 : 0), -1.4 + (i ? .3 : 0), Math.PI); b.pose({ kneel: 1, arms: [[-1.0, .05], [-1.0, .05]], elbows: [1.4, 1.4], nod: .2, eyesClosed: .9 }); b.setExpr('calm'); });
  look(V(v3(63.1, 1.45, -3.35), v3(62.8, 1.4, -3.2), easeInOut(u)), v3(59.9, .85, -1.6), 42); });
// changed: soldiers march into the plaza at dusk
S(C('changed'), C('changed', 1), (t, u) => { setScene(town, 'dusk'); const k = t - C('changed'); litWindows(.7);
  sol.forEach((s, i) => { const row = Math.floor(i / 2), x = (i % 2 ? .9 : -.9); place(s, town, x, 30 - k * 1.3 - row * 1.6, Math.PI); s.pose({ walk: walkPh(k * 1.3), arms: [[0, .1], [-.2, .1]], elbows: [.2, .5] }); s.setExpr('stern'); rifles[i].visible = true; });
  look(V(v3(2.4, .45, 16.5), v3(2.0, .5, 17.2), u), v3(0, 1.6, 24), 44); placeLabel('1926', t, C('changed'), C('changed', 1) + .3); });
S(C('changed', 1), C('changed', 2), (t, u) => { setScene(town, 'dusk'); town.decree.visible = true; town.chain.visible = true; litWindows(.7);
  place(officer, town, 1.3, -19.4, -Math.PI * .9); officer.pose({ arms: [[0, .1], [-1.5, .2]], elbows: [.1, .5] }); officer.setExpr('stern');
  place(sol[0], town, -1.6, -18.4, Math.PI * .85); rifles[0].visible = true; sol[0].setExpr('stern');
  look(V(v3(-.6, 2.0, -16.0), v3(-.2, 2.35, -17.6), easeInOut(u)), v3(0, 2.4, -20.1), 38); });
S(C('changed', 2), C('cristeros'), (t, u) => { setScene(town, 'night'); const k = t - C('changed', 2); litWindows(1);
  [0, 1, 2].forEach(i => { place(sol[i], town, -1.2 + i * 1.1, 60 - k * 1.0 - (i % 2) * .7, Math.PI); sol[i].pose({ walk: walkPh(k) + i }); sol[i].setExpr('stern'); lanterns[i].visible = true; rifles[i].visible = i === 1; });
  place(sol[3], town, -4.1, 52, -Math.PI / 2); sol[3].pose({ arms: [[0, .1], [-1.4 + Math.max(0, Math.sin(k * 9)) * .25, .1]], elbows: [.2, .5] }); lanterns[3].visible = false;
  place(folk[1], town, -4.95, 50.4, Math.PI / 2); folk[1].setExpr('worry');
  look(V(v3(2.8, 1.5, 44), v3(2.2, 1.6, 45.2), u), v3(-2, 1.9, 54), 42); });
// cristeros
S(C('cristeros'), C('cristeros', 1), (t, u) => { setScene(hills, 'battle'); const k = t - C('cristeros');
  crs.forEach((c, i) => { const x = -9 + i * 2.4 + Math.sin(i) * .6, z = -14 + (i % 2) * 1.4 + k * .9; place(c, hills, x, z, 0, hg(x, z)); c.pose({ walk: walkPh(k * .9) + i }); c.setExpr('firm'); if (i < 6) rifles[8 + i].visible = true; });
  look(V(v3(1, .6, 2), v3(1, .7, 1), u), v3(0, 3.2, -14), 40); fx.tint = 'rgba(255,190,120,.16)'; }, .7);
S(C('cristeros', 1), C('cristeros', 2), (t, u) => { setScene(hills, 'morning'); const k = t - C('cristeros', 1);
  const riders = [general, crs[0], crs[1], crs[2]]; [hG, ...hC.slice(0, 3)].forEach((h, i) => { const x = -3.5 + i * 2.4, z = -18 + k * 3.4 - (i % 2) * 2; onH(h, hills, x, z, 0, riders[i]); h.pose('walk', k * 5.2 + i, t); riders[i].setExpr('firm'); kickDust(t, h, i * 6); });
  crs[1].pose({ ride: 1, arms: [[-.55, .15], [-2.7, .1]], elbows: [.9, .2] }); handFlag(crs[1], flagC, t, Math.PI + .3, 1);
  look(V(v3(1.5, 1.6, 2.5), v3(1.2, 1.7, 1.5), u), v3(-.5, 2.2, -10 + k * 2.5), 44); });
S(C('cristeros', 2), C('mother'), (t, u) => { setScene(hills, 'morning'); const k = t - C('cristeros', 2);
  crs.slice(0, 6).forEach((c, i) => { const x = -3 + i * 1.2, z = -4 - (i % 2) * 1.3; place(c, hills, x, z, 0, hg(x, z)); c.pose({ arms: [[0, .1], [-2.6 - Math.sin(k * 3 + i) * .1, .2]], elbows: [.2, .2], nod: -.2 }); c.setExpr('shout'); rifles[8 + i].visible = true; });
  flagC.scale.setScalar(1.6); flagOn(flagC, -.3, hg(0, -6), -6.5, Math.PI + .2, t, 1.1);
  look(V(v3(.8, .5, 1.8), v3(.5, .4, 1.2), u), v3(0, 3.2, -6), 42); });
// mother: brothers ride away, José watches
S(C('mother'), C('mother', 1), (t, u) => { setScene(town, 'golden'); const k = t - C('mother');
  [bros[0], bros[1]].forEach((b, i) => { const h = hC[i + 1]; onH(h, town, -1 + i * 1.6, 44 + k * 3.0 + i * 1.2, 0, b); h.pose('walk', k * 5 + i, t); b.setExpr('firm'); });
  place(jose, town, -3.6, 36.5, .5); jose.pose({ arms: [[0, .1], [-.3, .3]], elbows: [.2, .6], yaw: -.2 }); jose.setExpr('awe');
  place(mother, town, -4.4, 35.6, .6); mother.setExpr('worry');
  look(V(v3(-4.6, 1.7, 29.6), v3(-4.5, 1.68, 30.1), u), v3(-1.2, 1.3, 45), 44); });
S(C('mother', 1), C('heaven'), (t, u) => { setScene(town, 'golden'); const k = t - C('mother', 1);
  place(jose, town, -3.6, 36.5, -2.2); jose.setExpr('awe'); jose.pose({ look: [0, .3] });
  place(mother, town, -4.4, 35.6, .9); mother.setExpr('sad'); mother.pose({ yaw: Math.sin(k * 4) * .14 * clamp(2 - k), arms: [[-.6, .1], [-.2, .1]], elbows: [.8, .4], talk: k > .4 && k < 1.8 ? 1 : 0 });
  faceCam(mother, 1.95, -.85, -.02, 28); });
S(C('heaven'), C('heaven', 1), (t, u) => { setScene(town, 'golden'); place(jose, town, -3.75, 36.35, -2.4); place(mother, town, -4.35, 35.75, .95); jose.setExpr('calm'); mother.setExpr('sad'); jose.pose({ look: [0, .35] });
  look(V(v3(-1.3, 1.25, 33.4), v3(-1.6, 1.25, 33.7), u), v3(-4.05, 1.15, 36.05), 40); });
S(C('heaven', 1), C('flag'), (t, u) => { setScene(town, 'golden'); place(jose, town, -3.6, 36.5, -2.3); place(mother, town, -4.4, 35.6, .95); jose.setExpr('tender'); jose.pose({ talk: 1, look: [0, .35], nod: -.06 }); mother.setExpr('sad');
  faceCam(jose, V(v3(1.5, 0, 0), v3(1.2, 0, 0), easeInOut(u)).x, -.3, .03, 28); });
// flag: General Mendoza accepts him
S(C('flag'), C('flag', 1), (t, u) => { setScene(hills, 'morning');
  onH(hG, hills, 0, -2, -.4, general); general.pose({ ride: 1, arms: [[-.55, .15], [-.55, .15]], elbows: [.9, .9], nod: .2 + Math.max(0, Math.sin((t - C('flag')) * 3)) * .12 * clamp(2.5 - (t - C('flag'))), yaw: .25 }); general.setExpr('calm');
  place(jose, hills, 1.4, .1, -2.4, hg(1.4, .1)); jose.pose({ look: [0, .6], nod: -.35 }); jose.setExpr('awe');
  look(V(v3(3.3, .9 + hg(3, 1.3), 1.6), v3(3.0, 1.0 + hg(3, 1.3), 1.2), u), v3(-.2, 2.3 + hg(0, -2), -2), 38); });
S(C('flag', 1), C('nick'), (t, u) => { setScene(hills, 'morning'); const k = t - C('flag', 1);
  onH(hJ, hills, 0, 0, .3, jose); jose.pose({ ride: 1, arms: [[-.6, .15], [-2.75, .05]], elbows: [.9, .15], nod: -.15 }); jose.setExpr('smile'); bugle.visible = true; hJ.pose('stand', 0, t);
  handFlag(jose, flagJ, t, Math.PI + .5, 1.0);
  look(V(v3(5.0, 1.5 + hg(5, 1.5), 1.6), v3(4.4, 1.6 + hg(5, 1.5), 1.3), easeInOut(u)), v3(0, 2.2 + hg(0, 0), 0), 42); });
// nick: campfire
function camp(t) { setScene(hills, 'dusk'); fire.visible = true; fire.position.set(0, hg(0, 0), 0); fireLight.intensity = 9 + Math.sin(t * 13) * 1.2 + Math.sin(t * 7) * .8; flames.forEach((f, i) => { f.scale.set(1, .8 + Math.sin(t * 11 + i * 2) * .25, 1); }); fireGlow.material.opacity = .8 + Math.sin(t * 9) * .1;
  const ring = [[jose, 1.6, 'smile'], [crs[0], .4, 'smile'], [crs[2], -.6, 'calm'], [general, -1.7, 'smile'], [crs[3], 2.6, 'smile'], [crs[4], 3.6, 'calm']];
  ring.forEach(([c, a, e], i) => { const x = Math.sin(a) * 1.9, z = Math.cos(a) * 1.9; place(c, hills, x, z, 0, hg(x, z)); faceTo(c, 0, 0); c.pose({ kneel: c === jose ? .9 : 1, arms: [[-.6, .1], [-.5, .1]], elbows: [1, 1] }); c.setExpr(e); }); }
S(C('nick'), C('nick', 1), (t, u) => { camp(t); const k = t - C('nick'); crs[0].pose({ kneel: 1, arms: [[-.6, .1], [-1.2 + Math.sin(k * 4) * .1, .5]], elbows: [1, .5], talk: 1, yaw: .3 }); crs[0].setExpr('smile');
  look(V(v3(5.2, 2.0 + hg(5, -3), -4.2), v3(4.8, 1.9 + hg(5, -3), -3.8), u), v3(0, .7 + hg(0, 0), 0), 42); placeLabel('“TARSICIO”', t, C('nick') + .5, C('nick', 1) + 1.5, null, .14); }, .7);
S(C('nick', 1), C('battle'), (t, u) => { camp(t); jose.setExpr('smile'); jose.pose({ kneel: .9, arms: [[-.6, .1], [-.5, .1]], elbows: [1, 1], nod: .1 }); faceCam(jose, 1.35, .35, .05, 30); placeLabel('“TARSICIO”', t, C('nick') + .5, C('nick', 1) + 1.5, null, .14); });
// battle
function battleBg(t, cz) { smokeField(t, 0, cz - 25, 22, 50, 5); muzzle(t, [v3(-14, hg(-14, cz - 30) + 1.4, cz - 30), v3(-6, hg(-6, cz - 34) + 1.3, cz - 34), v3(9, hg(9, cz - 28) + 1.5, cz - 28), v3(16, hg(16, cz - 33) + 1.2, cz - 33), v3(2, hg(2, cz - 38) + 1.3, cz - 38)]); }
S(C('battle'), C('battle', 1) - 2.1, (t, u) => { setScene(hills, 'battle'); const k = t - C('battle');
  const rs = [general, jose, crs[0], crs[1], crs[2]]; [hG, hJ, hC[0], hC[1], hC[2]].forEach((h, i) => { const x = -6 + i * 3, z = 10 - k * 9 - (i % 2) * 3; onH(h, hills, x, z, Math.PI, rs[i]); h.pose('gallop', k * 9 + i, t); rs[i].setExpr('firm'); kickDust(t, h, i * 6); });
  jose.pose({ ride: 1, arms: [[-.6, .15], [-2.7, .05]], elbows: [.9, .15] }); handFlag(jose, flagJ, t, -.3, 1.2);
  battleBg(t, 10 - k * 9); { const zc = 10 - k * 9 - 1.5; look(v3(5, 2.3 + hg(5, zc - 15), zc - 15), v3(0, 1.8 + hg(0, zc), zc), 40); } fx.tint = 'rgba(255,170,100,.16)'; }, .5);
S(C('battle', 1) - 2.1, C('battle', 1), (t, u) => { setScene(hills, 'battle'); const k = t - C('battle', 1) + 2.1;
  const z = -10 - k * 9; onH(hJ, hills, 0, z, Math.PI, jose); hJ.pose('gallop', k * 9, t); jose.pose({ ride: 1, arms: [[-.6, .15], [-2.7, .05]], elbows: [.9, .15], nod: -.1 }); jose.setExpr('firm'); handFlag(jose, flagJ, t, -.3, 1.2); kickDust(t, hJ, 0);
  onH(hG, hills, -2.6, z - 1.5, Math.PI, general); hG.pose('gallop', k * 9 + 1, t); general.setExpr('firm');
  battleBg(t, z); look(v3(3.2, 2.0 + hg(3, z + 1), z - 2.5), v3(0, 2.1 + hg(0, z), z), 36); fx.tint = 'rgba(255,170,100,.16)'; });
// the general's horse falls
const fallZ = -40;
S(C('battle', 1), C('horse'), (t, u) => { setScene(hills, 'battle'); const k = t - C('battle', 1);
  onH(hG, hills, -1, fallZ, Math.PI * .9); hG.pose(k < .5 ? 'rear' : 'down', 0, t); if (k >= .5) hG.root.position.y = hg(-1, fallZ) - .15;
  place(general, hills, .4, fallZ - 1.4, Math.PI * .8, hg(.4, fallZ - 1.4)); general.pose({ kneel: 1, arms: [[-.4, .3], [-.8, .2]], elbows: [.6, .8], nod: .15 }); general.setExpr('worry');
  for (let i = 0; i < 6; i++) { const d = dust[i]; d.visible = true; const a = clamp((k - .4) / 1.6); d.position.set(-1 + (i - 3) * .7, hg(-1, fallZ) + .3 + a * 1.2, fallZ + (i % 2)); d.scale.setScalar(1.5 + a * 3); d.material.opacity = .6 * (1 - a); }
  battleBg(t, fallZ); look(V(v3(5.5, 1.6 + hg(5, fallZ + 4), fallZ + 5), v3(5, 1.5 + hg(5, fallZ + 4), fallZ + 4.4), u), v3(-.3, .9 + hg(0, fallZ), fallZ - .5), 40); fx.tint = 'rgba(255,170,100,.16)'; });
// José gives his horse
function horseGift(t) { setScene(hills, 'battle'); hG.root.visible = false;
  onH(hJ, hills, 1.6, fallZ - 2.4, -Math.PI / 2 + .3); hJ.pose('stand', 0, t);
  place(jose, hills, .9, fallZ - 1.1, -2.3, hg(.9, fallZ - 1.1)); place(general, hills, -.5, fallZ - 1.8, 1.1, hg(-.5, fallZ - 1.8));
  battleBg(t, fallZ); fx.tint = 'rgba(255,170,100,.16)'; }
S(C('horse'), C('horse', 1), (t, u) => { horseGift(t); const k = t - C('horse'); jose.pose({ arms: [[0, .1], [-1.2 * easeOut(clamp(k / 1.2)), .2]], elbows: [.2, .3] }); jose.setExpr('firm'); general.pose({ arms: [[-.3, .2], [-.5 * clamp(k - 1), .2]], elbows: [.5, .5] }); general.setExpr('worry'); bugle.visible = true;
  look(V(v3(.3, 1.4 + hg(.3, fallZ + 4.5), fallZ + 4.8), v3(.4, 1.35 + hg(.3, fallZ + 4.5), fallZ + 4.2), u), v3(.4, 1.0 + hg(.4, fallZ - 1.6), fallZ - 1.6), 40); });
S(C('horse', 1), C('horse', 2), (t, u) => { horseGift(t); jose.pose({ arms: [[0, .1], [-1.0, .2]], elbows: [.2, .4], talk: 1, nod: -.12 }); jose.setExpr('firm'); bugle.visible = true; general.setExpr('worry'); faceCam(jose, V(v3(1.5, 0, 0), v3(1.25, 0, 0), u).x, .3, .05, 28); });
S(C('horse', 2), C('captured'), (t, u) => { horseGift(t); jose.pose({ arms: [[0, .1], [-1.0, .2]], elbows: [.2, .4], talk: 1 }); jose.setExpr('firm'); bugle.visible = true; general.setExpr('awe'); general.pose({ nod: -.12, arms: [[-.3, .2], [-.6, .2]], elbows: [.5, .5] }); faceCam(general, 1.5, -.35, .06, 28); });
S(C('captured'), C('captured', 1), (t, u) => { setScene(hills, 'battle'); const k = t - C('captured'); const z = fallZ - 4 - k * 9;
  onH(hJ, hills, -1.5, z, Math.PI + .25, general); hJ.pose('gallop', k * 9, t); general.setExpr('firm'); kickDust(t, hJ, 0);
  place(jose, hills, 1, fallZ - 1.2, Math.PI + .1, hg(1, fallZ - 1.2)); jose.pose({ arms: [[0, .1], [0, .1]], elbows: [.2, .2] }); jose.setExpr('calm'); bugle.visible = true;
  battleBg(t, fallZ); look(v3(2.6, 1.5 + hg(2.6, fallZ + 2.5), fallZ + 2.5), v3(0, 1.6 + hg(0, fallZ - 6), fallZ - 7), 40); fx.tint = 'rgba(255,170,100,.16)'; });
S(C('captured', 1), C('letter'), (t, u) => { setScene(hills, 'battle'); const k = t - C('captured', 1);
  place(jose, hills, 1, fallZ - 1.2, .4, hg(1, fallZ - 1.2)); jose.pose({ arms: [[0, .1], [0, .1]], elbows: [.2, .2], nod: .05 }); jose.setExpr('calm'); bugle.visible = true;
  sol.slice(0, 5).forEach((s, i) => { const a = -1.2 + i * .6, d = 6 - easeOut(clamp(k / 1.6)) * 2.6; const x = 1 + Math.sin(a) * d, z = fallZ - 1.2 + Math.cos(a) * d; place(s, hills, x, z, 0, hg(x, z)); faceTo(s, 1, fallZ - 1.2); s.pose({ walk: walkPh(k * 1.5) + i, walkAmt: clamp(1.6 - k) , arms: [[-1.2, .1], [-1.3, .1]], elbows: [.8, .9] }); s.setExpr('stern'); rifles[i].visible = true; rifles[i].rotation.x = -.15; });
  smokeField(t, 1, fallZ - 14, 14, 22, 7); look(V(v3(-3.8, 3.4 + hg(-3, fallZ + 4), fallZ + 4.5), v3(-3.2, 3.2 + hg(-3, fallZ + 4), fallZ + 4), u), v3(1, 1 + hg(1, fallZ - 1), fallZ - 1.2), 40); fx.tint = 'rgba(255,170,100,.16)'; });
// prison / letter
function cellScene(t, m = 'stable') { setScene(inside, m); inside.stable.visible = true; inside.cell.visible = true;
  place(jose, inside, 4.6, -19.25, Math.PI); jose.pose({ kneel: 1, arms: [[-.8, .1], [-.9, .15]], elbows: [1.2, 1.1], nod: .32 }); jose.setExpr('calm');
  onH(hS[0], inside, -3.6, -12, .4); onH(hS[1], inside, -3.4, -15.5, .9); }
S(C('letter'), C('letter', 1), (t, u) => { cellScene(t); const k = t - C('letter'); jose.pose({ kneel: 1, arms: [[-.8, .1], [-.95 + Math.sin(k * 7) * .04, .15 + Math.sin(k * 3.3) * .04]], elbows: [1.2, 1.1], nod: .32 });
  look(V(v3(2.2, 1.6, -16.4), v3(2.6, 1.4, -16.9), easeInOut(u)), v3(4.5, .8, -19.6), 40); }, .7);
S(C('letter', 1), C('letter', 2), (t, u) => { cellScene(t); const k = t - C('letter', 1); jose.pose({ kneel: 1, arms: [[-.8, .1], [-.95 + Math.sin(k * 7) * .04, .15 + Math.sin(k * 3.3) * .04]], elbows: [1.2, 1.1], nod: .3, look: [0, -.6] });
  faceCam(jose, 1.3, -.45, .25, 32, -.1); letter(t); fx.capY = .8; });
S(C('letter', 2), C('letter2'), (t, u) => { setScene(inside, 'homeNight'); inside.homeLetter.visible = false;
  place(mother, inside, 63.4, -.6, -Math.PI / 2 - .3); mother.pose({ arms: [[-1.0, .1], [-1.0, .1]], elbows: [.9, .9], nod: .3 }); mother.setExpr('sad'); mother.hands[1].add(inside.homeLetter); inside.homeLetter.visible = true; inside.homeLetter.position.set(-.08, -.08, .06); inside.homeLetter.rotation.set(-.4, 0, 0);
  look(V(v3(61.3, 1.75, 1.4), v3(61.5, 1.72, 1.1), u), v3(63.3, 1.42, -.6), 38); letter(t); fx.capY = .8; });
function letter(t) { const t0 = C('letter', 1), lines = ['My dear mother,', 'I was made a prisoner in battle', 'today. I think I am going to die.', 'But it does not matter, Mama.', 'Resign yourself to the will of God.', 'I die very happy.', '                     José']; const n = lines.slice(0, 4).join('').length, n2 = lines.join('').length;
  let chars = t < C('letter2') ? (t - t0) / (C('letter2') - .6 - t0) * n : n + (t - C('letter2')) / (C('church') - 1.2 - C('letter2')) * (n2 - n);
  fx.letter = { lines, chars, a: clamp((t - t0) / .5) * clamp((C('church') - t) / .4), y: .08 }; }
S(C('letter2'), C('letter2', 1), (t, u) => { setScene(inside, 'homeNight'); place(mother, inside, 63.4, -.6, -Math.PI / 2 - .3); mother.pose({ arms: [[-1.0, .1], [-1.0, .1]], elbows: [.9, .9], nod: .2, eyesClosed: .9 }); mother.setExpr('tender'); mother.hands[1].add(inside.homeLetter); inside.homeLetter.visible = true;
  faceCam(mother, 1.4, -.4, .05, 28); letter(t); fx.capY = .8; });
S(C('letter2', 1), C('church'), (t, u) => { cellScene(t); jose.pose({ kneel: 1, arms: [[-.8, .1], [-.9, .15]], elbows: [1.2, 1.1], nod: -.25, look: [0, .5] }); jose.setExpr('calm'); faceCam(jose, 1.35, .4, -.1, 30, .02); letter(t); fx.capY = .8; });
// the church as stable/prison
S(C('church'), C('church', 1), (t, u) => { setScene(town, 'night'); litWindows(.5);
  [[-1.6, -18.8], [1.7, -18.6]].forEach(([x, z], i) => { place(sol[i], town, x, z, 0); sol[i].setExpr('stern'); rifles[i].visible = true; lanterns[i].visible = i === 0; });
  look(V(v3(3, 1.6, 4), v3(2, 1.9, -3), easeInOut(u)), v3(0, 5, -21), 44); }, .6);
S(C('church', 1), C('offers'), (t, u) => { setScene(inside, 'stable'); inside.stable.visible = true; inside.cell.visible = true;
  place(jose, inside, 4.2, -19.4, -.6); jose.pose({ kneel: 1, arms: [[-.4, .1], [-.4, .1]], elbows: [.6, .6], nod: .1 }); jose.setExpr('calm');
  onH(hS[0], inside, -3.6, -12, .4); onH(hS[1], inside, -3.4, -15.5, .9); hS[0].pose('stand', 0, t); hS[1].pose('stand', 0, t + 3);
  look(V(v3(-2.2, 2.2, -7), v3(-1.6, 2.0, -9.5), easeInOut(u)), v3(2.8, .9, -18.5), 44); });
S(C('offers'), C('offers', 1), (t, u) => { setScene(inside, 'homeNight'); inside.coins.visible = true;
  place(father, inside, 62.4, -.1, 0); father.pose({ arms: [[-.9, .1], [-.9, .1]], elbows: [.6, .6], nod: .35, bow: .15 }); father.setExpr('worry');
  place(mother, inside, 63.4, .6, -1.9); mother.setExpr('worry');
  look(V(v3(60.4, 2.5, 3.4), v3(60.7, 2.4, 3.0), u), v3(62.4, 1.05, .4), 40); });
S(C('offers', 1), C('offers', 1) + 2.3, (t, u) => { setScene(inside, 'stable'); inside.stable.visible = true; inside.cell.visible = true; purse.visible = true;
  place(jose, inside, 4.2, -19.4, -.9); jose.pose({ look: [0, .4] }); jose.setExpr('calm');
  place(officer, inside, 2.9, -17.6, 2.4); officer.pose({ arms: [[-.9, .3], [-.8, .1, -.5]], elbows: [.6, .2], talk: 1 }); officer.setExpr('neutral');
  look(V(v3(5.8, 1.5, -20.6), v3(5.7, 1.5, -20.4), u), v3(2.9, 1.45, -17.6), 36); });
S(C('offers', 1) + 2.3, C('offers', 2), (t, u) => { setScene(inside, 'stable'); inside.stable.visible = true; inside.cell.visible = true; purse.visible = true;
  place(jose, inside, 4.2, -19.4, -.9); place(officer, inside, 2.9, -17.6, 2.4); officer.pose({ arms: [[-.9, .3], [-1.3, .1, -.4]], elbows: [.6, .2], talk: 1, nod: .05 }); officer.setExpr('smile'); faceCam(officer, 1.5, .35, .02, 28); });
S(C('offers', 2), C('no'), (t, u) => { setScene(inside, 'stable'); inside.stable.visible = true; inside.cell.visible = true;
  place(jose, inside, 4.2, -19.4, -.9); jose.pose({ look: [.1, .3] }); jose.setExpr('calm'); place(officer, inside, 2.9, -17.6, 2.4);
  faceCam(jose, V(v3(1.6, 0, 0), v3(1.3, 0, 0), easeInOut(u)).x, -.35, .05, 28); });
S(C('no'), C('night'), (t, u) => { setScene(inside, 'stable'); inside.stable.visible = true; inside.cell.visible = true; const k = t - C('no');
  place(jose, inside, 4.2, -19.4, -.9); jose.pose({ yaw: Math.sin(k * 5.5) * .15 * clamp(1.4 - k), look: [.1, .2] }); jose.setExpr('firm'); faceCam(jose, 1.2, .2, .02, 28); });
// the walk to the cemetery
function proc(t, k, z0, speed = .55) {
  setScene(town, 'night'); litWindows(.9); const z = z0 + k * speed;
  place(joseB, town, 0, z, 0); joseB.pose({ walk: walkPh(k * speed, .5), walkAmt: .7, arms: [[0, .12], [0, .12]], elbows: [.25, .25], bow: .04 }); joseB.setExpr('firm');
  [[-1.1, -1.2], [1.1, -1.0], [-1.0, 1.4], [1.2, 1.5]].forEach(([x, dz], i) => { place(sol[i], town, x, z + dz, 0); sol[i].pose({ walk: walkPh(k * speed, .55) + i, walkAmt: .7 }); sol[i].setExpr('stern'); lanterns[i].visible = true; });
  [[-4.6, 64, Math.PI / 2], [4.5, 70, -Math.PI / 2], [-4.6, 76, Math.PI / 2], [4.6, 82, -Math.PI / 2], [-4.5, 88, Math.PI / 2], [4.6, 58, -Math.PI / 2], [-4.6, 94, Math.PI / 2], [4.6, 96, -Math.PI / 2]].forEach(([x, zz, ry], i) => { place(folk[i], town, x, zz, ry); faceTo(folk[i], 0, z); folk[i].setExpr(i % 2 ? 'sad' : 'tender'); folk[i].pose({ arms: [[0, .1], [-.9, .1]], elbows: [.2, 1.2] }); heldCandles[i].visible = true; });
  return z; }
const zWalk0 = 56;
S(C('night'), C('night', 1), (t, u) => { const k = t - C('night'); const z = proc(t, k + 0, zWalk0); look(V(v3(7, 9, z - 10), v3(6, 8, z - 7), u), v3(0, 1, z + 2), 42); placeLabel('10 · FEBRERO · 1928', t, C('night') + .2, C('night', 1) + .5); }, .9);
S(C('night', 1), C('night', 2), (t, u) => { const k = t - C('night') ; const z = proc(t, k, zWalk0); look(v3(.05, .26, z + 1.05), v3(0, .06, z + .05), 44); fx.vignette = .55; });
S(C('night', 2), C('cried'), (t, u) => { const k = t - C('night'); const z = proc(t, k, zWalk0); look(v3(-.5, 1.55, z + 4.6 + k * 0), v3(0, 1.2, z), 36); });
S(C('cried'), C('cried', 1), (t, u) => { const k = t - C('night'); const z = proc(t, k, zWalk0); joseB.setExpr('worry'); joseB.pose({ walk: walkPh(k * .55, .5), walkAmt: .7, arms: [[0, .12], [0, .12]], elbows: [.25, .25], nod: -.08 }); faceCam(joseB, 1.5, .25, .0, 30); });
S(C('cried', 1), C('last'), (t, u) => { const k = t - C('night'); const z = proc(t, k, zWalk0); joseB.setExpr('shout'); joseB.pose({ walk: walkPh(k * .55, .5), walkAmt: .6, arms: [[0, .12], [0, .12]], elbows: [.25, .25], nod: -.3, talk: 1 }); const h = headPos(joseB); look(v3(h.x + .4, h.y - .55, h.z + 1.5), h.clone().add(v3(0, .05, 0)), 34); });
// cemetery climax
S(C('last'), C('last', 1), (t, u) => { cemetery(t, u); joseB.setExpr('calm'); look(V(v3(1.0, 2.2, cemZ - 17), v3(.7, 2.0, cemZ - 15), easeInOut(u)), v3(0, 1.5, cemZ - 5.6), 38); }, .7);
S(C('last', 1), C('answer'), (t, u) => { cemetery(t, u); officer.pose({ arms: [[-.2, .15], [-.9, .3]], elbows: [.4, .9], talk: 1 }); officer.setExpr('stern'); faceCam(officer, 1.45, .35, .03, 28); });
S(C('answer'), C('answer', 1), (t, u) => { cemetery(t, u); joseB.setExpr('calm'); joseB.pose({ look: [0, .1] }); faceCam(joseB, 1.35, -.25, .0, 28); });
S(C('answer', 1), C('answer', 1) + 1.6, (t, u) => { cemetery(t, u); joseB.setExpr('shout'); joseB.pose({ nod: -.28, talk: 1, arms: [[0, .12], [0, .12]], elbows: [.2, .2] }); const h = headPos(joseB); look(V(v3(h.x - .3, h.y - .5, h.z - 1.45), v3(h.x - .3, h.y - .6, h.z - 1.3), u), h.clone().add(v3(0, .08, 0)), 32); });
S(C('answer', 1) + 1.6, C('fourteen'), (t, u) => { setScene(town, 'night'); fx.noCaps = true; look(V(v3(0, 2, cemZ - 5), v3(0, 2.2, cemZ - 5), u), V(v3(0, 18, cemZ + 30), v3(0, 40, cemZ + 20), easeInOut(u)), 50); }, .8);
S(C('fourteen'), C('grave'), (t, u) => { setScene(town, 'dawn'); look(V(v3(7.4, 1.0, cemZ + 6.3), v3(7.0, .9, cemZ + 5.6), easeInOut(u)), v3(5.5, .5, cemZ + 2.2), 34); }, 1.0);
S(C('grave'), C('grave', 1), (t, u) => { setScene(town, 'dawn'); place(mother, town, 5.0, cemZ + 4.1, Math.PI); mother.pose({ kneel: 1, arms: [[-1.0, .05], [-1.0, .05]], elbows: [1.4, 1.4], nod: .3, eyesClosed: .9 }); mother.setExpr('tender');
  place(father, town, 6.5, cemZ + 4.9, Math.PI + .3); father.pose({ nod: .3, arms: [[-.2, .1], [-.2, .1]], elbows: [.4, .4] }); father.setExpr('sad');
  look(V(v3(3.6, 1.25, cemZ - .4), v3(3.8, 1.2, cemZ + .1), u), v3(5.6, .75, cemZ + 4.3), 40); });
S(C('grave', 1), C('blessed'), (t, u) => { setScene(town, 'dusk'); const k = t - C('grave', 1);
  folk.slice(0, 8).forEach((f, i) => { const a = -1.2 + i * .34, d = 2.6 + (i % 2) * .6; const x = 5.5 + Math.sin(a) * d, z = cemZ + 2.5 + Math.cos(a) * d; place(f, town, x, z, 0); faceTo(f, 5.5, cemZ + 2.5); f.pose({ arms: [[0, .1], [-.9, .1]], elbows: [.2, 1.2], nod: .2 }); f.setExpr('tender'); heldCandles[i].visible = true; });
  look(V(v3(5.5, 1.7, cemZ - 2.2), v3(5.5, 1.6, cemZ - 1.4), u), v3(5.5, 1.1, cemZ + 4.5), 42); });
// beatification / canonization
function fiesta(t) { setScene(town, 'day'); town.picado.visible = true; banner.visible = true; petals.visible = true;
  const r = rng(4); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < 260; i++) { const x = (r() - .5) * 30, z = -16 + r() * 30, sp = .5 + r() * .6, y = 12 - ((t * sp + r() * 12) % 12); q.setFromEuler(new THREE.Euler(t * (1 + r()) + i, t * .7 + i, 0)); m4.compose(v3(x + Math.sin(t + i) * .4, y, z), q, v3(1, 1, 1)); petals.setMatrixAt(i, m4); } petals.instanceMatrix.needsUpdate = true;
  folk.forEach((f, i) => { const x = -9 + (i % 6) * 3.4 + (i > 5 ? 1.7 : 0), z = -10 + (i > 5 ? 3 : 0); place(f, town, x, z, Math.PI); f.pose({ nod: -.25, arms: i % 3 === 0 ? [[0, .1], [-2.6, .2]] : [[0, .1], [0, .1]], elbows: [.2, .2] }); f.setExpr('smile'); });
  town.church.userData.bells.forEach((b, i) => b.rotation.x = Math.sin(t * 3 + i) * .5); }
S(C('blessed'), C('blessed', 1), (t, u) => { fiesta(t); look(V(v3(9, 2.2, 14), v3(7.5, 4.5, 8), easeInOut(u)), v3(0, 7, -20), 46); placeLabel('20 · XI · 2005', t, C('blessed') + .2, C('blessed', 1) + .2, 'Beato', .14); }, .9);
S(C('blessed', 1), C('blessed', 1) + 2.7, (t, u) => { fiesta(t); look(V(v3(3.5, 9.5, -6), v3(3, 10.5, -8), u), v3(0, 11, -21), 42); placeLabel('16 · X · 2016', t, C('blessed', 1) + .1, C('remains') + .2, 'Santo', .14); });
S(C('blessed', 1) + 2.7, C('remains'), (t, u) => { fiesta(t); look(V(v3(2, 1.5, -2), v3(1.5, 1.6, -3), u), v3(0, 2.2, -10), 40); placeLabel('16 · X · 2016', t, C('blessed', 1) + .1, C('remains') + .2, 'Santo', .14); });
// relics in the same church
S(C('remains'), C('remains', 1), (t, u) => { setScene(inside, 'shrine'); inside.pews.visible = true; inside.shrine.visible = true; inside.shafts.forEach(s => s.visible = false); look(V(v3(1.5, 2.6, -2), v3(.5, 2.4, -5), easeInOut(u)), v3(-5.2, 2, -11), 44); }, .9);
S(C('remains', 1), C('end'), (t, u) => { setScene(inside, 'shrine'); inside.pews.visible = true; inside.shrine.visible = true; inside.shafts.forEach(s => s.visible = false); look(V(v3(.6, 2.1, -8.6), v3(0, 2.05, -9.2), u), v3(-5.3, 2.35, -11), 46); });
// ending: sunrise on the hill
S(C('end'), C('end', 1), (t, u) => { setScene(hills, 'sunrise'); place(jose, hills, 0, 0, Math.PI * .85, hg(0, 0)); jose.pose({ arms: [[0, .1], [-2.75, .05]], elbows: [.2, .15], nod: -.15 }); jose.setExpr('calm'); bugle.visible = true; handFlag(jose, flagJ, t, -.6, .9, -1.6);
  look(V(v3(3.4, 1.0 + hg(3.4, -2.6), -2.6), v3(3.0, 1.1 + hg(3.4, -2.6), -2.2), easeInOut(u)), v3(0, 1.7 + hg(0, 0), 0), 42); fx.tint = 'rgba(255,200,140,.2)'; }, .9);
S(C('end', 1), END, (t, u) => { setScene(hills, 'sunrise'); place(jose, hills, 0, 0, Math.PI * .85, hg(0, 0)); jose.pose({ arms: [[0, .1], [-2.75, .05]], elbows: [.2, .15], nod: -.1 }); jose.setExpr('smile'); bugle.visible = true; handFlag(jose, flagJ, t, -.6, .9, -1.6);
  faceCam(jose, V(v3(1.5, 0, 0), v3(1.3, 0, 0), u).x, .3, .02, 28); fx.tint = 'rgba(255,200,140,.2)';
  const te = tl.end + .3; const a = clamp((t - te) / 1.0); fx.black = a * .55; if (t > te) { fx.title = { main: 'JOSÉ SÁNCHEZ\nDEL RÍO', sub: '1913 · 1928', sub2: 'Feast day: February 10', a, y: .2 }; } });

// ---------------------------------------------------------------- render
function renderShot(s, t) {
  resetAll(t); CLOCK.t = t; const u = clamp((t - s.t0) / (s.t1 - s.t0)); s.fn(t, u);
  humans.forEach(c => { if (c.root.visible) c.update(t); }); lightsFlicker(t);
  { const tg = LAST.target, d = tg.clone().sub(cam.position); const dist = d.length(); cam.position.addScaledVector(d, .05 * easeInOut(u)); cam.position.add(v3(noise1(t * .5, 11), noise1(t * .45, 23) * .6, noise1(t * .4, 37)).multiplyScalar(dist * .004)); cam.up.set(0, 1, 0); cam.lookAt(tg); }
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  fills.forEach(l => l.intensity = 0); const fl = fills[[town, inside, hills].indexOf(R)]; const fd = LAST.target.clone().sub(cam.position).normalize(); fl.position.copy(cam.position).add(v3(-fd.z * .6, .5, fd.x * .6)); fl.intensity = fx.fill ?? ({ night: 1.6, stable: 1.4, homeNight: 2.2, dusk: 1.2 }[R.mood] ?? .9);
  composer.render();
}
window.renderFrame = (tt, type = 'image/jpeg') => {
  const t = Math.min(tt, END - .001);
  const i = shots.findIndex(s => t >= s.t0 && t < s.t1); const si = i < 0 ? shots.length - 1 : i; const s = shots[si];
  let prev = null;
  if (si > 0 && s.dis > 0 && t - s.t0 < s.dis) { renderShot(shots[si - 1], t); pctx.drawImage(renderer.domElement, 0, 0); prev = { canvas: prevC, a: 1 - easeInOut((t - s.t0) / s.dis) }; }
  renderShot(s, t);
  drawOverlay(ctx, renderer.domElement, t, fx, prev);
  return out.toDataURL(type, .93).split(',')[1];
};
for (const s of shots) renderShot(s, s.t0 + .01);
window.ready = true;

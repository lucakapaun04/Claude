import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1 } from './lib.js';
import { setMoney, GOLD, GRAY, GREEN, DEAD } from './chars.js';
import { buildTown, buildBedroom, makeJar, glow, billTex } from './sets.js';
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
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .35, .4, .9));
composer.addPass(new OutputPass());
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

await document.fonts.load('900 40px Mont'); await document.fonts.load('800 40px Mont'); await document.fonts.load('40px Bebas');
const town = buildTown(), room = buildBedroom();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);
const boy = town.boy, rich = town.rich, people = town.people, kids = people.filter(p => p.kid), adults = people.filter(p => !p.kid);
// the jar the boy carries outside
const handJar = makeJar(); handJar.scale.setScalar(.62); handJar.position.set(0, 1.05, .62); boy.body.add(handJar); handJar.userData.setFill(1);
const jarGlow = glow('#ffd84a', 3, 0); jarGlow.position.set(0, .5, 0); handJar.add(jarGlow);
// a single bill for the jar close-up
const bill = new THREE.Mesh(new THREE.PlaneGeometry(.5, .25), new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide })); room.scene.add(bill);
const caughtBill = new THREE.Mesh(new THREE.PlaneGeometry(.5, .25), new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide })); rich.arms[1].add(caughtBill); caughtBill.position.set(0, -1.1, .15); caughtBill.rotation.x = Math.PI / 2;

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 40, roll = 0) { cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); }
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
const faceShot = (ch, dist, fov = 34, off = v3(0, 0, 0), tOff = v3(0, 0, 0)) => { const f = faceFrame(ch); look(f.c.clone().addScaledVector(f.n, dist).add(off), f.c.clone().add(tOff), fov); };
const place = (ch, x, z, rotY, y = 0) => { ch.root.position.set(x, y, z); ch.root.rotation.set(0, rotY, 0); };
const faceTo = (ch, x, z) => { ch.root.rotation.y = Math.atan2(x - ch.root.position.x, z - ch.root.position.z); };
const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
function setScene(R) { rp.scene = R.scene; }
const fx = {};
function resetAll() {
  Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .25, redTint: 0, endcard: 0, texts: [], message: 0, msgLines: 1, white: 0 });
  [boy, rich, ...people].forEach(c => { c.root.visible = false; c.money.visible = true; c.money.material.opacity = 1; c.money.position.set(0, 3.45, 0); c.pose({}); });
  room.boy.money.position.set(0, 3.45, 0); room.jar.userData.setFill(.08);
  handJar.visible = false; jarGlow.material.opacity = 0;
  town.rain.visible = town.confetti.visible = town.rays.visible = town.msgFrame.visible = false; town.goldLight.intensity = 0;
  town.hemi.color.set('#dff1ff'); town.sun.color.set('#fff1d6'); town.scene.fog.color.set('#cdeaff');
  room.boy.root.visible = true; room.boy.money.visible = true; room.boy.root.rotation.set(0, 0, 0); room.confetti.visible = room.rays.visible = false; room.goldLight.intensity = 0; room.doorGlow.material.opacity = 0; room.hemi.color.set('#fff6e8');
  bill.visible = false; caughtBill.visible = false; rich.shades.position.set(0, .56, .45); rich.shades.rotation.set(0, 0, 0); rich.shades.visible = true;
}
const shots = []; const S = (t0, t1, fn) => shots.push({ t0, t1, fn });

// ------------------------------------------------------------------ timing from the voiceover
const L = tl.lines; const CARDS = tl.cards;
const C = (id, n = 0) => CARDS.filter(c => c.id === id)[n].start;
const END = tl.duration;
const seqIds = Object.keys(L);
const nextOf = id => { const i = seqIds.indexOf(id); return i + 1 < seqIds.length ? L[seqIds[i + 1]] : END; };
let gifts = [];
const SL = (id, fn, t1 = nextOf(id)) => S(L[id] - (id === 'rule' ? L.rule : 0), t1, (t, u) => { gifts.forEach(g => g.visible = false); fn(t, u, t - L[id]); });

// gift boxes for the "they brought gifts" beat
const giftCols = ['#ff4f6d', '#4fc3ff', '#ffd23f', '#3ae374', '#c77dff', '#ff9f43'];
const giftGivers = [rich, ...adults.slice(0, 6), ...kids.slice(0, 3)];
gifts = giftGivers.map((p, i) => {
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(.7, .55, .55), new THREE.MeshStandardMaterial({ color: giftCols[i % 6] })));
  const rb = new THREE.MeshStandardMaterial({ color: '#ffffff' }); g.add(new THREE.Mesh(new THREE.BoxGeometry(.72, .57, .1), rb), new THREE.Mesh(new THREE.BoxGeometry(.1, .57, .57), rb));
  g.position.set(.74, -1.05, .45); p.arms[0].add(g); g.visible = false; return g;
});

const streetSpots = people.map((p, i) => { const r = rng(i + 11); return v3((r() - .5) * 9, 0, 6 + r() * 26); });
const crowdList = [rich, ...adults.slice(0, 9), ...kids.slice(0, 3)];
const crowdPos = i => v3(-2.6 + Math.floor(i / 4) * 1.5, 0, (i % 4 - 1.5) * 1.5 + (Math.floor(i / 4) % 2) * .5);

// 1. the rule
SL('rule', (t, u, lt) => {
  setScene(town);
  people.forEach((p, i) => {
    const sp = streetSpots[i]; p.root.visible = true; place(p, sp.x, sp.z, Math.atan2(4 - sp.x, 40 - sp.z));
    const land = .15 + (i % 9) * .2; const k = clamp((lt - land) / .3);
    p.money.position.y = 3.45 + (1 - easeOut(k)) * 9 + (k >= 1 ? Math.max(0, Math.sin((lt - land - .3) * 12) * .25 * Math.exp(-(lt - land - .3) * 5)) : 0);
    setMoney(p.money, ['+$10,000', '+$2,500', '+$800', '+$5,000', '+$1,200', '+$750', '+$3,000', '+$600'][i % 8], GOLD, .7);
    const cheer = ss(land + .25, land + .45, lt);
    p.pose({ armL: -2.6 * cheer, armR: -2.6 * cheer, armLz: -.3 * cheer, armRz: .3 * cheer, y: Math.abs(Math.sin(t * 9 + i)) * .25 * cheer, pitch: -.25 });
    p.setExpr(cheer > .5 ? 'laugh' : 'happy');
  });
  const e = easeOut(u);
  look(V(v3(0, 38, 50), v3(3.5, 4.6, 33), e), V(v3(0, 0, 20), v3(0, 2.6, 22), e), lerp(46, 44, e));
  fx.flash = Math.max(0, .5 - t * 3);
});
// 2. his dollar
SL('one', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -5.6, 0, Math.PI / 2 + .15);
  const k = clamp((lt - .05) / 1.25);
  boy.money.position.y = 3.45 + (1 - k) * 4 + Math.sin(t * 7) * .15 * (1 - k); boy.money.position.x = Math.sin(t * 5) * .3 * (1 - k);
  setMoney(boy.money, '+$1', GRAY, .5);
  boy.setExpr(k < 1 ? 'neutral' : 'sad', { lookY: k < 1 ? -1 : 0 }); boy.pose({ pitch: k < 1 ? -.3 : .05, lean: k >= 1 ? .08 : 0, armL: .05, armR: -.05 });
  people.slice(0, 4).forEach((p, i) => { p.root.visible = true; place(p, 2 + i * 1.6, -4 - i * 2.5, -Math.PI / 2); p.pose({ armL: -2.5, armR: -2.5, armLz: -.3, armRz: .3 }); p.setExpr('laugh'); });
  const z = easeOut(clamp((lt - .2) / .3));
  look(V(v3(4.5, 3.2, 4.5), v3(.2, 2.6, 1.3), z).add(shake(t, .02, 2)), V(v3(-5, 2.2, 0), v3(-5.6, 2.6, 0), z), lerp(46, 38, z));
});
// 3. the neighbour
SL('neighbor', (t, u, lt) => {
  setScene(town); rich.root.visible = true; boy.root.visible = true;
  place(rich, -5.4, -9.4, Math.PI / 2 - .35); setMoney(rich.money, '+$10,000', GOLD, .95); rich.money.position.y = 3.6 + Math.sin(t * 3) * .05;
  rich.pose({ armL: -2.3, armR: -2.3, armLz: -.7, armRz: .7, twist: Math.sin(t * 4) * .1, y: lt > 1.1 ? Math.abs(Math.sin(t * 10)) * .1 : 0 }); rich.setExpr(lt > 1.1 ? 'laugh' : 'smug');
  place(boy, -5.6, 0, Math.PI / 2 + .15); setMoney(boy.money, '+$1', GRAY, .5); boy.setExpr('sad');
  const pan = easeOut(clamp(lt / .25));
  look(V(v3(.5, 1.6, -2), v3(.4, 1.0, -7.4), pan), V(v3(-5.6, 2, 0), v3(-5.4, 2.8, -9.4), pan), 46);
});
// 4. kids laugh
SL('kids', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, 0, 32, 0); setMoney(boy.money, '+$1', GRAY, .5);
  boy.setExpr(lt > 1.0 ? 'cry' : 'sad'); boy.pose({ armR: -.6, pitch: .1 });
  kids.forEach((k, i) => {
    const a = i / kids.length * Math.PI * 2; k.root.visible = true; place(k, Math.sin(a) * 2.6, 32 + Math.cos(a) * 2.6, 0); faceTo(k, 0, 32);
    k.pose({ armR: -1.5, armL: -.3 + Math.sin(t * 12 + i) * .3, lean: -.1, y: Math.abs(Math.sin(t * 11 + i)) * .12, tilt: Math.sin(t * 9 + i) * .08 }); k.setExpr('laugh');
  });
  adults.slice(0, 5).forEach((p, i) => { p.root.visible = true; place(p, -6 + i * 3, 38, Math.PI); p.setExpr('laugh'); p.pose({ armR: -1.4 }); });
  const a = lerp(-.4, 1.8, u); look(v3(Math.sin(a) * 5.2, 2.0, 32 + Math.cos(a) * 5.2), v3(0, 1.9, 32), 46);
  const tc = C('kids', 1) - L.kids;
  if (lt > tc) { const k = lt - tc; fx.texts.push({ text: 'ONE DOLLAR BOY!', x: .5, y: .28 + Math.sin(k * 9) * .006, size: 104, color: '#ffd02a', s: Math.min(1, k * 6) * (1 + Math.sin(k * 14) * .04), rot: Math.sin(k * 6) * .06 }); }
});
// 5. NEW: crying all the way home
SL('cried', (t, u, lt) => {
  setScene(town); boy.root.visible = true; const z = lerp(16, 9, u);
  place(boy, -5.4, z, Math.PI); boy.pose({ walk: t * 6, amp: .4, pitch: .25, lean: .1 }); boy.setExpr('cry'); setMoney(boy.money, '+$1', GRAY, .5);
  town.hemi.color.set('#ffd9c0'); town.sun.color.set('#ffb070');
  look(v3(-1.8, 2.0, z - 3.2), v3(-5.4, 1.9, z), 42);
});
// 6. every morning
SL('every', (t, u, lt) => {
  setScene(room); const R = room; R.boy.root.visible = true; place(R.boy, .9, -2.4, -.1);
  const rate = 6.5; const day = Math.min(18, Math.floor(lt * rate) + 1); R.setDay(day);
  const ph = (lt * rate) % 1;
  R.boy.money.position.y = 3.45 + (1 - easeOut(clamp(ph * 2.5))) * 1.2; setMoney(R.boy.money, '+$1', GRAY, .5);
  R.boy.setExpr(day < 5 ? 'neutral' : day < 10 ? 'sad' : 'cry'); R.boy.pose({ pitch: .05 + day * .01, lean: day * .006 });
  R.hemi.intensity = 1.3 + (ph < .15 ? (.15 - ph) * 6 : 0);
  look(v3(.1, 2.5, 3.6), v3(.1, 2.55, -3), 44);
});
// 7. he saves
SL('save', (t, u, lt) => {
  setScene(room); const R = room; R.jar.userData.setFill(.08); R.setDay(18);
  R.boy.root.visible = true; place(R.boy, 2.6, -2.2, Math.PI); R.boy.money.visible = false; R.boy.pose({ armR: -1.2, armL: -.2 });
  const tc = C('save', 1) - L.save;
  if (lt < tc) {
    bill.visible = true; const k = easeInOut(clamp(lt / (tc - .1))); bill.position.set(2.6, lerp(3.3, 2.2, k), -3.8); bill.rotation.set(Math.PI / 2 * (1 - k) + .2, 0, k * .6);
    R.boy.root.visible = false; look(v3(2.75, 3.75, -.5), v3(2.6, 2.3, -3.8), 34);
  } else {
    R.jar.userData.setFill(.1); R.boy.setExpr('determined', { lookY: .4 });
    const e = clamp((lt - tc) / 1.2); const f = faceFrame(R.boy); look(f.c.clone().addScaledVector(f.n, 2.2).add(v3(lerp(2.0, 1.8, e), -.2, .6)), f.c.clone().add(v3(0, -.3, 0)), 38);
  }
});
// 8. everyone spends
SL('spent', (t, u, lt) => {
  setScene(town);
  adults.slice(0, 7).forEach((p, i) => {
    p.root.visible = true; place(p, -2.5 + (i % 3) * 2.4, 6 + i * 1.6 - lt * 1.5, Math.PI); p.pose({ walk: t * 8 + i, armR: -.4 }); p.setExpr('happy');
    const v = Math.max(0, 3000 - (lt / 1.1) * 3000 * (1 + i * .15)); setMoney(p.money, fmt(v), v <= 0 ? DEAD : GOLD, .7);
  });
  look(v3(1.5, 3.2, -6), v3(0, 2.2, 8), 46);
});
// 9. the neighbour's purchases (cut on each card)
const buyDefs = [[() => [v3(-3.5, 0, -15.0), v3(3.2, 2.8, -8.6), v3(-4.6, 1.8, -16.2)], 10000, 6000],
  [() => [v3(-4.8, 0, -10.8), v3(2.0, 2.6, -5.6), v3(-5.8, 2.2, -10)], 6000, 2500],
  [() => [v3(-4.2, 0, -12.8), v3(2.2, 2.2, -8.6), v3(-5.0, 1.7, -12)], 2500, 0]];
SL('buys', (t, u, lt) => {
  setScene(town); rich.root.visible = true;
  const ci = t >= C('buys', 2) ? 2 : t >= C('buys', 1) ? 1 : 0; const t0 = [C('buys', 0), C('buys', 1), C('buys', 2)][ci];
  const [f, from, to] = buyDefs[ci]; const [pos, cpos, ctgt] = f(); const k = t - t0;
  place(rich, pos.x, pos.z, 0); faceTo(rich, cpos.x, cpos.z);
  const d = ss(.3, .85, k); const val = lerp(from, to, d);
  setMoney(rich.money, fmt(val), val <= 0 ? DEAD : GOLD, .9); rich.money.position.y = 3.6;
  rich.pose({ armR: -1.4, armRz: .5, armL: -.3, twist: -.3, y: Math.abs(Math.sin(t * 9)) * .08 }); rich.setExpr(val <= 0 ? 'shocked' : 'laugh', val <= 0 ? { noShades: true } : {}); rich.shades.visible = val > 0;
  const punch = easeOut(clamp(k / .2));
  look(V(cpos.clone().add(v3(.6, .2, .6)), cpos, punch).add(shake(t, .02, 4)), ctgt, lerp(48, 42, punch));
  fx.flash = k < .05 ? .25 : 0;
});
// 10. they never saved: broke at night, then new money next morning
SL('never', (t, u, lt) => {
  setScene(town); rich.root.visible = true; place(rich, -3.5, -15.0, .9);
  const refill = lt > .9; const k = clamp((lt - .9) / .3);
  setMoney(rich.money, refill ? '+$10,000' : '$0', refill ? GOLD : DEAD, .9); rich.money.position.y = 3.6 + (refill ? (1 - easeOut(k)) * 5 : 0);
  rich.pose(refill ? { armL: -2.5, armR: -2.5, armLz: -.4, armRz: .4, y: Math.abs(Math.sin(t * 9)) * .15 } : { armLz: -1.1, armRz: 1.1, armL: -.2, armR: -.2 });
  rich.setExpr(refill ? 'laugh' : 'smug'); rich.shades.visible = true;
  look(v3(.8, 2.6, -9.5), v3(-3.6, 2.6, -15), 42);
});
// 11. NEW: they laughed at his jar
SL('jarlaugh', (t, u, lt) => {
  setScene(town); boy.root.visible = true; handJar.visible = true; place(boy, -.7, 4, Math.PI / 2 + .5); setMoney(boy.money, '+$1', GRAY, .5);
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25 }); boy.setExpr('sad');
  rich.root.visible = true; place(rich, .9, 4.4, 0); faceTo(rich, -.7, 4); rich.pose({ armR: -1.5, armL: -.2, y: Math.abs(Math.sin(t * 10)) * .1 }); rich.setExpr('laugh'); setMoney(rich.money, '+$10,000', GOLD, .9);
  kids.slice(0, 2).forEach((k, i) => { k.root.visible = true; place(k, 1.0 + i * .9, 2.2 + i * 3.6, 0); faceTo(k, -.7, 4); k.pose({ armR: -1.5, y: Math.abs(Math.sin(t * 11 + i)) * .12 }); k.setExpr('laugh'); setMoney(k.money, ['+$500', '+$2,000'][i], GOLD, .6); });
  const tc = C('jarlaugh', 1) - L.jarlaugh;
  if (lt < tc) look(v3(.1, 2.6, 11.4).add(shake(t, .02, 3)), v3(.1, 2.3, 4.2), 44);
  else { const f = faceFrame(rich); look(v3(-2.6, 3.0, 5.6), f.c.clone().add(v3(0, .3, 0)), 34); }
});
// 12. days go by: jar fills
SL('days', (t, u, lt) => {
  setScene(room); const R = room; R.boy.root.visible = false;
  const tc = C('days', 1) - L.days; const dur = nextOf('days') - L.days;
  const day = lt < tc ? lerp(18, 100, easeOut(clamp(lt / (tc * .8)))) : lerp(100, 300, easeOut(clamp((lt - tc) / ((dur - tc) * .8))));
  R.jar.userData.setFill(day / 300); R.setDay(Math.round(day));
  const k = u; look(v3(2.6 + Math.sin(k) * .3, 3.0, -1.1), v3(2.6, 2.15, -3.8), lerp(42, 38, k));
  fx.texts.push({ text: `DAY ${Math.round(day)}`, x: .5, y: .2, size: 120, color: '#ffffff', s: 1 + Math.sin(t * 30) * .02 });
});
// 13. one morning
SL('morning', (t, u, lt) => {
  setScene(room); const R = room; R.setDay(366); R.jar.userData.setFill(1);
  R.boy.root.visible = true; R.boy.money.visible = false; R.boy.root.position.set(-2.4, 1.3, -1.0); R.boy.root.rotation.set(-Math.PI / 2, 0, 0); R.boy.pose({ armL: 0, armR: 0 });
  const dur = nextOf('morning') - L.morning;
  R.boy.setExpr(lt < dur - .35 ? 'sleep' : 'amazed', { lookY: -1 });
  const g = ss(.1, dur - .2, lt); R.doorGlow.material.opacity = g; R.goldLight.intensity = g * 12; R.hemi.color.set('#fff6e8').lerp(new THREE.Color('#ffd27a'), g * .6);
  const e = easeInOut(u); look(V(v3(-2.4, 5.2, .4), v3(-2.4, 3.2, -1.9), e), v3(-2.4, 1.7, -3.15), 44, Math.PI * .02);
});
// 14. ONE MILLION
function millionRoom(t, lt, expr, pose) {
  const R = room; R.boy.root.visible = true; place(R.boy, -.4, -1.2, .15);
  setMoney(R.boy.money, '+$1,000,000', GOLD, 1.15); R.boy.money.position.y = 4.05 + Math.sin(t * 4) * .05;
  const pop = easeOut(clamp(lt / .3)); R.boy.money.scale.multiplyScalar(.3 + .7 * pop + Math.sin(clamp(lt / .45) * Math.PI) * .15);
  R.boy.setExpr(expr); R.boy.pose(pose);
  R.rays.visible = true; R.rays.position.set(-.4, 3.5, -1.6); R.rays.rotation.z = t * .5; R.rays.scale.setScalar(.6 * pop);
  R.confetti.visible = true; R.confetti.position.set(-.4, 0, -1); R.confetti.userData.update(t - L.million, 6.5, 2.2);
  R.goldLight.intensity = 10; R.goldLight.position.set(-.4, 4, 0);
}
SL('million', (t, u, lt) => {
  setScene(room); millionRoom(t, lt, lt < 1.1 ? 'jaw' : 'dollar', { armL: -2.7, armR: -2.7, armLz: -.4, armRz: .4, y: lt > 1.1 ? Math.abs(Math.sin(t * 9)) * .2 : 0 });
  const z = easeOut(clamp(lt / .5)); const f = faceFrame(room.boy);
  look(V(f.c.clone().add(v3(.05, 0, 1.0)), v3(-.4, 2.5, 6.4), z).add(shake(t, .04 * (1 - u), 6)), V(f.c, v3(-.4, 2.85, -1.2), z), lerp(30, 44, z));
  fx.flash = Math.max(0, .7 - lt * 3);
});
// 15. NEW: he checks again
SL('check', (t, u, lt) => {
  setScene(room); const tc = C('check', 1) - L.check;
  const rub = lt < tc; millionRoom(t, 1, rub ? 'sleep' : 'dollar', rub ? { armL: -2.6 + Math.sin(t * 18) * .15, armR: -2.6 - Math.sin(t * 18) * .15, armLz: .55, armRz: -.55, pitch: .1 } : { armL: -2.8, armR: -2.8, armLz: -.5, armRz: .5, y: Math.abs(Math.sin(t * 10)) * .35 });
  if (rub) { const f = faceFrame(room.boy); look(f.c.clone().add(v3(.1, .5, 2.6)), f.c.clone().add(v3(0, .7, 0)), 40); }
  else { look(v3(-.2, 2.4, 6.0).add(shake(t, .03, 2)), v3(-.4, 3.0, -1.2), 46); fx.flash = lt - tc < .06 ? .3 : 0; }
});
// 16. the town was quiet
const doorSpots = [[-7, 12, 1], [-7, 24, 1], [7, 12, -1], [7, 0, -1], [7, -12, -1], [7, 24, -1], [-7, -24, 1], [7, -24, -1]];
function townQuiet(t, showZero) {
  adults.slice(0, 8).forEach((p, i) => { const [x, z, s] = doorSpots[i]; p.root.visible = true; place(p, x + s * .6, z, s * Math.PI / 2); p.pose({ pitch: -.45, armL: 0, armR: 0 }); p.setExpr('shocked', { lookY: -1 }); setMoney(p.money, '$0', DEAD, .75); p.money.visible = showZero; p.money.material.opacity = .55 + .45 * (Math.sin(t * 23 + i) > 0 ? 1 : .2); });
}
SL('quiet', (t, u, lt) => {
  setScene(town); townQuiet(t, false); boy.root.visible = true;
  place(boy, lerp(-6.3, -4.6, ss(0, 1.0, lt)), 0, Math.PI / 2 + .3); boy.pose({ walk: lt < 1.0 ? t * 7 : 0, pitch: -.1 }); boy.setExpr('neutral', { look: 1 });
  setMoney(boy.money, '$1,000,000', GOLD, .8);
  look(v3(5.5, 3.4, 14 - u * 1.5), v3(-2.5, 1.6, 0), 44);
});
// 17. everyone got zero
SL('zero', (t, u, lt) => {
  setScene(town); townQuiet(t, true);
  const half = (nextOf('zero') - L.zero) / 2; const cut = lt < half ? 0 : 1; const k = lt - cut * half;
  const p = adults[cut === 0 ? 3 : 2]; const z = easeOut(clamp(k / .2)); const f = faceFrame(p);
  look(f.c.clone().addScaledVector(f.n, lerp(6, 4.4, z)).add(v3(0, .2, 0)), f.c.clone().add(v3(0, .2, 0)), 36);
});
// 18. NEW: not even one dollar (neighbour: sunglasses slide, empty pockets)
SL('noteven', (t, u, lt) => {
  setScene(town); townQuiet(t, true); rich.root.visible = true; place(rich, -5.4, -10.4, Math.PI / 2 - .2);
  setMoney(rich.money, '$0', DEAD, .95); rich.money.material.opacity = Math.sin(t * 23) > 0 ? 1 : .35;
  const k = easeIn(clamp((lt - .15) / .45)); rich.shades.position.set(0, .56 - k * .5, .45 + k * .2); rich.shades.rotation.x = k * .9;
  rich.setExpr('shocked', { noShades: lt > .25, lookY: lt < .6 ? -1 : 0 });
  rich.pose(lt < .6 ? { pitch: -.35 } : { armLz: -1.15, armRz: 1.15, armL: -.25, armR: -.25, pitch: .1 });
  const f = faceFrame(rich); const z = easeOut(clamp(lt / .2));
  look(f.c.clone().addScaledVector(f.n, lerp(6, 5.0, z)).add(v3(0, -.1, 0)), f.c.clone().add(v3(0, -.1, 0)), 40);
});
// 19. everyone wants his money
function rushCrowd(t, lt, expr = 'fake') {
  const r = rng(5);
  crowdList.forEach((p, i) => {
    p.root.visible = true; const row = Math.floor(i / 4), col = i % 4;
    const tx = -2.6 + row * 1.5, tz = (col - 1.5) * 1.5 + (row % 2) * .5;
    const sx = 6 + row * 2 + r() * 2, k = easeOut(clamp(lt / 1.4 - row * .1));
    place(p, lerp(sx, tx, k), tz + (1 - k) * (r() - .5) * 6, -Math.PI / 2);
    p.pose(k < .95 ? { walk: t * 12 + i, run: true } : { armL: -1.5, armR: -1.5, armLz: .2, armRz: -.2, y: Math.abs(Math.sin(t * 8 + i)) * .08 });
    p.setExpr(p === rich ? 'plead' : expr, { noShades: true }); setMoney(p.money, '$0', DEAD, p === rich ? .95 : .7);
  });
  rich.shades.visible = false;
}
SL('want', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); handJar.visible = true; boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25 }); boy.setExpr('shocked');
  setMoney(boy.money, '$1,000,000', GOLD, .8); rushCrowd(t, lt);
  const tc = C('want', 1) - L.want;
  if (lt < tc) look(v3(-6.6, 2.5, 1.7).add(shake(t, .03, 8)), v3(1, 1.9, -.6), 48);
  else { const kid = kids[1]; const f = faceFrame(kid); look(f.c.clone().addScaledVector(f.n, 3.4).add(v3(0, .3, 0)), f.c.clone().add(v3(0, .3, 0)), 40); }
});
// 20. NEW: gifts and sorry
SL('gifts', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); handJar.visible = true; setMoney(boy.money, '$1,000,000', GOLD, .8);
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25 }); boy.setExpr('shocked');
  rushCrowd(t, 3, 'fake'); const tc = C('gifts', 1) - L.gifts; const sorry = lt >= tc;
  giftGivers.forEach((p, i) => { gifts[i].visible = true; p.pose({ armL: sorry ? -.7 : -1.45, armR: sorry ? -.3 : -1.45, armLz: .32, armRz: -.32, lean: sorry ? .15 : 0, pitch: sorry ? .3 : 0 }); p.setExpr(sorry ? 'ashamed' : (p === rich ? 'plead' : 'fake'), { noShades: true }); });
  if (!sorry) look(v3(2.6, 2.4, 4.6).add(shake(t, .02, 4)), v3(-2.8, 1.8, -.2), 46);
  else { const f = faceFrame(rich); look(f.c.clone().addScaledVector(f.n, 3.2).add(v3(0, .1, .4)), f.c.clone().add(v3(0, -.15, 0)), 40); }
});
// 21. his choice
SL('keep', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); handJar.visible = true; setMoney(boy.money, '$1,000,000', GOLD, .8);
  const tc = C('keep', 1) - L.keep; const lookJar = lt > tc * .55 && lt < tc;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: lookJar ? .45 : 0 }); boy.setExpr(lt < tc ? 'neutral' : 'kind', { look: lt < tc * .55 ? 1 : lt < tc ? 0 : .6, lookY: lookJar ? 1 : 0 });
  crowdList.slice(0, 6).forEach((p, i) => { p.root.visible = true; place(p, -2.6 + Math.floor(i / 3) * 1.4, (i % 3 - 1) * 1.5, -Math.PI / 2); p.pose({ armL: -1.5, armR: -1.5 }); p.setExpr(p === rich ? 'plead' : 'fake', { noShades: true }); setMoney(p.money, '$0', DEAD, .7); });
  rich.shades.visible = false;
  faceShot(boy, lerp(2.4, 1.8, u), 34, v3(0, -.1, -.2));
});
// 22. he shares
function shareCrowd(t, t0) {
  crowdList.forEach((p, i) => {
    p.root.visible = true; const cp = crowdPos(i); place(p, cp.x, cp.z, -Math.PI / 2);
    const got = t > t0 + .3 + i * .06; setMoney(p.money, got ? '+$1,000' : '$0', got ? GREEN : DEAD, .7); if (got) p.money.position.y = 3.45 + Math.max(0, .5 - (t - t0 - .3 - i * .06));
    p.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9 + i)) * .2 }); p.setExpr('laugh', { noShades: true });
  });
  rich.shades.visible = false;
  town.rain.visible = true; town.rain.position.set(-1, 0, 0); town.rain.userData.update(t - t0 + 3, 13, 2.0);
}
SL('share', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); setMoney(boy.money, '$1,000,000', GOLD, .8);
  boy.pose({ armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8)) * .15 }); boy.setExpr('happy');
  shareCrowd(t, L.share);
  const e = easeInOut(u); look(V(v3(2, 2.6, 7), v3(7, 12, 15), e), V(v3(-3, 2, 0), v3(-3, 1.2, 0), e), lerp(46, 50, e));
});
// 23. NEW: even with my neighbour
SL('evenhim', (t, u, lt) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); setMoney(boy.money, '$1,000,000', GOLD, .8); boy.pose({ armL: -2.8, armR: -2.8 }); boy.setExpr('happy');
  shareCrowd(t, L.share);
  caughtBill.visible = true; rich.pose({ armR: -1.6, armL: -.2, pitch: .35 }); rich.setExpr(lt < .55 ? 'ashamed' : 'kind', { noShades: true });
  const f = faceFrame(rich); look(f.c.clone().addScaledVector(f.n, 3.0).add(v3(0, .1, .9)), f.c.clone().add(v3(0, -.3, 0)), 38);
});
// 24 + 25 + 26. the message
function frozenCrowd() {
  crowdList.forEach((p, i) => { const cp = crowdPos(i); p.root.visible = cp.z < .6; place(p, cp.x, cp.z, -Math.PI / 2); setMoney(p.money, '+$1,000', GREEN, .7); p.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(L.message * 9 + i)) * .2, pitch: -.3 }); p.setExpr('amazed', { noShades: true, lookY: -1 }); });
  rich.shades.visible = false;
  town.rain.visible = true; town.rain.position.set(-1, 0, 0); town.rain.userData.update(L.message - L.share + 3, 13, 2.0);
}
function goldSky(g) { town.hemi.color.set('#dff1ff').lerp(new THREE.Color('#ffd98a'), g); town.sun.color.set('#fff1d6').lerp(new THREE.Color('#ffc860'), g); town.scene.fog.color.set('#cdeaff').lerp(new THREE.Color('#ffe2a0'), g); }
SL('message', (t, u, lt) => {
  setScene(town); frozenCrowd(); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); boy.money.visible = false; handJar.visible = true;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: -.35 }); boy.setExpr('amazed', { lookY: -1 });
  goldSky(ss(.1, 1.3, lt));
  town.msgFrame.visible = true; town.msgFrame.position.set(-4.6, 4.6, 0); town.msgFrame.rotation.y = Math.PI / 2; const op = easeOut(ss(.8, 1.7, lt)); town.msgFrame.scale.set(Math.max(.01, op), Math.max(.01, op), 1);
  town.goldLight.intensity = op * 5; town.goldLight.position.set(-4.6, 4.6, 0);
  const e = easeInOut(u); const f = faceFrame(boy);
  look(V(v3(-1.0, 3.6, 6.8), v3(.4, 4.2, 8.4), e), V(f.c, v3(-4.6, 3.9, 0), e), lerp(34, 46, e));
  fx.flash = lt > .8 && lt < .92 ? .3 : 0;
});
function finalScene(t) {
  setScene(town); frozenCrowd(); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); boy.money.visible = false; handJar.visible = true;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: -.3 }); boy.setExpr('amazed', { lookY: -1 }); goldSky(1);
  town.msgFrame.visible = true; town.msgFrame.position.set(-4.6, 4.6, 0); town.msgFrame.rotation.y = Math.PI / 2; town.msgFrame.scale.set(1, 1, 1);
  town.goldLight.intensity = 5; town.goldLight.position.set(-4.6, 4.6, 0);
  const jg = ss(C('system', 1), C('system', 1) + 1.2, t); jarGlow.material.opacity = jg; handJar.userData.glass.material.emissive.set('#ffcc33'); handJar.userData.glass.material.emissiveIntensity = jg * 2;
  town.rays.visible = true; town.rays.position.set(-4.6, 4.6, -.2); town.rays.rotation.set(0, Math.PI / 2, t * .3); town.rays.scale.setScalar(.8);
  const e = easeInOut(ss(L.system, END - .6, t));
  look(V(v3(.4, 4.2, 8.4), v3(16, 26, 22), e), V(v3(-4.6, 3.9, 0), v3(-4, 1, -2), e), lerp(46, 52, e));
}
SL('system', (t, u, lt) => {
  finalScene(t); fx.message = ss(L.system, L.system + .3, t); fx.msgLines = 1 + ss(C('system', 1), C('system', 1) + .3, t);
});
SL('end', (t, u, lt) => {
  finalScene(t); fx.message = 1 - ss(END - 1.6, END - 1.0, t); fx.msgLines = 2;
  fx.white = ss(END - 1.2, END - .05, t);
}, END + .01);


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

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

// street crowd layout for the opening
const streetSpots = people.map((p, i) => { const r = rng(i + 11); return v3((r() - .5) * 9, 0, 6 + r() * 26); });

// 1. the rule: gold numbers drop on everyone
S(0, 3.35, (t, u) => {
  setScene(town);
  people.forEach((p, i) => {
    const sp = streetSpots[i]; p.root.visible = true; place(p, sp.x, sp.z, Math.atan2(4 - sp.x, 40 - sp.z));
    const land = .25 + (i % 9) * .22; const k = clamp((t - land) / .35);
    p.money.position.y = 3.45 + (1 - easeOut(k)) * 9 + (k >= 1 ? Math.max(0, Math.sin((t - land - .35) * 12) * .25 * Math.exp(-(t - land - .35) * 5)) : 0);
    setMoney(p.money, ['+$10,000', '+$2,500', '+$800', '+$5,000', '+$1,200', '+$750', '+$3,000', '+$600'][i % 8], GOLD, .7);
    const cheer = ss(land + .3, land + .5, t);
    p.pose({ armL: -2.6 * cheer, armR: -2.6 * cheer, armLz: -.3 * cheer, armRz: .3 * cheer, y: Math.abs(Math.sin(t * 9 + i)) * .25 * cheer, pitch: -.25 });
    p.setExpr(cheer > .5 ? 'laugh' : 'happy');
  });
  const e = easeOut(u);
  look(V(v3(0, 38, 50), v3(3.5, 4.6, 33), e), V(v3(0, 0, 20), v3(0, 2.6, 22), e), lerp(46, 44, e));
  fx.flash = Math.max(0, .5 - t * 3);
});
// 2. his dollar
S(3.35, 5.45, (t, u) => {
  setScene(town); boy.root.visible = true; place(boy, -5.6, 0, Math.PI / 2 + .15);
  const k = clamp((t - 3.4) / 1.4);
  boy.money.position.y = 3.45 + (1 - k) * 4 + Math.sin(t * 7) * .15 * (1 - k); boy.money.position.x = Math.sin(t * 5) * .3 * (1 - k);
  setMoney(boy.money, '+$1', GRAY, .5);
  boy.setExpr(k < 1 ? 'neutral' : 'sad', { lookY: k < 1 ? -1 : 0 }); boy.pose({ pitch: k < 1 ? -.3 : .05, lean: k >= 1 ? .08 : 0, armL: .05, armR: -.05 });
  people.slice(0, 4).forEach((p, i) => { p.root.visible = true; place(p, 2 + i * 1.6, -4 - i * 2.5, -Math.PI / 2); p.pose({ armL: -2.5, armR: -2.5, armLz: -.3, armRz: .3 }); p.setExpr('laugh'); });
  const z = easeOut(clamp((t - 3.6) / .3));
  look(V(v3(4.5, 3.2, 4.5), v3(.2, 2.6, 1.3), z).add(shake(t, .02, 2)), V(v3(-5, 2.2, 0), v3(-5.6, 2.6, 0), z), lerp(46, 38, z));
});
// 3. the neighbour's $10,000
S(5.45, 8.0, (t, u) => {
  setScene(town); rich.root.visible = true; boy.root.visible = true;
  place(rich, -5.4, -9.4, Math.PI / 2 - .35); setMoney(rich.money, '+$10,000', GOLD, .95);
  rich.money.position.y = 3.6 + Math.sin(t * 3) * .05;
  rich.pose({ armL: -2.3, armR: -2.3, armLz: -.7, armRz: .7, twist: Math.sin(t * 4) * .1, y: t > 7 ? Math.abs(Math.sin(t * 10)) * .1 : 0 }); rich.setExpr(t > 7 ? 'laugh' : 'smug');
  place(boy, -5.6, 0, Math.PI / 2 + .15); setMoney(boy.money, '+$1', GRAY, .5); boy.setExpr('sad');
  const pan = easeOut(clamp((t - 5.45) / .3));
  look(V(v3(.5, 1.6, -2), v3(.4, 1.0, -7.4), pan), V(v3(-5.6, 2, 0), v3(-5.4, 2.8, -9.4), pan), 46);
});
// 4. kids laugh: "one dollar boy"
S(8.0, 11.7, (t, u) => {
  setScene(town); boy.root.visible = true; place(boy, 0, 32, 0); setMoney(boy.money, '+$1', GRAY, .5);
  boy.setExpr(t > 9.2 ? 'cry' : 'sad'); boy.pose({ armR: -.6, pitch: .1 });
  kids.forEach((k, i) => {
    const a = i / kids.length * Math.PI * 2; k.root.visible = true; place(k, Math.sin(a) * 2.6, 32 + Math.cos(a) * 2.6, 0); faceTo(k, 0, 32);
    k.pose({ armR: -1.5, armL: -.3 + Math.sin(t * 12 + i) * .3, lean: -.1, y: Math.abs(Math.sin(t * 11 + i)) * .12, tilt: Math.sin(t * 9 + i) * .08 }); k.setExpr('laugh'); k.money.visible = true;
  });
  adults.slice(0, 5).forEach((p, i) => { p.root.visible = true; place(p, -6 + i * 3, 38, Math.PI); p.setExpr('laugh'); p.pose({ armR: -1.4 }); });
  const a = lerp(-.4, 1.6, u);
  look(v3(Math.sin(a) * 5.2, 2.0, 32 + Math.cos(a) * 5.2), v3(0, 1.9, 32), 46);
  if (t > 9.2) { const k = t - 9.2; fx.texts.push({ text: 'ONE DOLLAR BOY!', x: .5, y: .28 + Math.sin(k * 9) * .006, size: 104, color: '#ffd02a', s: Math.min(1, k * 6) * (1 + Math.sin(k * 14) * .04), rot: Math.sin(k * 6) * .06 }); }
});
// 5. every morning: $1
S(11.7, 15.0, (t, u) => {
  setScene(room); const R = room; R.boy.root.visible = true; place(R.boy, .9, -2.4, -.1);
  const day = Math.min(18, Math.floor((t - 11.7) * 5.5) + 1); R.setDay(day);
  const ph = ((t - 11.7) * 5.5) % 1;
  R.boy.money.position.y = 3.45 + (1 - easeOut(clamp(ph * 2.5))) * 1.2; setMoney(R.boy.money, '+$1', GRAY, .5);
  R.boy.setExpr(day < 6 ? 'neutral' : day < 12 ? 'sad' : 'cry'); R.boy.pose({ pitch: .05 + day * .01, lean: day * .006 });
  R.hemi.intensity = 1.3 + (ph < .15 ? (.15 - ph) * 6 : 0);
  look(v3(.1, 2.5, 3.6), v3(.1, 2.55, -3), 44);
});
// 6. he saves
S(15.0, 18.0, (t, u) => {
  setScene(room); const R = room; R.jar.userData.setFill(.08); R.setDay(18);
  R.boy.root.visible = true; place(R.boy, 2.6, -2.2, Math.PI); R.boy.money.visible = false; R.boy.pose({ armR: -1.2, armL: -.2 });
  if (t < 16.5) {
    bill.visible = true; const k = easeInOut(clamp((t - 15.1) / 1.1)); bill.position.set(2.6, lerp(3.3, 2.2, k), -3.8); bill.rotation.set(Math.PI / 2 * (1 - k) + .2, 0, k * .6);
    R.boy.root.visible = false; look(v3(2.75, 3.75, -.5), v3(2.6, 2.3, -3.8), 34);
  } else {
    R.jar.userData.setFill(.1); R.boy.setExpr('determined', { lookY: .4 });
    const e = (t - 16.5) / 1.5; const f = faceFrame(R.boy); look(f.c.clone().addScaledVector(f.n, 2.2).add(v3(lerp(2.0, 1.8, e), -.2, .6)), f.c.clone().add(v3(0, -.3, 0)), 38);
  }
});
// 7. everyone spends
const buys = [[18.0, R => [town.car, v3(-3.5, 0, -15.0), v3(3.2, 2.8, -8.6), v3(-4.6, 1.8, -16.2)], 10000, 6000],
  [19.2, R => [town.tv, v3(-4.8, 0, -10.8), v3(2.0, 2.6, -5.6), v3(-5.8, 2.2, -10)], 6000, 2500],
  [20.4, R => [town.sneakers, v3(-4.2, 0, -12.8), v3(2.2, 2.2, -8.6), v3(-5.0, 1.7, -12)], 2500, 0]];
S(18.0, 21.6, (t, u) => {
  setScene(town); rich.root.visible = true;
  const [t0, f, from, to] = buys.filter(b => t >= b[0]).pop(); const [prop, pos, cpos, ctgt] = f();
  const lt = t - t0; place(rich, pos.x, pos.z, 0); faceTo(rich, cpos.x, cpos.z);
  const d = ss(.35, .95, lt); const val = lerp(from, to, d);
  setMoney(rich.money, fmt(val), val <= 0 ? DEAD : GOLD, .9); rich.money.position.y = 3.6;
  rich.pose({ armR: -1.4, armRz: .5, armL: -.3, twist: -.3, y: Math.abs(Math.sin(t * 9)) * .08 }); rich.setExpr(val <= 0 ? 'shocked' : 'laugh', val <= 0 ? { noShades: true } : {}); rich.shades.visible = val > 0;
  const punch = easeOut(clamp(lt / .2));
  look(V(cpos.clone().add(v3(.6, .2, .6)), cpos, punch).add(shake(t, .02, 4)), ctgt, lerp(48, 42, punch));
  fx.flash = lt < .05 ? .25 : 0;
});
// 8. the jar fills ... while the town spends it all
S(21.6, 25.0, (t, u) => {
  if (t < 23.4) {
    setScene(room); const R = room; R.boy.root.visible = false; const k = (t - 21.6) / 1.8;
    R.jar.userData.setFill(lerp(.1, 1, easeIn(k))); R.setDay(Math.round(lerp(18, 365, k)));
    look(v3(2.6 + Math.sin(k) * .3, 3.0, -1.1), v3(2.6, 2.15, -3.8), lerp(42, 38, k));
    fx.texts.push({ text: `DAY ${Math.round(lerp(1, 365, easeIn(k)))}`, x: .5, y: .2, size: 120, color: '#ffffff', s: 1 + Math.sin(t * 30) * .02 });
  } else {
    setScene(town); const lt = t - 23.4;
    adults.slice(0, 7).forEach((p, i) => {
      p.root.visible = true; place(p, -2.5 + (i % 3) * 2.4, 6 + i * 1.6 - lt * 1.5, Math.PI); p.pose({ walk: t * 8 + i, armR: -.4 }); p.setExpr('happy');
      const v = Math.max(0, 3000 - (lt / 1.2) * 3000 * (1 + i * .15)); setMoney(p.money, fmt(v), v <= 0 ? DEAD : GOLD, .7);
    });
    look(v3(1.5, 3.2, -6), v3(0, 2.2, 8), 46);
  }
});
// 9. one morning ...
S(25.0, 28.0, (t, u) => {
  setScene(room); const R = room; R.setDay(366); R.jar.userData.setFill(1);
  R.boy.root.visible = true; R.boy.money.visible = false; R.boy.root.position.set(-2.4, 1.3, -1.0); R.boy.root.rotation.set(-Math.PI / 2, 0, 0); R.boy.pose({ armL: 0, armR: 0 });
  R.boy.setExpr(t < 27.4 ? 'sleep' : 'amazed', { lookY: -1 });
  const g = ss(25.5, 27.5, t); R.doorGlow.material.opacity = g; R.goldLight.intensity = g * 12; R.hemi.color.set('#fff6e8').lerp(new THREE.Color('#ffd27a'), g * .6);
  const e = easeInOut(u); look(V(v3(-2.4, 5.2, .4), v3(-2.4, 3.2, -1.9), e), v3(-2.4, 1.7, -3.15), 44, Math.PI * .02);
});
// 10. one million dollars
S(28.0, 32.0, (t, u) => {
  setScene(room); const R = room; R.boy.root.visible = true; place(R.boy, -.4, -1.2, .15);
  setMoney(R.boy.money, '+$1,000,000', GOLD, 1.15); R.boy.money.position.y = 4.05 + Math.sin(t * 4) * .05;
  const pop = easeOut(clamp((t - 28.0) / .35)); R.boy.money.scale.multiplyScalar(.3 + .7 * pop + Math.sin(clamp((t - 28) / .5) * Math.PI) * .15);
  R.boy.setExpr(t < 29.3 ? 'jaw' : 'dollar'); R.boy.pose({ armL: -2.7, armR: -2.7, armLz: -.4, armRz: .4, y: t > 29.3 ? Math.abs(Math.sin(t * 9)) * .2 : 0 });
  R.rays.visible = true; R.rays.position.set(-.4, 3.5, -1.6); R.rays.rotation.z = t * .5; R.rays.scale.setScalar(.6 * pop);
  R.confetti.visible = true; R.confetti.position.set(-.4, 0, -1); R.confetti.userData.update(t - 28, 6.5, 2.2);
  R.goldLight.intensity = 10; R.goldLight.position.set(-.4, 4, 0);
  const z = easeOut(clamp((t - 28.0) / .55));
  const f = faceFrame(R.boy);
  look(V(f.c.clone().add(v3(.05, 0, 1.0)), v3(-.4, 2.5, 6.4), z).add(shake(t, .04 * (1 - u), 6)), V(f.c, v3(-.4, 2.85, -1.2), z), lerp(30, 44, z));
  fx.flash = Math.max(0, .7 - (t - 28) * 3);
});
// 11. but the town was quiet
const doorSpots = [[-7, 12, 1], [-7, 24, 1], [7, 12, -1], [7, 0, -1], [7, -12, -1], [7, 24, -1], [-7, -24, 1], [7, -24, -1]];
function townQuiet(t, showZero) {
  adults.slice(0, 8).forEach((p, i) => { const [x, z, s] = doorSpots[i]; p.root.visible = true; place(p, x + s * .6, z, s * Math.PI / 2); p.pose({ pitch: -.45, armL: 0, armR: 0 }); p.setExpr('shocked', { lookY: -1 }); setMoney(p.money, '$0', DEAD, .75); p.money.visible = showZero; p.money.material.opacity = .55 + .45 * (Math.sin(t * 23 + i) > 0 ? 1 : .2); });
}
S(32.0, 35.0, (t, u) => {
  setScene(town); townQuiet(t, false); boy.root.visible = true;
  place(boy, lerp(-6.3, -4.6, ss(32, 33.2, t)), 0, Math.PI / 2 + .3); boy.pose({ walk: t < 33.2 ? t * 7 : 0, pitch: -.1 }); boy.setExpr('neutral', { look: 1 });
  setMoney(boy.money, '$1,000,000', GOLD, .8);
  look(v3(5.5, 3.4, 14 - u * 1.5), v3(-2.5, 1.6, 0), 44);
});
// 12. everyone else got zero
S(35.0, 38.0, (t, u) => {
  setScene(town); townQuiet(t, true); rich.root.visible = true; place(rich, -5.4, -10.4, Math.PI / 2 - .2);
  setMoney(rich.money, '$0', DEAD, .95); rich.money.material.opacity = Math.sin(t * 23) > 0 ? 1 : .35;
  const cut = t < 36 ? 0 : t < 37 ? 1 : 2;
  if (cut < 2) { const p = adults[cut === 0 ? 3 : 2]; const lt = t - (35 + cut); const z = easeOut(clamp(lt / .2)); const f = faceFrame(p); look(f.c.clone().addScaledVector(f.n, lerp(6, 4.4, z)).add(v3(0, .2, 0)), f.c.clone().add(v3(0, .2, 0)), 36); }
  else {
    const lt = t - 37; rich.setExpr('shocked', { noShades: lt > .35, lookY: -1 }); rich.pose({ pitch: -.35 });
    const k = easeIn(clamp((lt - .3) / .5)); rich.shades.position.set(0, .56 - k * .5, .45 + k * .2); rich.shades.rotation.x = k * .9;
    const f = faceFrame(rich); const z = easeOut(clamp(lt / .2)); look(f.c.clone().addScaledVector(f.n, lerp(6, 4.4, z)).add(v3(0, .2, 0)), f.c.clone().add(v3(0, .25, 0)), 36);
  }
});
// 13. everyone wants his money
S(38.0, 42.3, (t, u) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); handJar.visible = true; boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25 }); boy.setExpr('shocked');
  setMoney(boy.money, '$1,000,000', GOLD, .8);
  const lt = t - 38; const r = rng(5);
  [rich, ...adults.slice(0, 9), ...kids.slice(0, 3)].forEach((p, i) => {
    p.root.visible = true; const row = Math.floor(i / 4), col = i % 4;
    const tx = -2.6 + row * 1.5, tz = (col - 1.5) * 1.5 + (row % 2) * .5;
    const sx = 6 + row * 2 + r() * 2, k = easeOut(clamp(lt / 1.6 - row * .1));
    place(p, lerp(sx, tx, k), tz + (1 - k) * (r() - .5) * 6, -Math.PI / 2);
    p.pose(k < .95 ? { walk: t * 12 + i, run: true } : { armL: -1.5, armR: -1.5, armLz: .2, armRz: -.2, y: Math.abs(Math.sin(t * 8 + i)) * .08 });
    p.setExpr(p === rich ? 'plead' : 'fake', p === rich ? { noShades: true } : {}); setMoney(p.money, '$0', DEAD, p === rich ? .95 : .7);
  });
  rich.shades.visible = false;
  look(v3(-6.6, 2.5, 1.7).add(shake(t, .03, 8)), v3(1, 1.9, -.6), 48);
});
// 14. his choice
S(42.3, 45.3, (t, u) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); handJar.visible = true; setMoney(boy.money, '$1,000,000', GOLD, .8);
  const lk = t < 43.1 ? 1 : t < 43.9 ? 0 : 0.6;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: t > 43.1 && t < 43.9 ? .45 : 0 }); boy.setExpr(t < 43.9 ? 'neutral' : 'kind', { look: lk, lookY: t > 43.1 && t < 43.9 ? 1 : 0 });
  [rich, ...adults.slice(0, 5)].forEach((p, i) => { p.root.visible = true; place(p, -2.6 + Math.floor(i / 3) * 1.4, (i % 3 - 1) * 1.5, -Math.PI / 2); p.pose({ armL: -1.5, armR: -1.5 }); p.setExpr(p === rich ? 'plead' : 'fake', { noShades: true }); setMoney(p.money, '$0', DEAD, .7); });
  rich.shades.visible = false;
  const e = (t - 42.3) / 3; faceShot(boy, lerp(2.4, 1.7, e), 34, v3(0, -.1, -.2));
});
// 15. he shares
S(45.3, 48.6, (t, u) => {
  setScene(town); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); setMoney(boy.money, '$1,000,000', GOLD, .8);
  boy.pose({ armL: -2.8, armR: -2.8, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 8)) * .15 }); boy.setExpr('happy');
  town.rain.visible = true; town.rain.position.set(-1, 0, 0); town.rain.userData.update(t - 45.3 + 3, 13, 2.0);
  const crowd = [rich, ...adults.slice(0, 9), ...kids.slice(0, 3)];
  crowd.forEach((p, i) => {
    p.root.visible = true; place(p, -2.6 + Math.floor(i / 4) * 1.5, (i % 4 - 1.5) * 1.5 + (Math.floor(i / 4) % 2) * .5, -Math.PI / 2);
    const got = t > 45.7 + i * .07; setMoney(p.money, got ? '+$1,000' : '$0', got ? GREEN : DEAD, .7); if (got) p.money.position.y = 3.45 + Math.max(0, .5 - (t - 45.7 - i * .07)) ;
    p.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(t * 9 + i)) * .2 }); p.setExpr('laugh', { noShades: true });
  });
  rich.shades.visible = false;
  if (t < 46.9) {
    caughtBill.visible = true; rich.pose({ armR: -1.6, armL: -.2, pitch: .35 }); rich.setExpr(t < 46.2 ? 'ashamed' : 'kind', { noShades: true });
    const f = faceFrame(rich); look(f.c.clone().addScaledVector(f.n, 3.0).add(v3(0, .1, .9)), f.c.clone().add(v3(0, -.3, 0)), 38);
  } else { const e = easeInOut((t - 46.9) / 1.7); look(V(v3(2, 2.2, 6), v3(9, 17, 18), e), V(v3(-3, 2, 0), v3(-3, 1, 0), e), lerp(46, 50, e)); }
});
// 16 + 17. the message
function frozenCrowd() {
  const crowd = [rich, ...adults.slice(0, 9), ...kids.slice(0, 3)];
  crowd.forEach((p, i) => { p.root.visible = true; place(p, -2.6 + Math.floor(i / 4) * 1.5, (i % 4 - 1.5) * 1.5 + (Math.floor(i / 4) % 2) * .5, -Math.PI / 2); setMoney(p.money, '+$1,000', GREEN, .7); p.pose({ armL: -2.6, armR: -2.6, armLz: -.3, armRz: .3, y: Math.abs(Math.sin(48.6 * 9 + i)) * .2, pitch: -.3 }); p.setExpr('amazed', { noShades: true, lookY: -1 }); });
  rich.shades.visible = false;
  town.rain.visible = true; town.rain.position.set(-1, 0, 0); town.rain.userData.update(48.6 - 45.3 + 3, 13, 2.0);
}
S(48.6, 52.0, (t, u) => {
  setScene(town); frozenCrowd(); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); boy.money.visible = false; handJar.visible = true;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: -.35 }); boy.setExpr('amazed', { lookY: -1 });
  const g = ss(48.8, 50.2, t);
  town.hemi.color.set('#dff1ff').lerp(new THREE.Color('#ffd98a'), g); town.sun.color.set('#fff1d6').lerp(new THREE.Color('#ffc860'), g); town.scene.fog.color.set('#cdeaff').lerp(new THREE.Color('#ffe2a0'), g);
  town.msgFrame.visible = true; town.msgFrame.position.set(-4.6, 4.6, 0); town.msgFrame.rotation.y = Math.PI / 2; const op = easeOut(ss(49.6, 50.6, t)); town.msgFrame.scale.set(Math.max(.01, op), Math.max(.01, op), 1);
  town.goldLight.intensity = op * 5; town.goldLight.position.set(-4.6, 4.6, 0);
  const e = easeInOut(ss(49.2, 51.4, t)); const f = faceFrame(boy);
  look(f.c.clone().add(v3(lerp(1.4, 1.6, e), lerp(-.3, -1.0, e), lerp(4.0, 4.6, e))), V(f.c, v3(-4.6, 4.0, 0), e), lerp(36, 50, e));
  fx.flash = t > 49.6 && t < 49.75 ? .3 : 0;
});
S(52.0, 59.01, (t, u) => {
  setScene(town); frozenCrowd(); boy.root.visible = true; place(boy, -4.6, 0, Math.PI / 2); boy.money.visible = false; handJar.visible = true;
  boy.pose({ armL: -1.0, armR: -1.0, armLz: .25, armRz: -.25, pitch: -.3 }); boy.setExpr('amazed', { lookY: -1 });
  town.hemi.color.set('#ffd98a'); town.sun.color.set('#ffc860'); town.scene.fog.color.set('#ffe2a0');
  town.msgFrame.visible = true; town.msgFrame.position.set(-4.6, 4.6, 0); town.msgFrame.rotation.y = Math.PI / 2; town.msgFrame.scale.set(1, 1, 1);
  town.goldLight.intensity = 5; town.goldLight.position.set(-4.6, 4.6, 0);
  const jg = ss(54, 55.5, t); jarGlow.material.opacity = jg; handJar.userData.glass.material.emissive?.set('#ffcc33'); handJar.userData.glass.material.emissiveIntensity = jg * 2;
  town.rays.visible = true; town.rays.position.set(-4.6, 4.6, -.2); town.rays.rotation.set(0, Math.PI / 2, t * .3); town.rays.scale.setScalar(.8);
  const e = easeInOut(ss(52.2, 58.4, t));
  look(V(v3(-2.2, 2.2, 6.4), v3(16, 26, 22), e), V(v3(-4.6, 3.3, 0), v3(-4, 1, -2), e), lerp(48, 52, e));
  fx.message = ss(52.0, 52.3, t); fx.msgLines = 1 + ss(53.9, 54.2, t);
  fx.white = ss(58.0, 58.95, t);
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

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, ss, easeOut, easeIn, easeInOut, v3, rng, noise1 } from './lib.js';
import { makeChar, townsperson, setNumber, BOY, MOM, GREEN, RED, WHITE } from './chars.js';
import { buildTown, buildRoad, buildOffice, buildBedroom, buildShaft, buildHall, glow } from './sets.js';
import { drawOverlay, initOverlay } from './overlay.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 1080, H = +P.get('h') || 1920;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(40, W / H, .05, 900);
const composer = new EffectComposer(renderer);
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .55, .45, .85); composer.addPass(bloom);
composer.addPass(new OutputPass());

const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const ctx = out.getContext('2d');

// ------------------------------------------------------------------ sets & cast
await document.fonts.load('900 40px Mont'); await document.fonts.load('40px Bebas'); await document.fonts.load('800 40px Mont');
const day = buildTown(false), night = buildTown(true), road = buildRoad(), office = buildOffice(), bed = buildBedroom(), shaft = buildShaft(), hall = buildHall();
const tl = await (await fetch('./timeline_out.json')).json();
initOverlay(W, H, tl);

// day square: the boy + crowd keeping their distance
const boy = makeChar(BOY); boy.root.position.set(0, 0, 8); day.scene.add(boy.root);
const boyRed = new THREE.PointLight('#ff2020', 9, 10, 1.6); day.scene.add(boyRed);
const crowd = [];
{ const r = rng(42); let k = 0;
  for (let i = 0; i < 70 && crowd.length < 46; i++) {
    const a = r() * Math.PI * 2, d = 3.6 + Math.pow(r(), .7) * 11;
    const x = Math.sin(a) * d, z = 8 + Math.cos(a) * d;
    if (Math.hypot(x, z) < 2.4) continue; // the well
    if (crowd.some(c => Math.hypot(c.home.x - x, c.home.z - z) < 1.5)) continue;
    const c = townsperson(k++ + 3); c.home = v3(x, 0, z); c.root.position.copy(c.home);
    c.root.rotation.y = Math.atan2(0 - x, 8 - z); c.phase = r() * 6; c.setExpr(r() < .5 ? 'wary' : 'scared');
    day.scene.add(c.root); crowd.push(c);
  } }
// the man who walks out of town (rule shot)
const walker = townsperson(77, { shirt: '#5a7a9a', hat: 'cap', hatColor: '#304a6a' }); day.scene.add(walker.root);
// kids in the playground
const kids = [0, 1, 2, 3].map(i => { const k = townsperson(200 + i, { scale: .72, numH: .5 }); day.scene.add(k.root); return k; });

// ------------------------------------------------------------------ helpers
function look(pos, target, fov = 40, roll = 0) {
  cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(target); cam.fov = fov; if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix();
}
const shake = (t, amt, seed = 0) => v3(noise1(t * 6, seed) * amt, noise1(t * 6, seed + 3) * amt, noise1(t * 6, seed + 7) * amt * .5);
const V = (a, b, u) => a.clone().lerp(b, u);
function faceFrame(ch) { const c = ch.head.localToWorld(v3(0, .44, 0)); const n = ch.head.localToWorld(v3(0, .44, 1)).sub(c).normalize(); return { c, n }; }
function headPos(ch) { const p = new THREE.Vector3(); ch.head.getWorldPosition(p); return p.add(v3(0, .44 * ch.cfg.scale, 0)); }
function flickerNum(ch, t, base = 1) { ch.num.material.opacity = base * (.88 + .12 * Math.sin(t * 31) * Math.sin(t * 7.7)); }
function setScene(R) { rp.scene = R.scene; }
function crowdIdle(t, face = true, flinch = 0) {
  crowd.forEach((c, i) => {
    c.root.position.copy(c.home);
    const back = flinch * (.5 + (i % 3) * .2);
    const dir = c.home.clone().sub(v3(0, 0, 8)).normalize();
    c.root.position.addScaledVector(dir, back);
    c.pose({ armL: Math.sin(t * 1.3 + c.phase) * .05 - flinch * .5, armR: -Math.sin(t * 1.3 + c.phase) * .05 - flinch * .3, lean: -flinch * .15, yaw: 0 });
    c.num.material.opacity = .9 + .1 * Math.sin(t * 3 + c.phase);
  });
}

// ------------------------------------------------------------------ shots
// each shot: [t0, t1, fn(t, u)] where t = global time, u = 0..1 within shot
const fx = { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .55, redTint: 0, blur: 0, endcard: 0, shakeTxt: 0 };
const shots = [];
const S = (t0, t1, fn) => shots.push({ t0, t1, fn });

// A: top-down drone over the sea of green zeros
S(0, 1.1, (t, u) => {
  setScene(day); crowdIdle(t); boy.setExpr('sad'); boy.pose({ pitch: -.1 }); flickerNum(boy, t); boyRed.position.set(0, 4.0, 8);
  const h = lerp(44, 32, easeOut(u)); const a = lerp(.5, .2, u);
  look(v3(Math.sin(a) * 1.5, h, 8 + Math.cos(a) * 1.5), v3(0, 0, 8), 40, a * 2);
  fx.flash = Math.max(0, 1 - t * 5) * .8;
});
// B: descend through the crowd toward the red glow
S(1.1, 3.31, (t, u) => {
  setScene(day); crowdIdle(t); boy.setExpr('sad'); boy.pose({ pitch: .05 }); flickerNum(boy, t);
  const e = easeInOut(u);
  const p = V(v3(9, 13, 27), v3(2.6, 3.0, 17.5), e).add(shake(t, .05));
  look(p, V(v3(0, 1, 8), v3(0, 2.6, 8), e), lerp(40, 34, e));
});
// C: snap zoom to the boy "until I was born"
S(3.31, 4.7, (t, u) => {
  setScene(day); crowdIdle(t, true, ss(3.31, 3.6, t)); boy.setExpr('sad', { look: 0 }); boy.pose({ pitch: -.06 }); flickerNum(boy, t, 1.1);
  const z = easeOut((t - 3.31) / .25);
  const p = V(v3(0, 2.8, 19), v3(0, 2.7, 14.2), z).add(shake(t, .06 * (1 - u * .6), 2));
  look(p, v3(0, 2.72, 8), lerp(34, 30, z));
  fx.flash = Math.max(0, 1 - (t - 3.31) * 6) * .7;
});
// D: the rule – a man walks out of town under his green zero
S(4.7, 7.665, (t, u) => {
  setScene(day); crowdIdle(t); crowd.forEach(c => c.root.visible = false); boy.root.visible = false;
  const z = lerp(15.5, 23.5, u); walker.root.position.set(1.2, 0, z); walker.root.rotation.y = 0; walker.pose({ walk: t * 7 }); walker.setExpr('calm');
  flickerNum(walker, t, 1);
  const p = v3(-1.4 + u * .6, 1.8, z - 4.2).add(shake(t, .03, 4));
  look(p, v3(1.0, 3.2, z + 1.5), 44, -.03);
});
// E: low angle – his number rolls and locks on 8,412, then "everyone"
S(7.665, 11.42, (t, u) => {
  setScene(day); crowdIdle(t, true, ss(10.55, 10.9, t) * .6); flickerNum(boy, t, 1.15); boyRed.position.set(0, 4.0, 8);
  const lock = 10.15;
  if (t < lock) { const k = Math.floor(t * 18); const r = rng(k + 1); const n = Math.floor(1000 + r() * 8999) + ''; setNumber(boy.num, n[0] + ',' + n.slice(1), RED); }
  else setNumber(boy.num, '8,412', RED);
  boy.setExpr(t < 10.55 ? 'scared' : 'cry', { lookY: -1 }); boy.pose({ pitch: -.18, armL: .05, armR: -.05 });
  if (t < 10.55) {
    const e = (t - 7.665) / (10.55 - 7.665);
    look(v3(.3, .9, 12.6 - e * .5).add(shake(t, .02, 6)), v3(0, 2.75, 8), lerp(46, 42, e), .05);
  } else {
    const e = easeOut((t - 10.55) / .7);
    look(V(v3(.3, .9, 12.1), v3(0, 7.5, 23), e), V(v3(0, 2.75, 8), v3(0, 1.5, 8), e), lerp(38, 46, e));
  }
  fx.flash = t > lock ? Math.max(0, 1 - (t - lock) * 5) * .6 : 0; fx.glitch = t > lock && t < lock + .1 ? 1 : 0;
});
// F: kids run away
S(11.42, 12.69, (t, u) => {
  setScene(day); boy.root.visible = false; crowd.forEach(c => c.root.visible = false);
  const lt = t - 11.42, run = ss(.15, .5, lt);
  kids.forEach((k, i) => {
    const base = v3(-8.5 + (i % 2) * 1.3 - i * .3, 0, 9.5 + i * .9 - (i % 2) * .6);
    const dir = v3(-1 - i * .2, 0, -1 + i * .6).normalize();
    k.root.position.copy(base).addScaledVector(dir, run * lt * 6.5 * (.8 + i * .1));
    k.root.rotation.y = run > .2 ? Math.atan2(dir.x, dir.z) : Math.atan2(4, 6);
    k.pose(run > .2 ? { walk: t * 13 + i, run: true } : { armL: -.3, armR: -.3 }); k.setExpr('fear', { lookY: -.3 });
  });
  const pan = easeOut(lt / .35);
  look(v3(-2.5, 2.0, 15.5).add(shake(t, .06, 9)), V(v3(0, 1.5, 8), v3(-9, 1.6, 9), pan), 46);
  fx.flash = 0;
});
// G: the bakery flips to CLOSED
S(12.69, 14.4, (t, u) => {
  setScene(day); boy.root.visible = false; crowd.forEach(c => c.root.visible = false);
  const lt = t - 12.69;
  const flip = ss(.25, .55, lt); day.doorSignPivot.rotation.y = flip * Math.PI; day.doorSign.material.map = flip > .5 ? day.closedTex : day.openTex; day.doorSign.scale.x = flip > .5 ? -1 : 1;
  const bl = ss(.6, 1.1, lt); day.blinds.scale.y = Math.max(.02, bl); day.blinds.position.y = 2.4 + 1.3 * (1 - bl);
  day.baker.setExpr('wary', { look: -1 }); day.baker.pose({ armR: -lerp(.3, 1.5, ss(0, .3, lt)) * (1 - ss(.7, 1, lt)), yaw: .4 });
  boyRed.position.set(11, 3.5, 5.5);
  look(v3(7.0, 2.6, 4.6).add(shake(t, .03, 10)), v3(16, 2.5, 4.3), 46);
});
// H: night road – he runs toward the town limit
S(14.4, 17.1, (t, u) => {
  setScene(road); const R = road; R.floods.forEach(f => { f.sp.intensity = 0; f.lens.material.color.set('#333'); f.gl.material.opacity = 0; f.cone.material.opacity = 0; });
  const z = lerp(-8, -38, u); R.boy.root.position.set(0, 0, z); R.boy.root.rotation.y = Math.PI; R.boy.pose({ walk: t * 12, run: true }); R.boy.setExpr('urgent');
  flickerNum(R.boy, t); R.boyLight.position.set(0, 3.6, z);
  R.guards.forEach(g => { g.root.visible = true; g.pose({}); });
  look(v3(1.1, 2.4, z + 5.2).add(shake(t, .12, 12)), v3(0, 2.0, z - 6), 50, .04 * Math.sin(t * 6));
});
// I: floodlights – the guards were already waiting
S(17.1, 19.0, (t, u) => {
  setScene(road); const R = road; const on = t > 17.18;
  R.floods.forEach((f, i) => { const k = on && t > 17.18 + i * .05 ? 1 : 0; f.sp.intensity = k * 18; f.lens.material.color.set(k ? '#ffffff' : '#333'); f.gl.material.opacity = k; f.cone.material.opacity = k * .035; });
  R.boy.root.position.set(0, 0, -40); R.boy.root.rotation.y = Math.PI; R.boy.setExpr('shocked'); R.boy.pose({ armL: -.6, armR: -.6, lean: -.1 }); R.boyLight.position.set(0, 3.6, -40); flickerNum(R.boy, t);
  R.guards.forEach((g, i) => { g.pose({ armL: -.2, armR: -.2 }); });
  if (t < 17.75) look(v3(.8, 2.0, -34), v3(0, 2.3, -50), 42);
  else { // dolly zoom on his face (camera in front, near the guards)
    const e = easeInOut((t - 17.75) / 1.25);
    const dist = lerp(3.2, 9, e); const fov = 2 * Math.atan(1.15 / dist) * 180 / Math.PI * 1.2;
    R.boy.root.rotation.y = Math.PI; // facing guards (-z)
    look(v3(0, 2.9, -40 - dist), v3(0, 2.8, -40), fov);
  }
  fx.flash = on ? Math.max(0, 1 - (t - 17.18) * 3) * .9 : 0;
});
// J: office – the file
S(19.0, 23.55, (t, u) => {
  setScene(office); const R = office; R.clockPivot.rotation.z = -Math.floor(t) * Math.PI / 30;
  if (t < 20.1) { const e = (t - 19) / 1.1; look(v3(4.2 - e * .6, 3.6, 4.4 - e * .6), v3(0, 1.7, 0), 44); }
  else if (t < 21.81) { const e = (t - 20.1) / 1.71; look(v3(-.45, lerp(3.0, 2.75, e), lerp(.85, .7, e)), v3(-.5, 1.72, .08), 46, .04); }
  else { const e = easeOut((t - 21.81) / 1.74); look(v3(.6, lerp(3.4, 2.85, e), lerp(1.5, 1.15, e)), v3(.58, 1.72, .56), 50); }
  fx.flash = 0;
});
// K: bedroom – mom wakes him
S(23.55, 26.6, (t, u) => {
  setScene(bed); const R = bed;
  R.boy.root.position.set(0, 1.3, .54); R.boy.pose({ armL: 0, armR: 0 }); flickerNum(R.boy, t);
  R.mom.root.position.set(1.95, 0, -1.5); R.mom.pose({ lean: .3, armR: -1.3 + noise1(t * 9, 3) * .08, armL: -.3, pitch: .3, yaw: 0 });
  R.mom.setExpr('worried', { lookY: 1 });
  // flashlight in her right hand (world)
  const hand = new THREE.Vector3(); R.mom.arms[1].localToWorld(hand.set(0, -1.0, 0));
  R.torch.position.copy(hand); R.flash.position.copy(hand); R.flash.target.position.set(0, 1.6, -1.6 + noise1(t * 8, 1) * .15);
  R.torch.lookAt(R.flash.target.position); R.torch.rotateX(Math.PI / 2);
  R.flashGlow.position.copy(hand).add(v3(-.2, -.05, 0));
  if (t < 24.7) {
    R.boy.setExpr(t < 23.95 ? 'sleep' : 'shocked', { lookY: -1 });
    look(v3(0, 2.55, -.35), v3(0, 1.6, -1.62), 36);
    fx.flash = t > 23.95 && t < 24.05 ? .25 : 0;
  } else {
    R.boy.root.visible = false; R.boy.num.visible = false;
    const f = faceFrame(R.mom);
    look(v3(0, 1.8, -1.6).add(shake(t, .015, 5)), f.c.clone().add(v3(0, -.15, 0)), 58, -.15);
    fx.flash = 0;
  }
});
// L: extreme close-up – "everything you know ... is a lie" → locket
S(26.6, 29.97, (t, u) => {
  setScene(bed); const R = bed;
  R.mom.root.position.set(1.95, 0, -1.5); R.mom.pose({ lean: .3, armR: -1.1 + noise1(t * 9, 3) * .05, armL: -.3, pitch: .3 });
  R.mom.setExpr('cry', { look: -.2 }); R.flashGlow.visible = false; R.torch.visible = false; R.flash.intensity = 0;
  const f = faceFrame(R.mom), hp = f.c;
  if (t < 28.45) { const e = (t - 26.6) / 1.85; look(hp.clone().addScaledVector(f.n, lerp(2.1, 1.8, e)).add(v3(0, .05, 0)).add(shake(t, .008, 1)), hp.clone().add(v3(0, .03, 0)), 32); }
  else { const lp = new THREE.Vector3(); R.mom.locket.getWorldPosition(lp); const e = easeOut((t - 28.45) / 1.5); const tgt = V(hp, lp, .45); look(tgt.clone().add(v3(-2.6 + e * .3, -.2, .5)).add(shake(t, .01, 2)), tgt, 34); }
  fx.flash = 0;
});
// M: night square – the well opens, then down the shaft
S(29.97, 33.3, (t, u) => {
  if (t < 31.65) {
    setScene(night); const R = night;
    const open = ss(30.55, 31.3, t);
    R.wellDoors[0].position.x = -open * 1.3; R.wellDoors[1].position.x = open * 1.3;
    R.wellGlow.material.opacity = open; R.wellLight.intensity = open * 120; R.keyPlate.material.emissiveIntensity = ss(30.3, 30.5, t) * 4;
    night.mom ||= (() => { const m = makeChar({ ...MOM, hood: true }); m.num.visible = false; R.scene.add(m.root); const b = makeChar(BOY); R.scene.add(b.root); night.boyN = b; const l = new THREE.PointLight('#ff2020', 8, 8, 1.5); R.scene.add(l); night.boyL = l; return m; })();
    const m = night.mom, b = night.boyN;
    m.root.position.set(-.1, 0, 2.55); m.root.rotation.y = Math.PI; m.pose({ armR: -1.2 * ss(29.97, 30.3, t), lean: .15 }); m.setExpr('worried');
    b.root.position.set(-1.5, 0, 3.1); b.root.rotation.y = Math.PI - .4; b.pose({}); b.setExpr(open > .2 ? 'shocked' : 'scared'); flickerNum(b, t); night.boyL.position.set(-1.5, 3.4, 3.1);
    if (t < 30.9) look(v3(3.9, 1.6, .6), v3(-.2, 1.2, 2.3), 42);
    else { const e = easeInOut((t - 30.9) / .75); look(V(v3(3.9, 1.6, .6), v3(.8, 8.5, 1.8), e), V(v3(-.4, 1.3, 1.9), v3(0, 0, 0), e), lerp(40, 46, e)); }
    fx.flash = 0;
  } else {
    setScene(shaft); const R = shaft; const lt = t - 31.65;
    const a0 = 1.0 + lt * 1.1;
    const mp = R.stepPos(a0 + 1.2), bp = R.stepPos(a0 + .6);
    R.mom.root.position.copy(mp).add(v3(0, .12, 0)); R.mom.root.rotation.y = -(a0 + 1.2) + Math.PI; R.mom.pose({ walk: t * 8 }); R.mom.setExpr('worried');
    R.boy.root.position.copy(bp).add(v3(0, .12, 0)); R.boy.root.rotation.y = -(a0 + .6) + Math.PI; R.boy.pose({ walk: t * 8 + 1 }); R.boy.setExpr('scared'); flickerNum(R.boy, t);
    R.boyLight.position.copy(bp).add(v3(0, 3.3, 0));
    const cy = bp.y + 8.5 - lt * .8;
    look(v3(.01, cy, .01), v3(0, cy - 20, 0), 72, lt * .9);
  }
});
// N: the hall – thousands of sleeping people
function hallNormal(t) {
  const R = hall; R.holo.visible = false; R.alarmLights.forEach(l => l.intensity = 0);
  R.coreLight.color.set('#5ac0ff'); R.coreLight.intensity = 150 + 25 * Math.sin(t * 4); R.coreGlow.material.color.set('#ffffff');
  R.rings.forEach((r, i) => { r.rotation.z = t * (.3 + i * .15) * (i % 2 ? -1 : 1); r.material.color.set('#4ab8ff'); });
  R.coreBeam.material.color.set('#7ad8ff'); R.coreInner.material.color.set('#e8fbff');
  R.cables.forEach((c, i) => { c.material.color.set('#2a90ff'); c.material.opacity = .35 + .45 * (.5 + .5 * Math.sin(t * 6 - i * .7)); });
  R.steam.forEach(s => { s.position.x = s.userData.x + Math.sin(t * s.userData.sp) * 2; });
  if (R._state !== 'normal') { const c = new THREE.Color('#3aa8ff'); for (let k = 0; k < R.podCount; k++) R.base.setColorAt(k, c); R.base.instanceColor.needsUpdate = true; R.glass.material.emissive.set('#1a4a7a'); R._state = 'normal'; }
  R.boy.root.visible = true; R.mom.root.visible = true; R.hemi.intensity = .5;
}
S(33.3, 36.1, (t, u) => {
  setScene(hall); hallNormal(t); const R = hall;
  R.boy.root.position.set(.6, 7, 56.3); R.boy.root.rotation.y = Math.PI; R.boy.pose({ armL: -.25, armR: -.25 }); R.boy.setExpr('shocked'); flickerNum(R.boy, t); R.boyLight.position.set(.6, 10.3, 56.3);
  R.mom.root.position.set(-1.0, 7, 57.2); R.mom.root.rotation.y = Math.PI; R.mom.pose({}); R.mom.setExpr('sad');
  const e = easeInOut(u);
  look(V(v3(1.6, 9.4, 59.4), v3(0, 25, 86), e), V(v3(.2, 6, 40), v3(0, 0, 18), e), lerp(46, 50, e));
});
// O: pods – the baker, my teacher, the guards; then his reflection
S(36.1, 41.2, (t, u) => {
  setScene(hall); hallNormal(t); const R = hall;
  R.special.forEach(({ ch }, i) => { ch.pose({ armL: 0, armR: 0, pitch: .12 + Math.sin(t * .8 + i) * .02, y: Math.sin(t * 1.2 + i) * .02 }); });
  const cuts = [[36.1, 0], [37.445, 1], [38.409, 2]];
  if (t < 39.336) {
    const [t0, i] = cuts.filter(c => t >= c[0]).pop(); const lt = t - t0; const x = [-4, 0, 4][i];
    const z = easeOut(lt / .25);
    look(v3(x + .3, 2.7, lerp(47, 44.6, z)).add(shake(t, .01, i)), v3(x, 2.45, 40), lerp(36, 32, z));
    R.boy.root.visible = false;
    fx.flash = lt < .06 ? .25 : 0;
  } else {
    R.boy.root.position.set(.15, 0, 42.35); R.boy.root.rotation.y = Math.PI; R.boy.pose({ armL: -1.5, armR: -1.5, armLz: .25, armRz: -.25, pitch: -.05 }); R.boy.setExpr('cry'); R.boyLight.position.set(.15, 3.2, 42.8); flickerNum(R.boy, t);
    R.special[1].ch.root.visible = false; R.special[1].pl.intensity = 0;
    const e = (t - 39.336) / 1.86;
    look(v3(-.35, 2.55, 40.25), v3(.15, 2.45 - e * .05, 42.4), lerp(36, 31, e));
  }
});
// P: the core – "it runs on you"
S(41.2, 45.7, (t, u) => {
  setScene(hall); hallNormal(t); const R = hall;
  R.boy.root.position.set(1.3, 0, 9.6); R.boy.root.rotation.y = Math.PI - .1; R.boy.pose({}); R.boy.setExpr('scared'); R.boyLight.position.set(1.3, 3.4, 9.6); flickerNum(R.boy, t);
  R.mom.root.position.set(-1.3, 0, 10.2); R.mom.root.rotation.y = Math.PI + .2; R.mom.pose({ armR: -.4 }); R.mom.setExpr('cry');
  R.emptyRing.material.color.set(Math.sin(t * 8) > 0 ? '#ff3030' : '#801010');
  if (t < 43.75) {
    const e = (t - 41.2) / 2.55; const a = lerp(.7, .2, e);
    look(V(v3(7.5, 2.4, 19), v3(3.5, 2.8, 18.5), e), v3(0, 4.4, 4), 46);
  } else {
    const e = easeOut((t - 43.75) / .45);
    look(V(v3(1.5, 3.4, 15), v3(0, 3.1, 9.6), e).add(shake(t, .03 * (1 - e), 3)), v3(0, 3.3, 6.2), lerp(42, 38, e));
    fx.glitch = t < 44.1 ? 1 : (t < 44.35 ? .4 : 0);
  }
});
// Q: vision – the pods die row by row; then his face
S(45.7, 49.3, (t, u) => {
  setScene(hall); hallNormal(t); const R = hall;
  if (t < 47.95) {
    R.boy.root.visible = false; R.mom.root.visible = false;
    const front = lerp(75, -75, easeIn((t - 45.9) / 1.9));
    const c = new THREE.Color(); R.coords.forEach(([x, z], k) => R.base.setColorAt(k, z > front ? c.set('#05070a') : c.set('#3aa8ff')));
    R.base.instanceColor.needsUpdate = true; R._state = 'dying';
    R.cables.forEach(cb => cb.material.opacity *= clamp((front + 20) / 60));
    R.coreLight.intensity *= clamp((front + 75) / 150); R.hemi.intensity = .5 * clamp((front + 75) / 150);
    const e = (t - 45.7) / 2.25;
    look(v3(-30 + e * 6, 26, 62), v3(0, 0, 0), 48);
    fx.desat = .75; fx.vignette = .9;
  } else {
    R.boy.root.position.set(1.2, 0, 10.5); R.boy.root.rotation.y = Math.PI * .5 + .3; R.boy.pose({ pitch: -.05 }); R.boy.setExpr('cry', { look: -.6 }); R.boyLight.position.set(1.2, 3.4, 10.5); flickerNum(R.boy, t);
    const hp = headPos(R.boy);
    look(hp.clone().add(v3(1.35, -.1, -.6)).add(shake(t, .02, 8)), hp, 32);
  }
});
// R: alarms – "run before it resets you"
function hallAlarm(t, k = 1) {
  const R = hall; const strobe = Math.sin(t * 9) > 0 ? 1 : .25;
  R.alarmLights.forEach((l, i) => l.intensity = 70 * strobe * k);
  R.coreLight.color.set('#ff2a20'); R.coreLight.intensity = 70 + 50 * strobe; R.coreGlow.material.color.set('#ff6050');
  R.rings.forEach((r, i) => { r.rotation.z = t * (1.2 + i * .4) * (i % 2 ? -1 : 1); r.material.color.set('#ff3020'); });
  R.coreBeam.material.color.set('#ff5040'); R.coreInner.material.color.set('#ffd8d0');
  R.cables.forEach((c, i) => { c.material.color.set('#ff2a20'); c.material.opacity = .3 + .6 * strobe; });
  if (R._state !== 'alarm') { const c = new THREE.Color('#ff2a20'); for (let j = 0; j < R.podCount; j++) R.base.setColorAt(j, c); R.base.instanceColor.needsUpdate = true; R.glass.material.emissive.set('#7a1a1a'); R._state = 'alarm'; }
  R.hemi.intensity = .25;
}
const holoCanvas = document.createElement('canvas'); holoCanvas.width = 1024; holoCanvas.height = 280;
const holoTex = new THREE.CanvasTexture(holoCanvas); holoTex.colorSpace = THREE.SRGBColorSpace; hall.holo.material.map = holoTex;
function drawHolo(secs, t) {
  const g = holoCanvas.getContext('2d'); g.clearRect(0, 0, 1024, 280);
  g.fillStyle = 'rgba(255,30,30,.12)'; g.fillRect(0, 0, 1024, 280);
  g.strokeStyle = '#ff3a3a'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 268);
  g.shadowColor = '#ff2020'; g.shadowBlur = 20; g.fillStyle = '#ff4a4a'; g.textAlign = 'center';
  g.font = '900 64px Mont'; g.fillText('⚠ SYSTEM RESET IN', 512, 100);
  g.font = '110px Bebas'; g.fillText(`00:${String(secs).padStart(2, '0')}`, 512, 230);
  for (let y = 0; y < 280; y += 6) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y, 1024, 2); }
  holoTex.needsUpdate = true;
}
S(49.3, 54.8, (t, u) => {
  setScene(hall); hallNormal(t); hallAlarm(t); const R = hall;
  R.boy.root.position.set(-.55, 0, 12); R.boy.root.rotation.y = Math.PI / 2; R.boy.setExpr('shocked'); R.boy.pose({ pitch: -.2 }); R.boyLight.position.set(-.55, 3.4, 12); flickerNum(R.boy, t);
  R.mom.root.position.set(.75, 0, 12); R.mom.root.rotation.y = -Math.PI / 2; R.mom.pose({ armL: -1.35, armR: -1.35, armLz: .28, armRz: -.28, lean: .12, pitch: .2 + Math.sin(t * 11) * .02 }); R.mom.setExpr('urgent');
  const secs = Math.max(0, 10 - Math.floor((t - 51.6) * 1.8));
  drawHolo(t < 51.6 ? 10 : secs, t);
  if (t < 50.99) { look(v3(.1, 2.6, 18.2).add(shake(t, .06, 1)), v3(.1, 2.4, 12), 40); }
  else if (t < 51.6) { R.boy.root.visible = false; const f = faceFrame(R.mom); look(f.c.clone().addScaledVector(f.n, 1.7).add(v3(0, -.15, .5)).add(shake(t, .05, 2)), f.c, 34); fx.flash = t < 51.06 ? .35 : 0; }
  else if (t < 53.4) { R.holo.visible = true; R.holo.position.set(0, 7.5, 6); look(v3(-1.2, 3.0, 19).add(shake(t, .04, 3)), v3(0, 6.2, 6), 44); }
  else { R.holo.visible = true; const e = (t - 53.4) / 1.4; look(v3(18 - e * 3, 14, 34).add(shake(t, .08, 4)), v3(0, 3, 10), 50); }
  fx.redTint = .12;
});
// S: he looks up at his mother
S(54.8, 57.05, (t, u) => {
  setScene(hall); hallNormal(t); hallAlarm(t, lerp(1, .35, u)); const R = hall; R.holo.visible = false;
  R.boy.root.position.set(-.55, 0, 12); R.boy.root.rotation.y = Math.PI / 2; R.boy.setExpr('scared', { lookY: -1, look: .6 }); R.boy.pose({ pitch: -.32 }); flickerNum(R.boy, t);
  R.mom.root.position.set(.75, 0, 12); R.mom.root.rotation.y = -Math.PI / 2; R.mom.pose({ armL: -1.3, armR: -1.3, armLz: .28, armRz: -.28, lean: .1, pitch: .25 }); R.mom.setExpr('sad');
  R.mom.root.visible = false; const f = faceFrame(R.boy);
  look(f.c.clone().addScaledVector(f.n, 1.7 - u * .3).add(v3(0, -.25, .35)), f.c.clone().add(v3(0, .12, 0)), 32);
  fx.redTint = 0;
});
// T: the hood falls – her number was one
S(57.05, 59.25, (t, u) => {
  setScene(hall); hallNormal(t); hallAlarm(t, .3); const R = hall; R.holo.visible = false;
  R.mom.root.position.set(.75, 0, 12); R.mom.root.rotation.y = -Math.PI / 2; R.mom.pose({ armL: -1.2, armR: -1.2, armLz: .28, armRz: -.28, lean: .05, pitch: lerp(.2, -.05, ss(57.2, 58, t)) });
  R.mom.setExpr('sad', { look: 0, tears: true });
  R.mom.hood.rotation.x = -easeIn(ss(57.15, 57.85, t)) * 2.3;
  const on = t > 58.39; R.mom.num.visible = on && !(t < 58.6 && Math.sin(t * 90) < 0); R.mom.num.scale.set(R.mom.num.scale.x / R.mom.num.scale.y * 1.2, 1.2, 1);
  R.mom.num.material.opacity = 1;
  R.boy.root.visible = false; const f = faceFrame(R.mom), hp = f.c;
  const e = easeInOut(ss(57.3, 58.35, t));
  const tgt = V(hp.clone().add(v3(0, -.05, 0)), hp.clone().add(v3(0, .95, 0)), e);
  look(hp.clone().addScaledVector(f.n, lerp(2.0, 2.6, e)).add(v3(0, lerp(-.35, -.7, e), .25)), tgt, lerp(32, 40, e));
  fx.redTint = 0; fx.flash = on ? Math.max(0, 1 - (t - 58.39) * 4) * .55 : 0;
});
// U: black + PART 2?
S(59.25, 60.01, (t, u) => { setScene(hall); fx.black = 1; fx.endcard = u; });

function resetFx() { Object.assign(fx, { flash: 0, glitch: 0, desat: 0, black: 0, vignette: .55, redTint: 0, endcard: 0 }); }
function resetActors() {
  boy.root.visible = true; crowd.forEach(c => c.root.visible = true); setNumber(boy.num, '8,412', RED);
  [day, night].forEach(R => R && R.baker && (R.doorSignPivot.rotation.y = 0));
  hall.special.forEach(s => { s.ch.root.visible = true; s.pl.intensity = 4; });
  bed.boy.root.visible = true; bed.boy.num.visible = true; bed.flashGlow.visible = true; bed.torch.visible = true; bed.flash.intensity = 5;
  if (hall.mom.hood) hall.mom.hood.rotation.x = 0;
}

window.renderFrame = (t, type = 'image/jpeg') => {
  resetFx(); resetActors();
  const s = shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
  s.fn(t, clamp((t - s.t0) / (s.t1 - s.t0)));
  if (P.get('dbg')) { const d = P.get('dbg').split(',').map(Number); look(v3(d[0], d[1], d[2]), v3(d[3], d[4], d[5]), d[6] || 50); }
  composer.render();
  drawOverlay(ctx, renderer.domElement, t, fx);
  return out.toDataURL(type, .93).split(',')[1];
};
// warm up shader compilation for every set
for (const s of shots) { s.fn(s.t0 + .01, 0); composer.render(); }
window.ready = true;

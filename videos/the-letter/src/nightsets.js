import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, glowSpriteTex, rng, plankTex, starSkyTex, smokeTex } from './lib.js';
import { makeChar } from './chars.js';
const SON = { noMoney: true }, MOM = { noMoney: true }, DAD = { noMoney: true };

const glowCache = {};
export function glow(color, size, opacity = 1) {
  glowCache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
function skyDome(tex, r = 400) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; return m; }

// the faceless figure that knocks
export function makeKnocker() {
  const k = makeChar({ skin: '#08080a', shirt: '#060608', sleeve: '#060608', pants: '#050506', shoes: '#030303', hair: '#050505', hairStyle: 'short', noMoney: true, scale: 1.3 });
  k.face.visible = false; k.root.traverse(o => { if (o.isMesh && o !== k.face) o.material = mat('#050507', { roughness: 1 }); });
  return k;
}
// silhouette (for windows)
const silTex = canvasTex(128, 256, (g) => { g.fillStyle = '#000'; g.beginPath(); g.roundRect(34, 20, 60, 56, 12); g.fill(); g.beginPath(); g.roundRect(18, 82, 92, 100, 16); g.fill(); g.fillRect(28, 180, 32, 76); g.fillRect(68, 180, 32, 76); });
// the neighbour's silhouette: same body, but wearing his cap (brim pointing to the side)
const silCapTex = canvasTex(128, 256, (g) => { g.fillStyle = '#000'; g.beginPath(); g.roundRect(34, 24, 60, 52, 12); g.fill(); g.beginPath(); g.roundRect(30, 10, 68, 26, 12); g.fill(); g.fillRect(84, 26, 36, 9); g.beginPath(); g.roundRect(18, 82, 92, 100, 16); g.fill(); g.fillRect(28, 180, 32, 76); g.fillRect(68, 180, 32, 76); });
export const silCapEyesTex = canvasTex(128, 256, (g) => { g.drawImage(silCapTex.image, 0, 0); g.shadowColor = '#ffffff'; g.shadowBlur = 10; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(53, 50, 6, 0, 7); g.arc(75, 50, 6, 0, 7); g.fill(); });
export { silCapTex };
export function silhouette(h = 2.4, cap = false) { const m = new THREE.Mesh(new THREE.PlaneGeometry(h * .5, h), new THREE.MeshBasicMaterial({ map: cap ? silCapTex : silTex, transparent: true, color: '#ffffff', toneMapped: false, depthWrite: true, alphaTest: .5 })); return m; }

// ---------------------------------------------------------------- night street
function house(w, h, d, wall, roof, seed, lit = .7) {
  const g = new THREE.Group(); const r = rng(seed);
  g.add(mesh(box(w, h, d), mat(wall, { roughness: .9 }), 0, h / 2, 0));
  const roofGeo = new THREE.CylinderGeometry(0, Math.max(w, d) * .78, 2.8, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
  g.add(mesh(roofGeo, mat(roof, { roughness: .8 }), 0, h + 1.4, 0));
  g.add(mesh(box(w + .3, .3, d + .3), mat('#8a8a90'), 0, h, 0));
  g.userData.windows = [];
  for (const x of [-w / 3, w / 3]) for (let j = 0; j < Math.floor(h / 3); j++) {
    const on = r() < lit; const wm = new THREE.MeshStandardMaterial({ color: on ? '#ffcf7a' : '#10141c', emissive: on ? '#ffb050' : '#000', emissiveIntensity: on ? 1.6 : 0, roughness: .3 });
    const wmesh = mesh(box(1.3, 1.4, .1), wm, x, 2.6 + j * 3, d / 2 + .02, false, false); g.add(wmesh); g.userData.windows.push(wmesh);
  }
  const door = mesh(box(1.4, 2.4, .12), mat('#3a2418'), 0, 1.2, d / 2 + .03); g.add(door); g.userData.door = door;
  g.add(mesh(box(2.4, .25, 1.4), mat('#5a5a60'), 0, .12, d / 2 + .7));
  return g;
}
function tree(x, z, s = 1) { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.add(mesh(rbox(.5, 2.4, .5, .1), mat('#2a1d14'), 0, 1.2, 0)); const lm = mat('#13231a', { roughness: 1 }); g.add(mesh(rbox(2.6, 1.8, 2.6, .55), lm, 0, 3.2, 0)); g.add(mesh(rbox(1.9, 1.4, 1.9, .5), lm, 0, 4.4, 0)); return g; }
function lamp(x, z) { const g = new THREE.Group(); g.position.set(x, 0, z); g.add(mesh(new THREE.CylinderGeometry(.09, .12, 4.4, 8), mat('#15171a', { metalness: .6 }), 0, 2.2, 0)); g.add(mesh(rbox(.5, .5, .5, .08), mat('#fff1c8', { emissive: '#ffcf7a', emissiveIntensity: 3 }), 0, 4.5, 0)); const gl = glow('#ffcf7a', 3.4, .6); gl.position.y = 4.5; g.add(gl); return g; }

export function buildStreet() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.add(skyDome(starSkyTex())); scene.fog = new THREE.FogExp2('#0a1226', .03);
  R.hemi = new THREE.HemisphereLight('#3a5a9a', '#05050a', .55); scene.add(R.hemi);
  const moon = new THREE.DirectionalLight('#8fb0ff', .9); moon.position.set(-30, 50, -40); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); const c = moon.shadow.camera; c.left = c.bottom = -50; c.right = c.top = 50; c.far = 200; moon.shadow.bias = -.0004; scene.add(moon, moon.target); R.moon = moon;
  const moonM = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 16), new THREE.MeshBasicMaterial({ color: '#eef3ff', fog: false })); moonM.position.set(-80, 110, -260); scene.add(moonM);
  const mg = glow('#9fc0ff', 90, .55); mg.position.copy(moonM.position); mg.material.fog = false; scene.add(mg);
  scene.add(mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), mat('#16241a', { roughness: 1 }), 0, 0, 0, false, true));
  const asphalt = canvasTex(256, 256, (g) => { g.fillStyle = '#26282e'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#9a9a80'; g.fillRect(122, 0, 12, 140); }); asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(1, 30);
  scene.add(mesh(new THREE.PlaneGeometry(8, 220).rotateX(-Math.PI / 2), mat('#fff', { map: asphalt, roughness: .9 }), 0, .02, 0, false, true));
  for (const sx of [-5, 5]) scene.add(mesh(box(2, .15, 220), mat('#4a4a50'), sx, .075, 0));
  const walls = ['#6a5a70', '#5a6a70', '#7a6050', '#5a7060', '#706a50', '#605a7a'], roofs = ['#3a2020', '#202a3a', '#2a2a2a'];
  R.houses = [];
  for (let i = -5; i <= 5; i++) for (const side of [-1, 1]) {
    if (side < 0 && i === 0) continue;
    const h = house(8, 6 + (i + 5) % 3, 7, walls[(i + 5 + (side > 0 ? 3 : 0)) % 6], roofs[(i + 5) % 3], i * 7 + side + 40);
    h.position.set(side * 10.5, 0, i * 12); h.rotation.y = -side * Math.PI / 2; scene.add(h); R.houses.push(h);
  }
  for (let i = -5; i <= 5; i++) { scene.add(lamp(-5.6, i * 12 + 6)); if (i % 2) scene.add(lamp(5.6, i * 12)); }
  [[-16, 6], [16, -8], [-17, -20], [17, 20], [-16, 30]].forEach(([x, z], i) => scene.add(tree(x, z, 1 + (i % 2) * .2)));
  // the family house: two storeys, five front windows, porch with a light
  const fh = new THREE.Group(); fh.position.set(-11, 0, 0); fh.rotation.y = Math.PI / 2; scene.add(fh); R.family = fh;
  fh.add(mesh(box(10, 7.5, 8), mat('#6b6f7a', { roughness: .9 }), 0, 3.75, 0));
  const fr = new THREE.CylinderGeometry(0, 8.4, 3.2, 4); fr.rotateY(Math.PI / 4); fr.scale(1, 1, .8); fh.add(mesh(fr, mat('#2a1e1e'), 0, 9.1, 0));
  fh.add(mesh(box(10.3, .3, 8.3), mat('#8a8a90'), 0, 7.5, 0));
  R.famWin = []; R.famSil = [];
  const winPos = [[-3.2, 2.2], [3.2, 2.2], [-3.4, 5.4], [0, 5.4], [3.4, 5.4]];
  winPos.forEach(([x, y], i) => {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.8), new THREE.MeshBasicMaterial({ color: '#ffd08a', toneMapped: false })); back.position.set(x, y, 4.02); fh.add(back); R.famWin.push(back);
    const sil = silhouette(1.9, i === 4); sil.position.set(x, y - .1, 4.03); fh.add(sil); sil.visible = false; R.famSil.push(sil);
    fh.add(mesh(box(1.7, .12, .2), mat('#c8c8c8'), x, y + .96, 4.05, false, false), mesh(box(1.7, .12, .2), mat('#c8c8c8'), x, y - .96, 4.05, false, false), mesh(box(.12, 1.9, .2), mat('#c8c8c8'), x - .8, y, 4.05, false, false), mesh(box(.12, 1.9, .2), mat('#c8c8c8'), x + .8, y, 4.05, false, false));
  });
  // porch, door with frosted glass panel
  fh.add(mesh(box(4, .3, 2.2), mat('#4a3a30'), 0, .15, 5.1)); fh.add(mesh(box(4.2, .15, 2.4), mat('#3a2a22'), 0, 3.3, 5.1));
  for (const x of [-1.9, 1.9]) fh.add(mesh(box(.18, 3.2, .18), mat('#c8c8c8'), x, 1.65, 6.1));
  R.famDoorPivot = new THREE.Group(); R.famDoorPivot.position.set(-.7, 0, 4.03); fh.add(R.famDoorPivot);
  R.famDoorPivot.add(mesh(box(1.4, 2.5, .12), mat('#3a1e14'), .7, 1.25, 0));
  R.doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(.7, .9), new THREE.MeshBasicMaterial({ color: '#ffcf8a', toneMapped: false })); R.doorGlass.position.set(.7, 1.75, .07); R.famDoorPivot.add(R.doorGlass);
  R.porchLight = new THREE.PointLight('#ffcf8a', 6, 8, 1.5); R.porchLight.position.set(0, 2.9, 5.4); fh.add(R.porchLight);
  const pl = glow('#ffcf8a', 1.2, .9); pl.position.set(1.0, 2.6, 4.2); fh.add(pl); fh.add(mesh(rbox(.25, .35, .25, .05), mat('#fff3d0', { emissive: '#ffcf8a', emissiveIntensity: 2 }), 1.0, 2.6, 4.12));
  // knockers at doors
  R.knockers = [];
  // fog sprites
  const st = smokeTex(); R.fog = [];
  for (let i = 0; i < 30; i++) { const r = rng(i + 60); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, opacity: .25, depthWrite: false, color: '#8aa0c8' })); s.position.set((r() - .5) * 20, .6 + r(), (r() - .5) * 80); s.scale.setScalar(8 + r() * 6); s.userData.x = s.position.x; scene.add(s); R.fog.push(s); }
  return R;
}

// ---------------------------------------------------------------- living room + hall + stairs
export function buildInterior() {
  const scene = new THREE.Scene(); const R = { scene };
  R.hemi = new THREE.HemisphereLight('#4a5a7a', '#141414', .7); scene.add(R.hemi);
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#5a4e44'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#4e433a'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 6, 256); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(5, 3);
  const room = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 12), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.set(0, 3.5, 0); room.receiveShadow = true; scene.add(room);
  const fl = plankTex('#4a3626', 3); fl.repeat.set(5, 5); scene.add(mesh(new THREE.PlaneGeometry(14, 12).rotateX(-Math.PI / 2), mat('#fff', { map: fl }), 0, .01, 0, false, true));
  scene.add(mesh(new THREE.PlaneGeometry(4, 3).rotateX(-Math.PI / 2), mat('#5a2a2a'), -1, .02, .5, false, true));
  // couch facing -z (TV at back wall)
  const couch = mat('#3a4a5a'); scene.add(mesh(rbox(4, .8, 1.4, .15), couch, -1, .5, 2.6), mesh(rbox(4, 1.4, .4, .15), couch, -1, 1.1, 3.2), mesh(rbox(.4, 1.0, 1.4, .12), couch, -3.1, .7, 2.6), mesh(rbox(.4, 1.0, 1.4, .12), couch, 1.1, .7, 2.6));
  // TV
  scene.add(mesh(box(3.2, 1.9, .2), mat('#0a0a0a'), -1, 2.3, -5.85)); scene.add(mesh(box(3.6, .9, .8), mat('#2a1e16'), -1, .45, -5.5));
  R.tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.7), new THREE.MeshBasicMaterial({ color: '#8ab0ff', toneMapped: false })); R.tvScreen.position.set(-1, 2.3, -5.74); scene.add(R.tvScreen);
  R.tvLight = new THREE.PointLight('#7aa0ff', 10, 14, 1.4); R.tvLight.position.set(-1, 2.3, -4.6); scene.add(R.tvLight);
  // wall clock (dynamic hands) on the right wall
  const ct = canvasTex(256, 256, (g) => { g.fillStyle = '#efe8d8'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#2a1e16'; g.stroke(); g.fillStyle = '#222'; g.font = '900 34px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; g.fillText(String(i), 128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88); } });
  R.clock = new THREE.Group(); R.clock.position.set(6.95, 4.4, -2.5); R.clock.rotation.y = -Math.PI / 2; scene.add(R.clock);
  R.clock.add(new THREE.Mesh(new THREE.CircleGeometry(.75, 32), new THREE.MeshStandardMaterial({ map: ct, emissive: '#ffffff', emissiveMap: ct, emissiveIntensity: .45 })));
  const hand = (l, w, c) => { const p = new THREE.Group(); p.position.z = .02; p.add(mesh(box(w, l, .02), mat(c), 0, l / 2 - .05, 0, false, false)); R.clock.add(p); return p; };
  R.hourHand = hand(.38, .06, '#111'); R.minHand = hand(.58, .04, '#111'); R.secHand = hand(.62, .015, '#c01010');
  R.setTime = (h, m, s) => { R.secHand.rotation.z = -s / 60 * Math.PI * 2; R.minHand.rotation.z = -(m + s / 60) / 60 * Math.PI * 2; R.hourHand.rotation.z = -((h % 12) + m / 60) / 12 * Math.PI * 2; };
  R.setTime(11, 58, 30);
  // floor lamp
  scene.add(mesh(new THREE.CylinderGeometry(.05, .05, 3, 8), mat('#222'), 2.4, 1.5, 3.4)); scene.add(mesh(new THREE.CylinderGeometry(.3, .45, .5, 16, 1, true), mat('#d8c8a0', { side: THREE.DoubleSide, emissive: '#5a4020', emissiveIntensity: .6 }), 2.4, 3.1, 3.4));
  R.lampLight = new THREE.PointLight('#ffc070', 4, 8, 1.6); R.lampLight.position.set(2.4, 2.9, 3.4); scene.add(R.lampLight);
  // front door on the right wall (x = +7) near the front; opens inward
  R.doorPivot = new THREE.Group(); R.doorPivot.position.set(6.95, 0, 3.6); scene.add(R.doorPivot);
  R.doorPivot.add(mesh(box(.12, 2.6, 1.5), mat('#3a1e14'), 0, 1.3, -.75));
  R.doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(.7, .9), new THREE.MeshBasicMaterial({ color: '#1a2240', toneMapped: false })); R.doorGlass.rotation.y = -Math.PI / 2; R.doorGlass.position.set(-.07, 1.85, -.75); R.doorPivot.add(R.doorGlass);
  scene.add(mesh(new THREE.SphereGeometry(.07, 8, 6), mat('#c8a040', { metalness: 1 }), 6.82, 1.25, 2.3));
  // what is outside the door: porch + fog
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (g) => { const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#05070f'); gr.addColorStop(.7, '#1a2540'); gr.addColorStop(1, '#3a4a60'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128); }), fog: false }));
  outside.rotation.y = -Math.PI / 2; outside.position.set(6.985, 1.3, 2.85); scene.add(outside);
  // staircase along the back-right going up to a landing with the son's door
  for (let i = 0; i < 12; i++) scene.add(mesh(box(1.6, .32, .7), mat('#5a3a26'), 5.6, .16 + i * .32, -.5 - i * .45));
  scene.add(mesh(box(3, .2, 2.2), mat('#5a3a26'), 5.0, 3.9, -6.0));
  R.sonDoorLight = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .06), new THREE.MeshBasicMaterial({ color: '#ffd090', toneMapped: false, transparent: true })); R.sonDoorLight.position.set(4.2, 4.05, -5.93); scene.add(R.sonDoorLight);
  scene.add(mesh(box(1.4, 2.6, .1), mat('#3a2418'), 4.2, 5.3, -5.95));
  R.hallLight = new THREE.PointLight('#ffc890', 5, 9, 1.4); R.hallLight.position.set(5.2, 5.5, 2.0); scene.add(R.hallLight);
  R.upLight = new THREE.PointLight('#ffb070', 0, 8, 1.3); R.upLight.position.set(4.6, 5.2, -5); scene.add(R.upLight);
  // family
  R.mom = makeChar(MOM); scene.add(R.mom.root);
  R.dad = makeChar(DAD); scene.add(R.dad.root);
  R.thing = makeChar(SON); scene.add(R.thing.root);
  return R;
}

// ---------------------------------------------------------------- son's bedroom
export function buildBedroom() {
  const scene = new THREE.Scene(); const R = { scene };
  R.hemi = new THREE.HemisphereLight('#2a3a60', '#050508', .35); scene.add(R.hemi);
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#23283a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#2a3046'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 10, 256); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 2);
  const room = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.y = 3; room.receiveShadow = true; scene.add(room);
  const fl = plankTex('#3a2a1e', 3); fl.repeat.set(4, 4); scene.add(mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), mat('#fff', { map: fl }), 0, .01, 0, false, true));
  scene.add(mesh(rbox(2.4, .7, 4.6, .1), mat('#4a3424'), -2.4, .35, -1.5)); scene.add(mesh(rbox(2.2, .4, 4.4, .15), mat('#d8d4cc'), -2.4, .85, -1.5));
  scene.add(mesh(rbox(2.4, 1.8, .25, .1), mat('#4a3424'), -2.4, .9, -3.85)); scene.add(mesh(rbox(1.5, .32, .8, .15), mat('#e8e4f0'), -2.4, 1.15, -3.2));
  R.blanket = mesh(rbox(2.36, .32, 3.0, .12), mat('#3a5a4a'), -2.4, 1.5, -.6); scene.add(R.blanket);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.2), new THREE.MeshBasicMaterial({ color: '#203a6a', toneMapped: false })); win.position.set(1.2, 3.4, -4.95); scene.add(win);
  scene.add(mesh(box(2.2, .12, .2), mat('#bbb'), 1.2, 3.4, -4.9), mesh(box(.12, 2.4, .2), mat('#bbb'), 1.2, 3.4, -4.9));
  const ml = new THREE.DirectionalLight('#6a8ad0', .7); ml.position.set(1.2, 6, -8); ml.target.position.set(-2, 0, 0); ml.castShadow = true; scene.add(ml, ml.target);
  [['GAME', '#ff4f6d', -4.95, 3.2, -.5], ['ROCK', '#4fc3ff', -4.95, 3.4, 1.6]].forEach(([t, c, x, y, z]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), mat('#fff', { map: canvasTex(220, 300, (g) => { g.fillStyle = '#111'; g.fillRect(0, 0, 220, 300); g.fillStyle = c; g.font = '900 60px Mont'; g.textAlign = 'center'; g.fillText(t, 110, 160); }) })); p.position.set(x, y, z); p.rotation.y = Math.PI / 2; scene.add(p); });
  R.phoneLight = new THREE.PointLight('#9ac8ff', 0, 3, 1.5); scene.add(R.phoneLight);
  R.lampLight = new THREE.PointLight('#ffb060', 3, 7, 1.5); R.lampLight.position.set(.4, 2.2, -3.4); scene.add(R.lampLight);
  scene.add(mesh(new THREE.CylinderGeometry(.18, .3, .4, 12), mat('#d8c8a0', { emissive: '#ffa040', emissiveIntensity: .8 }), .4, 1.85, -3.6)); scene.add(mesh(box(1.4, 1.6, .9), mat('#3a2a1e'), .4, .8, -3.6));
  R.son = makeChar(SON); scene.add(R.son.root);
  R.phone = mesh(rbox(.16, .3, .03, .02), new THREE.MeshBasicMaterial({ color: '#bfe0ff', toneMapped: false }), 0, 0, 0, false, false); R.son.arms[1].add(R.phone); R.phone.position.set(0, -1.08, .18); R.phone.rotation.x = -.6;
  return R;
}

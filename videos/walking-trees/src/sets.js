import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, skyTex, glowSpriteTex, rng, cobbleTex, plankTex } from './lib.js';
import { makeChar, townsperson, makeMoney, BOY, RICH, GOLD, GRAY, GREEN } from './chars.js';

const glowCache = {};
export function glow(color, size, opacity = 1) {
  glowCache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
function skyDome(tex, r = 400) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; return m;
}
function sun(scene, color, intensity, pos, size = 45) {
  const d = new THREE.DirectionalLight(color, intensity); d.position.copy(pos); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); const c = d.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 220;
  d.shadow.bias = -0.0004; d.shadow.normalBias = .03; scene.add(d, d.target); return d;
}
export const billTex = canvasTex(256, 128, (g) => {
  g.fillStyle = '#9fd8a0'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#2f8a46'; g.lineWidth = 8; g.strokeRect(8, 8, 240, 112);
  g.fillStyle = '#2f8a46'; g.beginPath(); g.ellipse(128, 64, 30, 38, 0, 0, 7); g.fill();
  g.fillStyle = '#e8f8e0'; g.font = '900 54px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 128, 66);
  g.fillStyle = '#2f8a46'; g.font = '900 30px Mont'; g.fillText('1', 34, 34); g.fillText('1', 222, 94);
});

// ---------------------------------------------------------------- props
export function makeJar() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.0, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: .28, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = .5; g.add(glass);
  g.add(mesh(new THREE.CylinderGeometry(.42, .42, .04, 32), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: .4 }), 0, .02, 0));
  g.add(mesh(new THREE.CylinderGeometry(.45, .45, .14, 32), mat('#d9a441', { metalness: .6, roughness: .35 }), 0, 1.06, 0));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(.425, .425, .3, 32, 1, true, -Math.PI / 2.4, Math.PI / 1.2), new THREE.MeshStandardMaterial({ map: canvasTex(512, 128, (c) => { c.fillStyle = '#fff6dc'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#c0392b'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116); c.fillStyle = '#c0392b'; c.font = '900 84px Mont'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SAVE', 256, 68); }), side: THREE.DoubleSide }));
  label.position.y = .62; g.add(label);
  // stacked bills inside (fill 0..1)
  const fill = new THREE.InstancedMesh(rbox(.3, .05, .16, .01), mat('#7fcf86', { roughness: .8 }), 120);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(9);
  for (let i = 0; i < 120; i++) { const a = r() * 6.28, rad = r() * .2; q.setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 6.28, (r() - .5) * .5)); m4.compose(new THREE.Vector3(Math.cos(a) * rad, .06 + i * .0075, Math.sin(a) * rad), q, new THREE.Vector3(1, 1, 1)); fill.setMatrixAt(i, m4); }
  fill.count = 0; g.add(fill);
  g.userData.setFill = (f) => { fill.count = Math.round(120 * Math.max(0, Math.min(1, f))); };
  g.userData.glass = glass;
  return g;
}
export function makeCar() {
  const g = new THREE.Group(); const gold = mat('#ffcc33', { metalness: 1, roughness: .22 });
  g.add(mesh(rbox(2.2, .8, 4.4, .3), gold, 0, .75, 0)); g.add(mesh(rbox(1.9, .8, 2.2, .3), gold, 0, 1.5, -.2));
  g.add(mesh(box(1.92, .55, 2.0), mat('#203040', { roughness: .1, metalness: .5 }), 0, 1.5, -.2));
  for (const [x, z] of [[-1.05, 1.4], [1.05, 1.4], [-1.05, -1.4], [1.05, -1.4]]) { const w = mesh(new THREE.CylinderGeometry(.42, .42, .32, 20), mat('#111'), x, .42, z); w.rotation.z = Math.PI / 2; g.add(w); }
  for (const x of [-.7, .7]) g.add(mesh(rbox(.36, .2, .06, .05), mat('#fff', { emissive: '#fff8d0', emissiveIntensity: 1.5 }), x, .85, 2.22));
  return g;
}
export function makeTV() {
  const g = new THREE.Group();
  g.add(mesh(rbox(3.6, 2.2, .25, .06), mat('#111', { roughness: .3 }), 0, 1.9, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(340, 200, (c) => { const gr = c.createLinearGradient(0, 0, 340, 200); gr.addColorStop(0, '#ff4fd8'); gr.addColorStop(.5, '#4fc3ff'); gr.addColorStop(1, '#ffe14f'); c.fillStyle = gr; c.fillRect(0, 0, 340, 200); c.fillStyle = '#fff'; c.font = '900 40px Mont'; c.textAlign = 'center'; c.fillText('8K ULTRA', 170, 110); }) }));
  scr.position.set(0, 1.9, .13); g.add(scr);
  g.add(mesh(box(.3, .8, .3), mat('#222'), 0, .4, 0)); g.add(mesh(box(1.4, .08, .7), mat('#222'), 0, .04, 0));
  return g;
}
export function makeSneakers() {
  const g = new THREE.Group(); const gold = mat('#ffcc33', { metalness: 1, roughness: .2 });
  g.add(mesh(new THREE.CylinderGeometry(.7, .8, .9, 24), mat('#ffffff'), 0, .45, 0));
  for (const x of [-.25, .25]) { g.add(mesh(rbox(.38, .3, .8, .12), gold, x, 1.05, 0)); g.add(mesh(rbox(.4, .08, .84, .03), mat('#fff'), x, .92, 0)); }
  return g;
}
// money rain / confetti driven purely by time
export function makeRain(count, kind = 'bill', area = 14) {
  const geo = new THREE.PlaneGeometry(kind === 'bill' ? .5 : .18, kind === 'bill' ? .25 : .1);
  const m = kind === 'bill' ? new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide, roughness: .8 }) : new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const im = new THREE.InstancedMesh(geo, m, count); im.frustumCulled = false;
  const r = rng(kind === 'bill' ? 31 : 57); const seeds = [];
  const cols = ['#ff4f6d', '#ffd23f', '#3ae374', '#4fc3ff', '#c77dff', '#ff9f43'];
  for (let i = 0; i < count; i++) { seeds.push({ x: (r() - .5) * area, z: (r() - .5) * area, y0: r(), sp: .6 + r() * .6, rot: r() * 6, w: 1 + r() * 3 }); if (kind !== 'bill') im.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  im.userData.update = (t, height = 12, speed = 2.2) => {
    seeds.forEach((s, i) => {
      const y = height - ((s.y0 * height + t * speed * s.sp) % height);
      p.set(s.x + Math.sin(t * s.w + s.rot) * .5, y, s.z + Math.cos(t * s.w * .7 + s.rot) * .5);
      e.set(t * s.w + s.rot, t * s.w * .6, s.rot); q.setFromEuler(e); m4.compose(p, q, one); im.setMatrixAt(i, m4);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}
export function makeRays(color = '#ffe27a') {
  const g = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(.5, 9), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    pl.geometry.translate(0, 4.5, 0); pl.rotation.z = i / 14 * Math.PI * 2; g.add(pl);
  }
  return g;
}

// ---------------------------------------------------------------- TOWN
function house(w, h, d, wall, roof, seed, opts = {}) {
  const g = new THREE.Group(); const r = rng(seed);
  g.add(mesh(box(w, h, d), mat(wall, { roughness: .85 }), 0, h / 2, 0));
  const roofGeo = new THREE.CylinderGeometry(0, Math.max(w, d) * .78, 2.8, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
  g.add(mesh(roofGeo, mat(roof, { roughness: .7 }), 0, h + 1.4, 0));
  g.add(mesh(box(w + .3, .3, d + .3), mat('#ffffff'), 0, h, 0));
  // windows on +z front
  for (const x of [-w / 3, w / 3]) for (let j = 0; j < Math.floor(h / 3); j++) {
    const y = 2.6 + j * 3; g.add(mesh(box(1.3, 1.3, .1), mat('#bfe6ff', { roughness: .1, metalness: .2, emissive: '#2a4a6a', emissiveIntensity: .3 }), x, y, d / 2 + .02, false, false));
    g.add(mesh(box(1.6, .16, .2), mat('#ffffff'), x, y - .75, d / 2 + .08, false, false));
  }
  g.add(mesh(box(1.4, 2.4, .12), mat(opts.door || '#ffffff'), 0, 1.2, d / 2 + .03));
  g.add(mesh(new THREE.SphereGeometry(.07, 8, 6), mat('#ffcc33', { metalness: 1 }), .45, 1.2, d / 2 + .1));
  g.add(mesh(box(2.4, .25, 1.4), mat('#e8e2d6'), 0, .12, d / 2 + .7));
  return g;
}
function tree(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(mesh(rbox(.5, 2.4, .5, .1), mat('#8a5a34'), 0, 1.2, 0));
  const lm = mat('#5cc85a', { roughness: .9 }); g.add(mesh(rbox(2.6, 1.8, 2.6, .55), lm, 0, 3.2, 0)); g.add(mesh(rbox(1.9, 1.4, 1.9, .5), mat('#6fd86a', { roughness: .9 }), 0, 4.4, 0));
  return g;
}
function cloud(x, y, z, s) { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); const m = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }); [[0, 0, 0, 3], [2.4, -.4, 0, 2.2], [-2.4, -.5, 0, 2.2], [1, 1.2, 0, 2]].forEach(([a, b, c, r]) => { const sp = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); sp.position.set(a, b, c); g.add(sp); }); return g; }

export function buildTown() {
  const scene = new THREE.Scene(); const R = { scene };
  R.sky = skyDome(skyTex([[0, '#2f8ef0'], [.45, '#8fd0ff'], [.52, '#d8f0ff'], [1, '#a0d8a0']])); scene.add(R.sky);
  scene.fog = new THREE.Fog('#cdeaff', 60, 200);
  R.hemi = new THREE.HemisphereLight('#dff1ff', '#88aa66', 1.6); scene.add(R.hemi);
  R.sun = sun(scene, '#fff1d6', 3.4, new THREE.Vector3(25, 40, 20));
  [[-60, 45, -120, 3], [40, 55, -150, 4], [90, 40, -60, 3], [-90, 50, 40, 3.5], [10, 60, 150, 4]].forEach(a => scene.add(cloud(...a)));
  scene.add(mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), mat('#7ed36a', { roughness: 1 }), 0, 0, 0, false, true));
  const asphalt = canvasTex(256, 256, (g) => { g.fillStyle = '#5a5f6a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffffff'; g.fillRect(122, 0, 12, 140); });
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(1, 30);
  scene.add(mesh(new THREE.PlaneGeometry(8, 200).rotateX(-Math.PI / 2), mat('#fff', { map: asphalt, roughness: .9 }), 0, .02, 10, false, true));
  for (const sx of [-5, 5]) scene.add(mesh(box(2, .15, 200), mat('#e6e0d4'), sx, .075, 10));
  // houses
  const walls = ['#ffb4a2', '#ffe08a', '#a8e6cf', '#cdb4db', '#ffc8dd', '#bde0fe', '#f9c784', '#b8f2e6'];
  const roofs = ['#e5383b', '#3a86ff', '#ff7b00', '#8338ec', '#2a9d8f'];
  R.houses = [];
  for (let i = -3; i <= 3; i++) for (const side of [-1, 1]) {
    const z = i * 12; if (side < 0 && (i === 0 || i === -1)) continue; if (side > 0 && (i === 1 || i === -1)) continue;
    const h = house(8, 5 + (i + 3) % 3, 7, walls[(i + 3 + (side > 0 ? 4 : 0)) % 8], roofs[(i + 5) % 5], i * 7 + side + 20);
    h.position.set(side * 10.5, 0, z); h.rotation.y = -side * Math.PI / 2; scene.add(h); R.houses.push(h);
  }
  // the boy's small blue house (z = 0) and the neighbour's big purple-gold house (z = -12)
  R.boyHouse = house(7, 5, 7, '#bfe3ff', '#3a86ff', 1, { door: '#ffffff' }); R.boyHouse.position.set(-10.5, 0, 0); R.boyHouse.rotation.y = Math.PI / 2; scene.add(R.boyHouse);
  R.richHouse = house(10, 8, 8, '#c9a0ff', '#ffcc33', 2, { door: '#ffcc33' }); R.richHouse.position.set(-11, 0, -13); R.richHouse.rotation.y = Math.PI / 2; scene.add(R.richHouse);
  // picket fence between them
  for (let x = -14; x <= -4.5; x += .5) scene.add(mesh(box(.12, 1.1, .1), mat('#ffffff'), x, .55, -6));
  scene.add(mesh(box(9.6, .1, .08), mat('#ffffff'), -9.25, .85, -6)); scene.add(mesh(box(9.6, .1, .08), mat('#ffffff'), -9.25, .45, -6));
  // props in the neighbour's yard
  R.car = makeCar(); R.car.position.set(-5.8, 0, -17.5); R.car.rotation.y = .3; scene.add(R.car);
  R.tv = makeTV(); R.tv.position.set(-6.6, 0, -9.0); R.tv.rotation.y = Math.PI / 2 - .3; scene.add(R.tv);
  R.sneakers = makeSneakers(); R.sneakers.position.set(-5.8, 0, -11.2); scene.add(R.sneakers);
  // plaza (z 30..50)
  scene.add(mesh(new THREE.CircleGeometry(16, 48).rotateX(-Math.PI / 2), mat('#f2e6d0'), 0, .03, 40, false, true));
  const ft = new THREE.Group(); ft.position.set(0, 0, 42); scene.add(ft);
  ft.add(mesh(new THREE.CylinderGeometry(3, 3.2, .8, 32), mat('#ffffff'), 0, .4, 0)); ft.add(mesh(new THREE.CylinderGeometry(2.7, 2.7, .1, 32), mat('#4fc3ff', { roughness: .05, metalness: .3 }), 0, .78, 0));
  ft.add(mesh(new THREE.CylinderGeometry(.3, .4, 2, 16), mat('#ffffff'), 0, 1.5, 0)); ft.add(mesh(new THREE.CylinderGeometry(1.1, .6, .4, 24), mat('#ffffff'), 0, 2.6, 0));
  [[-9, 34], [9, 34], [-11, 46], [11, 46], [-14, 20], [14, 22], [-15, -26], [15, -30]].forEach(([x, z], i) => scene.add(tree(x, z, .9 + (i % 3) * .15)));
  // plaza shops
  ['#ff8fab', '#ffd166', '#06d6a0', '#8ecae6'].forEach((c, i) => { const s = house(8, 6, 6, c, roofs[i], 50 + i); const a = -.9 + i * .6; s.position.set(Math.sin(a) * 19, 0, 40 + Math.cos(a) * 19); s.rotation.y = a + Math.PI; scene.add(s); });
  // OLD LIBRARY (right side, z = 12): faded brick, boarded door, ivy, a crate under the side window
  const lib = new THREE.Group(); lib.position.set(10.8, 0, 12); lib.rotation.y = -Math.PI / 2; scene.add(lib); R.library = lib;
  const brick = canvasTex(256, 256, (g) => { g.fillStyle = '#8a5a48'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < 256; x += 32) { g.fillStyle = ['#a8705a', '#9a6450', '#b07a62'][(x + y) % 3]; g.fillRect(x + 1, y + 1, 30, 14); } });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(3, 2);
  lib.add(mesh(box(10, 7, 7), mat('#fff', { map: brick }), 0, 3.5, 0));
  lib.add(mesh(box(10.6, .6, 7.6), mat('#c8bca4'), 0, 7.3, 0));
  for (let i = 0; i < 4; i++) lib.add(mesh(new THREE.CylinderGeometry(.32, .36, 5.6, 16), mat('#e2dac8'), -3.3 + i * 2.2, 2.9, 4.0));
  lib.add(mesh(box(10.4, .3, 1.6), mat('#c8bca4'), 0, .15, 4.0));
  const lsign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.1), mat('#fff', { map: canvasTex(1024, 200, (g) => { g.fillStyle = '#4a3a2a'; g.fillRect(0, 0, 1024, 200); g.fillStyle = '#d8c89a'; g.font = '900 120px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LIBRARY', 512, 108); g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 1024, Math.random() * 200, 30, 4); }) }));
  lsign.position.set(0, 6.3, 4.4); lib.add(lsign);
  R.libDoor = new THREE.Group(); R.libDoor.position.set(-.9, 0, 3.53); lib.add(R.libDoor);
  R.libDoor.add(mesh(box(1.8, 2.8, .12), mat('#4a3424'), .9, 1.4, 0));
  for (const r of [.5, -.5]) { const b = mesh(box(2.4, .22, .08), mat('#b08850'), .9, 1.5, .1); b.rotation.z = r; R.libDoor.add(b); }
  const closed = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .5), mat('#fff', { map: canvasTex(256, 96, (g) => { g.fillStyle = '#f2e6c8'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#b02020'; g.font = '900 60px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CLOSED', 128, 52); }) }));
  closed.position.set(.9, 2.3, .16); closed.rotation.z = -.08; R.libDoor.add(closed);
  const ivyM = mat('#4f9a3a', { roughness: 1 }); { const r = rng(31); for (let i = 0; i < 40; i++) lib.add(mesh(rbox(.5 + r() * .6, .4 + r() * .5, .2, .15), ivyM, -5 + r() * 2.2, .5 + r() * 6, 3.55)); }
  // tall side window (for peeking) on the front wall, right of the door
  R.libWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshStandardMaterial({ color: '#cfe8ff', roughness: .1, metalness: .2, emissive: '#5a7aa0', emissiveIntensity: .25 })); R.libWindow.position.set(4.2, 3.6, 3.52); lib.add(R.libWindow);
  lib.add(mesh(box(1.9, .14, .3), mat('#e2dac8'), 4.2, 2.75, 3.6)); lib.add(mesh(box(.1, 1.6, .1), mat('#e2dac8'), 4.2, 3.6, 3.56)); lib.add(mesh(box(1.6, .1, .1), mat('#e2dac8'), 4.2, 3.6, 3.56));
  R.crate = mesh(rbox(1.2, 1.1, 1.0, .05), mat('#b08850'), 4.2, .55, 4.7); lib.add(R.crate);
  // BAKERY (right side, z = -12)
  const bak = new THREE.Group(); bak.position.set(10.8, 0, -12); bak.rotation.y = -Math.PI / 2; scene.add(bak); R.bakery = bak;
  bak.add(mesh(box(11, 5.6, 7), mat('#ffe0b8'), 0, 2.8, 0));
  const bakRoof = new THREE.CylinderGeometry(0, 8.2, 2.6, 4); bakRoof.rotateY(Math.PI / 4); bakRoof.scale(1, 1, .7); bak.add(mesh(bakRoof, mat('#e76f51'), 0, 6.9, 0));
  bak.add(mesh(box(9.6, 2.6, .1), mat('#fff4d6', { emissive: '#ffcf8a', emissiveIntensity: .3 }), 0, 2.0, 3.52, false, false));
  const aw = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.6), mat('#fff', { map: canvasTex(512, 64, (g) => { for (let x = 0; x < 512; x += 64) { g.fillStyle = (x / 64) % 2 ? '#ffffff' : '#e63946'; g.fillRect(x, 0, 64, 64); } }), side: THREE.DoubleSide }));
  aw.position.set(0, 3.9, 4.2); aw.rotation.x = -Math.PI / 3.5; bak.add(aw);
  const bsign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), mat('#fff', { map: canvasTex(1024, 200, (g) => { g.fillStyle = '#7a3a2a'; g.fillRect(0, 0, 1024, 200); g.fillStyle = '#ffe8c0'; g.font = '900 120px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAKERY', 512, 108); }) }));
  bsign.position.set(0, 5.0, 3.56); bak.add(bsign);
  for (let i = 0; i < 7; i++) bak.add(mesh(rbox(.7, .35, .35, .15), mat('#c98a3a'), -3.4 + i * 1.1, 1.0, 3.7));
  // flowers along the sidewalks (happy vibe)
  { const r = rng(13); const fc = ['#ff4f6d', '#ffd23f', '#ffffff', '#c77dff', '#ff9f43']; for (let i = 0; i < 90; i++) { const side = r() < .5 ? -1 : 1; const f = mesh(new THREE.SphereGeometry(.12, 8, 6), mat(fc[i % 5]), side * (6.3 + r() * .6), .35, -40 + r() * 80, true, false); scene.add(f); scene.add(mesh(box(.04, .3, .04), mat('#3a8a3a'), f.position.x, .15, f.position.z, false, false)); } }
  // birds
  R.birds = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(.5, .2), new THREE.MeshBasicMaterial({ color: '#2a2a3a', side: THREE.DoubleSide, fog: false })); scene.add(b); R.birds.push(b); }
  // cast
  R.boy = makeChar(BOY); scene.add(R.boy.root);
  R.rich = makeChar(RICH); scene.add(R.rich.root);
  R.people = []; const rr = rng(4);
  for (let i = 0; i < 26; i++) { const p = townsperson(i + 1, { scale: i < 6 ? .74 : 1, money: '+$' + [10000, 2500, 800, 5000, 1200, 750, 3000, 600][i % 8].toLocaleString('en-US'), moneyColor: GOLD, moneyH: .6 }); p.kid = i < 6; p.phase = rr() * 6; scene.add(p.root); R.people.push(p); }
  R.rain = makeRain(260, 'bill', 30); scene.add(R.rain); R.rain.visible = false;
  R.confetti = makeRain(300, 'confetti', 12); scene.add(R.confetti); R.confetti.visible = false;
  R.rays = makeRays(); scene.add(R.rays); R.rays.visible = false;
  R.msgFrame = new THREE.Group(); scene.add(R.msgFrame); R.msgFrame.visible = false;
  const frameM = new THREE.MeshBasicMaterial({ color: '#ffd84a', toneMapped: false });
  R.msgFrame.add(mesh(box(4.2, .14, .14), frameM, 0, 1.2, 0, false, false), mesh(box(4.2, .14, .14), frameM, 0, -1.2, 0, false, false), mesh(box(.14, 2.54, .14), frameM, -2.1, 0, 0, false, false), mesh(box(.14, 2.54, .14), frameM, 2.1, 0, 0, false, false));
  R.msgFrame.add(new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.3), new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  const fg = glow('#ffe27a', 6, .45); R.msgFrame.add(fg);
  R.goldLight = new THREE.PointLight('#ffd86a', 0, 20, 1.2); scene.add(R.goldLight);
  return R;
}

// ---------------------------------------------------------------- BEDROOM
export function buildBedroom() {
  const scene = new THREE.Scene(); const R = { scene };
  R.hemi = new THREE.HemisphereLight('#fff6e8', '#b0a090', 1.3); scene.add(R.hemi);
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#fff1c9'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffe6a8'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 10, 256); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 2);
  const room = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.y = 3; room.receiveShadow = true; scene.add(room);
  const fl = plankTex('#c08a5a', 3); fl.repeat.set(4, 4);
  scene.add(mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), mat('#fff', { map: fl }), 0, .01, 0, false, true));
  scene.add(mesh(new THREE.CircleGeometry(2, 32).rotateX(-Math.PI / 2), mat('#7cc4f2'), 1.5, .02, 1.5, false, true));
  // bed (head at -z)
  scene.add(mesh(rbox(2.4, .7, 4.6, .1), mat('#e9a06a'), -2.4, .35, -1.5));
  scene.add(mesh(rbox(2.2, .4, 4.4, .15), mat('#ffffff'), -2.4, .85, -1.5));
  scene.add(mesh(rbox(2.4, 1.8, .25, .1), mat('#e9a06a'), -2.4, .9, -3.85));
  scene.add(mesh(rbox(1.5, .32, .8, .15), mat('#ffffff'), -2.4, 1.15, -3.2));
  const quilt = canvasTex(256, 256, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#7cc4f2' : '#ffffff'; g.fillRect(x * 32, y * 32, 32, 32); } });
  R.blanket = mesh(rbox(2.36, .3, 3.0, .12), mat('#fff', { map: quilt }), -2.4, 1.45, -.6); scene.add(R.blanket);
  // window with daylight
  R.win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ color: '#9fdcff', toneMapped: false })); R.win.position.set(1.2, 3.4, -4.95); scene.add(R.win);
  scene.add(mesh(box(2.4, .14, .2), mat('#fff'), 1.2, 3.4, -4.9), mesh(box(.14, 2.4, .2), mat('#fff'), 1.2, 3.4, -4.9));
  R.sunL = new THREE.DirectionalLight('#fff3d6', 2.0); R.sunL.position.set(1.2, 5, -8); R.sunL.target.position.set(-1, 0, 0); R.sunL.castShadow = true; scene.add(R.sunL, R.sunL.target);
  // calendar
  R.calCanvas = document.createElement('canvas'); R.calCanvas.width = 256; R.calCanvas.height = 320;
  R.calTex = new THREE.CanvasTexture(R.calCanvas); R.calTex.colorSpace = THREE.SRGBColorSpace;
  R.cal = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.375), new THREE.MeshStandardMaterial({ map: R.calTex })); R.cal.position.set(-.2, 3.4, -4.94); scene.add(R.cal);
  R.setDay = (n) => { if (R._day === n) return; R._day = n; const g = R.calCanvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#e63946'; g.fillRect(0, 0, 256, 80); g.fillStyle = '#fff'; g.font = '900 46px Mont'; g.textAlign = 'center'; g.fillText('DAY', 128, 58); g.fillStyle = '#222'; g.font = '900 130px Mont'; g.fillText(String(n), 128, 230); R.calTex.needsUpdate = true; };
  R.setDay(1);
  // desk + jar
  scene.add(mesh(box(2.2, .12, 1.1), mat('#e9a06a'), 2.6, 1.5, -3.9)); for (const x of [1.6, 3.6]) scene.add(mesh(box(.12, 1.5, 1.0), mat('#d48a54'), x, .75, -3.9));
  R.jar = makeJar(); R.jar.position.set(2.6, 1.56, -3.8); scene.add(R.jar);
  // door with golden glow
  scene.add(mesh(box(1.6, 3, .1), mat('#ffffff'), 4.94, 1.5, 1.8).rotateY(Math.PI / 2));
  R.doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .12), new THREE.MeshBasicMaterial({ color: '#ffd84a', toneMapped: false, transparent: true, opacity: 0 })); R.doorGlow.rotation.y = -Math.PI / 2; R.doorGlow.position.set(4.9, .07, 1.8); scene.add(R.doorGlow);
  R.goldLight = new THREE.PointLight('#ffcf4a', 0, 12, 1.3); R.goldLight.position.set(-2.4, 3.6, -2.5); scene.add(R.goldLight);
  R.door = new THREE.Group(); R.door.position.set(4.9, 0, 1.0); scene.add(R.door);
  R.door.add(mesh(box(.12, 3.0, 1.6), mat('#ffffff'), 0, 1.5, .8)); R.door.add(mesh(new THREE.SphereGeometry(.07, 8, 6), mat('#ffcc33', { metalness: 1 }), -.1, 1.4, 1.4));
  R.doorway = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.0), new THREE.MeshBasicMaterial({ color: '#cfe8ff' })); R.doorway.rotation.y = -Math.PI / 2; R.doorway.position.set(4.97, 1.5, 1.8); scene.add(R.doorway);
  const clockT = canvasTex(256, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#e63946'; g.stroke(); g.fillStyle = '#222'; g.font = '900 34px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; g.fillText(String(i), 128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88); } });
  R.clock = new THREE.Group(); R.clock.position.set(4.94, 4.0, -1.2); R.clock.rotation.y = -Math.PI / 2; scene.add(R.clock);
  R.clock.add(new THREE.Mesh(new THREE.CircleGeometry(.6, 32), mat('#fff', { map: clockT })));
  const hand = (l, w, col) => { const p = new THREE.Group(); p.position.z = .02; p.add(mesh(box(w, l, .02), mat(col), 0, l / 2 - .04, 0, false, false)); R.clock.add(p); return p; };
  R.hHand = hand(.3, .05, '#111'); R.mHand = hand(.46, .035, '#111');
  R.setTime = (h, m) => { R.mHand.rotation.z = -m / 60 * Math.PI * 2; R.hHand.rotation.z = -((h % 12) + m / 60) / 12 * Math.PI * 2; };
  R.setTime(7, 59);
  R.deskLamp = new THREE.PointLight('#ffc070', 0, 8, 1.4); R.deskLamp.position.set(2.6, 2.6, -3.3); scene.add(R.deskLamp);
  R.boy = makeChar(BOY); scene.add(R.boy.root);
  R.confetti = makeRain(260, 'confetti', 6); scene.add(R.confetti); R.confetti.visible = false;
  R.rays = makeRays(); scene.add(R.rays); R.rays.visible = false;
  return R;
}

// ---------------------------------------------------------------- BANK INTERIOR
export function buildBankInside() {
  const scene = new THREE.Scene(); const R = { scene };
  R.hemi = new THREE.HemisphereLight('#fff8ee', '#a09080', 1.3); scene.add(R.hemi);
  const sunL = new THREE.DirectionalLight('#fff3d6', 1.8); sunL.position.set(4, 8, 6); sunL.castShadow = true; scene.add(sunL);
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#e8efe8'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#d8e2d8'; g.fillRect(0, 180, 256, 76); g.fillStyle = '#c0ccc0'; g.fillRect(0, 176, 256, 6); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 1);
  const room = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 12), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.y = 3.5; room.receiveShadow = true; scene.add(room);
  const floorT = canvasTex(256, 256, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#f4f0e8' : '#2f3e4e'; g.fillRect(x * 64, y * 64, 64, 64); } }); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(5, 5);
  scene.add(mesh(new THREE.PlaneGeometry(14, 12).rotateX(-Math.PI / 2), mat('#fff', { map: floorT, roughness: .3 }), 0, .01, 0, false, true));
  // desk
  scene.add(mesh(rbox(4, .2, 2, .05), mat('#6a4028', { roughness: .4 }), 0, 1.6, -1.5)); scene.add(mesh(box(3.8, 1.5, .12), mat('#5a3420'), 0, .8, -.55));
  R.nameplate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .26), mat('#fff', { map: canvasTex(512, 120, (g) => { g.fillStyle = '#c9a227'; g.fillRect(0, 0, 512, 120); g.fillStyle = '#1a1a1a'; g.font = '900 64px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MANAGER', 256, 64); }) }));
  R.nameplate.position.set(.9, 1.85, -.62); R.nameplate.rotation.x = -.3; scene.add(R.nameplate);
  scene.add(mesh(box(1.0, .7, .08), mat('#111'), -1.2, 2.1, -2.2)); // monitor
  // logo on back wall
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), mat('#fff', { map: canvasTex(1024, 240, (g) => { g.fillStyle = '#1f3a5f'; g.fillRect(0, 0, 1024, 240); g.fillStyle = '#ffd23f'; g.font = '900 120px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TRUST BANK', 512, 128); }) }));
  logo.position.set(0, 4.6, -5.95); scene.add(logo);
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.6), mat('#fff', { map: canvasTex(400, 520, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 520); g.fillStyle = '#2a9d8f'; g.font = '900 58px Mont'; g.textAlign = 'center'; g.fillText('NO HIDDEN', 200, 180); g.fillText('FEES!*', 200, 260); g.fillStyle = '#999'; g.font = '700 20px Mont'; g.fillText('*terms and conditions apply', 200, 480); }) }));
  poster.position.set(4.5, 3.2, -5.95); scene.add(poster);
  // chairs
  const ch = (x, z, r) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; g.add(mesh(rbox(1.1, .2, 1.1, .05), mat('#1f3a5f'), 0, .95, 0), mesh(rbox(1.1, 1.3, .2, .05), mat('#1f3a5f'), 0, 1.6, -.5)); for (const [a, b] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) g.add(mesh(box(.08, .9, .08), mat('#333'), a, .45, b)); scene.add(g); };
  ch(0, -2.8, 0); ch(0, .6, Math.PI);
  R.envelope = mesh(rbox(.7, .06, .4, .02), mat('#3fae6a'), 0, 1.74, -1.2); scene.add(R.envelope);
  R.envLabel = new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), new THREE.MeshBasicMaterial({ map: canvasTex(256, 128, (g) => { g.fillStyle = '#3fae6a'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; g.font = '900 80px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$500', 128, 68); }), transparent: true })); R.envLabel.rotation.x = -Math.PI / 2; R.envLabel.position.y = .035; R.envelope.add(R.envLabel);
  return R;
}

// ---------------------------------------------------------------- LIBRARY CLASSROOM
export function buildClassroom() {
  const scene = new THREE.Scene(); const R = { scene };
  R.hemi = new THREE.HemisphereLight('#fff8ec', '#9a8a70', 1.25); scene.add(R.hemi);
  const sunL = new THREE.DirectionalLight('#fff0d0', 2.2); sunL.position.set(9, 10, 4); sunL.target.position.set(0, 0, 0); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048); const sc = sunL.shadow.camera; sc.left = sc.bottom = -12; sc.right = sc.top = 12; scene.add(sunL, sunL.target);
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#f1e4c8'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#e4d4b4'; g.fillRect(0, 190, 256, 66); g.fillStyle = '#a07a50'; g.fillRect(0, 186, 256, 6); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(5, 1);
  const room = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 16), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.y = 4; room.receiveShadow = true; scene.add(room);
  const fl = plankTex('#b0804e', 7); fl.repeat.set(6, 6); scene.add(mesh(new THREE.PlaneGeometry(18, 16).rotateX(-Math.PI / 2), mat('#fff', { map: fl, roughness: .6 }), 0, .01, 0, false, true));
  // bookshelves on the side walls
  const r = rng(8); const bc = ['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8d5a97', '#e9c46a', '#264653'];
  for (const sx of [-1, 1]) for (let s = 0; s < 3; s++) {
    const shelf = new THREE.Group(); shelf.position.set(sx * 8.7, 0, -5 + s * 4.2); shelf.rotation.y = -sx * Math.PI / 2; scene.add(shelf);
    shelf.add(mesh(box(3.6, 5, .6), mat('#7a5230'), 0, 2.5, -.1));
    for (let row = 0; row < 4; row++) { let x = -1.6; while (x < 1.5) { const w = .14 + r() * .12, h = .7 + r() * .3; shelf.add(mesh(box(w, h, .4), mat(bc[Math.floor(r() * 7)]), x + w / 2, .45 + row * 1.15 + h / 2, .12, false, false)); x += w + .02; } }
  }
  // big daylight windows (back wall) and the peeking window (right wall)
  for (const x of [-5, 5]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.4), new THREE.MeshBasicMaterial({ color: '#cfeaff' })); w.position.set(x, 4.6, 7.95); w.rotation.y = Math.PI; scene.add(w); }
  R.peek = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ color: '#cfeaff' })); R.peek.position.set(8.95, 4.4, 3.5); R.peek.rotation.y = -Math.PI / 2; scene.add(R.peek);
  // chalkboard on the front wall (z = -8)
  R.board = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.2), mat('#fff', { map: canvasTex(1024, 410, (g) => { g.fillStyle = '#2f4a3a'; g.fillRect(0, 0, 1024, 410); g.strokeStyle = '#8a5a30'; g.lineWidth = 24; g.strokeRect(0, 0, 1024, 410); g.fillStyle = '#f2f2e8'; g.font = '900 86px Mont'; g.fillText('A  B  C', 60, 130); g.fillText('2 + 2 = ?', 60, 260); g.font = '800 46px Mont'; g.fillText('SIT.  STAY.  READ.', 60, 360);
    g.strokeStyle = '#f2f2e8'; g.lineWidth = 7; g.beginPath(); g.ellipse(800, 200, 80, 55, 0, 0, 7); g.moveTo(860, 170); g.arc(880, 150, 26, 0, 7); g.stroke(); g.beginPath(); g.ellipse(700, 330, 70, 22, 0, 0, 7); g.stroke(); g.font = '900 40px Mont'; g.fillText('BONE', 650, 340); }), roughness: .9 }));
  R.board.position.set(0, 3.8, -7.95); scene.add(R.board);
  scene.add(mesh(box(2.6, 1.2, 1.2), mat('#7a5230'), 4.2, .6, -6.4));   // teacher desk
  scene.add(mesh(rbox(.5, .5, .5, .2), mat('#e63946'), 4.6, 1.45, -6.4)); // apple
  // tiny desks in rows (dogs sit behind them, facing -z)
  R.deskPos = []; for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    const x = -5 + col * 2.5, z = -3 + row * 2.4; R.deskPos.push([x, z]);
    scene.add(mesh(rbox(1.3, .12, .8, .04), mat('#e8c080'), x, .95, z - .55)); for (const [a, b] of [[-.55, -.3], [.55, -.3], [-.55, .3], [.55, .3]]) scene.add(mesh(box(.08, .9, .08), mat('#8a6a4a'), x + a, .45, z - .55 + b));
    scene.add(mesh(rbox(.8, .08, .16, .03), mat('#ffffff'), x, 1.03, z - .55, false, false));
  }
  return R;
}

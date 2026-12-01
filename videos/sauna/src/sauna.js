import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { rng, clamp, lerp, canvasTex } from './lib.js';
import { makeChar } from './chars.js';

// ------------------------------------------------------------------ dimensions (metres)
export const A = 1.2;              // interior half size (2.4 x 2.4 room)
export const H = 2.3;              // wall height above the slab
export const SL = .25;             // slab top
export const TOPY = SL + H;        // ceiling
export const DOOR = { x0: .05, x1: .75, h: 1.9 };          // world x range on the front wall (+z)
export const STOVE = { x: -.74, z: .72 };
export const VENT_IN = { x: -A, y: SL + .32, z: -.3 };
export const VENT_OUT = { x: A, y: SL + 2.0, z: -.45 };
export const BENCH_HI = SL + 1.05, BENCH_LO = SL + .55;
const T = { pan: .02, foil: .004, stud: .095, clad: .022 };
const Z = { pan0: -T.pan, foil0: -T.pan - T.foil, stud0: -T.pan - T.foil - T.stud };
Z.clad0 = Z.stud0 - T.clad;

const rep = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
function noiseTex(base, spots, n = 900, seed = 3, size = 256) {
  const r = rng(seed);
  return canvasTex(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = spots[i % spots.length]; g.globalAlpha = .25 + r() * .35; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 5, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  });
}
function grainTex(base, seed = 5) {
  const r = rng(seed);
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(110,70,30,${.08 + r() * .14})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 10, w * .6, y + (r() - .5) * 10, w, y + (r() - .5) * 6); g.stroke(); }
    if (r() < 2) { g.fillStyle = 'rgba(120,70,30,.35)'; g.beginPath(); g.ellipse(w * (.2 + r() * .6), h / 2, 5, 3.5, 0, 0, 7); g.fill(); }
  });
}

export function buildWorld(renderer) {
  const scene = new THREE.Scene();
  const W = { scene };
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .35;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, ...o });

  // sky, fog, lights
  const sky = (stops) => canvasTex(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  W.skyDay = sky([[0, '#4f93d9'], [.44, '#a9d2f2'], [.5, '#e8efe9'], [1, '#6f8a5a']]);
  W.skyStorm = sky([[0, '#47505c'], [.45, '#7d8792'], [.5, '#9aa0a3'], [1, '#55604c']]);
  W.skyDusk = sky([[0, '#23345e'], [.36, '#d9845a'], [.48, '#ffc98c'], [.5, '#f2d6aa'], [1, '#3f4a35']]);
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.MeshBasicMaterial({ map: W.skyDay, side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(W.sky); scene.fog = new THREE.Fog('#dfe9e6', 60, 600);
  W.hemi = new THREE.HemisphereLight('#e4f0ff', '#6d7a4c', 1.1); scene.add(W.hemi);
  const sun = new THREE.DirectionalLight('#fff2dc', 3.0); W.sun = sun; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 120 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  scene.add(sun, sun.target);
  W.setSun = (dir, color = '#fff2dc', intensity = 3.0, focus = new THREE.Vector3(0, 1.2, 0)) => { sun.position.copy(focus).addScaledVector(dir.clone().normalize(), 50); sun.target.position.copy(focus); sun.color.set(color); sun.intensity = intensity; };
  W.room = new THREE.PointLight('#ffe2b8', 0, 9, 1.6); W.room.position.set(0, 2.2, 0); W.room.castShadow = false; scene.add(W.room);
  W.stoveLight = new THREE.PointLight('#ff7a2a', 0, 6, 1.8); W.stoveLight.position.set(STOVE.x + .25, SL + .45, STOVE.z - .25); scene.add(W.stoveLight);

  // ---------------------------------------------------------------- landscape
  const grass = rep(noiseTex('#6f9a45', ['#5d8a39', '#86ad55', '#4f7a31', '#9cbd63'], 2200, 7, 512), 40, 40);
  W.ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), std({ map: grass, roughness: 1 })); W.ground.rotation.x = -Math.PI / 2; W.ground.receiveShadow = true; scene.add(W.ground);
  W.lake = new THREE.Mesh(new THREE.CircleGeometry(160, 64), std({ color: '#3d7fa8', roughness: .08, metalness: .1, envMapIntensity: 1.2 }));
  W.lake.rotation.x = -Math.PI / 2; W.lake.position.set(0, .03, -175); W.lake.scale.set(1.6, 1, 1); scene.add(W.lake);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(162, 64), std({ color: '#cbb98d', roughness: 1 })); sand.rotation.x = -Math.PI / 2; sand.position.set(0, .015, -175); sand.scale.set(1.62, 1, 1.01); scene.add(sand);
  // trees
  const r = rng(42);
  const birchTex = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#efece4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = '#2a2622'; g.fillRect(r() * w, r() * h, 4 + r() * 18, 2 + r() * 4); } });
  const birchM = std({ map: birchTex }), leafM = std({ color: '#8dbb4f', roughness: .9 }), leafM2 = std({ color: '#6fa23e', roughness: .9 }), spruceM = std({ color: '#2f5a33', roughness: .9 }), trunkM = std({ color: '#5a4030' });
  W.trees = new THREE.Group(); scene.add(W.trees);
  const tree = (x, z, kind, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    if (kind === 'birch') {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(.13, .18, 7, 8), birchM); tr.position.y = 3.5; tr.castShadow = true; g.add(tr);
      for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 + r() * .7, 1), i % 2 ? leafM : leafM2); c.position.set((r() - .5) * 2, 5.5 + r() * 2.6, (r() - .5) * 2); c.castShadow = true; g.add(c); }
    } else {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(.15, .25, 2, 6), trunkM); tr.position.y = 1; g.add(tr);
      for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(2.2 - i * .45, 2.8, 8), spruceM); c.position.y = 2.3 + i * 1.6; c.castShadow = true; g.add(c); }
    }
    W.trees.add(g);
  };
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 9 + r() * 60; const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (z < -12 && Math.abs(x) < 70) continue;                 // keep the lake view open
    if (z > 4 && Math.abs(x) < 9) continue;                     // keep the camera side open
    tree(x, z, r() < .45 ? 'birch' : 'spruce', .8 + r() * .5);
  }
  for (let i = 0; i < 30; i++) { const x = -150 + i * 10 + r() * 6, z = -350 - r() * 30; tree(x, z, 'spruce', 2 + r()); }
  const hills = std({ color: '#3d5f3a', roughness: 1 });
  for (let i = 0; i < 6; i++) { const h = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), hills); h.scale.set(1.4, .25, .6); h.position.set(-300 + i * 120, -6, -420); scene.add(h); }
  // rocks
  const rockM = std({ color: '#8c8a86', roughness: .9 });
  for (let i = 0; i < 12; i++) { const k = new THREE.Mesh(new THREE.DodecahedronGeometry(.3 + r() * .5, 0), rockM); k.position.set((r() - .5) * 20, .1, -6 - r() * 6); k.castShadow = true; scene.add(k); }
  // small jetty
  const jetM = std({ color: '#8a6a48' });
  const jetty = new THREE.Group(); jetty.position.set(4, 0, -15.5); scene.add(jetty);
  for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, .08, .25), jetM); b.position.set(0, .45, -i * .3); b.castShadow = true; jetty.add(b); }

  // ---------------------------------------------------------------- slab + formwork
  const concrete = std({ map: rep(noiseTex('#a8a6a0', ['#8f8d88', '#bdbab3'], 1500, 9), 2, 2), roughness: .95 });
  W.slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, SL, 3.2), concrete); W.slab.position.y = SL / 2; W.slab.castShadow = W.slab.receiveShadow = true; scene.add(W.slab);
  W.wet = std({ color: '#7f7d78', roughness: .25 });
  W.form = new THREE.Group(); scene.add(W.form);
  const plankM = std({ map: grainTex('#c49a63', 8) });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, .32, .05), plankM); b.rotation.y = i * Math.PI / 2; b.position.set(Math.sin(i * Math.PI / 2) * 1.625, .16, Math.cos(i * Math.PI / 2) * 1.625); b.castShadow = true; W.form.add(b); }
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; const s = new THREE.Mesh(new THREE.BoxGeometry(.05, .5, .05), plankM); s.position.set(Math.sin(a) * 1.9, .25, Math.cos(a) * 1.9); W.form.add(s); }
  W.gravel = new THREE.Mesh(new THREE.BoxGeometry(3.2, .1, 3.2), std({ map: rep(noiseTex('#9b9384', ['#6f685c', '#c9c1ae', '#837a6a'], 3000, 4), 3, 3) })); W.gravel.position.y = .05; W.gravel.receiveShadow = true; scene.add(W.gravel);

  // ---------------------------------------------------------------- walls in layers
  const M = {
    stud: std({ map: grainTex('#dcb47e', 11), roughness: .8 }),
    insul: std({ map: noiseTex('#f2c94a', ['#e0b234', '#ffe08a', '#d9a72a'], 1600, 12), roughness: 1 }),
    foil: std({ color: '#d7dde4', metalness: .55, roughness: .3, envMapIntensity: 1.5, emissive: '#2a3036' }),
    pan: std({ map: grainTex('#ecc995', 13), roughness: .7 }),
    pan2: std({ map: grainTex('#e2bd86', 14), roughness: .7 }),
    clad: std({ map: grainTex('#9b2f22', 15), roughness: .8 }),
    clad2: std({ map: grainTex('#8a281c', 16), roughness: .8 }),
    trim: std({ color: '#f2efe6', roughness: .6 }),
    roof: std({ color: '#3a3d42', roughness: .5, metalness: .4 }),
  };
  W.M = M;
  const walls = [
    { key: 'back', pos: [0, SL, -A], rot: 0, span: [-A, A] },
    { key: 'front', pos: [0, SL, A], rot: Math.PI, span: [-A, A], door: [-DOOR.x1, -DOOR.x0] },
    { key: 'left', pos: [-A, SL, 0], rot: Math.PI / 2, span: [-A, A] },
    { key: 'right', pos: [A, SL, 0], rot: -Math.PI / 2, span: [-A, A] },
  ];
  W.walls = {}; W.layers = { stud: [], insul: [], foil: [], pan: [], clad: [] };
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; };
  // splits [x0,x1] x [y0,y1] rectangles around an opening
  const cutAround = (x0, x1, y0, y1, op) => {
    if (!op || x1 <= op[0] || x0 >= op[1] || y0 >= DOOR.h) return [[x0, x1, y0, y1]];
    const out = []; if (x0 < op[0]) out.push([x0, op[0], y0, y1]); if (x1 > op[1]) out.push([op[1], x1, y0, y1]);
    if (y1 > DOOR.h) out.push([Math.max(x0, op[0]), Math.min(x1, op[1]), DOOR.h, y1]);
    return out;
  };
  for (const wd of walls) {
    const g = new THREE.Group(); g.position.set(...wd.pos); g.rotation.y = wd.rot; scene.add(g); W.walls[wd.key] = g;
    const side = wd.key === 'left' || wd.key === 'right';
    const ext = side ? 0 : -Z.stud0;                   // front/back frames cover the corners
    const xa = wd.span[0] - ext, xb = wd.span[1] + ext;
    const L = { stud: new THREE.Group(), insul: new THREE.Group(), foil: new THREE.Group(), pan: new THREE.Group(), clad: new THREE.Group() };
    for (const k in L) { g.add(L[k]); W.layers[k].push({ g: L[k], wall: wd.key }); }
    const zc = (Z.stud0 + Z.foil0) / 2;
    // studs every 0.6 m + plates (+ door posts/header)
    const xs = []; for (let x = xa + .0225; x < xb; x += .6) xs.push(x); xs.push(xb - .0225);
    if (wd.door) xs.push(wd.door[0] - .0225, wd.door[1] + .0225);
    for (const x of xs) { if (wd.door && x > wd.door[0] && x < wd.door[1]) continue; L.stud.add(box(.045, H - .09, T.stud, M.stud, x, H / 2, zc)); }
    for (const [x0, x1, y] of [[xa, xb, .0225], [xa, xb, H - .0225]]) { for (const [a, b] of (wd.door && y < .1 ? [[xa, wd.door[0]], [wd.door[1], xb]] : [[x0, x1]])) L.stud.add(box(b - a, .045, T.stud, M.stud, (a + b) / 2, y, zc)); }
    if (wd.door) L.stud.add(box(wd.door[1] - wd.door[0] + .09, .09, T.stud, M.stud, (wd.door[0] + wd.door[1]) / 2, DOOR.h + .045, zc));
    // insulation between studs
    const sx = [...new Set(xs)].sort((a, b) => a - b);
    for (let i = 0; i + 1 < sx.length; i++) {
      for (const [x0, x1, y0, y1] of cutAround(sx[i] + .0225, sx[i + 1] - .0225, .045, H - .045, wd.door && [wd.door[0] - .045, wd.door[1] + .045])) {
        if (x1 - x0 < .02) continue; const b = box(x1 - x0 - .006, y1 - y0, T.stud - .01, M.insul, (x0 + x1) / 2, (y0 + y1) / 2, zc); b.castShadow = false; L.insul.add(b);
      }
    }
    // foil sheets (vertical strips, so they can unroll)
    const fx0 = wd.span[0], fx1 = wd.span[1];
    for (let x = fx0; x < fx1 - .01; x += .6) for (const [a, b, y0, y1] of cutAround(x, Math.min(fx1, x + .6), 0, H, wd.door)) L.foil.add(box(b - a, y1 - y0, T.foil, M.foil, (a + b) / 2, (y0 + y1) / 2, (Z.foil0 + Z.pan0) / 2));
    // interior paneling: horizontal boards
    let k = 0;
    for (let y = 0; y < H - .01; y += .12, k++) for (const [a, b, y0, y1] of cutAround(fx0, fx1, y, Math.min(H, y + .12), wd.door)) L.pan.add(box(b - a, y1 - y0 - .006, T.pan, k % 2 ? M.pan : M.pan2, (a + b) / 2, (y0 + y1) / 2, Z.pan0 / 2));
    // exterior cladding: vertical boards
    const cx0 = wd.span[0] + Z.clad0 * (side ? 0 : 1), cx1 = wd.span[1] - Z.clad0 * (side ? 0 : 1);
    k = 0;
    for (let x = cx0; x < cx1 - .01; x += .15, k++) for (const [a, b, y0, y1] of cutAround(x, Math.min(cx1, x + .15), -.05, H + .05, wd.door)) L.clad.add(box(b - a - .008, y1 - y0, T.clad, k % 2 ? M.clad : M.clad2, (a + b) / 2, (y0 + y1) / 2, (Z.clad0 + Z.stud0) / 2));
    // white corner trims
    if (!side) for (const x of [cx0 - .02, cx1 + .02]) L.clad.add(box(.09, H + .1, .09, M.trim, x, H / 2, Z.clad0 + .02));
    if (wd.door) { for (const x of [wd.door[0] - .04, wd.door[1] + .04]) L.clad.add(box(.08, DOOR.h + .08, .05, M.trim, x, (DOOR.h + .08) / 2, Z.clad0 - .01)); L.clad.add(box(wd.door[1] - wd.door[0] + .16, .08, .05, M.trim, (wd.door[0] + wd.door[1]) / 2, DOOR.h + .04, Z.clad0 - .01)); }
  }
  // ceiling layers
  const ceil = { stud: new THREE.Group(), insul: new THREE.Group(), foil: new THREE.Group(), pan: new THREE.Group() };
  for (const k in ceil) { scene.add(ceil[k]); W.layers[k].push({ g: ceil[k], wall: 'ceil' }); }
  for (let x = -A - .1; x <= A + .1; x += .6) ceil.stud.add(box(.045, T.stud, 2 * A + .24, M.stud, x, TOPY + .024 + T.stud / 2, 0));
  for (let x = -A; x < A - .01; x += .6) { const b = box(.55, T.stud - .01, 2 * A, M.insul, x + .3, TOPY + .024 + T.stud / 2, 0); b.castShadow = false; ceil.insul.add(b); }
  for (let x = -A; x < A - .01; x += .6) ceil.foil.add(box(.6, T.foil, 2 * A, M.foil, x + .3, TOPY + .022, 0));
  for (let x = -A, k = 0; x < A - .01; x += .12, k++) ceil.pan.add(box(.114, T.pan, 2 * A, k % 2 ? M.pan : M.pan2, x + .06, TOPY + .01, 0));

  // duckboard floor inside
  W.floorBoards = new THREE.Group(); scene.add(W.floorBoards);
  const fbM = std({ map: grainTex('#a9845a', 51), roughness: .8 });
  for (let i = 0; i < 16; i++) W.floorBoards.add(box(.12, .03, 2 * A - .02, fbM, -A + .08 + i * .15, SL + .015, 0));
  // ---------------------------------------------------------------- roof (ridge along z, gable over the door)
  W.roof = new THREE.Group(); scene.add(W.roof);
  const eaveY = TOPY + .14, half = A + .45, rise = .95, slope = Math.hypot(half, rise);
  for (const s of [-1, 1]) {
    const p = box(slope + .05, .08, 2 * A + .9, M.roof, s * half / 2, eaveY + rise / 2, 0); p.rotation.z = -s * Math.atan2(rise, half); W.roof.add(p);
    for (let i = 0; i < 7; i++) { const seam = box(slope, .03, .03, M.roof, s * half / 2, eaveY + rise / 2 + .05, -A - .4 + i * (2 * A + .8) / 6); seam.rotation.z = p.rotation.z; W.roof.add(seam); }
  }
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape([new THREE.Vector2(-A - .14, 0), new THREE.Vector2(A + .14, 0), new THREE.Vector2(0, rise - .02)]);
    const gab = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ map: M.clad.map, side: THREE.DoubleSide, roughness: .8 }));
    gab.position.set(0, eaveY - .02, s * (A - Z.clad0)); W.roof.add(gab);
  }
  W.roof.add(box(2 * half + .1, .1, .1, M.trim, 0, eaveY - .03, A - Z.clad0 + .05));
  // chimney
  W.chimney = new THREE.Group(); scene.add(W.chimney);
  const pipeM = std({ color: '#2b2b2e', metalness: .6, roughness: .45 });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 3.0, 16), pipeM); pipe.position.set(STOVE.x - .05, SL + 1.1 + 1.5, STOVE.z - .1); pipe.castShadow = true; W.chimney.add(pipe);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.2, .14, 16), pipeM); cap.position.set(STOVE.x - .05, SL + 4.15, STOVE.z - .1); W.chimney.add(cap);
  W.chimneyTop = new THREE.Vector3(STOVE.x - .05, SL + 4.2, STOVE.z - .1);

  // ---------------------------------------------------------------- stove + stones
  W.stove = new THREE.Group(); W.stove.position.set(STOVE.x, SL, STOVE.z); scene.add(W.stove);
  const stoveM = std({ color: '#26272a', metalness: .7, roughness: .4 });
  W.stove.add(box(.48, .72, .48, stoveM, 0, .4, 0));
  for (const [x, z] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) W.stove.add(box(.05, .06, .05, stoveM, x, .03, z));
  W.fireM = new THREE.MeshStandardMaterial({ color: '#ff8a30', emissive: '#ff5a10', emissiveIntensity: 2.5 });
  const door = box(.26, .2, .02, W.fireM, 0, .3, .245); W.stove.add(door);
  const cage = new THREE.Group(); cage.position.y = .76; W.stove.add(cage);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const bar = box(.02, .38, .02, stoveM, Math.sin(a) * .26, .19, Math.cos(a) * .26); cage.add(bar); }
  W.stones = [];
  const stoneM = [std({ color: '#5e5c5a', roughness: .9 }), std({ color: '#706c68', roughness: .9 }), std({ color: '#4c4a49', roughness: .9 })];
  W.hotStone = new THREE.MeshStandardMaterial({ color: '#6a5f5a', emissive: '#ff3a10', emissiveIntensity: 0, roughness: .9 });
  const sr = rng(77);
  for (let i = 0; i < 34; i++) {
    const g = new THREE.DodecahedronGeometry(.07 + sr() * .045, 0); const s = new THREE.Mesh(g, i % 4 === 0 ? W.hotStone : stoneM[i % 3]);
    const layer = Math.floor(i / 9); const a = sr() * Math.PI * 2, rr = sr() * (.2 - layer * .04);
    s.userData.home = new THREE.Vector3(STOVE.x + Math.sin(a) * rr, SL + .82 + layer * .09 + sr() * .03, STOVE.z + Math.cos(a) * rr);
    s.rotation.set(sr() * 3, sr() * 3, 0); s.castShadow = true; scene.add(s); W.stones.push(s);
  }

  // ---------------------------------------------------------------- benches
  const benchM = std({ map: grainTex('#e4c08a', 21), roughness: .7 });
  W.benches = new THREE.Group(); scene.add(W.benches);
  const benchHi = new THREE.Group(), benchLo = new THREE.Group(), back = new THREE.Group(); W.benches.add(benchHi, benchLo, back);
  for (let i = 0; i < 5; i++) benchHi.add(box(2 * A - .02, .035, .1, benchM, 0, BENCH_HI, -A + .07 + i * .12));
  for (const x of [-A + .1, 0, A - .1]) { benchHi.add(box(.05, .05, .6, benchM, x, BENCH_HI - .045, -A + .3)); benchHi.add(box(.05, BENCH_HI - SL, .05, benchM, x, (BENCH_HI + SL) / 2, -A + .58)); }
  for (let i = 0; i < 4; i++) benchLo.add(box(2 * A - .02, .035, .1, benchM, 0, BENCH_LO, -A + .66 + i * .12));
  for (const x of [-A + .1, 0, A - .1]) benchLo.add(box(.05, BENCH_LO - SL, .05, benchM, x, (BENCH_LO + SL) / 2, -A + 1.0));
  for (let i = 0; i < 3; i++) back.add(box(2 * A - .02, .07, .03, benchM, 0, BENCH_HI + .3 + i * .16, -A + .02));
  W.benchHi = benchHi; W.benchLo = benchLo; W.backrest = back;
  // warm LED strip under the upper bench + behind the backrest
  W.ledM = new THREE.MeshBasicMaterial({ color: '#ffb35c', toneMapped: false });
  W.led = new THREE.Group(); scene.add(W.led);
  W.led.add(box(2 * A - .05, .015, .015, W.ledM, 0, BENCH_HI - .08, -A + .56), box(2 * A - .05, .015, .015, W.ledM, 0, BENCH_HI + .26, -A + .04));
  W.led.children.forEach(m => m.castShadow = false);
  W.ledLight = new THREE.PointLight('#ffa64d', 0, 5, 1.6); W.ledLight.position.set(0, BENCH_HI - .1, -A + .7); scene.add(W.ledLight);
  // office lamp (rejected)
  W.office = new THREE.Group(); scene.add(W.office);
  W.office.add(box(1.3, .06, .3, std({ color: '#dfe3e6' }), 0, TOPY - .04, 0));
  W.office.add(box(1.2, .03, .08, new THREE.MeshBasicMaterial({ color: '#eaf6ff', toneMapped: false }), 0, TOPY - .08, -.07), box(1.2, .03, .08, new THREE.MeshBasicMaterial({ color: '#eaf6ff', toneMapped: false }), 0, TOPY - .08, .07));
  W.officeLight = new THREE.PointLight('#dff0ff', 0, 8, 1.2); W.officeLight.position.set(0, TOPY - .3, 0); scene.add(W.officeLight);

  // ---------------------------------------------------------------- vents
  const ventM = std({ color: '#d9d4c7', roughness: .6 }), slotM = std({ color: '#1f1c18' });
  const vent = () => { const g = new THREE.Group(); g.add(box(.26, .16, .02, ventM, 0, 0, 0)); for (let i = 0; i < 4; i++) g.add(box(.2, .018, .025, slotM, 0, -.05 + i * .034, .002)); return g; };
  W.ventIn = vent(); W.ventIn.position.set(VENT_IN.x + .005, VENT_IN.y, VENT_IN.z); W.ventIn.rotation.y = Math.PI / 2; scene.add(W.ventIn);
  W.ventOut = vent(); W.ventOut.position.set(VENT_OUT.x - .005, VENT_OUT.y, VENT_OUT.z); W.ventOut.rotation.y = -Math.PI / 2; scene.add(W.ventOut);

  // ---------------------------------------------------------------- door (hinged at x1, opens outwards)
  W.doorPivot = new THREE.Group(); W.doorPivot.position.set(DOOR.x1, SL, A - Z.clad0); scene.add(W.doorPivot);
  const dM = std({ map: grainTex('#c99a5c', 31), roughness: .7 });
  const dw = DOOR.x1 - DOOR.x0;
  W.doorLeaf = new THREE.Group(); W.doorPivot.add(W.doorLeaf);
  W.doorLeaf.add(box(dw - .02, DOOR.h - .02, .05, dM, -dw / 2, DOOR.h / 2, -.03));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(.3, .7, .055), std({ color: '#9fb6bf', roughness: .1, metalness: .2, transparent: true, opacity: .55 })); glass.position.set(-dw / 2, 1.25, -.03); W.doorLeaf.add(glass);
  W.doorLeaf.add(box(.12, .03, .05, std({ color: '#3a2a1a' }), -dw + .12, 1.0, .02));
  W.windowGlow = new THREE.Mesh(new THREE.PlaneGeometry(.3, .7), new THREE.MeshBasicMaterial({ color: '#ffb766', transparent: true, opacity: 0, toneMapped: false })); W.windowGlow.position.set(-dw / 2, 1.25, .0); W.doorLeaf.add(W.windowGlow);

  // ---------------------------------------------------------------- bucket + ladle
  W.bucket = new THREE.Group(); W.bucket.position.set(-.25, SL, .35); scene.add(W.bucket);
  const bM = std({ map: grainTex('#b98a52', 41), roughness: .7 });
  const bk = new THREE.Mesh(new THREE.CylinderGeometry(.16, .13, .25, 20, 1, true), bM); bk.material.side = THREE.DoubleSide; bk.position.y = .125; bk.castShadow = true; W.bucket.add(bk);
  const bot = new THREE.Mesh(new THREE.CircleGeometry(.13, 20), bM); bot.rotation.x = -Math.PI / 2; bot.position.y = .01; W.bucket.add(bot);
  const water = new THREE.Mesh(new THREE.CircleGeometry(.15, 20), std({ color: '#5aa7d0', roughness: .05, metalness: .1 })); water.rotation.x = -Math.PI / 2; water.position.y = .2; W.bucket.add(water);
  for (const y of [.05, .2]) { const band = new THREE.Mesh(new THREE.TorusGeometry(.155 - y * .1, .008, 6, 24), std({ color: '#777', metalness: .8, roughness: .3 })); band.rotation.x = Math.PI / 2; band.position.y = y; W.bucket.add(band); }
  W.ladle = new THREE.Group(); scene.add(W.ladle);
  const lh = box(.025, .025, .45, bM, 0, 0, -.22); lh.castShadow = false; W.ladle.add(lh);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bM); cup.material.side = THREE.DoubleSide; cup.position.z = -.47; W.ladle.add(cup);

  // ---------------------------------------------------------------- characters
  W.builder = makeChar({ skin: '#f0c49a', shirt: '#c0392b', sleeve: '#c0392b', pants: '#2f4f7a', shoes: '#4a3020', hair: '#5b3a22', hairStyle: 'short', hat: 'cap', hatColor: '#f2b51c', money: ' ', moneyH: .01, seed: 4, scale: .56 });
  W.builder.money.visible = false; scene.add(W.builder.root);
  // the same guy in a towel
  W.bather = makeChar({ skin: '#f0c49a', shirt: '#f0c49a', sleeve: '#f0c49a', pants: '#ffffff', shorts: true, shoes: '#f0c49a', hair: '#5b3a22', hairStyle: 'short', money: ' ', moneyH: .01, seed: 4, scale: .56, blush: true });
  W.bather.money.visible = false; scene.add(W.bather.root);
  // knit hat for the freezing guy
  W.beanie = new THREE.Mesh(new THREE.SphereGeometry(.52, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#2f7fd1' })); W.beanie.position.y = .78; W.builder.head.add(W.beanie);
  // chickens
  W.chickens = [];
  const wh = std({ color: '#fbf7ee' }), red = std({ color: '#e0322a' }), yel = std({ color: '#f2a91c' });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 10), wh); body.scale.set(1, .9, 1.25); body.position.y = .24; c.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(.08, .18, 8), wh); tail.position.set(0, .34, -.2); tail.rotation.x = -.8; c.add(tail);
    const head = new THREE.Group(); head.position.set(0, .42, .16); c.add(head);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(.085, 12, 8), wh));
    const comb = new THREE.Mesh(new THREE.BoxGeometry(.03, .07, .1), red); comb.position.set(0, .08, 0); head.add(comb);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(.03, .07, 6), yel); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0, .1); head.add(beak);
    const wat = new THREE.Mesh(new THREE.SphereGeometry(.02, 6, 4), red); wat.position.set(0, -.05, .07); head.add(wat);
    for (const e of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.014, 6, 4), std({ color: '#111' })); eye.position.set(e * .06, .02, .06); head.add(eye); }
    for (const x of [-.06, .06]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .12, 4), yel); leg.position.set(x, .06, 0); c.add(leg); }
    c.traverse(o => { if (o.isMesh) o.castShadow = true; }); c.userData.head = head; scene.add(c); W.chickens.push(c);
  }

  // ---------------------------------------------------------------- fx: steam, rain, heat volume, wall slice
  const smoke = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  W.steam = []; for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); W.steam.push(s); }
  const sr2 = rng(9); W.steamSeeds = W.steam.map(() => [sr2(), sr2(), sr2(), sr2()]);
  // emit(t, origin, count range, rate, spread, rise, size)
  W.emit = (list) => {
    let i = 0;
    for (const em of list) {
      for (let k = 0; k < em.n && i < W.steam.length; k++, i++) {
        const s = W.steam[i], [a, b, c, d] = W.steamSeeds[i]; const life = em.life || 2;
        const age = ((em.t - em.t0) + a * life) % life; const u = age / life;
        if (em.t < em.t0 + (em.burst ? 0 : a * life * .0)) { s.visible = false; continue; }
        if (em.burst && em.t - em.t0 > life) { s.visible = false; continue; }
        const uu = em.burst ? (em.t - em.t0) / life * (0.6 + a * .4) : u;
        s.visible = true;
        s.position.set(em.o.x + (b - .5) * em.spread * (1 + uu * 2), em.o.y + uu * em.rise, em.o.z + (c - .5) * em.spread * (1 + uu * 2));
        const sz = em.size * (.5 + uu * 1.6 + d * .4); s.scale.set(sz, sz, 1);
        s.material.opacity = (em.alpha ?? .55) * Math.sin(Math.PI * Math.min(1, uu)) * (em.fade ?? 1);
        s.material.color.set(em.color || '#ffffff');
      }
    }
    for (; i < W.steam.length; i++) W.steam[i].visible = false;
  };
  {
    const N = 700, pos = new Float32Array(N * 6); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    W.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#d6e8ff', transparent: true, opacity: .6 })); W.rain.frustumCulled = false; scene.add(W.rain);
    const rr = rng(5); const seeds = Array.from({ length: N }, () => [rr(), rr(), rr()]);
    W.rain.userData.update = (t, roofOn) => {
      for (let i = 0; i < N; i++) {
        const [a, b, c] = seeds[i]; const x = (a - .5) * 8, z = (b - .5) * 8;
        let floor = 0; const inside = Math.abs(x) < A + .45 && Math.abs(z) < A + .45;
        if (inside) floor = roofOn ? TOPY + .14 + .95 * (1 - Math.abs(x) / (A + .45)) : SL;
        const top = 7, y = top - ((t * 9 + c * 7) % 7); const yy = Math.max(floor, y);
        pos.set([x, yy, z, x, Math.max(floor, yy + .35), z], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
    };
  }
  W.heat = new THREE.Mesh(new THREE.BoxGeometry(2 * A - .05, H - .05, 2 * A - .05), new THREE.ShaderMaterial({
    uniforms: { op: { value: .4 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: 'varying float vY; void main(){ vY = position.y / ' + (H - .05).toFixed(3) + ' + .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform float op; varying float vY; void main(){ vec3 c = mix(vec3(.1,.35,1.), vec3(1.,.15,.05), smoothstep(.0,1.,vY)); gl_FragColor = vec4(c * op, 1.); }',
  }));
  W.heat.position.y = SL + H / 2; scene.add(W.heat);

  // exploded wall slice (for the foil explanation), placed off to the side
  W.slice = new THREE.Group(); W.slice.position.set(30, 0, 0); scene.add(W.slice);
  const sg = new THREE.Mesh(new THREE.CircleGeometry(8, 32), std({ map: grass, roughness: 1 })); sg.rotation.x = -Math.PI / 2; sg.receiveShadow = true; W.slice.add(sg);
  W.sliceLayers = [];
  const mk = (m, depth, parts) => { const g = new THREE.Group(); for (const [w, h, x, y] of parts) g.add(box(w, h, depth, m, x, y, 0)); W.slice.add(g); W.sliceLayers.push(g); return g; };
  mk(M.clad, T.clad, [[.14, 1.6, -.4, .9], [.14, 1.6, -.25, .9], [.14, 1.6, -.1, .9], [.14, 1.6, .05, .9], [.14, 1.6, .2, .9], [.14, 1.6, .35, .9]]);
  mk(M.stud, T.stud, [[.045, 1.6, -.45, .9], [.045, 1.6, .45, .9]]);
  mk(M.insul, T.stud - .01, [[.85, 1.6, 0, .9]]);
  mk(M.foil, T.foil, [[1, 1.6, 0, .9]]);
  mk(M.pan, T.pan, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(i => [1, .115, 0, .16 + i * .12]));
  return W;
}

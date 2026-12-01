import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, cobbleTex, plankTex, stoneTex, skyTex, starSkyTex, glowSpriteTex, smokeTex, signTex, rng, numberTex } from './lib.js';
import { makeChar, townsperson, makeNumber, BOY, MOM, BAKER, TEACHER, GUARD, GREEN, RED, WHITE } from './chars.js';

const glowTexCache = {};
export function glow(color, size, opacity = 1) {
  glowTexCache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexCache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
function skyDome(tex, r = 400) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10; return m;
}
function sun(scene, color, intensity, pos, size = 40) {
  const d = new THREE.DirectionalLight(color, intensity); d.position.copy(pos); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); const c = d.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = 200;
  d.shadow.bias = -0.0004; d.shadow.normalBias = .03; scene.add(d); scene.add(d.target); return d;
}

// ---------------------------------------------------------------- TOWN
function building(w, h, d, wall, roof, seed, night) {
  const g = new THREE.Group(); const r = rng(seed);
  g.add(mesh(box(w, h, d), mat(wall, { roughness: .9 }), 0, h / 2, 0));
  // trim
  g.add(mesh(box(w + .3, .35, d + .3), mat('#e9e2d0'), 0, h, 0));
  // roof (gable)
  const roofGeo = new THREE.CylinderGeometry(0, Math.max(w, d) * .75, 2.6, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
  g.add(mesh(roofGeo, mat(roof, { roughness: .8 }), 0, h + 1.3, 0));
  // windows on front (+z)
  const cols = Math.max(1, Math.floor(w / 2.2)), rows = Math.max(1, Math.floor((h - 1.5) / 2.6));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + (i + .5) * w / cols, y = 3.2 + j * 2.6; if (y > h - .8) continue;
    const lit = night ? r() < .55 : r() < .2;
    const wm = lit ? mat('#ffcc77', { emissive: '#ffb050', emissiveIntensity: night ? 2.2 : .6 }) : mat('#2a3440', { roughness: .2, metalness: .3 });
    g.add(mesh(box(1.1, 1.5, .1), wm, x, y, d / 2 + .02, false, false));
    g.add(mesh(box(1.4, .15, .3), mat('#e9e2d0'), x, y - .85, d / 2 + .1, false, false));
  }
  // door
  g.add(mesh(box(1.4, 2.4, .12), mat('#4a2e1c'), (r() - .5) * (w - 2.5), 1.2, d / 2 + .03));
  // awning
  if (r() < .6) {
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(w * .8, 1.4), mat(r() < .5 ? '#a8323a' : '#2f6b5a', { side: THREE.DoubleSide }));
    aw.position.set(0, 2.9, d / 2 + .6); aw.rotation.x = -Math.PI / 3.2; aw.castShadow = true; g.add(aw);
  }
  return g;
}

function stringLights(scene, a, b, sag, n, color) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * sag; pts.push(p); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#222' })); scene.add(line);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color, toneMapped: false }), pts.length);
  pts.forEach((p, i) => { const m = new THREE.Matrix4().makeTranslation(p.x, p.y - .15, p.z); bulbs.setMatrixAt(i, m); });
  scene.add(bulbs);
  return pts;
}

function tree(x, z, s = 1, night) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(mesh(rbox(.5, 2.4, .5, .1), mat('#5a3a24'), 0, 1.2, 0));
  const lm = mat(night ? '#1d3326' : '#4f7a3a', { roughness: .95 });
  g.add(mesh(rbox(2.6, 1.8, 2.6, .5), lm, 0, 3.2, 0)); g.add(mesh(rbox(1.9, 1.4, 1.9, .45), lm, 0, 4.4, 0));
  return g;
}

function lampPost(x, z, night) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  g.add(mesh(new THREE.CylinderGeometry(.09, .12, 4.2, 8), mat('#1c1f22', { metalness: .6, roughness: .4 }), 0, 2.1, 0));
  g.add(mesh(rbox(.5, .6, .5, .08), mat('#fff1c8', { emissive: '#ffcf7a', emissiveIntensity: night ? 3 : .5 }), 0, 4.4, 0));
  if (night) { const gl = glow('#ffcf7a', 3.2, .7); gl.position.y = 4.4; g.add(gl); }
  return g;
}

export function buildTown(night = false) {
  const scene = new THREE.Scene();
  const R = { scene, night };
  scene.add(skyDome(night ? starSkyTex() : skyTex([[0, '#3d5a8a'], [.38, '#e8a06a'], [.5, '#ffd49a'], [.56, '#f0b080'], [1, '#6a4a3a']])));
  scene.fog = night ? new THREE.FogExp2('#0b1430', .028) : new THREE.Fog('#e9b48c', 45, 170);
  if (night) {
    scene.add(new THREE.HemisphereLight('#3a5a9a', '#0a0a14', .55));
    R.sun = sun(scene, '#8fb0ff', 1.1, new THREE.Vector3(-25, 40, -20));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), new THREE.MeshBasicMaterial({ color: '#e8f0ff', fog: false })); moon.position.set(-90, 120, -260); scene.add(moon);
    const mg = glow('#9fc0ff', 80, .55); mg.position.copy(moon.position); mg.material.fog = false; scene.add(mg);
  } else {
    scene.add(new THREE.HemisphereLight('#bcd4ff', '#6a5040', 1.5));
    R.sun = sun(scene, '#ffc890', 3.6, new THREE.Vector3(30, 26, -30));
    const sg = glow('#ffe0a0', 120, .8); sg.position.set(120, 70, -220); sg.material.fog = false; scene.add(sg);
  }
  // ground with hole for the well shaft
  const ct = cobbleTex(night ? '#4a4a5a' : '#8a7a6c'); ct.repeat.set(70, 70);
  const gm = mat('#ffffff', { map: ct, roughness: .95 });
  const ground = new THREE.Mesh(new THREE.RingGeometry(1.25, 120, 64, 1), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  // ring UVs -> planar
  const uv = ground.geometry.attributes.uv, pos = ground.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 240 + .5, pos.getY(i) / 240 + .5);
  scene.add(ground);
  // buildings around the square
  const palette = ['#c96f55', '#d9b778', '#7f9fb0', '#b5837a', '#8fae8a', '#d0a3a3', '#a7a0c4', '#e0c9a0'];
  const roofs = ['#5a3328', '#3f4a5a', '#6a3a2a', '#40382f'];
  const r = rng(night ? 21 : 21);
  R.buildings = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + .1;
    const near = (b, w) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < w;
    if (near(0, .38) || near(Math.PI, .42) || near(Math.PI / 2, .5)) continue; // arch, clock tower, bakery
    const rad = 21 + r() * 2, w = 6 + r() * 3, h = 6 + r() * 6, d = 6;
    const b = building(w, h, d, palette[i % palette.length], roofs[i % roofs.length], i + 1, night);
    b.position.set(Math.sin(a) * rad, 0, Math.cos(a) * rad); b.rotation.y = a + Math.PI; scene.add(b); R.buildings.push(b);
  }
  // clock tower (north, -z)
  const tw = new THREE.Group(); tw.position.set(0, 0, -26);
  tw.add(mesh(box(6, 20, 6), mat('#b9a58a', { roughness: .9 }), 0, 10, 0));
  tw.add(mesh(box(6.6, .5, 6.6), mat('#e9e2d0'), 0, 20, 0));
  const tr = new THREE.CylinderGeometry(0, 5, 6, 4); tr.rotateY(Math.PI / 4); tw.add(mesh(tr, mat('#3f4a5a'), 0, 23, 0));
  const clockT = canvasTex(256, 256, (g) => {
    g.fillStyle = '#f4ecd8'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#2a2a2a'; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = '#222'; g.fillRect(128 + Math.sin(a) * 95 - 4, 128 - Math.cos(a) * 95 - 10, 8, 20); }
    g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 50, 128 - 30); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 10, 128 - 85); g.stroke();
  });
  const clock = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), mat('#fff', { map: clockT, emissive: night ? '#ffe9b0' : '#000', emissiveMap: clockT, emissiveIntensity: night ? 1.2 : 0 }));
  clock.position.set(0, 16, 3.02); tw.add(clock);
  scene.add(tw);
  // exit arch (south, +z)
  const arch = new THREE.Group(); arch.position.set(0, 0, 24);
  for (const sx of [-3.5, 3.5]) arch.add(mesh(box(1, 6, 1), mat('#5a4636'), sx, 3, 0));
  arch.add(mesh(box(8.5, 1.4, 1.2), mat('#5a4636'), 0, 6.4, 0));
  const archSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.1), mat('#fff', { map: signTex([{ text: 'LOWRY FALLS' }], { w: 1024, h: 180, bg: '#2a1e14', fg: '#f0d9a0', border: '#f0d9a0' }) }));
  archSign.position.set(0, 6.4, -.62); archSign.rotation.y = Math.PI; arch.add(archSign);
  scene.add(arch); R.arch = arch;
  // road beyond arch
  const road = mesh(box(7, .02, 80), mat('#3a3a3e'), 0, .01, 64); scene.add(road);
  // well (center)
  const well = new THREE.Group(); R.well = well; scene.add(well);
  const st = stoneTex('#8a8790'); st.repeat.set(4, 1);
  const wallGeo = new THREE.CylinderGeometry(1.75, 1.75, 1.1, 32, 1, true);
  well.add(mesh(wallGeo, mat('#fff', { map: st, side: THREE.DoubleSide }), 0, .55, 0));
  well.add(mesh(new THREE.TorusGeometry(1.75, .18, 8, 32).rotateX(Math.PI / 2), mat('#7a7680'), 0, 1.12, 0));
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.1, 32, 1, true), mat('#fff', { map: st, side: THREE.BackSide })); innerWall.position.y = .55; well.add(innerWall);
  const topRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.75, 32).rotateX(-Math.PI / 2), mat('#8a8790')); topRing.position.y = 1.1; well.add(topRing);
  for (const sx of [-1.5, 1.5]) well.add(mesh(box(.22, 3, .22), mat('#5a3a24'), sx, 1.5 + .5, 0));
  const wroof = new THREE.CylinderGeometry(0, 2.6, 1.3, 4); wroof.rotateY(Math.PI / 4); well.add(mesh(wroof, mat('#4a3426'), 0, 3.8, 0));
  well.add(mesh(new THREE.CylinderGeometry(.1, .1, 3, 8).rotateZ(Math.PI / 2), mat('#5a3a24'), 0, 2.6, 0));
  // keyhole plate on the well rim
  const kp = new THREE.Mesh(new THREE.CircleGeometry(.18, 24), mat('#c9ced8', { metalness: .9, roughness: .3, emissive: night ? '#4aa0ff' : '#000', emissiveIntensity: 0 }));
  kp.position.set(0, .7, 1.76); well.add(kp); R.keyPlate = kp;
  if (night) { const kl = new THREE.PointLight('#7ac8ff', 3, 5, 1.5); kl.position.set(.6, 1.6, 3.2); well.add(kl); }
  // well floor (two halves that slide open), glowing light below
  R.wellDoors = [];
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24, s < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), mat('#3b3a40', { roughness: .6, metalness: .4 }));
    half.rotation.x = -Math.PI / 2; half.position.y = .25; well.add(half); R.wellDoors.push(half);
  }
  const wellGlow = new THREE.Mesh(new THREE.CircleGeometry(1.29, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4ab0ff', toneMapped: false, transparent: true, opacity: 0 }));
  wellGlow.position.y = .2; well.add(wellGlow); R.wellGlow = wellGlow;
  R.wellLight = new THREE.PointLight('#4ab0ff', 0, 12, 1.5); R.wellLight.position.set(0, 1.5, 0); well.add(R.wellLight);
  // trees, lamps, benches
  [[-14, 8], [14, 9], [-15, -9], [15, -8], [-9, 15], [9, 15]].forEach(([x, z], i) => scene.add(tree(x, z, .9 + (i % 3) * .12, night)));
  R.lamps = [];
  [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([x, z]) => { const l = lampPost(x, z, night); scene.add(l); R.lamps.push(l); });
  if (night) { [[-8, 8], [8, -8]].forEach(([x, z]) => { const p = new THREE.PointLight('#ffc070', 14, 18, 1.6); p.position.set(x, 4.2, z); scene.add(p); }); }
  // string lights across the square
  const bulb = night ? '#ffcf7a' : '#ffe2a8';
  stringLights(scene, new THREE.Vector3(-18, 7, -10), new THREE.Vector3(18, 7, 10), 2.4, 30, bulb);
  stringLights(scene, new THREE.Vector3(-18, 7, 10), new THREE.Vector3(18, 7, -10), 2.4, 30, bulb);
  stringLights(scene, new THREE.Vector3(-19, 6.5, 0), new THREE.Vector3(19, 6.5, 0), 2, 30, bulb);
  // bakery (east side)
  const bak = new THREE.Group(); bak.position.set(16, 0, 4); bak.rotation.y = -Math.PI / 2; scene.add(bak); R.bakery = bak;
  bak.add(mesh(box(9, 8, 5), mat('#e8c8a0'), 0, 4, -2.5));
  bak.add(mesh(box(9.4, .4, 5.4), mat('#fff6e4'), 0, 8, -2.5));
  const btr = new THREE.CylinderGeometry(0, 6.6, 2.6, 4); btr.rotateY(Math.PI / 4); btr.scale(1, 1, .6); bak.add(mesh(btr, mat('#7a2f2a'), 0, 9.3, -2.5));
  const bsign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), mat('#fff', { map: signTex([{ text: 'BAKERY' }], { w: 1024, h: 200, bg: '#7a2f2a', fg: '#ffeccc', border: '#ffeccc' }) }));
  bsign.position.set(0, 5.6, .06); bak.add(bsign);
  // shop window with warm interior + blinds
  const winM = mat('#ffd9a0', { emissive: '#ffb860', emissiveIntensity: 1.1 });
  bak.add(mesh(box(3.2, 2.6, .05), winM, -2.2, 2.4, .02, false, false));
  bak.add(mesh(box(3.6, .2, .3), mat('#fff6e4'), -2.2, 1.0, .12));
  // bread in window
  for (let i = 0; i < 4; i++) bak.add(mesh(rbox(.6, .3, .3, .12), mat('#c9873a'), -3.3 + i * .7, 1.3, .2));
  R.blinds = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), mat('#eee8da', { map: canvasTex(64, 256, (g) => { for (let y = 0; y < 256; y += 16) { g.fillStyle = '#efe7d6'; g.fillRect(0, y, 64, 13); g.fillStyle = '#a89c86'; g.fillRect(0, y + 13, 64, 3); } }) }));
  R.blinds.position.set(-2.2, 2.4, .08); bak.add(R.blinds);
  // door with sign
  bak.add(mesh(box(1.8, 3, .1), mat('#3b2416'), 2.2, 1.5, .03));
  bak.add(mesh(box(1.2, 1.4, .05), winM, 2.2, 2.1, .08, false, false));
  R.openTex = signTex([{ text: 'OPEN' }], { w: 256, h: 128, bg: '#1d6b3a', fg: '#fff', border: '#fff' });
  R.closedTex = signTex([{ text: 'CLOSED' }], { w: 256, h: 128, bg: '#a01c1c', fg: '#fff', border: '#fff' });
  R.doorSign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .5), new THREE.MeshStandardMaterial({ map: R.openTex, side: THREE.DoubleSide }));
  R.doorSignPivot = new THREE.Group(); R.doorSignPivot.position.set(2.2, 2.2, .2); R.doorSignPivot.add(R.doorSign); bak.add(R.doorSignPivot);
  R.baker = makeChar(BAKER); R.baker.root.position.set(.9, 0, .8); bak.add(R.baker.root);
  // playground (west side)
  const pg = new THREE.Group(); pg.position.set(-11, 0, 6); scene.add(pg); R.playground = pg;
  for (const sx of [-1.8, 1.8]) for (const sz of [-1, 1]) { const p = mesh(box(.15, 4.2, .15), mat('#c0392b'), sx, 2, sz * .9); p.rotation.x = -sz * .2; pg.add(p); }
  pg.add(mesh(box(4, .2, .2), mat('#c0392b'), 0, 4, 0));
  for (const sx of [-.9, .9]) { pg.add(mesh(box(.04, 2.6, .04), mat('#999'), sx - .3, 2.7, 0)); pg.add(mesh(box(.04, 2.6, .04), mat('#999'), sx + .3, 2.7, 0)); pg.add(mesh(box(.8, .1, .4), mat('#333'), sx, 1.4, 0)); }
  pg.add(mesh(new THREE.SphereGeometry(.3, 16, 12), mat('#e74c3c'), 3, .3, 3)); R.ball = pg.children[pg.children.length - 1];
  return R;
}

// ---------------------------------------------------------------- ROAD (night border)
export function buildRoad() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.add(skyDome(starSkyTex()));
  scene.fog = new THREE.FogExp2('#0a1328', .022);
  scene.add(new THREE.HemisphereLight('#3a5a9a', '#05050a', .5));
  R.moonLight = sun(scene, '#9ab8ff', .8, new THREE.Vector3(20, 40, -60), 60);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: '#eef3ff', fog: false })); moon.position.set(60, 90, -320); scene.add(moon);
  const mg = glow('#9fc0ff', 110, .6); mg.position.copy(moon.position); mg.material.fog = false; scene.add(mg);
  const grass = mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat('#16241a', { roughness: 1 }), 0, 0, 0, false, true); scene.add(grass);
  const asphalt = canvasTex(256, 512, (g) => { g.fillStyle = '#2b2c30'; g.fillRect(0, 0, 256, 512); const r = rng(3); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${r() * .06})`; g.fillRect(r() * 256, r() * 512, 2, 2); } g.fillStyle = '#d8c060'; for (let y = 0; y < 512; y += 128) g.fillRect(122, y, 12, 70); g.fillStyle = '#ddd'; g.fillRect(6, 0, 8, 512); g.fillRect(242, 0, 8, 512); });
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(1, 30);
  const road = mesh(new THREE.PlaneGeometry(8, 300).rotateX(-Math.PI / 2), mat('#fff', { map: asphalt, roughness: .85 }), 0, .02, -100); scene.add(road);
  // fence posts and trees
  for (let z = 20; z > -200; z -= 5) for (const sx of [-6.5, 6.5]) scene.add(mesh(box(.15, 1.2, .15), mat('#3a2a1e'), sx, .6, z));
  const r = rng(8);
  for (let i = 0; i < 70; i++) { const s = r() < .5 ? -1 : 1; const t = tree(s * (12 + r() * 40), 20 - r() * 220, .9 + r() * .8, true); scene.add(t); }
  // town limit sign
  const sg = new THREE.Group(); sg.position.set(-5.4, 0, -48); sg.rotation.y = .35; scene.add(sg); R.sign = sg;
  for (const sx of [-1.4, 1.4]) sg.add(mesh(box(.18, 3.4, .18), mat('#555a60', { metalness: .6 }), sx, 1.7, 0));
  const st = signTex([{ text: 'NOW LEAVING', size: 120 }, { text: 'LOWRY FALLS', size: 170 }, { text: 'POP. 8,412', size: 110, color: '#ffdddd' }], { w: 1024, h: 640, bg: '#1d5a32', fg: '#f3f0e0', rust: true });
  sg.add(mesh(box(3.6, 2.2, .08), mat('#fff', { map: st, roughness: .7 }), 0, 3.2, 0));
  // barrier gate
  const bar = new THREE.Group(); bar.position.set(0, 0, -56); scene.add(bar);
  const stripe = canvasTex(512, 64, (g) => { for (let x = 0; x < 512; x += 64) { g.fillStyle = (x / 64) % 2 ? '#d22' : '#eee'; g.fillRect(x, 0, 64, 64); } });
  bar.add(mesh(box(9, .3, .3), mat('#fff', { map: stripe }), 0, 1.2, 0));
  for (const sx of [-4.6, 4.6]) bar.add(mesh(box(.4, 1.4, .4), mat('#333'), sx, .7, 0));
  // floodlights on poles
  R.floods = [];
  for (const [x, z] of [[-6, -54], [6, -54], [-9, -58], [9, -58]]) {
    const p = new THREE.Group(); p.position.set(x, 0, z); scene.add(p);
    p.add(mesh(new THREE.CylinderGeometry(.12, .16, 8, 8), mat('#2a2d33', { metalness: .6 }), 0, 4, 0));
    const head = mesh(rbox(1.4, .9, .5, .1), mat('#1a1c20'), 0, 8, .2); p.add(head);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .7), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); lens.position.set(0, 8, .46); p.add(lens);
    const sp = new THREE.SpotLight('#f4f8ff', 0, 90, .5, .35, 1.2); sp.position.set(x, 8, z + .5); sp.target.position.set(x * .1, 0, -30); scene.add(sp); scene.add(sp.target);
    const gl = glow('#ffffff', 3.5, 0); gl.position.set(x, 8, z + .8); scene.add(gl);
    // light cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(5, 26, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    cone.position.set(x * .55, 5, z + 12); cone.lookAt(new THREE.Vector3(x, 8, z)); cone.rotateX(Math.PI / 2); cone.position.set((x + x * .1) / 2, 4.6, (z + -30) / 2 + 2);
    R.floods.push({ sp, lens, gl, cone });
  }
  // guards
  R.guards = [];
  for (let i = 0; i < 7; i++) { const g = makeChar(GUARD); g.root.position.set(-4.5 + i * 1.5, 0, -52.5 - Math.abs(i - 3) * .3); g.setExpr('stern'); scene.add(g.root); R.guards.push(g); }
  R.boy = makeChar(BOY); R.boy.root.rotation.y = Math.PI; scene.add(R.boy.root);
  R.boyLight = new THREE.PointLight('#ff2020', 2.5, 7, 1.6); scene.add(R.boyLight);
  return R;
}

// ---------------------------------------------------------------- OFFICE
export function folderTex() {
  return canvasTex(2048, 1400, (g, w, h) => {
    g.fillStyle = '#d9b77a'; g.fillRect(0, 0, w, h);
    // pages
    g.fillStyle = '#f4efe2'; g.fillRect(60, 60, 920, 1280); g.fillRect(1068, 60, 920, 1280);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(1018, 0, 12, h);
    // photo (left)
    g.fillStyle = '#556070'; g.fillRect(140, 140, 420, 520);
    g.fillStyle = '#e3a81f'; g.beginPath(); g.roundRect(190, 470, 320, 220, 40); g.fill();
    g.fillStyle = '#f0c094'; g.beginPath(); g.roundRect(240, 250, 220, 210, 40); g.fill();
    g.fillStyle = '#141218'; g.beginPath(); g.roundRect(230, 225, 240, 70, 26); g.fill(); g.fillRect(230, 240, 30, 110); g.fillRect(440, 240, 30, 110);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(300, 345, 22, 28, 0, 0, 7); g.ellipse(400, 345, 22, 28, 0, 0, 7); g.fill();
    g.fillStyle = '#1b1414'; g.beginPath(); g.arc(300, 350, 13, 0, 7); g.arc(400, 350, 13, 0, 7); g.fill();
    g.strokeStyle = '#1b1414'; g.lineWidth = 6; g.beginPath(); g.moveTo(330, 415); g.lineTo(370, 415); g.stroke();
    g.fillStyle = '#ff2a2a'; g.font = '900 64px Mont'; g.textAlign = 'center'; g.fillText('8,412', 350, 210);
    g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(140, 140, 420, 520);
    // text lines
    g.textAlign = 'left'; g.fillStyle = '#222'; g.font = '800 54px Mont';
    g.fillText('SUBJECT 8412', 140, 760);
    g.font = '800 34px Mont'; g.fillStyle = '#333';
    ['STATUS: CONTAINED', 'AGE: 12', 'NUMBER: 8,412 (ALL)', 'MOVEMENT: TOWN LIMITS ONLY'].forEach((s, i) => g.fillText(s, 140, 840 + i * 60));
    g.fillStyle = '#bbb'; for (let i = 0; i < 6; i++) g.fillRect(140, 1110 + i * 36, 700 - (i % 3) * 120, 14);
    // right page
    g.fillStyle = '#bbb'; for (let i = 0; i < 12; i++) g.fillRect(1140, 160 + i * 40, 760 - (i % 4) * 110, 14);
    g.save(); g.translate(1520, 820); g.rotate(-.08);
    g.strokeStyle = '#c8141c'; g.lineWidth = 12; g.strokeRect(-380, -80, 760, 160);
    g.fillStyle = '#c8141c'; g.font = '900 104px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CLASSIFIED', 0, 6);
    g.restore();
    g.save(); g.translate(1520, 1090); g.rotate(-.05);
    g.fillStyle = '#b00d14'; g.font = '900 88px Mont'; g.textAlign = 'center'; g.fillText('NEVER LET', 0, 0); g.fillText('HIM LEAVE.', 0, 100);
    g.strokeStyle = '#b00d14'; g.lineWidth = 9; g.beginPath(); g.moveTo(-300, 140); g.bezierCurveTo(-100, 160, 100, 120, 320, 150); g.stroke();
    g.restore();
  });
}
export function buildOffice() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.fog = new THREE.Fog('#05070a', 8, 30);
  scene.add(new THREE.HemisphereLight('#3a4a60', '#0a0a0a', .9));
  const wallT = plankTex('#24382e', 2); wallT.repeat.set(4, 2);
  const room = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 14), mat('#fff', { map: wallT, side: THREE.BackSide, roughness: .9 })); room.position.y = 3.5; room.receiveShadow = true; scene.add(room);
  const floorT = plankTex('#3a2a1e', 4); floorT.repeat.set(6, 6);
  scene.add(mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), mat('#fff', { map: floorT }), 0, .01, 0, false, true));
  // desk
  const deskT = plankTex('#5a3a22', 7); deskT.repeat.set(2, 1);
  scene.add(mesh(box(5, .2, 2.6), mat('#fff', { map: deskT, roughness: .5 }), 0, 1.6, 0));
  for (const [x, z] of [[-2.3, -1.1], [2.3, -1.1], [-2.3, 1.1], [2.3, 1.1]]) scene.add(mesh(box(.2, 1.6, .2), mat('#3a2414'), x, .8, z));
  // folder
  const ft = folderTex();
  R.folder = mesh(box(2.0, .03, 1.37), [mat('#c9a466'), mat('#c9a466'), mat('#fff', { map: ft, roughness: .8 }), mat('#c9a466'), mat('#c9a466'), mat('#c9a466')], .1, 1.72, .2);
  R.folder.rotation.y = .06; scene.add(R.folder);
  // lamp
  const lamp = new THREE.Group(); lamp.position.set(-1.8, 1.7, -.7); scene.add(lamp);
  lamp.add(mesh(new THREE.CylinderGeometry(.25, .3, .1, 16), mat('#b08d3a', { metalness: .8, roughness: .3 }), 0, .05, 0));
  lamp.add(mesh(new THREE.CylinderGeometry(.04, .04, .9, 8), mat('#b08d3a', { metalness: .8, roughness: .3 }), 0, .5, 0));
  const shade = mesh(new THREE.CylinderGeometry(.18, .5, .35, 20, 1, true), mat('#1f5a32', { side: THREE.DoubleSide, roughness: .4 }), .2, 1.0, .2); shade.rotation.z = -.3; lamp.add(shade);
  const bulbGlow = glow('#ffd690', 1.2, .9); bulbGlow.position.set(.25, .9, .25); lamp.add(bulbGlow);
  R.lamp = new THREE.SpotLight('#ffcf8a', 6, 12, .75, .5, 1.5); R.lamp.position.set(-1.5, 2.6, -.4); R.lamp.target.position.set(.2, 1.7, .3); R.lamp.castShadow = true; R.lamp.shadow.mapSize.set(1024, 1024);
  scene.add(R.lamp, R.lamp.target);
  // misc: wall clock, cabinet, window with blinds, monitor screens
  const ct = canvasTex(256, 256, (g) => { g.fillStyle = '#eee'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#222'; g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.fillStyle = '#222'; g.fillRect(128 + Math.sin(a) * 96 - 3, 128 - Math.cos(a) * 96 - 9, 6, 18); } });
  R.clock = new THREE.Group(); R.clock.position.set(2.5, 4.6, -6.95); scene.add(R.clock);
  R.clock.add(new THREE.Mesh(new THREE.CircleGeometry(.7, 32), mat('#fff', { map: ct })));
  R.clockHand = mesh(box(.04, .55, .02), mat('#c00'), 0, .25, .02); const hp = new THREE.Group(); hp.add(R.clockHand); hp.position.z = .02; R.clock.add(hp); R.clockPivot = hp;
  scene.add(mesh(box(1.4, 3, 1.2), mat('#5a6068', { metalness: .5, roughness: .5 }), -5, 1.5, -5.5));
  const blindT = canvasTex(64, 256, (g) => { for (let y = 0; y < 256; y += 16) { g.fillStyle = '#9ab8e8'; g.fillRect(0, y, 64, 9); g.fillStyle = '#0a0f18'; g.fillRect(0, y + 9, 64, 7); } });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: blindT, color: '#6a88c0' })); win.position.set(-2, 4, -6.95); scene.add(win);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshBasicMaterial({ color: '#2a6a5a', toneMapped: false, map: canvasTex(320, 200, (g) => { g.fillStyle = '#062018'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#2affb0'; g.font = '900 30px Mont'; g.fillText('TRACKING', 20, 50); g.fillStyle = '#ff3030'; g.beginPath(); g.arc(240, 120, 12, 0, 7); g.fill(); g.strokeStyle = '#2affb0'; g.strokeRect(20, 70, 280, 110); }) }));
  mon.position.set(1.7, 2.3, -.9); mon.rotation.y = -.2; scene.add(mon);
  scene.add(mesh(box(1.7, 1.1, .1), mat('#111'), 1.7, 2.3, -.97));
  // red phone
  scene.add(mesh(rbox(.5, .2, .35, .06), mat('#8a1010'), 1.8, 1.8, .8));
  return R;
}

// ---------------------------------------------------------------- BEDROOM
export function buildBedroom() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.add(new THREE.HemisphereLight('#203050', '#050508', .25));
  const wallT = canvasTex(256, 256, (g) => { g.fillStyle = '#1e2a44'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#26365a'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 12, 256); }); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 2);
  const room = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), mat('#fff', { map: wallT, side: THREE.BackSide })); room.position.y = 3; room.receiveShadow = true; scene.add(room);
  const fl = plankTex('#4a3626', 3); fl.repeat.set(4, 4);
  scene.add(mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), mat('#fff', { map: fl }), 0, .01, 0, false, true));
  // bed along x axis, head at -x
  scene.add(mesh(rbox(2.4, .7, 4.6, .1), mat('#5a3a24'), 0, .35, 0));
  scene.add(mesh(rbox(2.2, .4, 4.4, .15), mat('#e8e4dc'), 0, .85, 0));
  scene.add(mesh(rbox(2.4, 1.8, .25, .08), mat('#5a3a24'), 0, .9, -2.35));
  R.pillow = mesh(rbox(1.5, .32, .8, .15), mat('#f4f0f8'), 0, 1.15, -1.7); scene.add(R.pillow);
  const quiltT = canvasTex(256, 256, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#c0523a' : '#e09a3a'; g.fillRect(x * 32, y * 32, 32, 32); } });
  R.blanket = mesh(rbox(2.36, .3, 3.0, .12), mat('#fff', { map: quiltT }), 0, 1.5, .9); scene.add(R.blanket);
  // posters, window with moon
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6), mat('#fff', { map: signTex([{ text: 'SPACE', size: 90 }, { text: '★', size: 120 }], { w: 300, h: 400, bg: '#1c1c3a', fg: '#ffd060' }) })); poster.position.set(-4.95, 3, -1); poster.rotation.y = Math.PI / 2; scene.add(poster);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.2), new THREE.MeshBasicMaterial({ color: '#284880', toneMapped: false })); win.position.set(3, 3.4, -4.95); scene.add(win);
  scene.add(mesh(box(2.2, .12, .2), mat('#ddd'), 3, 3.4, -4.9), mesh(box(.12, 2.4, .2), mat('#ddd'), 3, 3.4, -4.9));
  const moonL = new THREE.DirectionalLight('#7a9ae0', .6); moonL.position.set(3, 6, -8); scene.add(moonL);
  // boy lying in bed
  R.boy = makeChar(BOY); R.boy.root.rotation.x = -Math.PI / 2; R.boy.root.position.set(0, 1.3, .54); scene.add(R.boy.root);
  // number floats above his face (world up)
  R.boy.root.remove(R.boy.num); R.boy.num.position.set(0, 3.0, -2.1); scene.add(R.boy.num);
  R.redLight = new THREE.PointLight('#ff2020', 5, 10, 1.4); R.redLight.position.set(0, 2.8, -1.8);
  R.fill = new THREE.PointLight('#ffd8b0', .5, 4, 1.5); R.fill.position.set(.6, 1.9, -1.4); scene.add(R.fill); scene.add(R.redLight);
  // mom leaning over
  R.mom = makeChar(MOM); R.mom.root.position.set(1.95, 0, -1.5); R.mom.root.rotation.y = -Math.PI / 2; R.mom.num.visible = false; scene.add(R.mom.root);
  R.flash = new THREE.SpotLight('#fff4dc', 5, 14, .45, .5, 1.4); scene.add(R.flash, R.flash.target);
  R.flashGlow = glow('#fff4dc', 1.4, 1); scene.add(R.flashGlow);
  R.torch = mesh(new THREE.CylinderGeometry(.07, .09, .5, 12), mat('#222'), 0, 0, 0); scene.add(R.torch);
  return R;
}

// ---------------------------------------------------------------- UNDERGROUND
export function buildShaft() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.fog = new THREE.FogExp2('#06101e', .035);
  scene.add(new THREE.HemisphereLight('#3a6aa0', '#000', .9));
  const st = stoneTex('#5a6270', 2); st.repeat.set(5, 14);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 60, 40, 1, true), mat('#fff', { map: st, side: THREE.BackSide })); shaft.position.y = -30; shaft.receiveShadow = true; scene.add(shaft);
  // spiral steps
  const steps = new THREE.InstancedMesh(rbox(2.2, .25, 1.0, .05), mat('#4a4e58', { roughness: .8 }), 160);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  R.stepPos = a => new THREE.Vector3(Math.cos(a) * 2.8, -a * .55, Math.sin(a) * 2.8);
  for (let i = 0; i < 160; i++) { const a = i * .32; const p = R.stepPos(a); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); m4.compose(p, q, new THREE.Vector3(1, 1, 1)); steps.setMatrixAt(i, m4); }
  steps.castShadow = steps.receiveShadow = true; scene.add(steps);
  // wall lights going down
  for (let i = 0; i < 14; i++) { const a = i * 1.6; const g = glow('#4ab0ff', 1.6, .9); g.position.set(Math.cos(a) * 3.9, -2 - i * 2.5, Math.sin(a) * 3.9); scene.add(g); }
  const pl = new THREE.PointLight('#4ab0ff', 60, 40, 1.2); pl.position.set(0, -28, 0); scene.add(pl);
  const pl2 = new THREE.PointLight('#6ac0ff', 14, 16, 1.4); pl2.position.set(0, -6, 0); scene.add(pl2);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#6ad0ff', toneMapped: false })); bottom.position.y = -55; scene.add(bottom);
  const bg = glow('#6ad0ff', 26, .8); bg.position.y = -40; bg.material.fog = false; scene.add(bg);
  R.boy = makeChar(BOY); scene.add(R.boy.root);
  R.mom = makeChar({ ...MOM, hood: true }); R.mom.num.visible = false; scene.add(R.mom.root);
  R.boyLight = new THREE.PointLight('#ff2020', 5, 7, 1.5); scene.add(R.boyLight);
  return R;
}

export function buildHall() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.fog = new THREE.FogExp2('#040b18', .018);
  R.hemi = new THREE.HemisphereLight('#2a5aa0', '#020408', .5); scene.add(R.hemi);
  scene.add(skyDome(skyTex([[0, '#01030a'], [.5, '#05122a'], [1, '#01030a']]), 300));
  // floor
  const ft = canvasTex(256, 256, (g) => { g.fillStyle = '#0b1220'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#1d3a66'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); g.strokeStyle = '#13243f'; g.lineWidth = 1; g.strokeRect(64, 64, 128, 128); });
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(80, 80);
  R.floor = mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat('#fff', { map: ft, roughness: .35, metalness: .6 }), 0, 0, 0, false, true); scene.add(R.floor);
  // pods (instanced)
  const N = 44, SP = 3.2;
  const coords = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = (i - N / 2 + .5) * SP, z = (j - N / 2 + .5) * SP;
    if (Math.hypot(x, z) < 9) continue; // clearing for the core
    if (Math.abs(x) < 6 && z > 0 && z < 30) continue; // open aisle where the scene plays
    if (Math.abs(z - 40) < 2.2 && Math.abs(x) < 6.6) continue; // room for the close-up pods
    coords.push([x, z]);
  }
  R.coords = coords; const n = coords.length; R.podCount = n;
  const glassGeo = new THREE.CapsuleGeometry(.95, 2.2, 6, 16);
  R.glass = new THREE.InstancedMesh(glassGeo, new THREE.MeshStandardMaterial({ color: '#9fd8ff', transparent: true, opacity: .22, roughness: .05, metalness: .2, emissive: '#1a4a7a', emissiveIntensity: .6, depthWrite: false }), n);
  R.base = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.05, 1.15, .35, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), n);
  R.cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(.75, 1.0, .3, 20), mat('#2a3242', { metalness: .7, roughness: .3 }), n);
  R.bodies = new THREE.InstancedMesh(rbox(.9, 1.9, .5, .15), mat('#ffffff'), n);
  R.heads = new THREE.InstancedMesh(rbox(.72, .66, .66, .18), mat('#ffffff'), n);
  const m4 = new THREE.Matrix4(); const col = new THREE.Color(); const r = rng(5);
  const shirts = ['#7a8b99', '#9b6b5a', '#5f7d6a', '#8c7a9e', '#b09060', '#6a7fa0', '#a07070', '#e3e0d8', '#1b1e26'];
  const skins = ['#f2c49b', '#e0a983', '#c78d65', '#8d5a3b', '#f5d0b0'];
  coords.forEach(([x, z], k) => {
    m4.makeTranslation(x, 1.95, z); R.glass.setMatrixAt(k, m4);
    m4.makeTranslation(x, .17, z); R.base.setMatrixAt(k, m4); R.base.setColorAt(k, col.set('#3aa8ff'));
    m4.makeTranslation(x, 3.85, z); R.cap.setMatrixAt(k, m4);
    m4.makeTranslation(x, 1.45, z); R.bodies.setMatrixAt(k, m4); R.bodies.setColorAt(k, col.set(shirts[Math.floor(r() * shirts.length)]));
    m4.makeTranslation(x, 2.85, z); R.heads.setMatrixAt(k, m4); R.heads.setColorAt(k, col.set(skins[Math.floor(r() * skins.length)]));
  });
  scene.add(R.bodies, R.heads, R.base, R.cap, R.glass);
  // floor cables: radial glowing strips toward the core
  R.cables = [];
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.18, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a90ff', transparent: true, opacity: .8, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.geometry.translate(0, 0, -45 - 6); m.rotation.y = a; m.position.y = .02; scene.add(m); R.cables.push(m);
  }
  // core
  const core = new THREE.Group(); scene.add(core); R.core = core;
  R.coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 60, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#7ad8ff', transparent: true, opacity: .35, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }));
  R.coreBeam.position.y = 30; core.add(R.coreBeam);
  R.coreInner = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 60, 16), new THREE.MeshBasicMaterial({ color: '#bfefff', toneMapped: false })); R.coreInner.position.y = 30; core.add(R.coreInner);
  R.rings = [];
  for (let i = 0; i < 4; i++) { const ring = mesh(new THREE.TorusGeometry(3.2 + i * .7, .12, 8, 64), new THREE.MeshBasicMaterial({ color: '#4ab8ff', toneMapped: false }), 0, 3 + i * 2.6, 0, false, false); ring.rotation.x = Math.PI / 2; core.add(ring); R.rings.push(ring); }
  core.add(mesh(new THREE.CylinderGeometry(4.5, 5, 1, 32), mat('#1a2232', { metalness: .8, roughness: .3 }), 0, .5, 0));
  R.coreLight = new THREE.PointLight('#5ac0ff', 400, 60, 1.3); R.coreLight.position.y = 6; scene.add(R.coreLight);
  R.coreGlow = glow('#6ad0ff', 22, .7); R.coreGlow.position.y = 6; scene.add(R.coreGlow);
  // the empty pod made for him
  const ep = new THREE.Group(); ep.position.set(0, 1, 6.2); scene.add(ep); R.emptyPod = ep;
  ep.add(mesh(new THREE.CylinderGeometry(1.1, 1.2, .4, 24), mat('#2a3242', { metalness: .7, roughness: .3 }), 0, -.8, 0));
  const back = new THREE.Mesh(new THREE.CapsuleGeometry(.95, 1.9, 6, 16, ), new THREE.MeshStandardMaterial({ color: '#9fd8ff', transparent: true, opacity: .25, emissive: '#2a6aa0', emissiveIntensity: .8, side: THREE.DoubleSide, depthWrite: false }));
  back.position.y = 1.0; ep.add(back);
  R.emptyRing = mesh(new THREE.TorusGeometry(1.05, .07, 8, 32), new THREE.MeshBasicMaterial({ color: '#ff3030', toneMapped: false }), 0, -.55, 0, false, false); R.emptyRing.rotation.x = Math.PI / 2; ep.add(R.emptyRing);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .55), new THREE.MeshBasicMaterial({ map: numberTex('8412', '#ff2a2a'), transparent: true, toneMapped: false, depthWrite: false }));
  label.position.set(0, 3.05, .2); ep.add(label); R.emptyLabel = label;
  // a few cables hanging into the empty pod
  for (let i = 0; i < 5; i++) { const c = mesh(new THREE.CylinderGeometry(.04, .04, 3, 6), mat('#111', { emissive: '#2a80ff', emissiveIntensity: 1 }), -.4 + i * .2, 3.4, -.3, false, false); c.rotation.z = (i - 2) * .12; ep.add(c); }
  // walkway platform at the edge (boy viewpoint)
  const plat = new THREE.Group(); plat.position.set(0, 7, 58); scene.add(plat); R.platform = plat;
  plat.add(mesh(box(14, .4, 6), mat('#1a2232', { metalness: .6, roughness: .4 }), 0, -.2, 0));
  for (let x = -7; x <= 7; x += 1) plat.add(mesh(box(.08, 1.2, .08), mat('#3a4558', { metalness: .7 }), x, .6, -3));
  plat.add(mesh(box(14, .1, .1), mat('#3a4558', { metalness: .7 }), 0, 1.2, -3));
  plat.add(mesh(box(14, .06, .06), new THREE.MeshBasicMaterial({ color: '#3aa8ff', toneMapped: false }), 0, .02, -2.95));
  // steam
  R.steam = [];
  const smT = smokeTex();
  for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smT, transparent: true, opacity: .35, depthWrite: false, color: '#8ac8ff' })); const rr = rng(i + 100); s.position.set((rr() - .5) * 60, .8 + rr() * 1.5, (rr() - .5) * 60 + 20); s.scale.setScalar(6 + rr() * 6); s.userData = { x: s.position.x, z: s.position.z, sp: .3 + rr() * .5 }; scene.add(s); R.steam.push(s); }
  // characters
  R.boy = makeChar(BOY); scene.add(R.boy.root);
  R.mom = makeChar({ ...MOM, hood: true }); R.mom.num.visible = false; scene.add(R.mom.root);
  R.boyLight = new THREE.PointLight('#ff2020', 8, 8, 1.5); scene.add(R.boyLight);
  // special pods with full characters for close-ups (near the platform)
  R.special = [];
  [[BAKER, -4], [TEACHER, 0], [GUARD, 4]].forEach(([cfg, x]) => {
    const g = new THREE.Group(); g.position.set(x, 0, 40); scene.add(g);
    const ch = makeChar({ ...cfg }); ch.num.visible = false; ch.setExpr('sleep'); ch.pose({ armL: 0, armR: 0, pitch: .12 }); ch.root.position.y = .35; g.add(ch.root);
    g.add(mesh(new THREE.CylinderGeometry(1.05, 1.15, .35, 20), new THREE.MeshBasicMaterial({ color: '#3aa8ff', toneMapped: false }), 0, .17, 0));
    g.add(mesh(new THREE.CylinderGeometry(.85, 1.1, .3, 20), mat('#2a3242', { metalness: .7, roughness: .3 }), 0, 3.95, 0));
    const gl = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 2.3, 6, 20), new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: .2, roughness: .02, metalness: .3, emissive: '#1a4a7a', emissiveIntensity: .5, depthWrite: false }));
    gl.position.y = 2.0; g.add(gl);
    const cable = mesh(new THREE.CylinderGeometry(.05, .05, 1.2, 6), mat('#111', { emissive: '#2a80ff', emissiveIntensity: 1.5 }), 0, 3.4, 0); g.add(cable);
    const pl = new THREE.PointLight('#5ab8ff', 4, 5, 1.5); pl.position.set(0, 2.2, 1.4); g.add(pl);
    R.special.push({ g, ch, pl });
  });
  // hologram warning panel
  R.holo = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.2), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
  R.holo.position.set(0, 9, 14); R.holo.visible = false; scene.add(R.holo);
  R.alarmLights = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#ff1010', 0, 40, 1.2); l.position.set(Math.cos(i) * 14, 8, Math.sin(i) * 14 + 10); scene.add(l); R.alarmLights.push(l); }
  return R;
}

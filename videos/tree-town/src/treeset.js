import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, glowSpriteTex, rng, skyTex, smokeTex, plankTex } from './lib.js';

const gcache = {};
export function glow(color, size, opacity = 1) {
  gcache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gcache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
const cloudTex = (() => { const r = rng(5); return canvasTex(256, 256, (g) => { for (let i = 0; i < 26; i++) { const x = 128 + (r() - .5) * 150, y = 128 + (r() - .5) * 90, rad = 30 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); } }); })();
function cloudSprite(size, color = '#ffffff', op = .9) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color, transparent: true, opacity: op, depthWrite: false })); s.scale.set(size, size * .6, 1); return s; }
function barkTex() { const r = rng(2); const t = canvasTex(256, 512, (g) => { g.fillStyle = '#6a4a32'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${40 + r() * 30},${26 + r() * 20},${16 + r() * 12},.6)`; g.fillRect(r() * 256, 0, 3 + r() * 8, 512); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ---------------------------------------------------------------- the tree town above the clouds
export function buildCanopy() {
  const scene = new THREE.Scene(); const R = { scene };
  R.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex([[0, '#2a7ad8'], [.42, '#8fd0ff'], [.5, '#ffe8c8'], [.56, '#cfe6ff'], [1, '#9ab8d8']]), side: THREE.BackSide, fog: false })); scene.add(R.sky);
  scene.fog = new THREE.Fog('#d8ecff', 260, 1000);
  R.hemi = new THREE.HemisphereLight('#e8f4ff', '#6a8a5a', 1.4); scene.add(R.hemi);
  R.sun = new THREE.DirectionalLight('#fff0d8', 3.0); R.sun.position.set(80, 160, 60); R.sun.castShadow = true; R.sun.shadow.mapSize.set(4096, 4096); const c = R.sun.shadow.camera; c.left = c.bottom = -90; c.right = c.top = 90; c.near = 10; c.far = 400; R.sun.shadow.bias = -.0004; R.sun.shadow.normalBias = .04; scene.add(R.sun, R.sun.target); R.sun.target.position.set(0, 70, 0);
  // sea of clouds
  const sea = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 1, emissive: '#c8d8f0', emissiveIntensity: .15 })); sea.position.y = 30; scene.add(sea); R.sea = sea;
  R.clouds = []; { const r = rng(9); for (let i = 0; i < 90; i++) { const a = r() * Math.PI * 2, d = 20 + r() * 380; const s = cloudSprite(40 + r() * 80); s.position.set(Math.cos(a) * d, 32 + r() * 10, Math.sin(a) * d); R.clouds.push(s); scene.add(s); } }
  // trunk + branches
  const bt = barkTex(); bt.repeat.set(3, 4); const bark = mat('#fff', { map: bt, roughness: .95 });
  R.trunk = mesh(new THREE.CylinderGeometry(7, 11, 140, 24), bark, 0, 30, 0); scene.add(R.trunk);
  R.leafMats = []; R.platforms = [];
  const r = rng(21); const houseCols = ['#e76f51', '#f4a261', '#e9c46a', '#2a9d8f', '#8ecae6', '#cdb4db', '#ffafcc'];
  const leafGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + r() * .2, h = 52 + (i % 4) * 14 + r() * 4, len = 26 + r() * 14;
    const tip = new THREE.Vector3(Math.cos(a) * len, h + 8 + r() * 6, Math.sin(a) * len);
    const base = new THREE.Vector3(Math.cos(a) * 6, h, Math.sin(a) * 6);
    const dir = tip.clone().sub(base); const L = dir.length();
    const br = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.6, L, 10), bark); br.position.copy(base.clone().add(tip).multiplyScalar(.5)); br.quaternion.setFromUnitVectors(v(0, 1, 0), dir.clone().normalize()); br.castShadow = br.receiveShadow = true; scene.add(br);
    // platform + treehouse at ~70% along the branch
    const p = base.clone().lerp(tip, .72); p.y += 1.4;
    const plat = new THREE.Group(); plat.position.copy(p); plat.rotation.y = -a; scene.add(plat);
    plat.add(mesh(new THREE.CylinderGeometry(6.5, 6.5, .5, 24), mat('#a07850'), 0, 0, 0));
    for (let k = 0; k < 14; k++) { const ang = k / 14 * Math.PI * 2; plat.add(mesh(box(.15, 1.1, .15), mat('#7a5530'), Math.cos(ang) * 6.3, .8, Math.sin(ang) * 6.3)); }
    plat.add(mesh(new THREE.TorusGeometry(6.3, .08, 6, 40).rotateX(Math.PI / 2), mat('#7a5530'), 0, 1.3, 0));
    const hc = houseCols[i % houseCols.length];
    const house = new THREE.Group(); house.position.set(-2.2, .25, 0); house.rotation.y = Math.PI / 2; house.scale.setScalar(.95); plat.add(house);
    house.add(mesh(rbox(5, 3.6, 4.4, .2), mat(hc), 0, 1.8, 0));
    const roof = new THREE.ConeGeometry(4.1, 2.6, 4); roof.rotateY(Math.PI / 4); house.add(mesh(roof, mat(['#5a3a2a', '#3a5a3a', '#7a3a2a'][i % 3]), 0, 4.9, 0));
    house.add(mesh(box(1.1, 1.9, .1), mat('#4a3020'), 0, .95, 2.22)); for (const x of [-1.5, 1.5]) house.add(mesh(box(.9, .9, .1), mat('#ffe8a8', { emissive: '#ffc860', emissiveIntensity: .4 }), x, 2.2, 2.22, false, false));
    const lan = glow('#ffcf7a', 1.6, .8); lan.position.set(2.8, 3.4, 2.6); house.add(lan);
    R.platforms.push({ group: plat, pos: p, a, house, i });
    // leaf clusters around the branch tip
    const lm = new THREE.MeshStandardMaterial({ color: '#4caf50', roughness: .9 }); R.leafMats.push(lm);
    const leaves = []; for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(leafGeo, lm); l.position.copy(tip).add(v((r() - .5) * 8, 7 + r() * 7, (r() - .5) * 8)); l.scale.setScalar(3 + r() * 2.5); l.castShadow = true; scene.add(l); leaves.push(l); } R.platforms[R.platforms.length - 1].leaves = leaves; R.platforms[R.platforms.length - 1].branch = br;
  }
  // crown
  const crownM = new THREE.MeshStandardMaterial({ color: '#43a047', roughness: .9 }); R.leafMats.push(crownM);
  for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = r() * 16; const l = new THREE.Mesh(leafGeo, crownM); l.position.set(Math.cos(a) * d, 112 + r() * 18, Math.sin(a) * d); l.scale.setScalar(6 + r() * 5); l.castShadow = true; scene.add(l); }
  // rope bridges between neighbouring platforms
  const plankI = new THREE.InstancedMesh(box(1.6, .15, .5), mat('#b08850'), 2400); let pi = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  R.bridges = [];
  for (let i = 0; i < R.platforms.length; i++) {
    const A = R.platforms[i].pos, B = R.platforms[(i + 1) % R.platforms.length].pos; if (Math.abs(A.y - B.y) > 18) continue;
    const pts = []; for (let k = 0; k <= 40; k++) { const t = k / 40; const p = A.clone().lerp(B, t); p.y -= Math.sin(Math.PI * t) * 3.5; pts.push(p); }
    R.bridges.push(pts);
    for (let k = 0; k < 40 && pi < 2400; k++) { const p = pts[k], n = pts[k + 1]; const d = n.clone().sub(p); q.setFromUnitVectors(v(0, 0, 1), d.clone().normalize()); m4.compose(p.clone().lerp(n, .5), q, v(1, 1, 1)); plankI.setMatrixAt(pi++, m4); }
    for (const off of [-.8, .8]) { const side = pts.map(p => { const o = v(0, 1.2, 0); const d = B.clone().sub(A).normalize(); const perp = v(-d.z, 0, d.x).multiplyScalar(off); return p.clone().add(o).add(perp); }); scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(side), new THREE.LineBasicMaterial({ color: '#5a4026' }))); }
  }
  plankI.count = pi; plankI.castShadow = true; scene.add(plankI);
  // zipline between platform 0 and 5
  R.zipA = R.platforms[0].pos.clone().add(v(0, 7, 0)); R.zipB = R.platforms[5].pos.clone().add(v(0, 3, 0));
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([R.zipA, R.zipB]), new THREE.LineBasicMaterial({ color: '#333' })));
  // the bakery (platform 3) gets its own sign
  const bk = R.platforms[3].house; const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, .9), mat('#fff', { map: canvasTex(512, 116, (g) => { g.fillStyle = '#7a3a2a'; g.fillRect(0, 0, 512, 116); g.fillStyle = '#ffe8c0'; g.font = '900 72px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAKERY', 256, 62); }) })); sign.position.set(0, 3.3, 2.25); bk.add(sign);
  // falling leaves
  R.fall = []; for (let i = 0; i < 80; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(.8, .5), new THREE.MeshStandardMaterial({ color: '#8a6a2a', side: THREE.DoubleSide })); s.visible = false; scene.add(s); R.fall.push({ m: s, x: (r() - .5) * 80, z: (r() - .5) * 80, y0: 60 + r() * 50, sp: 2 + r() * 3, ph: r() * 6 }); }
  // rain
  const RN = 1800; const rp = new Float32Array(RN * 3); for (let i = 0; i < RN; i++) { rp[i * 3] = (r() - .5) * 120; rp[i * 3 + 1] = r() * 120; rp[i * 3 + 2] = (r() - .5) * 120; }
  R.rainGeo = new THREE.BufferGeometry(); R.rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3)); R.rainBase = rp.slice();
  R.rain = new THREE.Points(R.rainGeo, new THREE.PointsMaterial({ color: '#cfe8ff', size: 1.0, transparent: true, opacity: .8, depthWrite: false })); R.rain.visible = false; scene.add(R.rain);
  R.update = (t, rain = 0) => {
    R.clouds.forEach((s, i) => { s.position.x += Math.sin(t * .05 + i) * .02; });
    if (rain > 0) { R.rain.visible = true; const pos = R.rainGeo.attributes.position; for (let i = 0; i < RN; i++) { pos.setY(i, 140 - ((R.rainBase[i * 3 + 1] + t * 60) % 120)); } pos.needsUpdate = true; R.rain.material.opacity = .8 * rain; } else R.rain.visible = false;
  };
  R.setHealth = (h) => { R.leafMats.forEach(m => m.color.set('#8a6a2a').lerp(new THREE.Color('#4caf50'), h)); };
  return R;
}

// ---------------------------------------------------------------- descent: a rope in the fog
export function buildDescent() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.background = new THREE.Color('#1a2230'); scene.fog = new THREE.FogExp2('#3a4658', .045);
  R.hemi = new THREE.HemisphereLight('#8aa0c8', '#101418', .8); scene.add(R.hemi);
  R.rope = mesh(new THREE.CylinderGeometry(.06, .06, 400, 6), mat('#c8a878'), 0, -100, 0); scene.add(R.rope);
  R.mist = []; const r = rng(3); const st = smokeTex();
  for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, opacity: .5, depthWrite: false, color: '#9aa8c0' })); s.position.set((r() - .5) * 30, -300 + r() * 400, (r() - .5) * 30); s.scale.setScalar(10 + r() * 14); scene.add(s); R.mist.push(s); }
  R.moon = glow('#c8d8ff', 40, .4); R.moon.position.set(-30, 120, -60); scene.add(R.moon);
  R.trunk = mesh(new THREE.CylinderGeometry(10, 12, 600, 24), mat('#4a3424', { roughness: 1 }), -16, -100, -10); scene.add(R.trunk);
  return R;
}

// ---------------------------------------------------------------- the soil inside the pot
export function buildPotFloor() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.background = new THREE.Color('#d8c8b0'); scene.fog = new THREE.Fog('#d8c8b8', 40, 260);
  R.hemi = new THREE.HemisphereLight('#fff4e0', '#6a5040', 1.3); scene.add(R.hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.2); sun.position.set(60, 120, 40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -80; c.right = c.top = 80; scene.add(sun, sun.target);
  const soil = canvasTex(512, 512, (g) => { g.fillStyle = '#7a5638'; g.fillRect(0, 0, 512, 512); const r = rng(4); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${70 + r() * 60},${45 + r() * 35},${25 + r() * 25},.7)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 4, 2 + r() * 4); } g.strokeStyle = 'rgba(40,24,12,.8)'; g.lineWidth = 4; for (let i = 0; i < 30; i++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - .5) * 80; y += (r() - .5) * 80; g.lineTo(x, y); } g.stroke(); } });
  soil.wrapS = soil.wrapT = THREE.RepeatWrapping; soil.repeat.set(12, 12);
  scene.add(mesh(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2), mat('#fff', { map: soil, roughness: 1 }), 0, 0, 0, false, true));
  // the trunk rising out of the soil
  scene.add(mesh(new THREE.CylinderGeometry(9, 14, 200, 24), mat('#5a4030', { roughness: 1 }), 0, 100, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; const rt = mesh(new THREE.CylinderGeometry(1.5, 4, 22, 8), mat('#5a4030'), Math.cos(a) * 16, 1, Math.sin(a) * 16); rt.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3); scene.add(rt); }
  // perlite: giant white rocks
  const r = rng(6); for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = 20 + r() * 120; const p = mesh(new THREE.DodecahedronGeometry(1.5 + r() * 3, 0), mat('#f4f2ec', { roughness: .8 }), Math.cos(a) * d, 1, Math.sin(a) * d); p.rotation.set(r() * 3, r() * 3, 0); scene.add(p); }
  // the curved wall of the pot
  const terra = canvasTex(512, 256, (g) => { g.fillStyle = '#c4683e'; g.fillRect(0, 0, 512, 256); const rr = rng(8); for (let i = 0; i < 800; i++) { g.fillStyle = `rgba(${170 + rr() * 50},${80 + rr() * 30},${50 + rr() * 20},.5)`; g.fillRect(rr() * 512, rr() * 256, 3, 3); } });
  terra.wrapS = THREE.RepeatWrapping; terra.repeat.set(10, 1);
  R.wall = new THREE.Mesh(new THREE.CylinderGeometry(150, 140, 70, 64, 1, true), mat('#fff', { map: terra, side: THREE.BackSide, roughness: .9 })); R.wall.position.y = 35; scene.add(R.wall);
  scene.add(mesh(new THREE.TorusGeometry(150, 3, 10, 64).rotateX(Math.PI / 2), mat('#d0784a'), 0, 70, 0));
  R.dust = []; for (let i = 0; i < 20; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, opacity: .3, depthWrite: false, color: '#e8dcc8' })); s.position.set((r() - .5) * 200, 20 + r() * 40, (r() - .5) * 200); s.scale.setScalar(30 + r() * 30); scene.add(s); R.dust.push(s); }
  return R;
}

// ---------------------------------------------------------------- the giant kitchen seen from the rim of the pot
// scale: 1 metre = 600 units. The pot rim is at y = 0 under Kai's feet.
export function buildKitchen() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.background = new THREE.Color('#f4efe6');
  R.hemi = new THREE.HemisphereLight('#fff8ee', '#b8a890', 1.5); scene.add(R.hemi);
  R.sun = new THREE.DirectionalLight('#fff3dc', 2.6); R.sun.position.set(-1200, 1600, -2400); R.sun.castShadow = true; R.sun.shadow.mapSize.set(2048, 2048); const c = R.sun.shadow.camera; c.left = c.bottom = -1200; c.right = c.top = 1200; c.near = 100; c.far = 6000; scene.add(R.sun, R.sun.target);
  const M = 600; const counterY = -90;   // pot is ~15 cm tall
  // pot (outside + rim) under Kai
  const terra = mat('#c4683e', { roughness: .9 });
  scene.add(mesh(new THREE.CylinderGeometry(62, 52, 90, 48, 1, true), terra, 0, -45, 0));
  R.rim = mesh(new THREE.TorusGeometry(60, 4, 12, 64).rotateX(Math.PI / 2), mat('#d0784a'), 0, 0, 0); scene.add(R.rim);
  scene.add(mesh(new THREE.CircleGeometry(58, 48).rotateX(-Math.PI / 2), mat('#6a4a30'), 0, -3, 0));
  const label = new THREE.Mesh(new THREE.PlaneGeometry(70, 26), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(1024, 380, (g) => { g.fillStyle = '#2a2a6a'; g.font = '900 120px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.rotate(-.04); g.fillText("EMMA'S PLANT", 512, 130); g.font = '800 74px Mont'; g.fillStyle = '#c0392b'; g.fillText('DO NOT FORGET', 520, 250); g.fillText('TO WATER!', 520, 330); g.restore(); }) }));
  label.position.set(0, -40, -58.5); label.rotation.y = Math.PI; scene.add(label); R.label = label;
  scene.add(mesh(new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2), mat('#d8c0a0', { roughness: .8 }), 0, counterY - 40 - .86 * M, 0, false, true));
  scene.add(mesh(new THREE.CylinderGeometry(8, 12, 300, 16), mat('#5a4030'), 0, 120, 0)); // stem
  // counter
  const ct = canvasTex(512, 512, (g) => { g.fillStyle = '#e8e2d8'; g.fillRect(0, 0, 512, 512); const r = rng(3); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(160,150,140,${r() * .3})`; g.fillRect(r() * 512, r() * 512, 3, 3); } }); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(6, 2);
  scene.add(mesh(box(4 * M, 40, .7 * M), mat('#fff', { map: ct, roughness: .4 }), 0, counterY - 20, -60));
  scene.add(mesh(box(4 * M, .86 * M, .65 * M), mat('#7fb0c8'), 0, counterY - 40 - .43 * M, -40));
  // back wall + window with daylight
  const wallM = mat('#f2e8d8'); scene.add(mesh(box(6 * M, 3 * M, 20), wallM, 0, counterY + .6 * M, -.5 * M));
  R.win = new THREE.Mesh(new THREE.PlaneGeometry(1.2 * M, 1.0 * M), new THREE.MeshBasicMaterial({ map: canvasTex(512, 420, (g) => { const gr = g.createLinearGradient(0, 0, 0, 420); gr.addColorStop(0, '#7ec8ff'); gr.addColorStop(1, '#dff2ff'); g.fillStyle = gr; g.fillRect(0, 0, 512, 420); g.fillStyle = '#7ac070'; g.beginPath(); g.ellipse(120, 400, 180, 90, 0, 0, 7); g.ellipse(420, 410, 200, 100, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(250, 0, 12, 420); g.fillRect(0, 205, 512, 12); }), toneMapped: false }));
  R.win.position.set(-.5 * M, counterY + .75 * M, -.5 * M + 11); scene.add(R.win);
  scene.add(mesh(box(1.3 * M, 30, 40), mat('#ffffff'), -.5 * M, counterY + .23 * M, -.5 * M + 20));
  // giant teacup + kettle
  const cup = new THREE.Group(); cup.position.set(260, counterY, -80); scene.add(cup);
  cup.add(mesh(new THREE.CylinderGeometry(48, 36, 70, 32, 1, true), mat('#ffffff', { side: THREE.DoubleSide, roughness: .2 }), 0, 35, 0));
  cup.add(mesh(new THREE.CylinderGeometry(45, 45, 2, 32), mat('#9a5a2a', { roughness: .1 }), 0, 60, 0));
  cup.add(mesh(new THREE.TorusGeometry(18, 5, 10, 24), mat('#ffffff'), 52, 38, 0));
  cup.add(mesh(new THREE.CylinderGeometry(80, 80, 4, 32), mat('#ffffff'), 0, 2, 0));
  R.steam = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, opacity: .35, depthWrite: false })); s.scale.setScalar(50); cup.add(s); R.steam.push(s); }
  const kettle = new THREE.Group(); kettle.position.set(-420, counterY, -140); scene.add(kettle);
  kettle.add(mesh(new THREE.SphereGeometry(110, 24, 16), mat('#d84a4a', { metalness: .3, roughness: .3 }), 0, 100, 0)); kettle.add(mesh(new THREE.CylinderGeometry(14, 24, 120, 12), mat('#d84a4a'), 120, 120, 0).rotateZ(-.8)); kettle.add(mesh(new THREE.TorusGeometry(70, 10, 10, 24, Math.PI), mat('#333'), 0, 200, 0));
  // cabinets
  for (let i = 0; i < 3; i++) scene.add(mesh(box(.6 * M, .7 * M, .35 * M), mat('#a8cce0'), (i - 1) * .7 * M + .9 * M, counterY + 1.2 * M, -.35 * M));
  // the giant girl (built in main.js with makeChar, scaled up)
  // the watering can
  R.can = new THREE.Group(); scene.add(R.can); R.can.visible = false;
  R.can.add(mesh(new THREE.CylinderGeometry(90, 100, 180, 24), mat('#3aa86a', { metalness: .2, roughness: .4 }), 0, 0, 0)); const spout = mesh(new THREE.CylinderGeometry(10, 18, 260, 12), mat('#3aa86a'), 150, 60, 0); spout.rotation.z = -1.0; R.can.add(spout);
  R.pour = []; for (let i = 0; i < 300; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(2.5, 6, 4), new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: .8 })); d.visible = false; scene.add(d); R.pour.push(d); }
  return R;
}
function v(x, y, z) { return new THREE.Vector3(x, y, z); }

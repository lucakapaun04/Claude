import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, glowSpriteTex, rng, smokeTex, skyTex } from './lib.js';

const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .55, clearcoat: .3, clearcoatRoughness: .4, ...o });
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the walking tree
const eyeTex = (closed, wink) => canvasTex(256, 128, (g) => {
  const eye = (x, shut) => {
    if (shut) { g.strokeStyle = '#2a1a0e'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(x, 58, 26, .15 * Math.PI, .85 * Math.PI); g.stroke(); return; }
    g.fillStyle = '#fffbe8'; g.beginPath(); g.ellipse(x, 64, 34, 40, 0, 0, 7); g.fill(); g.strokeStyle = '#3a2412'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#2a7a3a'; g.beginPath(); g.arc(x, 70, 22, 0, 7); g.fill(); g.fillStyle = '#0a0a06'; g.beginPath(); g.arc(x, 70, 12, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 8, 60, 8, 0, 7); g.fill(); g.beginPath(); g.arc(x + 7, 78, 3.5, 0, 7); g.fill();
  };
  eye(70, closed); eye(186, closed || wink);
  g.strokeStyle = '#3a2412'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(36, 18); g.lineTo(100, 26); g.moveTo(220, 18); g.lineTo(156, 26); g.stroke();
});
const EYES = { open: null, closed: null, wink: null };
export function makeTree(o = {}) {
  const c = { size: 1, crown: '#4caf50', crown2: '#66bb6a', bark: '#7a5232', seed: 1, face: true, ...o };
  const r = rng(c.seed * 97 + 5);
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const barkM = P(c.bark, { roughness: .8, clearcoat: .1 });
  // legs: four roots that can lift and step
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const hip = new THREE.Group(); hip.position.set(Math.cos(a) * .55, 1.3, Math.sin(a) * .55); hip.rotation.y = -a; body.add(hip);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(.22, .32, 1.3, 8), barkM); upper.position.set(.45, -.45, 0); upper.rotation.z = -1.0; upper.castShadow = true; hip.add(upper);
    const knee = new THREE.Group(); knee.position.set(.95, -.85, 0); hip.add(knee);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(.14, .22, 1.0, 8), barkM); lower.position.set(.18, -.4, 0); lower.rotation.z = -.4; lower.castShadow = true; knee.add(lower);
    legs.push({ hip, a });
  }
  // trunk
  const trunk = new THREE.Group(); trunk.position.y = 1.3; body.add(trunk);
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(.62, .85, 4.2, 14), barkM); tr.position.y = 2.1; tr.castShadow = true; tr.receiveShadow = true; trunk.add(tr);
  for (let i = 0; i < 2; i++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.12, .22, 1.8, 8), barkM); br.position.set(i ? .75 : -.75, 3.1 + i * .4, 0); br.rotation.z = i ? -.9 : .9; br.castShadow = true; trunk.add(br); }
  // face on the trunk
  let face = null;
  if (c.face) {
    EYES.open ||= eyeTex(false); EYES.closed ||= eyeTex(true); EYES.wink ||= eyeTex(false, true);
    face = new THREE.Mesh(new THREE.CylinderGeometry(.735, .735, .7, 20, 1, true, -.95, 1.9), new THREE.MeshStandardMaterial({ map: EYES.open, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    face.position.y = 2.6; trunk.add(face);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(.16, .045, 8, 16, Math.PI), P('#3a2412')); mouth.position.set(0, 2.15, .8); mouth.rotation.z = Math.PI; trunk.add(mouth); face.userData.mouth = mouth;
  }
  // crown
  const crown = new THREE.Group(); crown.position.y = 4.4; trunk.add(crown);
  const cm = P(c.crown, { roughness: .7, clearcoat: .15 }), cm2 = P(c.crown2, { roughness: .7, clearcoat: .15 });
  const g = new THREE.IcosahedronGeometry(1, 1);
  [[0, 1.4, 0, 2.2], [-1.4, .8, .3, 1.6], [1.4, .9, -.2, 1.7], [.2, .7, 1.2, 1.5], [-.3, .8, -1.3, 1.6], [.4, 2.6, .1, 1.5]].forEach(([x, y, z, s], i) => { const l = new THREE.Mesh(g, i % 2 ? cm2 : cm); l.position.set(x, y, z); l.scale.setScalar(s * (.9 + r() * .2)); l.rotation.set(r() * 3, r() * 3, 0); l.castShadow = true; crown.add(l); });
  root.scale.setScalar(c.size);
  const api = {
    root, body, trunk, crown, legs, face, cfg: c, leafMats: [cm, cm2],
    eyes(state) { if (!face) return; face.material.map = EYES[state] || EYES.open; face.material.needsUpdate = true; },
    pose(p = {}) {
      const t = p.t || 0, s = c.seed;
      legs.forEach((L, i) => { const ph = (p.walk || 0) + i * Math.PI / 2 * (i % 2 ? 1 : -1) + (i > 1 ? Math.PI : 0); const lift = p.walk ? Math.max(0, Math.sin(ph)) * .5 : 0; L.hip.rotation.z = (p.walk ? -lift : 0) + (p.lift || 0); L.hip.position.y = 1.3 + (p.legsY || 0); });
      body.position.y = (p.walk ? Math.abs(Math.cos(p.walk)) * .25 : 0) + (p.y || 0);
      body.rotation.z = (p.walk ? Math.sin(p.walk) * .06 : 0) + Math.sin(t * .7 + s) * .02;
      trunk.rotation.x = (p.bow || 0); crown.rotation.x = (p.bow || 0) * .5;
      crown.rotation.z = Math.sin(t * .9 + s) * .04 + (p.sway || 0); crown.rotation.y = Math.sin(t * .4 + s) * .05;
      if (face) { const blink = ((t + s * 1.7) % 4.1) < .14; this.eyes(p.eyes || (blink ? 'closed' : 'open')); face.visible = p.faceOn !== false; face.userData.mouth.visible = p.faceOn !== false; }
    },
    setHealth(h) { cm.color.set('#9a7a3a').lerp(new THREE.Color(c.crown), h); cm2.color.set('#b08a40').lerp(new THREE.Color(c.crown2), h); },
  };
  api.pose(); return api;
}

// ---------------------------------------------------------------- props
export function makeChainsaw(gold = false) {
  const g = new THREE.Group(); const body = gold ? P('#ffcc33', { metalness: .8, roughness: .25 }) : P('#ff7a1a');
  g.add(mesh(rbox(.36, .32, .62, .08), body, 0, 0, 0)); g.add(mesh(rbox(.1, .08, .9, .03), P('#c8ccd4', { metalness: .9, roughness: .3 }), 0, -.04, .7));
  g.add(mesh(new THREE.TorusGeometry(.14, .04, 6, 12), P('#222'), 0, .22, -.1)); return g;
}
export function makeTrophy() {
  const g = new THREE.Group(); const gold = P('#ffcc33', { metalness: .9, roughness: .2, clearcoat: .6 });
  g.add(mesh(rbox(.9, .3, .9, .06), P('#3a2a1a'), 0, .15, 0)); g.add(mesh(new THREE.CylinderGeometry(.1, .16, .5, 12), gold, 0, .55, 0));
  g.add(mesh(new THREE.CylinderGeometry(.55, .25, .8, 20, 1, true), gold, 0, 1.2, 0)); for (const sx of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(.22, .05, 8, 16, Math.PI), gold, sx * .6, 1.25, 0).rotateZ(sx * Math.PI / 2));
  return g;
}
export function makeShovel(gold = false) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(.04, .04, 1.4, 8), P('#8a5a2a'), 0, .7, 0)); g.add(mesh(rbox(.36, .42, .05, .04), gold ? P('#ffcc33', { metalness: .9, roughness: .25 }) : P('#9aa0a8', { metalness: .8, roughness: .3 }), 0, -.15, 0)); return g; }
export function makeSapling(size = 1) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(.04, .06, .7, 6), P('#6a4a2a'), 0, .35, 0)); const lm = P('#6ccf4a'); [[0, .75, 0, .22], [-.15, .6, .05, .16], [.16, .62, -.04, .17]].forEach(([x, y, z, s]) => { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), lm); l.position.set(x, y, z); l.scale.set(s, s * .8, s); g.add(l); }); g.scale.setScalar(size); return g; }
export function makePot() { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(.32, .24, .45, 16), P('#c4683e'), 0, .22, 0)); g.add(mesh(new THREE.CylinderGeometry(.29, .29, .04, 16), P('#5a3a22'), 0, .43, 0)); const s = makeSapling(.9); s.position.y = .43; g.add(s); return g; }
export function makeStump(r = .8) { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(r, r * 1.2, .55, 14), P('#7a5232', { roughness: .9 }), 0, .27, 0)); g.add(mesh(new THREE.CircleGeometry(r * .97, 20).rotateX(-Math.PI / 2), mat('#fff', { map: canvasTex(128, 128, (c) => { c.fillStyle = '#e2c08a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#b08850'; c.lineWidth = 3; for (let i = 6; i < 64; i += 8) { c.beginPath(); c.arc(64, 64, i, 0, 7); c.stroke(); } }) }), 0, .56, 0)); return g; }
export function makeHole(r = 1.2) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2), mat('#5a3a22', { roughness: 1 })); m.position.y = .04; m.receiveShadow = true; return m; }
export function makeFactory() {
  const g = new THREE.Group(); const wall = P('#8a8f99', { roughness: .9 });
  g.add(mesh(box(16, 9, 10), wall, 0, 4.5, 0)); g.add(mesh(box(16.4, .5, 10.4), P('#5a5f69'), 0, 9.2, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(box(1.8, 1.4, .1), P('#ffd88a', { emissive: '#ffb84a', emissiveIntensity: .5 }), -6.2 + i * 2.5, 5.5, 5.05, false, false));
  g.add(mesh(box(3.5, 4, .2), P('#4a4e58'), 0, 2, 5.05));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.4), mat('#fff', { map: canvasTex(1024, 180, (c) => { c.fillStyle = '#2a2e38'; c.fillRect(0, 0, 1024, 180); c.fillStyle = '#ffcf3a'; c.font = '900 110px Mont'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SMOKECO', 512, 96); }) })); sign.position.set(0, 7.6, 5.12); g.add(sign);
  g.userData.chimneys = [];
  for (const [x, h] of [[-5, 9], [0, 12], [5, 10]]) { const ch = mesh(new THREE.CylinderGeometry(.9, 1.1, h, 16), P('#a0464a'), x, 9 + h / 2, -2); g.add(ch); g.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, .5, 16), P('#e8e8e8'), x, 9 + h - .6, -2)); g.userData.chimneys.push(v(x, 9 + h, -2)); }
  return g;
}
// smoke puffs rising from points (deterministic in t)
export function makeSmoke(scene, sources, n = 18, color = '#2a2a30') {
  const st = smokeTex(); const puffs = [];
  sources.forEach((src, si) => { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color, transparent: true, depthWrite: false })); scene.add(s); puffs.push({ s, src, ph: i / n, si }); } });
  return {
    puffs, visible(on) { puffs.forEach(p => p.s.visible = on); },
    update(t, k = 1) { puffs.forEach(p => { const u = (t * .18 + p.ph + p.si * .13) % 1; const w = p.src.clone ? p.src : p.src(); p.s.position.set(w.x + u * 9 + Math.sin(u * 6 + p.si) * 1.5, w.y + u * 16, w.z + Math.cos(u * 4 + p.si) * 1.2); p.s.scale.setScalar((2 + u * 9) * k); p.s.material.opacity = Math.sin(u * Math.PI) * .75 * k; }); },
  };
}
export function makeBanner(text, bg = '#d62828', fg = '#ffffff', w = 9, h = 1.6) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: canvasTex(1024, Math.round(1024 * h / w), (c) => { const H = Math.round(1024 * h / w); c.fillStyle = bg; c.fillRect(0, 0, 1024, H); c.strokeStyle = fg; c.lineWidth = 10; c.strokeRect(10, 10, 1004, H - 20); c.fillStyle = fg; c.font = `900 ${Math.round(H * .48)}px Mont`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 512, H / 2 + 6); }) }));
}
export function makeBunting(scene, a, b, n = 16) {
  const cols = ['#e63946', '#ffd23f', '#2a9d8f', '#4cc9f0', '#ff9f43', '#c77dff'];
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * 1.2; pts.push(p); }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#333' })));
  for (let i = 0; i < n; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(.28, .6, 3), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide })); f.position.copy(pts[i].clone().lerp(pts[i + 1], .5)).add(v(0, -.32, 0)); f.rotation.x = Math.PI; scene.add(f); }
}

// ---------------------------------------------------------------- the hidden valley
export function buildValley() {
  const scene = new THREE.Scene(); const R = { scene };
  R.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex([[0, '#3a7ad8'], [.42, '#9fd4ff'], [.5, '#ffe2b8'], [.56, '#cfe6ff'], [1, '#8ab880']]), side: THREE.BackSide, fog: false })); scene.add(R.sky);
  scene.fog = new THREE.Fog('#d8ecff', 80, 420);
  R.hemi = new THREE.HemisphereLight('#e8f4ff', '#5a8a4a', 1.4); scene.add(R.hemi);
  R.sun = new THREE.DirectionalLight('#fff0d0', 2.8); R.sun.position.set(-60, 90, 40); R.sun.castShadow = true; R.sun.shadow.mapSize.set(4096, 4096); const c = R.sun.shadow.camera; c.left = c.bottom = -70; c.right = c.top = 70; c.far = 300; R.sun.shadow.bias = -.0004; scene.add(R.sun, R.sun.target);
  const grass = canvasTex(256, 256, (g) => { g.fillStyle = '#5aa84a'; g.fillRect(0, 0, 256, 256); const r = rng(2); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${60 + r() * 50},${140 + r() * 60},${50 + r() * 30},.6)`; g.fillRect(r() * 256, r() * 256, 2, 6); } }); grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(60, 60);
  scene.add(mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mat('#fff', { map: grass, roughness: 1 }), 0, 0, 0, false, true));
  const hillM = P('#4f9a42', { roughness: 1, clearcoat: 0 });
  [[-90, -120, 70], [60, -150, 90], [150, -40, 60], [-160, 20, 70], [0, -220, 110], [120, 120, 70], [-120, 140, 80]].forEach(([x, z, r]) => { const h = mesh(new THREE.SphereGeometry(r, 32, 16), hillM, x, -r * .55, z, false, true); h.scale.y = .7; scene.add(h); });
  // flowers
  { const r = rng(4); const fc = ['#ff4f6d', '#ffd23f', '#ffffff', '#c77dff']; const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(.18, 6, 4), new THREE.MeshStandardMaterial(), 900); const m4 = new THREE.Matrix4(); for (let i = 0; i < 900; i++) { const a = r() * 6.28, d = 8 + r() * 90; m4.makeTranslation(Math.cos(a) * d, .2, Math.sin(a) * d); fl.setMatrixAt(i, m4); fl.setColorAt(i, new THREE.Color(fc[i % 4])); } scene.add(fl); }
  // background crowd of trees (instanced, static)
  { const r = rng(6); const N = 900; const tg = new THREE.CylinderGeometry(.6, .8, 5, 8); const cg = new THREE.IcosahedronGeometry(2.6, 1); const T = new THREE.InstancedMesh(tg, P('#7a5232'), N), Cr = new THREE.InstancedMesh(cg, P('#4caf50', { roughness: .7 }), N); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let k = 0;
    for (let i = 0; i < N; i++) { const a = r() * 6.28, d = 34 + Math.pow(r(), .7) * 110; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 9 && z > 0) continue; const s = .9 + r() * .7; m4.compose(v(x, 2.5 * s, z), q, v(s, s, s)); T.setMatrixAt(k, m4); m4.compose(v(x, 6.4 * s, z), q, v(s, s * .9, s)); Cr.setMatrixAt(k, m4); Cr.setColorAt(k, new THREE.Color(['#4caf50', '#66bb6a', '#3d9a40'][i % 3])); k++; }
    T.castShadow = Cr.castShadow = true; scene.add(T, Cr); }
  // the old oak stump with a glowing sprout
  R.stump = makeStump(2.4); R.stump.scale.set(1, 1.4, 1); scene.add(R.stump);
  R.sprout = makeSapling(1.8); R.sprout.position.y = .78; scene.add(R.sprout);
  R.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSpriteTex('#e8ffb0'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); R.glow.scale.setScalar(5); R.glow.position.y = 2.2; scene.add(R.glow);
  R.sproutLight = new THREE.PointLight('#d8ffa0', 8, 14, 1.4); R.sproutLight.position.y = 2.5; scene.add(R.sproutLight);
  // footprint trail into the valley
  const fp = new THREE.InstancedMesh(new THREE.CircleGeometry(.9, 12).rotateX(-Math.PI / 2), mat('#4a3420', { roughness: 1 }), 60); const m4 = new THREE.Matrix4(); for (let i = 0; i < 60; i++) { m4.makeTranslation((i % 2 ? 1.2 : -1.2) + Math.sin(i * .2) * 2, .03, 30 + i * 2.2); fp.setMatrixAt(i, m4); } scene.add(fp);
  return R;
}

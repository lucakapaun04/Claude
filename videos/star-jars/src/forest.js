import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, glowSpriteTex, rng, skyTex } from './lib.js';

const gcache = {};
export function glow(color, size, opacity = 1) {
  gcache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gcache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  s.scale.setScalar(size); return s;
}
export function starShape(r1 = .18, r2 = .08) {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r2 : r1; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }); g.center(); return g;
}
// a glass jar with a cork and (optionally) a glowing star + name label
export function makeJar({ star = true, label = null, scale = 1 } = {}) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .55, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: .3, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false }));
  g.add(glass); g.add(mesh(new THREE.CylinderGeometry(.22, .22, .02, 24), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: .4 }), 0, -.27, 0));
  g.add(mesh(new THREE.CylinderGeometry(.16, .14, .12, 16), mat('#b0804e'), 0, .33, 0));
  g.add(mesh(new THREE.TorusGeometry(.18, .015, 6, 24).rotateX(Math.PI / 2), mat('#d8c8a0'), 0, .26, 0));
  if (label) {
    const lt = canvasTex(256, 128, (c) => { c.fillStyle = '#f5e8c8'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#8a6a3a'; c.lineWidth = 6; c.strokeRect(4, 4, 248, 120); c.fillStyle = '#4a3020'; c.font = '900 64px Mont'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 128, 68); });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(.3, .15), new THREE.MeshStandardMaterial({ map: lt })); l.position.set(0, -.05, .226); g.add(l);
  }
  const st = new THREE.Mesh(starShape(), new THREE.MeshBasicMaterial({ color: '#ffe27a', toneMapped: false })); st.visible = star; g.add(st);
  const gl = glow('#ffd46a', 1.1, star ? .9 : 0); g.add(gl);
  g.userData = { star: st, glow: gl, glass };
  return g;
}

function tree(r, x, z, s, dark = '#0f2a24') {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  g.add(mesh(new THREE.CylinderGeometry(.22, .34, 3, 8), mat('#2a1d18'), 0, 1.5, 0));
  const m = mat(dark, { roughness: 1 });
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.8 - i * .45, 2.2, 8), m); c.position.y = 3 + i * 1.3; c.castShadow = true; g.add(c); }
  return g;
}

export function buildForest() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex([[0, '#0a0a2a'], [.4, '#2a1f5a'], [.5, '#5a3f8a'], [.55, '#2a2550'], [1, '#0a0a18']]), side: THREE.BackSide, fog: false })));
  scene.fog = new THREE.FogExp2('#1a1840', .035);
  R.hemi = new THREE.HemisphereLight('#6a6ad0', '#0a0a14', .7); scene.add(R.hemi);
  const moon = new THREE.DirectionalLight('#9ab0ff', .8); moon.position.set(-20, 40, -10); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); const c = moon.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; scene.add(moon, moon.target);
  const grass = canvasTex(256, 256, (g) => { g.fillStyle = '#1c3a2c'; g.fillRect(0, 0, 256, 256); const r = rng(3); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${40 + r() * 40},${90 + r() * 60},${60 + r() * 30},.6)`; g.fillRect(r() * 256, r() * 256, 2, 6); } }); grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(40, 40);
  scene.add(mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), mat('#fff', { map: grass, roughness: 1 }), 0, 0, 0, false, true));
  // path from z = 40 towards the clearing at the origin
  scene.add(mesh(new THREE.PlaneGeometry(2.4, 40).rotateX(-Math.PI / 2), mat('#5a4a3a', { roughness: 1 }), 0, .02, 24, false, true));
  const r = rng(11);
  for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = 11 + r() * 45; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 2.6 && z > 8) continue; scene.add(tree(r, x, z, .9 + r() * .9, ['#0f2a24', '#14322a', '#102620'][i % 3])); }
  // THE TREE
  const T = new THREE.Group(); scene.add(T); R.tree = T;
  const bark = mat('#4a3426', { roughness: .9 });
  for (let i = 0; i < 6; i++) { const seg = mesh(new THREE.CylinderGeometry(1.1 - i * .12, 1.3 - i * .12, 1.6, 12), bark, Math.sin(i * .9) * .25, .8 + i * 1.5, Math.cos(i * .7) * .2); seg.rotation.z = Math.sin(i) * .06; T.add(seg); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const root = mesh(new THREE.CylinderGeometry(.15, .45, 2.4, 8), bark, Math.cos(a) * 1.2, .3, Math.sin(a) * 1.2); root.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); T.add(root); }
  R.branches = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + .3, h = 6.2 + (i % 3) * 1.4, len = 4.5 + (i % 2) * 1.5;
    const b = new THREE.Group(); b.position.set(0, h, 0); b.rotation.y = -a; T.add(b);
    const br = mesh(new THREE.CylinderGeometry(.14, .38, len, 8), bark, len / 2, 0, 0); br.rotation.z = Math.PI / 2 - .35; b.add(br);
    R.branches.push({ a, h, len });
  }
  R.leafM = new THREE.MeshStandardMaterial({ color: '#2a8a7a', emissive: '#3affd0', emissiveIntensity: .35, roughness: .8 });
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 1.5 + r() * 5, h = 8.5 + r() * 3.5; const l = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + r() * .9, 1), R.leafM); l.position.set(Math.cos(a) * d, h, Math.sin(a) * d); l.castShadow = true; T.add(l); }
  // hanging jars: instanced glass + string + Points of starlight
  const N = 1400; R.jarPos = [];
  for (let i = 0; i < N; i++) { const a = r() * Math.PI * 2, d = 1.6 + Math.sqrt(r()) * 6.2, h = 4.2 + r() * 5.2 - d * .25; R.jarPos.push(new THREE.Vector3(Math.cos(a) * d, h, Math.sin(a) * d)); }
  const jg = new THREE.CylinderGeometry(.13, .13, .32, 10, 1, true);
  const jars = new THREE.InstancedMesh(jg, new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: .35, roughness: .05, metalness: .2, side: THREE.DoubleSide, depthWrite: false }), N);
  const corks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .08, .08, 8), mat('#a07040'), N);
  const strings = new THREE.InstancedMesh(new THREE.CylinderGeometry(.006, .006, 1, 4), mat('#d8c8a0'), N);
  const m4 = new THREE.Matrix4();
  R.jarPos.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); jars.setMatrixAt(i, m4); m4.makeTranslation(p.x, p.y + .2, p.z); corks.setMatrixAt(i, m4); m4.makeTranslation(p.x, p.y + .7, p.z); strings.setMatrixAt(i, m4); });
  T.add(jars, corks, strings);
  const pg = new THREE.BufferGeometry().setFromPoints(R.jarPos); const tw = new Float32Array(N); for (let i = 0; i < N; i++) tw[i] = r() * 6.28; pg.setAttribute('tw', new THREE.BufferAttribute(tw, 1));
  R.starPts = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowSpriteTex('#ffe08a'), size: .55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true, fog: false }));
  T.add(R.starPts);
  R.treeLight = new THREE.PointLight('#ffd27a', 60, 30, 1.4); R.treeLight.position.set(0, 7, 0); scene.add(R.treeLight);
  R.treeGlow = glow('#ffcf6a', 22, .35); R.treeGlow.position.set(0, 7, 0); scene.add(R.treeGlow);
  // fireflies
  const F = 160; const fp = []; for (let i = 0; i < F; i++) fp.push(new THREE.Vector3((r() - .5) * 30, .5 + r() * 3, -6 + r() * 46));
  R.fireBase = fp.map(p => p.clone()); R.fireGeo = new THREE.BufferGeometry().setFromPoints(fp);
  R.fireflies = new THREE.Points(R.fireGeo, new THREE.PointsMaterial({ map: glowSpriteTex('#c8ff7a'), size: .45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); scene.add(R.fireflies);
  R.update = (t) => { const pos = R.fireGeo.attributes.position; R.fireBase.forEach((b, i) => pos.setXYZ(i, b.x + Math.sin(t * .7 + i) * .6, b.y + Math.sin(t * 1.3 + i * 2) * .3, b.z + Math.cos(t * .6 + i) * .6)); pos.needsUpdate = true; R.fireflies.material.opacity = .6 + .4 * Math.sin(t * 3); R.starPts.material.size = .52 + .06 * Math.sin(t * 2.2); R.leafM.emissiveIntensity = .32 + .08 * Math.sin(t * 1.5); };
  return R;
}

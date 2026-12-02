import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, clamp, lerp, canvasTex } from './lib.js';
import { makeChar } from './chars.js';

// ------------------------------------------------------------------ dimensions (metres)
export const R = 1.5;            // inner floor radius (3 m wide)
export const HD = 1.85;          // inner height
export const TH = .32;           // block thickness
export const BL = .52, BH = .3;  // block length / height
export const PHI_TOP = 1.22;     // where the spiral ends and the key block starts (rad)
export const TUN = { z0: R - .25, z1: R + 1.7, floor: -.8, r: .55 };
const mid = (phi) => ({ r: (R + TH / 2) * Math.cos(phi), y: (HD + TH / 2) * Math.sin(phi) });

const rep = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
function snowTex(seed = 3, base = '#f4f8fc') {
  const r = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(170,195,225,.18)' : 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 6, 0, 7); g.fill(); }
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  });
}

export function buildWorld(renderer) {
  const scene = new THREE.Scene(); const W = { scene };
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, ...o });
  const sky = (stops) => canvasTex(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  W.skyDay = sky([[0, '#3f7fd0'], [.44, '#a6cdf2'], [.5, '#eef5fb'], [1, '#dfe8f0']]);
  W.skyDusk = sky([[0, '#1d2f63'], [.38, '#c98ab0'], [.48, '#ffc9a0'], [.5, '#f6dccb'], [1, '#c9d2e2']]);
  W.skyNight = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#02040e'); gr.addColorStop(.44, '#0b1636'); gr.addColorStop(.5, '#1a2c55'); gr.addColorStop(1, '#0c1428');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(8);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(255,255,255,${.3 + r() * .7})`; const s = r() < .1 ? 2.2 : 1.2; g.fillRect(r() * w, r() * h * .48, s, s); }
  });
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.MeshBasicMaterial({ map: W.skyDay, side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(W.sky); scene.fog = new THREE.Fog('#dfe8f2', 120, 800);
  W.hemi = new THREE.HemisphereLight('#cfe2ff', '#9fb2cc', .75); scene.add(W.hemi);
  const sun = new THREE.DirectionalLight('#fff4e6', 2.6); W.sun = sun; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 120 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  scene.add(sun, sun.target);
  W.setSun = (dir, color = '#fff4e6', intensity = 2.6, focus = new THREE.Vector3(0, .8, 0)) => { sun.position.copy(focus).addScaledVector(dir.clone().normalize(), 50); sun.target.position.copy(focus); sun.color.set(color); sun.intensity = intensity; };
  W.lampLight = new THREE.PointLight('#ffb35a', 0, 6, 1.6); scene.add(W.lampLight);

  // ---------------------------------------------------------------- landscape
  const snowT = rep(snowTex(3, '#e9f0f8'), 60, 60);
  W.groundMat = std({ map: snowT, roughness: .9, color: '#ffffff' });
  W.ground = new THREE.Mesh(new THREE.CircleGeometry(500, 64), W.groundMat); W.ground.rotation.x = -Math.PI / 2; W.ground.receiveShadow = true; scene.add(W.ground);
  const r = rng(11); const iceM = std({ color: '#dbe9f7', roughness: .5 }), rockM = std({ color: '#5f6670' });
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(60 + r() * 60, 70 + r() * 70, 6), iceM); m.position.set(-400 + i * 100 + r() * 40, 20, -320 - r() * 80); scene.add(m); }
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 9 + r() * 50; const x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 4 && Math.abs(x) < 8) continue;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.3 + r() * 1.2, 0), r() < .5 ? rockM : iceM); m.position.set(x, .1, z); m.scale.y = .6; m.castShadow = true; scene.add(m);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(m.geometry.parameters.radius * .9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), W.groundMat); cap.position.set(x, .25, z); cap.scale.y = .5; scene.add(cap); }
  // a sled for scale
  const sled = new THREE.Group(); sled.position.set(3.2, 0, 1.6); sled.rotation.y = -.6; scene.add(sled);
  const wood = std({ color: '#9a6a3e' }); for (const x of [-.3, .3]) { const run = new THREE.Mesh(new THREE.BoxGeometry(.05, .06, 1.8), wood); run.position.set(x, .05, 0); sled.add(run); }
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.75, .04, .14), wood); s.position.set(0, .2, -.7 + i * .28); s.castShadow = true; sled.add(s); }
  for (const z of [-.6, 0, .6]) for (const x of [-.3, .3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.04, .16, .04), wood); p.position.set(x, .12, z); sled.add(p); }
  W.sled = sled;

  // ---------------------------------------------------------------- the dome, block by block (spiral)
  W.blockMat = std({ map: snowTex(5, '#e4edf7'), roughness: .85 });
  W.iceMat = std({ map: snowTex(6, '#dcecfb'), roughness: .18, metalness: .05, envMapIntensity: 1.4, emissive: '#000000' });
  const bgeo = new RoundedBoxGeometry(BL * .94, BH * .92, TH, 2, .04);
  W.blocks = [];
  let th = 0, phi = .5 * BH / (HD + TH / 2);
  const dphiRow = BH / ((R + HD) / 2 + TH / 2);           // ~ one block height per revolution
  const up = new THREE.Vector3(), tan = new THREE.Vector3(), out = new THREE.Vector3(), mtx = new THREE.Matrix4();
  while (phi < PHI_TOP) {
    const m = mid(phi); const dth = BL / m.r; const a = th + dth / 2;
    const nh = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    tan.set(Math.cos(a), 0, -Math.sin(a));
    up.copy(nh).multiplyScalar(-(R + TH / 2) * Math.sin(phi)).add(new THREE.Vector3(0, (HD + TH / 2) * Math.cos(phi), 0)).normalize();
    out.crossVectors(tan, up).normalize();
    const b = new THREE.Mesh(bgeo, W.blockMat); mtx.makeBasis(tan, up, out); b.quaternion.setFromRotationMatrix(mtx);
    b.position.set(m.r * Math.sin(a), m.y, m.r * Math.cos(a)); b.castShadow = b.receiveShadow = true;
    // shrink blocks a bit as the circle gets smaller
    const sh = clamp(m.r / (R + TH / 2) * 1.15, .45, 1); b.scale.set(sh, 1, 1);
    b.userData = { home: b.position.clone(), q: b.quaternion.clone(), th: a % (Math.PI * 2), phi, idx: W.blocks.length };
    scene.add(b); W.blocks.push(b);
    th += dth; phi += dphiRow * dth / (Math.PI * 2);
  }
  // key block (top cap)
  const ktop = mid(PHI_TOP);
  W.key = new THREE.Mesh(new THREE.CylinderGeometry(ktop.r + .06, ktop.r + .14, TH * 1.1, 24), W.blockMat);
  W.key.position.set(0, ktop.y + .03, 0); W.key.castShadow = W.key.receiveShadow = true; scene.add(W.key); W.keyHome = W.key.position.clone();
  // chinking: smooth shell that fills the gaps
  // two bands each: the lower band leaves a gap for the doorway (+z)
  const PD = .3, GAP = .34;
  const band = (rx, ry, p0, p1, rev, door) => { const pts = []; for (let i = 0; i <= 16; i++) { const p = lerp(p0, p1, i / 16); pts.push(new THREE.Vector2(rx * Math.cos(p), ry * Math.sin(p))); } if (rev) pts.reverse();
    return door ? new THREE.LatheGeometry(pts, 64, GAP, Math.PI * 2 - 2 * GAP) : new THREE.LatheGeometry(pts, 72); };
  const mergeG = (a, b) => { const g = new THREE.Group(); g.add(new THREE.Mesh(a, W.blockMat), new THREE.Mesh(b, W.blockMat)); g.children.forEach(m => { m.castShadow = true; m.receiveShadow = true; }); return g; };
  W.shell = mergeG(band(R + TH * .55, HD + TH * .55, 0, PD, false, true), band(R + TH * .55, HD + TH * .55, PD, PHI_TOP + .05, false, false)); scene.add(W.shell);
  W.inner = mergeG(band(R + .02, HD + .02, PD, 0, true, true), band(R + .02, HD + .02, PHI_TOP + .05, PD, true, false)); scene.add(W.inner);
  W.setShellMat = (m) => { for (const g of [W.shell, W.inner]) g.children.forEach(c => c.material = m); };

  // ---------------------------------------------------------------- tunnel (sunk below the floor) + trench
  W.tunnel = new THREE.Group(); scene.add(W.tunnel);
  const tl = TUN.z1 - TUN.z0;
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(TUN.r + TH * .8, TUN.r + TH * .8, tl, 24, 1, true, -Math.PI / 2, Math.PI), W.blockMat);
  arch.rotation.x = Math.PI / 2; arch.position.set(0, -.15, (TUN.z0 + TUN.z1) / 2); arch.material = W.blockMat; arch.castShadow = true; W.tunnel.add(arch);
  const archIn = new THREE.Mesh(new THREE.CylinderGeometry(TUN.r, TUN.r, tl, 24, 1, true, -Math.PI / 2, Math.PI), std({ map: snowTex(7, '#e6eef8'), side: THREE.BackSide }));
  archIn.rotation.x = Math.PI / 2; archIn.position.copy(arch.position); W.tunnel.add(archIn);
  const darkM = std({ color: '#2a3a52', roughness: 1 });
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(TUN.r, 24, 0, Math.PI), darkM); mouth.position.set(0, -.15, TUN.z1 + .001); W.tunnel.add(mouth);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(TUN.r + TH * .4, TH * .4, 8, 24, Math.PI), W.blockMat); ring.position.set(0, -.15, TUN.z1); W.tunnel.add(ring);
  W.entrance = new THREE.Mesh(new THREE.CircleGeometry(.48, 24, 0, Math.PI), darkM); W.entrance.position.set(0, 0, R + TH + .01); scene.add(W.entrance);
  // trench in front of the tunnel mouth (dark ramp going down)
  W.trench = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), std({ color: '#9fb6d0', roughness: 1 })); W.trench.rotation.x = -Math.PI / 2 + .5; W.trench.position.set(0, -.35, TUN.z1 + .6); W.tunnel.add(W.trench);

  // ---------------------------------------------------------------- section caps (snow cut faces, plane x = 0)
  const shapeOf = (pts, holes = []) => { const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b)))); return new THREE.ShapeGeometry(s); };
  const voidPoly = [[-R, 0], [-R, -.02], [TUN.z0 - .1, -.02], [TUN.z0 - .1, TUN.floor], [TUN.z1, TUN.floor], [TUN.z1 + 1.2, -.02], [TUN.z1 + 1.2, 0]];
  W.capM = std({ map: rep(snowTex(9, '#c7d6e8'), .5, .5), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  W.groundCap = new THREE.Mesh(shapeOf([[-14, -3], [14, -3], [14, 0], [TUN.z1 + 1.2, 0], [TUN.z1, TUN.floor], [TUN.z0 - .1, TUN.floor], [TUN.z0 - .1, 0], [-14, 0]]), W.capM);
  W.groundCap.rotation.y = -Math.PI / 2; scene.add(W.groundCap);
  W.domeCapM = std({ map: rep(snowTex(10, '#b9cbe2'), .6, .6), roughness: .95, side: THREE.DoubleSide });
  const capPts = []; for (let i = 0; i <= 30; i++) { const p = lerp(0, Math.PI / 2, i / 30); capPts.push([(R + TH) * Math.cos(p), (HD + TH) * Math.sin(p)]); } for (let i = 30; i >= 0; i--) { const p = lerp(0, Math.PI / 2, i / 30); capPts.push([R * Math.cos(p), HD * Math.sin(p)]); }
  W.domeCaps = new THREE.Group(); scene.add(W.domeCaps);
  for (const s of [-1, 1]) { const pts = s > 0 ? capPts.filter(([a, b]) => b > .55) : capPts; const g = new THREE.Mesh(shapeOf(pts.map(([a, b]) => [a * s, b])), W.domeCapM); g.rotation.y = -Math.PI / 2; W.domeCaps.add(g); }
  W.clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  W.clipMats = [W.groundMat, W.blockMat, W.iceMat, archIn.material];
  W.setCut = (on) => { for (const m of W.clipMats) { m.clippingPlanes = on ? [W.clipPlane] : []; m.clipShadows = true; } W.groundCap.visible = on; W.domeCaps.visible = on; };

  // ---------------------------------------------------------------- bench, lamp, vent
  W.bench = new THREE.Mesh(new THREE.CylinderGeometry(R - .02, R - .02, .55, 40, 1, false, Math.PI / 2, Math.PI), std({ map: snowTex(12, '#eef4fb') }));
  W.bench.position.set(0, .275, -.05); W.bench.castShadow = W.bench.receiveShadow = true; scene.add(W.bench);
  W.fur = new THREE.Mesh(new THREE.BoxGeometry(1.9, .06, .9), std({ color: '#8a6a4a', roughness: 1 })); W.fur.position.set(0, .58, -.65); W.fur.castShadow = true; scene.add(W.fur);
  W.lamp = new THREE.Group(); W.lamp.position.set(.85, .55, -.15); scene.add(W.lamp);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.16, .1, .07, 16), std({ color: '#7d7a72' })); bowl.position.y = .035; W.lamp.add(bowl);
  W.flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.3, '#ffcc66'); gr.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  W.flame.scale.set(.18, .28, 1); W.flame.position.y = .16; W.lamp.add(W.flame);
  W.vent = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, TH * 1.3, 12), std({ color: '#1b2638' })); W.vent.position.set(.32, ktop.y + .02, .05); scene.add(W.vent);

  // ---------------------------------------------------------------- aurora
  W.aurora = new THREE.Group(); scene.add(W.aurora);
  const auroraMat = (c1, c2) => new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, op: { value: 1 }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; uniform float t; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x * .012 + t * .6) * 30. + sin(p.x * .031 - t * .4) * 12.; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float t; uniform float op; uniform vec3 c1; uniform vec3 c2; void main(){ float curtain = smoothstep(0.,.25,vUv.y) * (1.-smoothstep(.35,1.,vUv.y)); float rays = .55 + .45 * sin(vUv.x * 160. + t * 1.5) * sin(vUv.x * 47. - t); vec3 c = mix(c1, c2, vUv.y); gl_FragColor = vec4(c * curtain * rays * op * .9, 1.); }',
  });
  for (const [z, y, c1, c2, w] of [[-320, 40, '#2bff9a', '#8a5cff', 900], [-260, 60, '#30ffc0', '#3a7bff', 700]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 140, 120, 1), auroraMat(c1, c2)); m.position.set(0, y + 70, z); W.aurora.add(m);
  }

  // ---------------------------------------------------------------- character (parka)
  const ch = makeChar({ skin: '#e8b48a', shirt: '#e8742c', sleeve: '#e8742c', pants: '#2d3a4f', shoes: '#3a2a1a', hair: '#2a1d14', hairStyle: 'short', money: ' ', moneyH: .01, seed: 7, scale: .56, blush: true });
  ch.money.visible = false; scene.add(ch.root); W.guy = ch;
  const beanie = new THREE.Mesh(new THREE.SphereGeometry(.53, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#2f6fd1' })); beanie.position.y = .8; ch.head.add(beanie);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), std({ color: '#ffffff' })); pom.position.y = 1.33; ch.head.add(pom);
  const hood = new THREE.Mesh(new THREE.TorusGeometry(.5, .11, 8, 24), std({ color: '#f2eadc', roughness: 1 })); hood.position.set(0, .42, .2); ch.head.add(hood);
  W.saw = new THREE.Group(); const blade = new THREE.Mesh(new THREE.BoxGeometry(.04, .5, .12), std({ color: '#c9ced6', metalness: .6, roughness: .3 })); blade.position.y = -.25; W.saw.add(blade);
  const hdl = new THREE.Mesh(new THREE.BoxGeometry(.06, .14, .1), std({ color: '#7a4a2a' })); W.saw.add(hdl); W.saw.position.set(0, -.95, .2); ch.arms[1].add(W.saw);
  // a single loose block he carries / cuts
  W.carry = new THREE.Mesh(new RoundedBoxGeometry(BL, BH, TH, 2, .04), W.blockMat); W.carry.castShadow = true; scene.add(W.carry);
  W.cutLines = new THREE.Group(); scene.add(W.cutLines);
  const lineM = new THREE.MeshBasicMaterial({ color: '#7f9cc4' });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(BL, .025), lineM); l.rotation.x = -Math.PI / 2; l.position.set(-2.6 + i * .6, .006, 2 + j * .36); W.cutLines.add(l); const l2 = new THREE.Mesh(new THREE.PlaneGeometry(.025, TH), lineM); l2.rotation.x = -Math.PI / 2; l2.position.set(-2.6 + i * .6 - BL / 2, .006, 2 + j * .36); W.cutLines.add(l2); }
  // fluffy snow pile (the guy sinks in it)
  W.fluff = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ map: snowTex(13, '#ffffff'), roughness: 1 })); W.fluff.scale.y = .3; W.fluff.position.set(-3, 0, 2.5); scene.add(W.fluff);
  // sparkles for the ice shell
  W.sparkles = []; const spM = new THREE.SpriteMaterial({ map: W.flame.material.map, color: '#cfe8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sr = rng(21); for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(spM.clone()); const p = sr() * 1.1, a = sr() * Math.PI * 2; s.position.set(R * .98 * Math.cos(p) * Math.sin(a), HD * .98 * Math.sin(p), R * .98 * Math.cos(p) * Math.cos(a)); s.userData.ph = sr() * 6; scene.add(s); W.sparkles.push(s); }
  return W;
}

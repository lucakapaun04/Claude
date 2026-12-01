import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, lerp } from './lib.js';
import { makeChar } from './chars.js';
import * as TX from './textures.js';

// ------------------------------------------------------------------ dimensions (metres)
export const R = 21.65;          // inner radius = height of the cylinder = radius of the inscribed sphere
export const YC = 21.65;         // centre of the interior sphere
export const RO = 27.85;         // outer radius of the drum (wall ~6.2 m thick)
export const HD = 29.5;          // top of the drum
export const D = 1.1;            // coffer depth
export const ROC = 4.4;          // oculus radius (8.8 m)
export const FR0 = 21.0, FR1 = 28.3, FD = 4.5;   // ring foundation 7.3 m wide, 4.5 m deep
const DEG = Math.PI / 180;
const at = (m, x, y, z, cast = false) => { m.position.set(x, y, z); if (cast) m.castShadow = true; return m; };
const A = { r: 23.6, y: 32.8 }, B = { r: ROC, y: 44.0 };            // outer dome arc end points
export const YO = (A.r * A.r + A.y * A.y - B.r * B.r - B.y * B.y) / (2 * (A.y - B.y));
export const RDO = Math.hypot(A.r, A.y - YO);
export const E_OC = Math.acos(ROC / R);                            // elevation of the oculus edge (inner)
export const Y_OC_IN = YC + R * Math.sin(E_OC);                     // 42.85
export const TOP = YO + RDO;                                        // 44.3 apex (closed dome)

// coffers: 5 rings x 28
export const NCOF = 28;
export const WTH = .7 * Math.PI / NCOF;          // half opening in azimuth
export const RINGS = (() => {
  const out = []; let e = 5 * DEG;
  for (let k = 0; k < 5; k++) {
    const c = Math.cos(e); const de = c * 2 * WTH; out.push({ e0: e, e1: e + de });
    e += de + .3 * c * 2 * Math.PI / NCOF;
  }
  return out;
})();
const EZ0 = RINGS[0].e0, EZ1 = RINGS[4].e1;

const sph = (rad, e, s = false) => ({ r: rad * Math.cos(e), y: YC + rad * Math.sin(e), s });
export const P3 = (th, e, rad) => new THREE.Vector3(rad * Math.cos(e) * Math.sin(th), YC + rad * Math.sin(e), rad * Math.cos(e) * Math.cos(th));

// ------------------------------------------------------------------ profile of the rotunda (r, y), counter-clockwise
export function shellProfile() {
  const p = [];
  p.push({ r: R, y: 0, s: true }, { r: RO, y: 0, s: true }, { r: RO, y: HD, s: true });
  const steps = [[26.6, 29.5], [26.6, 30.6], [25.6, 30.6], [25.6, 31.7], [24.6, 31.7], [24.6, 32.8]];
  for (const [r, y] of steps) p.push({ r, y, s: true });
  const a0 = Math.atan2(A.y - YO, A.r), a1 = Math.atan2(B.y - YO, B.r);
  for (let i = 0; i <= 40; i++) { const a = lerp(a0, a1, i / 40); p.push({ r: RDO * Math.cos(a), y: YO + RDO * Math.sin(a), s: i === 0 || i === 40 }); }
  const arc = (rad, e0, e1, n, sharpEnds) => { for (let i = 0; i <= n; i++) { const e = lerp(e0, e1, i / n); p.push(sph(rad, e, sharpEnds && (i === 0 || i === n))); } };
  arc(R, E_OC, EZ1, 10, true);                                 // oculus edge down to the coffer zone
  arc(R + D, EZ1, EZ0, 30, true);                              // coffer zone (pocket bottoms)
  arc(R, EZ0, 0, 3, false); p[p.length - 4 + 0].s = true;      // below the coffer zone, tangent into the cylinder
  // (the first point of that arc is sharp; the last one (R, YC) is smooth into the vertical wall)
  return p;
}
export function capProfile() {   // closes the oculus
  const p = [];
  for (let i = 0; i <= 10; i++) { const r = lerp(ROC, 0, i / 10); p.push({ r, y: YC + Math.sqrt(R * R - r * r), s: i === 0 || i === 10 }); }
  for (let i = 0; i <= 10; i++) { const r = lerp(0, ROC, i / 10); p.push({ r, y: YO + Math.sqrt(RDO * RDO - r * r), s: i === 0 || i === 10 }); }
  return p.reverse();     // make it CCW
}
const foundationProfile = () => [{ r: FR0, y: -FD, s: true }, { r: FR1, y: -FD, s: true }, { r: FR1, y: 0, s: true }, { r: FR0, y: 0, s: true }];
const floorProfile = () => [{ r: 0, y: -1, s: true }, { r: R, y: -1, s: true }, { r: R, y: 0, s: true }, { r: 0, y: 0, s: true }];

// Sutherland–Hodgman against y <= h (keep = 'below') or y >= h ('above')
function clipY(poly, h, keep) {
  const inside = p => keep === 'below' ? p.y <= h : p.y >= h;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length];
    const pi = inside(P), qi = inside(Q);
    const X = () => { const t = (h - P.y) / (Q.y - P.y); return { r: P.r + (Q.r - P.r) * t, y: h, s: true, cut: true }; };
    if (pi && qi) out.push(Q); else if (pi && !qi) out.push(X()); else if (!pi && qi) { out.push(X()); out.push(Q); }
  }
  return out;
}

function classify(run) {
  const m = run[Math.floor((run.length - 1) / 2)], n = run[Math.ceil((run.length - 1) / 2)];
  const r = (m.r + n.r) / 2, y = (m.y + n.y) / 2;
  if (run.every(p => p.cut) || (run.length === 2 && run[0].cut && run[1].cut)) return 'cut';
  if (Math.abs(y) < .01 && run.every(p => Math.abs(p.y) < .01)) return 'cut';
  if (y < HD - .05 && r > RO - .3) return 'drum';
  if (y > HD - .05 && y < A.y + .05 && r > A.r - .05) return 'steps';
  if (Math.abs(Math.hypot(r, y - YO) - RDO) < .3 && y > A.y - .1) return 'domeOut';
  return 'inner';
}

const SEG = 180;
function latheOf(poly, matIndex) {
  // split the closed polygon into smooth runs between sharp vertices; one lathe per run
  const n = poly.length; const sharp = []; for (let i = 0; i < n; i++) if (poly[i].s) sharp.push(i);
  if (!sharp.length) sharp.push(0);
  const geos = [], mats = [];
  for (let k = 0; k < sharp.length; k++) {
    const i0 = sharp[k], i1 = sharp[(k + 1) % sharp.length];
    const run = []; let i = i0; run.push(poly[i]);
    do { i = (i + 1) % n; run.push(poly[i]); } while (i !== i1 && run.length <= n);
    let len = 0; for (let j = 1; j < run.length; j++) len += Math.hypot(run[j].r - run[j - 1].r, run[j].y - run[j - 1].y);
    if (len < 1e-4) continue;
    // drop degenerate consecutive duplicates
    const pts = []; for (const p of run) { const q = pts[pts.length - 1]; if (!q || Math.hypot(q.r - p.r, q.y - p.y) > 1e-5) pts.push(p); }
    if (pts.length < 2) continue;
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(0, p.r), p.y)), SEG);
    geos.push(g); mats.push(matIndex(pts));
  }
  return { geos, mats };
}

function shapeOf(poly, holes = []) {
  const s = new THREE.Shape(poly.map(p => new THREE.Vector2(p.r, p.y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([r, y]) => new THREE.Vector2(r, y))));
  return new THREE.ShapeGeometry(s);
}

// ------------------------------------------------------------------ shader hook: exaggerated deformation (walls pushed apart, dome sagging)
export const U = { flare: { value: 0 }, sag: { value: 0 }, sink: { value: 0 } };
function deformable(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFlare = U.flare; sh.uniforms.uSag = U.sag; sh.uniforms.uSink = U.sink;
    sh.vertexShader = 'uniform float uFlare; uniform float uSag; uniform float uSink;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wpos = modelMatrix * vec4(transformed, 1.0);
      float fk = uFlare * smoothstep(0.5, 30.0, wpos.y);
      wpos.xz *= 1.0 + fk;
      wpos.y -= uSag * smoothstep(18.0, 44.0, wpos.y) * (1.0 - smoothstep(0.0, 26.0, length(wpos.xz)));
      wpos.y -= uSink;
      vec4 mvPosition = viewMatrix * wpos;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'deform';
  return m;
}

// ------------------------------------------------------------------ world
export function buildWorld() {
  const scene = new THREE.Scene();
  const W = { scene, bmats: [], caps: {}, cut: 0 };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0, ...o });
  const bmat = (o) => { const m = deformable(std(o)); W.bmats.push(m); return m; };

  // sky + fog
  W.skyTexDay = TX.skyGradTex([[0, '#3f86d6'], [.42, '#9cc9f0'], [.5, '#e9e1cf'], [1, '#c7b48e']]);
  W.skyTexGold = TX.skyGradTex([[0, '#2b4f93'], [.38, '#e59a5b'], [.5, '#ffd39a'], [1, '#8c6a46']]);
  W.skyTexStorm = TX.skyGradTex([[0, '#3a4350'], [.45, '#6c7582'], [.5, '#8b8f93'], [1, '#5c5548']]);
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.MeshBasicMaterial({ map: W.skyTexDay, side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(W.sky);
  scene.fog = new THREE.Fog('#d7d2c4', 260, 1300);

  // lights
  W.hemi = new THREE.HemisphereLight('#dfeeff', '#8a7456', 1.25); scene.add(W.hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 3.1); W.sun = sun;
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  W.setSun = (dir, color, intensity, focus = new THREE.Vector3(0, 15, 10), half = 62) => {
    const d = dir.clone().normalize(); sun.position.copy(focus).addScaledVector(d, 200); sun.target.position.copy(focus);
    sun.color.set(color); sun.intensity = intensity;
    const c = sun.shadow.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); }
  };
  W.torch = new THREE.PointLight('#ffa040', 0, 40, 1.6); scene.add(W.torch);

  // ---------------------------------------------------------------- ground with the foundation trench
  const gTex = TX.groundTex();
  W.groundMat = std({ map: gTex, roughness: .95 });
  const planarUV = (g, s) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / s; uv[i * 2 + 1] = p.getY(i) / s; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
  const gOuter = new THREE.Mesh(planarUV(new THREE.RingGeometry(FR1, 1400, 160, 1), 22), W.groundMat); gOuter.rotation.x = -Math.PI / 2; gOuter.receiveShadow = true;
  const gInner = new THREE.Mesh(planarUV(new THREE.CircleGeometry(FR0, 96), 22), W.groundMat); gInner.rotation.x = -Math.PI / 2; gInner.receiveShadow = true;
  scene.add(gOuter, gInner); W.gInner = gInner; W.gOuter = gOuter;
  const earthM = std({ map: TX.earthTex(), roughness: 1, side: THREE.DoubleSide });
  W.trench = new THREE.Group(); scene.add(W.trench);
  for (const r of [FR0, FR1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, FD, 160, 1, true), earthM); c.position.y = -FD / 2; c.receiveShadow = true; W.trench.add(c); }
  W.lid = new THREE.Mesh(planarUV(new THREE.RingGeometry(FR0, FR1, 160, 1), 22), W.groundMat); W.lid.rotation.x = -Math.PI / 2; W.lid.receiveShadow = true; scene.add(W.lid);
  W.paving = new THREE.Mesh(new THREE.PlaneGeometry(150, 120), std({ map: (() => { const t = TX.pavingTex(); t.repeat.set(16, 13); return t; })(), roughness: .8 }));
  W.paving.rotation.x = -Math.PI / 2; W.paving.position.set(0, .03, 82); W.paving.receiveShadow = true; scene.add(W.paving);

  // earth section (diorama cut face for section views)
  const CH = [[2.6, 0], [3.4, 0], [3.4, -1.0], [18, -1.0], [18, -5.8], [75, -5.8], [75, -6.6], [17.2, -6.6], [17.2, -1.9], [2.6, -1.9]];
  W.channel = CH;
  W.voidBack = new THREE.Mesh(shapeOf(CH.map(([r, y]) => ({ r, y }))), new THREE.MeshBasicMaterial({ color: '#1a120c', side: THREE.DoubleSide }));
  W.voidBack.rotation.y = -Math.PI / 2; W.voidBack.position.x = -.4; scene.add(W.voidBack);
  W.earthCap = new THREE.Mesh(shapeOf([{ r: -75, y: -40 }, { r: 75, y: -40 }, { r: 75, y: 0 }, { r: -75, y: 0 }], [CH]), std({ map: TX.earthTex(), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }));
  W.earthCap.material.map.repeat.set(.06, .1); W.earthCap.rotation.y = -Math.PI / 2; scene.add(W.earthCap);

  // ---------------------------------------------------------------- materials of the building
  W.M = {
    drum: bmat({ map: TX.brickTex(), roughness: .9 }),
    steps: bmat({ map: TX.concreteTex('#d8d0c2', 7), roughness: .9 }),
    domeOut: bmat({ map: TX.concreteTex('#c9bca5', 8), roughness: .85 }),
    inner: bmat({ map: TX.concreteTex('#d9ccb3', 9), roughness: .9 }),
    cut: bmat({ map: TX.concreteTex('#b8a98f', 10), roughness: .95 }),
    found: bmat({ map: TX.concreteTex('#a99a82', 11), roughness: 1 }),
    floor: bmat({ map: TX.concreteTex('#bdb19c', 12), roughness: .9 }),
  };
  W.M.found.map = W.M.found.map.clone(); W.M.found.map.repeat.set(40, 3); W.M.found.map.needsUpdate = true;
  const matList = ['drum', 'steps', 'domeOut', 'inner', 'cut'].map(k => W.M[k]);

  W.shell = new THREE.Mesh(new THREE.BufferGeometry(), matList); W.shell.castShadow = W.shell.receiveShadow = true; scene.add(W.shell);
  const capGeo = latheOf(capProfile(), () => 2); W.ocCap = new THREE.Mesh(mergeGeometries(capGeo.geos), W.M.domeOut); W.ocCap.castShadow = W.ocCap.receiveShadow = true; scene.add(W.ocCap);
  W.found = new THREE.Mesh(new THREE.BufferGeometry(), W.M.found); W.found.castShadow = W.found.receiveShadow = true; scene.add(W.found);
  W.floor = new THREE.Mesh(mergeGeometries(latheOf(floorProfile(), () => 0).geos), W.M.floor); W.floor.receiveShadow = true; scene.add(W.floor);

  let lastH = null, lastF = null;
  W.setBuild = (h) => {
    h = Math.round(h * 50) / 50; if (h === lastH) return; lastH = h;
    W.shell.geometry.dispose();
    const poly = h >= TOP + 1 ? shellProfile() : clipY(shellProfile(), Math.max(.02, h), 'below');
    const idx = { drum: 0, steps: 1, domeOut: 2, inner: 3, cut: 4 };
    const { geos, mats } = latheOf(poly, pts => idx[classify(pts)]);
    const g = mergeGeometries(geos, true); g.groups.forEach((gr, i) => gr.materialIndex = mats[i]);
    W.shell.geometry = g; W.shell.visible = h > .03;
    W.h = h; W.updateCaps();
    for (const ring of W.coffers) ring.vis = h >= ring.yTop - .01;
    W.ocCap.visible = h >= TOP - .05 && !W.ocOpen;
    for (const c of W.cornices) c.visible = h >= c.userData.y;
  };
  W.setFound = (fill) => {
    const y = -FD + FD * clamp(fill); const k = Math.round(y * 50) / 50; if (k === lastF) return; lastF = k;
    W.found.geometry.dispose(); W.fFill = fill;
    if (fill <= 0) { W.found.visible = false; return; }
    W.found.geometry = mergeGeometries(latheOf(clipY(foundationProfile(), k, 'below'), () => 0).geos); W.found.visible = true;
  };

  // exterior cornices on the drum
  W.cornices = [];
  for (const y of [12.6, 21.2, HD]) {
    const g = new THREE.Mesh(mergeGeometries(latheOf([{ r: RO - .05, y: y - .45, s: true }, { r: RO + .55, y: y - .1, s: true }, { r: RO + .55, y: y + .25, s: true }, { r: RO - .05, y: y + .25, s: true }], () => 0).geos), W.M.steps);
    g.userData.y = y; g.castShadow = true; scene.add(g); W.cornices.push(g); 
  }

  // ---------------------------------------------------------------- coffers (pockets + ribs + removable plugs)
  W.cofMat = bmat({ map: TX.concreteTex('#d3c5ab', 13), roughness: .9, side: THREE.DoubleSide });
  W.plugMat = bmat({ map: TX.concreteTex('#d9ccb3', 9), roughness: .9 });
  W.coffers = [];
  const quad = (arr, a, b, c, d) => { arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z); };
  const geoFrom = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const uv = new Float32Array(arr.length / 3 * 2); for (let i = 0; i < arr.length / 3; i++) { uv[i * 2] = (arr[i * 3] + arr[i * 3 + 2]) * .08; uv[i * 2 + 1] = arr[i * 3 + 1] * .08; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
  RINGS.forEach((rg, k) => {
    const { e0, e1 } = rg, he = e1 - e0;
    // pockets for coffer at azimuth 0
    const pk = [];
    const rect = (s) => ({ t0: -WTH + WTH * .13 * s, t1: WTH - WTH * .13 * s, a: e0 + he * .15 * s, b: e1 - he * .07 * s });
    for (let s = 0; s < 3; s++) {
      const q = rect(s), r0 = R + s * D / 3, r1 = R + (s + 1) * D / 3;
      const c0 = [P3(q.t0, q.a, r0), P3(q.t1, q.a, r0), P3(q.t1, q.b, r0), P3(q.t0, q.b, r0)];
      const c1 = [P3(q.t0, q.a, r1), P3(q.t1, q.a, r1), P3(q.t1, q.b, r1), P3(q.t0, q.b, r1)];
      for (let i = 0; i < 4; i++) quad(pk, c0[i], c0[(i + 1) % 4], c1[(i + 1) % 4], c1[i]);
      if (s < 2) {
        const n = rect(s + 1); const o = [P3(q.t0, q.a, r1), P3(q.t1, q.a, r1), P3(q.t1, q.b, r1), P3(q.t0, q.b, r1)];
        const ii = [P3(n.t0, n.a, r1), P3(n.t1, n.a, r1), P3(n.t1, n.b, r1), P3(n.t0, n.b, r1)];
        for (let i = 0; i < 4; i++) quad(pk, o[i], o[(i + 1) % 4], ii[(i + 1) % 4], ii[i]);
      }
    }
    const one = geoFrom(pk); const copies = [];
    for (let c = 0; c < NCOF; c++) { const g = one.clone(); g.rotateY((c + .5) * 2 * Math.PI / NCOF); copies.push(g); }
    const pockets = new THREE.Mesh(mergeGeometries(copies), W.cofMat); pockets.receiveShadow = true; pockets.castShadow = true;
    // ribs at R: vertical ribs between coffers + band above this ring
    const rb = []; const nextE0 = k < 4 ? RINGS[k + 1].e0 : e1; const step = 2 * Math.PI / NCOF;
    for (let c = 0; c < NCOF; c++) {
      const th = (c + .5) * step, ta = th + WTH, tb = th + step - WTH;
      for (let j = 0; j < 3; j++) { const ea = lerp(e0, e1, j / 3), eb = lerp(e0, e1, (j + 1) / 3); quad(rb, P3(ta, ea, R), P3(tb, ea, R), P3(tb, eb, R), P3(ta, eb, R)); }
      if (k < 4) for (let j = 0; j < 2; j++) { const t0 = th - step / 2 + j * step / 2, t1 = t0 + step / 2; quad(rb, P3(t0, e1, R), P3(t1, e1, R), P3(t1, nextE0, R), P3(t0, nextE0, R)); }
    }
    const ribs = new THREE.Mesh(geoFrom(rb), W.cofMat); ribs.receiveShadow = true; ribs.castShadow = true;
    // plug (fills one pocket), centred on its own centroid
    const pl = []; const NS = 3;
    const pt = (i, j, rad) => P3(lerp(-WTH, WTH, i / NS), lerp(e0, e1, j / NS), rad);
    for (let i = 0; i < NS; i++) for (let j = 0; j < NS; j++) quad(pl, pt(i, j, R), pt(i + 1, j, R), pt(i + 1, j + 1, R), pt(i, j + 1, R));
    const cr = [[0, 0], [NS, 0], [NS, NS], [0, NS]];
    for (let i = 0; i < 4; i++) { const [a1, b1] = cr[i], [a2, b2] = cr[(i + 1) % 4]; quad(pl, pt(a1, b1, R), pt(a2, b2, R), pt(a2, b2, R + D), pt(a1, b1, R + D)); }
    const pg = geoFrom(pl); const ce = (e0 + e1) / 2; const cen = P3(0, ce, R + D * .4); pg.translate(-cen.x, -cen.y, -cen.z);
    const plugs = [];
    for (let c = 0; c < NCOF; c++) {
      const piv = new THREE.Group(); piv.rotation.y = (c + .5) * step;
      const m = new THREE.Mesh(pg, W.plugMat); m.position.copy(cen); m.castShadow = true; m.receiveShadow = true; piv.add(m);
      m.userData = { home: cen.clone(), dir: new THREE.Vector3(0, -Math.sin(ce), -Math.cos(ce)) };
      scene.add(piv); plugs.push(m);
    }
    scene.add(pockets, ribs);
    const ring = { pockets, ribs, plugs, yTop: YC + (R + D) * Math.sin(Math.min(EZ1, nextE0)) + .3, e0, e1, vis: false };
    W.coffers.push(ring);
  });
  // removal progress per coffer: f(k, c) in [0,1] -> 0 = plug in place, 1 = gone
  W.setCoffers = (fn) => {
    W.coffers.forEach((ring, k) => {
      ring.pockets.visible = ring.ribs.visible = ring.vis;
      ring.plugs.forEach((m, c) => {
        const u = ring.vis ? fn(k, c) : 1; const solid = ring.vis && u < 1;
        m.visible = ring.vis && u < .999;
        if (!solid) return;
        const fly = Math.pow(u, 1.6) * 16, s = 1 - Math.pow(u, 3) * .9;
        m.position.copy(m.userData.home).addScaledVector(m.userData.dir, fly); m.position.y -= u * u * 6;
        m.rotation.set(u * 2.2, u * 1.3, u * .7); m.scale.setScalar(s);
      });
    });
  };

  // ---------------------------------------------------------------- section caps (half / quarter cut)
  const capMat = (c) => deformable(std({ map: TX.concreteTex(c, 14), roughness: .95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  W.capConcrete = capMat('#b9ab93');
  W.BANDS = [
    { y0: -9, y1: 0, name: 'TRAVERTINE', color: '#efe0bd', dens: '' },
    { y0: 0, y1: 12.6, name: 'TRAVERTINE + TUFF', color: '#d9b77e' },
    { y0: 12.6, y1: HD, name: 'TUFF + BRICK', color: '#c98351' },
    { y0: HD, y1: 37.0, name: 'BRICK', color: '#a9503a' },
    { y0: 37.0, y1: 50, name: 'PUMICE', color: '#6d6870' },
  ];
  W.bandMats = W.BANDS.map(b => capMat(b.color));
  W.wallHiMat = capMat('#7fe0a0'); W.wallHiMat.emissive = new THREE.Color('#1f8a45'); W.wallHiMat.emissiveIntensity = .5;
  W.capGroups = {};
  const placements = { a: -Math.PI / 2, b: Math.PI / 2, c: 0 };
  for (const k in placements) { const g = new THREE.Group(); g.rotation.y = placements[k]; scene.add(g); W.capGroups[k] = g; }
  W.capStyle = 'concrete'; W.capHighlight = null;
  const drainHoles = [[2.6, -1], [3.4, -1], [3.4, 0], [2.6, 0]];
  W.updateCaps = () => {
    const key = [W.cut, W.capStyle, W.h, W.fFill, W.ocCap.visible, W.floor.visible, !!W.drains, W.capReveal ? W.BANDS.map((b, i) => W.capReveal(i) > 0 ? 1 : 0).join('') : ''].join('|');
    if (key === W._capKey) return; W._capKey = key;
    for (const k in W.capGroups) { const g = W.capGroups[k]; while (g.children.length) { const c = g.children.pop(); c.geometry.dispose(); } }
    if (!W.cut) return;
    const keys = W.cut === 1 ? ['a', 'b'] : ['a', 'c'];
    const h = W.h ?? 0;
    const polys = [];
    if (h > .03) polys.push(h >= TOP + 1 ? shellProfile() : clipY(shellProfile(), h, 'below'));
    if (W.ocCap.visible) polys.push(capProfile());
    polys.push(clipY(foundationProfile(), -FD + FD * clamp(W.fFill ?? 1), 'below'));
    const floorPoly = floorProfile();
    for (const key of keys) {
      const g = W.capGroups[key];
      const add = (poly, mat, holes) => { if (poly.length < 3) return; const m = new THREE.Mesh(shapeOf(poly, holes), mat); m.receiveShadow = true; g.add(m); };
      for (const poly of polys) {
        if (W.capStyle === 'bands') W.BANDS.forEach((b, i) => { const p = clipY(clipY(poly, b.y0, 'above'), b.y1, 'below'); add(p, W.capReveal && W.capReveal(i) <= 0 ? W.capConcrete : W.bandMats[i]); });
        else if (W.capStyle === 'wallhi') { add(clipY(poly, HD, 'below'), W.wallHiMat); add(clipY(poly, HD, 'above'), W.capConcrete); }
        else add(poly, W.capConcrete);
      }
      if (W.floor.visible) add(floorPoly, W.capStyle === 'bands' ? W.bandMats[0] : W.capConcrete, W.drains ? [drainHoles] : []);
    }
  };
  W.setCut = (mode, style = 'concrete') => {
    W.voidBack.visible = mode === 1 && !!W.drains;
    if (mode === W.cut && style === W.capStyle && W._cutInit) { W.updateCaps(); return; }
    W._cutInit = true; W.cut = mode; W.capStyle = style;
    let planes = [], inter = false;
    if (mode === 1) planes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)];
    if (mode === 2) { planes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]; inter = true; }
    for (const m of [...W.bmats, ...W.extraClip]) { m.clippingPlanes = planes; m.clipIntersection = inter; m.clipShadows = true; }
    W.earthCap.visible = mode === 1; W.voidBack.visible = mode === 1 && !!W.drains;
    W.updateCaps();
  };
  W.extraClip = [W.groundMat, earthM];

  // ---------------------------------------------------------------- interior finish (final)
  W.skin = new THREE.Mesh(new THREE.CylinderGeometry(R - .04, R - .04, R, 128, 1, true, -Math.PI / 8, Math.PI * 2), bmat({ map: TX.interiorTex(), side: THREE.BackSide, roughness: .6 }));
  W.skin.position.y = R / 2; W.skin.receiveShadow = true; scene.add(W.skin);
  W.floorDeco = new THREE.Mesh(new THREE.CircleGeometry(R - .05, 128), bmat({ map: TX.floorTex(), roughness: .35 }));
  W.floorDeco.rotation.x = -Math.PI / 2; W.floorDeco.position.y = .025; W.floorDeco.receiveShadow = true; scene.add(W.floorDeco);
  W.drainDots = new THREE.Group(); scene.add(W.drainDots);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; const d = new THREE.Mesh(new THREE.CircleGeometry(.4, 16), bmat({ color: '#141210', roughness: 1 })); d.rotation.x = -Math.PI / 2; d.position.set(3 * Math.sin(a), .04, 3 * Math.cos(a)); W.drainDots.add(d); }
  W.niCols = new THREE.Group(); scene.add(W.niCols);
  const giallo = bmat({ map: TX.marbleTex('#e2c27f', 'rgba(150,100,40,.35)', 3), roughness: .4 });
  const white = bmat({ map: TX.marbleTex('#f4efe6', 'rgba(120,110,100,.3)', 4), roughness: .45 });
  for (let b = 1; b < 8; b++) for (const s of [-1, 1]) {
    const a = b * Math.PI / 4 + s * 3.2 * DEG; const g = new THREE.Group(); g.position.set(20.6 * Math.sin(a), 0, 20.6 * Math.cos(a));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.45, .52, 9.4, 20), giallo), 0, 5.1, 0, true));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.75, .5, 1.0, 16), white), 0, 10.3, 0));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.6, .4, 1.6), white), 0, .2, 0));
    W.niCols.add(g);
  }
  W.bronze = bmat({ color: '#9c7a3c', metalness: .8, roughness: .35 });
  W.ocRim = new THREE.Mesh(new THREE.TorusGeometry(ROC + .15, .32, 10, 64), W.bronze); W.ocRim.rotation.x = Math.PI / 2; W.ocRim.position.y = B.y + .05; scene.add(W.ocRim);

  // ---------------------------------------------------------------- portico (16 granite columns), intermediate block, pediment, doors
  W.portico = buildPortico(bmat, std);
  scene.add(W.portico.group);

  // ---------------------------------------------------------------- timber centering for the dome
  W.centering = new THREE.Group(); scene.add(W.centering);
  const woodM = bmat({ map: TX.woodTex(), roughness: .9 });
  W.cRibs = [];
  for (let i = 0; i < 24; i++) {
    const th = i / 24 * Math.PI * 2; const g = new THREE.Group(); g.rotation.y = th;
    const pts = []; for (let j = 0; j <= 16; j++) { const e = lerp(0, 76 * DEG, j / 16); pts.push(new THREE.Vector3(0, YC + (R - .5) * Math.sin(e), (R - .5) * Math.cos(e))); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .28, 5), woodM); tube.castShadow = true; g.add(tube);
    for (const e of [10, 30, 50, 68]) { const p = P3(0, e * DEG, R - .5); const post = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, p.y, 5), woodM); post.position.set(0, p.y / 2, p.z); post.castShadow = true; g.add(post); }
    W.centering.add(g); W.cRibs.push(g);
  }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 43, 6), woodM); tower.position.y = 21.5; W.centering.add(tower);

  // ---------------------------------------------------------------- scaffolding around the drum
  const poleM = bmat({ map: TX.woodTex(), roughness: .9 });
  W.poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .13, 1, 5), poleM, 64); W.poles.castShadow = true; scene.add(W.poles);
  W.scafRings = [];
  for (let k = 1; k <= 10; k++) for (const r of [RO + 1.0, RO + 2.2]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, .1, 4, 120), poleM); t.rotation.x = Math.PI / 2; t.position.y = k * 3; t.userData.y = k * 3; scene.add(t); W.scafRings.push(t); }
  const mtx = new THREE.Matrix4();
  W.setScaffold = (h, on = true) => {
    const top = Math.min(h + 2, HD + 1.5);
    for (let i = 0; i < 64; i++) { const a = (i >> 1) / 32 * Math.PI * 2 + .05; const r = i % 2 ? RO + 2.2 : RO + 1.0; mtx.makeScale(1, Math.max(.01, top), 1).setPosition(r * Math.sin(a), top / 2, r * Math.cos(a)); W.poles.setMatrixAt(i, mtx); }
    W.poles.instanceMatrix.needsUpdate = true; W.poles.visible = on && h > .5;
    for (const t of W.scafRings) t.visible = on && t.userData.y <= top;
  };

  // ---------------------------------------------------------------- Roman treadwheel cranes
  W.cranes = [0, 1, 2].map(i => { const c = makeTreadwheel(woodM); const a = [2.2, 3.6, 5.1][i]; c.group.position.set(37 * Math.sin(a), 0, 37 * Math.cos(a)); c.group.rotation.y = a + Math.PI; scene.add(c.group); return c; });

  // ---------------------------------------------------------------- workers
  const TUNIC = ['#e9e1cf', '#c9893e', '#9b3b2f', '#7c8a4c', '#d8c29a', '#6d7f99', '#b8a27a'];
  const SK = ['#e2b48c', '#c98f63', '#a46b45', '#f0c8a0', '#8d5a3b'];
  W.workers = [];
  for (let i = 0; i < 12; i++) {
    const r = rng(i * 31 + 7);
    const w = makeChar({ skin: SK[i % 5], shirt: TUNIC[i % 7], sleeve: SK[i % 5], pants: SK[i % 5], shoes: '#5a3a20', hair: ['#2a1d14', '#5b3a22', '#151515'][i % 3], hairStyle: 'short', money: ' ', moneyH: .01, seed: i + 3, scale: .56 });
    w.money.visible = false; w.root.traverse(o => { o.castShadow = false; });
    // tunic skirt
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .68, .55, 10), std({ color: TUNIC[i % 7] })); sk.position.y = .95; w.body.add(sk);
    scene.add(w.root); W.workers.push(w); w.root.visible = false; w.rnd = r;
  }
  // foreman for the outro (red tunic, bigger)
  W.foreman = makeChar({ skin: '#d9a57a', shirt: '#a3241f', sleeve: '#d9a57a', pants: '#d9a57a', shoes: '#4a2a14', hair: '#2a1d14', hairStyle: 'short', money: ' ', moneyH: .01, seed: 99, scale: .56 });
  W.foreman.money.visible = false; { const sk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .68, .55, 10), std({ color: '#a3241f' })); sk.position.y = .95; W.foreman.body.add(sk); }
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(.56, .56, .1, 12), std({ color: '#5a3a20' })); belt.position.y = 1.22; W.foreman.body.add(belt);
  scene.add(W.foreman.root); W.foreman.root.visible = false;
  // torch for a worker
  W.torchStick = new THREE.Group(); W.torchStick.add(new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .9, 6), std({ color: '#5a3a20' })));
  W.flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#ffb040'), color: '#ffcf70', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  W.flame.scale.set(.9, 1.3, 1); W.flame.position.y = .7; W.torchStick.add(W.flame); scene.add(W.torchStick); W.torchStick.visible = false;

  // ---------------------------------------------------------------- props
  W.props = buildProps(std, W);
  for (const k in W.props) if (W.props[k].isObject3D) scene.add(W.props[k]);
  W.city = buildCity(std); scene.add(W.city);
  return W;
}

export function glowTex(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeTreadwheel(woodM) {
  const group = new THREE.Group();
  const beam = (len, r = .22) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), woodM); m.castShadow = true; return m; };
  // wheel
  const wheel = new THREE.Group(); wheel.position.set(0, 2.6, -1.5);
  for (const x of [-.9, .9]) { const t = new THREE.Mesh(new THREE.TorusGeometry(2.4, .14, 6, 32), woodM); t.rotation.y = Math.PI / 2; t.position.x = x; t.castShadow = true; wheel.add(t); }
  for (let i = 0; i < 8; i++) { const s = beam(4.8, .08); s.rotation.x = i * Math.PI / 8; wheel.add(s); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const s = beam(1.8, .07); s.rotation.z = Math.PI / 2; s.position.set(0, 2.4 * Math.sin(a), 2.4 * Math.cos(a)); wheel.add(s); }
  group.add(wheel);
  // A-frame boom leaning towards the wall (+z local)
  const boom = new THREE.Group(); boom.rotation.x = .38; group.add(boom);
  for (const x of [-1.4, 1.4]) { const b = beam(17, .26); b.position.set(x * (1 - .0), 8.5, 0); b.rotation.z = -x * .06; boom.add(b); }
  const top = beam(3.4, .2); top.rotation.z = Math.PI / 2; top.position.y = 16.6; boom.add(top);
  // back stays
  for (const x of [-1.6, 1.6]) { const b = beam(17.5, .12); b.position.set(x, 8.2, -4.2); b.rotation.x = -.62; group.add(b); }
  // rope + load
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1, 4), new THREE.MeshStandardMaterial({ color: '#3b2a1a' })); group.add(rope);
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.0), new THREE.MeshStandardMaterial({ color: '#d8cdb5', roughness: .9 })); load.castShadow = true; group.add(load);
  const tip = new THREE.Vector3(0, 16.6 * Math.cos(.38), 16.6 * Math.sin(.38));
  const api = {
    group, wheel,
    set(t, phase = 0) {
      wheel.rotation.x = t * .8 + phase;
      const ly = 2 + (Math.sin(t * .5 + phase) * .5 + .5) * 10;
      load.position.set(0, ly, tip.z); load.rotation.y = Math.sin(t * .7 + phase) * .3;
      const len = tip.y - ly - .5; rope.scale.y = Math.max(.01, len); rope.position.set(0, ly + .5 + len / 2, tip.z);
    },
  };
  api.set(0); return api;
}

function buildPortico(bmat, std) {
  const group = new THREE.Group();
  const greyG = bmat({ map: TX.graniteTex('#8f9294', 6), roughness: .45 });
  const pinkG = bmat({ map: TX.graniteTex('#b98c80', 7), roughness: .45 });
  const marble = bmat({ map: TX.marbleTex('#efe8dc', 'rgba(120,110,100,.3)', 8), roughness: .55 });
  const marbleCut = bmat({ map: TX.marbleTex('#e4dccd', 'rgba(120,110,100,.3)', 9), roughness: .6 });
  const roofM = bmat({ color: '#7f868c', roughness: .6, metalness: .3 });
  const brick = bmat({ map: TX.brickTex(), roughness: .9 });
  const POD = 1.3, SH = 11.9;
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; };
  // podium + steps
  const podium = new THREE.Group(); group.add(podium);
  podium.add(box(36, POD, 17.5, marbleCut, 0, POD / 2, 41.5));
  for (let i = 0; i < 4; i++) podium.add(box(36, POD / 4 * (4 - i), 1.0, marbleCut, 0, POD / 8 * (4 - i), 50.75 + i));
  // intermediate block (brick)
  const block = new THREE.Group(); group.add(block);
  block.add(box(34, 29.5, 11.3, brick, 0, 14.75, 27.55));
  block.add(box(35, 1.0, 11.9, marble, 0, 29.9, 27.55));
  const ped2 = pediment(34, 6.2, 2.6, marble); ped2.position.set(0, 30.4, 33.2); block.add(ped2);
  // doors
  const doors = new THREE.Group(); doors.position.set(0, POD, 33.25); group.add(doors);
  const frame = box(9.4, 12.8, .6, marble, 0, 6.4, 0); doors.add(frame);
  const leaves = [];
  for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * 3.8, 0, .4); const leaf = box(3.8, 11.6, .3, bmat({ color: '#6b5428', metalness: .85, roughness: .38 }), -s * 1.9, 5.9, 0); piv.add(leaf); doors.add(piv); leaves.push(piv); }
  // columns
  const columns = [];
  const xs = i => -15.3 + i * 30.6 / 7;
  const positions = [];
  for (let i = 0; i < 8; i++) positions.push([xs(i), 47.6, greyG]);
  for (const i of [0, 2, 5, 7]) positions.push([xs(i), 42.6, pinkG]);
  for (const i of [0, 2, 5, 7]) positions.push([xs(i), 37.6, pinkG]);
  for (const [x, z, m] of positions) {
    const c = new THREE.Group(); c.position.set(x, POD, z);
    c.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.05, .55, 24), marble), 0, .28, 0, true));
    { const tor = at(new THREE.Mesh(new THREE.TorusGeometry(.8, .16, 8, 24), marble), 0, .62, 0); tor.rotation.x = Math.PI / 2; c.add(tor); }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.66, .76, SH, 28), m); shaft.position.y = .7 + SH / 2; shaft.castShadow = shaft.receiveShadow = true; c.add(shaft);
    const cap = corinthianCap(marble); cap.position.y = .7 + SH; c.add(cap);
    group.add(c); columns.push(c);
  }
  const colTop = POD + .7 + SH + 1.9;  // ~15.8
  // entablature + inscription
  const ent = new THREE.Group(); group.add(ent);
  ent.add(box(34, 1.4, 15.6, marble, 0, colTop + .7, 41.2));
  const frieze = box(34, 1.6, 15.4, marble, 0, colTop + 2.2, 41.2); ent.add(frieze);
  const ins = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.25), new THREE.MeshStandardMaterial({ map: TX.inscriptionTex(), roughness: .7 })); ins.position.set(0, colTop + 2.2, 48.92); ent.add(ins);
  ent.add(box(35.2, .8, 16.6, marble, 0, colTop + 3.4, 41.2));
  const ped = pediment(35.2, 7.4, 3.0, marble); ped.position.set(0, colTop + 3.8, 49.0); ent.add(ped);
  // pitched roof back to the block
  const roof = new THREE.Group(); ent.add(roof);
  for (const s of [-1, 1]) { const r = box(18.6, .5, 16.6, roofM, s * 8.6, colTop + 3.8 + 3.65, 40.5); r.rotation.z = -s * Math.atan2(7.4, 17.6); roof.add(r); }
  return { group, columns, podium, block, doors, leaves, ent, colTop };
}

function pediment(w, h, d, m) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), m); g.position.z = -d; g.castShadow = g.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(g);
  // raking cornice
  for (const sd of [-1, 1]) { const L = Math.hypot(w / 2, h) + .6; const c = new THREE.Mesh(new THREE.BoxGeometry(L, .55, d + .8), m); c.position.set(sd * w / 4, h / 2 + .2, -d / 2 + .1); c.rotation.z = -sd * Math.atan2(h, w / 2); c.castShadow = true; grp.add(c); }
  // tympanum recessed panel
  const ts = new THREE.Shape([new THREE.Vector2(-w / 2 + 2.4, .6), new THREE.Vector2(w / 2 - 2.4, .6), new THREE.Vector2(0, h - 1.2)]);
  const t = new THREE.Mesh(new THREE.ShapeGeometry(ts), new THREE.MeshStandardMaterial({ color: '#cfc5b3', roughness: .8 })); t.position.z = .02; grp.add(t);
  return grp;
}

function corinthianCap(m) {
  const g = new THREE.Group();
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.0, .7, 1.5, 20), m); bell.position.y = .75; bell.castShadow = true; g.add(bell);
  const leaf = new THREE.ConeGeometry(.22, .8, 4);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
    const a = (i + row * .5) / 8 * Math.PI * 2; const l = new THREE.Mesh(leaf, m); l.position.set(.82 * Math.sin(a), .4 + row * .5, .82 * Math.cos(a)); l.rotation.set(.25 * Math.cos(a), 0, -.25 * Math.sin(a)); g.add(l);
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const v = new THREE.Mesh(new THREE.TorusGeometry(.2, .07, 6, 12), m); v.position.set(1.05 * Math.sin(a), 1.4, 1.05 * Math.cos(a)); v.rotation.y = a; g.add(v); }
  const ab = new THREE.Mesh(new THREE.BoxGeometry(2.3, .4, 2.3), m); ab.position.y = 1.7; ab.castShadow = true; g.add(ab);
  return g;
}

function buildProps(std, W) {
  const P = {};
  // modern tower crane (crossed out in the hook)
  {
    const g = new THREE.Group(); const ym = std({ color: '#f2b51c', roughness: .5, metalness: .2 });
    const lat = std({ map: TX.latticeTex(), transparent: true, alphaTest: .5, side: THREE.DoubleSide, color: '#ffffff' });
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 38), lat); p.position.y = 19; p.rotation.y = i * Math.PI / 2; p.translateZ(1.1); p.castShadow = true; g.add(p); }
    const jib = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 46), ym); jib.position.set(0, 39, 10); jib.castShadow = true; g.add(jib);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 5), std({ color: '#666' })); cw.position.set(0, 37.6, -10); g.add(cw);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), ym); cab.position.set(0, 36.5, 1.5); g.add(cab);
    const hk = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 18, 4), std({ color: '#222' })); hk.position.set(0, 30, 26); g.add(hk);
    const base = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 6), std({ color: '#777' })); base.position.y = .5; g.add(base);
    P.towerCrane = g;
  }
  // rebar cage
  {
    const g = new THREE.Group(); const rm = std({ color: '#9a4b25', roughness: .6, metalness: .6 });
    const bar = new THREE.CylinderGeometry(.12, .12, 16, 6);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { const b = new THREE.Mesh(bar, rm); b.position.set(-8 + i * 2, 8, j ? 1.5 : -1.5); b.castShadow = true; g.add(b); }
    for (let k = 0; k < 9; k++) for (let j = 0; j < 2; j++) { const b = new THREE.Mesh(bar, rm); b.rotation.z = Math.PI / 2; b.position.set(0, k * 2 + .5, j ? 1.5 : -1.5); g.add(b); }
    P.rebar = g;
  }
  // steel I-beam
  {
    const s = new THREE.Shape(); const w = 1.6, h = 2.4, t = .25;
    s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, -h / 2 + t); s.lineTo(t / 2, -h / 2 + t); s.lineTo(t / 2, h / 2 - t); s.lineTo(w / 2, h / 2 - t); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.lineTo(-w / 2, h / 2 - t); s.lineTo(-t / 2, h / 2 - t); s.lineTo(-t / 2, -h / 2 + t); s.lineTo(-w / 2, -h / 2 + t); s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 22, bevelEnabled: false }), std({ color: '#8d969f', roughness: .45, metalness: .35 }));
    m.geometry.translate(0, 0, -11); m.castShadow = true; const g = new THREE.Group(); g.add(m); P.ibeam = g;
  }
  // giant toilet roll (same footprint as the drum)
  {
    const g = new THREE.Group(); const paper = std({ map: TX.paperTex(), roughness: .95 });
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(RO, RO, HD, 128, 1, true), paper); roll.position.y = HD / 2; roll.castShadow = true; g.add(roll);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HD, 96, 1, true), std({ color: '#b08a5a', roughness: .9, side: THREE.DoubleSide })); core.position.y = HD / 2; g.add(core);
    const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#f6f5f0'; x.fillRect(0, 0, 512, 512); x.strokeStyle = 'rgba(160,160,170,.35)'; x.lineWidth = 2; for (let r = 200; r < 256; r += 4) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const topM = std({ map: ringTex, roughness: .95 });
    const top = new THREE.Mesh(new THREE.RingGeometry(R, RO, 128, 1), topM); top.rotation.x = -Math.PI / 2; top.position.y = HD; g.add(top);
    // hanging sheet with perforations
    const sheetTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#fbfbf8'; x.fillRect(0, 0, 256, 1024); x.fillStyle = 'rgba(140,140,150,.6)'; for (let y = 140; y < 1024; y += 190) for (let i = 0; i < 256; i += 14) x.fillRect(i, y, 8, 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const sheet = new THREE.Mesh(new THREE.CylinderGeometry(RO + .12, RO + .12, 22, 16, 1, true, -.22, .44), std({ map: sheetTex, roughness: .95, side: THREE.DoubleSide }));
    sheet.position.y = HD - 11; g.add(sheet);
    P.roll = g;
  }
  // ordinary gable roof (rejected)
  {
    const s = new THREE.Shape([new THREE.Vector2(-30, 0), new THREE.Vector2(30, 0), new THREE.Vector2(0, 14)]);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 60, bevelEnabled: false }), std({ color: '#b4532f', roughness: .8 }));
    m.geometry.translate(0, 0, -30); m.castShadow = true; const g = new THREE.Group(); g.add(m); P.gable = g;
  }
  // hologram dome + inscribed sphere
  {
    const g = new THREE.Group(); g.position.y = YC;
    const hm = new THREE.MeshBasicMaterial({ color: '#5ee6ff', wireframe: true, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm); g.add(dome);
    const lower = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hm.clone()); lower.material.opacity = .22; g.add(lower);
    const fill = new THREE.Mesh(new THREE.SphereGeometry(R - .1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2ab8ff', transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); g.add(fill);
    g.userData = { dome, lower, fill }; P.holo = g;
  }
  // pumice demo: tub of water, floating pumice, sinking travertine
  {
    const g = new THREE.Group(); g.position.set(400, 0, 0);
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(3, 2.6, 3, 40, 1, true), std({ map: TX.woodTex(), roughness: .8, side: THREE.DoubleSide })); tub.position.y = 1.5; g.add(tub);
    for (const y of [.5, 2.5]) { const b = new THREE.Mesh(new THREE.TorusGeometry(3 - (y / 3) * .4 + .04, .08, 6, 40), std({ color: '#555', metalness: .8, roughness: .4 })); b.rotation.x = Math.PI / 2; b.position.y = y; g.add(b); }
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.9, 40), std({ color: '#3f8fb8', roughness: .08, metalness: .2, transparent: true, opacity: .82 })); water.rotation.x = -Math.PI / 2; water.position.y = 2.6; g.add(water);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), std({ color: '#2d5068' })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = .05; g.add(bottom);
    const rockGeo = (seed, s) => { const geo = new THREE.IcosahedronGeometry(s, 3); const p = geo.attributes.position; const r = rng(seed); const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + (Math.sin(v.x * 3 + seed) * Math.sin(v.y * 4) * Math.sin(v.z * 3.5)) * .18); p.setXYZ(i, v.x, v.y * .8, v.z); } geo.computeVertexNormals(); return geo; };
    const pum = new THREE.Mesh(rockGeo(3, .8), std({ map: TX.pumiceTex(), roughness: 1 })); pum.castShadow = true; g.add(pum);
    const trav = new THREE.Mesh(rockGeo(9, .75), std({ map: TX.concreteTex('#e8dcc0', 2), roughness: .9 })); trav.castShadow = true; g.add(trav);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 32), std({ map: TX.groundTex(), roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = .01; ground.receiveShadow = true; g.add(ground);
    g.userData = { pum, trav, water }; P.tub = g;
  }
  // rain + clouds + puddle + light beam
  {
    const N = 900; const pos = new Float32Array(N * 6);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: .55, fog: false }));
    rain.frustumCulled = false; const r = rng(5); const seeds = Array.from({ length: N }, () => [r(), r(), r()]);
    rain.userData.update = (t, cx, cz, rad, top, bottom, len = 1.6) => {
      for (let i = 0; i < N; i++) {
        const [a, b, c] = seeds[i]; const ang = a * Math.PI * 2, rr = Math.sqrt(b) * rad;
        const span = top - bottom; const y = top - ((t * 28 + c * span) % span);
        const x = cx + rr * Math.cos(ang), z = cz + rr * Math.sin(ang);
        pos.set([x, y, z, x - .1, y + len, z], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
    };
    P.rain = rain;
    const cl = new THREE.Group(); const ct = TX.cloudTex(); const cr = rng(8);
    for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, color: '#5d636b', transparent: true, depthWrite: false, opacity: .95, fog: false })); s.scale.set(70 + cr() * 50, 30 + cr() * 14, 1); s.position.set((cr() - .5) * 160, 62 + cr() * 18, (cr() - .5) * 160); cl.add(s); }
    P.clouds = cl;
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 48), std({ color: '#6b7d88', roughness: .05, metalness: .5, transparent: true, opacity: .7 })); puddle.rotation.x = -Math.PI / 2; puddle.position.y = .05; P.puddle = puddle;
    const bt = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); return t; })();
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { opacity: { value: .3 }, color: { value: new THREE.Color('#fff0cc') } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
        void main() { vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float opacity; uniform vec3 color; varying vec3 vN; varying vec3 vV; varying float vY;
        void main() { float f = pow(abs(dot(normalize(vN), normalize(vV))), 6.0); float g = smoothstep(0.0, 0.75, vY); gl_FragColor = vec4(color * f * g * opacity, 1.0); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(ROC, ROC * 1.04, 60, 48, 1, true), beamMat);
    beam.geometry.translate(0, -30, 0); beam.material.opacity = .3; Object.defineProperty(beamMat, 'opacity', { get() { return beamMat.uniforms.opacity.value; }, set(v) { if (beamMat.uniforms) beamMat.uniforms.opacity.value = v; } }); P.beam = beam;
  }
  return P;
}

function buildCity(std) {
  const g = new THREE.Group(); const r = rng(123);
  const walls = ['#d9c3a0', '#e2cfae', '#c9a77f', '#e8d9bd', '#cfae86'].map(c => std({ color: c, roughness: .9 }));
  const roof = std({ color: '#b5603d', roughness: .8 });
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 95 + r() * 260; const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (z > 20 && Math.abs(x) < 70 && d < 200) continue;           // keep the piazza in front of the portico open
    const w = 12 + r() * 22, h = 8 + r() * 14, dd = 12 + r() * 22;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), walls[i % 5]); b.position.set(x, h / 2, z); b.rotation.y = r() * .4 - .2 + Math.round(a / (Math.PI / 2)) * Math.PI / 2; b.castShadow = d < 150; b.receiveShadow = true; g.add(b);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, dd) * .72, 4, 4), roof); rf.position.set(x, h + 2, z); rf.rotation.y = b.rotation.y + Math.PI / 4; rf.scale.set(w / Math.max(w, dd), 1, dd / Math.max(w, dd)); g.add(rf);
  }
  const pine = std({ color: '#3f5a2c', roughness: .9 }), trunk = std({ color: '#5a4030' }), cyp = std({ color: '#2f4a26', roughness: .9 });
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 70 + r() * 200; const x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 25 && Math.abs(x) < 60) continue;
    if (r() < .5) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.5, .7, 10, 6), trunk); t.position.set(x, 5, z); g.add(t); const c = new THREE.Mesh(new THREE.SphereGeometry(6, 10, 6), pine); c.scale.y = .45; c.position.set(x, 11, z); c.castShadow = true; g.add(c); }
    else { const c = new THREE.Mesh(new THREE.ConeGeometry(2.2, 16, 8), cyp); c.position.set(x, 8, z); c.castShadow = true; g.add(c); }
  }
  return g;
}

import * as THREE from 'three';
import { rbox, mat, mesh, canvasTex } from './lib.js';

// ---------- dog faces ----------
const cache = new Map();
function dogFace(expr, o) {
  const key = expr + JSON.stringify(o); if (cache.has(key)) return cache.get(key);
  const t = canvasTex(256, 128, (g) => {
    const ink = '#161010';
    const eye = (x, y) => {
      if (expr === 'sleepy') { g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 2, 13, .15 * Math.PI, .85 * Math.PI); g.stroke(); return; }
      if (expr === 'happy') { g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 6, 14, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); return; }
      const r = expr === 'shock' ? 19 : 16; const lx = expr === 'embarrassed' ? -6 : 0, ly = expr === 'embarrassed' ? 4 : 0;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(x + lx, y + 2 + ly, expr === 'shock' ? 7 : 11, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + lx - 4, y - 3 + ly, 4, 0, 7); g.fill();
    };
    eye(84, 70); eye(172, 70);
    if (expr === 'focused' || expr === 'grumpy') { g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(64, 46); g.lineTo(100, expr === 'grumpy' ? 56 : 50); g.moveTo(192, 46); g.lineTo(156, expr === 'grumpy' ? 56 : 50); g.stroke(); }
    if (expr === 'embarrassed') { g.fillStyle = 'rgba(255,90,110,.55)'; g.beginPath(); g.ellipse(54, 100, 20, 9, 0, 0, 7); g.ellipse(202, 100, 20, 9, 0, 0, 7); g.fill(); }
    if (o.glasses) { g.strokeStyle = '#222'; g.lineWidth = 5; g.beginPath(); g.arc(84, 70, 24, 0, 7); g.moveTo(196, 70); g.arc(172, 70, 24, 0, 7); g.moveTo(108, 66); g.lineTo(148, 66); g.stroke(); }
  });
  cache.set(key, t); return t;
}

// ---------- dog ----------
export function makeDog(o = {}) {
  const c = { color: '#d9a05b', belly: '#f3dcb8', ear: '#a86a34', size: 1, collar: null, poodle: false, spots: null, longEars: true, ...o };
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const furM = mat(c.color, { roughness: .9 }), bellyM = mat(c.belly, { roughness: .9 }), earM = mat(c.ear, { roughness: .9 });
  const torso = mesh(rbox(c.poodle ? .5 : .62, c.poodle ? .48 : .55, 1.1, .2), furM, 0, .78, 0); body.add(torso);
  if (c.spots) for (let i = 0; i < 6; i++) { const s = mesh(rbox(.2, .05, .2, .08), mat(c.spots), (i % 2 ? .2 : -.15), 1.06, -.4 + i * .16); body.add(s); }
  // legs
  const legs = [];
  [[-.2, .38], [.2, .38], [-.2, -.38], [.2, -.38]].forEach(([x, z]) => {
    const p = new THREE.Group(); p.position.set(x, .62, z);
    p.add(mesh(rbox(.17, .56, .17, .07), furM, 0, -.28, 0)); p.add(mesh(rbox(.2, .1, .24, .05), bellyM, 0, -.57, .03));
    if (c.poodle) p.add(mesh(new THREE.SphereGeometry(.15, 12, 10), mat('#ffffff'), 0, -.48, 0));
    body.add(p); legs.push(p);
  });
  // head
  const head = new THREE.Group(); head.position.set(0, 1.08, .58); body.add(head);
  head.add(mesh(rbox(.56, .5, .5, .18), furM, 0, .1, 0));
  head.add(mesh(rbox(.32, .22, .3, .1), bellyM, 0, -.04, .3)); head.add(mesh(rbox(.14, .1, .08, .04), mat('#1a1212'), 0, .04, .46));
  head.add(mesh(rbox(.14, .04, .04, .02), mat('#c0505a'), 0, -.12, .45));
  const faceMat = new THREE.MeshStandardMaterial({ map: dogFace('neutral', c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.52, .26), faceMat); face.position.set(0, .2, .256); head.add(face);
  const ears = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(sx * .27, .3, -.02); head.add(e);
    if (c.poodle) e.add(mesh(new THREE.SphereGeometry(.17, 12, 10), mat('#ffffff'), sx * .04, -.22, 0));
    else if (c.longEars) e.add(mesh(rbox(.1, .4, .26, .05), earM, sx * .03, -.18, 0));
    else { const pe = mesh(rbox(.14, .22, .08, .03), earM, 0, .1, 0); e.add(pe); }
    ears.push(e);
  }
  if (c.poodle) head.add(mesh(new THREE.SphereGeometry(.24, 14, 12), mat('#ffffff'), 0, .44, -.04));
  // tail
  const tail = new THREE.Group(); tail.position.set(0, .95, -.55); body.add(tail);
  tail.add(mesh(rbox(.1, .1, .42, .04), furM, 0, 0, -.2)); tail.rotation.x = -.7;
  if (c.poodle) tail.add(mesh(new THREE.SphereGeometry(.15, 12, 10), mat('#ffffff'), 0, 0, -.42));
  // collar
  if (c.collar) { body.add(mesh(rbox(.48, .1, .42, .05), mat(c.collar), 0, .95, .5)); body.add(mesh(new THREE.CylinderGeometry(.06, .06, .02, 12).rotateX(Math.PI / 2), mat('#ffcc33', { metalness: .9, roughness: .25 }), 0, .85, .72)); }
  // backpack
  const pack = new THREE.Group(); pack.add(mesh(rbox(.5, .32, .5, .1), mat('#3a86ff'), 0, 1.15, -.05)); pack.add(mesh(rbox(.3, .1, .06, .03), mat('#ffd23f'), 0, 1.12, .22)); pack.visible = false; body.add(pack);
  root.scale.setScalar(c.size);
  const api = {
    root, body, head, legs, tail, ears, pack, cfg: c,
    setExpr(e, extra = {}) { const k = e + JSON.stringify(extra); if (api._k === k) return; api._k = k; faceMat.map = dogFace(e, { ...c, ...extra }); faceMat.needsUpdate = true; },
    pose(p = {}) {
      const ph = p.phase || 0, run = p.run || 0;
      body.position.y = run ? Math.abs(Math.sin(ph)) * .12 * run : (p.bob || 0);
      body.rotation.x = p.sit ? -.55 * p.sit : (run ? Math.sin(ph * 2) * .04 : 0);
      body.position.z = p.sit ? -.15 * p.sit : 0;
      const s = Math.sin(ph) * .9 * run;
      legs[0].rotation.x = s; legs[1].rotation.x = s * .8; legs[2].rotation.x = -s; legs[3].rotation.x = -s * .8;
      if (p.sit) { legs[0].rotation.x = legs[1].rotation.x = .55 * p.sit; legs[2].rotation.x = legs[3].rotation.x = -1.0 * p.sit; }
      tail.rotation.y = Math.sin((p.t || 0) * (p.wag || 10)) * (p.wagAmt ?? .5); tail.rotation.x = -.7 - (p.tailUp || 0);
      head.rotation.set((p.pitch || 0) + (p.sit ? .45 * p.sit : 0), p.yaw || 0, p.roll || 0);
      ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * ((p.earUp || 0) + (run ? Math.sin(ph * 2) * .25 : 0)); });
    },
  };
  api.pose(); return api;
}

export const BISCUIT = { color: '#d9a05b', belly: '#f6e0bf', ear: '#9a5e2c', collar: '#e63946', size: .82 };
export const POODLE = { color: '#f4f2ee', belly: '#ffffff', ear: '#ffffff', poodle: true, collar: '#c77dff', size: .78 };
export const DOG_VARIANTS = [
  { color: '#2a2422', belly: '#d8c8b0', ear: '#1a1412', size: 1.15 },
  { color: '#f4f4f4', belly: '#ffffff', ear: '#222', spots: '#222', size: 1.0 },
  { color: '#8a5a3a', belly: '#d8b890', ear: '#5a3420', size: .65, longEars: false },
  { color: '#c8c0b0', belly: '#efe8dc', ear: '#8a8278', size: 1.3 },
  { color: '#e8c070', belly: '#fff0d0', ear: '#c09040', size: .9 },
  { color: '#5a4a40', belly: '#c8a888', ear: '#3a2a20', size: .55, longEars: false },
  { color: '#b0603a', belly: '#f0c8a0', ear: '#7a3a1a', size: 1.05, longEars: false },
  { color: '#3a3a44', belly: '#a0a0b0', ear: '#22222a', size: .8 },
];

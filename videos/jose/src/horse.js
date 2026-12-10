// Stylized horse with gallop / walk cycles, saddle and rider mount point.
import * as THREE from 'three';
import { mat, mesh, rbox } from './lib.js';

const seg = (r0, r1, len) => new THREE.CylinderGeometry(r1, r0, len, 14, 1, false).translate(0, -len / 2, 0);
export function makeHorse(o = {}) {
  const coat = new THREE.MeshPhysicalMaterial({ color: o.coat || '#6a4128', roughness: .55, sheen: .5, sheenColor: new THREE.Color('#c89068') });
  const dark = mat(o.mane || '#1d130d', { roughness: .7 }), hoofM = mat('#2a2018', { roughness: .6 });
  const root = new THREE.Group(); const body = new THREE.Group(); body.position.y = 1.32; root.add(body);
  const barrel = mesh(new THREE.CapsuleGeometry(.36, .95, 8, 20).rotateX(Math.PI / 2), coat); barrel.scale.set(.92, 1, 1); body.add(barrel);
  body.add(mesh(new THREE.SphereGeometry(.4, 20, 16), coat, 0, .02, -.58)); // rump
  body.add(mesh(new THREE.SphereGeometry(.37, 20, 16), coat, 0, .04, .55)); // chest
  // neck + head
  const neck = new THREE.Group(); neck.position.set(0, .2, .7); neck.rotation.x = .85; body.add(neck);
  const nm = mesh(new THREE.CylinderGeometry(.17, .29, .85, 16).translate(0, .4, 0), coat); nm.scale.set(.8, 1, 1.15); neck.add(nm);
  for (let i = 0; i < 8; i++) { const m = mesh(rbox(.07, .16, .12, .03), dark, 0, .08 + i * .1, -.17 + i * .005); m.rotation.x = .2; neck.add(m); }
  const head = new THREE.Group(); head.position.set(0, .82, .02); head.rotation.x = 1.35; head.scale.setScalar(1.2); neck.add(head);
  const hm = mesh(new THREE.CapsuleGeometry(.13, .5, 6, 14), coat, 0, .3, 0); hm.scale.set(.75, 1, 1.0); head.add(hm);
  head.add(mesh(new THREE.SphereGeometry(.14, 14, 12), coat, 0, .56, .01));
  const muz = mesh(new THREE.SphereGeometry(.125, 14, 12), mat(o.muzzle || '#3a2618', { roughness: .6 }), 0, .64, .03); muz.scale.set(.85, .7, .95); head.add(muz);
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.ConeGeometry(.045, .16, 8), coat, s * .07, -.06, -.06)).rotation.set(-.4, 0, s * .2);
    const e = mesh(new THREE.SphereGeometry(.035, 12, 10), new THREE.MeshPhysicalMaterial({ color: '#120a06', roughness: .15, clearcoat: 1 }), s * .105, .1, -.03); head.add(e);
  }
  if (o.blaze) head.add(mesh(rbox(.05, .4, .02, .02), mat('#efe6da'), 0, .3, -.125));
  head.add(mesh(new THREE.TorusGeometry(.13, .012, 6, 20).rotateX(Math.PI / 2), mat('#3a2414'), 0, .45, .0)); // bridle
  // tail
  const tail = new THREE.Group(); tail.position.set(0, .15, -.92); body.add(tail);
  const tm = mesh(new THREE.CapsuleGeometry(.07, .6, 4, 10).translate(0, -.35, 0), dark); tm.scale.set(1, 1, .6); tail.add(tm); tail.rotation.x = .35;
  // saddle + blanket
  const saddle = new THREE.Group(); saddle.position.set(0, .34, .05); body.add(saddle);
  if (o.saddle !== false) {
    saddle.add(mesh(rbox(.62, .05, .66, .02), mat(o.blanket || '#8a2a24', { roughness: .9 }), 0, -.02, 0)).rotation.x = 0;
    saddle.add(mesh(rbox(.42, .1, .5, .05), mat('#5a3418', { roughness: .5 }), 0, .04, 0));
    saddle.add(mesh(new THREE.CylinderGeometry(.03, .04, .14, 10), mat('#4a2a12'), 0, .14, .22));
    for (const s of [-1, 1]) { saddle.add(mesh(new THREE.CylinderGeometry(.006, .006, .45, 4), mat('#2a1a0e'), s * .25, -.2, 0)); saddle.add(mesh(new THREE.TorusGeometry(.045, .01, 6, 12), mat('#9a8a6a', { metalness: .6 }), s * .26, -.44, 0)); }
  }
  const seat = new THREE.Group(); seat.position.set(0, .1, -.04); saddle.add(seat);
  // legs
  const legs = [];
  for (const [x, z, front] of [[-.2, .55, 1], [.2, .55, 1], [-.2, -.6, 0], [.2, -.6, 0]]) {
    const up = new THREE.Group(); up.position.set(x, -.12, z); body.add(up);
    up.add(mesh(seg(front ? .12 : .16, .075, .55), coat));
    const kn = new THREE.Group(); kn.position.y = -.55; up.add(kn);
    kn.add(mesh(new THREE.SphereGeometry(.075, 10, 8), coat));
    kn.add(mesh(seg(.065, .055, .52), coat));
    const hoof = mesh(new THREE.CylinderGeometry(.065, .085, .1, 12), hoofM, 0, -.56, .01); kn.add(hoof);
    if (o.socks) kn.add(mesh(new THREE.CylinderGeometry(.068, .07, .16, 12), mat('#efe6da'), 0, -.44, 0));
    legs.push({ up, kn, front });
  }
  root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  const api = {
    root, body, neck, head, tail, seat, legs,
    // mode: 'stand' | 'walk' | 'gallop' | 'down' (lying), ph = cycle phase
    pose(mode = 'stand', ph = 0, t = 0) {
      body.position.set(0, 1.32, 0); body.rotation.set(0, 0, 0); neck.rotation.set(.85, 0, 0); head.rotation.set(1.35, 0, 0); tail.rotation.set(.35 + Math.sin(t * 1.3) * .05, Math.sin(t * .9) * .15, 0);
      legs.forEach(l => { l.up.rotation.set(0, 0, 0); l.kn.rotation.set(0, 0, 0); });
      if (mode === 'stand') { neck.rotation.x += Math.sin(t * .7) * .04; head.rotation.x += Math.sin(t * .5 + 1) * .05; body.position.y += Math.sin(t * 1.6) * .005; }
      if (mode === 'walk' || mode === 'gallop') {
        const g = mode === 'gallop', A = g ? .75 : .35;
        const offs = g ? [0, .25, .55, .75] : [0, .5, .75, .25];
        legs.forEach((l, i) => { const p = (ph / (2 * Math.PI) + offs[i]) % 1 * 2 * Math.PI; const sw = Math.sin(p);
          l.up.rotation.x = (l.front ? -1 : 1) * sw * A * (l.front ? .9 : .8) - (g ? (l.front ? .15 : -.1) : 0);
          l.kn.rotation.x = l.front ? Math.max(0, Math.cos(p)) * A * 1.7 : -Math.max(0, Math.cos(p)) * A * .9; });
        body.position.y += g ? Math.sin(ph * 2) * .06 - .03 : Math.abs(Math.sin(ph * 2)) * .02;
        body.rotation.x = g ? Math.sin(ph + 1) * .08 : 0;
        neck.rotation.x += g ? Math.sin(ph + 2.2) * .12 + .15 : Math.sin(ph * 2) * .04;
        tail.rotation.x = g ? 1.0 + Math.sin(ph * 2) * .15 : .4;
      }
      if (mode === 'rear') { body.rotation.x = -.5; body.position.y = 1.55; legs.forEach(l => { if (l.front) { l.up.rotation.x = -1.2; l.kn.rotation.x = -1.6; } else { l.up.rotation.x = .5; } }); neck.rotation.x = .1; }
      if (mode === 'down') { body.position.y = .62; body.rotation.z = 1.15; legs.forEach((l, i) => { l.up.rotation.x = (l.front ? -.9 : .7); l.kn.rotation.x = l.front ? 1.6 : -1.2; }); neck.rotation.set(.35, 0, -.9); head.rotation.x = 1.5; tail.rotation.x = 1.2; }
    },
  };
  api.pose(); return api;
}
// put a rider (human api) onto a horse
export function mount(h, rider) { h.seat.add(rider.root); rider.root.position.set(0, -.04 / rider.S, 0); rider.root.rotation.set(0, 0, 0); }

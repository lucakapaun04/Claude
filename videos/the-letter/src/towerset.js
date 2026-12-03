import * as THREE from 'three';
import { rbox, box, mat, mesh, canvasTex, glowSpriteTex, rng, stoneTex, plankTex } from './lib.js';

const gcache = {};
export function glow(color, size, opacity = 1) {
  gcache[color] ||= glowSpriteTex(color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gcache[color], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
}
export const envTex = canvasTex(256, 160, (g) => {
  g.fillStyle = '#f3ead6'; g.fillRect(0, 0, 256, 160); g.strokeStyle = '#c8b898'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 86); g.lineTo(256, 0); g.stroke();
  g.fillStyle = '#9a1c1c'; g.beginPath(); g.arc(128, 86, 18, 0, 7); g.fill();
});
export function envelope(name = null) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .02, .32), [mat('#e8dcc4'), mat('#e8dcc4'), new THREE.MeshStandardMaterial({ map: envTex }), mat('#e8dcc4'), mat('#e8dcc4'), mat('#e8dcc4')]); g.add(m);
  if (name) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.3, .07), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(256, 64, (c) => { c.fillStyle = '#2a1a10'; c.font = '900 44px Mont'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 128, 34); }) })); l.rotation.x = -Math.PI / 2; l.position.set(0, .012, -.09); g.add(l); }
  return g;
}

// the room at the top of the clock tower
export function buildTowerRoom() {
  const scene = new THREE.Scene(); const R = { scene };
  scene.fog = new THREE.FogExp2('#1a120c', .03);
  R.hemi = new THREE.HemisphereLight('#d8b080', '#2a1a10', .9);
  for (const [x, z] of [[5, 3], [-5, 3]]) { const fl = new THREE.PointLight('#ffb870', 10, 12, 1.4); fl.position.set(x, 5, z); scene.add(fl); } scene.add(R.hemi);
  const st = stoneTex('#6a6058', 4); st.repeat.set(8, 3);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 12, 40, 1, true), mat('#fff', { map: st, side: THREE.BackSide, roughness: .95 })); wall.position.y = 6; wall.receiveShadow = true; scene.add(wall);
  const fl = plankTex('#5a3c26', 9); fl.repeat.set(6, 6); scene.add(mesh(new THREE.CircleGeometry(8, 40).rotateX(-Math.PI / 2), mat('#fff', { map: fl }), 0, .01, 0, false, true));
  // the back of the giant clock face: a glowing round window on the wall (z = -8)
  const face = canvasTex(1024, 1024, (g) => {
    const gr = g.createRadialGradient(512, 512, 50, 512, 512, 512); gr.addColorStop(0, '#fff3c8'); gr.addColorStop(1, '#f0b860'); g.fillStyle = gr; g.beginPath(); g.arc(512, 512, 500, 0, 7); g.fill();
    g.save(); g.translate(1024, 0); g.scale(-1, 1); g.fillStyle = 'rgba(60,40,20,.85)'; g.font = '900 96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * Math.PI * 2; g.fillText(n, 512 + Math.sin(a) * 400, 512 - Math.cos(a) * 400); }); g.restore();
    g.strokeStyle = 'rgba(60,40,20,.9)'; g.lineWidth = 18; g.beginPath(); g.arc(512, 512, 500, 0, 7); g.stroke();
  });
  R.clockWin = new THREE.Mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshBasicMaterial({ map: face, toneMapped: false })); R.clockWin.position.set(0, 6.4, -7.9); scene.add(R.clockWin);
  R.hands = new THREE.Group(); R.hands.position.set(0, 6.4, -7.85); scene.add(R.hands);
  const hm = new THREE.MeshBasicMaterial({ color: '#2a1a10' });
  R.hHand = new THREE.Group(); R.hHand.add(mesh(box(.22, 2.0, .05), hm, 0, .9, 0, false, false)); R.hands.add(R.hHand);
  R.mHand = new THREE.Group(); R.mHand.add(mesh(box(.14, 3.0, .05), hm, 0, 1.4, 0, false, false)); R.hands.add(R.mHand);
  R.setTime = (h, m) => { R.mHand.rotation.z = m / 60 * Math.PI * 2; R.hHand.rotation.z = ((h % 12) + m / 60) / 12 * Math.PI * 2; }; // mirrored: seen from behind
  R.setTime(7, 10);
  const shaft = new THREE.SpotLight('#ffd9a0', 70, 30, .55, .7, 1.2); shaft.position.set(0, 6.4, -7.4); shaft.target.position.set(0, 0, 2); shaft.castShadow = true; shaft.shadow.mapSize.set(2048, 2048); scene.add(shaft, shaft.target); R.shaft = shaft;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 10, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe0a8', transparent: true, opacity: .06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  beam.position.set(0, 3.6, -3.2); beam.rotation.x = Math.PI / 2 - .55; scene.add(beam);
  // shelves around the wall stuffed with envelopes
  const r = rng(7); const N = 5200; const env = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .05, .32), new THREE.MeshStandardMaterial({ color: '#efe4cc', roughness: .9 }), N); let k = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (let s = 0; s < 14; s++) {
    const a = (s / 14) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - Math.PI * 1.5), Math.cos(a - Math.PI * 1.5))) < .55) continue; // leave the clock window free
    const sh = new THREE.Group(); sh.position.set(Math.cos(a) * 7.3, 0, Math.sin(a) * 7.3); sh.rotation.y = -a - Math.PI / 2; scene.add(sh);
    sh.add(mesh(box(3.0, 9, .9), mat('#3a2616'), 0, 4.5, -.1)); for (let row = 0; row < 8; row++) sh.add(mesh(box(3.0, .08, .9), mat('#4a3020'), 0, .5 + row * 1.1, .05));
    for (let row = 0; row < 8; row++) for (let c = 0; c < 5 && k < N; c++) { const n = 10 + Math.floor(r() * 9); for (let j = 0; j < n && k < N; j++) { const p = new THREE.Vector3(-1.1 + c * .55 + (r() - .5) * .05, .56 + row * 1.1 + j * .055, .1); sh.localToWorld(p); e.set(0, -a - Math.PI / 2 + (r() - .5) * .3, 0); q.setFromEuler(e); m4.compose(p, q, one); env.setMatrixAt(k++, m4); } }
  }
  // piles on the floor
  for (let p = 0; p < 22 && k < N; p++) { const a = r() * 6.28, d = 3 + r() * 3.5; const cx = Math.cos(a) * d, cz = Math.sin(a) * d; if (cz < -4.5 && Math.abs(cx) < 3.5) continue; const n = 15 + Math.floor(r() * 25); for (let j = 0; j < n && k < N; j++) { e.set((r() - .5) * .2, r() * 6, (r() - .5) * .2); q.setFromEuler(e); m4.compose(new THREE.Vector3(cx + (r() - .5) * .6, .03 + j * .05, cz + (r() - .5) * .6), q, one); env.setMatrixAt(k++, m4); } }
  env.count = k; env.castShadow = true; env.receiveShadow = true; scene.add(env);
  // desk, chair, candle, quill
  scene.add(mesh(rbox(3.0, .16, 1.6, .04), mat('#4a2c18', { roughness: .5 }), 0, 1.6, .4)); for (const [x, z] of [[-1.35, -.3], [1.35, -.3], [-1.35, 1.1], [1.35, 1.1]]) scene.add(mesh(box(.14, 1.6, .14), mat('#3a2010'), x, .8, z));
  const ch = new THREE.Group(); ch.position.set(0, 0, 1.8); scene.add(ch); ch.add(mesh(rbox(1.1, .14, 1.0, .04), mat('#5a3420'), 0, 1.0, 0), mesh(rbox(1.1, 1.6, .14, .04), mat('#5a3420'), 0, 1.85, .45)); for (const [x, z] of [[-.45, -.4], [.45, -.4], [-.45, .4], [.45, .4]]) ch.add(mesh(box(.08, 1.0, .08), mat('#3a2010'), x, .5, z));
  scene.add(mesh(new THREE.CylinderGeometry(.09, .09, .4, 12), mat('#f4ecd8'), -1.0, 1.88, .1)); R.flame = glow('#ffb040', .6, 1); R.flame.position.set(-1.0, 2.15, .1); scene.add(R.flame);
  R.candle = new THREE.PointLight('#ffa050', 4, 6, 1.5); R.candle.position.set(-1.0, 2.3, .1); scene.add(R.candle);
  for (let j = 0; j < 14; j++) { const s = envelope(); s.position.set(.9 + (j % 2) * .05, 1.7 + j * .025, .2); s.rotation.y = (r() - .5) * .3; scene.add(s); }
  R.paper = mesh(box(.5, .01, .7), mat('#f6eedc'), -.2, 1.69, .7); scene.add(R.paper);
  // drifting letters in the air
  R.drift = []; for (let i = 0; i < 40; i++) { const d = envelope(); d.scale.setScalar(.8); scene.add(d); d.userData = { a: r() * 6.28, rad: 2 + r() * 5, h: 2 + r() * 7, sp: .05 + r() * .1, rot: r() * 6 }; R.drift.push(d); }
  R.dust = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 300 }, () => new THREE.Vector3((r() - .5) * 8, r() * 9, -6 + r() * 10))), new THREE.PointsMaterial({ map: glowSpriteTex('#ffe8c0'), size: .08, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .7 })); scene.add(R.dust);
  R.update = (t) => { R.drift.forEach(d => { const u = d.userData; const a = u.a + t * u.sp; d.position.set(Math.cos(a) * u.rad, u.h + Math.sin(t * .5 + u.rot) * .3, Math.sin(a) * u.rad); d.rotation.set(Math.sin(t * .7 + u.rot) * .5, a * 2, Math.cos(t * .5 + u.rot) * .4); }); R.candle.intensity = 3.5 + Math.sin(t * 13) * .4 + Math.sin(t * 7.1) * .3; R.flame.scale.setScalar(.55 + Math.sin(t * 15) * .04); R.dust.rotation.y = t * .02; };
  return R;
}

// clock tower building (exterior) for the day town
export function makeClockTower() {
  const g = new THREE.Group(); const st = stoneTex('#8a8278', 2); st.repeat.set(2, 6);
  g.add(mesh(box(8, 28, 8), mat('#fff', { map: st }), 0, 14, 0));
  g.add(mesh(box(8.8, .8, 8.8), mat('#6a625a'), 0, 28.2, 0));
  const roof = new THREE.CylinderGeometry(0, 6.6, 8, 4); roof.rotateY(Math.PI / 4); g.add(mesh(roof, mat('#2a3440'), 0, 32.6, 0));
  const face = canvasTex(512, 512, (c) => { c.fillStyle = '#f4ecd8'; c.beginPath(); c.arc(256, 256, 246, 0, 7); c.fill(); c.lineWidth = 14; c.strokeStyle = '#2a1a10'; c.stroke(); c.fillStyle = '#2a1a10'; c.font = '900 46px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * Math.PI * 2; c.fillText(n, 256 + Math.sin(a) * 196, 256 - Math.cos(a) * 196); }); });
  const fm = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40), mat('#fff', { map: face, emissive: '#fff2c8', emissiveMap: face, emissiveIntensity: .25 })); fm.position.set(0, 22, 4.02); g.add(fm);
  const hm = mat('#1a1008'); const hh = new THREE.Group(); hh.position.set(0, 22, 4.08); g.add(hh); hh.add(mesh(box(.22, 1.8, .05), hm, 0, .8, 0, false, false)); hh.rotation.z = -.4;
  const mh = new THREE.Group(); mh.position.set(0, 22, 4.1); g.add(mh); mh.add(mesh(box(.14, 2.7, .05), hm, 0, 1.25, 0, false, false)); mh.rotation.z = -1.1;
  g.add(mesh(box(2.2, 4, .2), mat('#3a2416'), 0, 2, 4.05)); for (const r of [.4, -.4]) { const b = mesh(box(3, .3, .1), mat('#6a4a2a'), 0, 2.2, 4.2); b.rotation.z = r; g.add(b); }
  for (let i = 0; i < 4; i++) g.add(mesh(box(.9, 1.6, .1), mat('#1a1a22'), -2.2 + (i % 2) * 4.4, 9 + Math.floor(i / 2) * 7, 4.03));
  return g;
}

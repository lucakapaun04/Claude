import * as THREE from 'three';
import { rbox, mat, mesh, canvasTex, numberTex, rng } from './lib.js';

// ---------- faces ----------
const EXPR = {
  neutral: { eye: 1, pupil: 1, brow: 0, browY: 0, mouth: 'smile' },
  calm: { eye: .9, pupil: 1, brow: 0, browY: 0, mouth: 'flat' },
  scared: { eye: 1.25, pupil: .7, brow: -0.45, browY: -10, mouth: 'o' },
  shocked: { eye: 1.45, pupil: .5, brow: -0.25, browY: -22, mouth: 'open' },
  worried: { eye: 1.05, pupil: .95, brow: -0.5, browY: -6, mouth: 'frown' },
  cry: { eye: 1.0, pupil: .95, brow: -0.6, browY: -8, mouth: 'wobble', tears: true },
  urgent: { eye: 1.15, pupil: .85, brow: -0.5, browY: -8, mouth: 'open' },
  sleep: { eye: 0, pupil: 1, brow: 0, browY: 4, mouth: 'flat', closed: true },
  stern: { eye: .8, pupil: .9, brow: 0.5, browY: 4, mouth: 'flat' },
  wary: { eye: .9, pupil: .8, brow: 0.25, browY: 0, mouth: 'frown' },
  fear: { eye: 1.2, pupil: .65, brow: -0.4, browY: -10, mouth: 'open' },
  sad: { eye: .95, pupil: 1, brow: -0.5, browY: -4, mouth: 'frown' },
  blink: { eye: 0, pupil: 1, brow: 0, browY: 0, mouth: 'flat', closed: true },
};
const faceCache = new Map();
function faceTex(expr, o) {
  const key = expr + JSON.stringify(o);
  if (faceCache.has(key)) return faceCache.get(key);
  const E = EXPR[expr];
  const t = canvasTex(512, 512, (g) => {
    const S = 2; g.scale(S, S);
    const ink = '#1b1414';
    const eyes = [[84, 118], [172, 118]];
    // blush
    if (o.blush) { g.fillStyle = 'rgba(255,110,110,.28)'; g.beginPath(); g.ellipse(64, 158, 20, 10, 0, 0, 7); g.ellipse(192, 158, 20, 10, 0, 0, 7); g.fill(); }
    eyes.forEach(([x, y], i) => {
      const side = i ? 1 : -1;
      if (E.closed) {
        g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y - 4, 20, .15 * Math.PI, .85 * Math.PI); g.stroke();
      } else {
        const rx = 24, ry = 29 * E.eye;
        g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 5;
        g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.stroke();
        const pr = 15 * E.pupil, px = x + (o.look || 0) * 6, py = y + 3 + (o.lookY || 0) * 6;
        g.fillStyle = o.iris || '#4a2c1a'; g.beginPath(); g.ellipse(px, py, pr, Math.min(pr, ry - 3), 0, 0, 7); g.fill();
        g.fillStyle = '#0a0606'; g.beginPath(); g.arc(px, py, pr * .55, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(px - pr * .4, py - pr * .45, pr * .38, 0, 7); g.fill();
        g.beginPath(); g.arc(px + pr * .35, py + pr * .35, pr * .15, 0, 7); g.fill();
        if (o.lids) { g.fillStyle = o.skin; g.beginPath(); g.ellipse(x, y - ry * .9, rx + 3, ry * .55, 0, 0, 7); g.fill(); }
      }
      if (o.glasses) { g.strokeStyle = '#2a2a33'; g.lineWidth = 5; g.beginPath(); g.roundRect(x - 33, y - 28, 66, 56, 14); g.stroke(); }
      // brows
      g.strokeStyle = o.browColor || ink; g.lineWidth = 9; g.lineCap = 'round';
      const by = y - 44 + E.browY - (E.eye > 1 ? (E.eye - 1) * 30 : 0);
      // brow>0 = angry (inner end low), brow<0 = worried (inner end high)
      g.beginPath(); g.moveTo(x - 20 * side, by + E.brow * 14); g.lineTo(x + 20 * side, by - E.brow * 14); g.stroke();
    });
    if (o.glasses) { g.beginPath(); g.moveTo(117, 116); g.lineTo(139, 116); g.stroke(); }
    if (E.tears || o.tears) {
      g.fillStyle = 'rgba(140,210,255,.9)';
      [[66, 150], [190, 152]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 6, 12, 0, 0, 7); g.fill(); });
      g.strokeStyle = 'rgba(160,220,255,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 130); g.lineTo(66, 150); g.moveTo(186, 132); g.lineTo(190, 152); g.stroke();
    }
    if (o.mustache) { g.fillStyle = '#3a2416'; g.beginPath(); g.ellipse(112, 172, 24, 10, .2, 0, 7); g.ellipse(144, 172, 24, 10, -.2, 0, 7); g.fill(); }
    // mouth
    g.strokeStyle = ink; g.fillStyle = '#5a1f22'; g.lineWidth = 6; g.lineCap = 'round';
    const mx = 128, my = 190;
    switch (E.mouth) {
      case 'smile': g.beginPath(); g.arc(mx, my - 14, 20, .2 * Math.PI, .8 * Math.PI); g.stroke(); break;
      case 'flat': g.beginPath(); g.moveTo(mx - 14, my); g.lineTo(mx + 14, my); g.stroke(); break;
      case 'frown': g.beginPath(); g.arc(mx, my + 16, 18, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); break;
      case 'o': g.beginPath(); g.ellipse(mx, my, 9, 12, 0, 0, 7); g.fill(); g.stroke(); break;
      case 'open': g.beginPath(); g.ellipse(mx, my + 2, 15, 20, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#c95a64'; g.beginPath(); g.ellipse(mx, my + 13, 9, 6, 0, 0, 7); g.fill(); break;
      case 'wobble': g.beginPath(); g.moveTo(mx - 20, my + 4);
        for (let i = 0; i <= 8; i++) g.lineTo(mx - 20 + i * 5, my + 4 + (i % 2 ? -4 : 3)); g.stroke(); break;
    }
  });
  faceCache.set(key, t); return t;
}

// ---------- number holograms ----------
export function makeNumber(text, color, height = .55, glow) {
  const tex = numberTex(text, color, glow);
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.set(height * tex.userData.aspect, height, 1);
  s.userData = { baseH: height, text, color };
  s.renderOrder = 10;
  return s;
}
export function setNumber(s, text, color = s.userData.color) {
  if (s.userData.text === text && s.userData.color === color) return;
  const tex = numberTex(text, color);
  s.material.map = tex; s.material.needsUpdate = true;
  s.scale.set(s.userData.baseH * tex.userData.aspect, s.userData.baseH, 1);
  s.userData.text = text; s.userData.color = color;
}

// ---------- character ----------
export const GREEN = '#3dff7a', RED = '#ff2a2a', WHITE = '#f4f8ff';

export function makeChar(o = {}) {
  const c = {
    skin: '#f2c49b', shirt: '#888', pants: '#334', shoes: '#222', hair: '#222', hairStyle: 'short', iris: '#4a2c1a', scale: 1,
    number: '0', numColor: GREEN, numH: .55, ...o,
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body); // body bob
  const skinM = mat(c.skin), shirtM = mat(c.shirt), pantsM = mat(c.pants), shoeM = mat(c.shoes), hairM = mat(c.hair, { roughness: .9 });
  // legs
  const legs = [];
  for (const sx of [-.26, .26]) {
    const pivot = new THREE.Group(); pivot.position.set(sx, 1.0, 0);
    pivot.add(mesh(rbox(.48, .95, .5, .1), pantsM, 0, -.47, 0));
    pivot.add(mesh(rbox(.5, .2, .62, .08), shoeM, 0, -.92, .05));
    if (c.shoeSole) pivot.add(mesh(rbox(.52, .06, .64, .03), mat(c.shoeSole), 0, -1.0, .05));
    body.add(pivot); legs.push(pivot);
  }
  // torso
  const torso = new THREE.Group(); torso.position.y = 1.0; body.add(torso);
  torso.add(mesh(rbox(1.04, 1.02, .56, .14), shirtM, 0, .5, 0));
  if (c.coat) { // long coat skirt
    torso.add(mesh(rbox(1.12, .62, .64, .14), shirtM, 0, -.12, 0));
    torso.add(mesh(rbox(.06, 1.5, .02, .01), mat('#3b4426'), 0, .2, .33));
  }
  if (c.pocket) torso.add(mesh(rbox(.62, .3, .05, .04), mat(c.pocket), 0, .22, .28));
  if (c.strings) for (const sx of [-.13, .13]) torso.add(mesh(rbox(.04, .3, .04, .015), mat('#fff8e0'), sx, .72, .3));
  if (c.apron) torso.add(mesh(rbox(.86, 1.2, .04, .04), mat('#f7f4ee'), 0, .3, .3));
  if (c.badge) torso.add(mesh(rbox(.14, .16, .04, .03), mat('#e8c34a', { metalness: .8, roughness: .3 }), -.26, .74, .3));
  if (c.vest) torso.add(mesh(rbox(1.08, .9, .6, .14), mat(c.vest), 0, .52, 0));
  let locket = null;
  if (c.locket) {
    locket = new THREE.Group(); locket.position.set(0, .62, .31);
    const lm = mat('#d8dde8', { metalness: .9, roughness: .25, emissive: '#3a4050' });
    locket.add(mesh(new THREE.TorusGeometry(.07, .022, 8, 16), lm));
    locket.add(mesh(rbox(.04, .2, .03, .01), lm, 0, -.15, 0));
    locket.add(mesh(rbox(.08, .03, .03, .01), lm, .03, -.2, 0));
    locket.add(mesh(rbox(.06, .03, .03, .01), lm, .025, -.14, 0));
    torso.add(locket);
    const chain = mesh(new THREE.TorusGeometry(.26, .01, 4, 24, Math.PI), mat('#c9ced8', { metalness: .9, roughness: .3 }), 0, .95, .29); chain.rotation.z = Math.PI; torso.add(chain);
  }
  if (c.hoodBack) torso.add(mesh(rbox(.8, .3, .25, .1), shirtM, 0, .98, -.25));
  // arms
  const arms = [];
  for (const sx of [-.74, .74]) {
    const pivot = new THREE.Group(); pivot.position.set(sx, 1.88, 0);
    pivot.add(mesh(rbox(.42, .82, .44, .12), c.sleeve ? mat(c.sleeve) : shirtM, 0, -.38, 0));
    pivot.add(mesh(rbox(.38, .24, .4, .1), skinM, 0, -.9, 0));
    body.add(pivot); arms.push(pivot);
  }
  // head
  const head = new THREE.Group(); head.position.y = 2.05; body.add(head);
  const headM = mesh(rbox(.92, .84, .84, .2), skinM, 0, .44, 0); head.add(headM);
  const faceMat = new THREE.MeshStandardMaterial({ transparent: true, roughness: .6, map: faceTex('neutral', c), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.84, .78), faceMat); face.position.set(0, .44, .425); head.add(face);
  // hair
  const H = c.hairStyle;
  if (H === 'messy') {
    head.add(mesh(rbox(.98, .3, .9, .12), hairM, 0, .86, -.02));
    head.add(mesh(rbox(.98, .6, .3, .1), hairM, 0, .62, -.3));
    const r = rng(12);
    for (let i = 0; i < 7; i++) { const tuft = mesh(rbox(.26, .22, .3, .08), hairM, -.36 + i * .12, .95 + r() * .06, .28 - r() * .25); tuft.rotation.set((r() - .5) * .6, r(), (r() - .5) * .8); head.add(tuft); }
    for (let i = 0; i < 4; i++) { const f = mesh(rbox(.24, .18, .14, .06), hairM, -.3 + i * .2, .78, .4); f.rotation.z = (i - 1.5) * .25; head.add(f); }
    for (const sx of [-.47, .47]) head.add(mesh(rbox(.08, .4, .5, .03), hairM, sx, .62, -.08));
  } else if (H === 'bun') {
    head.add(mesh(rbox(.98, .24, .9, .11), hairM, 0, .88, -.02));
    head.add(mesh(rbox(.98, .66, .32, .1), hairM, 0, .58, -.3));
    for (const sx of [-.48, .48]) head.add(mesh(rbox(.08, .5, .62, .03), hairM, sx, .6, -.04));
    head.add(mesh(new THREE.SphereGeometry(.26, 16, 12), hairM, 0, 1.02, -.32));
    const fringe = mesh(rbox(.6, .14, .1, .05), hairM, -.12, .8, .41); fringe.rotation.z = .2; head.add(fringe);
    const strand = mesh(rbox(.06, .36, .06, .02), hairM, .38, .58, .42); strand.rotation.z = -.15; head.add(strand);
  } else if (H === 'short') {
    head.add(mesh(rbox(.96, .22, .88, .1), hairM, 0, .86, -.02));
    head.add(mesh(rbox(.96, .5, .3, .1), hairM, 0, .66, -.3));
  } else if (H === 'grayBun') {
    head.add(mesh(rbox(.96, .22, .88, .1), hairM, 0, .86, -.02));
    head.add(mesh(new THREE.SphereGeometry(.2, 12, 10), hairM, 0, .98, -.36));
  } else if (H === 'long') {
    head.add(mesh(rbox(.98, .24, .9, .11), hairM, 0, .88, -.02));
    head.add(mesh(rbox(1.0, 1.0, .34, .1), hairM, 0, .45, -.3));
    for (const sx of [-.49, .49]) head.add(mesh(rbox(.1, .9, .5, .04), hairM, sx, .45, -.1));
  }
  if (c.hat === 'chef') { head.add(mesh(new THREE.CylinderGeometry(.42, .38, .3, 16), mat('#ffffff'), 0, .98, 0)); head.add(mesh(new THREE.SphereGeometry(.5, 16, 10), mat('#ffffff'), 0, 1.3, 0)); }
  if (c.hat === 'cap') { head.add(mesh(rbox(.98, .26, .92, .1), mat(c.hatColor || '#a33'), 0, .95, 0)); head.add(mesh(rbox(.9, .05, .4, .02), mat(c.hatColor || '#a33'), 0, .85, .55)); }
  if (c.hat === 'helmet') {
    head.add(mesh(rbox(1.02, .5, .96, .2), mat('#15171c', { roughness: .35, metalness: .4 }), 0, .9, -.02));
    head.add(mesh(rbox(1.0, .14, .1, .04), mat('#2a2e38', { roughness: .2, metalness: .6 }), 0, .72, .46));
  }
  if (c.hat === 'beanie') head.add(mesh(rbox(.98, .34, .92, .14), mat(c.hatColor || '#554'), 0, .9, 0));
  // hood (falls back)
  let hood = null;
  if (c.hood) {
    hood = new THREE.Group(); hood.position.set(0, .2, -.5); head.add(hood);
    const hm = mat(c.hoodColor || c.shirt);
    hood.add(mesh(rbox(1.16, .2, 1.08, .1), hm, 0, .86, .5));
    hood.add(mesh(rbox(1.16, 1.0, .22, .1), hm, 0, .4, .02));
    for (const sx of [-.56, .56]) hood.add(mesh(rbox(.14, .95, 1.04, .06), hm, sx, .4, .5));
  }
  // number hologram
  const num = makeNumber(c.number, c.numColor, c.numH);
  num.position.y = 3.35 + c.numH * .35; root.add(num);
  root.scale.setScalar(c.scale);

  const api = {
    root, body, head, arms, legs, torso, num, face, hood, locket, cfg: c, expr: 'neutral',
    setExpr(e, extra = {}) { const key = e + JSON.stringify(extra); if (api._ek === key) return; api._ek = key; faceMat.map = faceTex(e, { ...c, ...extra }); faceMat.needsUpdate = true; },
    // pose: all params optional, deterministic
    pose(p = {}) {
      const w = p.walk || 0, amp = p.amp ?? (p.run ? 1.1 : .55);
      const sw = Math.sin(w) * amp;
      legs[0].rotation.x = p.legL ?? sw; legs[1].rotation.x = p.legR ?? -sw;
      arms[0].rotation.x = p.armL ?? -sw * (p.run ? 1.2 : .9); arms[1].rotation.x = p.armR ?? sw * (p.run ? 1.2 : .9);
      arms[0].rotation.z = p.armLz ?? -.06; arms[1].rotation.z = p.armRz ?? .06;
      body.position.y = (p.bob ?? (w ? Math.abs(Math.cos(w)) * (p.run ? .16 : .06) : 0)) + (p.y || 0);
      body.rotation.x = p.lean ?? (p.run ? .18 : 0);
      body.rotation.z = p.tilt || 0;
      head.rotation.y = p.yaw || 0; head.rotation.x = p.pitch || 0; head.rotation.z = p.roll || 0;
      torso.rotation.y = p.twist || 0;
    },
  };
  api.pose();
  return api;
}

// standard cast (consistent designs)
export const BOY = { skin: '#f0c094', shirt: '#e3a81f', sleeve: '#e3a81f', pants: '#26406e', shoes: '#f4f4f4', shoeSole: '#d6d6d6', hair: '#141218', hairStyle: 'messy', iris: '#4a2a14', pocket: '#c38d10', strings: true, hoodBack: true, number: '8,412', numColor: RED, numH: 1.05, scale: .86, blush: true };
export const MOM = { skin: '#f3c9a6', shirt: '#5c6b34', sleeve: '#5c6b34', pants: '#2c2f35', shoes: '#3a2a20', hair: '#a5441f', hairStyle: 'bun', iris: '#3c6b4a', coat: true, locket: true, number: '1', numColor: WHITE, numH: .9, browColor: '#6d2a12', lids: false };
export const BAKER = { skin: '#eab38c', shirt: '#f4f1ea', sleeve: '#f4f1ea', pants: '#3a3a44', shoes: '#222', hair: '#3a2416', hairStyle: 'short', hat: 'chef', mustache: true, apron: true };
export const TEACHER = { skin: '#d8a27a', shirt: '#6b4b8a', sleeve: '#6b4b8a', pants: '#4a4a52', shoes: '#33201a', hair: '#9a9aa2', hairStyle: 'grayBun', glasses: true };
export const GUARD = { skin: '#e0b088', shirt: '#1b1e26', sleeve: '#1b1e26', pants: '#14161c', shoes: '#0b0b0e', hair: '#222', hairStyle: 'short', hat: 'helmet', badge: true };

const SHIRTS = ['#7a8b99', '#9b6b5a', '#5f7d6a', '#8c7a9e', '#b09060', '#6a7fa0', '#a07070', '#708060', '#c0a080', '#5a6a7a'];
const PANTS = ['#2f3542', '#3d3a36', '#45403a', '#2b3a4a', '#4a3b30'];
const SKINS = ['#f2c49b', '#e0a983', '#c78d65', '#8d5a3b', '#f5d0b0', '#a8714d'];
const HAIRS = ['#2a1d14', '#5b3a22', '#a07a40', '#151515', '#7a4a2a', '#c9b48a'];
export function townsperson(seed, extra = {}) {
  const r = rng(seed * 7919 + 13);
  const pick = a => a[Math.floor(r() * a.length)];
  const styles = ['short', 'short', 'long', 'bun', 'grayBun'];
  const hats = [null, null, null, 'cap', 'beanie'];
  return makeChar({ skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(PANTS), shoes: '#2a2522', hair: pick(HAIRS), hairStyle: pick(styles), hat: pick(hats), hatColor: pick(['#6a3030', '#304a6a', '#555']), iris: '#3a2a1a', ...extra });
}

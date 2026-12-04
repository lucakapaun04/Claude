import * as THREE from 'three';
import { rbox, mat, mesh, canvasTex, rng } from './lib.js';

// ---------------------------------------------------------------- faces
const EXPR = {
  neutral: { eye: 1, pupil: 1, brow: 0, browY: 0, mouth: 'smile' },
  happy: { eye: .9, pupil: 1.05, brow: -.1, browY: -4, mouth: 'grin' },
  sad: { eye: .95, pupil: 1.1, brow: -.6, browY: -2, mouth: 'frown' },
  cry: { eye: 1.0, pupil: 1.15, brow: -.65, browY: -4, mouth: 'wobble', tears: true },
  laugh: { eye: 0, pupil: 1, brow: .1, browY: -6, mouth: 'laugh', closed: 'happy' },
  smug: { eye: .6, pupil: .9, brow: .35, browY: 2, mouth: 'smirk' },
  shocked: { eye: 1.5, pupil: .5, brow: -.2, browY: -22, mouth: 'open' },
  jaw: { eye: 1.6, pupil: .45, brow: -.2, browY: -26, mouth: 'jaw' },
  dollar: { eye: 1.5, pupil: 1, brow: -.2, browY: -24, mouth: 'jaw', dollar: true },
  plead: { eye: 1.3, pupil: 1.45, brow: -.65, browY: -10, mouth: 'smallsmile', shine: true },
  fake: { eye: .9, pupil: 1, brow: -.3, browY: -4, mouth: 'grin' },
  ashamed: { eye: .8, pupil: 1, brow: -.55, browY: 0, mouth: 'frown', lookDown: true },
  amazed: { eye: 1.4, pupil: 1.2, brow: -.3, browY: -20, mouth: 'o', shine: true },
  sleep: { eye: 0, pupil: 1, brow: 0, browY: 4, mouth: 'flat', closed: 'sleep' },
  kind: { eye: .85, pupil: 1.1, brow: -.25, browY: -2, mouth: 'smile', shine: true },
  determined: { eye: .9, pupil: 1, brow: .2, browY: 0, mouth: 'smallsmile' },
  deadpan: { eye: .5, pupil: 1, brow: .05, browY: 6, mouth: 'flat' },
  scheme: { eye: .55, pupil: .9, brow: .55, browY: 2, mouth: 'grin' },
  nervous: { eye: 1.1, pupil: .7, brow: -.5, browY: -8, mouth: 'wobble', sweat: true },
  hopeful: { eye: 1.2, pupil: 1.3, brow: -.35, browY: -10, mouth: 'smallsmile', shine: true },
};
const faceCache = new Map();
function faceTex(expr, o) {
  const key = expr + JSON.stringify(o);
  if (faceCache.has(key)) return faceCache.get(key);
  const E = EXPR[expr];
  const t = canvasTex(512, 512, (g) => {
    g.scale(2, 2);
    const ink = '#1b1414';
    if (o.freckles) { g.fillStyle = 'rgba(170,90,50,.55)'; for (const [x, y] of [[60, 160], [72, 168], [52, 170], [196, 160], [184, 168], [204, 170]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } }
    if (o.blush || E.mouth === 'laugh') { g.fillStyle = 'rgba(255,110,110,.3)'; g.beginPath(); g.ellipse(62, 150, 20, 10, 0, 0, 7); g.ellipse(194, 150, 20, 10, 0, 0, 7); g.fill(); }
    [[84, 118], [172, 118]].forEach(([x, y], i) => {
      const side = i ? 1 : -1;
      if (o.blink && !E.closed) { g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 22, y + 2); g.quadraticCurveTo(x, y + 9, x + 22, y + 2); g.stroke(); }
      else if (E.closed === 'sleep') { g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 4, 20, .15 * Math.PI, .85 * Math.PI); g.stroke(); }
      else if (E.closed === 'happy') { g.strokeStyle = ink; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 8, 20, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); }
      else if (o.shades) { /* sunglasses drawn below */ }
      else {
        const rx = 25, ry = 30 * E.eye;
        g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 5;
        g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.stroke();
        if (E.dollar) {
          g.fillStyle = '#1aa34a'; g.font = '900 52px Mont'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + 3);
        } else {
          const pr = 15 * E.pupil, px = x + (o.look || 0) * 6, py = y + 3 + (E.lookDown ? 10 : 0) + (o.lookY || 0) * 7;
          g.fillStyle = o.iris || '#5a3a1a'; g.beginPath(); g.ellipse(px, py, pr, Math.min(pr, ry - 3), 0, 0, 7); g.fill();
          g.fillStyle = '#0a0606'; g.beginPath(); g.arc(px, py, pr * .55, 0, 7); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(px - pr * .4, py - pr * .45, pr * (E.shine ? .5 : .36), 0, 7); g.fill();
          g.beginPath(); g.arc(px + pr * .35, py + pr * .35, pr * .17, 0, 7); g.fill();
        }
      }
      g.strokeStyle = o.browColor || ink; g.lineWidth = 9; g.lineCap = 'round';
      const by = y - 44 + E.browY - (E.eye > 1 ? (E.eye - 1) * 30 : 0);
      g.beginPath(); g.moveTo(x - 20 * side, by + E.brow * 14); g.lineTo(x + 20 * side, by - E.brow * 14); g.stroke();
    });
    if (o.shades && !E.closed) {
      g.fillStyle = '#111'; g.beginPath(); g.roundRect(48, 96, 72, 46, 14); g.roundRect(136, 96, 72, 46, 14); g.fill();
      g.fillRect(116, 104, 24, 8); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(58, 104, 22, 8); g.fillRect(146, 104, 22, 8);
    }
    if (o.old) { g.strokeStyle = 'rgba(120,70,50,.55)'; g.lineWidth = 3; g.lineCap = 'round'; for (const y of [44, 54]) { g.beginPath(); g.moveTo(92, y); g.quadraticCurveTo(128, y - 6, 164, y); g.stroke(); } for (const x of [54, 202]) { g.beginPath(); g.arc(x, 150, 16, 1.1 * Math.PI, 1.6 * Math.PI); g.stroke(); } g.beginPath(); g.moveTo(92, 200); g.quadraticCurveTo(84, 182, 96, 168); g.moveTo(164, 200); g.quadraticCurveTo(172, 182, 160, 168); g.stroke(); }
    if (E.sweat) { g.fillStyle = 'rgba(120,200,255,.95)'; g.beginPath(); g.moveTo(214, 70); g.quadraticCurveTo(226, 96, 214, 102); g.quadraticCurveTo(202, 96, 214, 70); g.fill(); }
    if (o.glasses && !E.closed) { g.strokeStyle = '#1a1a1a'; g.lineWidth = 6; g.beginPath(); g.roundRect(50, 88, 68, 58, 14); g.roundRect(138, 88, 68, 58, 14); g.moveTo(118, 112); g.lineTo(138, 112); g.stroke(); }
    if (o.mustache) { g.fillStyle = '#3a2416'; g.beginPath(); g.ellipse(112, 172, 24, 10, .2, 0, 7); g.ellipse(144, 172, 24, 10, -.2, 0, 7); g.fill(); }
    if (E.tears) {
      g.fillStyle = 'rgba(120,200,255,.95)';
      [[64, 156], [192, 158]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 7, 14, 0, 0, 7); g.fill(); });
    }
    g.strokeStyle = ink; g.fillStyle = '#5a1f22'; g.lineWidth = 6; g.lineCap = 'round';
    const mx = 128, my = 188;
    switch (E.mouth) {
      case 'smile': g.beginPath(); g.arc(mx, my - 14, 20, .2 * Math.PI, .8 * Math.PI); g.stroke(); break;
      case 'smallsmile': g.beginPath(); g.arc(mx, my - 10, 13, .25 * Math.PI, .75 * Math.PI); g.stroke(); break;
      case 'grin': g.beginPath(); g.moveTo(mx - 30, my - 6); g.quadraticCurveTo(mx, my + 34, mx + 30, my - 6); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(mx - 22, my - 5, 44, 9); break;
      case 'laugh': g.beginPath(); g.moveTo(mx - 34, my - 10); g.quadraticCurveTo(mx, my + 46, mx + 34, my - 10); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(mx - 26, my - 9, 52, 9); g.fillStyle = '#d0606a'; g.beginPath(); g.ellipse(mx, my + 18, 14, 7, 0, 0, 7); g.fill(); break;
      case 'smirk': g.beginPath(); g.moveTo(mx - 18, my + 4); g.quadraticCurveTo(mx + 6, my + 8, mx + 24, my - 8); g.stroke(); break;
      case 'flat': g.beginPath(); g.moveTo(mx - 14, my); g.lineTo(mx + 14, my); g.stroke(); break;
      case 'frown': g.beginPath(); g.arc(mx, my + 16, 18, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); break;
      case 'o': g.beginPath(); g.ellipse(mx, my, 10, 13, 0, 0, 7); g.fill(); g.stroke(); break;
      case 'open': g.beginPath(); g.ellipse(mx, my + 4, 17, 22, 0, 0, 7); g.fill(); g.stroke(); break;
      case 'jaw': g.beginPath(); g.roundRect(mx - 26, my - 12, 52, 66, 22); g.fill(); g.stroke();
        g.fillStyle = '#d0606a'; g.beginPath(); g.ellipse(mx, my + 40, 16, 9, 0, 0, 7); g.fill(); break;
      case 'wobble': g.beginPath(); g.moveTo(mx - 20, my + 4); for (let i = 0; i <= 8; i++) g.lineTo(mx - 20 + i * 5, my + 4 + (i % 2 ? -4 : 3)); g.stroke(); break;
    }
  });
  faceCache.set(key, t); return t;
}

// ---------------------------------------------------------------- money numbers
export const GOLD = '#ffd02a', GRAY = '#c9ced8', GREEN = '#36f07a', DEAD = '#9097a3';
const numCache = new Map();
export function moneyTex(text, color) {
  const k = text + color; if (numCache.has(k)) return numCache.get(k);
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const size = 150; g.font = `900 ${size}px Mont`;
  const w = Math.ceil(g.measureText(text).width + 110); c.width = w; c.height = 250;
  g.font = `900 ${size}px Mont`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const x = w / 2, y = 132;
  if (color !== DEAD) { g.shadowColor = color; g.shadowBlur = 34; }
  g.lineWidth = 30; g.strokeStyle = 'rgba(0,0,0,.92)'; g.strokeText(text, x, y);
  g.shadowBlur = 0;
  const gr = g.createLinearGradient(0, y - 70, 0, y + 70);
  const base = new THREE.Color(color); const hi = base.clone().lerp(new THREE.Color('#ffffff'), .55), lo = base.clone().multiplyScalar(.78);
  gr.addColorStop(0, '#' + hi.getHexString()); gr.addColorStop(.55, color); gr.addColorStop(1, '#' + lo.getHexString());
  g.fillStyle = gr; g.fillText(text, x, y);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { aspect: w / 250 };
  numCache.set(k, t); return t;
}
export function makeMoney(text, color, h = .6) {
  const tex = moneyTex(text, color);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(h * tex.userData.aspect, h, 1); s.userData = { baseH: h, text, color }; s.renderOrder = 10; return s;
}
export function setMoney(s, text, color = s.userData.color, h = s.userData.baseH) {
  if (s.userData.text !== text || s.userData.color !== color) { s.material.map = moneyTex(text, color); s.material.needsUpdate = true; s.userData.text = text; s.userData.color = color; }
  s.scale.set(h * s.material.map.userData.aspect, h, 1);
}

// ---------------------------------------------------------------- characters
export const CLOCK = { t: 0 };
const pcache = new Map();
function pmat(color, o = {}) { const k = color + JSON.stringify(o); if (!pcache.has(k)) pcache.set(k, new THREE.MeshPhysicalMaterial({ color, roughness: .42, metalness: 0, clearcoat: .45, clearcoatRoughness: .35, ...o })); return pcache.get(k); }
let headGeo = null, faceGeo = null, hairBall = null;
function roundCyl(r, h, c, seg = 40) { const pts = [new THREE.Vector2(0, -h / 2)]; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, -h / 2 + c + Math.sin(a) * c)); } for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, h / 2 - c + Math.sin(a) * c)); } pts.push(new THREE.Vector2(0, h / 2)); return new THREE.LatheGeometry(pts, seg); }
function blob(m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { hairBall ||= new THREE.SphereGeometry(1, 20, 14); const b = new THREE.Mesh(hairBall, m); b.position.set(x, y, z); b.scale.set(sx, sy, sz); b.rotation.set(rx, ry, rz); b.castShadow = true; return b; }
function starGeo(r1, r2) { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r2 : r1; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelSegments: 2 }); }
export function makeChar(o = {}) {
  const c = { skin: '#f2c49b', shirt: '#888', pants: '#334', shoes: '#222', hair: '#222', hairStyle: 'short', iris: '#5a3a1a', scale: 1, money: '+$100', moneyColor: GOLD, moneyH: .6, ...o };
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skinM = pmat(c.skin), shirtM = pmat(c.shirt, { roughness: .55 }), pantsM = pmat(c.pants, { roughness: .6 }), shoeM = pmat(c.shoes), hairM = pmat(c.hair, { roughness: .5, clearcoat: .6 });
  const legs = [];
  for (const sx of [-.26, .26]) {
    const pivot = new THREE.Group(); pivot.position.set(sx, 1.0, 0);
    if (c.shorts) { pivot.add(mesh(rbox(.5, .48, .52, .1), pantsM, 0, -.22, 0)); pivot.add(mesh(rbox(.42, .5, .44, .1), skinM, 0, -.66, 0)); }
    else pivot.add(mesh(rbox(.5, .95, .52, .12), pantsM, 0, -.47, 0));
    pivot.add(mesh(rbox(.52, .22, .64, .09), shoeM, 0, -.9, .06));
    pivot.add(mesh(rbox(.54, .07, .66, .03), mat('#ffffff'), 0, -1.0, .06));
    body.add(pivot); legs.push(pivot);
  }
  const torso = new THREE.Group(); torso.position.y = 1.0; body.add(torso);
  torso.add(mesh(rbox(1.06, 1.02, .58, .2), shirtM, 0, .5, 0));
  if (c.overalls) { const om = pmat(c.overalls, { roughness: .6 }); torso.add(mesh(rbox(.74, .5, .06, .04), om, 0, .27, .3)); for (const sx of [-.3, .3]) { torso.add(mesh(rbox(.14, .56, .05, .03), om, sx, .74, .3)); torso.add(mesh(new THREE.CylinderGeometry(.045, .045, .03, 12).rotateX(Math.PI / 2), pmat('#ffd23f', { metalness: .6 }), sx, .5, .33)); } torso.add(mesh(rbox(1.08, .24, .6, .08), om, 0, .1, 0)); }
  if (c.emblem) { const st = new THREE.Mesh(starGeo(.17, .075), pmat(c.emblem, { emissive: c.emblem, emissiveIntensity: .15 })); st.position.set(0, .6, .29); torso.add(st); const disc = mesh(new THREE.CylinderGeometry(.24, .24, .02, 32).rotateX(Math.PI / 2), pmat(c.emblemBg || '#1f4fa8'), 0, .6, .29); torso.add(disc); }
  if (c.trim) { torso.add(mesh(rbox(.08, 1.0, .04, .02), mat(c.trim, { metalness: .8, roughness: .3 }), -.12, .5, .29)); torso.add(mesh(rbox(.08, 1.0, .04, .02), mat(c.trim, { metalness: .8, roughness: .3 }), .12, .5, .29)); torso.add(mesh(rbox(1.08, .1, .6, .04), mat(c.trim, { metalness: .8, roughness: .3 }), 0, .02, 0)); }
  if (c.tie) { torso.add(mesh(rbox(.16, .62, .05, .03), mat(c.tie), 0, .62, .3)); torso.add(mesh(rbox(.42, .2, .04, .03), mat('#f4f4f4'), 0, .95, .29)); }
  if (c.lapels) { for (const sx of [-.22, .22]) { const l = mesh(rbox(.18, .5, .04, .02), mat(c.lapels), sx, .78, .3); l.rotation.z = sx > 0 ? .35 : -.35; torso.add(l); } }
  if (c.star) { const st = new THREE.Mesh(new THREE.CircleGeometry(.11, 5), mat('#ffe04a', { emissive: '#806010' })); st.position.set(-.26, .72, .285); torso.add(st); }
  if (c.pocket) torso.add(mesh(rbox(.62, .28, .05, .04), mat(c.pocket), 0, .22, .28));
  if (c.hoodBack) torso.add(mesh(rbox(.8, .3, .25, .1), shirtM, 0, .98, -.25));
  if (c.chain) torso.add(mesh(new THREE.TorusGeometry(.24, .035, 8, 24, Math.PI), mat('#ffcc33', { metalness: 1, roughness: .2 }), 0, .98, .29).rotateZ(Math.PI));
  const arms = [];
  for (const sx of [-.74, .74]) {
    const pivot = new THREE.Group(); pivot.position.set(sx, 1.88, 0);
    pivot.add(mesh(rbox(.47, .8, .48, .15), c.sleeve ? pmat(c.sleeve, { roughness: .55 }) : shirtM, 0, -.37, 0));
    pivot.add(mesh(rbox(.42, .28, .44, .13), skinM, 0, -.9, 0));
    body.add(pivot); arms.push(pivot);
  }
  const head = new THREE.Group(); head.position.y = 2.05; body.add(head);
  headGeo ||= roundCyl(.47, .88, .2); faceGeo ||= new THREE.CylinderGeometry(.473, .473, .8, 28, 1, true, -1.0, 2.0);
  const hm = new THREE.Mesh(headGeo, skinM); hm.position.y = .44; hm.castShadow = true; head.add(hm);
  const faceMat = new THREE.MeshPhysicalMaterial({ transparent: true, roughness: .4, clearcoat: .5, map: faceTex('neutral', c), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(faceGeo, faceMat); face.position.set(0, .44, 0); head.add(face);
  const H = c.hairStyle, r = rng(c.seed || 3);
  const cap = () => { head.add(blob(hairM, 0, .84, -.02, .5, .3, .5)); head.add(blob(hairM, 0, .6, -.16, .49, .36, .36)); };
  if (H === 'spiky' || H === 'tufts') {
    cap();
    [[-.3, .98, .2, .2, .16, .26, -.5, 0, .5], [-.1, 1.03, .24, .22, .17, .28, -.6, 0, .15], [.12, 1.03, .23, .22, .17, .28, -.6, 0, -.2], [.32, .97, .18, .2, .15, .26, -.5, 0, -.55], [-.2, 1.04, -.05, .23, .18, .26, .2, 0, .3], [.15, 1.06, -.08, .24, .18, .26, .2, 0, -.3], [0, 1.0, -.3, .26, .2, .24, .6, 0, 0],
     [-.3, .86, .34, .14, .1, .14, -.9, 0, .4], [-.08, .87, .4, .15, .1, .14, -1.0, 0, .1], [.15, .87, .39, .15, .1, .14, -1.0, 0, -.2], [.34, .85, .32, .13, .1, .13, -.9, 0, -.5], [-.47, .72, .02, .09, .2, .2, 0, 0, .1], [.47, .72, .02, .09, .2, .2, 0, 0, -.1]].forEach(a => head.add(blob(hairM, ...a)));
  } else if (H === '_oldspiky') {
    head.add(mesh(rbox(.98, .26, .9, .1), hairM, 0, .86, -.02)); head.add(mesh(rbox(.98, .5, .3, .1), hairM, 0, .64, -.3));
    for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(.15, .42, 4), hairM); sp.position.set(-.36 + (i % 5) * .18, 1.02, .25 - Math.floor(i / 5) * .4); sp.rotation.set(.35 - Math.floor(i / 5) * .5, r(), (i % 5 - 2) * -.18); sp.castShadow = true; head.add(sp); }
    for (const sx of [-.47, .47]) head.add(mesh(rbox(.07, .34, .44, .03), hairM, sx, .66, -.08));
  } else if (H === 'slick') {
    head.add(mesh(rbox(1.0, .3, .94, .14), hairM, 0, .88, -.04)); head.add(mesh(rbox(1.0, .55, .3, .1), hairM, 0, .62, -.32));
    const q = mesh(rbox(.9, .22, .4, .1), hairM, .05, .98, .2); q.rotation.z = -.12; head.add(q);
  } else if (H === 'short') { cap(); head.add(blob(hairM, 0, .9, .18, .44, .14, .3, -.3)); }
  else if (H === 'pigtails') { cap(); head.add(blob(hairM, 0, .88, .26, .42, .13, .22, -.4)); for (const sx of [-.58, .58]) { head.add(blob(hairM, sx, .72, -.1, .2, .22, .2)); head.add(blob(pmat('#ff6fa5'), sx * .86, .82, -.08, .07, .07, .07)); } }
  else if (H === 'bun' || H === 'grayBun') { cap(); head.add(blob(hairM, 0, .88, .24, .44, .12, .22, -.4)); head.add(blob(hairM, 0, 1.06, -.24, .24, .22, .24)); }
  else if (H === 'bowl') { head.add(mesh(rbox(1.1, .5, 1.0, .24), hairM, 0, .86, -.02)); head.add(mesh(rbox(1.12, .3, .2, .1), hairM, 0, .7, .42)); for (const sx of [-.53, .53]) head.add(mesh(rbox(.1, .5, .9, .05), hairM, sx, .6, -.02)); head.add(mesh(rbox(1.1, .6, .3, .1), hairM, 0, .6, -.34)); }
  else if (H === 'long') { cap(); head.add(blob(hairM, 0, .88, .24, .44, .12, .22, -.4)); head.add(blob(hairM, 0, .4, -.24, .5, .55, .26)); for (const sx of [-.46, .46]) head.add(blob(hairM, sx, .48, -.04, .1, .42, .26)); }
  if (c.hat === 'cap') { head.add(mesh(rbox(.98, .26, .92, .1), mat(c.hatColor || '#e33'), 0, .95, 0)); head.add(mesh(rbox(.9, .05, .42, .02), mat(c.hatColor || '#e33'), 0, .86, .56)); }
  // sunglasses as a separate mesh so they can slide off
  let shades = null;
  if (c.shades) {
    shades = new THREE.Group(); shades.position.set(0, .56, .45); head.add(shades);
    const sm = mat('#0d0d10', { roughness: .15, metalness: .5 });
    shades.add(mesh(rbox(.32, .2, .04, .05), sm, -.2, 0, 0)); shades.add(mesh(rbox(.32, .2, .04, .05), sm, .2, 0, 0)); shades.add(mesh(rbox(.14, .04, .03, .01), sm, 0, .05, 0));
    shades.add(mesh(rbox(.05, .05, .5, .01), mat('#ffcc33', { metalness: 1 }), -.42, .04, -.24)); shades.add(mesh(rbox(.05, .05, .5, .01), mat('#ffcc33', { metalness: 1 }), .42, .04, -.24));
  }
  const money = makeMoney(c.money, c.moneyColor, c.moneyH); money.position.y = 3.45; root.add(money);
  root.scale.setScalar(c.scale);
  const api = {
    root, body, head, arms, legs, torso, money, face, shades, cfg: c,
    setExpr(e, extra = {}) { api._last = [e, extra]; const key = e + JSON.stringify(extra) + (api._blink ? 'b' : ''); if (api._ek === key) return; api._ek = key; faceMat.map = faceTex(e, { ...c, shades: c.shades && !extra.noShades, ...extra, blink: !!api._blink }); faceMat.needsUpdate = true; },
    update(t) {
      const s = (c.seed || 1) * 1.7 + c.skin.charCodeAt(2) * .1;
      head.rotation.y += Math.sin(t * .8 + s) * .06; head.rotation.x += Math.sin(t * 1.13 + s) * .025; head.rotation.z += Math.sin(t * .6 + s * 2) * .02;
      arms[0].rotation.x += Math.sin(t * 1.4 + s) * .05; arms[1].rotation.x += Math.sin(t * 1.3 + s + 1) * .05; arms[0].rotation.z -= .03 + Math.sin(t * 1.2 + s) * .02; arms[1].rotation.z += .03 + Math.sin(t * 1.1 + s) * .02;
      body.position.y += Math.sin(t * 2.2 + s) * .012; torso.scale.y = 1 + Math.sin(t * 2.2 + s) * .012;
      const bl = ((t + s * 1.3) % 3.4) < .13; if (bl !== !!api._blink) { api._blink = bl; const [e, x] = api._last || ['neutral', {}]; api._ek = null; api.setExpr(e, x); }
    },
    pose(p = {}) {
      const w = p.walk || 0, amp = p.amp ?? (p.run ? 1.1 : .55); const sw = Math.sin(w) * amp;
      legs[0].rotation.x = p.legL ?? sw; legs[1].rotation.x = p.legR ?? -sw;
      arms[0].rotation.x = p.armL ?? -sw * (p.run ? 1.2 : .9); arms[1].rotation.x = p.armR ?? sw * (p.run ? 1.2 : .9);
      arms[0].rotation.z = p.armLz ?? -.06; arms[1].rotation.z = p.armRz ?? .06;
      body.position.y = (p.bob ?? (w ? Math.abs(Math.cos(w)) * (p.run ? .16 : .06) : 0)) + (p.y || 0);
      body.rotation.x = p.lean ?? (p.run ? .18 : 0); body.rotation.z = p.tilt || 0;
      head.rotation.set(p.pitch || 0, p.yaw || 0, p.roll || 0); torso.rotation.y = p.twist || 0;
    },
  };
  api.pose(); return api;
}

export const JAKE = { skin: '#f1c9a5', shirt: '#3fae6a', sleeve: '#3fae6a', pants: '#3a5a8a', shoes: '#f4f4f4', hair: '#e2b85a', hairStyle: 'spiky', iris: '#3a6aa0', pocket: '#359a5c', hoodBack: true, noMoney: false, money: '-$10', moneyColor: '#ff3b3b', moneyH: .7, seed: 11 };
export const MOM2 = { skin: '#f3cfb0', shirt: '#e07a5f', sleeve: '#e07a5f', pants: '#3d405b', shoes: '#5a3a28', hair: '#6a4028', hairStyle: 'bun', iris: '#4a3a2a', money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const MANAGER = { skin: '#e8b890', shirt: '#4a4e5a', sleeve: '#4a4e5a', pants: '#3a3e4a', shoes: '#1a1a1a', hair: '#8a7a6a', hairStyle: 'none', iris: '#3a2a1a', tie: '#c0262b', lapels: '#3a3e48', glasses: true, mustache: true, money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const POLITICIAN = { skin: '#f0c8a8', shirt: '#1f2f5a', sleeve: '#1f2f5a', pants: '#1a2440', shoes: '#111', hair: '#b8b8c0', hairStyle: 'slick', iris: '#3a2a1a', tie: '#d62828', lapels: '#18264a', money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const SALESMAN = { skin: '#d8a27a', shirt: '#c9a227', sleeve: '#c9a227', pants: '#5a4a2a', shoes: '#3a2010', hair: '#2a1a10', hairStyle: 'slick', iris: '#3a2a1a', tie: '#2a6ad6', lapels: '#a8861c', mustache: true, money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const TEACHER = { skin: '#f2c49b', shirt: '#8a5ab0', sleeve: '#8a5ab0', pants: '#4a4a52', shoes: '#3a2a1a', hair: '#9a9aa2', hairStyle: 'bun', iris: '#3a2a1a', glasses: true, money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const GF = { skin: '#f5d0b0', shirt: '#ff6fa5', sleeve: '#ff6fa5', pants: '#3d3a6b', shoes: '#ffffff', hair: '#8a4fff', hairStyle: 'bowl', iris: '#3a6a4a', blush: true, money: '-$10', moneyColor: '#ff3b3b', moneyH: .7 };
export const BOY = { skin: '#f3c79e', shirt: '#7cc4f2', sleeve: '#7cc4f2', pants: '#8a8f99', shorts: true, shoes: '#e8313a', hair: '#6b3d1e', hairStyle: 'spiky', iris: '#5a3a1a', star: true, pocket: '#68aee0', hoodBack: true, freckles: true, blush: true, scale: .86, money: '+$1', moneyColor: GRAY, moneyH: .55, seed: 5 };
export const RICH = { skin: '#f5d0b0', shirt: '#7a3bb0', sleeve: '#7a3bb0', pants: '#2a2140', shoes: '#ffcc33', hair: '#f2d36b', hairStyle: 'slick', iris: '#3a6aa0', trim: '#ffcc33', shades: true, chain: true, scale: .9, money: '+$10,000', moneyColor: GOLD, moneyH: .9 };
const SHIRTS = ['#ff8a5c', '#ffd166', '#06d6a0', '#ef476f', '#8ecae6', '#c77dff', '#80ed99', '#ff99c8', '#f4a261', '#4cc9f0'];
const PANTS = ['#3d405b', '#2b2d42', '#6d597a', '#335c67', '#4a4e69', '#2f6fb5'];
const SKINS = ['#f2c49b', '#e0a983', '#c78d65', '#8d5a3b', '#f5d0b0', '#a8714d'];
const HAIRS = ['#2a1d14', '#5b3a22', '#e0b050', '#151515', '#a0522d', '#d65a8a'];
export function townsperson(seed, extra = {}) {
  const r = rng(seed * 7919 + 13); const pick = a => a[Math.floor(r() * a.length)];
  return makeChar({ skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(PANTS), shoes: '#ffffff', hair: pick(HAIRS), hairStyle: pick(['short', 'short', 'long', 'bun', 'pigtails', 'tufts']), overalls: r() < .3 ? pick(['#2f6fb5', '#4a6a3a', '#8a4a2a']) : null, hat: r() < .2 ? 'cap' : null, hatColor: pick(['#e63946', '#457b9d', '#2a9d8f']), seed, ...extra });
}

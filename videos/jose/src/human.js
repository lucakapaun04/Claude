// Stylized "animated film" humans: large soft heads, sculpted 3D eyes with lids, brows, mouth shapes,
// clumped sculpted hair, continuous limbs (tapered segments + joint spheres), cloth materials.
// Rig: root > hips > torso > headPivot > head ; torso > shoulders > elbows > hands ; hips > legs > knees > feet.
import * as THREE from 'three';
import { mat, mesh, rbox, noise1, rng } from './lib.js';

export const CLOCK = { t: 0 };
const G = {};
// tapered limb segment hanging down from its pivot, length len, radii r0 (top) r1 (bottom)
const seg = (r0, r1, len) => (G[`g${r0}|${r1}|${len}`] ||= new THREE.CylinderGeometry(r1, r0, len, 16, 1, true).translate(0, -len / 2, 0));
const sph = (r, ws = 24, hs = 18) => (G['s' + r + '|' + ws] ||= new THREE.SphereGeometry(r, ws, hs));
const skinMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .58, sheen: .35, sheenColor: new THREE.Color('#ffb59a'), sheenRoughness: .6 });
const cloth = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .92, sheen: .7, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), .3), sheenRoughness: .8, ...o });
const lathe = (pts, n = 30) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

export function makeHuman(o = {}) {
  const S = o.scale || 1, child = !!o.child;
  const skin = skinMat(o.skin || '#c98d62');
  const shirt = cloth(o.shirt || '#efe6d2'), pants = cloth(o.pants || '#6b5139'), shoeM = mat(o.shoes || '#4a3222', { roughness: .7 });
  const root = new THREE.Group(); root.scale.setScalar(S);
  const legLen = child ? .7 : .82, torsoH = child ? .46 : .56, shW = child ? .175 : .215, HR = child ? .165 : .15;
  const thigh = legLen * .5, shin = legLen * .5 - .05, upA = child ? .24 : .28, foA = child ? .22 : .25;
  const hips = new THREE.Group(); hips.position.y = legLen; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const tw = child ? 1.0 : 1.1;
  const bodyGeo = lathe([[0, -.08], [.14, -.07], [.165, .02], [.158, .16], [.17, torsoH - .17], [.19, torsoH - .09], [.16, torsoH - .02], [.08, torsoH + .02], [0, torsoH + .03]]);
  const body = mesh(bodyGeo, shirt); body.scale.set(tw, 1, .7); torso.add(body);
  if (o.belt !== false) { const belt = mesh(new THREE.TorusGeometry(.163, .02, 8, 30).rotateX(Math.PI / 2), mat(o.belt || '#3a2518', { roughness: .6 }), 0, .0, 0); belt.scale.set(tw, 1, .72); torso.add(belt); }
  const overlay = (pts, m, sx = 1.02) => { const v = mesh(lathe(pts), m); v.scale.set(tw * sx, 1, .72 * sx); torso.add(v); return v; };
  if (o.vest) overlay([[.171, -.02], [.165, .16], [.176, torsoH - .17], [.195, torsoH - .1], [.15, torsoH - .03]], cloth(o.vest));
  if (o.jacket) { overlay([[.17, -.14], [.168, .02], [.163, .16], [.175, torsoH - .17], [.196, torsoH - .09], [.165, torsoH - .02], [.1, torsoH + .01]], cloth(o.jacket));
    for (let i = 0; i < 4; i++) torso.add(mesh(sph(.011, 10, 8), mat('#c9a24a', { metalness: .8, roughness: .3 }), 0, .03 + i * .1, .127)); }
  if (o.bandolier) for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.y = torsoH * .5; g.rotation.z = s * .62; torso.add(g); const b = mesh(new THREE.TorusGeometry(.18, .024, 6, 34).rotateX(Math.PI / 2), mat('#5a3e22', { roughness: .6 })); b.scale.set(tw * 1.04, 1, .78); g.add(b);
    for (let i = 0; i < 7; i++) { const a = -.9 + i * .3; g.add(mesh(new THREE.CylinderGeometry(.009, .009, .05, 6), mat('#c9a24a', { metalness: .8, roughness: .35 }), Math.sin(a) * .19 * tw, .0, Math.cos(a) * .145)); } }
  if (o.scarf) { torso.add(mesh(new THREE.TorusGeometry(.085, .03, 8, 20).rotateX(Math.PI / 2), cloth(o.scarf), 0, torsoH - .01, .0)); const k = mesh(new THREE.ConeGeometry(.055, .13, 10).rotateX(Math.PI), cloth(o.scarf), 0, torsoH - .07, .1); k.rotation.x = Math.PI + .35; torso.add(k); }
  if (o.rebozo) { const r = mesh(lathe([[.075, torsoH + .04], [.15, torsoH - .01], [.215, torsoH - .1], [.235, torsoH - .3], [.24, torsoH - .36]], 30), cloth(o.rebozo, { side: THREE.DoubleSide })); r.scale.set(tw * 1.02, 1, .8); torso.add(r);
  }
  // neck + head
  torso.add(mesh(new THREE.CylinderGeometry(.068, .075, .1, 14), skin, 0, torsoH + .03, 0));
  const headPivot = new THREE.Group(); headPivot.position.y = torsoH + .035; torso.add(headPivot);
  const head = new THREE.Group(); headPivot.add(head);
  const sg = new THREE.SphereGeometry(HR, 48, 36), P = sg.attributes.position;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i) / HR, y = P.getY(i) / HR, z = P.getZ(i) / HR;
    if (y < .15) { const d = (.15 - y) / 1.15; x *= 1 - .2 * d * d; z *= 1 - .12 * d * d * (z < 0 ? 2 : 0); if (z > 0) z *= 1 + .1 * d * (1 - d) * 4 * .5; }
    P.setXYZ(i, x * HR, y * HR, z * HR); }
  sg.computeVertexNormals();
  const skull = mesh(sg, skin, 0, HR * 1.0, 0); skull.scale.set(1, 1.1, 1.02); head.add(skull);
  for (const s of [-1, 1]) {
    const e = mesh(sph(HR * .22, 12, 10), skin, s * HR * .97, HR * .95, -HR * .05); e.scale.set(.5, 1, .75); head.add(e); }
  const nose = mesh(sph(HR * .13, 16, 12), skin, 0, HR * .88, HR * 1.0); nose.scale.set(.85, 1.1, 1.0); head.add(nose);
  // eyes
  const eyeY = HR * 1.1, eyeX = HR * .36, eyeZ = HR * .84, ER = HR * .2;
  const white = new THREE.MeshPhysicalMaterial({ color: '#f3eee6', roughness: .2, clearcoat: 1, clearcoatRoughness: .04 });
  const irisM = new THREE.MeshPhysicalMaterial({ color: o.iris || '#4a2c18', roughness: .25, clearcoat: 1, clearcoatRoughness: .04 });
  const eyes = [], lids = [], brows = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(s * eyeX, eyeY, eyeZ); head.add(eg);
    const ball = mesh(sph(ER, 24, 18), white); eg.add(ball);
    const iris = new THREE.Group(); eg.add(iris);
    const cap = (r, m, z) => { const c = mesh(new THREE.SphereGeometry(ER * 1.003 + z, 20, 8, 0, Math.PI * 2, 0, r), m); c.rotation.x = Math.PI / 2; iris.add(c); return c; };
    cap(.62, irisM, 0); cap(.3, mat('#080504', { roughness: .15 }), .0006);
    const hl = mesh(sph(ER * .13, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), ER * .28, ER * .3, ER * .93); iris.add(hl);
    eyes.push(iris);
    const lid = mesh(new THREE.SphereGeometry(ER * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin); eg.add(lid); lids.push(lid);
    const lashes = mesh(new THREE.TorusGeometry(ER * 1.1, ER * .07, 5, 18, Math.PI), mat('#1a100a'), 0, 0, 0); lashes.rotation.set(0, 0, 0); lid.add(lashes); lashes.rotation.x = Math.PI / 2;
    const lower = mesh(new THREE.SphereGeometry(ER * 1.07, 24, 10, 0, Math.PI * 2, Math.PI * .7, Math.PI * .3), skin); lower.rotation.x = -.25; eg.add(lower);
    const br = mesh(new THREE.CapsuleGeometry(HR * (o.fem ? .04 : .07), HR * .32, 4, 10).rotateZ(Math.PI / 2), mat(o.brow || o.hair || '#1e130c', { roughness: .8 }), s * eyeX * 1.05, eyeY + ER * 1.55, eyeZ + ER * .45); head.add(br); brows.push(br);
  }
  if (o.fem) for (const s of [-1, 1]) head.add(mesh(sph(HR * .07, 10, 8), mat('#d8b04a', { metalness: .8, roughness: .3 }), s * HR * .99, HR * .74, -HR * .02));
  // mouth
  const mouthG = new THREE.Group(); mouthG.position.set(0, HR * .58, HR * .99); head.add(mouthG);
  const lipM = mat(o.lip || '#7a3e32', { roughness: .5 });
  const arc = mesh(new THREE.TorusGeometry(HR * .27, HR * .045, 6, 18, Math.PI * .7), lipM); mouthG.add(arc);
  const open = mesh(sph(HR * .2, 16, 10), mat('#3a1410', { roughness: .8 })); open.scale.set(1, .7, .35); mouthG.add(open);
  open.add(mesh(new THREE.BoxGeometry(HR * .26, HR * .06, HR * .06), mat('#f2ede2'), 0, HR * .1, HR * .03));
  // hair: smooth cap + sculpted clumps
  const hairM = new THREE.MeshPhysicalMaterial({ color: o.hair || '#1c120c', roughness: .5, sheen: .5, sheenColor: new THREE.Color('#6a5040') });
  const hs = o.hairStyle || 'boy';
  if (hs !== 'none') {
    const hc = mesh(new THREE.SphereGeometry(HR * 1.045, 36, 24, 0, Math.PI * 2, 0, Math.PI * (hs === 'bun' ? .48 : .46)), hairM, 0, HR * 1.04, -HR * .03); hc.scale.set(1.04, 1.12, 1.05); hc.rotation.x = -.55; head.add(hc);
    const r = rng((o.seed || 1) * 13 + 5);
    const n = hs === 'boy' ? 12 : hs === 'short' ? 8 : 0;
    for (let i = 0; i < n; i++) {
      // points on the upper skull, biased to front hairline
      const az = (r() - .5) * Math.PI * 1.4, el = .75 + r() * .7;
      const x = Math.sin(az) * Math.cos(el), z = Math.cos(az) * Math.cos(el), y = Math.sin(el);
      const rad = HR * (hs === 'boy' ? .34 + r() * .12 : .3 + r() * .1);
      const b = mesh(sph(1, 14, 10), hairM, x * HR * .98, HR * 1.04 + y * HR * 1.08, z * HR * .98 - HR * .06);
      b.scale.set(rad * 1.4, rad * .34, rad * 1.1); b.lookAt(head.position.clone().add(new THREE.Vector3(x * 3, y * 3 + 1, z * 3))); head.add(b);
    }
    if (hs === 'boy') for (let i = 0; i < 5; i++) { const b = mesh(sph(1, 14, 10), hairM, (-.5 + i * .25) * HR * 1.1, HR * 1.8 - Math.abs(i - 2) * HR * .05, HR * .62); b.scale.set(HR * .36, HR * .2, HR * .3); b.rotation.set(.5, 0, -.5 + i * .12); head.add(b); }
    if (hs === 'bun') { head.add(mesh(sph(HR * .5, 20, 16), hairM, 0, HR * 1.5, -HR * .95)); }
    if (hs !== 'bun') for (const s of [-1, 1]) { const sb = mesh(sph(1, 12, 10), hairM, s * HR * .93, HR * 1.12, HR * .12); sb.scale.set(HR * .1, HR * .3, HR * .18); head.add(sb); }
  }
  if (o.mustache) for (const s of [-1, 1]) { const m = mesh(new THREE.CapsuleGeometry(HR * .085, HR * .26, 4, 8).rotateZ(Math.PI / 2 - s * .4), hairM, s * HR * .18, HR * .7, HR * .97); head.add(m); }
  let hat = null;
  if (o.hat === 'sombrero') {
    hat = new THREE.Group(); const straw = mat(o.hatColor || '#d8b878', { roughness: .85 });
    hat.add(mesh(lathe([[0, .005], [.46, .005], [.5, .045], [.47, .05], [.2, .022], [.16, .05]], 40), straw));
    hat.add(mesh(lathe([[.0, .3], [.08, .29], [.13, .2], [.165, .03], [.175, 0]], 32), straw));
    hat.add(mesh(new THREE.CylinderGeometry(.168, .174, .035, 30, 1, true), mat(o.hatBand || '#5a3018'), 0, .045, 0));
    hat.position.set(0, HR * 1.72, -HR * .05); hat.rotation.x = -.1; head.add(hat); hat.traverse(m => { if (m.isMesh) m.material.side = THREE.DoubleSide; });
  } else if (o.hat === 'kepi') {
    hat = new THREE.Group(); const k = cloth(o.hatColor || '#5d5a3c');
    hat.add(mesh(new THREE.CylinderGeometry(HR * .92, HR * 1.05, HR * .75, 28), k, 0, HR * .37, 0));
    hat.add(mesh(new THREE.CylinderGeometry(HR * 1.06, HR * 1.06, HR * .12, 28), mat('#2a2618'), 0, HR * .06, 0));
    const visor = mesh(new THREE.CylinderGeometry(HR * .8, HR * .8, HR * .06, 20, 1, false, -Math.PI / 2, Math.PI), mat('#16130e', { roughness: .35 }), 0, HR * .02, HR * .72); visor.scale.set(1, 1, .75); visor.rotation.x = .12; hat.add(visor);
    hat.position.set(0, HR * 1.66, -HR * .02); hat.rotation.x = -.14; head.add(hat);
  }
  // arms (continuous: shoulder ball, tapered upper, elbow ball, tapered forearm, hand)
  const arms = [], elbows = [], hands = [];
  const sleeveM = o.jacket ? cloth(o.jacket) : (o.sleeve ? cloth(o.sleeve) : shirt);
  const ar = child ? .05 : .056;
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * shW, torsoH - .085, 0); torso.add(sh);
    sh.add(mesh(sph(ar * 1.25, 16, 12), sleeveM, 0, 0, 0));
    sh.add(mesh(seg(ar * 1.15, ar * 1.0, upA), sleeveM));
    const el = new THREE.Group(); el.position.y = -upA; sh.add(el);
    el.add(mesh(sph(ar * 1.0, 14, 10), sleeveM));
    el.add(mesh(seg(ar * 1.0, ar * (o.jacket ? .95 : 1.15), foA - .02), sleeveM));
    el.add(mesh(sph(ar * .78, 12, 8), skin, 0, -foA + .01, 0));
    const hand = new THREE.Group(); hand.position.y = -foA; el.add(hand);
    const palm = mesh(sph(1, 16, 12), skin, 0, -.04, 0); palm.scale.set(.034, .055, .024).multiplyScalar(child ? .95 : 1.05); hand.add(palm);
    const fing = mesh(sph(1, 14, 10), skin, 0, -.085, .006); fing.scale.set(.031, .035, .021).multiplyScalar(child ? .95 : 1.05); fing.rotation.x = .3; hand.add(fing);
    const th = mesh(new THREE.CapsuleGeometry(.012, .03, 4, 8), skin, -s * .03, -.05, .022); th.rotation.set(.4, 0, s * .5); hand.add(th);
    arms.push(sh); elbows.push(el); hands.push(hand);
  }
  // legs (loose trousers)
  const legs = [], knees = [], feet = [];
  for (const s of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(s * .085, 0, 0); hips.add(hp);
    hp.add(mesh(sph(.085, 14, 10), pants, 0, -.01, 0));
    hp.add(mesh(seg(.085, .07, thigh), pants));
    const kn = new THREE.Group(); kn.position.y = -thigh; hp.add(kn);
    kn.add(mesh(sph(.07, 14, 10), pants));
    kn.add(mesh(seg(.07, o.barefoot ? .062 : .072, shin), pants));
    if (o.barefoot) kn.add(mesh(seg(.045, .04, .06), skin, 0, -shin + .02, 0));
    const ft = new THREE.Group(); ft.position.y = -shin - .045; kn.add(ft);
    const fm = mesh(rbox(.095, .07, .21, .034), o.barefoot || o.huaraches ? skin : shoeM, 0, .0, .045); ft.add(fm);
    if (o.huaraches && !o.barefoot) { ft.add(mesh(rbox(.105, .02, .225, .01), mat('#6a3e1e'), 0, -.035, .045)); for (const z of [.0, .07]) ft.add(mesh(new THREE.BoxGeometry(.104, .018, .02), mat('#6a3e1e'), 0, .025, z)); }
    legs.push(hp); knees.push(kn); feet.push(ft);
  }
  let skirt = null;
  if (o.skirt) { skirt = mesh(lathe([[.0, .03], [.168, .03], [.2, -.15], [.26, -.45], [.3, -.72], [.0, -.72]], 34), cloth(o.skirt, { side: THREE.DoubleSide })); skirt.scale.set(tw, 1, .86); hips.add(skirt); legs.forEach(l => l.children.forEach(c => c.visible = false)); knees.forEach(k => k.children.forEach(c => c.isMesh && (c.visible = false))); }
  root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  const EXPR = {
    neutral: { m: 'line', b: [0, 0] }, smile: { m: 'smile', b: [.12, .004] }, calm: { m: 'soft', b: [0, 0] }, sad: { m: 'sad', b: [-.35, .006] },
    firm: { m: 'line', b: [.2, -.006] }, open: { m: 'open', b: [-.05, .008] }, shout: { m: 'shout', b: [.28, -.006] }, worry: { m: 'sad', b: [-.42, .01] },
    talk: { m: 'talk', b: [0, .004] }, stern: { m: 'line', b: [.35, -.01] }, tender: { m: 'soft', b: [-.25, .006] }, awe: { m: 'open', b: [-.2, .014] },
  };
  const api = {
    root, hips, torso, head, headPivot, arms, elbows, hands, legs, knees, feet, hat, skirt, opts: o, S, HR, expr: 'neutral', lookV: [0, 0], seed: (o.seed || 1) * 1.7,
    setExpr(e) { this.expr = e; },
    pose(p = {}) {
      this.p = p;
      hips.position.set(0, legLen + (p.hy || 0), 0); hips.rotation.set(p.hx || 0, 0, p.hz || 0);
      torso.rotation.set(p.bow || 0, p.twist || 0, p.lean || 0); torso.scale.set(1, 1, 1);
      headPivot.rotation.set(p.nod || 0, p.yaw || 0, p.tilt || 0);
      const A = p.arms || [[0, .1], [0, .1]], E = p.elbows || [.15, .15];
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; arms[i].rotation.set(A[i][0], A[i][2] || 0, s * A[i][1]); elbows[i].rotation.set(-(E[i]), 0, 0); hands[i].rotation.set(0, 0, 0); }
      const Lg = p.legs || [[0, 0], [0, 0]], K = p.knees || [0, 0];
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; legs[i].rotation.set(Lg[i][0], 0, s * (Lg[i][1] || 0)); knees[i].rotation.set(K[i], 0, 0); feet[i].rotation.set(-(Lg[i][0] + K[i]), 0, 0); }
      if (p.walk !== undefined) this.walk(p.walk, p.walkAmt ?? 1, p);
      if (p.ride) this.ride();
      if (p.kneel) this.kneel(p.kneel);
      this.lookV = p.look || [0, 0];
    },
    walk(ph, amt, p) {
      const sw = Math.sin(ph) * .45 * amt;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      knees[0].rotation.x = Math.max(0, Math.sin(ph - 1.4)) * .9 * amt; knees[1].rotation.x = Math.max(0, Math.sin(ph - 1.4 + Math.PI)) * .9 * amt;
      feet.forEach((f, i) => f.rotation.x = -(legs[i].rotation.x + knees[i].rotation.x) * .8);
      hips.position.y += -Math.abs(Math.sin(ph)) * .025 * amt + .012 * amt;
      hips.rotation.y = Math.sin(ph) * .07 * amt;
      if (!p.arms) { arms[0].rotation.x = -sw * .7; arms[1].rotation.x = sw * .7; elbows.forEach(e => e.rotation.x = -.25); }
      torso.rotation.y += -Math.sin(ph) * .06 * amt;
    },
    ride() { for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; legs[i].rotation.set(-1.3, 0, s * .45); knees[i].rotation.set(1.4, 0, 0); feet[i].rotation.set(-.1, 0, 0); } hips.position.y = 0; },
    kneel(k) {
      legs[0].rotation.set(-1.45 * k, 0, -.05); knees[0].rotation.set(1.5 * k, 0, 0); feet[0].rotation.x = 0;
      legs[1].rotation.set(.1 * k, 0, .05); knees[1].rotation.set(1.62 * k, 0, 0); feet[1].rotation.x = .9 * k;
      hips.position.y = legLen - (legLen - (thigh + .05)) * k;
    },
    update(t) {
      const p = this.p || {}, sd = this.seed;
      if (!p.still) { torso.scale.y = 1 + Math.sin(t * 1.8 + sd) * .005; headPivot.rotation.x += noise1(t * .35, sd) * .025; headPivot.rotation.y += noise1(t * .3, sd + 4) * .035;
        arms.forEach((a, i) => a.rotation.z += noise1(t * .4, sd + i * 5) * .015); }
      const per = 3.3 + (sd % 1.3), ph = (t + sd * 2.1) % per; const bl = ph < .16 ? Math.sin(ph / .16 * Math.PI) : 0;
      const base = { sad: .22, worry: .15, calm: .28, tender: .3, stern: .22, firm: .15, shout: .12 }[this.expr] || .05;
      const closed = Math.max(bl, p.eyesClosed || 0, base);
      lids.forEach(l => { l.rotation.x = -.85 + 2.35 * closed; });
      eyes.forEach(e => { e.rotation.set(-this.lookV[1] * .35, this.lookV[0] * .45, 0); });
      const E = EXPR[this.expr] || EXPR.neutral; const talk = p.talk ? Math.max(0, Math.sin(t * 12.5) * .55 + Math.sin(t * 7.3 + 1) * .45) : 0;
      brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * E.b[0] * .8; b.position.y = eyeY + ER * 1.55 + E.b[1] * HR * 6 + talk * .004; });
      arc.visible = open.visible = false; const m = E.m;
      if (m === 'smile' || m === 'soft') { arc.visible = true; arc.scale.set(m === 'soft' ? .8 : 1, m === 'soft' ? .45 : .7, 1); arc.rotation.z = Math.PI + Math.PI * .15; arc.position.y = HR * (m === 'soft' ? .12 : .16); }
      else if (m === 'sad') { arc.visible = true; arc.scale.set(.75, .35, 1); arc.rotation.z = Math.PI * .15; arc.position.y = -HR * .1; }
      else if (m === 'line') { arc.visible = true; arc.scale.set(.75, .1, 1); arc.rotation.z = Math.PI + Math.PI * .15; arc.position.y = HR * .03; }
      else { open.visible = true; const a = m === 'shout' ? .85 + talk * .25 : m === 'talk' ? .25 + talk * .5 : .45; open.scale.set(m === 'shout' ? 1.0 : .8, .25 + a * .75, .35); }
      if (p.talk && m !== 'shout' && m !== 'talk') { open.visible = talk > .3; arc.visible = !open.visible; open.scale.set(.75, .3 + talk * .45, .35); }
    },
  };
  api.pose(); return api;
}

// ---- presets
export const JOSE = { child: true, skin: '#c48a60', shirt: '#f0e9d8', pants: '#ece2cc', hair: '#120c08', hairStyle: 'boy', iris: '#3b2414', huaraches: true, scarf: '#9c2f2a', seed: 3 };
export const MOTHER = { fem: true, skin: '#c08660', shirt: '#33303f', sleeve: '#33303f', skirt: '#2a2836', hair: '#17100b', hairStyle: 'bun', rebozo: '#5f6e86', iris: '#3a2416', lip: '#8a4a42', belt: false, seed: 5, scale: .97 };
export const FATHER = { skin: '#b07a52', shirt: '#ece4d2', vest: '#3e3428', pants: '#3a3028', hair: '#17100b', hairStyle: 'short', mustache: true, iris: '#2c1a10', seed: 8 };
export const BROTHER = (i) => ({ skin: ['#bf865c', '#c28a60'][i % 2], shirt: ['#e8dfcc', '#d9cdb4'][i % 2], pants: '#5b4634', hair: '#130d09', hairStyle: 'short', huaraches: true, seed: 30 + i, scale: 1.0, hat: 'sombrero', hatColor: '#d6b676', bandolier: true });
export const GENERAL = { skin: '#b07650', shirt: '#d9ccb0', jacket: '#7d6c4c', pants: '#4e4030', hair: '#17100b', hairStyle: 'short', mustache: true, bandolier: true, hat: 'sombrero', hatColor: '#c4a264', hatBand: '#3a2416', shoes: '#2a1a10', seed: 11 };
export const cristero = (i) => ({ skin: ['#c08458', '#b07448', '#c99468', '#a86c44'][i % 4], shirt: ['#ece4d0', '#e2d6bc', '#efe8d8', '#d8ccb0'][i % 4], pants: ['#efe8d8', '#d9ccb0', '#5b4634', '#e6dcc6'][i % 4], hair: '#17100a', hairStyle: 'short', mustache: i % 2 === 0, bandolier: i % 3 !== 1, hat: 'sombrero', hatColor: ['#d8b878', '#cfae6c', '#e0c48a'][i % 3], huaraches: true, seed: 20 + i, scale: .97 + (i % 3) * .03 });
export const soldier = (i) => ({ skin: ['#b57a50', '#c08458', '#a86c44'][i % 3], shirt: '#66633f', jacket: '#5e5b3b', pants: '#524f36', shoes: '#1d1610', hair: '#17100a', hairStyle: 'short', mustache: i % 2 === 1, hat: 'kepi', hatColor: '#555236', seed: 40 + i, belt: '#2a2016', iris: '#2a1a10' });
export const OFFICER = { skin: '#c48c64', shirt: '#4e5236', jacket: '#434a30', pants: '#363a26', shoes: '#120d08', hair: '#120c08', hairStyle: 'short', mustache: true, hat: 'kepi', hatColor: '#343824', seed: 60, belt: '#1a120a', iris: '#2a1a10' };
export const townsfolk = (i) => ({ skin: ['#c48a60', '#b57a50', '#d09a70', '#a86c44'][i % 4], shirt: ['#efe6d2', '#a8423a', '#3e6a8a', '#e8d8b0', '#6a4a7a'][i % 5], pants: ['#4a3a2c', '#efe6d2', '#3a3028'][i % 3], hair: ['#16100b', '#2a1a10', '#5a5a5a'][i % 3], hairStyle: i % 4 === 1 ? 'bun' : 'short', skirt: i % 4 === 1 ? ['#5a2a3a', '#2c3a5a', '#4a3a2a'][i % 3] : null, rebozo: i % 4 === 1 ? '#7a6a8a' : null, hat: i % 4 === 0 ? 'sombrero' : null, mustache: i % 4 === 2, seed: 80 + i, child: i % 5 === 3, belt: i % 4 === 1 ? false : undefined });

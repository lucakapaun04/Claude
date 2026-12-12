import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, canvasTex } from './lib.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const rbox = (w, h, d, r = .02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
const grain = (base, seed, lines = 22) => { const r = rng(seed); return canvasTex(128, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < lines; i++) { g.strokeStyle = `rgba(120,80,40,${.06 + r() * .1})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * w; g.moveTo(x, 0); g.bezierCurveTo(x + (r() - .5) * 14, h * .3, x + (r() - .5) * 14, h * .7, x + (r() - .5) * 8, h); g.stroke(); } }); };

// ------------------------------------------------------------------ the presenter (semi-realistic proportions, deadpan)
function faceTex(expr = 'neutral') {
  return canvasTex(512, 512, (g, w, h) => {
    // skin gradient (head is a sphere: the texture wraps; face is centred at u = .25 because of the sphere's UV seam)
    g.fillStyle = '#e8b896'; g.fillRect(0, 0, w, h);
    const cx = w * .25, cy = h * .52;
    const shade = g.createRadialGradient(cx, cy, 10, cx, cy, 200); shade.addColorStop(0, 'rgba(255,220,200,.35)'); shade.addColorStop(1, 'rgba(150,90,70,.25)'); g.fillStyle = shade; g.fillRect(0, 0, w, h);
    const S = .62;
    for (const sx of [-1, 1]) {
      const ex = cx + sx * 34 * S * 2, ey = cy - 14;
      if (expr === 'closed') { g.strokeStyle = '#3b2a22'; g.lineWidth = 4; g.beginPath(); g.moveTo(ex - 16, ey + 2); g.quadraticCurveTo(ex, ey + 8, ex + 16, ey + 2); g.stroke(); }
      else {
        g.fillStyle = '#f7f3ef'; g.beginPath(); g.ellipse(ex, ey, 17, 9.5, 0, 0, 7); g.fill();
        g.fillStyle = '#5b4632'; g.beginPath(); g.arc(ex + (expr === 'side' ? 4 : 0), ey + 1, 7.5, 0, 7); g.fill();
        g.fillStyle = '#16100c'; g.beginPath(); g.arc(ex + (expr === 'side' ? 4 : 0), ey + 1, 3.6, 0, 7); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 2.5, ey - 2.5, 1.8, 0, 7); g.fill();
        g.strokeStyle = '#3b2a22'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(ex, ey, 17, 9.5, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
        g.strokeStyle = 'rgba(120,70,50,.35)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(ex, ey + 2, 17, 10, 0, .15 * Math.PI, .85 * Math.PI); g.stroke();
      }
      // brows: straight, a little low = deadpan
      const by = ey - 22 + (expr === 'frown' ? 4 : 0);
      g.strokeStyle = '#3a2618'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - 18, by + (expr === 'frown' ? -sx * 4 : 1)); g.lineTo(ex + 18, by + (expr === 'frown' ? sx * 4 : -1)); g.stroke();
    }
    // nose
    g.strokeStyle = 'rgba(140,80,60,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 4, cy - 6); g.quadraticCurveTo(cx + 10, cy + 22, cx, cy + 28); g.stroke();
    g.fillStyle = 'rgba(140,80,60,.35)'; g.beginPath(); g.ellipse(cx - 8, cy + 30, 5, 3, 0, 0, 7); g.ellipse(cx + 8, cy + 30, 5, 3, 0, 0, 7); g.fill();
    // mouth: flat line
    g.strokeStyle = '#9b5a4c'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 20, cy + 52); g.quadraticCurveTo(cx, cy + (expr === 'chew' ? 58 : 54), cx + 20, cy + 52); g.stroke();
    g.fillStyle = 'rgba(190,110,95,.4)'; g.beginPath(); g.ellipse(cx, cy + 58, 14, 4, 0, 0, 7); g.fill();
  });
}

export function makeMan() {
  const skin = std({ color: '#e8b896', roughness: .6 }), blazer = std({ color: '#2b2d33', roughness: .75 }), shirt = std({ color: '#9fb8e8', roughness: .7 }), jeans = std({ color: '#5a6f93', roughness: .9 }), shoe = std({ color: '#3a2a20', roughness: .5 }), hair = std({ color: '#2a1d16', roughness: .9 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const legs = [];
  for (const sx of [-.1, .1]) {
    const hip = new THREE.Group(); hip.position.set(sx, .92, 0); body.add(hip);
    hip.add(mesh(new THREE.CapsuleGeometry(.075, .38, 6, 12), jeans, 0, -.22, 0));
    const knee = new THREE.Group(); knee.position.y = -.45; hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(.065, .36, 6, 12), jeans, 0, -.2, 0));
    knee.add(mesh(rbox(.11, .08, .27, .035), shoe, 0, -.44, .05));
    legs.push({ hip, knee });
  }
  const torso = new THREE.Group(); torso.position.y = .92; body.add(torso);
  const tg = new THREE.CylinderGeometry(.215, .18, .62, 20); tg.scale(1, 1, .62);
  torso.add(mesh(tg, blazer, 0, .31, 0));
  // shirt V + collar + lapels
  const v = new THREE.Mesh(new THREE.PlaneGeometry(.11, .3), shirt); v.position.set(0, .49, .132); torso.add(v);
  for (const s of [-1, 1]) { const lap = mesh(rbox(.05, .26, .015, .006), std({ color: '#24262b' }), s * .055, .48, .135); lap.rotation.z = s * .28; torso.add(lap); const col = mesh(rbox(.07, .045, .03, .01), shirt, s * .04, .63, .1); col.rotation.z = -s * .5; torso.add(col); }
  for (const y of [.26, .38]) torso.add(mesh(new THREE.SphereGeometry(.011, 8, 6), std({ color: '#151515' }), 0, y, .136));
  torso.add(mesh(new THREE.CylinderGeometry(.05, .055, .09, 12), skin, 0, .66, 0));
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * .245, .58, 0); torso.add(sh);
    sh.add(mesh(new THREE.SphereGeometry(.072, 12, 8), blazer, 0, 0, 0));
    sh.add(mesh(new THREE.CapsuleGeometry(.062, .22, 6, 12), blazer, 0, -.15, 0));
    const el = new THREE.Group(); el.position.y = -.3; sh.add(el);
    el.add(mesh(new THREE.CapsuleGeometry(.055, .2, 6, 12), blazer, 0, -.13, 0));
    el.add(mesh(new THREE.CylinderGeometry(.045, .045, .03, 10), shirt, 0, -.255, 0));
    const hand = mesh(new THREE.SphereGeometry(.05, 12, 10), skin, 0, -.3, .005); hand.scale.set(.8, 1.25, .55); el.add(hand);
    const thumb = mesh(new THREE.CapsuleGeometry(.014, .03, 4, 6), skin, -s * .035, -.29, .02); thumb.rotation.z = s * .6; el.add(thumb);
    arms.push({ sh, el, hand });
  }
  const head = new THREE.Group(); head.position.y = .79; torso.add(head);
  const faceMat = std({ map: faceTex(), roughness: .55 });
  const hd = new THREE.Mesh(new THREE.SphereGeometry(.115, 40, 28), faceMat); hd.scale.set(.92, 1.12, 1.0); hd.position.y = .07; hd.castShadow = true; head.add(hd);
  for (const s of [-1, 1]) { const ear = mesh(new THREE.SphereGeometry(.025, 10, 8), skin, s * .105, .07, -.01); ear.scale.set(.5, 1.1, .8); head.add(ear); }
  const nose = mesh(new THREE.ConeGeometry(.018, .05, 8), skin, 0, .065, .115); nose.rotation.x = Math.PI / 2 + .25; head.add(nose);
  const hairCap = mesh(new THREE.SphereGeometry(.122, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5), hair, 0, .1, -.008); hairCap.scale.set(.96, .7, 1.04); head.add(hairCap);
  const fringe = mesh(rbox(.2, .05, .07, .02), hair, .01, .165, .085); fringe.rotation.x = .35; fringe.rotation.z = -.08; head.add(fringe);
  const back = mesh(new THREE.SphereGeometry(.112, 16, 12), hair, 0, .07, -.03); back.scale.set(.98, .95, .92); head.add(back);
  const exprs = {};
  const api = {
    root, body, torso, head, arms, legs,
    setExpr(e) { if (!exprs[e]) exprs[e] = faceTex(e); if (faceMat.map !== exprs[e]) { faceMat.map = exprs[e]; faceMat.needsUpdate = true; } },
    // angles in radians; arm: [shoulder x, shoulder z, elbow x]
    pose(p = {}) {
      const w = p.walk; const sw = w !== undefined ? Math.sin(w) * .45 : 0;
      legs[0].hip.rotation.x = p.legL ?? sw; legs[1].hip.rotation.x = p.legR ?? -sw;
      legs[0].knee.rotation.x = p.kneeL ?? (w !== undefined ? Math.max(0, -Math.sin(w)) * .6 : 0); legs[1].knee.rotation.x = p.kneeR ?? (w !== undefined ? Math.max(0, Math.sin(w)) * .6 : 0);
      const [aL, aR] = [p.armL || [w !== undefined ? -sw * .8 : .05, .08, w !== undefined ? -.3 : -.12], p.armR || [w !== undefined ? sw * .8 : .05, -.08, w !== undefined ? -.3 : -.12]];
      arms[0].sh.rotation.set(aL[0], 0, aL[1]); arms[0].el.rotation.x = aL[2];
      arms[1].sh.rotation.set(aR[0], 0, aR[1]); arms[1].el.rotation.x = aR[2];
      torso.rotation.set(p.bow || 0, p.twist || 0, 0); head.rotation.set(p.pitch || 0, p.yaw || 0, p.roll || 0);
      body.position.y = (w !== undefined ? Math.abs(Math.cos(w)) * .02 : 0) + (p.y || 0);
    },
    handWorld(i) { return arms[i].hand.getWorldPosition(new THREE.Vector3()); },
  };
  api.pose(); api.setExpr('neutral');
  return api;
}

// ------------------------------------------------------------------ animals (stylised low poly)
export function makeRaccoon() {
  const g = new THREE.Group(), grey = std({ color: '#7d7f86' }), dark = std({ color: '#2a2a2e' }), light = std({ color: '#d9d9dc' });
  const b = mesh(new THREE.SphereGeometry(.22, 18, 14), grey, 0, .25, 0); b.scale.set(1, .85, 1.5); g.add(b);
  const head = new THREE.Group(); head.position.set(0, .34, .33); g.add(head);
  const h = mesh(new THREE.SphereGeometry(.13, 16, 12), grey); h.scale.set(1.1, .9, 1); head.add(h);
  const snout = mesh(new THREE.ConeGeometry(.07, .16, 12), light, 0, -.03, .14); snout.rotation.x = Math.PI / 2; head.add(snout);
  head.add(mesh(new THREE.SphereGeometry(.022, 8, 6), dark, 0, -.03, .22));
  const mask = mesh(new THREE.BoxGeometry(.24, .05, .06), dark, 0, .02, .1); head.add(mask);
  for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(.018, 8, 6), std({ color: '#ffffff', emissive: '#222' }), s * .055, .025, .125)); const ear = mesh(new THREE.ConeGeometry(.04, .08, 4), grey, s * .08, .11, -.02); head.add(ear); }
  const tail = new THREE.Group(); tail.position.set(0, .3, -.3); g.add(tail);
  for (let i = 0; i < 6; i++) { const r = mesh(new THREE.SphereGeometry(.07 - i * .004, 10, 8), i % 2 ? dark : light, 0, i * .02, -i * .07); tail.add(r); }
  const legs = []; for (const [x, z] of [[-.1, .2], [.1, .2], [-.1, -.2], [.1, -.2]]) { const l = mesh(new THREE.CylinderGeometry(.035, .03, .16, 8), dark, x, .08, z); g.add(l); legs.push(l); }
  g.userData = { head, tail, legs }; return g;
}
export function makePigeon() {
  const g = new THREE.Group(), grey = std({ color: '#8e96a3' }), neck = std({ color: '#5f8a7a', metalness: .3, roughness: .4 }), dark = std({ color: '#3f4550' });
  const b = mesh(new THREE.SphereGeometry(.09, 14, 10), grey, 0, .11, 0); b.scale.set(.9, .85, 1.3); g.add(b);
  g.add(mesh(new THREE.SphereGeometry(.055, 12, 8), neck, 0, .18, .07));
  const head = mesh(new THREE.SphereGeometry(.045, 12, 8), grey, 0, .23, .09); g.add(head);
  const beak = mesh(new THREE.ConeGeometry(.012, .04, 6), std({ color: '#c9a77a' }), 0, .225, .14); beak.rotation.x = Math.PI / 2; g.add(beak);
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(.009, 6, 4), std({ color: '#ff8a2a' }), s * .032, .24, .115));
  const wings = []; for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * .07, .14, 0); const wm = mesh(rbox(.02, .08, .18, .01), dark, s * .01, -.01, -.02); w.add(wm); g.add(w); wings.push(w); }
  const tail = mesh(rbox(.06, .015, .1, .005), dark, 0, .1, -.15); tail.rotation.x = .3; g.add(tail);
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.006, .006, .06, 4), std({ color: '#d46a6a' }), s * .03, .03, 0));
  g.userData = { wings, head }; return g;
}
export function makeMoose() {
  const g = new THREE.Group(), fur = std({ color: '#5a3a24', roughness: .95 }), dark = std({ color: '#3a2416' }), antM = std({ color: '#d8c39a' }), nose = std({ color: '#2a1a10' });
  const b = mesh(new THREE.SphereGeometry(.6, 20, 14), fur, 0, 1.55, 0); b.scale.set(.85, .8, 1.6); g.add(b);
  const hump = mesh(new THREE.SphereGeometry(.4, 14, 10), fur, 0, 1.85, .55); g.add(hump);
  const legs = []; for (const [x, z] of [[-.25, .65], [.25, .65], [-.25, -.65], [.25, -.65]]) { const l = mesh(new THREE.CylinderGeometry(.08, .06, 1.2, 8), dark, x, .6, z); g.add(l); legs.push(l); const hoof = mesh(new THREE.CylinderGeometry(.075, .085, .08, 8), nose, x, .04, z); g.add(hoof); }
  const neck = new THREE.Group(); neck.position.set(0, 1.85, .85); g.add(neck);
  neck.add(mesh(new THREE.CylinderGeometry(.22, .28, .5, 12), fur, 0, .1, .1)).rotation.x = .9;
  const head = new THREE.Group(); head.position.set(0, .3, .35); neck.add(head);
  const hd = mesh(rbox(.3, .32, .6, .12), fur, 0, -.05, .2); hd.rotation.x = .35; head.add(hd);
  const muzzle = mesh(new THREE.SphereGeometry(.17, 14, 10), fur, 0, -.2, .5); muzzle.scale.set(1, .9, 1.2); head.add(muzzle);
  for (const s of [-1, 1]) { head.add(mesh(new THREE.SphereGeometry(.03, 8, 6), nose, s * .06, -.17, .68)); head.add(mesh(new THREE.SphereGeometry(.035, 10, 8), std({ color: '#ffffff' }), s * .13, .06, .26)); head.add(mesh(new THREE.SphereGeometry(.02, 8, 6), nose, s * .15, .06, .285)); const ear = mesh(new THREE.ConeGeometry(.06, .2, 6), fur, s * .18, .2, .05); ear.rotation.z = -s * .9; head.add(ear); }
  head.add(mesh(new THREE.CylinderGeometry(.03, .06, .22, 8), fur, 0, -.38, .38));            // dewlap
  // palmate antlers
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * .15, .2, .1); a.rotation.z = -s * .5; head.add(a);
    const beam = mesh(new THREE.CylinderGeometry(.03, .04, .3, 8), antM, 0, .12, 0); a.add(beam);
    const palm = mesh(new THREE.CylinderGeometry(.32, .32, .05, 16, 1, false, -.2, 2.2), antM, 0, .3, 0); palm.rotation.x = Math.PI / 2; palm.rotation.z = s > 0 ? 0 : Math.PI; a.add(palm);
    for (let i = 0; i < 5; i++) { const tine = mesh(new THREE.ConeGeometry(.035, .18, 6), antM, Math.cos(-.2 + i * .45) * .33 * (s > 0 ? 1 : -1), .3 + Math.sin(-.2 + i * .45) * .33, 0); tine.rotation.z = (-.2 + i * .45 - Math.PI / 2) * (s > 0 ? 1 : -1); a.add(tine); }
  }
  const glasses = new THREE.Group(); glasses.position.set(0, .07, .3);
  const gm = std({ color: '#111111', metalness: .5, roughness: .3 });
  for (const s of [-1, 1]) { const ring = mesh(new THREE.TorusGeometry(.065, .012, 8, 20), gm, s * .13, 0, 0); glasses.add(ring); const lens = mesh(new THREE.CircleGeometry(.06, 16), std({ color: '#cfe6ff', transparent: true, opacity: .35, roughness: .05 }), s * .13, 0, .002); glasses.add(lens); }
  glasses.add(mesh(new THREE.BoxGeometry(.13, .012, .012), gm, 0, .01, 0));
  const tail = mesh(new THREE.SphereGeometry(.1, 8, 6), fur, 0, 1.6, -.95); g.add(tail);
  g.userData = { neck, head, legs, glasses };
  return g;
}

// ------------------------------------------------------------------ set: backyard
export function buildWorld(renderer) {
  const scene = new THREE.Scene(); const W = { scene };
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .4;
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.MeshBasicMaterial({ map: canvasTex(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3d8fe0'); gr.addColorStop(.45, '#8cc6f5'); gr.addColorStop(.5, '#d9eefb'); gr.addColorStop(1, '#bcd9a8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(W.sky);
  W.hemi = new THREE.HemisphereLight('#e6f1ff', '#9a8f74', 1.1); scene.add(W.hemi);
  const sun = new THREE.DirectionalLight('#fff2df', 2.8); sun.position.set(-4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; scene.add(sun); W.sun = sun;
  // ground: light paving in front, grass strip
  const pave = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#e9e4da'; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,140,120,${r() * .12})`; g.fillRect(r() * w, r() * h, 2 + r() * 4, 2 + r() * 4); } });
  pave.wrapS = pave.wrapT = THREE.RepeatWrapping; pave.repeat.set(8, 8);
  const ground = mesh(new THREE.PlaneGeometry(60, 60), std({ map: pave, roughness: .95 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  // fence
  W.fence = new THREE.Group(); scene.add(W.fence);
  const fM = [std({ map: grain('#d9b27c', 1) }), std({ map: grain('#cfa56e', 2) }), std({ map: grain('#e0bb88', 3) })];
  for (let i = 0; i < 70; i++) { const x = -10.5 + i * .3; const h = 1.9 + ((i * 7) % 5) * .02; const b = mesh(rbox(.27, h, .04, .01), fM[i % 3], x, h / 2, -2.6); W.fence.add(b); }
  for (const y of [.4, 1.5]) W.fence.add(mesh(rbox(21, .1, .05, .01), fM[0], 0, y, -2.65));
  // cartoon trees behind the fence
  const r = rng(9); const leaf = [std({ color: '#5fae4a' }), std({ color: '#79c255' }), std({ color: '#4c9a3e' })], trunk = std({ color: '#7a5a3c' });
  for (let i = 0; i < 16; i++) {
    const x = -10 + i * 1.35 + r() * .5, z = -4 - r() * 3; const t = new THREE.Group(); t.position.set(x, 0, z); scene.add(t);
    t.add(mesh(new THREE.CylinderGeometry(.12, .18, 3.2, 8), trunk, 0, 1.6, 0));
    for (let k = 0; k < 7; k++) t.add(mesh(new THREE.IcosahedronGeometry(.7 + r() * .5, 1), leaf[k % 3], (r() - .5) * 1.6, 3.2 + r() * 1.6, (r() - .5) * 1.2));
  }
  // outdoor table
  W.table = new THREE.Group(); W.table.position.set(0, 0, .55); scene.add(W.table);
  const tM = std({ map: grain('#d7ad74', 7) });
  for (let i = 0; i < 6; i++) W.table.add(mesh(rbox(1.9, .04, .12, .01), tM, 0, .86, -.3 + i * .125));
  for (const [x, z] of [[-.85, -.28], [.85, -.28], [-.85, .32], [.85, .32]]) W.table.add(mesh(rbox(.07, .84, .07, .01), tM, x, .42, z));
  // props
  const crust = std({ color: '#a8642c', roughness: .9 }), bread = std({ color: '#f1d7a3', roughness: .95 }), jam = std({ color: '#b3122a', roughness: .3 });
  W.makeToast = () => { const t = new THREE.Group(); const c = mesh(rbox(.13, .015, .13, .02), crust); t.add(c); t.add(mesh(rbox(.118, .016, .118, .018), bread, 0, .001, 0)); const j = mesh(rbox(.11, .006, .11, .02), jam, 0, .011, 0); t.add(j); return t; };
  W.toast1 = W.makeToast(); W.toast2 = W.makeToast(); scene.add(W.toast1, W.toast2);
  // carpet (rolled + flat)
  const carpetTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#8e1f2a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8c46a'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.strokeStyle = '#2b3d7a'; g.lineWidth = 6; g.strokeRect(34, 34, w - 68, h - 68); g.fillStyle = '#e8c46a'; for (let i = 0; i < 5; i++) { g.save(); g.translate(80 + i * 88, h / 2); g.rotate(Math.PI / 4); g.fillRect(-18, -18, 36, 36); g.restore(); } });
  W.carpet = mesh(new THREE.PlaneGeometry(2.2, 1.3), std({ map: carpetTex, roughness: 1 })); W.carpet.rotation.x = -Math.PI / 2; W.carpet.position.set(0, .006, 1.6); scene.add(W.carpet);
  W.carpetRoll = mesh(new THREE.CylinderGeometry(.13, .13, 1.3, 20), std({ map: carpetTex, roughness: 1 })); scene.add(W.carpetRoll);
  W.glasses = new THREE.Group(); const gm = std({ color: '#111', metalness: .5, roughness: .3 });
  for (const s of [-1, 1]) W.glasses.add(mesh(new THREE.TorusGeometry(.065, .012, 8, 20), gm, s * .13, 0, 0)); W.glasses.add(mesh(new THREE.BoxGeometry(.13, .012, .012), gm, 0, .01, 0));
  W.glasses.rotation.x = -Math.PI / 2; scene.add(W.glasses);
  const boxM = std({ color: '#c49a5e', roughness: .9 }), tape = std({ color: '#a88350' });
  W.makeBox = (w = .5, h = .4, d = .4) => { const b = new THREE.Group(); b.add(mesh(rbox(w, h, d, .01), boxM)); b.add(mesh(new THREE.BoxGeometry(w * .2, .005, d + .002), tape, 0, h / 2, 0)); return b; };
  W.phone = mesh(rbox(.075, .15, .012, .01), std({ color: '#151518', metalness: .4, roughness: .3 })); scene.add(W.phone);
  W.plant = new THREE.Group(); W.plant.add(mesh(new THREE.CylinderGeometry(.1, .08, .18, 12), std({ color: '#c8643a' }), 0, .09, 0)); for (let i = 0; i < 5; i++) { const l = mesh(new THREE.ConeGeometry(.03, .35, 5), leaf[1], (i - 2) * .03, .33, 0); l.rotation.z = (i - 2) * .25; W.plant.add(l); } scene.add(W.plant);
  W.lamp = new THREE.Group(); W.lamp.add(mesh(new THREE.CylinderGeometry(.015, .015, .6, 8), std({ color: '#222' }), 0, .3, 0)); W.lamp.add(mesh(new THREE.ConeGeometry(.16, .18, 16, 1, true), std({ color: '#f2e7c9', side: THREE.DoubleSide }), 0, .65, 0)); scene.add(W.lamp);
  W.man = makeMan(); scene.add(W.man.root);
  W.raccoon = makeRaccoon(); scene.add(W.raccoon);
  W.pigeon = makePigeon(); scene.add(W.pigeon);
  W.moose = makeMoose(); scene.add(W.moose);
  return W;
}

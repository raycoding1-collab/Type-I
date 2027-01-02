// A performer: takes a pose written in metres and plain directions, and acts it out with weight, breath and attention.
// Space is the performer's own: +z forward, +x their left, floor at 0, written for someone 1.7 m tall and scaled to fit.
import * as THREE from 'three';
import * as M from './matter.js';
import { ribbon, tube, follow } from './strands.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

export const FIST = [0.8, 1, 1, 1, 1], OPEN = [0.05, 0.03, 0.02, 0.04, 0.08], SOFT = [0.2, 0.2, 0.28, 0.34, 0.4], LIMP = [0.3, 0.32, 0.42, 0.5, 0.55];
export const REST = {
  lift: [0], yaw: [0], hip: [0, -0.004, 0], hipR: [0, 0, 0], spine: [0.03, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], clavL: [0, 0], clavR: [0, 0],
  handL: [0.3, 0.84, 0.08], elbowL: [0.55, 1.05, -0.9], aimL: [0.05, -1, 0.14], palmL: [-1, 0, 0.15], curlL: SOFT, spreadL: [0.1],
  handR: [-0.3, 0.84, 0.08], elbowR: [-0.55, 1.05, -0.9], aimR: [-0.05, -1, 0.14], palmR: [1, 0, 0.15], curlR: SOFT, spreadR: [0.1],
  footL: [0.12, 0, 0, 0, 0.2, 0], kneeL: [0.22, 0.6, 2], footR: [-0.12, 0, 0, 0, -0.2, 0], kneeR: [-0.22, 0.6, 2], gaze: [0.6],
};
// Heavy parts lead and light parts follow: [stiffness in Hz, damping]
const FEEL = { hip: [1.5, 0.82], hipR: [1.5, 0.8], spine: [1.55, 0.78], chest: [1.6, 0.75], head: [1.35, 0.8], clav: [1.8, 0.8], hand: [1.9, 0.74], elbow: [1.5, 0.8], aim: [2.2, 0.7], palm: [2.1, 0.7], curl: [2.6, 0.8], spread: [2.5, 0.8], foot: [2.3, 0.95], knee: [1.7, 0.85], lift: [0.75, 0.85], yaw: [1.3, 0.85], gaze: [1, 1] };

const basis = (d, p, out) => { // right-handed frame: y along d, z towards p
  const y = d.clone().normalize(), z = p.clone().addScaledVector(y, -p.dot(y)); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x).cross(y); z.normalize(); const x = V().crossVectors(y, z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
const euler = (a) => Q().setFromEuler(new THREE.Euler(a[0], a[1], a[2], 'YXZ'));

export class Actor {
  constructor(gltf, spec) {
    this.spec = spec; this.root = new THREE.Group(); this.root.add(gltf.scene); this.b = {}; this.morphs = []; this.meshes = []; this.soft = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isBone) this.b[o.name] = o; });
    const swap = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) swap.push(o); }); swap.forEach((o) => this.dress(o));
    // Rest data, in root space
    this.r = {}; this.w = {}; this.p = {}; this.headInv = this.b.head.matrixWorld.clone().invert();
    for (const [n, b] of Object.entries(this.b)) { const q = Q(), p = V(), s = V(); b.matrixWorld.decompose(p, q, s); this.r[n] = { q, p, l: b.position.clone().multiply(b.parent.getWorldScale(V())), par: b.parent.isBone ? b.parent.name : null }; this.w[n] = q.clone(); this.p[n] = p.clone(); }
    const r = this.r, P = (n) => r[n].p;
    this.h = P('head').y / 1.535; this.ankle = (P('foot_l').y + P('foot_r').y) / 2;
    this.rest = {};
    for (const s of ['l', 'r']) {
      const a = P('upperarm_' + s), b = P('lowerarm_' + s), c = P('hand_' + s), f = P('middle_01_' + s), th = P('thigh_' + s), ca = P('calf_' + s), fo = P('foot_' + s), bl = P('ball_' + s);
      const side = V().subVectors(P('index_01_' + s), P('pinky_01_' + s)), aim = V().subVectors(f, c).normalize(), palm = V().crossVectors(aim, side).multiplyScalar(s === 'l' ? 1 : -1).normalize();
      const e = V().subVectors(b, a.clone().lerp(c, a.distanceTo(b) / (a.distanceTo(b) + b.distanceTo(c)))), k = V(0, 0, 1);
      const bq = (d, p) => basis(d, p, Q()).invert();
      this.rest[s] = { u: a.distanceTo(b), f: b.distanceTo(c), t: th.distanceTo(ca), s: ca.distanceTo(fo), up: bq(V().subVectors(b, a), e), fo: bq(V().subVectors(c, b), e), th: bq(V().subVectors(ca, th), k), ca: bq(V().subVectors(fo, ca), k), hand: bq(aim, palm), aim, palm, ball: V().subVectors(bl, fo) };
      const fg = this.rest[s].fg = {};
      for (const n of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) {
        const nm = `${n}_0${i}_${s}`, nx = `${n}_0${i + 1}_${s}`; if (!r[nm]) continue; const d = r[nx] ? V().subVectors(P(nx), P(nm)).normalize() : fg[`${n}_0${i - 1}_${s}`].d.clone();
        const to = n === 'thumb' ? V().subVectors(P('middle_02_' + s), P('thumb_03_' + s)).addScaledVector(palm, 0.02).normalize() : palm; fg[nm] = { d, ax: V().crossVectors(d, to).normalize(), n, i };
      }
      fg.fan = palm.clone();
    }
    this.order = Object.keys(this.b); this.cur = {}; this.vel = {}; this.goal = {}; this.stiff = 1;
    this.face = {}; this.faceGoal = { ...spec.face }; this.blink = 2 + Math.random() * 3; this.eye = [0, 0]; this.eyeTo = [0, 0]; this.dart = 1; this.seed = Math.random() * 100; this.breath = 0; this.effort = 0; this.sway = 1;
    this.swing = V(); this.hipWas = V(); this.look = null; this.pose(spec.poses.idle, true);
  }
  dress(o) {
    o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const m = o.material, n = o.name + m.name, c = this.spec.mat, k = Object.keys(c).find((q) => o.name.startsWith(q) || o.parent?.name.startsWith(q)) || '';
    const tidy = (t) => { if (t) t.anisotropy = 8; return t; }; tidy(m.map); tidy(m.normalMap);
    // where a vertex sat in the rest pose, undoing the file's compression
    const D = new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]), e = D.elements; const deq = new THREE.Vector4(e[12], e[13], e[14], e[0]);
    if (o.morphTargetDictionary) this.morphs.push(o);
    if (/high-poly/.test(n)) {
      const g = o.geometry.attributes.position, mid = [V(), V()], cnt = [0, 0], far = [0, 0]; for (let i = 0; i < g.count; i++) { const v = V().fromBufferAttribute(g, i), w = v.x * deq.w + deq.x > 0 ? 0 : 1; mid[w].add(v); cnt[w]++; } mid.forEach((v, i) => v.divideScalar(cnt[i]));
      const u = this.gaze = { uEyeL: { value: mid[0] }, uEyeR: { value: mid[1] }, uGaze: { value: new THREE.Vector2() }, uMid: { value: -deq.x / deq.w } };
      const wet = o.clone(); wet.material = M.cornea(m.map, u); wet.castShadow = false; wet.frustumCulled = false; wet.renderOrder = 2; o.material = M.eye(m.map, u, c.iris); o.parent.add(wet); wet.bind(o.skeleton, o.bindMatrix); this.meshes.push(o); o.castShadow = false; return;
    }
    if (/eyebrow/.test(n)) { o.userData.brow = 1; o.material = M.lash(m.map, c.brow || '#1a100b'); o.castShadow = false; o.renderOrder = 1; } else if (/eyelash/.test(n)) { o.material = M.lash(m.map, '#0c0705'); o.castShadow = false; o.renderOrder = 3; }
    else if (/teeth/.test(n)) o.material = M.teeth(m.map);
    else if (/hair/.test(k + m.name)) { o.userData.shell = 1; const g = o.geometry, n = g.attributes.position.count; g.setAttribute('edge', g.attributes.color || new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4)); g.deleteAttribute('color'); o.material = M.hair(m.map, { ...c.hair, deq, soft: this.softness(c.hair?.soft) }); }
    else if (k.startsWith('wear')) { o.material = M.cloth(m.map, m.normalMap, { ...c[k], deq, soft: this.softness(c[k].soft) }); if (c[k].soft) o.customDepthMaterial = M.clothDepth({ deq, soft: this.soft[this.soft.length - 1] }); }
    else { const g = o.geometry, col = g.attributes.color; g.setAttribute('scalp', col || new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); if (col) g.deleteAttribute('color'); o.material = M.skin(m.map, c.skin); if (!this.skinMesh || g.attributes.position.count > this.skinMesh.geometry.attributes.position.count) { this.skinMesh = o; this.deq = deq; } }
    this.meshes.push(o);
  }
  // Real strands, once they have arrived: they hang from the skull, and what grows on the face moves with the face
  groom(h, { share = 1, sub = 2, fine = true } = {}) {
    const c = this.spec.mat.strand || {}, deq0 = this.deq, base = new THREE.Group(), mid = new THREE.Vector3(...h.mid), one = new THREE.Vector4(0, 0, 0, 1), skin = this.skinMesh, e = new THREE.Matrix4().multiplyMatrices(skin.skeleton.bones[0].matrixWorld, skin.skeleton.boneInverses[0]).elements; base.matrixAutoUpdate = false; base.matrix.copy(this.headInv); this.strands = [];
    for (const g of h.groups) {
      if (g.name === 'seed') { this.sow(g, deq0); continue; } const face = !!g.face; if (g.name === 'down' && !fine) continue; const o = { mid, wide: g.w / (face || g.tube ? 1 : Math.sqrt(share)), tip: face ? 1 : 0, tube: g.tube, ...c, ...(c[g.name] || {}), deq: one }; const sf = c.soft && !face && !g.tube ? this.softness(c.soft) : null; if (sf) o.soft = sf; else delete o.soft;
      const G = g.tube ? tube(g, fine ? 8 : 5) : ribbon(g, face ? Math.max(share, 0.7) : share, g.k > 5 ? sub : g.name === 'brow' ? 2 : 1), m = new THREE.Mesh(G, M.strand(o)); m.name = 'strand_' + g.name; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !!g.tube; if (g.tube) m.customDepthMaterial = M.strandDepth(m.material, o); else if (!face && g.name !== 'crop' && g.name !== 'edge' && !c.crop) { // a third of the hairs, drawn thicker, throw the shadow for all
        const k = new THREE.Mesh(ribbon(g, share * 0.34, 1), this.blank ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); k.customDepthMaterial = M.strandDepth(m.material, o); k.castShadow = true; k.frustumCulled = false; k.name = 'shade_' + g.name; base.add(k); this.meshes.push(k); }
      if (face && skin.morphTargetDictionary) { const d = follow(G, skin, this.deq, Object.keys(skin.morphTargetDictionary)); m.updateMorphTargets(); m.morphTargetDictionary = d; this.morphs.push(m); }
      if (!g.tube) { const I = G.index.count / G.userData.n; m.userData.lod = [G.userData.n, I, o.wide, face ? 0.10 : 0.07]; }
      base.add(m); this.strands.push(m); this.meshes.push(m);
    }
    this.b.head.add(base); this.hairRoot = base; for (const m of this.meshes) { if (m.userData.shell) { if (c.shell === 0) m.visible = false; else m.material.userData.under.value = 1; } if (m.userData.brow) m.visible = false; } if (this.skinMesh && c.stub !== undefined) this.skinMesh.material.userData.stub.value = c.stub; return this.strands;
  }
  // From further off, fewer and thicker strands: a hair thinner than a pixel would only fade away. px: the size of a pixel, in metres, at the head
  lod(px) { for (const m of this.strands || []) { const L = m.userData.lod; if (!L) continue; const f = Math.max(L[3], Math.min(1, L[2] / (0.31 * px))), n = Math.ceil(L[0] * f); m.geometry.setDrawRange(0, n * L[1]); m.material.userData.u.uWide.value = L[2] / f; if (/down/.test(m.name)) m.visible = f > 0.06 && L[2] / px > 0.045; } }
  // The scalp darkens where hair is rooted, and nowhere else
  sow(g, d) {
    const A = this.skinMesh.geometry.attributes, p = A.position, sc = A.scalp, P = g.P, cell = 0.008, grid = new Map(), key = (x, y, z) => Math.round(x / cell) * 73856093 ^ Math.round(y / cell) * 19349663 ^ Math.round(z / cell) * 83492791; let y0 = 9; for (let i = 0; i < g.n; i++) { const o = i * g.k * 3, k = key(P[o], P[o + 1], P[o + 2]); y0 = Math.min(y0, P[o + 1]); (grid.get(k) || grid.set(k, []).get(k)).push(o); }
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * d.w + d.x, y = p.getY(i) * d.w + d.y, z = p.getZ(i) * d.w + d.z; let s = 0; if (y > y0 - 0.02) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const o of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) || []) { const q = 1 - ((P[o] - x) ** 2 + (P[o + 1] - y) ** 2 + (P[o + 2] - z) ** 2) / 6.4e-5; if (q > 0) s += q; } sc.setX(i, Math.min(1, s / (g.seed < 1 ? 5.5 : 9)) * (g.seed ?? 1)); } sc.needsUpdate = true; this.skinMesh.material.userData.rooted.value = 1;
  }
  softness(s) { const u = { uSoft: { value: new THREE.Vector4(...(s || [0, 0, 0, 0])) }, uWind: { value: V() }, uSwing: { value: V() }, uGust: { value: 0 } }; this.soft.push(u); return u; }

  pose(p, snap = false, feel = 1) { const g = { ...REST, ...(this.base || {}), ...p }; for (const k in REST) this.goal[k] = g[k]; this.stiff = feel; if (snap) for (const k in REST) { this.cur[k] = g[k].slice(); this.vel[k] = g[k].map(() => 0); } }
  feel(face, snap) { this.faceGoal = { ...face }; if (snap) this.face = { ...face }; }
  set(n, q) { // world rotation for one bone, then place it
    const r = this.r[n], b = this.b[n], pw = r.par ? this.w[r.par] : null; this.w[n].copy(q); b.quaternion.copy(pw ? pw.clone().invert().multiply(q) : q); if (pw) this.p[n].copy(b.position).applyQuaternion(pw).add(this.p[r.par]);
  }
  put(n) { const r = this.r[n]; if (r.par) this.p[n].copy(this.b[n].position).applyQuaternion(this.w[r.par]).add(this.p[r.par]); }
  limb(a, b, c, L1, L2, ra, rb, goal, pole, s) {
    this.put(a); const o = this.p[a], d = V().subVectors(goal, o), D = clamp(d.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.9985); d.normalize();
    const pd = V().subVectors(pole, o); pd.addScaledVector(d, -pd.dot(d)).normalize(); const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    const mid = o.clone().addScaledVector(d, ca * L1).addScaledVector(pd, sa * L1), end = o.clone().addScaledVector(d, D);
    this.set(a, basis(V().subVectors(mid, o), pd, Q()).multiply(ra).multiply(this.r[a].q)); this.put(b); this.set(b, basis(V().subVectors(end, mid), pd, Q()).multiply(rb).multiply(this.r[b].q)); this.put(c); return V().subVectors(end, mid).normalize();
  }
  update(dt, t) {
    const c = this.cur, g = this.goal, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (const k in c) { const f = FEEL[k.replace(/[LR]$/, '')] || FEEL[k], w = TAU * f[0] * this.stiff, z = f[1]; for (let i = 0; i < c[k].length; i++) for (let s = 0; s < n; s++) { const v = this.vel[k]; v[i] += (w * w * (g[k][i] - c[k][i]) - 2 * z * w * v[i]) * h; c[k][i] += v[i] * h; } }
    const H = this.h, S = this.seed + t, sw = this.sway; this.breath += dt * (1.5 + this.effort * 2.4); const br = Math.sin(this.breath), amp = (0.5 + this.effort * 0.9) * sw, drift = Math.sin(S * 0.53) * 0.6 + Math.sin(S * 0.31 + 2) * 0.4, drift2 = Math.sin(S * 0.41 + 1) * 0.6 + Math.sin(S * 0.23) * 0.4;
    const at = (v, k = H) => V(v[0] * k, v[1] * k, v[2] * k), fl = c.lift[0] * H;
    const yaw = Q().setFromAxisAngle(Y, c.yaw[0]), turn = (v) => v.applyQuaternion(yaw);
    // pelvis
    const hip = at(c.hip).add(this.r.pelvis.p); hip.x += drift * 0.009 * sw; hip.z += drift2 * 0.006 * sw; hip.y += br * 0.0022 * amp; turn(hip); hip.y += fl;
    if (this.b.Root) { this.set('Root', this.r.Root.q); this.p.Root.copy(this.r.Root.p); }
    const qh = yaw.clone().multiply(euler([c.hipR[0], c.hipR[1] + drift * 0.02 * sw, c.hipR[2] - drift * 0.012 * sw]));
    this.set('pelvis', qh.clone().multiply(this.r.pelvis.q)); this.p.pelvis.copy(hip); const par = this.r.pelvis.par; this.b.pelvis.position.copy(hip).sub(par ? this.p[par] : V()); if (par) this.b.pelvis.position.applyQuaternion(this.w[par].clone().invert());
    // spine: bend spread over three joints, chest lifts on the in-breath
    let q = qh.clone(); const sp = c.spine; for (const [i, k] of [[1, 0.28], [2, 0.34], [3, 0.38]]) { const a = [sp[0] * k + (i === 3 ? c.chest[0] - br * 0.014 * amp : br * 0.004 * amp), sp[1] * k + (i === 3 ? c.chest[1] : 0) - drift * 0.008 * sw, sp[2] * k + (i === 3 ? c.chest[2] : 0) + drift * 0.007 * sw]; q = q.clone().multiply(euler(a)); this.set('spine_0' + i, q.clone().multiply(this.r['spine_0' + i].q)); }
    const chest = q.clone(), cp = this.p.spine_03.clone();
    // head, which would rather look at you
    const hd = c.head.slice(); hd[0] += br * 0.008 * amp + drift2 * 0.016 * sw; hd[1] += drift * 0.03 * sw; hd[2] += Math.sin(S * 0.37) * 0.012 * sw; let ey = 0, ep = 0;
    if (this.look) { const to = this.root.worldToLocal(this.look.clone()).sub(V(0, 1.6 * H + fl, 0).add(V(cp.x, 0, cp.z))), loc = to.applyQuaternion(chest.clone().invert()); const yw = Math.atan2(loc.x, loc.z), pt = -Math.atan2(loc.y, Math.hypot(loc.x, loc.z)), k = c.gaze[0] * clamp(2.6 - Math.abs(yw) * 1.35); const ny = clamp(yw, -1.1, 1.1) * k, np = clamp(pt, -0.5, 0.5) * k; hd[0] = hd[0] * (1 - k * 0.5) + np * 0.55; hd[1] = hd[1] * (1 - k * 0.8) + ny * 0.72; ey = clamp(yw - hd[1], -0.5, 0.5) * clamp(k * 1.5); ep = clamp(pt - hd[0], -0.3, 0.3) * clamp(k * 1.5); }
    q = chest.clone().multiply(euler([hd[0] * 0.4, hd[1] * 0.42, hd[2] * 0.4])); this.set('neck_01', q.clone().multiply(this.r.neck_01.q)); q = q.clone().multiply(euler([hd[0] * 0.6, hd[1] * 0.58, hd[2] * 0.6])); this.set('head', q.clone().multiply(this.r.head.q)); this.headQ = q;
    // arms
    for (const s of ['l', 'r']) {
      const L = s === 'l', k = L ? 'L' : 'R', m = L ? 1 : -1, R = this.rest[s], cl = c['clav' + k];
      const cq = chest.clone().multiply(euler([0, -m * cl[1], m * (cl[0] + br * 0.012 * amp)])); this.set('clavicle_' + s, cq.multiply(this.r['clavicle_' + s].q));
      const bob = V(drift * 0.006, br * 0.004 * amp + Math.sin(S * 0.7 + m) * 0.003, drift2 * 0.006).multiplyScalar(sw), goal = turn(at(c['hand' + k]).add(bob)), pole = turn(at(c['elbow' + k])); goal.y += fl; pole.y += fl;
      const fd = this.limb('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, R.u, R.f, R.up, R.fo, goal, pole);
      const aim = turn(V(...c['aim' + k]).normalize()), palm = turn(V(...c['palm' + k])), hq = basis(aim, palm, Q()).multiply(R.hand); // body-space rotation of the hand
      // share the wrist's twist with the forearm
      const fq = this.w['lowerarm_' + s].clone().multiply(this.r['lowerarm_' + s].q.clone().invert()), rel = fq.clone().invert().multiply(hq), ax = fd.clone().applyQuaternion(fq.clone().invert()), pr = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z; let tw = 2 * Math.atan2(pr, rel.w); if (tw > Math.PI) tw -= TAU; if (tw < -Math.PI) tw += TAU;
      this.set('lowerarm_' + s, Q().setFromAxisAngle(fd, clamp(tw, -2.4, 2.4) * 0.5).multiply(this.w['lowerarm_' + s])); this.put('hand_' + s); this.set('hand_' + s, hq.clone().multiply(this.r['hand_' + s].q));
      const cu = c['curl' + k], sd = c['spread' + k][0], id = { thumb: 0, index: 1, middle: 2, ring: 3, pinky: 4 }, fan = { thumb: 0.25, index: 0.17, middle: 0.02, ring: -0.12, pinky: -0.28 }, acc = {};
      for (const [nm, f] of Object.entries(R.fg)) { if (nm === 'fan') continue; const cv = clamp(cu[id[f.n]] + Math.sin(S * 0.9 + id[f.n]) * 0.018 * sw, -0.15, 1.1), am = f.n === 'thumb' ? [0.35, 0.55, 0.75][f.i - 1] : [1.35, 1.55, 1.0][f.i - 1]; let lq = Q().setFromAxisAngle(f.ax, cv * am); if (f.i === 1 && sd) lq = Q().setFromAxisAngle(R.fg.fan, m * fan[f.n] * sd).multiply(lq); const pq = f.i === 1 ? hq : acc[f.n]; acc[f.n] = pq.clone().multiply(lq); this.set(nm, acc[f.n].clone().multiply(this.r[nm].q)); }
      // legs
      const fo = c['foot' + k], ft = turn(V(fo[0] * H, this.ankle + fo[1] * H, fo[2] * H)), kp = turn(at(c['knee' + k])), fr = yaw.clone().multiply(euler([0, fo[4], 0])).multiply(euler([fo[3], 0, fo[5]])), yr = R.ball.clone(); ft.y += fl;
      if (fo[3] > 0) { const a = yr.clone().applyQuaternion(fr), b = yr.clone().applyQuaternion(yaw.clone().multiply(euler([0, fo[4], 0]))); ft.add(b).sub(a); } // roll up over the ball of the foot
      this.limb('thigh_' + s, 'calf_' + s, 'foot_' + s, R.t, R.s, R.th, R.ca, ft, kp); this.set('foot_' + s, fr.clone().multiply(this.r['foot_' + s].q));
      const tb = 'ball_' + s; if (this.b[tb]) { this.put(tb); this.set(tb, (fo[3] > 0 ? yaw.clone().multiply(euler([0, fo[4], 0])) : fr.clone()).multiply(this.r[tb].q)); }
    }
    // face
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.4 + Math.random() * 4.2; const bl = this.blink < 0 ? Math.sin(Math.PI * clamp(-this.blink / 0.16)) : 0;
    const F = this.face, G = this.faceGoal; for (const k of new Set([...Object.keys(F), ...Object.keys(G)])) F[k] = (F[k] || 0) + ((G[k] || 0) - (F[k] || 0)) * (1 - Math.exp(-dt * 7));
    for (const o of this.morphs) for (const [k, i] of Object.entries(o.morphTargetDictionary)) { let v = F[k] || 0; if (k === 'blinkL' || k === 'blinkR') v = Math.max(v + 0.15 * (1 - (F.wide || 0)), bl); if (k === 'open') v += Math.max(0, br) * 0.03 * this.effort; o.morphTargetInfluences[i] = v; }
    if (this.gaze) { this.dart -= dt; if (this.dart < 0) { this.dart = 0.5 + Math.random() * 2.2; this.eyeTo = [(Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.05]; } const k = 1 - Math.exp(-dt * 38); this.eye[0] += (ey + this.eyeTo[0] - this.eye[0]) * k; this.eye[1] += (ep + this.eyeTo[1] - this.eye[1]) * k; this.gaze.uGaze.value.set(this.eye[0], this.eye[1]); }
    // cloth and hair trail whatever the body just did
    const vel = V().subVectors(hip, this.hipWas).divideScalar(Math.max(dt, 1e-3)); this.hipWas.copy(hip); this.swing.lerp(vel.multiplyScalar(-0.09).clampLength(0, 0.25), 1 - Math.exp(-dt * 5)); for (const u of this.soft) { u.uSwing.value.copy(this.swing); u.uWind.value.copy(this.wind || V()); u.uGust.value = this.gust || 0.15; }
  }
  // World-space position of a joint, for lights, cameras and effects
  at(n, out = V()) { return out.copy(this.p[n]).applyMatrix4(this.root.matrixWorld); }
  palm(s, d = 0.09, out = V()) { const r = this.rest[s], q = this.w['hand_' + s].clone().multiply(this.r['hand_' + s].q.clone().invert()); return out.copy(r.aim).multiplyScalar(0.085).addScaledVector(r.palm, d).applyQuaternion(q).add(this.p['hand_' + s]).applyMatrix4(this.root.matrixWorld); }
}

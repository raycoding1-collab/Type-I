// A performer: takes a pose written in metres and plain directions, and acts it out with weight, breath and attention.
// Space is the performer's own: +z forward, +x their left, floor at 0, written for someone 1.7 m tall and scaled to fit.
import * as THREE from 'three';
import { ink, outline } from './ink.js';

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

// Seconds each part waits before it answers a new pose: the hips decide, the hands hear about it last
const LAG = { hip: 0, hipR: 0, foot: 0, knee: 0, lift: 0, yaw: 0, spine: 0.035, chest: 0.065, gaze: 0, head: 0.09, clav: 0.07, elbow: 0.085, hand: 0.1, aim: 0.14, palm: 0.15, curl: 0.18, spread: 0.18 };
// How quickly each part of a face moves: [Hz, damping]. Lids are quick, brows follow, the mouth takes its time
const MUG = { blinkL: [7, 1], blinkR: [7, 1], wide: [5, 0.9], squint: [3.2, 0.9], browDown: [2.9, 0.8], browIn: [2.5, 0.85], browUpL: [3.1, 0.75], browUpR: [2.7, 0.75], sneer: [2.6, 0.85], open: [3, 0.85], smile: [1.7, 0.9], press: [2.1, 0.9], frown: [1.7, 0.9], pucker: [2, 0.9] };
const part = (k) => k.replace(/[LR]$/, '');

const basis = (d, p, out) => { // right-handed frame: y along d, z towards p
  const y = d.clone().normalize(), z = p.clone().addScaledVector(y, -p.dot(y)); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x).cross(y); z.normalize(); const x = V().crossVectors(y, z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
const euler = (a) => Q().setFromEuler(new THREE.Euler(a[0], a[1], a[2], 'YXZ'));

export class Actor {
  constructor(gltf, spec) {
    this.spec = spec; this.root = new THREE.Group(); this.root.add(gltf.scene); this.b = {}; this.meshes = []; this.soft = [];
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
    this.swing = V(); this.hipWas = V(); this.look = null; this.late = []; this.score = null; this.glance = [0, 0]; this.glanceH = [0, 0]; this.faceV = {}; this.alive = 1; this.pose(spec.poses.idle, true);
  }
  dress(o) {
    o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.name + o.material.name;
    // where a vertex sat in the rest pose, undoing the file's compression
    const D = new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]), e = D.elements; const deq = new THREE.Vector4(e[12], e[13], e[14], e[0]);
    const K = this.spec.ink, face = o.geometry.attributes.uv && /face/.test(n), soft = this.airs ||= this.softness(K.soft), mt = ink({ deq, soft, face: face ? K.face : null }); o.material = mt; if (face) { this.mug = mt.userData.u; this.gaze = { uGaze: { value: new THREE.Vector2() } }; }
    const l = new THREE.SkinnedMesh(o.geometry, outline({ deq, soft, face: face ? mt.userData.u.uOpen : null })); l.bind(o.skeleton, o.bindMatrix); l.frustumCulled = false; l.castShadow = l.receiveShadow = false; l.name = 'pen_' + o.name; o.parent.add(l); l.position.copy(o.position); l.quaternion.copy(o.quaternion); l.scale.copy(o.scale); this.meshes.push(o, l);
  }
  softness(s) { const u = { uSoft: { value: new THREE.Vector4(...(s || [0, 0, 0, 0])) }, uWind: { value: V() }, uSwing: { value: V() }, uGust: { value: 0 } }; this.soft.push(u); return u; }

  pose(p, snap = false, feel = 1) { this.nudge({ ...REST, ...(this.base || {}), ...p }, feel, snap); if (snap) { this.late.length = 0; for (const k in REST) { this.cur[k] = this.goal[k].slice(); this.vel[k] = this.goal[k].map(() => 0); } } }
  // Change only the parts named and leave the rest of the body where it was heading
  nudge(p, feel = 1, snap = false) { this.stiff = feel; for (const k in p) { if (!(k in REST)) continue; this.late = this.late.filter((l) => l.k !== k); const w = snap ? 0 : (LAG[part(k)] ?? LAG[k] ?? 0) / Math.max(0.6, feel); if (w) this.late.push({ k, v: p[k], w }); else this.goal[k] = p[k]; } }
  feel(face, snap) { this.faceGoal = { ...face }; if (snap) { this.face = { ...face }; this.faceV = {}; } }
  // A short performance. Each beat may change the face, part of the body, where the eyes go, how hard the breath is, or blink
  act(beats) { this.score = beats ? { t: 0, n: 0, beats } : null; this.breathTo = undefined; if (!beats) this.glance = [0, 0]; }
  cue(dt) { const s = this.score; if (!s) return; s.t += dt; while (s.n < s.beats.length && s.t >= s.beats[s.n].at) { const b = s.beats[s.n++]; if (b.face) this.feel(b.face); if (b.nudge) this.nudge(b.nudge, b.stiff || 1); if (b.look) this.glance = b.look; if (b.breath !== undefined) this.breathTo = b.breath; if (b.blink) this.blink = 0; } }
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
    this.cue(dt); for (let i = this.late.length; i--;) { const l = this.late[i]; if ((l.w -= dt) <= 0) { this.goal[l.k] = l.v; this.late.splice(i, 1); } }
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
    const hd = c.head.slice(); hd[0] += br * 0.008 * amp + drift2 * 0.016 * sw; hd[1] += drift * 0.03 * sw; hd[2] += Math.sin(S * 0.37) * 0.012 * sw; let ey = 0, ep = 0; const gl = this.glance, gh = this.glanceH; for (let i = 0; i < 2; i++) gh[i] += (gl[i] - gh[i]) * (1 - Math.exp(-dt * 4.2));
    if (this.look) { const to = this.root.worldToLocal(this.look.clone()).sub(V(0, 1.6 * H + fl, 0).add(V(cp.x, 0, cp.z))), loc = to.applyQuaternion(chest.clone().invert()); const yw = Math.atan2(loc.x, loc.z), pt = -Math.atan2(loc.y, Math.hypot(loc.x, loc.z)), k = c.gaze[0] * clamp(2.6 - Math.abs(yw) * 1.35); const ny = clamp(yw, -1.1, 1.1) * k, np = clamp(pt, -0.5, 0.5) * k; hd[0] = hd[0] * (1 - k * 0.5) + np * 0.55; hd[1] = hd[1] * (1 - k * 0.8) + ny * 0.72; hd[0] += gh[1] * 0.6; hd[1] += gh[0] * 0.62; ey = clamp((yw + gl[0] - hd[1]) * clamp(k * 1.5), -0.5, 0.5); ep = clamp((pt + gl[1] - hd[0]) * clamp(k * 1.5), -0.3, 0.3); }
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
    this.blink -= dt; if (this.blink < -0.23) this.blink = 1.2 + Math.random() * 3.6; const bk = -this.blink / 0.23, bl = this.blink < 0 ? (bk < 0.32 ? Math.sin(bk / 0.32 * 1.571) : Math.pow(Math.cos(clamp((bk - 0.32) / 0.68) * 1.571), 1.4)) : 0;
    const F = this.face, G = this.faceGoal, W = this.faceV, fn = Math.max(1, Math.ceil(dt / 0.012)), fh = dt / fn; for (const k in MUG) { const [hz, z] = MUG[k], w = TAU * hz, to = G[k] || 0; let x = F[k] || 0, v = W[k] || 0; for (let i = 0; i < fn; i++) { v += (w * w * (to - x) - 2 * z * w * v) * fh; x += v * fh; } F[k] = x; W[k] = v; }
    // no muscle in a living face is ever quite still
    const tw = (a, b) => (Math.sin(S * a + b) + Math.sin(S * a * 1.618 + b * 2.3) + Math.sin(S * a * 2.71 + b * 0.7) * 0.5) * 0.4 * this.alive, jit = { browDown: tw(1.9, 0) * 0.07, browIn: tw(1.3, 4) * 0.06, squint: tw(1.6, 2) * 0.08, press: Math.max(0, tw(0.9, 5)) * 0.12, smile: tw(0.7, 1) * 0.05, sneer: Math.max(0, tw(1.1, 3) - 0.3) * 0.12, browUpL: Math.max(0, tw(0.8, 6)) * 0.08, browUpR: Math.max(0, tw(0.9, 8)) * 0.08 };
    if (this.mug) { const U = this.mug, v = (k) => (F[k] || 0) + (jit[k] || 0), lid = (k) => clamp(Math.max((F[k] || 0) + Math.max(0, ep) * 0.35, bl)); U.uBlinkL.value = lid('blinkL'); U.uBlinkR.value = lid('blinkR'); for (const [u, k] of [['uSquint', 'squint'], ['uWide', 'wide'], ['uDown', 'browDown'], ['uIn', 'browIn'], ['uUpL', 'browUpL'], ['uUpR', 'browUpR'], ['uSmile', 'smile'], ['uFrown', 'frown'], ['uPress', 'press'], ['uPucker', 'pucker'], ['uSneer', 'sneer']]) U[u].value = clamp(v(k), 0, 1.2); U.uOpen.value = clamp(v('open') + Math.max(0, -br) * 0.12 * Math.max(0, this.effort - 0.5)); U.uLook.value.set(clamp(this.eye[0] / 0.5, -1, 1) * 0.5, clamp(-this.eye[1] / 0.3, -1, 1) * 0.3); }
    if (this.gaze) { this.dart -= dt; if (this.dart < 0) { this.dart = 0.5 + Math.random() * 2.2; this.eyeTo = [(Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.05]; } const k = 1 - Math.exp(-dt * 38); this.eye[0] += (ey + this.eyeTo[0] - this.eye[0]) * k; this.eye[1] += (ep + this.eyeTo[1] - this.eye[1]) * k; this.gaze.uGaze.value.set(this.eye[0], this.eye[1]); }
    // cloth and hair trail whatever the body just did
    const vel = V().subVectors(hip, this.hipWas).divideScalar(Math.max(dt, 1e-3)); this.hipWas.copy(hip); this.swing.lerp(vel.multiplyScalar(-0.09).clampLength(0, 0.25), 1 - Math.exp(-dt * 5)); for (const u of this.soft) { u.uSwing.value.copy(this.swing); u.uWind.value.copy(this.wind || V()); u.uGust.value = this.gust || 0.15; }
  }
  // World-space position of a joint, for lights, cameras and effects
  at(n, out = V()) { return out.copy(this.p[n]).applyMatrix4(this.root.matrixWorld); }
  palm(s, d = 0.09, out = V()) { const r = this.rest[s], q = this.w['hand_' + s].clone().multiply(this.r['hand_' + s].q.clone().invert()); return out.copy(r.aim).multiplyScalar(0.085).addScaledVector(r.palm, d).applyQuaternion(q).add(this.p['hand_' + s]).applyMatrix4(this.root.matrixWorld); }
}

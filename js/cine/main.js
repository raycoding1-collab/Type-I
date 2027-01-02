import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { FIGHTERS, ORDER, SEAT } from './fighters.js';
import { Actor } from './actor.js';
import { Hall, seatPos, seatAngle } from './hall.js';
import { Aura, rt } from './aura.js';
import { Lens } from './lens.js';
import { POWERS, Puffs, Sparks } from './powers.js';
import { HEROES, WANDER, CAST } from './director.js';
import { shared } from './matter.js';
import { Sound } from '../sound.js';
import { UI } from './ui.js';

const $ = (s) => document.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), out3 = (t) => 1 - Math.pow(1 - t, 3);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), calm = matchMedia('(prefers-reduced-motion: reduce)'), q = new URLSearchParams(location.search);
const canvas = $('#stage'); let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('keep') }); } catch (e) { new UI().fail(); throw e; }
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
const cam = new THREE.PerspectiveCamera(31, 1, 0.08, 60), ui = new UI(), sound = new Sound(), actors = [], powers = [], jobs = [];
let hall, aura, lens, mirror, puffs, sparks, env, tier, size = {};

// ------------------------------------------------------------ quality: start from a guess, then listen to the frame rate
// px: pixels rendered, out: pixels shown after super-resolution
const TIERS = [{ px: 0.62e6, out: 0.62e6, s: 0, mir: 0, dof: 0, au: 0.6, sh: 1024, crowd: 0, weave: 0, ao: 0 }, { px: 1.05e6, out: 2.1e6, s: 2, mir: 0.33, dof: 1, au: 0.75, sh: 1024, crowd: 0, weave: 1, ao: 0 }, { px: 2.1e6, out: 4.2e6, s: 4, mir: 0.45, dof: 1, au: 1, sh: 2048, crowd: 1, weave: 1, ao: 1 }, { px: 3.9e6, out: 8.3e6, s: 4, mir: 0.5, dof: 1, au: 1.25, sh: 4096, crowd: 1, weave: 1, ao: 1 }];
const guess = () => { if (q.has('q')) return +q.get('q'); const g = r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|software/i.test(n)) return 0; if (matchMedia('(pointer: coarse)').matches || /Intel(?!.*Arc)/i.test(n)) return 1; return /RTX|RX [67]|Apple M[2-9]|Apple M1 (Pro|Max)/i.test(n) ? 3 : 2; };
function fit() {
  const w = innerWidth, h = innerHeight, T = TIERS[tier], dpr = Math.min(devicePixelRatio || 1, 3), d = Math.min(dpr, Math.sqrt(T.out / (w * h))), ss = +q.get('ss') || 0, di = ss || Math.min(d, Math.sqrt(T.px / (w * h))); r.setPixelRatio(1); r.setSize(Math.round(w * d), Math.round(h * d), false); const W = Math.round(w * di), H = Math.round(h * di); lens.weave = !!T.weave; lens.shade = !!T.ao; lens.size(W, H, T.s, r.domElement.width, r.domElement.height); lens.dof = !!T.dof;
  mirror?.dispose(); mirror = T.mir ? rt(Math.max(64, Math.round(W * T.mir)), Math.max(64, Math.round(H * T.mir)), { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null; hall.u.tMirror.value = mirror?.texture || null; hall.u.uMirror.value = mirror ? 1 : 0;
  if (hall.key.shadow.mapSize.x !== T.sh) { hall.key.shadow.mapSize.set(T.sh, T.sh); hall.key.shadow.map?.dispose(); hall.key.shadow.map = null; } size = { w, h, wide: w / h > 1.05 && w >= 900 }; cam.aspect = w / h; sparks.u.uPx.value = hall.dustU.uPx.value = H * 1.6; actors.forEach((a, i) => a && (a.root.visible = T.crowd || i === S.i));
}

// ------------------------------------------------------------ loading
const tex = new THREE.TextureLoader(), T3 = (n) => Promise.all(['color', 'normal', 'arh'].map((k) => tex.loadAsync(`./assets/hall/${n}-${k}.webp`).then(slim))).then(([c, n2, o]) => { c.colorSpace = THREE.SRGBColorSpace; return { c, n: n2, o }; });
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); let got = 0; const tick = (n = 1, why) => { got += n; ui.loading(Math.min(1, got / 7), why); };
// Phones get skin at half size: nobody can see the difference there, and it saves about 100 MB
const phone = matchMedia('(pointer: coarse)').matches; const slim = (t) => { if (!phone || !t || !(t.image?.width > 1024)) return t; const c = document.createElement('canvas'), k = 1024 / t.image.width; c.width = 1024; c.height = Math.round(t.image.height * k); c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image.close?.(); t.source = new THREE.Source(c); t.needsUpdate = true; return t; };
const lean = (g) => { const done = new Set(); g.scene.traverse((o) => { for (const t of [o.material?.map, o.material?.normalMap]) if (t && !done.has(t)) { done.add(t); slim(t); } }); };
const need = (i) => jobs[i] ||= gltf.loadAsync(`./assets/cast/${FIGHTERS[i].who}.glb`).then(async (g) => {
  lean(g); const f = FIGHTERS[i], a = new Actor(g, f), p = new POWERS[i](ctx(i, a)); a.root.position.copy(seatPos(i)); a.root.rotation.y = seatAngle(i); a.gust = f.gust; a.wind = V(...f.wind); a.meshes.forEach((m) => { m.userData.cs = m.castShadow; m.castShadow = i === S.seat; }); a.root.updateMatrixWorld(true); a.update(0.016, 1); hall.scene.add(a.root, p.group); p.group.visible = false; actors[i] = a; powers[i] = p; p.x.actor = a; a.root.visible = TIERS[tier].crowd || i === S.i || S.i < 0; try { await r.compileAsync(hall.scene, cam); } catch { /* compiled on first use instead */ } ui.ready(i); return a; });
const ctx = (i, actor) => ({ f: FIGHTERS[i], hall, puffs, sparks, lens, env, cam, actor, charge: 0, dim: 0, fxK: 0, fxAt: V(), fxCol: null, get t() { return S.t; }, flash: (k) => { S.flash = Math.max(S.flash, calm.matches ? k * 0.25 : k); }, shake: (k) => { S.shake = Math.max(S.shake, calm.matches ? 0 : k); }, click: (n) => sound.click?.(n) });

// ------------------------------------------------------------ state
const S = { i: -1, from: -1, t: 0, go: -1, cast: -1, k: 0.6, charge: 0, hold: false, beat: 0, flash: 0, shake: 0, slow: 1, slowTo: [1, 0], idle: 0, real: 0, rig: null, auraTo: 1, dim: 0, film: null, bars: 0, seat: -1, hush: 0, drag: [0, 0], dragTo: [0, 0], zoom: 1, zoomTo: 1, focus: 4, wander: 0, wt: 0 };
const C = { p: V(0, 2, 12), l: V(0, 1.4, 0), fov: 36, roll: 0, f: 'head' }, from = { p: V(), l: V(), fov: 36 }; let shot = null, shotTo = null, shotT = 0, shotLen = 1;

const A = () => actors[S.i], F = () => FIGHTERS[S.i];
function place(s, i, o = {}) { // a shot, as a point in the hall
  const a = actors[i], h = a ? a.h : 1, up = a && S.cast < 0 ? a.cur.lift[0] * h : 0, u = S.cast >= 0 || S.film ? 0.35 : 1, az = s.az + S.drag[0], portrait = clamp((1.15 - cam.aspect) / 0.7), d = s.d * mix(1, s.near ? 1.25 : 1.5, portrait) * mix(1, S.zoom, u) * (size.wide || s.near || S.cast >= 0 || S.film ? 1 : Math.max(1, 0.5 / (ui.room || 1))), el = S.drag[1] * d, b = seatPos(i), ang = seatAngle(i) + az;
  o.p = V(Math.sin(ang) * d, Math.max(0.16, s.y * h + up * 0.5 + el), Math.cos(ang) * d).add(b); const rc = Math.hypot(o.p.x, o.p.z); if (rc < 2.35) { o.p.x *= 2.35 / rc; o.p.z *= 2.35 / rc; } const side = s.tx || 0; o.l = V(Math.cos(ang) * side, s.ty * h + up * 0.95, -Math.sin(ang) * side).add(b); if (a && s.tr) { const d2 = a.at('head').clone().sub(V(b.x, 1.57 * h, b.z)).multiplyScalar(s.tr); o.l.add(d2); o.p.addScaledVector(d2, 0.72); o.p.y = Math.max(0.16, o.p.y); } o.fov = s.fov; o.roll = s.roll; o.f = s.f; return o;
}
const blend = (a, b, k) => { const o = {}; for (const n of ['az', 'y', 'd', 'ty', 'fov', 'roll', 'tx', 'tr']) o[n] = mix(a[n] || 0, b[n] || 0, k); o.f = b.f; o.near = b.near; return o; };
const hero = (i) => HEROES[i];

// ------------------------------------------------------------ what you can do
async function go(i, hurry) {
  if (i === S.i && S.go < 0 && S.cast < 0) return cast(0.6); if (i === S.i) return; S.want = i; ui.pick(i, !actors[i]); if (!actors[i]) { try { await need(i); } catch { jobs[i] = null; if (S.want === i) { S.want = S.i; if (S.film) film(false); ui.pick(S.i, false); ui.lost(i); } return; } if (S.want !== i) return; }
  S.from = S.i; S.i = i; S.go = 0; S.len = S.from < 0 ? 3.6 : calm.matches ? 0.9 : 2.2; S.cast = -1; S.hold = false; S.charge = 0; S.slow = 1; S.idle = 0; S.wander = 0; S.wt = 0; S.arrived = false; S.dragTo = [0, 0]; S.zoomTo = 1; from.p.copy(C.p); from.l.copy(C.l); from.fov = C.fov; shot = shotTo = null; if (S.from >= 0) { const o = actors[S.from]; o.pose(o.spec.poses.idle, false, 0.6); o.feel(o.spec.face); powers[S.from].x.charge = 0; powers[S.from].x.dim = 0; }
  actors[i].root.visible = true; actors[i].pose(F().poses.gather, S.from < 0, 1); ui.show(i); sound.drone(i); sound.gather(); history.replaceState(null, '', `#${F().id}`);
}
function cast(k = 0.6) { if (S.go >= 0 && S.go < S.len * 0.8 || S.cast >= 0 || S.i < 0) return; S.cast = 0; S.beat = 0; S.k = clamp(k, 0.5, 1.2); S.hold = false; S.wander = 0; S.idle = 0; ui.cast(true); sound.gather(); }
function hold(on) { if (on) { if (S.cast >= 0 || S.i < 0 || (S.go >= 0 && S.go < S.len * 0.85)) return; S.hold = true; S.idle = 0; } else if (S.hold) { S.hold = false; cast(0.5 + S.charge * 0.7); } }
function film(on) { if (!!S.film === on) return; S.film = on ? { n: -1, t: 99 } : null; ui.film(on); S.idle = 0; if (!on) ui.chapter(-1, 0); }

// ------------------------------------------------------------ one frame
function direct(dt, raw) {
  const a = A(), f = F(), P = powers[S.i]; if (!a) return;
  if (S.film) { const m = S.film; m.t += raw; const busy = S.cast >= 0 || S.go >= 0; if (m.n < 0 || (m.cast && !busy && m.t > m.end)) { m.n++; m.cast = false; if (m.n >= 6) { film(false); } else { m.t = 0; if (ORDER[m.n] !== S.i) go(ORDER[m.n]); } } else if (!m.cast && !busy && m.t > 4.4) { m.cast = true; cast(1); m.end = m.t + CAST[S.i].len + 1.1; } if (S.film) ui.chapter(m.n, clamp(m.t / (CAST[S.i].len + 5.5))); }
  if (S.hold) S.charge = Math.min(1, S.charge + raw / 1.7); else if (S.cast < 0) S.charge = Math.max(0, S.charge - raw * 2.5); P.x.charge += (S.charge * (S.cast < 0 ? 1 : 0) - P.x.charge) * (1 - Math.exp(-dt * 8)); a.effort += ((S.hold ? 1 : S.cast >= 0 ? 0.8 : 0.1) - a.effort) * (1 - Math.exp(-dt * 4));
  if (S.hold) { S.shake = Math.max(S.shake, calm.matches ? 0 : S.charge * 0.07); a.pose({ ...f.poses.idle, ...soften(f.poses.idle, f.poses.gather, S.charge * 0.35) }, false, 1); a.feel({ ...f.face, browDown: (f.face.browDown || 0) + S.charge * 0.5, squint: (f.face.squint || 0) + S.charge * 0.3 }); }
  // travelling between seats: an arc around the hall, past the others
  if (S.go >= 0) { S.go += raw; const k = clamp(S.go / S.len), e = ease(k); const end = place(blend(hero(S.i), { ...hero(S.i), d: hero(S.i).d * 1.06 }, 1 - out3(clamp((S.go - S.len * 0.7) / 2))), S.i), ca = (v) => [Math.atan2(v.x, v.z), Math.hypot(v.x, v.z), v.y]; const [a0, r0, y0] = ca(from.p), [a1, r1, y1] = ca(end.p); let da = a1 - a0; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2; const ang = a0 + da * e, hop = Math.sin(Math.PI * e) * Math.min(1, Math.abs(da)), rad = mix(r0, r1, e) + hop * 0.35; C.p.set(Math.sin(ang) * rad, mix(y0, y1, e) + hop * 0.55, Math.cos(ang) * rad); const le = ease(clamp(k * 1.06)); const [b0, q0, h0] = ca(from.l), [b1, q1, h1] = ca(end.l); let db = b1 - b0; db -= Math.round(db / (Math.PI * 2)) * Math.PI * 2; if (q0 < 0.5) C.l.lerpVectors(from.l, end.l, le); else { const lb = b0 + db * le, lr = mix(q0, q1, le); C.l.set(Math.sin(lb) * lr, mix(h0, h1, le), Math.cos(lb) * lr); } C.fov = mix(from.fov, end.fov, e) + hop * 9; C.roll = Math.sign(da) * hop * 0.035; C.f = 'head';
    if (!S.arrived && k > 0.62) { S.arrived = true; a.pose(f.poses.idle, false, 1.5); a.feel(f.face); aura.burst = 1; S.flash = Math.max(S.flash, calm.matches ? 0.05 : 0.16); S.shake = calm.matches ? 0 : 0.35; sound.burst(); ui.arrive(S.i); const b = a.root.position; for (let n = 0; n < 14; n++) { const t = n / 14 * 6.283; puffs.add(V(b.x + Math.sin(t) * 0.5, 0.08, b.z + Math.cos(t) * 0.5), V(Math.sin(t) * 2.2, 0.15, Math.cos(t) * 2.2), S.t); } hall.u.uWave.value.set(b.x, b.z, 0, 0.3); sparks.burst(a.at('spine_02'), 40, 1.6, S.t); }
    if (k >= 1) { S.go = -1; shot = hero(S.i); shotTo = null; S.wt = 0; S.wander = 0; } return; }
  // the ability, beat by beat
  if (S.cast >= 0) { const D = CAST[S.i]; S.cast += dt; while (S.beat < D.beats.length && S.cast >= D.beats[S.beat].at) { const b = D.beats[S.beat++]; if (b.pose) a.pose(f.poses[b.pose], false, b.stiff || 1); if (b.face) a.feel(b.face); if (b.shot) { shot = b.shot; S.cut = true; } else if (b.to && shotTo) shot = blend(shot, shotTo, ease(clamp(shotT / shotLen))); if (b.to) { shotTo = b.to; shotT = 0; shotLen = b.over || 2; } if (b.aura) S.auraTo = b.aura; if (b.burst) aura.burst = Math.max(aura.burst, b.burst * (0.6 + S.k * 0.5)); if (b.act) { P.strike?.(S.k); sound.release(S.i); } if (b.slow && !calm.matches) S.slowTo = [b.slow[0], b.slow[1]]; } if (S.cast >= D.len) { S.cast = -1; S.auraTo = 1; a.pose(f.poses.idle, false, 0.7); a.feel(f.face); ui.cast(false); shot = blend(shot, shotTo || shot, 1); shotTo = hero(S.i); shotT = 0; shotLen = 2.6; S.wt = 0; S.idle = 0; } }
  else { S.idle += raw; S.wt += raw; if (S.idle > 9 && !S.hold && !S.film && !calm.matches && !shotTo) { const w = WANDER[S.wander % WANDER.length]; if (S.wt > w[1]) { S.wander++; const n = WANDER[S.wander % WANDER.length][0]; shotTo = S.wander % WANDER.length ? n : hero(S.i); shotT = 0; shotLen = 5.5; S.wt = 0; } } else if (S.idle < 0.2 && S.wander) { S.wander = 0; shotTo = hero(S.i); shotT = 0; shotLen = 1.8; } }
  let s = shot || hero(S.i); if (shotTo) { shotT += S.cast >= 0 ? dt : raw; const k = clamp(shotT / shotLen); s = blend(s, shotTo, S.cast >= 0 ? k * (2 - k) : ease(k)); if (k >= 1 && S.cast < 0) { shot = shotTo; shotTo = null; } } const g = place(s, S.i); g.p.lerp(g.l, S.charge * 0.16); const w = S.cut ? 1 : 1 - Math.exp(-raw * (S.cast >= 0 ? 14 : 5)); C.p.lerp(g.p, w); C.l.lerp(g.l, w); C.fov += (g.fov - S.charge * 2 - C.fov) * w; C.roll += (g.roll - C.roll) * w; C.f = g.f;
}
const soften = (p, g, k) => { const o = {}; for (const n of ['hip', 'hipR', 'spine', 'head', 'clavL', 'clavR', 'handL', 'handR']) if (g[n]) { const b = p[n] || g[n].map(() => 0); o[n] = b.map((v, i) => mix(v, g[n][i], k)); } return o; };

const look = V(), tmp = V(), mc = new THREE.PerspectiveCamera(); mc.matrixAutoUpdate = false; let crowd = 0;
function frame(raw) {
  S.slowTo[1] -= raw; const want = S.slowTo[1] > 0 ? S.slowTo[0] : 1; S.slow += (want - S.slow) * (1 - Math.exp(-raw * (want < S.slow ? 22 : 5))); const dt = raw * S.slow; S.t += dt; shared.uTime.value = S.t; puffs.u.uT.value = sparks.u.uT.value = S.t; r.info.reset();
  S.cut = false; direct(dt, raw); S.rig?.(C, S); const a = A(), f = F(); if (!a) return; // S.rig lets a recorder fly the camera
  const e = (k) => 1 - Math.exp(-raw * k);
  S.drag[0] += (S.dragTo[0] - S.drag[0]) * e(7); S.drag[1] += (S.dragTo[1] - S.drag[1]) * e(7); S.zoom += (S.zoomTo - S.zoom) * e(7);
  // which seat owns the light and the aura right now
  const travel = S.go >= 0 ? S.go / S.len : 1, seat = S.from >= 0 && travel < 0.42 ? S.from : S.i, sa = actors[seat], sf = FIGHTERS[seat]; if (seat !== S.seat) { S.seat = seat; aura.clear(r); aura.tint(sf, 1); actors.forEach((x, i) => x?.meshes.forEach((m) => { m.castShadow = m.userData.cs && i === seat; i === seat ? m.layers.enable(2) : m.layers.disable(2); })); hall.choose(seat); puffs.u.uCol.value.set('#57534f'); if (!TIERS[tier].crowd) actors.forEach((x, i) => { if (x) x.root.visible = i === seat || (i === S.i && travel < 1); }); }
  const gate = S.go >= 0 ? (seat === S.i ? clamp((travel - 0.55) / 0.2) : clamp(1 - travel / 0.34)) : 1, pw = gate * (S.auraTo * (S.cast >= 0 ? 0.75 + S.k * 0.3 : 1) + S.charge * 1.5) * 0.62; aura.power += (pw - aura.power) * e(seat === S.i ? 5 : 9);
  // performers
  crowd = (crowd + 1) % 3; actors.forEach((x, i) => { if (!x || (!x.root.visible && i !== seat)) return; const on = i === seat || i === S.i; if (!on && i % 3 !== crowd) return; x.look = on || S.rig ? look.copy(C.p) : null; x.gust = FIGHTERS[i].gust * (on ? 0.4 + aura.power * 0.9 + aura.burst * 2 : 0.25); x.update(on ? dt : raw * 3, S.t); });
  powers.forEach((p, i) => { if (!p) return; const to = i === S.i && (S.go < 0 || travel > 0.6) ? 1 : 0; p.on = (p.on || 0) + (to - (p.on || 0)) * e(to ? 4 : 7); if (p.on < 0.01 && !to) { if (p.group.visible) { p.group.visible = false; p.first = true; if (i === 5) { lens.pHole.u.amt.value = 0; hall.dim.value = 1; hall.dustU.uPull.value.w = 0; } } return; } p.group.visible = true; p.update(dt, S.t, clamp(p.on), i === S.i ? S.cast : -1, S.k); });
  // light follows the fighter
  const b = sa.root.position, ya = sa.root.rotation.y, L = hall, P = powers[seat], at = (x, y, z) => tmp.set(x, y, z).applyAxisAngle(UP, ya).add(b), fl = 1 + 0.1 * Math.sin(S.t * 13) * Math.sin(S.t * 7.3), gk = clamp(gate); S.dim += ((P.x.dim || 0) * gk - S.dim) * e(4); const lit = gk * (1 - S.dim * 0.72), col = new THREE.Color(sf.color);
  const cu = seat === 5 ? 1.15 : 1; L.key.position.copy(at(-2.3, 3.0 * sa.h, 3.1)); L.key.target.position.copy(at(0, 1.0 * sa.h * cu, 0)); L.key.intensity = 150 * lit; L.rim.position.copy(at(2.1, 2.6, -2.3)); L.rim.target.position.copy(at(0, 1.25 * sa.h, 0)); L.rim.intensity = 170 * lit; L.rim.color.set('#9dbfff').lerp(col, 0.25 + 0.25 * aura.power); L.moon.intensity = 2600 * (1 - S.dim * 0.85);
  L.glow.color.copy(col); L.glow.position.copy(at(-0.25, (0.5 + 0.8 * clamp((2.6 - C.p.distanceTo(C.l)) / 1.2)) * sa.h + sa.cur.lift[0], -0.75)); L.glow.intensity = (2.2 * aura.power * fl + aura.burst * 9) * gk * (1 - 0.75 * clamp((2.6 - C.p.distanceTo(C.l)) / 1.2)); L.fx.color.set(P.x.fxCol || sf.color); L.fx.position.copy(P.x.fxAt); L.fx.intensity = 5 * (P.x.fxK || 0) * (P.on || 0); L.lit.uLP.value.copy(L.glow.position); L.lit.uLC.value.copy(col).multiplyScalar(aura.power * 1.1 + aura.burst * 2); L.u.uPower.value = aura.power * 0.55 + aura.burst + S.charge; shared.uAura.value.copy(col); shared.uAuraPow.value = 0.15 * aura.power + 0.5 * aura.burst; L.update(raw, col); L.u.uWarm.value = 11 * (1 - S.dim * 0.8); aura.tint(sf, e(6)); sparks.u.uC.value.copy(col); aura.look.gain.value = mix(0.4, 0.92, clamp((C.p.distanceTo(C.l) - 1.1) / 2.4)); aura.look.void1.value = seat === 5 ? 0.45 : 0;
  // camera: hand-held, never quite still
  S.shake *= Math.exp(-raw * 3.6); S.real += raw; const t = S.real, sh = S.shake * 0.07, j = (k) => Math.sin(t * k) * 0.6 + Math.sin(t * k * 1.73 + k) * 0.4, hh = calm.matches ? 0 : 0.0032 * C.p.distanceTo(C.l); cam.position.copy(C.p).add(tmp.set(j(0.61) * hh + j(31) * sh, j(0.83) * hh * 0.8 + j(37) * sh, j(0.47) * hh + j(29) * sh)); cam.up.set(Math.sin(C.roll), Math.cos(C.roll), 0).applyAxisAngle(UP, Math.atan2(cam.position.x - C.l.x, cam.position.z - C.l.z)); tmp.copy(C.l).add(V(j(0.37) * hh * 0.7 + j(41) * sh * 0.5, j(0.53) * hh * 0.6 + j(43) * sh * 0.5, 0)); cam.lookAt(tmp); cam.fov = C.fov;
  const cin = S.cast >= 0 || S.film ? 1 : 0; S.hush += (cin - S.hush) * e(3.5); const oy = size.wide ? mix(0.035, 0, S.hush) : mix(ui.lift, 0.03, S.hush * (S.film ? 1 : 0.55)); cam.setViewOffset(size.w, size.h, size.wide ? -0.062 * size.w * (1 - S.hush) : ui.room === 1 ? 0.04 * size.w * (1 - S.hush) : 0, oy * size.h, size.w, size.h); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); lens.jitter(cam);
  let fo = typeof C.f === 'number' ? C.f : cam.position.distanceTo(C.f === 'fx' ? P.x.fxAt : sa.at(C.f === 'hand_r' ? 'hand_r' : 'head')) - (C.f === 'fx' || C.f === 'hand_r' ? 0 : 0.085 * sa.h); // the near eye, not the middle of the skull
  if (S.go >= 0) fo = mix(S.focus, cam.position.distanceTo(C.l), 0.2); S.focus = S.cut ? fo : S.focus + (fo - S.focus) * e(6); lens.S.focus.value = S.focus; lens.S.aper.value = clamp(1.15 - S.focus * 0.07, 0.5, 1.1) * (S.stop ?? 1); if (S.cut) { lens.was.copy(lens.vp); lens.cut = true; }
  draw(raw, dt, sa, sf);
}
function draw(raw, dt, sa, sf) {
  const s = hall.scene; aura.aim(tmp.copy(sa.root.position).setY(sa.cur.lift[0] * sa.h * 0.8), cam, Math.max(1, sa.h)); aura.group.visible = false; aura.snap(r, s); aura.step(r, dt, S.t); aura.group.visible = true; r.setClearColor(0, 1); if (S.quiet) { lens.was.copy(lens.vp); S.flash *= Math.exp(-raw * 5.5); return; }
  const shadows = r.shadowMap.autoUpdate; if (mirror) { // the wet floor: a second camera under the ground, looking up
    const m = mc, p = cam.position, d = V(0, 0, -1).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); m.position.set(p.x, -p.y, p.z); m.up.set(u.x, -u.y, u.z); m.lookAt(tmp.set(p.x + d.x, -(p.y + d.y), p.z + d.z)); m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrix.elements[8] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.matrixWorldAutoUpdate = false; hall.u.uMM.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    const hide = [hall.ground, hall.haze, hall.shaft, aura.front]; hide.forEach((o) => (o.visible = false)); r.shadowMap.autoUpdate = false; r.setRenderTarget(mirror); r.clear(); r.render(s, m); hide.forEach((o) => (o.visible = true)); r.shadowMap.autoUpdate = shadows; }
  r.setRenderTarget(lens.scene); r.clear(); r.render(s, cam);
  const f = lens.pFilm.u; S.flash *= Math.exp(-raw * 5.5); f.flash.value = S.flash; f.tint.value.set(sf.color).lerp(new THREE.Color('#fff'), 0.35); f.heat.value = calm.matches ? 0 : 1; f.lift.value.set(sf.deep).lerp(new THREE.Color('#1c2c4a'), 0.55); f.vig.value = 0.5 + S.hush * 0.15; f.expo.value = 1.3; f.dark.value = S.dim * 0.25; S.bars += ((S.hush > 0.5 || S.film ? 1 : 0) - S.bars) * (1 - Math.exp(-raw * 4)); f.bars.value = S.bars * (size.wide ? 0.075 : 0.035); tmp.copy(sa.p.spine_02).applyMatrix4(sa.root.matrixWorld).project(cam); f.sun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5); lens.pMix.u.mb.value = calm.matches || S.cut ? 0 : S.go >= 0 ? 0.55 : 0.3;
  lens.finish(cam, aura, S.t, null, hall.key.position); ui.frame(raw, S);
  sound.surge(clamp(aura.power * 0.4 + S.charge * 0.6));
}

// ------------------------------------------------------------ hands on
function input() {
  const live = new Map(); let pinch = 0, moved = 0, timer = 0; const poke = () => { S.idle = 0; };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); live.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; poke(); clearTimeout(timer); if (live.size === 1) timer = setTimeout(() => moved < 8 && live.size === 1 && hold(true), 260); });
  canvas.addEventListener('pointermove', (e) => { const p = live.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; live.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); poke(); if (live.size === 2) { const [a, b] = [...live.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) S.zoomTo = clamp(S.zoomTo * pinch / d, 0.42, 1.25); pinch = d; return; } if (S.hold && moved < 30) return; S.dragTo[0] -= dx * 0.0062; S.dragTo[1] = clamp(S.dragTo[1] + dy * 0.0022, -0.28, 0.42); });
  const end = (e) => { if (!live.delete(e.pointerId)) return; pinch = 0; clearTimeout(timer); hold(false); }; for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); S.zoomTo = clamp(S.zoomTo * Math.exp(e.deltaY * 0.0011), 0.42, 1.25); poke(); }, { passive: false });
  const turn = (d) => { const n = (SEAT[S.want ?? S.i] + d + 6) % 6; film(false); go(ORDER[n]); }; addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'ArrowRight' || k === 'ArrowDown') { turn(1); e.preventDefault(); } else if (k === 'ArrowLeft' || k === 'ArrowUp') { turn(-1); e.preventDefault(); } else if (k >= '1' && k <= '6') { film(false); go(ORDER[k - 1]); } else if (k === 'f') film(!S.film); else if (k === 'm') ui.sound(sound.toggle()); else if (k === 'Escape') film(false); else if (k === ' ' && !e.target.closest('button')) { e.preventDefault(); if (!e.repeat) hold(true); } }); addEventListener('keyup', (e) => { if (e.key === ' ' && !e.target.closest?.('button')) hold(false); });
  ui.bind({ go: (i) => { film(false); go(i); }, hold, cast, film: () => film(!S.film), sound: () => ui.sound(sound.toggle()), chapter: (n) => { if (S.film) { S.film = { n: n - 1, t: 99, cast: true, end: 0 }; S.cast = S.cast >= 0 ? 99 : -1; } } });
  addEventListener('resize', () => { fit(); ui.measure(); }); document.addEventListener('visibilitychange', () => { last = 0; });
}

// ------------------------------------------------------------ begin
// How long the graphics chip really needs for a frame, where the browser will say
const clock = (() => { const g = r.getContext(), x = g.getExtension('EXT_disjoint_timer_query_webgl2'); let busy = null, n = 0; const avg = []; return { begin() { if (!x || busy || n++ % 20) return false; busy = g.createQuery(); g.beginQuery(x.TIME_ELAPSED_EXT, busy); return true; }, end() { g.endQuery(x.TIME_ELAPSED_EXT); }, poll() { if (!busy || !g.getQueryParameter(busy, g.QUERY_RESULT_AVAILABLE)) return; if (!g.getParameter(x.GPU_DISJOINT_EXT)) { avg.push(g.getQueryParameter(busy, g.QUERY_RESULT) / 1e6); if (avg.length > 6) avg.shift(); } g.deleteQuery(busy); busy = null; }, get ms() { return avg.length < 6 ? 0 : avg.reduce((a, b) => a + b) / 6; }, clear() { avg.length = 0; } }; })();
let roof = 3; const shift = (d) => { tier += d; if (d < 0) roof = tier; slowN = 0; clock.clear(); fit(); };
let last = 0, slowN = 0, fastN = 0, manual = false; function loop(now) { if (!manual) requestAnimationFrame(loop); if (!last) { last = now; return; } const raw = Math.min((now - last) / 1000, 0.05), ms = now - last; last = now; clock.poll(); const timed = clock.begin(); frame(raw); if (timed) clock.end(); if (!q.has('q') && S.go < 0 && S.cast < 0) { slowN = ms > 24 ? slowN + 1 : Math.max(0, slowN - 0.5); if (slowN > 45 && tier > 0) shift(-1); else if (tier > 0 && tier < roof && clock.ms && clock.ms < 5.2) shift(1); } }
async function start() {
  try { await Promise.all([document.fonts.load('40px "Nen Brush"', '強化変放出具現操作特質'), document.fonts.load('40px "Shippori Mincho B1"', '強')]); } catch { /* the carved letters fall back to a serif */ }
  const first = Math.max(0, FIGHTERS.findIndex((f) => `#${f.id}` === location.hash)); const g0 = gltf.loadAsync(`./assets/cast/${FIGHTERS[first].who}.glb`).then((g) => { tick(2, FIGHTERS[first].name); return g; });
  const [slab, rock, wall, rubble, hdr] = await Promise.all([T3('slab').then((x) => (tick(), x)), T3('rock').then((x) => (tick(), x)), T3('wall').then((x) => (tick(), x)), gltf.loadAsync('./assets/hall/rubble.glb').then((x) => (tick(), x)), new RGBELoader().loadAsync('./assets/hall/light.hdr').then((x) => (tick(), x))]);
  tier = clamp(guess(), 0, 3); hdr.mapping = THREE.EquirectangularReflectionMapping; env = hdr; hall = new Hall({ slab, rock, wall }, rubble); hall.scene.environment = hdr; hall.scene.environmentIntensity = 0.3; puffs = new Puffs(90, hall.lit); sparks = new Sparks(420); hall.scene.add(puffs.mesh, sparks.mesh); aura = new Aura(TIERS[tier].au); hall.scene.add(aura.group); lens = new Lens(r); fit(); input(); ui.measure();
  await g0; await need(first); if (q.has('manual')) manual = true; ui.loaded(); go(first); requestAnimationFrame(loop); if (manual) return; for (const i of [...ORDER.slice(ORDER.indexOf(first) + 1), ...ORDER.slice(0, ORDER.indexOf(first))]) { try { await need(i); } catch (e) { jobs[i] = null; console.warn('Could not load', FIGHTERS[i].name, e); } }
}
start().catch((e) => { console.error(e); ui.fail(); });
window.nen = { ui, S, shift, TIERS, view: (s) => { shot = s; shotTo = null; S.wt = 0; }, shots: { WANDER, HEROES }, C, cam, go, cast, hold, film, frame, actors, powers, need, get hall() { return hall; }, get aura() { return aura; }, get lens() { return lens; }, get tier() { return tier; }, r };

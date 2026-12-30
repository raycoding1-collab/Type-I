import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FINISH } from './shaders.js';
import { buildPlanet, ringFrame, dir, RING, BELT } from './planet.js';
import { STOPS, MILESTONES } from './places.js';

const $ = id => document.getElementById(id);
const V3 = THREE.Vector3, { clamp, lerp, degToRad: rad } = THREE.MathUtils;
const q = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = q.has('lite') || (!q.has('full') && (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 500 || (navigator.deviceMemory || 8) < 4));

// ------------------------------------------------------------------ renderer
let renderer;
function fail(msg) { $('load').className = 'fail'; $('loadText').textContent = msg; $('bar').parentElement.remove(); }
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') }); }
catch (e) { fail('This model is drawn live with WebGL, which this browser has switched off. Here is a still of it instead.'); throw e; }
let dpr = +q.get('dpr') || Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
renderer.setPixelRatio(dpr);
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

const camera = new THREE.PerspectiveCamera(35, 1, .05, 9000);
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 });
const composer = new EffectComposer(renderer, target);
const pass = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .75, 1), finish = new ShaderPass(FINISH);
finish.uniforms.uFadeCol.value = new THREE.Color(.80, .88, .95);
composer.addPass(pass); composer.addPass(bloom); composer.addPass(finish);

let W = 1, H = 1;
function size() {
  W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr); composer.setSize(W, H); bloom.setSize(W * dpr / 2, H * dpr / 2);
  camera.aspect = W / H;
}
addEventListener('resize', size);

// ------------------------------------------------------------------ textures
const FILES = { now: ['earth-now.jpg', 937436, 1], next: ['earth-next.jpg', 870784, 1], clouds: ['clouds.jpg', 1657914], water: ['water.jpg', 362457], lakes: ['lakes.jpg', 40570], height: ['height.jpg', 326179], lightsNow: ['lights-now.jpg', 117133], lightsNext: ['lights-next.jpg', 723483] };
const total = Object.values(FILES).reduce((a, f) => a + f[1], 0); let got = 0;
const mb = n => (n / 1048576).toFixed(1);
function progress(n) { got += n; $('bar').style.transform = `scaleX(${Math.min(1, got / total)})`; $('loadText').textContent = got < total * .995 ? `Loading the planet, ${mb(got)} of ${mb(total)} MB` : 'Building the ring'; }
async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body) { const b = await r.blob(); progress(b.size); return b; }
  const rd = r.body.getReader(), out = []; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); progress(value.length); }
  return new Blob(out, { type: 'image/jpeg' });
}
async function texture([file, , color]) {
  const b = await bytes(new URL('../assets/' + file, import.meta.url));
  const max = Math.min(renderer.capabilities.maxTextureSize, lite ? 4096 : 8192), o = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let im = await createImageBitmap(b, o); if (im.width > max) { im.close(); im = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: max / 2, resizeQuality: 'high' }); }
  const t = new THREE.Texture(im); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (color) t.colorSpace = THREE.SRGBColorSpace; else t.format = THREE.RedFormat;
  t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ camera
// The viewer orbits a point; each place says where that point is and which way is up.
const rig = { target: new V3(), up: new V3(0, 1, 0), A: new V3(), B: new V3(), yaw: 0, pitch: 0, dist: 1, vy: 0, vp: 0, fov: 35, sx: 0, sy: 0, lim: {} };
const v = new V3(), v2 = new V3(), m4 = new THREE.Matrix4();
function frame(up, r = rig) { r.up.copy(up).normalize(); r.A.set(0, 0, 1).addScaledVector(r.up, -r.up.z); if (r.A.lengthSq() < .05) r.A.set(1, 0, 0).addScaledVector(r.up, -r.up.x); r.A.normalize(); r.B.crossVectors(r.up, r.A); }
function rigPos(r, out) { const c = Math.cos(r.pitch); return out.copy(r.target).addScaledVector(r.A, Math.cos(r.yaw) * c * r.dist).addScaledVector(r.B, Math.sin(r.yaw) * c * r.dist).addScaledVector(r.up, Math.sin(r.pitch) * r.dist); }
function rigFrom(place) {
  const s = place.view(ctx()), r = { target: s.target.clone(), up: new V3(), A: new V3(), B: new V3() };
  frame(s.up || new V3(0, 1, 0), r); v.subVectors(s.pos, s.target); r.dist = v.length(); v.divideScalar(r.dist);
  r.pitch = Math.asin(clamp(v.dot(r.up), -1, 1)); r.yaw = Math.atan2(v.dot(r.B), v.dot(r.A)); r.fov = s.fov; r.lim = s.lim || {}; r.drift = s.drift ?? .01; r.y0 = r.yaw; return r;
}
const portrait = () => W < 640 || W / H < .8;
const ctx = () => ({ aspect: W / H, portrait: portrait(), dir, ringFrame, RING, BELT, V3 });
function pose(r) { rigPos(r, camera.position); camera.up.copy(r.up); m4.lookAt(camera.position, r.target, r.up); camera.quaternion.setFromRotationMatrix(m4); camera.fov = r.fov; }

// ------------------------------------------------------------------ state
let planet, city, cityPromise, here = null, flight = null, tour = false, tourAt = 0, power = 0, powerOn = false, t = +(q.get('t') || 0), last = 0, K = 1, sun = { v: 12, to: 12 }, kTo = 1, bare = false, inCity = false;
const world = () => inCity ? city : planet;

function show(place) {
  const n = $('note'); n.style.opacity = 0;
  setTimeout(() => {
    n.querySelector('h2').textContent = place.name; n.querySelector('p').textContent = place.text;
    n.querySelector('dl').replaceChildren(...place.facts.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; d.append(x, y); return d; }));
    n.style.opacity = 1;
  }, here ? 320 : 0);
  for (const b of $('stops').children) { const on = b.dataset.id === place.id; b.setAttribute('aria-current', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' }); }
  $('kRow').hidden = !!place.city; $('kRow').style.display = place.city ? 'none' : ''; $('sName').textContent = place.city ? 'Time of day' : 'Sunlight over Greenwich'; $('power').style.display = place.city ? 'none' : '';
}
const ease = x => x * x * x * (x * (x * 6 - 15) + 10);

async function go(id, cut) {
  const place = STOPS.find(s => s.id === id) || STOPS[0];
  if (place === here && !cut) return;
  if (place.city && !city) { $('stops').querySelector(`[data-id=${id}]`).textContent = 'Growing the city…'; await needCity(); for (const b of $('stops').children) b.textContent = STOPS.find(s => s.id === b.dataset.id).name; }
  show(place); const from = here; here = place; tourAt = performance.now() + 11500 + (cut ? 0 : 3500);
  try { if (decodeURIComponent(location.hash.slice(1)) !== id) history.replaceState(null, '', '#' + id); } catch { }
  sun.to = place.sun; if (cut) sun.v = place.sun; setSunUI(); rig.vy = rig.vp = 0;
  const end = rigFrom(place), swap = from ? !!from.city !== !!place.city : false;
  const enter = () => { inCity = !!place.city; pass.scene = world().scene; sun.v = place.sun; world().enter?.(); };
  if (cut || !from) { enter(); Object.assign(rig, end); flight = null; return; }
  const a = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov };
  pose(end); const b = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: end.fov, up: end.up };
  camera.position.copy(a.pos); camera.quaternion.copy(a.quat); camera.fov = a.fov;
  const ang = a.pos.angleTo(b.pos), jump = Math.abs(Math.log(a.pos.length() / b.pos.length()));
  flight = { a, b, end, swap, enter, swapped: false, x: 0, dur: calm ? .9 : swap ? 4.6 : clamp(2.6 + ang * 1.2 + jump * .9, 2.8, 5.2), city: !!place.city };
  if (swap) { // meet inside the cloud deck
    const gate = dir(9, -79.5);
    if (place.city) { flight.m1 = gate.clone().multiplyScalar(103.5); m4.lookAt(flight.m1, gate.clone().multiplyScalar(60), v.set(0, 1, 0)); flight.q1 = new THREE.Quaternion().setFromRotationMatrix(m4); flight.m2 = b.pos.clone().add(v.set(0, 190, 60)); }
    else { flight.m1 = a.pos.clone().add(v.set(0, 170, 40)); flight.q1 = a.quat.clone(); flight.m2 = gate.clone().multiplyScalar(104); m4.lookAt(flight.m2, gate.clone().multiplyScalar(60), v.set(0, 1, 0)); flight.q2 = new THREE.Quaternion().setFromRotationMatrix(m4); }
  }
}
function arc(p0, p1, e, out) { // around the planet, never through it
  const r0 = p0.length(), r1 = p1.length(), an = p0.angleTo(p1), r = Math.exp(lerp(Math.log(r0), Math.log(r1), e)) * (1 + .30 * Math.min(an, 2) * Math.sin(Math.PI * e) * (Math.min(r0, r1) < 200 ? 1 : .25));
  if (an < 1e-4) return out.copy(p0).lerp(p1, e);
  const s = Math.sin(an); if (s < 1e-3) return out.copy(p0).applyAxisAngle(v2.set(0, 1, 0), an * e).setLength(r);
  return out.copy(p0).multiplyScalar(Math.sin((1 - e) * an) / s / r0).addScaledVector(p1, Math.sin(e * an) / s / r1).setLength(r);
}
function fly(dt) {
  const f = flight; f.x = Math.min(1, f.x + dt / f.dur); const { a, b } = f;
  if (calm) { finish.uniforms.uFade.value = 1 - Math.abs(f.x * 2 - 1); if (f.x >= .5 && !f.swapped) { f.swapped = true; f.enter(); Object.assign(rig, f.end); } if (f.swapped) pose(rig); }
  else if (!f.swap) { const e = ease(f.x); if (f.city) camera.position.lerpVectors(a.pos, b.pos, e); else arc(a.pos, b.pos, e, camera.position); camera.quaternion.slerpQuaternions(a.quat, b.quat, ease(clamp(f.x * 1.08, 0, 1))); camera.fov = lerp(a.fov, b.fov, e); }
  else {
    const half = .5; finish.uniforms.uFade.value = clamp(1 - Math.abs(f.x - half) / .17, 0, 1) ** .7;
    if (f.x < half) { const x = f.x / half, e = x * x * (3 - 2 * x) * .35 + x * x * x * .65; if (inCity) camera.position.lerpVectors(a.pos, f.m1, e); else arc(a.pos, f.m1, e, camera.position); camera.quaternion.slerpQuaternions(a.quat, f.q1, Math.min(1, e * 1.3)); camera.fov = lerp(a.fov, 42, e); }
    else { if (!f.swapped) { f.swapped = true; f.enter(); } const e = 1 - (1 - (f.x - half) / half) ** 3; if (inCity) { camera.position.lerpVectors(f.m2, b.pos, e); camera.quaternion.copy(b.quat); } else { arc(f.m2, b.pos, e, camera.position); camera.quaternion.slerpQuaternions(f.q2, b.quat, e); } camera.fov = lerp(42, b.fov, e); }
  }
  if (f.x >= 1) { finish.uniforms.uFade.value = 0; if (!f.swapped && !inCity === !!f.city) f.enter(); Object.assign(rig, f.end); flight = null; }
}

function needCity() {
  return cityPromise ||= import('./city.js').then(async m => { city = await m.buildCity({ renderer, lite, camera }); city.setTime(17.4); try { await renderer.compileAsync(city.scene, camera); } catch { } if (!q.has('shot')) city.flush(); return city; });
}

// ------------------------------------------------------------------ input
{
  const c = $('view'), pts = new Map(); let pinch = 0;
  const wake = () => { if (tour) setTour(false); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); wake(); rig.vy = rig.vp = 0; });
  c.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (pts.size === 1) { const k = 3.4 / Math.max(420, H) * Math.min(1, rig.fov / 34) * (rig.lim.turn || 1); rig.vy = -dx * k; rig.vp = dy * k; turn(rig.vy, rig.vp); }
    else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; }
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); wake(); zoom(Math.exp(clamp(e.deltaY, -90, 90) * .0016)); }, { passive: false });
  rig.held = () => pts.size > 0;
}
function turn(y, p) { const l = rig.lim; rig.yaw += y; if (l.yaw) rig.yaw = clamp(rig.yaw, rig.y0 - l.yaw, rig.y0 + l.yaw); rig.pitch = clamp(rig.pitch + p, l.lo ?? -1.45, l.hi ?? 1.45); }
function zoom(k) { rig.to = clamp((rig.to || rig.dist) * k, rig.lim.near || 1, rig.lim.far || 1e4); }

for (const s of STOPS) { const b = document.createElement('button'); b.textContent = s.name; b.dataset.id = s.id; b.onclick = () => { setTour(false); go(s.id); }; $('stops').append(b); }
const step = d => go(STOPS[(STOPS.indexOf(here) + d + STOPS.length) % STOPS.length].id);
function setTour(on) { tour = on; $('tour').setAttribute('aria-pressed', on); $('tour').textContent = on ? 'Stop tour' : 'Play tour'; if (on) step(1); }
function setPower(on) { powerOn = on; $('power').setAttribute('aria-pressed', on); }
function setBare(on) { bare = on; document.body.classList.toggle('bare', on); $('hide').setAttribute('aria-pressed', on); $('hide').textContent = on ? 'Show text' : 'Hide text'; }
$('tour').onclick = () => setTour(!tour); $('power').onclick = () => setPower(!powerOn); $('hide').onclick = () => setBare(!bare);
$('dials').onsubmit = e => e.preventDefault();
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.type === 'range' && e.key.startsWith('Arrow')) return;
  if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'h') setBare(!bare); else if (e.key === 'p') setPower(!powerOn); else return; if (e.key !== 'h' && e.key !== 'p') setTour(false);
});
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (STOPS.some(s => s.id === id)) go(id); });

const watts = P => P >= 9.95e15 ? '10 PW' : P >= 1e15 ? (P / 1e15).toFixed(1) + ' PW' : Math.round(P / 1e12) + ' TW';
function setK(k, ui) { kTo = k; if (!ui) $('k').value = k; $('k').style.setProperty('--p', (k - .73) / .27 * 100 + '%'); const P = 10 ** (10 * k + 6); $('kOut').textContent = `${k.toFixed(2)}, ${watts(P)}`; let m = MILESTONES[0]; for (const x of MILESTONES) if (k >= x[0] - .0001) m = x; $('kNote').textContent = m[1]; }
$('k').oninput = e => setK(+e.target.value, 1);
const clock = h => { h = (h + 24) % 24; return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };
function setSunUI() { const h = sun.to; $('s').value = h; $('s').style.setProperty('--p', h / 24 * 100 + '%'); $('sOut').textContent = clock(h); }
$('s').oninput = e => { sun.to = +e.target.value; setSunUI(); };

// labels that sit on the model
const TAGS = [['ring', 'Orbital ring', () => ringFrame(-28, RING + .6)], ['belt', 'Collector belt', () => ringFrame(-118, BELT)], ['tether', 'Tether', () => ringFrame(9, 105)], ['forest', 'The green Sahara', () => new THREE.Matrix4().setPosition(dir(23, 8).multiplyScalar(100.5))]]
  .map(([id, name, f]) => { const b = document.createElement('button'); b.textContent = name; b.tabIndex = -1; b.onclick = () => { setTour(false); go(id); }; $('tags').append(b); return { b, p: new V3().setFromMatrixPosition(f()), id }; });
function labels() {
  const on = here?.id === 'planet' && !flight && !bare && K > .97;
  for (const { b, p } of TAGS) {
    v.copy(p).project(camera); let ok = on && v.z < 1 && Math.abs(v.x) < .92 && Math.abs(v.y) < .9;
    if (ok) { v2.subVectors(p, camera.position); const L = v2.length(); v2.divideScalar(L); const bb = camera.position.dot(v2), d = bb * bb - camera.position.lengthSq() + 99.6 * 99.6; if (d > 0 && -bb - Math.sqrt(d) < L - 1) ok = false; }
    const x = (v.x * .5 + .5) * W, y = (.5 - v.y * .5) * H; if (ok && (y > H - (portrait() ? H * .5 : 330) && x < 430 || y > H - 230 && x > W - 330 || y < 110 || x > W - 150)) ok = false;
    b.style.opacity = ok ? 1 : 0; b.style.pointerEvents = ok ? 'auto' : 'none'; if (ok) b.style.transform = `translate(${x.toFixed(1)}px,${(y - 22).toFixed(1)}px)`;
  }
}

// ------------------------------------------------------------------ every frame
let slow = 0, fast = 0, ema = 16;
function tick(now) {
  const dt = Math.min(q.has('shot') ? .3 : .05, (now - last) / 1000 || .016); const raw = now - last; last = now; t += calm ? dt * .25 : dt;
  if (flight) fly(dt); else {
    if (!rig.held()) { rig.vy *= Math.exp(-dt * 4.5); rig.vp *= Math.exp(-dt * 4.5); if (Math.abs(rig.vy) + Math.abs(rig.vp) > 1e-5) turn(rig.vy, rig.vp); if (!calm) turn(rig.drift * dt * (rig.lim.yaw ? Math.cos(t * .12) : 1), 0); }
    if (rig.to) { rig.dist = lerp(rig.dist, rig.to, 1 - Math.exp(-dt * 7)); if (Math.abs(rig.dist / rig.to - 1) < .0005) rig.to = 0; }
    pose(rig); if (inCity) city.keepAbove(camera.position);
  }
  // text sits left (or below), so slide the picture the other way
  const px = bare ? 0 : portrait() ? 0 : -.115, py = bare ? 0 : portrait() ? .19 : 0; rig.sx = lerp(rig.sx, px, 1 - Math.exp(-dt * 4)); rig.sy = lerp(rig.sy, py, 1 - Math.exp(-dt * 4));
  camera.setViewOffset(W, H, rig.sx * W, rig.sy * H, W, H);
  if (inCity) { camera.near = .4; camera.far = 9000; }
  else { const r = camera.position.length(), alt = Math.min(Math.max(r - 101, .4), Math.hypot(Math.hypot(camera.position.x, camera.position.z) - RING, camera.position.y), Math.hypot(Math.hypot(camera.position.x, camera.position.z) - BELT, camera.position.y)); camera.near = clamp(alt * .12, .06, 20); camera.far = 9000; }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // dials ease toward where they were set
  K = Math.abs(K - kTo) < .0004 ? kTo : lerp(K, kTo, 1 - Math.exp(-dt * 5));
  let d = sun.to - sun.v; if (!inCity) d = ((d + 36) % 24) - 12; if (!flight || !flight.swap || flight.swapped) sun.v = Math.abs(d) < .004 ? sun.to : (sun.v + d * (1 - Math.exp(-dt * (flight ? 1.6 : 6))) + 24) % 24;
  power = lerp(power, powerOn ? 1 : 0, 1 - Math.exp(-dt * 4)); if (!powerOn && power < .002) power = 0;
  if (inCity) { city.setTime(sun.v); city.update(t, dt, camera); bloom.strength = city.bloom; finish.uniforms.uExposure.value = city.exposure; finish.uniforms.uVig.value = .22; }
  else { planet.setK(K); planet.setSun((12 - sun.v) * 15); planet.U.uPower.value = power; planet.update(t, camera, H * dpr); bloom.strength = .42; finish.uniforms.uExposure.value = lerp(finish.uniforms.uExposure.value, here?.exposure || 1, 1 - Math.exp(-dt * 2)); finish.uniforms.uVig.value = .32; }
  bloom.threshold = inCity ? .62 / finish.uniforms.uExposure.value : 1.5; finish.uniforms.uT.value = t;
  composer.render(dt); labels();
  // hold the frame rate by trading resolution
  if (!q.has('shot') && !flight && document.visibilityState === 'visible' && raw < 200) {
    ema = lerp(ema, raw, .05); if (ema > 24) slow++; else slow = 0; if (ema < 10.5) fast++; else fast = 0;
    const top = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
    if (slow > 50 && dpr > .6) { dpr = Math.max(.6, dpr * .84); size(); slow = 0; ema = 16; } else if (slow > 90 && inCity) { city.easeOff(); slow = 0; ema = 16; } else if (fast > 240 && dpr < top) { dpr = Math.min(top, dpr * 1.12); size(); fast = 0; ema = 14; }
  }
  if (tour && performance.now() > tourAt && !flight) step(1);
}

// ------------------------------------------------------------------ start
(async () => {
  size(); setK(q.has('k') ? +q.get('k') : 1); K = kTo;
  const names = Object.keys(FILES); progress(0);
  const list = await Promise.all(names.map(n => texture(FILES[n])));
  await new Promise(r => setTimeout(r, 30));
  planet = buildPlanet({ tex: Object.fromEntries(names.map((n, i) => [n, list[i]])), lite, renderer });
  const want = STOPS.find(s => s.id === location.hash.slice(1)) || STOPS[0];
  if (want.city) { $('loadText').textContent = 'Growing the city'; await new Promise(r => setTimeout(r, 30)); await needCity(); }
  else { pass.scene = planet.scene; try { await renderer.compileAsync(planet.scene, camera); } catch { } }
  await go(want.id, true);
  window.T1 = { THREE, renderer, camera, rig, planet, go, setK, setPower, setBare, tick, get city() { return city; }, get state() { return { here: here?.id, flying: !!flight, inCity, K, sun: sun.v, dpr, yaw: rig.yaw, dist: rig.dist, near: camera.near }; }, needCity, set sun(h) { sun.v = sun.to = h; setSunUI(); }, set k(x) { setK(x); K = x; }, pose, scene: () => pass.scene, ready: true };
  if (!q.has('shot')) { renderer.setAnimationLoop(tick); setTimeout(() => needCity().catch(console.error), 2500); }
  $('load').classList.add('done'); setTimeout(() => $('load')?.remove(), 1300);
})().catch(e => { console.error(e); fail('Something the model needs did not load. Reload the page to try again.'); });

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { build, look } from './body.js';
import { TYPES, REST, COIL, ORDER, affinity } from './types.js';
import { Aura, backdrop, floor as makeFloor, view } from './aura.js';
import { powers as makePowers } from './powers.js';
import { Sound } from './sound.js';

const $ = (s) => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wideQuery = matchMedia('(min-width: 900px) and (min-aspect-ratio: 11/10)');
const { sin, cos, PI, min, max, exp, pow, tan } = Math;
const ease = (x) => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); }, damp = (a, b, r, dt) => b + (a - b) * exp(-r * dt);

// ---------------------------------------------------------------- interface
const ui = {
  hex: $('#hex'), web: $('#web'), shape: Array(6).fill(0), goal: Array(6).fill(0),
  spot: (i, r) => { const a = ORDER.indexOf(i) * PI / 3; return [150 + sin(a) * r, 150 - cos(a) * r]; },
  init() {
    const line = (r) => ORDER.map((i) => this.spot(i, r).map((v) => v.toFixed(1)).join()).join(' ');
    this.web.innerHTML = [25, 50, 75, 100].map((r) => `<polygon points="${line(r)}"/>`).join('') + TYPES.map((_, i) => `<line x1="150" y1="150" x2="${this.spot(i, 100)[0]}" y2="${this.spot(i, 100)[1]}"/>`).join('') + '<polygon id="reach"/>';
    this.hex.insertAdjacentHTML('beforeend', ORDER.map((i) => { const [x, y] = this.spot(i, 136); return `<button type="button" id="t-${TYPES[i].id}" data-i="${i}" style="left:${x / 3}%;top:${y / 3}%"><b lang="ja">${TYPES[i].kanji}</b><span>${TYPES[i].name}</span><i></i></button>`; }).join(''));
    this.reach = $('#reach'); this.buttons = [...this.hex.querySelectorAll('button')];
    this.hex.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { film.stop(); go(+b.dataset.i); } });
    this.hex.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: 5, ArrowUp: 5 }[e.key]; if (!d) return; e.preventDefault(); const i = ORDER[(ORDER.indexOf(+document.activeElement.dataset.i) + d) % 6]; $('#t-' + TYPES[i].id).focus(); film.stop(); go(i); });
  },
  show(k) {
    const t = TYPES[k], s = document.documentElement.style; s.setProperty('--ink', t.ink); s.setProperty('--paper', t.paper); s.setProperty('--accent', t.accent);
    document.body.dataset.type = t.id; $('#name').textContent = t.name; $('#trait').textContent = t.trait; $('#who').textContent = t.who; $('#power').textContent = t.power; $('#what').textContent = t.what; $('#cast').textContent = 'Release ' + t.power;
    for (const b of this.buttons) { const i = +b.dataset.i, a = affinity(k, i); this.goal[i] = a / 100; b.setAttribute('aria-pressed', i === k); b.lastChild.textContent = a + '%'; }
    const info = $('#info'); info.classList.remove('in'); void info.offsetWidth; info.classList.add('in');
  },
  tick(dt) { this.shape = this.shape.map((v, i) => damp(v, this.goal[i], 9, dt)); this.reach.setAttribute('points', ORDER.map((i) => this.spot(i, 100 * this.shape[i]).map((v) => v.toFixed(1)).join()).join(' ')); },
};
ui.init();

// ---------------------------------------------------------------- stage
const canvas = $('#stage'); let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { $('#load p').textContent = 'This stage needs WebGL, which this browser has switched off.'; throw new Error('WebGL unavailable'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40); scene.add(world);
const sun = new THREE.DirectionalLight('#fff4e6', 2.5), sky = new THREE.HemisphereLight('#ffffff', '#6a5a78', 1.15);
sun.position.set(-2.6, 4.6, 3.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.6, bottom: -2.2, near: 1, far: 12 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.018; sun.shadow.radius = 2;
sun.target.position.set(0, 1, 0); world.add(sun, sun.target, sky); for (const l of [sun, sky]) { l.layers.enable(1); l.layers.enable(2); }

const aura = new Aura(renderer), drop = backdrop(TYPES), ground = makeFloor(), sound = new Sound();
scene.add(drop.sky, drop.sign, aura.back, aura.front, ground.mesh);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-PI / 2), new THREE.ShadowMaterial({ color: '#12020a', opacity: 0.34 })); shade.receiveShadow = true; shade.position.y = 0.002; shade.renderOrder = 2; scene.add(shade);
const mirror = new THREE.WebGLRenderTarget(2, 2, { samples: 0 }); ground.u.tMirror.value = mirror.texture;
const white = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide });

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.36, 0.5, 1.08);
const finish = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uC: view.uC, uRes: view.uRes, uT: view.uT, uSplit: { value: 0 }, uZoom: { value: 0 }, uHit: { value: 0 }, uInv: { value: new THREE.Vector3() }, uDark: { value: new THREE.Color() }, uLit: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uC,uRes; uniform float uT,uSplit,uZoom,uHit; uniform vec3 uInv,uDark,uLit;
    vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 d=vUv-uC; vec3 c; 
      if(uZoom>.003){ c=vec3(0.); float j=h(vUv*uRes); for(int i=0;i<10;i++){ float k=1.-uZoom*(float(i)+j)*.016; c+=vec3(texture2D(tDiffuse,uC+d*(k+uSplit*.01)).r,texture2D(tDiffuse,uC+d*k).g,texture2D(tDiffuse,uC+d*(k-uSplit*.01)).b); } c*=.1; }
      else c=vec3(texture2D(tDiffuse,uC+d*(1.+uSplit*.006)).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,uC+d*(1.-uSplit*.006)).b);
      c=c/(1.+max(vec3(0.),c-1.)*.35);
      float l=dot(c,vec3(.25,.6,.15)); if(uHit>.01) c=mix(c,mix(uDark,uLit,smoothstep(.3,.34,l)),step(.35,uHit));
      vec3 o=srgb(c); float r=length((vUv-uInv.xy)*vec2(uRes.x/uRes.y,1.)); float w=fwidth(r)*1.2; float in_=1.-smoothstep(uInv.z-w,uInv.z+w,r);
      if(uInv.z>.001){ vec3 n=1.-o; n=mix(n,vec3(dot(n,vec3(.33)))*vec3(1.05,.98,1.12),.35); o=mix(o,n,in_); o=mix(o,.5+.5*cos(6.283*(vec3(0.,.33,.67)+atan(vUv.y-uInv.y,vUv.x-uInv.x)*.3)),smoothstep(.010,.004,abs(r-uInv.z))); }
      vec2 v=vUv-.5; o*=1.-.34*smoothstep(.35,.95,length(v*vec2(1.,.9))*1.15); o+=(h(vUv*uRes+fract(uT)*61.)-.5)*.022; gl_FragColor=vec4(o,1.); }`,
}));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(finish);

let W = 1, H = 1, panelH = 0, wide = true, quality = 1;
function resize() {
  wide = wideQuery.matches; panelH = wide ? 0 : $('#panel').offsetHeight; W = innerWidth; H = max(160, innerHeight - panelH); canvas.style.height = H + 'px'; // never draw what the panel hides
  const dpr = min(devicePixelRatio || 1, 2) * quality; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); composer.setPixelRatio(dpr); composer.setSize(W, H);
  const h = H > W ? 460 : 400, w = Math.round(h * W / H); aura.size(w, h); mirror.setSize(Math.round(W * dpr * 0.5), Math.round(H * dpr * 0.5)); view.uRes.value.set(W * dpr, H * dpr);
  camera.aspect = W / H; camera.updateProjectionMatrix(); drop.shape(W / H < 0.95);
}
addEventListener('resize', resize); const fit = new ResizeObserver(() => { if (!wideQuery.matches && $('#panel').offsetHeight !== panelH) resize(); });

// ---------------------------------------------------------------- the pose, as a bundle of springs
const full = TYPES.map((t) => ({ ...REST, ...t.pose })), KEYS = Object.keys(REST);
const FEEL = (k) => (/^foot|^knee/.test(k) ? [19, 0.86] : /^eye|^mouth/.test(k) ? [24, 0.85] : /^hand|^elbow/.test(k) ? [15.5, 0.56] : /^curl|^spread/.test(k) ? [22, 0.8] : k === 'yaw' ? [11, 0.78] : k === 'at' ? [9, 0.55] : [14, 0.6]);
const P = Object.fromEntries(KEYS.map((k) => [k, { x: [...REST[k]], v: REST[k].map(() => 0), w: FEEL(k) }])), out = {};
let goal = REST, coil = 0, yawTurn = 0;
function springs(dt) {
  const n = Math.ceil(dt / 0.009), h = dt / n;
  for (const k of KEYS) { const s = P[k], g = goal[k], c = COIL[k], [w, z] = s.w; for (let i = 0; i < g.length; i++) { let t = c ? g[i] + (c[i] - g[i]) * coil * 0.85 : g[i]; if (k === 'yaw') t += yawTurn; for (let q = 0; q < n; q++) { s.v[i] += (w * w * (t - s.x[i]) - 2 * z * w * s.v[i]) * h; s.x[i] += s.v[i] * h; } } out[k] = [...s.x]; }
}

// ---------------------------------------------------------------- state and choreography
let man, abilities, cur = -1, pending = -1, clock = 0, since = 9, castAt = -99, autoCast = 0, presence = Array(6).fill(0), pv = Array(6).fill(0), struck = true;
const S = { shake: 0, hit: 0, zoom: 0, split: 0, surge: 0, hold: 0, glow: 0, charge: 0 }, col = (h) => h.map((c) => new THREE.Color(c)), paint = TYPES.map((t) => ({ aura: col(t.aura), accent: new THREE.Color(t.accent), rim: new THREE.Color(t.rim), shade: new THREE.Color(t.shade) })), now = { aura: col(['#8a84a0', '#4a4560', '#2c2838']), ...{ accent: new THREE.Color('#5b5570'), rim: new THREE.Color('#8d86a6'), shade: new THREE.Color('#3a3350') } };
const shake = (v) => { if (!calm) S.shake = max(S.shake, v); };

function go(k) { if (k === pending || (k === cur && since < 9 && pending < 0)) { if (k === cur && pending < 0) cast(); return; } pending = k; since = 0; coil = 1; castAt = -99; sound.gather(); ui.show(k); }
function burst() {
  const k = pending, t = TYPES[k]; pending = -1; cur = k; coil = 0; goal = full[k]; drop.to(k); view.uWipe.value = 0; drop.u.uShow.value = 1; drop.u.uSlam.value = 0;
  const y = P.yaw.x[0], base = t.pose.yaw[0]; yawTurn = Math.round((y - base) / (2 * PI)) * 2 * PI + (t.spin && !calm ? t.spin * 2 * PI : 0);
  if (!calm) { S.hit = 1; S.zoom = 1; S.split = 1; } shake(1); S.glow = 1; aura.ring.value = 4.2; ground.ring(0, 0, 1); ground.ring(0, 0.01, 0.6); sound.burst(); sound.drone(k);
  for (const s of man.cloth.sheets) for (let i = s.cols * 3; i < s.x.length; i += 3) { s.o[i + 1] -= 0.018; s.o[i] -= 0.006 * sin(i); } autoCast = 1.25;
}
function cast() { if (cur < 0 || pending >= 0 || clock - castAt < 0.9) return; castAt = clock; struck = false; autoCast = 0; sound.release(cur); }
function strike() { struck = true; const q = [1, 0.25, 0.35, 0.3, 0.25, 0.7][cur]; shake(q); if (!calm) { S.zoom = max(S.zoom, q * 0.8); S.split = max(S.split, q); } S.glow = 1; aura.ring.value = 1.2 + 2.6 * q; const r = man.rig.root.position; ground.ring(r.x, r.z, 1); }

// The short film: every type in turn, with its own move of the camera
const LEN = 6.1, film = {
  on: false, t: 0, i: 0, play() { this.on = true; this.t = 0; this.i = 0; go(0); document.body.classList.add('film'); $('#play').textContent = 'Stop'; }, stop() { if (!this.on) return; this.on = false; document.body.classList.remove('film'); $('#play').textContent = 'Play all six'; resize(); },
  tick(dt) { if (!this.on) return; this.t += dt; if (this.t > LEN) { this.t = 0; if (++this.i > 5) { this.stop(); return; } go(this.i); } },
  shot() { const s = this.t, sgn = this.i % 2 ? -1 : 1, near = ease((s - 4.5) * 2.4) * (s < LEN ? 1 : 0); return { az: sgn * (-0.62 + 0.86 * ease(s / 4.4)), el: 0.05 * sin(s), zoom: 1.08 - 0.16 * ease(s / 4.2), face: near }; },
};

// ---------------------------------------------------------------- camera
const cam = { az: 0.5, el: -0.05, dist: 1.5, y: 1.66, fov: 26, roll: 0 }, drag = { az: 0, el: 0, vaz: 0, on: false, moved: 0, px: 0, py: 0 }, look2 = { x: 0, y: 0 }, head = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3();
function shoot(dt) {
  const t = cur >= 0 ? TYPES[cur].cam : { az: 0.42, el: -0.02, dist: 1.75, y: 1.63, fov: 26, roll: 0 }; let { az, el, dist, y, fov, roll } = t, face = cur < 0 ? 1 : 0;
  if (film.on && cur >= 0) { const f = film.shot(); az += f.az; el += f.el; dist *= f.zoom; face = f.face; }
  const r = face ? 3 : cur < 0 ? 2 : 4.2; if (!drag.on) { drag.az += drag.vaz * dt; drag.vaz *= exp(-3 * dt); }
  const tanH = tan(fov * PI / 360), need = wide ? 0 : 2.15 / (2 * tanH * (W / H)); dist = max(dist, min(need, 11)); dist *= 1 - 0.1 * S.surge; const close = (wide ? 2.05 : 2.9);
  for (const [k, v] of Object.entries({ az, el, dist: dist + (close - dist) * face, y, fov, roll })) cam[k] = damp(cam[k], v, r, dt); cam.face = damp(cam.face ?? 1, face, 5, dt);
  man.rig.point('head', 0, 1.7, 0.05, head); const a = cam.az + drag.az + look2.x * 0.1, e = max(-0.12, min(1.1, cam.el + drag.el + look2.y * 0.05)); aim.set(man.rig.root.position.x * 0.55, cam.y, 0).lerp(head, cam.face);
  eye.set(sin(a) * cos(e), sin(e), cos(a) * cos(e)).multiplyScalar(cam.dist).add(aim); eye.y = max(0.12, eye.y); const q = S.shake * S.shake * 0.05; if (q > 1e-5) { eye.x += q * sin(clock * 71); eye.y += q * sin(clock * 83 + 1); aim.y += q * 0.6 * sin(clock * 63); }
  camera.position.copy(eye); camera.up.set(sin(cam.roll), cos(cam.roll), 0); camera.lookAt(aim); if (camera.fov !== cam.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  const c = tmp.set(man.rig.root.position.x * 0.7, man.rig.root.position.y + 1.05, 0).project(camera), cx = c.x * 0.5 + 0.5, cy = c.y * 0.5 + 0.5; c.set(man.rig.root.position.x * 0.7, man.rig.root.position.y + 2.05, 0).project(camera); view.uC.value.set(cx, cy); view.uPpm.value = max(0.05, Math.hypot((c.x * 0.5 + 0.5 - cx) * W / H, c.y * 0.5 + 0.5 - cy));
}

// ---------------------------------------------------------------- one frame
const bag = { shake, floor: ground, camera, sound, out: { invert: 0, at: new THREE.Vector3() } }; let blink = 3;
function update(dt) {
  clock += dt; since += dt; film.tick(dt); ui.tick(dt); view.uT.value = look.uTime.value = clock;
  if (pending >= 0 && since > 0.27) burst();
  if (autoCast > 0 && (autoCast -= dt) <= 0) cast();
  const c = clock - castAt; if (!struck && c > abilities[cur].hit) strike();
  S.charge = damp(S.charge, S.hold ? 1 : 0, S.hold ? 2.4 : 6, dt); S.surge = damp(S.surge, S.hold ? 1 : c > (abilities[cur]?.hit ?? 0) && c < 1.6 ? 0.85 : 0, 7, dt); S.shake = max(S.hold ? 0.3 * S.charge * !calm : 0, S.shake - dt * 2.1); S.hit = max(0, S.hit - dt * 9); S.zoom = damp(S.zoom, 0, 6, dt); S.split = damp(S.split, 0.06, 5, dt); S.glow = damp(S.glow, S.surge * 0.7, 4, dt);

  springs(dt); const t = cur >= 0 ? TYPES[cur] : null;
  if (t && !coil) abilities[cur].act(out, c, clock); else out.chest[0] += 0.02 * sin(clock * 1.6);
  if (S.charge > 0.02) { const j = S.charge * 0.004; for (const k of ['handL', 'handR']) { out[k][0] += j * sin(clock * 67); out[k][1] += j * sin(clock * 73 + 2) + 0.05 * S.charge; } out.hipP[1] -= 0.03 * S.charge; out.chest[0] -= 0.05 * S.charge; }
  blink -= dt; if (blink < 0) blink = 2.2 + Math.random() * 3.2; if (blink < 0.14 && cur >= 0) for (const k of ['eyeL', 'eyeR']) out[k][1] *= Math.abs(blink / 0.07 - 1) * 0.9 + 0.1;
  for (const k of ['footL', 'footR']) out[k][1] = max(out[k][1], 0.082 - out.at[1]); man.rig.apply(out);
  const F = man.rig.face; for (const s of ['L', 'R']) { const v = out['eye' + s]; F['uEye' + s].value.set(v[0] * 1.2, v[1] * 1.25, v[2], v[3]); } F.uMouth.value.fromArray(out.mouth); F.uEye2.value.fromArray(out.eye2);

  // Colours and aura flow slide from one type to the next
  const q = t ? paint[cur] : now, r = 1 - exp(-10 * dt); now.aura.forEach((a, i) => a.lerp(q.aura[i], r)); for (const k of ['accent', 'rim', 'shade']) now[k].lerp(q[k], r);
  look.uAccent.value.copy(now.accent); look.uRim.value.copy(now.rim); look.uShade.value.copy(now.shade); look.uGlow.value = S.glow; look.uRimPower.value = damp(look.uRimPower.value, t ? (t.id === 'specialist' ? 0.5 : 1) : 0.35, 6, dt); F.uEyeCol.value.copy(now.accent).lerp(now.rim, t?.id === 'specialist' ? 0 : 0.55); aura.tint(now.aura);
  const flow = t ? t.flow : { up: 0.25, turb: 0.3, scale: 1, swirl: 0, radial: 0, fade: 2.2, facet: 0, stripe: 0, ink: 0, width: 0.4 }; for (const k in flow) aura.flow[k].value = damp(aura.flow[k].value, flow[k], 7, dt);
  aura.surge.value = S.surge + S.charge * 0.5 + S.glow * 0.25; aura.hold.value = damp(aura.hold.value, coil ? 0.15 : t ? 1 : 0.25, coil ? 14 : 9, dt); aura.ring.value = damp(aura.ring.value, 0, 5, dt); if (sound.on) sound.surge(min(1, S.surge + S.glow * 0.5));
  const w = man.cloth.wind, g = t ? t.wind : { up: 0.2, side: 0, back: 0, gust: 0.15 }, lift = 1 + 1.1 * S.surge; w.up = damp(w.up, coil ? 0 : g.up * lift + 4 * S.glow, 5, dt); w.side = damp(w.side, g.side * lift, 4, dt); w.back = damp(w.back, g.back, 4, dt); w.gust = damp(w.gust, g.gust * lift, 4, dt);
  man.cloth.update(dt);

  ground.update(dt); ground.u.uCol.value.copy(now.aura[1]); ground.u.uCrack.value = 0; ground.u.uPale.value = damp(ground.u.uPale.value, t?.id === 'specialist' ? 1 : 0, 9, dt); ground.u.uFeet.value.copy(man.rig.root.position); ground.u.uGlow.value = 0.8 + S.surge;
  shoot(dt); bag.t = clock; bag.dt = dt; bag.rig = man.rig; bag.cloth = man.cloth; bag.out.invert = 0; if (cur !== 4) man.cloth.extra = [];
  abilities.forEach((a, i) => {
    const on = i === cur && pending < 0 && since > 0.42; pv[i] += ((on ? 1 : 0) - presence[i]) * (on ? 46 : 130) * dt; pv[i] *= exp(-dt * (on ? 9.5 : 19)); presence[i] = max(0, presence[i] + pv[i] * dt); a.group.visible = presence[i] > 0.012; if (a.group.visible) a.update(min(1.15, presence[i]), i === cur ? c : 99, bag);
  });
  view.uWipe.value = min(9, view.uWipe.value + dt * (1.5 + view.uWipe.value * 5)); drop.u.uSlam.value = min(1, drop.u.uSlam.value + dt * 2.6); drop.u.uBeat.value = S.glow;

  document.body.classList.toggle('flipped', bag.out.invert > 1.3);
  const f = finish.material.uniforms; f.uSplit.value = S.split; f.uZoom.value = S.zoom; f.uHit.value = S.hit; f.uDark.value.copy(now.shade).multiplyScalar(0.35); f.uLit.value.set('#fffaf0'); const s = tmp.copy(bag.out.at).project(camera); f.uInv.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, bag.out.invert * view.uPpm.value);
}

function feed(dt) {
  // 1. Vey's silhouette feeds the aura
  camera.layers.set(1); scene.overrideMaterial = white; renderer.setRenderTarget(aura.mask); renderer.clear(); renderer.render(scene, camera); scene.overrideMaterial = null; aura.step(dt);
}
function draw(dt) {
  feed(dt);
  // 2. The same scene upside down becomes the reflection in the floor
  camera.layers.set(2); world.scale.y = -1; man.body.receiveShadow = false; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, camera); world.scale.y = 1; man.body.receiveShadow = true; world.updateMatrixWorld(true); renderer.setRenderTarget(null);
  // 3. The picture
  camera.layers.set(0); drop.u.tAura.value = aura.a.texture; renderer.shadowMap.needsUpdate = true; composer.render(dt);
}

// ---------------------------------------------------------------- input
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); Object.assign(drag, { on: true, moved: 0, px: e.clientX, py: e.clientY, vaz: 0, t: performance.now() }); S.hold = cur >= 0 ? 1 : 0; });
canvas.addEventListener('pointermove', (e) => { look2.x = e.clientX / W * 2 - 1; look2.y = e.clientY / H * 2 - 1; if (!drag.on) return; const dx = e.clientX - drag.px, dy = e.clientY - drag.py; drag.px = e.clientX; drag.py = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > 8) { S.hold = 0; drag.az -= dx * 0.0075; drag.vaz = -dx * 0.0075 * 30; drag.el = max(-0.15, min(0.9, drag.el + dy * 0.004)); } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (drag.on && drag.moved <= 8 && n === 'pointerup') cast(); drag.on = false; S.hold = 0; });
addEventListener('keydown', (e) => { if (e.key >= '1' && e.key <= '6') { film.stop(); go(ORDER[e.key - 1]); } else if (e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); S.hold = 1; } });
addEventListener('keyup', (e) => { if (e.code === 'Space' && S.hold) { S.hold = 0; cast(); } });
$('#cast').addEventListener('click', cast); $('#play').addEventListener('click', () => (film.on ? film.stop() : film.play()));
$('#sound').addEventListener('click', () => { const on = sound.toggle(); $('#sound').textContent = on ? 'Sound on' : 'Sound off'; $('#sound').setAttribute('aria-pressed', on); });

// ---------------------------------------------------------------- start
const bar = $('#load i');
man = await build((p) => { bar.style.width = p * 100 + '%'; }, matchMedia('(pointer: coarse)').matches ? 1.4 : 1.12); man.body = man.group.children[1]; abilities = makePowers(); world.add(man.group, ...abilities.map((a) => a.group));
man.group.traverse((o) => { if (!o.isMesh) return; o.layers.enable(2); if (o.material.side !== THREE.BackSide) o.layers.enable(1); }); 
await Promise.race([document.fonts.load('40px "Dela Gothic One"', TYPES.map((t) => t.kanji).join('')), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
drop.letters(); resize(); if (!wide) cam.dist = 2.6; fit.observe($('#panel')); springs(0.016); man.rig.apply(out); man.cloth.settle(60); ui.show(0); document.body.classList.add('ready');

// Also reachable from the console: veyStage.go(3), veyStage.cast()
const rig = window.veyStage = { go, cast, film, S, drag, cam, manual: false, update, feed, draw, man, view, camera };
const first = setTimeout(() => cur < 0 && pending < 0 && go(0), calm ? 100 : 1500); let last = performance.now(), slow = 0, seen = 0;
function frame(n) {
  requestAnimationFrame(frame); if (rig.manual) { last = n; clearTimeout(first); return; } const raw = (n - last) / 1000; last = n; if (raw > 0.5) return; const dt = min(raw, 0.04); update(dt); draw(dt);
  if (++seen > 40) { slow = damp(slow, raw, 1, raw); if (slow > 0.027 && quality > 0.5) { quality = max(0.5, quality * 0.82); slow = 0.016; seen = 0; resize(); } } // keep it fluid on slower machines
}
requestAnimationFrame(frame);

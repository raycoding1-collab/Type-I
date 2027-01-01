// One class per ability. Each has a presence k (0..1, springy) and c, seconds since it was released.
// `act` bends the pose: breathing, habits, and the gesture that sets the ability off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, outline, look } from './body.js';
import { TYPES } from './types.js';
import { NOISE } from './aura.js';

const { sin, cos, PI, exp, max, min, abs, pow } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sat = (x) => max(0, min(1, x)), ease = (x) => { x = sat(x); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const back = (x) => { x = sat(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
const bump = (x) => (x <= 0 || x >= 1 ? 0 : sin(x * PI));
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711);
const O = new THREE.Object3D(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const glow = (o = {}) => new THREE.MeshBasicMaterial({ color: '#fff', ...o });
const facets = (g, fn) => { // rough up a shape and give it flat faces
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
};

// ---------------------------------------------------------------- Enhancer
class Groundswell {
  constructor() {
    this.group = new THREE.Group(); const n = this.n = 46;
    const g = facets(new THREE.IcosahedronGeometry(1, 0), (x, y, z) => 0.72 + 0.5 * abs(sin(x * 9.1 + y * 5.7 + z * 7.3)));
    this.mesh = new THREE.InstancedMesh(g, toon({ key: 'rock', color: '#7b2a1c' }), n); this.ink = new THREE.InstancedMesh(g, outline(0.05), n);
    this.mesh.castShadow = true; this.group.add(this.mesh, this.ink);
    this.r = Array.from({ length: n }, (_, i) => { const a = i * 2.39996, d = 0.85 + 1.9 * pow(rnd(), 0.7), front = cos(a) > 0.3; return { a, d: front ? d + 0.5 : d, h: front ? 0.06 + rnd() * 0.35 : 0.12 + 2.1 * rnd() * rnd() + 0.15, s: (front ? 0.03 : 0.05) + 0.12 * pow(rnd(), 2.2), w: rnd() * 6, v: 0.3 + rnd() }; });
  }
  update(k, c, { t, floor }) {
    const hit = c - 0.3;
    this.r.forEach((r, i) => {
      let y = r.h + 0.05 * sin(t * 1.7 * r.v + r.w), d = r.d;
      if (c < 0.3) y *= 1 - 0.85 * ease(c / 0.3);
      else if (hit < 3) { const j = exp(-hit * 1.5); y = mix(y, y * (1 + 1.3 * r.v) + 0.7, j * ease(hit * 7)); d += 0.35 * j * ease(hit * 7); }
      O.position.set(sin(r.a) * d, mix(-0.3, y, k), cos(r.a) * d); O.rotation.set(t * 0.35 * r.v + r.w, t * 0.25 + r.w, max(0, exp(-max(0, hit) * 1.2) * hit * 5 * (c < 9))); O.scale.setScalar(r.s * sat(k * 1.4)); O.updateMatrix();
      this.mesh.setMatrixAt(i, O.matrix); this.ink.setMatrixAt(i, O.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = this.ink.instanceMatrix.needsUpdate = true;
    floor.u.uCrack.value = k * (1.15 + (hit > 0 ? 2.1 * ease(hit * 5) * exp(-hit * 0.35) : 0) + 0.06 * sin(t * 6.6));
  }
  act(p, c, t) {
    const beat = pow(max(0, sin(t * 3.3)), 6); p.chest[0] -= 0.035 * beat; p.hipP[1] += 0.012 * sin(t * 1.65); p.shrug[0] += 0.014 * beat; p.shrug[1] += 0.014 * beat;
    for (const h of [p.handL, p.handR]) { h[1] += 0.008 * sin(t * 1.65 + 0.6) + 0.003 * sin(t * 61); }
    const up = ease(c / 0.2) * (1 - ease((c - 0.24) / 0.07)), slam = c > 0.3 ? exp(-(c - 0.3) * 3.2) : 0;
    p.footR[1] += 0.36 * up; p.footR[2] += 0.1 * up; p.hipP[0] += 0.13 * up; p.hipP[1] += 0.08 * up - 0.11 * slam; p.spine[0] += 0.24 * slam - 0.12 * up;
    for (const [h, s] of [[p.handL, 1], [p.handR, -1]]) { h[1] += 0.32 * up - 0.34 * slam; h[0] += s * (0.06 * up + 0.05 * slam); h[2] += 0.1 * slam; }
    p.mouth[3] += 0.012 * (slam + up); p.mouth[1] += 0.004 * slam;
  }
}
Groundswell.hit = 0.3;

// ---------------------------------------------------------------- Transmuter
class Mercury {
  constructor() {
    this.group = new THREE.Group(); this.n = 200; this.m = 12; const N = this.n * this.m, idx = [];
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    for (let i = 0; i + 1 < this.n; i++) for (let j = 0; j < this.m; j++) { const a = i * this.m + j, b = i * this.m + (j + 1) % this.m; idx.push(a, b, a + this.m, b, b + this.m, a + this.m); }
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uA: look.uRim, uB: look.uAccent, uTime: look.uTime },
      vertexShader: 'varying vec3 vN,vQ; void main(){ vec4 p=vec4(position,1.); vec3 n=normal;\n#ifdef USE_INSTANCING\n p=instanceMatrix*p; n=mat3(instanceMatrix)*n;\n#endif\n vQ=p.xyz; vN=normalize(normalMatrix*n); gl_Position=projectionMatrix*modelViewMatrix*p; }',
      fragmentShader: `varying vec3 vN,vQ; uniform vec3 uA,uB; uniform float uTime; ${NOISE} void main(){ vec3 n=normalize(vN);
        float h=n.y+.35*n.x+.22*(vn(vQ.xy*7.+uTime*.6)-.5); vec3 c=vec3(.05,.01,.07);
        c=mix(c,uB*.75,smoothstep(-.62,-.58,h)); c=mix(c,vec3(.16,.05,.24),smoothstep(-.2,-.16,h)); c=mix(c,uA,smoothstep(.06,.1,h)); c=mix(c,vec3(1.,.97,1.),smoothstep(.45,.49,h)); c=mix(c,vec3(2.3),smoothstep(.9,.93,h+.1*n.z));
        gl_FragColor=vec4(c,1.); }`,
    });
    this.tube = new THREE.Mesh(this.geo, this.mat); this.tube.frustumCulled = false; this.tube.castShadow = true;
    this.ink = new THREE.Mesh(this.geo, outline(0.006)); this.ink.frustumCulled = false;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), this.mat, 18); this.drops.frustumCulled = false;
    this.group.add(this.tube, this.ink, this.drops); this.P = Array.from({ length: this.n }, () => V());
  }
  at(s, t, hand, tail, k, calm, out) { // a ribbon from one hand, round the body, to the other
    const a = 0.9 + s * PI * 4.3 + t * 0.75, r = (0.62 + 0.2 * sin(s * 7 + t * 0.9)) * mix(0.3, 1, k), y = mix(1.72, 0.26, s) + 0.13 * sin(s * 11 - t * 1.6);
    out.set(sin(a) * r, y, cos(a) * r * 0.92); if (calm > 0) out.multiplyScalar(1 + 0.18 * calm * sin(s * 40));
    out.lerp(hand, pow(1 - ease(s / 0.16), 1.5)); return out.lerp(tail, pow(ease((s - 0.88) / 0.12), 1.5));
  }
  update(k, c, { t, rig }) {
    const hand = rig.grip('R', 0.13, 0.05), tail = rig.grip('L', 0.1, 0.05), P = this.P, n = this.n, m = this.m;
    // It changes its mind every few seconds, and at once when released.
    const ph = c < 6 ? c / 2 : (t / 4.5) % 3, mode = Math.floor(ph) % 3, f = ph % 1, on = ease(f * 6) * (1 - ease((f - 0.86) * 7));
    const thorn = mode === 0 ? on : 0, silk = mode === 1 ? on : 0, bead = mode === 2 ? on : 0;
    for (let i = 0; i < n; i++) this.at(i / (n - 1), t, hand, tail, k, 0, P[i]);
    const pos = this.geo.attributes.position.array, T = V(), N = V(0, 1, 0), B = V();
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1); T.copy(P[min(n - 1, i + 1)]).sub(P[max(0, i - 1)]).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
      const show = sat((k * 1.25 - s) * 8), taper = pow(sin(PI * sat(s * 0.96 + 0.02)), 0.5);
      const R = show * taper * (0.03 + 0.012 * sin(s * 34 - t * 5) + 0.02 * bead * (0.5 + 0.5 * sin(s * 120)) - 0.018 * bead) + 0.0005;
      for (let j = 0; j < m; j++) {
        const a = j / m * PI * 2, spike = thorn * show * taper * pow(max(0, sin(s * 150)) * max(0, cos(a * 2 + i)), 2) * 0.16;
        const u = cos(a) * (R + spike) * (1 + silk * 3.2), v = sin(a) * (R + spike) * (1 - silk * 0.82), q = (i * m + j) * 3;
        pos[q] = P[i].x + N.x * u + B.x * v; pos[q + 1] = P[i].y + N.y * u + B.y * v; pos[q + 2] = P[i].z + N.z * u + B.z * v;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
    for (let i = 0; i < 18; i++) {
      const s = (i / 18 + t * 0.03) % 1, a = i * 2.4 + t * (0.5 + (i % 3) * 0.2), r = 0.95 + 0.35 * sin(i * 1.7 + t * 0.6);
      O.position.set(sin(a) * r, 0.15 + s * 2.1, cos(a) * r - 0.1); O.rotation.set(0, 0, 0); const z = k * (0.016 + 0.03 * pow(abs(sin(i * 5.1)), 3)) * bump(s), w = 0.16 * sin(t * 6 + i); O.scale.set(z * (1 + w), z * (1 - w), z); O.updateMatrix(); this.drops.setMatrixAt(i, O.matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
  act(p, c, t) {
    const s = sin(t * 0.9), q = sin(t * 1.8 + 1); p.hipP[0] += 0.016 * s; p.hipR[2] += 0.03 * s; p.chest[2] -= 0.03 * s; p.head[2] += 0.05 * sin(t * 0.9 - 0.7); p.head[1] += 0.06 * sin(t * 0.55);
    p.handR[0] += 0.03 * cos(t * 1.8); p.handR[1] += 0.022 * q; p.aimR[0] += 0.18 * s; for (let i = 1; i < 5; i++) p.curlR[i] += 0.12 * (0.5 + 0.5 * sin(t * 2.6 - i * 0.8));
    const e = bump(c / 1.1); p.handR[0] += 0.24 * sin(c * 5.7) * e; p.handR[1] += 0.16 * e; p.head[2] -= 0.5 * bump(c / 1.5); p.mouth[0] += 0.1 * e; p.hipP[1] += 0.02 * e;
  }
}
Mercury.hit = 0.25;

// ---------------------------------------------------------------- Emitter
class Comets {
  constructor() {
    this.group = new THREE.Group(); this.n = 9; this.h = 26; this.speed = 1; this.ph = 0; this.fired = -1; this.kick = 0;
    this.orbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), glow(), this.n); this.orbs.material.color.setRGB(1.9, 1.8, 1.5); this.orbs.frustumCulled = false;
    this.halo = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), glow({ color: '#ff6a00', side: THREE.BackSide }), this.n); this.halo.frustumCulled = false;
    const N = this.n * this.h, g = this.geo = new THREE.BufferGeometry(), idx = [], uv = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.h; j++) { uv.push(0, j / (this.h - 1), 1, j / (this.h - 1)); if (j + 1 < this.h) { const a = (i * this.h + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.trail = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float x=abs(vUv.x-.5)*2.; float core=1.-smoothstep(.42,.5,x); gl_FragColor=vec4(mix(vec3(1.,.14,.0),vec3(1.25,1.2,1.),core), 1.); }' }));
    this.trail.frustumCulled = false; this.trail.renderOrder = 5;
    this.charge = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), glow()); this.charge.material.color.setRGB(1.8, 1.7, 1.4); this.shell = new THREE.Mesh(this.charge.geometry, glow({ color: '#ff6a00', side: THREE.BackSide }));
    this.rings = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 48), glow({ color: '#ff5a00' })); m.userData.t = 9; return m; });
    this.group.add(this.orbs, this.halo, this.trail, this.charge, this.shell, ...this.rings);
    this.curve = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, () => V()), true, 'centripetal'); this.p = Array.from({ length: N }, () => V());
  }
  update(k, c, { t, dt, rig, camera, floor, shake }) {
    const palm = rig.grip('R', 0.06, 0.1), f = V(0, 0, 1).applyQuaternion(rig.root.quaternion).normalize(), s = V(f.z, 0, -f.x);
    this.speed += ((c < 2.6 ? 3.6 : 1) - this.speed) * min(1, dt * 7); this.ph += dt * this.speed * 0.17;
    const slot = Math.floor(this.ph * this.n); if (slot !== this.fired) { this.fired = slot; if (k > 0.6) { this.kick = 1; const r = this.rings[slot % 4]; r.userData.t = 0; r.position.copy(palm).addScaledVector(f, 0.12); r.quaternion.setFromUnitVectors(V(0, 0, 1), f); if (c < 2.6) { shake(0.25); floor.ring(palm.x + f.x, palm.z + f.z, 0.5); } } }
    this.kick *= exp(-dt * 9); const P = this.p, q = V(), d = V(), e = V();
    const loop = [[0, 0, 0], [2.6, 0.12, 0.1], [4.1, 0.75, 0.9], [2.4, 1.45, 1.9], [-0.9, 1.3, 1.7], [-2.5, 0.3, 0.6], [-2.0, -0.55, -0.7], [-0.75, -0.55, -0.6]];
    for (let i = 0; i < this.n; i++) {
      const w = 0.28 * sin(i * 4.1), y = 0.3 * cos(i * 2.7);
      loop.forEach(([a, b, z], j) => { const v = j === 0 ? 0 : j === 7 ? 0.3 : 1; this.curve.points[j].copy(palm).addScaledVector(f, a * (1 + 0.1 * w * v)).addScaledVector(s, z + w * v); this.curve.points[j].y = max(0.12, palm.y + b + y * v); });
      const u = (this.ph + i / this.n) % 1, warp = (x) => { x = ((x % 1) + 1) % 1; return x < 0.16 ? x / 0.16 * 0.3 : 0.3 + (x - 0.16) / 0.84 * 0.7; };
      for (let j = 0; j < this.h; j++) this.curve.getPoint(warp(u - j * 0.0042 * mix(1, 1.5, sat(this.speed - 1))), P[i * this.h + j]);
      const z = k * (0.062 + 0.016 * sin(i * 3)); O.position.copy(P[i * this.h]); O.rotation.set(0, 0, 0); O.scale.setScalar(z); O.updateMatrix(); this.orbs.setMatrixAt(i, O.matrix); O.scale.setScalar(z * 1.35); O.updateMatrix(); this.halo.setMatrixAt(i, O.matrix);
      const a = this.geo.attributes.position.array;
      for (let j = 0; j < this.h; j++) {
        const A = P[i * this.h + j]; d.copy(P[i * this.h + min(this.h - 1, j + 1)]).sub(P[i * this.h + max(0, j - 1)]); e.copy(camera.position).sub(A); q.crossVectors(d, e).normalize().multiplyScalar(z * 1.05 * pow(1 - j / (this.h - 1), 0.8));
        const o = (i * this.h + j) * 6; a[o] = A.x - q.x; a[o + 1] = A.y - q.y; a[o + 2] = A.z - q.z; a[o + 3] = A.x + q.x; a[o + 4] = A.y + q.y; a[o + 5] = A.z + q.z;
      }
    }
    this.geo.attributes.position.needsUpdate = this.orbs.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
    const z = k * (0.1 + 0.012 * sin(t * 31) - 0.05 * this.kick); this.charge.position.copy(palm).addScaledVector(f, 0.05); this.shell.position.copy(this.charge.position); this.charge.scale.setScalar(z); this.shell.scale.setScalar(z * 1.25);
    for (const r of this.rings) { r.userData.t += dt * 2.6; const x = r.userData.t; r.visible = x < 1; r.scale.set(0.1 + 0.3 * back(x), 0.1 + 0.3 * back(x), max(0.01, 1 - x)); r.position.addScaledVector(f, dt * 0.8); }
  }
  act(p, c, t) {
    const k = this.kick; p.handR[2] -= 0.13 * k; p.handR[1] += 0.045 * k; p.chest[1] -= 0.1 * k; p.spine[0] -= 0.07 * k; p.hipP[2] -= 0.03 * k; p.head[0] -= 0.05 * k; p.aimR[2] -= 0.35 * k;
    p.hipP[1] += 0.01 * sin(t * 4.4); p.handL[1] += 0.012 * sin(t * 4.4 + 1); p.head[2] += 0.03 * sin(t * 2.2); p.spread[1] += 0.3 * k;
    const e = c < 2.8 ? ease(c * 6) * (1 - ease((c - 2.4) * 3)) : 0; p.hipP[2] += 0.07 * e; p.spine[0] += 0.14 * e; p.mouth[3] += 0.008 * e; p.hipP[1] -= 0.03 * e;
  }
}
Comets.hit = 0.1;

// ---------------------------------------------------------------- Conjurer
const keyShape = () => { // a key one unit long, bow at +y, bit at the far end
  const g = [], add = (q, x = 0, y = 0, z = 0) => { q.translate(x, y, z); g.push(q.index ? q.toNonIndexed() : q); };
  const loop = (r, w, y, x = 0) => add(new THREE.TorusGeometry(r, w, 6, 28), x, y);
  loop(0.078, 0.014, 0.37, -0.082); loop(0.078, 0.014, 0.37, 0.082); loop(0.078, 0.014, 0.475); loop(0.03, 0.011, 0.408);
  add(new THREE.OctahedronGeometry(0.03), 0, 0.575); add(new THREE.CylinderGeometry(0.036, 0.022, 0.05, 6), 0, 0.27); add(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 6), 0, 0.215); add(new THREE.CylinderGeometry(0.017, 0.014, 0.76, 6), 0, -0.1); add(new THREE.OctahedronGeometry(0.026), 0, -0.49);
  for (const [y, w, h] of [[-0.43, 0.12, 0.035], [-0.375, 0.075, 0.03], [-0.32, 0.135, 0.032], [-0.375, 0.03, 0.14]]) add(new THREE.BoxGeometry(w, h, 0.02), w / 2 + 0.008, y);
  const m = mergeGeometries(g.map((q) => { q.deleteAttribute('uv'); return q; })); return m;
};
class NinthLock {
  constructor() {
    this.group = new THREE.Group(); const g = keyShape(); this.build = { value: 0 };
    // Assembled from the bit upwards, behind a bright cutting line
    const opt = { uniforms: { uBuild: this.build }, color: '#9fdcff', fhead: 'uniform float uBuild;', fcolor: 'float cutL = (vObj.y+.55)/1.2; if(cutL>uBuild) discard; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9,.98,1.), smoothstep(.1,.5,vObj.y));', ffinal: 'outgoingLight = mix(outgoingLight, vec3(.75,1.5,2.), smoothstep(.45,.9,fres)*.75); outgoingLight += vec3(1.2,2.,2.6)*smoothstep(.035,.0,uBuild-cutL)*step(uBuild,.999);' };
    this.mat = toon({ key: 'key', ...opt }); this.mat.onBeforeCompile = ((f) => (s) => { f(s); s.uniforms.uBuild = this.build; })(this.mat.onBeforeCompile);
    this.keys = new THREE.InstancedMesh(g, this.mat, 9); this.keys.frustumCulled = false; this.keys.castShadow = true;
    this.ink = new THREE.InstancedMesh(g, outline(0.006), 9); this.ink.frustumCulled = false;
    this.staff = new THREE.Mesh(g, this.mat); this.staffInk = new THREE.Mesh(g, outline(0.0035)); this.staff.castShadow = true; this.staff.frustumCulled = this.staffInk.frustumCulled = false;
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.03, 4, 6), glow(), 9); this.rings.material.color.setRGB(0.9, 1.7, 2.2); this.rings.frustumCulled = false;
    this.group.add(this.keys, this.ink, this.staff, this.staffInk, this.rings);
  }
  update(k, c, { t, rig, sound }) {
    this.build.value = sat(k * 1.05); const on = k > 0.98; this.ink.visible = this.staffInk.visible = on;
    // The fan ticks like a clock: still, then exactly one step
    const beat = t / 1.6, tick = Math.floor(beat) + back(min(1, (beat % 1) * 5)), out = bump((c - 1.5) / 1.6);
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.335 * mix(1.15, 1, k), lc = c - 0.25 - i * 0.12, turn = lc > 0 && c < 5 ? back(lc * 3.2) * PI / 2 * (1 - ease((c - 3.6) * 1.6)) : 0;
      const r = 1.16 + 0.05 * sin(tick * 0.9 + i * 2.1) + 0.36 * out; O.position.set(sin(a) * r, 1.22 + cos(a) * r, -0.62); O.rotation.set(0, 0, -a); O.rotateZ(PI); O.rotateY(turn + (i % 2 ? 1 : -1) * 0.18); O.scale.setScalar(0.8 * min(1, k + 0.3)); O.updateMatrix();
      this.keys.setMatrixAt(i, O.matrix); this.ink.setMatrixAt(i, O.matrix);
      const z = lc > 0 && lc < 0.5 && c < 5 ? lc / 0.5 : 1; O.position.set(sin(a) * (r - 0.38), 1.22 + cos(a) * (r - 0.38), -0.6); O.rotation.set(0, 0, -a); O.scale.setScalar(z < 1 ? 0.05 + 0.24 * back(z) : 0); O.scale.z = z < 1 ? 1 - z : 0; O.updateMatrix(); this.rings.setMatrixAt(i, O.matrix);
    }
    for (const m of [this.keys, this.ink, this.rings]) m.instanceMatrix.needsUpdate = true;
    const g = rig.grip('R', 0.075, 0.034); for (const m of [this.staff, this.staffInk]) { m.position.set(g.x, g.y - 0.03, g.z); m.scale.setScalar(1.4); m.rotation.set(0, 0.35, 0); m.position.y = max(0.75, g.y - 0.235); }
  }
  act(p, c, t) {
    p.chest[0] += 0.008 * sin(t * 1.5); const n = sin(t * 47) * sin(t * 3.1); p.handL[0] += 0.0012 * n; p.head[1] += 0.0025 * n + 0.1 * (ease(((t % 7) - 5) * 9) - ease(((t % 7) - 6) * 9)); // a quick suspicious glance
    const lift = bump(c / 0.5), turn = ease((c - 0.25) * 3) * (1 - ease((c - 2.6) * 2)); p.handR[1] += 0.11 * lift; if (c < 5) { p.palmL[0] += 1.0 * turn; p.palmL[2] -= 0.9 * turn; p.handL[1] += 0.03 * turn; p.handL[2] += 0.05 * turn; p.eyeL[1] += 0.004 * turn; p.eyeR[1] += 0.004 * turn; }
  }
}
NinthLock.hit = 0.45;

// ---------------------------------------------------------------- Manipulator
class Parliament {
  constructor() {
    this.group = new THREE.Group(); const n = this.n = 36, v = [], tri = (...a) => v.push(...a.flat());
    const H = [0, 0.02, 0.5], T = [0, 0.26, -0.55], A = [0.1, 0, 0], a = [-0.1, 0, 0], D = [0, -0.14, 0.02], R = [0, 0.09, 0], K = [0, 0.34, 0.42], Bk = [0, 0.26, 0.62];
    tri(H, A, R, H, R, a, A, [0, 0, -0.3], R, R, [0, 0, -0.3], a, H, D, A, H, a, D, D, [0, 0, -0.3], A, D, a, [0, 0, -0.3], [0.03, 0.02, -0.18], T, [-0.03, 0.02, -0.18], [0.035, 0.03, 0.3], [-0.035, 0.03, 0.3], K, K, Bk, [0.02, 0.28, 0.42]);
    for (const s of [1, -1]) tri([0, 0.08, 0.2], [s * 0.42, 0.1, 0.06], [0, 0.08, -0.22], [s * 0.42, 0.1, 0.06], [s * 0.95, 0.06, -0.24], [0, 0.08, -0.22]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    const flap = { vhead: 'uniform float uTime; attribute float beat;', vbody: 'float fl = sin(uTime*(8.+3.*fract(beat*7.))+beat*40.)*.75+.22; float wx=max(0.,abs(position.x)-.1); transformed.y += wx*fl*1.1; transformed.x *= 1.-.28*abs(fl)*step(.1,abs(position.x));' };
    g.setAttribute('beat', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, rnd)), 1));
    const mat = toon({ key: 'bird', side: THREE.DoubleSide, color: '#fdfbef', ...flap, fcolor: 'diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, step(.72,abs(vObj.x))+step(.47,vObj.z)*step(.2,vObj.y));' }); mat.flatShading = true;
    this.birds = new THREE.InstancedMesh(g, mat, n); this.birds.frustumCulled = false; this.birds.castShadow = true;
    this.pos = Array.from({ length: n }, () => V(0, 1, -1)); this.vel = this.pos.map(() => V()); this.seed = this.pos.map(() => [rnd() * 6.28, rnd(), rnd(), rnd()]);
    this.tied = 12; this.segs = 16; this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(1.1, 1.7, 0.7), transparent: true, opacity: 0.9 })); this.lines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.tied * this.segs * 6 + 4 * 6), 3)); this.lines.frustumCulled = false;
    // The seat: one dressed block, hung from the same threads
    const box = facets(new THREE.BoxGeometry(0.92, 0.2, 0.66, 1, 1, 1), () => 1); this.slab = new THREE.Group(); const top = new THREE.Mesh(box, toon({ key: 'slab', color: '#efe6d6' })), base = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.05, 0.68), toon({ key: 'slab', color: '#1d2b2b' }));
    base.position.y = -0.07; top.castShadow = top.receiveShadow = true; this.slab.add(top, base, new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#0c1513', side: THREE.BackSide }))); this.slab.children[2].scale.set(1.016, 1.07, 1.022);
    this.group.add(this.birds, this.lines, this.slab); this.caps = [0, 1, 2].map((i) => ({ a: V(), d: V(), l: 1, r: 0.11, z: -0.33 + i * 0.16 }));
  }
  update(k, c, { t, dt, rig, cloth }) {
    const n = this.n, vote = c < 4.2 ? ease(c * 2) * (1 - ease((c - 3.5) * 2)) : 0, target = V(), dir = V(), h = min(dt, 0.033);
    for (let i = 0; i < n; i++) {
      const [a0, r1, r2, r3] = this.seed[i], a = a0 + t * (0.32 + 0.2 * r1), r = 1.15 + 0.85 * r2;
      target.set(sin(a) * r, 0.75 + 1.75 * r3 + 0.18 * sin(t * 1.1 + a0 * 3), cos(a) * r * 0.85 - 0.45); if (target.z > 0.55) target.z = 0.55 - (target.z - 0.55) * 0.4;
      if (vote) { const row = i / 12 | 0, j = i % 12, b = (j - 5.5) * (0.235 - row * 0.022), q = 1.25 + row * 0.34; target.lerp(dir.set(sin(b) * q, 1.05 + cos(b) * q * 0.95 + 0.03 * sin(t * 4 + j), -0.55 - row * 0.12), vote); } // the whole house in neat rows
      const p = this.pos[i], v = this.vel[i], s = 9 + 20 * vote; v.addScaledVector(target.sub(p), s * h); v.multiplyScalar(exp(-h * (3.4 + 3 * vote))); p.addScaledVector(v, h);
      O.position.copy(p); dir.copy(v); dir.y *= 0.5; if (vote > 0.3) dir.lerp(V(-p.x * 0.3, 0, 1), vote); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); O.lookAt(target.copy(p).add(dir)); O.rotateZ(-0.35 * (v.x * cos(a) - v.z * sin(a)) * (1 - vote)); O.scale.setScalar(k * (0.13 + 0.05 * r1)); O.updateMatrix(); this.birds.setMatrixAt(i, O.matrix);
    }
    this.birds.instanceMatrix.needsUpdate = true;
    const yaw = rig.root.rotation.y, top = rig.root.position.y; this.slab.position.set(sin(yaw) * -0.12, mix(-0.2, top + 0.522, sat(k)), cos(yaw) * -0.12); this.slab.rotation.y = yaw; this.slab.visible = k > 0.05;
    const L = this.lines.geometry.attributes.position.array; let w = 0; const A = V(), M = V();
    const thread = (f, b, sag) => { for (let j = 0; j < this.segs; j++) for (const s of [j / this.segs, (j + 1) / this.segs]) { M.lerpVectors(f, b, s); const q = s * (1 - s) * 4; L[w++] = M.x + 0.02 * q * sin(t * 3 + s * 9 + b.x); L[w++] = M.y + sag * q; L[w++] = M.z; } };
    for (let i = 0; i < this.tied; i++) { const f = rig.finger('R', i % 5), b = this.pos[i * 3]; thread(f, A.copy(b), 0.14 + 0.3 * abs(b.x - f.x)); }
    this.k = sat(k); this.chin = rig.root.worldToLocal(rig.point('head', 0, 1.597, 0.078)); // the fist follows the chin
    for (const [x, z] of [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]]) { A.set(x, 0.1, z); this.slab.localToWorld(A); L[w++] = A.x; L[w++] = A.y; L[w++] = A.z; L[w++] = A.x * 1.1; L[w++] = 6; L[w++] = A.z; }
    this.lines.geometry.attributes.position.needsUpdate = true; this.lines.material.opacity = 0.9 * sat(k * 2 - 1);
    this.slab.updateMatrixWorld(); for (const q of this.caps) { q.a.set(-0.45, 0.005, q.z); this.slab.localToWorld(q.a); q.d.set(0.45, 0.005, q.z); this.slab.localToWorld(q.d).sub(q.a); q.l = q.d.lengthSq(); } cloth.extra = k > 0.5 ? this.caps : [];
  }
  act(p, c, t) {
    p.at[1] += 0.018 * sin(t * 1.1); p.handR[0] += 0.05 * sin(t * 0.8); p.handR[1] += 0.035 * sin(t * 1.25 + 1); p.aimR[1] += 0.15 * sin(t * 1.25); for (let i = 1; i < 5; i++) p.curlR[i] += 0.16 * sin(t * 1.9 + i * 1.15);
    if (this.chin) { const a = V(...p.aimL).normalize(), h = this.chin; [h.x - a.x * 0.098, h.y - a.y * 0.098 - 0.012, h.z - a.z * 0.098].forEach((v, i) => { p.handL[i] = mix(p.handL[i], v, ease(this.k * 1.3 - 0.2)); }); }
    p.footR[2] += 0.035 * sin(t * 1.4); p.footR[3] += 0.12 * sin(t * 1.4 - 0.5); p.head[2] += 0.02 * sin(t * 0.7); p.spine[0] += 0.01 * sin(t * 1.1);
    const e = c < 4.2 ? ease(c * 3) * (1 - ease((c - 3.5) * 2)) : 0; p.handR[1] += 0.42 * e; p.handR[2] -= 0.05 * e; p.aimR[1] += 0.9 * e; p.eyeL[3] -= 0.3 * e; p.eyeR[3] -= 0.3 * e; p.head[0] -= 0.1 * e;
  }
}
Parliament.hit = 0.35;

// ---------------------------------------------------------------- Specialist
class Eclipse {
  constructor() {
    this.group = new THREE.Group(); this.u = { uK: { value: 0 }, uTime: look.uTime, uCast: { value: 0 } };
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vP; uniform float uK,uTime,uCast; ${NOISE} void main(){ float r=length(vP)/max(uK,.01), a=atan(vP.y,vP.x), R=.98;
        float disc=1.-smoothstep(R-.006,R+.006,r);
        vec3 pr=.5+.5*cos(6.283*(vec3(0.,.33,.67)+a*.318+uTime*.08)); float ring=(1.-smoothstep(.0,.006,abs(r-R-.035)-.011*(1.+.8*sin(a*2.+uTime))));
        float n=fbm(vec2(a*2.6+sin(a)*.4,r*1.6-uTime*.5)); float ray=pow(max(0.,1.-(r-R)/(.35+1.1*n+.5*uCast)),2.2)*step(R,r); ray=smoothstep(.34,.4,ray*(.55+.7*vn(vec2(cos(a)*16.,sin(a)*16.+uTime*.4))));
        float al=max(disc,max(ring,ray*.9)); gl_FragColor=vec4(mix(vec3(.018,.012,.03),pr*1.1,ring*(1.-disc)),1.)*al*smoothstep(0.,.1,uK); }`,
    })); this.sun.renderOrder = -5;
    const g = facets(new THREE.OctahedronGeometry(1, 0), () => 1); g.scale(0.34, 1, 0.34); g.computeVertexNormals();
    this.cols = TYPES.slice(0, 5).map((t) => new THREE.Color(t.accent)); this.n = 5; this.shards = new THREE.InstancedMesh(g, toon({ key: 'shard' }), 5); this.shardInk = new THREE.InstancedMesh(g, outline(0.06), 5); this.cols.forEach((c, i) => this.shards.setColorAt(i, c)); this.shards.frustumCulled = this.shardInk.frustumCulled = false; this.shards.castShadow = true;
    this.ink = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), glow({ color: '#0c0914' }), 40); this.ink.frustumCulled = false; this.dr = Array.from({ length: 40 }, () => [rnd() * 6.28, 0.35 + rnd() * 1.7, rnd(), 0.5 + rnd()]);
    this.group.add(this.sun, this.shards, this.shardInk, this.ink);
  }
  update(k, c, { t, camera, rig, out }) {
    const live = c < 4 ? ease(c * 2.2) * (1 - ease((c - 2.7) * 1.4)) : 0; this.u.uK.value = k * (1 + 0.12 * live + 0.012 * sin(t * 2)); this.u.uCast.value = live;
    const h = rig.joint('chest'); this.sun.position.set(h.x * 0.5, h.y + 0.34, -1.15); this.sun.quaternion.copy(camera.quaternion);
    for (let i = 0; i < 5; i++) { const a = t * (0.42 + 1.6 * live * 0) + i * 1.2566 + live * 2.2, r = mix(1.32, 0.95, live); O.position.set(sin(a) * r, h.y - 0.12 + 0.34 * sin(a + 0.7) + 0.05 * sin(t * 2 + i), cos(a) * r * 0.8); O.rotation.set(0.25 * sin(t + i), t * 0.9 + i, 0.3 * cos(a)); O.scale.setScalar(k * (0.13 + 0.03 * sin(i * 2.2))); O.updateMatrix(); this.shards.setMatrixAt(i, O.matrix); this.shardInk.setMatrixAt(i, O.matrix); }
    this.dr.forEach(([a, r, s, v], i) => { const y = (s + t * 0.09 * v) % 1; O.position.set(sin(a + y) * r, y * 2.9, cos(a + y) * r - 0.2); O.rotation.set(0, 0, 0); const z = k * 0.017 * v * bump(y); O.scale.set(z, z * 1.7, z); O.updateMatrix(); this.ink.setMatrixAt(i, O.matrix); });
    for (const m of [this.shards, this.shardInk, this.ink]) m.instanceMatrix.needsUpdate = true;
    out.invert = c < 4 ? 3.4 * pow(ease((c - 0.35) * 1.25), 1.5) * (1 - ease((c - 2.5) * 1.5)) * (c > 0.35) : 0; out.at.copy(this.sun.position);
  }
  act(p, c, t) {
    const s = sin(t * 0.95); p.at[1] += 0.05 * s; p.footL[1] += 0.012 * sin(t * 0.95 - 0.8); p.footR[1] += 0.03 * sin(t * 0.95 - 1); for (const [h, q] of [[p.handL, 0], [p.handR, 0.7]]) { h[1] += 0.03 * sin(t * 0.95 - 0.9 + q); h[0] += 0.012 * cos(t * 0.95 + q); }
    for (let i = 1; i < 5; i++) { p.curlL[i] += 0.07 * sin(t * 1.3 + i * 0.8); p.curlR[i] += 0.07 * sin(t * 1.3 + i * 0.8 + 2); } p.head[2] += 0.03 * s;
    const e = c < 4 ? ease(c * 2.4) * (1 - ease((c - 2.7) * 1.6)) : 0; p.handL[1] += 0.34 * e; p.handR[1] += 0.26 * e; p.handL[0] -= 0.06 * e; p.handR[0] += 0.06 * e; p.at[1] += 0.14 * e; p.chest[0] -= 0.1 * e; p.head[0] -= 0.12 * e; p.footR[1] += 0.06 * e; p.eyeL[0] += 0.006 * e; p.eyeR[0] += 0.006 * e;
  }
}
Eclipse.hit = 0.4;

export const powers = () => [Groundswell, Mercury, Comets, NinthLock, Parliament, Eclipse].map((P) => { const p = new P(); p.hit = P.hit; p.group.visible = false; p.hide = HIDE; p.group.traverse((o) => o.layers.enable(2)); return p; });

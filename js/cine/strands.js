// Hair, one strand at a time: every strand is a curve grown in Blender, drawn here as a ribbon that always turns to face the camera.
import * as THREE from 'three';

const unzip = async (r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
export const canGroom = typeof DecompressionStream === 'function';

// The file keeps the second difference of every curve, low bytes first, which packs small
export async function loadStrands(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const buf = await unzip(r), v = new DataView(buf), jl = v.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), D = new Uint8Array(buf, 4 + jl);
  for (const g of h.groups) {
    const { n, k } = g, m = n * k * 3, lo = g.at, hi = lo + m, oc = hi + m, P = new Float32Array(m), I = new Int32Array(k); g.occ = new Uint8Array(n * k);
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) { for (let j = 0; j < k; j++) { const q = (c * k + j) * n + i; I[j] = D[lo + q] | (D[hi + q] << 8); } let d = I[1]; for (let j = 2; j < k; j++) { d = (d + I[j]) & 65535; I[j] = d; } let s = I[0]; P[i * k * 3 + c] = ((s << 16) >> 16) * g.sc + g.mid[c]; for (let j = 1; j < k; j++) { s = (s + I[j]) & 65535; P[(i * k + j) * 3 + c] = ((s << 16) >> 16) * g.sc + g.mid[c]; } }
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) g.occ[i * k + j] = D[oc + j * n + i]; g.P = P;
  }
  return h;
}

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// share: how many of the strands, sub: how finely each curve is bent
export function ribbon(g, share = 1, sub = 2) {
  const n = Math.max(1, Math.round(g.n * share)), k = g.k, S = (k - 1) * sub, R = S + 1, nv = n * R * 2, pos = new Float32Array(nv * 3), tan = new Int8Array(nv * 4), inf = new Uint8Array(nv * 4), ix = new Uint32Array(n * S * 6), P = g.P, q = new Float32Array(R * 3); let v = 0, e = 0, seed = 9;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const b = i * k, a1 = rnd() * 255, a2 = rnd() * 255;
    for (let j = 0; j < R; j++) { const s = Math.min(Math.floor(j / sub), k - 2), t = j / sub - s, p0 = (b + Math.max(s - 1, 0)) * 3, p1 = (b + s) * 3, p2 = p1 + 3, p3 = (b + Math.min(s + 2, k - 1)) * 3; for (let c = 0; c < 3; c++) q[j * 3 + c] = cr(P[p0 + c], P[p1 + c], P[p2 + c], P[p3 + c], t); }
    for (let j = 0; j < R; j++) {
      const A = Math.max(j - 1, 0) * 3, B = Math.min(j + 1, S) * 3; let x = q[B] - q[A], y = q[B + 1] - q[A + 1], z = q[B + 2] - q[A + 2]; const l = 127 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l;
      const s = Math.min(Math.floor(j / sub), k - 2), f = j / sub - s, oc = g.occ[b + s] * (1 - f) + g.occ[b + s + 1] * f;
      for (let d = -1; d < 2; d += 2) { pos[v * 3] = q[j * 3]; pos[v * 3 + 1] = q[j * 3 + 1]; pos[v * 3 + 2] = q[j * 3 + 2]; tan[v * 4] = x; tan[v * 4 + 1] = y; tan[v * 4 + 2] = z; tan[v * 4 + 3] = d * 127; inf[v * 4] = 255 * j / S; inf[v * 4 + 1] = a1; inf[v * 4 + 2] = a2; inf[v * 4 + 3] = oc; v++; }
      if (j < S) { const w = v - 2; ix[e++] = w; ix[e++] = w + 1; ix[e++] = w + 2; ix[e++] = w + 2; ix[e++] = w + 1; ix[e++] = w + 3; }
    }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('tang', new THREE.BufferAttribute(tan, 4, true)); G.setAttribute('info', new THREE.BufferAttribute(inf, 4, true)); G.setIndex(new THREE.BufferAttribute(ix, 1)); G.userData = { n, R }; return G;
}
// A lock of a plait: a soft tube with its own strand direction
export function tube(g, sides = 8) {
  const n = g.n, k = g.k, W = sides + 1, nv = n * k * W, pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), tan = new Int8Array(nv * 4), inf = new Uint8Array(nv * 4), ix = new Uint32Array(n * (k - 1) * sides * 6), P = g.P; let v = 0, e = 0; const T = new THREE.Vector3(), N = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const c = (i * k + j) * 3, a = (i * k + Math.max(j - 1, 0)) * 3, b = (i * k + Math.min(j + 1, k - 1)) * 3; T.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-4) N.set(T.y, T.z, T.x); N.normalize(); B.crossVectors(T, N); const r = g.w * Math.min(1, 0.4 + j / 14) * Math.min(1, 0.12 + (k - 1 - j) / 11), rn = (i * 73 % 101) / 101 * 255;
    for (let s = 0; s < W; s++) { const t = s / sides * Math.PI * 2, x = Math.cos(t), y = Math.sin(t); const nx = N.x * x + B.x * y, ny = N.y * x + B.y * y, nz = N.z * x + B.z * y; pos[v * 3] = P[c] + nx * r; pos[v * 3 + 1] = P[c + 1] + ny * r; pos[v * 3 + 2] = P[c + 2] + nz * r; nor[v * 4] = nx * 127; nor[v * 4 + 1] = ny * 127; nor[v * 4 + 2] = nz * 127; tan[v * 4] = T.x * 127; tan[v * 4 + 1] = T.y * 127; tan[v * 4 + 2] = T.z * 127; inf[v * 4] = 255 * j / (k - 1); inf[v * 4 + 1] = 255 * s / sides; inf[v * 4 + 2] = rn; inf[v * 4 + 3] = g.occ[i * k + j]; if (j < k - 1 && s < sides) { const w = v; ix[e++] = w; ix[e++] = w + 1; ix[e++] = w + W; ix[e++] = w + W; ix[e++] = w + 1; ix[e++] = w + W + 1; } v++; }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); G.setAttribute('tang', new THREE.BufferAttribute(tan, 4, true)); G.setAttribute('info', new THREE.BufferAttribute(inf, 4, true)); G.setIndex(new THREE.BufferAttribute(ix, 1)); return G;
}
// Hair on the face follows the skin it grows from: each root borrows the movement of the nearest bit of skin
export function follow(G, skin, deq, names) {
  const { n, R } = G.userData, p = skin.geometry.attributes.position, M = skin.geometry.morphAttributes.position, dict = skin.morphTargetDictionary, near = new Uint32Array(n), P = G.attributes.position.array, cell = 0.006, grid = new Map(), key = (x, y, z) => Math.round(x / cell) * 73856093 ^ Math.round(y / cell) * 19349663 ^ Math.round(z / cell) * 83492791, X = new Float32Array(p.count * 3); let y0 = 1e9; for (let i = 0; i < n; i++) y0 = Math.min(y0, P[i * R * 6 + 1]);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) * deq.w + deq.x, y = p.getY(i) * deq.w + deq.y, z = p.getZ(i) * deq.w + deq.z; X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z; if (y < y0 - 0.02) continue; const k = key(x, y, z); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  for (let i = 0; i < n; i++) { const o = i * R * 6, x = P[o], y = P[o + 1], z = P[o + 2]; let best = 1e9, bi = -1; for (let r = 1; r < 3 && bi < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const j of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) || []) { const d = (X[j * 3] - x) ** 2 + (X[j * 3 + 1] - y) ** 2 + (X[j * 3 + 2] - z) ** 2; if (d < best) { best = d; bi = j; } } near[i] = Math.max(bi, 0); }
  const list = [], out = {}; for (const nm of names) { const m = M[dict[nm]]; if (!m) continue; const a = new Float32Array(P.length); let any = 0; for (let i = 0; i < n; i++) { const j = near[i], x = m.getX(j) * deq.w, y = m.getY(j) * deq.w, z = m.getZ(j) * deq.w; if (x || y || z) any = 1; for (let q = i * R * 2, e = q + R * 2; q < e; q++) { a[q * 3] = x; a[q * 3 + 1] = y; a[q * 3 + 2] = z; } } if (any) { out[nm] = list.length; list.push(new THREE.BufferAttribute(a, 3)); } }
  if (list.length) { G.morphAttributes.position = list; G.morphTargetsRelative = true; } return out;
}

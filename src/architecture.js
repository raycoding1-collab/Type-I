// Builders for the city's solid parts. 1 unit = 10 metres.
import * as THREE from 'three';

// ---------------------------------------------------------------- noise on the CPU, for terrain and planting
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; }
export function fbm(x, y, o = 5) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; }
export function ridged(x, y, o = 6) { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.8); s += a * n; x = x * 2.07 + 13.7; y = y * 2.07 + 5.3; a *= .5; } return s; }
export const ss = THREE.MathUtils.smoothstep;

// ---------------------------------------------------------------- the bay
const ell = (x, z, cx, cz, rx, rz, a = 0) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dz = z - cz; return (1 - Math.hypot((dx * c + dz * s) / rx, (-dx * s + dz * c) / rz)) * Math.min(rx, rz); };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
const ISLES = [[92, -205, 30, 17, .3, 30], [150, -282, 40, 22, -.2, 44], [34, -360, 34, 20, .1, 34], [-52, -470, 64, 30, .15, 52], [236, -430, 60, 30, .1, 60], [66, -128, 9, 6, .4, 5]];
// signed distance to the shoreline, land positive
export function coast(x, z) {
  let s = z - 84 + 9 * Math.sin(x * .023 + .4) + 5 * Math.sin(x * .061);
  s = smax(s, -x - 126 - 30 * Math.sin(z * .0098 + .9) - 9 * Math.sin(z * .037), 26);
  s = smax(s, ell(x, z, -72, -42, 92, 36, .10), 22);
  s = smax(s, ell(x, z, 236, 0, 96, 132, -.25), 20);
  for (const i of ISLES) s = Math.max(s, ell(x, z, ...i));
  return s + (fbm(x * .035, z * .035, 4) - .47) * 15;
}
export function height(x, z) {
  const s = coast(x, z); if (s < 0) return Math.max(-9, s * .17);
  const back = ss(-z, 40, 330);                       // the range sits well behind the city, lower beside it
  let m = ss(-x, 175, 560) * (95 + 120 * back) * ridged(x * .0042 + 3, z * .0042, 5) * 1.5 + ss(-x, 128, 250) * 24 * fbm(x * .022, z * .022, 4);
  m += ss(z, 96, 260) * 82 * (.45 + .8 * ridged(x * .008, z * .008 + 4, 5));
  m += Math.exp(-(((x - 262) / 78) ** 2) - ((z - 6) / 92) ** 2) * 74 * (.4 + .9 * ridged(x * .011 + 7, z * .011, 5));
  let h = 1.0 * (1 - Math.exp(-s / 4)) + s * .012 + m * ss(s, 5, 95);
  for (const i of ISLES) { const e = ell(x, z, ...i); if (e > -6) h = Math.max(h, i[5] * Math.pow(ss(e, -3, Math.min(i[2], i[3])), .8) * (.45 + .8 * ridged(x * .03 + i[0], z * .03, 5)) * ss(e, -4, 4)); }
  // keep a low shoulder in front of the viewer
  const c = Math.min(1, 1.25 * Math.exp(-(((x - 12) / 74) ** 4) - ((z - 160) / 74) ** 4)); h = h * (1 - c) + Math.min(h, 1 + Math.max(0, z - 84) * .165 + fbm(x * .05, z * .05, 3) * 2.4 * ss(z, 90, 120)) * c;
  return h;
}

// ---------------------------------------------------------------- garden towers
// aM = (kind, occlusion, metres along the wall, metres up) with kind 0 slab, 1 glass, 2 planting, 3 bright trim
export class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
  v(p, n, c, m) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.m.push(m[0], m[1], m[2], m[3]); }
  quad(a, b, c, d, na, nb, nc, nd, col, ma, mb, mc, md) { this.v(a, na, col, ma); this.v(b, nb, col, mb); this.v(c, nc, col, mc); this.v(a, na, col, ma); this.v(c, nc, col, mc); this.v(d, nd, col, md); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4)); return g; }
}
export const CLAY = [.80, .775, .73], SAND = [.70, .655, .58], GLASS = [.10, .13, .145], LEAF = [.055, .10, .03], TRIM = [.80, .25, .13];
export const PROFILES = {
  spindle: t => (.66 + .42 * Math.sin(Math.PI * (t * .80 + .12))) * (1 - .42 * t ** 3) + .75 * Math.exp(-t * 26),
  taper: t => 1.02 - .62 * t ** 1.25 + .62 * Math.exp(-t * 22),
  waist: t => .74 + .34 * (2 * t - .95) ** 2 - .30 * t ** 4 + .4 * Math.exp(-t * 24),
  pillar: t => .92 - .20 * t + .10 * Math.sin(t * 9) + .3 * Math.exp(-t * 24) - .36 * ss(t, .86, 1),
};
// Returns the terrace edges, so that planting can be set on them.
export function tower(M, { x, z, y, h, r, lobes = 3, amp = .16, twist = 1, profile = 'spindle', fh = 1.15, seg = 40, clay = CLAY, turn = 0, lean = 0, edges, id = 0, over = .19, crown = true, ribs = 0 }) {
  const n = Math.max(2, Math.round(h / fh)), P = PROFILES[profile], th = Math.min(.20, fh * .2), dy = h / n;
  const at = (a, t, k, yy) => { const q = a - turn - twist * t, R = r * P(t) * k * (1 + amp * Math.cos(lobes * q) + amp * .22 * Math.cos(lobes * 2 * q + 1)); return [x + Math.cos(a) * R + lean * t * t * h, yy, z + Math.sin(a) * R]; };
  const N = (a, t) => { const e = .02, p = at(a - e, t, 1, 0), q = at(a + e, t, 1, 0), tx = q[0] - p[0], tz = q[2] - p[2], l = Math.hypot(tx, tz) || 1; return [tz / l, 0, -tx / l]; };
  const U = [0, 1, 0], D = [0, -1, 0];
  for (let i = 0; i <= n; i++) {
    const t = i / n, yb = y + i * dy, last = i === n, out = 1 + over * (last ? .3 : (i % 4 === 0 ? 1.25 : 1)), inn = 1 - .015;
    const per = 2 * Math.PI * r * P(t) * 10;
    for (let k = 0; k < seg; k++) {
      const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, na = N(a, t), nb = N(b, t);
      const oa = at(a, t, out, yb), ob = at(b, t, out, yb), oa2 = at(a, t, out, yb + th), ob2 = at(b, t, out, yb + th), ia = at(a, t, inn * .93, yb), ib = at(b, t, inn * .93, yb), ia2 = at(a, t, last ? .001 : inn * .93, yb + th), ib2 = at(b, t, last ? .001 : inn * .93, yb + th);
      M.quad(oa, oa2, ob2, ob, na, na, nb, nb, clay, [0, 1, 0, 0], [0, 1, 0, 1], [0, 1, 1, 1], [0, 1, 1, 0]);
      M.quad(oa2, ia2, ib2, ob2, U, U, U, U, last ? LEAF : clay, last ? [2, 1, 0, 0] : [0, .95, 0, 0], last ? [2, 1, 0, 0] : [0, .42, 0, 0], last ? [2, 1, 0, 0] : [0, .42, 0, 0], last ? [2, 1, 0, 0] : [0, .95, 0, 0]);
      if (i > 0) M.quad(oa, ob, ib, ia, D, D, D, D, clay, [0, .72, 0, 0], [0, .72, 0, 0], [0, .30, 0, 0], [0, .30, 0, 0]);
      if (!last) {
        const t2 = (i + 1) / n, ga = at(a, t, .93, yb + th), gb = at(b, t, .93, yb + th), gc = at(b, t2, .93, yb + dy), gd = at(a, t2, .93, yb + dy), u0 = k / seg * per + id * 977, u1 = (k + 1) / seg * per + id * 977, v0 = i * dy * 10, v1 = v0 + dy * 10;
        M.quad(ga, gd, gc, gb, na, na, nb, nb, GLASS, [1, .85, u0, v0], [1, .45, u0, v1], [1, .45, u1, v1], [1, .85, u1, v0]);
      }
    }
    if (edges) edges.push({ i, t, y: yb + th, at: (a, k = out * .955) => at(a, t, k, yb + th), r: r * P(t), last });
  }
  // ribs climb the crests, so the twist reads as one long line
  for (let k = 0; k < ribs; k++) {
    const C = []; for (let i = 0; i <= 40; i++) { const t = i / 40, p = at(turn + twist * t + k / ribs * Math.PI * 2, t, 1 + over * 1.02, y + t * h); C.push(new THREE.Vector3(...p)); }
    tube(M, new THREE.CatmullRomCurve3(C), Math.min(90, n * 2), q => r * (.050 - .030 * q), 7, clay, 0, 1.6);
  }
  if (crown) { const c = at(0, 1, 0, y + h), s = Math.max(.12, r * .05), top = h * .10; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2, f = (q, R, yy) => [c[0] + Math.cos(q) * R, yy, c[2] + Math.sin(q) * R], na = [Math.cos(a), 0, Math.sin(a)], nb = [Math.cos(b), 0, Math.sin(b)]; M.quad(f(a, s, y + h), f(a, s * .15, y + h + top), f(b, s * .15, y + h + top), f(b, s, y + h), na, na, nb, nb, clay, [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]); } }
}
export function tube(M, curve, n, rad, seg, col, kind = 0, sq = 1) {
  const fr = curve.computeFrenetFrames(n), up = new THREE.Vector3(0, 1, 0), P = [], S = [], V = [];
  for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n), t = fr.tangents[i], s = new THREE.Vector3().crossVectors(t, Math.abs(t.y) > .98 ? new THREE.Vector3(0, 0, 1) : up).normalize(), v = new THREE.Vector3().crossVectors(s, t).normalize(); P.push(p); S.push(s); V.push(v); }
  const L = curve.getLength() * 10, f = (i, a) => { const c = Math.cos(a), s = Math.sin(a), R = typeof rad === 'function' ? rad(i / n) : rad; return [[P[i].x + (S[i].x * c + V[i].x * s * sq) * R, P[i].y + (S[i].y * c + V[i].y * s * sq) * R, P[i].z + (S[i].z * c + V[i].z * s * sq) * R], [S[i].x * c + V[i].x * s, S[i].y * c + V[i].y * s, S[i].z * c + V[i].z * s]]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, A = f(i, a), B = f(i + 1, a), C = f(i + 1, b), D = f(i, b), K = typeof kind === 'function' ? kind((a + b) / 2) : kind, u0 = i / n * L, u1 = (i + 1) / n * L, v0 = a * 6, v1 = b * 6; M.quad(A[0], D[0], C[0], B[0], A[1], D[1], C[1], B[1], K === 1 ? GLASS : col, [K, .9, u0, v0], [K, .9, u0, v1], [K, .9, u1, v1], [K, .9, u1, v0]); }
}
export function box(M, cx, cy, cz, sx, sy, sz, col, kind = 0, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), f = (x, y, z) => [cx + x * c - z * s, cy + y, cz + x * s + z * c], g = (x, y, z) => [x * c - z * s, y, x * s + z * c];
  const X = sx / 2, Y = sy / 2, Z = sz / 2, F = [[[X, -Y, -Z], [X, Y, -Z], [X, Y, Z], [X, -Y, Z], [1, 0, 0]], [[-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z], [-X, -Y, -Z], [-1, 0, 0]], [[-X, Y, -Z], [-X, Y, Z], [X, Y, Z], [X, Y, -Z], [0, 1, 0]], [[-X, -Y, Z], [-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [0, -1, 0]], [[X, -Y, Z], [X, Y, Z], [-X, Y, Z], [-X, -Y, Z], [0, 0, 1]], [[-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], [X, -Y, -Z], [0, 0, -1]]];
  for (const q of F) { const n = g(...q[4]), m = [kind, .9, 0, 0]; M.quad(f(...q[0]), f(...q[1]), f(...q[2]), f(...q[3]), n, n, n, n, col, m, m, m, m); }
}

// ---------------------------------------------------------------- plants
// a lumpy crown: one icosphere pushed out by a few spheres
export function crown(detail, seed, lumps = 6) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), L = [];
  const r = i => hash(seed * 31 + i, seed * 7 + i * 3);
  for (let i = 0; i < lumps; i++) { const a = r(i) * 6.283, e = r(i + 50) * 1.1 - .1; L.push(new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))); }
  const ao = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let k = .70; for (const l of L) k = Math.max(k, .64 + .42 * ss(v.dot(l), .55, .97)); k += (noise(v.x * 5 + seed, v.y * 5 + v.z * 4) - .5) * .26;
    ao[i] = ss(k, .62, 1.05) * .55 + ss(v.y, -.8, .7) * .45; v.multiplyScalar(k); v.y *= v.y < 0 ? .55 : .86; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); // blend toward round normals so that crowns read as foliage, not facets
  const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize().multiplyScalar(.8).add(new THREE.Vector3().fromBufferAttribute(n, i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1)); g.deleteAttribute('uv'); return g;
}
export function palm(seed) {
  const pos = [], ao = [], r = i => hash(seed * 13 + i, i * 5 + seed), T = (a, b, c, k) => { for (const q of [a, b, c]) pos.push(...q); ao.push(k, k, k); };
  const H = 1.5 + r(1) * .7, bend = .25 + r(2) * .35, tr = y => [bend * y * y / (H * H), y, .08 * Math.sin(y)];
  for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) { const y0 = i / 9 * H, y1 = (i + 1) / 9 * H, a = k / 6 * 6.283, b = (k + 1) / 6 * 6.283, R0 = .055 - .025 * i / 9, R1 = .055 - .025 * (i + 1) / 9, f = (y, q, R) => { const c = tr(y); return [c[0] + Math.cos(q) * R, c[1], c[2] + Math.sin(q) * R]; }; T(f(y0, a, R0), f(y1, a, R1), f(y1, b, R1), -1); T(f(y0, a, R0), f(y1, b, R1), f(y0, b, R0), -1); }
  const top = tr(H), F = 15;
  for (let f = 0; f < F; f++) {
    const a = f / F * 6.283 + r(f) * .4, up = .15 + r(f + 20) * .85, L = .85 + r(f + 40) * .35, c = Math.cos(a), s = Math.sin(a), pt = t => { const d = L * t * (1 - .12 * t), y = up * .62 * L * t - (1.0 + .3 * up) * L * .72 * t * t; return [top[0] + c * d, top[1] + y, top[2] + s * d]; };
    const m = 20; for (let i = 1; i < m; i++) { const t = i / m, p = pt(t), q = pt(t + .7 / m), w = .30 * L * Math.sin(Math.PI * Math.min(1, t * .92 + .10)) ** .7; for (const e of [-1, 1]) { const tip = [p[0] + c * w * .55 - s * w * e, p[1] - w * .42, p[2] + s * w * .55 + c * w * e]; T(p, q, tip, .35 + .65 * t); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(ao, 1)); g.computeVertexNormals(); return g;
}

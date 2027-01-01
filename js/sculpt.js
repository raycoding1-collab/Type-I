// A tiny sculpting kit: describe a form as a distance function, then polygonise it
// with naive surface nets. Everything Vey is made of comes out of this file.

const { sqrt, abs, min, max, hypot } = Math;

export const cone = ([ax, ay, az], [bx, by, bz], r1, r2 = r1) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    let t = (px * dx + py * dy + pz * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
    return sqrt(qx * qx + qy * qy + qz * qz) - (r1 + (r2 - r1) * t);
  };
};

export const ball = ([cx, cy, cz], [rx, ry, rz]) => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = hypot(x / rx, y / ry, z / rz), k1 = hypot(x / rx / rx, y / ry / ry, z / rz / rz);
  return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};

// A ring lying flat, stretched by sx and sz, tipped so that its front sits `tip` lower.
export const ring = ([cx, cy, cz], R, r, sx = 1, sz = 1, tip = 0) => (x, y, z) => {
  x = (x - cx) / sx; z = (z - cz) / sz; y -= cy - tip * z / R;
  return hypot(hypot(x, z) - R, y) - r;
};

export const chain = (pts, radii, k = 0.02) =>
  blend(k, ...pts.slice(1).map((p, i) => cone(pts[i], p, radii[i], radii[i + 1])));

export const blend = (k, ...fs) => (x, y, z) => {
  let d = fs[0](x, y, z);
  for (let i = 1; i < fs.length; i++) {
    const e = fs[i](x, y, z), h = max(k - abs(d - e), 0) / k;
    d = min(d, e) - h * h * k * 0.25;
  }
  return d;
};

export const carve = (k, a, ...bs) => (x, y, z) => {
  let d = a(x, y, z);
  for (const b of bs) {
    const e = -b(x, y, z), h = max(k - abs(d - e), 0) / k;
    d = max(d, e) + h * h * k * 0.25;
  }
  return d;
};

export const keep = (a, b) => (x, y, z) => max(a(x, y, z), b(x, y, z));
export const grow = (a, r) => (x, y, z) => a(x, y, z) - r;
export const warp = (a, w) => (x, y, z) => a(x, y, z) + w(x, y, z);
export const deep = (a, s, cz = 0) => (x, y, z) => a(x, y, cz + (z - cz) * s) / max(s, 1); // flatten front to back
export const above = (h) => (x, y) => h - y;
export const below = (h) => (x, y) => y - h;
// Half-space in front of the plane through p facing n
export const beyond = ([px, py, pz], [nx, ny, nz]) => {
  const l = hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
  return (x, y, z) => -((x - px) * nx + (y - py) * ny + (z - pz) * nz);
};
export const mirror = (f) => (x, y, z) => f(-x, y, z);

export function sculpt(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz), B = 4, reach = B * h * 0.87 + h;

  // Sample in blocks, and skip every block that is clearly all inside or all outside.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(x0 + (i + 1.5) * h, y0 + (j + 1.5) * h, z0 + (k + 1.5) * h), far = abs(d) > reach * 1.6;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++)
      v[at(a, b, c)] = far ? d : f(x0 + a * h, y0 + b * h, z0 + c * h);
  }

  const P = [], N = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const c = new Float32Array(8), e = h * 0.45;

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let q = 0; q < 8; q++) { c[q] = v[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) {
      if ((m >> a & 1) === (m >> b & 1)) continue;
      const t = c[a] / (c[a] - c[b]);
      x += (a & 1) + t * ((b & 1) - (a & 1));
      y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1));
      z += (a >> 2) + t * ((b >> 2) - (a >> 2));
      n++;
    }
    x = x0 + (i + x / n) * h; y = y0 + (j + y / n) * h; z = z0 + (k + z / n) * h;
    let gx = 0, gy = 1, gz = 0;
    for (let s = 0; s < 2; s++) {
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const g = hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
      const d = max(-h * 0.5, min(h * 0.5, f(x, y, z))) * 0.8;
      x -= gx * d; y -= gy * d; z -= gz * d;
    }
    id[at(i, j, k)] = P.length / 3;
    P.push(x, y, z); N.push(gx, gy, gz);
  }

  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    a *= 3; b *= 3; c *= 3; d *= 3;
    const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2];
    const wx = P[d] - P[b], wy = P[d + 1] - P[b + 1], wz = P[d + 2] - P[b + 2];
    const s = (uy * wz - uz * wy) * (N[a] + N[c]) + (uz * wx - ux * wz) * (N[a + 1] + N[c + 1]) + (ux * wy - uy * wx) * (N[a + 2] + N[c + 2]);
    a /= 3; b /= 3; c /= 3; d /= 3;
    if (s > 0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j, k)], id[at(i, j - 1, k)], id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)]);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i, j, k)], id[at(i - 1, j, k)], id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)]);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i, j, k)], id[at(i - 1, j, k)], id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)]);
  }
  return { P, N, I };
}

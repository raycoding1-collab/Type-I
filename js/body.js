// Vey: a masked lamplighter, sculpted at load time and driven by inverse kinematics and cloth.
import * as THREE from 'three';
import { cone, ball, ring, chain, blend, carve, keep, grow, warp, deep, above, below, beyond, mirror, sculpt } from './sculpt.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------- bind pose
// Vey faces +z; their left is +x. Arms hang at 45 degrees.
const B = {
  hips: [0, 0.97, 0], belly: [0, 1.09, 0], chest: [0, 1.25, 0], neck: [0, 1.48, -0.01], head: [0, 1.58, 0],
  upL: [0.17, 1.43, -0.005], foL: [0.361, 1.239, -0.005], haL: [0.545, 1.055, -0.005],
  upR: [-0.17, 1.43, -0.005], foR: [-0.361, 1.239, -0.005], haR: [-0.545, 1.055, -0.005],
  thL: [0.09, 0.94, 0], shL: [0.112, 0.51, 0.015], ftL: [0.125, 0.085, -0.01],
  thR: [-0.09, 0.94, 0], shR: [-0.112, 0.51, 0.015], ftR: [-0.125, 0.085, -0.01],
};
const TIP = {
  hips: [0, 1.05, 0], belly: B.chest, chest: [0, 1.45, 0], neck: B.head, head: [0, 1.85, 0],
  upL: B.foL, foL: B.haL, haL: [0.62, 0.98, 0], upR: B.foR, foR: B.haR, haR: [-0.62, 0.98, 0],
  thL: B.shL, shL: B.ftL, ftL: [0.14, 0.03, 0.14], thR: B.shR, shR: B.ftR, ftR: [-0.14, 0.03, 0.14],
};
const NAMES = Object.keys(B), IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ARM = [dist(B.upL, B.foL), dist(B.foL, B.haL)], LEG = [dist(B.thL, B.shL), dist(B.shL, B.ftL)];

// ---------------------------------------------------------------- materials
export const COL = { ivory: '#efe6d6', ink: '#1d1b26', cloth: '#2b2937', skin: '#9a5a3c', wrap: '#cfc2ac', steel: '#8b8794', white: '#ffffff' };
const ramp = new THREE.DataTexture(new Uint8Array([70, 70, 168, 255, 255, 255]), 6, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;

export const look = { // shared by everything that is cel shaded
  uAccent: { value: new THREE.Color('#ff5a1f') }, uRim: { value: new THREE.Color('#ffb02e') },
  uShade: { value: new THREE.Color('#5a1020') }, uRimPower: { value: 1 }, uGlow: { value: 0 }, uTime: { value: 0 },
};

// Toon base plus coloured shadows, a hard rim light and light rising from the floor.
export function toon(opts = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: !!opts.vertexColors, color: opts.color ?? '#ffffff', side: opts.side ?? THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look, opts.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n#define TOON_V\nvarying vec2 vAux; varying vec3 vObj; varying vec3 vW; ${opts.aux ? 'attribute vec2 aux;' : ''}\n${opts.vhead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAux = ${opts.aux ? 'aux' : 'vec2(0.)'}; vObj = position;\n${opts.vbody || ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\nvec4 wq = vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix*wq;\n#endif\nvW = (modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vAux; varying vec3 vObj; varying vec3 vW; uniform vec3 uAccent,uRim,uShade; uniform float uRimPower,uGlow,uTime;\n${opts.fhead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uAccent, vAux.x);\n${opts.fcolor || ''}`)
      .replace('#include <opaque_fragment>', `
        vec3 vdir = normalize(vViewPosition);
        float fres = 1. - saturate(dot(normal, vdir));
        float band = smoothstep(.0,.55, dot(outgoingLight, vec3(.3,.6,.1)) / max(.02, dot(diffuseColor.rgb, vec3(.3,.6,.1))) );
        outgoingLight = mix(diffuseColor.rgb * uShade, outgoingLight, band);
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float side = .35 + .65*smoothstep(-.3,.6, abs(wn.x) + wn.y*.4);
        float rim = smoothstep(.62,.68, fres*side + .03*uGlow);
        outgoingLight = mix(outgoingLight, uRim*1.15, rim * uRimPower * .85);
        outgoingLight += uRim * .28 * uRimPower * (1.+uGlow*.4) * smoothstep(.1,-.9, wn.y);
        outgoingLight += uRim * vAux.y * (.9 + uGlow*1.4);
        ${opts.ffinal || ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => JSON.stringify([opts.key || '', !!opts.aux, !!opts.vertexColors, opts.vbody, opts.fcolor, opts.ffinal]);
  return m;
}

export function outline(width = 0.006, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ color: '#120d18', side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${opts.vhead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opts.vbody || ''}`)
      .replace('#include <skinning_vertex>', `
      #ifdef USE_SKINNING
        #include <skinning_vertex>
        transformed += normalize(objectNormal) * ${width.toFixed(4)};
      #else
        transformed += normal * ${width.toFixed(4)};
      #endif`);
  };
  m.customProgramCacheKey = () => 'outline' + width + (opts.vbody || '');
  return m;
}

// ---------------------------------------------------------------- the sculpture
const armAt = (s, t, out = 0, z = 0) => [s * (0.17 + 0.375 * t + out * 0.707), 1.43 - 0.375 * t + out * 0.707, -0.005 + z];
const parts = [];
const part = (name, f, lo, hi, h, color, bones, extra = {}) => parts.push({ name, f, lo, hi, h, color, bones, ...extra });
const pair = (name, f, lo, hi, h, color, bones, extra) => {
  part(name + 'L', f, lo, hi, h, color, bones.map((b) => b.replace('*', 'L')), extra);
  part(name + 'R', mirror(f), [-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]], h, color, bones.map((b) => b.replace('*', 'R')), extra);
};

// Torso, undersuit and neck
const torso = deep(blend(0.07, ball([0, 1.34, 0], [0.165, 0.155, 0.15]), cone([0, 1.0, 0], [0, 1.25, 0], 0.118, 0.13), cone([-0.13, 1.41, 0], [0.13, 1.41, 0], 0.062)), 1.28);
part('suit', blend(0.03, torso, cone([0, 1.4, -0.01], [0, 1.53, -0.005], 0.06, 0.05)), [-0.24, 0.9, -0.2], [0.24, 1.55, 0.2], 0.01, 'ink', ['hips', 'belly', 'chest', 'neck']);
part('throat', cone([0, 1.5, -0.005], [0, 1.6, 0.0], 0.047), [-0.07, 1.44, -0.07], [0.07, 1.66, 0.07], 0.01, 'skin', ['neck', 'head']);

// Jacket: cropped body with an open front, wide sleeves, dark cuffs
const coat = grow(torso, 0.02);
const vee = (x, y, z) => Math.max((Math.abs(x + (y - 1.1) * 0.12) - 0.012 - Math.max(0, y - 1.16) * 0.3) * 0.93, -z);
part('jacket', carve(0.012, keep(warp(blend(0.03, coat, deep(cone([0, 1.1, 0], [0, 1.16, 0], 0.158, 0.14), 1.2)), (x, y, z) => 0.003 * sin(y * 60 + x * 30) * smooth(1.34, 1.16, y)), above(1.085)), vee, grow(deep(cone([0, 1.0, 0], [0, 1.15, 0], 0.15, 0.125), 1.25), -0.004)),
  [-0.26, 1.06, -0.2], [0.26, 1.53, 0.2], 0.0085, 'ivory', ['belly', 'chest', 'upL', 'upR']);
const sleeve = (g) => blend(0.03, cone(armAt(1, -0.02), armAt(1, 0.46), 0.071 + g, 0.07 + g), cone(armAt(1, 0.48), armAt(1, 0.82), 0.068 + g, 0.09 + g));
const fold = (x, y, z) => { const t = (x - y + 1.26) / 0.75; return 0.0045 * sin(t * 42 + z * 26 + sin(z * 40) * 0.8) * smooth(0.15, 0.4, t) * smooth(0.95, 0.6, t); };
const cuffEnd = beyond(armAt(1, 0.72), [-1, 1, 0]);
const bore = cone(armAt(1, 0.5), armAt(1, 0.9), 0.045, 0.098);
pair('sleeve', carve(0.008, keep(warp(sleeve(0), fold), cuffEnd), bore), [0.06, 1.0, -0.14], [0.6, 1.53, 0.14], 0.0085, 'ivory', ['chest', 'up*', 'fo*']);
pair('cuff', carve(0.004, keep(keep(sleeve(0.008), beyond(armAt(1, 0.79), [-1, 1, 0])), beyond(armAt(1, 0.7), [1, -1, 0])), bore), [0.34, 0.98, -0.14], [0.6, 1.26, 0.14], 0.0075, 'ink', ['fo*']);
pair('forearm', warp(cone(armAt(1, 0.45), armAt(1, 1.0), 0.042, 0.031), (x, y) => 0.0022 * sin((x - y) * 190)), [0.3, 1.0, -0.06], [0.6, 1.3, 0.06], 0.0075, 'wrap', ['up*', 'fo*']);
// One shoulder carries the lamplighter's guard
part('guard', carve(0.01, keep(blend(0.02, ball([0.2, 1.45, -0.005], [0.105, 0.1, 0.11]), ball([0.245, 1.4, -0.005], [0.1, 0.085, 0.118])), beyond([0.2, 1.4, 0], [0.9, 1, 0])), ball([0.19, 1.4, -0.005], [0.095, 0.1, 0.1])),
  [0.05, 1.26, -0.16], [0.38, 1.6, 0.16], 0.0085, 'ink', ['upL', 'chest'], { edge: 1 });

// Scarf, heaped around the neck
part('scarf', warp(blend(0.018, ring([0, 1.485, -0.005], 0.096, 0.036, 1.16, 1.0, 0.02), ring([0, 1.53, 0.0], 0.084, 0.033, 1.08, 1.0, 0.03), ring([0.012, 1.505, 0.01], 0.1, 0.03, 1.08, 1.03, -0.02), ball([-0.055, 1.49, -0.11], [0.045, 0.04, 0.035])),
  (x, y, z) => 0.004 * sin(Math.atan2(z, x) * 9 + y * 50)), [-0.2, 1.4, -0.2], [0.2, 1.6, 0.2], 0.0085, 'accent', ['chest', 'neck']);

// Trousers, sash, boots
const leg = blend(0.05, cone([0.088, 0.93, 0], [0.114, 0.52, 0.012], 0.1, 0.09), cone([0.114, 0.52, 0.012], [0.122, 0.36, 0], 0.09, 0.106), cone([0.122, 0.36, 0], [0.124, 0.24, -0.006], 0.106, 0.062));
const crease = (x, y, z) => 0.006 * sin(y * 62 + z * 30 + sin(x * 40) * 1.3) * (smooth(0.62, 0.44, y) * smooth(0.22, 0.3, y) + 0.4 * smooth(0.7, 0.9, y) * smooth(1, 0.94, y));
pair('leg', warp(keep(leg, (x) => -x - 0.01), crease), [-0.02, 0.15, -0.16], [0.26, 1.06, 0.16], 0.0095, 'cloth', ['hips', 'th*', 'sh*']);
part('seat', deep(blend(0.06, ball([0, 0.96, 0], [0.155, 0.1, 0.13]), ball([0.075, 0.91, -0.02], [0.095, 0.1, 0.12]), ball([-0.075, 0.91, -0.02], [0.095, 0.1, 0.12])), 1.05), [-0.2, 0.78, -0.18], [0.2, 1.08, 0.18], 0.0095, 'cloth', ['hips', 'thL', 'thR']);
part('sash', warp(blend(0.012, ring([0, 1.055, 0], 0.119, 0.03, 1.12, 0.92, 0.006), ring([0, 1.02, 0], 0.126, 0.031, 1.13, 0.95, -0.008), ball([0.1, 1.03, 0.085], [0.036, 0.036, 0.03])), (x, y, z) => 0.002 * sin(y * 260 + x * 8)), [-0.2, 0.96, -0.17], [0.2, 1.12, 0.17], 0.008, 'ink', ['hips', 'belly']);
pair('shin', warp(cone([0.124, 0.29, -0.004], [0.125, 0.1, -0.01], 0.05, 0.041), (x, y) => 0.003 * sin(y * 170)), [0.05, 0.05, -0.08], [0.2, 0.36, 0.07], 0.008, 'wrap', ['sh*', 'ft*']);
const shoe = blend(0.05, ball([0.128, 0.06, -0.015], [0.052, 0.062, 0.062]), ball([0.136, 0.042, 0.085], [0.056, 0.046, 0.088]), cone([0.125, 0.1, -0.012], [0.125, 0.15, -0.01], 0.05, 0.053));
pair('boot', keep(keep(shoe, above(0.018)), below(0.158)), [0.05, 0.0, -0.1], [0.22, 0.19, 0.2], 0.0078, 'ivory', ['sh*', 'ft*']);
pair('sole', keep(grow(shoe, 0.007), below(0.024)), [0.05, -0.02, -0.11], [0.22, 0.05, 0.21], 0.0078, 'ink', ['ft*']);

// Head and hair
part('skull', blend(0.03, ball([0, 1.7, -0.005], [0.09, 0.115, 0.1]), ball([0, 1.63, 0.025], [0.062, 0.06, 0.06])), [-0.13, 1.54, -0.14], [0.13, 1.85, 0.13], 0.01, 'skin', ['head']);
const locks = [ // [root, mid, tip, radius]
  [[0.06, 1.8, 0.04], [0.13, 1.84, 0.045], [0.17, 1.77, 0.07], 0.034], [[-0.02, 1.8, 0.07], [-0.07, 1.84, 0.105], [-0.118, 1.775, 0.11], 0.032],
  [[0.05, 1.79, 0.04], [0.125, 1.82, 0.05], [0.15, 1.7, 0.07], 0.034], [[-0.05, 1.79, 0.04], [-0.12, 1.81, 0.05], [-0.15, 1.69, 0.06], 0.036],
  [[0.08, 1.74, -0.01], [0.13, 1.72, 0.0], [0.135, 1.6, 0.03], 0.034], [[-0.08, 1.74, -0.01], [-0.13, 1.71, 0.0], [-0.135, 1.58, 0.02], 0.034],
  [[-0.01, 1.82, 0.02], [-0.06, 1.89, 0.0], [-0.15, 1.905, -0.05], 0.036], [[0.04, 1.82, 0.0], [0.09, 1.87, -0.04], [0.17, 1.865, -0.1], 0.036],
  [[0, 1.81, -0.05], [0.0, 1.88, -0.11], [-0.05, 1.9, -0.2], 0.038], [[0.07, 1.72, -0.07], [0.12, 1.68, -0.11], [0.15, 1.6, -0.14], 0.036],
  [[-0.07, 1.72, -0.07], [-0.12, 1.68, -0.11], [-0.15, 1.58, -0.13], 0.036], [[0, 1.66, -0.09], [0.03, 1.6, -0.13], [0.05, 1.53, -0.16], 0.04], [[-0.04, 1.67, -0.09], [-0.05, 1.6, -0.13], [-0.08, 1.55, -0.17], 0.038],
];
const scalp = keep(ball([0, 1.715, -0.02], [0.113, 0.12, 0.118]), blend(0.02, beyond([0, 1.77, 0.05], [0, 1, -1.3]), (x, y, z) => z + 0.0));
part('hair', blend(0.02, scalp, ...locks.map(([a, b, c, r]) => blend(0.01, cone(a, b, r, r * 0.8), cone(b, c, r * 0.8, 0.004)))),
  [-0.2, 1.48, -0.25], [0.2, 1.95, 0.17], 0.0078, 'ink', ['head'], { aux: (x, y, z) => { const t = smooth(0.15, 0.235, Math.hypot(x, y - 1.7, z + 0.02)); return [t * 0.95, t * 0.35]; } });
part('tie', ring([0, 0, 0], 0.026, 0.017), [-0.06, -0.03, -0.06], [0.06, 0.03, 0.06], 0.0065, 'ivory', ['head'], { move: [0, 1.79, -0.135], tilt: -0.9 });

// Porcelain mask with a single swept crest
const faceShape = blend(0.05, ball([0, 1.7, 0.012], [0.1, 0.118, 0.122]), cone([0, 1.63, 0.06], [0, 1.592, 0.074], 0.05, 0.026), ball([0, 1.682, 0.125], [0.014, 0.03, 0.02]));
const mask = carve(0.006, keep(faceShape, beyond([0, 1.7, 0.03], [0, -0.12, 1])), grow(faceShape, -0.014));
const crest = chain([[0.036, 1.775, 0.108], [0.068, 1.85, 0.142], [0.094, 1.94, 0.13], [0.096, 2.04, 0.075]], [0.024, 0.02, 0.013, 0.003], 0.01);

// ---------------------------------------------------------------- hands
const fingerLen = [[0.034, 0.03, 0.024], [0.041, 0.027, 0.022], [0.045, 0.03, 0.023], [0.041, 0.028, 0.022], [0.032, 0.022, 0.019]];
const fingerRad = [0.0155, 0.0135, 0.014, 0.0132, 0.0118];
// Knuckles in hand space: +y along the fingers, +z out of the palm, thumb towards +x (right hand)
const knuckle = [[0.033, 0.022, 0.012], [0.029, 0.083, 0], [0.01, 0.088, -0.002], [-0.01, 0.084, -0.001], [-0.028, 0.075, 0.003]];

export async function build(progress, coarse = 1) {
  const bones = NAMES.map((n) => { const b = new THREE.Bone(); b.name = n; b.position.set(...B[n]); return b; });
  const inverses = NAMES.map((n) => new THREE.Matrix4().makeTranslation(-B[n][0], -B[n][1], -B[n][2]));
  const root = new THREE.Group(); root.add(...bones);

  const pos = [], nor = [], col = [], aux = [], si = [], sw = [], index = [];
  const c = new THREE.Color();
  const seg = (n, x, y, z) => { // distance to a bone
    const a = B[n], b = TIP[n], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
  };

  let done = 0;
  for (const p of parts) {
    const m = sculpt(p.f, p.lo, p.hi, p.h * coarse), base = pos.length / 3;
    c.set(COL[p.color] || '#ffffff');
    for (let i = 0; i < m.P.length; i += 3) {
      let x = m.P[i], y = m.P[i + 1], z = m.P[i + 2], nx = m.N[i], ny = m.N[i + 1], nz = m.N[i + 2];
      if (p.move) { // parts sculpted at the origin
        const s = sin(p.tilt), k = cos(p.tilt);
        [y, z] = [y * k - z * s, y * s + z * k]; [ny, nz] = [ny * k - nz * s, ny * s + nz * k];
        x += p.move[0]; y += p.move[1]; z += p.move[2];
      }
      pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b);
      aux.push(...(p.aux ? p.aux(x, y, z) : [p.color === 'accent' ? 1 : 0, 0]));
      const w = p.bones.map((n) => [IDX[n], 1 / Math.pow(seg(n, x, y, z) + 0.012, 5)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = w.reduce((a, b) => a + b[1], 0);
      for (let k = 0; k < 4; k++) { si.push(w[k] ? w[k][0] : 0); sw.push(w[k] ? w[k][1] / sum : 0); }
    }
    for (const i of m.I) index.push(base + i);
    progress(++done / (parts.length + 3));
    if (done % 3 === 0) await new Promise((r) => setTimeout(r));
  }

  // Hands: rigid pieces, one bone per joint, modelled straight in bone space.
  const hands = {};
  const rigid = (m, bone, color, flip) => {
    const base = pos.length / 3, id = bones.indexOf(bone); c.set(COL[color]);
    for (let i = 0; i < m.P.length; i += 3) {
      pos.push(m.P[i] * flip, m.P[i + 1], m.P[i + 2]); nor.push(m.N[i] * flip, m.N[i + 1], m.N[i + 2]);
      col.push(c.r, c.g, c.b); aux.push(0, 0); si.push(id, 0, 0, 0); sw.push(1, 0, 0, 0);
    }
    for (let i = 0; i < m.I.length; i += 3) flip > 0 ? index.push(base + m.I[i], base + m.I[i + 1], base + m.I[i + 2]) : index.push(base + m.I[i], base + m.I[i + 2], base + m.I[i + 1]);
  };
  const palm = sculpt(blend(0.022, cone([0.018, 0.018, 0], [0.024, 0.078, 0], 0.019, 0.0165), cone([0.004, 0.016, 0], [0.006, 0.08, -0.001], 0.02, 0.017), cone([-0.014, 0.018, 0], [-0.02, 0.07, 0], 0.018, 0.0155), cone([0.022, 0.014, 0.006], [0.033, 0.036, 0.012], 0.019, 0.016), cone([0, -0.02, 0], [0, 0.02, 0], 0.027, 0.026)), [-0.06, -0.06, -0.04], [0.07, 0.11, 0.05], 0.006);
  const band = sculpt(ring([0, -0.012, 0], 0.028, 0.009), [-0.05, -0.03, -0.05], [0.05, 0.01, 0.05], 0.0055);
  for (const s of ['L', 'R']) {
    const flip = s === 'R' ? 1 : -1, hand = bones[IDX['ha' + s]], fingers = [];
    const extra = (parent, p) => { const b = new THREE.Bone(); b.position.set(...p); parent.add(b); bones.push(b); inverses.push(new THREE.Matrix4()); return b; };
    const wrist = extra(hand, [0, 0, 0]);
    rigid(palm, wrist, 'skin', flip); rigid(band, wrist, 'ink', flip);
    knuckle.forEach((k, f) => {
      let parent = wrist, at = [k[0] * flip, k[1], k[2]]; const js = [];
      fingerLen[f].forEach((l, j) => {
        const b = extra(parent, at), r = fingerRad[f] * (1 - j * 0.1);
        rigid(sculpt(cone([0, 0, 0], [0, l, 0], r, r * 0.92), [-0.025, -0.025, -0.025], [0.025, l + 0.025, 0.025], 0.0055), b, 'skin', 1);
        js.push(b); parent = b; at = [0, l, 0];
      });
      fingers.push(js);
    });
    hands[s] = { bone: hand, fingers, flip };
  }
  progress(0.95); await new Promise((r) => setTimeout(r));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(index);

  const skeleton = new THREE.Skeleton(bones, inverses), I = new THREE.Matrix4();
  const skinned = (mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(skeleton, I); m.frustumCulled = false; return m; };
  const body = skinned(toon({ key: 'body', aux: 1, vertexColors: 1 })), ink = skinned(outline(0.0055));
  body.castShadow = body.receiveShadow = true;

  // Mask: rigid, with painted features drawn in the shader
  const face = { uEyeL: { value: new THREE.Vector4() }, uEyeR: { value: new THREE.Vector4() }, uMouth: { value: new THREE.Vector4() }, uEye2: { value: new THREE.Vector4() }, uEyeCol: { value: new THREE.Color() } };
  const headBone = bones[IDX.head], maskGroup = new THREE.Group(); maskGroup.position.set(-B.head[0], -B.head[1], -B.head[2]); headBone.add(maskGroup);
  const solid = (f, lo, hi, h) => { const m = sculpt(f, lo, hi, h), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.N, 3)); g.setIndex(m.I); return g; };
  const maskGeo = solid(mask, [-0.13, 1.54, -0.02], [0.13, 1.84, 0.17], 0.0065), crestGeo = solid(crest, [-0.02, 1.72, 0.02], [0.14, 2.07, 0.18], 0.007);
  const maskMat = toon({
    key: 'mask', color: '#fbf5ea', uniforms: face,
    fhead: `uniform vec4 uEyeL,uEyeR,uMouth,uEye2; uniform vec3 uEyeCol;
      // e = width, height, tilt, lid (0 open .. 1 shut); gaze in uEye2.xy, ring in z, pupil in w
      float eye(vec2 p, vec4 e, float s){ p.x*=s; float c=cos(e.z), n=sin(e.z); p=mat2(c,n,-n,c)*p;
        float d = (length(p/max(e.xy,vec2(1e-4)))-1.)*min(e.x,e.y); d = max(d, p.y - e.y*(1.-2.*e.w)); 
        d = mix(d, abs(length(p)-e.x*.8)-.0042, uEye2.z); return d; }
      float line(float d){ float w=fwidth(d); return 1.-smoothstep(-w,w,d); }`,
    fcolor: `vec2 q = vObj.xy - vec2(0.,1.694); float front = step(.03, vObj.z);
      float dl = eye(q-vec2(.042,0.), uEyeL, 1.), dr = eye(q-vec2(-.042,0.), uEyeR, -1.), de = min(dl,dr);
      float sock = line(de-.0055)*front, eyeM = line(de)*front;
      vec2 mq = q - vec2(uMouth.z*.02, -.062); float my = mq.y - uMouth.x*mq.x*mq.x*60. - uMouth.z*mq.x*.5;
      float mth = max(abs(my)-.0018-uMouth.w*max(0.,1.-pow(mq.x/uMouth.y,2.)), abs(mq.x)-uMouth.y);
      float mark = max(abs(q.x+.0)-(.010*smoothstep(.1,.045,q.y)+.0015), max(.043-q.y, q.y-.13));
      float tear = max(abs(q.x+.045)-.0038*smoothstep(-.075,-.02,q.y), max(q.y+.018, -q.y-.075));
      float blush = min(min(mark, tear), 1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, line(blush)*front);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012,.009,.02), max(sock, line(mth)*front));`,
    ffinal: `vec2 g = uEye2.xy*.004; float core = smoothstep(.0,.006,-de);
      outgoingLight = mix(outgoingLight, mix(uEyeCol*1.25, uEyeCol*2.6+.4, core), eyeM);`,
  });
  const maskMesh = new THREE.Mesh(maskGeo, maskMat), crestMesh = new THREE.Mesh(crestGeo, toon({ key: 'crest', color: '#fbf5ea', fcolor: 'diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, smoothstep(1.9,1.91,vObj.y));' }));
  const maskInk = new THREE.Mesh(maskGeo, outline(0.005)), crestInk = new THREE.Mesh(crestGeo, outline(0.005));
  maskGroup.add(maskMesh, crestMesh, maskInk, crestInk);
  for (const m of maskGroup.children) m.frustumCulled = false;
  maskMesh.castShadow = crestMesh.castShadow = true;

  const group = new THREE.Group(); group.add(root, body, ink);
  const rig = new Rig(root, bones, hands, face), cloth = new Wardrobe(rig); group.add(...cloth.meshes);
  progress(1);
  return { group, rig, cloth, skeleton, triangles: index.length / 3 };
}

// ---------------------------------------------------------------- posing
const basis = (d, n, out) => { const a = d.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return out.makeBasis(a, b, a.clone().cross(b)); };
const bindOf = (a, b, pole) => { const d = V(...b).sub(V(...a)); return basis(d, d.clone().cross(V(...pole)), new THREE.Matrix4()).invert(); };
const BIND = { armL: bindOf(B.upL, B.haL, [0, 0, -1]), armR: bindOf(B.upR, B.haR, [0, 0, -1]), thL: bindOf(B.thL, B.shL, [0, 0, 1]), shL: bindOf(B.shL, B.ftL, [0, 0, 1]), thR: bindOf(B.thR, B.shR, [0, 0, 1]), shR: bindOf(B.shR, B.ftR, [0, 0, 1]) };

class Rig {
  constructor(root, bones, hands, face) {
    this.root = root; this.hands = hands; this.face = face;
    this.b = Object.fromEntries(NAMES.map((n, i) => [n, bones[i]]));
    this.m = new THREE.Matrix4(); this.e = new THREE.Euler();
  }
  euler(a, k = 1) { return Q().setFromEuler(this.e.set(a[0] * k, a[1] * k, a[2] * k, 'YXZ')); }
  off(from, to, q) { return V(...B[to]).sub(V(...B[from])).applyQuaternion(q); }

  limb(a, b, c, S, T, pole, L, ba, bb) {
    const d = T.clone().sub(S); let l = d.length(); const reach = (L[0] + L[1]) * 0.998;
    if (l > reach) { d.multiplyScalar(reach / l); l = reach; }
    l = Math.max(l, Math.abs(L[0] - L[1]) + 0.01);
    const dir = d.clone().normalize(), n = dir.clone().cross(pole.clone().sub(S)).normalize();
    const side = n.clone().cross(dir); // towards the pole
    const x = (L[0] ** 2 - L[1] ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L[0] ** 2 - x * x));
    const E = S.clone().addScaledVector(dir, x).addScaledVector(side, h), W = S.clone().addScaledVector(dir, l);
    a.position.copy(S); a.quaternion.setFromRotationMatrix(basis(E.clone().sub(S), n, this.m).multiply(ba));
    b.position.copy(E); b.quaternion.setFromRotationMatrix(basis(W.clone().sub(E), n, this.m).multiply(bb));
    c.position.copy(W);
    return W;
  }

  apply(p) { // p: a flat pose object, all in Vey's own space
    const b = this.b;
    const qh = this.euler(p.hipR), qb = qh.clone().multiply(this.euler(p.spine, 0.5)), qc = qb.clone().multiply(this.euler(p.spine, 0.5)).multiply(this.euler(p.chest));
    b.hips.position.set(...p.hipP); b.hips.quaternion.copy(qh);
    b.belly.position.copy(b.hips.position).add(this.off('hips', 'belly', qh)); b.belly.quaternion.copy(qb);
    b.chest.position.copy(b.belly.position).add(this.off('belly', 'chest', qb)); b.chest.quaternion.copy(qc);
    const head = this.euler(p.head), neck = qc.clone().slerp(head, 0.5);
    b.neck.position.copy(b.chest.position).add(this.off('chest', 'neck', qc)); b.neck.quaternion.copy(neck);
    b.head.position.copy(b.neck.position).add(this.off('neck', 'head', neck)); b.head.quaternion.copy(head);
    for (const s of ['L', 'R']) {
      const S = b.chest.position.clone().add(this.off('chest', 'up' + s, qc)); S.y += p.shrug[s === 'L' ? 0 : 1];
      this.limb(b['up' + s], b['fo' + s], b['ha' + s], S, V(...p['hand' + s]), V(...p['elbow' + s]), ARM, BIND['arm' + s], BIND['arm' + s]);
      // Hand: fingers along `aim`, palm facing `palm`
      const y = V(...p['aim' + s]).normalize(), z = V(...p['palm' + s]); z.addScaledVector(y, -z.dot(y)).normalize();
      b['ha' + s].quaternion.setFromRotationMatrix(this.m.makeBasis(y.clone().cross(z), y, z));
      const H = this.hands[s], curl = p['curl' + s], spread = p.spread[s === 'L' ? 0 : 1];
      H.fingers.forEach((js, f) => js.forEach((j, k) => {
        if (f === 0) j.rotation.set(curl[0] * [0.5, 0.7, 0.8][k], k ? 0 : -H.flip * curl[0] * 0.5, k ? H.flip * curl[0] * 0.35 : -H.flip * (0.75 - curl[0] * 0.55));
        else j.rotation.set(curl[f] * [1.45, 1.65, 1.1][k], 0, k ? 0 : -H.flip * (2.3 - f) * (0.05 + spread * 0.13) * (1 - Math.min(1, curl[f])));
      }));
      const J = b.hips.position.clone().add(this.off('hips', 'th' + s, qh)), foot = p['foot' + s];
      this.limb(b['th' + s], b['sh' + s], b['ft' + s], J, V(foot[0], foot[1], foot[2]), V(...p['knee' + s]), LEG, BIND['th' + s], BIND['sh' + s]);
      b['ft' + s].quaternion.copy(this.euler([foot[3], foot[4], foot[5] || 0]));
    }
    this.root.position.set(...p.at); this.root.rotation.set(0, p.yaw[0], 0);
    this.root.updateMatrixWorld(true);
  }
  // World position of a point given in bind-pose coordinates
  point(bone, x, y, z, out = V()) { return out.set(x - B[bone][0], y - B[bone][1], z - B[bone][2]).applyMatrix4(this.b[bone].matrixWorld); }
  joint(name, out = V()) { return out.setFromMatrixPosition(this.b[name].matrixWorld); }
  grip(s, d = 0.07, lift = 0.03) { return V(0, d, lift).applyMatrix4(this.b['ha' + s].matrixWorld); }
  finger(s, f) { const j = this.hands[s].fingers[f][2]; return V(0, 0.02, 0).applyMatrix4(j.matrixWorld); }
}

// ---------------------------------------------------------------- cloth
class Sheet {
  constructor({ bone, cols, rows, at, drop, width, colors, tube, weight = 1, stiff = 0.5, up = 3, key }) {
    Object.assign(this, { bone, cols, rows, tube, weight });
    const n = cols * rows; this.x = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.pins = []; this.links = [];
    const p = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) p.push(at(c / Math.max(1, cols - 1), r / (rows - 1)));
    p.forEach((q, i) => { this.x.set(q, i * 3); this.o.set(q, i * 3); });
    for (let c = 0; c < cols; c++) { this.pins.push(p[c]); }
    const link = (a, b, k) => this.links.push([a, b, dist(p[a], p[b]), k]);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (r + 1 < rows) link(i, i + cols, 1); if (c + 1 < cols) link(i, i + 1, 0.9);
      if (r + 1 < rows && c + 1 < cols) { link(i, i + cols + 1, 0.35); link(i + 1, i + cols, 0.35); }
      if (r + 2 < rows) link(i, i + cols * 2, stiff); if (c + 2 < cols) link(i, i + 2, stiff * 0.8);
    }
    this.up = up; this.nr = (rows - 1) * up + 1; this.nc = tube ? 8 : (cols - 1) * up + 1;
    const N = this.nr * this.nc, g = this.geo = new THREE.BufferGeometry(), uv = [], idx = [];
    this.out = new Float32Array(N * 3);
    for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) uv.push(c / (this.nc - 1), r / (this.nr - 1));
    const wrap = tube ? this.nc : this.nc - 1;
    for (let r = 0; r + 1 < this.nr; r++) for (let c = 0; c < wrap; c++) { const a = r * this.nc + c, b = r * this.nc + (c + 1) % this.nc; idx.push(a, a + this.nc, b, b, a + this.nc, b + this.nc); }
    g.setAttribute('position', new THREE.BufferAttribute(this.out, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = toon({ key: 'cloth' + key, side: THREE.DoubleSide, color: '#ffffff', vhead: 'varying vec2 vU;', vbody: 'vU = uv;', fhead: 'varying vec2 vU;', fcolor: colors });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.w = V();
  }
  step(dt, rig, caps, wind, floor) {
    const { x, o, cols, rows } = this, g = -5.2 * this.weight * dt * dt, damp = Math.pow(0.06, dt);
    for (let i = cols * 3; i < x.length; i += 3) {
      const r = (i / 3 / cols | 0) / rows; wind(x[i], x[i + 1], x[i + 2], r, this.w);
      const vx = (x[i] - o[i]) * damp, vy = (x[i + 1] - o[i + 1]) * damp, vz = (x[i + 2] - o[i + 2]) * damp;
      o[i] = x[i]; o[i + 1] = x[i + 1]; o[i + 2] = x[i + 2];
      const lim = 0.09, cl = (v) => Math.max(-lim, Math.min(lim, v));
      x[i] += cl(vx + this.w.x * dt * dt); x[i + 1] += cl(vy + g + this.w.y * dt * dt); x[i + 2] += cl(vz + this.w.z * dt * dt);
    }
    for (let it = 0; it < 5; it++) {
      for (const [a, b, l, k] of this.links) {
        const i = a * 3, j = b * 3, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
        const wa = a < cols ? 0 : 1, wb = b < cols ? 0 : 1, s = wa + wb; if (!s) continue;
        const f = (d - l) / d * k / s; if (k < 0.6 && d > l) continue; // bending links only push apart
        x[i] += dx * f * wa; x[i + 1] += dy * f * wa; x[i + 2] += dz * f * wa; x[j] -= dx * f * wb; x[j + 1] -= dy * f * wb; x[j + 2] -= dz * f * wb;
      }
      for (let i = cols * 3; i < x.length; i += 3) {
        for (const c of caps) {
          const px = x[i] - c.a.x, py = x[i + 1] - c.a.y, pz = x[i + 2] - c.a.z, t = Math.max(0, Math.min(1, (px * c.d.x + py * c.d.y + pz * c.d.z) / c.l));
          const qx = px - c.d.x * t, qy = py - c.d.y * t, qz = pz - c.d.z * t, d = qx * qx + qy * qy + qz * qz;
          if (d < c.r * c.r) { const k = c.r / (Math.sqrt(d) || 1e-4) - 1; x[i] += qx * k; x[i + 1] += qy * k; x[i + 2] += qz * k; }
        }
        if (x[i + 1] < floor) { x[i + 1] = floor; o[i] = x[i]; o[i + 2] = x[i + 2]; }
      }
    }
  }
  pin(rig) { this.pins.forEach((p, i) => { rig.point(this.bone, p[0], p[1], p[2], this.w); this.x.set([this.w.x, this.w.y, this.w.z], i * 3); this.o.set([this.w.x, this.w.y, this.w.z], i * 3); }); }
  shift(dx, dy, dz) { for (let i = 0; i < this.x.length; i += 3) for (const a of [this.x, this.o]) { a[i] += dx; a[i + 1] += dy; a[i + 2] += dz; } }
  draw() {
    const { x, cols, rows, up, nr, nc, out } = this;
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    const get = (r, c, k) => { // extrapolate past the edges so hems stay straight
      const rr = Math.max(0, Math.min(rows - 1, r)), cc = Math.max(0, Math.min(cols - 1, c)); return x[(rr * cols + cc) * 3 + k];
    };
    if (this.tube) {
      const P = [], a = V(), n = V(1, 0, 0), b = V();
      for (let r = 0; r < nr; r++) { const i = Math.min(rows - 2, r / up | 0), t = r / up - i; P.push(V(...[0, 1, 2].map((k) => cr(get(i - 1, 0, k), get(i, 0, k), get(i + 1, 0, k), get(i + 2, 0, k), t)))); }
      for (let r = 0; r < nr; r++) {
        a.copy(P[Math.min(nr - 1, r + 1)]).sub(P[Math.max(0, r - 1)]).normalize(); n.addScaledVector(a, -n.dot(a)).normalize(); b.crossVectors(a, n);
        const R = this.tube(r / (nr - 1));
        for (let c = 0; c < nc; c++) { const q = c / nc * PI * 2, i = (r * nc + c) * 3; out[i] = P[r].x + (n.x * cos(q) + b.x * sin(q)) * R; out[i + 1] = P[r].y + (n.y * cos(q) + b.y * sin(q)) * R; out[i + 2] = P[r].z + (n.z * cos(q) + b.z * sin(q)) * R; }
      }
    } else for (let r = 0; r < nr; r++) {
      const i = Math.min(rows - 2, r / up | 0), t = r / up - i;
      for (let c = 0; c < nc; c++) {
        const j = Math.min(cols - 2, c / up | 0), s = c / up - j, w = (r * nc + c) * 3;
        for (let k = 0; k < 3; k++) {
          const row = (q) => cr(get(q, j - 1, k), get(q, j, k), get(q, j + 1, k), get(q, j + 2, k), s);
          out[w + k] = cr(row(i - 1), row(i), row(i + 1), row(i + 2), t);
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

const hem = (out, lining, edge) => `vec3 sh = gl_FrontFacing ? ${out} : ${lining}; float e = min(min(vU.x,1.-vU.x)*${edge[0]}, (1.-vU.y)*${edge[1]});
  diffuseColor.rgb = mix(vec3(.007,.005,.01), sh, smoothstep(.011,.013,e));`;
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

class Wardrobe {
  constructor(rig) {
    this.rig = rig;
    const tail = (s) => (u, v) => { // coat tail, from the front of the hip round to the spine
      const a = (-0.35 + u * 1.82) , r = 1 + v * 0.55; return [s * cos(a) * 0.158 * r, 1.075 - v * (0.62 + 0.1 * u), -sin(a) * 0.14 * r - v * 0.05];
    };
    const ribbon = (x, z, w, l, yaw) => (u, v) => [x + (u - 0.5) * w * cos(yaw), 1.5 - v * l, z - v * 0.12 + (u - 0.5) * w * sin(yaw)];
    const coatCol = (flip) => `bool outer = ${flip ? '!' : ''}gl_FrontFacing; float e = min(min(vU.x,1.-vU.x)*.34, (1.-vU.y)*.68);
      vec3 sh = outer ? ${lin(COL.ivory)} : uAccent; if(outer) sh = mix(sh, ${lin(COL.ink)}, smoothstep(.052,.05,abs(e-.0)) ); diffuseColor.rgb = mix(vec3(.007,.005,.01), sh, smoothstep(.006,.009,e));`;
    this.sheets = [
      new Sheet({ key: 'a', bone: 'hips', cols: 7, rows: 9, at: tail(1), colors: coatCol(true), up: 3, stiff: 0.3 }),
      new Sheet({ key: 'b', bone: 'hips', cols: 7, rows: 9, at: tail(-1), colors: coatCol(false), up: 3, stiff: 0.3 }),
      new Sheet({ key: 'c', bone: 'neck', cols: 3, rows: 15, at: ribbon(-0.06, -0.125, 0.12, 0.98, 0.2), colors: hem('uAccent', 'uAccent*.62', ['.12', '.9']), up: 3, weight: 0.55, stiff: 0.2 }),
      new Sheet({ key: 'c', bone: 'neck', cols: 3, rows: 12, at: ribbon(-0.03, -0.14, 0.1, 0.72, -0.3), colors: hem('uAccent', 'uAccent*.62', ['.12', '.9']), up: 3, weight: 0.55, stiff: 0.2 }),
      new Sheet({ key: 'd', bone: 'head', cols: 1, rows: 13, at: (u, v) => [0, 1.795 - v * 0.55, -0.15 - Math.min(v * 4, 1) * 0.07], tube: (v) => 0.002 + 0.036 * Math.pow(Math.sin(Math.min(1, v * 1.25 + 0.16) * PI * 0.5), 2) * Math.pow(1 - v, 0.62) * (1 + 0.1 * sin(v * 30)), weight: 0.7, stiff: 0.3, up: 3,
        colors: `float tt = smoothstep(.45,.95,vU.y); diffuseColor.rgb = mix(${lin(COL.ink)}, uAccent, tt);` }),
    ];
    const hair = this.sheets[4];
    hair.mesh.material = toon({ key: 'ponytail', vhead: 'varying vec2 vU;', vbody: 'vU = uv;', fhead: 'varying vec2 vU;', fcolor: `diffuseColor.rgb = mix(${lin(COL.ink)}, uAccent, smoothstep(.4,.95,vU.y));`, ffinal: 'outgoingLight += uRim*.4*smoothstep(.45,1.,vU.y)*(1.+uGlow);' });
    this.hairInk = new THREE.Mesh(hair.geo, outline(0.005)); this.hairInk.frustumCulled = false;
    this.meshes = [...this.sheets.map((s) => s.mesh), this.hairInk];
    this.acc = 0; this.t = 0; this.wind = { up: 0, side: 0, back: 0, gust: 1 };
    this.caps = [['thL', 'shL', 0.105], ['shL', 'ftL', 0.085], ['thR', 'shR', 0.105], ['shR', 'ftR', 0.085], ['hips', 'belly', 0.15], ['belly', 'chest', 0.145], ['chest', 'neck', 0.15], ['upL', 'foL', 0.085], ['upR', 'foR', 0.085], ['neck', 'head', 0.1]].map(([a, b, r]) => ({ n: [a, b], r, a: V(), d: V(), l: 1 }));
    this.extra = [];
  }
  settle(n = 90) { for (let i = 0; i < n; i++) this.step(1 / 60); this.draw(); }
  step(dt) {
    this.t += dt; const { rig, wind: w, t } = this;
    for (const c of this.caps) { rig.joint(c.n[0], c.a); rig.joint(c.n[1], c.d).sub(c.a); c.l = c.d.lengthSq() || 1; }
    const cx = rig.root.position.x, cz = rig.root.position.z;
    const wind = (x, y, z, r, out) => {
      const n = sin(t * 2.3 + y * 5 + x * 3) * 0.5 + sin(t * 3.9 + z * 7 - y * 3) * 0.35 + sin(t * 7.1 + x * 9) * 0.25, m = sin(t * 2.9 + y * 4 + z * 6), k = 0.35 + r * 0.9;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1;
      const sway = w.up * 0.62 * r; // strong updraughts ripple instead of ironing the cloth flat
      out.set((w.side + n * w.gust * 2.6 + dx / d * w.up * 0.22 + sway * sin(t * 5.3 - y * 6.5)) * k, w.up * k * (0.85 + 0.5 * n), (w.back + m * w.gust * 2.2 + dz / d * w.up * 0.22 + sway * 0.7 * sin(t * 4.1 - y * 5.2 + 1.3)) * k);
    };
    for (const s of this.sheets) { s.pin(rig); s.step(dt, rig, [...this.caps, ...this.extra], wind, 0.015); }
  }
  update(dt) { this.acc = Math.min(this.acc + dt, 0.05); while (this.acc >= 1 / 60) { this.step(1 / 60); this.acc -= 1 / 60; } for (const s of this.sheets) s.pin(this.rig); this.draw(); }
  draw() { for (const s of this.sheets) s.draw(); }
}

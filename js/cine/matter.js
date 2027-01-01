// What people are made of: skin, eyes, hair and cloth, as patches on three's physical material.
import * as THREE from 'three';

const canvasTex = (n, fn, srgb = false) => { // a small tiling texture from a height function
  const d = new Uint8Array(n * n * 4); fn(d, n); const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
// Pores: jittered cells, each a shallow pit, joined by fine creases. rgb = normal, a = cavity
export const pores = canvasTex(512, (d, n) => {
  const C = 46, h = new Float32Array(n * n), P = [], R = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) P.push([(i + 0.15 + 0.7 * R(j * C + i)) / C, (j + 0.15 + 0.7 * R(j * C + i + 9999)) / C, 0.6 + 0.8 * R(i * 7 + j * 131)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * C, v = y / n * C, ci = Math.floor(u), cj = Math.floor(v); let a = 9, b = 9, w = 1;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const ii = (ci + p + C) % C, jj = (cj + q + C) % C, k = P[jj * C + ii]; let dx = k[0] * C - u, dy = k[1] * C - v; dx -= Math.round(dx / C) * C; dy -= Math.round(dy / C) * C; const r = Math.hypot(dx, dy); if (r < a) { b = a; a = r; w = k[2]; } else if (r < b) b = r; }
    h[y * n + x] = Math.min(1, (b - a) * 1.5) * 0.55 + Math.min(1, a * 3.2 / w) * 0.45;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = (i, j) => h[((j + n) % n) * n + (i + n) % n], k = (y * n + x) * 4, dx = (g(x - 1, y) - g(x + 1, y)) * 1.5, dy = (g(x, y - 1) - g(x, y + 1)) * 1.5, l = Math.hypot(dx, dy, 1); d[k] = 127.5 + 127.5 * dx / l; d[k + 1] = 127.5 + 127.5 * dy / l; d[k + 2] = 127.5 + 127.5 / l; d[k + 3] = 255 * g(x, y); }
});

export const shared = { uTime: { value: 0 }, uAura: { value: new THREE.Color(0, 0, 0) }, uAuraPow: { value: 0 }, uAuraDir: { value: new THREE.Vector3(0, 1, 0) } };
// Light that comes from the fighter's own aura: wraps every contour and bleeds through thin skin.
const AURA = `vec3 av = normalize(vViewPosition); float af = pow(1.-saturate(dot(normal,av)),2.6); vec3 awn = inverseTransformDirection(normal,viewMatrix);
  float inner = gl_FrontFacing ? 1. : .0; outgoingLight += inner*uAura*uAuraPow*(af*(.55+.45*awn.y)*1.35 + .02 + .07*saturate(-awn.y));`;
const TAME = 'outgoingLight = clamp(outgoingLight, vec3(0.), vec3(3.6)); if (!(dot(outgoingLight,vec3(1.)) < 1e3)) outgoingLight = vec3(0.);';

// uSoft: height where it starts to hang free, height where it is fully free, reach in metres, weave of the ripple
const SOFT_HEAD = `uniform vec4 uSoft,uDeq; uniform vec3 uWind,uSwing; uniform float uGust,uTime;
  vec3 drift(vec3 rp){ float k=uSoft.z>0.?smoothstep(uSoft.x,uSoft.y,rp.y):0.; if(k<=0.) return vec3(0.); float a=atan(rp.x,rp.z+.02), t=uTime*(2.2+uGust*4.5); vec3 o=normalize(vec3(rp.x,.0001,rp.z+.03));
    float r=sin(a*3.+rp.y*uSoft.w+t)*.5+sin(a*5.-rp.y*uSoft.w*1.7+t*1.37)*.3+sin(a*2.+rp.y*uSoft.w*.6-t*.71)*.4; k*=k; return (o*(r*uGust*.5+uGust*.28+step(.1,uSoft.z)*.26)+uWind*(.75+.25*r)+uSwing*(.8+.3*r)+vec3(0.,uGust*.22*(.6+.4*r),0.))*k*uSoft.z; }`;
const SOFT_BODY = 'transformed += drift(position*uDeq.w+uDeq.xyz);';
const softer = (s, o) => { if (!o.soft) return; Object.assign(s.uniforms, { uTime: shared.uTime, uDeq: { value: o.deq } }, o.soft); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SOFT_HEAD}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${SOFT_BODY}`); };
const gazing = (s, u) => { if (!u) return; Object.assign(s.uniforms, u); const R = 'bool lf = position.x>uMid; vec3 ec = lf?uEyeL:uEyeR; float ca=cos(uGaze.x),sa=sin(uGaze.x),cb=cos(uGaze.y),sb=sin(uGaze.y); mat3 er = mat3(ca,0.,-sa, 0.,1.,0., sa,0.,ca)*mat3(1.,0.,0., 0.,cb,sb, 0.,-sb,cb);';
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEyeL,uEyeR; uniform vec2 uGaze; uniform float uMid;').replace('#include <beginnormal_vertex>', `${R}\n#include <beginnormal_vertex>\nobjectNormal = er*objectNormal;`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = er*(transformed-ec)+ec;'); };
export const clothDepth = (o) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => softer(s, o); m.customProgramCacheKey = () => 'clothDepth'; return m; };

function patch(m, key, { head = '', map = '', normal = '', rough = '', light = '', final = '', uniforms = {}, soft = {}, gaze = null }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms); softer(s, soft); gazing(s, gaze);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime,uAuraPow; uniform vec3 uAura,uAuraDir;\n${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${map}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_physical_pars_fragment>', light ? THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', light) : '#include <lights_physical_pars_fragment>')
      .replace('#include <opaque_fragment>', `${AURA}\n${final}\n${TAME}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + (soft.soft ? 'S' : '') + (gaze ? 'G' : ''); return m;
}

export function skin(map, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: o.rough ?? 0.52, metalness: 0, specularIntensity: 0.75, clearcoat: o.oil ?? 0.16, clearcoatRoughness: 0.34, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(o.fuzz ?? '#8a5a48') });
  return patch(m, 'skin', {
    uniforms: { tPores: { value: pores }, uPore: { value: o.pore ?? 1 }, uTone: { value: new THREE.Color(o.tone ?? '#ffffff') }, uBleed: { value: new THREE.Color(o.bleed ?? '#ff5a38') } },
    head: 'uniform sampler2D tPores; uniform float uPore; uniform vec3 uTone,uBleed; vec4 gPore;',
    map: `gPore = texture2D(tPores, vMapUv*34.); vec4 p2 = texture2D(tPores, vMapUv*11.+.37); diffuseColor.rgb *= uTone;
      float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, .84); diffuseColor.rgb *= mix(1., .80+.24*gPore.a, .7*uPore); diffuseColor.rgb *= .95+.10*p2.a;`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (.5-gPore.a)*.20*uPore + (p2.a-.5)*.14, .24, .95);',
    normal: `{ vec2 pn = (gPore.xy*2.-1.)*.42 + (p2.xy*2.-1.)*.30; pn *= uPore*smoothstep(3.4,.5,length(vViewPosition)); vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vMapUv), s1=dFdy(vMapUv);
      vec3 q1p=cross(q1,normal), q0p=cross(normal,q0); vec3 Tt=q1p*s0.x+q0p*s1.x, Bt=q1p*s0.y+q0p*s1.y; float dt=max(dot(Tt,Tt),dot(Bt,Bt)); float sc=dt==0.?0.:inversesqrt(dt); normal=normalize(normal + (Tt*pn.x+Bt*pn.y)*sc); }`,
    // Subsurface: red light travels furthest, so the terminator softens and warms
    light: `float ndl = dot(geometryNormal, directLight.direction); vec3 wr = vec3(.17,.085,.06); vec3 sd = clamp((ndl+wr)/((1.+wr)*(1.+wr)),0.,1.); vec3 irradiance = mix(vec3(dotNL), sd, .62) * directLight.color;`,
    final: `outgoingLight += uBleed*diffuseColor.rgb*uAura*uAuraPow*pow(1.-saturate(dot(normal,av)),1.5)*.55; outgoingLight = min(outgoingLight, vec3(1.7));`,
  });
}

export function cloth(map, normalMap, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(o.bump ?? 1, o.bump ?? 1), roughness: o.rough ?? 0.86, metalness: o.metal ?? 0, sheen: o.sheen ?? 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(o.sheenColor ?? '#6a645c'), side: THREE.DoubleSide, clearcoat: o.coat ?? 0, clearcoatRoughness: 0.4 });
  return patch(m, 'cloth', { soft: o,
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uLift: { value: o.lift ?? 0 } },
    head: 'uniform vec3 uTint; uniform float uSat,uGain,uLift;',
    map: 'float cl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(cl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; if (!gl_FrontFacing) diffuseColor.rgb *= .16;',
  });
}

export function hair(map, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.32, alphaToCoverage: true, specularIntensity: 0.02, envMapIntensity: 0.45 });
  return patch(m, 'hair', { soft: o, final: 'outgoingLight = min(outgoingLight, vec3(1.1));',
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uShine: { value: o.shine ?? 1 }, uLift: { value: o.lift ?? 0 } },
    head: 'uniform vec3 uTint; uniform float uSat,uGain,uShine,uLift;',
    map: `float hl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(hl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; vec2 hd=fwidth(vMapUv); float hm=max(0.,log2(max(hd.x,hd.y)*1024.)); diffuseColor.a = smoothstep(.12,.7,diffuseColor.a*(1.+hm*.34)); float hs = fract(sin(dot(floor(vMapUv*vec2(420.,2.)),vec2(12.9,78.2)))*43758.5); diffuseColor.rgb *= mix(.62+.76*hs, 1., smoothstep(.0006,.0024,hd.x));`,
    // Two highlights along the strand, the second tinted by the hair itself
    light: `vec3 irradiance = (dotNL*.75+.12) * directLight.color; { vec3 up = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 Th = normalize(up - geometryNormal*dot(up,geometryNormal)); vec3 Hh = normalize(directLight.direction + geometryViewDir);
      float n1 = fract(sin(dot(floor(vMapUv*vec2(260.,3.)),vec2(12.9,78.2)))*43758.5)-.5; float t1 = dot(normalize(Th+geometryNormal*(.10+n1*.22)),Hh), t2 = dot(normalize(Th+geometryNormal*(-.12+n1*.22)),Hh);
      float s1 = pow(max(0.,1.-t1*t1),90.), s2 = pow(max(0.,1.-t2*t2),26.); reflectedLight.directSpecular += min(directLight.color*uShine*(s1*.018 + s2*.30*material.diffuseColor)*saturate(dotNL*2.5+.05), vec3(.45)); }`,
  });
}
export const eye = (map, gaze) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.12, alphaTest: 0.5 }), 'eye', { gaze,
  map: 'diffuseColor.rgb *= vec3(.62,.59,.57); { float il = dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5, smoothstep(.45,.12,il)*smoothstep(.01,.05,il)); }',
  final: 'outgoingLight += uAura*uAuraPow*.10*diffuseColor.rgb*3.;' });
// The cornea: nothing but reflection, laid over the iris
export const cornea = (map, gaze) => { const m = new THREE.MeshPhysicalMaterial({ map, color: '#000', roughness: 0.03, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  return patch(m, 'cornea', { gaze, map: 'if (diffuseColor.a > .5) discard; diffuseColor = vec4(0.,0.,0.,1.);' }); };
export const lash = (map, color = '#150d0a') => patch(new THREE.MeshStandardMaterial({ map, color, roughness: 0.9, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 'lash', {});
export const teeth = (map) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 0.6 }), 'teeth', { map: 'diffuseColor.rgb *= .62;' });

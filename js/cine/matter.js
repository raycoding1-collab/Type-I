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
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEyeL,uEyeR; uniform vec2 uGaze; uniform float uMid; varying vec3 vEy;').replace('#include <beginnormal_vertex>', `${R}\n#include <beginnormal_vertex>\nobjectNormal = er*objectNormal; vEy = objectNormal;`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = er*(transformed-ec)+ec;'); };
export const clothDepth = (o) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => softer(s, o); m.customProgramCacheKey = () => 'clothDepth'; return m; };

function patch(m, key, { head = '', map = '', normal = '', rough = '', light = '', final = '', uniforms = {}, soft = {}, gaze = null, vhead = '', vbody = '' }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms); softer(s, soft); gazing(s, gaze); if (vhead) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vhead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vbody}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nuniform float uTime,uAuraPow; uniform vec3 uAura,uAuraDir;\n${head}`)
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
    uniforms: { tPores: { value: pores }, uPore: { value: o.pore ?? 1 }, uRelief: { value: o.relief ?? 1 }, uStub: { value: o.stub ?? 1 }, uRoot: { value: new THREE.Color(o.root ?? '#1a120e') }, uTone: { value: new THREE.Color(o.tone ?? '#ffffff') }, uBleed: { value: new THREE.Color(o.bleed ?? '#ff5a38') } },
    vhead: 'attribute vec4 scalp; varying float vScalp;', vbody: 'vScalp = scalp.r;',
    head: `uniform sampler2D tPores; uniform float uPore,uRelief,uStub; uniform vec3 uTone,uBleed,uRoot; varying float vScalp; vec4 gPore; vec3 gSoft; float gFol;
      // The painted skin already knows where its lines and pits are: what is darker than its surroundings lies deeper
      float pit(vec2 u,float l){ const vec3 k=vec3(.35,.55,.10); return dot(textureLod(map,u,l).rgb,k)-dot(textureLod(map,u,l+3.2).rgb,k); }`,
    map: `gPore = mix(texture2D(tPores, vMapUv*17.), texture2D(tPores, vMapUv*41.+.2), .35); vec4 p2 = texture2D(tPores, vMapUv*6.3+.37); diffuseColor.rgb *= uTone;
      float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, .84); diffuseColor.rgb *= mix(1., .80+.24*gPore.a, .7*uPore); diffuseColor.rgb *= .95+.10*p2.a;
      gFol = 0.; if (vScalp>.01) { vec2 hu=vec2(vMapUv.y*820.+sin(vMapUv.x*70.)*1.5, vMapUv.x*64.); hu.y+=fract(sin(floor(hu.x)*91.7)*43758.5); vec2 hc=floor(hu); float hr=fract(sin(dot(hc,vec2(12.9,78.2)))*43758.5), hw=abs(fract(hu.x)-.5)*2.; float st=smoothstep(.95,.35,hw)*step(hr,vScalp*1.1)*smoothstep(0.,.3,fract(hu.y))*smoothstep(1.,.55,fract(hu.y)); float fa=clamp(fwidth(hu.x)*1.2-.4,0.,1.); gFol=max(mix(st,vScalp*.75,fa)*uStub, smoothstep(.25,1.,vScalp)*.8*uStub); diffuseColor.rgb = mix(diffuseColor.rgb, uRoot, gFol*.74); }`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (.5-gPore.a)*.42*uPore + (p2.a-.5)*.14, .24, .95);',
    normal: `gSoft = normal; { vec2 pn = (gPore.xy*2.-1.)*.62 + (p2.xy*2.-1.)*.22; vec2 ts = vec2(textureSize(map,0)); vec2 du = fwidth(vMapUv)*ts; float lo = max(0., log2(max(du.x,du.y))), ee = exp2(lo)*1.1/ts.x; float h0 = pit(vMapUv,lo); vec2 gr = vec2(pit(vMapUv+vec2(ee,0.),lo)-h0, pit(vMapUv+vec2(0.,ee),lo)-h0); vec2 rl = clamp(gr*-9., -.75, .75)*uRelief*smoothstep(3.2,1.2,lo)*(1.-vScalp); pn *= uPore*smoothstep(3.4,.5,length(vViewPosition)); vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vMapUv), s1=dFdy(vMapUv);
      vec3 q1p=cross(q1,normal), q0p=cross(normal,q0); vec3 Tt=q1p*s0.x+q0p*s1.x, Bt=q1p*s0.y+q0p*s1.y; float dt=max(dot(Tt,Tt),dot(Bt,Bt)); float sc=dt==0.?0.:inversesqrt(dt); pn += rl; normal=normalize(normal + (Tt*pn.x+Bt*pn.y)*sc); }`,
    // Subsurface: red light travels furthest, so the terminator softens and warms
    light: `float nd0 = dot(geometryNormal, directLight.direction), nds = dot(gSoft, directLight.direction); vec3 ndl = mix(vec3(nd0), vec3(nds), vec3(.72,.40,.22)); vec3 wr = vec3(.17,.085,.06); vec3 sd = clamp((ndl+wr)/((1.+wr)*(1.+wr)),0.,1.); vec3 irradiance = mix(max(ndl,0.), sd, .62) * directLight.color;`,
    final: `outgoingLight *= mix(1.,.30,smoothstep(.15,.85,vScalp)*uStub*uStub); outgoingLight += uBleed*diffuseColor.rgb*uAura*uAuraPow*pow(1.-saturate(dot(normal,av)),1.5)*.55; outgoingLight = min(outgoingLight, vec3(1.7));`,
  });
}

// A 2/2 twill, one thread over the next. rgb = normal, a = height
export const twill = canvasTex(128, (d, n) => { const h = new Float32Array(n * n), T = 16; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * T, v = y / n * T, i = Math.floor(u), j = Math.floor(v), a = Math.sin((u - i) * Math.PI), b = Math.sin((v - j) * Math.PI), over = ((i + j) & 3) < 2; h[y * n + x] = (over ? a * 0.9 + 0.1 * b : b * 0.72 + 0.05 * a) * (0.93 + 0.07 * Math.sin(i * 7.3 + j * 3.1)); } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = (i, j) => h[((j + n) % n) * n + (i + n) % n], k = (y * n + x) * 4, dx = g(x - 1, y) - g(x + 1, y), dy = g(x, y - 1) - g(x, y + 1), l = Math.hypot(dx, dy, 1); d[k] = 127.5 + 127.5 * dx / l; d[k + 1] = 127.5 + 127.5 * dy / l; d[k + 2] = 127.5 + 127.5 / l; d[k + 3] = 255 * g(x, y); } });

export function cloth(map, normalMap, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(o.bump ?? 1, o.bump ?? 1), roughness: o.rough ?? 0.86, metalness: o.metal ?? 0, sheen: o.sheen ?? 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(o.sheenColor ?? '#6a645c'), side: THREE.DoubleSide, clearcoat: o.coat ?? 0, clearcoatRoughness: 0.4 });
  return patch(m, 'cloth', { soft: o,
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uLift: { value: o.lift ?? 0 }, tTwill: { value: twill }, uWeave: { value: o.weave ?? 70 }, uThread: { value: o.thread ?? 0.5 }, uFold: { value: o.fold ?? 0 }, uDq: { value: o.deq } },
    vhead: 'varying vec3 vRest; uniform vec4 uDq;', vbody: 'vRest = position*uDq.w+uDq.xyz;',
    head: `uniform vec3 uTint; uniform float uSat,uGain,uLift,uWeave,uThread,uFold; uniform sampler2D tTwill; varying vec3 vRest; vec4 gTw; float gNear;
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float n31(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float crease(vec3 p){ vec3 q=p*vec3(5.,8.5,5.); q+=2.1*vec3(n31(p*4.3),n31(p*4.3+9.),n31(p*4.3+21.)); float a=1.-abs(2.*n31(q)-1.), b=1.-abs(2.*n31(q*2.1+5.)-1.); return a*a*.72+b*b*.28; }`,
    normal: `{ vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); if (uFold>0.) { float hh=crease(vRest)*uFold; vec3 r1=cross(q1,normal), r2=cross(normal,q0); float dd=dot(q0,r1); vec3 gr=sign(dd)*(dFdx(hh)*r1+dFdy(hh)*r2); vec3 nn=normalize(abs(dd)*normal-gr*faceDirection); if (abs(dd)>1e-9) normal=nn; }
      if (gNear>0.) { vec2 s0=dFdx(vMapUv), s1=dFdy(vMapUv); vec3 a1=cross(q1,normal), a0=cross(normal,q0); vec3 Tt=a1*s0.x+a0*s1.x, Bt=a1*s0.y+a0*s1.y; float dt=max(dot(Tt,Tt),dot(Bt,Bt)); normal=normalize(normal+(Tt*(gTw.x*2.-1.)+Bt*(gTw.y*2.-1.))*(dt==0.?0.:inversesqrt(dt))*uThread*gNear); } }`,
    map: 'gTw = texture2D(tTwill, vMapUv*uWeave); { vec2 fw=fwidth(vMapUv*uWeave)*16.; gNear=smoothstep(.9,.25,max(fw.x,fw.y)); } diffuseColor.rgb *= mix(1., .72+.42*gTw.a, gNear*min(uThread*1.6,1.)); float cl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(cl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; if (!gl_FrontFacing) diffuseColor.rgb *= .16;',
  });
}

export function hair(map, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.32, alphaToCoverage: true, specularIntensity: 0.02, envMapIntensity: 0.45 });
  return patch(m, 'hair', { soft: o, final: 'outgoingLight = min(outgoingLight, vec3(1.1));',
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uShine: { value: o.shine ?? 1 }, uLift: { value: o.lift ?? 0 }, uAx: { value: o.across ? 1 : 0 }, uPart: { value: o.part ? new THREE.Vector4(...o.part, 1) : o.back ? new THREE.Vector4(...o.back, 0, o.solid ? 3 : 2) : new THREE.Vector4(0, 0, 0, 0) }, uBase: { value: o.base ?? 0.055 * (o.gain ?? 1) + 0.5 * (o.lift ?? 0) }, uSalt: { value: o.salt ?? 0 }, uRow: { value: new THREE.Vector2(...(o.rows ?? [0, 0])) }, uRq: { value: o.deq ?? new THREE.Vector4(0, 0, 0, 1) } },
    vhead: 'attribute vec4 edge; varying float vEdge,vLoose; varying vec3 vRest; uniform vec4 uRq;', vbody: 'vEdge = edge.r; vLoose = edge.r-edge.g; vRest = position*uRq.w+uRq.xyz;',
    head: 'uniform vec3 uTint; uniform float uSat,uGain,uShine,uLift,uAx; uniform vec4 uPart; uniform float uBase,uSalt; uniform vec2 uRow; varying float vEdge,vLoose; varying vec3 vRest; vec3 gT=vec3(0.),gB=vec3(0.); float gN=0.,gD=0.,gE=0.,gK=1.;\n#define SUV (uAx>.5?vMapUv.yx:vMapUv)\nfloat hh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float hn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y); }', // which way the strands run in the texture
    // With a parting given, every strand starts there and falls; with a point at the back, every strand is swept towards it. u counts strands around the head, v runs along them
    map: `if(uPart.w>.5){ vec3 r=vRest; float q=r.z-uPart.z, h=abs(r.x-uPart.x), w=q>0.?length(vec2(h,max(r.y-uPart.y,0.))):h; float u=atan(q,max(w,1e-4)), v=(h-r.y)*9.; float sd=r.x>uPart.x?37.:0.; if(uPart.w>1.5){ vec2 c=r.xy-uPart.xy; u=atan(c.x,c.y); v=(length(c)*.6-r.z)*9.; sd=0.; } vec2 hd=fwidth(vMapUv); float ma=uPart.w>1.5&&uPart.w<2.5?smoothstep(.12,.7,diffuseColor.a*(1.+max(0.,log2(max(hd.x,hd.y)*1024.))*.34)):1.; vec3 P=-vViewPosition, a=dFdx(P), b=dFdy(P); float ux=dFdx(u), uy=dFdy(u); gT=a*uy-b*ux; gT=dot(gT,gT)>1e-20?normalize(gT):vec3(0.,1.,0.);
        float px1=max(abs(ux)+abs(uy),1e-5); u+=.010*sin(v*2.1+u*9.)+.004*sin(v*6.3+u*31.); vec2 c0=vec2(u*26.+sd,v*.35), c1=vec2(u*92.+sd,v*.6), c2=vec2(u*330.+sd,v*1.1); float k1=1.-smoothstep(.25,.9,px1*92.), k2=1.-smoothstep(.25,.9,px1*330.);
        float n0=hn(c0), n1=mix(.5,hn(c1),k1), n2=mix(.5,hn(c2),k2); gN=(n1-.5)*.7+(n2-.5)*.9; float e0=.12; gD=(hn(c0+vec2(e0,0.))-hn(c0-vec2(e0,0.)))*1.5+((hn(c1+vec2(.25,0.))-hn(c1-vec2(.25,0.)))*.95)*k1+((hn(c2+vec2(.3,0.))-hn(c2-vec2(.3,0.)))*.7)*k2;
        float deep=smoothstep(.02,.34,n0*.5+n1*.5), tone=(.22+.95*deep)*(.45+1.1*n2)*(.9+.25*hn(vec2(u*7.+sd,v*.2))); // Cornrows: uRow.x radians apart, plaited down to height uRow.y
        float sk=0.; if(uRow.x>0.){ float ru=u/uRow.x+.5+.06*sin(v*1.7), s=(fract(ru)-.5)*2., on=smoothstep(uRow.y,uRow.y+.02,r.y), as=abs(s), ph=(v*11.-as*.62+floor(ru)*.37+.25*hn(vec2(floor(ru),v*2.)))*6.2832, kp=1.-smoothstep(1.2,3.,fwidth(v)*69.), cp=cos(ph)*kp, pl=.5+.5*sin(ph)*kp; sk=on*smoothstep(.84,.98,as)*(1.-smoothstep(.3,.9,px1/uRow.x*3.)); tone*=mix(1.,(.30+.70*smoothstep(1.,.66,as))*(.50+.75*pl),on); gD+=on*(s*1.2-sign(s)*.45*cp*smoothstep(0.,.25,as)); gE=on*cp*.6; gK=mix(.30,1.,kp); }
        diffuseColor=vec4(uTint*uBase*tone*mix(1.,.35+1.1*mix(.62,smoothstep(.25,.6,hn(vec2(u*120.+sd,v*.3))),1.-smoothstep(.2,.8,px1*120.)),uSalt),1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.050,.025,.017),sk*.8); diffuseColor.a=vLoose>.5?1.:smoothstep(0.,.16,max(vEdge,uPart.w>2.5?.42:0.)*1.15-hn(vec2(u*210.+sd,v*.15))*(uPart.w>2.5&&uRow.x<=0.?.5:.9+sk*.5)+(vEdge>.995?1.:0.))*ma; }
      else { float hl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(hl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; vec2 hd=fwidth(vMapUv); float hm=max(0.,log2(max(hd.x,hd.y)*1024.)); diffuseColor.a = smoothstep(.12,.7,diffuseColor.a*(1.+hm*.34)); float hs = fract(sin(dot(floor(SUV*vec2(420.,2.)),vec2(12.9,78.2)))*43758.5); { float e1=fract(sin(floor(SUV.x*210.)*12.9)*43758.5), e2=fract(sin(floor(SUV.x*640.)*7.7)*43758.5), el=e1*.45+e2*.45; diffuseColor.a *= vEdge>.995?1.:smoothstep(el, el+.22, vEdge*1.12); } diffuseColor.rgb *= mix(.62+.76*hs, 1., smoothstep(.0006,.0024,hd.x)); }`,
    normal: 'if(uPart.w>.5&&vLoose<.5){ gB=normalize(cross(normal,gT)); normal=normalize(normal-gB*gD*.55-gT*gE*.38); }',
    // Two highlights along the strand, the second tinted by the hair itself
    light: `vec3 irradiance = (dotNL*.75+.12) * directLight.color; { vec3 up = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 Th = uPart.w>.5?normalize(gT - geometryNormal*dot(gT,geometryNormal)*(1.-vLoose)):normalize(up - geometryNormal*dot(up,geometryNormal)); if(dot(Th,up)<0.) Th=-Th; vec3 Hh = normalize(directLight.direction + geometryViewDir);
      float n1 = uPart.w>.5?gN*.9:fract(sin(dot(floor(SUV*vec2(260.,3.)),vec2(12.9,78.2)))*43758.5)-.5; float t1 = dot(normalize(Th+geometryNormal*(.10+n1*.22)),Hh), t2 = dot(normalize(Th+geometryNormal*(-.12+n1*.22)),Hh);
      float s1 = pow(max(0.,1.-t1*t1),90.), s2 = pow(max(0.,1.-t2*t2),26.); reflectedLight.directSpecular += min(directLight.color*uShine*gK*(s1*.018*(1.+min(uPart.w,1.)*(1.2+gN*3.)) + s2*.30*(1.+min(uPart.w,1.)*.9)*material.diffuseColor)*mix(1.,clamp(.72+gN*1.5,.12,1.6),min(uPart.w,1.))*saturate(dotNL*2.5+.05), vec3(uRow.x>0.?.13*gK:.45)); }`,
  });
}
export const eye = (map, gaze) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.12, alphaTest: 0.5 }), 'eye', { gaze, head: 'varying vec3 vEy;',
  map: 'float lid = mix(.20,1.,smoothstep(.40,-.02,vEy.y))*mix(.72,1.,smoothstep(-.50,-.18,vEy.y))*mix(.50,1.,smoothstep(.86,.40,abs(vEy.x))); diffuseColor.rgb *= mix(vec3(1.,.80,.76),vec3(1.),smoothstep(.75,.30,abs(vEy.x)))*lid; diffuseColor.rgb *= vec3(.62,.59,.57); { float il = dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5, smoothstep(.45,.12,il)*smoothstep(.01,.05,il)); }',
  final: 'outgoingLight += uAura*uAuraPow*.10*diffuseColor.rgb*3.;' });
// The cornea: nothing but reflection, laid over the iris
export const cornea = (map, gaze) => { const m = new THREE.MeshPhysicalMaterial({ map, color: '#000', roughness: 0.03, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  return patch(m, 'cornea', { gaze, head: 'varying vec3 vEy;', final: 'outgoingLight *= mix(.15,1.,smoothstep(.42,.12,vEy.y));', map: 'if (diffuseColor.a > .5) discard; diffuseColor = vec4(0.,0.,0.,1.);' }); };
export const lash = (map, color = '#150d0a') => patch(new THREE.MeshStandardMaterial({ map, color, roughness: 0.9, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 'lash', {});
export const teeth = (map) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 0.6 }), 'teeth', { map: 'diffuseColor.rgb *= .62;' });

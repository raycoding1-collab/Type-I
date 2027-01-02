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

// A lamp the size of a softbox: how blurred a shadow is depends on how far the thing casting it stands off. radius carries a per-frame seed (and +100 for the smaller lamp behind)
{ const C = THREE.ShaderChunk, t = C.shadowmap_pars_fragment, a = t.indexOf('float getShadow('); let d = 0, e = t.indexOf('{', a); for (; e < t.length; e++) { if (t[e] === '{') d++; if (t[e] === '}' && --d === 0) break; }
  C.shadowmap_pars_fragment = t.slice(0, a) + `
#ifdef SHADOWMAP_TYPE_PCF_SOFT
  float shLin(float z){ return 9./(9.-z*8.); }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    shadowCoord.xyz /= shadowCoord.w; if (shadowCoord.x<0.||shadowCoord.x>1.||shadowCoord.y<0.||shadowCoord.y>1.||shadowCoord.z>1.) return 1.;
    float back = step(100.,shadowRadius), seed = shadowRadius-100.*back, R = mix(.48,.12,back), zr = shLin(shadowCoord.z), W = mix(.893,1.093,back)*shadowBias*zr, ph = 6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy+seed*5.588238,vec2(.06711056,.00583715)))), sum=0., cnt=0., find=R*.22/(zr-.22)/W;
    for(int i=0;i<16;i++){ float fi=float(i), r=(fi+.5)/16., a=fi*2.399963+ph; float d=shLin(unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*find))); if(d<zr-.005-r*.006){ sum+=d; cnt+=1.; } }
    if(cnt<.5) return 1.; cnt*=.8; float avg=sum/cnt, pen=clamp(R*(zr-avg)/avg,.0026,.035), ur=pen/W, lit=0.;
    for(int i=0;i<22;i++){ float fi=float(i), r=sqrt((fi+.5)/22.), a=fi*2.399963+ph*1.7+1.; float d=shLin(unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*ur))); lit+=smoothstep(-.0016,.0016,d-zr+.0032+r*pen*.45); }
    return mix(1.,lit/22.,min(1.,cnt*.34));
  }
#else
` + t.slice(a, e + 1) + '\n#endif\n' + t.slice(e + 1); }

export const shared = { uTime: { value: 0 }, uAura: { value: new THREE.Color(0, 0, 0) }, uAuraPow: { value: 0 }, uAuraDir: { value: new THREE.Vector3(0, 1, 0) }, uFine: { value: new THREE.Vector4(720, 1, 0, 0) } };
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

function patch(m, key, { head = '', map = '', normal = '', rough = '', light = '', final = '', shade = '', ao = '', vproj = '', uniforms = {}, soft = {}, gaze = null, vhead = '', vbody = '' }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms); softer(s, soft); gazing(s, gaze); if (vhead) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vhead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vbody}`);
    if (vproj) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', vproj[0]).replace('#include <project_vertex>', `#include <project_vertex>\n${vproj[1]}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nuniform float uTime,uAuraPow; uniform vec3 uAura,uAuraDir;\n${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${map}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_physical_pars_fragment>', light ? THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', light) : '#include <lights_physical_pars_fragment>')
      .replace('#include <lights_fragment_begin>', shade ? THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible[^;]*getShadow\( spot[^;]*: 1\.0);/g, shade) : '#include <lights_fragment_begin>')
      .replace('#include <aomap_fragment>', ao || '#include <aomap_fragment>')
      .replace('#include <opaque_fragment>', `${AURA}\n${final}\n${TAME}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + (soft.soft ? 'S' : '') + (gaze ? 'G' : ''); return m;
}

export function skin(map, o = {}) {
  const stub = { value: o.stub ?? 1 }, m = new THREE.MeshPhysicalMaterial({ map, roughness: o.rough ?? 0.52, metalness: 0, specularIntensity: 0.75, clearcoat: (o.oil ?? 0.16) * 0.7, clearcoatRoughness: 0.36, sheen: 0.16, sheenRoughness: 0.45, sheenColor: new THREE.Color(o.fuzz ?? '#8a5a48') }); m.userData.stub = stub;
  return patch(m, 'skin', {
    uniforms: { tPores: { value: pores }, uPore: { value: o.pore ?? 1 }, uRelief: { value: o.relief ?? 1 }, uStub: stub, uRooted: m.userData.rooted = { value: 0 }, uRoot: { value: new THREE.Color(o.root ?? '#1a120e') }, uTone: { value: new THREE.Color(o.tone ?? '#ffffff') }, uBleed: { value: new THREE.Color(o.bleed ?? '#ff5a38') } },
    vhead: 'attribute vec4 scalp; varying float vScalp; varying vec2 vDeep;', vbody: 'vScalp = scalp.r; vDeep = scalp.gb;',
    head: `uniform sampler2D tPores; uniform float uPore,uRelief,uStub,uRooted; uniform vec3 uTone,uBleed,uRoot; varying float vScalp; varying vec2 vDeep; vec4 gPore; vec3 gSoft,gLamp=vec3(0.); float gFol;
      // Red light creeps further into a shadow than blue
      vec3 creep(float s){ float k=smoothstep(.45,.8,vDeep.x); return vec3(pow(s,mix(1.,.72,k)),pow(s,1.03),pow(s,1.14)); }
      // The painted skin already knows where its lines and pits are: what is darker than its surroundings lies deeper
      float pit(vec2 u,float l){ const vec3 k=vec3(.35,.55,.10); return dot(textureLod(map,u,l).rgb,k)-dot(textureLod(map,u,l+3.2).rgb,k); }`,
    map: `gPore = mix(texture2D(tPores, vMapUv*25.), texture2D(tPores, vMapUv*57.+.2), .38); vec4 p2 = texture2D(tPores, vMapUv*6.3+.37); diffuseColor.rgb *= uTone;
      float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, .84); diffuseColor.rgb *= mix(1., .80+.24*gPore.a, .7*uPore); diffuseColor.rgb *= .95+.10*p2.a;
      gFol = 0.; if (uRooted>.5) { gFol=smoothstep(.02,.9,vScalp)*uStub; diffuseColor.rgb=mix(diffuseColor.rgb,uRoot,gFol*.80); } else if (vScalp>.01) { vec2 hu=vec2(vMapUv.y*820.+sin(vMapUv.x*70.)*1.5, vMapUv.x*64.); hu.y+=fract(sin(floor(hu.x)*91.7)*43758.5); vec2 hc=floor(hu); float hr=fract(sin(dot(hc,vec2(12.9,78.2)))*43758.5), hw=abs(fract(hu.x)-.5)*2.; float st=smoothstep(.95,.35,hw)*step(hr,vScalp*1.1)*smoothstep(0.,.3,fract(hu.y))*smoothstep(1.,.55,fract(hu.y)); float fa=clamp(fwidth(hu.x)*1.2-.4,0.,1.); gFol=max(mix(st,vScalp*.75,fa)*uStub, smoothstep(.25,1.,vScalp)*.8*uStub); diffuseColor.rgb = mix(diffuseColor.rgb, uRoot, gFol*.74); }`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (.5-gPore.a)*.42*uPore + (p2.a-.5)*.14, .24, .95);',
    normal: `gSoft = normal; { vec2 pn = (gPore.xy*2.-1.)*.46*(.55+.9*p2.a) + (p2.xy*2.-1.)*.13; vec2 ts = vec2(textureSize(map,0)); vec2 du = fwidth(vMapUv)*ts; float lo = max(0., log2(max(du.x,du.y))), ee = exp2(lo)*1.1/ts.x; float h0 = pit(vMapUv,lo); vec2 gr = vec2(pit(vMapUv+vec2(ee,0.),lo)-h0, pit(vMapUv+vec2(0.,ee),lo)-h0); vec2 rl = clamp(gr*-9., -.75, .75)*uRelief*smoothstep(3.2,1.2,lo)*(1.-vScalp); pn *= uPore*smoothstep(3.4,.5,length(vViewPosition)); vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vMapUv), s1=dFdy(vMapUv);
      vec3 q1p=cross(q1,normal), q0p=cross(normal,q0); vec3 Tt=q1p*s0.x+q0p*s1.x, Bt=q1p*s0.y+q0p*s1.y; float dt=max(dot(Tt,Tt),dot(Bt,Bt)); float sc=dt==0.?0.:inversesqrt(dt); pn += rl; normal=normalize(normal + (Tt*pn.x+Bt*pn.y)*sc); }`,
    // Subsurface: red light travels furthest, so the terminator softens and warms
    light: `float nd0 = dot(geometryNormal, directLight.direction), nds = dot(gSoft, directLight.direction); vec3 ndl = mix(vec3(nd0), vec3(nds), vec3(.72,.40,.22)); vec3 wr = vec3(.17,.085,.06); vec3 sd = clamp((ndl+wr)/((1.+wr)*(1.+wr)),0.,1.); vec3 irradiance = mix(max(ndl,0.), sd, .62) * directLight.color; { float through=vDeep.y*vDeep.y*saturate(.35-dot(gSoft,directLight.direction)*.9)*(.35+.65*pow(saturate(dot(geometryViewDir,-directLight.direction)),2.)); reflectedLight.directDiffuse+=gLamp*through*vec3(.40,.060,.022)*.30; }`,
    shade: 'gLamp = directLight.color; directLight.color *= creep($1);',
    // What lies deep gets less light from all around, and almost no shine
    ao: `{ float dq=saturate(vDeep.x*1.06); vec3 dc=pow(vec3(dq),vec3(.95,1.35,1.5)); reflectedLight.indirectDiffuse*=dc; reflectedLight.directDiffuse*=mix(vec3(1.),dc,.42); float ds=smoothstep(.34,.86,dq)*(1.-.97*smoothstep(.05,.7,vScalp)); reflectedLight.directSpecular*=ds; reflectedLight.indirectSpecular*=ds*dq; clearcoatSpecularDirect*=ds; clearcoatSpecularIndirect*=ds*dq; sheenSpecularDirect*=ds; sheenSpecularIndirect*=ds*dq; }`,
    final: `outgoingLight *= mix(1.,.16,smoothstep(.15,.85,vScalp)*uStub*uStub); outgoingLight += uBleed*diffuseColor.rgb*uAura*uAuraPow*pow(1.-saturate(dot(normal,av)),1.5)*.55; outgoingLight = min(outgoingLight, vec3(1.7));`,
  });
}

// A 2/2 twill, one thread over the next. rgb = normal, a = height
export const twill = canvasTex(128, (d, n) => { const h = new Float32Array(n * n), T = 16; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * T, v = y / n * T, i = Math.floor(u), j = Math.floor(v), a = Math.sin((u - i) * Math.PI), b = Math.sin((v - j) * Math.PI), over = ((i + j) & 3) < 2; h[y * n + x] = (over ? a * 0.9 + 0.1 * b : b * 0.72 + 0.05 * a) * (0.93 + 0.07 * Math.sin(i * 7.3 + j * 3.1)); } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = (i, j) => h[((j + n) % n) * n + (i + n) % n], k = (y * n + x) * 4, dx = g(x - 1, y) - g(x + 1, y), dy = g(x, y - 1) - g(x, y + 1), l = Math.hypot(dx, dy, 1); d[k] = 127.5 + 127.5 * dx / l; d[k + 1] = 127.5 + 127.5 * dy / l; d[k + 2] = 127.5 + 127.5 / l; d[k + 3] = 255 * g(x, y); } });

export function cloth(map, normalMap, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(o.bump ?? 1, o.bump ?? 1), roughness: o.rough ?? 0.86, metalness: o.metal ?? 0, sheen: o.sheen ?? 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color(o.sheenColor ?? '#6a645c'), side: THREE.DoubleSide, clearcoat: o.coat ?? 0, clearcoatRoughness: 0.4 });
  return patch(m, 'cloth', { soft: o,
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uLift: { value: o.lift ?? 0 }, tTwill: { value: twill }, uWeave: { value: o.weave ?? 70 }, uThread: { value: o.thread ?? 0.5 }, uFold: { value: o.fold ?? 0 }, uDq: { value: o.deq }, uWorn: { value: o.worn ?? 0 }, uInner: { value: o.inner ?? 0.16 } },
    shade: '{ float tn=dot(normalize(vNormal)*(gl_FrontFacing?1.:-1.),directLight.direction); directLight.color *= $1*smoothstep(-.02,.36,tn); }',
    vhead: 'varying vec3 vRest; uniform vec4 uDq;', vbody: 'vRest = position*uDq.w+uDq.xyz;',
    head: `uniform vec3 uTint; uniform float uSat,uGain,uLift,uWeave,uThread,uFold,uWorn,uInner; uniform sampler2D tTwill; varying vec3 vRest; vec4 gTw; float gNear;
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float n31(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float rdg(float x){ return 1.06-sqrt(x*x+.055); } float crease(vec3 p){ vec3 q=p*vec3(5.,8.5,5.); q+=2.1*vec3(n31(p*4.3),n31(p*4.3+9.),n31(p*4.3+21.)); float a=rdg(2.*n31(q)-1.), b=rdg(2.*n31(q*2.1+5.)-1.); return a*a*.72+b*b*.28; }`,
    normal: `{ vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); if (uFold>0.) { float hh=crease(vRest)*uFold; vec3 r1=cross(q1,normal), r2=cross(normal,q0); float dd=dot(q0,r1); vec3 gr=sign(dd)*(dFdx(hh)*r1+dFdy(hh)*r2); vec3 nn=normalize(abs(dd)*normal-gr*faceDirection); if (abs(dd)>1e-9) normal=nn; }
      if (gNear>0.) { vec2 s0=dFdx(vMapUv), s1=dFdy(vMapUv); vec3 a1=cross(q1,normal), a0=cross(normal,q0); vec3 Tt=a1*s0.x+a0*s1.x, Bt=a1*s0.y+a0*s1.y; float dt=max(dot(Tt,Tt),dot(Bt,Bt)); normal=normalize(normal+(Tt*(gTw.x*2.-1.)+Bt*(gTw.y*2.-1.))*(dt==0.?0.:inversesqrt(dt))*uThread*gNear); } }`,
    map: 'gTw = texture2D(tTwill, vMapUv*uWeave); { vec2 fw=fwidth(vMapUv*uWeave)*16.; gNear=smoothstep(.9,.25,max(fw.x,fw.y)); } diffuseColor.rgb *= mix(1., .72+.42*gTw.a, gNear*min(uThread*1.6,1.)); float cl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(cl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; if (uWorn>0.) { float w1=n31(vRest*19.), w2=n31(vRest*61.+3.), w3=n31(vRest*vec3(240.,90.,240.)); diffuseColor.rgb*=1.+uWorn*((w1-.5)*.34+(w2-.5)*.26+(w3-.5)*.30); } if (!gl_FrontFacing) diffuseColor.rgb *= uInner;',
  });
}

export function hair(map, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.32, alphaToCoverage: true, specularIntensity: 0.02, envMapIntensity: 0.45 });
  return patch(m, 'hair', { soft: o, final: 'outgoingLight = min(outgoingLight, vec3(1.1));',
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#ffffff') }, uSat: { value: o.sat ?? 1 }, uGain: { value: o.gain ?? 1 }, uShine: { value: o.shine ?? 1 }, uLift: { value: o.lift ?? 0 }, uAx: { value: o.across ? 1 : 0 }, uPart: { value: o.part ? new THREE.Vector4(...o.part, 1) : o.back ? new THREE.Vector4(...o.back, 0, o.solid ? 3 : 2) : new THREE.Vector4(0, 0, 0, 0) }, uBase: { value: o.base ?? 0.055 * (o.gain ?? 1) + 0.5 * (o.lift ?? 0) }, uSalt: { value: o.salt ?? 0 }, uRow: { value: new THREE.Vector2(...(o.rows ?? [0, 0])) }, uRq: { value: o.deq ?? new THREE.Vector4(0, 0, 0, 1) }, uUnder: m.userData.under = { value: 0 } },
    vhead: 'attribute vec4 edge; varying float vEdge,vLoose; varying vec3 vRest; uniform vec4 uRq; uniform float uUnder;', vbody: 'transformed -= normal*uUnder*.0042/uRq.w; vEdge = edge.r; vLoose = edge.r-edge.g; vRest = position*uRq.w+uRq.xyz;',
    head: 'uniform vec3 uTint; uniform float uSat,uGain,uShine,uLift,uAx; uniform vec4 uPart; uniform float uBase,uSalt; uniform vec2 uRow; uniform float uUnder; varying float vEdge,vLoose; varying vec3 vRest; vec3 gT=vec3(0.),gB=vec3(0.); float gN=0.,gD=0.,gE=0.,gK=1.;\n#define SUV (uAx>.5?vMapUv.yx:vMapUv)\nfloat hh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float hn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y); }', // which way the strands run in the texture
    // With a parting given, every strand starts there and falls; with a point at the back, every strand is swept towards it. u counts strands around the head, v runs along them
    map: `if(uPart.w>.5){ vec3 r=vRest; float q=r.z-uPart.z, h=abs(r.x-uPart.x), w=q>0.?length(vec2(h,max(r.y-uPart.y,0.))):h; float u=atan(q,max(w,1e-4)), v=(h-r.y)*9.; float sd=r.x>uPart.x?37.:0.; if(uPart.w>1.5){ vec2 c=r.xy-uPart.xy; u=atan(c.x,c.y); v=(length(c)*.6-r.z)*9.; sd=0.; } vec2 hd=fwidth(vMapUv); float ma=uPart.w>1.5&&uPart.w<2.5?smoothstep(.12,.7,diffuseColor.a*(1.+max(0.,log2(max(hd.x,hd.y)*1024.))*.34)):1.; vec3 P=-vViewPosition, a=dFdx(P), b=dFdy(P); float ux=dFdx(u), uy=dFdy(u); gT=a*uy-b*ux; gT=dot(gT,gT)>1e-20?normalize(gT):vec3(0.,1.,0.);
        float px1=max(abs(ux)+abs(uy),1e-5); u+=.010*sin(v*2.1+u*9.)+.004*sin(v*6.3+u*31.); vec2 c0=vec2(u*26.+sd,v*.35), c1=vec2(u*92.+sd,v*.6), c2=vec2(u*330.+sd,v*1.1); float k1=1.-smoothstep(.25,.9,px1*92.), k2=1.-smoothstep(.25,.9,px1*330.);
        float n0=hn(c0), n1=mix(.5,hn(c1),k1), n2=mix(.5,hn(c2),k2); gN=(n1-.5)*.7+(n2-.5)*.9; float e0=.12; gD=(hn(c0+vec2(e0,0.))-hn(c0-vec2(e0,0.)))*1.5+((hn(c1+vec2(.25,0.))-hn(c1-vec2(.25,0.)))*.95)*k1+((hn(c2+vec2(.3,0.))-hn(c2-vec2(.3,0.)))*.7)*k2;
        float deep=smoothstep(.02,.34,n0*.5+n1*.5), tone=(.22+.95*deep)*(.45+1.1*n2)*(.9+.25*hn(vec2(u*7.+sd,v*.2))); // Cornrows: uRow.x radians apart, plaited down to height uRow.y
        float sk=0.; if(uRow.x>0.){ float ru=u/uRow.x+.5+.06*sin(v*1.7), s=(fract(ru)-.5)*2., on=smoothstep(uRow.y,uRow.y+.02,r.y), as=abs(s), ph=(v*11.-as*.62+floor(ru)*.37+.25*hn(vec2(floor(ru),v*2.)))*6.2832, kp=1.-smoothstep(1.2,3.,fwidth(v)*69.), cp=cos(ph)*kp, pl=.5+.5*sin(ph)*kp; sk=on*smoothstep(.84,.98,as)*(1.-smoothstep(.3,.9,px1/uRow.x*3.)); tone*=mix(1.,(.30+.70*smoothstep(1.,.66,as))*(.50+.75*pl),on); gD+=on*(s*1.2-sign(s)*.45*cp*smoothstep(0.,.25,as)); gE=on*cp*.6; gK=mix(.30,1.,kp); }
        diffuseColor=vec4(uTint*uBase*tone*mix(1.,.35+1.1*mix(.62,smoothstep(.25,.6,hn(vec2(u*120.+sd,v*.3))),1.-smoothstep(.2,.8,px1*120.)),uSalt),1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.050,.025,.017),sk*.8); diffuseColor.a=vLoose>.5?1.:smoothstep(0.,.16,max(vEdge,uPart.w>2.5?.42:0.)*1.15-hn(vec2(u*210.+sd,v*.15))*(uPart.w>2.5&&uRow.x<=0.?.5:.9+sk*.5)+(vEdge>.995?1.:0.))*ma; }
      else { float hl = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = (mix(vec3(hl), diffuseColor.rgb, uSat)*uGain+uLift)*uTint; vec2 hd=fwidth(vMapUv); float hm=max(0.,log2(max(hd.x,hd.y)*1024.)); diffuseColor.a = smoothstep(.12,.7,diffuseColor.a*(1.+hm*.34)); float hs = fract(sin(dot(floor(SUV*vec2(420.,2.)),vec2(12.9,78.2)))*43758.5); { float e1=fract(sin(floor(SUV.x*210.)*12.9)*43758.5), e2=fract(sin(floor(SUV.x*640.)*7.7)*43758.5), el=e1*.45+e2*.45; diffuseColor.a *= vEdge>.995?1.:smoothstep(el, el+.22, vEdge*1.12); } diffuseColor.rgb *= mix(.62+.76*hs, 1., smoothstep(.0006,.0024,hd.x)); }`,
    normal: 'if(uUnder>.5){ diffuseColor.rgb*=.30; if(vLoose>.5) discard; } if(uPart.w>.5&&vLoose<.5){ gB=normalize(cross(normal,gT)); normal=normalize(normal-gB*gD*.55-gT*gE*.38); }',
    // Two highlights along the strand, the second tinted by the hair itself
    light: `vec3 irradiance = (dotNL*.75+.12) * directLight.color; { vec3 up = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 Th = uPart.w>.5?normalize(gT - geometryNormal*dot(gT,geometryNormal)*(1.-vLoose)):normalize(up - geometryNormal*dot(up,geometryNormal)); if(dot(Th,up)<0.) Th=-Th; vec3 Hh = normalize(directLight.direction + geometryViewDir);
      float n1 = uPart.w>.5?gN*.9:fract(sin(dot(floor(SUV*vec2(260.,3.)),vec2(12.9,78.2)))*43758.5)-.5; float t1 = dot(normalize(Th+geometryNormal*(.10+n1*.22)),Hh), t2 = dot(normalize(Th+geometryNormal*(-.12+n1*.22)),Hh);
      float s1 = pow(max(0.,1.-t1*t1),90.), s2 = pow(max(0.,1.-t2*t2),26.); reflectedLight.directSpecular += min(directLight.color*uShine*(1.-uUnder)*gK*(s1*.018*(1.+min(uPart.w,1.)*(1.2+gN*3.)) + s2*.30*(1.+min(uPart.w,1.)*.9)*material.diffuseColor)*mix(1.,clamp(.72+gN*1.5,.12,1.6),min(uPart.w,1.))*saturate(dotNL*2.5+.05), vec3(uRow.x>0.?.13*gK:.45)); }`,
  });
}
// One hair: a ribbon as wide as a hair, turned to face whoever looks at it. Thinner than a pixel, it covers less of the pixel instead.
const FACING = (min) => [`vec3 objectNormal = uTube>.5?normal:normalize(position-uMid);`, `vTan = normalize((modelViewMatrix*vec4(tang.xyz,0.)).xyz); vInfo = info; vSide = tang.w; vCover = 1.;
  if (uTube<.5) { float tip = mix(1.,mix(1.,.25,uTip),pow(info.x,mix(3.,1.5,uTip))), w = uWide*(.75+.5*info.y)*tip, px = -mvPosition.z*2./(projectionMatrix[1][1]*uFine.x), ww = max(w, ${min}); vCover = w/ww; vec3 sd = cross(vTan, normalize(mvPosition.xyz)); mvPosition.xyz += normalize(sd+1e-6)*ww*sign(tang.w); gl_Position = projectionMatrix*mvPosition; }`];
const FINE_HEAD = 'attribute vec4 tang,info; uniform vec3 uMid; uniform float uTube,uWide,uTip; uniform vec4 uFine; varying vec3 vTan; varying vec4 vInfo; varying float vCover,vSide;';
export function strand(o = {}) {
  const C = (c) => ({ value: new THREE.Color(c) }), u = { uMid: { value: o.mid || new THREE.Vector3() }, uTube: { value: o.tube ? 1 : 0 }, uWide: { value: o.wide || 4e-5 }, uTip: { value: o.tip ?? 0 }, uCol: C(o.color ?? '#1c120c'), uAlt: C(o.alt ?? o.color ?? '#2a1a10'), uGrey: C(o.grey ?? '#b9b4ab'), uSalt: { value: o.salt ?? 0 }, uGloss: { value: o.gloss ?? 1 }, uRootDim: { value: o.dim ?? 0.55 }, uFull: { value: o.full ?? 1 }, uDown: { value: o.down ? 1 : 0 } };
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true, specularIntensity: 0.0, envMapIntensity: 0.55 });
  const q = patch(m, 'strand', { soft: o.soft ? o : {}, uniforms: u, vhead: FINE_HEAD, vproj: FACING('px*.31'), 
    head: 'uniform vec3 uCol,uAlt,uGrey; uniform float uSalt,uRootDim,uGloss,uFull,uTube,uDown; uniform vec4 uFine; varying vec3 vTan; varying vec4 vInfo; varying float vCover,vSide; vec3 gT; float gO,gR; float h1(float x){ return fract(sin(x*91.345)*47453.5); } float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }',
    map: `gT = normalize(vTan); gO = vInfo.w; gR = h1(vInfo.y*7.+vInfo.z*3.); vec3 hc = mix(uCol,uAlt,smoothstep(.15,.9,vInfo.z)); hc = mix(hc, uGrey*(.7+.5*gR), step(1.-uSalt, fract(vInfo.y*3.7+vInfo.z))); hc *= .62+.76*gR;
      if (uTube>.5) { float a=vInfo.y*26., l=vInfo.x*170.; float f0=n2(vec2(a+vInfo.z*90.+sin(l*.23)*1.2,l*.16)), f1=n2(vec2(a*3.1+vInfo.z*31.,l*.3)); float fw=clamp(1.4-fwidth(a*3.1),0.,1.); hc = uCol*(.35+1.5*mix(.5,f0*.6+f1*.4,fw)); gR=mix(.5,f1,fw); }
      else hc *= mix(uRootDim,1.,smoothstep(0.,.25,vInfo.x));
      diffuseColor = vec4(hc, 1.); float ign = fract(52.9829189*fract(dot(gl_FragCoord.xy+uFine.z*5.588238,vec2(.06711056,.00583715))));
      float cv = saturate(vCover*uFull)*(1.-.55*smoothstep(.72,1.,vInfo.x)*(1.-uTube)), dz=fract(ign+gR*7.31+vInfo.x*13.7); diffuseColor.a = uTube>.5?1.:uFine.y>.5?saturate(cv+(dz-.5)*.7*(1.-abs(cv*2.-1.)*.6)):1.; if (uFine.y<.5&&uTube<.5&&cv<dz*.8) discard; if (diffuseColor.a<.02) discard;`,
    // Light slides along a hair, passes through it, and comes back out tinted
    light: `vec3 irradiance; { vec3 L=directLight.direction, Vw=geometryViewDir, N0=normalize(vNormal)*(uTube>.5&&!gl_FrontFacing?-1.:1.); float TL=dot(gT,L), sTL=sqrt(max(0.,1.-TL*TL)), nl=dot(N0,L), wrap=saturate((nl+.38)/1.38); vec3 base=mix(material.diffuseColor,sqrt(material.diffuseColor)*.5,.12); float open=mix(.22,1.,gO);
      irradiance = directLight.color*mix(sTL*.55,1.,.35)*wrap*open*1.25; vec3 Hh=normalize(L+Vw); float sh=(gR-.5)*.13; float a=dot(normalize(gT+N0*(.09+sh)),Hh), b=dot(normalize(gT-N0*(.11+sh)),Hh); float s1=pow(sqrt(max(0.,1.-a*a)),190.), s2=pow(sqrt(max(0.,1.-b*b)),42.); float gate=saturate(nl*1.8+.35)*open;
      reflectedLight.directSpecular += directLight.color*uGloss*gate*(s1*(.026+.03*gR)+s2*(.25+.5*gR)*base*1.25); reflectedLight.directSpecular += directLight.color*base*pow(saturate(dot(-L,Vw)),7.)*sTL*.42*mix(.25,1.,gO)*uGloss; }`,
    ao: '{ float o1=mix(.16,1.,gO); reflectedLight.indirectDiffuse*=o1; reflectedLight.indirectSpecular*=0.; }',
    final: 'outgoingLight = min(outgoingLight, vec3(1.6)); if (uDown>.5) outgoingLight*=1.;' });
  q.userData.u = u; return q;
}
export const strandDepth = (src, o = {}) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, src.userData.u, { uFine: shared.uFine }); const F = FACING('.00060'); if (o.soft) { Object.assign(s.uniforms, { uTime: shared.uTime, uDeq: { value: o.deq } }, o.soft); }
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FINE_HEAD}\n${o.soft ? SOFT_HEAD : ''}`).replace('#include <skinning_vertex>', o.soft ? SOFT_BODY : '').replace('#include <project_vertex>', `#include <project_vertex>\n${F[1]}`); }; m.customProgramCacheKey = () => 'strandDepth' + (o.soft ? 'S' : ''); return m; };

export const eye = (map, gaze, c = ['#4a2c16', '#2a170b']) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.12, alphaTest: 0.5 }), 'eye', { gaze, uniforms: { uIris: { value: new THREE.Color(c[0]) }, uCore: { value: new THREE.Color(c[1]) } },
  head: 'varying vec3 vEy; uniform vec3 uIris,uCore; vec2 gOff; float gIr; float i2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(dot(i,vec2(12.9898,78.233)),dot(i+vec2(1.,0.),vec2(12.9898,78.233)),dot(i+vec2(0.,1.),vec2(12.9898,78.233)),dot(i+1.,vec2(12.9898,78.233))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }',
  map: `float lid = mix(.20,1.,smoothstep(.40,-.02,vEy.y))*mix(.72,1.,smoothstep(-.50,-.18,vEy.y))*mix(.50,1.,smoothstep(.86,.40,abs(vEy.x))); vec2 id=vMapUv-vec2(.288,.7095), ie=vMapUv-vec2(.7071,.2976); if(dot(ie,ie)<dot(id,id)) id=ie; float ir=length(id)/.114; vec2 iv=id/max(length(id),1e-5); vec3 white=diffuseColor.rgb*vec3(.60,.575,.555)*mix(vec3(1.,.80,.76),vec3(1.),smoothstep(.75,.30,abs(vEy.x)));
    float fb=i2(iv*15.+ir*1.6)*.45+i2(iv*34.+ir*2.3+7.)*.33+i2(iv*70.-ir*3.+3.)*.22, fr=i2(iv*9.-ir*5.); float ring=ir+.10*(fr-.5); vec3 ic=mix(uCore,uIris,smoothstep(.40,.66,ring)); ic*=.14+1.35*fb*fb; ic*=1.+.55*smoothstep(.10,.0,abs(ring-.50)); ic*=1.-.86*smoothstep(.74,1.0,ir); ic*=smoothstep(.315,.365,ir+.012*(fr-.5)); gIr=1.-smoothstep(.95,1.07,ir); diffuseColor.rgb=mix(white,ic,gIr)*lid;
    { vec2 ax=dFdx(vMapUv), ay=dFdy(vMapUv); float dt=ax.x*ay.y-ax.y*ay.x; gOff=abs(dt)>1e-12?vec2(ay.y*id.x-ay.x*id.y,-ax.y*id.x+ax.x*id.y)/dt:vec2(0.); gOff=gOff/max(length(gOff),1e-5)*min(ir,1.); }`,
  // The cornea gathers light on the far side of the iris
  light: 'vec3 irradiance = dotNL*directLight.color; { vec2 lv=directLight.direction.xy; float far=saturate(dot(gOff,-lv/max(length(lv),1e-4))*.5+.5); irradiance*=mix(1.,.40+1.25*far*far,gIr); }',
  final: 'outgoingLight += uAura*uAuraPow*.06*diffuseColor.rgb*3.;' });
// The cornea: nothing but reflection, laid over the iris
export const cornea = (map, gaze) => { const m = new THREE.MeshPhysicalMaterial({ map, color: '#000', roughness: 0.03, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  return patch(m, 'cornea', { gaze, head: 'varying vec3 vEy;', final: 'outgoingLight *= mix(.15,1.,smoothstep(.42,.12,vEy.y));', map: 'if (diffuseColor.a > .5) discard; diffuseColor = vec4(0.,0.,0.,1.);' }); };
export const lash = (map, color = '#150d0a') => patch(new THREE.MeshStandardMaterial({ map, color, roughness: 0.9, transparent: true, side: THREE.DoubleSide, depthWrite: false }), 'lash', { final: 'outgoingLight = totalDiffuse*.8+totalSpecular*.25;' });
export const teeth = (map) => patch(new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 0.6 }), 'teeth', { map: 'diffuseColor.rgb *= .62;' });

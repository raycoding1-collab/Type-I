import * as THREE from 'three';
import { NOISE, CHAPMAN, SKY, QUAD_VS } from './shaders.js';
import { rng } from './planet.js';
import { coast, height, tower, tube, box, crown, palm, Mesher, PROFILES, CLAY, SAND, TRIM, LEAF, ss, fbm } from './architecture.js';

// 1 unit = 10 m. Looking down -z is looking south; +x is west.
const LAT = 9 * Math.PI / 180, DECL = 23.4 * Math.PI / 180;
const V3 = THREE.Vector3, V2 = THREE.Vector2, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

const SKY_LOOKUP = /* glsl */`
uniform sampler2D uSky;
vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,.5+.5*sign(d.y)*sqrt(abs(asin(clamp(d.y,-1.,1.)))*.63661977));}
vec3 skyAt(vec3 d){return texture2D(uSky,skyUV(d)).rgb;}`;

const AIR = /* glsl */`
uniform float uHaze,uGlow;uniform vec3 S;uniform vec3 uSun;
vec3 throughAir(vec3 c,vec3 w){
  vec3 v=w-cameraPosition;float d=length(v);vec3 r=v/max(d,.001);const float HS=70.;
  float y0=max(cameraPosition.y,0.),y1=max(w.y,0.),dy=y1-y0,e0=exp(-y0/HS),den=abs(dy)<.5?e0:HS*(e0-exp(-y1/HS))/dy;
  vec3 ex=exp(-vec3(.80,1.,1.32)*uHaze*d*den);
  vec3 a=skyAt(normalize(vec3(r.x,max(r.y,0.)*.6+.018,r.z)));
  a+=uSun*.0045*pow(max(dot(r,S),0.),7.);
  a+=vec3(1.,.55,.26)*uGlow*.012*exp(-length(w.xz-vec2(-40.,-40.))*.006);
  return c*ex+a*(1.-ex);
}
vec3 street(vec3 w){float d=min(length(w.xz-vec2(-46.,-44.))*.016,min(length(w.xz-vec2(186.,-30.))*.020,length(w.xz-vec2(0.,118.))*.011));return vec3(1.,.60,.31)*uGlow*.26*exp(-d)*exp(-max(w.y,0.)*.085);}`;

export async function buildCity({ renderer, lite, camera }) {
  const rest = () => new Promise(r => setTimeout(r, 0));
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 1, 9000);
  const rnd = rng(1982), S = new V3(0, 1, 0);

  // ---------------------------------------------------------------- textures made here
  const skyRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false }); skyRT.texture.wrapS = THREE.RepeatWrapping;
  const CW = lite ? 1024 : 2048, CH = lite ? 384 : 640;
  const mkCloud = () => { const t = new THREE.WebGLRenderTarget(CW, CH, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false }); t.texture.wrapS = THREE.RepeatWrapping; return t; };
  let cloudA = mkCloud(), cloudB = mkCloud();
  const G = { S: { value: S }, uSky: { value: skyRT.texture }, uClouds: { value: cloudA.texture }, uHaze: { value: 6e-4 }, uSun: { value: new V3(1, 1, 1) }, uNight: { value: 0 }, uLate: { value: 0 }, uGlow: { value: 0 }, uT: { value: 0 }, uCloudRot: { value: 0 }, uSE: { value: new V3() }, uPx: { value: .001 }, uGround: { value: 0 } };
  const u = (o = {}) => ({ ...G, ...o });

  // tileable 3D noise: r = billowy base, g = fine erosion
  const N3 = 48, vol = new Uint8Array(N3 ** 3 * 2);
  {
    const grid = (f, s) => { const a = new Float32Array(f ** 3 * 3), q = rng(s); for (let i = 0; i < a.length; i++) a[i] = q(); return { f, a }; };
    const worley = ({ f, a }, x, y, z) => { x *= f; y *= f; z *= f; const i = x | 0, j = y | 0, k = z | 0; let m = 9; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const X = i + d, Y = j + b, Z = k + c, o = (((Z + f) % f) * f * f + ((Y + f) % f) * f + ((X + f) % f)) * 3, ex = X + a[o] - x, ey = Y + a[o + 1] - y, ez = Z + a[o + 2] - z, r = ex * ex + ey * ey + ez * ez; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); };
    const value = ({ f, a }, x, y, z) => { x *= f; y *= f; z *= f; const i = x | 0, j = y | 0, k = z | 0; let p = x - i, q = y - j, r = z - k; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q); r = r * r * (3 - 2 * r); const g = (X, Y, Z) => a[(((Z % f) * f + (Y % f)) * f + (X % f)) * 3]; const l = (a, b, t) => a + (b - a) * t; return l(l(l(g(i, j, k), g(i + 1, j, k), p), l(g(i, j + 1, k), g(i + 1, j + 1, k), p), q), l(l(g(i, j, k + 1), g(i + 1, j, k + 1), p), l(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), p), q), r); };
    const w = [grid(4, 1), grid(8, 2), grid(16, 3)], p = [grid(4, 5), grid(8, 6), grid(16, 7), grid(24, 8)];
    let o = 0;
    for (let z = 0; z < N3; z++) { if (z % 12 === 0) await rest(); for (let y = 0; y < N3; y++) for (let x = 0; x < N3; x++) { const X = x / N3, Y = y / N3, Z = z / N3, W = worley(w[0], X, Y, Z) * .60 + worley(w[1], X, Y, Z) * .28 + worley(w[2], X, Y, Z) * .12, P = value(p[0], X, Y, Z) * .5 + value(p[1], X, Y, Z) * .3 + value(p[2], X, Y, Z) * .2; vol[o++] = clamp(P * .55 + W * .62 - .12, 0, 1) * 255; vol[o++] = (worley(w[1], X, Y, Z) * .55 + worley(w[2], X, Y, Z) * .45) * 255; } }
  }
  const volTex = new THREE.Data3DTexture(vol, N3, N3, N3); Object.assign(volTex, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  // water ripples
  const WN = 256, wave = new Uint8Array(WN * WN * 4);
  {
    const H = new Float32Array(WN * WN), q = rng(77), W = []; for (let i = 0; i < 90; i++) { const a = q() * TAU, k = 2 + Math.floor(q() ** 1.6 * 34), kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = Math.hypot(kx, ky) || 1; W.push([kx, ky, q() * TAU, 1 / l ** 1.05]); }
    for (let y = 0; y < WN; y++) for (let x = 0; x < WN; x++) { let h = 0; for (const [a, b, p, m] of W) h += Math.sin((a * x + b * y) / WN * TAU + p) * m; H[y * WN + x] = h; }
    for (let y = 0; y < WN; y++) for (let x = 0; x < WN; x++) { const o = (y * WN + x) * 4, dx = H[y * WN + (x + 1) % WN] - H[y * WN + (x + WN - 1) % WN], dy = H[((y + 1) % WN) * WN + x] - H[((y + WN - 1) % WN) * WN + x]; wave[o] = clamp(128 + dx * 190, 0, 255); wave[o + 1] = clamp(128 + dy * 190, 0, 255); wave[o + 2] = clamp(128 + H[y * WN + x] * 30, 0, 255); wave[o + 3] = 255; }
  }
  const waveTex = new THREE.DataTexture(wave, WN, WN); Object.assign(waveTex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  await rest();

  // ---------------------------------------------------------------- sky
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qScene = new THREE.Scene(), qCam = new THREE.Camera(); quad.frustumCulled = false; qScene.add(quad);
  const skyMat = new THREE.ShaderMaterial({ uniforms: u(), depthTest: false, depthWrite: false, vertexShader: QUAD_VS, fragmentShader: CHAPMAN + SKY + `uniform vec3 S;varying vec2 vUv;void main(){float a=(vUv.x-.5)*6.2831853,e=vUv.y*2.-1.;e=sign(e)*e*e*1.5707963;vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));vec3 c=skyScatter(d,S);if(e<0.)c*=mix(1.,.45,smoothstep(0.,-.25,e));gl_FragColor=vec4(c,1.);}` });
  // Volumetric cumulus, marched once per change of light and kept as a panorama.
  const cloudMat = new THREE.ShaderMaterial({ uniforms: u({ vol: { value: volTex } }), depthTest: false, depthWrite: false, vertexShader: QUAD_VS, fragmentShader: NOISE + CHAPMAN + SKY + SKY_LOOKUP + /* glsl */`
    precision highp sampler3D;uniform sampler3D vol;uniform vec3 S;uniform float uNight;varying vec2 vUv;
    const float LO=1.1,HI=4.2;
    float dens(vec3 p,float h,bool fine){
      float hf=(h-LO)/(HI-LO);if(hf<0.||hf>1.)return 0.;
      float cov=texture(vol,vec3(p.xz*.0115+.13,.37)).r*.62+texture(vol,vec3(p.zx*.031+.51,.81)).r*.38;
      cov=smoothstep(.36,.66,cov);float top=.20+.80*cov;
      float sh=smoothstep(0.,.05,hf)*smoothstep(top,top*.45,hf);
      float n=texture(vol,vec3(p.x,h*1.15,p.z)*.135).r;
      float d=n*sh-(1.-cov*.86);if(d<=0.)return 0.;
      if(fine)d-=texture(vol,vec3(p.x,h,p.z)*.62).g*.16*(1.-smoothstep(0.,.5,d));
      return clamp(d*3.2,0.,1.);
    }
    float hg(float c,float g){return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5));}
    void main(){
      float az=(vUv.x-.5)*6.2831853,e=vUv.y*vUv.y*1.5707963;vec3 d=vec3(cos(e)*cos(az),sin(e),cos(e)*sin(az));
      float r0=RE+.2,b=r0*d.y;float t0=-b+sqrt(b*b-r0*r0+(RE+LO)*(RE+LO)),t1=min(-b+sqrt(b*b-r0*r0+(RE+HI)*(RE+HI)),t0+34.);
      float j=h21(gl_FragCoord.xy),T=1.,tw=0.,ws=0.;vec3 L=vec3(0);const int N=64;float mu=dot(d,S);
      vec3 sunC=sunTrans(2.5,S.y+.028)*22.*smoothstep(-.06,.01,S.y+.028);
      vec3 zen=skyAt(vec3(0,1,0)),hor=(skyAt(normalize(vec3(S.x,.12,S.z)))+skyAt(normalize(vec3(-S.x,.12,-S.z))))*.5;
      float pa=t0;
      for(int i=0;i<N;i++){
        float x=(float(i)+j)/float(N),t=mix(t0,t1,x*mix(1.,x,.55));float dt=(t1-t0)/float(N)*mix(1.,2.*x,.55);
        if(t>95.)break;vec3 p=vec3(d.x*t,r0+d.y*t,d.z*t);float h=length(p)-RE;
        float s=dens(p,h,true);if(s<.004)continue;
        float od=0.;for(int k=0;k<6;k++){float q=.06*pow(2.05,float(k));vec3 lp=p+S*q;od+=dens(lp,h+S.y*q,k<2)*q*.62;}
        float hf=(h-LO)/(HI-LO);
        vec3 li=vec3(0);float a=1.,g=1.;for(int k=0;k<3;k++){li+=a*exp(-od*7.5*g)*mix(hg(mu,.72*g),hg(mu,-.28*g),.38);a*=.55;g*=.42;}
        li*=sunC*(1.-.55*exp(-s*5.));
        li+=(zen*(.35+.65*hf)+hor*.55*(1.-hf*.5))*.30+vec3(1.,.62,.34)*.010*uNight*(1.-hf);
        float st=exp(-s*7.5*dt);L+=T*(1.-st)*li*3.0;tw+=T*(1.-st)*t;ws+=T*(1.-st);T*=st;if(T<.01)break;
      }
      float al=1.-T;float far=ws>0.?tw/ws:0.;vec3 hz=skyAt(normalize(vec3(d.x,max(d.y,.02),d.z)));
      float ex=exp(-far/38.);L=L*ex+hz*al*(1.-ex);
      // high ice cloud
      float tc=(9.)/max(d.y,.02);vec2 cp=d.xz*tc*.035;float w=fbm(cp*vec2(1.,3.2)+fbm(cp*1.7)*1.6);float ci=smoothstep(.50,.86,w)*smoothstep(.02,.30,d.y)*.38;
      vec3 cc=(sunTrans(9.,S.y+.05)*22.*(hg(mu,.6)*.55+.055)*smoothstep(-.09,.0,S.y+.05)+zen*.5);
      L+=cc*ci*(1.-al);al=1.-(1.-al)*(1.-ci*.75);
      gl_FragColor=vec4(L,al);
    }` });

  // The whole sky as one function, so that water and windows reflect the same thing you see.
  const SKY_FULL = NOISE + CHAPMAN + SKY + SKY_LOOKUP + /* glsl */`
    uniform sampler2D uClouds;uniform float uCloudRot,uNight,uPx,uT;uniform vec3 S,uSE,uSun;
    const float CF=${Math.cos(LAT).toFixed(6)},SF=${Math.sin(LAT).toFixed(6)};
    vec3 toEarth(vec3 d){return vec3(CF*d.y-SF*d.z,-d.x,SF*d.y+CF*d.z);}
    float sunlit(vec3 P){float b=dot(P,uSE);return b>0.?1.:smoothstep(6371.,6470.,length(P-b*uSE));}
    // the ring and belt are cylinders around the planet's axis; intersect them exactly
    vec3 band(vec3 D,float rr,out float t){vec3 O=RE*vec3(CF,0.,SF);float a=dot(D.xy,D.xy),b=dot(O.xy,D.xy),c=dot(O.xy,O.xy)-rr*rr;t=(-b+sqrt(max(b*b-a*c,0.)))/max(a,1e-6);return O+D*t;}
    vec3 ringSky(vec3 d,vec3 ext,out float cover){
      vec3 D=toEarth(d);float t;vec3 P=band(D,6978.,t);cover=0.;vec3 c=vec3(0);if(d.y<-.004)return c;
      float px=uPx*t*1.2,w=26.,lon=atan(P.y,P.x)*57.29578+1.5,z=P.z;
      float in_=smoothstep(w+px,w-px,abs(z));
      if(in_>0.){
        vec3 U=normalize(vec3(P.xy,0.));float sl=sunlit(P),sn=max(-dot(U,uSE),0.);
        float day=smoothstep(-.15,.6,dot(U,uSE));
        float fin=.62+.38*smoothstep(.2,.8,abs(fract(lon*11.)-.5)*2.);float f=mix(1.,fin,smoothstep(12.,14.,abs(z))*smoothstep(1.2,.2,px*.12));
        float keel=smoothstep(4.+px,4.-px,abs(z));float gap=smoothstep(1.2,0.,abs(abs(z)-12.5)-px*.4);
        float st=smoothstep(.55,.45,abs(fract(lon/10.+.5)-.5)*10.);
        float pl=vn(vec2(lon*30.,z*.35));vec3 al=vec3(.62,.61,.58)*mix(1.,f,.55)*(1.-.30*gap)*(1.-.35*keel)*(.86+.28*pl)*(1.-.35*abs(z)/w);
        c=al*(vec3(1.,.95,.88)*22.*.3183*sl*(sn*1.0+.05+.10*smoothstep(-.05,.25,dot(U,uSE)))+vec3(.42,.58,.85)*1.15*day);
        float li=step(.55,h21(vec2(floor(lon*46.),floor(z*.5))));c+=vec3(1.,.80,.55)*(.09+.42*li*step(abs(z),14.)+.60*keel+1.3*st*smoothstep(11.,4.,abs(z)))*(1.-.9*day)*uNight;
        cover=in_;c*=in_*mix(.75,.20,uNight);
      }
      vec3 Q=band(D,42164.,t);float pb=uPx*t;float bb=smoothstep(60.+pb,60.-pb*.2,abs(Q.z));float bs=sunlit(Q);
      c+=(1.-cover)*bb*mix(1.,.45,uNight)*vec3(1.,.90,.76)*bs*(.85+.4*vn(vec2(atan(Q.y,Q.x)*700.,1.)));
      // tethers: radial lines at every tenth degree, the nearest one and a half degrees west
      for(int k=-2;k<3;k++){float l=(-1.5+10.*float(k))*.01745329;vec3 e1=vec3(cos(l),sin(l),0.),O=RE*vec3(CF,0.,SF);float o1=dot(O,e1);vec3 e2=O-o1*e1;float o2=length(e2);e2/=o2;vec3 n=cross(e1,e2);
        float ds=abs(dot(D,n)),d2=dot(D,e2);if(d2<0.){float tt=-o2/d2,r=o1+tt*dot(D,e1);if(r>6380.&&r<6978.){float a=smoothstep(uPx*1.25,uPx*.2,ds);vec3 pp=O+D*tt;c+=a*(1.-cover)*(vec3(1.,.93,.84)*sunlit(pp)*mix(1.5,.5,uNight)+vec3(1.,.75,.5)*.10*uNight*(1.+4.*step(.92,fract(r*.021-uT*.03))));}}}
      return c*ext;
    }
    vec3 skyFull(vec3 d,float detail){
      vec3 c=skyAt(d);float up=smoothstep(-.006,.004,d.y);
      vec3 ext=sunTrans(.2,max(d.y,0.))*up;float cover;vec3 r=ringSky(d,ext,cover);
      if(detail>.5&&uNight>.01){vec3 q=d*170.,i=floor(q),f=fract(q)-.5;vec3 o=vec3(h31(i),h31(i+7.),h31(i+13.))-.5;float s=h31(i+29.);float m=pow(max(s-.94,0.)/.06,3.);c+=(1.-cover)*ext*uNight*m*smoothstep(.16,.0,length(f-o*.6))*mix(vec3(.75,.85,1.1),vec3(1.1,.9,.7),h31(i+3.))*.85;}
      c+=r;
      float mu=dot(d,S);if(detail>.5)c+=ext*(1.-cover)*vec3(1.,.95,.88)*(1500.*smoothstep(.999962,.999975,mu));
      c+=ext*uSun*.0011*pow(max(mu,0.),900.);
      vec4 k=texture2D(uClouds,vec2(atan(d.z,d.x)*.15915494+.5+uCloudRot,sqrt(max(asin(clamp(d.y,0.,1.)),0.)*.63661977)));k*=smoothstep(-.001,.012,d.y);
      return c*(1.-k.a)+k.rgb;
    }`;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 32), new THREE.ShaderMaterial({ uniforms: u(), side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`, fragmentShader: SKY_FULL + `uniform float uGround;varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyFull(d,1.);if(uGround>.5&&d.y<0.)c=mix(c*.5,skyAt(vec3(0,1,0))*vec3(.18,.24,.14)+uSun*max(S.y,0.)*vec3(.018,.024,.012),smoothstep(0.,-.12,d.y));gl_FragColor=vec4(c,1.);}` }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(dome.geometry, dome.material.clone()); envDome.material.uniforms = u({ uGround: { value: 1 } }); envDome.frustumCulled = false; envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;

  // ---------------------------------------------------------------- material with our air, and our own surface code
  const keepNormal = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
  function mat(o, { vp = '', v = '', fp = '', color = '', rough = '', normal = '', emit = '', un = {}, key = '' } = {}) {
    const m = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, side: THREE.DoubleSide, ...o });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, G, un);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vOb;\n' + vp).replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb=position;\n' + v)
        .replace('#include <fog_vertex>', `vec4 ww=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nww=instanceMatrix*ww;\n#endif\nvW=(modelMatrix*ww).xyz;`).replace('#include <fog_pars_vertex>', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vOb;uniform float uT,uNight,uLate;\n' + NOISE + SKY_LOOKUP + AIR + fp)
        .replace('#include <fog_pars_fragment>', '').replace('#include <normal_fragment_begin>', keepNormal + '\n' + normal).replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emit + '\ntotalEmissiveRadiance+=diffuseColor.rgb*street(vW);')
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb=throughAir(gl_FragColor.rgb,vW);');
    };
    m.customProgramCacheKey = () => key + [vp, v, fp, color, rough, normal, emit].join('|').length; return m;
  }
  const setShadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
  const REFLECT = 1; // layer drawn into the water's mirror

  // ---------------------------------------------------------------- land
  {
    const X0 = -760, X1 = 640, Z0 = -700, Z1 = 380, nx = lite ? 250 : 420, nz = lite ? 200 : 330, p = new Float32Array((nx + 1) * (nz + 1) * 3), ix = [];
    // finer cells near the bay
    const wx = i => { const t = i / nx * 2 - 1; return lerp(X0, X1, .5) + (X1 - X0) / 2 * (t * .55 + t * t * t * .45); }, wz = j => { const t = j / nz * 2 - 1; return lerp(Z0, Z1, .5) + (Z1 - Z0) / 2 * (t * .6 + t * t * t * .4) ; };
    for (let j = 0, o = 0; j <= nz; j++) { if (j % 40 === 0) await rest(); for (let i = 0; i <= nx; i++) { const x = wx(i), z = wz(j); p[o++] = x; p[o++] = height(x, z); p[o++] = z; } }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const land = setShadow(new THREE.Mesh(g, mat({ roughness: .95 }, { key: 'land',
      normal: /* glsl */`{float far=length(vW-cameraPosition);float k=smoothstep(900.,60.,far);vec3 q=vW*.62;const vec2 e=vec2(.35,0.);
        #define CANOPY(p) (vn3(p)+.5*vn3((p)*2.3+3.))
        float h0=CANOPY(q);vec3 gr=vec3(CANOPY(q+e.xyy),CANOPY(q+e.yxy),CANOPY(q+e.yyx))-h0;
        vec3 wn=inverseTransformDirection(normal,viewMatrix);gr-=wn*dot(gr,wn);wn=normalize(wn-gr*(.75+1.0*k)*smoothstep(.6,2.5,vW.y));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`,
      color: /* glsl */`{vec3 wn=normalize(cross(dFdx(vW),dFdy(vW)));float sl=1.-abs(wn.y);float n=fbm(vW.xz*.05),n2=vn3(vW*.62)+.5*vn3(vW*1.426+3.),n3=vn3(vW*4.);
        vec3 f=mix(vec3(.026,.060,.016),vec3(.075,.115,.026),n*n2*1.2);f*=.40+.85*smoothstep(.3,1.15,n2);f*=.8+.4*n3;
        vec3 rock=vec3(.24,.21,.17)*(.7+.6*fbm(vW.xz*.3+vW.y*.4));f=mix(f,rock,smoothstep(.60,.78,sl+n3*.10)*smoothstep(2.,8.,vW.y));
        vec3 sand=vec3(.52,.44,.31)*(.9+.2*n3);f=mix(sand,f,smoothstep(.30,.75,vW.y+n3*.2));f=mix(vec3(.10,.10,.07),f,smoothstep(-.4,.12,vW.y));diffuseColor.rgb=f;}` })));
    land.layers.enable(REFLECT); scene.add(land);
    // far ranges, pale with distance
    const far = (r, h, a0, a1, seed) => { const P = [], I = [], n = 220; for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(a0, a1, t), H = h * Math.min(1, Math.sin(t * Math.PI) * 3) * (.25 + 1.1 * fbm(t * 7 + seed, seed, 6)), x = -Math.sin(a) * r, z = -Math.cos(a) * r; for (let k = 0; k <= 5; k++) { const q = k / 5; P.push(x * (1 + q * .16), H * q ** .75 - 2, z * (1 + q * .16)); if (i < n && k < 5) { const o = i * 6 + k; I.push(o, o + 6, o + 1, o + 1, o + 6, o + 7); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, land.material); m.layers.enable(REFLECT); scene.add(m); };
    far(1250, 250, .74, 2.3, 3); far(2100, 430, .62, 2.2, 9); far(1500, 170, -2.4, -.92, 5);
  }
  await rest();

  // ---------------------------------------------------------------- towers
  const occupied = [], edges = [];
  const CITY_FS = 'varying vec4 vM;', CITY_VP = 'attribute vec4 aM;varying vec4 vM;', CITY_V = 'vM=aM;';
  const build = (un = {}) => mat({ vertexColors: true, roughness: .55 }, { key: 'build', vp: CITY_VP, v: CITY_V, fp: CITY_FS + `float cWin;vec3 cCol;`, un,
    color: /* glsl */`{
      float k=vM.x;cWin=0.;cCol=vec3(0);diffuseColor.rgb*=k>.5&&k<1.5?1.:vM.y;
      if(k<.5){float st=vn(vW.xz*1.3+vW.y*.7);diffuseColor.rgb*=.93+.10*st;}
      else if(k<1.5){                                                       // glass wall, three storeys to a terrace
        vec2 q=vec2(vM.z/3.2,vM.w/3.8);vec2 f=fract(q),c=floor(q);float d=length(cameraPosition-vW),lod=smoothstep(320.,70.,d);
        float mul=max(smoothstep(.055,.03,min(f.x,1.-f.x)),smoothstep(.13,.09,f.y))*lod;
        float h=h21(c),h2=h21(c+37.);float blind=step(.72,h2)*.8;
        diffuseColor.rgb=mix(mix(vec3(.045,.060,.066),vec3(.40,.36,.30),blind*.55),vec3(.52,.50,.46),mul)*vM.y*1.1;
        float hood=smoothstep(.30,.75,vn(vec2(vM.z*.012,vM.w*.035)+7.));float fr=mix(.62,.12,uLate)*(.18+.95*hood);float on=step(1.-fr,h);float warm=h21(c+91.);
        float room=on*(1.-mul)*(.35+.65*smoothstep(0.,.55,f.y))*(.55+.9*h2);
        cWin=mix(fr*.42,room,lod);cCol=mix(vec3(1.,.50,.18),vec3(1.,.74,.44),warm);cCol=mix(cCol,vec3(.70,.85,1.),step(.95,warm));
      }else if(k<2.5){float n=vn(vW.xz*3.);diffuseColor.rgb=mix(vec3(.03,.06,.016),vec3(.09,.13,.035),n)*vM.y;}
      else cCol=vec3(1.,.42,.22)*.4;
    }`,
    rough: `if(vM.x>.5&&vM.x<1.5)roughnessFactor=.12;else if(vM.x>1.5&&vM.x<2.5)roughnessFactor=1.;`,
    emit: `totalEmissiveRadiance+=cCol*cWin*uNight*.60+(vM.x>2.5?vec3(1.,.42,.22)*uNight*.7:vec3(0));if(vM.x<.5)totalEmissiveRadiance+=vec3(1.,.70,.42)*uNight*.030*smoothstep(1.,.2,vM.y);` });
  const bmat = build();
  const addBuild = (M, cast = true) => { const m = setShadow(new THREE.Mesh(M.geo(), bmat), cast); m.layers.enable(REFLECT); scene.add(m); return m; };

  const list = [
    // main cluster on the peninsula, tallest in the middle
    { x: -34, z: -44, h: 115, r: 8.6, lobes: 3, amp: .17, twist: 1.5, profile: 'spindle' },
    { x: -58, z: -52, h: 84, r: 7.4, lobes: 2, amp: .20, twist: 1.0, profile: 'taper' },
    { x: -14, z: -50, h: 78, r: 6.6, lobes: 4, amp: .10, twist: -1.0, profile: 'pillar' },
    { x: -46, z: -26, h: 58, r: 7.0, lobes: 3, amp: .16, twist: .8, profile: 'taper' },
    { x: -80, z: -40, h: 66, r: 6.8, lobes: 3, amp: .15, twist: -1.2, profile: 'waist' },
    { x: -20, z: -29, h: 40, r: 6.4, lobes: 5, amp: .08, twist: .6, profile: 'spindle' },
    { x: -70, z: -66, h: 55, r: 6.2, lobes: 3, amp: .14, twist: 1.0, profile: 'pillar' },
    { x: -98, z: -56, h: 49, r: 6.4, lobes: 2, amp: .18, twist: .7, profile: 'spindle' },
    { x: 2, z: -40, h: 30, r: 6.6, lobes: 3, amp: .18, twist: .5, profile: 'taper' },
    { x: -66, z: -24, h: 34, r: 6.6, lobes: 4, amp: .10, twist: .5, profile: 'taper' },
    { x: -106, z: -34, h: 37, r: 6.4, lobes: 3, amp: .16, twist: -.6, profile: 'taper' },
    { x: -90, z: -20, h: 24, r: 6.8, lobes: 5, amp: .08, twist: .4, profile: 'spindle' },
    // across the bay
    { x: 176, z: -34, h: 62, r: 6.8, lobes: 3, amp: .16, twist: 1.2, profile: 'spindle' },
    { x: 194, z: -52, h: 82, r: 7.2, lobes: 2, amp: .18, twist: -1.0, profile: 'taper' },
    { x: 172, z: 0, h: 38, r: 6.4, lobes: 4, amp: .10, twist: .6, profile: 'taper' },
    { x: 212, z: -72, h: 54, r: 6.4, lobes: 3, amp: .14, twist: .9, profile: 'pillar' },
  ];
  // down the eastern shore, smaller with distance
  for (let i = 0; i < 40 && list.length < (lite ? 24 : 31); i++) { const z = -120 - rnd() * 260, x = -112 - 34 * Math.sin(z * .0098 + .9) - 14 - rnd() * 42; if (coast(x, z) > 8 && height(x, z) < 9 && list.every(o => Math.hypot(o.x - x, o.z - z) > 17)) list.push({ x, z, h: 26 + rnd() * 62, r: 5.6 + rnd() * 1.8, lobes: 2 + Math.floor(rnd() * 3), amp: .10 + rnd() * .08, twist: (rnd() - .5) * 3, profile: Object.keys(PROFILES)[Math.floor(rnd() * 4)], far: 1 }); }
  for (const [i, o] of list.entries()) {
    const M = new Mesher(), y = Math.max(.6, height(o.x, o.z)) - .3; o.y = y;
    tower(M, { ...o, y, id: i, fh: o.far ? 2.4 : lite ? 1.9 : 1.5, ribs: o.far ? 0 : o.lobes * (o.lobes < 4 ? 2 : 1), seg: o.far ? 18 : lite ? 24 : 44, clay: i % 4 === 2 ? SAND : CLAY, turn: i * 1.7, edges: o.far && lite ? null : edges });
    edges.length && edges.forEach(e => e.id ??= i); addBuild(M); occupied.push([o.x, o.z, o.r * 1.9]); await rest();
  }
  // sky streets between neighbours
  {
    const M = new Mesher(), T = i => list[i], link = (a, b, ya, yb, r = .62) => { const A = T(a), B = T(b), d = new V2(B.x - A.x, B.z - A.z).normalize(), ra = A.r * PROFILES[A.profile](ya / A.h) * .8, rb = B.r * PROFILES[B.profile](yb / B.h) * .8, p = new V3(A.x + d.x * ra, A.y + ya, A.z + d.y * ra), q = new V3(B.x - d.x * rb, B.y + yb, B.z - d.y * rb), m = p.clone().lerp(q, .5); m.y += p.distanceTo(q) * .07; const c = new THREE.QuadraticBezierCurve3(p, m, q);
      tube(M, c, 28, r, 12, CLAY, a => { const s = Math.sin(a); return Math.abs(s) < .45 ? 1 : s > 0 ? 2 : 0; }, .8); const dn = 5 + p.distanceTo(q) * .10, c2 = new THREE.QuadraticBezierCurve3(p.clone().setY(p.y - dn), m.clone().setY(m.y + dn * .55), q.clone().setY(q.y - dn)); tube(M, c2, 24, .13, 6, CLAY); for (let k = 2; k < 12; k++) { const t = k / 13 + .02, u1 = c.getPointAt(t), u2 = c2.getPointAt(t); if (Math.abs(u1.y - u2.y) > .5) box(M, u1.x, (u1.y + u2.y) / 2, u1.z, .07, Math.abs(u1.y - u2.y), .07, CLAY); } };
    link(0, 1, 56, 53); link(0, 2, 62, 58); link(0, 3, 38, 36); link(1, 4, 44, 42); link(1, 6, 33, 34); link(2, 5, 27, 28); link(12, 13, 40, 42); link(13, 15, 36, 35); addBuild(M);
  }
  await rest();

  // ---------------------------------------------------------------- terraces, piers, domes, viaduct
  const lamps = [];
  {
    const protos = [[3.2, 3, .12, .7], [3.0, 2, .30, .35], [3.7, 1, .26, .5], [2.6, 5, .07, .3], [3.4, 2, .24, -.6]].map(([r, lobes, amp, tw], i) => { const M = new Mesher(); tower(M, { x: 0, z: 0, y: 0, h: [2.6, 1.6, 2.2, 3.8, 3.0][i], r, lobes, amp, twist: tw, profile: 'taper', fh: .74, seg: lite ? 18 : 30, id: 50 + i, over: .24, crown: false, clay: i % 2 ? SAND : CLAY }); return M.geo(); });
    const spots = [[], [], [], [], []], used = [];
    const n = lite ? 150 : 330; let tries = 0;
    while (used.length < n && tries++ < 30000) {
      const w = rnd(); let x, z; if (w < .38) { x = -125 + rnd() * 145; z = -82 + rnd() * 80; } else if (w < .66) { x = -95 + rnd() * 215; z = 84 + rnd() * 84; } else if (w < .82) { x = 158 + rnd() * 80; z = -90 + rnd() * 150; } else { x = -240 + rnd() * 120; z = -330 + rnd() * 340; }
      const s = coast(x, z), h = height(x, z); if (s < 2.6 || h > 26 || Math.hypot(x - 14, z - 190) < 22) continue; const e = 2.4, sl = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e); if (sl > .55) continue;
      if (occupied.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] * .72 + 2.6) || used.some(o => Math.hypot(o[0] - x, o[1] - z) < (z > 80 ? 11.5 : 6.6))) continue;
      used.push([x, z]); const k = .62 + rnd() * .55, j = Math.floor(rnd() * 5); spots[j].push(new THREE.Matrix4().compose(new V3(x, h - .5, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), rnd() * TAU), new V3(k, k * (.9 + rnd() * .4), k))); occupied.push([x, z, 3.6 * k]); for (let q = 0; q < 2; q++) { const a = rnd() * TAU; lamps.push(x + Math.cos(a) * 4.2 * k, h + .35, z + Math.sin(a) * 4.2 * k); }
    }
    spots.forEach((s, j) => { const m = setShadow(new THREE.InstancedMesh(protos[j], bmat, s.length)); s.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); m.layers.enable(REFLECT); scene.add(m); });
  }
  const line = [[300, 12, 70], [226, 9.5, 52], [150, 8, 30], [84, 7.5, 18], [24, 7.5, 10], [-30, 7.5, 6], [-84, 7.5, 2], [-124, 8.5, -14], [-158, 10, -60], [-176, 11, -130], [-206, 12, -230]].map(p => new V3(...p)), track = new THREE.CatmullRomCurve3(line, false, 'centripetal'), trackLen = track.getLength();
  {
    const M = new Mesher(); tube(M, track, lite ? 140 : 320, .55, 8, CLAY, 0, .28);
    const nP = Math.round(trackLen / 15); let prev = null;
    for (let i = 0; i <= nP; i++) { const p = track.getPointAt(i / nP), t = track.getTangentAt(i / nP), g = Math.max(-3, height(p.x, p.z)); if (p.y - g > 1) { const c = new THREE.LineCurve3(new V3(p.x, g, p.z), new V3(p.x, p.y - .1, p.z)); tube(M, c, 8, q => .26 + .34 * Math.abs(q - .35) ** 1.6 + .12 * (1 - q), 10, CLAY); }
      if (prev && p.y - g > 1.5) { const a = prev.clone().setY(prev.y - 3.4), b = p.clone().setY(p.y - 3.4), m = a.clone().lerp(b, .5); m.y += 6.4; tube(M, new THREE.QuadraticBezierCurve3(a, m, b), 16, .15, 6, CLAY); } prev = p; if (i % 2) lamps.push(p.x, p.y + .25, p.z); }
    // piers into the bay
    for (const [x, z, a, L] of [[12, -20, -.5, 26], [14, -52, .35, 30], [-24, -86, 1.35, 26], [-62, -88, 1.62, 30], [40, 92, -1.45, 24], [-26, 94, -1.62, 28], [146, -16, 3.0, 26], [152, 26, 3.3, 22]]) { const c = Math.cos(a), s = Math.sin(a); box(M, x + c * L / 2, .45, z + s * L / 2, L, .22, 1.3, SAND, 0, a); for (let k = 1; k < 5; k++) { const q = L * k / 4.6; box(M, x + c * q, .42, z + s * q, .7, .16, 7, SAND, 0, a); lamps.push(x + c * q, 1.0, z + s * q, x + c * q - s * 3.2, .9, z + s * q + c * 3.2, x + c * q + s * 3.2, .9, z + s * q - c * 3.2); } }
    // glasshouses
    for (const [x, z, R] of [[22, -66, 5.4], [34, -56, 3.6], [-122, -76, 5.0], [186, 34, 6]]) { const y0 = Math.max(.3, height(x, z)); box(M, x, y0 - .5, z, R * 2.5, 1.2, R * 2.5, SAND); occupied.push([x, z, R * 1.5]); for (let j = 0; j < 9; j++) for (let k = 0; k < 28; k++) { const f = (q, r) => { const e = q / 9 * Math.PI / 2, a = r / 28 * TAU, n = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; return [[x + n[0] * R, y0 + .1 + n[1] * R * .86, z + n[2] * R], n]; }, A = f(j, k), B = f(j + 1, k), C = f(j + 1, k + 1), D = f(j, k + 1), mu = (a, b) => [1, 1, b * 3.2, a * 3.8 + .4]; M.quad(A[0], B[0], C[0], D[0], A[1], B[1], C[1], D[1], CLAY, mu(j, k), mu(j + 1, k), mu(j + 1, k + 1), mu(j, k + 1)); } }
    // floating farms
    for (let i = 0; i < 16; i++) { const x = 44 + (i % 5) * 15 + (Math.floor(i / 5) % 2) * 7.5, z = -64 - Math.floor(i / 5) * 13; if (coast(x, z) > -7) continue; for (let k = 0; k < 6; k++) { const f = (q, r, y) => [x + Math.cos(q / 6 * TAU) * r, y, z + Math.sin(q / 6 * TAU) * r], U = [0, 1, 0], n = [Math.cos((k + .5) / 6 * TAU), 0, Math.sin((k + .5) / 6 * TAU)]; M.quad(f(k, 6.4, -.2), f(k, 6.4, .55), f(k + 1, 6.4, .55), f(k + 1, 6.4, -.2), n, n, n, n, CLAY, [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]); M.quad(f(k, 6.4, .55), f(k, 5.6, .55), f(k + 1, 5.6, .55), f(k + 1, 6.4, .55), U, U, U, U, CLAY, [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]); M.quad(f(k, 5.6, .5), f(0, 0, .5), f(0, 0, .5), f(k + 1, 5.6, .5), U, U, U, U, LEAF, [2, 1.3, 0, 0], [2, 1.3, 0, 0], [2, 1.3, 0, 0], [2, 1.3, 0, 0]); } lamps.push(x, .9, z); occupied.push([x, z, .01]); edges.push({ i: 0, t: 0, y: .5, r: 4, farm: 1, at: (a, k = 1) => [x + Math.cos(a) * 4.6 * k, .5, z + Math.sin(a) * 4.6 * k] }); }
    addBuild(M);
  }
  // shoreline lights
  for (let i = 0, t = 0; i < (lite ? 260 : 700) && t < 60000; t++) { const x = -190 + rnd() * 440, z = -260 + rnd() * 370, s = coast(x, z); if (s > 1.2 && s < 2.4 && height(x, z) < 3) { lamps.push(x, height(x, z) + .45, z); i++; } }
  await rest();

  // ---------------------------------------------------------------- planting
  const forest = [];
  const leafOpt = (key, extra = '') => ({ key, vp: 'attribute float aAO;varying float vAO;varying float vId;', v: 'vAO=aAO;\n#ifdef USE_INSTANCING\nvId=fract(instanceMatrix[3].x*3.17+instanceMatrix[3].z*1.31);\n#else\nvId=.5;\n#endif\n' + extra, fp: 'varying float vAO;varying float vId;',
    normal: /* glsl */`{float d=length(vW-cameraPosition),k=smoothstep(150.,8.,d);vec3 q=vW*5.;vec3 g=vec3(vn3(q),vn3(q+31.),vn3(q+67.))-.5;vec3 q2=vW*17.;${lite ? '' : 'g+=(vec3(vn3(q2),vn3(q2+31.),vn3(q2+67.))-.5)*.9*smoothstep(50.,6.,d);'}normal=normalize(normal+(viewMatrix*vec4(g,0.)).xyz*(.5+.8*k));}`,
    color: /* glsl */`{float n=vn3(vW*2.6),m=vn3(vW*11.);vec3 a=mix(vec3(.030,.068,.016),vec3(.092,.125,.026),vId*.7+n*.35);a=mix(a,vec3(.13,.13,.03),step(.90,vId)*.7);a=mix(a,vec3(.035,.085,.04),step(vId,.14)*.8);diffuseColor.rgb=a*(.22+.95*vAO)*(.62+.72*m)*1.12;}`,
    emit: `{vec3 vv=normalize(cameraPosition-vW);float tr=pow(max(dot(-vv,S),0.),3.)*vAO;totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.2,1.1,.35)*uSun*.055*tr;}` });
  const leaf = mat({ roughness: .9 }, leafOpt('leaf'));
  {
    const forms = [crown(1, 3), crown(1, 8), crown(1, 15)], N = lite ? 9000 : 30000, buckets = [[], [], []], near = [[], []], q = new THREE.Quaternion(), Y = new V3(0, 1, 0);
    // coarse grid of what is taken, so planting stays quick
    const cell = new Map(), key = (x, z) => (Math.floor(x / 12) + 500) * 2000 + Math.floor(z / 12) + 500; for (const o of occupied) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(o[0] + i * 12, o[1] + j * 12); (cell.get(k) || cell.set(k, []).get(k)).push(o); }
    let c = 0;
    for (let t = 0; t < N * 5 && c < N; t++) {
      if (t % 6000 === 0) await rest(); const w = rnd(); let x, z;
      if (w < .34) { const a = rnd() * TAU, r = 6 + rnd() ** .7 * 105; x = 12 + Math.cos(a) * r; z = 164 + Math.sin(a) * r * .8; } else if (w < .60) { x = -140 + rnd() * 165; z = -86 + rnd() * 96; } else if (w < .72) { x = 150 + rnd() * 110; z = -110 + rnd() * 190; } else if (w < .80) { const o = [[92, -205, 30, 17], [150, -282, 40, 22], [34, -360, 34, 20], [66, -128, 9, 6]][Math.floor(rnd() * 4)]; x = o[0] + (rnd() - .5) * 2.2 * o[2]; z = o[1] + (rnd() - .5) * 2.4 * o[3]; } else { x = -340 + rnd() * 240; z = -380 + rnd() * 480; }
      const s = coast(x, z); if (s < 1.5) continue; const h = height(x, z); if (h < .55) continue; const d = Math.hypot(x - 14, z - 190);
      const k = (cell.get(key(x, z)) || []).some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] * .56); if (k) continue;
      const sc = (.75 + rnd() ** 2 * .75) * (d > 110 ? 1.25 : 1) * (lite ? 1.5 : 1), m = new THREE.Matrix4().compose(new V3(x, h + sc * .34, z), q.setFromAxisAngle(Y, rnd() * TAU).clone(), new V3(sc, sc * (.85 + rnd() * .5), sc));
      if (d < 46) near[c & 1].push(m); else buckets[c % 3].push(m); c++;
    }
    const put = (g, b, cast = true) => { if (!b.length) return; const m = setShadow(new THREE.InstancedMesh(g, leaf, b.length), cast); b.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); scene.add(m); return m; };
    buckets.forEach((b, i) => forest.push(put(forms[i], b))); near.forEach((b, i) => put(crown(lite ? 2 : 3, 21 + i, 9), b));
    // hanging gardens on every terrace
    const shrub = crown(0, 5), sb = [];
    for (const e of edges) { const n = e.farm ? 9 : Math.round((e.last ? 14 : e.i % 4 === 0 ? 26 : 13) * (lite ? .5 : 1) * (e.r / 6)); for (let i = 0; i < n; i++) { const a = rnd() * TAU, p = e.at(a, e.farm ? rnd() : e.last ? rnd() * .8 : undefined), k = (e.farm ? .55 : e.last ? .80 : e.i % 4 === 0 ? .92 : .52) * (.7 + rnd() * .7); sb.push(new THREE.Matrix4().compose(new V3(p[0], p[1] + k * .30, p[2]), q.setFromAxisAngle(Y, rnd() * TAU).clone(), new V3(k * 1.15, k * (.8 + rnd() * .5), k * 1.15))); } }
    const sm = put(shrub, sb, false); if (!lite) sm.layers.enable(REFLECT); forest.push(sm);
    // palms close to the viewer
    const pm = mat({ roughness: .55 }, { ...leafOpt('palm', 'transformed.x+=sin(uT*.9+instanceMatrix[3].x*2.+position.y*2.)*.022*max(position.y,0.);transformed.z+=cos(uT*.7+instanceMatrix[3].z)*.016*max(position.y,0.);'), vp: 'uniform float uT;attribute float aAO;varying float vAO;varying float vId;', normal: '', color: `diffuseColor.rgb=vAO<0.?vec3(.17,.135,.095)*(.7+.5*vn(vec2(vOb.y*22.,1.))):mix(vec3(.028,.065,.014),vec3(.10,.145,.030),vAO*.8+vId*.25);` });
    const pb = [[], [], []]; for (let t = 0, c = 0; t < 4000 && c < (lite ? 46 : 110); t++) { const a = rnd() * TAU, r = 5 + rnd() * 62, x = 14 + Math.cos(a) * r, z = 178 + Math.sin(a) * r * .8; if (coast(x, z) < 1.5 || Math.hypot(x - 14, z - 190) < 6 || occupied.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] * .7)) continue; const k = .85 + rnd() * .6; pb[c++ % 3].push(new THREE.Matrix4().compose(new V3(x, height(x, z) - .05, z), q.setFromAxisAngle(Y, rnd() * TAU).clone(), new V3(k, k * 1.1, k))); }
    for (let t = 0, c = 0; t < 9000 && c < (lite ? 60 : 170); t++) { const x = -130 + rnd() * 340, z = -90 + rnd() * 185, s = coast(x, z); if (s < 1.4 || s > 6 || height(x, z) > 4) continue; const k = .8 + rnd() * .5; pb[c++ % 3].push(new THREE.Matrix4().compose(new V3(x, height(x, z) - .05, z), q.setFromAxisAngle(Y, rnd() * TAU).clone(), new V3(k, k, k))); }
    pb.forEach((b, i) => { const m = setShadow(new THREE.InstancedMesh(palm(i + 2), pm, b.length)); b.forEach((x, j) => m.setMatrixAt(j, x)); m.computeBoundingSphere(); scene.add(m); });
  }
  await rest();

  // ---------------------------------------------------------------- things that move
  const movers = [];
  {
    // train
    const M = new Mesher(), c = new THREE.LineCurve3(new V3(0, 0, -1.55), new V3(0, 0, 1.55)); tube(M, c, 10, q => .34 * Math.min(1, .6 + 3 * Math.min(q, 1 - q)), 10, CLAY, a => { const s = Math.sin(a); return s > .05 && s < .75 ? 1 : 0; }, .95); const n = 9, m = setShadow(new THREE.InstancedMesh(M.geo(), bmat, n * 2)); m.frustumCulled = false; m.layers.enable(REFLECT); scene.add(m);
    const o = new THREE.Object3D(); movers.push(t => { for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { let q = ((t * (k ? -8 : 9.5) + k * 300 + i * 3.25) / trackLen % 1 + 1) % 1; q = clamp(q, .002, .998); track.getPointAt(q, o.position); o.position.y += .52; o.up.set(0, 1, 0); o.lookAt(track.getPointAt(Math.min(1, q + .002))); o.updateMatrix(); m.setMatrixAt(k * n + i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
    // airships: lifting bodies with a sun-side skin
    const A = new Mesher(); tube(A, new THREE.LineCurve3(new V3(0, 0, -9), new V3(0, 0, 9)), 26, q => 2.5 * Math.pow(Math.sin(Math.PI * clamp(q * .94 + .03, 0, 1)), .62), 24, CLAY, 0, .78); tube(A, new THREE.LineCurve3(new V3(0, -1.95, -2.6), new V3(0, -1.95, 2.8)), 8, q => .5 * Math.pow(Math.sin(Math.PI * clamp(q * .9 + .05, 0, 1)), .4), 10, CLAY, a => Math.sin(a) < .3 && Math.sin(a) > -.7 ? 1 : 0, .8); for (const [x, y, sx, sy] of [[2.0, 0, 2.6, .12], [-2.0, 0, 2.6, .12], [0, 1.7, .12, 2.4]]) box(A, x, y, -7.4, sx, sy, 2.0, TRIM); 
    const ag = A.geo(); for (let k = 0; k < 3; k++) { const s = setShadow(new THREE.Mesh(ag, bmat)); s.scale.setScalar([1, .8, .6][k]); s.layers.enable(REFLECT); scene.add(s); const R = [150, 210, 120][k], h = [74, 52, 96][k], cx = [-10, 40, -150][k], cz = [-150, -190, -250][k], sp = [.006, -.0045, .005][k], ph = [2.5, 1.35, .6][k]; movers.push(t => { const a = ph + t * sp; s.position.set(cx + Math.cos(a) * R, h + Math.sin(t * .15 + k) * .8, cz + Math.sin(a) * R * .6); s.rotation.y = Math.atan2(-Math.sin(a) * R * sp, Math.cos(a) * R * .6 * sp); }); }
    // boats on foils, each with a wake
    const B = new Mesher(); tube(B, new THREE.LineCurve3(new V3(0, .28, -.95), new V3(0, .28, 1.05)), 10, q => .27 * Math.pow(Math.sin(Math.PI * clamp(q * .8 + .18, 0, 1)), .7), 10, CLAY, a => Math.sin(a) > .2 && Math.sin(a) < .8 ? 1 : 0, .7); const nb = 20, bm = new THREE.InstancedMesh(B.geo(), bmat, nb); bm.frustumCulled = false; bm.layers.enable(REFLECT); scene.add(bm);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, .03, 0, -1.6, .03, -13, 1.6, .03, -13], 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute([.5, 0, 0, 1, 1, 1], 2));
    const wm = new THREE.InstancedMesh(wg, new THREE.ShaderMaterial({ uniforms: u(), transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: NOISE + SKY_LOOKUP + AIR + `varying vec2 vUv;varying vec3 vW;void main(){float y=vUv.y;float x=abs(vUv.x-.5)*2./max(y,.02);float a=(smoothstep(.55,.95,x)*smoothstep(1.,.96,x)*.9+smoothstep(.35,.0,x)*.6)*(1.-y)*(.5+.5*vn(vW.xz*4.));vec3 c=skyAt(vec3(0,1,0))*.9+uSun*.05;gl_FragColor=vec4(throughAir(c,vW),a*.55);}` }), nb); wm.frustumCulled = false; scene.add(wm);
    const bp = Array.from({ length: nb }, (_, i) => ({ cx: 20 + rnd() * 90, cz: -120 + rnd() * 170, r: 14 + rnd() * 34, s: (.05 + rnd() * .05) * (rnd() < .5 ? -1 : 1), p: rnd() * TAU, e: .4 + rnd() * .4 })).filter(b => { for (let a = 0; a < TAU; a += .3) if (coast(b.cx + Math.cos(a) * b.r, b.cz + Math.sin(a) * b.r * b.e) > -3) return false; return true; }); bm.count = wm.count = bp.length;
    movers.push(t => { bp.forEach((b, i) => { const a = b.p + t * b.s * 3 / b.r * 4; o.position.set(b.cx + Math.cos(a) * b.r, 0, b.cz + Math.sin(a) * b.r * b.e); o.rotation.set(0, Math.atan2(-Math.sin(a) * b.r * Math.sign(b.s), Math.cos(a) * b.r * b.e * Math.sign(b.s)), 0); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); wm.setMatrixAt(i, o.matrix); }); bm.instanceMatrix.needsUpdate = wm.instanceMatrix.needsUpdate = true; });
    // birds
    const bn = 70, bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .16, 0, 0, -.12, .42, 0, -.03, 0, 0, .16, 0, 0, -.12, -.42, 0, -.03], 3)); const bs = new Float32Array(bn * 4); for (let i = 0; i < bn; i++) bs.set([rnd() * 9, (rnd() - .5) * 5, (rnd() - .5) * 9, rnd()], i * 4); bg.setAttribute('aB', new THREE.InstancedBufferAttribute(bs, 4)); bg.instanceCount = bn;
    const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: u(), side: THREE.DoubleSide, vertexShader: `attribute vec4 aB;uniform float uT;varying vec3 vW;void main(){float a=uT*.045+aB.w*.10+(aB.w>.5?2.4:0.);vec3 c=vec3(-4.+cos(a)*58.,27.+sin(uT*.21+aB.w*6.)*2.5+aB.y,58.+sin(a)*44.)+vec3(aB.x,0.,aB.z);vec3 f=vec3(-sin(a)*58.,0.,cos(a)*44.);f=normalize(f);vec3 r=normalize(cross(vec3(0,1,0),f));float fl=sin(uT*(7.+aB.w*2.)+aB.w*40.)*.75*smoothstep(-.4,.4,sin(uT*.8+aB.w*20.));vec3 p=position;vW=c+f*p.z+r*p.x+vec3(0,1,0)*abs(p.x)*fl;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`, fragmentShader: SKY_LOOKUP + AIR + `varying vec3 vW;void main(){gl_FragColor=vec4(throughAir(skyAt(vec3(0,1,0))*.25+uSun*.012,vW),1.);}` })); birds.frustumCulled = false; scene.add(birds);
  }
  // lamps: only seen after dark
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u({ uDpr: { value: 1 } }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying float vF;void main(){vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float d=-v.z;gl_PointSize=clamp(420./d,1.6,9.);vF=fract(position.x*7.3+position.z*3.1)*.6+.6;vF*=exp(-d*.0018);}`, fragmentShader: `uniform float uNight;varying float vF;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.66,.36)*(smoothstep(.5,.0,d)*.35+smoothstep(.2,.05,d)*1.5)*vF*uNight,1.);}` })); m.layers.enable(REFLECT); m.frustumCulled = false; scene.add(m);
  }

  // ---------------------------------------------------------------- water
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }), mCam = new THREE.PerspectiveCamera(), mMat = new THREE.Matrix4();
  let water;
  {
    const n = 256, d = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = clamp(-coast(-300 + (i + .5) / n * 600, -400 + (j + .5) / n * 600) / 26, 0, 1) * 255;
    const depth = new THREE.DataTexture(d, n, n, THREE.RedFormat); Object.assign(depth, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    water = new THREE.Mesh(new THREE.CircleGeometry(9000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u({ tM: { value: mirror.texture }, tW: { value: waveTex }, tD: { value: depth }, uMM: { value: mMat } }), vertexShader: `uniform mat4 uMM;varying vec3 vW;varying vec4 vQ;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vQ=uMM*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: SKY_FULL + AIR.replace('uniform vec3 S;uniform vec3 uSun;', '') + /* glsl */`
      uniform sampler2D tM,tW,tD;varying vec3 vW;varying vec4 vQ;
      void main(){
        vec3 V=cameraPosition-vW;float d=length(V);V/=d;vec2 p=vW.xz;
        vec2 a=texture2D(tW,p/47.+uT*vec2(.004,.0025)).xy-.502,b=texture2D(tW,p.yx/17.3-uT*vec2(.007,-.005)).xy-.502,c=texture2D(tW,p/5.1+uT*vec2(-.017,.021)).xy-.502,e=texture2D(tW,p.yx/1.9+uT*vec2(.03,.02)).xy-.502;
        float gust=.55+.9*smoothstep(.3,.7,fbm(p*.012+uT*.01));
        vec2 s=(a*.30+b*.34+c*.30*smoothstep(900.,60.,d)+e*.20*smoothstep(160.,15.,d))*gust*.62;
        vec2 duv=(p-vec2(-300.,-400.))/600.;float dp=(duv.x>0.&&duv.x<1.&&duv.y>0.&&duv.y<1.)?texture2D(tD,duv).r:1.;s*=.45+.55*smoothstep(0.,.4,dp);
        vec3 N=normalize(vec3(-s.x,1.,-s.y));float nv=max(dot(N,V),.0);float F=.02+.98*pow(1.-max(nv,.03),5.);F=mix(F,F*.82,smoothstep(100.,1500.,d));
        vec2 q=vQ.xy/vQ.w;vec2 o=s*vec2(.10,.26)*smoothstep(0.,40.,d);vec3 r=vec3(0);
        for(int i=0;i<4;i++){float k=float(i);r+=texture2D(tM,clamp(q+o*(.55+.3*k)+vec2(0.,(k-1.)*.006*gust),vec2(.002),vec2(.998))).rgb;}r*=.25;
        vec3 light=skyAt(vec3(0,1,0))*1.2+uSun*max(S.y,0.)*.10;
        vec3 deep=vec3(.006,.050,.068),sh=vec3(.055,.30,.27);vec3 body=mix(sh,deep,smoothstep(0.,.62,dp))*light;body=mix(vec3(.30,.27,.19)*light,body,smoothstep(0.,.07,dp));
        vec3 col=mix(body,r,F);
        vec2 gl=(b*.5+c*.9+e*.9)*gust*.55;vec3 gn=normalize(vec3(-gl.x,1.,-gl.y)),H=normalize(S+V);float sp=pow(max(dot(gn,H),0.),420.);col+=uSun*sp*2.2*smoothstep(-.03,.04,S.y);
        float foam=smoothstep(.055,.0,dp+(fbm(p*.7+uT*.05)-.5)*.05+sin(uT*.6+p.x*.15)*.010)*smoothstep(.35,.6,vn(p*2.2+uT*.1));col=mix(col,light*.8,foam*.7);
        gl_FragColor=vec4(throughAir(col,vW),1.);
      }` }));
    water.frustumCulled = false; scene.add(water);
  }
  const clip = new THREE.Vector4(), qv = new THREE.Vector4(), plane = new THREE.Plane();
  function reflect(cam) { // render the scene from below the surface, clipped at the waterline
    const s = lite ? .4 : .5, sz = renderer.getDrawingBufferSize(new V2()), w = Math.max(64, Math.round(sz.x * s)), h = Math.max(64, Math.round(sz.y * s)); if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
    const e = cam.matrixWorld.elements, p = cam.position; mCam.projectionMatrix.copy(cam.projectionMatrix);
    // camera basis mirrored in y; flip its x so that winding stays right-handed
    const X = new V3(e[0], -e[1], e[2]), Y = new V3(e[4], -e[5], e[6]), Z = new V3(e[8], -e[9], e[10]); Y.negate(); mCam.matrixAutoUpdate = false; mCam.matrixWorldAutoUpdate = false; mCam.matrixWorld.makeBasis(X, Y, Z).setPosition(p.x, -p.y, p.z); mCam.matrixWorldInverse.copy(mCam.matrixWorld).invert(); mCam.position.set(p.x, -p.y, p.z);
    // texture coordinates come back through the unflipped mirror camera
    mMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mCam.projectionMatrix).multiply(mCam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(new V3(0, 1, 0), new V3(0, .02, 0)).applyMatrix4(mCam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = mCam.projectionMatrix.elements;
    qv.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(qv)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; mCam.projectionMatrixInverse.copy(mCam.projectionMatrix).invert();
    mCam.layers.set(REFLECT); water.visible = false; const sh = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, mCam); renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = sh; water.visible = true;
  }
  dome.layers.enable(REFLECT);

  // ---------------------------------------------------------------- light
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -215, right: 235, top: 150, bottom: -150, near: 10, far: 1100 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .22; sun.shadow.radius = 2; sun.layers.enable(REFLECT);
  scene.add(sun, sun.target); sun.target.position.set(6, 0, 18);
  const chap = (X, h, mu) => { const c = Math.sqrt(X + h), e = Math.exp(-h); if (mu >= 0) return c / (c * mu + 1) * e; const x0 = Math.sqrt(1 - mu * mu) * (X + h); return 2 * Math.sqrt(x0) * Math.exp(Math.min(X - x0, 60)) - c / (1 - c * mu) * e; };
  let time = -1, bakedAt = -9, envAt = -9, cloudAt = -9, tile = -1, tiles = lite ? 10 : 16, frameNo = 0;
  const api = { scene, bloom: .3, exposure: .3, parts: { list } };
  function pass(m, rt, y0 = 0, y1 = 1) { quad.material = m; const old = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; rt.scissorTest = true; rt.scissor.set(0, Math.floor(rt.height * y0), rt.width, Math.ceil(rt.height * y1) - Math.floor(rt.height * y0)); renderer.setRenderTarget(rt); renderer.render(qScene, qCam); renderer.setRenderTarget(old); rt.scissorTest = false; renderer.autoClear = ac; }
  api.setTime = h => {
    if (Math.abs(h - time) < 1e-4) return; time = h; const H = (h - 12) * 15 * Math.PI / 180;
    const el = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H), n = Math.cos(LAT) * Math.sin(DECL) - Math.sin(LAT) * Math.cos(DECL) * Math.cos(H), w = Math.cos(DECL) * Math.sin(H);
    S.set(w, el, n).normalize(); G.uSE.value.set(Math.cos(LAT) * S.y - Math.sin(LAT) * S.z, -S.x, Math.sin(LAT) * S.y + Math.cos(LAT) * S.z);
    const m = chap(796, .04, S.y + .004), mm = chap(4900, .2, S.y + .004), T = [.064, .138, .2645].map(t => Math.exp(-t * m - .030 * mm)), up = ss(S.y, -.012, .02);
    G.uSun.value.set(T[0], T[1], T[2]).multiplyScalar(22 * up); G.uNight.value = 1 - ss(S.y, -.10, .075); G.uGlow.value = 1 - ss(S.y, -.12, .02); const ev = (h + 12) % 24; G.uLate.value = ss(ev, 9.5, 13) * (1 - ss(ev, 16.5, 18.2));
    G.uHaze.value = 2.7e-4 + 5.0e-4 * Math.exp(-(((h - 6.6) / 1.4) ** 2)) + 1.2e-4 * Math.exp(-(((h - 17.8) / 1.2) ** 2));
    // after sunset the light comes from the ring, still in sunshine overhead
    if (S.y > -.02) { sun.color.setRGB(T[0], T[1], T[2]); sun.intensity = 22 * up; sun.position.copy(S); } else { sun.color.setRGB(.72, .82, 1); sun.intensity = .62 * ss(-S.y, .02, .12); sun.position.set(-.25, .48, -.84); }
    sun.position.normalize().multiplyScalar(520).add(sun.target.position);
    const day = ss(S.y, -.02, .35), dusk = ss(S.y, -.085, .05); api.exposure = Math.exp(lerp(lerp(Math.log(1.85), Math.log(.60), dusk), Math.log(.25), day)); api.bloom = lerp(.36, .20, day); scene.environmentIntensity = lerp(2.4, 1, ss(S.y, -.14, .02));
  };
  function bakeSky() { pass(skyMat, skyRT); bakedAt = time; }
  function bakeEnv() { const old = envRT; envRT = pmrem.fromScene(envScene, 0, 1, 9000); scene.environment = envRT.texture; old?.dispose(); envAt = time; }
  function cloudTile(i) { pass(cloudMat, cloudB, i / tiles, (i + 1) / tiles); if (i === tiles - 1) { [cloudA, cloudB] = [cloudB, cloudA]; G.uClouds.value = cloudA.texture; envDome.material.uniforms.uClouds = G.uClouds; } }
  api.flush = () => { bakeSky(); cloudAt = time; for (let i = 0; i < tiles; i++) cloudTile(i); tile = -1; bakeEnv(); renderer.shadowMap.needsUpdate = true; };
  api.update = (t, dt, cam) => {
    frameNo++; G.uT.value = t; G.uCloudRot.value = t * 6e-5; G.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / renderer.getDrawingBufferSize(new V2()).y;
    if (bakedAt < -1) api.flush();
    if (time !== bakedAt && (Math.abs(time - bakedAt) > .012 || frameNo % 12 === 0)) { bakeSky(); renderer.shadowMap.needsUpdate = true; }
    if (Math.abs(time - envAt) > .03 && frameNo % 5 === 0 || time !== envAt && frameNo % 40 === 0) bakeEnv();
    if (tile < 0 && Math.abs(time - cloudAt) > .015) { tile = 0; cloudAt = time; } if (tile >= 0) { cloudTile(tile); tile = tile + 1 >= tiles ? -1 : tile + 1; }
    for (const f of movers) f(t); if (!thrift || frameNo % 2) reflect(cam);
  };
  // called when the frame rate will not hold even at low resolution
  let thrift = false; api.easeOff = () => { if (thrift) return; thrift = true; for (const m of forest) m.count = Math.round(m.count * .6); renderer.shadowMap.needsUpdate = true; };
  api.enter = () => { renderer.shadowMap.needsUpdate = true; };
  api.keepAbove = p => { const h = Math.max(0, height(p.x, p.z)) + 2.2; if (p.y < h) p.y = h; };
  api.materials = { bmat, leaf }; return api;
}

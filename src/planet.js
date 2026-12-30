import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, CHAPMAN, SPACE_LIT, QUAD_VS } from './shaders.js';

// 1 unit = 63.71 km, so the planet's radius is 100.
export const R = 100, RING = 109.42, BELT = 661.8, STATIONS = 36, LON0 = 9;
const TAU = Math.PI * 2, rad = THREE.MathUtils.degToRad;
const V3 = THREE.Vector3;

// Seeded so that every visit builds the same world.
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const dir = (lat, lon) => new V3(Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.sin(rad(lat)), -Math.cos(rad(lat)) * Math.sin(rad(lon)));
// Matrix whose x runs east along the ring, y north, z away from the planet.
export function ringFrame(lonDeg, r, y = 0, along = 0, out = new THREE.Matrix4()) {
  const a = rad(lonDeg) + along / r, c = Math.cos(a), s = Math.sin(a);
  return out.set(-s, 0, c, c * r, 0, 1, 0, y, -c, 0, -s, -s * r, 0, 0, 0, 1);
}

export function buildPlanet({ tex, lite, renderer }) {
  const scene = new THREE.Scene();
  const S = { value: new V3(1, 0, 0) };
  const U = { S, uT: { value: 0 }, uGreen: { value: 1 }, uLights: { value: 1 }, uDeck: { value: 1 }, uCable: { value: 1 }, uTether: { value: 1 }, uBelt: { value: 1 }, uPower: { value: 0 }, uPx: { value: .001 } };
  const u = (o = {}) => ({ ...U, ...o });
  const rnd = rng(1964);

  // ---------------------------------------------------------------- Earth
  const globe = new THREE.SphereGeometry(R, lite ? 192 : 384, lite ? 96 : 192);
  const earth = new THREE.Mesh(globe, new THREE.ShaderMaterial({
    uniforms: u({ tNow: { value: tex.now }, tNext: { value: tex.next }, tWater: { value: tex.water }, tH: { value: tex.height }, tLn: { value: tex.lightsNow }, tLx: { value: tex.lightsNext }, tCl: { value: tex.clouds }, tLake: { value: tex.lakes } }),
    vertexShader: `varying vec2 vUv;varying vec3 vN,vW;void main(){vUv=uv;vN=normalize(position);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + CHAPMAN + /* glsl */`
    uniform sampler2D tNow,tNext,tWater,tH,tLn,tLx,tCl,tLake;uniform vec3 S;uniform float uT,uGreen,uLights;
    varying vec2 vUv;varying vec3 vN,vW;
    void main(){
      vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float dist=length(cameraPosition-vW);
      vec3 E=normalize(vec3(N.z,0.,-N.x)),No=cross(N,E);
      float mg=dot(N,S);
      // greening spreads outward from the wet edges instead of fading in everywhere
      float n=fbm3(N*7.);float g=smoothstep(n-.12,n+.12,uGreen*1.35-.18);
      vec3 a=mix(texture2D(tNow,vUv).rgb,texture2D(tNext,vUv).rgb,g);
      float w=max(texture2D(tWater,vUv).r,texture2D(tLake,vUv).r*g);
      w=smoothstep(.35,.65,w);
      // relief
      vec2 e=vec2(1./2048.,1./1024.);
      float hx=texture2D(tH,vUv+vec2(e.x,0.)).r-texture2D(tH,vUv-vec2(e.x,0.)).r;
      float hy=texture2D(tH,vUv+vec2(0.,e.y)).r-texture2D(tH,vUv-vec2(0.,e.y)).r;
      float near=smoothstep(130.,14.,dist);
      vec3 nn=normalize(N-(E*hx/max(length(N.xz),.2)+No*hy)*3.4*(1.-w));
      if(near>.01){
        float d1=fbm3(N*620.),d2=fbm3(N*2600.+9.);
        a*=1.+near*(d1*.9+d2*.6-.72)*(.75-.6*w);
        nn=normalize(nn+(E*(vn3(N*1500.)-.5)+No*(vn3(N*1500.+40.)-.5))*near*.30*(1.-w));
      }
      a=mix(a*1.62/(1.+a*1.15),a*1.15,w);a=mix(vec3(dot(a,vec3(.3,.6,.1))),a,1.22);
      vec3 T=exp(-vec3(.064,.138,.268)*chap(333.,0.,mg)*.9);
      // cloud shadow, thrown away from the sun
      vec2 so=vec2(dot(S,E)/max(length(N.xz),.15)/6.2832,dot(S,No)/3.1416)*.0032/max(mg,.22);
      vec2 cu=vUv+vec2(uT*2.2e-5,0.);
      float cs=texture2D(tCl,cu+so).r;
      float mu=max(dot(nn,S),0.)*smoothstep(-.02,.06,mg);
      vec3 c=a*T*mu*3.35*(1.-.68*cs);
      c+=a*vec3(.10,.17,.30)*smoothstep(-.12,.5,mg)*.9;
      // sun on water: a broad sheen with a tight core
      vec3 wn=normalize(N+(E*(vn3(N*900.+uT*.05)-.5)+No*(vn3(N*900.+31.-uT*.05)-.5))*.07);
      vec3 H=normalize(S+V);float nh=max(dot(wn,H),0.);
      float fr=.02+.98*pow(1.-max(dot(H,V),0.),5.);
      c+=w*T*(pow(nh,55.)*.55+pow(nh,420.)*2.6)*(.35+fr*5.)*smoothstep(-.02,.12,mg)*(1.-cs*.9);
      c+=w*vec3(.03,.065,.12)*pow(1.-max(dot(N,V),0.),4.)*smoothstep(-.1,.4,mg);
      // night
      float ng=smoothstep(.05,-.16,mg),cc=texture2D(tCl,cu).r;
      float ln=texture2D(tLn,vUv).r,lx=texture2D(tLx,vUv).r;
      float lit=smoothstep(n-.1,n+.1,uLights*1.3-.15);
      vec3 L=mix(vec3(1.,.62,.30)*pow(ln,1.35)*2.1,mix(vec3(1.,.70,.40),vec3(1.,.90,.74),smoothstep(.15,.8,lx))*(lx*.34+pow(lx,1.9)*4.6),lit);
      c+=L*ng*(1.-.72*cc);
      c+=a*vec3(.010,.014,.024)*ng;
      gl_FragColor=vec4(c,1.);
    }`,
  }));
  scene.add(earth);

  const clouds = new THREE.Mesh(globe, new THREE.ShaderMaterial({
    uniforms: u({ tCl: { value: tex.clouds }, tLx: { value: tex.lightsNext } }), transparent: true, depthWrite: false,
    vertexShader: earth.material.vertexShader,
    fragmentShader: NOISE + CHAPMAN + /* glsl */`
    uniform sampler2D tCl,tLx;uniform vec3 S;uniform float uT,uLights;varying vec2 vUv;varying vec3 vN,vW;
    void main(){
      vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float dist=length(cameraPosition-vW),mg=dot(N,S);
      vec3 E=normalize(vec3(N.z,0.,-N.x)),No=cross(N,E);
      vec2 uv=vUv+vec2(uT*2.2e-5,0.);
      float c=texture2D(tCl,uv).r;
      float near=smoothstep(110.,10.,dist);
      if(near>.01){float d=fbm3(N*330.+uT*.002),d2=fbm3(N*1500.-uT*.004);c=clamp(c+near*(d*.62+d2*.38-.47)*1.15*smoothstep(.0,.22,c)*(1.35-c),0.,1.);}
      if(c<.008)discard;
      vec2 so=vec2(dot(S,E)/max(length(N.xz),.15)/6.2832,dot(S,No)/3.1416);
      float k=texture2D(tCl,uv+so*.0022).r*.6+texture2D(tCl,uv+so*.0055).r*.4;
      float self=exp(-max(k-c*.45,0.)*1.7);
      vec3 T=exp(-vec3(.064,.138,.268)*chap(333.,.02,mg)*.82);
      float mu=smoothstep(-.10,.9,mg);
      vec3 col=T*(mu*3.3*self+.12*smoothstep(-.1,.1,mg))+vec3(.12,.19,.31)*smoothstep(-.14,.5,mg)*.75;
      float ng=smoothstep(.05,-.16,mg);
      col+=vec3(.010,.013,.021)*ng+vec3(1.,.75,.48)*texture2D(tLx,vUv,3.5).r*.9*ng*uLights;
      // lightning
      vec2 cell=floor(vUv*vec2(90.,45.));float tk=floor(uT*5.);float hh=h21(cell+tk*7.13);
      if(hh>.9985&&c>.62)col+=ng*vec3(.55,.68,1.)*2.6*exp(-dot(fract(vUv*vec2(90.,45.))-.5,fract(vUv*vec2(90.,45.))-.5)*26.);
      gl_FragColor=vec4(col,smoothstep(0.,.75,c)*.97);
    }`,
  }));
  clouds.scale.setScalar(1.0032); clouds.renderOrder = 1;
  scene.add(clouds);

  // ---------------------------------------------------------------- air
  const air = new THREE.Mesh(new THREE.SphereGeometry(102.45, 192, 96), new THREE.ShaderMaterial({
    uniforms: u(), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + CHAPMAN + /* glsl */`
    uniform vec3 S;uniform float uT;varying vec3 vW;
    const float RA=102.4,H=.30;const vec3 B=vec3(.046,.108,.265),O=vec3(.018,.030,.003);
    void main(){
      vec3 ro=cameraPosition,rd=normalize(vW-ro);
      float b=dot(ro,rd),q=dot(ro,ro)-b*b,d=RA*RA-q;if(d<=0.)discard;
      float s=sqrt(d),t0=max(-b-s,0.),t1=-b+s;bool hit=q<1e4&&-b-sqrt(1e4-q)>0.;if(hit)t1=-b-sqrt(1e4-q);
      vec3 L=vec3(0),od=vec3(0);float jit=h21(gl_FragCoord.xy),mu=dot(rd,S),M=0.;
      const int N=14;float half_=(t1-t0)*.5,mid=(t1+t0)*.5;
      for(int i=0;i<N;i++){
        float x=(float(i)+jit)/float(N),t,dt;
        if(hit){t=mix(t0,t1,sqrt(x));dt=(t1-t0)/float(N)*.5/max(sqrt(x),.12);}
        else{float y=x*2.-1.;t=mid+half_*y*(.25+.75*y*y);dt=half_*(.25+2.25*y*y)*2./float(N);}
        vec3 p=ro+rd*t;float r=length(p),h=(r-100.)/H,rho=exp(-max(h,0.))*dt/H,ms=dot(p,S)/r;
        od+=(B+O*.7+.006)*rho*.5;
        vec3 T=exp(-od-(B+O+.012)*chap(100./H,h,ms));
        od+=(B+O*.7+.006)*rho*.5;
        L+=T*rho*B+exp(-od)*rho*B*vec3(.10,.13,.17)*smoothstep(-.22,.35,ms);M+=T.g*rho;
      }
      float g=.8,hg=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5));
      vec3 c=L*.0597*(1.+mu*mu)*(hit?3.3:12.)+vec3(1.,.86,.7)*M*.014*hg*(hit?4.:9.);
      // airglow: a thin green-gold line on the night limb
      if(!hit){float hh=sqrt(q)-100.;c+=vec3(.20,.42,.26)*.045*exp(-pow((hh-1.45)/.16,2.));}
      gl_FragColor=vec4(c,1.-exp(-dot(od,vec3(.33))*(hit?.7:1.)));
    }`,
  }));
  air.renderOrder = 2; scene.add(air);

  // ---------------------------------------------------------------- hull material
  // attributes: color; aP = (window density, panel scale, emissive strength)
  const HULL_VS = /* glsl */`
    attribute vec3 color;attribute vec3 aP;attribute float aB;varying vec3 vC,vN,vW,vL,vP;varying float vB,vD;uniform float uDeck;
    void main(){
      vC=color;vP=aP;vL=aB>-.5?vec3(aB,position.y,length(position.xz)-109.):position;vB=aB;mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
        m=m*instanceMatrix;
        #ifdef USE_INSTANCING_COLOR
          vC*=instanceColor;
        #endif
        vL+=vec3(float(gl_InstanceID)*3.7);
      #endif
      vec4 w=m*vec4(position,1.);vN=normalize(mat3(m)*normal);vW=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`;
  const HULL_FS = (extra = '') => NOISE + SPACE_LIT + /* glsl */`
    uniform float uT,uDeck,uPower,uTether;varying vec3 vC,vN,vW,vL,vP;varying float vB,vD;
    float built(vec3 P){float lon=atan(-P.z,P.x)*57.29578;return abs(fract((lon-9.)/10.+.5)-.5)*2.;}
    void main(){
      if(built(vW)>uDeck*1.03-.01)discard;
      vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(cameraPosition-vW);
      float dist=length(cameraPosition-vW),lod=smoothstep(60.,6.,dist);
      vec3 al=vC;float ro=.42,em=0.;vec3 ec=vec3(1.,.84,.62);
      vec3 q=vL*vP.y;vec3 aN=abs(N);
      // panel seams and per-panel tone
      vec3 cq=floor(q);float tone=h31(cq+3.1);
      vec3 fq=abs(fract(q)-.5);float seam=smoothstep(.47,.5,max(fq.x,max(fq.y*.98,fq.z)));
      al*=mix(1.,(.80+.34*tone)*(1.-.45*seam),lod);ro+=tone*.18-.08;
      // windows
      vec3 wq=vL*vP.y*vec3(4.,4.,6.);vec3 wc=floor(wq),wf=fract(wq);
      float on=step(1.-vP.x,h31(wc+11.));
      float wm=on*step(.22,wf.x)*step(wf.x,.78)*step(.25,wf.y)*step(wf.y,.75)*step(.25,wf.z)*step(wf.z,.8);
      wm=mix(vP.x*.22,wm,lod);
      em=wm*1.5*mix(.7,1.35,h31(wc+5.))+vP.z;
      ${extra}
      vec3 c=lit(al,N,V,vW,ro,.25)+ec*em;
      gl_FragColor=vec4(c,1.);
    }`;
  const hull = (extra, o = {}) => new THREE.ShaderMaterial({ uniforms: u(), vertexShader: HULL_VS, fragmentShader: HULL_FS(extra), side: THREE.DoubleSide, ...o });

  const BONE = [.84, .82, .77], WARM = [.60, .58, .54], DARK = [.09, .10, .115], FIN = [.50, .51, .50], CORAL = [.85, .23, .12], COPPER = [.52, .33, .20];
  const tag = (g, c, win = 0, scale = 6, em = 0) => {
    const n = g.attributes.position.count, C = new Float32Array(n * 3), P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { C.set(c, i * 3); P[i * 3] = win; P[i * 3 + 1] = scale; P[i * 3 + 2] = em; }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aP', new THREE.BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(n).fill(-1), 1));
    g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
  };
  const box = (x, y, z, px = 0, py = 0, pz = 0) => new THREE.BoxGeometry(x, y, z).translate(px, py, pz);
  // cylinder along z (radially outward on the ring)
  const cyl = (r0, r1, h, seg, z = 0) => new THREE.CylinderGeometry(r1, r0, h, seg).rotateX(Math.PI / 2).translate(0, 0, z);
  const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg).rotateX(Math.PI / 2);

  // Continuous parts of the ring: sweep a cross-section around the planet.
  function sweep(strips, segs) {
    const pos = [], nor = [], col = [], ap = [], ab = [], loc = [];
    for (const { a, b, c, win = 0, sc = 6, em = 0 } of strips) {
      const ny = -(b[1] - a[1]), nr = b[0] - a[0], l = Math.hypot(ny, nr) || 1;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs * TAU, t1 = (i + 1) / segs * TAU;
        const P = (t, p) => [Math.cos(t) * p[1], p[0], -Math.sin(t) * p[1]];
        const M = t => [Math.cos(t) * nr / l, ny / l, -Math.sin(t) * nr / l];
        const v = [[t0, a], [t1, a], [t1, b], [t0, a], [t1, b], [t0, b]];
        for (const [t, p] of v) { pos.push(...P(t, p)); nor.push(...M(t)); col.push(...c); ap.push(win, sc, em); ab.push(t * RING); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(ap, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(ab, 1));
    return g;
  }
  const SEG = lite ? 720 : 1440, r0 = RING;
  const loop = (pts, styles) => pts.map((p, i) => ({ a: p, b: pts[(i + 1) % pts.length], ...styles[i] }));
  // y = across the ring, second number = distance from the planet's centre
  const deckPts = [[-.62, r0], [-.60, r0 + .055], [.60, r0 + .055], [.62, r0], [.46, r0 - .10], [.16, r0 - .15], [.10, r0 - .24], [-.10, r0 - .24], [-.16, r0 - .15], [-.46, r0 - .10]];
  const deckSty = [{ c: BONE, win: .55, sc: 7 }, { c: WARM, win: .02, sc: 5 }, { c: BONE, win: .55, sc: 7 }, { c: WARM, win: .18, sc: 6 }, { c: DARK, win: .10, sc: 6 }, { c: BONE, win: .35, sc: 7 }, { c: DARK, win: .3, sc: 5 }, { c: BONE, win: .35, sc: 7 }, { c: DARK, win: .10, sc: 6 }, { c: WARM, win: .18, sc: 6 }];
  const ring = new THREE.Group(); scene.add(ring);
  const add = (g, m, o = ring) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; o.add(x); return x; };
  const deck = add(sweep(loop(deckPts, deckSty), SEG), hull(/* glsl */`
      { float s=vB,y=vL.y;                       // deck markings: rails, lanes and hazard bands
        float top=step(.7,dot(N,normalize(vW)));
        float rail=smoothstep(.006,.003,abs(abs(y)-.262))+smoothstep(.006,.003,abs(abs(y)-.30));
        al=mix(al,vec3(.9,.88,.84),top*rail*lod);
        float lane=smoothstep(.02,.012,abs(abs(y)-.52));al=mix(al,vec3(.05,.055,.065),top*lane*.7);
        em+=top*smoothstep(.012,.004,abs(abs(y)-.52))*step(.72,fract(s*2.4))*2.2;
      }`));

  // The garden gallery: a glass half-pipe down the middle, 44,000 km of park.
  const GV = lite ? 7 : 11, gal = [];
  for (let i = 0; i < GV; i++) { const a = Math.PI * i / GV, b = Math.PI * (i + 1) / GV; gal.push({ a: [-.205 * Math.cos(a), r0 + .055 + .19 * Math.sin(a)], b: [-.205 * Math.cos(b), r0 + .055 + .19 * Math.sin(b)], c: [1, 1, 1] }); }
  const vault = add(sweep(gal, SEG), new THREE.ShaderMaterial({
    uniforms: u(), side: THREE.DoubleSide, vertexShader: HULL_VS,
    fragmentShader: NOISE + SPACE_LIT + /* glsl */`
    uniform float uT,uDeck;varying vec3 vC,vN,vW,vL,vP;varying float vB,vD;
    void main(){
      float lon=atan(-vW.z,vW.x);if(abs(fract((lon*57.29578-9.)/10.+.5)-.5)*2.>uDeck*1.03-.01)discard;
      vec3 P=vW,Up=normalize(P),V=normalize(cameraPosition-P);
      // round the facets back into a cylinder
      float hr=length(P.xz)-109.475;vec3 rad=normalize(vec3(P.x,0.,P.z));
      vec3 N=normalize(rad*hr/.19+vec3(0,1,0)*P.y/.205);
      float dist=length(cameraPosition-P),lod=smoothstep(46.,5.,dist);
      vec3 Ea=vec3(-rad.z,0.,rad.x)*-1.;float s=lon*109.42;
      // look through the glass to the park floor
      float vz=max(dot(V,rad),.12);float t=hr/vz;float fy=P.y-V.y*t,fs=s-dot(V,Ea)*t;
      fy=clamp(fy,-.2,.2);
      float n=fbm(vec2(fs*9.,fy*22.)),n2=vn(vec2(fs*46.,fy*60.));
      vec3 fl=mix(vec3(.045,.12,.03),vec3(.16,.24,.06),n);fl*=.55+.75*n2;
      float river=smoothstep(.022,.012,abs(fy-.05*sin(fs*2.1)-.03*sin(fs*5.3)));fl=mix(fl,vec3(.03,.16,.20),river);
      float path=smoothstep(.007,.003,abs(fy+.10+.02*sin(fs*3.7)));fl=mix(fl,vec3(.55,.48,.38),path);
      float hs=step(.86,h21(floor(vec2(fs*16.,fy*34.))));fl=mix(fl,vec3(.70,.67,.62),hs*(1.-river)*.85);
      fl=mix(vec3(.075,.13,.05),fl,.35+.65*lod);
      float ed;float sh=shade(P,ed);
      vec3 day=vec3(1.,.96,.9)*(.35+max(dot(rad,S),0.))*sh*2.1;
      float lamp=step(.80,h21(floor(vec2(fs*22.,fy*44.))+4.))*smoothstep(.35,.1,length(fract(vec2(fs*22.,fy*44.))-.5));
      vec3 c=fl*(day+vec3(.42,.36,.27)*.9)+vec3(1.,.78,.5)*(lamp*2.6*lod+.07*(1.-lod));
      float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);
      c=mix(c,vec3(.05,.08,.13)*smoothstep(-.3,.6,dot(Up,S))+.004,F);
      vec3 H=normalize(S+V);c+=sh*pow(max(dot(N,H),0.),900.)*vec3(14.)+sh*pow(max(dot(N,H),0.),60.)*.10;
      float rib=smoothstep(.06,.045,abs(fract(s*3.)-.5));float beam=smoothstep(.02,.012,abs(abs(P.y)-.125));
      vec3 fr=lit(vec3(.8,.79,.75),N,V,P,.45,.2);
      c=mix(c,fr,max(rib,beam*.8)*mix(.16,1.,lod));
      gl_FragColor=vec4(c,1.);
    }`,
  }));

  // The rotor sheath: the first thing built, and the only part that must be whole.
  const cable = add(new THREE.TorusGeometry(r0 - .19, .035, 6, SEG).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u(), transparent: true, vertexShader: `uniform float uPx;varying vec3 vN,vW;varying float vA;void main(){vN=normal;vec3 c=normalize(vec3(position.x,0.,position.z))*109.23;float d=length(cameraPosition-position);float w=max(1.,uPx*d*.9/.035);vA=1./w;vW=c+(position-c)*w;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
    fragmentShader: SPACE_LIT + `uniform float uCable;varying vec3 vN,vW;varying float vA;void main(){vec3 c=lit(vec3(.85,.80,.72),normalize(vN),normalize(cameraPosition-vW),vW,.3,.8);gl_FragColor=vec4(c+vec3(1.,.8,.6)*.05,uCable*max(vA,.4));}`,
  }));

  // ---------------------------------------------------------------- instanced parts
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), T3 = new V3(), S3 = new V3(), Cc = new THREE.Color();
  function scatter(geo, n, mat, fn, cols) {
    const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false;
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, fn(i)); if (cols) im.setColorAt(i, Cc.setRGB(...cols(i))); }
    ring.add(im); return im;
  }
  const at = (lon, y, dr, along, sx = 1, sy = 1, sz = 1, spin = 0) => {
    ringFrame(lon, r0 + dr, y, along, M); Q.setFromAxisAngle(T3.set(0, 0, 1), spin); M2.compose(T3.set(0, 0, 0), Q, S3.set(sx, sy, sz)); return M.multiply(M2).clone();
  };
  const hm = hull();
  // radiators: louvred blades along both edges, dark so that they shine in infrared
  {
    const N = lite ? 1440 : 2880, blade = mergeGeometries([tag(box(.205, .92, .010), FIN, 0, 9), tag(box(.012, .92, .03, -.1), WARM, 0, 9), tag(box(.20, .02, .035, 0, .46), BONE, .25, 9)]);
    for (const side of [-1, 1]) scatter(blade, N / 2, hull(`al*=.8+.4*h11(floor(vL.x*.27));ro=.6;`), i => {
      const k = i / (N / 2) * 360; ringFrame(k, r0 - .02, side * 1.10, 0, M); Q.setFromAxisAngle(T3.set(0, 1, 0), .42); M2.compose(T3.set(0, 0, 0), Q, S3.set(side * (lite ? 2 : 1), side, 1)); M2.elements[0] = Math.abs(M2.elements[0]); return M.multiply(M2).clone();
    });
    scatter(mergeGeometries([tag(box(.03, .98, .05), BONE, .1, 8), tag(box(.05, .05, .09, 0, .5), CORAL, 0, 8, .0)]), 720, hm, i => at((i >> 1) * 1, (i & 1 ? 1 : -1) * 1.10, -.05, 0, 1, i & 1 ? 1 : -1, 1));
  }
  // foundries, server halls, tank farms
  {
    const bA = mergeGeometries([tag(box(.30, .17, .10, 0, 0, .05), BONE, .22, 11), tag(box(.22, .12, .06, 0, 0, .13), WARM, .3, 14), tag(box(.05, .05, .10, .09, .02, .19), DARK, .1, 12), tag(cyl(.012, .012, .16, 6, .22), BONE, 0, 9)]);
    const bB = mergeGeometries([-.105, 0, .105].map(x => tag(new THREE.CapsuleGeometry(.045, .10, 3, 10).translate(x, 0, .05), BONE, .06, 12)).concat([tag(box(.33, .05, .035, 0, 0, .02), DARK, .1, 12)]));
    const bC = mergeGeometries([tag(lathe([[.105, 0], [.105, .10], [.095, .125], [.07, .145], [.0, .16]], 20), BONE, .22, 12), tag(cyl(.112, .112, .014, 20, .085), CORAL, 0, 12), tag(cyl(.02, .02, .10, 8, .19), WARM, .4, 12)]);
    const bD = mergeGeometries([tag(box(.26, .16, .035, 0, 0, .02), WARM, .1, 14), ...[-.08, 0, .08].map(x => tag(box(.055, .14, .06, x, 0, .06), DARK, .55, 16))]);
    const N = lite ? 900 : 2200, tints = [[1, 1, 1], [.92, .93, .95], [1, .97, .92], [.8, .82, .85]];
    [bA, bB, bC, bD].forEach((g, j) => scatter(g, j === 2 ? N * .4 | 0 : N, hm, () => { const s = rnd() < .5 ? -1 : 1, z = .85 + rnd() * .9; return at(Math.floor(rnd() * 1080) / 3 + .17, s * (.36 + Math.floor(rnd() * 2) * .115 + rnd() * .01), .055, (rnd() - .5) * .1, .8 + rnd() * .5, s * (.6 + rnd() * .15), z); }, () => tints[Math.floor(rnd() * 4)]));
    // hanging works under the deck
    scatter(mergeGeometries([tag(box(.22, .22, .12, 0, 0, -.08), DARK, .2, 12), tag(cyl(.03, .05, .22, 8, -.22), WARM, .3, 12), tag(cyl(.07, .07, .03, 12, -.33), BONE, .4, 12)]), lite ? 360 : 900, hm, () => at(rnd() * 360, (rnd() < .5 ? -1 : 1) * (.24 + rnd() * .18), -.11, 0, .7 + rnd() * .6, .7 + rnd() * .5, .6 + rnd() * .9));
  }
  // stations: where a tether arrives below and ships leave above
  {
    const parts = [
      tag(lathe([[.50, .02], [.52, .10], [.40, .20], [.26, .26], [.17, .42], [.12, .75], [.085, 1.25], [.07, 1.9], [.05, 2.35], [.012, 2.9]], 32), BONE, .30, 9),
      tag(lathe([[.30, .60], [.34, .615], [.34, .645], [.30, .66]], 40), WARM, .5, 14), tag(lathe([[.24, 1.18], [.28, 1.195], [.28, 1.215], [.24, 1.23]], 40), WARM, .5, 14), tag(lathe([[.19, 1.82], [.225, 1.83], [.225, 1.85], [.19, 1.86]], 40), CORAL, .0, 14, .25),
      tag(lathe([[.44, -.10], [.36, -.30], [.22, -.52], [.12, -.85], [.05, -1.5], [.03, -2.2]], 32), WARM, .30, 9),
      tag(new THREE.TorusGeometry(.40, .025, 8, 48).translate(0, 0, -.36), BONE, .4, 12),
    ];
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, z = [.63, 1.205][k % 2]; parts.push(tag(box(.30, .016, .016, .2, 0, z).rotateZ(a), BONE, 0, 9)); const sx = z < 1 ? .50 : .42; parts.push(tag(new THREE.CapsuleGeometry(.035, .22, 3, 10).rotateX(Math.PI / 2).translate(sx, 0, z).rotateZ(a), k % 3 ? BONE : COPPER, .2, 16)); parts.push(tag(cyl(.02, .035, .05, 8, z - .17).translate(sx, 0, 0).rotateZ(a), DARK, 0, 9)); }
    scatter(mergeGeometries(parts), STATIONS, hm, i => at(LON0 + i * 10, 0, .02, 0));
  }
  // shipyards: open frames slung off the edge, each with a hull in progress
  {
    const parts = [], L = 1.7, W = .30;
    for (let i = 0; i <= 8; i++) { const x = -L / 2 + L * i / 8; for (const s of [-1, 1]) { parts.push(tag(box(.014, .014, W * 2, x, s * W, 0), WARM, 0, 9), tag(box(.014, W * 2, .014, x, 0, s * W), WARM, 0, 9)); } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) parts.push(tag(box(L, .022, .022, 0, a * W, b * W), BONE, .12, 14));
    const hullg = lathe([[.0, -.78], [.05, -.77], [.075, -.70], [.06, -.62], [.10, -.55], [.105, -.2], [.085, -.16], [.085, .0], [.12, .04], [.12, .34], [.08, .42], [.05, .62], [.0, .70]], 26).rotateY(Math.PI / 2);
    parts.push(tag(hullg, BONE, .16, 13)); parts.push(tag(new THREE.TorusGeometry(.215, .03, 10, 40).rotateY(Math.PI / 2).translate(-.05, 0, 0), WARM, .6, 16));
    for (let k = 0; k < 4; k++) parts.push(tag(box(.02, .2, .02, -.05, .1, 0).rotateX(k * Math.PI / 2), BONE, 0, 9));
    scatter(mergeGeometries(parts), 24, hm, i => at(LON0 + 2.6 + i * 15, (i % 2 ? 1 : -1) * .42, -.62, 0));
    scatter(tag(box(.05, .05, .5, 0, 0, .06), WARM, .1, 12), 48, hm, i => at(LON0 + 2.6 + (i >> 1) * 15, ((i >> 1) % 2 ? 1 : -1) * .42, -.30, i & 1 ? .6 : -.6));
  }
  // trains on the deck rails
  const mover = (geo, n, vs, fs, attrs) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal);
    for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(attrs[k], attrs[k].length / n)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u(), vertexShader: vs, fragmentShader: fs })); m.frustumCulled = false; scene.add(m); return m;
  };
  {
    const n = lite ? 260 : 620, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = rnd() * TAU; a[i * 3 + 1] = (rnd() < .5 ? -1 : 1) * (rnd() < .5 ? .262 : .30); a[i * 3 + 2] = .6 + rnd() * .5; }
    mover(new THREE.CapsuleGeometry(.0135, .26, 3, 8).rotateZ(Math.PI / 2), n, /* glsl */`
      attribute vec3 aT;uniform float uT;varying vec3 vN,vW;varying float vX;
      void main(){float d=sign(aT.y),l=aT.x+uT*d*.0042*aT.z;vec3 rad=vec3(cos(l),0.,-sin(l)),e=vec3(-sin(l),0.,-cos(l));vX=position.x*d;
        vW=rad*(109.42+.082+position.z)+e*position.x+vec3(0,1,0)*(aT.y+position.y);vN=rad*normal.z+e*normal.x+vec3(0,1,0)*normal.y;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      SPACE_LIT + `uniform float uDeck;varying vec3 vN,vW;varying float vX;void main(){float lon=atan(-vW.z,vW.x)*57.29578;if(abs(fract((lon-9.)/10.+.5)-.5)*2.>uDeck*1.03-.01)discard;vec3 c=lit(vec3(.85,.84,.8),normalize(vN),normalize(cameraPosition-vW),vW,.3,.3);c+=vec3(1.,.9,.72)*(smoothstep(.12,.145,vX)*7.+.5);c+=vec3(1.,.25,.1)*smoothstep(-.125,-.145,vX)*3.;gl_FragColor=vec4(c,1.);}`, { aT: a });
  }

  // ---------------------------------------------------------------- tethers
  const FAT = /* glsl */`uniform float uPx;float fat(vec3 c,float r,out float a){float w=max(r,uPx*length(cameraPosition-c)*.55);a=r/w;return w;}`;
  {
    const g = new THREE.CylinderGeometry(1, 1, 1, 8, 40, true), a = new Float32Array(STATIONS * 2);
    for (let i = 0; i < STATIONS; i++) { a[i * 2] = rad(LON0 + i * 10); a[i * 2 + 1] = rnd(); }
    const t = mover(g, STATIONS, FAT + /* glsl */`
      attribute vec2 aT;uniform float uTether;varying vec3 vN,vW;varying float vA,vY,vV;
      void main(){float y=position.y+.5,r=mix(100.,107.4,y);vY=y;vV=smoothstep(aT.y*.6,aT.y*.6+.4,uTether);
        vec3 rd=vec3(cos(aT.x),0.,-sin(aT.x)),e=vec3(-sin(aT.x),0.,-cos(aT.x)),c=rd*r;float a,w=fat(c,.020+.045*pow(y,6.)+.05*pow(1.-y,30.),a);vA=a;
        vec3 n=e*position.x+vec3(0,1,0)*position.z;vN=n;vW=c+n*w;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      SPACE_LIT + `uniform float uT;varying vec3 vN,vW;varying float vA,vY,vV;void main(){if(1.-vY>vV)discard;vec3 c=lit(vec3(.86,.84,.80),normalize(vN),normalize(cameraPosition-vW),vW,.35,.4);float p=fract(vY*24.);c+=vec3(1.,.72,.45)*(.10+.5*smoothstep(.06,.0,abs(p-.5)));gl_FragColor=vec4(c,max(vA*1.4,.38));}`, { aT: a });
    t.material.transparent = true;
    // cabins climbing at about 600 km/h, shown sped up
    const n = STATIONS * 10, b = new Float32Array(n * 3); for (let i = 0; i < n; i++) { b[i * 3] = rad(LON0 + (i % STATIONS) * 10); b[i * 3 + 1] = rnd(); b[i * 3 + 2] = rnd() < .5 ? -1 : 1; }
    mover(new THREE.CapsuleGeometry(.05, .10, 4, 12), n, /* glsl */`
      attribute vec3 aT;uniform float uT,uTether,uPx;varying vec3 vN,vW;varying float vY;
      void main(){float h=fract(aT.y+uT*.006*aT.z),r=mix(100.4,107.2,h);vec3 rd=vec3(cos(aT.x),0.,-sin(aT.x)),e=vec3(-sin(aT.x),0.,-cos(aT.x)),o=vec3(0,1,0);
        float k=step(.98,uTether)*max(1.,uPx*length(cameraPosition-rd*r)*1.1/.05);vY=position.y;
        vec3 p=position*k;vW=rd*(r+p.y)+e*(p.x+aT.z*.075*step(k,1.5))+o*p.z;vN=rd*normal.y+e*normal.x+o*normal.z;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      SPACE_LIT + `varying vec3 vN,vW;varying float vY;void main(){vec3 c=lit(vec3(.9,.88,.84),normalize(vN),normalize(cameraPosition-vW),vW,.25,.2);c+=vec3(1.,.82,.58)*(.35+2.2*smoothstep(.012,.0,abs(vY)));gl_FragColor=vec4(c,1.);}`, { aT: b });
  }
  // sea-level anchors: a lit disc of city at the foot of every tether
  {
    const g = tag(lathe([[.0, .16], [.05, .13], [.10, .05], [.34, .035], [.36, .0]], 36), BONE, .5, 20), im = new THREE.InstancedMesh(g, hull(), STATIONS);
    im.frustumCulled = false; for (let i = 0; i < STATIONS; i++) im.setMatrixAt(i, ringFrame(LON0 + i * 10, 100.36, 0)); scene.add(im); im.renderOrder = 1;
  }

  // ---------------------------------------------------------------- the belt
  let sails;
  {
    const s6 = (r, z) => Array.from({ length: 6 }, (_, k) => [r * Math.cos(k / 6 * TAU), r * Math.sin(k / 6 * TAU), z]);
    const pos = [], nor = [], id = [];
    const tri = (a, b, c, k) => { const n = new V3().subVectors(new V3(...b), new V3(...a)).cross(new V3().subVectors(new V3(...c), new V3(...a))).normalize(); for (const p of [a, b, c]) { pos.push(...p); nor.push(n.x, n.y, n.z); id.push(k); } };
    const O = s6(.5, .015), I = s6(.075, 0), hubT = s6(.05, .07), hubB = s6(.07, -.10), tip = [0, 0, .13];
    for (let k = 0; k < 6; k++) { const j = (k + 1) % 6; tri(I[k], O[k], O[j], 0); tri(I[k], O[j], I[j], 0); tri(hubB[k], hubB[j], hubT[j], 1); tri(hubB[k], hubT[j], hubT[k], 1); tri(hubT[k], hubT[j], tip, 1); tri([0, 0, -.16], hubB[j], hubB[k], 1); }
    if (!lite) for (let k = 0; k < 6; k++) { const o = O[k], t = new V3(-o[1], o[0], 0).normalize().multiplyScalar(.007), h = [0, 0, -.09]; tri([o[0] + t.x, o[1] + t.y, .0], [h[0] + t.x, h[1] + t.y, h[2]], [h[0] - t.x, h[1] - t.y, h[2]], 1); tri([o[0] + t.x, o[1] + t.y, .0], [h[0] - t.x, h[1] - t.y, h[2]], [o[0] - t.x, o[1] - t.y, .0], 1); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aI', new THREE.Float32BufferAttribute(id, 1));
    // three staggered rows of hexagons
    const per = lite ? 5200 : 9600, rows = [-.62, 0, .62], n = per * rows.length, a = new Float32Array(n * 4); let w = 0;
    for (const [ri, y] of rows.entries()) for (let i = 0; i < per; i++) { const l = (i + (ri % 2) * .5) / per * TAU, cl = Math.abs(((l / TAU * 12) % 1) - .5) * 2; a[w++] = l; a[w++] = y; a[w++] = Math.min(1, cl * .55 + rnd() * .45); a[w++] = rnd(); }
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const belt = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u(), side: THREE.DoubleSide, vertexShader: /* glsl */`
      attribute vec4 aT;attribute float aI;uniform vec3 S;uniform float uBelt,uT;varying vec3 vN,vW,vL;varying float vI,vR;
      void main(){
        float k=step(aT.z,uBelt*1.001-.0005);vec3 c=vec3(cos(aT.x),0.,-sin(aT.x))*(661.8+(aT.w-.5)*.35)+vec3(0,aT.y,0);
        vec3 X=normalize(cross(vec3(0,1,0),S)),Y=cross(S,X);float w=(aT.w-.5)*.05;vec3 Z=normalize(S+X*w+Y*(fract(aT.w*7.)-.5)*.05);X=normalize(cross(Y,Z));Y=cross(Z,X);
        vec3 p=position*${lite ? '.78' : '.66'}*k;vL=position;vI=aI;vR=aT.w;vW=c+X*p.x+Y*p.y+Z*p.z;vN=X*normal.x+Y*normal.y+Z*normal.z;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: NOISE + SPACE_LIT + /* glsl */`
      uniform float uT;varying vec3 vN,vW,vL;varying float vI,vR;
      void main(){
        vec3 N=normalize(vN),V=normalize(cameraPosition-vW);bool sunny=dot(N,S)>0.&&gl_FrontFacing;if(!gl_FrontFacing)N=-N;
        float d=length(cameraPosition-vW),lod=smoothstep(30.,3.,d);vec3 c;
        if(vI>.5){c=lit(vec3(.8,.78,.74),N,V,vW,.4,.3)+vec3(1.,.36,.16)*smoothstep(.10,.125,vL.z)*(2.2+2.*sin(uT*2.+vR*40.));}
        else if(sunny){
          vec2 q=vL.xy*26.,f=abs(fract(q)-.5);float ln=smoothstep(.44,.49,max(f.x,f.y));vec2 q2=vL.xy*5.;f=abs(fract(q2)-.5);float ln2=smoothstep(.47,.495,max(f.x,f.y));
          float t=h21(floor(q2)+vR*90.);
          vec3 al=mix(vec3(.030,.040,.085),vec3(.060,.050,.095),t)*(1.+.5*vR);al=mix(al,vec3(.42,.36,.30),(ln*.30+ln2*.8)*lod);al=mix(al,vec3(.10,.09,.12),(1.-lod)*.5);
          c=min(lit(al*1.5,N,V,vW,.40,.30),vec3(2.4,2.1,1.9));
          float fr=pow(1.-max(dot(N,V),0.),3.);c+=vec3(.12,.18,.42)*fr*.5;
        }else{
          float rad=length(vL.xy),an=atan(vL.y,vL.x);float rib=smoothstep(.012,.006,abs(fract(rad*7.)-.5)*.14)+smoothstep(.010,.004,abs(sin(an*3.))*rad*.33);
          vec3 al=mix(vec3(.30,.27,.235),vec3(.62,.58,.52),clamp(rib,0.,1.)*lod);
          c=lit(al,N,V,vW,.55,.2)+vec3(.34,.24,.15)*.10*shade(vW,d);                       // sunlight leaking through the membrane
        }
        gl_FragColor=vec4(c,1.);
      }`,
    }));
    belt.frustumCulled = false; scene.add(belt); sails = belt;
    // seen from far off the sails are smaller than a pixel, so carry the belt as a line
    const pts = new Float32Array(1441 * 3); for (let i = 0; i <= 1440; i++) { const l = i / 1440 * TAU; pts.set([Math.cos(l) * BELT, 0, -Math.sin(l) * BELT], i * 3); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const line = new THREE.Line(lg, new THREE.ShaderMaterial({ uniforms: u(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: NOISE + SPACE_LIT + `uniform float uBelt;varying vec3 vW;void main(){float e,l=atan(-vW.z,vW.x)/6.2831853,d=length(cameraPosition-vW);float cl=abs(fract(l*12.)-.5)*2.;float f=smoothstep(cl*.55,cl*.55+.45,uBelt);f=max(f,.0);float sh=shade(vW,e);float gl=.6+.4*vn(vec2(l*900.,1.));gl_FragColor=vec4(vec3(1.,.86,.70)*(sh*.95+.04)*gl,f*.62*smoothstep(40.,260.,d));}` }));
    line.frustumCulled = false; scene.add(line);
  }

  // ---------------------------------------------------------------- power, made visible
  {
    const n = STATIONS * 3, g = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), a = new Float32Array(n * 3);
    for (let i = 0; i < STATIONS; i++) for (let k = 0; k < 3; k++) { const j = i * 3 + k; a[j * 3] = rad(LON0 + i * 10); a[j * 3 + 1] = rad(LON0 + i * 10 + (k - 1) * 3.1); a[j * 3 + 2] = rnd(); }
    const m = mover(g, n, FAT + /* glsl */`
      attribute vec3 aT;varying float vY,vA,vS;varying vec3 vW;
      void main(){float y=position.y+.5;vY=y;vS=aT.z;vec3 A=vec3(cos(aT.x),0.,-sin(aT.x))*112.2,B=vec3(cos(aT.y),0.,-sin(aT.y))*661.,c=mix(A,B,y),ax=normalize(B-A),e=normalize(cross(ax,vec3(0,1,0)));
        float a,w=fat(c,mix(.05,.55,y),a);vA=a;vW=c+(e*position.x+vec3(0,1,0)*position.z)*w;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      `uniform float uPower,uT,uBelt;varying float vY,vA,vS;varying vec3 vW;void main(){float p=fract(vY*5.+uT*.22+vS);float s=smoothstep(.0,.06,p)*exp(-p*7.);float d=length(cameraPosition-vW);gl_FragColor=vec4(vec3(1.,.34,.16)*(.10+s*1.9),1.)*uPower*smoothstep(0.,.25,uBelt)*max(vA,.3)*smoothstep(4.,40.,d);}`, { aT: a });
    Object.assign(m.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const t = new THREE.Mesh(new THREE.TorusGeometry(r0 + .02, .012, 4, 1440).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: u(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: FAT + `varying vec3 vW;void main(){vec3 c=normalize(vec3(position.x,0.,position.z))*109.44;float a;float w=fat(c,.012,a);vW=c+(position-c)/.012*w*2.2+normalize(c)*.36;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `uniform float uPower,uT;varying vec3 vW;void main(){float l=atan(-vW.z,vW.x)/6.2831853*36.;float s=l-.9;float k=abs(fract(s+.5)-.5);float p=exp(-fract(k*4.-uT*.35)*4.);gl_FragColor=vec4(vec3(1.,.34,.16)*(.35+1.6*p),1.)*uPower;}` }));
    t.frustumCulled = false; scene.add(t);
    const n2 = STATIONS, b = new Float32Array(n2 * 2); for (let i = 0; i < n2; i++) { b[i * 2] = rad(LON0 + i * 10); b[i * 2 + 1] = rnd(); }
    const m2 = mover(g, n2, FAT + `attribute vec2 aT;varying float vY,vS;varying vec3 vW;void main(){float y=position.y+.5;vY=y;vS=aT.y;vec3 r=vec3(cos(aT.x),0.,-sin(aT.x)),e=vec3(-sin(aT.x),0.,-cos(aT.x)),c=r*mix(100.2,109.3,y);float a,w=fat(c,.09,a)*1.5;vW=c+(e*position.x+vec3(0,1,0)*position.z)*w;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      `uniform float uPower,uT;varying float vY,vS;varying vec3 vW;void main(){float p=exp(-fract(vY*4.+uT*.5+vS)*5.);gl_FragColor=vec4(vec3(1.,.34,.16)*(.16+1.3*p),1.)*uPower;}`, { aT: b });
    Object.assign(m2.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  // ---------------------------------------------------------------- traffic between ring, belt and Moon
  {
    const n = lite ? 160 : 420, g = new THREE.BufferGeometry(), a = new Float32Array(n * 4), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 4] = rad(LON0 + Math.floor(rnd() * 36) * 10); a[i * 4 + 1] = (rnd() - .5) * 2.2; a[i * 4 + 2] = rnd(); a[i * 4 + 3] = rnd(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.BufferAttribute(a, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u({ uDpr: { value: renderer.getPixelRatio() } }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aT;uniform float uT,uDeck,uDpr;varying float vA;void main(){float t=fract(aT.z+uT*(.0022+.003*aT.w));float e=t*t*(3.-2.*t);float r=mix(112.,mix(180.,655.,step(.45,aT.w)),e),l=aT.x+aT.y*e*(aT.w<.45?.6:1.);vec3 p=vec3(cos(l)*r,sin(t*3.1416)*(fract(aT.w*13.)-.5)*r*.16,-sin(l)*r);vA=sin(t*3.1416)*step(.5,uDeck);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_PointSize=uDpr*clamp(150./gl_Position.w,1.1,3.2);}`,
      fragmentShader: `varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.80,.58)*2.2*smoothstep(.5,.0,d)*vA,1.);}` }));
    m.frustumCulled = false; scene.add(m);
  }

  // ---------------------------------------------------------------- sun, moon, stars
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 vUv;void main(){float r=length(vUv);float d=smoothstep(.0235,.021,r);vec3 c=vec3(1.,.96,.90)*(d*60.+.030/(r*r*60.+.02)*pow(max(1.-r,0.),2.)+.00022/(r*r+.0006)*pow(max(1.-r,0.),3.));gl_FragColor=vec4(c,1.);}` }));
  sun.scale.setScalar(1100); sun.renderOrder = -1; scene.add(sun);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(30, 96, 48), new THREE.ShaderMaterial({ uniforms: u(), vertexShader: `varying vec3 vN,vP;void main(){vN=normalize(normal);vP=position/30.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + /* glsl */`uniform vec3 S;uniform float uDeck;varying vec3 vN,vP;
    float crater(vec3 p,float f){vec3 q=p*f,i=floor(q);float h=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=i+vec3(x,y,z);vec3 o=c+vec3(h31(c),h31(c+7.),h31(c+13.));float r=.22+.3*h31(c+21.),d=length(q-o)/r;h+=smoothstep(1.,.75,d)*-.5+smoothstep(.25,0.,abs(d-1.))*.35;}return h/f;}
    float H(vec3 p){return crater(p,3.)*1.6+crater(p+3.,7.)*1.3+crater(p+9.,17.)+fbm3(p*30.)*.012;}
    void main(){vec3 N=normalize(vN),p=normalize(vP);float e=.012;float h=H(p);vec3 g=vec3(H(p+vec3(e,0,0))-h,H(p+vec3(0,e,0))-h,H(p+vec3(0,0,e))-h)/e;vec3 n=normalize(N-(g-N*dot(g,N))*.55);
      float mare=smoothstep(.46,.6,fbm3(p*1.9+4.));vec3 a=mix(vec3(.30,.295,.285),vec3(.13,.13,.135),mare)*(.85+.4*fbm3(p*14.));
      vec3 c=a*max(dot(n,S),0.)*smoothstep(-.02,.06,dot(N,S))*3.4+a*.012;
      float L=smoothstep(.72,.9,vn3(p*26.))*step(.55,vn3(p*5.+2.));c+=vec3(1.,.8,.55)*L*1.1*smoothstep(.02,-.1,dot(N,S))*uDeck;gl_FragColor=vec4(c,1.);}` }));
  moon.position.copy(dir(9, -152)).multiplyScalar(2900); scene.add(moon);

  {
    const n = lite ? 5000 : 11000, p = new Float32Array(n * 3), c = new Float32Array(n * 4), v = new V3(), pole = new V3(.5, .62, -.6).normalize();
    for (let i = 0; i < n; i++) {
      do v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < .01 || (v.normalize(), rnd() > .35 + .65 * Math.exp(-((v.dot(pole) / .28) ** 2))));
      v.multiplyScalar(4200).toArray(p, i * 3); const m = Math.pow(rnd(), 9), t = rnd(); c.set([1 - .28 * (t > .7 ? (t - .7) / .3 : 0), .90 + .05 * t, .78 + .3 * t, .10 + .85 * m], i * 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uDpr: { value: renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 aC;uniform float uDpr;varying vec4 vC;void main(){vC=aC;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_PointSize=uDpr*(1.25+aC.a*1.5);}`, fragmentShader: `varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC.rgb*vC.a*smoothstep(.5,.1,d)*1.3,1.);}` }));
    m.frustumCulled = false; m.renderOrder = -3; scene.add(m);

    // Milky Way, painted once into a texture
    const rt = new THREE.WebGLRenderTarget(lite ? 1024 : 2048, lite ? 512 : 1024, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
    const qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { pole: { value: pole } }, depthTest: false, vertexShader: QUAD_VS, fragmentShader: NOISE + /* glsl */`
      uniform vec3 pole;varying vec2 vUv;void main(){float l=(vUv.x-.5)*6.2831853,b=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(b)*cos(l),sin(b),-cos(b)*sin(l));
      float z=dot(d,pole);vec3 ctr=normalize(cross(pole,vec3(.3,1.,.2)));float bulge=pow(max(dot(d,ctr),0.),5.);
      vec3 q=d*3.+fbm3(d*4.)*.7;float n=fbm3(q*2.2),f=fbm3(q*7.);float w=.11+.12*bulge;float band=exp(-z*z/(w*w))*(.35+1.1*n)*(.5+1.5*bulge);
      float dust=smoothstep(.42,.72,fbm3(q*3.+20.)+.25*exp(-z*z*600.)-.05)*exp(-z*z*90.);
      vec3 c=mix(vec3(.52,.62,.86),vec3(1.,.80,.60),.25+.6*bulge+.2*f)*band*(1.-.86*dust);
      c+=vec3(.9,.3,.35)*pow(max(f-.55,0.)*3.,2.)*band*.35;gl_FragColor=vec4(c*.055+vec3(.0009,.0011,.0018),1.);}` }));
    qm.frustumCulled = false; qs.add(qm); renderer.setRenderTarget(rt); renderer.render(qs, new THREE.Camera()); renderer.setRenderTarget(null);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 64, 32), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, side: THREE.BackSide, depthWrite: false, vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`, fragmentShader: `uniform sampler2D t;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(t,vUv).rgb,1.);}` }));
    sky.frustumCulled = false; sky.renderOrder = -4; scene.add(sky);
  }

  // K on Sagan's scale to how much of the world is built
  const ss = THREE.MathUtils.smoothstep;
  function setK(K) {
    const P = 10 ** (10 * K + 6);
    U.uBelt.value = Math.min(1, P / 1e16); if (K < .752) U.uBelt.value = 0;
    U.uCable.value = ss(K, .755, .775); U.uDeck.value = K < .785 ? 0 : ss(K, .775, .90);
    U.uTether.value = ss(K, .785, .86); U.uGreen.value = ss(K, .84, .965); U.uLights.value = ss(K, .79, .95);
    return P;
  }
  function setSun(subLon, decl = 14) { S.value.copy(dir(decl, subLon)); }
  function update(t, cam, h) {
    U.uT.value = t; U.uPx.value = 2 * Math.tan(rad(cam.fov) / 2) / h;
    // parts too small to see are not worth drawing
    const q = Math.hypot(cam.position.x, cam.position.z), y = cam.position.y; sails.visible = Math.hypot(q - BELT, y) < 330 && U.uBelt.value > 0; ring.visible = Math.hypot(q - RING, y) < 520 && U.uDeck.value > 0 || U.uCable.value > 0 && U.uDeck.value === 0;
    sun.position.copy(S.value).multiplyScalar(4000).add(cam.position); sun.lookAt(cam.position);
  }
  return { scene, U, setK, setSun, update, moon, parts: { earth, deck, vault, ring } };
}

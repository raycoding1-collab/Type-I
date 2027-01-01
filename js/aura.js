// The aura is a small feedback simulation: Vey's silhouette is fed into a buffer that is
// carried along a flow field and worn away each frame. The type only changes the flow.
import * as THREE from 'three';

const QUAD = new THREE.PlaneGeometry(2, 2);
const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const NOISE = `
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.1)); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
  vec2 curl(vec2 p){ float e=.08; float a=vn(p+vec2(0,e))-vn(p-vec2(0,e)), b=vn(p+vec2(e,0))-vn(p-vec2(e,0)); return vec2(a,-b)/(2.*e); }
  vec3 voro(vec2 p){ vec2 n=floor(p),f=fract(p),mr,id; float md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=h22(n+g),r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;id=n+g;} }
    md=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=vec2(i,j),r=g+h22(n+g)-f; if(dot(mr-r,mr-r)>1e-4) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return vec3(md,id); }`;

// Everything that depends on where Vey is on screen shares these.
export const view = {
  uRes: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uPpm: { value: 0.3 }, uT: { value: 0 },
  uWipe: { value: 9 }, uFrom: { value: 0 }, uTo: { value: 0 },
};
// Metres from Vey's chest, in the plane of the screen; and the ragged edge of the colour wipe.
const SPACE = `uniform vec2 uRes,uC; uniform float uPpm,uT,uWipe; vec2 metres(vec2 uv){ return (uv-uC)*vec2(uRes.x/uRes.y,1.)/uPpm; }
  float wipe(vec2 p){ float a=atan(p.y,p.x); float r=length(p)+.35*(vn(vec2(a*3.+9.,uT*2.))-.5)+.22*(vn(vec2(a*11.,3.))-.5); return smoothstep(0.,.03,uWipe-r); }`;

export class Aura {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.size(2, 2);
    this.flow = Object.fromEntries(['up', 'turb', 'scale', 'swirl', 'radial', 'fade', 'facet', 'stripe', 'ink', 'width'].map((k) => [k, { value: 0 }]));
    const u = Object.fromEntries(Object.entries(this.flow).map(([k, v]) => ['f_' + k, v]));
    this.surge = { value: 0 }; this.hold = { value: 1 }; this.ring = { value: 0 };
    this.sim = new THREE.ShaderMaterial({
      uniforms: { ...view, ...u, tPrev: { value: null }, tMask: { value: null }, uDt: { value: 0.016 }, uSurge: this.surge, uHold: this.hold, uRing: this.ring },
      vertexShader: FULL, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tPrev,tMask; uniform float uDt,uSurge,uHold,uRing,f_up,f_turb,f_scale,f_swirl,f_radial,f_fade,f_facet,f_stripe,f_width; ${NOISE} ${SPACE}
        void main(){
          vec2 p=metres(vUv); float r=length(p)+1e-3, t=uT;
          vec2 q=p*2.1*f_scale-vec2(0.,t*f_up*1.1);
          vec2 v=vec2(0.,f_up)*(1.+.9*uSurge);
          v+=f_turb*(1.+.5*uSurge)*(curl(q)*.34+curl(q*2.3+7.)*.2);
          v+=f_swirl*vec2(-p.y,p.x)/r*(.5+.5*smoothstep(0.,.8,r))*smoothstep(2.6,.6,r);
          v+=p/r*(f_radial*(1.+uSurge)+uRing);
          v.x-=p.x*.32*f_up*smoothstep(.1,1.4,p.y)*(1.-f_stripe); // flames lean together at the top
          vec3 cell=voro(p*4.2+vec2(0.,-t*.35)); 
          vec2 cv=(h22(cell.yz)-.5)*1.5+vec2(0.,f_up*1.3); v=mix(v,cv+p/r*(uRing+uSurge*.5),f_facet*.85);
          vec2 back=vUv-v*uDt*uPpm*vec2(uRes.y/uRes.x,1.);
          vec4 o=texture2D(tPrev,back); vec2 px=1.4/vec2(textureSize(tPrev,0));
          o.r=mix(o.r,.25*(texture2D(tPrev,back+vec2(px.x,0.)).r+texture2D(tPrev,back-vec2(px.x,0.)).r+texture2D(tPrev,back+vec2(0.,px.y)).r+texture2D(tPrev,back-vec2(0.,px.y)).r),.4);
          float n=vn(q*3.1), fine=vn(q*7.3+3.);
          float wear=f_fade*(.55+.9*n)/(1.+1.1*uSurge);
          wear=mix(wear, f_fade*(.35+1.5*vn(vec2(p.x*16.+sin(p.y*1.5+t*.6)*.8,t*.25+p.y*.3))), f_stripe);
          wear=mix(wear, f_fade*(.4+1.1*h21(cell.yz+2.)), f_facet);
          wear+=1.9*smoothstep(1.05,2.1,length(p*vec2(1.22,p.y>0.?.62:1.)))+.9*uRing*smoothstep(.9,1.6,r); // keep it round the figure
          float d=max(0.,o.r-wear*uDt);
          vec2 m=texture2D(tMask,vUv).rg;
          float e=.0; for(int i=0;i<8;i++){ float a=float(i)*.785+n*2.; e=max(e,texture2D(tMask,vUv+vec2(cos(a),sin(a))*f_width*.045*uPpm*vec2(uRes.y/uRes.x,1.)*(.5+n)).r); }
          float src=max(m.r, e*(.62+.38*fine))*uHold; src=max(src,m.g*.8);
          d=max(d,src*(.86+.14*n)+uSurge*.12*src);
          gl_FragColor=vec4(min(d,1.25), mix(o.g,1.,step(.5,m.r)*.5)*(1.-uDt*1.5), 0., 1.);
        }`,
    });
    this.quad = new THREE.Mesh(QUAD, this.sim); this.quad.frustumCulled = false; this.scene.add(this.quad);

    const paint = {
      uniforms: { ...view, tAura: { value: null }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uD: { value: new THREE.Color() }, uInk: this.flow.ink, uK: { value: 1 }, uSurge: this.surge, uFacet: this.flow.facet },
      vertexShader: FULL, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    };
    const common = `varying vec2 vUv; uniform sampler2D tAura; uniform vec3 uA,uB,uD; uniform float uInk,uK,uSurge,uFacet; ${NOISE} ${SPACE}
      float st(float e,float d){ float w=max(fwidth(d)*1.2,.006); return smoothstep(e-w,e+w,d); }`;
    // Behind the figure: three flat bands, like cel-painted fire
    this.back = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...paint, fragmentShader: common + `void main(){
      vec2 p=metres(vUv); float d=texture2D(tAura,vUv).r; float n=fbm(p*5.-vec2(0.,uT*2.2)); d-= (n-.45)*.2*(1.-uFacet);
      float a=st(.1,d), b=st(.44,d), c=st(.84,d);
      float glow=smoothstep(-.05,.5,d)*.55;
      vec3 light=uD*(glow*.3+a*.5)+uB*b*.8+uA*c*.94; float la=max(a*.55,max(b*.85,c))*.96;
      float core=st(.3,d); vec3 dark=mix(uD,mix(uB,uA,c),core)*a; float da=a*mix(.8,.98,core);
      float edge=(1.-smoothstep(1.5,3.,abs(d-.12)/max(fwidth(d),.002)))*a; dark*=mix(.8,.98,core); dark=mix(dark, (.55+.45*cos(6.28*(vec3(0.,.33,.67)+p.y*.45+p.x*.3+uT*.12)))*1.15, edge);da=max(da,edge);
      vec3 pale=mix(uD,uB,st(.18,d))*a; pale=mix(pale,uA*.98,b); // for bright grounds: a drawn edge round white fire
      float k=smoothstep(.5,.9,uInk), g=smoothstep(.0,.35,uInk)*(1.-k);
      gl_FragColor=vec4(mix(mix(light,pale,g),dark,k), mix(mix(la,a,g),da,k))*uK; }` }));
    // In front of the figure: only thin licks, so the pose stays readable
    this.front = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ ...paint, transparent: true, fragmentShader: common + `void main(){
      vec2 p=metres(vUv); vec4 s=texture2D(tAura,vUv); float n=fbm(vec2(p.x*7.,p.y*2.6-uT*(2.6+uSurge*2.))+curl(p*2.)*.15);
      float lick=st(.63-.05*uSurge,n)*smoothstep(.55,.9,s.r)*(1.-uFacet);
      float low=smoothstep(.2,-1.,p.y); float a=lick*(.08+.36*low+.06*uSurge);
      gl_FragColor=vec4(mix(uB,uA,.4)*a, a)*uK*(1.-.75*smoothstep(.5,1.,uInk)); }` }));
    this.back.renderOrder = -10; this.front.renderOrder = 60;
    for (const m of [this.back, this.front]) { m.frustumCulled = false; m.onBeforeRender = () => { m.material.uniforms.tAura.value = this.a.texture; }; }
  }
  size(w, h) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    for (const k of ['a', 'b', 'mask']) this[k]?.dispose();
    this.a = new THREE.WebGLRenderTarget(w, h, o); this.b = new THREE.WebGLRenderTarget(w, h, o);
    this.mask = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  }
  step(dt) {
    const u = this.sim.uniforms; u.uDt.value = dt; u.tPrev.value = this.a.texture; u.tMask.value = this.mask.texture;
    this.r.setRenderTarget(this.b); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null);
    [this.a, this.b] = [this.b, this.a];
  }
  tint(c) { for (const m of [this.back, this.front]) { const u = m.material.uniforms; u.uA.value.copy(c[0]); u.uB.value.copy(c[1]); u.uD.value.copy(c[2]); } }
}

// ---------------------------------------------------------------- the painted backdrop
export function backdrop(types) {
  const col = (c) => c.map((h) => new THREE.Color(h)), all = types.map((t) => col(t.bg)), start = col(['#16131d', '#2c2636', '#221d2b']);
  const u = { ...view, uOld: { value: start }, uNew: { value: start }, uOldK: { value: -1 }, uNewK: { value: -1 }, tAura: { value: null }, uBeat: { value: 0 }, tOld: { value: null }, tNew: { value: null }, uSlam: { value: 1 }, uShow: { value: 0 } };
  const sky = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({
    uniforms: u, vertexShader: FULL, depthTest: false, depthWrite: false,
    fragmentShader: `varying vec2 vUv; uniform vec3 uOld[3],uNew[3]; uniform float uOldK,uNewK,uBeat; ${NOISE} ${SPACE}
      float L(float e,float d){ float w=fwidth(d)*.8; return 1.-smoothstep(e-w,e+w,d); }
      float pattern(float k, vec2 p){ float r=length(p), a=atan(p.y,p.x);
        if(k<-.5) return 0.;
        if(k<.5){ float n=vn(vec2(a*16.,floor(uT*7.)*3.7)); return smoothstep(.62,.66,n-.5*smoothstep(3.4,1.3,r)+.05*uBeat)*.9; }
        if(k<1.5){ vec2 q=p*.55+.5*vec2(fbm(p*.5+uT*.08),fbm(p*.5+5.-uT*.07)); float s=sin((q.x+q.y*1.4)*13.); return smoothstep(.55,.62,s)*.55*smoothstep(.5,1.8,r); }
        if(k<2.5){ vec2 g=mat2(.8,.6,-.6,.8)*p*6.5; vec2 f=fract(g)-.5; float s=.5*smoothstep(.7,3.4,r)*(1.+.35*sin(r*5.-uT*7.)); return L(s,length(f)); }
        if(k<3.5){ vec2 q=p*1.5; float l=9.; for(int i=0;i<3;i++){ float b=float(i)*1.0472+.5236; float d=abs(fract(dot(q,vec2(cos(b),sin(b))))-.5); l=min(l,.5-d);} return L(.016,l)*.8*smoothstep(.6,2.2,r); }
        if(k<4.5){ float x=p.x*3.2+sin(p.y*.8+uT*.3)*.12; float id=floor(x); float d=abs(fract(x)-.5); float w=.012+.035*step(.72,h21(vec2(id,2.))); return L(w,d)*(.5+.5*step(.35,fract(p.y*.16+h21(vec2(id,7.))-uT*.1))); }
        float w=abs(fract(r*1.35-uT*.12)-.5); return L(.02+.02*r*.3,w)*.9*smoothstep(.9,1.6,r); }
      vec3 ground(vec3 c[3], float k, vec2 p){ float r=length(p*vec2(.82,1.)); vec3 o=mix(c[1],c[0],smoothstep(.2,3.3,r)); return mix(o,c[2],pattern(k,p)*.8); }
      void main(){ vec2 p=metres(vUv); float w=wipe(p); vec3 o=mix(ground(uOld,uOldK,p),ground(uNew,uNewK,p),w);
        float e=w*(1.-smoothstep(0.,.16,uWipe-length(p)-.2)); o+=e*.5*step(uWipe,8.);
        gl_FragColor=vec4(o,1.); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -100;

  const geo = new THREE.PlaneGeometry(1, 1);
  const sign = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; uniform float uSlam; void main(){ vUv=uv; vec3 q=position; q.xy*=1.+.9*pow(1.-uSlam,3.); gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tOld,tNew,tAura; uniform vec3 uOld[3],uNew[3]; uniform float uShow,uNewK,uBeat; ${NOISE} ${SPACE}
      float ink(sampler2D t, vec2 uv){ float d=texture2D(t,uv).r, w=max(fwidth(d),.02); return smoothstep(.5-w,.5+w,d); }
      void main(){ vec2 s=gl_FragCoord.xy/uRes; vec2 e=vec2(.004); // heat haze: bend the lettering by the slope of the aura
        float a=texture2D(tAura,s).r; vec2 g=vec2(texture2D(tAura,s+vec2(e.x,0.)).r-a, texture2D(tAura,s+vec2(0.,e.y)).r-a);
        vec2 uv=vUv-g*.035; float w=wipe(metres(s)); float pale=step(4.5,uNewK);
        vec3 cn=mix(mix(uNew[0],uNew[2],.25),uNew[0]*vec3(.8,.76,.86),pale), co=uOld[0];
        float k=mix(ink(tOld,uv),ink(tNew,uv),w)*uShow; gl_FragColor=vec4(mix(co,cn,w)*k,k); }`,
  }));
  sign.frustumCulled = false; sign.renderOrder = -90;

  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; u.tOld.value = u.tNew.value = blank;
  const letter = (text, tall) => {
    const c = document.createElement('canvas'), n = [...text]; c.width = tall ? 512 : 1280; c.height = tall ? 1280 : 512;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.filter = 'blur(2px)';
    const cell = (tall ? c.height : c.width) / n.length, size = Math.min(470, cell * 1.02); g.font = `${size}px "Dela Gothic One", "Noto Sans JP", "Hiragino Sans", sans-serif`;
    n.forEach((ch, i) => tall ? g.fillText(ch, c.width / 2, cell * (i + 0.5) + size * 0.04) : g.fillText(ch, cell * (i + 0.5), c.height / 2 + size * 0.04));
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  };
  let wide, tall, isTall = false, cur = -1;
  const pick = (k) => (k < 0 || !wide ? blank : (isTall ? tall : wide)[k]);
  return {
    sky, sign, u,
    letters() { wide = types.map((t) => letter(t.kanji)); tall = types.map((t) => letter(t.kanji, true)); u.tNew.value = pick(cur); },
    shape(t) { isTall = t; sign.scale.set(t ? 2.5 : 7.4, t ? 6.25 : 2.96, 1); sign.position.set(0, t ? 1.75 : 1.5, -2.2); u.tNew.value = pick(cur); u.tOld.value = pick(-1); },
    to(k) { u.uOld.value = u.uNew.value; u.uOldK.value = u.uNewK.value; u.tOld.value = u.tNew.value; u.uNew.value = all[k]; u.uNewK.value = k; u.tNew.value = pick(k); cur = k; },
  };
}

// ---------------------------------------------------------------- the floor
export function floor() {
  const u = { ...view, tMirror: { value: null }, uCol: { value: new THREE.Color() }, uRings: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uCrack: { value: 0 }, uPale: { value: 0 }, uGlow: { value: 1 }, uFeet: { value: new THREE.Vector3() } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vP; uniform sampler2D tMirror; uniform vec3 uCol,uFeet; uniform vec4 uRings[4]; uniform float uCrack,uPale,uGlow; ${NOISE} ${SPACE}
      void main(){ vec2 g=vP.xz-uFeet.xz; float r=length(g); vec2 push=vec2(0.); float glow=0.;
        for(int i=0;i<4;i++){ vec4 k=uRings[i]; float d=length(vP.xz-k.xy), R=k.z*3.6*(1.-.12*k.z), w=.05+.16*k.z, s=(d-R)/w, f=exp(-s*s)*exp(-k.z*1.7)*k.w; glow+=f; push+=normalize(vP.xz-k.xy+1e-4)*f*.05*cos(s*3.); }
        float rip=vn(vP.xz*vec2(5.,16.)+uT*.5)-.5; push+=vec2(rip*.006,rip*.012);
        vec4 m=texture2D(tMirror,gl_FragCoord.xy/uRes+push);
        float fade=.42*smoothstep(3.2,.3,r);
        vec3 c=m.rgb*fade; float a=m.a*fade;
        float pool=exp(-r*r*.9)*uGlow; c+=uCol*pool*.3*(1.-uPale);
        float crack=0.; if(uCrack>.01){ vec3 v=voro(vP.xz*2.3); float reach=smoothstep(uCrack,uCrack-.7,r+.5*(vn(vP.xz*3.)-.5)); crack=(1.-smoothstep(.012,.035,v.x))*reach; c=mix(c,uCol*2.2,crack); a=max(a,crack); }
        c+=uCol*glow*mix(1.5,0.,uPale); a=max(a,uPale*min(1.,glow)); a=min(1.,a);
        gl_FragColor=vec4(c,a); }`,
  }));
  m.renderOrder = 1; m.frustumCulled = false; let n = 0;
  return { mesh: m, u, ring(x, z, k = 1) { u.uRings.value[n++ % 4].set(x, z, 0, k); }, update(dt) { for (const r of u.uRings.value) r.z += dt; } };
}

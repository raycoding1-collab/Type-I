// Aura: an incompressible fluid on an upright sheet that always faces the camera. The fighter's silhouette is the burner.
import * as THREE from 'three';
import { NOISE } from './hall.js';

const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const cam = new THREE.Camera();
export class Pass { // one full-screen step
  constructor(frag, uniforms) { this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: frag }); this.q = new THREE.Mesh(TRI, this.m); this.q.frustumCulled = false; this.u = uniforms; }
  to(r, t) { r.setRenderTarget(t); r.render(this.q, cam); }
}
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
const two = (w, h) => { let a = rt(w, h), b = rt(w, h); return { get r() { return a; }, get w() { return b; }, flip() { [a, b] = [b, a]; } }; };

export const SHEET = { w: 4.6, h: 4.6, y: -0.55 }; // metres, and where its lower edge sits
export class Aura {
  constructor(res = 1) {
    this.M = Math.round(384 * res); this.N = Math.round(144 * res); const D = Math.round(448 * res);
    this.mask = rt(this.M, this.M, { type: THREE.UnsignedByteType, depthBuffer: true }); this.maskWas = rt(this.M, this.M, { type: THREE.UnsignedByteType, depthBuffer: true });
    this.vel = two(this.N, this.N); this.prs = two(this.N, this.N); this.dye = two(D, D); this.div = rt(this.N, this.N);
    this.maskCam = new THREE.PerspectiveCamera(); this.maskCam.layers.set(2); this.maskMat = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, fog: false }); this.maskMat.toneMapped = false;
    const px = 1 / this.N, U = (o) => { for (const k in o) o[k] = { value: o[k] }; return o; }, H = 'varying vec2 vUv; precision highp float;\n';
    this.pVel = new Pass(H + NOISE + `uniform sampler2D tV,tD,tM,tW; uniform float dt,t,up,turb,outw,swirl,pow1,burst; uniform vec2 drag; uniform float foot;
      void main(){ vec2 v=texture2D(tV,vUv).xy; v=texture2D(tV,vUv-v*dt).xy; float m=texture2D(tM,vUv).r, e=.016; vec2 g=vec2(texture2D(tM,vUv+vec2(e,0.)).r-texture2D(tM,vUv-vec2(e,0.)).r, texture2D(tM,vUv+vec2(0.,e)).r-texture2D(tM,vUv-vec2(0.,e)).r); vec4 d=texture2D(tD,vUv);
        float heat=d.r; vec2 p=vUv*vec2(5.,4.)+vec2(0.,-t*.75); float q=.06; float a=fbm(p),b=fbm(p+vec2(q,0.)),c=fbm(p+vec2(0.,q)); vec2 curl=vec2(c-a,-(b-a))/q; vec2 p2=vUv*13.+vec2(4.,-t*1.9); float a2=vn(p2),b2=vn(p2+vec2(.12,0.)),c2=vn(p2+vec2(0.,.12)); curl+=vec2(c2-a2,-(b2-a2))*3.2;
        v.y+=dt*up*(.25+1.25*heat)*(.6+.8*pow1+burst*2.); v+=dt*curl*turb*(.12+heat)*.62; v-=dt*g*outw*(1.+burst*6.); v.x+=dt*swirl*sin((vUv.y-foot)*9.-t*2.4)*heat*1.6; v+=drag*dt; v.x-=dt*(vUv.x-.5)*heat*1.1*(1.-burst); v*=mix(1.,.90,m); v*=exp(-dt*1.9); float w=max(abs(vUv.x-.5)*2.,vUv.y); v*=1.-smoothstep(.86,1.,w)*.3; gl_FragColor=vec4(v,0.,1.); }`, U({ tV: null, tD: null, tM: null, tW: null, dt: 0, t: 0, up: 1, turb: 1, outw: 0, swirl: 0, pow1: 0, burst: 0, drag: new THREE.Vector2(), foot: 0.12 }));
    this.pDiv = new Pass(H + `uniform sampler2D tV; void main(){ float p=${px.toFixed(6)}; gl_FragColor=vec4(.5*(texture2D(tV,vUv+vec2(p,0.)).x-texture2D(tV,vUv-vec2(p,0.)).x+texture2D(tV,vUv+vec2(0.,p)).y-texture2D(tV,vUv-vec2(0.,p)).y),0.,0.,1.); }`, U({ tV: null }));
    this.pPrs = new Pass(H + `uniform sampler2D tP,tB; void main(){ float p=${px.toFixed(6)}; gl_FragColor=vec4((texture2D(tP,vUv+vec2(p,0.)).r+texture2D(tP,vUv-vec2(p,0.)).r+texture2D(tP,vUv+vec2(0.,p)).r+texture2D(tP,vUv-vec2(0.,p)).r-texture2D(tB,vUv).r)*.25,0.,0.,1.); }`, U({ tP: null, tB: null }));
    this.pSub = new Pass(H + `uniform sampler2D tV,tP; void main(){ float p=${px.toFixed(6)}; vec2 g=.5*vec2(texture2D(tP,vUv+vec2(p,0.)).r-texture2D(tP,vUv-vec2(p,0.)).r,texture2D(tP,vUv+vec2(0.,p)).r-texture2D(tP,vUv-vec2(0.,p)).r); gl_FragColor=vec4(texture2D(tV,vUv).xy-g,0.,1.); }`, U({ tV: null, tP: null }));
    // r: density, g: heat (young aura is hot), b: fine streaks carried along, a: silhouette
    this.pDye = new Pass(H + NOISE + `uniform sampler2D tV,tD,tM,tW; uniform float dt,t,pow1,thick,life,burst; void main(){ vec2 v=texture2D(tV,vUv).xy; vec4 d=texture2D(tD,vUv-v*dt); float m=texture2D(tM,vUv).r, e=.011, s=0.,mv=abs(m-texture2D(tW,vUv).r); for(int i=0;i<8;i++){ float a=float(i)*.7854; s+=texture2D(tM,vUv+vec2(cos(a),sin(a))*e).r; } s*=.125; float rim=smoothstep(.02,.45,s)*(1.-smoothstep(.5,1.,s)*.86);
        float n=fbm(vUv*vec2(15.,8.)+vec2(0.,-t*2.2)), n2=vn(vUv*vec2(64.,20.)+vec2(0.,-t*5.)); float src=rim*(.42+1.25*smoothstep(.36,.70,n))*(.45+1.1*n2)*(pow1*3.1+burst*9.)*thick+mv*pow1*1.3; d.r+=dt*src*2.1; d.g+=dt*src*3.4; d.b=mix(d.b,n2,clamp(src*dt*7.,0.,1.)); d.r*=exp(-dt*(1.35/life+d.r*.22)); d.g*=exp(-dt*3.4/life); d.rg=min(d.rg,vec2(3.2)); float w=max(abs(vUv.x-.5)*2.,max(vUv.y,1.-vUv.y*9.)); d.rg*=1.-smoothstep(.72,1.,w)*min(1.,dt*9.); gl_FragColor=vec4(d.rgb,m); }`, U({ tV: null, tD: null, tM: null, tW: null, dt: 0, t: 0, pow1: 0, thick: 1, life: 1, burst: 0 }));
    const look = this.look = U({ tD: null, tV: null, t: 0, uA: new THREE.Color(), uB: new THREE.Color(), uC: new THREE.Color(), gain: 1, void1: 0 });
    const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
    const ramp = `varying vec2 vU; uniform sampler2D tD,tV; uniform float t,gain,void1; uniform vec3 uA,uB,uC; ${NOISE}
      vec4 aura(float front){ vec2 v=texture2D(tV,vU).xy; vec4 d=texture2D(tD,vU); float n=fbm(vU*vec2(13.,7.)-v*.35+vec2(0.,-t*.9)); float s=d.r*(.45+1.15*n)*(.72+.56*d.b); float e=.006; float gx=texture2D(tD,vU+vec2(e,0.)).r-texture2D(tD,vU-vec2(e,0.)).r; float w=fwidth(s)*.75+.012; float b1=smoothstep(.16-w,.16+w,s), b2=smoothstep(.52-w,.52+w,s), b3=smoothstep(1.25-w,1.25+w,s+d.g*.16); float soft=1.-exp(-s*1.15), core=1.-exp(-d.g*s*.8);
        // three flat tones with a drawn edge, and a little of the real glow underneath so it still lights the air
        float body=max(soft*.45,b1*.34+b2*.34+b3*.32); vec3 c=uC*b1*.30+uB*(b2*.34+b3*.26)+uA*b3*(.16+.50*core); c+=uB*(b1-smoothstep(.16+w*2.5,.16+w*5.,s))*.42+uA*(b2-smoothstep(.52+w*2.,.52+w*4.,s))*.20; c=mix(c,uC*soft*.42+uB*soft*soft*.50+uB*core*.55+uA*pow(core,2.4),.22); c=mix(c,uC*.25*body+uA*pow(core,1.5)*.8,void1); float a=body*mix(.22,.8,void1); return vec4(c*gain,a); }`;
    const mk = (f, o) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: look, vertexShader: vs, fragmentShader: ramp + f, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...o }));
    this.back = mk('void main(){ vec4 c=aura(0.); gl_FragColor=c; }', {}); this.back.renderOrder = 7; this.front = mk('void main(){ float m=texture2D(tD,vU).a; if(m<.02) discard; vec4 c=aura(1.); float wisp=smoothstep(.25,1.1,texture2D(tD,vU).r); vec3 v=c.rgb*(.03+.04*wisp); v/=1.+4.*max(v.r,max(v.g,v.b)); gl_FragColor=vec4(v,c.a*.015)*m; }', { depthTest: false }); this.front.renderOrder = 8;
    this.group = new THREE.Group(); this.group.add(this.back, this.front); this.power = 0; this.burst = 0; this.acc = 0; this.H = new THREE.Matrix3();
  }
  tint(f, k = 1) { const c = new THREE.Color(); this.look.uA.value.lerp(c.set(f.hot), k); this.look.uB.value.lerp(c.set(f.color), k); this.look.uC.value.lerp(c.set(f.deep), k); this.flow = f.flow; }
  // Stand the sheet up at the fighter, facing the lens, and photograph the fighter onto it
  aim(at, lens, size = 1) {
    const c = this.centre = at.clone(), w = SHEET.w * size, h = SHEET.h * size; const d = new THREE.Vector3(lens.position.x - c.x, 0, lens.position.z - c.z); this.near = d.length(); d.normalize(); const yaw = Math.atan2(d.x, d.z);
    this.right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); this.low = c.clone().addScaledVector(this.right, -w / 2); this.low.y += SHEET.y * size; this.dim = [w, h]; this.group.position.set(c.x, c.y + SHEET.y * size + h / 2, c.z); this.group.rotation.y = yaw; this.back.scale.set(w, h, 1); this.front.scale.set(w, h, 1);
    // Burn behind the body, never through it: slide the sheet back along the line of sight, so it still lands on the same part of the picture
    const gap = 0.5 * size, far = (this.near + gap) / this.near; this.back.scale.multiplyScalar(far); this.back.position.set(0, (c.y + SHEET.y * size + h / 2 - lens.position.y) * (far - 1), -gap);
    const m = this.maskCam, n = 0.1, k = n / Math.max(this.near, 0.3), b = this.group.position.y - h / 2 - lens.position.y, q = this.right.dot(lens.position.clone().sub(c)); m.position.copy(lens.position); m.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); m.projectionMatrix.makePerspective((-w / 2 - q) * k, (w / 2 - q) * k, (b + h) * k, b * k, n, 40); m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.updateMatrixWorld(true);
  }
  // screen → sheet, for the heat shimmer
  project(lens) { const P = new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse), col = (v, w) => new THREE.Vector4(v.x, v.y, v.z, w).applyMatrix4(P), a = col(this.right.clone().multiplyScalar(this.dim[0]), 0), b = col(new THREE.Vector3(0, this.dim[1], 0), 0), o = col(this.low, 1); return this.H.set(a.x, b.x, o.x, a.y, b.y, o.y, a.w, b.w, o.w).invert(); }
  snap(r, scene) { [this.mask, this.maskWas] = [this.maskWas, this.mask]; const bg = scene.background, fog = scene.fog, au = r.shadowMap.autoUpdate; scene.background = null; scene.fog = null; scene.overrideMaterial = this.maskMat; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.mask); r.setClearColor(0, 0); r.clear(); r.render(scene, this.maskCam); scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; r.shadowMap.autoUpdate = au; }
  step(r, dt, t) {
    const f = this.flow, V = this.pVel.u, D = this.pDye.u; dt = Math.min(dt, 0.033); this.burst *= Math.exp(-dt * 3.2);
    V.tV.value = this.vel.r.texture; V.tD.value = this.dye.r.texture; V.tM.value = this.mask.texture; V.dt.value = dt; V.t.value = t; V.up.value = f.up; V.turb.value = f.turb; V.outw.value = f.out; V.swirl.value = f.swirl; V.pow1.value = this.power; V.burst.value = this.burst; this.pVel.to(r, this.vel.w); this.vel.flip();
    this.pDiv.u.tV.value = this.vel.r.texture; this.pDiv.to(r, this.div); this.pPrs.u.tB.value = this.div.texture; for (let i = 0; i < 12; i++) { this.pPrs.u.tP.value = this.prs.r.texture; this.pPrs.to(r, this.prs.w); this.prs.flip(); }
    this.pSub.u.tV.value = this.vel.r.texture; this.pSub.u.tP.value = this.prs.r.texture; this.pSub.to(r, this.vel.w); this.vel.flip();
    D.tV.value = this.vel.r.texture; D.tD.value = this.dye.r.texture; D.tM.value = this.mask.texture; D.tW.value = this.maskWas.texture; D.dt.value = dt; D.t.value = t; D.pow1.value = this.power; D.thick.value = f.thick; D.life.value = f.life; D.burst.value = this.burst; this.pDye.to(r, this.dye.w); this.dye.flip();
    this.look.tD.value = this.dye.r.texture; this.look.tV.value = this.vel.r.texture; this.look.t.value = t;
  }
  clear(r) { for (const k of [this.vel, this.prs, this.dye]) for (const q of [k.r, k.w]) { r.setRenderTarget(q); r.setClearColor(0, 0); r.clear(); } }
}

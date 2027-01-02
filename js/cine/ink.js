// How a drawn person is lit: one hard step from light to shadow, a hot edge, ink around every shape, and a face that is drawn fresh each frame.
import * as THREE from 'three';
import { shared } from './matter.js';

const C = (h) => ({ value: new THREE.Color(h) }), F = (v) => ({ value: v }), V2 = (a) => ({ value: new THREE.Vector2(...a) }), V3 = (a) => ({ value: new THREE.Vector3(...a) }), V4 = (a) => ({ value: new THREE.Vector4(...a) });

// Cloth and hair that hang free answer to wind and to the body underneath
const DRIFT = `uniform vec4 uSoft,uDeq; uniform vec3 uWind,uSwing; uniform float uGust,uTime;
  vec3 drift(vec3 rp,float t01,float kind){ float k=kind>1.5&&kind<2.5?t01*t01*.55:uSoft.z>0.?smoothstep(uSoft.x,uSoft.y,rp.y)*step(.01,t01):0.; if(k<=0.) return vec3(0.); float a=atan(rp.x,rp.z+.02), t=uTime*(2.4+uGust*4.), r=sin(a*2.+rp.y*7.+t)*.6+sin(a*3.-rp.y*11.+t*1.37)*.4; float amp=kind>1.5&&kind<2.5?.11:uSoft.z;
    return (normalize(vec3(rp.x,.0001,rp.z+.03))*(r*uGust*.5+uGust*.2)+uWind*(.6+.3*r)*(kind>1.5?.5:1.)+uSwing*(1.1+.3*r)+vec3(0.,uGust*.25*(.5+.5*r),0.))*k*amp; }`;
const HEAD = `attribute vec2 uv1; varying vec3 vCol; varying float vT,vKind,vLine; varying vec3 vRest; ${DRIFT}`;
const BODY = `vCol=color.rgb; vLine=uv1.x; vRest=position*uDeq.w+uDeq.xyz;
  #ifdef INK_FACE
  vT=0.; vKind=0.;
  #else
  vT=uv.x; vKind=floor(uv.y*8.+.5); transformed+=drift(vRest,uv.x,vKind);
  #endif`;

const LIGHT = `
  vec3 keyC=vec3(0.), edge=vec3(0.), pts=vec3(0.); float lit=0.; vec3 vp=-vViewPosition; IncidentLight dl; vec3 Nn=normalize(normal); vec3 Vv=normalize(vViewPosition);
  #if NUM_POINT_LIGHTS > 0
    PointLight pl;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { pl = pointLights[ i ]; getPointLightInfo( pl, vp, dl ); pts += dl.color*smoothstep(.28,.34,dot(Nn,dl.direction)); }
    #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
    SpotLight sl; float sh,nl;
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    SpotLightShadow ss;
    #endif
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { sl = spotLights[ i ]; getSpotLightInfo( sl, vp, dl ); sh = 1.; nl = dot(Nn,dl.direction);
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
      ss = spotLightShadows[ i ]; sh = ( dl.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], ss.shadowMapSize, ss.shadowIntensity, ss.shadowBias, ss.shadowRadius, vSpotLightCoord[ i ] ) : 1.; sh = smoothstep(.34,.60,sh);
      #endif
      #if UNROLLED_LOOP_INDEX == 0
      keyC = dl.color; nl += crease(vRest,vKind);
      #ifdef INK_FACE
      // the edge of the shadow goes around the cheek instead of down the middle, and only the fringe may throw a shadow on a face
      if(vUv.y>-.2){ nl+=.30+.13*sin(vUv.y*11.+.4); sh=mix(1.,sh,smoothstep(.46,.58,vUv.y)); }
      #endif
      lit = smoothstep(STEP-WIDE,STEP+WIDE,nl)*sh;
      #elif UNROLLED_LOOP_INDEX == 1
      edge += dl.color*smoothstep(.14,.20,nl)*sh*smoothstep(.46,.56,1.-dot(Nn,Vv));
      #endif
    }
    #pragma unroll_loop_end
  #endif`;
// what colour a shadow turns on each material: skin goes to rose, cloth to night, hair deeper into itself
const SHADE = `float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  // folds, the way they are drawn: a few long wedges that hang from where the cloth is held
  float crease(vec3 p,float k){ if(k<.5||k>1.5) return 0.; vec3 q=vec3(p.x*13.+p.y*2.5,p.y*2.6,p.z*13.); float a=n3(q), b=n3(q*vec3(2.1,1.5,2.1)+7.); return -1.15*smoothstep(.60,.78,a*.72+b*.28)+.12*(a-.5); }
  vec3 shadeOf(float k){ return k<.5?vec3(.66,.36,.34):k<1.5?vec3(.40,.37,.56):k<2.5?vec3(.42,.28,.40):k<3.5?vec3(.30,.32,.44):vec3(.34,.30,.44); }`;

const FACE_U = `uniform vec4 eA,eB,eC,eD; uniform vec3 iTop,iLow,iRim,lashC,browC,lipC; uniform vec4 bA; uniform vec4 mA; uniform float uBlinkL,uBlinkR,uSquint,uWide,uDown,uIn,uUpL,uUpR,uSmile,uOpen,uFrown,uPress,uPucker,uSneer,uMark,uAge; uniform vec2 uLook; uniform vec3 markC;
  float aa(float d){ return 1.-smoothstep(-1.,1.,d); }
  float stroke(float d,float w,float px){ return clamp((w-abs(d))/px+.5,0.,1.)*clamp(w/px*1.4,0.,1.); }
  float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){ vec2 ba=b-a; float h=clamp(dot(p-a,ba)/dot(ba,ba),0.,1.); return length(p-a-ba*h)-mix(r0,r1,h); }
  float fill(float d,float px){ return clamp(.5-d/px,0.,1.); }`;
// eA: eye centre x,y, half width, height. eB: lower lid depth, slant, lash weight, wing. eC: iris rx, ry, pupil, centre y. eD: lid flatness, crease, lower lash, highlight
// bA: brow height above the eye, slant, arch, thickness. mA: mouth height, half width, line weight, resting curve
const FACE = `
  vec2 fp=vec2(vUv.x-.5,vUv.y); if(fp.y>-.2){ float px=max(length(vec2(dFdx(fp.y),dFdy(fp.y))),length(vec2(dFdx(fp.x),dFdy(fp.x))))*.9+1e-5; vec3 skinC=col; vec3 deep=skinC*vec3(.62,.30,.28);
  for(int s=0;s<2;s++){ float sd=s==0?1.:-1.; float bl=s==0?uBlinkL:uBlinkR, up=s==0?uUpL:uUpR; vec2 q=vec2(fp.x*sd-eA.x,fp.y-eA.y); float ang=eB.y; q=vec2(q.x*cos(ang)+q.y*sin(ang),-q.x*sin(ang)+q.y*cos(ang));
    float x=q.x/eA.z, ax=min(abs(x),1.), cl=clamp(bl,0.,1.); float H=eA.w*(1.+.16*uWide), U=H*pow(max(0.,1.-pow(ax,eD.x)),.62)*(1.-.10*x), Lw=-eB.x*pow(max(0.,1.-ax*ax),.7)*(1.+.12*x);
    // the brow bears down on the lid; cheeks push up the lower one
    U=mix(U,min(U,H*(.60+.34*x)),clamp(uDown*.85-.1,0.,1.)*step(-1.,x)); U-=uSquint*H*.20*(1.-ax*ax); Lw+=uSquint*eB.x*.75*(1.-ax*ax)+uSmile*eB.x*.35*(1.-ax*ax); float shut=mix(-eB.x*.72*(1.-ax*ax),eB.x*.10*(1.-ax*ax),clamp(uSmile*1.4-.2,0.,1.)); U=max(mix(U,shut,cl),shut); Lw=mix(Lw,min(Lw,shut),cl);
    float in1=fill(q.y-U,px)*fill(Lw-q.y,px)*step(ax,.999);
    vec3 wh=mix(vec3(.96,.95,.97),vec3(.60,.60,.74),clamp((q.y-U+H*.26)/px+.5,0.,1.)); wh*=mix(.60,1.,litF);
    vec2 g=vec2(uLook.x*sd*eA.z*.95-.05*eA.z,eC.w+uLook.y*H*1.1), e=(q-g)/eC.xy; e/= (1.-.10*uWide); float r=length(e);
    vec3 ir=mix(iLow,iTop,smoothstep(-.55,.45,e.y)); ir=mix(ir,iLow*1.25,fill(length((e-vec2(0.,-.62))*vec2(1.,1.5))-.40,px/eC.x)*.75); ir=mix(ir,iRim,clamp((r-.80)/(px/eC.x)+.5,0.,1.)); ir=eC.z>.01?mix(ir,iRim*.45,fill(length(e*vec2(1.1,.92))-eC.z,px/eC.x)):mix(ir,vec3(1.1,.95,1.2),stroke(length(e)-.46,.085,px/eC.x)); ir*=mix(vec3(.62,.60,.74),vec3(1.),max(litF,step(e.y,.1)*.5));
    float hi=fill(length((e-vec2(-.34*sd,.42))*vec2(1.,.82))-eD.w,px/eC.x)+fill(length(e-vec2(.38*sd,-.46))-eD.w*.45,px/eC.x); ir=mix(ir,vec3(1.35),clamp(hi,0.,1.)); wh=mix(wh,ir,fill(r-1.,px/eC.x)); col=mix(col,wh,in1);
    // lashes: heavy above and heavier towards the outside, a flick past the corner, a hint below
    float ow=smoothstep(-1.05,1.,x), wg=x>1.?(x-1.)*eB.w*eA.z*1.3:0.; float lt=eB.z*(.40+.80*ow)*(1.-.45*cl)*(1.-smoothstep(1.,1.34,x))*smoothstep(-1.14,-.8,x); float ly=q.y-(x>1.?wg-.0*eA.z:U)-lt*.35; col=mix(col,lashC,stroke(ly,lt*.62,px)*step(-1.14,x)*step(x,1.34));
    col=mix(col,lashC,stroke(q.y-Lw,eD.z*smoothstep(-.35,.75,x)*(1.-smoothstep(.90,1.04,abs(x))),px)*step(abs(x),1.04)*(1.-.5*cl)); col=mix(col,deep,stroke(q.y-U-eD.y-.10*H*(1.-cl),.0022,px)*smoothstep(-.9,-.4,x)*(1.-smoothstep(.9,1.1,x))*.85);
    // tired or old: the line under the eye
    col=mix(col,deep,uAge*.8*stroke(q.y-Lw+.022-.010*(1.-ax*ax),.0016,px)*smoothstep(-.9,-.2,x)*(1.-smoothstep(.5,.95,x)));
    float bx=(fp.x*sd-eA.x)/(eA.z*1.12), by=eA.y+bA.x+up*.022-uDown*.030*(1.-.35*bx)+uIn*.022*(1.-bx)*.5+uWide*.012+uSneer*-.006; float bc=by+(bA.y+uDown*.085-uIn*.06)*bx*eA.z*2.+bA.z*(1.-bx*bx)*(1.+up*.6); float bt=bA.w*(1.-smoothstep(-.2,1.15,bx)*.86)*smoothstep(-1.12,-.86,bx); col=mix(col,browC*mix(.55,1.,litF),stroke(fp.y-bc,bt,px)*step(bx,1.15)*step(-1.12,bx)); }
  // nose: only the shadow under it and one line
  { vec2 n=vec2(abs(fp.x),fp.y); float d=seg(vec2(fp.x*uSide,fp.y),vec2(.016,.300),vec2(.021,.268),.0006,.0030); col=mix(col,deep,fill(d,px)*.9); d=seg(vec2(fp.x*uSide,fp.y),vec2(.021,.266),vec2(-.004,.258),.0028,.0008); col=mix(col,deep,fill(d,px)*.9); col=mix(col,deep,uSneer*.7*fill(seg(n,vec2(.040,.300),vec2(.058,.262),.0006,.0018),px)); }
  // mouth
  { float w=mA.y*(1.+.28*uSmile-.42*uPucker+.10*uOpen), x=(fp.x-.006*uSmile)/w, ax=min(abs(x),1.), cv=mA.w+.030*uSmile-.026*uFrown, m=mA.x+cv*(ax*ax-.35)+.0035*(1.-smoothstep(0.,.45,ax))*(1.-uOpen), op=max(0.,uOpen)*.088*(1.-.45*uPucker), b=m-op*pow(max(0.,1.-ax*ax),.62); float a1=fill(fp.y-m,px)*fill(b-fp.y,px)*step(.004,op)*step(ax,.999);
    vec3 in2=mix(vec3(.30,.06,.07),vec3(.78,.28,.27),fill(length((fp-vec2(0.,b+op*.06))/vec2(w*.62,op*.46+1e-4))-1.,px/w)); in2=mix(in2,vec3(.96,.95,.95),fill(m-.016*smoothstep(.02,.06,op)*(1.-ax*ax*.5)-fp.y,px)*smoothstep(.012,.03,op)); col=mix(col,in2*mix(.62,1.,litF),a1); float lw=mA.z*(1.-.72*ax*ax)*(1.+.35*uPress);
    col=mix(col,lipC,stroke(fp.y-m,lw,px)*step(abs(x),1.)); col=mix(col,lipC,stroke(fp.y-b,lw*.75,px)*step(.004,op)*step(abs(x),1.)); col=mix(col,deep,.75*stroke(fp.y-b+.026+.010*ax*ax,.0020,px)*(1.-smoothstep(.25,.42,ax))); col=mix(col,lipC,fill(length(vec2(abs(fp.x)-w,fp.y-(mA.x+cv*.65)))-.0036*(.4+uSmile+uFrown*.6),px)); }
  // cheeks that have seen something
  col=mix(col,deep,uAge*.75*fill(seg(vec2(abs(fp.x),fp.y),vec2(.066,.262),vec2(.098,.168),.0004,.0019),px));
  MARK
  }`;
const MARKS = {
  plaster: `{ vec2 q=fp-vec2(.0,.335); q=vec2(q.x*.995+q.y*.09,q.y*.995-q.x*.09); float d=max(abs(q.x)-.105,abs(q.y)-.021); col=mix(col,vec3(.93,.87,.78)*mix(vec3(.60,.52,.62),vec3(1.),litF),fill(d,px)); col=mix(col,deep*.8,stroke(d,.0018,px)); col=mix(col,vec3(.80,.70,.60)*mix(.6,1.,litF),fill(max(abs(q.x)-.030,abs(q.y)-.021),px)*.6); d=seg(fp,vec2(-.245,.235),vec2(-.17,.262),.0008,.0034); col=mix(col,markC,fill(d,px)); d=seg(fp,vec2(-.232,.215),vec2(-.165,.232),.0006,.0030); col=mix(col,markC,fill(d,px)); }`,
  mole: `col=mix(col,markC,fill(length(fp-vec2(.072,.118))-.0052,px));`,
  freckles: `for(int i=0;i<5;i++){ float k=float(i); vec2 o=vec2(.085+.030*k-.0*k,.262+.012*sin(k*2.4)); col=mix(col,markC,.75*fill(length(vec2(abs(fp.x),fp.y)-o)-.0046,px)); } col=mix(col,vec3(.93,.87,.78)*mix(vec3(.60,.52,.62),vec3(1.),litF),fill(max(abs(dot(fp-vec2(.205,.205),vec2(.80,.60)))-.046,abs(dot(fp-vec2(.205,.205),vec2(-.60,.80)))-.015),px));`,
  seal: `col=mix(col,markC,fill(length((fp-vec2(0.,.640))*vec2(1.,.82))-.017,px)); col=mix(col,deep,.7*stroke(fp.y-.700-.10*fp.x*fp.x,.0016,px)*(1.-smoothstep(.08,.16,abs(fp.x)))); col=mix(col,deep,.55*stroke(fp.y-.735-.10*fp.x*fp.x,.0015,px)*(1.-smoothstep(.06,.13,abs(fp.x))));`,
  eclipse: `{ float r=length(fp-vec2(0.,.655)); col=mix(col,markC*1.5,stroke(r-.036,.0042,px)); col=mix(col,vec3(.03,.01,.05),fill(r-.026,px)); col=mix(col,markC*1.5,fill(seg(fp,vec2(0.,.604),vec2(0.,.560),.0040,.0006),px)); vec2 e=vec2(abs(fp.x),fp.y); col=mix(col,markC*1.3,fill(seg(e,vec2(.150,.335),vec2(.150,.275),.0038,.0006),px)); }`,
  none: '',
};

function patch(m, key, u, vertex, fragment, extra = '') {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uAura: shared.uAura, uAuraPow: shared.uAuraPow }, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex.begin || ''}`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${BODY}\n${vertex.end || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCol,vRest; varying float vT,vKind,vLine; uniform vec3 uAura; uniform float uAuraPow; ${SHADE}\n${extra}`);
    fragment(s);
  };
  m.customProgramCacheKey = () => 'ink' + key; return m;
}

export function ink({ deq, soft, face, step = 0.06, wide = 0.018 } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }); const u = { uDeq: { value: deq }, uSide: F(1), ...(soft || still) };
  let mark = '';
  if (face) { const f = face; mark = MARKS[f.mark || 'none']; Object.assign(u, { eA: V4(f.eye), eB: V4(f.lid), eC: V4(f.iris), eD: V4(f.fine), iTop: C(f.top), iLow: C(f.low), iRim: C(f.rim), lashC: C(f.lash), browC: C(f.brow), lipC: C(f.lip || '#6a2420'), bA: V4(f.brows), mA: V4(f.mouth), markC: C(f.markC || '#a8452e'), uAge: F(f.age || 0), uMark: F(0), uLook: V2([0, 0]) }); for (const k of ['BlinkL', 'BlinkR', 'Squint', 'Wide', 'Down', 'In', 'UpL', 'UpR', 'Smile', 'Open', 'Frown', 'Press', 'Pucker', 'Sneer']) u['u' + k] = F(0); }
  m.userData.u = u; if (face) m.defines = { USE_UV: '', INK_FACE: '' };
  return patch(m, face ? 'face' + (face.mark || '') : 'body', u, face ? { begin: 'float jaw=max(0.,uOpen)*smoothstep(.20,.06,uv.y)*step(0.,uv.y)*.045; transformed.y-=jaw*.25/uDeq.w;' } : {}, (s) => {
    if (face) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uOpen;');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', LIGHT.replaceAll('STEP', step.toFixed(3)).replaceAll('WIDE', wide.toFixed(3))).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <opaque_fragment>', `float litF=lit; vec3 col=vCol; ${face ? FACE.replace('MARK', mark) : ''}
        vec3 K=keyC*(RECIPROCAL_PI*.52); { float kl=max(K.r,max(K.g,K.b)); K*=1./(1.+max(0.,kl-.62)*1.05); } vec3 am=vec3(.05,.065,.11)*.9*mix(.16,1.,smoothstep(.02,.45,max(K.r,max(K.g,K.b))))+uAura*uAuraPow*.10; vec3 sc=shadeOf(vKind); float hot=0.;
        if(vKind>1.5&&vKind<2.5){ float ny=Nn.y+.10*sin(vT*9.+vRest.x*60.); hot=smoothstep(.50,.53,ny)*(1.-smoothstep(.66,.69,ny))*smoothstep(.05,.12,vT)*(1.-smoothstep(.55,.6,vT)); } else if(vKind>2.5&&vKind<3.5){ float r=dot(reflect(-Vv,Nn),normalize(vec3(-.4,.7,.6))); hot=smoothstep(.72,.75,r)*1.6+.5*smoothstep(.1,.13,r)*(1.-smoothstep(.3,.33,r)); } else if(vKind>3.5&&vKind<4.5){ float r=dot(Nn,normalize(vec3(-.45,.75,.5))); hot=smoothstep(.93,.94,r)*.35; }
        outgoingLight=col*(K*mix(sc,vec3(1.),lit)+am*3.)+col*hot*K*(.25+.75*lit)*.8+mix(col,vec3(1.),.30)*edge*RECIPROCAL_PI*.38+col*pts*RECIPROCAL_PI*.30;
        float fr=1.-saturate(dot(Nn,Vv)); outgoingLight+=uAura*uAuraPow*smoothstep(.62,.68,fr)*(.5+.5*Nn.y)*.9; if(vKind>4.5) outgoingLight=vCol*3.; outgoingLight=clamp(outgoingLight,vec3(0.),vec3(3.2));
        #include <opaque_fragment>`);
  }, face ? FACE_U + ' uniform float uSide;' : '');
}
const still = { uSoft: { value: new THREE.Vector4() }, uWind: { value: new THREE.Vector3() }, uSwing: { value: new THREE.Vector3() }, uGust: { value: 0 } };

// The line: the same shape again, a little larger, inside out. Thicker up close than far away, but never by as much as perspective says
export const pen = { value: 1 };
export function outline({ deq, soft, face } = {}) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }); m.userData.u = {}; if (face) m.defines = { INK_FACE: '' };
  const u = { uDeq: { value: deq }, uPen: pen, ...(soft || still) }; if (face) u.uOpen = face;
  return patch(m, 'pen' + (face ? 'f' : ''), u, { begin: face ? 'float jaw=max(0.,uOpen)*smoothstep(.20,.06,uv.y)*step(0.,uv.y)*.045; transformed.y-=jaw*.25/uDeq.w;' : '', end: '' }, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uPen;${face ? 'uniform float uOpen;' : ''}`).replace('#include <project_vertex>', `#include <project_vertex>\n{ vec3 penN=normalize(normalMatrix*objectNormal); float d=-mvPosition.z; float w=.0011*uPen*pow(max(d,.3),.62)*uv1.x; mvPosition.xyz+=penN*w; mvPosition.z-=.0015*d*.2; gl_Position=projectionMatrix*mvPosition; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(vLine<.02) discard; outgoingLight=vCol*vec3(.055,.035,.05)+vec3(.006,.004,.010)+uAura*uAuraPow*.012;\n#include <opaque_fragment>');
  });
}
export const inkDepth = (src) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); return m; };

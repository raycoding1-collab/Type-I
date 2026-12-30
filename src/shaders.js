// GLSL shared by both scenes.

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+17.1;a*=.5;}return s;}
`;

// Optical depth toward the sun through an exponential atmosphere, in units of
// the vertical optical depth (Schüler's approximation of the Chapman function).
export const CHAPMAN = /* glsl */`
float chap(float X,float h,float mu){
  float c=sqrt(X+max(h,0.)),e=exp(-max(h,0.));
  if(mu>=0.)return c/(c*mu+1.)*e;
  float x0=sqrt(max(1.-mu*mu,0.))*(X+h);
  return 2.*sqrt(x0)*exp(min(X-x0,60.))-c/(1.-c*mu)*e;
}`;

// Everything in space is lit the same way: one sun, the planet's shadow with a
// reddened edge, and blue light coming back up off the day side.
export const SPACE_LIT = /* glsl */`
uniform vec3 S;
float shade(vec3 P,out float edge){
  float b=dot(P,S),d=length(P-b*S);
  edge=b>0.?1.:smoothstep(100.,103.5,d);
  return b>0.?1.:smoothstep(99.7,101.4,d);
}
vec3 lit(vec3 alb,vec3 N,vec3 V,vec3 P,float ro,float metal){
  float e,sh=shade(P,e);
  vec3 sun=mix(vec3(1.,.36,.13),vec3(1.,.97,.93),e)*sh*3.6;
  vec3 H=normalize(S+V);float nl=max(dot(N,S),0.),nh=max(dot(N,H),0.),nv=max(dot(N,V),.04),vh=max(dot(V,H),0.);
  float a=ro*ro,a2=a*a,D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)),k=a*.5;
  float G=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
  vec3 F0=mix(vec3(.04),alb,metal),F=F0+(1.-F0)*pow(1.-vh,5.);
  vec3 c=sun*nl*(alb*(1.-metal)/3.1416+min(D*G,12.)*F);
  float r=length(P);vec3 U=P/r;
  float day=smoothstep(-.25,.7,dot(U,S))*(1e4/(r*r));
  c+=vec3(.42,.60,.86)*day*.55*(.5-.5*dot(N,U))*mix(alb,F0,metal*.6);
  c+=alb*vec3(.006,.008,.012);
  return c;
}`;

// Real units (km). One pass of single scattering plus a cheap stand-in for the rest.
export const SKY = /* glsl */`
const float RE=6371.,HR=8.,HM=1.3;
const vec3 TR=vec3(.046,.108,.262),TO=vec3(.018,.030,.0025);const float TM=.030;
vec3 sunTrans(float h,float mu){
  return exp(-(TR+TO)*chap(RE/HR,h/HR,mu)-TM*chap(RE/HM,h/HM,mu));
}
vec3 skyScatter(vec3 rd,vec3 s){
  rd.y=max(rd.y,-.02);
  float r0=RE+.35,b=r0*rd.y,t1=-b+sqrt(b*b-r0*r0+(RE+72.)*(RE+72.));
  float mu=dot(rd,s),oR=0.,oM=0.,p=0.;vec3 LR=vec3(0),LM=vec3(0),MS=vec3(0);
  for(int i=0;i<28;i++){
    float u=(float(i)+1.)/28.,t=t1*u*u*u,dt=t-p,tm=(t+p)*.5;p=t;
    vec3 q=vec3(rd.x*tm,r0+rd.y*tm,rd.z*tm);float r=length(q),h=max(r-RE,0.),ms=dot(q,s)/r;
    float dR=exp(-h/HR)*dt/HR,dM=exp(-h/HM)*dt/HM;
    vec3 Tv=exp(-(TR+TO)*(oR+dR*.5)-TM*(oM+dM*.5)),T=Tv*sunTrans(h,ms);
    LR+=T*dR;LM+=T*dM;
    MS+=Tv*(TR*dR+TM*dM)*exp(-abs(h-6.)/30.)*vec3(.055,.072,.100)*smoothstep(-.19,.28,ms)*(.35+.65*smoothstep(-.05,.5,ms));
    oR+=dR;oM+=dM;
  }
  float g=.78,hg=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5));
  return (LR*TR*.0597*(1.+mu*mu)+LM*TM*(hg*.9+.012)+MS)*22.+vec3(.0050,.0085,.0170)*(1.-.45*max(rd.y,0.));
}`;

export const QUAD_VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

// Last step for every frame: filmic curve, a little grading, vignette, dither.
export const FINISH = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1 }, uFade: { value: 0 }, uFadeCol: { value: null }, uT: { value: 0 }, uVig: { value: .3 } },
  vertexShader: QUAD_VS,
  fragmentShader: NOISE + /* glsl */`
  uniform sampler2D tDiffuse;uniform float uExposure,uFade,uT,uVig;uniform vec3 uFadeCol;varying vec2 vUv;
  vec3 aces(vec3 v){
    v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;
    v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
    return mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v;
  }
  void main(){
    vec3 c=texture2D(tDiffuse,vUv).rgb*uExposure;
    c=mix(c,uFadeCol,uFade*uFade*(3.-2.*uFade));
    vec2 q=vUv-.5;c*=1.-uVig*smoothstep(.25,.95,length(q)*1.25);
    c=clamp(aces(c*1.45),0.,1.);
    c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
    c+=(h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/160.;
    gl_FragColor=vec4(c,1.);
  }`,
};

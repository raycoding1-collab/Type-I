// What every surface in the hall shares: the clock, the colour of the aura, and how soft a shadow falls.
import * as THREE from 'three';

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

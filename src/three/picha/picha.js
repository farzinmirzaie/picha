// @ts-nocheck
/**
 * Picha herself: skin, coat, skeleton, muscles, physics and temperament.
 *
 * STANDALONE on purpose. This module knows nothing about the page, the camera
 * controls or the scenery. It hands back a THREE.Group plus a small interface
 * (see picha.d.ts), so any scene can host her: src/three/stage.js is one.
 *
 * Units: 1 = 10 cm. She faces +z, her left is +x, the floor is y = 0.
 */
import { Touch } from './touch.js';
import * as THREE from 'three';
import * as S from './sculpt.js';
import * as Gr from './growth.js';
import { unpackBody, unpackBust } from './assets.js';
import { PAD_VS, PAD_FS } from './pads.js';
import { FIRST, carry, gaitOf } from './gait.js';
import { Life, Purr, addPoses, route, wrap, stageOf, staged } from './life.js';
import { Feet, FT } from './feet.js';
import { Idle } from './idle.js';
import { Feel } from './feel.js';
import { degree, gather, settle, toward } from './relax.js';
import { Strands, cut } from './strands.js';

export async function createPicha({
  assets,
  strands = 160000,
  lowDetail = false,
  reducedMotion = false,
  measurements = {},
  signal,
  onStage = () => {},
  onSay = () => {},
  onPose = () => {},
}) {
  const small = lowDetail,
    COUNT = strands,
    reduce = reducedMotion;
  // let the page paint between the heavy steps
  const stage = async (k) => {
    onStage(k);
    await new Promise((r) => setTimeout(r, 16));
    since = performance.now();
  };
  // Dressing her takes seconds on a phone. Never hold the page for longer than a frame or so: wait here between slices.
  let since = 0;
  const breathe = async () => {
    if (performance.now() - since < 12) return;
    await new Promise((r) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        r();
      };
      port2.postMessage(0);
    });
    signal?.throwIfAborted();
    since = performance.now();
  };
  const D = unpackBody(assets.body, assets.pads),
    BUST = unpackBust(assets.bust);

  const tex = (i) => {
    const t = new THREE.Texture(i);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const faceI = assets.face,
    faceT = tex(faceI),
    irisT = tex(assets.iris);
  irisT.wrapS = THREE.RepeatWrapping;
  irisT.generateMipmaps = false;
  irisT.minFilter = THREE.LinearFilter;
  const FB = [-0.8, 2.0, 1.6, 1.5],
    fpx = (() => {
      const c = document.createElement('canvas');
      c.width = faceI.width;
      c.height = faceI.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(faceI, 0, 0);
      return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
    })();
  const lin = (v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    },
    faceAt = (x, y) => {
      const i = Math.min(fpx.w - 1, Math.max(0, (((x - FB[0]) / FB[2]) * fpx.w) | 0)),
        j = Math.min(fpx.h - 1, Math.max(0, ((1 - (y - FB[1]) / FB[3]) * fpx.h) | 0)),
        k = (j * fpx.w + i) * 4,
        d = fpx.d;
      return [lin(d[k]), lin(d[k + 1]), lin(d[k + 2]), d[k + 3] / 255];
    };
  const bustT = tex(assets.bustMap),
    lidT = tex(assets.lids);
  const BU = BUST.mesh;
  // Her two sides are one side: the better half of the photographed head, cut along the midline and mirrored.
  const MID = (y) => 0.01 * (1 - Math.min(1, Math.max(0, (y - 2.42) / 0.14)));
  {
    const { n, P, N, C, I } = BU,
      p = [],
      nn = [],
      c = [],
      ix = [],
      map = new Int32Array(n).fill(-1),
      cut = new Map();
    for (let i = 0; i < n; i++) P[i * 3] += MID(P[i * 3 + 1]);
    const put = (a, b, f) => {
      for (let k = 0; k < 3; k++) {
        p.push(P[a * 3 + k] * (1 - f) + P[b * 3 + k] * f);
        nn.push(N ? N[a * 3 + k] * (1 - f) + N[b * 3 + k] * f : 0);
      }
      for (let k = 0; k < 4; k++) c.push(C[a * 4 + k] * (1 - f) + C[b * 4 + k] * f);
      return p.length / 3 - 1;
    };
    const V = (i) => (map[i] < 0 ? (map[i] = put(i, i, 0)) : map[i]),
      X = (a, b) => {
        if (a > b) [a, b] = [b, a];
        const k = a * n + b;
        let v = cut.get(k);
        if (v === undefined) {
          const xa = P[a * 3],
            xb = P[b * 3];
          v = put(a, b, xa / (xa - xb));
          p[v * 3] = 0;
          cut.set(k, v);
        }
        return v;
      };
    for (let i = 0; i < I.length; i += 3) {
      const o = [];
      for (let k = 0; k < 3; k++) {
        const a = I[i + k],
          b = I[i + ((k + 1) % 3)],
          ia = P[a * 3] >= 0,
          ib = P[b * 3] >= 0;
        if (ia) o.push(V(a));
        if (ia !== ib) o.push(X(a, b));
      }
      for (let k = 2; k < o.length; k++) ix.push(o[0], o[k - 1], o[k]);
    }
    const h = p.length / 3,
      m = [];
    for (let i = 0; i < h; i++) {
      if (p[i * 3] === 0) {
        m.push(i);
        continue;
      }
      m.push(p.length / 3);
      p.push(-p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      nn.push(-nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
      c.push(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3]);
    }
    const H = ix.length;
    for (let i = 0; i < H; i += 3) ix.push(m[ix[i]], m[ix[i + 2]], m[ix[i + 1]]);
    BU.n = p.length / 3;
    BU.P = Float32Array.from(p);
    BU.N = Float32Array.from(nn);
    BU.C = Float32Array.from(c);
    BU.I = Uint32Array.from(ix);
    BUST.eyes[0] = [-BUST.eyes[1][0], BUST.eyes[1][1], BUST.eyes[1][2]];
  }
  const buv = (x, y, z) => {
    x = Math.abs(x);
    x *= 1 - 0.17 * Math.exp(-(((y - 2.385) / 0.062) ** 4) - (x / 0.12) ** 4);
    x -= MID(y);
    const [a, b, c] = BUST.off,
      X = (x - a) / BUST.K,
      Y = (y - b) / BUST.K,
      Z = (z - c) / BUST.K,
      m = 1 / (1 - Z * BUST.P);
    return [(BUST.CX + BUST.S * X * m) / BUST.W, 1 - (BUST.CY - BUST.S * Y * m) / BUST.H];
  };
  const { ss, mix, clamp, EYE, NOSE } = S,
    V = THREE.Vector3;
  let seed = 7;
  const R = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const KEY = norm([-0.55, 0.8, 0.62]);
  const NB = S.BONES.length,
    NM = S.MUSCLES.length;
  const sh = new THREE.WebGLRenderTarget(1024, 1024);
  sh.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.FloatType);
  const sc = new THREE.OrthographicCamera(-4.4, 4.4, 4.4, -4.4, 0.1, 17);
  sc.position.set(KEY[0] * 8, KEY[1] * 8 + 1.4, KEY[2] * 8 - 0.6);
  sc.lookAt(0, 1.4, -0.6);
  sc.updateMatrixWorld();
  const TW = NB * 3 + Math.ceil((NM + 1) / 4),
    BT = new Float32Array(TW * 8),
    bTex = new THREE.DataTexture(BT, TW, 2, THREE.RGBAFormat, THREE.FloatType);
  // the opening of her eye, 1 on its edge: pointed low toward the nose, the upper lid flatter than the lower one
  const EYL = `float eyl(vec2 g){float t=clamp(-g.x/.85,0.,1.3),u=clamp(g.x/.8,0.,1.);g.y*=1.+.13*t*t*t+.12*u*u*u;if(g.y>0.)g.y*=1.02+.05*t;return length(g/vec2(g.x<0.?.83:.79,.645));}`,
    eyl = (x, y) => {
      const t = clamp(-x / 0.85, 0, 1.3),
        u = clamp(x / 0.8);
      y *= (1 + 0.13 * t ** 3 + 0.12 * u ** 3) * (y > 0 ? 1.02 + 0.05 * t : 1);
      return Math.hypot(x / (x < 0 ? 0.83 : 0.79), y / 0.645);
    };
  // eyes screwed up tight: a short dark crease, thick at its inner end, a fold above and below it, and wrinkles running back from the nose
  const SQZ = `if(uSqz>.01){float k=uSqz,cx=smoothstep(-1.0,-.72,g.x)*smoothstep(.45,-.1,g.x),cy=g.y+.10+.06*g.x;
   o=mix(o,vec3(.10,.05,.045),k*cx*exp(-pow(cy/mix(.25,.12,smoothstep(-.8,.3,g.x)),2.)));
   o*=1.-k*.24*(smoothstep(-1.2,-.7,g.x)*smoothstep(1.1,.5,g.x)*(exp(-pow((cy-.30-.10*g.x)/.10,2.))+exp(-pow((cy+.30+.12*g.x)/.08,2.))));
   vec2 n=vec2(abs(P.x-498.),P.y-712.);float f=(n.y+.10*n.x+.0016*n.x*n.x)/17.;o*=1.-k*.36*smoothstep(26.,42.,n.x)*smoothstep(150.,70.,n.x)*smoothstep(-2.6,-1.6,f)*smoothstep(2.4,1.4,f)*pow(.5+.5*cos(f*6.283),3.);}`;
  const EBT =
    EYL +
    `uniform sampler2D uBust,uLidT;uniform float uLid;uniform vec4 uSq;\n#define uSqz uSq.x\nvec3 face(vec2 uv){vec3 o=texture2D(uBust,uv).rgb;{float d=dot(o-texture2D(uBust,uv,3.6).rgb,vec3(.3,.6,.1));o*=1.+clamp(d*1.2,-.28,.10);vec2 p=vec2(abs(uv.x*1019.-500.),(1.-uv.y)*1359.)-vec2(66.,650.),e=vec2(-17.,62.);float t=clamp(dot(p,e)/dot(e,e),0.,1.);o*=1.-vec3(.42,.47,.47)*exp(-dot(p-e*t,p-e*t)/mix(70.,30.,t))*(1.-t*.75);}// tear line, dark at the inner corner
   if(uLid>.985)return o;vec2 P=vec2(uv.x*1019.,(1.-uv.y)*1359.);vec2 q=(P-vec2(250.,520.))/vec2(500.,240.);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return o;
   float cd=1.-uLid;vec3 c=mix(texture2D(uLidT,vec2(q.x,1.-min(q.y,.996)*.5)).rgb,texture2D(uLidT,vec2(q.x,.498-q.y*.496)).rgb,smoothstep(.62,1.,cd));o=mix(o,c,smoothstep(.08,.30,cd)*smoothstep(26.,50.,abs(P.x-496.))*smoothstep(0.,.10,min(q.x,1.-q.x))*smoothstep(0.,.14,min(q.y,1.-q.y)));float sd=1.;vec2 p=(P-(sd<0.?vec2(391.,622.):vec2(611.,619.)))/60.3;p=vec2(p.x*sd,-p.y);vec2 g=mat2(.874,-.486,.486,.874)*p;float a=clamp(g.x/.788,-1.,1.),ar=sqrt(1.-a*a),up=min(ar*.634,ar*mix(mix(-.30,-.10,uSqz),.634,uLid)-(a*1.85-.44)*ar*uLid*(1.-uLid)),w=.030+.022*(1.-a*a);
   float t=smoothstep(1.02,.55,abs(g.x/.80))*smoothstep(0.,.3,cd)*mix(.8,1.,smoothstep(1.,.72,cd));o=mix(o,vec3(.17,.095,.085),exp(-pow((g.y-up)/w,2.))*t*.85);o*=1.-.16*t*exp(-pow((g.y-up-.02)/.16,2.));${SQZ}return o;}`;
  const U = {
    uSoft: { value: 0 },
    uRo: { value: new THREE.Vector4() },
    uT: { value: 0 },
    uBT: { value: bTex },
    uMu: { value: BT.subarray(NB * 12, TW * 4) },
    uHi: { value: -1 },
    uPick: { value: 0 },
    uKey: { value: new V(...KEY) },
    uUn: { value: 0 },
    /** the height of what she is standing on: her fur lies on it */
    uGY: { value: 0 },
    uSkin: { value: 0 },
    uSel: { value: -1 },
    uFade: { value: 0 },
    uFace: { value: faceT },
    uCoat: { value: 1 },
    uJaw: { value: 0 },
    uJH: { value: new V() },
    uLid: { value: 1 },
    uLidT: { value: lidT },
    uSq: { value: new THREE.Vector4() },
    uKC: { value: new V(1, 1, 1) },
    uAC: { value: new V(1, 1, 1) },
    uEve: { value: 0 },
    /** light thrown back up by what she is standing on */
    uBo: { value: new V() },
    uPet: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPetD: { value: new V() },
    uEar: { value: new THREE.Vector4() },
    /** left and right ear: how far each is turned outwards, and on to the back */
    uEt: { value: new THREE.Vector2() },
    uBust: { value: bustT },
    uSh: { value: sh.depthTexture },
    uSM: { value: new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse) },
  };
  const JA = 0.93,
    JH = [2.34, 0.16],
    LX = 0.242; // swing of the jaw wide open, its hinge (up, forward) and the corner of her mouth (sideways)
  // her jaw: skin, fur and the inside of the mouth all swing round the same hinge (uJH: up, forward, corner sideways).
  // q: share of the swing, lift, how near the lips, how much of the share belongs to the gap. A small gap opens in front first, the corners follow
  const JAW = `uniform float uJaw;uniform vec3 uJH;
  vec3 jawR(vec3 v,float k){float a=uJaw*${JA}*k,c=cos(a),s=sin(a);return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);}
  float jawS(){return mix(.42,1.,smoothstep(0.,.62,uJaw));}
  float jawK(vec3 p,vec4 q){float s=abs(p.x)/uJH.z,c=jawS();return q.x-q.w*(1.-sqrt(max(0.,1.-s*s/(c*c))/max(.004,1.-s*s)));}
  // the corners of her mouth are drawn back into the cheeks. xyz: what it does to a surface, w: how far
  vec4 jawC(vec3 p){vec2 d=(vec2(abs(p.x),p.y)-vec2(uJH.z,uJH.x-uJH.z*.36))/uJH.z;float w=.85*uJH.z*uJaw*exp(-1.7*dot(d,d))*smoothstep(0.,.3,p.z-uJH.y);return vec4(-3.4*w*d/uJH.z*vec2(sign(p.x),1.),0.,w);}
  vec3 jawN(vec3 p,vec3 n,float k){return uJaw<.002?n:jawR(n+jawC(p).xyz*n.z,k);}
  vec3 jawP(vec3 p,float k,float up){if(uJaw<.002)return p;vec3 h=vec3(0.,uJH.xy);float s=p.x/uJH.z/jawS();up*=min(1.,1.6*sqrt(max(0.,1.-s*s)));{vec2 b=vec2((abs(p.x)/uJH.z-.7)/.21,(p.y-uJH.x+.09)/.13);p.x*=1.+.17*uJaw*exp(-dot(b,b))*smoothstep(.1,.35,p.z-uJH.y);}p.z-=jawC(p).w*mix(1.,.3,smoothstep(.45,.85,k))+.045*uJaw*k*k*exp(-p.x*p.x*250.)*smoothstep(-.2,0.,p.y-uJH.x+.13);return h+jawR(p-h,k)+vec3(0.,up*min(1.,uJaw*(up<0.?14.:3.)),0.);}
  `;
  const SKIN =
    JAW +
    `uniform float uT;uniform highp sampler2D uBT;
  float mus(float f){int i=int(f+.5);return texelFetch(uBT,ivec2(${NB * 3}+i/4,0),0)[i%4];}
  attribute vec4 si,sw,mu;
  mat4 skM(){vec4 a=vec4(0.),b=a,c=a;for(int k=0;k<4;k++){int i=int(si[k]+.5)*3;a+=texelFetch(uBT,ivec2(i,0),0)*sw[k];b+=texelFetch(uBT,ivec2(i+1,0),0)*sw[k];c+=texelFetch(uBT,ivec2(i+2,0),0)*sw[k];}return transpose(mat4(a,b,c,vec4(0,0,0,1)));}
  uniform vec4 uEar;
  vec3 jig(vec3 q){return texelFetch(uBT,ivec2(${NB * 3},1),0).xyz*smoothstep(1.85,1.45,q.y)*smoothstep(-1.35,-.8,q.z)*smoothstep(.55,.05,q.z)*smoothstep(.46,.26,abs(q.x));}
  uniform vec4 uSq;uniform vec2 uEt;float eF=0.,eT=0.;vec3 eK=vec3(0.,1.,0.);
  // how far this ear is turned about its own length: the foot of the ear stays where it is, the shell above it turns
  void earW(vec3 p){float s=sign(p.x);eT=s>0.?uEt.x:uEt.y;if(eT==0.)return;eK=vec3(.31*s,.92,.21)*1.0095;vec3 q=p-vec3(s*.40,3.46,1.72);float h=dot(q,eK),r=length(q-eK*h);eT*=s*smoothstep(-.10,.20,h)*smoothstep(.40,.26,r)*smoothstep(.03,.16,abs(p.x));}
  vec3 earT(vec3 q){if(eT==0.)return q;float c=cos(eT),s=sin(eT);return q*c+cross(eK,q)*s+eK*dot(eK,q)*(1.-c);}
  vec2 earA(vec3 p){earW(p);float m=smoothstep(2.82,3.02,p.y-.62+abs(p.x)*.12)*smoothstep(.03,.24,abs(p.x));eF=uSq.y*.22*m*sign(p.x);return (p.x>0.?uEar.xy:uEar.zw)*m;}
  vec3 earR(vec3 q,vec2 a){q=earT(q);q.yz=mat2(cos(a.x),sin(a.x),-sin(a.x),cos(a.x))*q.yz;q.xz=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*q.xz;q.xy=mat2(cos(eF),-sin(eF),sin(eF),cos(eF))*q.xy;float b=abs(eF)*2.;q.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*q.yz;return q;}
  vec2 earN(vec3 p){vec2 a=earA(p);float m=max(smoothstep(3.55,3.72,p.y),smoothstep(1.98,1.84,p.z));eF*=m;return a*m;}
  vec3 sqP(vec3 p){if(uSq.x<.01)return p;vec3 h=p-vec3(0.,.62,1.55);vec2 q=vec2(abs(h.x)-.21,h.y-2.50)/vec2(.13,.075),b=vec2(abs(h.x)-.19,h.y-2.77)/vec2(.14,.07);float f=uSq.x*smoothstep(.35,.6,h.z),c=f*exp(-dot(q,q)),d=f*exp(-dot(b,b));return p+vec3(0.,.050*c-.028*d,.040*c+.016*d);}
  vec3 earP(vec3 p){p=sqP(p);vec2 a=earA(p);vec3 c=vec3(sign(p.x)*.40,3.46,1.72);return c+earR(p-c,a);}
  // the throat and the coat of her neck give way under the chin, wherever head and neck are: worked out from where the jaw really is. in_: hair caught inside the mouth
  vec3 jawB(vec3 p,out float in_){in_=0.;if(uJaw<.002)return p;mat4 H;for(int k=0;k<3;k++)H[k]=texelFetch(uBT,ivec2(${S.ID.head * 3}+k,0),0);vec3 T=vec3(H[0].w,H[1].w,H[2].w),q=(p-T)*transpose(mat3(H[0].xyz,H[1].xyz,H[2].xyz)),h=q-vec3(0.,uJH.xy);if(abs(h.x)>.6)return p;float t=atan(h.y,h.z),r=length(h.yz),e=smoothstep(2.2,1.5,t),x=t+mix(1.05,.68,smoothstep(.1,.5,uJaw))+uJaw*${JA};in_=smoothstep(-1.3,-1.,t)*e*smoothstep(.78,.6,r)*smoothstep(.45,.35,abs(h.x))*smoothstep(0.,.1,uJaw);in_=max(in_,e*smoothstep(1.,.75,r)*smoothstep(0.,.3,x)*smoothstep(.45,.3,abs(h.x))*smoothstep(.1,.5,uJaw));
   e*=smoothstep(.58,.28,abs(h.x));q.yz=uJH.xy+h.yz*(1.-min(1.,mix(uJaw,uJaw*16.,smoothstep(-.1,.2,x)))*e*smoothstep(-1.,.1,x)*smoothstep(1.3,.75,r)*(1.-min(1.,mix(.5,.25,smoothstep(0.,.3,x))/r)));
   q=jawP(q,smoothstep(1.35,.9,r)*e*(x+sqrt(x*x+.02))*.5*min(1.,uJaw*16.)/(uJaw*${JA}),0.);return q*mat3(H[0].xyz,H[1].xyz,H[2].xyz)+T;}
  float bulge(){return mus(mu.x)*mu.y+mus(mu.z)*mu.w;}
  // a paw brought up to be washed is never hair caught in the mouth
  vec3 jawL(vec3 p,out float in_){vec3 q=jawB(p,in_);if(uJaw<.002)return q;float w=0.;for(int k=0;k<4;k++){int b=int(si[k]+.5);if(b>=${S.ID.radL}&&b<=${S.ID.fpawL}||b>=${S.ID.radR}&&b<=${S.ID.fpawR})w+=sw[k];}in_*=1.-w;return mix(q,p,w);}
  #define jawB jawL
  // sitting up, the fur below her jaw bunches into folds: how far the surface under the hair gives way for them
  float sitK(){return smoothstep(.1,.55,texelFetch(uBT,ivec2(${S.ID.chest * 3 + 1},0),0).z);}
  float bunch(vec3 p){return .07*smoothstep(.75,.95,p.z)*smoothstep(1.85,2.1,p.y)*smoothstep(2.74,2.55,p.y)*smoothstep(.46,.28,abs(p.x))*sitK()*(1.-smoothstep(0.,.3,uJaw));}
  `;
  const SHD = `
#ifndef UN
#define UN
uniform float uUn;
#endif
uniform sampler2D uSh;uniform mat4 uSM;
float shade(vec3 w,float bias,float r){vec4 s=uSM*vec4(w,1.);vec3 c=s.xyz*.5+.5;float o=0.;for(int i=0;i<12;i++){float f=float(i);float a=f*2.4,q=r*sqrt((f+.5)/12.);o+=step(c.z-bias,texture2D(uSh,c.xy+vec2(cos(a),sin(a))*q).r);}return o/12.;}
uniform float uGY;float groundAO(vec3 p,vec3 n){return max(uUn,mix(.5,1.,smoothstep(-.05,.85,p.y-uGY+n.y*.3)));}`;
  const LIT = `
uniform vec3 uKey,uKC,uAC,uBo;uniform float uSoft;
#ifndef UN
#define UN
uniform float uUn;
#endif
float gF=0.;
vec3 light(vec3 alb,vec3 N,vec3 V_,float ao,float sh){
 float d=clamp((dot(N,uKey)+.35)/1.35,0.,1.);d=mix(d,.50*smoothstep(-1.15,.55,dot(N,uKey))+.50*d,gF);
 vec3 key=vec3(1.,.965,.92)*.74*d*mix(mix(.5,.82,uSoft),1.,sh)*uKC;
 float up=N.y*.5+.5;vec3 amb=mix(vec3(.445,.433,.415),vec3(.595,.585,.57),up)*mix(.55,1.,ao)*uAC;
 amb+=uUn*vec3(.62,.58,.56)*max(0.,-N.y)+uBo*(1.-up)*(1.-up)*ao;float rim=pow(1.-abs(dot(N,V_)),3.)*max(0.,dot(N,normalize(vec3(.8,.35,-.6))));
 return alb*(key+amb)+vec3(1.,.86,.8)*uKC*rim*.32*ao;}`;

  // ---------- base body ----------
  const HO = S.HO,
    nv = D.sP.length / 3,
    m = { P: D.sP, I: D.sI },
    nor = D.sN;
  const unit = (a) => {
    const o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 4) {
      const s = a[i] + a[i + 1] + a[i + 2] + a[i + 3] || 1;
      for (let k = 0; k < 4; k++) o[i + k] = a[i + k] / s;
    }
    return o;
  };
  const zipMu = (i, w) => {
    const n = i.length / 2,
      o = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      o[k * 4] = i[k * 2];
      o[k * 4 + 1] = w[k * 2];
      o[k * 4 + 2] = i[k * 2 + 1];
      o[k * 4 + 3] = w[k * 2 + 1];
    }
    return o;
  };
  const si = D.ssi,
    sw = unit(D.ssw),
    mu = zipMu(D.smu, D.smw),
    col = new Float32Array(nv * 3),
    occ = new Float32Array(nv * 2);
  const fuv = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = m.P[i * 3],
      y = m.P[i * 3 + 1] - HO[1];
    fuv.set(
      [
        (x - FB[0]) / FB[2],
        (y - FB[1]) / FB[3],
        D.shw[i] * ss(0.1, 0.45, nor[i * 3 + 2]) * ss(0.55, 0.8, m.P[i * 3 + 2] - HO[2] + 0.25),
      ],
      i * 3,
    );
  }
  // how far her coat stands off the skin, by region (from the feeder and paw photos)
  const REG = S.BONES.map((b) =>
    /^head$/.test(b.n)
      ? 0
      : /^(rad|carp|fpaw)/.test(b.n)
        ? 2
        : /^(tib|hock|hpaw)/.test(b.n)
          ? 3
          : /^t\d/.test(b.n)
            ? 4
            : 1,
  );
  const regW = (i) => {
    const w = [0, 0, 0, 0, 0];
    for (let q = 0; q < 4; q++) w[REG[si[i * 4 + q]]] += sw[i * 4 + q];
    return w;
  };
  const coatT = (i, x, y, z) => {
    const w = regW(i),
      lgF =
        mix(0.014, 0.056, ss(0.13, 0.34, y)) +
        // a wedge from the shoulder down: deep at the elbow, front and back, and narrowing evenly to the wrist
        ss(0.45, 1.3, y) * (0.06 + 0.08 * Math.abs(nor[i * 3 + 2])),
      lgH =
        mix(0.014, 0.07, ss(0.17, 0.42, y)) +
        0.03 * Math.exp(-(((y - 0.55) / 0.25) ** 2)) +
        // trousers down to the hock, then a clear step to the short hair of the foot
        (0.1 + 0.09 * ss(0, 0.6, -nor[i * 3] * Math.sign(x))) * ss(0.76, 0.94, y) -
        // over the knee it runs on into the coat of the thigh, without a step
        (0.07 * ss(0, 0.6, nor[i * 3 + 2]) + 0.05 * ss(0.3, 0.8, nor[i * 3] * Math.sign(x))) *
          ss(0.95, 1.2, y) +
        0.08 * ss(-0.1, -0.8, nor[i * 3 + 2]) * ss(0.8, 0.98, y),
      neck = ss(0.45, 1.05, z) * ss(2.15, 2.6, y),
      n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]],
      chest = ss(0.5, 1.1, z) * ss(1.3, 1.8, y),
      belly = ss(1.7, 1.4, y) * ss(-0.1, -0.6, n[1]);
    const tr =
      mix(0.19, 0.13, neck * ss(-0.1, 0.5, n[1])) +
      0.05 * chest * (1 - 0.45 * neck) * mix(0.2, 1, ss(-0.2, 0.4, n[2])) +
      0.08 * belly * mix(-1.1, 1, ss(-0.5, 0.45, z)) +
      0.02 * ss(-1.5, -2.1, z) * ss(0.2, -0.5, n[2]) -
      // the knee and the flank fold reach further forward now, the hollow behind the elbow is filled
      0.05 * ss(-1.0, -0.75, z) * ss(-0.1, -0.4, z) * ss(1.95, 1.65, y) -
      0.05 * ss(1.65, 1.4, y) * ss(0.2, 0.4, z) * ss(0.8, 0.55, z);
    // feathered trousers behind the thigh, a flatter knee, no wing behind the elbow
    const thigh =
      ss(-0.5, -0.8, z) * 0.05 * ss(-0.2, -0.8, n[2]) * ss(1.05, 1.3, y) * ss(1.95, 1.55, y) -
      // two cushions: between them the coat sinks into the fold
      0.16 * ss(0.13, 0.02, Math.abs(m.P[i * 3])) * ss(0, -0.5, n[2]) * ss(-1.3, -1.6, z) * ss(2.0, 1.85, y) -
      (0.08 * ss(0.1, 0.6, n[2]) + 0.015 * ss(0.4, 0.8, Math.abs(n[0]))) *
        ss(1.7, 1.3, y) *
        ss(-0.35, -0.6, z) -
      0.08 * ss(-0.1, -0.6, n[2]) * ss(1.7, 1.4, y) * ss(0.3, 0.5, z);
    return mix(
      w[1] * (tr + thigh) +
        w[2] * lgF +
        w[3] * lgH +
        w[4] * (0.04 + 0.19 * ss(-4.0, -3.3, z) + 0.03 * ss(-2.3, -1.75, z)),
      -0.1,
      ss(0.35, 0.75, w[0]) * ss(2.0, 2.2, y - S.HO[1]),
    );
  };
  const neckW = (i) => {
    let w = 0;
    for (let q = 0; q < 4; q++) if (/^nk/.test(S.BONES[si[i * 4 + q]].n)) w += sw[i * 4 + q];
    return w;
  };
  const eyeD = (x, y, z) => Math.hypot(Math.abs(x) - EYE.x, y - HO[1] - EYE.y, z - HO[2] - EYE.z - 0.06);
  for (let i = 0; i < nv; i++) {
    if (i % 2048 === 0) await breathe();
    const x = m.P[i * 3],
      y = m.P[i * 3 + 1],
      z = m.P[i * 3 + 2];
    {
      const q = 0.6 * Math.max(ss(0.05, 0.5, neckW(i)), regW(i)[1] * ss(0.7, 1.05, z) * ss(1.4, 1.7, y));
      occ[i * 2] = mix(D.socc[i], 1, q);
    }
    occ[i * 2 + 1] =
      coatT(i, x, y, z) +
      (1 - ss(0.1, 0.6, regW(i)[0])) *
        0.165 *
        mix(ss(1.95, 2.55, y), ss(2.2, 2.65, y), ss(0.2, 0.7, nor[i * 3 + 2])) *
        ss(3.15, 2.75, y) *
        ss(0.45, 0.95, z) *
        mix(0.35, 1, ss(-0.5, 0.1, nor[i * 3 + 2])) +
      0.025 * ss(1.2, 1.5, y) * ss(2.2, 1.9, y) * ss(0.55, 0.95, z) +
      regW(i)[1] *
        (0.05 * ss(-0.1, 0.6, nor[i * 3 + 2]) * Math.exp(-(((y - 1.75) / 0.34) ** 2)) * ss(0.8, 1.15, z) +
          0.05 *
            ss(0.05, 0.5, neckW(i)) *
            ss(0.3, 0.02, regW(i)[0]) *
            ss(-0.35, 0.4, nor[i * 3 + 2]) *
            Math.exp(-(((y - 2.32) / 0.24) ** 2)) *
            ss(0.9, 1.2, z) +
          0.16 * ss(0.3, 0.95, nor[i * 3 + 1]) * Math.exp(-(((z + 0.4) / 0.95) ** 2)) +
          0.06 * ss(-0.3, -0.9, nor[i * 3 + 2]) * ss(-1.2, -1.5, z) +
          ss(0.15, 0.6, nor[i * 3 + 1] - 0.3 * nor[i * 3 + 2]) *
            (0.02 * ss(0.2, 0.6, neckW(i)) * ss(1.1, 1.4, z) -
              0.037 * Math.exp(-(((z - 0.98) / 0.23) ** 2)))) +
      (1 - ss(0.1, 0.6, regW(i)[0])) *
        0.16 *
        Math.exp(-(((y - 1.95) / 0.5) ** 2)) *
        ss(0.9, 1.2, z) *
        ss(-0.1, 0.45, nor[i * 3 + 2]) *
        ss(0.46, 0.12, Math.abs(x)) -
      0.1 * ss(0.0, 0.3, regW(i)[0]) * ss(0.1, -0.4, nor[i * 3 + 2]) +
      mix(0.06, 0.09, ss(0.1, 0.6, neckW(i))) *
        Math.exp(-(((y - 1.9) / 0.45) ** 2)) *
        ss(0.5, 0.85, z) *
        ss(-0.45, 0.1, nor[i * 3 + 2]) *
        ss(0.16, 0.36, Math.abs(x));
    // between the front legs the two coats meet, so each gives way
    occ[i * 2 + 1] *=
      1 -
      0.55 *
        ss(0.05, -0.5, nor[i * 3] * Math.sign(x)) *
        ss(0.3, 0.12, Math.abs(x)) *
        ss(1.9, 1.6, y) *
        ss(0.2, 0.6, z);
    // the ruff is full round the neck and ends a hand below the chin; under it breast and upper arms lie in short coat
    {
      const W = regW(i),
        nz = nor[i * 3 + 2],
        nx = Math.abs(nor[i * 3]),
        up = ss(0.25, 0.7, nor[i * 3 + 1] - 0.5 * nz),
        q = ss(1.65, 2.1, y),
        front = mix(mix(0.16, 0.31, ss(1.4, 1.75, y)), 0.49, q),
        under = ss(-0.25, -0.7, nor[i * 3 + 1]) * ss(1.9, 1.6, y),
        side = mix(0.17, 0.36, ss(1.95, 2.35, y)),
        f = W[1] * ss(0.35, 0.75, z) * ss(1.1, 1.3, y) * (1 - ss(0.1, 0.6, W[0]));
      occ[i * 2 + 1] = mix(
        occ[i * 2 + 1],
        mix(
          mix(side, front, ss(0.35, 0.85, nz)),
          mix(mix(0.23, 0.08, ss(2.5, 3.0, y)), 0.14, under),
          Math.max(up, under),
        ),
        f * Math.max(up, under, ss(0.15, 0.5, Math.max(nz, nx))),
      );
    }
    // behind her neck the coat thins out, so her head hair falls over it without a rim
    if (occ[i * 2 + 1] > 0)
      occ[i * 2 + 1] *= 1 - 0.15 * ss(0.05, 0.95, y - 2.25 + (z - 0.75)) * ss(0.3, -0.35, nor[i * 3 + 2]);
    const de = eyeD(x, y, z),
      dn = Math.hypot(x * 0.9, y - HO[1] - NOSE[1], z - HO[2] - NOSE[2]);
    const pk = Math.max(
      (1 - ss(0.13, 0.2, de)) * 0.5,
      (1 - ss(0.07, 0.19, dn)) * 0.55,
      (1 - ss(0.03, 0.07, y)) * 0.75,
    );
    col.set([mix(0.92, 0.86, pk), mix(0.895, 0.6, pk), mix(0.87, 0.57, pk)], i * 3);
  }
  // the coat lies over the hollows between her muscles: it stands off along evened-out normals, and its surface is evened out too
  const cn = nor.slice();
  {
    const I = m.I,
      n = new Float32Array(nv),
      T = new Float32Array(nv * 3),
      K = new Float32Array(nv),
      even = (A, it, to) => {
        for (; it--; to && to(A)) {
          T.fill(0);
          for (let i = 0; i < I.length; i += 3) {
            const a = I[i] * 3,
              b = I[i + 1] * 3,
              c = I[i + 2] * 3;
            for (let q = 0; q < 3; q++) {
              T[a + q] += A[b + q];
              T[b + q] += A[c + q];
              T[c + q] += A[a + q];
            }
          }
          for (let i = 0; i < nv; i++)
            for (let q = i * 3, e = q + 3; q < e; q++) A[q] += K[i] * (T[q] / n[i] - A[q]);
        }
      };
    for (const i of I) n[i]++;
    for (let i = 0; i < nv; i++) {
      const w = regW(i);
      K[i] = n[i]
        ? 0.7 * (1 - ss(0.02, 0.3, w[0])) * (1 - ss(0.1, 0.5, w[4])) * ss(0.35, 0.7, m.P[i * 3 + 1])
        : 0;
    }
    even(cn, 28);
    for (let i = 0; i < nv; i++) {
      const l = Math.hypot(cn[i * 3], cn[i * 3 + 1], cn[i * 3 + 2]) || 1;
      for (let q = 0; q < 3; q++) cn[i * 3 + q] /= l;
    }
    const C = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) C[i] = m.P[i] + cn[i] * occ[((i / 3) | 0) * 2 + 1];
    even(C, 10);
    for (let i = 0; i < nv; i++)
      if (K[i]) {
        let t = 0;
        for (let q = i * 3; q < i * 3 + 3; q++) t += (C[q] - m.P[q]) * cn[q];
        occ[i * 2 + 1] = mix(occ[i * 2 + 1], Math.max(t, 0.02), K[i] / 0.7);
      }
  }
  // living positions: the bind pose reshaped to her current measurements
  const tape = new Gr.Tape(D.sP, D.sI),
    LP = new Float32Array(D.sP.length);
  const TODAY = { weight: 3.35, back: 34, chest: 34, neck: 24, belly: 34, leg: 19 };
  await breathe();
  Gr.solve(TODAY, tape, D.sfo, D.shw, LP);
  await breathe();
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [
    ['position', LP, 3],
    ['normal', nor, 3],
    ['cn', cn, 3],
    ['col', col, 3],
    ['occ', occ, 2],
    ['fuv', fuv, 3],
    ['si', si, 4],
    ['sw', sw, 4],
    ['mu', mu, 4],
  ])
    g.setAttribute(k, new THREE.BufferAttribute(a, n));
  g.setIndex(new THREE.BufferAttribute(m.I, 1));
  const skinMat = (rig, depth) =>
    new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.DoubleSide,
      vertexShader:
        (rig ? SKIN : '') +
        `attribute vec3 col,fuv,cn;attribute vec2 occ;uniform float uCoat;varying vec3 N,C,W,Q,F;varying vec2 O;varying float B;
  void main(){Q=position;F=fuv;B=0.;${rig ? 'B=bunch(position);mat4 M=skM();float ji;vec3 n=normalize(mat3(M)*mix(normal,cn,uCoat)),p=jawB((M*vec4(position,1.)).xyz+jig(position)+n*(bulge()+(occ.y-mix(.06,.04,smoothstep(2.55,2.85,position.y))*smoothstep(.07,.3,occ.y)-.013*smoothstep(.16,.32,position.y)*smoothstep(1.05,.75,position.y)-1.1*B*smoothstep(.1,.25,occ.y))*uCoat),ji);B-=.36*sitK()*smoothstep(.65,.35,length(position.yz-vec2(1.2,-2.)))+.13*sitK()*smoothstep(.26,.1,length(position.yz-vec2(1.27,-1.48)));p+=n*.12*sitK()*smoothstep(.26,.1,length(position.yz-vec2(1.27,-1.48)))*uCoat;' : 'vec3 p=position,n=normal;'}
  N=mat3(modelMatrix)*n;C=col;O=occ;vec4 w=modelMatrix*vec4(p,1.);${rig ? 'w.y=max(w.y,.012);' : ''}W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: depth
        ? 'void main(){gl_FragColor=vec4(1.);}'
        : LIT +
          SHD +
          `uniform float uSkin;uniform sampler2D uFace;varying vec3 N,C,W,Q,F;varying vec2 O;varying float B;
  float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
  void main(){if(uSkin<.5&&O.y<mix(-.03,.075,step(2.98,Q.y)*step(Q.z,1.4)))discard;vec3 v=normalize(cameraPosition-W),n=normalize(N);float iv=uSkin<.5&&gl_FrontFacing&&Q.z<-.9&&Q.y<1.7?smoothstep(0.,-.2,dot(n,v)):0.;if(iv>0.||uSkin<.5&&!gl_FrontFacing&&Q.z<-.9&&Q.y<1.7)discard;if((!gl_FrontFacing||iv>0.)&&(uSkin>.5||Q.y<1.7))n=-n;vec4 ft=texture2D(uFace,F.xy);float fk=uSkin<.5?0.:F.z*smoothstep(.55,.95,ft.a)*.25;vec3 C2=C*.86;
  if(uSkin<.5)C2=vec3(.865,.858,.849)*(1.+.06*smoothstep(-.1,.6,n.y))*(1.-.14*smoothstep(1.4,1.05,Q.y))*(1.-.9*B)*(.96+.05*n3(Q*9.)+.05*(n3(Q*vec3(60.,14.,60.))-.5))*(1.-iv*(.12+.22*n3(Q*vec3(50.,9.,50.))));if(uSkin>.5){float big=n3(Q*3.5),mid=n3(Q*14.),fine=n3(Q*90.);C2=mix(vec3(.90,.70,.65),vec3(.96,.80,.75),big*.6+mid*.4);float vn=abs(n3(Q*6.+n3(Q*11.)*1.4)-.5);C2=mix(C2,vec3(.72,.58,.68),smoothstep(.022,.0,vn)*.28);float pore=smoothstep(.80,.95,n3(Q*150.));C2*=1.-.10*pore;C2*=.94+.1*fine;C2=mix(C2,C,smoothstep(.2,.6,C.r-C.g)*.8);float fold=sin(Q.z*70.+n3(Q*8.)*9.)*smoothstep(.55,.8,n3(Q*2.4+3.));vec3 b=vec3(dFdx(fold),dFdy(fold),0.);n=normalize(n+(fine-.5)*.10+fold*.05*vec3(0.,.3,1.));C2+=pow(max(0.,dot(n,normalize(uKey+v))),18.)*.10;}
  C2=mix(C2,ft.rgb*1.04,fk);if(uSkin<.5)n=normalize(n+.11*uKey);gl_FragColor=vec4(light(C2,n,v,uSkin<.5?mix(.3,1.,O.x*groundAO(W,n)*mix(1.,.8,smoothstep(.1,-.8,n.y))):mix(O.x,1.,fk*.7)*groundAO(W,n),mix(uSkin<.5?mix(.9,1.,shade(W+n*.17,.01,.11)):shade(W+n*.05,.004,.012),1.,fk*.35))+(uSkin<.5?.085*uKC*pow(max(0.,dot(-v,uKey)*.5+.5),3.):vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
    });
  const cat = new THREE.Group();
  const body = new THREE.Mesh(g, skinMat(true));
  body.frustumCulled = false;
  cat.add(body);
  // Her shadow is soft, so a quarter of her triangles will do for it: corners that share a cell and face the same way become one.
  const coarse = (G, P, N, cell = 0.05) => {
    const I = G.index.array,
      first = new Map(),
      to = new Int32Array(P.length / 3).fill(-1),
      out = [];
    const at = (i) => {
      if (to[i] >= 0) return to[i];
      const [a, b, c] = [0, 1, 2].map((k) => Math.floor(P[i * 3 + k] / cell) + 200),
        [x, y, z] = [0, 1, 2].map((k) => Math.round(N[i * 3 + k]) + 1),
        key = ((a * 400 + b) * 400 + c) * 27 + (x * 9 + y * 3 + z);
      if (!first.has(key)) first.set(key, i);
      return (to[i] = first.get(key));
    };
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [at(I[i]), at(I[i + 1]), at(I[i + 2])];
      if (a !== b && b !== c && c !== a) out.push(a, b, c);
    }
    const o = new THREE.BufferGeometry();
    for (const k in G.attributes) o.setAttribute(k, G.attributes[k]);
    o.setIndex(out);
    return o;
  };
  const shScene = new THREE.Scene();
  const shBody = new THREE.Mesh(coarse(g, m.P, nor, 0.08), skinMat(true, true));
  shBody.frustumCulled = false;
  shScene.add(shBody);

  // ---------- rig: joints as flat world-space nodes, solved from the parent table in sculpt.js ----------
  const { BONES, ID } = S,
    node = BONES.map((b) => {
      const o = new THREE.Object3D();
      o.name = b.n;
      o.position.set(...b.b);
      cat.add(o);
      return o;
    });
  const bind = BONES.map((b) => new V(...b.b)),
    bind0 = bind.map((v) => v.clone()),
    par = BONES.map((b) => (b.p ? ID[b.p] : -1)),
    wq = node.map((o) => o.quaternion),
    wp = node.map((o) => o.position);
  const tq = new THREE.Quaternion(),
    te = new THREE.Euler(),
    X_ = new V(),
    Y_ = new V(),
    Z_ = new V(),
    M4 = new THREE.Matrix4();
  const rot = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(te.set(x, y, z, 'YXZ'));
  const place = (i) => {
    const p = par[i];
    wp[i].copy(bind[i]).sub(bind[p]).applyQuaternion(wq[p]).add(wp[p]);
  };
  const fk = (n, q) => {
    const i = ID[n];
    place(i);
    wq[i].copy(wq[par[i]]).multiply(q);
  };
  const basis = (d, pole) => {
    Y_.copy(d).normalize();
    Z_.copy(pole).addScaledVector(Y_, -pole.dot(Y_)).normalize();
    X_.crossVectors(Y_, Z_);
    return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(X_, Y_, Z_));
  };
  const aim = (i, d, pole, bd, bp) => wq[i].copy(basis(d, pole)).multiply(basis(bd, bp).invert());
  const hinge = (i, d, x, bd, bx) => {
    const f = (d, x) => {
      Y_.copy(d).normalize();
      X_.copy(x).addScaledVector(Y_, -x.dot(Y_)).normalize();
      Z_.crossVectors(X_, Y_);
      return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(X_, Y_, Z_));
    };
    wq[i].copy(f(d, x)).multiply(f(bd, bx).invert());
  };
  const seg = (a, b) => bind[ID[b]].clone().sub(bind[ID[a]]);
  const LM = {},
    LF = {};
  function limb(s, up, mid, ank, paw, foot, pole, bpole) {
    // two-bone IK above a posed foot: the paw never slides
    const iu = ID[up + s],
      im = ID[mid + s],
      ia = ID[ank + s],
      ip = ID[paw + s],
      bu = seg(up + s, mid + s),
      bm = seg(mid + s, ank + s),
      ba = seg(paw + s, ank + s),
      la = bu.length(),
      lb = bm.length();
    place(iu);
    const pw = new V(foot[0], foot[1], foot[2]),
      yaw = foot[5] || 0,
      ad = new V(
        -Math.sin(yaw) * -Math.cos(foot[3]),
        Math.sin(foot[3]),
        Math.cos(yaw) * Math.cos(foot[3]),
      ).multiplyScalar(ba.length());
    const an = pw.clone().add(ad),
      d = an.clone().sub(wp[iu]);
    let D = d.length();
    const mx = (la + lb) * 0.992;
    if (feetC && feetC.pull) feetC.pull[up[0] === 'h' ? 'f' + s : 'h' + s] = D / mx;
    if (D > mx) {
      an.copy(wp[iu]).addScaledVector(d.normalize(), mx);
      D = mx;
      pw.copy(an).sub(ad);
      if (feetC && feetC.real && up[0] === 'h') {
        const c = Math.cos(RT.yaw),
          n = Math.sin(RT.yaw);
        feetC.real['f' + s] = [RT.x + pw.x * c + pw.z * n, RT.z - pw.x * n + pw.z * c];
      }
      d.copy(an).sub(wp[iu]);
    }
    d.normalize();
    {
      const k = up === 'hum' && REACH[s] ? REACH[s].k : 0,
        m = Math.abs(la - lb) + 0.3;
      if (k > 0 && D < m + 0.25) {
        const e = m + 0.12 * Math.log(1 + Math.exp((D - m) / 0.12));
        D = mix(D, e, k);
        an.copy(wp[iu]).addScaledVector(d, D);
        pw.copy(an).sub(ad);
      }
    }
    if (up === 'fem')
      // the paw is in front of the hip or behind it; changing its mind takes a moment, or the knee snaps over
      LF[s] = mix(LF[s] ?? 1, D * d.z > -0.12 ? 1 : 0, PH.h > 0 ? 1 - Math.exp(-PH.h * 11) : 1);
    if (up === 'fem' && D < 1 && wp[iu].y < 1.5) {
      // flesh on flesh: thigh and calf never fold flatter than about 35 degrees, the foot slides forward along the floor instead
      const low = ss(1.5, 1.1, wp[iu].y), // a paw that swings through under a high hip is left alone
        e = mix(D, 0.54 + 0.09 * Math.log(1 + Math.exp((D - 0.54) / 0.09)), low),
        y = an.y - wp[iu].y,
        x = D * d.x,
        z = D * d.z,
        far = Math.sqrt(Math.max(e * e - y * y - x * x, 0)),
        out = mix(Math.min(z, -far), Math.max(z, far), LF[s]);
      an.set(wp[iu].x + x, an.y, wp[iu].z + mix(z, out, low));
      pw.copy(an).sub(ad);
      d.copy(an).sub(wp[iu]);
      D = d.length();
      d.divideScalar(D);
    }
    D = Math.max(D, Math.abs(la - lb) + 0.05);
    const L_ = la + lb,
      ds = 0.88 * L_,
      De = D > ds ? ds + (L_ - ds) * (1 - Math.exp(-(D - ds) / (L_ - ds))) : D,
      sq = De / D;
    const la_ = la / sq;
    // a thigh pointing straight at its paw says nothing about where the knee goes: up, then, or it flips
    if (up === 'fem') pole.y += 1.5 * ss(0.75, 0.97, d.dot(pole) / pole.length()) * pole.length();
    const ca = clamp((la * la + De * De - lb * lb) / (2 * la * De), -1, 1),
      pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    // elbows and knees stay off the floor
    const clearOf = (off) => {
      const r = la_ * Math.sqrt(Math.max(0, 1 - ca * ca)),
        u = new V(0, 1, 0).addScaledVector(d, -d.y),
        ul = u.length();
      if (ul <= 0.05 || r <= 0.02) return null;
      u.divideScalar(ul);
      const s0 = clamp((off - (wp[iu].y + d.y * la_ * ca)) / (r * ul), -1, up === 'hum' ? 0.87 : 0.75),
        s1 = pp.dot(u);
      if (s1 >= s0) return s0 > -1 ? u : null;
      const q = pp.clone().addScaledVector(u, -s1);
      if (q.lengthSq() < 1e-6) q.set(s === 'L' ? 1 : -1, 0, 0).addScaledVector(d, -(s === 'L' ? 1 : -1) * d.x);
      q.normalize();
      pp.copy(u)
        .multiplyScalar(s0)
        .addScaledVector(q, Math.sqrt(1 - s0 * s0));
      return u;
    };
    const over = clearOf(up === 'hum' ? 0.17 : 0.3); // the way up, if the floor is within reach
    {
      let sv = 0;
      const h = PH.h,
        m = LM[up + s];
      if (m && h > 0) {
        const o = m.p.clone().applyQuaternion(tq.setFromUnitVectors(m.d, d));
        o.addScaledVector(d, -o.dot(d));
        if (o.lengthSq() > 0.02) {
          o.normalize();
          const turn = (a, b) => Math.atan2(new V().crossVectors(a, b).dot(d), a.dot(b)),
            // the short way round, unless the floor is in that way: then over the top, or the elbow gets stuck on the wrong side
            by = over && up === 'hum' ? turn(over, pp) - turn(over, o) : turn(o, pp),
            g = Math.abs(by),
            x = by < 0 ? -1 : 1,
            w0 = 17;
          let v = (m.v + x * g * w0 * w0 * h) / (1 + 2 * w0 * h + w0 * w0 * h * h);
          v = clamp(v, -8, 8);
          sv = v;
          pp.copy(o)
            .applyAxisAngle(d, v * h)
            .normalize();
        }
      }
      // (they swing there with some weight, so look again)
      if (h > 0 && up === 'hum') clearOf(0.07);
      LM[up + s] = { p: pp.clone(), d: d.clone(), v: h > 0 ? sv : m ? m.v : 0 };
    }
    const kn = wp[iu]
      .clone()
      .addScaledVector(d, la_ * ca)
      .addScaledVector(pp, la_ * Math.sqrt(1 - ca * ca));
    const ax = new V().crossVectors(d, pp),
      bx = new V().crossVectors(bu.clone().add(bm), bu).normalize(); // one shared hinge axis: elbows and knees cannot twist
    hinge(iu, kn.clone().sub(wp[iu]), ax, bu, bx);
    wp[im].copy(kn);
    hinge(im, an.clone().sub(kn), ax, bm, bx);
    wp[ia].copy(an);
    const side = new V(1, 0, 0);
    wq[ia].copy(rot(0, yaw)).multiply(rot(Math.atan2(ba.y, ba.z) - foot[3]));
    wp[ip].copy(pw);
    wq[ip].copy(rot(foot[4], yaw));
  }
  const BK = new V(0, 0, -1),
    FW = new V(0, 0, 1);
  const HF = Math.atan2(0.29, -0.11),
    HH = Math.atan2(0.49, -0.165);
  // A pose is plain numbers, so any two poses can be blended, and it is relative to her own proportions, so it still fits as she grows.
  // sh: shoulder height (1 = standing), solved by pitching the pelvis. Feet: x, y, z from the shoulder/hip joint, metapodial angle, toe pitch, yaw.
  const POSES = {
    stand: {
      hip: [0, 2.45, -1.47],
      sh: 1.03,
      sp: [0, 0.1, 0.1],
      sc: 0,
      f: [0.33, 0.13, -0.13, HF, 0, 0],
      h: [0.36, 0.13, -0.2, HH, 0, 0],
      fd: [0, 0],
      hd: [0, 0],
      kn: 0.1,
      tail: [0, 0.35, 2.0, -3.4],
      hp: 0.05,
      np: 0.34,
    },
    sit: {
      hip: [0, 0.65, -1.16],
      sh: 1.05,
      sp: [0.25, 0.32, 0.2],
      sc: 0.3,
      f: [0.21, 0.13, 0.08, HF + 0.08, 0, 0],
      h: [0.5, 0.13, 1.07, Math.PI - 0.06, 0, 0.18],
      fd: [0, 0],
      hd: [0, 0],
      kn: 0.4,
      tail: [1.0, 2.5, -0.35, 0.3],
      hp: 0,
      np: -0.14,
    },
    lie: {
      hip: [0, 0.76, -1.5],
      sh: 0.35,
      sp: [0.05, 0.14, 0.14],
      sc: 0.05,
      f: [0.2, 0.12, 0.46, Math.PI - 0.12, 0, -0.6],
      h: [0.56, 0.12, 0.91, Math.PI - 0.05, 0, 0.2],
      fd: [0, -0.05],
      hd: [0, 0],
      kn: 0.32,
      tail: [0.5, 2.1, -0.35, 0.3],
      hp: 0.04,
      np: 0.3,
    },
    stretch: {
      hip: [0, 2.28, -1.5],
      sh: 0.54,
      sp: [-0.05, -0.06, -0.05],
      sc: -0.28,
      f: [0.36, 0.12, 1.22, Math.PI - 0.35, 0, 0],
      h: [0.38, 0.13, -0.28, HH - 0.1, 0, 0],
      fd: [0, 0],
      hd: [0, 0],
      kn: 0.1,
      tail: [0.1, 0.5, 0.35, 0.75],
      hp: -0.1,
      np: 0.1,
    },
    crouch: {
      hip: [0, 0.92, -1.5],
      sh: 0.34,
      sp: [0.05, 0.14, 0.14],
      sc: 0.1,
      f: [0.3, 0.12, 0.4, Math.PI - 0.12, 0, 0],
      h: [0.52, 0.12, 0.75, Math.PI - 0.05, 0, 0.2],
      fd: [0, 0.1],
      hd: [0, 0],
      kn: 0.32,
      tail: [0.1, 0.5, -0.3, 0.2],
      hp: 0.05,
      np: 0.95,
    },
  };
  POSES.walk = { ...POSES.stand, hip: [0, 2.1, -1.47], sh: 0.985, tail: [0, 0.2, 0.55, 0.75], np: 0.2 };
  addPoses(POSES, HF, HH);
  for (const k in POSES) {
    POSES[k].fd = [...POSES[k].fd.slice(0, 2), 0];
    POSES[k].hd = [...POSES[k].hd.slice(0, 2), 0];
  }
  const clone = (p) => JSON.parse(JSON.stringify(p));
  const lerpP = (a, b, k) => {
    const o = {};
    for (const q in a)
      o[q] = Array.isArray(a[q]) ? a[q].map((v, i) => mix(v, b[q][i], k)) : mix(a[q], b[q], k);
    return o;
  };
  const st = { name: 'sit', from: null, to: POSES.sit, k: 1, d: 1.25, q: [], walk: 0, ph: 0 };
  const RT = { x: 0, y: 0, z: 0, yaw: 0 },
    RQ = new THREE.Quaternion(),
    LAG = BONES.map(() => [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  let REACH = {},
    tailYr = 0;
  // ---------- physics: everything on her that is not held up by a bone ----------
  const spring = (x, v, tg, K, C, h) => {
    for (let k = 0; k < 3; k++) {
      v[k] += ((tg[k] - x[k]) * K - v[k] * C) * h;
      x[k] += v[k] * h;
    }
  };
  const accel = () => ({
    p: null,
    v: [0, 0, 0],
    a: [0, 0, 0],
    step(p, h) {
      const q = [p.x, p.y, p.z];
      if (this.p && h > 0)
        for (let k = 0; k < 3; k++) {
          const v = clamp((q[k] - this.p[k]) / h, -30, 30),
            a = clamp((v - this.v[k]) / h, -45, 45);
          this.a[k] += (a - this.a[k]) * 0.5;
          this.v[k] = v;
        }
      this.p = q;
      return this;
    },
  });
  const PH = {
      h: 0,
      ex: 0,
      tail: [],
      tb: accel(),
      body: accel(),
      head: accel(),
      belly: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      ear: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      wh: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      q: BONES.map(() => null),
      w: BONES.map(() => [
        [0, 0, 0],
        [0, 0, 0],
      ]),
    },
    UP = new V(0, 1, 0);
  // Each joint of the tail is pulled toward where she wants it, firmly at the root and loosely at the tip. It has weight, so it trails, whips and settles.
  const tailSim = (i, d, at, floor) => {
    const h = PH.h;
    if (reduce) return d;
    const y = RT.yaw,
      T =
        PH.tail[i] ||
        (PH.tail[i] = { d: d.clone().applyAxisAngle(UP, y).toArray(), v: [0, 0, 0], o: [0, 0, 0] });
    const w = d.clone().applyAxisAngle(UP, y);
    if (!h) {
      return new V(...T.d).applyAxisAngle(UP, -y);
    }
    if (i === 0)
      PH.tb.step(
        at
          .clone()
          .applyAxisAngle(UP, y)
          .add(new V(RT.x, RT.y, RT.z)),
        h,
      );
    const s = i / (S.TN - 1),
      K = mix(210, 46, s),
      C = 2 * Math.sqrt(K) * mix(0.8, 0.42, s),
      up = i ? PH.tail[i - 1].o : [0, 0, 0],
      a = PH.tb.a,
      g = mix(0.25, 0.75, s);
    const tg = [
      w.x + up[0] * 0.85 - (a[0] * g) / K,
      w.y + up[1] * 0.85 - (a[1] * g) / K,
      w.z + up[2] * 0.85 - (a[2] * g) / K,
    ];
    spring(T.d, T.v, tg, K, C, h);
    const n = Math.hypot(...T.d) || 1;
    for (let k = 0; k < 3; k++) T.d[k] /= n;
    if (T.d[1] < floor) {
      T.d[1] = floor;
      T.v[1] = Math.max(0, T.v[1]);
      const r = Math.sqrt(1 - floor * floor) / (Math.hypot(T.d[0], T.d[2]) || 1);
      T.d[0] *= r;
      T.d[2] *= r;
    }
    T.o = [clamp(T.d[0] - w.x, -0.9, 0.9), clamp(T.d[1] - w.y, -0.9, 0.9), clamp(T.d[2] - w.z, -0.9, 0.9)];
    return new V(...T.d).applyAxisAngle(UP, -y);
  };
  const touch = new Touch({ wp, wq, ID, V });
  const whU = { uWh: { value: new V() }, uSq: U.uSq, uPx: { value: 0.0014 } };
  const physics = (P, dt) => {
    const h = Math.min(dt, 0.033);
    // effort: a leap leaves her breathing fast for a while
    PH.ex +=
      ((st.name === 'leap' ? 1.6 : st.walk * (0.22 + 0.6 * (feetC.gait?.r || 0))) - PH.ex) *
      (1 - Math.exp(-h * (st.name === 'leap' ? 3.2 : 0.13)));
    PH.ex = clamp(PH.ex);
    idle.breathe(h, mix(2.1, 1.45, ss(1.2, 1.5, P.bz)) + PH.ex * 3.6, PH.ex, st.name === 'sleep');
    // the soft underside hangs from the trunk
    const m = wp[ID.sp1].clone().lerp(wp[ID.dr], 0.5);
    PH.body.step(m, h);
    const low = ss(1.0, 1.6, wp[ID.sp1].y),
      [bx, bv] = PH.belly,
      A = PH.body.a;
    spring(
      bx,
      bv,
      [-A[0] / 190, -A[1] / 190, -A[2] / 260].map((v) => v * mix(0.35, 1, low)),
      190,
      mix(14, 6.5, low),
      h,
    );
    const o = (TW + NB * 3) * 4;
    for (let k = 0; k < 3; k++) BT[o + k] = bx[k] = clamp(bx[k], -0.1, 0.1);
    // turning swings the coat as well as moving does
    const q = new THREE.Quaternion();
    for (let i = 0; i < NB; i++) {
      const [x, v] = PH.w[i],
        o = (TW + NB + i) * 4,
        r = (TW + NB * 2 + i) * 4;
      if (PH.q[i]) {
        q.copy(PH.q[i]).invert().premultiply(wq[i]);
        const s = (q.w < 0 ? -2 : 2) / Math.max(dt, 0.004);
        spring(
          x,
          v,
          [q.x, q.y, q.z].map((c) => clamp(c * s, -9, 9) * -0.07),
          90,
          13,
          h,
        );
      }
      (PH.q[i] || (PH.q[i] = new THREE.Quaternion())).copy(wq[i]);
      for (let k = 0; k < 3; k++) {
        BT[o + k] = x[k] = clamp(x[k], -0.9, 0.9);
        BT[r + k] = wp[i].getComponent(k);
      }
    }
    // ears and whiskers: light, quick, felt in the head's own frame
    PH.head.step(HP(), h);
    const iv = wq[ID.head].clone().invert(),
      a = new V(...PH.head.a).applyQuaternion(iv),
      vl = new V(...PH.head.v).applyQuaternion(iv);
    spring(
      PH.ear[0],
      PH.ear[1],
      [clamp(-a.z * 0.007 - vl.z * 0.012 + a.y * 0.004, -0.28, 0.28), clamp(a.x * 0.006, -0.2, 0.2), 0],
      420,
      17,
      h,
    );
    spring(
      PH.wh[0],
      PH.wh[1],
      [
        -a.x * 0.0045 - vl.x * 0.022,
        -a.y * 0.0045 - vl.y * 0.022,
        -a.z * 0.0035 - vl.z * 0.02 + 0.16 * (P.dil || 0) - 0.05 * (1 - P.ey),
      ].map((v) => clamp(v, -0.26, 0.26)),
      210,
      8.5,
      h,
    );
    whU.uWh.value.set(...PH.wh[0]);
  };
  const headQ = new THREE.Quaternion(),
    ma = S.MUSCLES.map(() => [new V(), new V()]);
  let mlen = [],
    mA = [];
  let feetC = null,
    layV = 0;
  const layC = {};
  // where the paws belong for a pose, in her own frame
  const rawFeet = (P) => {
    const o = {};
    for (const s of ['L', 'R'])
      for (const q of ['f', 'h']) {
        const sd = s === 'L' ? 1 : -1,
          b = [...P[q]],
          dd = P[q + 'd'];
        b[0] *= sd * (q === 'f' ? bind[ID.humL].x / bind0[ID.humL].x : bind[ID.femL].x / bind0[ID.femL].x);
        b[5] *= sd;
        b[3] += dd[2] * sd;
        b[2] = b[2] * Gr.G.L + dd[0] * sd + dd[1] * sd;
        o[q + s] = b;
      }
    return o;
  };
  function solve(P, t, look) {
    const w = st.walk,
      ph = st.ph,
      TAU = Math.PI * 2,
      feet = rawFeet(P);
    const h = ID.hips;
    const hk = mix(1, bind[h].y / bind0[h].y, ss(0.7, 2, P.hip[1]));
    const C_ = (o, k = 1) => Math.cos((ph - o) * TAU * k) * w * (st.sway ?? 1);
    // hips drop on the side whose leg is in the air and swing forward with it; the shoulders do the same a quarter stride later
    wp[h].set(P.hip[0] - 0.06 * C_(0.18), P.hip[1] * hk + 0.028 * C_(0.18, 2), P.hip[2] * Gr.G.B);
    const roll = -0.085 * C_(0.18) + P.ro,
      yw = -0.075 * C_(0.42),
      cr = -0.075 * C_(0.43) + P.ro * 0.0 - roll + P.ro,
      cy0 = -0.05 * C_(0.67) - yw;
    const spine = (a) => {
      wq[h].copy(rot(a, yw, roll));
      const p0 = P.sp[0] + 0.02 * C_(0.05, 2),
        p1 = P.sp[1] - 0.02 * C_(0.05, 2),
        p2 = P.sp[2],
        y0 = P.cu * 0.3 - yw * 1.5 + (cy0 + yw) * 0.2,
        y1 = P.cu * 0.36 + yw * 0.3 + (cy0 + yw) * 0.4,
        y2 = P.cu * 0.34 + yw * 0.2 + (cy0 + yw) * 0.4;
      fk('sp1', rot(p0 * 0.5, y0 * 0.5, cr * 0.2));
      fk('lb', rot(p0 * 0.5 + p1 * 0.15, y0 * 0.5 + y1 * 0.15, cr * 0.24));
      fk('sp2', rot(p1 * 0.45, y1 * 0.45, cr * 0.22));
      fk('dr', rot(p1 * 0.4 + p2 * 0.45, y1 * 0.4 + y2 * 0.45, cr * 0.18));
      fk('chest', rot(p2 * 0.55, y2 * 0.55, cr * 0.16));
      fk('scapL', rot(P.sc));
      place(ID.humL);
      fk('scapR', rot(P.sc));
      place(ID.humR);
      return wp[ID.humL].y;
    };
    let a0 = -1.5,
      a1 = 1;
    const top = spine(-1.32),
      w_ = P.sh * bind[ID.humL].y + 0.03 * C_(0.43, 2),
      want = w_ > top - 0.3 ? top - 0.3 + 0.3 * (1 - Math.exp(-(w_ - top + 0.3) / 0.3)) : w_;
    for (let i = 0; i < 16; i++) {
      const a = (a0 + a1) / 2;
      spine(a) > want ? (a0 = a) : (a1 = a);
    }
    spine((a0 + a1) / 2);
    const sz = wp[ID.humL].z,
      hz = wp[h].z;
    for (const s of ['L', 'R']) {
      feet['f' + s][2] += sz;
      feet['h' + s][2] += hz;
    }
    if (look === 0) {
      const c = Math.cos(P.cu),
        s = Math.sin(P.cu),
        mx_ = (wp[ID.humL].x + wp[ID.humR].x) / 2,
        mz_ = (wp[ID.humL].z + wp[ID.humR].z) / 2;
      if (P.cu)
        for (const q of ['fL', 'fR']) {
          const F = feet[q],
            a = F[0],
            b = F[2] - sz;
          F[0] = mx_ + a * c + b * s;
          F[2] = mz_ - a * s + b * c;
          F[5] += P.cu;
        }
      return feet;
    }
    const cR = Math.cos(RT.yaw),
      sR = Math.sin(RT.yaw);
    for (const q of FT) {
      const F = feet[q],
        o = feetC.s[q],
        X = o.x - RT.x,
        Z = o.z - RT.z,
        k = ss(2.75, 2.1, F[3]);
      let lx = X * cR - Z * sR,
        lz = X * sR + Z * cR;
      if (feetC.tuck > 0 && q[0] === 'f') {
        const c = Math.cos(P.cu),
          s = Math.sin(P.cu),
          mx_ = (wp[ID.humL].x + wp[ID.humR].x) / 2,
          mz_ = (wp[ID.humL].z + wp[ID.humR].z) / 2,
          a = F[0],
          b = F[2] - sz,
          u = ss(0, 1, feetC.tuck);
        const H = PH.h,
          // waking up she uncurls faster than she curled up
          hop = st.src === 'sleep' ? 0.18 : 0.3,
          sg = q === 'fL' ? 1 : -1,
          oq = q === 'fL' ? 'fR' : 'fL',
          ot = feetC.s[oq],
          oX = (ot.tk && ot.tk.L ? ot.tk.L[0] : ot.x) - RT.x,
          oZ = (ot.tk && ot.tk.L ? ot.tk.L[1] : ot.z) - RT.z,
          ol = oX * cR - oZ * sR,
          oz = oX * sR + oZ * cR;
        // where the shoulder wants this paw, kept on its own side of the other one (measured across her shoulders)
        const goal = (tx, tz) => {
          const ax = tx - ol,
            az = tz - oz,
            across = (ax * c - az * s) * sg;
          if (across < 0.21) {
            const m = (0.21 - across) * sg;
            tx += m * c;
            tz -= m * s;
          }
          return feetC.fence([RT.x + tx * cR + tz * sR, RT.z - tx * sR + tz * cR]);
        };
        const rx_ = mx_ + a * c + b * s,
          rz_ = mz_ - a * s + b * c;
        if (H > 0) {
          const vx = (rx_ - (o.lx ?? rx_)) / H,
            vz = (rz_ - (o.lz ?? rz_)) / H,
            g = 1 - Math.exp(-H * 12);
          o.gx = (o.gx || 0) + (vx - (o.gx || 0)) * g;
          o.gz = (o.gz || 0) + (vz - (o.gz || 0)) * g;
          o.lx = rx_;
          o.lz = rz_;
          const sp = Math.hypot(o.gx, o.gz),
            [nx, nz] = goal(rx_, rz_),
            D = Math.hypot(nx - o.x, nz - o.z);
          if (!o.tk && !ot.tk && u > 0.12 && D > (sp < 0.12 ? 0.03 : 0.24))
            o.tk = { t: 0, x: o.x, z: o.z, L: goal(rx_ + o.gx * hop, rz_ + o.gz * hop) };
          if (o.tk) {
            const k = o.tk;
            k.t = Math.min(1, k.t + H / hop);
            const e = ss(0, 1, k.t),
              w = Math.sin(Math.PI * k.t),
              d = Math.min(1, Math.hypot(k.L[0] - k.x, k.L[1] - k.z) / 0.35);
            o.x = mix(k.x, k.L[0], e);
            o.z = mix(k.z, k.L[1], e);
            o.tl = w * mix(0.05, 0.125, d);
            o.mt = -0.3 * w * d;
            o.tp = 0.32 * w * d;
            if (k.t >= 1) {
              o.tk = null;
              o.tl = 0;
            }
          }
        }
        const ax = o.x - RT.x,
          az = o.z - RT.z;
        lx = ax * cR - az * sR;
        lz = ax * sR + az * cR;
      } else {
        if (o.tk) {
          o.y = Math.max(o.y, o.tl || 0);
          o.tl = 0;
          o.tk = null;
        }
        o.lx = o.lz = undefined;
        o.gx = o.gz = 0;
        if (o.tl) o.tl *= 0.8;
      }
      F[1] += o.tl || 0;
      F[0] = lx;
      F[2] = lz;
      F[1] += o.y + o.g - RT.y;
      F[3] += o.mt * mix(0.3, 1, k);
      F[4] += o.tp * mix(0.4, 1, k);
      F[5] += o.r - RT.yaw;
    }
    const cq = wq[ID.chest];
    headQ.copy(
      rot(look.p * P.la + P.hp + 0.022 * C_(0.3, 2), look.y * P.la + P.hy + P.cu, look.r * P.la + P.hr),
    );
    const cy = P.cu,
      cc = Math.cos(cy),
      cs_ = Math.sin(cy),
      mx_ = (wp[ID.humL].x + wp[ID.humR].x) / 2,
      mz_ = (wp[ID.humL].z + wp[ID.humR].z) / 2;
    const Yp = (v) => v.applyAxisAngle(new V(0, 1, 0), cy * 0.6); // elbows lie along the curve of her side
    for (const [n, k] of [
      ['nk1', 0.32],
      ['nk2', 0.68],
      ['head', 1],
    ]) {
      const i = ID[n];
      place(i);
      wq[i].copy(cq).slerp(headQ, k);
      if (n !== 'head') wq[i].multiply(rot(P.np));
    }
    for (const s of ['L', 'R']) {
      const sd = s === 'L' ? 1 : -1,
        F_ = feet['f' + s],
        fz = F_[2] - sz - P.f[2] * Gr.G.L;
      {
        const e = P['f' + s.toLowerCase()];
        for (let i = 0; i < 6; i++) F_[i] += e[i] * (i === 0 || i === 5 ? sd : 1);
        if (cy) F_[5] += cy;
        const q = REACH[s];
        if (q && q.k > 0) {
          for (let i = 0; i < 3; i++)
            F_[i] = mix(F_[i], q.p[i], i === 1 ? 1 - (1 - clamp(q.k)) ** 1.6 : clamp(q.k) ** 1.5);
          F_[2] += 0.34 * Math.sin(Math.PI * clamp(q.k)) * ss(1.3, 0.9, wp[ID['hum' + s]].y + 0.0);
          F_[1] = Math.max(F_[1], 0.12);
          F_[3] = mix(F_[3], q.m, q.k);
          F_[4] = mix(F_[4], q.t, q.k);
          F_[5] += (q.y || 0) * q.k;
          if (life.act?.n !== 'groom') touch.reach(F_, s, clamp(q.k * 1.5));
        }
      }
      /* the blade is slung in muscle, not jointed: it swings with the leg and stands up above the spine when the chest sinks */ const lo =
        ss(1.05, 0.35, P.sh) * (1 - ss(0.12, 0.6, feetC.s['f' + s].y));
      fk('scap' + s, rot(P.sc - clamp(F_[2] - sz, -1.1, 1.1) * mix(0.12, 0.36, w), 0, 0));
      wp[ID['scap' + s]].addScaledVector(new V(0, 1, 0).applyQuaternion(cq), -0.05 * lo);
      wp[ID['scap' + s]].y += 0.07 * (s === 'L' ? 1 : -1) * C_(0.93);
      const rk = REACH[s] ? ss(0, 0.6, REACH[s].k) : 0;
      // toes that point down need room above the floor
      for (const [F, f] of [
        [F_, 'f'],
        [feet['h' + s], 'h'],
      ])
        F[1] = Math.max(F[1], feetC.s[f + s].g - RT.y + 0.1 + 0.19 * Math.sin(clamp(F[4], 0, 1.4)));
      limb(
        s,
        'hum',
        'rad',
        'carp',
        'fpaw',
        feet['f' + s],
        Yp(new V(sd * mix(0.1, 0.55, rk), mix(-0.35, -1, rk), mix(-1, -0.45, rk))),
        BK,
      );
      limb(s, 'fem', 'tib', 'hock', 'hpaw', feet['h' + s], new V(sd * P.kn, 0.25 * P.kn, 1), FW);
    }
    // tail: world-space heading and elevation per joint, kept off the floor
    const [h0, h1, e0, e1] = P.tail;
    let first = true;
    touch.place();
    // the tail rests, then its tip gets busy for a few seconds
    tipK = Math.max(idle.tip, ss(0.35, 1.1, Math.sin(t * 0.29) + 0.6 * Math.sin(t * 0.47 + 1)));
    for (let i = 0; i < S.TN; i++) {
      const b = ID['t' + i],
        s = i / (S.TN - 1),
        wv = reduce
          ? 0
          : Math.sin(t * 1.25 - s * 2.6) * (0.4 + 0.6 * tipK) +
            tipK * s ** 3 * Math.sin(t * 3.1 - s * 2) * 0.8;
      if (first) {
        place(b);
        first = false;
      }
      let hd =
        -(h0 * ss(0, 0.25, s) + h1 * Math.pow(s, 0.9)) +
        wv * (0.05 + 0.24 * s * s) * (P.hip[1] < 1.2 ? 0.55 : 1) +
        0.17 * Math.sin(ph * TAU + 1 - s * 2.2) * Math.sqrt(s) * w * (st.sway ?? 1) +
        P.ta * (Math.sin(t * 7.5 - s * 3.2) * (0.18 + 0.75 * s * s));
      let el =
        mix(e0, 1.25, P.tup || 0) * (0.62 + 0.38 * ss(-0.02, 0.36, s)) +
        e1 * Math.pow(s, 1 + 0.65 * ss(-1.2, -2.2, e1)) +
        (reduce ? 0 : Math.sin(t * 0.8 - s * 2) * 0.07 * s);
      if (st.tailPitch) el += st.tailPitch;
      const L = seg('t0', 't1').length();
      const lim = (0.17 - wp[b].y) / L;
      const dy = Math.max(Math.sin(el), clamp(lim, -1, 0.9)),
        ch = Math.sqrt(1 - dy * dy) * (Math.cos(el) < 0 ? -1 : 1);
      const d = tailSim(i, new V(Math.sin(hd) * -ch, dy, -Math.cos(hd) * ch), wp[b], clamp(lim, -1, 0.9));
      if (touch.tail(i, wp[b], d, L, RT, clamp(lim, -1, 0.9)) && PH.tail[i]) {
        // what it lies against also stops it
        const T = PH.tail[i],
          w = d.clone().applyAxisAngle(UP, RT.yaw),
          k = w.x * T.v[0] + w.y * T.v[1] + w.z * T.v[2];
        T.d = w.toArray();
        T.v = T.v.map((v, j) => (v - k * T.d[j]) * 0.8);
      }
      /* the pole turns with the bend, so a tail carried past upright does not flip over */ aim(
        b,
        d,
        new V(Math.sin(hd) * dy, ch, Math.cos(hd) * dy),
        seg('t0', 't1'),
        new V(0, 1, 0),
      );
      if (i < S.TN - 1) wp[b + 1].copy(wp[b]).addScaledVector(d, seg('t0', 't1').length());
    }
    // muscles: shorter than at rest means fatter (constant volume)
    const mv = U.uMu.value;
    S.MUSCLES.forEach((M, k) => {
      const [a, b] = ma[k];
      a.copy(mA[k][0]).sub(bind[M.a]).applyQuaternion(wq[M.a]).add(wp[M.a]);
      b.copy(mA[k][1]).sub(bind[M.b]).applyQuaternion(wq[M.b]).add(wp[M.b]);
      mv[k] = clamp(Math.sqrt(mlen[k] / Math.max(a.distanceTo(b), 0.05)) - 1, -0.3, 1.3);
    });
    mv[NM] = 0.0155 * P.bz * (1 + 0.8 * PH.ex) * idle.b.v;
    RQ.setFromAxisAngle(new V(0, 1, 0), RT.yaw);
    for (let i = 0; i < NB; i++) {
      wp[i].applyQuaternion(RQ);
      wp[i].x += RT.x;
      wp[i].y += RT.y;
      wp[i].z += RT.z;
      wq[i].premultiply(RQ);
    }
    touch.place();
    bTex.needsUpdate = true;
    const B = BT,
      c = new V();
    for (let i = 0; i < NB; i++) {
      M4.makeRotationFromQuaternion(wq[i]);
      const e = M4.elements;
      c.copy(bind[i]).applyQuaternion(wq[i]);
      for (let r = 0; r < 3; r++) {
        B[i * 12 + r * 4] = e[r];
        B[i * 12 + r * 4 + 1] = e[r + 4];
        B[i * 12 + r * 4 + 2] = e[r + 8];
        B[i * 12 + r * 4 + 3] = wp[i].getComponent(r) - c.getComponent(r);
      }
    }
  }
  // after any change of measurements: move the joints and muscle anchors to match
  const reBind = () => {
    Gr.prep();
    const o = [0, 0, 0];
    BONES.forEach((b, i) => {
      Gr.warp(...b.b, null, 0, b.n === 'head' ? 1 : 0, o);
      bind[i].set(...o);
    });
    mA = S.MUSCLES.map((M) =>
      [M.pa, M.pb].map((p) => {
        Gr.warp(...p, null, 0, 0, o);
        return new V(...o);
      }),
    );
    mlen = mA.map(([a, b]) => a.distanceTo(b));
  };
  reBind();
  const lay = (n) => {
    const k = n;
    if (layC[k] && layC[k].v === layV) return layC[k].f;
    const a = st.walk;
    st.walk = 0;
    const f = solve(POSES[k], 0, 0);
    st.walk = a;
    layC[k] = { v: layV, f };
    return f;
  };
  const setPose = (n, d = 1.25, still) => {
    if (!POSES[n]) return;
    const f = st.name;
    if (n === 'walk') {
      d = life.mood === 'run' ? 0.28 : 0.42;
      st.walk = Math.max(st.walk, 0.05);
      feetC.mv = null;
      st.ph = f === 'crouch' ? FIRST.spring : (FIRST[life.mood] ?? FIRST.walk);
      feetC.gait = gaitOf(0, 0, life.mood === 'trot' ? 1 : 0, life.mood === 'run' ? 1 : 0);
      for (const q of FT) {
        feetC.s[q].sw = null;
        feetC.s[q].cy = 0;
        feetC.s[q].c = undefined;
      }
    } else if (!still) {
      const sg = stageOf(f, n);
      if (sg) d = sg.d * (st.q.length && n !== 'stand' ? 0.88 : 1);
      // asked, she is prompt; left to herself she takes her time; and never twice the same
      d *= (life.brisk ? 0.95 : 1.2) + 0.15 * R();
      d = feetC.move(f, n, d, st.q.length && st.q[0][0] === 'walk');
    }
    // what is already moving carries on into the new movement for a moment
    st.mom = still || !st.vel ? null : { v: st.vel, T: Math.min(d, 0.4) };
    st.d = d;
    st.src = f;
    st.from = clone(st.cur || POSES[f]);
    st.to = POSES[n];
    st.k = 0;
    st.name = n;
  };

  await stage('coat');
  const strandGeo = (seg) => {
    const p = [],
      ix = [];
    for (let i = 0; i <= seg; i++) {
      p.push(-1, i / seg, 0, 1, i / seg, 0);
      if (i < seg) {
        const a = i * 2;
        ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    const G = new THREE.InstancedBufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    G.setIndex(ix);
    return G;
  };
  let shBust;
  const furs = [];
  class Fur {
    constructor(n, rig) {
      this.n = 0;
      this.a = {
        root: new Float32Array(n * 3),
        nrm: new Float32Array(n * 3),
        d0: new Float32Array(n * 3),
        d1: new Float32Array(n * 3),
        par: new Float32Array(n * 4),
        tint: new Float32Array(n * 3),
      };
      if (rig)
        Object.assign(this.a, {
          si: new Uint8Array(n * 4),
          sw: new Float32Array(n * 4),
          mu: new Float32Array(n * 4),
        });
      this.rig = rig;
    }
    add(r, n, d0, d1, len, wid, ao, sh, w, t) {
      const i = this.n++,
        a = this.a;
      a.root.set(r, i * 3);
      a.nrm.set(n, i * 3);
      a.d0.set(d0, i * 3);
      a.d1.set(d1, i * 3);
      a.par.set([len, wid, ao, sh], i * 4);
      a.tint.set(t, i * 3);
      if (this.rig)
        for (const k of ['si', 'sw', 'mu']) for (let q = 0; q < 4; q++) a[k][i * 4 + q] = w[k][w.i * 4 + q];
    }
    build(seg = 5, lid, ph) {
      const G = strandGeo(seg),
        // needed on both sides of the cut in the vertex shader (strands.js)
        each = ph ? 'F=vec3(uv4.xy+uv4.zw*(t-.25*t*t)*1.33,fw);' : '';
      if (ph) {
        G.setAttribute('uv4', new THREE.InstancedBufferAttribute(ph.uv.subarray(0, this.n * 4), 4));
        G.setAttribute('fw', new THREE.InstancedBufferAttribute(ph.fw.subarray(0, this.n), 1));
        G.setAttribute('jq', new THREE.InstancedBufferAttribute(ph.jq.subarray(0, this.n * 4), 4));
      }
      for (const k in this.a) {
        const s = /par|si|sw|mu/.test(k) ? 4 : 3;
        G.setAttribute(k, new THREE.InstancedBufferAttribute(this.a[k].subarray(0, this.n * s), s));
      }
      G.instanceCount = this.n;
      const M = new THREE.ShaderMaterial({
        uniforms: { ...U, ...(lid || {}), uFat: { value: this.fat || 2.1 } },
        alphaToCoverage: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.ZeroFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        side: THREE.DoubleSide,
        vertexShader:
          (this.rig ? SKIN : 'uniform float uT;') +
          (lid ? 'uniform float uOpen,uSd;' : '') +
          (this.rig || lid ? '' : 'uniform vec4 uBl[15];') +
          SHD +
          `
  ${ph ? 'attribute vec4 uv4;attribute float fw;attribute vec4 jq;varying vec3 F;' : ''}uniform vec4 uPet;uniform vec3 uPetD;uniform float uFat;attribute vec3 root,nrm,d0,d1,tint;attribute vec4 par;varying vec3 N,T,C,W;varying vec3 O;varying vec3 Q;
  void main(){float t=position.y,L=par.x,tl_=${this.rig && !ph ? `step(${ID.t0}.-.5,si.x)` : '0.'},sd0=0.;${each}mat3 R=mat3(modelMatrix);
   vec3 fd=vec3(0.),fs=fd,rollV=vec3(0.,0.,1.);float fq=0.,fa=0.,fw=0.,rollK=0.;
   ${lid ? `vec2 q=normalize(root).xy;q.x*=uSd;vec2 g=mat2(.874,-.486,.486,.874)*q;float a_=clamp(g.x/.788,-1.,1.),r_=sqrt(max(0.,1.-a_*a_)),gp=max(g.y-r_*mix(-.30,.634,uOpen),-r_*mix(.36,.634,uOpen)-g.y);L*=smoothstep(.05,.16,gp)*mix(1.,smoothstep(1.14,1.34,length(vec2(g.x/.813,g.y/.675))),step(.45,uOpen))*mix(1.,smoothstep(.075,.12,length((q-vec2(-.70,-.52))*vec2(1.25,.72))),step(.4,uOpen));` : ''}
   ${this.rig ? 'mat4 M=skM();R=R*mat3(M);vec3 n=normalize(R*nrm);' + (ph ? 'float jk=jawK(root,jq);' : 'float ji;vec3 jb=jawB((M*vec4(root+nrm*(1.+(bulge()-1.)/length(nrm)),1.)).xyz,ji);L*=1.-ji;') + 'vec3 p=(modelMatrix*' + (ph ? 'M*vec4(earP(jawP(root,jk,jq.y))' : 'vec4(jb') + ',1.)).xyz+jig(root)' + (ph ? '+n*(bulge()+length(nrm)-1.)' : '') + ';' : 'vec3 n=normalize(R*nrm);vec3 p=(modelMatrix*vec4(root,1.)).xyz;'}
   ${ph ? 'vec2 eA=earN(root);vec3 a=normalize(R*earR(jawR(d0,jk),eA)),b=normalize(R*earR(jawR(d1,jk*.85),eA));n=normalize(R*earR(jawN(root,nrm,jk),eA));a=normalize(a+n*.7*jq.z*min(1.,uJaw*3.));' : 'vec3 a=normalize(R*d0),b=normalize(R*d1);'}vec3 rt=p;${ph ? 'L*=(1.-jq.z*mix(.35,.75,smoothstep(.12,.6,uJaw))*smoothstep(0.,.04,uJaw))*(1.+.9*uJaw*jq.x);' : ''}
   ${this.rig ? `vec3 lg=(texelFetch(uBT,ivec2(int(si.x+.5),1),0)*sw.x+texelFetch(uBT,ivec2(int(si.y+.5),1),0)*sw.y).xyz;{int bi=int(si.x+.5);lg+=clamp(cross(texelFetch(uBT,ivec2(${NB}+bi,1),0).xyz,p-texelFetch(uBT,ivec2(${NB * 2}+bi,1),0).xyz),-.8,.8);}b+=lg*min(1.,L*5.);float pw=uPet.w*smoothstep(.62,.05,distance(p,uPet.xyz));b+=uPetD*pw*1.3;a=normalize(a-n*pw*.35+uPetD*pw*.5);` : ''}
   b.x+=sin(uT*1.1+root.x*3.+root.y*2.3+root.z*2.)*.04;${this.rig && !ph ? `sd0=(1.-tl_)*smoothstep(.12,.24,L);vec3 gv=vec3(0.,-1.,0.);gv+=n*max(0.,n.y)*sd0;b+=gv*mix(mix(.62,1.9,sd0),.9,tl_)*max(0.,L-.1);a+=gv*.22*sd0;a.y-=max(0.,a.y)*.55*sd0;b.y-=max(0.,b.y)*.75*sd0;b+=n*(max(0.,-.02-dot(b,n))*.8-max(0.,dot(b,n)-.16)*.7)*sd0;a+=n*(max(0.,.38-dot(a,n))-max(0.,dot(a,n)-.48)*.6)*sd0;` : 'b.y-=.62*max(0.,L-.1);'}
   ${
     this.rig
       ? `// sitting up, the fur below her jaw bunches into short curved folds: hair lifts, ends together in a lip and curls over the next fold
   float su=sitK()*smoothstep(.12,.2,L);{float o=su*smoothstep(.2,.42,abs(root.x))*smoothstep(-.1,.4,root.z)*smoothstep(1.4,1.7,root.y)*smoothstep(2.85,2.6,root.y);b-=n*max(0.,dot(b,n)+${ph ? '.45' : '.12'})*.9*o;a-=n*max(0.,dot(a,n)-.22)*.8*o;L*=1.-${ph ? '.45' : '.25'}*o;}{vec3 r0=root+nrm*(1.-1./length(nrm)),e=r0-vec3(0.,2.95,1.6);e.x*=.8;fa=smoothstep(1.,1.25,r0.z)*smoothstep(1.6,1.85,r0.y)*smoothstep(2.62,2.5,r0.y)*smoothstep(.66,.42,abs(r0.x))*su*(1.-smoothstep(0.,.3,uJaw));
   if(fa>.01){float el=length(e),th=atan(e.x,-e.y),w=th*11.+el*9.+1.2*sin(el*9.+th*4.);fw=sin(w);fq=el/0.24+.6*sin(th*7.+1.)-.5*abs(fw);float r=floor(fq);fq-=r;fa*=0.55*mix(.35,1.,smoothstep(-.6,.6,sin(th*7.+r*2.4)));
   fd=R*e/el;fd=normalize(fd-n*dot(fd,n));fs=cross(n,fd);fs*=sign(dot(fs,R*vec3(1.,0.,0.)))*cos(w)*sign(fw);p+=n*(.17*fq-.08)*fa;L=mix(L,.30*(1.05-fq)+.18,fa);a=mix(a,fd+n*.6,fa*.8);b=mix(b,fd-n*.4+fs*.25,fa*.85);}}`
       : ''
   }
   if(tl_>.5)b+=a*max(0.,.75*length(b)-dot(a,b));
   ${
     this.rig && !ph
       ? `// folded, the back of her shin lies hidden against the thigh, so its feathers must not stick out through it
   if(root.z<-.9&&root.y>.5&&root.y<1.6&&nrm.z<.03){int f_=root.x>0.?${ID.femL}:${ID.femR};float sw_=0.,c_=0.;for(int k=0;k<4;k++){int q=int(si[k]+.5)-f_;if(q==1||q==2)sw_+=sw[k];}for(int k=0;k<3;k++)c_+=texelFetch(uBT,ivec2(f_*3+3+k,0),0).y*texelFetch(uBT,ivec2(f_*3+k,0),0).z;L*=1.-smoothstep(.45,.85,c_)*smoothstep(.15,.4,sw_)*smoothstep(.03,-.1,nrm.z);n=normalize(n+vec3(0.,.8,0.)*sitK()*smoothstep(.45,.2,length(root.yz-vec2(1.24,-1.5))));}`
       : ''
   }
   p.y-=uGY;if(uUn<.5&&p.y<L*2.){float h=max(0.,p.y-.012)/max(L,1e-3),k;vec2 f=normalize(a.xz+n.xz*.6+vec2(1e-4));k=max(0.,-1.6*h-a.y);a.y+=k;a.xz+=f*k*mix(.45,.2,tl_);h=k;k=max(0.,-a.y-b.y-2.*max(0.,p.y-.012)/max(L,1e-3));b.y+=k;b.xz+=f*k*mix(.3,.1,tl_);L*=1.-mix(.3,.5,tl_)*min(1.,h+k*.6);}p.y+=uGY; // a hair that would run into the floor bends early and comes to rest on it
   ${this.rig || lid ? '' : 'float bo=1.;if(rt.y-uGY<.3)for(int i=0;i<15;i++){vec3 d=uBl[i].xyz-rt;float q=uBl[i].w,l=dot(d,d);bo*=1.-.75*clamp(max(d.y,.05)*q*q/(l*sqrt(l))*1.1,0.,1.);}'}
   float sk=shade(rt+n*.16,.01,${ph ? '.19' : '.11'});vec2 O_=vec2(par.z*groundAO(rt,n)${this.rig || lid ? '' : '*bo'}${this.rig && !ph ? '*mix(1.,.55+.45*sk,smoothstep(.75,-.35,n.y))*mix(1.,.8,smoothstep(.1,-.8,n.y))' : ''},mix(.90,1.,sk));
   ${this.rig && !ph ? 'vec3 bm=root+L*(d0*.375+d1*.125);rollK=step(.5,smoothstep(.75,1.,bm.z)*smoothstep(2.05,1.8,bm.y)*smoothstep(.1,.5,normalize(nrm).z));rollV=normalize(R*mix(vec3(0.,.78,-.62),vec3(1.,0.,0.),rollK));' : ''}
//@STRAND
  ${this.rig && !ph ? 't+=.09*sin(6.2832*t)*tl_;' : ''}p+=L*(a*(t-.5*t*t)+b*.5*t*t);vec3 tg=normalize(mix(a,b,t));${ph ? '' : '{float ph_=sin(root.x*7.3+root.z*5.1)*2.+root.y*6.1+fract(par.y*7919.)*.9,am=smoothstep(.08,.30,L)*mix(.085+.08*smoothstep(.8,1.1,root.z)*smoothstep(2.1,1.8,root.y),.1,tl_),om=mix(5.,7.5,fract(par.y*331.))*mix(1.,.5,tl_);vec3 sd_=normalize(cross(tg,n)+vec3(1e-4));p+=sd_*L*am*t*sin(ph_+om*t);tg=normalize(tg+sd_*am*(sin(ph_+om*t)+om*t*cos(ph_+om*t)));}'}{float fl=uGY+.008+.02*fract(par.y*9000.);if(uUn<.5&&p.y<fl)p.y=fl;}
   vec3 v=normalize(cameraPosition-p);float dist=length(cameraPosition-p);float wd=max(par.y*uFat,dist*${this.fine ? '.00105' : '.0007*min(1.,uFat*.55)'})*(1.-t*t*${this.fine ? '.4' : this.rig && !ph ? 'mix(.86,.97,tl_)*mix(1.,1.6-.6*t*t,tl_)' : '.86'})*step(1e-5,L)${this.rig && !ph ? '*(1.+.6*fa)*(t<.01?mix(1.,.2,sd0):1.);p-=n*.04*sd0*step(t,.01)' : ''};
   p+=normalize(cross(tg,v))*position.x*wd*.5;Q=vec3(position.x,t,fract(par.y*91357.+root.x*37.));N=n;T=tg;C=tint*mix(par.w,1.,smoothstep(.1,.95,t)*.75);W=p;${this.rig ? 'if(fa>.01){float q=min(1.1,fq+L*t/0.276);N=normalize(n+fd*fa*mix(.5,-.7,smoothstep(.5,1.1,q))-fs*fa*.3);C*=1.-fa*0.52*max(smoothstep(1.,.25,q),.6*smoothstep(.45,.05,abs(fw)));}' : ''}${
     this.rig && !ph
       ? `
   vec3 bp=root+L*(d0*(t-.5*t*t)+d1*.5*t*t);
   // a few long clumps flow from shoulder to hip, and down her breast between the front legs: soft rolls in the light, not lines
   {float fr=smoothstep(.75,1.,bp.z)*smoothstep(2.05,1.8,bp.y)*smoothstep(.1,.5,normalize(nrm).z),u=.78*bp.y-.62*bp.z,k=.62*bp.y+.78*bp.z,ph_=mix(u*19.-1.4*sin(k*2.4-bp.x)+.8*sin(u*6.-k*5.),bp.x*(46.-24.*(bp.y-1.3))+.9*sin(bp.y*7.+bp.x*4.)+.8*sin(bp.y*3.),rollK),
   am=max(1.7*smoothstep(.5,1.,fr),smoothstep(.85,.5,bp.z)*smoothstep(1.,.7,normalize(nrm).y))*(1.-tl_)*smoothstep(1.1,1.4,bp.y+step(bp.z,-.6)*.55)*smoothstep(.12,.2,L)*smoothstep(-.9,.6,sin(u*5.-k*3.3+bp.x*2.));
   C*=1.-.09*am*pow(.5-.5*sin(ph_),2.5);N=normalize(N-rollV*am*.29*cos(ph_));}`
       : ''
   }O=vec3(O_,t);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader:
          LIT +
          `${ph ? EBT + 'varying vec3 F;' : ''}varying vec3 N,T,C,W,O,Q;float hh(float n){return fract(sin(n*91.7)*43758.5);}
  void main(){${ph ? 'gF=F.z;' : ''}vec3 v=normalize(cameraPosition-W),t=normalize(T);
   // every ribbon is combed into five separate hairs that end at different lengths
   float u=(Q.x*.5+.5)*6.,id=min(5.,floor(u)),f=u-id-.5,hr=hh(id+Q.z*57.),h2=hh(id*3.1+Q.z*131.),tl=.66+.34*hr,aa=max(fwidth(u),1e-4);
   float wh=.47*sqrt(max(0.,1.-pow(min(O.z/tl,1.),2.6))),cv=smoothstep(wh+aa*.6,wh-aa*.6,abs(f+(h2-.5)*.22*O.z))*step(O.z,tl);
   float far=smoothstep(.45,1.3,aa);${this.fine ? 'cv=(1.-O.z*O.z*O.z)*(.45+.4*hh(Q.z*31.))*(1.-.35*abs(Q.x));' : 'cv=mix(cv' + (ph ? '' : '*(1.-.7*smoothstep(.78,1.,O.z))') + ',(1.-O.z)*' + (ph ? '1.25*(1.-.35*abs(Q.x))' : '(1.4+.7*O.z)*(1.-abs(Q.x)*mix(.15,1.,smoothstep(.3,.9,O.z)))') + ',far);'}if(cv<.2)discard;
   vec3 sd=normalize(cross(t,v));float sf=${ph ? '1.-F.z' : '1.'};vec3 n=normalize(N+${ph ? 'mix(.38,.26,sf)*(uKey-t*dot(uKey,t))' : '.13*(uKey-t*dot(uKey,t))+.09*uKey'}+sd*(f*mix(.7,.35,sf)*(1.-far)+Q.x*mix(.15,.07,sf)*(1.-far*.7)));float occ=mix(mix(.82,${this.rig && !ph ? '.97' : '.93'},sf),1.,smoothstep(0.,.75,O.z))*mix(mix(.93+.1*hr,.965+.05*hr,sf),1.,far);
   vec3 al=C;${ph ? 'vec3 pc=face(F.xy);pc=mix(vec3(dot(pc,vec3(.3,.6,.1))),pc,.86);al=mix(C,pc*(.97+.10*hr),F.z);occ=mix(occ,1.,F.z*.85);n=normalize(mix(n,normalize(N),F.z*.6));' : ''}vec3 c=light(al*occ${this.rig ? '' : '*mix(.35,1.,min(1.,O.x))'},n,v,${this.rig && !ph ? 'mix(.08,1.,O.x)' : 'mix(mix(.35,.55,sf),1.,O.x)'},O.y);vec3 h=normalize(uKey+v);float s=pow(max(0.,1.-pow(dot(t,h),2.)),40.);c+=vec3(1.,.97,.93)*uKC*s*${ph ? 'mix(.09,.02,F.z)*O.z' : this.rig && !ph ? '.05*mix(.7,1.,O.z)' : '.06*mix(.45,1.,O.z)'}*O.y*(.5+hr);c+=vec3(1.,.93,.88)*uKC*pow(max(0.,dot(-v,uKey)*.5+.5),3.)*${ph ? 'mix(.14,.06,F.z)*O.z' : this.rig && !ph ? '.10*mix(.75,1.,O.z)' : '.12*mix(.4,1.,O.z)'}*O.y;gl_FragColor=vec4(c,cv);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
      });
      const o = new THREE.Mesh(G, M);
      o.frustumCulled = false;
      o.userData.fur = this.n;
      if (this.rig && !lid) {
        o.userData.cut = cut(M.vertexShader, each);
        o.userData.per = {};
        for (const k in { ...this.a, ...(ph && { jq: 1 }) }) {
          const q = G.attributes[k];
          o.userData.per[k] = new THREE.BufferAttribute(q.array, q.itemSize);
          if (/si|sw|mu|jq/.test(k)) G.deleteAttribute(k);
        }
      }
      furs.push(o);
      return o;
    }
  }
  // nearest lock of hair; with a flow f the locks are cells drawn out k times along it
  const lockAt = (x, y, z, cs, f, k = 1) => {
    const gx = Math.floor(x / cs),
      gy = Math.floor(y / cs),
      gz = Math.floor(z / cs);
    let bd = 9,
      b2 = 9,
      gh = 0,
      X = 0,
      Y = 0,
      Z = 0;
    for (let q = 0; q < 27; q++) {
      const ax = gx + (q % 3) - 1,
        ay = gy + (((q / 3) | 0) % 3) - 1,
        az = gz + ((q / 9) | 0) - 1,
        h = Math.sin(ax * 127.1 + ay * 311.7 + az * 74.7) * 43758.5,
        h1 = h - Math.floor(h),
        h2 = (h1 * 97.3) % 1,
        h3 = (h1 * 771.7) % 1,
        px = (ax + h1) * cs,
        py = (ay + h2) * cs,
        pz = (az + h3) * cs,
        d =
          (px - x) ** 2 +
          (py - y) ** 2 +
          (pz - z) ** 2 -
          (f ? (1 - 1 / k / k) * ((px - x) * f[0] + (py - y) * f[1] + (pz - z) * f[2]) ** 2 : 0);
      if (d < bd) {
        b2 = bd;
        bd = d;
        X = px;
        Y = py;
        Z = pz;
        gh = h1;
      } else if (d < b2) b2 = d;
    }
    const e = (Math.sqrt(b2) - Math.sqrt(bd)) / cs;
    return [[X, Y, Z], gh, bd, ss(0.22, 0, e), e];
  };
  // where a hair sits in its lock: how far ahead the middle is, the sideways axis, the offset to it, lock ids, distance, 1 on a parting
  const inLock = (x, y, z, n, f, cs, k) => {
    const [G, h, b, pt, ed] = lockAt(x, y, z, cs, f, k),
      e = [G[0] - x, G[1] - y, G[2] - z],
      sv = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
    return {
      a: dot(e, f),
      sv,
      s: dot(e, sv),
      h,
      h1: (h * 37.7) % 1,
      h2: (h * 91.3) % 1,
      h3: (h * 17.9) % 1,
      b,
      pt,
      ed,
    };
  };
  const NOLOCK = { a: 0, sv: [0, 0, 0], s: 0, h: 0.5, h1: 0.5, h2: 0.5, h3: 0.5, b: 0, pt: 0, ed: 1 };
  let furFit;
  const lowNoise = (x, y, z, f) => [
    Math.sin(x * f + 1.7 * Math.sin(y * f * 0.7 + 2)) + Math.sin(z * f * 1.3 + y * f * 0.5),
    Math.sin(y * f * 0.9 + 3 + 1.3 * Math.sin(x * f * 1.1)),
    Math.sin(z * f + 1.4 * Math.sin(x * f * 0.8 + y * f * 0.6)) + Math.sin(x * f * 1.2),
  ];
  {
    const I = m.I,
      P = m.P,
      nt = I.length / 3,
      MAP = [],
      cdf = new Float32Array(nt);
    let sum = 0;
    for (let i = 0; i < nt; i++) {
      const a = I[i * 3] * 3,
        b = I[i * 3 + 1] * 3,
        c = I[i * 3 + 2] * 3;
      const ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2];
      let ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const y = P[a + 1],
        z = P[a + 2];
      if (y > 2.85 && z > 1.3) ar *= z > 2.1 ? 6.5 : 3.4;
      else ar *= 1 + 0.5 * ss(1.5, 1.1, y) + 2.9 * ss(0.9, 0.2, y);
      // the skin over the thigh and knee stretches when she folds the leg, so it carries more hair
      ar *=
        1 +
        1.9 *
          ss(0.95, 1.2, y) *
          ss(1.95, 1.65, y) *
          ss(-1.35, -1.1, z) *
          ss(-0.3, -0.5, z) *
          ss(0.2, 0.3, Math.abs(P[a]));
      if (z < -1.8) ar *= 1 + 2.2 * ss(-1.75, -2.1, z);
      if (y > 1.2 && z > 0.45 && z < 1.7) ar *= 1.55;
      sum += ar;
      cdf[i] = sum;
    }
    const F = new Fur(COUNT, true);
    const CAT = BONES.map((b) =>
      /^(head)$/.test(b.n)
        ? 0
        : /^(rad|carp|fpaw)/.test(b.n)
          ? 2
          : /^(tib|hock|hpaw)/.test(b.n)
            ? 3
            : /^t\d/.test(b.n)
              ? 4
              : 1,
    );
    const grow = () => {
      const r = R() * sum;
      let lo = 0,
        hi = nt - 1;
      while (lo < hi) {
        const k = (lo + hi) >> 1;
        cdf[k] < r ? (lo = k + 1) : (hi = k);
      }
      let u = R(),
        v = R();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const a = I[lo * 3],
        b = I[lo * 3 + 1],
        d = I[lo * 3 + 2],
        g3 = (A, s, k) => A[a * s + k] * (1 - u - v) + A[b * s + k] * u + A[d * s + k] * v,
        vi = u > 0.5 ? b : v > 0.5 ? d : a;
      const x = g3(P, 3, 0),
        y = g3(P, 3, 1),
        z = g3(P, 3, 2),
        n = norm([g3(cn, 3, 0), g3(cn, 3, 1), g3(cn, 3, 2)]),
        X = Math.abs(x),
        hy = y - HO[1],
        hz = z - HO[2];
      const de = eyeD(x, y, z);
      let n0 = n.slice();
      if (hz > 0.6 && de < 0.084) return;
      const dn = Math.hypot(x, (hy - NOSE[1]) * 1.15, hz - NOSE[2]);
      if (dn < 0.062) return;
      const w = regW(vi);
      if (hy > 1.6 && R() < ss(0.1, 0.45, w[0])) return;
      const ts = clamp((S.TS - z) / 2.4),
        zo = S.zi(z);
      const face = ss(0.38, 0.86, hz),
        fc = faceAt(x, hy),
        fw = w[0] * ss(0.1, 0.45, n[2]) * ss(0.3, 0.55, hz) * ss(0.55, 0.95, fc[3]);
      if (R() < fw * face * 0.45) return;
      const leaf = (hy - (NOSE[1] - 0.062)) / 0.105;
      if (hz > 0.8 && leaf > 0 && leaf < 1 && X < mix(0.028, 0.092, leaf)) return;
      let lh = mix(0.19, 0.055, face);
      lh = mix(lh, 0.075, ss(2.8, 2.95, hy));
      lh = mix(lh, 0.52, ss(2.68, 2.4, hy) * ss(0.72, 0.36, hz));
      lh *= mix(0.45, 1, ss(0.12, 0.3, de));
      lh = Math.min(
        lh,
        0.028 + dn * 0.17,
        0.018 + 0.2 * Math.hypot(Math.max(0, X - 0.13), hy - 2.295, hz - 0.93),
      );
      const chest = ss(0.7, 1.2, z) * ss(3.25, 2.75, y),
        belly = ss(1.75, 1.45, y) * ss(-1.2, -0.7, zo);
      const rmp = ss(-1.1, -1.4, zo);
      const ruff = ss(0.55, 1.0, z) * ss(1.1, 1.7, y);
      let lt = mix(0.21, 0.31, Math.max(chest, belly, rmp));
      lt = mix(lt, 0.25, ruff);
      lt *=
        1 -
        0.3 *
          ss(1.95, 1.6, y) *
          ss(0.75, 1.0, y) *
          ss(-1.5, -1.15, zo) *
          ss(-0.35, -0.6, zo) *
          ss(0.16, 0.32, X) *
          ss(-0.2, 0.3, n[2]) *
          0.4;
      lt *= 1 - 0.3 * ss(1.75, 1.4, y) * ss(0.3, 0.6, z) * ss(0.2, 0.34, X);
      lt *= 1 - 0.38 * ss(0.0, -0.7, zo) * ss(1.75, 1.5, y) * ss(-1.35, -1.1, zo);
      const col_ = ss(0.62, 0.95, z) * ss(2.02, 2.3, y) * ss(3.0, 2.75, y);
      lt = mix(lt, 0.29, col_);
      const thr =
          ss(0.85, 1.15, z) *
          ss(1.85, 2.12, y) *
          ss(2.98, 2.7, y) *
          ss(-0.1, 0.35, n[2] - 0.4 * n[1]) *
          ss(0.36, 0.2, X),
        cf = ss(0.8, 1.05, z) * ss(2.1, 1.85, y) * ss(1.1, 1.35, y) * ss(0.1, 0.5, n[2]);
      lt = mix(lt, 0.3, thr);
      lt *= 1 - 0.12 * ss(1.75, 1.35, y) * ss(0.55, 0.95, z);
      lt *= 1 - 0.3 * ss(0.32, 0.42, X) * ss(2.35, 2.1, y) * ss(1.2, 1.5, y) * ss(0.35, 0.6, z);
      lt = mix(
        lt,
        0.26,
        0.75 * ss(-1.0, -1.35, zo) * Math.max(0, -n[2]) * ss(1.05, 1.35, y) * ss(2.0, 1.75, y),
      );
      const nb = w[1] * ss(2.0, 2.35, y) * ss(0.22, 0.62, z) * ss(0.45, -0.05, n[2]),
        sd_ =
          w[1] * ss(1.55, 1.95, y) * ss(2.6, 2.2, y) * ss(0.2, 0.7, z) * ss(0.2, 0.4, X) * ss(0.6, 0.2, n[2]);
      const cr = w[1] * ss(0.25, 0.6, z) * ss(1.45, 1.05, z) * ss(2.2, 2.45, y) * ss(0.05, 0.5, n[1]);
      lt = mix(lt, 0.27, nb);
      lt = mix(lt, 0.24, sd_ * (1 - nb));
      // the ruff is short enough to stand by itself: no fringe hangs from it over breast and shoulder
      lt *=
        1 -
        (0.3 + 0.2 * ss(2.0, 1.6, y) * ss(0.1, 0.5, n[2])) *
          w[1] *
          ss(0.7, 1.0, z) *
          ss(1.1, 1.4, y) *
          ss(3.0, 2.7, y) *
          ss(0.6, 0.2, n[1]);
      // what grows on the underside, between breast and leg, is short: seen from the side it would break the hem
      lt *= 1 - 0.55 * ss(-0.35, -0.75, n[1]) * ss(0.5, 0.75, z) * ss(1.1, 1.25, y) * ss(1.75, 1.6, y);
      const lf =
          mix(0.105, 0.155, ss(0.35, 1.2, y)) *
          mix(0.62, 1, ss(0.12, 0.36, y)) *
          (1 + 0.5 * Math.max(0, -n[2]) * ss(0.35, 0.75, y) - 0.25 * ss(0, 0.6, n[2])),
        lb =
          (mix(0.1, 0.24, ss(0.78, 1.05, y)) + 0.1 * ss(1.0, 1.25, y)) *
          mix(0.62, 1, ss(0.12, 0.36, y)) *
          (1 + 0.6 * Math.max(0, -n[2]) * ss(0.78, 1.0, y) - 0.25 * ss(0, 0.6, n[2])),
        lq =
          mix(0.42, 0.53, ss(0.03, 0.3, ts)) *
          mix(0.65, 1, ss(0, 0.16, ts)) *
          mix(1, 0.64, ss(0.72, 0.98, ts)) *
          (1 + 0.08 * Math.sin(ts * 17 + 1.3 * n[0] + 1.7 * n[1]) * ss(0.1, 0.35, ts));
      lt *= mix(1.12, 0.95, Math.max(nb, sd_, col_, thr));
      lt *= 1 + 0.1 * ss(1.9, 2.05, y) * ss(2.5, 2.3, y) * ss(0.9, 1.15, z) * ss(0.0, 0.4, n[2]);
      lt *=
        1 +
        -0.25 *
          ss(1.75, 1.5, y) *
          ss(1.05, 1.25, y) *
          ss(0.55, 0.9, z) *
          ss(0.34, 0.2, X) *
          ss(0.4, -0.1, n[1]);
      const jw = ss(0.75, 1.0, z) * ss(1.75, 2.1, y) * ss(-0.2, 0.25, n[2]) * ss(0.55, 0.3, X),
        vee =
          ss(0.8, 1.05, z) * ss(2.1, 1.85, y) * ss(1.1, 1.35, y) * ss(-0.15, 0.85, n[2]) * ss(1.95, 1.7, y);
      lt = mix(lt, 0.17, jw);
      lt = mix(lt, 0.33, vee * ss(0.4, 0.25, X));
      // back and flanks are sleek: seen from the side her outline is one smooth line
      lt *= 1 - 0.3 * ss(0.85, 0.35, zo) * ss(-1.75, -1.3, zo) * ss(1.2, 1.5, y) * ss(0.75, 0.2, n[1]);
      let len = w[0] * lh + w[1] * lt + w[2] * lf + w[3] * lb + w[4] * lq;
      const fh = norm([x - NOSE[0], hy - NOSE[1] - 0.12 * ss(2.6, 2.3, hy), (hz - NOSE[2]) * 1.1]);
      if (hy < 2.5) fh[1] -= 0.5 * ss(0.9, 0.5, hz);
      // the hair of the seat runs down and in, to the fold between the cushions
      const seat_ = w[1] * ss(-0.1, -0.6, n[2]) * ss(-1.0, -1.3, zo) * ss(1.1, 1.4, y) * ss(2.1, 1.9, y),
        down = Math.max(ss(2.1, 1.55, y), ss(-0.35, 0.6, z)),
        ft = [
          x * mix(0.25, -1.1, vee) - Math.sign(x) * 0.5 * seat_,
          mix(-0.6, -1.15, Math.max(chest, down)),
          mix(mix(-1, -0.42, down), 0.12, chest),
        ],
        ff = [x * 0.05, -ss(0.12, 0.3, y) - 0.12, ss(0.35, 0.12, y) * 1.2 - 0.15],
        fb = [Math.sign(x) * 0.05, -ss(0.12, 0.3, y) - 0.1, mix(-0.35, 1, ss(0.35, 0.12, y))],
        fq = [x * 1.2, -0.2, -1];
      let f = [0, 1, 2].map(
        (k) => w[0] * fh[k] + w[1] * ft[k] + w[2] * ff[k] + w[3] * fb[k] + w[4] * fq[k] * 1.1,
      );
      const k = dot(f, n);
      f = norm(f.map((q, i) => q - k * n[i]));
      // above the paws her legs are ruffled: small soft clumps that lie over each other
      const leg = (w[2] + w[3]) * ss(0.24, 0.42, y);
      len *= 1 + 0.12 * leg;
      // four toes: the hair parts between them, and little tufts stick out at the front
      let sole = 0;
      if (y < 0.075 && n[1] < -0.35 && w[2] + w[3] > 0.5) {
        const fr = zo > 0,
          q = X - (fr ? 0.33 : 0.36),
          r = zo - (fr ? 1.02 : -1.09);
        let e = 9;
        for (const [a, b, c, d] of [
          [0, -0.012, 0.082, 0.066],
          [0.056, -0.05, 0.046, 0.048],
          [-0.056, -0.05, 0.046, 0.048],
          [-0.106, 0.104, 0.038, 0.056],
          [-0.04, 0.164, 0.038, 0.056],
          [0.042, 0.164, 0.038, 0.056],
          [0.11, 0.098, 0.038, 0.056],
        ])
          e = Math.min(e, Math.hypot((q - a) / c, (r - b) / d));
        if (e < 0.84) return;
        sole = 1;
        const m = Math.exp(-((q * q) / 0.008 + (r - 0.085) ** 2 / 0.0028));
        len = mix(0.05, 0.12, m) * mix(1, 0.4, ss(0.1, 0.19, r));
        f = [(R() - 0.5) * mix(0.7, 1.1, m) + q * 2, -0.1, mix(0.45, 0.8, m)];
        sole = 1 + m;
      }
      let cleft = 0,
        tuft = 0,
        toe = 0,
        toeF = 0;
      if (!sole && y < 0.26 && w[2] + w[3] > 0.5) {
        const fr = zo > 0,
          cx = fr ? 0.33 : 0.36,
          cz = fr ? 1.02 : -1.09,
          q = X - cx,
          f0 = ss(cz + 0.05, cz + 0.14, zo) * ss(0.02, 0.05, y) * ss(0.22, 0.17, y);
        toeF = f0;
        for (const c of [-0.08, 0.002, 0.084]) {
          const e = (q - c) / 0.026,
            k = Math.exp(-e * e) * f0 * (c === 0.002 ? 1.15 : 0.6);
          cleft = Math.max(cleft, k);
          // every toe is round: its flanks turn toward the parting
          toe -= 0.55 * e * k * Math.sign(x);
        }
        tuft = ss(cz + 0.13, cz + 0.2, zo) * ss(0.1, 0.05, y);
        len *= (1 - 0.3 * cleft) * mix(1, 0.85, f0) * mix(0.5 - 0.2 * tuft, 1, ss(0.04, 0.11, y));
      }
      const L = clamp(len / 0.3),
        nz = lowNoise(x, y, z, 8),
        nf = lowNoise(x, y, z, 27);
      // hairs gather into locks: each one leans toward the nearest of a scattered set of lock tips
      const cs = mix(0.05, 0.125, clamp(len / 0.5)),
        [G3, gh, bd] = lockAt(x, y, z, cs, f, 1 + w[1]);
      const dl = [G3[0] - x, G3[1] - y, G3[2] - z],
        dn2 = dot(dl, n),
        f0 = f,
        ds = w[1] * dot(dl, f),
        nk_ = ss(0.15, 0.65, neckW(vi)),
        lk = ss(0.05, 0.16, len) * (1 - 0.2 * nk_),
        rl = [gh - 0.5, ((gh * 13.7) % 1) - 0.5, ((gh * 57.1) % 1) - 0.5];
      len *= mix(1, 0.74 + 0.5 * ((gh * 31.3) % 1), lk);
      const fluff =
          w[1] *
          ss(0.35, 0.8, z) *
          ss(1.25, 1.6, y) *
          (1 - 0.75 * Math.max(ss(0.1, -0.4, n[2]), ss(0.3, 0.7, n[1]))),
        // over her shoulders and the base of her neck wide wedges, narrow ones on the flank, short curls on the breast, almost none along the back
        bc_ = ss(0.75, 1.0, z) * ss(0.1, 0.5, n[2]) * ss(2.3, 2.0, y),
        wd_ = ss(0.1, 0.6, z) * (1 - ss(0.1, 0.5, n[2]) * ss(0.7, 1, z)),
        CL = mix(mix(mix(0.115, 0.18, wd_), 0.15, bc_), 0.115, leg * ss(1.2, 0.8, y)),
        Lk = Math.max(
          ss(0.17, 0.27, len) *
            (1 - w[4]) *
            ss(0.5, 1, w[1] + w[0] + w[3] * ss(0.6, 0.85, y)) *
            (1 - 0.75 * ss(0.62, 0.92, n[1]) * w[1] * (1 - 0.6 * wd_)),
          mix(0.9, 0.55, w[2]) * leg * ss(0.05, 0.09, len),
        ),
        wl = mix(1, mix(0.45, 1.1, Math.max(vee, ss(0.1, 1.4, lowNoise(x, y, z, 2.3)[0]))), w[1]),
        K4 = Lk > 0 ? inLock(x, y, z, n, f, CL, 2.1 + 0.8 * leg + w[1] * (1 - 1.6 * bc_)) : NOLOCK,
        sv = K4.sv,
        // a few long clumps run from shoulder to hip, and from her breast down between the front legs
        bc = w[1] * ss(0.85, 1.05, z) * ss(2.0, 1.8, y) * ss(0.1, 0.5, n[2]),
        bu = bc > 0 ? x : 0.78 * y - 0.62 * z,
        bv = bc > 0 ? y : -0.62 * y - 0.78 * z,
        bp =
          bc > 0
            ? x * (46 - 24 * (y - 1.3)) + 0.9 * Math.sin(y * 7 + x * 4) + 0.8 * Math.sin(y * 3)
            : bu * 19 + 1.4 * Math.sin(bv * 2.4 + x) + 0.8 * Math.sin(bv * 5 + bu * 6),
        ba =
          Math.max(bc, w[1] * ss(0.85, 0.5, z) * ss(0.95, 0.6, n[1])) *
          ss(1.15, 1.45, y) *
          ss(-0.9, 0.5, Math.sin(bv * 3.3 + bu * 5 + x * 2)),
        bs = Math.sin(bp) * ba,
        bd_ = Math.cos(bp) * ba,
        be = bc > 0 ? [1, 0, 0] : [0, 0.78, -0.62];
      // here and there the coat opens beside a lock: a wide soft gap
      const gap =
        Lk *
        w[1] *
        ss(0.74, 0.8, K4.h2) *
        ss(0.55, 0.1, K4.ed) *
        (0.35 + 0.65 * wd_) *
        (K4.s > 0 ? 1 : 0) *
        (1 - 0.7 * bc_) *
        (1 - ss(0.35, 0.65, n[1])) *
        ss(1.65, 1.9, y);
      len *= 1 - 0.2 * gap;
      // hairs of one lock end together: those that start further back are longer and lie on top
      len = mix(
        len,
        clamp(len * (0.8 + 0.4 * K4.h3) + K4.a, len * 0.5, len * 1.55),
        0.55 * Lk * (1 - 0.8 * leg),
      );
      for (let q = 0; q < 3; q++) rl[q] += sv[q] * (K4.h - 0.5) * (1.1 - 0.4 * fluff) * Lk * wl;
      const paw_ = (w[2] + w[3]) * ss(0.5, 0.25, y),
        pel = Math.max(paw_, 0.2 * leg),
        j = (0.07 + 0.07 * L) * (1 - 0.75 * paw_) * (1 - 0.5 * bc);
      // a paw is one smooth pelt, not locks
      for (let q = 0; q < 3; q++) {
        dl[q] = mix(dl[q], dn2 * n[q], 0.85 * pel);
        rl[q] *= 1 - 0.85 * pel;
      }
      f = f.map(
        (q, i) =>
          q +
          nz[i] * mix(0.1, 0.16, w[1]) * L +
          nf[i] * (0.05 + 0.12 * bc_) * L +
          rl[i] * (0.34 + 0.4 * bc_) * lk * mix(1, wl, w[1]) * (1 - 0.5 * bc) +
          (R() - 0.5) * 2 * j * (1 + 0.6 * w[1]),
      );
      const puff =
        w[0] * ss(2.62, 2.36, hy) * ss(0.66, 0.36, hz) * 0.35 +
        w[1] * 0.02 +
        w[4] * mix(-0.36, -0.2, ts) -
        (w[2] + w[3]) * 0.2 +
        // the fold behind the thigh opens when she sits: hair there stands off the skin
        0.9 *
          ss(0.12, 0.25, X) *
          ss(-1.15, -1.4, z) *
          ss(0.95, 1.1, y) *
          ss(1.65, 1.4, y) *
          ss(0.1, -0.4, n[2]) -
        0.14 * paw_ +
        0.05 * col_;
      const ctop = w[1] * ss(2.28, 2.5, y) * ss(0.45, 0.8, z) * ss(-0.35, 0.1, n[2]),
        nape = clamp(
          Math.max(col_ * 1.2, w[1] * ss(-0.1, 0.35, z) * ss(1.9, 2.2, y)) * ss(0.3, -0.4, n[2] - 0.7 * n[1]),
        ),
        lift =
          (mix(mix(0.5, 0.6, L), 0.2, w[1]) + (R() - 0.5) * 0.2 + puff) *
            (1 - 0.4 * nape) *
            (1 - 0.65 * ss(0.25, 0.75, n[1]) * w[1] * (1 - ss(0.45, 0.75, z))) *
            (1 - 0.55 * cf) *
            (1 - 0.45 * ctop) +
          0.5 * ss(0, 0.15, w[0]) * R() +
          (0.1 * thr + (0.3 * nb + 0.22 * sd_) * (1 - 0.75 * nk_)) * (1 - 0.8 * ctop);
      const flat = w[1] * (1 - Math.max(ss(0.45, 0.75, z), ss(0.02, 0.3, neckW(vi)))),
        top = w[1] * mix(ss(0.45, 0.95, n[1]) * 0.6, ss(0.35, 0.9, n[1]), flat),
        up = dot(f, n) * 0.65 * flat;
      f = f.map((q, i) => q - up * n[i]);
      const d0 = sole
          ? norm(f.map((q, i) => q + n[i] * (0.22 + 0.4 * (sole - 1))))
          : norm(f.map((q, i) => q * 0.75 + n[i] * (lift + 0.25) * (1 - 0.48 * top))),
        d1 = sole
          ? norm(f.map((q, i) => q + n[i] * (0.02 + 0.25 * (sole - 1))))
          : norm(
              f.map(
                (q, i) =>
                  q +
                  n[i] *
                    (0.14 - 0.08 * Lk + 0.1 * R() + puff * 0.85) *
                    (1 - 0.5 * nape) *
                    (1 - 0.45 * top) *
                    (1 - 0.5 * cf) +
                  n[i] * (0.1 * thr + (0.26 * nb + 0.16 * sd_) * (1 - 0.75 * nk_)) * (1 - 0.8 * ctop) +
                  ((dl[i] - dn2 * n[i] - ds * f0[i]) * (1.2 - 0.4 * Lk) * lk +
                    sv[i] * K4.s * Lk * mix(0.5, 1, wl) * (1 - jw)) /
                    len +
                  sv[i] * (K4.h1 - 0.5) * 0.9 * Lk * wl +
                  n[i] * (K4.h2 - 0.35) * 0.2 * Lk * (1 - 0.8 * top) -
                  n[i] * 0.07 * top * Lk +
                  be[i] * bd_ * 0.3,
              ),
            );
      if (w[4] > 0.4) {
        // the plume: hair as thick at the end as in the middle, laid along her tail and opening evenly, in soft wisps
        const o = 0.4 + 0.22 * ss(0.05, 0.3, ts) + 0.5 * R();
        for (let q = 0; q < 3; q++) {
          d0[q] = mix(d0[q], f[q] * 0.8 + n[q] * o, w[4]);
          d1[q] = mix(d1[q], f[q] + n[q] * (o - 0.3), w[4]);
        }
        const k = w[4] * ss(0.05, 0.3, ts),
          [G, h] = lockAt(x * 2.2, y * 2.2, z * 0.8, 0.17),
          e = [G[0] / 2.2 - x, G[1] / 2.2 - y, G[2] / 0.8 - z],
          en = dot(e, n);
        for (let q = 0; q < 3; q++)
          d1[q] +=
            k * (((q < 2 ? e[q] - en * n[q] : 0) * 0.7) / len + 0.3 * (((h * [1, 37.7, 91.3][q]) % 1) - 0.5));
        len *= 1 + k * (((h * 17.9) % 1) - 0.5) * 0.22;
      }
      const cap = w[4] * ss(0.15, 0.65, -n[2]) * ss(0.8, 0.95, ts);
      if (cap > 0) {
        const e = [(R() - 0.5) * 0.75 + n[0] * 0.35, (R() - 0.5) * 0.75 + n[1] * 0.35, -1];
        for (let q = 0; q < 3; q++) {
          d0[q] = mix(d0[q], e[q], cap);
          d1[q] = mix(d1[q], e[q] * (q < 2 ? 0.7 : 1), cap);
        }
        len = mix(len, 0.2, cap);
      }
      const stray =
        !sole && R() < 0.004 * (1 - 0.6 * w[4]) * lk * (1 - 0.8 * nape) * (1 - 0.5 * top) * (1 - 0.8 * nb);
      len *= 1 + 0.22 * bs * (bc > 0 ? ss(1.7, 1.4, y) : 0.4);
      len *= mix(mix(0.58 + R() * 0.5, 0.6 + R() * 0.52, w[4]), 0.67 + R() * 0.36, Lk);
      if (stray) {
        len *= 1.25;
        for (let q = 0; q < 3; q++) d1[q] += n[q] * 0.16 + (R() - 0.5) * 0.34;
      }
      const wid =
          mix(0.0052, 0.0092, L) *
          (1 + paw_ * mix(0.7, 0.8 * cleft - 0.35, toeF)) *
          clamp(Math.sqrt(216000 / COUNT), 1, 1.4) *
          (0.7 + 0.6 * R()) *
          (stray ? 0.38 : 1) *
          (1 - 0.45 * Math.max(chest, thr)) *
          (1 - 0.2 * w[4]) *
          (1 + 0.25 * Lk),
        br =
          (0.875 + R() * 0.022) *
          (1 + 0.05 * paw_ * (gh + R() - 1.2)) *
          (1 - 0.025 * w[1] * (1 - ss(0.1, 0.5, neckW(vi))));
      const pk = 0,
        lo2 =
          (1 - 0.15 * gap) *
          mix(1, mix(0.86, 0.96, w[1]), clamp(Math.sqrt(bd) / cs / 0.75) * lk * (1 - 0.9 * pel)) *
          (1 - 0.2 * Math.min(1, cleft)) *
          // under her body, and between the legs, less light gets in
          (1 -
            0.4 * seat_ * ss(0.12, 0.02, X) -
            0.1 * w[1] * ss(1.75, 1.5, y) * ss(-0.7, -1.0, zo) * ss(0.1, -0.5, n0[0] * Math.sign(x))) *
          (1 - (w[2] + w[3]) * (0.08 + 0.08 * ss(0.3, -0.6, n0[0] * Math.sign(x)))) *
          (1 - (0.1 + 0.1 * w[3]) * leg * Lk * ss(0.3, 0.95, Math.sqrt(K4.b) / CL)) *
          (1 - Lk * (0.1 - 0.02 * fluff) * mix(0.55, 1, wl) * ss(0.35, 0.95, Math.sqrt(K4.b) / CL)) *
          (1 + 0.05 * fluff * Lk * (((K4.h * 53.1) % 1) - 0.5));

      MAP.push(a, b, d, u, v);
      if (!sole && w[4] < 0.4) {
        // the coat gets thicker or thinner along the way: hair follows its surface, not the skin, or it would sink below it
        const e = [0, 1, 2].map((q) => P[b * 3 + q] - P[a * 3 + q]),
          h = [0, 1, 2].map((q) => P[d * 3 + q] - P[a * 3 + q]),
          c = occ[b * 2 + 1] - occ[a * 2 + 1],
          o = occ[d * 2 + 1] - occ[a * 2 + 1],
          ee = dot(e, e),
          eh = dot(e, h),
          hh = dot(h, h),
          D = ee * hh - eh * eh || 1,
          gr = [0, 1, 2].map((q) => ((c * hh - o * eh) * e[q] + (o * ee - c * eh) * h[q]) / D),
          gl = Math.min(1, 0.7 / (Math.hypot(...gr) || 1));
        const s0 = Math.max(0, dot(gr, d0) * gl),
          s1 = Math.max(0, dot(gr, d1) * gl);
        for (let q = 0; q < 3; q++) {
          d0[q] += n[q] * s0;
          d1[q] += n[q] * s1;
        }
        norm(n.map((v, q) => v - gr[q] * gl * 0.4 * (1 - w[2] - w[3]))).forEach((v, q) => (n[q] = v));
      }
      {
        // chest, neck and shoulders read as one round mass, not as the parts under the coat
        const k = 0.5 * w[1] * ss(0.5, 0.95, z) * ss(1.2, 1.6, y) * ss(0.2, 0.75, n[2]),
          q = norm([x, 0.12, z - 0.45]);
        if (k > 0) norm(n.map((v, i) => mix(v, q[i], k))).forEach((v, i) => (n[i] = v));
        const ct = g3(occ, 2, 1) - 0.012 * cleft + 0.006 * paw_;
        n[0] += toe + Math.sign(x) * seat_ * (0.35 * ss(0.1, 0.25, X) - 0.9 * ss(0.14, 0.04, X));
        // short dense fur on the paws catches the light tuft by tuft
        for (let q = 0; q < 3; q++) n[q] += rl[q] * 0.45 * paw_ * (sole ? 0 : 1 - 0.8 * toeF);
        // every lock is a soft roll of its own
        const r1 =
          (-0.95 * K4.s * Lk * (w[1] + 0.8 * leg) * mix(0.5, 1, wl) * (1 - 0.6 * Math.max(bc, jw))) / CL;
        for (let q = 0; q < 3; q++) n[q] += sv[q] * r1;
        norm(n).forEach((v, q) => {
          n[q] = v * (1 + ct);
          // the light sees the rolls, the roots stay evenly spread
          MAP.push(ct * (n0[q] - v));
        });
      }
      F.add(
        [x, y, z],
        n,
        d0,
        d1,
        len,
        wid,
        g3(occ, 2, 0),
        1 -
          Lk * (0.04 + 0.16 * fluff + 0.07 * leg) * K4.pt * wl -
          0.2 * gap -
          0.05 * paw_ +
          0.11 * toeF * (1 - cleft),
        { si, sw, mu, i: vi },
        [br * lo2, br * lo2 * 0.992, br * lo2 * 0.982].map((v, k) => mix(v, fc[k] * (1.1 + 0.16 * R()), fw)),
      );
    };
    for (let c = 0; c < COUNT * 0.8; c++) {
      if (c % 256 === 0) await breathe();
      grow();
    }
    await breathe();
    const fur = F.build(small ? 4 : 5);
    fur.userData.body = 1;
    const ra = fur.geometry.attributes.root,
      A = ra.array,
      mp = new Float32Array(MAP);
    cat.add(fur);
    furFit = () => {
      for (let i = 0, k = 0, o = 0; i < F.n; i++, k += 8, o += 3) {
        const a = mp[k] * 3,
          b = mp[k + 1] * 3,
          c = mp[k + 2] * 3,
          u = mp[k + 3],
          v = mp[k + 4],
          w = 1 - u - v;
        A[o] = LP[a] * w + LP[b] * u + LP[c] * v + mp[k + 5];
        A[o + 1] = LP[a + 1] * w + LP[b + 1] * u + LP[c + 1] * v + mp[k + 6];
        A[o + 2] = LP[a + 2] * w + LP[b + 2] * u + LP[c + 2] * v + mp[k + 7];
      }
      ra.needsUpdate = true;
    };
    furFit();
  }

  // ---------- the head rebuilt from her photo ----------
  // where her lips meet, head height by distance from the middle: down and out, then up at the corner
  const lipY = (X) =>
    2.23 - 0.025 * Math.sin((Math.min(1, X / 0.074) * Math.PI) / 2) + 0.95 * Math.max(0, X - 0.049) ** 1.5;
  // how far a point of her head follows the jaw (0 skull, 1 chin): the lips part along lipY and close to nothing at the corner, the skin around stretches
  const jawQ = (x, hy, hz, sg = 0) => {
    if (hz < 0) return [0, 0, 0, 0];
    const X = Math.abs(x),
      s = X / LX,
      d = hy - lipY(Math.min(X, 0.25)),
      k = s < 1 ? ((sg || d) > 0 ? Math.pow(1 - s ** 2.2, 0.5) : Math.pow(1 - s ** 2.1, 0.5)) : 0,
      e = 0.45 * ss(2.4, 1, s),
      J = ss(0.5, 0.2, X) * ss(-2.2, -0.56, Math.atan2(hy - JH[0], hz - JH[1])) * ss(0, 0.3, hz);
    const up = sg ? sg > 0 : d > 0,
      nt = 2.23 - lipY(Math.min(X, 0.074));
    const f = (k) =>
      up
        ? e * (1 - k) * ss(mix(0.09, 0.34, ss(0.2, 1, s)), 0, d) * ss(0.05, 0.35, hz)
        : mix(e + (1 - e) * k, J, ss(0, mix(0.03, 0.2, ss(0.4, 1, s)), -d));
    return [
      f(k),
      // the little notch under her nose is pulled straight as well
      (up
        ? (2.262 - 0.018 * Math.exp(-((X / 0.05) ** 2)) - lipY(Math.min(X, LX))) *
          Math.max(0, 1 - s ** 2.5) *
          ss(0.075, 0, d)
        : (nt - 0.025) * ss(0.12, 0, X) * ss(0.075, 0, -d)) * ss(0.5, 0.65, hz),
      hz > 0.5 ? ss(d > 0 ? 0.036 : 0.022, 0.003, Math.abs(d)) * ss(1.25, 1, s) : 0,
      f(k) - f(0),
    ];
  };
  let LIP = []; // the closed line of her lips from right to left, where the inside of her mouth is sewn on
  const EYEW = 0.018,
    EB = [0, 1].map((i) => {
      const e = BUST.eyes[i];
      return new V(e[0], e[1], (BUST.eyes[0][2] + BUST.eyes[1][2]) / 2 - 0.085);
    });
  //@EARS surface: an open cone between two rims, measured from the face, profile and back photos (head space, her left)
  const EAR = (() => {
    // the rim in one line: up the inner edge, round the soft tip, down the outer edge
    const RM = [
        [0.285, 2.85, 0.4],
        [0.276, 3.05, 0.446],
        [0.31, 3.183, 0.466],
        [0.408, 3.3, 0.442],
        [0.52, 3.412, 0.4],
        [0.625, 3.466, 0.342],
        [0.68, 3.416, 0.3],
        [0.69, 3.32, 0.258],
        [0.688, 3.21, 0.222],
        [0.666, 3.096, 0.192],
        [0.634, 2.978, 0.175],
        [0.592, 2.856, 0.186],
        [0.505, 2.735, 0.236],
      ].map(([x, y, z]) => {
        // a sixth shorter than the first photos suggested: measured in her video, from five camera positions
        const t = clamp((y - 2.86) / 0.606);
        return [x + 0.015 * t, y - 0.115 * t, z + 0.045 * t];
      }),
      rm = (u) => {
        const i = Math.min(11, u | 0),
          t = u - i,
          g = (q, k) => (q < 0 ? 2 * RM[0][k] - RM[1][k] : q > 12 ? 2 * RM[12][k] - RM[11][k] : RM[q][k]);
        return [0, 1, 2].map((k) => {
          const [a, b, c, d] = [g(i - 1, k), g(i, k), g(i + 1, k), g(i + 2, k)];
          return (
            0.5 *
            (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
          );
        });
      },
      face = [0.66, -0.28, 0.7]; // the way the opening looks: outward and forward
    const bk = [0.5, -0.2, 0.84];
    // s runs medial rim -> lateral rim, inn: 0 back skin, 1 inner skin
    const pt = (s, v, inn) => {
      const M = rm(v * 6),
        L = rm(12 - v * 6),
        q = Math.sin(Math.PI * s),
        u = (1 - Math.cos(Math.PI * s)) / 2,
        wd = Math.hypot(...M.map((a, k) => a - L[k])),
        D = wd * mix(0.55, 0.19, ss(0, 0.9, v)) * Math.pow(q, 0.85),
        p = M.map((a, k) => mix(a, L[k], u) - bk[k] * D);
      if (!inn) return p;
      // the inner skin lies nearer the middle of the opening, all the way round
      const e = p.map((a, k) => (M[k] + L[k]) / 2 - a),
        th = (mix(0.03, 0.012, v) * Math.pow(q, 0.45)) / (Math.hypot(...e) + 1e-4);
      return p.map((a, k) => a + e[k] * Math.min(th, 0.5));
    };
    const n0 = BU.n,
      nu = 20,
      nv = 26,
      p = [...BU.P],
      nn = [...BU.N],
      c = [...BU.C],
      ix = [...BU.I],
      K = [],
      row = nu * 2;
    for (const sd of [1, -1]) {
      const b0 = p.length / 3,
        add = (q, k, s, v, fold = 0) => {
          p.push(sd * q[0], q[1], q[2]);
          nn.push(0, 0, k > 1 ? 1 : -1);
          c.push(1, 1, 1, 0);
          K.push([k, s, v, fold]);
        },
        tri = (a, b, d) => (sd > 0 ? ix.push(a, b, d) : ix.push(a, d, b));
      for (let i = 0; i <= nv; i++)
        for (let j = 0; j < row; j++) {
          const v = 1 - Math.pow(1 - i / nv, 1.25) * 1,
            k = j <= nu ? 1 : 2,
            s = k < 2 ? j / nu : 2 - j / nu;
          add(pt(s, Math.min(v, 0.995), k - 1), k, s, v);
          if (i) {
            const a = b0 + (i - 1) * row + j,
              b = b0 + (i - 1) * row + ((j + 1) % row);
            tri(a, a + row, b);
            tri(b, a + row, b + row);
          }
        }
      // the back runs on down under the fur of the head
      for (let r = 1, o = b0; r <= 3; r++) {
        const b = p.length / 3;
        for (let j = 0; j <= nu; j++) {
          const q = pt(j / nu, 0, 0),
            w = Math.sin((Math.PI * j) / nu);
          add(
            [mix(q[0], 0.42, 0.2 * r) - 0.01 * r * w, q[1] - 0.08 * r, mix(q[2], 0.3, 0.2 * r) - 0.03 * r * w],
            1,
            j / nu,
            -0.1 * r,
          );
          if (j) {
            tri(o + j - 1, o + j, b + j - 1);
            tri(o + j, b + j, b + j - 1);
          }
        }
        o = b;
      }
      // the floor of the cup
      const f0 = p.length / 3,
        mid = pt(0.5, 0, 1),
        rim = (j) => (j === 0 ? b0 : b0 + nu * 2 - j);
      for (let r = 1; r <= 4; r++)
        for (let j = 0; j <= nu; j++) {
          const q = pt(j / nu, 0, 1),
            f = r / 4;
          add(
            q.map(
              (a, k) =>
                mix(a, mid[k] + face[k] * 0.09, f) - (k === 1 ? 0.12 * Math.sin((f * Math.PI) / 2) : 0),
            ),
            2,
            j / nu,
            -0.1 * f,
          );
          if (j) {
            const g = (rr, jj) => (rr ? f0 + (rr - 1) * (nu + 1) + jj : rim(jj)),
              a = g(r - 1, j - 1),
              b = g(r - 1, j),
              d = g(r, j - 1),
              e = g(r, j);
            tri(a, d, b);
            tri(b, d, e);
          }
        }
      // the little pocket at the foot of the outer edge, where the rim splits in two
      const c0 = p.length / 3,
        rows = 12,
        across = 5;
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= across; j++) {
          const a = i / rows,
            v = mix(0.36, 0.015, a),
            w = j / across,
            q = pt(1, v, 0),
            g = Math.sin(Math.PI * Math.pow(a, 0.8)) * 0.06,
            h = Math.sin(Math.PI * w * 0.62);
          add(
            [q[0] + g * w * 0.55, q[1] - g * w * 0.25, q[2] - g * (h * 0.9 - w * 0.75)],
            2,
            mix(0.93, 1, w),
            mix(0.3, 0.13, a),
            2,
          );
          if (i && j) {
            const e = c0 + i * (across + 1) + j,
              u = e - across - 1;
            tri(u - 1, e - 1, u);
            tri(u, e - 1, e);
          }
        }
    }
    BU.n = p.length / 3;
    BU.P = Float32Array.from(p);
    BU.N = Float32Array.from(nn);
    BU.C = Float32Array.from(c);
    BU.I = Uint32Array.from(ix);
    // the skull under the ears, where the photographed ears used to stand
    const dome = (X, z) =>
      3.1 -
      1.9 * Math.pow(Math.max(0, X - 0.24), 1.25) -
      0.35 * Math.max(0, 0.16 - z) -
      1.2 * Math.max(0, -0.08 - z);
    const ring = [...Array(13)].map((_, i) => pt(i / 12, 0.14, 0)),
      inside = (X, z) => {
        let o = false;
        for (let i = 0, j = 12; i < 13; j = i++) {
          const a = ring[i],
            b = ring[j];
          if (a[2] > z !== b[2] > z && X < ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]) + a[0]) o = !o;
        }
        return o;
      };
    const lip = (X, z) => {
      const [a, b] = [ring[0], ring[12]],
        l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return ((X - a[0]) * (a[2] - b[2]) + (z - a[2]) * (b[0] - a[0])) / l;
    };
    return {
      lip,
      pt,
      n0,
      K,
      k: (i) => (i < n0 ? 0 : K[i - n0][0]),
      dome,
      inside,
      cap: new Float32Array(BU.n),
      nr: new Float32Array(BU.n),
      fd: new Float32Array(BU.n),
    };
  })();
  const bustFit = await (async () => {
    const n = BU.n,
      P = new Float32Array(n * 3),
      CP = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) CP[i] = m.P[i] + cn[i] * occ[((i / 3) | 0) * 2 + 1];
    const cell = 0.14,
      GR = new Map(),
      kk = (a, b, c) => (a * 73856093) ^ (b * 19349663) ^ (c * 83492791);
    for (let i = 0; i < nv; i++) {
      if (CP[i * 3 + 2] < 0 || CP[i * 3 + 1] < 1.2) continue;
      const k = kk(
        Math.floor(CP[i * 3] / cell),
        Math.floor(CP[i * 3 + 1] / cell),
        Math.floor(CP[i * 3 + 2] / cell),
      );
      (GR.get(k) || GR.set(k, []).get(k)).push(i);
    }
    const near = (x, y, z, ok) => {
      const a = Math.floor(x / cell),
        b = Math.floor(y / cell),
        c = Math.floor(z / cell);
      let bd = 1e9,
        bi = -1;
      for (let r = 0; r < 8; r++) {
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++)
            // only the shell of the cube: inside it, k jumps from one face to the other
            for (let k = -r, s = r && Math.abs(i) < r && Math.abs(j) < r ? 2 * r : 1; k <= r; k += s) {
              const l = GR.get(kk(a + i, b + j, c + k));
              if (l)
                for (const q of l) {
                  const d = (CP[q * 3] - x) ** 2 + (CP[q * 3 + 1] - y) ** 2 + (CP[q * 3 + 2] - z) ** 2;
                  if (d < bd && ok(q)) {
                    bd = d;
                    bi = q;
                  }
                }
            }
        if (bi >= 0 && bd < (r * cell) ** 2) break;
      }
      return bi;
    };
    const bsi = new Uint8Array(n * 4),
      bsw = new Float32Array(n * 4),
      bmu = new Float32Array(n * 4),
      bfo = new Float32Array(n * 6),
      bhw = new Float32Array(n),
      weld = new Float32Array(n),
      thin = new Float32Array(n), // where her head's own hair hands over to the body coat
      HD = ID.head;
    // hair round the whorl
    const whorl = (f, len, hx, hy, hz, wr_, wk, wd_, n21) => {
      f = norm(f).map((q, i) =>
        mix(
          q,
          [hx * (1 - 0.75 * wd_), (hy - 3.02) * 0.9 - (0.35 + 0.6 * wd_) * wr_, hz - 0.02][i] / (wr_ + 0.02) +
            (R() - 0.5) * 2 * ss(0.12, 0, wr_) +
            n21[i] * 0.16,
          wk,
        ),
      );
      len = mix(
        len,
        (0.12 + 0.24 * ss(0.05, 0.6, wr_) * (1 - 0.3 * wd_)) * (0.55 + R() * 0.8),
        wk * ss(2.62, 2.85, hy) * (1 - 0.5 * ss(-0.02, 0.15, hz)),
      );
      return [f, len];
    };
    const ruffle = (d0, d1, rz, wk, sd, X, hz, nn, no, n19) => {
      const w_ = n19,
        o_ = ss(0.14, 0.3, X) * ss(-0.45, -0.2, hz);
      for (let i = 0; i < 3; i++) {
        d0[i] += rz * (1 - 0.6 * wk) * (w_[i] * 0.25 + nn[i] * 0.3 + [sd * 0.9, 0.25, 0][i] * o_);
        d1[i] += rz * (w_[i] * 0.55 + no[i] * 0.4 + [sd * 1.2, 0.35, 0][i] * o_);
      }
      return 1 - rz * 0.16 * ss(-0.2, 1.4, w_[0] + no[1] * 0.6);
    };
    const cheek = (X, hy, hz) => {
      const r =
          Math.hypot(hz - 0.37, hy - 2.44) / 0.3 +
          0.05 * Math.sin(hy * 19 + hz * 11) +
          0.03 * Math.sin(hy * 43),
        s = ss(0.16, 0.34, X) * ss(2.9, 2.74, hy);
      return [
        Math.exp(-r * r * r * 0.8) * s * ss(-0.14, 0.02, hz),
        Math.exp(-(((r - 1.36) / 0.17) ** 2)) *
          s *
          ss(0.5, 0.2, hz - 0.5 * Math.max(0, 2.42 - hy)) *
          ss(2.18, 2.42, hy),
      ];
    };
    // between eye and ear her hair is so thin that the lilac skin shows
    const temple = (X, y, z) => {
      const u = clamp(((X - 0.27) * 0.12 + (y - 2.8) * 0.09 - (z - 0.62) * 0.3) / 0.1125),
        d = Math.hypot(X - 0.27 - 0.12 * u, y - 2.8 - 0.09 * u, z - 0.62 + 0.3 * u);
      return Math.exp(-((d / mix(0.075, 0.12, u)) ** 2));
    };
    const sideF = (hy, hz) => {
        const a = hy - 2.38,
          [cb, cr] = cheek(0.5, hy, hz);
        return (
          // widest under the ear; from there the face runs forward as a wedge, steeper the lower
          (0.62 +
            0.035 * Math.exp(-(((hy - 2.46) / 0.24) ** 2)) -
            0.24 * Math.max(0, a) ** 2 -
            0.7 * Math.min(0, a) ** 2) *
            Math.sqrt(
              Math.max(0.1, 1 - (Math.max(0, 0.08 - hz) / mix(0.78, 0.6, ss(2.45, 2.8, hy))) ** 2.1),
            ) -
          mix(0.32, 0.13, ss(2.36, 2.62, hy)) * Math.max(0, hz) ** 1.35 +
          0.045 * cb -
          0.045 * cr * ss(2.74, 2.6, hy)
        );
      },
      sideW = (X, hy, hz) => {
        const b = 0.2 * ss(2.5, 2.8, hy);
        return (
          mix(ss(0.24, 0.34, X), ss(0.3, 0.42, X), ss(-0.1, 0.1, hz)) *
          ss(0.76, 0.56, hz) *
          ss(b - 0.42, b - 0.15, hz) *
          ss(2.92, 2.78, hy) *
          ss(2.1, 2.24, hy)
        );
      };
    for (let i = 0; i < n; i++) {
      if (i % 256 === 0) await breathe();
      let x = BU.P[i * 3] + HO[0],
        y = BU.P[i * 3 + 1] + HO[1],
        z = BU.P[i * 3 + 2] + HO[2];
      const hy = BU.P[i * 3 + 1],
        hz = BU.P[i * 3 + 2],
        sb = ss(0.55, 0.25, hz),
        t = ss(2.22 + 0.28 * sb, 1.78 + 0.28 * sb, hy + 0.42 * Math.min(0, hz + 0.1)),
        th = ss(1.98 + 0.14 * sb, 1.52 + 0.14 * sb, hy + 0.42 * Math.min(0, hz + 0.1)),
        // the lower rim is tucked under the coat of her body
        dk =
          0.05 * ss(0, 0.3, t) +
          0.13 * ss(0.1, 0.6, t) * sb +
          0.13 * ss(0.3, 0.95, t) +
          mix(0.11, 0.2, sb) * ss(0.4, 0.95, th);
      weld[i] = t;
      thin[i] = th;
      if (t > 0) {
        const q = near(x, y, z, (q) => regW(q)[0] < 0.5);
        if (q >= 0) {
          x = mix(x, CP[q * 3] - cn[q * 3] * dk, t);
          y = mix(y, CP[q * 3 + 1] - cn[q * 3 + 1] * dk, t);
          z = mix(z, CP[q * 3 + 2] - cn[q * 3 + 2] * dk, t);
          const W = {};
          for (let k = 0; k < 4; k++) W[si[q * 4 + k]] = (W[si[q * 4 + k]] || 0) + sw[q * 4 + k] * t;
          W[HD] = (W[HD] || 0) + 1 - t;
          const e = Object.entries(W)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4);
          let s = 0;
          for (const v of e) s += v[1];
          e.forEach(([b, v], k) => {
            bsi[i * 4 + k] = +b;
            bsw[i * 4 + k] = v / s;
          });
          for (let k = 0; k < 6; k++) bfo[i * 6 + k] = D.sfo[q * 6 + k] * t;
          bhw[i] = mix(1, D.shw[q], t);
          for (let k = 0; k < 4; k++) bmu[i * 4 + k] = k % 2 ? mu[q * 4 + k] * t * t : mu[q * 4 + k];
        } else {
          bsi[i * 4] = HD;
          bsw[i * 4] = 1;
          bhw[i] = 1;
        }
      } else {
        bsi[i * 4] = HD;
        bsw[i * 4] = 1;
        bhw[i] = 1;
      }
      {
        const sx = Math.sign(BU.P[i * 3]) || 1,
          wE = ss(2.8, 3.02, hy + Math.abs(BU.P[i * 3]) * 0.12) * ss(0.08, 0.24, Math.abs(BU.P[i * 3])),
          a = sx * 0.2 * wE,
          cx = sx * 0.4,
          cz = HO[2] + 0.17,
          dx = x - cx,
          dz = z - cz,
          c = Math.cos(a),
          q = Math.sin(a);
        x = cx + dx * c + dz * q - sx * 0.035 * wE;
        z = cz - dx * q + dz * c;
        y += wE * 0.05 * ss(2.9, 3.3, hy);
        x -= sx * 0.075 * ss(2.98, 3.5, hy) * ss(0.2, 0.4, Math.abs(x));
        {
          const X = Math.abs(x),
            k =
              ss(2.72, 2.92, hy) *
              ss(3.42, 3.05, hy) *
              ss(-0.35, 0.0, hz) *
              ss(0.62, 0.42, X) *
              ss(0.1, 0.24, X);
          x -= sx * 0.048 * k;
          y += 0.075 * ss(2.66, 2.86, hy) * ss(0.3, 0.12, X) * ss(-0.4, 0, hz);
        }
      }
      {
        const X = Math.abs(x),
          h = clamp((hy - 2.88) / 0.4, 0, 1.15),
          k = ss(2.8, 2.98, hy + X * 0.1) * ss(0.12, 0.26, X);
        z -= k * (0.05 + 0.5 * Math.max(0, X - 0.22) - 0.09 * h + 0.15 * h * h);
        y += k * 0.06 * h;
        x += Math.sign(x) * k * (0.032 * ss(0.3, 0.48, X) - 0.02 * h);
        {
          const q = Math.exp(-(((X - 0.21) / 0.11) ** 2) - ((hy - 2.98) / 0.13) ** 2) * ss(0.2, 0.45, hz);
          y += 0.01 * q;
          z -= 0.1 * q;
        }
        {
          const q = ss(3.2, 3.38, hy) * ss(0.46, 0.6, X);
          x -= Math.sign(x) * 0.045 * q;
          y -= 0.045 * q;
        }
      }
      {
        const X = Math.abs(x);
        x *= 1 - 0.085 * ss(0.36, 0.52, X) * ss(2.36, 2.56, hy) * ss(3.02, 2.86, hy) * ss(0.75, 0.5, hz);
      }
      P[i * 3] = x;
      P[i * 3 + 1] = y;
      P[i * 3 + 2] = z;
    }
    {
      // 1. ear backs and crown melt into the skull: smooth only there. Vertices that share a place move together
      const key = new Map(),
        id = new Int32Array(n),
        cnt = [];
      await breathe();
      for (let i = 0; i < n; i++) {
        const k =
          Math.round(BU.P[i * 3] * 2e3) +
          ',' +
          Math.round(BU.P[i * 3 + 1] * 2e3) +
          ',' +
          Math.round(BU.P[i * 3 + 2] * 2e3);
        let q = key.get(k);
        if (q === undefined) {
          q = cnt.length;
          key.set(k, q);
          cnt.push(i);
        }
        id[i] = q;
      }
      const m_ = cnt.length,
        W = new Float32Array(m_),
        TP = new Float32Array(m_),
        SK = new Float32Array(m_),
        Q = new Float32Array(m_ * 3);
      await breathe();
      for (let q = 0; q < m_; q++) {
        const i = cnt[q],
          X = Math.abs(BU.P[i * 3]),
          hy = BU.P[i * 3 + 1],
          hz = BU.P[i * 3 + 2],
          nz = BU.N[i * 3 + 2];
        for (let k = 0; k < 3; k++) Q[q * 3 + k] = P[i * 3 + k];
        const back = ss(0.15, -0.15, nz) * ss(2.12, 2.36, hy) * ss(3.16, 2.96, hy),
          crown = ss(2.78, 2.9, hy) * ss(0.27, 0.17, X) * ss(0.62, 0.42, hz);
        W[q] = Math.max(
          back,
          crown,
          ss(0.3, 0.4, X) * ss(0.88, 0.62, hz) * ss(2.02, 2.14, hy) * ss(2.8, 2.64, hy),
          // the folds behind the cheek, below the ear: these are smoothed flat
          (SK[q] =
            ss(0.22, 0.32, X) *
            ss(0.4, 0.22, hz) *
            ss(-0.45, -0.25, hz) *
            ss(2.92, 2.8, hy) *
            ss(2.25, 2.4, hy)),
        );
        TP[q] = ss(3.14, 3.34, hy + 0.1 * (X - 0.5)) * ss(0.15, 0.3, X);
      }
      const E = new Set(),
        A_ = [],
        B_ = [];
      await breathe();
      for (let i = 0; i < BU.I.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const a = id[BU.I[i + k]],
            b = id[BU.I[i + ((k + 1) % 3)]];
          if (a === b || W[a] + W[b] + TP[a] + TP[b] <= 0) continue;
          const e = a < b ? a * m_ + b : b * m_ + a;
          if (!E.has(e)) {
            E.add(e);
            A_.push(a);
            B_.push(b);
          }
        }
      const [ea, eb_] = [A_, B_].map((l) => Int32Array.from(l));
      const S_ = new Float32Array(m_ * 3),
        C_ = degree(A_, B_, m_);
      const top_ = () => {
          let m = 0;
          for (let q = 0; q < m_; q++) if (TP[q] > 0) m = Math.max(m, Q[q * 3 + 1]);
          return m;
        },
        t0_ = top_();
      for (let it = 0; it < 45; it++) {
        await breathe();
        gather(ea, eb_, Q, S_);
        toward(Q, S_, C_, TP, 0.6);
      }
      const dt_ = t0_ - top_();
      for (let q = 0; q < m_; q++) Q[q * 3 + 1] += dt_ * TP[q];
      for (let it = 0; it < 60; it++) {
        await breathe();
        gather(ea, eb_, Q, S_);
        it % 2 ? toward(Q, S_, C_, W, -0.32, SK) : toward(Q, S_, C_, W, 0.55);
      }
      // 2. flat crown, eyes further apart, forehead sloping back to ears set further back
      for (let i = 0; i < n; i++) {
        if (i % 4096 === 0) await breathe();
        const q = id[i],
          hx = BU.P[i * 3],
          X = Math.abs(hx),
          hy = BU.P[i * 3 + 1],
          hz = BU.P[i * 3 + 2];
        let x = Q[q * 3],
          y = Q[q * 3 + 1],
          z = Q[q * 3 + 2];
        y +=
          0.002 * ss(2.78, 2.92, hy) * ss(0.2, 0.0, X) * ss(-0.35, 0, hz) -
          0.05 * ss(2.84, 2.95, hy) * Math.exp(-(((X - 0.22) / 0.075) ** 2)) * ss(-0.35, 0, hz);
        x +=
          Math.sign(hx) *
          EYEW *
          ss(0.03, 0.17, X) *
          ss(0.56, 0.34, X) *
          ss(2.42, 2.56, hy) *
          ss(2.95, 2.78, hy) *
          ss(0.3, 0.5, hz);
        x += Math.sign(hx) * ss(0.1, 0.24, X) * (0.03 * ss(2.8, 2.98, hy) + 0.07 * ss(2.95, 3.45, hy));
        z -= 0.1 * ss(2.72, 3.02, hy) * ss(-0.45, -0.1, hz);
        //@EYES verts
        //@NOSE verts
        {
          // the forehead leans back from the brow
          z -=
            ss(0.3, 0.55, hz) *
            (0.035 * ss(2.64, 2.82, hy) * ss(0.04, 0.26, X) +
              0.02 * ss(2.74, 2.94, hy) * ss(0.26, 0.04, X) -
              0.05 * Math.exp(-(((hy - 2.63) / 0.1) ** 2)) * ss(0.135, 0.03, X));
          // profile: a dip between the eyes, then the bridge runs out to the nose
          const f = ss(0.5, 0.65, hz);
          z +=
            f *
            (0.03 * Math.exp(-(((hy - 2.36) / 0.1) ** 2)) * ss(0.26, 0.05, X) -
              0.012 * Math.exp(-(((hy - 2.56) / 0.05) ** 2)) * ss(0.17, 0.05, X) +
              // seen half from the side it hides the far eye
              0.032 * Math.exp(-(((hy - 2.6) / 0.12) ** 2)) * ss(0.13, 0.03, X));
        }
        {
          // a deep round chin under the lip
          const q = ss(2.235, 2.14, hy) * ss(1.95, 2.05, hy) * ss(0.45, 0.66, hz) * ss(0.38, 0.12, X);
          y -= 0.035 * q;
          z += 0.045 * q;
        }
        if (hz > 0.55 && X < 0.28 && hy > 2.08 && hy < 2.5) {
          const b = (a, b_, p, q) => Math.exp(-(((X - a) / p) ** 2) - ((hy - b_) / q) ** 2),
            sg = Math.sign(hx),
            f = ss(0.55, 0.72, hz),
            wd = mix(0.018, 0.08, Math.pow(clamp((hy - 2.275) / 0.125), 0.9)),
            lea = ss(wd + 0.012, wd - 0.01, X) * ss(2.262, 2.29, hy) * ss(2.425, 2.398, hy);
          const pad = b(0.085, 2.282, 0.062, 0.05);
          z +=
            f *
            (0.045 * pad -
              0.014 * b(0.215, 2.27, 0.035, 0.06) +
              0.034 * b(0, 2.17, 0.08, 0.04) -
              0.012 * Math.exp(-(((hy - lipY(X)) / 0.01) ** 2)) * ss(0.17, 0.05, X) -
              0.01 * Math.exp(-((X / 0.011) ** 2)) * ss(2.215, 2.235, hy) * ss(2.3, 2.27, hy));
          x += sg * f * 0.022 * pad;
          y -= f * 0.006 * pad;
          z +=
            f *
            lea *
            (-0.004 -
              0.4 * (hy - 2.35) +
              0.008 * b(0.03, 2.385, 0.028, 0.02) -
              0.006 * Math.exp(-((X / 0.006) ** 2)));
          z -= f * (0.026 * b(0.05, 2.356, 0.013, 0.01) + 0.014 * b(0.07, 2.374, 0.013, 0.008));
          z -= f * 0.008 * b(0.105, 2.375, 0.018, 0.03);
        }
        //@EARS verts
        {
          const g = EAR.k(i) ? 0 : ss(0.08, 0.2, X) * ss(2.6, 2.75, hy),
            d = EAR.dome(Math.abs(x) - HO[0], z - HO[2]) + HO[1] - y;
          if (d < 0) y += d * g * 0.97;
          else
            y +=
              d *
              g *
              0.8 *
              ss(0.2, 0.05, d) *
              ss(-0.3, -0.12, hz) *
              mix(ss(0.32, 0.1, hz), ss(0.54, 0.4, z - HO[2]), ss(2.88, 2.96, y - HO[1]));
          // the temple below the ear, filled in
          if (!EAR.k(i))
            x +=
              Math.sign(hx) *
              0.03 *
              ss(0.3, 0.42, Math.abs(x)) *
              Math.exp(-(((y - HO[1] - 2.68) / 0.12) ** 2) - ((z - HO[2] - 0.27) / 0.18) ** 2);
          EAR.nr[i] = ss(0.42, 0.12, d) * ss(0.15, 0.3, X) * ss(-0.35, -0.05, hz);
          EAR.fd[i] = Math.max(g * ss(0.27, 0.13, d) * ss(0.13, 0.25, X));
          EAR.cap[i] = g * ss(0.0, -0.05, d);
        }
        {
          const [cb, cr] = cheek(X, hy, hz),
            k = -0.012 * cb - 0.05 * cr,
            N_ = BU.N;
          x += k * (N_[i * 3] * 0.7 + Math.sign(hx) * 0.3);
          y += k * N_[i * 3 + 1] * 0.6;
          z += k * N_[i * 3 + 2] * 0.6;
        }
        {
          // side of the face: one smooth sheet from ear base to jaw, nearly straight seen from the front
          const w = sideW(X, hy, hz);
          if (w > 0) x = mix(x, Math.sign(hx) * sideF(hy, hz), w);
          // the crease where the whisker pad meets the cheek
          const r = Math.hypot((hz - 0.34) / 0.33, (hy - 2.42) / 0.27),
            g =
              Math.exp(-(((r - 1.3) / 0.13) ** 2)) * ss(0.6, 0.72, hz) * ss(2.56, 2.42, hy) * ss(0.2, 0.3, X);
          x -= Math.sign(hx) * 0.022 * g;
          z -= 0.01 * g;
        }
        {
          const bk =
            mix(ss(0.35, -0.1, BU.N[i * 3 + 2]) * ss(0.5, 0.2, hz), ss(0.24, -0.2, hz), ss(0.26, 0.36, X)) *
            ss(0.66, 0.4, X);
          const e = bk * (1 - weld[i]) * ss(3.02, 2.42, hy);
          z -= 0.23 * e;
          y += 0.015 * e;
          // the skin round the ears stays with the skull
          const eb =
            Math.max(e, (1 - weld[i]) * ss(0.1, -0.25, hz) * ss(2.95, 2.45, hy)) *
            (EAR.k(i) ? 0 : 1 - EAR.nr[i]);
          if (eb > 0.001) {
            const u = 0.8 * eb,
              o = i * 4;
            let m = -1,
              l = 0;
            for (let k = 0; k < 4; k++) {
              bsw[o + k] *= 1 - u;
              if (bsi[o + k] === ID.nk2 && bsw[o + k] > 0) m = k;
              if (bsw[o + k] < bsw[o + l]) l = k;
            }
            if (m < 0) {
              m = l;
              bsi[o + m] = ID.nk2;
              bsw[o + m] = 0;
            }
            bsw[o + m] += u;
            let t = 0;
            for (let k = 0; k < 4; k++) t += bsw[o + k];
            for (let k = 0; k < 4; k++) bsw[o + k] /= t;
          }
        }
        if (EAR.cap[i] > 0) BU.P[i * 3 + 1] = Math.min(hy, y - HO[1]);
        if (EAR.k(i)) [x, y, z] = [BU.P[i * 3] + HO[0], BU.P[i * 3 + 1] + HO[1], BU.P[i * 3 + 2] + HO[2]];
        P[i * 3] = x;
        P[i * 3 + 1] = y;
        P[i * 3 + 2] = z;
      }
      // where the old ears were folded away the skin is made smooth again
      const w = new Float32Array(m_),
        L = new Map();
      await breathe();
      for (let q = 0; q < m_; q++) {
        const i = cnt[q],
          X = Math.abs(P[i * 3] - HO[0]),
          y = P[i * 3 + 1] - HO[1],
          z = P[i * 3 + 2] - HO[2];
        if (EAR.k(i)) continue;
        w[q] =
          0.6 *
          ss(-0.2, 0, z) *
          ss(0.6, 0.48, z) *
          Math.max(ss(0.28, 0.38, X) * ss(2.36, 2.56, y), 0.08 * ss(0.05, 0.12, X) * ss(2.88, 2.98, y));
        if (w[q] > 0) L.set(q, new Set());
      }
      await breathe();
      for (let i = 0; i < BU.I.length; i++) {
        const a = id[BU.I[i]],
          b = id[BU.I[i % 3 === 2 ? i - 2 : i + 1]];
        a !== b && (L.get(a)?.add(b), L.get(b)?.add(a));
      }
      for (let q = 0; q < m_; q++) for (let k = 0; k < 3; k++) Q[q * 3 + k] = P[cnt[q] * 3 + k];
      settle(L, Q, w, 60);
      for (let i = 0; i < n; i++)
        if (w[id[i]] > 0) for (let k = 0; k < 3; k++) P[i * 3 + k] = Q[id[i] * 3 + k];
      // 3. broad flat crown, and a neck as deep as the head: jaw and nape run on down into the ruff
      const Mw = new Float32Array(m_),
        ML = [],
        mane = (q) => {
          const x = Q[q * 3] - HO[0],
            y = Q[q * 3 + 1] - HO[1],
            z = Q[q * 3 + 2] - HO[2],
            s = clamp(2.5 - y, 0, 0.8),
            c = 0.12 - 0.3 * s,
            r = Math.sqrt(x * x + (z - c) * (z - c)) || 1e-6,
            f = (z - c) / r,
            R_ = mix(0.56 + 0.18 * s, f > 0 ? 0.45 + 0.3 * s : 0.56 + 0.95 * s, f * f),
            k = r < R_ ? (Mw[q] * (R_ - r)) / r : 0;
          Q[q * 3] += x * k;
          Q[q * 3 + 2] += (z - c) * k;
        };
      await breathe();
      for (let q = 0; q < m_; q++) {
        const i = cnt[q],
          X = Math.abs(P[i * 3] - HO[0]),
          y = P[i * 3 + 1] - HO[1],
          z = P[i * 3 + 2] - HO[2],
          c = EAR.k(i) ? 0 : ss(2.84, 2.95, y) * ss(0.3, 0.23, X) * ss(-0.15, 0.02, z) * ss(0.62, 0.5, z);
        for (let k = 0; k < 3; k++) Q[q * 3 + k] = P[i * 3 + k];
        // what is left of the old ears lies under the side of the face, never outside it
        if (!EAR.k(i) && X > 0.3 && y > 2.25 && y < 2.95 && z > -0.15)
          Q[q * 3] =
            HO[0] +
            Math.sign(P[i * 3]) * mix(X, Math.min(X, sideF(y, z)), ss(-0.15, 0, z) * ss(2.95, 2.85, y));
        Q[q * 3 + 1] += c * (3.16 - 0.5 * X * X - (z > 0.3 ? 1.35 : 1.15) * (z - 0.3) ** 2 - y);
        Mw[q] = EAR.k(i)
          ? 0
          : ss(2.56, 2.4, y) *
            ss(mix(1.95, 1.75, ss(-0.4, 0, z)), mix(2.4, 2.15, ss(-0.4, 0, z)), y) *
            ss(0.56, 0.4, z) *
            mix(ss(0.38, 0.22, z), 1, Math.max(ss(0.2, 0.32, X), ss(2.2, 2.05, y)));
        if (Mw[q] > 0) ML.push(q);
      }
      {
        // each edge is walked once from either side, so this lists every neighbour
        const at = new Int32Array(m_ + 1),
          E_ = (f) => {
            for (let i = 0; i < BU.I.length; i++) {
              const a = id[BU.I[i]];
              if (Mw[a] > 0) f(a, id[BU.I[i % 3 === 2 ? i - 2 : i + 1]]);
            }
          };
        E_((a) => at[a + 1]++);
        for (let q = 0; q < m_; q++) at[q + 1] += at[q];
        const to = new Int32Array(at[m_]),
          w_ = at.slice();
        E_((a, b) => (to[w_[a]++] = b));
        for (let it = 0; it < 8; it++)
          for (const q of ML) {
            let x = 0,
              y = 0,
              z = 0;
            for (let j = at[q]; j < at[q + 1]; j++) {
              const b = to[j] * 3;
              x += Q[b];
              y += Q[b + 1];
              z += Q[b + 2];
            }
            const l = at[q + 1] - at[q],
              k = 0.85 * Mw[q];
            Q[q * 3] += (x / l - Q[q * 3]) * k;
            Q[q * 3 + 1] += (y / l - Q[q * 3 + 1]) * k;
            Q[q * 3 + 2] += (z / l - Q[q * 3 + 2]) * k;
            mane(q);
          }
      }
      await breathe();
      for (let i = 0; i < n; i++) if (!EAR.k(i)) for (let k = 0; k < 3; k++) P[i * 3 + k] = Q[id[i] * 3 + k];
    }
    // open the skull where the ears stand on it
    BU.I = BU.I.filter((_, i, A) => {
      const t = i - (i % 3);
      return ![0, 1, 2].every((k) => {
        const j = A[t + k],
          X = Math.abs(P[j * 3] - HO[0]),
          z = P[j * 3 + 2] - HO[2];
        return !EAR.k(j) && P[j * 3 + 1] - HO[1] > Math.max(2.77, EAR.dome(X, z) - 0.25) && EAR.inside(X, z);
      });
    });
    const G = new THREE.BufferGeometry(),
      pa0 = new Float32Array(P);
    G.setAttribute('position', new THREE.BufferAttribute(pa0, 3));
    G.setIndex(new THREE.BufferAttribute(BU.I, 1));
    G.computeVertexNormals();
    const NR = G.attributes.normal.array;
    await breathe();
    for (let i = 0; i < n; i++) {
      const hx = BU.P[i * 3],
        hy = BU.P[i * 3 + 1],
        hz = BU.P[i * 3 + 2],
        w = sideW(Math.abs(hx), hy, hz),
        ch = 0.85 * ss(2.34, 2.1, hy) * ss(0.1, 0.4, hz),
        fd = EAR.k(i)
          ? 0
          : Math.max(
              ss(0.22, 0.32, Math.abs(hx)) *
                ss(2.6, 2.74, hy + 0.25 * ss(0.42, 0.25, hz)) *
                ss(0.62, 0.5, hz) *
                ss(-0.25, -0.05, hz),
              ss(0.24, 0.32, Math.abs(P[i * 3])) *
                ss(2.35, 2.45, P[i * 3 + 1] - HO[1]) *
                ss(0.55, 0.4, P[i * 3 + 2] - HO[2]) *
                ss(-0.25, -0.05, P[i * 3 + 2] - HO[2]) *
                ss(0.6, 0.2, NR[i * 3] * Math.sign(hx)),
            );
      // the skin under the chin is lit like the hair that covers it
      if (ch > 0) {
        const q = norm([hx * 1.2, 0.35, 1]);
        for (let j = 0; j < 3; j++) NR[i * 3 + j] = mix(NR[i * 3 + j], q[j], ch);
      }
      // folds of skin below the ear take the light of the coat above them
      if (fd > 0) {
        const q = norm([Math.sign(hx), 0.45, 0.35]);
        for (let j = 0; j < 3; j++) NR[i * 3 + j] = mix(NR[i * 3 + j], q[j], fd);
      }
      if (w > 0) {
        const q = norm([
          Math.sign(hx),
          (sideF(hy - 0.02, hz) - sideF(hy + 0.02, hz)) / 0.04,
          (sideF(hy, hz - 0.02) - sideF(hy, hz + 0.02)) / 0.04,
        ]);
        for (let j = 0; j < 3; j++) NR[i * 3 + j] = mix(NR[i * 3 + j], q[j], w);
      }
      if (hz < 0.3) continue;
      const e = EB[hx < 0 ? 0 : 1],
        k = ss(0.3, 0.16, Math.hypot(hx - e.x, hy - e.y));
      if (k > 0) {
        const q = norm([hx * 1.1, 0.4, 0.9]);
        for (let j = 0; j < 3; j++) NR[i * 3 + j] = mix(NR[i * 3 + j], q[j], k);
      }
    }
    const uv = new Float32Array(n * 3);
    await breathe();
    for (let i = 0; i < n; i++) {
      const [a, b] = buv(BU.P[i * 3], BU.P[i * 3 + 1], BU.P[i * 3 + 2]);
      uv.set(
        [
          a,
          b,
          (1 - Math.max(EAR.cap[i], EAR.fd[i])) *
            BU.C[i * 4 + 3] *
            (1 - ss(0.05, 0.75, weld[i])) *
            mix(0.25, 1, ss(2.1, 2.26, BU.P[i * 3 + 1])),
        ],
        i * 3,
      );
    }
    const cl = new Float32Array(n * 3);
    await breathe();
    for (let i = 0; i < n; i++) {
      const hy = BU.P[i * 3 + 1],
        X = Math.abs(BU.P[i * 3]),
        e = 0,
        pk = [0.9, 0.735, 0.745],
        r = ss(0.35, -0.1, NR[i * 3 + 2]) * ss(2.84, 3.16, hy + X * 0.1);
      const bare =
        1 +
        0.13 * (1 - e) * ss(0.25, 0.4, X) * ss(0.8, 0.6, BU.P[i * 3 + 2]) * ss(-0.1, 0.1, BU.P[i * 3 + 2]);
      for (let k = 0; k < 3; k++)
        cl[i * 3 + k] =
          bare *
          mix(
            mix(
              mix([0.9, 0.893, 0.884][k], lin(BU.C[i * 4 + k] * 255), e),
              [0.88, 0.87, 0.86][k],
              (1 - e) * (1 - uv[i * 3 + 2]),
            ),
            pk[k],
            e * r * ss(2.8, 3.12, hy + X * 0.1),
          );
      if (EAR.k(i)) {
        const [k, s, v, fold] = EAR.K[i - EAR.n0],
          q = Math.sin(Math.PI * s);
        // the ear paints itself from where on it a point lies: inside x = s - 2, back x = s - 4
        uv.set([s - k * -2 - 6, v + fold, 0], i * 3);
        for (let j = 0; j < 3; j++)
          cl[i * 3 + j] = mix(
            [0.9, 0.735, 0.73][j],
            [0.89, 0.875, 0.865][j],
            Math.max(ss(0.5, 0.1, v), ss(0.2, 0, q)),
          );
      }
    }
    for (const [k, a, s] of [
      ['fuv', uv, 3],
      ['col', cl, 3],
      ['si', bsi, 4],
      ['sw', bsw, 4],
      ['mu', bmu, 4],
    ])
      G.setAttribute(k, new THREE.BufferAttribute(a, s));
    // cut the skin open along her lips: every triangle across the line is split and the two sides get vertices of their own
    const CUT = [];
    {
      const E = new Map(),
        I = [],
        jq = [],
        dl = (i) => BU.P[i * 3 + 1] - lipY(Math.abs(BU.P[i * 3])),
        at = (a, b) => {
          const k = a < b ? a * n + b : b * n + a;
          if (E.has(k)) return E.get(k);
          let t = dl(a) / (dl(a) - dl(b));
          const p = (k, t) => mix(BU.P[a * 3 + k], BU.P[b * 3 + k], t);
          for (let i = 0; i < 4; i++) t -= (p(1, t) - lipY(Math.abs(p(0, t)))) / (dl(b) - dl(a));
          t = clamp(t);
          CUT.push([a, b, t]);
          const q = n + CUT.length * 2 - 2;
          E.set(k, q);
          for (const sg of [1, -1]) jq.push(...jawQ(p(0, t), p(1, t), p(2, t), sg));
          LIP.push([...[0, 1, 2].map((k) => mix(P[a * 3 + k], P[b * 3 + k], t) - HO[k]), p(0, t)]);
          return q;
        };
      const j0 = [];
      await breathe();
      for (let i = 0; i < n; i++)
        j0.push(...(EAR.k(i) ? [0, 0, 0, 0] : jawQ(BU.P[i * 3], BU.P[i * 3 + 1], BU.P[i * 3 + 2])));
      for (let i = 0; i < BU.I.length; i += 3) {
        const T = [BU.I[i], BU.I[i + 1], BU.I[i + 2]],
          u = T.map((q) => dl(q) > 0);
        if (
          u[0] + u[1] + u[2] === 0 ||
          u[0] + u[1] + u[2] === 3 ||
          T.some((q) => BU.P[q * 3 + 2] < 0.5 || Math.abs(BU.P[q * 3]) > 0.27)
        ) {
          I.push(...T);
          continue;
        }
        let k = 0;
        while (u[k] === u[(k + 1) % 3] || u[k] === u[(k + 2) % 3]) k++;
        const a = T[k],
          b = T[(k + 1) % 3],
          c = T[(k + 2) % 3],
          p = at(a, b),
          q = at(a, c),
          o = +!u[k],
          w = 1 - o;
        I.push(a, p + o, q + o, p + w, b, c, p + w, c, q + w);
      }
      const N_ = n + CUT.length * 2;
      for (const k in G.attributes) {
        const A = G.attributes[k],
          s = A.itemSize,
          o = new A.array.constructor(N_ * s);
        o.set(A.array);
        CUT.forEach(([a, b, t], i) => {
          for (let j = 0; j < 2 * s; j++) {
            const c = j % s,
              w = /^s|mu/.test(k);
            o[(n + i * 2) * s + j] = w ? A.array[a * s + c] : mix(A.array[a * s + c], A.array[b * s + c], t);
          }
        });
        G.setAttribute(k, new THREE.BufferAttribute(o, s));
      }
      G.setAttribute('jq', new THREE.BufferAttribute(new Float32Array(j0.concat(jq)), 4));
      G.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
    }
    // the stump of her neck deep between the shoulder blades is never seen, but it crumples and comes out when she lowers her head
    {
      const p = G.attributes.position,
        stump = (i) => (p.getY(i) < 2.42 && p.getZ(i) < 1.45) || (p.getY(i) < 2.8 && p.getZ(i) < 1),
        I = G.index.array.slice();
      let k = 0;
      for (let i = 0; i < I.length; i += 3)
        if (!(stump(I[i]) && stump(I[i + 1]) && stump(I[i + 2])))
          for (let q = 0; q < 3; q++) I[k++] = I[i + q];
      G.setIndex(new THREE.BufferAttribute(I.slice(0, k), 1));
    }
    // inside: dusty pink, warm and dark in the depth, paler toward the rim where light comes through; fine veins branch over it
    const EARC = `
  float eN(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+vec2(1.),vec2(127.1,311.7))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
  float eV(vec2 p,float w){float n=abs(eN(p)-.5),a=fwidth(p.x)+fwidth(p.y);return smoothstep(w+a*.6,0.,n)*smoothstep(1.2,.3,a);}
  vec3 earC(float x,float v,vec3 c){float b=step(x,-2.5),s=x+(b>.5?4.:2.),q=sin(3.14159*s),wd=mix(1.,.0,smoothstep(.45,1.,v)*.55);vec2 p=vec2((s-.5)*wd*4.,v*4.6);p+=.35*vec2(eN(p*1.7),eN(p*1.7+9.))-.17;
   float vn=eV(p*vec2(1.7,1.1)+3.,.03)*.55*eN(p*1.3+4.)+eV(p*3.7+17.,.05)*.45*eN(p*2.+8.)+eV(p*7.+5.,.07)*.3,rl=exp(-pow((q-.42)/.09,2.))*smoothstep(.25,.6,v)*step(.5,s);
   if(b>.5)return c*mix(1.05,1.18,smoothstep(.0,.4,v))*(1.-vec3(.05,.13,.10)*min(1.,vn*.8+rl)*smoothstep(.2,.6,v)*smoothstep(.0,.3,q));
   float dp=smoothstep(.5,.0,v)*pow(q,.8);vec3 k=mix(vec3(.92,.575,.52),vec3(.36,.11,.115),dp);k*=(1.24-.44*smoothstep(.45,.95,s))*vec3(1.,.96,.97)*(.94+.14*eN(p*3.));k=mix(k,vec3(.90,.69,.65),smoothstep(.5,.0,q)*.7);k*=1.-vec3(.12,.27,.25)*min(1.,vn*1.3+rl*.8);
   k*=mix(.5,1.,smoothstep(-.2,.12,v));
   return mix(k,vec3(.95,.88,.86),max(smoothstep(.12,.0,q),smoothstep(.34,.04,s)*smoothstep(.55,.1,v)*.75));}
  `;
    const VS =
      SKIN +
      `attribute vec4 jq;attribute vec3 col,fuv;varying vec3 N,C,W,F,Q;void main(){mat4 M=skM();Q=position;F=fuv;C=col;float jk=jawK(position,jq);vec3 p=(M*vec4(earP(jawP(position,jk,jq.y)),1.)).xyz,n=normalize(mat3(M)*earR(jawN(position,normal,jk),earN(position)));p+=n*(bulge()-.5*bunch(position));N=mat3(modelMatrix)*n;vec4 w=modelMatrix*vec4(p,1.);w.y=max(w.y,.012);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
    const M = new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.DoubleSide,
      vertexShader: VS,
      fragmentShader:
        LIT +
        SHD +
        EBT +
        EARC +
        `// skin that shows through: the temples, the tear corners, the bridge of her nose
  vec3 bareS(vec3 h){h.x=abs(h.x);vec3 a=vec3(.27,2.80,.62),b=vec3(.12,.09,-.30);float u=clamp(dot(h-a,b)/dot(b,b),0.,1.),d=length(h-a-b*u)/mix(.075,.12,u);
   vec3 k=mix(vec3(1.),vec3(.82,.61,.67),.9*exp(-d*d));vec2 e=(h.xy-vec2(.134,2.566))/vec2(.033,.044);k*=mix(vec3(1.),vec3(.74,.53,.60),.9*exp(-dot(e,e))*smoothstep(.55,.7,h.z));
   k*=mix(vec3(1.),vec3(.97,.93,.95),smoothstep(.13,.06,h.x)*smoothstep(2.40,2.45,h.y)*smoothstep(2.64,2.52,h.y)*smoothstep(.6,.75,h.z));return k;}
  varying vec3 N,C,W,F,Q;void main(){gF=F.z;vec3 v=normalize(cameraPosition-W),n=normalize(N);if(!gl_FrontFacing&&F.z<.6&&dot(n,v)<0.)n=-n;vec3 pc=face(F.xy);pc=mix(vec3(dot(pc,vec3(.3,.6,.1))),pc,.86);vec3 c=mix(C*mix(.92,1.,smoothstep(2.0,2.2,Q.z)*smoothstep(.30,.16,abs(Q.x))),pc,F.z);if(F.x<-.9){c=earC(F.x,F.y>1.5?F.y-2.:F.y,c);if(F.y>1.5&&!gl_FrontFacing)c=vec3(.89,.85,.845);}else c*=bareS(Q-vec3(0.,.62,1.55));float s=mix(shade(W+n*.10,.012,.17),1.,F.z*.82);{vec2 e=(vec2(F.x*1019.,(1.-F.y)*1359.)-vec2(611.,619.))/60.3;e.y=-e.y;float el=eyl(vec2(.874*e.x+.486*e.y,-.486*e.x+.874*e.y));{float in_=smoothstep(.35,-.75,e.x);c=mix(c,mix(vec3(.30,.235,.235),vec3(.15,.102,.106),in_),smoothstep(1.08,.98,el)*F.z*smoothstep(.80,.90,uLid));c=mix(c,vec3(.075,.045,.044),smoothstep(1.02,.86,el)*F.z*smoothstep(.80,.90,uLid));}}gl_FragColor=vec4(light(c,n,v,groundAO(W,n),s),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
    });
    // skin that shows between hairs is shaded as softly as the hair itself, except in the ears
    M.fragmentShader = M.fragmentShader.replace(
      'mix(shade(W+n*.10,.012,.17)',
      'mix(mix(F.x<-.9?0.:.85,1.,shade(W+n*.10,.012,.17))',
    );
    const o = new THREE.Mesh(G, M);
    o.frustumCulled = false;
    o.userData.bust = 1;
    cat.add(o);
    const so = new THREE.Mesh(
      coarse(G, G.attributes.position.array, G.attributes.normal.array),
      new THREE.ShaderMaterial({
        uniforms: U,
        side: THREE.DoubleSide,
        vertexShader: VS,
        fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
      }),
    );
    so.frustumCulled = false;
    shBust = so;
    shScene.add(so);
    // strands
    const nt = BU.I.length / 3,
      I = BU.I,
      cdf = new Float32Array(nt);
    let sum = 0;
    for (let i = 0; i < nt; i++) {
      const [a, b, c] = [I[i * 3] * 3, I[i * 3 + 1] * 3, I[i * 3 + 2] * 3],
        u = [0, 1, 2].map((k) => P[b + k] - P[a + k]),
        v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
      sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      cdf[i] = sum;
    }
    const N = Math.round(COUNT * 0.385),
      Fr = new Fur(N, true),
      ph = { uv: new Float32Array(N * 4), fw: new Float32Array(N), jq: new Float32Array(N * 4) },
      MP = new Float64Array(N * 5);
    const grow = () => {
      const r = R() * sum;
      let lo = 0,
        hi = nt - 1;
      while (lo < hi) {
        const k = (lo + hi) >> 1;
        cdf[k] < r ? (lo = k + 1) : (hi = k);
      }
      let u = R(),
        v = R();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const a = I[lo * 3],
        b = I[lo * 3 + 1],
        d = I[lo * 3 + 2],
        g = (A, s, k) => A[a * s + k] * (1 - u - v) + A[b * s + k] * u + A[d * s + k] * v,
        vi = u > 0.5 ? b : v > 0.5 ? d : a;
      const x = g(P, 3, 0),
        y = g(P, 3, 1),
        z = g(P, 3, 2),
        nn = norm([g(NR, 3, 0), g(NR, 3, 1), g(NR, 3, 2)]),
        hx = g(BU.P, 3, 0),
        hy = g(BU.P, 3, 1),
        hz = g(BU.P, 3, 2),
        X = Math.abs(hx);
      if (hy > 2.4 && hz > 0.13 && !EAR.k(a)) {
        // no hair on slivers of skin folded in where the old ears were
        const [e, f, h] = [a, b, d].map((q) => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]),
          p = [0, 1, 2].map((k) => f[k] - e[k]),
          q = [0, 1, 2].map((k) => h[k] - e[k]),
          c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
        if (dot(c, nn) < 0.5 * Math.hypot(...c) || (X > 0.28 && hz < 0.6 && nn[0] * hx < 0.35 * X)) return;
      }
      {
        const q = g(thin, 1, 0);
        if (
          q > 0.985 ||
          R() <
            (1 - 0.45 * ss(0.75, 0.35, g(BU.P, 3, 2))) *
              mix(ss(0.25, 0.9, q), ss(0.55, 1, q), ss(0.15, -0.25, g(BU.P, 3, 2))) *
              ss(0.66, 0.46, g(BU.P, 3, 2))
        )
          return;
      }
      const ek = EAR.k(a),
        [es, ev] = ek
          ? [1, 2].map((k) =>
              [a, b, d].reduce((m, q, i) => m + EAR.K[q - EAR.n0][k] * [1 - u - v, u, v][i], 0),
            )
          : [0, 0];
      if (ek > 1 || ev < -0.27 || (ek && ev > -0.1 && Math.abs(es - 0.5) > 0.485)) return;
      if (ek && (ev < 0.24 || es > 0.5) && Math.abs(es - 0.5) > 0.37)
        nn.splice(
          0,
          3,
          ...norm([Math.sign(hx) * (es < 0.5 ? -0.7 : 0.8), es < 0.5 ? 0.6 : 0, es < 0.5 ? 0.1 : -0.8]),
        );
      // nothing grows from the skull inside the cup
      if (!ek && hy > 2.55 && X > 0.2 && EAR.inside(Math.abs(x), z - HO[2])) return;
      const sd = Math.sign(hx),
        e = EB[hx < 0 ? 0 : 1],
        ex = ((hx - e.x) * sd) / 0.118,
        ey = (hy - e.y) / 0.118,
        ed = eyl(ex * 0.874 + ey * 0.486, -ex * 0.486 + ey * 0.874);
      if (hz > 0.4 && ed < 1.12) return;
      const nx = hx,
        ny = hy - 2.375,
        dn = Math.hypot(nx, ny * 1.1, hz - 0.97);
      if (dn < 0.115 && ny > -0.12 && X < 0.05 + 0.6 * (ny + 0.09)) return;
      const eb = ss(0.25, -0.05, nn[2]),
        ear = ek ? 1 : 0,
        fr = ss(0.3, 0.72, hz) * (1 - ear),
        fw = g(uv, 3, 2) * mix(1, ss(0.1, 0.55, nn[2]), ss(0.24, 0.34, X) * (1 - ear));
      let len = mix(0.13, 0.04, fr),
        cq = 0;
      const crn = ss(2.82, 2.94, hy) * (1 - ear) * ss(-0.4, 0.1, hz) * ss(0.66, 0.5, hz);
      len = mix(len, 0.055, ss(2.75, 2.95, hy) * (1 - ear) * ss(-0.4, 0.1, hz));
      len = mix(len, 0.13 + 0.03 * lowNoise(x, y, z, 23)[1], crn);
      len = mix(len, 0.21, ss(2.42, 2.1, hy) * ss(0.78, 0.45, hz));
      const bk = ss(0.42, -0.05, hz) * mix(0.45, 1, ss(3.0, 2.72, hy)) * (1 - ear),
        ck = ss(0.74, 0.42, hz) * ss(2.6, 2.38, hy) * (1 - fw * 0.8);
      len = mix(len, 0.205, Math.max(bk, ck));
      len = mix(len, 0.3, ss(0.22, -0.12, hz) * ss(3.02, 2.82, hy) * (1 - ear));
      len = mix(len, 0.42, ss(0.25, -0.15, hz) * ss(2.66, 2.3, hy));
      len = mix(len, nn[2] > 0.2 ? 0.03 : 0.04, ear);
      if (hz > 0.4) len *= mix(0.3, 1, ss(1.1, 2.3, ed));
      len = Math.min(len, 0.018 + dn * 0.16);
      {
        const chin = ss(0.24, 0.12, X) * ss(0.5, 0.62, hz) * ss(2.05, 2.13, hy);
        const j = hy + lowNoise(x, y, z, 11)[0] * 0.05 + (R() - 0.5) * 0.16,
          q = ss(2.23, 1.97, j) * ss(0.12, 0.3, hz) * (1 - 0.85 * chin);
        len = Math.max(len, (0.27 + 0.05 * Math.sin(x * 17 + z * 9)) * q);
        cq = ss(2.23, 2.08, j) * ss(0.12, 0.3, hz) * (1 - 0.7 * chin);
      }
      // from the jaw line down it is ruff: long, and it reaches over the first chest hairs
      const rf = ss(2.3, 2.05, hy) * ss(0.6, 0.4, hz) * (1 - ear);
      //@EYES fur
      //@NOSE fur
      if (hz > 0.55 && hy < 2.5 && X < 0.24) {
        const d = hy - lipY(X),
          nr = ss(0.24, 0.15, X);
        len = mix(len, Math.min(len, d < 0 ? 0.085 : 0.03), nr * ss(2.1, 2.16, hy) * ss(2.36, 2.3, hy));
        len = mix(len, Math.min(len, 0.01), ss(0.03, 0.008, Math.abs(d)) * ss(0.11, 0.06, X));
        if (((X < 0.012 && hy > 2.225 && hy < 2.3) || (Math.abs(d) < 0.01 && X < 0.1)) && R() < 0.75) return;
      }
      // the thick coat back there hides the dents of the skull in its shading too
      const rq = norm([hx, Math.max(0.4, hy - 2.42), hz - 0.3]),
        rnd = Math.max(
          0.85 * ss(0.3, 0.05, hz) * ss(3.12, 2.98, hy + 0.3 * Math.max(0, X - 0.2)),
          // and so do hairs that grow from a fold and would face down or inward
          ss(0.75, 0.4, dot(nn, rq)) *
            ss(0.2, 0.28, Math.abs(x)) *
            ss(2.25, 2.4, y - HO[1]) *
            ss(0.6, 0.45, z - HO[2]) *
            (1 - ear),
        );
      //@EARS fur
      if (ek)
        len =
          ek > 1
            ? 0.03
            : mix(
                mix(0.19, 0.11, ss(-0.1, 0.2, ev + (R() - 0.5) * 0.1)) * (es > 0.5 && ev > 0.15 ? 0.6 : 1),
                0.05,
                Math.max(ss(0.1, 0.42, ev + (R() - 0.5) * 0.12), ss(0.3, 0.38, Math.abs(es - 0.5))),
              );
      const sb_ = 0.2 * ss(0.3, 0.42, X) * ss(2.35, 2.55, hy),
        [cb, cr] = cheek(X, hy, hz),
        bs = ss(0.3 - sb_, -0.05 - sb_, hz) * ss(3.05, 2.82, hy) * (1 - ear) * (1 - 0.8 * cb),
        cs_ = ss(0.27, 0.4, X) * ss(2.86, 2.7, hy) * ss(0.92, 0.62, hz) * (1 - ear),
        soft = Math.max(bs, cs_);
      len = mix(len, mix(0.17, 0.25, ss(2.98, 2.6, hy)) + 0.06 * ss(2.55, 2.3, hy), bs);
      len = mix(
        len,
        0.1 + 0.05 * ss(2.4, 2.15, hy) + 0.08 * ss(0.62, 0.4, hz) * ss(2.75, 2.5, hy),
        cs_ * (1 - bs),
      );
      len = mix(len, 0.085, cb * 0.9 * (1 - fr * 0.6));
      len = mix(len, 0.15, ss(0.35, 0.9, cr) * (1 - 0.5 * bs) * (1 - cq));
      len = mix(len, 0.36, rf);
      // hair of the crown flows over the foot of the ear
      const lt = ek ? 1 : EAR.lip(Math.abs(x) - HO[0], z - HO[2]),
        lf_ = ss(0.09, 0.02, Math.abs(lt)) * ss(0.17, 0.25, X) * ss(2.7, 2.8, hy) * ss(0.05, 0.2, hz);
      len = mix(len, 0.06 + 0.07 * R(), lf_);
      len = mix(len, 0.17, ss(2.7, 2.9, hy) * ss(0.42, 0.25, hz) * (1 - ear) * (1 - lf_));
      // the edge of the cheek puff: longer tips hang over the crease
      len = mix(len, 0.15, 0.8 * ss(0.2, 0.6, cb) * ss(0.98, 0.7, cb) * ss(0.4, 0.2, hz));
      // along the jaw it hangs free, over the first hairs of the chest: no edge between head and body
      const jb =
        ss(2.42, 2.1, hy + (R() - 0.5) * 0.14) *
        ss(0.14, 0.28, X + 0.8 * Math.max(0, 0.74 - hz)) *
        ss(-0.4, -0.1, hz) *
        ss(0.1, 0.25, X + Math.max(0, hz)) *
        (1 - 0.8 * cb) *
        (1 - ear);
      len = mix(
        len,
        0.36 + 0.12 * ss(0.4, 0.1, hz) - 0.18 * ss(0.35, 0.55, hz) + 0.12 * lowNoise(x, y, z, 13)[1],
        jb,
      );
      const tp = ek ? 0 : temple(Math.abs(x) - HO[0], y - HO[1], z - HO[2]);
      // the same lilac as in the shader of the skin (bareS), fainter
      const dc = Math.exp(-(((X - 0.134) / 0.033) ** 2) - ((hy - 2.566) / 0.044) ** 2) * ss(0.55, 0.7, hz) * (1 - ear),
        bg = ss(0.13, 0.06, X) * ss(2.4, 2.45, hy) * ss(2.64, 2.52, hy) * ss(0.6, 0.75, hz) * (1 - ear),
        lil = [
          1 - 0.05 * tp - 0.24 * dc - 0.03 * bg,
          1 - 0.13 * tp - 0.44 * dc - 0.07 * bg,
          1 - 0.1 * tp - 0.37 * dc - 0.05 * bg,
        ];
      if (R() < 0.35 * tp || dc > 0.3) return;
      len = mix(len, 0.12, 0.8 * tp);
      const fw_ =
        Math.exp(-(((z - HO[2] + 0.02 + 0.56 * (2.74 - (y - HO[1]))) / 0.15) ** 2)) *
        ss(2.9, 2.74, y - HO[1]) *
        ss(2.05, 2.3, y - HO[1]) *
        ss(0.16, 0.3, Math.abs(x)) *
        (1 - ear);
      len = mix(len, 0.33, 0.9 * fw_);
      len *= 0.55 + R() * 0.8;
      let f = norm([
        hx * 1.0,
        (hy - 2.42) * 0.9 - 0.25 * ss(2.6, 2.2, hy) - 0.25 * ss(0.5, 0.1, hz),
        (hz - 1.05) * 0.9,
      ]);
      if (hy < 2.35) {
        const k = ss(2.35, 2.0, hy);
        f = [mix(f[0], hx * 0.35, k), mix(f[1], -1, k), mix(f[2], -0.1, k)];
      }
      {
        const k = Math.max(bk, ck * 0.8),
          q = norm([hx * 0.55, (hy - 2.92) * 0.9 - 0.35, (hz - 0.55) * 0.9 - 0.12]);
        f = f.map((v, i) => mix(v, q[i], k));
      }
      // the crown is one whorl on the midline behind the ears: short there, longer the further the hair runs from it
      const wr_ = Math.hypot(hx, (hy - 3.02) * 0.9, hz - 0.02),
        wk = ss(2.5, 2.8, hy) * ss(0.42, 0.28, hz) * (1 - ear) * (1 - ss(0.14, 0.24, X) * ss(-0.1, 0.02, hz)),
        wd_ = ss(0.2, 0.42, X);
      if (wk > 0) [f, len] = whorl(f, len, hx, hy, hz, wr_, wk, wd_, lowNoise(x, y, z, 21));
      f = [mix(f[0], sd * 0.25, ear), mix(f[1], 1, ear), mix(f[2], -0.05, ear)];
      if (ek === 1) {
        const q = +(ev + (R() - 0.5) * 0.12 < 0.02);
        if (q) f = [sd * 0.2 * (1 - es), -0.8, -0.7];
        else {
          // along the ear itself, so that no hair cuts through to the inside
          const v = clamp(ev, 0, 0.9),
            A = EAR.pt(es, v, 0),
            B = EAR.pt(es, v + 0.1, 0);
          f = norm([sd * (B[0] - A[0]), B[1] - A[1], B[2] - A[2]]);
        }
      }
      if (ek > 1) f = f.map((q) => q + (R() - 0.5) * 1.1);
      if (cq > 0) f = [mix(f[0], hx * 0.5, cq * 0.8), mix(f[1], -1, cq * 0.8), mix(f[2], -0.35, cq * 0.8)];
      const no = lowNoise(x, y, z, 9),
        k0 = (0.1 + 0.5 * len) * (1 - 0.55 * cq) * (1 - (ek === 1 ? 0.75 : 0.4) * ear);
      f = f.map((q, i) => q + no[i] * 0.1 * ss(0.05, 0.2, len) + (R() - 0.5) * 2 * k0);
      const k = dot(f, nn);
      f = norm(f.map((q, i) => q - k * nn[i]));
      // the nape goes on into the ruff: fur there hangs a little
      // and at its very end it lifts, to lie over the first hairs of the back
      const nb = ss(0.45, 0.85, g(thin, 1, 0)) * ss(0.15, -0.2, hz) * (1 - ear),
        rim = 0.4 * ss(2.5, 2.25, hy) * ss(0.4, 0.15, hz) * (1 - nb);
      len = mix(len, 0.26, 0.8 * nb);
      // behind the head the fur fans out from between the ears in layered tufts
      {
        const kf = Math.max(bs * ss(2.86, 2.6, hy), cs_ * ss(2.6, 2.35, hy) * 0.75) * (1 - cb),
          fn = bs * ss(2.12, 2.5, hy),
          lx = (m, c) => sd * Math.min(X * m, mix(X * m, c, bs)),
          e = norm([lx(0.45 + 0.9 * fn, 0.45), -1, -0.68 * bs]);
        f = f.map((q, i) => mix(q, e[i], kf));
        const k = dot(f, nn) * (1 - rim) * (1 - 0.7 * rf);
        f = norm(f.map((q, i) => mix(q - k * nn[i], [hx * 0.9, -1, 0.1 * ss(0, 0.4, hz)][i], 0.75 * rf)));
      }
      const Lk =
          ss(0.12, 0.26, len) * Math.max(bs, cq, 0.8 * cs_) * (1 - cb) * (1 - 0.5 * wk * ss(0.6, 0.3, wr_)),
        K4 = Lk > 0 ? inLock(x, y, z, nn, f, 0.125, 1.7) : NOLOCK;
      len = mix(
        len,
        clamp(len * (0.8 - 0.25 * cq + (0.4 + 0.35 * cq) * K4.h3) + K4.a, len * 0.5, len * 1.55),
        0.8 * Lk,
      );
      const lk = ss(0.14, 0.3, len) * (1 - 0.75 * cq) * (1 - 0.72 * cs_ * (1 - bs) * (1 - cr) - 0.1 * bs),
        [g3_, gh, bd] = lk > 0 ? lockAt(x, y, z, 0.115) : [[x, y, z], 0.5, 0],
        dl = [g3_[0] - x, g3_[1] - y, g3_[2] - z],
        dn2 = dot(dl, nn);
      let br = 1;
      len *= mix(1, 0.74 + 0.5 * ((gh * 31.3) % 1), lk);
      const nap = bk * ss(3.0, 2.7, hy),
        lf =
          (0.16 + R() * 0.18 + 0.17 * lk) * (1 - 0.35 * cs_ * (1 - bs)) * (1 - 0.6 * bs) +
          0.04 * nap -
          0.25 * rim +
          0.25 * crn * ss(0.55, 0.35, hz) * (1 - 0.9 * wk) +
          0.1 * nb -
          0.1 * wk * ss(-0.22, -0.02, hz),
        d0 = norm(f.map((q, i) => q + nn[i] * lf + K4.sv[i] * (K4.h - 0.5) * (1.1 + 0.6 * bs) * Lk)),
        d1 = norm(
          f.map(
            (q, i) =>
              q +
              nn[i] *
                (0.03 +
                  0.1 * R() +
                  0.12 * lk * (1 - Lk) -
                  0.08 * nap -
                  0.12 * wk * ss(-0.22, -0.02, hz) -
                  0.12 * rim +
                  (K4.h2 - 0.3) * (0.3 - 0.2 * bs) * Lk) +
              K4.sv[i] * (K4.h1 - 0.5 + (K4.h - 0.5) * 1.2) * Lk +
              ((dl[i] - dn2 * nn[i]) * 1.3 * lk * (1 - 0.6 * Lk) + K4.sv[i] * K4.s * 1.25 * Lk) / len,
          ),
        ),
        n = Fr.n,
        wh = (1 - fw * (1 - cq)) * (1 - ear);
      br =
        (0.96 + R() * 0.1 + 0.14 * fw_) *
        mix(1, 0.92, clamp(Math.sqrt(bd) / 0.115 / 0.75) * lk) *
        (1 - 0.09 * Lk * ss(0.35, 0.95, Math.sqrt(K4.b) / 0.125)) *
        (1 - 0.2 * cr - 0.22 * cr ** 6) *
        // the shade her chin throws on the throat
        (1 - 0.2 * ss(2.16, 2.08, hy) * ss(1.86, 2.04, hy) * ss(0.25, 0.5, hz) * ss(0.42, 0.18, X));
      // cheeks are plush: short dense hair in small tufts, each leaning its own way and catching its own light
      const pl = cs_ * (1 - bs) * (1 - cq) * (1 - 0.6 * fw),
        [g5, h5, b5] = pl > 0.02 ? lockAt(x, y, z, 0.07) : [[x, y, z], 0.5, 0];
      {
        const p = cb * (1 - ear) * (1 - fw * 0.35),
          dn_ = -0.42 * nn[1] - 1 * nn[2],
          fb = norm([-dn_ * nn[0], -0.42 - dn_ * nn[1], -1 - dn_ * nn[2]]);
        for (let i = 0; i < 3; i++) {
          d0[i] = mix(d0[i], fb[i] * 0.6 + no[i] * 0.25 + nn[i] * 0.8 + (R() - 0.5) * 0.6, p);
          d1[i] = mix(
            d1[i],
            fb[i] * 0.55 + no[i] * 0.3 + nn[i] * 0.4 + (R() - 0.5) * 0.5 + (i === 1 ? -0.2 : 0),
            p,
          );
        }
        if (pl > 0.02) {
          const e = [g5[0] - x, g5[1] - y, g5[2] - z],
            k = dot(e, nn),
            r_ = [h5 - 0.5, ((h5 * 13.7) % 1) - 0.5, ((h5 * 57.1) % 1) - 0.5];
          for (let i = 0; i < 3; i++) {
            d0[i] += r_[i] * 0.5 * pl;
            d1[i] += (r_[i] * 0.9 + ((e[i] - k * nn[i]) * 0.9) / len + nn[i] * 0.12) * pl;
          }
          br *= 1 - pl * (0.2 * clamp(Math.sqrt(b5) / 0.052) + 0.13 * ((h5 * 31.3) % 1) - 0.09);
        }
      }
      // behind and between the ears it is short and ruffled, and lies out over the backs of the ears
      const rz = 0.45 * ss(2.66, 2.86, hy) * ss(0.42, 0.2, hz) * (1 - ear) * (1 - lf_);
      if (rz > 0) br *= ruffle(d0, d1, rz, wk, sd, X, hz, nn, no, lowNoise(x, y, z, 19));
      // cheek and nape are one mass: long tufts lie over the furrow that runs from the foot of the ear down between them
      if (fw_ > 0)
        for (let i = 0; i < 3; i++) {
          d0[i] = mix(d0[i], [sd * 1.0, -0.25, -0.3][i] + no[i] * 0.35 + (R() - 0.5) * 0.4, 0.85 * fw_);
          d1[i] = mix(
            d1[i],
            [sd * 0.3, -0.75, -0.65][i] + K4.sv[i] * (K4.h1 - 0.5) * 0.8 + no[i] * 0.3 + (R() - 0.5) * 0.35,
            0.85 * fw_,
          );
        }
      if (lf_ > 0)
        for (let i = 0; i < 3; i++) {
          d0[i] = mix(d0[i], [sd * 0.35, 0.8, 0.55][i] + (R() - 0.5) * 0.5 + no[i] * 0.3, 0.9 * lf_);
          d1[i] = mix(d1[i], [sd * 0.9, 0.65, 0.1][i] + (R() - 0.5) * 0.6 + no[i] * 0.4, 0.9 * lf_);
        }
      if (jb > 0)
        for (let i = 0; i < 3; i++) {
          d0[i] = mix(
            d0[i],
            [hx * (0.65 + 0.45 * ss(0.3, 0.05, hz)), -0.6, 0.4 * ss(0.2, 0.6, hz) - 0.25 * ss(0.1, -0.3, hz)][
              i
            ] +
              no[i] * 0.12 +
              (R() - 0.5) * 0.3,
            0.85 * jb,
          );
          d1[i] = mix(
            d1[i],
            [
              hx * (0.55 + 0.15 * ss(0.3, 0.05, hz)),
              -0.9,
              0.12 * ss(0.2, 0.6, hz) - 0.25 * ss(0.1, -0.3, hz),
            ][i] +
              K4.sv[i] * (K4.h1 - 0.5) * 0.7 * Lk +
              (R() - 0.5) * 0.25,
            0.85 * jb,
          );
        }
      const kn = Math.max(
          0.75 * ss(2.4, 2.1, hy) * ss(-0.15, 0.4, hz) * (1 - 0.8 * ss(0.3, 0.15, X) * ss(0.55, 0.7, hz)),
          0.9 * jb * ss(0.15, 0.5, hz),
        ),
        [u0, v0] = buv(hx, hy, hz),
        T = [0, 1, 2].map((i) => (d0[i] * 0.5 + d1[i] * 0.5) * len),
        [u1, v1] = buv(hx + T[0], hy + T[1], hz + T[2]);
      ph.uv.set([u0, v0, u1 - u0, v1 - v0], n * 4);
      ph.fw[n] = fw * (1 - cq);
      if (!ek) ph.jq.set(jawQ(hx, hy, hz), n * 4);
      MP.set([a, b, d, u, v], n * 5);
      Fr.add(
        [x, y, z],
        fw_ > 0.02 && fw_ > kn
          ? // they stand clear of the furrow, so they take the light of the cheek in front of them
            norm([mix(nn[0], sd * 0.8, fw_), mix(nn[1], 0.5, fw_), mix(nn[2], 0.65, fw_)])
          : kn > 0
          ? norm([mix(nn[0], hx * 1.2, kn), mix(nn[1], 0.45, kn), mix(nn[2], 1, kn)])
          : rnd > 0
            ? norm(rq.map((q, i) => mix(nn[i], q, rnd)))
            : nn,
        d0,
        d1,
        len,
        mix(0.0036, 0.0076, clamp(len / 0.2)) *
          (1 + 0.4 * pl) *
          (1 - 0.45 * cq) *
          mix(0.72, 1, ss(0.13, 0.26, dn)) *
          (hz > 0.4 ? mix(0.35, 1, ss(1.2, 3.2, ed)) : 1) *
          clamp(Math.sqrt(216000 / COUNT), 1, 1.4) *
          (0.7 + 0.6 * R()) *
          (1 - 0.68 * tp) *
          (ek ? mix(1, 0.55, ss(0.1, 0.4, ev)) : 1),
        // soft shade her own shape throws: under the muzzle and jaw, in the whisker crease, beside the bridge of the nose
        clamp(
          1 -
            0.62 * ss(2.13, 2.04, hy) * ss(1.8, 2.0, hy) * ss(0.3, 0.5, hz) * ss(0.45, 0.2, X) -
            0.45 *
              Math.exp(-(((Math.hypot((hz - 0.34) / 0.33, (hy - 2.42) / 0.27) - 1.3) / 0.16) ** 2)) *
              ss(0.6, 0.72, hz) *
              ss(2.5, 2.35, hy) *
              ss(0.2, 0.3, X) -
            0.4 * Math.exp(-(((X - 0.115) / 0.04) ** 2) - ((hy - 2.56) / 0.09) ** 2) * ss(0.5, 0.7, hz) -
            // the eye lies deep: shade under the brow and at the inner corner
            0.42 * Math.exp(-(((ed - 1.1) / 0.4) ** 2)) * ss(0.4, 0.6, hz) * ss(0.75, -0.6, ex - 0.35 * ey),
          0.3,
          1,
        ),
        (1 - Lk * (0.11 + 0.06 * cq) * K4.pt) * (1 - 0.28 * cr),
        { si: bsi, sw: bsw, mu: bmu, i: vi },
        [0, 1, 2].map(
          (k) => mix(g(cl, 3, k), [0.9, 0.893, 0.884][k], ek ? mix(1, 0.2, ss(0.02, 0.4, ev)) : wh) * br * lil[k],
        ),
      );
    };
    for (let c = 0; c < N; c++) {
      if (c % 256 === 0) await breathe();
      grow();
    }
    const WN = 2000,
      Fw = new Fur(WN, true),
      wh_ = { uv: new Float32Array(WN * 4), fw: new Float32Array(WN), jq: new Float32Array(WN * 4) },
      wi = new Uint32Array(WN * 2),
      wm = new Float32Array(WN);
    Fw.fat = 1.7;
    Fw.fine = 1;
    {
      const A = [],
        B = [],
        T = [],
        O_ = [];
      const C_ = [],
        D = [],
        LP_ = [];
      for (let i = 0; i < EAR.n0; i++) {
        const X = Math.abs(P[i * 3] - HO[0]),
          z = P[i * 3 + 2] - HO[2],
          t = EAR.lip(X, z);
        if (EAR.cap[i] > 0.4 && t > -0.02 && t < 0.035 && X > 0.23 && X < 0.5) LP_.push(i);
      }
      for (let i = EAR.n0; i < n; i++) {
        const [k, s, v] = EAR.K[i - EAR.n0];
        if (k > 1 && s < 0.2 && v > 0.02 && v < 0.42 && R() < ss(0.36, 0.02, v)) A.push(i);
        if (s < 0.08 && v > 0.01 && v < 0.36) D.push(i);
        if (k > 1 && s > 0.9 && v > 0.02 && v < 0.14) O_.push(i);
        if (k > 1 && s < 0.45 && v < 0.1 && v > -0.05) B.push(i);
        if ((s < 0.03 || s > 0.97) && v > 0.12) (T.push(i), v > 0.9 && C_.push(i));
      }
      const hair = (L_, n, fn) => {
          for (let c = 0; c < n && L_.length; c++) {
            const i = L_[(R() * L_.length) | 0],
              sd = Math.sign(BU.P[i * 3]),
              nn = norm([sd * 0.45, 0.55, 0.7]),
              [, es, ev] = EAR.K[i - EAR.n0] || [0, 0, 0],
              j = i >= EAR.n0 && ev > 0 && ev < 0.97 ? i + 40 : i, // roots lie anywhere between two rows
              m = R(),
              [d0, d1, len, w] = fn(sd, ev, es, Math.sin(ev * 47 + es * 29 + sd)),
              b = 0.9 + R() * 0.08;
            const wt = L_ === A ? [b * 0.97, b * 0.9, b * 0.885] : [b, b * 0.965, b * 0.95];
            wi.set([i, j], Fw.n * 2);
            wm[Fw.n] = m;
            Fw.add(
              [0, 1, 2].map((k) => mix(P[i * 3 + k], P[j * 3 + k], m)),
              nn,
              norm(d0),
              norm(d1),
              len,
              w,
              1,
              1,
              { si: bsi, sw: bsw, mu: bmu, i },
              wt,
            );
          }
        },
        u = () => R() - 0.5;
      // long fine hairs rise from the inner edge, sweep over the opening and sink again before the outer rim
      hair(A, 480, (s, v, e, g) => {
        const q = R();
        return [
          [
            s * (mix(0.4, 0.85, ss(0.08, 0.3, v)) + g * 0.12 + u() * 0.45),
            mix(1, 0.6, ss(0.1, 0.36, v)) + u() * 0.45,
            0.42 + u() * 0.3,
          ],
          [s * (1.1 + u() * 0.2), -0.12 + g * 0.25 + u() * 0.6, -0.5 + u() * 0.3],
          mix(0.62, 0.3, ss(0.12, 0.42, v)) * (0.3 + 0.7 * q),
          0.0011,
        ];
      });
      hair(B, 420, (s, v, e, g) => [
        [s * (0.4 + g * 0.2 + u() * 0.4), 1, 0.55 + u() * 0.3],
        [s * (1.1 + u() * 0.3), -0.1 + g * 0.3 + u() * 0.5, -0.3 + u() * 0.4],
        0.45 * (0.35 + R() * 0.8),
        0.0014,
      ]);
      // two loose tufts stand out sideways at the outer foot
      hair(O_, 30, (s, v, e, g) => [
        [s * (0.7 + u() * 0.4), 0.5 + g * 0.2 + u() * 0.3, 0.45 + u() * 0.4],
        [s * (0.7 + u() * 0.4), -0.9 + g * 0.3 + u() * 0.5, -0.1 + u() * 0.6],
        0.2 * (0.3 + 0.7 * R()),
        0.0005,
      ]);
      // short fur folds over the foot of the inner edge, so the ear grows out of the crown
      hair(D, 260, (s) => [
        [s * (u() * 0.8 - 0.25), 0.55 + u() * 0.4, 0.7],
        [s * (0.1 + u() * 0.9), 0.55 + u() * 0.4, 0.1 + u() * 0.5],
        0.05 + R() * 0.07,
        0.0011,
      ]);
      hair(LP_, 80, (s) => [
        [s * (0.4 + u() * 0.6), 0.9 + u() * 0.4, 0.45 + u() * 0.3],
        [s * (0.9 + u() * 0.5), 0.6 + u() * 0.7, 0.05 + u() * 0.4],
        0.13 * (0.3 + R() * 0.8),
        0.0008,
      ]);
      // a halo of the finest fuzz along the rim, a wisp longer at the tip
      hair(T, 460, (s, v, e) => {
        // each lies along the rim, so together they read as one soft white line
        const a = EAR.pt(e, Math.min(v, 0.93), 0),
          b = EAR.pt(e, Math.min(v, 0.93) + 0.05, 0),
          d = norm([s * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]]),
          o = e < 0.5 ? -0.12 : 0.22;
        return [
          [d[0] + s * o + u() * 0.2, d[1] + u() * 0.2, d[2] + u() * 0.2],
          [d[0] + s * o * 0.6 + u() * 0.3, d[1] + u() * 0.2, d[2] + u() * 0.3],
          0.03 + R() * 0.03,
          0.0008,
        ];
      });
      hair(C_, 34, (s) => [
        [s * 0.5 + u() * 0.5, 1, u() * 0.4],
        [s * 0.9 + u() * 0.6, 0.9, u() * 0.4],
        0.02 + R() * R() * 0.06,
        0.0006,
      ]);
    }
    const wu = Fw.build(9, null, wh_);
    wu.userData.bust = 1;
    cat.add(wu);
    const wr = wu.geometry.attributes.root;
    const fu = Fr.build(small ? 3 : 4, null, ph);
    fu.userData.bust = 1;
    cat.add(fu);
    const ra = fu.geometry.attributes.root;
    return () => {
      const pa = G.attributes.position.array,
        o = [0, 0, 0];
      Gr.apply(P, bfo, bhw, pa);
      CUT.forEach(([a, b, t], i) => {
        for (let j = 0; j < 6; j++)
          pa[(n + i * 2) * 3 + j] = mix(pa[a * 3 + (j % 3)], pa[b * 3 + (j % 3)], t);
      });
      Gr.warp(HO[0], HO[1] + JH[0], HO[2] + JH[1], null, 0, 1, o);
      U.uJH.value.set(o[1], o[2], LX * Gr.G.H);
      G.attributes.position.needsUpdate = true;
      const A = ra.array;
      for (let i = 0; i < Fr.n; i++) {
        const [a, b, c, u, v] = [
            MP[i * 5] * 3,
            MP[i * 5 + 1] * 3,
            MP[i * 5 + 2] * 3,
            MP[i * 5 + 3],
            MP[i * 5 + 4],
          ],
          w = 1 - u - v;
        for (let k = 0; k < 3; k++) A[i * 3 + k] = pa[a + k] * w + pa[b + k] * u + pa[c + k] * v;
      }
      ra.needsUpdate = true;
      for (let i = 0; i < Fw.n; i++)
        for (let k = 0; k < 3; k++)
          wr.array[i * 3 + k] = mix(pa[wi[i * 2] * 3 + k], pa[wi[i * 2 + 1] * 3 + k], wm[i]);
      wr.needsUpdate = true;
    };
  })();
  bustFit();

  // ---------- head group: ears, eyes, nose, whiskers ----------
  const H = new THREE.Group();
  H.position.set(...HO.map((v, i) => v - BONES[ID.head].b[i]));
  node[ID.head].add(H); // child coords = head sculpt coords
  const std = (o) => new THREE.MeshPhysicalMaterial(o);

  await stage('face');
  const eyeU = [],
    eyeM = [],
    ER = 0.118;
  for (const sd of [-1, 1]) {
    const u = {
      uOpen: { value: 1 },
      uLook: { value: new THREE.Vector2() },
      uPupil: { value: 0.32 },
      uSd: { value: sd },
      uKey: U.uKey,
      uAnat: { value: 0 },
      uSkin: U.uSkin,
      uFace: U.uFace,
      uIris: { value: irisT },
      uPhoto: { value: 1 },
      uKC: U.uKC,
      uAC: U.uAC,
      uDil: { value: 0 },
      uBust: U.uBust,
      uAt2: { value: EB[sd < 0 ? 0 : 1] },
      uAt: { value: new V() },
      uRot: { value: new THREE.Matrix3() },
    };
    eyeU.push(u);
    const e = new THREE.Mesh(
      new THREE.SphereGeometry(ER, 64, 48),
      new THREE.ShaderMaterial({
        alphaToCoverage: true,
        uniforms: u,
        vertexShader: `varying vec3 L,W,N;varying vec3 E;varying vec2 F,F2;uniform float uPhoto;uniform vec3 uAt,uAt2;uniform mat3 uRot;${`void main(){vec3 hw=uRot*position+uAt2;hw.x=abs(hw.x);vec3 hp=(hw-vec3(${BUST.off.map((v) => v.toFixed(5))}))/${BUST.K.toFixed(5)};float pm=1./(1.-hp.z*${BUST.P.toFixed(5)});F2=vec2((${BUST.CX.toFixed(3)}+${BUST.S.toFixed(3)}*hp.x*pm)/${BUST.W}.,1.-(${BUST.CY.toFixed(3)}-${BUST.S.toFixed(3)}*hp.y*pm)/${BUST.H}.);`}L=normalize(position);F=((uRot*position+uAt).xy-vec2(-.8,2.0))/vec2(1.6,1.5);vec4 w=modelMatrix*vec4(position,1.);W=w.xyz;N=normalize(mat3(modelMatrix)*normal);E=normalize(cameraPosition-w.xyz)*mat3(modelMatrix);gl_Position=projectionMatrix*viewMatrix*w;if(uPhoto>.5){vec4 c=projectionMatrix*viewMatrix*vec4(w.xyz+normalize(cameraPosition-w.xyz)*.06,1.);gl_Position.z=c.z/c.w*gl_Position.w;}}`,
        fragmentShader:
          EYL +
          `uniform float uOpen,uPupil,uSd,uAnat,uSkin,uPhoto,uDil;uniform vec3 uKC,uAC;uniform sampler2D uBust;varying vec2 F2;uniform vec2 uLook;uniform vec3 uKey;uniform sampler2D uFace,uIris;varying vec3 L,W,N,E;varying vec2 F;
float h(float n){return fract(sin(n)*43758.5);}float ns(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
float soft(vec3 r,vec3 d,vec3 u,vec2 s){vec3 x=normalize(cross(u,d)),y=cross(d,x);float k=dot(r,d);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(r,x),dot(r,y))/k)-s;return smoothstep(.05,-.03,max(q.x,q.y));}
void main(){vec3 n=normalize(N),v=normalize(cameraPosition-W);vec2 p=L.xy;p.x*=uSd; // +x = outer corner
 // lids traced from her photo: an ellipse tilted twenty degrees, with a tear duct at the low inner end
 vec2 g=mat2(.874,-.486,.486,.874)*p;float a=clamp(g.x/.788,-1.,1.),ar=sqrt(max(0.,1.-a*a)),ch=-.62*uOpen*(1.-uOpen)*.5*(a+sqrt(a*a+.04)),up=min(ar*.634,ch+ar*(-.30+.934*pow(uOpen,.62))-(a*.45-.05)*ar*uOpen*(1.-uOpen)),lo=max(-ar*.634,ch-ar*(mix(.36,.634,uOpen)-.42*uOpen*(1.-uOpen))); // as the lids sink the outer corner comes down with them

 float ins=min(up-g.y,g.y-lo);float duct=.058-length((p-vec2(-.70,-.52))*vec2(1.25,.72));if(uOpen>.4)ins=max(ins,duct);else duct=-1.;

 if(uPhoto>.5){float lm=0.;float el=eyl(g);float ea=smoothstep(0.,1.,(1.045-el)/fwidth(el)+.5);if(ea<.02)discard;
  vec2 q=L.xy-uLook*.35*smoothstep(1.05,.55,el);q.x*=uSd;vec3 ph=texture2D(uIris,q*.5+.5).rgb;
  {vec2 o_=q-vec2(.01,.09);float rr_=length(o_),an_=atan(o_.y,o_.x);ph*=1.+.20*(ns(an_*24.)*.5+ns(an_*57.+rr_*5.)*.5-.5)*smoothstep(.22,.42,rr_)*smoothstep(.80,.55,rr_);}
  ph*=vec3(2.12,1.82,1.55)*mix(1.,.86+.34*ns(atan(q.y,q.x)*7.+3.),smoothstep(.55,.70,el)*smoothstep(.95,.80,el)*smoothstep(.2,-.3,q.y)); // the gold ring is uneven, like petals
    ph*=mix(vec3(1.),vec3(.36,.24,.18),smoothstep(.86,1.0,el)*.85); // brown limbal ring
  {vec2 pp=(q-vec2(-.005,.10));float w_=.250*mix(1.,1.82,uDil),h_=mix(.395,.46,uDil),t_=clamp(pp.y/h_,-1.,1.),hw=w_*mix(t_<0.?pow(max(0.,1.-pow(-t_,1.9)),.85):sqrt(1.-t_*t_),sqrt(1.-t_*t_),uDil),e_=(abs(pp.x)-hw)*.9;e_=max(e_,(abs(pp.y)-h_)*.9); // a pear: round on top, pointed below
     ph=mix(ph,ph*vec3(.62,.76,.70),smoothstep(.20,.0,e_)*.8);ph=mix(ph,mix(vec3(.010,.011,.013),vec3(.030,.034,.042),smoothstep(-.25,.4,pp.y)),smoothstep(.018,-.018,e_));}
  // the upper lid throws a soft shade, deepest right under its edge
  {float dl=ar*.655-g.y;ph*=mix(.26,1.,smoothstep(-.02,.50,dl));ph*=mix(.72,1.,smoothstep(0.,.07,1.045-el));}
  {vec3 rr=reflect(-v,n);vec3 wd=normalize(vec3(.04,.48,.88));vec3 wx=normalize(cross(vec3(0.,1.,0.),wd)),wy=cross(wd,wx);float wk=max(dot(rr,wd),.05);vec2 wq=vec2(dot(rr,wx),dot(rr,wy))/wk/vec2(.05,.15);float gl=(exp(-pow(dot(wq,wq),3.))*.5+exp(-dot(wq,wq)*.09)*.028)*step(0.,dot(rr,wd));float sk=smoothstep(.05,.75,rr.y)*.020;ph+=vec3(.92,.96,1.)*(gl+sk)*smoothstep(1.,.86,el)+vec3(1.)*pow(1.-max(0.,dot(n,v)),5.)*.12*smoothstep(1.,.85,el);
   float te=smoothstep(.10,.03,abs(el-.965))*smoothstep(-.25,-.55,g.y);ph+=te*.05*ns(a*22.);}
    ph*=mix(.45,1.,smoothstep(.0,.55,normalize(E).z)); // seen from the side the iris goes dark
    // liner: hair thin, darkest at the inner corner
  ph=mix(ph,mix(mix(vec3(.17,.095,.10),vec3(.060,.034,.030),smoothstep(-.35,.3,g.y)),vec3(.10,.045,.055),smoothstep(.2,-.7,p.x)),smoothstep(.965,1.012,el));
  if(uOpen<.05)discard;if(uOpen<.985){float rw=.075*(.75+.5*ns(a*38.))*sqrt(ar),k=smoothstep(0.,.25,1.-uOpen)*smoothstep(.05,.2,uOpen);{float ke=min(min(up+rw*k-g.y,g.y-lo+rw*.7*k),mix(1.18,1.04,k)-el);ea=min(ea,smoothstep(0.,1.,ke/max(fwidth(ke),1e-4)+.5));if(ea<.02)discard;}float rm=k*max(smoothstep(-.02,.02,g.y-up),smoothstep(-.02,.02,lo-g.y));vec3 rc=mix(vec3(.20,.105,.095),vec3(.50,.36,.33),clamp(max(g.y-up,(lo-g.y)*1.4)/rw,0.,1.));ph*=mix(.42,1.,smoothstep(0.,.26,up-g.y))*mix(.6,1.,smoothstep(0.,.05,g.y-lo));ph=mix(ph,rc,rm);}
  ph=mix(vec3(dot(ph,vec3(.3,.6,.1))),ph,.70)*vec3(1.0,.985,.98);gl_FragColor=vec4(ph*mix(.80+.34*clamp(dot(n,uKey)+.2,0.,1.),1.0,lm)*mix(uAC,uKC,.5),ea);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  return;}
 vec3 ev=normalize(E);vec2 q=L.xy-uLook-ev.xy*.10;float r=length(q),an=atan(q.y,q.x*uSd);
 float R_=clamp(r/.735,0.,1.);vec3 iris=texture2D(uIris,vec2(an/6.28318,1.-mix(.42,.97,R_))).rgb;float w=ns(r*20.)*.12;
 iris*=vec3(.96,1.10,.86);float fib=ns((an+w)*30.)*.35+ns((an+w*.6)*74.+r*4.)*.35+ns(an*150.+r*11.)*.30;iris*=.82+.36*fib;iris*=1.+.30*smoothstep(.50,.30,r)*smoothstep(.2,.3,r);
 iris*=1.-.80*smoothstep(.62,.765,r);iris*=.82+.42*smoothstep(.55,-.6,q.y);
 float ps=length(vec2(q.x/(uPupil*.60+.02),q.y/.42));ps=mix(ps,r/.52,smoothstep(.55,1.,uPupil));vec3 c=mix(vec3(.004,.004,.006),iris,smoothstep(.95,1.05,ps));
 c=mix(c,vec3(.045,.024,.02),smoothstep(.70,.80,r));c=mix(c,vec3(.23,.12,.12)*(.8+.4*ns(p.x*50.+p.y*30.)),smoothstep(-.02,.045,duct));
 c*=mix(.20,1.,smoothstep(0.,.26,up-g.y))*mix(.55,1.,smoothstep(0.,.07,g.y-lo));c*=.9+.5*max(0.,dot(n,uKey));
 // what a wet eye mirrors: a window, a paler wall, the dark floor
 vec3 rf=reflect(-v,n);float fr=.03+.97*pow(1.-max(0.,dot(n,v)),5.);float win=soft(rf,normalize(vec3(-.42,.62,.66)),vec3(0.,1.,0.),vec2(.16,.24));win*=1.-.75*smoothstep(.022,.012,abs(dot(rf,normalize(cross(vec3(0.,1.,0.),vec3(-.42,.62,.66))))));
 float w2=soft(rf,normalize(vec3(.75,.25,.6)),vec3(0.,1.,0.),vec2(.07,.35));vec3 env=mix(vec3(.10,.085,.075),vec3(.62,.62,.64),smoothstep(-.3,.8,rf.y));c+=env*(fr*1.1+.012)+vec3(.95,.98,1.)*(win*.62+w2*.10);
 float te=smoothstep(.030,.0,g.y-lo)*smoothstep(-.7,-.3,-abs(p.x));c+=vec3(1.)*te*.16*ns(p.x*26.);
 if(uAnat>.5){float k=smoothstep(.72,.78,r);vec3 sc=mix(vec3(.80,.76,.70),vec3(.62,.32,.28),.35*smoothstep(.55,.9,ns(an*9.)*ns(r*14.+an*3.)+r*.3));c=mix(c,sc*(.5+.55*max(0.,dot(n,uKey))),k);gl_FragColor=vec4(c,1.);}
 else{ // a closing lid drags the fur above it down across the eye
  vec2 s=g;float open=.634*ar;if(g.y<open&&g.y>=lo-.001)s.y=open+.16+(g.y-up)*.45;else if(g.y<lo&&g.y>-.54*ar)s.y=-.54*ar-.16-(lo-g.y)*.4;vec2 b=mat2(.874,.486,-.486,.874)*s-p;vec2 fu=F+vec2(b.x*uSd,b.y)*${(0.118).toFixed(3)}/vec2(1.6,1.5);
  vec3 lid=texture2D(uFace,ins<0.?fu:F).rgb*1.04;lid=mix(lid,vec3(.72,.42,.38),uSkin*.7);lid*=.52+.72*clamp((dot(n,uKey)+.35)/1.35,0.,1.);vec3 rim=vec3(.105,.058,.052);
  float aa=fwidth(ins)+.006;vec3 o=mix(rim,lid,smoothstep(.0,.075,-ins));o=mix(o,c,smoothstep(-aa,aa,ins-.018));gl_FragColor=vec4(o,1.);}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
    );
    e.userData.keep = 1;
    eyeM.push(e);
    e.position.set(sd * EYE.x, EYE.y, EYE.z - 0.022);
    e.rotation.set(-0.04, sd * 0.28, 0, 'YXZ');
    H.add(e);
    u.uAt.value.copy(e.position);
    u.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(e.rotation));
  }
  seed = -1394420576; // her whiskers are the same on every device
  // whiskers + brows
  {
    const FG = new THREE.SphereGeometry(0.0036, 8, 6),
      fm = std({ color: 0xb98f88, roughness: 0.9 });
    const wm = std({
      color: 0xf6f3ee,
      roughness: 0.35,
      emissive: 0xffffff,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.8,
    });
    wm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, whU);
      s.vertexShader =
        'uniform vec3 uWh;uniform vec4 uSq;uniform float uPx;varying float vWa;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          'vec3 transformed=position+normal*0.;{float r0=.0019*(1.-.93*uv.x),px=-(modelViewMatrix*vec4(position,1.)).z*uPx/projectionMatrix[1][1];transformed+=normal*max(0.,px-r0);vWa=clamp(r0/px*1.1,.24,1.)*(1.-smoothstep(.65,1.,uv.x)*.8);}{float e=max(0.,abs(transformed.x)-.15);transformed+=uSq.z*e*vec3(-.30*sign(transformed.x),.30+(transformed.y-2.33)*min(1.,e*4.)*.5,.80);}transformed+=uWh*uv.x*uv.x*uv.y;{float wy=(modelMatrix*vec4(transformed,1.)).y;transformed+=(vec3(0.,max(0.,.015-wy),0.)*mat3(modelMatrix));}',
        );
      s.fragmentShader =
        'varying float vWa;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.a*=vWa;',
        );
    };
    // stiff at the root, then each gives way in its own place (g: 2 bends all along, 5 only near the end) by its own amount
    const whisk = (p, d, L, sag, r, b = 0, g = 2) => {
      const D = new V(...d).normalize(),
        c = new THREE.CatmullRomCurve3(
          [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) =>
            new V(...p)
              .addScaledVector(D, L * t)
              .add(new V(0, b * Math.sin(3.14 * t) - sag * t ** g, -sag * 0.5 * t ** g)),
          ),
        );
      const G = new THREE.TubeGeometry(c, 30, r, 5),
        P = G.attributes.position;
      for (let i = 0; i <= 30; i++) {
        const o = c.getPointAt(i / 30),
          k = 1 - (0.93 * i) / 30;
        for (let j = 0; j <= 5; j++) {
          const n = i * 6 + j;
          G.attributes.uv.setY(n, clamp(L * 1.1, 0.4, 1.3)); // long ones trail more
          P.setXYZ(n, o.x + (P.getX(n) - o.x) * k, o.y + (P.getY(n) - o.y) * k, o.z + (P.getZ(n) - o.z) * k);
        }
      }
      {
        const o = new THREE.Mesh(G, wm);
        o.userData.wh = 1;
        o.onBeforeRender = (r) => (whU.uPx.value = 1.5 / Math.max(700, r.domElement.height));
        H.add(o);
      }
    };
    for (const sd of [-1, 1]) {
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) {
          if ((r === 0 && k > 1) || (r === 3 && k > 2) || R() < 0.18) continue;
          const u = R(),
            st_ = R() < 0.3 ? 0.15 : 1, // some hardly bend at all
            dr = R() < 0.22 ? 0.35 : 0,
            L = (0.72 + k * 0.17) * (0.5 + u * 0.8);
          whisk(
            [sd * (0.135 + k * 0.04), 2.375 - r * 0.026, 0.958 - k * 0.057],
            [
              sd * (1 - dr * 0.9 + R() * 0.25),
              -0.28 - r * 0.2 - dr + (R() - 0.5) * 0.4,
              0.46 - k * 0.17 + (R() - 0.5) * 0.25,
            ],
            L,
            L * (0.12 + 0.5 * R()) * st_,
            0.0019,
            (R() - 0.35) * 0.06 * st_,
            1.8 + R() * 2.4,
          );
        }

      for (let k = 0; k < 3; k++)
        whisk(
          [sd * (0.16 + k * 0.02), 2.785 + k * 0.004, 0.765 - k * 0.012],
          [sd * (0.25 + k * 0.28), 1, 0.55 - k * 0.12],
          0.34 + R() * 0.24,
          0.1 + R() * 0.08,
          0.0013,
          0.04,
        );
    }
  }

  // inside her mouth, only seen when it opens: one closed bag sewn on along her lips, with gums, teeth and tongue
  const mouth = (() => {
    const pos = [],
      p2 = [],
      jq = [],
      col = [],
      vk = [],
      ix = [],
      lin = (c) => c.map((v) => Math.pow(v, 2.2)),
      put = (p, q, c, k, o = p) => (
        pos.push(...p),
        p2.push(...o),
        jq.push(...q),
        col.push(...c),
        vk.push(...k),
        pos.length / 3 - 1
      ),
      grid = (b, r, w) => {
        for (let i = 0; i < r; i++)
          for (let j = 0; j < w; j++) {
            const a = b + i * (w + 1) + j;
            ix.push(a, a + 1, a + w + 1, a + 1, a + w + 2, a + w + 1);
          }
      };
    // the lip line, evened out and made the same on both sides. s: -1 right corner, 1 left corner
    const line = (s) => {
        let w = 0,
          x = 0,
          y = 0,
          z = 0;
        const X = Math.abs(s) * LX;
        for (const l of LIP) {
          const g = Math.exp(-(((Math.abs(l[3]) - X) / 0.008) ** 2));
          w += g;
          x += g * (Math.abs(l[0]) + X - Math.abs(l[3]));
          y += g * l[1];
          z += g * l[2];
        }
        return [(Math.sign(s) * x) / w, y / w, z / w];
      },
      NS = 48,
      ring = Array.from({ length: NS + 1 }, (_, i) => {
        const s = Math.sin((i / NS - 0.5) * Math.PI);
        return { s, p: line(s) };
      });
    ring.forEach((r, i) => {
      const a = ring[Math.max(0, i - 1)].p,
        b = ring[Math.min(NS, i + 1)].p,
        l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      r.n = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; // straight out of the face
    });
    const rat = (s) => {
        const f = ((Math.asin(clamp(s, -1, 1)) / Math.PI + 0.5) * NS) | 0;
        return ring[Math.min(NS, f)];
      },
      q_ = (s, sg) => jawQ(s * LX, lipY(Math.abs(s) * LX), 0.7, sg);
    // rows from the lips inward: out of the face, up from the lip edge, colour
    const RIM = [
        [-0.006, 0.016, [0.8, 0.66, 0.65]],
        [0.004, 0.008, [0.71, 0.52, 0.52]],
        [0.003, 0, [0.67, 0.46, 0.47]],
        [-0.006, -0.003, [0.61, 0.4, 0.42]],
        [-0.02, 0.002, [0.47, 0.28, 0.31]],
        [-0.034, 0.004, [0.52, 0.32, 0.34]],
        [-0.044, -0.004, [0.6, 0.39, 0.4]],
        [-0.06, 0.008, [0.56, 0.36, 0.37]],
      ],
      ND = 22,
      NR = RIM.length + ND;
    for (const sg of [1, -1]) {
      const b0 = pos.length / 3;
      for (let i = 0; i < NR; i++)
        for (const { s, p, n } of ring) {
          const g = Math.sqrt(1 - s * s),
            q = q_(s, sg),
            c0 = Math.cos((s * Math.PI) / 2),
            rm = RIM[Math.min(i, RIM.length - 1)],
            r = i < 3 ? [rm[0] + 0.012 * s ** 6, ...rm.slice(1)] : rm,
            t = Math.max(0, (i - RIM.length + 1) / ND);
          // further in the corners are rounder than at the lips
          q[0] = mix(
            q[0],
            0.5 - 0.05 * Math.abs(s) - sg * 0.5 * Math.pow(1 - s * s, 0.45),
            0.8 * ss(4, RIM.length + 3, i),
          );
          q[3] = q[0] - 0.45;
          let x = p[0] + n[0] * r[0] + Math.sign(s) * Math.max(0, r[1]) * 0.4 * (1 - g),
            y = p[1] + sg * r[1] * g,
            z = p[2] + n[1] * r[0],
            c = r[2];
          if (t > 0) {
            const u = Math.sqrt(1 - t);
            x = mix(x, s * LX * 0.9, ss(0, 0.2, t)) * (u < 0.01 ? 0 : 0.25 + 0.75 * u);
            z = mix(mix(z, mix(0.66, 0.5, s * s), ss(0, 0.2, t)), 0.2, t);
            y =
              mix(mix(y, sg > 0 ? 2.225 : 2.262, ss(0, 0.2, t)), 2.25, t * t) +
              sg *
                c0 *
                Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5) *
                (sg > 0 ? 0.06 : 0.028) *
                Math.sqrt(1 - t ** 8);
            const dk = ss(0.15, 0.75, t),
              ck = ss(0.45, 0.95, Math.abs(s));
            c = [mix(0.55, 0.33, dk), mix(0.41, 0.18, dk), mix(0.42, 0.22, dk)].map(
              (v) => v * mix(1, 0.72, ck),
            );
            if (sg < 0) c = c.map((v, k) => v * mix(1, [0.9, 0.82, 0.9][k], c0));
          }
          put(
            [x, y, z],
            q,
            lin(c),
            [s, t, sg > 0 ? 0 : 1],
            [x - n[0] * 0.005, i < 3 ? p[1] : y, z - n[1] * 0.005],
          );
        }
      grid(b0, NR - 1, NS);
    }
    // teeth: slim curved cones standing in the gum. a: along the lips, l: length, r: radius, b: how far behind the lip
    const tooth = (sg, a, l, r, b, back, fl = 1) => {
      for (const sd of [-1, 1]) {
        const { p, n: N } = rat(a * sd),
          n = norm([N[0], N[1], 0]),
          q = q_(a * sd, sg),
          b0 = pos.length / 3;
        for (let i = 0; i <= 6; i++) {
          const t = i / 6,
            w = r * Math.pow(1 - t, fl > 1 ? 0.9 : 0.62) * (1 - 0.15 * t);
          for (let j = 0; j <= 8; j++) {
            const h = (j / 8) * Math.PI * 2;
            put(
              [
                p[0] - n[0] * b + n[1] * Math.cos(h) * w * fl - n[0] * Math.sin(h) * w,
                p[1] + sg * (0.006 - (l + 0.006) * t),
                p[2] - n[1] * b - n[0] * Math.cos(h) * w * fl - n[1] * Math.sin(h) * w - back * t * t,
              ],
              q,
              lin(
                [0.88, 0.83, 0.74].map(
                  (v, k) => v * mix([0.72, 0.52, 0.5][k], mix(1, 0.8, ss(0.4, 0.8, a)), ss(0, 0.4, t)),
                ),
              ),
              [a * sd, t, 2],
              [p[0] - n[0] * b, p[1] + sg * 0.012 * (1 - t), p[2] - n[1] * b].map((q, k) =>
                mix(
                  q,
                  [p[0] - n[0] * b + Math.cos(h) * w, p[1] - sg * l * t, p[2] - n[1] * b + Math.sin(h) * w][
                    k
                  ],
                  0.4,
                ),
              ),
            );
          }
        }
        grid(b0, 6, 8);
      }
    };
    tooth(1, 0.33, 0.092, 0.0115, 0.044, 0.028);
    tooth(-1, 0.27, 0.066, 0.0105, 0.048, 0.018);
    for (const k of [0, 1, 2]) {
      tooth(1, 0.03 + k * 0.055, 0.009 + 0.003 * (k > 1), 0.0045, 0.04, 0, 1.3);
      tooth(-1, 0.022 + k * 0.042, 0.007, 0.0035, 0.044, 0, 1.3);
    }
    tooth(1, 0.52, 0.012, 0.005, 0.052, 0.002, 1.3);
    tooth(1, 0.64, 0.024, 0.0065, 0.062, 0.004, 1.9);
    tooth(1, 0.76, 0.024, 0.007, 0.075, 0.006, 2.2);
    tooth(-1, 0.57, 0.018, 0.0065, 0.062, 0.002, 2);
    tooth(-1, 0.72, 0.024, 0.0075, 0.072, 0.004, 2.4);
    // tongue: long and thick, sides curled up, a soft groove, the tip rounded and lying over her lower teeth. Out for a lick it is slim and turns up to the nose
    {
      const path = (a) => new THREE.CatmullRomCurve3(a.map(([z, y]) => new V(0, y, z))),
        rest = path([
          [0.2, 2.2],
          [0.36, 2.25],
          [0.52, 2.27],
          [0.66, 2.275],
          [0.77, 2.298],
          [0.845, 2.288],
          [0.885, 2.24],
          [0.908, 2.205],
          [0.935, 2.2],
        ]),
        lick = path([
          [0.42, 2.19],
          [0.62, 2.225],
          [0.8, 2.205],
          [0.93, 2.215],
          [1.0, 2.28],
          [1.02, 2.36],
          [1.005, 2.44],
        ]),
        nu = 28,
        nv = 30,
        b0 = pos.length / 3;
      for (let i = 0; i <= nv; i++)
        for (let j = 0; j <= nu; j++) {
          const v = Math.sin((i / nv) * Math.PI * 0.5),
            h = (j / nu) * Math.PI * 2,
            u = Math.cos(h),
            up = Math.sin(h),
            tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.45) / 0.55), 2.6))),
            W = 0.106 * mix(0.8, 1, ss(0, 0.4, v)) * tip,
            gr = Math.exp(-((u / 0.3) ** 2)) * ss(0, 0.3, v) * ss(0.92, 0.65, v),
            o = rest.getPoint(v),
            f = rest.getTangent(v),
            th =
              up * 0.03 * Math.pow(tip, 0.7) +
              0.055 * u * u * tip * ss(1.05, 0.6, v) -
              (up > 0 ? 0.022 * gr * up : 0),
            ot = lick.getPoint(v),
            ft = lick.getTangent(v),
            t2 = Math.sqrt(Math.max(0, 1 - Math.pow(clamp((v - 0.7) / 0.3), 2.4))),
            tt = up * 0.012 * t2 + 0.012 * u * u * t2,
            a = [u * W, o.y + f.z * th, o.z - f.y * th],
            b = [u * 0.062 * t2, ot.y + ft.z * tt, ot.z - ft.y * tt],
            dk = ss(0.62, 0.05, v),
            rd = Math.max(ss(0.65, 1, v), ss(0.55, 1, Math.abs(u))),
            c = [
              mix(mix(0.62, 0.67, rd), 0.33, dk),
              mix(mix(0.37, 0.33, rd), 0.13, dk),
              mix(mix(0.41, 0.36, rd), 0.18, dk),
            ].map((k) => k * (1 - 0.14 * gr));
          put(a, [mix(0.12, 1, ss(0, 0.6, v)), 0, 0, 0], lin(c), [u, v, 3], b);
        }
      grid(b0, nv, nu);
    }
    const G = new THREE.BufferGeometry(),
      A = (k, a, s) => G.setAttribute(k, new THREE.Float32BufferAttribute(a, s)),
      swing = (o, p, k, a, h) => {
        const c = Math.cos(a),
          s = Math.sin(a),
          y = p[k + 1] - h[0],
          z = p[k + 2] - h[1];
        o[k] = p[k];
        o[k + 1] = h[0] + y * c - z * s;
        o[k + 2] = h[1] + y * s + z * c;
      };
    // normals belong to the open mouth; they are kept turned back with each point's own share of the swing
    const P_ = new Float32Array(pos.length),
      N_ = new Float32Array(pos.length);
    for (let k = 0; k < pos.length; k += 3) swing(P_, pos, k, JA * jq[(k / 3) * 4], JH);
    A('position', P_, 3);
    G.setIndex(ix);
    G.computeVertexNormals();
    // the two halves meet at the corners without a crease
    {
      const n = G.attributes.normal.array;
      for (let i = 0; i < NR; i++)
        for (const j of [0, NS]) {
          const a = (i * (NS + 1) + j) * 3,
            b = a + NR * (NS + 1) * 3,
            q = norm([0, 1, 2].map((k) => n[a + k] - n[b + k]));
          for (let k = 0; k < 3; k++) n[b + k] = -(n[a + k] = q[k]);
        }
    }
    for (let k = 0; k < pos.length; k += 3)
      swing(N_, G.attributes.normal.array, k, -JA * jq[(k / 3) * 4], [0, 0]);
    A('position', pos, 3);
    A('normal', N_, 3);
    A('p2', p2, 3);
    A('jq', jq, 4);
    A('col', col, 3);
    A('vk', vk, 3);
    const uTg = { value: 0 },
      M = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, uJH: { value: new V(...JH, LX) }, uTg },
        vertexShader:
          JAW +
          `uniform float uTg;attribute vec4 jq;attribute vec3 p2,col,vk;varying vec3 N,C,W,K;void main(){C=col;K=vk;float k=jawK(vec3(vk.x*uJH.z,0.,0.),jq);vec3 p=mix(position,p2,vk.z>2.5?uTg:smoothstep(.32,.08,uJaw));if(vk.z<1.5){float o=smoothstep(1.,1.16,abs(vk.x)/jawS());p.z-=.05*o;p.x*=1.-.12*o;}if(vk.z>2.5)p.yz-=vec2(.065,.27*vk.y)*smoothstep(.62,.22,uJaw)*(1.-uTg)-vec2(0.,.36*uTg*(1.-uTg)*smoothstep(.35,.8,vk.y));else if(vk.z>1.5)p.z-=.07*smoothstep(.6,.85,abs(vk.x)/jawS())*step(uJaw,.6);N=mat3(modelMatrix)*jawN(p,normal,k);vec4 w=modelMatrix*vec4(jawP(p,k,jq.y),1.);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader:
          LIT +
          `uniform float uTg;uniform float uJaw;varying vec3 N,C,W,K;void main(){vec3 v=normalize(cameraPosition-W),n=normalize(N),c=C;if(K.z>2.5&&uTg>.01)n=normalize(mix(n,cross(dFdx(W),dFdy(W))*1e4,smoothstep(0.,.3,uTg)));if(dot(n,v)<0.)n=-n;float sm=smoothstep(.1,.5,uJaw);c*=mix(vec3(.22,.13,.12),vec3(1.),K.z>1.5&&K.z<2.5?mix(.5,1.,sm):max(smoothstep(.07,.42,uJaw),K.z>2.5?min(1.,uTg*3.):0.));float ao=1.,sp=mix(.08,.02,smoothstep(.0,.15,K.y)),ph=60.;
   if(K.z<.5){float q=smoothstep(.04,.1,K.y)*smoothstep(.5,.36,K.y)*smoothstep(.62,.35,abs(K.x)),r=sin((K.y+.07*K.x*K.x)*150.);c*=1.+.13*q*r;ao=mix(1.,.05,smoothstep(.1,.72,K.y));}
   else if(K.z<1.5)ao=mix(1.,.08,smoothstep(.02,.55,K.y));
   else if(K.z<2.5){sp=.3;ph=60.;}
   else{ao=mix(.12,1.,smoothstep(.1,.62,K.y));float g=fract(sin(dot(floor(K.xy*vec2(60.,120.)),vec2(12.9,78.2)))*43758.5);sp=.10+.12*g;ph=80.;c*=(.86+.24*g)*mix(vec3(1.),vec3(.88,.80,.88),exp(-K.x*K.x*7.)*smoothstep(1.,.7,K.y))*(1.+.25*uTg);}
   if(K.z<1.5)ao*=mix(1.,.6,smoothstep(.55,1.,abs(K.x))*smoothstep(0.,.08,K.y))*mix(1.,mix(.12,1.,sm),smoothstep(0.,.05,K.y))*mix(.6,1.,sm);else ao*=mix(1.,mix(.22,1.,sm),K.z>2.5?1.-uTg*smoothstep(.45,.7,K.y):.5);
   vec3 o=light(c,n,v,ao,mix(.35,1.,ao))*mix(.5,1.,ao);if(K.z>2.5)o*=mix(1.,mix(.3,1.,smoothstep(.05,.45,uJaw)),1.-uTg*smoothstep(.45,.7,K.y));o+=vec3(1.,.97,.95)*uKC*sp*ao*pow(max(0.,dot(n,normalize(uKey+v))),ph);gl_FragColor=vec4(o,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
      }),
      g = new THREE.Mesh(G, M);
    g.frustumCulled = false;
    g.userData.wh = 1;
    g.visible = false;
    H.add(g);
    // washing: the tongue comes out flat and forward over the lower lip, onto the paw
    M.uniforms.uWs = { value: 0 };
    M.vertexShader = M.vertexShader
      .replace('uniform float uTg;', 'uniform float uTg,uWs;')
      .replace(
        'N=mat3(modelMatrix)*jawN(',
        'if(vk.z>2.5&&uWs>0.){float e=uWs*smoothstep(.2,1.,vk.y);p=position*vec3(mix(1.,.56,e),1.,1.)+vec3(0.,.035*sin(3.14*e)-.02*e,.08*e);}N=mat3(modelMatrix)*jawN(',
      );
    return {
      set(j, tg, o = 0.13) {
        // the tongue cannot come out of a shut mouth
        const wash = o < 0.13;
        U.uJaw.value = Math.max(j, (wash ? o : 0.06) * Math.min(1, tg * 4));
        uTg.value = ss(0, 0.6, tg) * ss(0.4, 0.15, j);
        M.uniforms.uWs.value = wash ? ss(0, 1, tg) : 0;
        g.visible = U.uJaw.value > 0.002 && layerName === 'coat';
      },
    };
  })();
  const BL = [
    'fpawL',
    'fpawR',
    'hpawL',
    'hpawR',
    'hips',
    'chest',
    'sp2',
    't1',
    't3',
    't5',
    't7',
    'hockL',
    'hockR',
    'radL',
    'radR',
  ];
  const BR = [0.3, 0.3, 0.3, 0.3, 0.62, 0.62, 0.6, 0.2, 0.2, 0.18, 0.16, 0.15, 0.15, 0.16, 0.16];
  U.uBl = { value: BL.map((_, i) => new THREE.Vector4(0, 0, 0, BR[i])) };
  // paw pads, seen from below
  const padG = new THREE.BufferGeometry(),
    padMat = new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.DoubleSide,
      vertexShader: SKIN + PAD_VS,
      fragmentShader: LIT + PAD_FS,
    });
  {
    const at = (k, a, n, z) => padG.setAttribute(k, new THREE.BufferAttribute(a, n, z));
    at('position', new Float32Array(D.pP.length), 3);
    at('normal', D.pN, 3);
    at('si', D.psi, 4);
    at('sw', unit(D.psw), 4);
    at('col', D.pcol, 3, true);
    padG.setIndex(new THREE.BufferAttribute(D.pI, 1));
  }
  const pads = new THREE.Mesh(padG, padMat);
  pads.frustumCulled = false;
  cat.add(pads);
  const padFit = () => {
    Gr.apply(D.pP, D.pfo, D.phw, padG.attributes.position.array);
    padG.attributes.position.needsUpdate = true;
  };
  // photographed eyes under the coat's lids; whole eyeballs once the coat is off
  const dressEyes = (coat) =>
    eyeM.forEach((e, i) => {
      const s = Math.sign(EB[i].x);
      eyeU[i].uPhoto.value = coat ? 1 : 0;
      eyeU[i].uAnat.value = coat ? 0 : 1;
      e.scale.setScalar(coat ? 1.1 : 0.98);
      if (coat) e.position.set(EB[i].x + s * (EYEW - 0.011), EB[i].y, EB[i].z - 0.012);
      else e.position.set(s * EYE.x, EYE.y, EYE.z - 0.055);
    });
  dressEyes(true);

  const HP = () => {
    const v = new V(0, EYE.y - 0.12, 0.45)
      .multiplyScalar(H.scale.x)
      .add(H.position)
      .applyQuaternion(wq[ID.head])
      .add(wp[ID.head]);
    return v;
  };
  const toW = (a) =>
      new V(...a)
        .applyQuaternion(RQ)
        .add(new V(RT.x, life.root.g, RT.z))
        .toArray(),
    toL = (v) => new V(v.x - RT.x, v.y - RT.y, v.z - RT.z).applyQuaternion(RQ.clone().invert()).toArray();
  // ---------- being handled ----------
  // interruptions: whatever the last frame showed is handed over and fades, so nothing ever snaps
  const KEYS = [
    'hip',
    'sh',
    'sp',
    'sc',
    'f',
    'h',
    'kn',
    'tail',
    'hp',
    'np',
    'cu',
    'la',
    'hy',
    'hr',
    'ey',
    'ro',
    'jw',
    'er',
    'ta',
    'tup',
    'fl',
    'fr',
    'sq',
    'tg',
    'ep',
  ];
  let before = null,
    lastOut = null,
    lastAct = null,
    off = null,
    offT = 0;
  const ease = (P, dt) => {
    P.tup = P.tup || 0;
    P.tg = P.tg || 0;
    P.ep = P.ep || 0;
    P.sq = P.sq || [0, 0, 0];
    const A = life.act;
    if (A !== lastAct && lastOut) {
      off = {};
      for (const k of KEYS) {
        // where this frame would have been, or she stands still for one picture
        const a = lastOut[k],
          z = before?.[k] ?? a,
          b = P[k];
        off[k] = Array.isArray(b) ? b.map((v, i) => 2 * a[i] - z[i] - v) : 2 * a - z - b;
      }
      offT = 0;
    }
    lastAct = A;
    if (off) {
      offT += dt;
      const u = 1 - ss(0, 0.45, offT);
      if (u <= 0) off = null;
      else
        for (const k of KEYS)
          P[k] = Array.isArray(P[k]) ? P[k].map((v, i) => v + off[k][i] * u) : P[k] + off[k] * u;
    }
    before = lastOut;
    lastOut = {};
    for (const k of KEYS) lastOut[k] = Array.isArray(P[k]) ? [...P[k]] : P[k];
  };
  const grip = (w, dt) => {
    for (const s of ['L', 'R']) {
      const q = w[s],
        o = REACH[s] || (REACH[s] = { k: 0, p: null, m: 0, t: 0 });
      if (q && q.k > 0) {
        const e = o.p && o.k > 0.02 ? 1 - Math.exp(-dt * 13) : 1;
        o.p = o.p && e < 1 ? o.p.map((v, i) => mix(v, q.p[i], e)) : [...q.p];
        o.m = mix(o.m, q.m, e);
        o.t = mix(o.t, q.t, e);
        o.y = mix(o.y || 0, q.y || 0, e);
      }
      if (q && q.k > 0) o.w = q.w || 16;
      // a swat comes back as fast as it went out
      const wg = q && q.k > 0 ? o.w : o.w > 20 ? 18 : 9,
        tg = q && q.k > 0 ? q.k : 0,
        h = dt / 2;
      o.v = o.v || 0;
      for (let i = 0; i < 2; i++) {
        o.v = (o.v + (tg - o.k) * wg * wg * h) / (1 + 2 * wg * h);
        o.k += o.v * h;
      }
      o.k = clamp(o.k);
      if (!tg && o.k < 0.002) {
        o.k = 0;
        o.v = 0;
      }
    }
  };
  const purr = new Purr();
  const headPt = (x, y, z) => {
    const v = new V(x, y, z)
      .multiplyScalar(H.scale.x)
      .add(H.position)
      .applyQuaternion(wq[ID.head])
      .add(wp[ID.head]);
    return toL(v);
  };
  feetC = new Feet(lay, { x: 0, y: 0, z: 0, yaw: 0, yr: 0 });
  const life = new Life({
    say: (about) => onSay(about),
    feet: feetC,
    root: feetC.root,
    st,
    touch,
    R: () => Math.random(),
    setPose,
    headPt,
    pose: (n) => {
      st.q = route(st.name, n);
      const [a, d] = st.q.shift();
      setPose(a, d);
      onPose(n);
    },
  });
  const MOVES = ['hip', 'sh', 'sp', 'sc', 'kn', 'np', 'hp', 'cu', 'hy', 'hr', 'ro'];
  let petting = 0,
    hitL = [0, 0.8, 0.8],
    lastHit = null,
    boop = -9,
    toy = null;
  const rc = new THREE.Raycaster();
  const ZN = [
    ['head', 0.62],
    ['chest', 0.58],
    ['sp2', 0.55],
    ['sp1', 0.5],
    ['hips', 0.58],
    ['fpawL', 0.24],
    ['fpawR', 0.24],
    ['hpawL', 0.26],
    ['hpawR', 0.26],
    ['t2', 0.3],
    ['t4', 0.32],
    ['t6', 0.32],
  ];
  const touchZone = (ndc, cam) => {
    rc.setFromCamera(ndc, cam);
    let b = null;
    for (const [n, r] of ZN) {
      const p = n === 'head' ? HP() : wp[ID[n]],
        k = p.clone().sub(rc.ray.origin).dot(rc.ray.direction),
        c = rc.ray.at(k, new V()),
        d = c.distanceTo(p);
      if (d < r) {
        const f = k - Math.sqrt(r * r - d * d);
        if (!b || f < b.f) b = { f, n, p: rc.ray.at(f, new V()), c: p };
      }
    }
    if (b) {
      b.z = /paw/.test(b.n) ? 'paw' : /^t\d/.test(b.n) ? 'tail' : b.n;
      if (
        /sp1|sp2|hips|chest/.test(b.n) &&
        ((b.p.y < b.c.y - 0.3 && ['stand', 'stretch', 'walk'].includes(st.name)) || U.uUn.value > 0.5)
      )
        b.z = 'belly';
      if (b.z === 'sp1' || b.z === 'sp2' || b.z === 'chest') b.z = 'back';
    }
    return b;
  };
  const touched = () => {
    life.idle = Math.min(life.idle, -6);
  };
  // a finger moving over her: pass normalised device coordinates. Returns the zone under it, or null.
  const stroke = (ndc, cam) => {
    const h = touchZone(ndc, cam);
    if (!h || h.z === 'paw' || h.z === 'tail' || h.z === 'belly') {
      lastHit = null;
      return h ? h.z : null;
    }
    if (lastHit && h.p.distanceTo(lastHit) > 0.004) {
      const d = h.p.clone().sub(lastHit);
      petting = 0.55;
      life.zone = h.z;
      const l = toL(h.p);
      life.lean += (clamp((l[0] - toL(h.c)[0]) * 4, -1, 1) - life.lean) * 0.12;
      U.uPetD.value.lerp(d.normalize(), 0.35);
      touched();
    }
    lastHit = h.p.clone();
    U.uPet.value.set(h.p.x, h.p.y, h.p.z, U.uPet.value.w);
    if (life.love > 0.55 && !stroke.s) {
      stroke.s = 1;
      onSay('purr');
      setTimeout(() => (stroke.s = 0), 16000);
    }
    return h.z;
  };
  const tap = (ndc, cam) => {
    const h = touchZone(ndc, cam);
    if (!h) return null;
    touched();
    const z = h.z;
    if (z === 'head') {
      boop = clock;
    } else if (z === 'paw') {
      const k = /L$/.test(h.n) ? 'L' : 'R';
      if (h.n[0] === 'f') life.bat = { t: 0, s: k, hit: 1, pull: 1 };
      life.lash = 0.5;
    } else if (z === 'tail') {
      life.lash = 1;
    } else if (z === 'belly') {
      life.trap = clock;
      life.lash = 1;
      hitL = toL(h.p);
    } else {
      petting = 1.6;
      life.zone = z;
      boop = clock;
    }
    onSay(z);
    return z;
  };
  const idle = new Idle(R),
    feel = new Feel();
  let clock = 0,
    tipK = 0,
    bright = 1,
    chased = 0,
    onFeel = null,
    yaw = 0,
    pitch = 0;
  const look = { y: 0, p: 0, vy: 0, vp: 0, t: 0, w: 9 },
    glance = { y: 0, p: 0, t: 4 },
    aimAt = new V();
  // eye: where the viewer is, ptr: the pointer in -1..1 (she follows both with her gaze)
  function step(dt, eye, ptr) {
    clock += dt;
    const t = clock;
    U.uT.value = t;
    if (st.k < 1) st.k = Math.min(1, st.k + dt / (reduce ? 0.01 : st.d));
    // on the way to something else she does not stop at each position in between
    if (
      st.q.length &&
      (st.k === 1 || (st.k > (st.name === 'stand' ? 0.62 : 0.68) && FT.every((f) => !feetC.s[f].sw)))
    ) {
      const [n, d] = st.q.shift();
      setPose(n, d);
      st.k = reduce ? 0 : dt / st.d;
    }
    const e = ss(0, 1, st.k),
      sg = st.from && stageOf(st.src, st.name);
    const P =
      st.from && st.k < 1 ? (sg ? staged(st.from, st.to, st.k, sg) : lerpP(st.from, st.to, e)) : clone(st.to);
    if (st.mom && st.k < 1) {
      const u = (st.k * st.d) / st.mom.T;
      if (u < 1) {
        const h = u * (1 - u) ** 2 * st.mom.T,
          v = st.mom.v;
        for (const q in v) P[q] = Array.isArray(v[q]) ? P[q].map((x, i) => x + v[q][i] * h) : P[q] + v[q] * h;
      }
    }
    if (st.cur && dt > 0.004) {
      const v = (st.vel = {});
      for (const q of MOVES)
        v[q] = Array.isArray(P[q]) ? P[q].map((x, i) => (x - st.cur[q][i]) / dt) : (P[q] - st.cur[q]) / dt;
    }
    st.cur = clone(P);
    const wt = st.name === 'walk' ? 1 : 0;
    st.walk += (wt - st.walk) * (1 - Math.exp(-dt * (wt ? 9 : 5)));
    if (st.walk < 0.004) st.walk = wt ? 0.005 : 0;
    const rate = feetC.gait?.rate ?? 1.2;
    st.ph = (st.ph + dt * rate * (wt || st.walk)) % 1;
    const calm = reduce || layerName !== 'coat';
    life.toy = toy;
    life.legs = Gr.G.L;
    const rx = RT.x,
      rz = RT.z,
      ry = RT.yaw;
    life.update(dt, { pet: petting > 0, calm });
    petting = Math.max(0, petting - dt);
    {
      const w0 = life.overlay(P, t, {
        dt,
        br: idle.b,
        hit: hitL,
        toyL: toy ? toL(touch.face(toy, life.hunting, life.bat?.s)) : null,
        calm: reduce,
      });
      carry(P, life, st, dt);
      ease(P, dt);
      grip(w0, dt);
    }
    chased += ((toy ? 1 : 0) - chased) * (1 - Math.exp(-dt * 5));
    {
      const h = wp[ID.head],
        c = {
          pose: st.name,
          still: life.still || 0,
          awake: P.ey,
          er: P.er,
          fold: clamp(P.sq[1] * 1.6),
          love: life.love,
          busy: life.busy() || !!toy || !!life.way || st.k < 1 || life.heed < 1,
          walk: st.walk,
          calm: reduce,
          head: { x: h.x, z: h.z, yaw: RT.yaw + P.cu + yaw },
          eye,
          near: eye.distanceTo(h) < 7,
          bright,
          keen: Math.max(chased, P.dil || 0),
        };
      if (life.heed < 0.3) idle.rouse();
      idle.step(dt, c);
      idle.pose(P, c);
    }
    feetC.update(dt, st.name, st.ph, rate, st.name === 'walk', st.src === 'sleep' && st.k < 1);
    if (onFeel) feel.update(feetC, life, st, onFeel);
    Object.assign(RT, { x: life.root.x, y: life.root.y + life.root.g, z: life.root.z, yaw: life.root.yaw });
    // in a jump her fur has nothing to lie on until she is down
    {
      const hop = feetC.mv?.hop && feetC.mv,
        low = hop ? Math.min(hop.g0, hop.g1) : life.root.g;
      U.uGY.value = hop ? low : U.uGY.value + (low - U.uGY.value) * (1 - Math.exp(-dt * 16));
    }
    tailYr += (-(RT.yaw - ry) / Math.max(dt, 0.001) - tailYr) * (1 - Math.exp(-dt * 4));
    // she looks where she is about to go before she gets up
    const mark =
      !toy && st.name !== 'walk' && life.way && life.errandAt && (life.via || life.way === life.errandWay);
    if (mark) aimAt.set(life.errandAt[0], life.den.goal ? 3.6 : 0.8, life.errandAt[1]);
    const hp = wp[ID.head],
      lt = toy || (mark ? aimAt : eye),
      ca = wrap(Math.atan2(lt.x - hp.x, lt.z - hp.z) - RT.yaw - P.cu * 0.8),
      seen = ss(2.4, 1.6, Math.abs(ca));
    // left to herself she glances about: a look aside, held, and back
    if (reduce || toy || mark || life.act || st.name === 'sleep' || petting > 0 || life.heed < 1.5)
      glance.y = glance.p = 0;
    else if (t > glance.t) {
      const back = glance.y !== 0;
      glance.y = back ? 0 : (R() < 0.5 ? -1 : 1) * (0.28 + 0.5 * R());
      glance.p = back ? 0 : 0.35 * (R() - 0.4);
      glance.t = t + (back ? 2.5 + 7 * R() * (P.ey < 0.8 ? 1.8 : 1) : 0.5 + 1.5 * R());
    }
    // what her ears have found, her eyes want to see
    if (idle.turn) {
      if (!toy && !mark && !life.act && petting <= 0 && st.walk < 0.3) {
        glance.y = idle.turn * 0.85;
        glance.p = 0;
        glance.t = t + 0.8 + 1.2 * R();
        look.t = 0;
      }
      idle.turn = 0;
    }
    const ty =
        clamp(clamp(ca + (toy ? 0 : ptr.x * 0.3), -0.8, 0.8) * seen + glance.y, -0.85, 0.85) *
        (st.walk > 0.3 ? 0.45 : 0.8),
      tp =
        -clamp(
          Math.atan2(lt.y - hp.y - 0.3, Math.hypot(lt.x - hp.x, lt.z - hp.z)) + (toy ? 0 : ptr.y * 0.15),
          toy ? -0.75 : -0.3,
          // standing still, she looks all the way up at whoever stands over her
          0.45 + 0.6 * (1 - ss(0, 0.4, st.walk)) * ss(0.75, 1, P.sh),
        ) *
          seen *
          0.7 +
        glance.p;
    // eyes first, then the head after them in one quick move, and then it is still until there is reason to move again
    if (t > look.t && Math.hypot(ty - look.y, tp - look.p) > (toy ? 0.05 : 0.1)) {
      if (Math.abs(ty - look.y) > 0.35 && R() < 0.45) idle.blink();
      // the further it has to go, the longer it takes
      look.w = Math.sqrt(90 / Math.max(0.1, Math.hypot(ty - yaw, tp - pitch)));
      look.y = ty;
      look.p = tp;
      look.t = t + (toy ? 0.06 : 0.3);
    }
    {
      const w = reduce ? 4 : Math.min(look.w, toy || life.heed < 1.5 ? 17 : P.ey < 0.8 ? 7 : 11),
        q = 1 + 2 * w * dt + w * w * dt * dt;
      look.vy = (look.vy + (look.y - yaw) * w * w * dt) / q;
      look.vp = (look.vp + (look.p - pitch) * w * w * dt) / q;
      yaw += look.vy * dt;
      pitch += look.vp * dt;
    }
    PH.h = Math.min(dt, 0.033);
    {
      const D = life.act?.n,
        hold = { L: REACH.L?.k > 0.05, R: REACH.R?.k > 0.05 || D === 'groom' };
      P.np -= touch.head(
        dt,
        st,
        st.name === 'scratch' || st.src === 'scratch' ? 'post' : D === 'hop' ? 'throne' : '',
        hold,
        U.uGY.value,
      );
    }
    solve(P, t, { y: yaw, p: pitch, r: Math.sin(t * 0.5) * 0.02 - yaw * 0.08 });
    const bl = idle.shut,
      b = t - boop,
      slow = b < 2.6 ? ss(0, 0.7, b) * (1 - ss(1.6, 2.6, b)) : 0;
    for (const u of eyeU) {
      u.uOpen.value = Math.min(P.ey, 1 - Math.max(bl, slow));
      u.uDil.value +=
        (Math.max(P.dil || 0, 0.12) + U.uEve.value * 0.35 - u.uDil.value) * (1 - Math.exp(-dt * 6));
      u.uLook.value.set(
        clamp((toy || mark ? ca - yaw : look.y / 0.8 - yaw) * 0.3 - u.uSd.value * 0.02, -0.2, 0.2) * seen + idle.gaze.x,
        clamp(ptr.y * 0.06 + (toy || mark ? 0 : 0.12 * Math.max(0, -look.p - 0.32)), -0.1, 0.12) + idle.gaze.y,
      );
      u.uPupil.value = idle.pupil;
    }
    physics(P, dt);
    const EX = PH.ear[0][0],
      EY = PH.ear[0][1];
    const EY_ = 0.6;
    for (const [i, sd] of [1, -1].entries()) {
      const er = P.er,
        L = idle.ears[i],
        f = idle.snap(sd),
        ex = -slow * 0.12 - er * 0.3 + P.sq[1] * 0.4 + EX + L.x + f * 0.16,
        ey = slow * 0.15 + er * 0.42 + P.sq[1] * EY_ + L.y * 0.14 + f * 0.1;
      if (sd > 0) {
        U.uEar.value.x = ex;
        U.uEar.value.y = ey + EY;
        U.uEt.value.x = L.y + f * 0.55;
      } else {
        U.uEar.value.z = ex + P.ep * 0.55;
        U.uEar.value.w = -ey - P.ep * 0.5 + EY;
        U.uEt.value.y = L.y * (1 - P.ep) + f * 0.55;
      }
    }
    U.uSq.value.set(...P.sq, 0);
    U.uLid.value = eyeU[0].uOpen.value;
    mouth.set(P.jw, P.tg || 0, P.tj);
    for (let i = 0; i < NB; i++) {
      const l = LAG[i],
        p = wp[i],
        o = (TW + i) * 4,
        id = 1 / Math.max(dt, 0.004);
      for (let k = 0; k < 3; k++) {
        const c = p.getComponent(k),
          v = l[8] ? clamp((c - l[k]) * id, -4, 4) : 0;
        l[k] = c;
        const tg = -v * 0.07;
        const a = (tg - (BT[o + k] || 0)) * 90 - (l[k + 3] || 0) * 20;
        l[k + 3] += a * Math.min(dt, 0.033);
        BT[o + k] = clamp((BT[o + k] || 0) + l[k + 3] * Math.min(dt, 0.033), -0.9, 0.9);
      }
      l[8] = 1;
    }
    {
      sc.position.set(KEY[0] * 8 + RT.x, KEY[1] * 8 + 1.4 + RT.y, KEY[2] * 8 - 0.6 + RT.z);
      sc.updateMatrixWorld();
      U.uSM.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
    }
    purr.set(Math.max(life.love, st.name === 'knead' ? 0.6 : 0, st.name === 'sleep' ? 0.18 : 0), t);
    U.uPet.value.w += ((petting > 0 ? 1 : 0) - U.uPet.value.w) * (1 - Math.exp(-dt * 7));
    BL.forEach((n, i) => {
      const p = wp[ID[n]],
        o = U.uBl.value[i];
      // lying down her fur reaches wider than her joints: darker underneath, or she seems to float
      const low = i > 3 ? ss(1.15, 0.6, p.y - U.uGY.value) : 0;
      o.set(p.x, Math.max(p.y, 0.08 + U.uGY.value), p.z, BR[i] * (1 + 0.5 * low));
    });
    cat.updateMatrixWorld();
  }
  // ---------- looking inside ----------
  // Nothing under the coat is loaded, or even imported, until the first showLayer() call.
  let layerName = 'coat',
    wanted = 'coat',
    inside = null;
  const outside = [];
  const wear = (n) => {
    const coat = n === 'coat';
    if (!outside.length)
      cat.traverse((o) => {
        if (o.isMesh && !eyeM.includes(o) && o !== pads) outside.push(o);
      });
    layerName = n;
    outside.forEach((o) => (o.visible = coat));
    shBust.visible = coat;
    pads.visible = coat || n === 'muscles';
    U.uCoat.value = coat ? 1 : 0;
    dressEyes(coat);
    inside?.show(n);
    inside?.choose(-1, n);
  };
  const showLayer = async (n, options) => {
    wanted = n;
    if (n !== 'coat') {
      const { createInside } = await import('./inside.js');
      inside ??= createInside({ skin: g, group: cat, U, SKIN, LIT, SHD, unit, zipMu });
      if (!outside.length) wear('coat'); // note what the coat is made of before anything joins it
      await inside.load(n, options);
    }
    if (wanted !== n) return false; // another layer was asked for meanwhile
    wear(n);
    return true;
  };

  // ---------- her size ----------
  // weight in kg, everything else in cm; anything missing is worked out from the rest
  const LIMITS = {
    weight: [1.5, 6.5],
    back: [22, 46],
    chest: [20, 46],
    belly: [18, 48],
    neck: [14, 32],
    leg: [12, 28],
  };
  const measure = (o) => {
    const M = { ...TODAY };
    for (const k in LIMITS)
      if (Number.isFinite(o[k]) && o[k] >= LIMITS[k][0] && o[k] <= LIMITS[k][1]) M[k] = o[k];
    Gr.solve(M, tape, D.sfo, D.shw, LP);
    reBind();
    layV++;
    furFit();
    bustFit();
    padFit();
    g.attributes.position.needsUpdate = true;
    for (const f of furs) if (f.userData.per) f.userData.per.root.needsUpdate = true;
    inside?.refit();
    const h = Gr.G.H,
      hb = BONES[ID.head].b;
    H.scale.setScalar(h);
    H.position.set(...HO.map((v, i) => (v - hb[i]) * h));
  };
  measure(measurements);
  const home = new V(0, 2.6, 12),
    still = new THREE.Vector2();
  feetC.plant(st.name);
  step(0.001, home, still);
  let hairs;
  await stage('ready');
  const ACTS = { play: ['crouch', 'wiggle', 'pounce', 'sit'], groom: ['groom'], yawn: ['yawn'] };
  return {
    group: cat,
    keyLight: KEY,
    uniforms: U,
    /** GLSL for scenery that wants her shadow: shade(worldPos, bias, radius) -> 0..1 */
    shadowGLSL: SHD,
    contacts: U.uBl,
    update: step,
    /** Have the graphics driver get ready for the two passes below without holding up the page. */
    async compile(renderer) {
      hairs ??= new Strands(furs);
      // three reads the target of a pass while it sets the program up, which happens before the first await
      const pass = (target, scene, cam) => {
        renderer.setRenderTarget(target);
        const done = renderer.compileAsync(scene, cam);
        renderer.setRenderTarget(null);
        return done;
      };
      await Promise.all([pass(sh, shScene, sc), pass(hairs.target, hairs.scene, hairs.cam)]);
    },
    /** Draw her into the shadow map. Call once per frame, before the scene. */
    renderShadow(renderer, cam) {
      hairs ??= new Strands(furs);
      renderer.setRenderTarget(sh);
      renderer.clear();
      renderer.render(shScene, sc);
      renderer.setRenderTarget(null);
      if (layerName === 'coat') hairs.run(renderer, cam);
    },
    act(n) {
      if (n === 'walk') {
        if (life.den.hold(() => this.act(n))) return;
        life.plan([], 1);
        life.pose('walk');
      } else life.plan(ACTS[n] || [n], 1);
    },
    stroke,
    tap,
    endStroke() {
      lastHit = null;
    },
    hit: (ndc, cam) => {
      const h = touchZone(ndc, cam);
      return h ? h.z : null;
    },
    /** a toy to chase (world position, updated by the scene) or null */
    setToy(p) {
      toy = p;
      life.way = null;
      if (p && life.den.hold(() => {})) return;
      if (p && !['sit', 'crouch', 'stand'].includes(st.name))
        life.plan([st.name === 'sleep' ? 'sit' : 'crouch'], 1);
    },
    set onBat(f) {
      life.onBat = f;
    },
    // ---------- for the playground around her ----------
    /** Walk to a spot on the floor, stop `near` short of it, then do `then` in order ('sniff' eats what is there). */
    goTo(x, z, near = 1, then = ['sit']) {
      life.errand(x, z, near, [...then]);
    },
    /** Something that runs along the floor (world position, moved by the scene): she walks after it, or null. */
    setPrey(p) {
      life.hunting = !!p;
      this.setToy(p);
    },
    // ---------- her furniture (den.js) ----------
    /** the height of whatever is at (x, z) on the floor */
    set ground(f) {
      feetC.ground = f;
    },
    /** where her throne and her scratching post stand */
    settle(places) {
      life.den.places = places;
      touch.solids = places.solids || [];
      if (places.yard) touch.yard = places.yard;
    },
    /** Off to her throne or her post, to use it. False if there is none. */
    visit: (name) => life.den.go(name),
    /** Moves a ball (p, r) out of her and her furniture and says how far it went; flat: along the floor. */
    push: (p, r, flat) => touch.push(p, r, flat),
    /** something small lying about that she walks round (world position, moved by the scene) */
    set loose(p) {
      touch.loose = p;
    },
    /** what she is sitting on, if not the floor */
    get perch() {
      return life.den.perch;
    },
    /** what she is on her way to, on, or using */
    get bound() {
      return life.den.goal;
    },
    /** how far she pulls the post over, per height squared */
    get lean() {
      return life.den.lean;
    },
    /** the act she is in the middle of and how far along, or null */
    get doing() {
      const a = life.act;
      return a && { name: a.n, t: a.t, of: a.d };
    },
    /** the hand on her head is under the chin */
    set chin(on) {
      life.chin = on;
    },
    /** She has had enough: ears out, tail lashing. */
    huff() {
      petting = 0;
      life.lash = 1;
      life.love *= 0.5;
    },
    /** day: 1 in daylight, 0 at night; her pupils go by it */
    setLight(key, ambient, day = 1) {
      bright = day;
      U.uKC.value.set(...key);
      U.uAC.value.set(...ambient);
    },
    /** Something made a sound there (world position); loud 0..1. Her ears turn to it, and her head if it is loud. */
    listen: (p, loud) => idle.listen(p, loud),
    /** for tests */
    idle,
    /** told whenever some part of her meets something: (what, how hard 0..1) */
    set onFeel(f) {
      onFeel = f;
    },
    /** a blink, a twitch, a dream: worth drawing at full rate */
    get stirring() {
      return idle.active;
    },
    /** soles are lit from below while the viewer is under the floor */
    setBelow(v) {
      U.uUn.value = v ? 1 : 0;
    },
    /** 0..1 share of the strands to draw */
    setDensity(k) {
      for (const f of furs) f.geometry.instanceCount = Math.round(f.userData.fur * k);
    },
    measure,
    showLayer,
    get layer() {
      return layerName;
    },
    /** Name the part under a tap (css pixels) and light it up; null clears. */
    pickPart: (renderer, cam, x, y, w, h) =>
      inside && layerName !== 'coat'
        ? inside.choose(inside.pick(renderer, cam, x, y, w, h), layerName)
        : null,
    clearPart: () => inside?.choose(-1, layerName),
    makeFur: (n) => new Fur(n),
    random: R,
    get pose() {
      return st.name;
    },
    get root() {
      return RT;
    },
    headPoint: HP,
    toWorld: toW,
    joint: (n) => wp[ID[n]],
    size: Gr.G,
    purr,
    life,
    dispose() {
      inside?.dispose();
      purr.close();
      sh.dispose();
      hairs?.dispose();
      sh.depthTexture.dispose();
      bTex.dispose();
      for (const s of [cat, shScene])
        s.traverse((o) => {
          if (o.isMesh) {
            o.geometry.dispose();
            o.material.dispose();
          }
        });
      for (const x of [faceT, irisT, bustT, lidT]) x.dispose();
    },
  };
}

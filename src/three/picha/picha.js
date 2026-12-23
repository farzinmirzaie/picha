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
import * as THREE from 'three';
import * as S from './sculpt.js';
import * as Gr from './growth.js';
import { unpackBody, unpackBust } from './assets.js';
import { PAD_VS, PAD_FS } from './pads.js';
import { Life, Purr, addPoses, route, wrap, stageOf, staged } from './life.js';
import { Feet, FT } from './feet.js';

export async function createPicha({
  assets,
  strands = 160000,
  lowDetail = false,
  reducedMotion = false,
  measurements = {},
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
    const l = Math.hypot(...a) || 1;
    return a.map((v) => v / l);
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
  const EBT =
    EYL +
    `uniform sampler2D uBust,uLidT;uniform float uLid;vec3 face(vec2 uv){vec3 o=texture2D(uBust,uv).rgb;{float d=dot(o-texture2D(uBust,uv,3.6).rgb,vec3(.3,.6,.1));o*=1.+clamp(d*1.2,-.28,.10);vec2 p=vec2(abs(uv.x*1019.-500.),(1.-uv.y)*1359.)-vec2(66.,650.),e=vec2(-17.,62.);float t=clamp(dot(p,e)/dot(e,e),0.,1.);o*=1.-vec3(.42,.47,.47)*exp(-dot(p-e*t,p-e*t)/mix(70.,30.,t))*(1.-t*.75);}// tear line, dark at the inner corner
   if(uLid>.985)return o;vec2 P=vec2(uv.x*1019.,(1.-uv.y)*1359.);vec2 q=(P-vec2(250.,520.))/vec2(500.,240.);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return o;
 float cd=1.-uLid;vec3 c=mix(texture2D(uLidT,vec2(q.x,1.-min(q.y,.996)*.5)).rgb,texture2D(uLidT,vec2(q.x,.498-q.y*.496)).rgb,smoothstep(.62,1.,cd));o=mix(o,c,smoothstep(.08,.30,cd)*smoothstep(26.,50.,abs(P.x-496.))*smoothstep(0.,.10,min(q.x,1.-q.x))*smoothstep(0.,.14,min(q.y,1.-q.y)));float sd=1.;vec2 p=(P-(sd<0.?vec2(391.,622.):vec2(611.,619.)))/60.3;p=vec2(p.x*sd,-p.y);vec2 g=mat2(.874,-.486,.486,.874)*p;float a=clamp(g.x/.788,-1.,1.),ar=sqrt(1.-a*a),up=min(ar*.634,ar*mix(-.30,.634,uLid)-(a*1.85-.44)*ar*uLid*(1.-uLid)),w=.030+.022*(1.-a*a);
 float t=smoothstep(1.02,.55,abs(g.x/.80))*smoothstep(0.,.3,cd)*mix(.8,1.,smoothstep(1.,.72,cd));o=mix(o,vec3(.17,.095,.085),exp(-pow((g.y-up)/w,2.))*t*.85);o*=1.-.16*t*exp(-pow((g.y-up-.02)/.16,2.));return o;}`;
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
    uSkin: { value: 0 },
    uSel: { value: -1 },
    uFade: { value: 0 },
    uFace: { value: faceT },
    uCoat: { value: 1 },
    uJaw: { value: 0 },
    uLid: { value: 1 },
    uLidT: { value: lidT },
    uKC: { value: new V(1, 1, 1) },
    uAC: { value: new V(1, 1, 1) },
    uEve: { value: 0 },
    uPet: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPetD: { value: new V() },
    uEar: { value: new THREE.Vector4() },
    uBust: { value: bustT },
    uSh: { value: sh.depthTexture },
    uSM: { value: new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse) },
  };
  const SKIN = `
uniform float uT;uniform highp sampler2D uBT;
float mus(float f){int i=int(f+.5);return texelFetch(uBT,ivec2(${NB * 3}+i/4,0),0)[i%4];}
attribute vec4 si,sw,mu;
mat4 skM(){vec4 a=vec4(0.),b=a,c=a;for(int k=0;k<4;k++){int i=int(si[k]+.5)*3;a+=texelFetch(uBT,ivec2(i,0),0)*sw[k];b+=texelFetch(uBT,ivec2(i+1,0),0)*sw[k];c+=texelFetch(uBT,ivec2(i+2,0),0)*sw[k];}return transpose(mat4(a,b,c,vec4(0,0,0,1)));}
uniform vec4 uEar;uniform float uJaw;
vec3 jawP(vec3 p){if(uJaw<.004)return p;vec3 h=p-vec3(0.,.62,1.55);float ax=abs(h.x),ys=2.272-.30*ax;float w=smoothstep(.004,-.012,h.y-ys)*smoothstep(.21,.12,ax)*smoothstep(.40,.62,h.z)*smoothstep(1.96,2.17,h.y);float a=uJaw*.60*w;vec2 q=h.yz-vec2(2.33,.40);q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));float up=uJaw*.022*smoothstep(-.012,.004,h.y-ys)*smoothstep(.16,.02,h.y-ys)*smoothstep(.24,.05,ax)*smoothstep(.5,.7,h.z);h.yz=q+vec2(2.33+up,.40);return h+vec3(0.,.62,1.55);}
vec3 jig(vec3 q){return texelFetch(uBT,ivec2(${NB * 3},1),0).xyz*smoothstep(1.85,1.45,q.y)*smoothstep(-1.35,-.8,q.z)*smoothstep(.55,.05,q.z)*smoothstep(.46,.26,abs(q.x));}
  vec2 earA(vec3 p){return (p.x>0.?uEar.xy:uEar.zw)*smoothstep(2.82,3.02,p.y-.62+abs(p.x)*.12)*smoothstep(.03,.24,abs(p.x));}
  vec3 earR(vec3 q,vec2 a){q.yz=mat2(cos(a.x),sin(a.x),-sin(a.x),cos(a.x))*q.yz;q.xz=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*q.xz;return q;}
  vec2 earN(vec3 p){return earA(p)*max(smoothstep(3.55,3.72,p.y),smoothstep(1.98,1.84,p.z));}
  vec3 earP(vec3 p){vec2 a=earA(p);vec3 c=vec3(sign(p.x)*.40,3.46,1.72);return c+earR(p-c,a);}
float bulge(){return mus(mu.x)*mu.y+mus(mu.z)*mu.w;}
`;
  const SHD = `
#ifndef UN
#define UN
uniform float uUn;
#endif
uniform sampler2D uSh;uniform mat4 uSM;
float shade(vec3 w,float bias,float r){vec4 s=uSM*vec4(w,1.);vec3 c=s.xyz*.5+.5;float o=0.;for(int i=0;i<12;i++){float f=float(i);float a=f*2.4,q=r*sqrt((f+.5)/12.);o+=step(c.z-bias,texture2D(uSh,c.xy+vec2(cos(a),sin(a))*q).r);}return o/12.;}
float groundAO(vec3 p,vec3 n){return max(uUn,mix(.5,1.,smoothstep(-.05,.85,p.y+n.y*.3)));}`;
  const LIT = `
uniform vec3 uKey,uKC,uAC;uniform float uSoft;
#ifndef UN
#define UN
uniform float uUn;
#endif
float gF=0.;
vec3 light(vec3 alb,vec3 N,vec3 V_,float ao,float sh){
 float d=clamp((dot(N,uKey)+.35)/1.35,0.,1.);d=mix(d,.50*smoothstep(-1.15,.55,dot(N,uKey))+.50*d,gF);
 vec3 key=vec3(1.,.965,.92)*.74*d*mix(mix(.5,.82,uSoft),1.,sh)*uKC;
 float up=N.y*.5+.5;vec3 amb=mix(vec3(.445,.433,.415),vec3(.595,.585,.57),up)*mix(.55,1.,ao)*uAC;
 amb+=uUn*vec3(.62,.58,.56)*max(0.,-N.y);float rim=pow(1.-abs(dot(N,V_)),3.)*max(0.,dot(N,normalize(vec3(.8,.35,-.6))));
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
        mix(0.026, 0.085, ss(0.13, 0.55, y)) +
        0.05 * ss(0.75, 1.25, y) * (1 - 0.7 * ss(0, -0.6, nor[i * 3 + 2])) +
        0.035 * ss(0.3, 0.8, Math.abs(nor[i * 3])) * ss(0.5, 1, y),
      lgH =
        mix(0.024, 0.1, ss(0.13, 0.6, y)) +
        0.03 * Math.exp(-(((y - 0.55) / 0.25) ** 2)) +
        (0.06 + 0.05 * ss(0.3, 0.8, Math.abs(nor[i * 3]))) * ss(0.6, 1.05, y) +
        0.08 * ss(-0.1, -0.8, nor[i * 3 + 2]) * ss(0.6, 0.95, y),
      neck = ss(0.45, 1.05, z) * ss(2.15, 2.6, y),
      n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]],
      chest = ss(0.5, 1.1, z) * ss(1.3, 1.8, y),
      belly = ss(1.7, 1.4, y) * ss(-0.1, -0.6, n[1]);
    const tr =
      mix(0.19, 0.13, neck * ss(-0.1, 0.5, n[1])) +
      0.05 * chest * (1 - 0.45 * neck) +
      0.08 * belly * mix(-0.8, 1, ss(-0.5, 0.45, z)) +
      0.1 * ss(-1.5, -2.1, z) * ss(0.2, -0.5, n[2]);
    // feathered trousers behind the thigh, a flatter knee, no wing behind the elbow
    const thigh =
      ss(-0.5, -0.8, z) * 0.16 * ss(-0.2, -0.8, n[2]) * ss(0.9, 1.15, y) * ss(1.95, 1.55, y) -
      (0.08 * ss(0.1, 0.6, n[2]) + 0.05 * ss(0.4, 0.8, Math.abs(n[0]))) *
        ss(1.7, 1.3, y) *
        ss(-0.35, -0.6, z) -
      0.08 * ss(-0.1, -0.6, n[2]) * ss(1.7, 1.4, y) * ss(0.3, 0.5, z);
    return mix(
      w[1] * (tr + thigh) +
        w[2] * lgF +
        w[3] * lgH +
        w[4] * (mix(0.11, 0.15, ss(-1.9, -2.9, z)) + 0.05 * ss(-2.0, -1.6, z)),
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
          0.21 * ss(0.4, 0.9, nor[i * 3 + 1]) * Math.exp(-(((z + 0.4) / 0.95) ** 2)) +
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
    // behind her neck the coat thins out, so her head hair falls over it without a rim
    if (occ[i * 2 + 1] > 0)
      occ[i * 2 + 1] *= 1 - 0.65 * ss(0.05, 0.95, y - 2.25 + (z - 0.75)) * ss(0.3, -0.35, nor[i * 3 + 2]);
    const de = eyeD(x, y, z),
      dn = Math.hypot(x * 0.9, y - HO[1] - NOSE[1], z - HO[2] - NOSE[2]);
    const pk = Math.max(
      (1 - ss(0.13, 0.2, de)) * 0.5,
      (1 - ss(0.07, 0.19, dn)) * 0.55,
      (1 - ss(0.03, 0.07, y)) * 0.75,
    );
    col.set([mix(0.92, 0.86, pk), mix(0.895, 0.6, pk), mix(0.87, 0.57, pk)], i * 3);
  }
  // living positions: the bind pose reshaped to her current measurements
  const tape = new Gr.Tape(D.sP, D.sI),
    LP = new Float32Array(D.sP.length);
  const TODAY = { weight: 3.35, back: 34, chest: 34, neck: 24, belly: 34, leg: 19 };
  Gr.solve(TODAY, tape, D.sfo, D.shw, LP);
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [
    ['position', LP, 3],
    ['normal', nor, 3],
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
        `attribute vec3 col,fuv;attribute vec2 occ;uniform float uCoat;varying vec3 N,C,W,Q,F;varying vec2 O;
void main(){Q=position;F=fuv;${rig ? 'mat4 M=skM();vec3 p=(M*vec4(position,1.)).xyz+jig(position);vec3 n=normalize(mat3(M)*normal);p+=n*(bulge()+(occ.y-.05*smoothstep(.07,.15,occ.y))*uCoat);' : 'vec3 p=position,n=normal;'}
N=mat3(modelMatrix)*n;C=col;O=occ;vec4 w=modelMatrix*vec4(p,1.);${rig ? 'w.y=max(w.y,.012);' : ''}W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: depth
        ? 'void main(){gl_FragColor=vec4(1.);}'
        : LIT +
          SHD +
          `uniform float uSkin;uniform sampler2D uFace;varying vec3 N,C,W,Q,F;varying vec2 O;
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){if(uSkin<.5&&O.y<mix(-.03,.075,step(2.98,Q.y)*step(Q.z,1.4)))discard;vec3 v=normalize(cameraPosition-W),n=normalize(N);float iv=uSkin<.5&&gl_FrontFacing&&Q.z<-.9&&Q.y<1.7?smoothstep(0.,-.2,dot(n,v)):0.;if(iv>0.||uSkin<.5&&!gl_FrontFacing&&Q.z<-.9&&Q.y<1.7)discard;if(!gl_FrontFacing||iv>0.)n=-n;vec4 ft=texture2D(uFace,F.xy);float fk=uSkin<.5?0.:F.z*smoothstep(.55,.95,ft.a)*.25;vec3 C2=C*.86;
if(uSkin<.5)C2=vec3(.87,.863,.854)*(.96+.05*n3(Q*9.)+.05*(n3(Q*vec3(60.,14.,60.))-.5))*(1.-iv*(.12+.22*n3(Q*vec3(50.,9.,50.))));if(uSkin>.5){float big=n3(Q*3.5),mid=n3(Q*14.),fine=n3(Q*90.);C2=mix(vec3(.90,.70,.65),vec3(.96,.80,.75),big*.6+mid*.4);float vn=abs(n3(Q*6.+n3(Q*11.)*1.4)-.5);C2=mix(C2,vec3(.72,.58,.68),smoothstep(.022,.0,vn)*.28);float pore=smoothstep(.80,.95,n3(Q*150.));C2*=1.-.10*pore;C2*=.94+.1*fine;C2=mix(C2,C,smoothstep(.2,.6,C.r-C.g)*.8);float fold=sin(Q.z*70.+n3(Q*8.)*9.)*smoothstep(.55,.8,n3(Q*2.4+3.));vec3 b=vec3(dFdx(fold),dFdy(fold),0.);n=normalize(n+(fine-.5)*.10+fold*.05*vec3(0.,.3,1.));C2+=pow(max(0.,dot(n,normalize(uKey+v))),18.)*.10;}
C2=mix(C2,ft.rgb*1.04,fk);if(uSkin<.5)n=normalize(n+.11*uKey);gl_FragColor=vec4(light(C2,n,v,uSkin<.5?mix(.55,1.,O.x*groundAO(W,n)):mix(O.x,1.,fk*.7)*groundAO(W,n),mix(uSkin<.5?mix(.9,1.,shade(W+n*.17,.01,.11)):shade(W+n*.05,.004,.012),1.,fk*.35)),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
  const cat = new THREE.Group();
  const body = new THREE.Mesh(g, skinMat(true));
  body.frustumCulled = false;
  cat.add(body);
  const shScene = new THREE.Scene();
  const shBody = new THREE.Mesh(g, skinMat(true, true));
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
  const LM = {};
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
    D = Math.max(D, Math.abs(la - lb) + 0.05);
    const L_ = la + lb,
      ds = 0.88 * L_,
      De = D > ds ? ds + (L_ - ds) * (1 - Math.exp(-(D - ds) / (L_ - ds))) : D,
      sq = De / D;
    const la_ = la / sq;
    const ca = clamp((la * la + De * De - lb * lb) / (2 * la * De), -1, 1),
      pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    if (up === 'hum') {
      const r = la_ * Math.sqrt(Math.max(0, 1 - ca * ca)),
        u = new V(0, 1, 0).addScaledVector(d, -d.y),
        ul = u.length();
      if (ul > 0.05 && r > 0.02) {
        u.divideScalar(ul);
        const s0 = clamp((0.17 - (wp[iu].y + d.y * la_ * ca)) / (r * ul), -1, 0.75),
          s1 = pp.dot(u);
        if (s1 < s0) {
          const q = pp.clone().addScaledVector(u, -s1);
          if (q.lengthSq() < 1e-6)
            q.set(s === 'L' ? 1 : -1, 0, 0).addScaledVector(d, -(s === 'L' ? 1 : -1) * d.x);
          q.normalize();
          pp.copy(u)
            .multiplyScalar(s0)
            .addScaledVector(q, Math.sqrt(1 - s0 * s0));
        }
      }
    }
    {
      let sv = 0;
      const h = PH.h,
        m = LM[up + s];
      if (m && h > 0) {
        const o = m.p.clone().applyQuaternion(tq.setFromUnitVectors(m.d, d));
        o.addScaledVector(d, -o.dot(d));
        if (o.lengthSq() > 0.02) {
          o.normalize();
          const g = Math.acos(clamp(o.dot(pp), -1, 1)),
            x = new V().crossVectors(o, pp).dot(d) < 0 ? -1 : 1,
            w0 = 15;
          let v = (m.v + x * g * w0 * w0 * h) / (1 + 2 * w0 * h + w0 * w0 * h * h);
          v = clamp(v, -7, 7);
          sv = v;
          pp.copy(o)
            .applyAxisAngle(d, v * h)
            .normalize();
        }
      }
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
    HH = Math.atan2(0.49, -0.2);
  // A pose is plain numbers, so any two poses can be blended, and it is relative to her own proportions, so it still fits as she grows.
  // sh: shoulder height (1 = standing), solved by pitching the pelvis. Feet: x, y, z from the shoulder/hip joint, metapodial angle, toe pitch, yaw.
  const POSES = {
    stand: {
      hip: [0, 2.45, -1.47],
      sh: 1.06,
      sp: [0, 0, 0],
      sc: 0,
      f: [0.33, 0.13, -0.13, HF, 0, 0],
      h: [0.36, 0.13, -0.1, HH, 0, 0],
      fd: [0, 0],
      hd: [0, 0],
      kn: 0.1,
      tail: [0, 0.25, 0.62, 0.85],
      hp: 0.05,
      np: 0.34,
    },
    sit: {
      hip: [0, 0.62, -1.16],
      sh: 1.05,
      sp: [0.29, 0.29, 0.05],
      sc: 0.3,
      f: [0.21, 0.13, 0.08, HF + 0.08, 0, 0],
      h: [0.5, 0.13, 0.86, Math.PI - 0.06, 0, 0.18],
      fd: [0, 0],
      hd: [0, 0],
      kn: 0.4,
      tail: [1.0, 2.5, -0.35, 0.3],
      hp: 0,
      np: -0.14,
    },
    lie: {
      hip: [0, 0.63, -1.5],
      sh: 0.36,
      sp: [0.1, 0.13, 0.02],
      sc: 0.15,
      f: [0.2, 0.12, 0.7, Math.PI - 0.12, 0, -0.75],
      h: [0.56, 0.12, 0.43, Math.PI - 0.05, 0, 0.2],
      fd: [0, -0.14],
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
      sh: 0.31,
      sp: [-0.02, -0.04, 0.02],
      sc: 0.2,
      f: [0.34, 0.12, 0.42, Math.PI - 0.12, 0, 0],
      h: [0.52, 0.12, 0.38, Math.PI - 0.05, 0, 0.2],
      fd: [0, 0.1],
      hd: [0, 0],
      kn: 0.32,
      tail: [0.1, 0.5, -0.3, 0.2],
      hp: 0.05,
      np: 1.25,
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
          const v = clamp((q[k] - this.p[k]) / h, -9, 9),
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
      br: 0,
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
  const whU = { uWh: { value: new V() }, uPx: { value: 0.0014 } };
  const physics = (P, dt) => {
    const h = Math.min(dt, 0.033);
    // effort: a leap leaves her breathing fast for a while
    PH.ex +=
      ((st.name === 'leap' ? 1.6 : st.walk * 0.22) - PH.ex) *
      (1 - Math.exp(-h * (st.name === 'leap' ? 3.2 : 0.13)));
    PH.ex = clamp(PH.ex);
    PH.br += h * (mix(2.1, 1.45, ss(1.2, 1.5, P.bz)) + PH.ex * 3.6);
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
      340,
      9,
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
    const C_ = (o, k = 1) => Math.cos((ph - o) * TAU * k) * w;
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
      fk('sp1', rot(p0 * 0.6, y0 * 0.6, cr * 0.2));
      fk('lb', rot(p0 * 0.4 + p1 * 0.3, y0 * 0.4 + y1 * 0.3, cr * 0.24));
      fk('sp2', rot(p1 * 0.45 + p2 * 0.1, y1 * 0.45 + y2 * 0.1, cr * 0.22));
      fk('dr', rot(p1 * 0.25 + p2 * 0.4, y1 * 0.25 + y2 * 0.4, cr * 0.18));
      fk('chest', rot(p2 * 0.5, y2 * 0.5, cr * 0.16));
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
          return [RT.x + tx * cR + tz * sR, RT.z - tx * sR + tz * cR];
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
            o.tk = { t: 0, x: o.x, z: o.z, L: goal(rx_ + o.gx * 0.34, rz_ + o.gz * 0.34) };
          if (o.tk) {
            const k = o.tk;
            k.t = Math.min(1, k.t + H / 0.34);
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
      F[1] += o.y - RT.y;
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
    const Yp = (v) => v.applyAxisAngle(new V(0, 1, 0), cy);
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
        }
      }
      /* the blade is slung in muscle, not jointed: it swings with the leg and stands up above the spine when the chest sinks */ const lo =
        ss(1.05, 0.35, P.sh) * (1 - ss(0.12, 0.6, feetC.s['f' + s].y));
      fk('scap' + s, rot(P.sc - clamp(F_[2] - sz, -1.1, 1.1) * mix(0.12, 0.36, w), 0, 0));
      wp[ID['scap' + s]].addScaledVector(new V(0, 1, 0).applyQuaternion(cq), 0.1 * lo);
      wp[ID['scap' + s]].y += 0.07 * (s === 'L' ? 1 : -1) * C_(0.93);
      const rk = REACH[s] ? ss(0, 0.6, REACH[s].k) : 0;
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
    for (let i = 0; i < S.TN; i++) {
      const b = ID['t' + i],
        s = i / (S.TN - 1),
        wv = reduce ? 0 : Math.sin(t * 1.25 - s * 2.6);
      if (first) {
        place(b);
        first = false;
      }
      let hd =
        -(h0 * ss(0, 0.25, s) + h1 * Math.pow(s, 0.9)) +
        wv * (0.05 + 0.24 * s * s) * (P.hip[1] < 1.2 ? 0.55 : 1) +
        0.17 * Math.sin(ph * TAU + 1 - s * 2.2) * Math.sqrt(s) * w +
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
    mv[NM] = 0.014 * P.bz * (1 + 0.8 * PH.ex) * Math.sin(PH.br);
    RQ.setFromAxisAngle(new V(0, 1, 0), RT.yaw);
    for (let i = 0; i < NB; i++) {
      wp[i].applyQuaternion(RQ);
      wp[i].x += RT.x;
      wp[i].y += RT.y;
      wp[i].z += RT.z;
      wq[i].premultiply(RQ);
    }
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
      d = 0.7;
      st.walk = Math.max(st.walk, 0.2);
      feetC.mv = null;
      st.ph = st.src && st.name === 'stand' && st.k < 1 ? 0.94 : 0.86;
      for (const q of FT) {
        feetC.s[q].sw = null;
        feetC.s[q].cy = 0;
      }
    } else if (!still) {
      const sg = stageOf(f, n);
      if (sg) d = sg.d * (st.q.length ? 0.8 : 1);
      d = feetC.move(f, n, d, st.q.length && st.q[0][0] === 'walk');
    }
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
      const G = strandGeo(seg);
      if (ph) {
        G.setAttribute('uv4', new THREE.InstancedBufferAttribute(ph.uv.subarray(0, this.n * 4), 4));
        G.setAttribute('fw', new THREE.InstancedBufferAttribute(ph.fw.subarray(0, this.n), 1));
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
${ph ? 'attribute vec4 uv4;attribute float fw;varying vec3 F;' : ''}uniform vec4 uPet;uniform vec3 uPetD;uniform float uFat;attribute vec3 root,nrm,d0,d1,tint;attribute vec4 par;varying vec3 N,T,C,W;varying vec3 O;varying vec3 Q;
void main(){float t=position.y,L=par.x;mat3 R=mat3(modelMatrix);${ph ? 'F=vec3(uv4.xy+uv4.zw*(t-.25*t*t)*1.33,fw);' : ''}
 ${lid ? `vec2 q=normalize(root).xy;q.x*=uSd;vec2 g=mat2(.874,-.486,.486,.874)*q;float a_=clamp(g.x/.788,-1.,1.),r_=sqrt(max(0.,1.-a_*a_)),gp=max(g.y-r_*mix(-.30,.634,uOpen),-r_*mix(.36,.634,uOpen)-g.y);L*=smoothstep(.05,.16,gp)*mix(1.,smoothstep(1.14,1.34,length(vec2(g.x/.813,g.y/.675))),step(.45,uOpen))*mix(1.,smoothstep(.075,.12,length((q-vec2(-.70,-.52))*vec2(1.25,.72))),step(.4,uOpen));` : ''}
 ${this.rig ? 'mat4 M=skM();R=R*mat3(M);vec3 n=normalize(R*nrm);vec3 p=(modelMatrix*M*vec4(' + (ph ? 'earP(jawP(root))' : 'root') + ',1.)).xyz+jig(root)+n*(bulge()+length(nrm)-1.);' : 'vec3 n=normalize(R*nrm);vec3 p=(modelMatrix*vec4(root,1.)).xyz;'}
   ${ph ? 'vec2 eA=earN(root);vec3 a=normalize(R*earR(d0,eA)),b=normalize(R*earR(d1,eA));n=normalize(R*earR(nrm,eA));' : 'vec3 a=normalize(R*d0),b=normalize(R*d1);'}vec3 rt=p;${ph ? '{vec3 h=root-vec3(0.,.62,1.55);float ax=abs(h.x),d=h.y-2.272+.30*ax;if(uJaw>.03&&h.z>.5&&ax<.24)L*=mix(1.,smoothstep(.012,.10,abs(d))*step(d,.0)+smoothstep(.05,.22,d)*step(0.,d),smoothstep(.03,.15,uJaw));}' : ''}
 ${this.rig ? `vec3 lg=(texelFetch(uBT,ivec2(int(si.x+.5),1),0)*sw.x+texelFetch(uBT,ivec2(int(si.y+.5),1),0)*sw.y).xyz;{int bi=int(si.x+.5);lg+=clamp(cross(texelFetch(uBT,ivec2(${NB}+bi,1),0).xyz,p-texelFetch(uBT,ivec2(${NB * 2}+bi,1),0).xyz),-.8,.8);}b+=lg*min(1.,L*5.);float pw=uPet.w*smoothstep(.62,.05,distance(p,uPet.xyz));b+=uPetD*pw*1.3;a=normalize(a-n*pw*.35+uPetD*pw*.5);` : ''}
 b.x+=sin(uT*1.1+root.x*3.+root.y*2.3+root.z*2.)*.04;${this.rig && !ph ? `float tl_=step(${ID.t0}.-.5,si.x),sd0=(1.-tl_)*smoothstep(.12,.24,L);vec3 gv=vec3(0.,-1.,0.);gv+=n*max(0.,n.y)*sd0;b+=gv*mix(mix(.62,1.9,sd0),1.25,tl_)*max(0.,L-.1);a+=gv*.22*sd0;a.y-=max(0.,a.y)*.55*sd0;b.y-=max(0.,b.y)*.75*sd0;b+=n*(max(0.,-.02-dot(b,n))*.8-max(0.,dot(b,n)-.16)*.7)*sd0;a+=n*(max(0.,.38-dot(a,n))-max(0.,dot(a,n)-.48)*.6)*sd0;` : 'b.y-=.62*max(0.,L-.1);'}
   p+=L*(a*(t-.5*t*t)+b*.5*t*t);vec3 tg=normalize(mix(a,b,t));${ph ? '' : '{float ph_=sin(root.x*7.3+root.z*5.1)*2.+root.y*6.1+fract(par.y*7919.)*.9,am=smoothstep(.08,.30,L)*.085,om=mix(5.,7.5,fract(par.y*331.));vec3 sd_=normalize(cross(tg,n)+vec3(1e-4));p+=sd_*L*am*t*sin(ph_+om*t);tg=normalize(tg+sd_*am*(sin(ph_+om*t)+om*t*cos(ph_+om*t)));}'}{float fl=.008+.02*fract(par.y*9000.);if(uUn<.5&&p.y<fl){p.xz+=normalize(tg.xz+n.xz*.6+vec2(1e-4))*min(.10,(fl-p.y)*.5);p.y=fl;}}
 vec3 v=normalize(cameraPosition-p);float dist=length(cameraPosition-p);float wd=max(par.y*uFat,dist*${this.fine ? '.00105' : '.0007*min(1.,uFat*.55)'})*(1.-t*t*${this.fine ? '.4' : '.86'})*step(1e-5,L);
 p+=normalize(cross(tg,v))*position.x*wd*.5;Q=vec3(position.x,t,fract(par.y*91357.+root.x*37.));N=n;T=tg;C=tint*mix(par.w,1.,smoothstep(.1,.95,t)*.75);W=p;${
   this.rig && !ph
     ? `
   // sitting up, the fur below her jaw folds into a few curved creases
   vec3 bp=root+L*(d0*(t-.5*t*t)+d1*.5*t*t),e=bp-vec3(0.,2.95,1.6);e.x*=.8;float fw=smoothstep(.75,1.,bp.z)*smoothstep(1.75,2.05,bp.y)*smoothstep(.55,.25,abs(bp.x))*smoothstep(.1,.55,(mat3(M)*vec3(0.,0.,1.)).y);
   if(fw>.01){float el=length(e),q=6.283*(el*6.2+.3*sin(bp.x*8.+1.)+.2*sin(bp.x*17.+bp.y*11.));fw*=smoothstep(-.9,1.,sin(bp.x*9.+el*17.+1.5*sin(bp.x*5.)));C*=1.-.24*fw*pow(.5+.5*sin(q+.7*cos(q)),2.);N=normalize(n+R*e/el*.5*fw*cos(q));p-=n*.03*fw*sin(q);W=p;}`
     : ''
 }${this.rig || lid ? '' : 'float bo=1.;if(rt.y<.3)for(int i=0;i<15;i++){vec3 d=uBl[i].xyz-rt;float q=uBl[i].w,l=dot(d,d);bo*=1.-.75*clamp(max(d.y,.05)*q*q/(l*sqrt(l))*1.1,0.,1.);}'}O=vec3(par.z*groundAO(rt,n)${this.rig || lid ? '' : '*bo'},mix(.90,1.,shade(rt+n*.16,.01,${ph ? '.19' : '.11'})),t);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader:
          LIT +
          `${ph ? EBT + 'varying vec3 F;' : ''}varying vec3 N,T,C,W,O,Q;float hh(float n){return fract(sin(n*91.7)*43758.5);}
void main(){${ph ? 'gF=F.z;' : ''}vec3 v=normalize(cameraPosition-W),t=normalize(T);
 // every ribbon is combed into five separate hairs that end at different lengths
 float u=(Q.x*.5+.5)*6.,id=min(5.,floor(u)),f=u-id-.5,hr=hh(id+Q.z*57.),h2=hh(id*3.1+Q.z*131.),tl=.66+.34*hr,aa=max(fwidth(u),1e-4);
 float wh=.47*sqrt(max(0.,1.-pow(min(O.z/tl,1.),2.6))),cv=smoothstep(wh+aa*.6,wh-aa*.6,abs(f+(h2-.5)*.22*O.z))*step(O.z,tl);
 float far=smoothstep(.45,1.3,aa);${this.fine ? 'cv=(1.-O.z*O.z*O.z)*(.45+.4*hh(Q.z*31.))*(1.-.35*abs(Q.x));' : 'cv=mix(cv' + (ph ? '' : '*(1.-.75*smoothstep(.45,1.,O.z))') + ',(1.-O.z)*1.25*(1.-.35*abs(Q.x)),far);'}if(cv<.2)discard;
 vec3 sd=normalize(cross(t,v));float sf=${ph ? '1.-F.z' : '1.'};vec3 n=normalize(N+${ph ? 'mix(.38,.26,sf)*(uKey-t*dot(uKey,t))' : '.22*(uKey-t*dot(uKey,t))+.04*uKey'}+sd*(f*mix(.7,.35,sf)*(1.-far)+Q.x*mix(.15,.07,sf)*(1.-far*.7)));float occ=mix(mix(.82,.9,sf),1.,smoothstep(0.,.75,O.z))*mix(mix(.93+.1*hr,.965+.05*hr,sf),1.,far);
 vec3 al=C;${ph ? 'vec3 pc=face(F.xy);pc=mix(vec3(dot(pc,vec3(.3,.6,.1))),pc,.86);al=mix(C,pc*(.97+.10*hr),F.z);occ=mix(occ,1.,F.z*.85);n=normalize(mix(n,normalize(N),F.z*.6));' : ''}vec3 c=light(al*occ${this.rig ? '' : '*mix(.35,1.,min(1.,O.x))'},n,v,mix(mix(.35,.55,sf),1.,O.x),O.y);vec3 h=normalize(uKey+v);float s=pow(max(0.,1.-pow(dot(t,h),2.)),40.);c+=vec3(1.,.97,.93)*uKC*s*${ph ? 'mix(.09,.02,F.z)' : '.09'}*O.y*O.z*(.5+hr);c+=vec3(1.,.93,.88)*uKC*pow(max(0.,dot(-v,uKey)*.5+.5),3.)*${ph ? 'mix(.14,.06,F.z)' : '.14'}*O.z*O.y;gl_FragColor=vec4(c,cv);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      });
      const o = new THREE.Mesh(G, M);
      o.frustumCulled = false;
      o.userData.fur = this.n;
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
      G3 = null,
      gh = 0;
    for (let q = 0; q < 27; q++) {
      const ax = gx + (q % 3) - 1,
        ay = gy + (((q / 3) | 0) % 3) - 1,
        az = gz + ((q / 9) | 0) - 1,
        h = Math.sin(ax * 127.1 + ay * 311.7 + az * 74.7) * 43758.5,
        h1 = h - Math.floor(h),
        h2 = (h1 * 97.3) % 1,
        h3 = (h1 * 771.7) % 1,
        p = [(ax + h1) * cs, (ay + h2) * cs, (az + h3) * cs],
        d =
          (p[0] - x) ** 2 +
          (p[1] - y) ** 2 +
          (p[2] - z) ** 2 -
          (f ? (1 - 1 / k / k) * ((p[0] - x) * f[0] + (p[1] - y) * f[1] + (p[2] - z) * f[2]) ** 2 : 0);
      if (d < bd) {
        b2 = bd;
        bd = d;
        G3 = p;
        gh = h1;
      } else if (d < b2) b2 = d;
    }
    return [G3, gh, bd, ss(0.22, 0, (Math.sqrt(b2) - Math.sqrt(bd)) / cs)];
  };
  // where a hair sits in its lock: how far ahead the middle is, the sideways axis, the offset to it, lock ids, distance, 1 on a parting
  const inLock = (x, y, z, n, f, cs, k) => {
    const [G, h, b, pt] = lockAt(x, y, z, cs, f, k),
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
    };
  };
  const NOLOCK = { a: 0, sv: [0, 0, 0], s: 0, h: 0.5, h1: 0.5, h2: 0.5, h3: 0.5, b: 0, pt: 0 };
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
      if (z < -1.8) ar *= 1 + 0.7 * ss(-1.8, -2.5, z) + 1.3 * ss(-3.0, -3.7, z);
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
    for (let c = 0; c < COUNT * 0.8; c++) {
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
        n = norm([g3(nor, 3, 0), g3(nor, 3, 1), g3(nor, 3, 2)]),
        X = Math.abs(x),
        hy = y - HO[1],
        hz = z - HO[2];
      const de = eyeD(x, y, z);
      if (hz > 0.6 && de < 0.084) continue;
      const dn = Math.hypot(x, (hy - NOSE[1]) * 1.15, hz - NOSE[2]);
      if (dn < 0.062) continue;
      const w = regW(vi);
      if (hy > 1.6 && R() < ss(0.1, 0.45, w[0])) continue;
      const ts = clamp((-1.55 - S.XT - z) / 2.4),
        zo = S.zi(z);
      const face = ss(0.38, 0.86, hz),
        fc = faceAt(x, hy),
        fw = w[0] * ss(0.1, 0.45, n[2]) * ss(0.3, 0.55, hz) * ss(0.55, 0.95, fc[3]);
      if (R() < fw * face * 0.45) continue;
      const leaf = (hy - (NOSE[1] - 0.062)) / 0.105;
      if (hz > 0.8 && leaf > 0 && leaf < 1 && X < mix(0.028, 0.092, leaf)) continue;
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
      lt = mix(lt, 0.34, ss(-1.0, -1.35, zo) * Math.max(0, -n[2]) * ss(0.9, 1.15, y) * ss(2.0, 1.75, y));
      const nb = w[1] * ss(2.0, 2.35, y) * ss(0.22, 0.62, z) * ss(0.45, -0.05, n[2]),
        sd_ =
          w[1] * ss(1.55, 1.95, y) * ss(2.6, 2.2, y) * ss(0.2, 0.7, z) * ss(0.2, 0.4, X) * ss(0.6, 0.2, n[2]);
      const cr = w[1] * ss(0.25, 0.6, z) * ss(1.45, 1.05, z) * ss(2.2, 2.45, y) * ss(0.05, 0.5, n[1]);
      lt = mix(lt, 0.27, nb);
      lt = mix(lt, 0.24, sd_ * (1 - nb));
      const lf =
          mix(0.105, 0.155, ss(0.35, 1.2, y)) *
          mix(0.62, 1, ss(0.12, 0.36, y)) *
          (1 + 0.7 * Math.max(0, -n[2]) * ss(0.35, 0.75, y)),
        lb =
          mix(0.105, 0.175, ss(0.45, 1.1, y)) *
          mix(0.62, 1, ss(0.12, 0.36, y)) *
          (1 + 1.5 * Math.max(0, -n[2]) * ss(0.5, 0.95, y)),
        lq = mix(0.38, 0.62, ss(0.05, 0.6, ts));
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
        vee = cf * ss(1.95, 1.7, y);
      lt = mix(lt, 0.2, jw);
      let len = w[0] * lh + w[1] * lt + w[2] * lf + w[3] * lb + w[4] * lq;
      const fh = norm([x - NOSE[0], hy - NOSE[1] - 0.12 * ss(2.6, 2.3, hy), (hz - NOSE[2]) * 1.1]);
      if (hy < 2.5) fh[1] -= 0.5 * ss(0.9, 0.5, hz);
      const down = Math.max(ss(2.1, 1.55, y), ss(0.35, 0.8, z)),
        ft = [
          x * mix(0.25, -1.1, vee),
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
        if (e < 0.84) continue;
        sole = 1;
        const m = Math.exp(-((q * q) / 0.008 + (r - 0.085) ** 2 / 0.0028));
        len = mix(0.05, 0.12, m);
        f = [(R() - 0.5) * mix(0.7, 1.1, m) + q * 2, -0.1, mix(0.45, 0.8, m)];
        sole = 1 + m;
      }
      let cleft = 0,
        tuft = 0;
      if (!sole && y < 0.26 && w[2] + w[3] > 0.5) {
        const fr = zo > 0,
          cx = fr ? 0.33 : 0.36,
          cz = fr ? 1.02 : -1.09,
          q = X - cx,
          f0 = ss(cz + 0.09, cz + 0.16, zo) * ss(0.03, 0.07, y) * ss(0.24, 0.17, y);
        for (const c of [-0.08, 0.001, 0.082])
          cleft = Math.max(cleft, Math.exp(-(((q - c) / 0.017) ** 2)) * f0 * (c === 0.001 ? 1.5 : 0.8));
        tuft = ss(cz + 0.13, cz + 0.2, zo) * ss(0.1, 0.05, y);
        len *= (1 - 0.3 * cleft) * mix(1, 0.65, f0) * mix(0.5 + 0.35 * tuft, 1, ss(0.04, 0.11, y));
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
        CL = 0.17,
        Lk = ss(0.17, 0.27, len) * (1 - w[4]) * ss(0.5, 1, w[1] + w[0]),
        wl = mix(1, mix(0.45, 1.1, Math.max(vee, ss(0.1, 1.4, lowNoise(x, y, z, 2.3)[0]))), w[1]),
        K4 = Lk > 0 ? inLock(x, y, z, n, f, CL, 2.1) : NOLOCK,
        sv = K4.sv;
      // hairs of one lock end together: those that start further back are longer and lie on top
      len = mix(len, clamp(len * (0.8 + 0.4 * K4.h3) + K4.a, len * 0.5, len * 1.55), 0.8 * Lk);
      for (let q = 0; q < 3; q++) rl[q] += sv[q] * (K4.h - 0.5) * (1.1 + 0.9 * fluff) * Lk * wl;
      const paw_ = (w[2] + w[3]) * ss(0.5, 0.25, y),
        j = (0.07 + 0.07 * L) * (1 - 0.75 * paw_);
      // a paw is one smooth pelt, not locks
      for (let q = 0; q < 3; q++) {
        dl[q] = mix(dl[q], dn2 * n[q], 0.85 * paw_);
        rl[q] *= 1 - 0.85 * paw_;
      }
      f = f.map(
        (q, i) =>
          q +
          nz[i] * mix(0.1, 0.16, w[1]) * L +
          nf[i] * 0.05 * L +
          rl[i] * 0.46 * lk * mix(1, wl, w[1]) +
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
        0.32 * paw_ +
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
                  n[i] * 0.07 * top * Lk,
              ),
            );
      if (w[4] > 0.4) {
        // the plume falls in long wisps, each with its own lean and length
        const k = 1.35 * w[4] * ss(0.05, 0.4, ts),
          [G, h] = lockAt(x * 1.3, y * 1.3, z * 0.5, 0.17),
          e = [G[0] / 1.3 - x, G[1] / 1.3 - y, G[2] / 0.5 - z],
          en = dot(e, n);
        for (let q = 0; q < 3; q++)
          d1[q] +=
            k * ((q < 2 ? (e[q] - en * n[q]) / len : 0) + 0.55 * (((h * [1, 37.7, 91.3][q]) % 1) - 0.5));
        len *= 1 + k * (((h * 17.9) % 1) - 0.55) * 0.7;
      }
      const cap = w[4] * ss(0.15, 0.65, -n[2]) * ss(0.8, 0.95, ts);
      if (cap > 0) {
        const e = [(R() - 0.5) * 0.75 + n[0] * 0.35, (R() - 0.5) * 0.75 + n[1] * 0.35, -1];
        for (let q = 0; q < 3; q++) {
          d0[q] = mix(d0[q], e[q], cap);
          d1[q] = mix(d1[q], e[q] * (q < 2 ? 0.45 : 1), cap);
        }
        len = mix(len, 0.5, cap);
      }
      const stray =
        !sole && R() < 0.018 * (1 - 0.6 * w[4]) * lk * (1 - 0.8 * nape) * (1 - 0.5 * top) * (1 - 0.8 * nb);
      len *= mix(0.52 + R() * 0.72, 0.62 + R() * 0.5, Lk);
      if (stray) {
        len *= 1.25;
        for (let q = 0; q < 3; q++) d1[q] += n[q] * 0.16 + (R() - 0.5) * 0.34;
      }
      const wid =
          mix(0.0052, 0.0092, L) *
          (1 + 0.7 * paw_) *
          clamp(Math.sqrt(216000 / COUNT), 1, 1.4) *
          (0.7 + 0.6 * R()) *
          (stray ? 0.38 : 1) *
          (1 - 0.28 * Math.max(chest, thr)) *
          (1 - 0.32 * w[4]) *
          (1 + 0.25 * Lk),
        br = (0.875 + R() * 0.022) * (1 + 0.05 * paw_);
      const pk = 0,
        lo2 =
          mix(1, mix(0.86, 0.96, w[1]), clamp(Math.sqrt(bd) / cs / 0.75) * lk * (1 - 0.8 * paw_)) *
          (1 - 0.14 * cleft) *
          (1 - Lk * (0.02 + 0.06 * fluff) * wl * ss(0.35, 0.95, Math.sqrt(K4.b) / CL)) *
          (1 + 0.05 * fluff * Lk * (((K4.h * 53.1) % 1) - 0.5));

      MAP.push(a, b, d, u, v);
      {
        // chest, neck and shoulders read as one round mass, not as the parts under the coat
        const k = 0.5 * w[1] * ss(0.5, 0.95, z) * ss(1.2, 1.6, y) * ss(-0.1, 0.5, n[2]),
          n0 = n.slice(),
          q = norm([x, 0.12, z - 0.45]);
        if (k > 0) norm(n.map((v, i) => mix(v, q[i], k))).forEach((v, i) => (n[i] = v));
        const ct = g3(occ, 2, 1) / Math.max(0.75, dot(n, n0));
        // every lock is a soft roll of its own
        const r1 = (-0.9 * K4.s * Lk * w[1] * mix(0.5, 1, wl)) / CL;
        for (let q = 0; q < 3; q++) n[q] += sv[q] * r1;
        norm(n).forEach((v, q) => (n[q] = v * (1 + ct)));
      }
      F.add(
        [x, y, z],
        n,
        d0,
        d1,
        len,
        wid,
        g3(occ, 2, 0),
        1 - Lk * (0.04 + 0.16 * fluff) * K4.pt * wl,
        { si, sw, mu, i: vi },
        [br * lo2, br * lo2 * 0.992, br * lo2 * 0.982].map((v, k) => mix(v, fc[k] * (1.1 + 0.16 * R()), fw)),
      );
    }
    const fur = F.build(small ? 4 : 5);
    fur.userData.body = 1;
    const ra = fur.geometry.attributes.root,
      A = ra.array,
      mp = new Float64Array(MAP);
    cat.add(fur);
    furFit = () => {
      for (let i = 0, k = 0, o = 0; i < F.n; i++, k += 5, o += 3) {
        const a = mp[k] * 3,
          b = mp[k + 1] * 3,
          c = mp[k + 2] * 3,
          u = mp[k + 3],
          v = mp[k + 4],
          w = 1 - u - v;
        A[o] = LP[a] * w + LP[b] * u + LP[c] * v;
        A[o + 1] = LP[a + 1] * w + LP[b + 1] * u + LP[c + 1] * v;
        A[o + 2] = LP[a + 2] * w + LP[b + 2] * u + LP[c + 2] * v;
      }
      ra.needsUpdate = true;
    };
    furFit();
  }

  // ---------- the head rebuilt from her photo ----------
  // where her lips meet, head height by distance from the middle: down and out, then up at the corner
  const lipY = (X) =>
    2.23 - 0.025 * Math.sin((Math.min(1, X / 0.074) * Math.PI) / 2) + 0.95 * Math.max(0, X - 0.049) ** 1.5;
  const EYEW = 0.018,
    EB = [0, 1].map((i) => {
      const e = BUST.eyes[i];
      return new V(e[0], e[1], (BUST.eyes[0][2] + BUST.eyes[1][2]) / 2 - 0.085);
    });
  //@EARS surface: an open cone between two rims, measured from the face, profile and back photos (head space, her left)
  const EAR = (() => {
    // the rim in one line: up the inner edge, round the soft tip, down the outer edge
    const RM = [
        [0.27, 2.88, 0.44],
        [0.25, 3.05, 0.482],
        [0.296, 3.183, 0.506],
        [0.406, 3.296, 0.492],
        [0.511, 3.391, 0.464],
        [0.594, 3.435, 0.418],
        [0.649, 3.406, 0.363],
        [0.673, 3.334, 0.311],
        [0.675, 3.23, 0.262],
        [0.654, 3.116, 0.22],
        [0.625, 2.993, 0.19],
        [0.595, 2.869, 0.165],
        [0.539, 2.741, 0.143],
      ],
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
        D = wd * mix(0.55, 0.24, ss(0, 0.9, v)) * Math.pow(q, 0.85),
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
        add = (q, k, s, v) => {
          p.push(sd * q[0], q[1], q[2]);
          nn.push(0, 0, k > 1 ? 1 : -1);
          c.push(1, 1, 1, 0);
          K.push([k, s, v]);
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
          add([q[0] - 0.01 * r * w, q[1] - 0.08 * r, q[2] - 0.05 * r * w], 1, j / nu, -0.1 * r);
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
  const bustFit = (() => {
    const n = BU.n,
      P = new Float32Array(n * 3),
      CP = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) CP[i] = m.P[i] + nor[i] * occ[((i / 3) | 0) * 2 + 1];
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
    const cheek = (X, hy, hz) => {
      const r = Math.hypot((hz - 0.4) / 0.33, (hy - 2.42) / 0.27),
        s = ss(0.16, 0.34, X) * ss(2.9, 2.74, hy);
      return [
        Math.exp(-r * r * r * 0.8) * s,
        Math.exp(-(((r - 1.32) / 0.2) ** 2)) * s * ss(0.62, 0.3, hz - 0.5 * Math.max(0, 2.42 - hy)),
      ];
    };
    const sideF = (hy, hz) => {
        const a = hy - 2.5,
          [cb, cr] = cheek(0.5, hy, hz);
        return (
          (0.6 - 0.55 * Math.max(0, a) ** 2 - 1.05 * Math.min(0, a) ** 2) *
            Math.sqrt(
              Math.max(
                0.1,
                1 - (Math.abs(hz - 0.27) / (hz > 0.27 ? 0.78 : mix(0.78, 0.6, ss(2.45, 2.8, hy)))) ** 2.6,
              ),
            ) +
          0.045 * cb -
          0.045 * cr * ss(2.66, 2.5, hy)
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
      let x = BU.P[i * 3] + HO[0],
        y = BU.P[i * 3 + 1] + HO[1],
        z = BU.P[i * 3 + 2] + HO[2];
      const hy = BU.P[i * 3 + 1],
        hz = BU.P[i * 3 + 2],
        sb = ss(0.55, 0.25, hz),
        t = ss(2.22 + 0.28 * sb, 1.78 + 0.28 * sb, hy + 0.42 * Math.min(0, hz + 0.1)),
        dk = 0.05 * ss(0, 0.3, t) + 0.13 * ss(0.1, 0.6, t) * sb;
      weld[i] = t;
      thin[i] = ss(1.98 + 0.14 * sb, 1.52 + 0.14 * sb, hy + 0.42 * Math.min(0, hz + 0.1));
      if (t > 0) {
        const q = near(x, y, z, (q) => regW(q)[0] < 0.5);
        if (q >= 0) {
          x = mix(x, CP[q * 3] - nor[q * 3] * dk, t);
          y = mix(y, CP[q * 3 + 1] - nor[q * 3 + 1] * dk, t);
          z = mix(z, CP[q * 3 + 2] - nor[q * 3 + 2] * dk, t);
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
      const S_ = new Float32Array(m_ * 3),
        C_ = new Float32Array(m_);
      const top_ = () => {
          let m = 0;
          for (let q = 0; q < m_; q++) if (TP[q] > 0) m = Math.max(m, Q[q * 3 + 1]);
          return m;
        },
        t0_ = top_();
      for (let it = 0; it < 45; it++) {
        S_.fill(0);
        C_.fill(0);
        for (let e = 0; e < A_.length; e++) {
          const a = A_[e],
            b = B_[e];
          C_[a]++;
          C_[b]++;
          for (let k = 0; k < 3; k++) {
            S_[a * 3 + k] += Q[b * 3 + k];
            S_[b * 3 + k] += Q[a * 3 + k];
          }
        }
        for (let q = 0; q < m_; q++)
          if (C_[q] && TP[q] > 0)
            for (let k = 0; k < 3; k++) Q[q * 3 + k] += (S_[q * 3 + k] / C_[q] - Q[q * 3 + k]) * TP[q] * 0.6;
      }
      const dt_ = t0_ - top_();
      for (let q = 0; q < m_; q++) Q[q * 3 + 1] += dt_ * TP[q];
      for (let it = 0; it < 60; it++) {
        S_.fill(0);
        C_.fill(0);
        for (let e = 0; e < A_.length; e++) {
          const a = A_[e],
            b = B_[e];
          C_[a]++;
          C_[b]++;
          for (let k = 0; k < 3; k++) {
            S_[a * 3 + k] += Q[b * 3 + k];
            S_[b * 3 + k] += Q[a * 3 + k];
          }
        }
        for (let q = 0; q < m_; q++)
          if (C_[q] && W[q] > 0)
            for (let k = 0; k < 3; k++)
              Q[q * 3 + k] +=
                (S_[q * 3 + k] / C_[q] - Q[q * 3 + k]) * W[q] * (it % 2 ? mix(-0.32, 0.5, SK[q]) : 0.55);
      }
      // 2. flat crown, eyes further apart, forehead sloping back to ears set further back
      for (let i = 0; i < n; i++) {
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
          // profile: a dip between the eyes, then the bridge runs out to the nose
          const f = ss(0.5, 0.65, hz);
          z +=
            f *
            (0.03 * Math.exp(-(((hy - 2.36) / 0.1) ** 2)) * ss(0.26, 0.05, X) -
              0.026 * Math.exp(-(((hy - 2.66) / 0.075) ** 2)) * ss(0.17, 0.05, X));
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
            k = -0.012 * cb - 0.09 * cr,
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
          const r = Math.hypot((hz - 0.4) / 0.33, (hy - 2.42) / 0.27),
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
          z -= 0.27 * e;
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
      for (let i = 0; i < BU.I.length; i++) {
        const a = id[BU.I[i]],
          b = id[BU.I[i % 3 === 2 ? i - 2 : i + 1]];
        a !== b && (L.get(a)?.add(b), L.get(b)?.add(a));
      }
      for (let q = 0; q < m_; q++) for (let k = 0; k < 3; k++) Q[q * 3 + k] = P[cnt[q] * 3 + k];
      for (let it = 0; it < 60; it++)
        for (const [q, l] of L)
          for (let k = 0; k < 3; k++) {
            let s = 0;
            for (const b of l) s += Q[b * 3 + k];
            Q[q * 3 + k] = mix(Q[q * 3 + k], s / l.size, w[q]);
          }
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
            R_ = mix(0.53 + 0.2 * s, f > 0 ? 0.45 + 0.3 * s : 0.56 + 0.95 * s, f * f),
            k = r < R_ ? (Mw[q] * (R_ - r)) / r : 0;
          Q[q * 3] += x * k;
          Q[q * 3 + 2] += (z - c) * k;
        };
      for (let q = 0; q < m_; q++) {
        const i = cnt[q],
          X = Math.abs(P[i * 3] - HO[0]),
          y = P[i * 3 + 1] - HO[1],
          z = P[i * 3 + 2] - HO[2],
          c = EAR.k(i) ? 0 : ss(2.84, 2.95, y) * ss(0.3, 0.23, X) * ss(-0.15, 0.02, z) * ss(0.62, 0.5, z);
        for (let k = 0; k < 3; k++) Q[q * 3 + k] = P[i * 3 + k];
        Q[q * 3 + 1] += c * (3.155 - 0.9 * X * X - (z > 0.3 ? 1.9 : 1.15) * (z - 0.3) ** 2 - y);
        Mw[q] = EAR.k(i)
          ? 0
          : ss(2.56, 2.4, y) *
            ss(1.55, 1.85, y) *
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
      for (let i = 0; i < n; i++) if (!EAR.k(i)) for (let k = 0; k < 3; k++) P[i * 3 + k] = Q[id[i] * 3 + k];
    }
    // open the skull where the ears stand on it
    BU.I = BU.I.filter((_, i, A) => {
      const t = i - (i % 3);
      return ![0, 1, 2].every((k) => {
        const j = A[t + k],
          X = Math.abs(P[j * 3] - HO[0]),
          z = P[j * 3 + 2] - HO[2];
        return !EAR.k(j) && P[j * 3 + 1] - HO[1] > EAR.dome(X, z) - 0.25 && EAR.inside(X, z);
      });
    });
    const G = new THREE.BufferGeometry(),
      pa = new Float32Array(P);
    G.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    G.setIndex(new THREE.BufferAttribute(BU.I, 1));
    G.computeVertexNormals();
    const NR = G.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const hx = BU.P[i * 3],
        hy = BU.P[i * 3 + 1],
        hz = BU.P[i * 3 + 2],
        w = sideW(Math.abs(hx), hy, hz);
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
        k = ss(0.255, 0.19, Math.hypot(hx - e.x, hy - e.y));
      if (k > 0) {
        const q = norm([hx * 1.1, 0.12, 0.9]);
        for (let j = 0; j < 3; j++) NR[i * 3 + j] = mix(NR[i * 3 + j], q[j], k);
      }
    }
    const uv = new Float32Array(n * 3);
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
        const [k, s, v] = EAR.K[i - EAR.n0],
          q = Math.sin(Math.PI * s);
        // the ear paints itself from where on it a point lies: inside x = s - 2, back x = s - 4
        uv.set([s - k * -2 - 6, v, 0], i * 3);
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
    // inside: dusty pink, warm and dark in the depth, paler toward the rim where light comes through; fine veins branch over it
    const EARC = `
  float eN(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+vec2(1.),vec2(127.1,311.7))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
  float eV(vec2 p,float w){float n=abs(eN(p)-.5),a=fwidth(p.x)+fwidth(p.y);return smoothstep(w+a*.6,0.,n)*smoothstep(1.2,.3,a);}
  vec3 earC(float x,float v,vec3 c){float b=step(x,-2.5),s=x+(b>.5?4.:2.),q=sin(3.14159*s),wd=mix(1.,.0,smoothstep(.45,1.,v)*.55);vec2 p=vec2((s-.5)*wd*4.,v*4.6);p+=.35*vec2(eN(p*1.7),eN(p*1.7+9.))-.17;
   float vn=eV(p*vec2(1.7,1.1)+3.,.03)*.55*eN(p*1.3+4.)+eV(p*3.7+17.,.05)*.45*eN(p*2.+8.)+eV(p*7.+5.,.07)*.3,rl=exp(-pow((q-.42)/.09,2.))*smoothstep(.25,.6,v)*step(.5,s);
   if(b>.5)return c*mix(1.05,1.18,smoothstep(.0,.4,v))*(1.-vec3(.05,.13,.10)*min(1.,vn*.8+rl)*smoothstep(.2,.6,v)*smoothstep(.0,.3,q));
   float dp=smoothstep(.62,.02,v)*pow(q,.6);vec3 k=mix(vec3(.69,.435,.385),vec3(.36,.155,.145),dp);k*=.94+.14*eN(p*3.);k=mix(k,vec3(.76,.56,.52),smoothstep(.5,.0,q)*.7);k*=1.-vec3(.12,.27,.25)*min(1.,vn*1.3+rl*.8);
   k*=mix(.5,1.,smoothstep(-.2,.12,v));
   return mix(k,vec3(.86,.77,.75),max(smoothstep(.12,.0,q),smoothstep(.34,.04,s)*smoothstep(.55,.1,v)*.75));}
  `;
    const VS =
      SKIN +
      `attribute vec3 col,fuv;varying vec3 N,C,W,F,Q;void main(){mat4 M=skM();Q=position;F=fuv;C=col;vec3 p=(M*vec4(earP(jawP(position)),1.)).xyz,n=normalize(mat3(M)*earR(normal,earN(position)));p+=n*bulge();N=mat3(modelMatrix)*n;vec4 w=modelMatrix*vec4(p,1.);w.y=max(w.y,.012);W=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
    const M = new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.DoubleSide,
      vertexShader: VS,
      fragmentShader:
        LIT +
        SHD +
        EBT +
        EARC +
        `uniform float uJaw;varying vec3 N,C,W,F,Q;void main(){gF=F.z;if(uJaw>.03){vec3 h=Q-vec3(0.,.62,1.55);float ax=abs(h.x),d=h.y-2.272+.30*ax;if(h.z>.55&&ax<.15&&d<.006&&d>-.016)discard;}vec3 v=normalize(cameraPosition-W),n=normalize(N);if(!gl_FrontFacing&&F.z<.6&&dot(n,v)<0.)n=-n;vec3 pc=face(F.xy);pc=mix(vec3(dot(pc,vec3(.3,.6,.1))),pc,.86);vec3 c=mix(C*mix(.92,1.,smoothstep(2.0,2.2,Q.z)*smoothstep(.30,.16,abs(Q.x))),pc,F.z);if(F.x<-.9){c=earC(F.x,F.y,c);}if(uJaw>.03){vec3 h=Q-vec3(0.,.62,1.55);float ax=abs(h.x),d=h.y-2.272+.30*ax;if(h.z<.42&&ax<.13&&h.y>2.13&&h.y<2.4){gl_FragColor=vec4(.035,.008,.009,1.);return;}if(h.z>.45)c=mix(c,vec3(.10,.035,.035),smoothstep(.05,.0,abs(d+.004))*smoothstep(.27,.19,ax)*smoothstep(.03,.3,uJaw));}if(uJaw>.03&&!gl_FrontFacing&&!(Q.y>3.25)){gl_FragColor=vec4(.035,.008,.009,1.);return;}float s=mix(shade(W+n*.10,.012,.17),1.,F.z*.82);{vec2 e=(vec2(F.x*1019.,(1.-F.y)*1359.)-vec2(611.,619.))/60.3;e.y=-e.y;float el=eyl(vec2(.874*e.x+.486*e.y,-.486*e.x+.874*e.y));{float in_=smoothstep(.35,-.75,e.x);c=mix(c,mix(vec3(.30,.235,.235),vec3(.15,.102,.106),in_),smoothstep(1.08,.98,el)*F.z*smoothstep(.80,.90,uLid));c=mix(c,vec3(.075,.045,.044),smoothstep(1.02,.86,el)*F.z*smoothstep(.80,.90,uLid));}}gl_FragColor=vec4(light(c,n,v,groundAO(W,n),s),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    const o = new THREE.Mesh(G, M);
    o.frustumCulled = false;
    o.userData.bust = 1;
    cat.add(o);
    const so = new THREE.Mesh(
      G,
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
      ph = { uv: new Float32Array(N * 4), fw: new Float32Array(N) },
      MP = new Float64Array(N * 5);
    for (let c = 0; c < N; c++) {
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
      if (hy > 2.4 && hz > 0 && !EAR.k(a)) {
        // no hair on slivers of skin folded in where the old ears were
        const [e, f, h] = [a, b, d].map((q) => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]),
          p = [0, 1, 2].map((k) => f[k] - e[k]),
          q = [0, 1, 2].map((k) => h[k] - e[k]),
          c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
        if (dot(c, nn) < 0.5 * Math.hypot(...c) || (X > 0.28 && hz < 0.6 && nn[0] * hx < 0.35 * X)) continue;
      }
      {
        const q = g(thin, 1, 0);
        if (
          q > 0.985 ||
          R() <
            (1 - 0.45 * ss(0.75, 0.35, g(BU.P, 3, 2))) *
              mix(ss(0.25, 0.9, q), ss(0.03, 0.24, q), ss(0.5, 0.1, g(BU.P, 3, 2))) *
              ss(0.66, 0.46, g(BU.P, 3, 2))
        )
          continue;
      }
      const ek = EAR.k(a),
        [es, ev] = ek
          ? [1, 2].map((k) =>
              [a, b, d].reduce((m, q, i) => m + EAR.K[q - EAR.n0][k] * [1 - u - v, u, v][i], 0),
            )
          : [0, 0];
      if (ek > 1 || ev < -0.2 || (ek && ev > -0.1 && Math.abs(es - 0.5) > 0.485)) continue;
      if (ek && (ev < 0.24 || es > 0.5) && Math.abs(es - 0.5) > 0.37)
        nn.splice(
          0,
          3,
          ...norm([Math.sign(hx) * (es < 0.5 ? -0.7 : 0.8), es < 0.5 ? 0.6 : 0, es < 0.5 ? 0.1 : -0.8]),
        );
      // nothing grows from the skull inside the cup
      if (!ek && hy > 2.55 && X > 0.2 && EAR.inside(Math.abs(x), z - HO[2])) continue;
      const sd = Math.sign(hx),
        e = EB[hx < 0 ? 0 : 1],
        ex = ((hx - e.x) * sd) / 0.118,
        ey = (hy - e.y) / 0.118,
        ed = eyl(ex * 0.874 + ey * 0.486, -ex * 0.486 + ey * 0.874);
      if (hz > 0.4 && ed < 1.12) continue;
      const nx = hx,
        ny = hy - 2.375,
        dn = Math.hypot(nx, ny * 1.1, hz - 0.97);
      if (dn < 0.115 && ny > -0.12 && X < 0.05 + 0.6 * (ny + 0.09)) continue;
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
      len = mix(len, 0.36, ss(0.22, -0.12, hz) * ss(3.02, 2.82, hy) * (1 - ear));
      len = mix(len, 0.62, ss(0.25, -0.15, hz) * ss(2.66, 2.3, hy));
      len = mix(len, nn[2] > 0.2 ? 0.03 : 0.04, ear);
      if (hz > 0.4) len *= mix(0.4, 1, ss(1.1, 2.1, ed));
      len = Math.min(len, 0.018 + dn * 0.16);
      {
        const chin = ss(0.17, 0.08, X) * ss(0.62, 0.74, hz) * ss(2.07, 2.13, hy);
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
        if (((X < 0.012 && hy > 2.225 && hy < 2.3) || (Math.abs(d) < 0.01 && X < 0.1)) && R() < 0.75)
          continue;
      }
      // the thick coat back there hides the dents of the skull in its shading too
      const rnd = 0.85 * ss(0.3, 0.05, hz) * ss(3.12, 2.98, hy + 0.3 * Math.max(0, X - 0.2));
      //@EARS fur
      if (ek)
        len =
          ek > 1
            ? 0.03
            : mix(
                mix(0.19, 0.11, ss(-0.1, 0.2, ev + (R() - 0.5) * 0.1)) * (es > 0.5 && ev > 0 ? 0.6 : 1),
                0.05,
                Math.max(ss(0.1, 0.42, ev + (R() - 0.5) * 0.12), ss(0.3, 0.38, Math.abs(es - 0.5))),
              );
      const sb_ = 0.2 * ss(0.3, 0.42, X) * ss(2.35, 2.55, hy),
        bs = ss(0.3 - sb_, -0.05 - sb_, hz) * ss(3.05, 2.82, hy) * (1 - ear),
        cs_ = ss(0.27, 0.4, X) * ss(2.86, 2.7, hy) * ss(0.92, 0.62, hz) * (1 - ear),
        soft = Math.max(bs, cs_);
      len = mix(len, mix(0.18, 0.25, ss(2.95, 2.6, hy)) + 0.06 * ss(2.55, 2.3, hy), bs);
      len = mix(
        len,
        0.1 + 0.05 * ss(2.4, 2.15, hy) + 0.08 * ss(0.62, 0.4, hz) * ss(2.75, 2.5, hy),
        cs_ * (1 - bs),
      );
      const [cb, cr] = cheek(X, hy, hz);
      len = mix(len, 0.095, cb * 0.9 * (1 - fr * 0.6));
      len = mix(len, 0.17, ss(0.35, 0.9, cr) * (1 - bs) * (1 - cq));
      len = mix(len, 0.36, rf);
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
        k0 = (0.1 + 0.5 * len) * (1 - 0.55 * cq) * (1 - 0.4 * ear);
      f = f.map((q, i) => q + no[i] * 0.1 * ss(0.05, 0.2, len) + (R() - 0.5) * 2 * k0);
      const k = dot(f, nn);
      f = norm(f.map((q, i) => q - k * nn[i]));
      // the nape goes on into the ruff: fur there hangs a little
      const rim = 0.4 * ss(2.5, 2.25, hy) * ss(0.4, 0.15, hz);
      // behind the head the fur fans out from between the ears in layered tufts
      {
        const kf = Math.max(bs * ss(2.98, 2.78, hy), cs_ * ss(2.6, 2.35, hy) * 0.75) * (1 - cb),
          fn = bs * ss(2.12, 2.5, hy),
          lx = (m, c) => sd * Math.min(X * m, mix(X * m, c, bs)),
          e = norm([lx(0.6 + 1.7 * fn, 0.75), -1, -0.68 * bs]);
        f = f.map((q, i) => mix(q, e[i], kf));
        const k = dot(f, nn) * (1 - rim) * (1 - 0.7 * rf);
        f = norm(f.map((q, i) => mix(q - k * nn[i], [hx * 0.45, -1, 0.1 * ss(0, 0.4, hz)][i], 0.6 * rf)));
      }
      const Lk = ss(0.12, 0.26, len) * Math.max(bs, cq, 0.8 * cs_) * (1 - cb),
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
          (0.16 + R() * 0.18 + 0.17 * lk) * (1 - 0.35 * cs_ * (1 - bs)) +
          0.12 * nap -
          0.25 * rim +
          0.7 * crn * ss(0.55, 0.35, hz),
        d0 = norm(f.map((q, i) => q + nn[i] * lf + K4.sv[i] * (K4.h - 0.5) * (1.1 + 0.6 * bs) * Lk)),
        d1 = norm(
          f.map(
            (q, i) =>
              q +
              nn[i] *
                (0.03 +
                  0.1 * R() +
                  0.12 * lk * (1 - Lk) +
                  0.1 * nap -
                  0.12 * rim +
                  (K4.h2 - 0.3) * (0.3 + 0.25 * bs) * Lk) +
              K4.sv[i] * (K4.h1 - 0.5 + (K4.h - 0.5) * 1.2) * Lk +
              ((dl[i] - dn2 * nn[i]) * 1.3 * lk * (1 - 0.6 * Lk) + K4.sv[i] * K4.s * 1.25 * Lk) / len,
          ),
        ),
        n = Fr.n,
        wh = (1 - fw * (1 - cq)) * (1 - ear);
      br =
        (0.96 + R() * 0.1) *
        mix(1, 0.92, clamp(Math.sqrt(bd) / 0.115 / 0.75) * lk) *
        (1 - 0.09 * Lk * ss(0.35, 0.95, Math.sqrt(K4.b) / 0.125)) *
        (1 - 0.14 * cr);
      // cheeks are plush: short dense hair in small tufts, each leaning its own way and catching its own light
      const pl = cs_ * (1 - bs) * (1 - cq) * (1 - 0.6 * fw),
        [g5, h5, b5] = pl > 0.02 ? lockAt(x, y, z, 0.07) : [[x, y, z], 0.5, 0];
      {
        const p = cb * (1 - ear) * (1 - fw * 0.35),
          dn_ = -0.42 * nn[1] - 1 * nn[2],
          fb = norm([-dn_ * nn[0], -0.42 - dn_ * nn[1], -1 - dn_ * nn[2]]);
        for (let i = 0; i < 3; i++) {
          d0[i] = mix(d0[i], fb[i] * 0.8 + no[i] * 0.12 + nn[i] * 0.7 + (R() - 0.5) * 0.5, p);
          d1[i] = mix(
            d1[i],
            fb[i] + no[i] * 0.15 + nn[i] * 0.22 + (R() - 0.5) * 0.35 + (i === 1 ? -0.15 : 0),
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
          br *= 1 - pl * (0.12 * clamp(Math.sqrt(b5) / 0.052) + 0.1 * ((h5 * 31.3) % 1) - 0.06);
        }
      }
      const kn = 0.75 * ss(2.26, 2.12, hy) * ss(-0.15, 0.4, hz),
        [u0, v0] = buv(hx, hy, hz),
        T = [0, 1, 2].map((i) => (d0[i] * 0.5 + d1[i] * 0.5) * len),
        [u1, v1] = buv(hx + T[0], hy + T[1], hz + T[2]);
      ph.uv.set([u0, v0, u1 - u0, v1 - v0], n * 4);
      ph.fw[n] = fw * (1 - cq);
      MP.set([a, b, d, u, v], n * 5);
      Fr.add(
        [x, y, z],
        kn > 0
          ? norm([mix(nn[0], hx * 1.2, kn), mix(nn[1], 0.3, kn), mix(nn[2], 1, kn)])
          : rnd > 0
            ? norm(norm([hx, Math.max(0.12, hy - 2.42), hz - 0.4]).map((q, i) => mix(nn[i], q, rnd)))
            : nn,
        d0,
        d1,
        len,
        mix(0.0036, 0.0076, clamp(len / 0.2)) *
          (1 + 0.4 * pl) *
          (1 - 0.45 * cq) *
          mix(0.72, 1, ss(0.13, 0.26, dn)) *
          clamp(Math.sqrt(216000 / COUNT), 1, 1.4) *
          (0.7 + 0.6 * R()) *
          (ek ? mix(1, 0.55, ss(0.1, 0.4, ev)) : 1),
        // soft shade her own shape throws: under the muzzle and jaw, in the whisker crease, beside the bridge of the nose
        clamp(
          1 -
            0.4 * ss(2.25, 2.08, hy) * ss(0.25, 0.5, hz) * (1 - 0.5 * ss(0.2, 0.1, X) * ss(0.6, 0.75, hz)) -
            0.45 *
              Math.exp(-(((Math.hypot((hz - 0.4) / 0.33, (hy - 2.42) / 0.27) - 1.3) / 0.16) ** 2)) *
              ss(0.6, 0.72, hz) *
              ss(2.5, 2.35, hy) *
              ss(0.2, 0.3, X) -
            0.4 * Math.exp(-(((X - 0.115) / 0.04) ** 2) - ((hy - 2.56) / 0.09) ** 2) * ss(0.5, 0.7, hz) -
            // the eye lies deep: shade under the brow and at the inner corner
            0.42 * Math.exp(-(((ed - 1.1) / 0.4) ** 2)) * ss(0.4, 0.6, hz) * ss(0.75, -0.6, ex - 0.35 * ey),
          0.3,
          1,
        ),
        1 - Lk * (0.11 + 0.06 * cq) * K4.pt,
        { si: bsi, sw: bsw, mu: bmu, i: vi },
        [0, 1, 2].map(
          (k) => mix(g(cl, 3, k), [0.9, 0.893, 0.884][k], ek ? mix(1, 0.2, ss(0.02, 0.4, ev)) : wh) * br,
        ),
      );
    }
    const WN = 1426,
      Fw = new Fur(WN, true),
      wh_ = { uv: new Float32Array(WN * 4), fw: new Float32Array(WN) },
      wi = new Uint32Array(WN * 2),
      wm = new Float32Array(WN);
    Fw.fat = 1.7;
    Fw.fine = 1;
    {
      const A = [],
        B = [],
        T = [];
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
        if (k > 1 && s < 0.7 && v < 0.1) B.push(i);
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
            const wt = L_ === A ? [b * 0.93, b * 0.83, b * 0.81] : [b, b * 0.965, b * 0.95];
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
      // long hairs rise from the inner edge and arc over the opening in loose wisps
      hair(A, 270, (s, v, e, g) => [
        [
          s * (mix(0.45, 0.95, ss(0.1, 0.5, v)) + g * 0.22 + u() * 0.4),
          mix(0.95, 0.5, ss(0.1, 0.5, v)) + u() * 0.4,
          0.3 + g * 0.1 + u() * 0.2,
        ],
        [s * (1 + u() * 0.2), mix(0.15, -0.15, v / 0.4) + g * 0.3 + u() * 0.5, -0.35 + u() * 0.3],
        mix(0.74, 0.17, ss(0.05, 0.32, v)) * (0.3 + R() * 0.7),
        0.0008,
      ]);
      hair(B, 170, (s, v, e, g) => [
        [s * (0.35 + g * 0.2 + u() * 0.4), 1, 0.55 + u() * 0.3],
        [s * (0.9 + u() * 0.4), 0.55 + g * 0.3 + u() * 0.5, 0.1 + u() * 0.4],
        0.42 * (0.35 + R() * 0.8),
        0.0005,
      ]);
      // short fur folds over the foot of the inner edge, so the ear grows out of the crown
      hair(D, 170, (s) => [
        [s * (u() * 0.8 - 0.25), 0.55 + u() * 0.4, 0.7],
        [s * (0.1 + u() * 0.9), 0.55 + u() * 0.4, 0.1 + u() * 0.5],
        0.04 + R() * 0.06,
        0.0008,
      ]);
      hair(LP_, 130, (s) => [
        [s * (0.4 + u() * 0.6), 0.9 + u() * 0.4, 0.45 + u() * 0.3],
        [s * (0.9 + u() * 0.5), 0.6 + u() * 0.7, 0.05 + u() * 0.4],
        0.2 * (0.3 + R() * 0.8),
        0.0008,
      ]);
      // a halo of the finest fuzz along the rim, a wisp longer at the tip
      hair(T, 460, (s, v, e) => [
        e < 0.5 ? [-s * 0.6 + u() * 0.4, 0.9, u() * 0.5] : [s + u() * 0.3, 0.45 + u() * 0.3, u() * 0.5],
        [s * (e < 0.5 ? 0.1 : 0.5) + u() * 0.4, 1, u() * 0.4],
        0.005 + R() * R() * 0.02,
        0.0005,
      ]);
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
      Gr.apply(P, bfo, bhw, pa);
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
 vec2 g=mat2(.874,-.486,.486,.874)*p;float a=clamp(g.x/.788,-1.,1.),ar=sqrt(max(0.,1.-a*a)),up=min(ar*.634,ar*mix(-.30,.634,uOpen)-(a*1.85-.44)*ar*uOpen*(1.-uOpen)),lo=-ar*(mix(.36,.634,uOpen)-.42*uOpen*(1.-uOpen));
 float ins=min(up-g.y,g.y-lo);float duct=.058-length((p-vec2(-.70,-.52))*vec2(1.25,.72));if(uOpen>.4)ins=max(ins,duct);else duct=-1.;

 if(uPhoto>.5){float lm=0.;float el=eyl(g);float ea=smoothstep(0.,1.,(1.045-el)/fwidth(el)+.5);if(ea<.02)discard;
  vec2 q=L.xy-uLook*.35*smoothstep(1.05,.55,el);q.x*=uSd;vec3 ph=texture2D(uIris,q*.5+.5).rgb;
  {vec2 o_=q-vec2(.01,.09);float rr_=length(o_),an_=atan(o_.y,o_.x);ph*=1.+.20*(ns(an_*24.)*.5+ns(an_*57.+rr_*5.)*.5-.5)*smoothstep(.22,.42,rr_)*smoothstep(.80,.55,rr_);}
  ph*=1.42*mix(1.,.86+.34*ns(atan(q.y,q.x)*7.+3.),smoothstep(.55,.70,el)*smoothstep(.95,.80,el)*smoothstep(.2,-.3,q.y)); // the gold ring is uneven, like petals
    ph*=mix(vec3(1.),vec3(.36,.24,.18),smoothstep(.86,1.0,el)*.85); // brown limbal ring
  {vec2 pp=(q-vec2(-.005,.10));float w_=.268*mix(1.,1.70,uDil),h_=mix(.395,.46,uDil),t_=clamp(pp.y/h_,-1.,1.),hw=w_*mix(t_<0.?pow(max(0.,1.-pow(-t_,1.9)),.85):sqrt(1.-t_*t_),sqrt(1.-t_*t_),uDil),e_=(abs(pp.x)-hw)*.9;e_=max(e_,(abs(pp.y)-h_)*.9); // a pear: round on top, pointed below
     ph=mix(ph,ph*vec3(.62,.76,.70),smoothstep(.20,.0,e_)*.8);ph=mix(ph,mix(vec3(.010,.011,.013),vec3(.030,.034,.042),smoothstep(-.25,.4,pp.y)),smoothstep(.018,-.018,e_));}
  // the upper lid throws a soft shade, deepest right under its edge
  {float dl=ar*.655-g.y;ph*=mix(.26,1.,smoothstep(-.02,.50,dl));ph*=mix(.72,1.,smoothstep(0.,.07,1.045-el));}
  {vec3 rr=reflect(-v,n);vec3 wd=normalize(vec3(.04,.48,.88));vec3 wx=normalize(cross(vec3(0.,1.,0.),wd)),wy=cross(wd,wx);float wk=max(dot(rr,wd),.05);vec2 wq=vec2(dot(rr,wx),dot(rr,wy))/wk/vec2(.05,.15);float gl=(exp(-pow(dot(wq,wq),3.))*.5+exp(-dot(wq,wq)*.09)*.028)*step(0.,dot(rr,wd));float sk=smoothstep(.05,.75,rr.y)*.020;ph+=vec3(.92,.96,1.)*(gl+sk)*smoothstep(1.,.86,el)+vec3(1.)*pow(1.-max(0.,dot(n,v)),5.)*.12*smoothstep(1.,.85,el);
   float te=smoothstep(.10,.03,abs(el-.965))*smoothstep(-.25,-.55,g.y);ph+=te*.05*ns(a*22.);}
    ph*=mix(.45,1.,smoothstep(.0,.55,normalize(E).z)); // seen from the side the iris goes dark
    // liner: hair thin, darkest at the inner corner
  ph=mix(ph,mix(mix(vec3(.15,.095,.09),vec3(.060,.034,.030),smoothstep(-.35,.3,g.y)),vec3(.022,.012,.011),smoothstep(.2,-.7,p.x)),smoothstep(.965,1.012,el));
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
    e.rotation.set(-0.04, sd * 0.17, 0, 'YXZ');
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
      color: 0xe9e5de,
      roughness: 0.35,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.6,
    });
    wm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, whU);
      s.vertexShader =
        'uniform vec3 uWh;uniform float uPx;varying float vWa;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          'vec3 transformed=position+normal*0.;{float r0=.0018*(1.-.93*uv.x),px=-(modelViewMatrix*vec4(position,1.)).z*uPx/projectionMatrix[1][1];transformed+=normal*max(0.,px-r0);vWa=clamp(r0/px*1.1,.24,1.)*(1.-smoothstep(.55,1.,uv.x)*.85);}transformed+=uWh*uv.x*uv.x;{float wy=(modelMatrix*vec4(transformed,1.)).y;transformed+=(vec3(0.,max(0.,.015-wy),0.)*mat3(modelMatrix));}',
        );
      s.fragmentShader =
        'varying float vWa;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.a*=vWa;',
        );
    };
    const whisk = (p, d, L, sag, r, b = 0) => {
      const a = new V(...p),
        D = new V(...d).normalize(),
        c = new THREE.QuadraticBezierCurve3(
          a,
          a
            .clone()
            .addScaledVector(D, L * 0.55)
            .add(new V(0, b, 0)),
          a
            .clone()
            .addScaledVector(D, L)
            .add(new V(0, -sag, -L * 0.18)),
        );
      const G = new THREE.TubeGeometry(c, 30, r, 5),
        P = G.attributes.position;
      for (let i = 0; i <= 30; i++) {
        const o = c.getPointAt(i / 30),
          k = 1 - (0.93 * i) / 30;
        for (let j = 0; j <= 5; j++) {
          const n = i * 6 + j;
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
            dr = R() < 0.22 ? 0.35 : 0;
          whisk(
            [sd * (0.135 + k * 0.04), 2.375 - r * 0.026, 0.958 - k * 0.057],
            [sd * (1 - dr * 0.9 + R() * 0.2), 0.1 - r * 0.24 - dr + (R() - 0.5) * 0.2, 0.46 - k * 0.17],
            (0.5 + k * 0.13) * (0.55 + u * 0.75),
            0.05 + r * 0.03 + u * 0.26,
            0.0018,
            0.015 + R() * 0.05,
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

  // inside her mouth, only seen when she yawns
  const mouth = (() => {
    const g = new THREE.Group(),
      jaw = new THREE.Group();
    g.visible = false;
    H.add(g);
    g.add(jaw);
    jaw.position.set(0, 2.33, 0.4);
    const M = (c, ro, s) =>
      new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: ro,
        side: s || THREE.FrontSide,
        envMapIntensity: 0.7,
      });
    const pk = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { uKC: U.uKC },
        vertexShader:
          'varying vec3 P;void main(){P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'uniform vec3 uKC;varying vec3 P;void main(){if(P.y<-.35&&(P.z>-.55||P.y<-.50))discard;float f=smoothstep(-1.,.75,P.z);vec3 c=mix(vec3(.05,.008,.010),vec3(.50,.17,.17),f)*(1.+.10*sin(P.z*34.)*step(.2,P.y));gl_FragColor=vec4(c*uKC,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      }),
    );
    g.add(pk);
    const to = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), M(0xb4545f, 0.38));
    jaw.add(to);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), M(0x7d2f36, 0.5, THREE.BackSide));
    fl.position.set(-0.007, -0.062, 0.25);
    fl.scale.set(0.2, 0.075, 0.235);
    jaw.add(fl);
    const tp = to.geometry.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const X = tp.getX(i),
        Z = tp.getZ(i);
      tp.setX(i, X * (1 - 0.22 * Math.max(0, Z)));
      tp.setY(i, tp.getY(i) + 1.1 * X * X - 0.9 * Math.exp(-X * X * 40) * (tp.getY(i) > 0 ? 1 : 0));
    }
    to.geometry.computeVertexNormals();
    const tm = M(0xf6efdf, 0.25);
    const cone = (p, x, y, z, l, r, up) => {
      const o = new THREE.Mesh(new THREE.ConeGeometry(r, l, 10), tm);
      o.position.set(x, y + (up ? l / 2 : -l / 2), z);
      if (!up) o.rotation.x = Math.PI;
      p.add(o);
    };
    for (const s of [-1, 1]) {
      cone(g, s * 0.062, 2.262, 0.845, 0.085, 0.013, 0);
      cone(jaw, s * 0.047 - 0.007, -0.085, 0.43, 0.062, 0.011, 1);
      for (let k = 0; k < 3; k++) {
        cone(g, s * (0.01 + k * 0.016) - 0.007, 2.268, 0.875 - k * 0.004, 0.018, 0.007, 0);
        cone(jaw, s * (0.007 + k * 0.012) - 0.007, -0.082, 0.452 - k * 0.003, 0.014, 0.006, 1);
      }
      for (let k = 0; k < 2; k++) cone(jaw, s * (0.085 + k * 0.012), -0.085, 0.3 - k * 0.09, 0.035, 0.02, 1);
    }
    g.traverse((o) => (o.userData.wh = 1));
    return {
      set(j, tg) {
        g.visible = j > 0.03 || tg > 0.03;
        if (!g.visible) return;
        jaw.rotation.x = j * 0.6;
        pk.position.set(-0.007, 2.268 - 0.085 * j, 0.58);
        pk.scale.set(0.225, 0.02 + 0.165 * j, 0.3);
        const l = tg > 0.03 && j < 0.1;
        to.position.set(-0.007, l ? -0.1 : -0.07, l ? 0.4 + 0.12 * tg : 0.3);
        to.scale.set(l ? 0.045 : 0.085, l ? 0.012 : 0.018, l ? 0.155 : 0.215);
        to.rotation.x = l ? 0.35 : -0.12 * j;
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
        .add(new V(RT.x, 0, RT.z))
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
  ];
  let lastOut = null,
    lastAct = null,
    off = null,
    offT = 0;
  const ease = (P, dt) => {
    P.tup = P.tup || 0;
    const A = life.act;
    if (A !== lastAct && lastOut) {
      off = {};
      for (const k of KEYS) {
        const a = lastOut[k],
          b = P[k];
        off[k] = Array.isArray(b) ? b.map((v, i) => a[i] - v) : a - b;
      }
      offT = 0;
    }
    lastAct = A;
    if (off) {
      offT += dt;
      const u = 1 - ss(0, 0.75, offT);
      if (u <= 0) off = null;
      else
        for (const k of KEYS)
          P[k] = Array.isArray(P[k]) ? P[k].map((v, i) => v + off[k][i] * u) : P[k] + off[k] * u;
    }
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
      }
      const wg = q && q.k > 0 ? 16 : 7,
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
    feet: feetC,
    root: feetC.root,
    st,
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
      life.bat = { t: 0, s: k, hit: 1, pull: 1 };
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
  let clock = 0,
    blink = 2.5,
    twitch = 4,
    tw = 0,
    yaw = 0,
    pitch = 0;
  // eye: where the viewer is, ptr: the pointer in -1..1 (she follows both with her gaze)
  function step(dt, eye, ptr) {
    clock += dt;
    const t = clock;
    U.uT.value = t;
    if (st.k < 1) st.k = Math.min(1, st.k + dt / (reduce ? 0.01 : st.d));
    if (
      st.q.length &&
      (st.k === 1 ||
        (st.name === 'stand' &&
          st.k > 0.66 &&
          st.q[0][0] === 'walk' &&
          st.src !== 'walk' &&
          FT.every((f) => !feetC.s[f].sw)))
    ) {
      const [n, d] = st.q.shift();
      setPose(n, d);
    }
    const e = ss(0, 1, st.k),
      sg = st.from && stageOf(st.src, st.name);
    const P =
      st.from && st.k < 1 ? (sg ? staged(st.from, st.to, st.k, sg) : lerpP(st.from, st.to, e)) : clone(st.to);
    st.cur = clone(P);
    const wt = st.name === 'walk' ? 1 : 0;
    st.walk += (wt - st.walk) * (1 - Math.exp(-dt * (wt ? 3.4 : 3)));
    if (st.walk < 0.004) st.walk = wt ? 0.005 : 0;
    const rate =
      1.17 * mix(0.68, 1, ss(0.1, 0.95, life.sp || 0)) * (1 + 0.4 * Math.min(1, Math.abs(RT.yr || 0)));
    st.ph = (st.ph + dt * rate * (wt || st.walk)) % 1;
    const calm = reduce || layerName !== 'coat';
    life.toy = toy;
    life.gait = 2.7 * Gr.G.L;
    const rx = RT.x,
      rz = RT.z,
      ry = RT.yaw;
    life.update(dt, { pet: petting > 0, calm });
    petting = Math.max(0, petting - dt);
    if (!st.q.length || st.k < 1) {
    }
    {
      const w0 = life.overlay(P, t, { dt, br: PH.br, hit: hitL, toyL: toy ? toL(toy) : null });
      ease(P, dt);
      grip(w0, dt);
    }
    feetC.update(dt, st.name, st.ph, rate, st.name === 'walk', st.src === 'sleep' && st.k < 1);
    Object.assign(RT, { x: life.root.x, y: life.root.y, z: life.root.z, yaw: life.root.yaw });
    tailYr += (-(RT.yaw - ry) / Math.max(dt, 0.001) - tailYr) * (1 - Math.exp(-dt * 4));
    const hp = wp[ID.head],
      lt = toy || eye,
      ca = wrap(Math.atan2(lt.x - hp.x, lt.z - hp.z) - RT.yaw - P.cu * 0.8),
      seen = ss(2.4, 1.6, Math.abs(ca));
    const ty = clamp(ca + (toy ? 0 : ptr.x * 0.3), -0.8, 0.8) * seen * (st.walk > 0.3 ? 0.45 : 0.8),
      tp =
        -clamp(
          Math.atan2(lt.y - hp.y - 0.3, Math.hypot(lt.x - hp.x, lt.z - hp.z)) + (toy ? 0 : ptr.y * 0.15),
          toy ? -0.75 : -0.3,
          0.45,
        ) *
        seen *
        0.7;
    const k = 1 - Math.exp(-dt * (toy ? 4.5 : 2.4));
    yaw += (ty - yaw) * k;
    pitch += (tp - pitch) * k;
    PH.h = Math.min(dt, 0.033);
    solve(P, t, { y: yaw, p: pitch, r: Math.sin(t * 0.5) * 0.02 - yaw * 0.08 });
    if (t > blink + 0.32) blink = t + 2.6 + R() * 4;
    const bl = t > blink ? Math.sin(clamp((t - blink) / 0.32) * Math.PI) : 0,
      b = t - boop,
      slow = b < 2.6 ? ss(0, 0.7, b) * (1 - ss(1.6, 2.6, b)) : 0;
    for (const u of eyeU) {
      u.uOpen.value = Math.min(P.ey, 1 - Math.max(bl, slow));
      u.uDil.value +=
        (Math.max(P.dil || 0, 0.22) + U.uEve.value * 0.35 - u.uDil.value) * (1 - Math.exp(-dt * 6));
      u.uLook.value.set(
        clamp((ca - yaw) * 0.3 - u.uSd.value * 0.02, -0.2, 0.2) * seen,
        clamp(ptr.y * 0.06, -0.1, 0.1),
      );
      u.uPupil.value = 0.42 + 0.05 * Math.sin(t * 0.6);
    }
    if (t > twitch) {
      tw = t;
      twitch = t + 3 + R() * 5;
    }
    physics(P, dt);
    const EX = PH.ear[0][0],
      EY = PH.ear[0][1];
    for (const sd of [-1, 1]) {
      const er = P.er,
        f =
          t - tw < 0.45 && (Math.floor(tw * 10) % 2 ? 1 : -1) === sd
            ? Math.sin(((t - tw) / 0.45) * Math.PI * 3) * (1 - (t - tw) / 0.45) * 0.16
            : 0,
        lz =
          0.62 *
          ss(0.62, 0.97, Math.sin(t * 0.31 + (sd > 0 ? 0 : 2.4))) *
          clamp(P.ey) *
          (1 - clamp(Math.abs(P.er) * 2)),
        ex = -slow * 0.12 - er * 0.3 + EX,
        ey = f + lz + slow * 0.15 + er * 0.42;
      sd > 0
        ? ((U.uEar.value.x = ex), (U.uEar.value.y = ey + EY))
        : ((U.uEar.value.z = ex), (U.uEar.value.w = -ey + EY));
    }
    U.uJaw.value = P.jw;
    U.uLid.value = eyeU[0].uOpen.value;
    mouth.set(P.jw, P.tg || 0);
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
      sc.position.set(KEY[0] * 8 + RT.x, KEY[1] * 8 + 1.4, KEY[2] * 8 - 0.6 + RT.z);
      sc.updateMatrixWorld();
      U.uSM.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
    }
    purr.set(Math.max(life.love, st.name === 'knead' ? 0.6 : 0, st.name === 'sleep' ? 0.18 : 0), t);
    U.uPet.value.w += ((petting > 0 ? 1 : 0) - U.uPet.value.w) * (1 - Math.exp(-dt * 7));
    BL.forEach((n, i) => {
      const p = wp[ID[n]],
        o = U.uBl.value[i];
      o.set(p.x, Math.max(p.y, 0.08), p.z, o.w);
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
    /** Draw her into the shadow map. Call once per frame, before the scene. */
    renderShadow(renderer) {
      renderer.setRenderTarget(sh);
      renderer.clear();
      renderer.render(shScene, sc);
      renderer.setRenderTarget(null);
    },
    act(n) {
      if (n === 'walk') {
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
      if (p && !['sit', 'crouch', 'stand'].includes(st.name))
        life.plan([st.name === 'sleep' ? 'sit' : 'crouch'], 1);
    },
    set onBat(f) {
      life.onBat = f;
    },
    setLight(key, ambient) {
      U.uKC.value.set(...key);
      U.uAC.value.set(...ambient);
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

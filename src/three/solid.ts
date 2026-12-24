/**
 * Furniture out of formulas: every prop in the playroom is a handful of curved
 * sheets, so one small function draws them all into one mesh (one draw call),
 * and one shader knows velvet from gold from cardboard.
 */
import * as THREE from 'three';
import type { Picha } from './picha/picha';

/** what a surface is made of; the numbers are read by the shader below */
export const STUFF = { matt: 0, velvet: 1, gold: 2, rope: 3, card: 4, yarn: 5, wicker: 6 } as const;
type Stuff = keyof typeof STUFF;
type P3 = [number, number, number];
type Sheet = (u: number, v: number) => P3;
/** sRGB hex, or a hex per place on the sheet */
type Paint = string | ((u: number, v: number) => string);

const TAU = Math.PI * 2;
export const tau = TAU;

/** Collects sheets; `at` moves and turns whatever is added next. */
export class Workshop {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private tag: number[] = [];
  private idx: number[] = [];
  private place = { x: 0, y: 0, z: 0, yaw: 0, prop: 0 };

  at(x: number, z: number, yaw: number, prop: number, y = 0) {
    this.place = { x, y, z, yaw, prop };
    return this;
  }

  /** f(u,v) over the unit square, u to the right and v up when seen from outside */
  sheet(nu: number, nv: number, f: Sheet, paint: Paint, stuff: Stuff) {
    const { x, y, z, yaw, prop } = this.place;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const base = this.pos.length / 3;
    const tint = new THREE.Color();
    const e = 1e-3;
    const fixed = typeof paint === 'string';
    if (fixed) tint.set(paint as string);
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const p = f(u, v);
        // the normal is measured a little inside the sheet, where poles and rims still have one
        const a = f(Math.min(1, u + e), Math.min(1 - e, Math.max(e, v)));
        const b = f(Math.max(0, u - e), Math.min(1 - e, Math.max(e, v)));
        const g = f(u, Math.min(1, Math.max(e, v) + e));
        const h = f(u, Math.max(0, Math.min(1 - e, v) - e));
        const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const dv = [g[0] - h[0], g[1] - h[1], g[2] - h[2]];
        const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        this.pos.push(x + p[0] * c + p[2] * s, y + p[1], z + p[2] * c - p[0] * s);
        this.nor.push((n[0] * c + n[2] * s) / l, n[1] / l, (n[2] * c - n[0] * s) / l);
        if (!fixed) tint.set((paint as (u: number, v: number) => string)(u, v));
        this.col.push(tint.r, tint.g, tint.b);
        this.tag.push(STUFF[stuff], prop);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = base + j * (nu + 1) + i;
        this.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
    return this;
  }

  /** turned on a lathe: [radius, height] from the bottom up */
  turned(profile: [number, number][], paint: Paint, stuff: Stuff, round = 40, o: P3 = [0, 0, 0], ripple = (_: number) => 1) {
    const n = profile.length - 1;
    return this.sheet(
      round,
      n * 3,
      (u, v) => {
        const [r, y] = spline(profile, v);
        const q = r * ripple(u);
        return [o[0] + Math.sin(u * TAU) * q, o[1] + y, o[2] + Math.cos(u * TAU) * q];
      },
      paint,
      stuff,
    );
  }

  ball(r: number, o: P3, paint: Paint, stuff: Stuff, n = 14) {
    return this.sheet(
      n * 2,
      n,
      (u, v) => {
        const b = (v - 0.5) * Math.PI;
        return [
          o[0] + r * Math.cos(b) * Math.sin(u * TAU),
          o[1] + r * Math.sin(b),
          o[2] + r * Math.cos(b) * Math.cos(u * TAU),
        ];
      },
      paint,
      stuff,
    );
  }

  /** a cord of radius r along a path */
  cord(path: (t: number) => P3, r: number, n: number, paint: Paint, stuff: Stuff) {
    return this.sheet(
      7,
      n,
      (u, v) => {
        const a = path(Math.max(0, v - 0.004));
        const b = path(Math.min(1, v + 0.004));
        const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        const s = new THREE.Vector3(0.31, 0.27, 0.91).cross(t).normalize();
        const w = t.clone().cross(s);
        const p = path(v);
        const c = Math.cos(u * TAU) * r;
        const d = Math.sin(u * TAU) * r;
        return [p[0] + s.x * c + w.x * d, p[1] + s.y * c + w.y * d, p[2] + s.z * c + w.z * d];
      },
      paint,
      stuff,
    );
  }

  /** a flat panel: corner, then its two edges */
  panel(o: P3, a: P3, b: P3, paint: Paint, stuff: Stuff, n = 1) {
    return this.sheet(
      n,
      n,
      (u, v) => [o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + a[2] * u + b[2] * v],
      paint,
      stuff,
    );
  }

  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('tag', new THREE.Float32BufferAttribute(this.tag, 2));
    g.setIndex(this.idx);
    return g;
  }
}

/** through the points, rounded (Catmull-Rom) */
function spline(p: [number, number][], v: number): [number, number] {
  const n = p.length - 1;
  const i = Math.min(n - 1, Math.floor(v * n));
  const t = v * n - i;
  const at = (k: number) => p[Math.max(0, Math.min(n, k))];
  const mix = (k: 0 | 1) => {
    const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
  return [Math.max(0, mix(0)), mix(1)];
}

export const NOISE = `
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
`;

/** props 0 to 4 are the furniture (LAYOUT in room.ts), 5 the toys; the throne's cushion and back move and fade by themselves */
export const CUSHION = 6;
export const SHELL = 7;
export const PROPS = 8;
/** Lit the way she is lit, so the two belong to one photograph. */
export function solidMaterial(picha: Picha, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uKey: picha.uniforms.uKey, uKC: picha.uniforms.uKC, uAC: picha.uniforms.uAC, uSh: picha.uniforms.uSh, uSM: picha.uniforms.uSM, uUn: picha.uniforms.uUn, uGY: picha.uniforms.uGY, uBl: picha.contacts, ...uniforms },
    vertexShader: `attribute vec3 color;attribute vec2 tag;varying vec3 W,N,C,L;varying float S,F;uniform float uFade[${PROPS}];uniform vec3 uDent;uniform vec2 uLean;
void main(){L=position;C=color;S=tag.x;int id=int(tag.y+.5);F=uFade[id];W=(modelMatrix*vec4(position,1.)).xyz;
 if(id==${CUSHION}){vec2 e=W.xz-uDent.xy;W.y-=uDent.z*exp(-dot(e,e)/2.6)*smoothstep(1.35,1.7,position.y);}
 if(id==1)W.xz+=uLean*position.y*position.y;
 N=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);}`,
    fragmentShader: `${picha.shadowGLSL}
uniform vec3 uKey,uKC,uAC,uGlow;uniform float uNight,uOn;uniform vec4 uBl[${picha.contacts.value.length}];varying vec3 W,N,C,L;varying float S,F;${NOISE}
void main(){if(F<.99&&hh(floor(gl_FragCoord.xy))>F-.02)discard;
 vec3 n=normalize(N),v=normalize(cameraPosition-W);if(!gl_FrontFacing)n=-n;vec3 c=C;float ao=mix(.62,1.,smoothstep(-.1,1.1,W.y)),sheen=0.,k=0.;int s=int(S+.5);
 float px=length(fwidth(L))*1.2;
 if(s==1){float f=pow(1.-max(0.,dot(n,v)),2.2);sheen=.55*f;c*=.93+.14*nn(L.xy*17.+L.z*13.);}
 if(s==3){float q=L.y*13.+atan(L.x,L.z)*.159;float r=abs(fract(q)-.5)*2.,a=1.-smoothstep(.03,.12,px);n=normalize(n+vec3(0.,(fract(q)-.5)*1.5*a,0.));c*=mix(.8,mix(.55,1.08,sqrt(1.-r*r)),a)*(.9+.2*nn(vec2(q*3.,atan(L.x,L.z)*9.)));}
 if(s==4)c*=.95+.05*sin((L.x+L.z)*26.)*(1.-smoothstep(.02,.08,px))+.05*nn(L.xy*3.+L.z);
 if(s==5){vec3 p=normalize(L);float b=floor(hh(floor(p.xy*1.6+3.)+floor(p.z*1.6))*3.);vec3 ax=b<1.?vec3(.8,.6,0.):b<2.?vec3(-.5,.3,.81):vec3(.1,-.75,.65);float q=dot(p,ax)*11.,r=abs(fract(q)-.5)*2.,a=1.-smoothstep(.02,.08,px);c*=mix(.86,mix(.6,1.1,sqrt(1.-r*r)),a);n=normalize(n+ax*(fract(q)-.5)*.9*a);sheen=.18*pow(1.-max(0.,dot(n,v)),2.);}
 if(s==6){float q=atan(L.x,L.z)*7.,r=L.y*5.5;float o=mod(floor(r),2.)*3.1416,a=1.-smoothstep(.05,.2,px);float w=sin(q+o);c*=mix(.85,.7+.4*sqrt(abs(sin(fract(r)*3.1416)))*(.75+.25*w),a);}
 float d=clamp((dot(n,uKey)+.35)/1.35,0.,1.);
 vec3 lit=vec3(1.,.965,.92)*.74*d*uKC+mix(vec3(.445,.433,.415),vec3(.595,.585,.57),n.y*.5+.5)*mix(.55,1.,ao)*uAC;
 vec3 o=c*lit;
 if(s==2){vec3 r=reflect(-v,n);float e=smoothstep(-.2,.9,r.y)*.6+.5*smoothstep(.75,1.,dot(r,uKey))+.16*sin(r.x*5.+r.y*7.);o=c*(.35+.95*e)*(uKC*.6+uAC*.4)+vec3(1.,.9,.7)*uKC*pow(max(0.,dot(r,uKey)),24.)*.7;}
 o+=sheen*mix(C,vec3(1.,.86,.9),.45)*lit*.8;
 o+=C*uGlow*max(0.,.55-.25*n.y)*ao;
 // her shadow, and the dark where she touches
 if(uOn>.5&&s!=2){float q=1.;for(int i=0;i<${picha.contacts.value.length};i++){vec3 e=uBl[i].xyz-W;float r=uBl[i].w,l=dot(e,e)+.004;q*=1.-.6*clamp(max(dot(e,n),0.)*r*r/(l*sqrt(l))*1.2,0.,1.);}
  q=mix(.35,1.,q);vec3 h=abs((uSM*vec4(W,1.)).xyz);if(max(h.x,max(h.y,h.z))<1.)q*=mix(1.,mix(.5,1.,(shade(W+n*.03,.004,.014)+shade(W+n*.03,.004,.034))*.5),smoothstep(-.1,.3,dot(n,uKey)));
  o*=mix(vec3(.42,.16,.24),vec3(1.),q);}
 gl_FragColor=vec4(o*mix(.72,1.,ao)*mix(1.,.66,uNight),1.);
#include <colorspace_fragment>
}`,
  });
}

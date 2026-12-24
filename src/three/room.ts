/**
 * Her playroom: a round drawing room with arched windows, a parquet floor, her
 * rug and a few things that are hers. Everything is a formula; nothing is
 * downloaded. Three draw calls: the wall, the floor, and all furniture in one.
 *
 * The camera can stand outside the wall and still look in: only the inside of
 * the wall is drawn. Anything that would stand between the viewer and her fades.
 */
import * as THREE from 'three';
import type { Picha } from './picha/picha';
import { CUSHION, NOISE, PROPS, SHELL, Workshop, solidMaterial, tau } from './solid';

/** the rug: centre and radius; the floorboards lie this much lower */
export const RUG = { x: 0, z: 0.5, r: 7.4, up: 0.1 };
const WALL = 22;
/** she may stand anywhere within this of the middle: the rest of the way to the wall is for her nose and her tail */
export const YARD = 17;

export type PropName = 'throne' | 'post' | 'box' | 'basket' | 'bowls';
interface Prop {
  name: PropName;
  x: number;
  z: number;
  yaw: number;
  /** footprint and height, for shadows, taps and getting out of the way */
  r: number;
  h: number;
}
// Laid out as the visitor first sees it: `deep` is away from the camera behind her, `side` is to the right.
// The middle is left open for her to run in: nothing stands closer than 12.
const put = (name: PropName, deep: number, side: number, r: number, h: number, turn = 0): Prop => {
  const x = -0.507 * deep + 0.862 * side;
  const z = -0.862 * deep - 0.507 * side + RUG.z;
  return { name, x, z, yaw: Math.atan2(-x, RUG.z - z) + turn, r, h };
};
const LAYOUT: Prop[] = [
  put('throne', 15.4, -4.1, 2.5, 5, 0.04),
  put('post', 14.2, 4.7, 1.45, 7),
  put('box', 8.6, 12.6, 1.9, 2.4, 0.5),
  put('basket', 7.4, -12.4, 1.2, 1.5),
  put('bowls', -13.4, -6.2, 1.3, 0.5),
];

// ---- what she can stand on. Heights are world heights; the mesh and her paws read the same formulas.
/** the throne's cushion: half its width and depth, the height of its seam, and how far it swells */
const SEAT = { w: 1.95, d: 1.9, y: 1.5, puff: 0.36 };
/** the scratching post: rope radius, its foot (radius, height), and where she stands to use it (from the post, as an angle) */
const POST = { r: 0.42, foot: 1.4, top: 0.1, side: Math.atan2(0.507, 0.862) + 0.35 };
const ROUND = 2 / 0.55;
/** 0 in the middle of the cushion, 1 on its seam */
const seatEdge = (x: number, z: number) =>
  (Math.abs(x / SEAT.w) ** ROUND + Math.abs(z / SEAT.d) ** ROUND) ** (1 / ROUND);
const seatTop = (k: number) => SEAT.y + SEAT.puff * Math.sqrt(Math.max(0, 1 - k ** 5)) * (1.03 - 0.06 * k * k);
/** her weight on the cushion: how much it gives at a distance from her middle (the shader has the same line) */
const give = (d2: number) => Math.exp(-d2 / 2.6);

export interface RoomTheme {
  top: string;
  low: string;
  halo: string;
  rug: string;
  weave: string;
  trim: string;
  shadow: string;
  wood: string;
  /** outside the windows: overhead, at the horizon, the hills */
  sky: string;
  dusk: string;
  hill: string;
  /** what falls through the window onto the floor, and how strong */
  beam: [number, number, number];
  /** warm light from the sconces */
  glow: [number, number, number];
  night: number;
  /** the light on the furniture: straight from the window, and from everywhere else */
  key: [number, number, number];
  ambient: [number, number, number];
}

function furnish() {
  const w = new Workshop();
  const rose = '#c4577f';
  const deep = '#a83e68';
  const cream = '#f6e3dc';
  const gold = '#e2a64a';
  const [throne, post, box, basket, bowls] = LAYOUT;

  // ---- the throne: a scallop-shell seat, too grand for the job. Wide enough for her to turn round and lie down on.
  w.at(throne.x, throne.z, throne.yaw, 0);
  const ribs = (u: number) => 1 + 0.022 * Math.abs(Math.sin(u * Math.PI * 20)) ** 0.7;
  w.turned([[1.66, 0.3], [1.94, 0.4], [2.06, 0.74], [1.98, 1.1], [1.7, 1.28], [0, 1.32]], deep, 'velvet', 112, [0, 0, 0], ribs);
  w.turned([[1.68, 0.16], [1.84, 0.2], [1.86, 0.3], [1.7, 0.36]], gold, 'gold', 56);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * (tau / 6);
    w.turned([[0.1, -0.1], [0.14, 0], [0.1, 0.08], [0.18, 0.2]], gold, 'gold', 12, [Math.sin(a) * 1.55, 0, Math.cos(a) * 1.55]);
  }
  w.at(throne.x, throne.z, throne.yaw, SHELL);
  const shell = (u: number, v: number, thick: number): [number, number, number] => {
    const a = Math.PI * (1.08 * (1 - u) - 0.04);
    const rib = Math.abs(Math.sin(u * Math.PI * 7)) ** 0.6;
    const q = v * (1 + 0.05 * rib);
    const x = Math.cos(a) * 2.55 * q;
    return [x, 1.0 + Math.sin(a) * 3.75 * q, -2.32 - 0.75 * v + 0.12 * x * x + thick * (0.16 + 0.22 * rib * Math.sqrt(v) * (1.15 - v * 0.55))];
  };
  w.sheet(84, 10, (u, v) => shell(u, v, 1), (_, v) => (v > 0.95 ? '#d98aa6' : rose), 'velvet');
  w.sheet(84, 3, (u, v) => { const p = shell(1 - u, v, 0); p[2] -= 0.14; return p; }, deep, 'velvet');
  w.sheet(84, 2, (u, v) => { const p = shell(u, 1, 1); p[2] += (-0.55 * v); return p; }, rose, 'velvet');
  w.cord((t) => { const p = shell(t, 1.012, 1); p[2] -= 0.02; return p; }, 0.06, 90, gold, 'gold');
  for (const [a, r] of [[0, 0.2], [-0.34, 0.13], [0.34, 0.13]]) w.ball(r, [a * 1.6, 5.02 - Math.abs(a) * 0.5, -2.98], gold, 'gold', 8);
  // the cushion on it
  w.at(throne.x, throne.z, throne.yaw, CUSHION);
  const sq = (x: number, k: number) => Math.sign(x) * Math.abs(x) ** k;
  const pillow = (u: number, b: number): [number, number, number] => {
    const k = Math.max(0, Math.cos(b) - 0.0032) ** 0.4;
    const top = seatTop(k);
    return [sq(Math.sin(u * tau), 0.55) * SEAT.w * k, b > 0 ? top : 2 * SEAT.y - top, sq(Math.cos(u * tau), 0.55) * SEAT.d * k];
  };
  w.sheet(72, 22, (u, v) => pillow(u, (v - 0.5) * Math.PI * 0.998), cream, 'velvet');
  w.cord((t) => pillow(t, 0), 0.04, 80, gold, 'gold');
  for (const x of [1, -1])
    w.turned([[0.02, -0.52], [0.13, -0.46], [0.07, -0.16], [0.09, -0.06], [0, 0]], gold, 'gold', 10, [x * SEAT.w, SEAT.y, SEAT.d]);

  // ---- the scratching post, with a look-out on top
  w.at(post.x, post.z, post.yaw, 1);
  w.turned([[POST.foot, -0.1], [POST.foot + 0.03, -0.04], [POST.foot, 0.02], [0, 0.03]], '#b9785a', 'matt', 48);
  w.turned([[1.28, 0.02], [1.3, 0.07], [1.2, POST.top], [0, POST.top]], rose, 'velvet', 48);
  w.turned([[POST.r, 0.08], [POST.r, 2.5]], '#d9b78c', 'rope', 28);
  w.turned([[POST.r, 2.5], [0.52, 2.54], [0.52, 2.68], [POST.r, 2.72]], gold, 'gold', 28);
  w.turned([[POST.r, 2.72], [POST.r, 6.1]], '#e7c79e', 'rope', 28);
  w.turned([[0.4, 6.06], [1.14, 6.14], [1.26, 6.26], [1.22, 6.42], [1.06, 6.45]], '#b9785a', 'matt', 48);
  w.turned([[1.12, 6.4], [1.24, 6.54], [1.14, 6.7], [0.84, 6.64], [0, 6.6]], cream, 'velvet', 48);
  // a toy on a string, on the side she does not scratch
  const far = POST.side - post.yaw + 2.6;
  const [bx, bz] = [Math.sin(far) * 0.98, Math.cos(far) * 0.98];
  w.cord((t) => [bx, 6.16 - t * 1.25, bz], 0.018, 4, gold, 'gold');
  w.ball(0.25, [bx, 4.7, bz], '#d9729a', 'yarn', 10);

  // ---- a cardboard box. It came with something in it. She prefers the box.
  w.at(box.x, box.z, box.yaw, 2);
  const card = '#cf9f70';
  const [X, Y, Z] = [1.55, 2.1, 1.25];
  const shade = (_: number, v: number) => (v < 0.5 ? '#8a6440' : '#b5875a');
  const b0 = -0.1;
  for (const s of [1, -1]) {
    w.panel([-X * s, b0, Z * s], [2 * X * s, 0, 0], [0, Y - b0, 0], card, 'card');
    w.panel([X * s, b0, Z * s], [0, 0, -2 * Z * s], [0, Y - b0, 0], '#c7966a', 'card');
    w.panel([X * s, b0, (Z - 0.05) * s], [-2 * X * s, 0, 0], [0, Y - b0, 0], shade, 'card', 3);
    w.panel([(X - 0.05) * s, b0, -Z * s], [0, 0, 2 * Z * s], [0, Y - b0, 0], shade, 'card', 3);
    // flaps, each with its own opinion
    w.panel([-X * s, Y, Z * s], [2 * X * s, 0, 0], [0, s > 0 ? -0.62 : 0.2, (s > 0 ? 0.92 : 1.05) * s], '#d8ab7e', 'card');
    w.panel([X * s, Y, Z * s], [0, 0, -2 * Z * s], [1.1 * s, s > 0 ? 0.12 : -0.35, 0], '#d3a577', 'card');
  }
  w.panel([-X, 0.12, 0], [2 * X, 0, 0], [0, 0, 0.001], card, 'card');
  w.panel([-0.16, b0, Z + 0.012], [0.32, 0, 0], [0, Y - b0, 0], '#e9cda6', 'matt');
  // her stamp
  const dot = (x: number, y: number, r: number, k: number) =>
    w.sheet(16, 1, (u, v) => [0.85 + x + Math.sin(-u * tau) * r * v, 0.72 + y + Math.cos(u * tau) * r * k * v, Z + 0.015], deep, 'matt');
  dot(0, 0, 0.21, 0.84);
  for (const [x, y] of [[-0.27, 0.2], [-0.1, 0.34], [0.1, 0.34], [0.27, 0.2]]) dot(x, y, 0.085, 1.3);

  // ---- the wool basket
  w.at(basket.x, basket.z, basket.yaw, 3);
  w.turned([[0.86, -0.1], [1.05, 0.3], [1.14, 0.75], [1.08, 1.02]], '#c99a63', 'wicker', 48);
  w.turned([[1.08, 1.02], [1.17, 1.06], [1.14, 1.16], [1.02, 1.12], [0.98, 0.7], [0.8, 0.45], [0, 0.42]], '#a87b49', 'wicker', 48);
  for (const [x, y, z, r, c] of [
    [-0.42, 0.95, 0.2, 0.5, '#d9729a'],
    [0.42, 0.92, 0.3, 0.46, '#efc478'],
    [0.05, 1.0, -0.42, 0.48, '#efe0dc'],
    [0.02, 1.42, 0.1, 0.4, '#a9688f'],
  ] as const)
    w.ball(r, [x, y, z], c, 'yarn', 14);

  // ---- two bowls on a mat, one of them never full enough
  w.at(bowls.x, bowls.z, bowls.yaw, 4);
  w.turned([[1.25, -0.09], [1.27, -0.06], [0, -0.05]], '#8f4a68', 'matt', 40, [0, 0, 0], (u) => 1 + 0.12 * Math.cos(u * tau * 2 + Math.PI));
  for (const s of [-1, 1]) {
    w.turned([[0.4, -0.05], [0.52, 0.02], [0.44, 0.34], [0.48, 0.38], [0.42, 0.36], [0.34, 0.2], [0, 0.18]], s > 0 ? gold : cream, s > 0 ? 'gold' : 'matt', 32, [s * 0.58, 0, 0]);
    w.turned([[0.39, 0.29], [0.2, s > 0 ? 0.29 : 0.36], [0, s > 0 ? 0.29 : 0.38]], s > 0 ? '#c9dbe6' : '#9c6240', 'matt', 24, [s * 0.58, 0, 0]);
  }
  return w.done();
}

const SCALLOPS = 94;
/** One sheet: the rug, its rolled edge, a step down, and floorboards to the horizon. */
function layFloor() {
  const N = 376;
  const rim = (a: number) => RUG.r + 0.07 * Math.abs(Math.cos(a * SCALLOPS / 2));
  // radius (share of the rim, then plain distance), height, 1 = rug
  const rows: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [0.5, 0, 0, 1],
    [1, -0.12, 0, 1],
    [1, -0.03, -0.012, 1],
    [1, 0.01, -0.045, 1],
    [1, 0.01, -RUG.up, 1],
    [1, 0.01, -RUG.up, 0],
    [1.4, 0, -RUG.up, 0],
    [7, 0, -RUG.up, 0],
  ];
  const pos: number[] = [];
  const rug: number[] = [];
  const idx: number[] = [];
  rows.forEach(([k, add, y, on], j) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * tau;
      const r = rim(a) * k + add;
      pos.push(RUG.x + Math.cos(a) * r, y, RUG.z + Math.sin(a) * r);
      rug.push(on);
      if (j && i < N && j !== 6) {
        const q = j * (N + 1) + i;
        idx.push(q, q - N - 1, q - N, q, q - N, q + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('rug', new THREE.Float32BufferAttribute(rug, 1));
  g.setIndex(idx);
  return g;
}

const f = (n: number) => n.toFixed(3);
/** alcove, window, alcove, window... so an even number */
const BAYS = 14;

const floorFrag = (shadow: string, n: number) => `${shadow}${NOISE}
uniform vec3 uRug,uWeave,uTrim,uShade,uWood,uBeam,uGlow,uLow,uSky,uDusk;uniform vec4 uBl[${n}],uBall,uSnack,uTap;uniform vec3 uDot;uniform vec2 uAt;uniform float uNight;varying vec3 W;varying float G;
float toe(vec2 p,vec2 c,vec2 s){return length((p-c)/s)-1.;}
float paw(vec2 p){float d=toe(p,vec2(0.,-.18),vec2(.34,.28));d=min(d,toe(p,vec2(-.42,.12),vec2(.13,.18)));d=min(d,toe(p,vec2(-.16,.36),vec2(.13,.19)));d=min(d,toe(p,vec2(.16,.36),vec2(.13,.19)));return min(d,toe(p,vec2(.42,.12),vec2(.13,.18)));}
// a round thing's shadow on the floor: a capsule from its foot, away from the light
float blot(vec2 c,float r,float h){vec2 e=vec2(.663,-.748)*h*1.04,q=W.xz-c;float t=clamp(dot(q,e)/dot(e,e),0.,1.);float d=length(q-e*t)-r;return 1.-smoothstep(-.35-.3*t,.12+.5*t,d);}
void main(){vec3 V=normalize(cameraPosition-W);vec2 p=W.xz-vec2(${f(RUG.x)},${f(RUG.z)});float r=length(p),near=length(W.xz-uAt);vec3 c;
 if(G>.5){
  float a=atan(p.y,p.x),R=${f(RUG.r)}+.07*abs(cos(a*${f(SCALLOPS / 2)})),w=fwidth(r)*.75+.004;
  // the pile leans, so what you see is the noise a little way down the line of sight
  float fine=1.-smoothstep(.02,.09,fwidth(r));vec2 q=W.xz-V.xz/max(V.y,.25)*.035;
  float lie=nn(W.xz*.9+3.)*.65+nn(W.xz*2.7)*.35,tuft=mix(.5,nn(q*21.+nn(q*5.)*2.),fine),deep=mix(.5,nn(W.xz*21.+nn(W.xz*5.)*2.),fine);
  c=mix(uRug,uWeave,.12+.76*smoothstep(.25,.75,lie));
  float seg=6.28318/32.,k=mod(a+seg*.5,seg)-seg*.5;vec2 s=vec2(k*${f(RUG.r - 1.1)},r-${f(RUG.r - 1.1)})/.38;s=-s;float pw=fwidth(s.y)+.05;
  c=mix(c,mix(uWeave,vec3(1.),.42),(1.-smoothstep(-pw,pw,paw(s)+(tuft-.5)*.25))*.85);
  float j=(tuft-.5)*.05,b=1.-smoothstep(.035,.035+w,abs(r+j-${f(RUG.r - 0.4)}));b=max(b,1.-smoothstep(.022,.022+w,abs(r+j-${f(RUG.r - 1.84)})));b=max(b,smoothstep(R-.14-w,R-.14+w,r+j));
  c=mix(c,uTrim,b*.92);
  c*=.62+.42*tuft+.20*(tuft-deep)+.10*lie;
  c+=c*(.32*pow(1.-max(V.y,0.),3.)); // velvet lights up along the edge of sight
  c*=smoothstep(-.13,-.005,W.y)*.45+.55;
 }else{
  // herringbone oak
  vec2 u=mat2(.7071,.7071,-.7071,.7071)*W.xz/.46,i=floor(u),g=fract(u);float m=mod(i.x-i.y,10.);vec2 id,l;
  if(m<5.){id=vec2(i.x-m,i.y);l=vec2(m+g.x,g.y);}else{m=9.-m;id=vec2(i.x,i.y-m)+77.;l=vec2(m+g.y,g.x);}
  float w=fwidth(u.x)+fwidth(u.y),fine=1.-smoothstep(.12,.7,w),tone=hh(id);
  vec2 e=min(l,vec2(5.,1.)-l);float seam=1.-smoothstep(.015,.035+w*.6,min(e.x,e.y));
  float grain=nn(vec2(l.x*.9+tone*40.,l.y*9.+tone*20.))*.6+nn(vec2(l.x*3.,l.y*26.+tone*9.))*.4;
  c=uWood*(1.+(.26*(tone-.5)+.20*(grain-.5)*fine));c*=1.-.38*seam*max(fine,.25);
  // tucked under the edge of the rug, and polished
  c*=mix(.5,1.,smoothstep(0.,.5,r-${f(RUG.r + 0.03)}));
  c=mix(c,uLow*mix(.95,.6,uNight),.34*pow(1.-max(V.y,0.),4.));
  // waxed boards: the windows and the lamps stand in them, blurred and upside down
  {vec3 k=reflect(-V,normalize(vec3((nn(W.xz*3.)-.5)*.03,1.,(nn(W.zx*3.+9.)-.5)*.03)));float A=dot(k.xz,k.xz)+1e-5,B=dot(W.xz,k.xz),t=(-B+sqrt(max(0.,B*B-A*(dot(W.xz,W.xz)-${f(WALL * WALL)}))))/A;vec3 h=W+k*t;
   float bay=6.28318/${f(BAYS)},a=atan(h.x,h.z)-atan(-.507,-.862)+bay*.5+6.28318,s=smoothstep(2.,14.,t)*.6+.12;vec2 g=vec2((bay*.5-mod(a,bay))*${f(WALL)},h.y);
   float o=max(g.y>3.75?length(g-vec2(0.,3.75))-2.1:abs(g.x)-2.1,.62-g.y),pane=step(.5,mod(floor(a/bay),2.));
   float fr=.05+.55*pow(1.-max(V.y,0.),4.);vec3 sky=mix(uDusk,uSky,clamp((h.y-1.)/6.,0.,1.));
   c+=sky*mix(.8,.34,uNight)*pane*(1.-smoothstep(-s,s,o))*fr*(.85+.15*grain);
   vec2 l=vec2(abs(abs(g.x)-${f((Math.PI * WALL) / BAYS)}),h.y-4.3);c+=uGlow*exp(-dot(l,l)*.7)*fr*1.6;}
  float out_=length(W.xz);c*=1.-.45*smoothstep(${f(WALL - 2.2)},${f(WALL)},out_)*smoothstep(-.1,.2,dot(W.xz,-V.xz));
 }
 // daylight through a tall window (moonlight after dark)
 vec2 q=vec2(dot(W.xz,vec2(.748,.663)),dot(W.xz,vec2(.663,-.748)))-vec2(1.5,.6);float ar=q.y>2.2?length(vec2(q.x,(q.y-2.2)*.95))-1.75:abs(q.x)-1.75;ar=max(ar,-4.6-q.y);
 float soft=max(.05,.05+.02*(q.y+5.)),lit=1.-smoothstep(-soft,soft,ar);float bars=min(abs(q.x),min(abs(q.y-2.2),abs(q.y+1.1)));lit*=mix(1.,smoothstep(.02,.07+soft*.6,bars),.9);
 float dark=1.;
 for(int i=0;i<${n};i++){vec3 d=uBl[i].xyz-W;float s=uBl[i].w,l=dot(d,d);dark*=1.-.68*clamp(max(d.y,.05)*s*s/(l*sqrt(l))*1.5,0.,1.);}
 dark=mix(.24,1.,dark);
 float key=1.;
 if(near<4.7){float s=0.;for(int i=0;i<3;i++)s+=shade(W,.003,.013+.014*float(i));key=mix(1.,s/3.,smoothstep(4.7,3.6,near));}
 if(r>5.){float s=0.;${LAYOUT.map((p) => `s=max(s,blot(vec2(${f(p.x)},${f(p.z)}),${f(p.r * 0.82)},${f(p.h)}));dark*=1.-.5*(1.-smoothstep(${f(p.r * 0.55)},${f(p.r * 1.35)},length(W.xz-vec2(${f(p.x)},${f(p.z)}))));`).join('')}key=min(key,1.-s*.85);}
 {float l=distance(W,uBall.xyz);dark*=1.-.7*clamp(uBall.w*uBall.w*uBall.w/(l*l*l),0.,1.);key*=1.-.8*(1.-smoothstep(.55,1.15,length(W.xz-uBall.xz-vec2(.663,-.748)*1.04*(uBall.y-W.y))/uBall.w));}
 dark*=1.-.55*uSnack.w*(1.-smoothstep(.1,.34,length(W.xz-uSnack.xz)));
 dark*=mix(.47,1.,key);
 vec3 tint=uShade/max(max(uShade.r,uShade.g),uShade.b);
 c*=mix(tint*.35,vec3(1.),dark);c*=.94+uBeam*lit*key;c*=1.+uGlow*.55*smoothstep(${f(WALL)},5.,length(W.xz));
 // where you asked her to go
 if(uTap.w>0.){float t=1.-uTap.w,d=length(W.xz-uTap.xy),w=fwidth(d);c+=(uTrim*.9+.15)*uTap.w*((1.-smoothstep(.03,.05+w,abs(d-.2-.55*t)))+.8*(1.-smoothstep(-.1,.1,paw((W.xz-uTap.xy)*vec2(1.,-1.)/.34))));}
 if(uDot.z>0.){float d=distance(W.xz,uDot.xy);c+=uDot.z*(vec3(1.,.02,.05)*(1.3*smoothstep(.13,.06,d)+.5*exp(-d*d*14.))+vec3(.9,.7,.7)*smoothstep(.08,.02,d));}
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

const WALL_FRAG = `${NOISE}
uniform vec3 uTop,uLow,uHalo,uRug,uTrim,uSky,uDusk,uHill,uGlow,uShade;uniform float uNight,uT;varying vec3 W;
float arch(vec2 p,float w,float y){return max(p.y>y?length(p-vec2(0.,y))-w:abs(p.x)-w,.62-p.y);}
float toe(vec2 p,vec2 c,vec2 s){return length((p-c)/s)-1.;}
float paw(vec2 p){float d=toe(p,vec2(0.,-.18),vec2(.34,.28));d=min(d,toe(p,vec2(-.42,.12),vec2(.13,.18)));d=min(d,toe(p,vec2(-.16,.36),vec2(.13,.19)));d=min(d,toe(p,vec2(.16,.36),vec2(.13,.19)));return min(d,toe(p,vec2(.42,.12),vec2(.13,.18)));}
void main(){
 vec3 v=normalize(W-cameraPosition);float bay=6.28318/${f(BAYS)},a=atan(W.x,W.z)-atan(-.507,-.862)+bay*.5+6.28318,n=floor(a/bay),y=W.y;
 vec2 p=vec2((bay*.5-mod(a,bay))*${f(WALL)},y); // to the right as you face it
 bool pane=mod(n,2.)>.5;float px=length(fwidth(W))*.8+.004;
 const float w=2.75,yc=3.75;float d=arch(p,w,yc);
 vec3 c=mix(uLow,uTop,smoothstep(.5,8.,y));
 c*=1.-.045*smoothstep(.35,.65,abs(fract(p.x*.85)-.5)*2.)*(1.-smoothstep(.05,.3,px)); // striped paper
 // panelling up to the rail
 float rail=1.62;if(y<rail){c=mix(uLow,vec3(1.,.84,.92),mix(.28,.03,uNight));vec2 q=abs(vec2(abs(p.x)-3.86,y-1.0))-vec2(.52,.34);float b=max(q.x,q.y);c*=1.-.13*(1.-smoothstep(.0,.03+px,abs(b)))+.0*b;}
 float ln=smoothstep(.09+px,.09,abs(y-rail));c=mix(c,mix(uLow,vec3(1.,.84,.92),mix(.45,.06,uNight)),ln);c*=1.-.22*smoothstep(.05+px,.0,abs(y-rail+.13));
 if(y<.5){c=mix(uLow,vec3(1.,.84,.92),mix(.4,.04,uNight));c*=1.-.25*smoothstep(.04+px,0.,abs(y-.46));}
 float in_=1.-smoothstep(-px,px,d);
 if(d<.0+px*2.){vec3 k;
  if(!pane){ // an alcove, papered with paws
   k=uHalo;vec2 g=vec2(p.x/1.15,y/1.15);float o=mod(floor(g.y),2.)*.5;vec2 h=(fract(vec2(g.x+o,g.y))-.5)*2.5;float q=paw(h),z=px*2.5;
   k*=1.+.10*(1.-smoothstep(-z,z,q))*(1.-smoothstep(.2,.5,px));
   float s=arch(p+vec2(-.55,.5),w-.05,yc);k*=1.-.26*smoothstep(-.55,.25,s);k*=1.-.12*smoothstep(-.5,0.,d);
   k+=uHalo*uGlow*1.1*exp(-pow(length((p-vec2(0.,1.2))*vec2(.55,.42)),2.));
  }else{ // a window: the view lies far behind the glass, so it slides as you walk
   vec3 Q=W+v*26.;float az=atan(Q.x,Q.z),h=(Q.y+1.5)/16.;
   k=mix(uDusk,uSky,smoothstep(.12,.95,h));
   float cl=nn(vec2(az*7.+uT*.021,h*9.))*.6+nn(vec2(az*17.+uT*.034,h*22.))*.4;k=mix(k,vec3(1.,.96,.95),smoothstep(.52,.78,cl)*.6*(1.-uNight));
   if(uNight>.5){vec2 s=vec2(az*34.,h*26.),i=floor(s);float e=hh(i);if(e>.8){vec2 o=fract(s)-.5-(vec2(hh(i+7.),hh(i+3.))-.5)*.6;k+=vec3(1.,.92,.8)*exp(-dot(o,o)*160.)*(e-.7)*3.*(.75+.25*sin(uT*(1.+3.*hh(i+5.))+e*60.));}
    vec2 m=vec2(mod(az-atan(-.507,-.862),2.*bay)-bay,(h-.72)*.62);float r=length(m);k=mix(k,vec3(1.,.93,.8),smoothstep(.052,.047,r)*smoothstep(.040,.046,length(m-vec2(.022,.012))));k+=vec3(.5,.4,.45)*.35*exp(-r*r*70.);}
   float hl=.12+.06*sin(az*5.)+.03*sin(az*11.+1.);k=mix(k,mix(uHill,uDusk,.45),smoothstep(-.008,.008,hl+.05*sin(az*3.+2.)-h));k=mix(k,uHill,smoothstep(-.006,.006,hl*.62-h));
   vec3 fr=mix(uLow,vec3(1.,.84,.92),mix(.62,.05,uNight));float b=min(abs(p.x),min(abs(y-yc),abs(y-2.1)));if(y>yc)b=min(b,abs(length(p-vec2(0.,yc))-1.35));b=min(b,abs(d+.02)-.05);
   k=mix(k,fr*(.86+.14*smoothstep(-.05,.05,p.x)),1.-smoothstep(.065,.065+px,b));
   // drapes, tied back
   float t=clamp((y-2.2)/4.4,-.4,1.),e=mix(2.2,.75,smoothstep(0.,1.,t))-.30*smoothstep(0.,-.35,t);float x=abs(p.x);if(x>e){float fo=(x-e)/(w-e+.01);float s=sin(fo*(15.+4.*t)+y*.35+.35*sin(uT*.6+y*.9+n)*smoothstep(1.,0.,t));k=uRug*(.72+.30*s)*mix(.75,1.05,fo);k*=1.-.35*smoothstep(.05,.0,x-e);k=mix(k,uTrim,smoothstep(.10+px,.10,abs(y-2.2+.25*(x-2.4))));}
  }
  c=mix(c,k,in_);
 }
 // the moulding round it, lit from the upper left
 float m=1.-smoothstep(.13,.13+px,abs(d-.12));if(m>0.){vec2 g=y>yc?normalize(p-vec2(0.,yc)):vec2(sign(p.x),0.);float up=dot(g,vec2(-.6,.8));c=mix(c,mix(uLow,vec3(1.,.84,.92),mix(.55,.10,uNight))*(1.+.16*up*sin((d-.12)*24.)),m);}
 m=1.-smoothstep(.035,.035+px,abs(d-.33));c=mix(c,uTrim,m*.85);
 // sconces between the arches
 vec2 s=vec2(abs(abs(p.x)-${f((Math.PI * WALL) / BAYS)}),y-4.1);
 float lamp=max(abs(s.y-.28)-.36,s.x-.30+.22*s.y);c=mix(c,mix(vec3(1.,.93,.86),vec3(1.,.80,.52)*1.5,uNight),1.-smoothstep(-px,px,lamp));
 lamp=min(max(s.x-.05,abs(s.y+.45)-.38),length(s-vec2(0.,-.85))-.13);c=mix(c,uTrim,1.-smoothstep(-px,px,lamp));
 c+=c*uGlow*2.6*exp(-dot(s,s)*.16)*step(0.,1.);
 c*=mix(.72,1.,smoothstep(-.3,1.6,y));c=mix(c,uTop,smoothstep(7.5,14.,y));
 gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

const PASS = 'varying vec3 W;void main(){W=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);}';

export function createRoom(picha: Picha) {
  const colour = () => ({ value: new THREE.Color() });
  const u = {
    uTop: colour(),
    uLow: colour(),
    uHalo: colour(),
    uRug: colour(),
    uWeave: colour(),
    uTrim: colour(),
    uShade: colour(),
    uWood: colour(),
    uSky: colour(),
    uDusk: colour(),
    uHill: colour(),
    uBeam: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    /** seconds, for what stirs by itself: clouds, curtains, stars */
    uT: { value: 0 },
    uKC: { value: new THREE.Vector3(1, 1, 1) },
    uAC: { value: new THREE.Vector3(1, 1, 1) },
    uAt: { value: new THREE.Vector2() },
    /** the ball (xyz, radius), the snack (xyz, there or not), the ring where you tapped (x, z, _, fading), the red dot (x, z, on) */
    uBall: { value: new THREE.Vector4(0, -9, 0, 0.1) },
    uSnack: { value: new THREE.Vector4() },
    uTap: { value: new THREE.Vector4() },
    uDot: { value: new THREE.Vector3() },
    uFade: { value: new Array<number>(PROPS).fill(1) },
    /** her weight on the cushion: middle of the dent (x, z) and its depth; and how far the post leans (x, z) */
    uDent: { value: new THREE.Vector3() },
    uLean: { value: new THREE.Vector2() },
    /** she is on or at a piece of furniture, so it has to show her shadow */
    uOn: { value: 0 },
  };
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(WALL, WALL, 16.1, 132, 1, true),
    new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u, vertexShader: PASS, fragmentShader: WALL_FRAG }),
  );
  wall.position.y = 7.95;
  const floor = new THREE.Mesh(
    layFloor(),
    new THREE.ShaderMaterial({
      uniforms: { ...picha.uniforms, ...u },
      vertexShader: PASS.replace('varying', 'attribute float rug;varying float G;varying').replace('{', '{G=rug;'),
      fragmentShader: floorFrag(picha.shadowGLSL, picha.contacts.value.length),
    }),
  );
  const material = solidMaterial(picha, { uKC: u.uKC, uAC: u.uAC, uFade: u.uFade, uGlow: u.uGlow, uNight: u.uNight, uDent: u.uDent, uLean: u.uLean, uOn: u.uOn });
  const props = new THREE.Mesh(furnish(), material);
  // drawn after her: what she covers is never shaded
  props.renderOrder = 1;
  floor.renderOrder = 2;
  wall.renderOrder = 3;
  const group = new THREE.Group();
  group.add(wall, floor, props);
  for (const m of group.children) m.frustumCulled = false;

  const ray = new THREE.Raycaster();
  const tmp = new THREE.Vector3();
  let first = true;
  const [throne, post] = LAYOUT;
  const [ts, tc] = [Math.sin(throne.yaw), Math.cos(throne.yaw)];
  /** how the cushion gives: a stiff spring, so it dips a little too far when she lands */
  const dent = { v: 0 };
  /** the height of what is underfoot, for something at height y */
  const ground = (x: number, z: number, y = 0) => {
    const dx = x - throne.x;
    const dz = z - throne.z;
    const k = seatEdge(dx * tc - dz * ts, dx * ts + dz * tc);
    if (k < 1 && y > 0.8) {
      const d = u.uDent.value;
      return seatTop(k) - d.z * give((x - d.x) ** 2 + (z - d.y) ** 2);
    }
    if (Math.hypot(x - post.x, z - post.z) < POST.foot) return POST.top;
    return Math.hypot(x - RUG.x, z - RUG.z) < RUG.r ? 0 : -RUG.up;
  };
  picha.ground = ground;
  // the same furniture as solids: how far p is from each, and the way out of it (picha/touch.js)
  type Solid = { name: string; x: number; z: number; r: number; sd: (p: THREE.Vector3, n: THREE.Vector3) => number };
  /** from the distances outside its side and its top to a distance; nx, nz point out of the side */
  const edge = (side: number, top: number, nx: number, nz: number, n: THREE.Vector3) => {
    if (side > 0 && top > 0) {
      const d = Math.hypot(side, top);
      n.set((nx * side) / d, top / d, (nz * side) / d);
      return d;
    }
    if (side > top) n.set(nx, 0, nz);
    else n.set(0, 1, 0);
    return Math.max(side, top);
  };
  const drum = (name: string, x: number, z: number, r: number, h: number): Solid => ({
    name, x, z, r,
    sd: (p, n) => {
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz) || 0.001;
      return edge(d - r, p.y - h, dx / d, dz / d, n);
    },
  });
  const block = (name: string, p0: Prop, hx: number, hz: number, h: number, rim = 0): Solid => {
    const [s, c] = [Math.sin(p0.yaw), Math.cos(p0.yaw)];
    return {
      name, x: p0.x, z: p0.z, r: Math.hypot(hx, hz),
      sd: (p, n) => {
        const dx = p.x - p0.x;
        const dz = p.z - p0.z;
        const a = dx * c - dz * s;
        const b = dx * s + dz * c;
        // corners rounded by `rim`
        const qa = Math.abs(a) - hx + rim;
        const qb = Math.abs(b) - hz + rim;
        let [ga, gb] = qa > qb ? [1, 0] : [0, 1];
        let side = Math.max(qa, qb);
        if (qa > 0 && qb > 0) {
          side = Math.hypot(qa, qb);
          [ga, gb] = [qa / side, qb / side];
        }
        ga *= Math.sign(a);
        gb *= Math.sign(b);
        return edge(side - rim, p.y - h, ga * c + gb * s, gb * c - ga * s, n);
      },
    };
  };
  const [, , box, basket, bowls] = LAYOUT;
  const bowl = (s: number) => drum('bowls', bowls.x + s * 0.58 * Math.cos(bowls.yaw), bowls.z - s * 0.58 * Math.sin(bowls.yaw), 0.52, 0.38);
  const solids: Solid[] = [
    drum('throne', throne.x, throne.z, 2.08, 1.3),
    block('throne', throne, SEAT.w, SEAT.d, SEAT.y + SEAT.puff - 0.1, 0.8),
    // the back of the throne, felt from the front only
    {
      name: 'throne', x: throne.x, z: throne.z, r: 3.4,
      sd: (p, n) => {
        const dx = p.x - throne.x;
        const dz = p.z - throne.z;
        const a = dx * tc - dz * ts;
        const b = dx * ts + dz * tc;
        const v = Math.hypot(a / 2.6, (p.y - 1) / 3.8);
        if (p.y < 0.9 || v > 1.05) return 9;
        const d = b - (-2.32 - 0.75 * v + 0.12 * a * a + 0.3);
        if (d < -0.9) return 9;
        n.set(ts, 0, tc);
        return d;
      },
    },
    drum('post', post.x, post.z, POST.r, 7),
    block('box', box, 1.58, 1.28, 2.1),
    drum('basket', basket.x, basket.z, 1.17, 1.3),
    bowl(1),
    bowl(-1),
    { name: 'wall', x: 0, z: 0, r: 99, sd: (p, n) => {
      const d = Math.hypot(p.x, p.z) || 1;
      n.set(-p.x / d, 0, -p.z / d);
      return WALL - d;
    } },
  ];
  /** the middle of a window, on the wall */
  const pane = (n: number) => {
    const a = Math.atan2(-0.507, -0.862) + ((2 * n + 1) * tau) / BAYS;
    return { x: Math.sin(a) * WALL, z: Math.cos(a) * WALL };
  };
  const bowlAt = (s: number) => ({ x: bowls.x + Math.cos(bowls.yaw) * s * 0.58, z: bowls.z - Math.sin(bowls.yaw) * s * 0.58 });
  /** the bowl on her side, so that she never reaches across the other one */
  const bowlFor = (from: { x: number; z: number }) => {
    const [a, b] = [bowlAt(1), bowlAt(-1)];
    return Math.hypot(a.x - from.x, a.z - from.z) < Math.hypot(b.x - from.x, b.z - from.z) ? a : b;
  };
  /** for tests and for the page's own needs: where she likes to go when nobody asks */
  const haunts = [
    // out of the window, for as long as it takes
    ...[0, 2, 4, 6].map((n) => ({ name: 'window', ...pane(n), near: WALL - YARD + 0.4, then: ['sit'], stay: 14, when: () => true })),
    { name: 'water', ...bowlAt(1), at: bowlFor, near: 2.5, then: ['crouch', 'drink', 'sit'], stay: 0, when: () => true },
    { name: 'box', x: box.x, z: box.z, near: 4.1, then: ['sit'], stay: 6, when: () => true },
    // the patch of sun on the rug, while there is one
    { name: 'sun', x: 0.5, z: 1.7, near: 0.5, then: ['lie'], stay: 16, when: () => u.uNight.value < 0.5 && u.uBeam.value.x > 0.2 },
  ];
  const places = {
    solids,
    yard: { x: RUG.x, z: RUG.z, r: YARD, home: RUG.r - 1.8 },
    haunts,
    throne: { x: throne.x, z: throne.z, yaw: throne.yaw, front: SEAT.d },
    post: { x: post.x, z: post.z, yaw: POST.side, r: POST.r },
  };
  picha.settle(places);
  return {
    group,
    places,
    ground,
    /** the nearest spot to p where there is room to stand: inside the walls, clear of the furniture by `gap` */
    clear(p: THREE.Vector3, gap = 2.1, most = YARD) {
      for (let k = 0; k < 4; k++) {
        for (const s of solids) {
          if (s.r > 9) continue;
          const dx = p.x - s.x;
          const dz = p.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d >= s.r + gap) continue;
          // behind it, or right on it: out into the room rather than against the wall
          const l = Math.hypot(s.x, s.z) || 1;
          const [ux, uz] = d < 0.4 || (dx * s.x + dz * s.z) / l > 0.3 * d ? [-s.x / l, -s.z / l] : [dx / d, dz / d];
          p.x = s.x + ux * (s.r + gap);
          p.z = s.z + uz * (s.r + gap);
        }
        const r = Math.hypot(p.x - RUG.x, p.z - RUG.z);
        if (r > most) {
          p.x = RUG.x + ((p.x - RUG.x) * most) / r;
          p.z = RUG.z + ((p.z - RUG.z) * most) / r;
        }
      }
      return p;
    },
    bowlFor,
    uniforms: u,
    /** shared by the toys, so they are lit alike */
    material,
    theme(t: RoomTheme) {
      const names = { uTop: t.top, uLow: t.low, uHalo: t.halo, uRug: t.rug, uWeave: t.weave, uTrim: t.trim, uShade: t.shadow, uWood: t.wood, uSky: t.sky, uDusk: t.dusk, uHill: t.hill };
      for (const [k, v] of Object.entries(names)) (u[k as keyof typeof names].value as THREE.Color).set(v);
      u.uBeam.value.set(...t.beam);
      u.uGlow.value.set(...t.glow);
      u.uNight.value = t.night;
      u.uKC.value.set(...t.key);
      u.uAC.value.set(...t.ambient);
    },
    update(dt: number, eye: THREE.Vector3) {
      const { x, z, yaw } = picha.root;
      u.uAt.value.set(x, z);
      const seated = picha.perch === 'throne';
      u.uOn.value = seated || Math.hypot(x - throne.x, z - throne.z) < 6 || Math.hypot(x - post.x, z - post.z) < 4.5 ? 1 : 0;
      {
        const d = u.uDent.value;
        const n = Math.max(1, Math.ceil(dt / 0.012));
        for (let i = 0; i < n; i++) {
          dent.v += ((seated ? 0.15 : 0) - d.z) * 170 * (dt / n) - dent.v * 13 * (dt / n);
          d.z += dent.v * (dt / n);
        }
        // the dent is under her middle, a little behind where she counts from
        const k = d.z < 0.02 ? 1 : 1 - Math.exp(-dt * 5);
        d.x += (x - Math.sin(yaw) * 0.4 - d.x) * k;
        d.y += (z - Math.cos(yaw) * 0.4 - d.y) * k;
        u.uLean.value.set(picha.lean.x, picha.lean.z);
      }
      const above = eye.y > 0.05;
      wall.visible = floor.visible = props.visible = above;
      // step aside for the camera: measured on the floor, from the eye to her
      const ex = x - eye.x;
      const ez = z - eye.z;
      const len = Math.hypot(ex, ez) || 1;
      LAYOUT.forEach((p, i) => {
        const px = p.x - eye.x;
        const pz = p.z - eye.z;
        const along = (px * ex + pz * ez) / len;
        const aside = Math.abs(px * ez - pz * ex) / len;
        // seen from above it is not in the way
        const over = eye.y + ((1.5 - eye.y) * Math.max(0, along)) / len > p.h + 1.2;
        const close = Math.hypot(px, pz) < p.r + 4.5;
        const blocks = (close && along < len) || (along > -p.r - 1 && along < len && aside < p.r + (over ? 0.4 : 2.4) && !(over && along > p.r + 2));
        // what she sits on stays; only the back of the throne steps aside when you look from behind it
        const hers = i === 0 ? picha.bound === 'throne' : i === 1 && Math.hypot(x - p.x, z - p.z) < 3.4;
        const to = blocks && !hers ? 0 : 1;
        const f = u.uFade.value;
        const fade = (j: number, to: number) =>
          (f[j] = first ? to : f[j] + Math.sign(to - f[j]) * Math.min(Math.abs(to - f[j]), dt * 3));
        fade(i, to);
        if (i) return;
        fade(CUSHION, to);
        fade(SHELL, picha.bound === 'throne' && -px * ts - pz * tc < -0.5 ? 0 : to);
      });
      first = false;
      u.uTap.value.w = Math.max(0, u.uTap.value.w - dt * 1.1);
    },
    /** which of her belongings is under the pointer */
    pick(ndc: THREE.Vector2, cam: THREE.Camera): Prop | null {
      ray.setFromCamera(ndc, cam);
      let best: Prop | null = null;
      let depth = Infinity;
      LAYOUT.forEach((p, i) => {
        if (u.uFade.value[i] < 0.5) return;
        const a = new THREE.Vector3(p.x, 0, p.z);
        const b = new THREE.Vector3(p.x, p.h - p.r * 0.4, p.z);
        const d = Math.sqrt(ray.ray.distanceSqToSegment(a, b, tmp));
        const t = tmp.distanceTo(ray.ray.origin);
        if (d < p.r * 0.85 && t < depth) [best, depth] = [p, t];
      });
      return best;
    },
    dispose() {
      for (const m of [wall, floor, props]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}
export type Room = ReturnType<typeof createRoom>;

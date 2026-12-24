/**
 * The light in the room: what time it is outside, the shaft of sun that comes
 * in through the tall window with dust in it, clouds that pass, and how much of
 * that falls on her. The pool on the floor is drawn by room.ts from the same
 * numbers.
 */
import * as THREE from 'three';
import type { Picha } from './picha/picha';
import { NOISE } from './solid';
import type { Room, RoomTheme } from './room';

export interface Theme extends RoomTheme {
  key: [number, number, number];
  ambient: [number, number, number];
  sun: number;
  env: number;
  /** 1 by day, 0 by night */
  day: number;
}

// ---- the clock on the wall. Her coat stays white at every hour: only the room and the sky take real colour.
type Hour = [number, Partial<Theme>];
const DAY: Hour[] = [
  [5, { sky: '#b9c6e6', dusk: '#ffd2b4', hill: '#b59aae', beam: [0.3, 0.2, 0.12], key: [1, 0.972, 0.94], top: '#f3cfd4' }],
  [8, { sky: '#a3c4ea', dusk: '#ffe0c9', beam: [0.36, 0.28, 0.17], key: [1.01, 0.98, 0.95] }],
  [11, {}],
  [15, {}],
  [17.6, { sky: '#93a6da', dusk: '#ffbf95', hill: '#a9839f', beam: [0.46, 0.27, 0.09], key: [1.02, 0.965, 0.92], top: '#f2c6cb', low: '#f3d6c6', glow: [0.07, 0.04, 0.015] }],
  [19.2, { sky: '#8088c4', dusk: '#f79d8d', hill: '#8f6b92', beam: [0.36, 0.16, 0.09], key: [1, 0.95, 0.91], ambient: [0.97, 0.93, 0.98], top: '#ecbccb', glow: [0.12, 0.07, 0.03] }],
  // a light theme late at night: the lamps are on
  [21, { sky: '#6f7bb4', dusk: '#c79ab8', hill: '#7d6890', beam: [0.1, 0.1, 0.14], glow: [0.14, 0.085, 0.035] }],
  [28, { sky: '#6f7bb4', dusk: '#c79ab8', hill: '#7d6890', beam: [0.1, 0.1, 0.14], glow: [0.14, 0.085, 0.035] }],
];
const NIGHT: Hour[] = [
  [5, { sky: '#3a3a70', dusk: '#b0708a', hill: '#2c2038', beam: [0.22, 0.17, 0.3] }],
  [8, { sky: '#39406f', dusk: '#8d6687', beam: [0.26, 0.24, 0.36] }],
  [16, { sky: '#39406f', dusk: '#8d6687', beam: [0.26, 0.24, 0.36] }],
  [18.6, { sky: '#33285e', dusk: '#c05c69', hill: '#33203b', beam: [0.34, 0.16, 0.16], glow: [0.6, 0.35, 0.16], key: [0.98, 0.82, 0.72] }],
  [20.5, { sky: '#1f1a40', dusk: '#6d3b5c', glow: [0.56, 0.33, 0.15] }],
  [23, {}],
  [28, {}],
];
const blend = (a: unknown, b: unknown, k: number) =>
  typeof a === 'string'
    ? '#' + new THREE.Color(a).lerp(new THREE.Color(b as string), k).getHexString()
    : Array.isArray(a)
      ? a.map((v, i) => v + ((b as number[])[i] - v) * k)
      : (a as number) + ((b as number) - (a as number)) * k;
/** the theme as it is at this hour (0..24) */
export function atHour(base: Theme, hour: number): Theme {
  const table = base.night > 0.5 ? NIGHT : DAY;
  const h = hour < 5 ? hour + 24 : hour;
  const i = Math.max(0, Math.min(table.length - 2, table.findIndex((r, j) => j + 1 < table.length && h < table[j + 1][0])));
  const [[h0, a], [h1, b]] = [table[i], table[i + 1]];
  const x = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
  const [from, to] = [{ ...base, ...a }, { ...base, ...b }];
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(base) as (keyof Theme)[]) out[k] = blend(from[k], to[k], x * x * (3 - 2 * x));
  return out as unknown as Theme;
}

// ---- the beam: a tall window laid out on the floor, as in room.ts
/** q = (across, along) on the floor, from the middle of the pool */
const POOL = 'vec2 pool(vec3 w){vec2 p=w.xz+vec2(.6875,-.775)*w.y;return vec2(dot(p,vec2(.748,.663)),dot(p,vec2(.663,-.748)))-vec2(1.5,.6);}';
const inPool = (x: number, z: number) => {
  const a = Math.abs(x * 0.748 + z * 0.663 - 1.5) - 1.75;
  const y = x * 0.663 - z * 0.748 - 0.6;
  const d = Math.max(a, y > 2.2 ? y - 4 : -4.6 - y);
  return THREE.MathUtils.smoothstep(-d, -0.5, 0.7);
};

export function createAir(picha: Picha, room: Room, o: { modest: boolean; reduced: boolean }) {
  const group = new THREE.Group();
  const u = { uT: room.uniforms.uT, uBeam: room.uniforms.uBeam, uPx: { value: 1 }, uAt: room.uniforms.uAt, uOn: { value: 1 } };
  const PLANES = o.modest ? 5 : 8;
  // sheets of lit air, side by side across the beam, each running up towards the window
  const shaft = new THREE.PlaneGeometry(1, 1);
  const lay = new THREE.InstancedBufferGeometry();
  lay.index = shaft.index;
  lay.setAttribute('position', shaft.getAttribute('position'));
  lay.setAttribute('n', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: PLANES }, (_, i) => (i + 0.5) / PLANES)), 1));
  lay.instanceCount = PLANES;
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u } as const;
  const light = new THREE.Mesh(
    lay,
    new THREE.ShaderMaterial({
      ...additive,
      // x: across the beam (one value a sheet), y: along the pool, then up the light by `h`
      vertexShader: `attribute float n;varying vec3 q,W;
void main(){float x=(n-.5)*3.3,y=mix(-4.6,3.7,position.x+.5),h=(position.y+.5)*13.;
 vec2 p=vec2(.748,.663)*(x+1.5)+vec2(.663,-.748)*(y+.6);W=vec3(p.x-.6875*h,h,p.y+.775*h);q=vec3(x,y,h);gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);}`,
      fragmentShader: `uniform float uT,uOn;uniform vec3 uBeam;uniform vec2 uAt;varying vec3 q,W;${NOISE}
void main(){vec3 v=normalize(cameraPosition-W);
 float a=smoothstep(-4.6,-3.4,q.y)*smoothstep(3.7,2.2,q.y)*smoothstep(12.8,5.,q.z)*smoothstep(-.1,1.6,q.z);
 a*=smoothstep(.02,.22,abs(q.y-2.2))*smoothstep(.02,.22,abs(q.y+1.1)); // the bars of the window
 a*=.62+.38*nn(vec2(q.y*.8+uT*.05,q.z*.35-uT*.04)+q.x*3.);
 a*=smoothstep(.05,.5,abs(dot(v,vec3(.748,0.,.663))))*smoothstep(1.5,6.,distance(cameraPosition,W));
 a*=smoothstep(1.2,4.5,distance(W.xz,uAt)); // the air around her stays clear: her coat is white, not lit fog
 gl_FragColor=vec4(uBeam*a*uOn*${(1.15 / PLANES).toFixed(3)},1.);
}`,
    }),
  );
  // dust: it only shows where the light catches it
  const N = o.modest ? 110 : 220;
  const seeds = new Float32Array(N * 3).map(() => Math.random());
  const specks = new THREE.BufferGeometry();
  specks.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const dust = new THREE.Points(
    specks,
    new THREE.ShaderMaterial({
      ...additive,
      vertexShader: `uniform float uT,uPx;varying float A;${POOL}
void main(){vec3 s=position,t=vec3(.011,-.006,.008)*uT*(.5+s.zxy);
 vec3 f=fract(s+t);vec3 w=vec3(mix(-7.,5.5,f.x),mix(.1,7.5,f.y),mix(-4.5,8.,f.z));
 w+=vec3(sin(uT*.31+s.y*40.),sin(uT*.23+s.z*40.)*.7,cos(uT*.27+s.x*40.))*.35;
 vec2 q=pool(w);float d=max(abs(q.x)-1.75,max(q.y-3.8,-4.6-q.y));
 vec3 e=smoothstep(vec3(0.),vec3(.12),f)*smoothstep(vec3(1.),vec3(.88),f);
 float far=distance(cameraPosition,w);
 A=smoothstep(.25,-.5,d)*e.x*e.y*e.z*(.35+.65*pow(.5+.5*sin(uT*(.6+s.x)+s.y*50.),3.))*smoothstep(1.,3.,far);
 vec4 p=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*p;gl_PointSize=max(1.6,uPx*(.010+.014*s.z)/far);}`,
      fragmentShader: `uniform vec3 uBeam;uniform float uOn;varying float A;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4((uBeam+.12)*A*2.*max(uOn,.6)*smoothstep(.5,.1,r),1.);
}`,
    }),
  );
  light.renderOrder = 6;
  dust.renderOrder = 7;
  light.frustumCulled = dust.frustumCulled = false;
  group.add(light, dust);

  let theme: Theme | null = null;
  let clock = 0;
  let sunned = 0;
  let checked = 0;
  return {
    group,
    /** how tall the picture is, in real pixels, over the height of the view at distance 1 */
    set scale(px: number) {
      u.uPx.value = px;
    },
    theme(t: Theme) {
      theme = t;
      u.uOn.value = t.night > 0.5 ? 0.42 : 0.6;
      checked = 0;
    },
    /** seconds since the hour was last looked at */
    get stale() {
      return checked > 60;
    },
    update(dt: number, eye: THREE.Vector3) {
      if (!theme) return;
      checked += dt;
      if (!o.reduced) clock += dt;
      u.uT.value = clock;
      group.visible = eye.y > 0.05 && picha.layer === 'coat';
      // clouds go over, slowly
      const c = Math.sin(clock * 0.061) + 0.6 * Math.sin(clock * 0.143 + 1.7) + 0.35 * Math.sin(clock * 0.31);
      const cloud = 1 - 0.42 * THREE.MathUtils.smoothstep(c, 0.35, 1.5);
      u.uBeam.value.set(...theme.beam).multiplyScalar(cloud);
      // sitting in the sun she is the brightest thing in the room
      const { x, z, yaw } = picha.root;
      const at = inPool(x + Math.sin(yaw) * 0.6, z + Math.cos(yaw) * 0.6) * 0.6 + inPool(x - Math.sin(yaw) * 0.8, z - Math.cos(yaw) * 0.8) * 0.4;
      sunned += (at - sunned) * (1 - Math.exp(-dt * 5));
      const k = sunned * cloud;
      const [a, b] = [theme.key, theme.beam];
      // white fur is close to its limit by day: there the shade gives way instead
      const lift = theme.night > 0.5 ? 0.3 : 0.26;
      // mostly brightness, hardly any colour: she is a white cat at any hour
      const grey = (b[0] + b[1] + b[2]) / 3;
      const tint = b.map((v) => grey * 0.75 + v * 0.25);
      const dim = theme.night > 0.5 ? 1 : 0.985 - 0.045 * (1 - sunned);
      picha.setLight(
        [a[0] * dim + tint[0] * k * lift, a[1] * dim + tint[1] * k * lift, a[2] * dim + tint[2] * k * lift],
        theme.ambient,
        theme.day,
      );
    },
    dispose() {
      shaft.dispose();
      lay.dispose();
      specks.dispose();
      (light.material as THREE.Material).dispose();
      (dust.material as THREE.Material).dispose();
    },
  };
}

// @ts-nocheck
// What she does with her time: poses, transitions, acts, and the purr.
// What Picha does with her time. Poses stay plain numbers; acts are small movements layered on top of them.
import { ss, mix, clamp } from './sculpt.js';
import { keyed, eased, leapRate } from './feet.js';
import { Den } from './den.js';
import { HALT, PACE, PUSH, gaitOf, soft } from './gait.js';
const Z6 = [0, 0, 0, 0, 0, 0];
export const PD = {
  cu: 0,
  la: 1,
  hy: 0,
  hr: 0,
  ey: 0.92,
  ro: 0,
  jw: 0,
  er: 0,
  bz: 1,
  ta: 0,
  tup: 0,
  fl: Z6,
  fr: Z6,
};
// The pounce, moment by moment (seconds): coil .14, back legs fully pushed out .42, highest and rounded .56, front paws touch .66, back paws land behind them .84
const LEAP = {
  hy: [
    [0, 0.92],
    [0.12, 0.81],
    [0.18, 0.89],
    [0.24, 1.09],
    [0.34, 1.64],
    [0.42, 1.97],
    [0.5, 2.05],
    [0.56, 2.02],
    [0.66, 1.98],
    [0.76, 1.72],
    [0.88, 1.12],
    [1.05, 0.86],
    [1.2, 0.92],
  ],
  hz: [
    [0, -1.5],
    [0.13, -1.64],
    [0.3, -1.42],
    [0.42, -1.28],
    [0.66, -1.38],
    [0.84, -1.34],
    [1.1, -1.5],
  ],
  sh: [
    [0, 0.34],
    [0.11, 0.29],
    [0.17, 0.335],
    [0.23, 0.51],
    [0.29, 0.77],
    [0.35, 1.03],
    [0.4, 1.17],
    [0.48, 1.27],
    [0.57, 1.18],
    [0.66, 0.98],
    [0.76, 0.7],
    [0.88, 0.48],
    [1, 0.42],
    [1.2, 0.46],
  ],
  s0: [
    [0, 0.05],
    [0.12, 0.1],
    [0.29, -0.08],
    [0.38, -0.13],
    [0.47, -0.05],
    [0.57, 0.1],
    [0.69, 0.3],
    [0.82, 0.34],
    [1, 0.06],
    [1.2, 0.05],
  ],
  s1: [
    [0, 0.14],
    [0.12, 0.12],
    [0.29, -0.1],
    [0.38, -0.17],
    [0.47, -0.06],
    [0.57, 0.13],
    [0.69, 0.36],
    [0.82, 0.38],
    [1, 0.06],
    [1.2, 0.14],
  ],
  s2: [
    [0, 0.14],
    [0.13, 0.06],
    [0.32, -0.08],
    [0.44, -0.12],
    [0.6, 0.1],
    [0.74, 0.2],
    [0.9, 0.1],
    [1.2, 0.14],
  ],
  sc: [
    [0, 0.1],
    [0.13, 0.3],
    [0.34, -0.25],
    [0.56, -0.55],
    [0.68, -0.35],
    [0.8, 0.25],
    [1.2, 0.1],
  ],
  np: [
    [0, 0.95],
    [0.11, 1.1],
    [0.19, 1.25],
    [0.26, 1.06],
    [0.34, 0.83],
    [0.42, 0.66],
    [0.52, 0.58],
    [0.6, 0.68],
    [0.7, 0.85],
    [0.85, 1],
    [1.2, 0.9],
  ],
  hp: [
    [0, 0.05],
    [0.2, -0.04],
    [0.42, 0.06],
    [0.62, 0.2],
    [0.8, 0.1],
    [1.2, 0.05],
  ],
  kn: [
    [0, 0.32],
    [0.42, 0.08],
    [0.6, 0.12],
    [0.86, 0.32],
  ],
  fa: [
    [0, 3.02],
    [0.16, 2.7],
    [0.26, 1.35],
    [0.38, 1.25],
    [0.52, 2.05],
    [0.64, 2.1],
    [0.72, 1.95],
    [0.84, 1.62],
    [1.2, 1.58],
  ],
  ft: [
    [0, 0],
    [0.18, 0.2],
    [0.28, 0.95],
    [0.42, 0.75],
    [0.56, -0.15],
    [0.66, -0.05],
    [0.74, 0],
  ],
  ha: [
    [0, 3.09],
    [0.14, 3.05],
    [0.24, 2.55],
    [0.34, 1.7],
    [0.41, 1.02],
    [0.48, 0.62],
    [0.56, 1.0],
    [0.68, 1.95],
    [0.8, 2.15],
    [0.92, 2.8],
    [1.1, 3.09],
  ],
  ht: [
    [0, 0],
    [0.26, 0],
    [0.36, 0.35],
    [0.43, 0.95],
    [0.52, 0.95],
    [0.64, 0.45],
    [0.76, -0.05],
    [0.84, 0],
  ],
  t0: [
    [0, -0.3],
    [0.14, -0.25],
    [0.34, -0.05],
    [0.48, 0.18],
    [0.64, 0.62],
    [0.8, 0.7],
    [1.0, 0.1],
    [1.2, -0.3],
  ],
  t1: [
    [0, 0.2],
    [0.2, 0.1],
    [0.42, -0.25],
    [0.6, 0.15],
    [0.78, 0.6],
    [0.95, 0.45],
    [1.2, 0.2],
  ],
};
export function addPoses(P, HF, HH) {
  const PI = Math.PI;
  P.walk = {
    ...P.stand,
    hip: [0, 2.34, -1.35],
    sh: 0.97,
    sp: [0, 0.15, 0.17],
    f: [0.33, 0.13, 0.13, HF, 0, 0],
    h: [0.36, 0.13, -0.06, HH, 0, 0],
    tail: [0, 0.12, -0.12, 1.0],
    hp: 0.06,
    np: 0.42,
    la: 0.35,
  };
  P.loaf = {
    ...P.lie,
    hip: [0, 0.78, -1.42],
    sh: 0.29,
    sp: [0.08, 0.18, 0.17],
    f: [0.15, 0.15, 0.02, 0.12, 2.8, 0],
    fd: [0, 0],
    h: [0.46, 0.12, 0.87, PI - 0.05, 0, 0.12],
    tail: [1.2, 2.4, -0.35, 0.3],
    hp: 0.04,
    np: 0.45,
    ey: 0.72,
  };
  P.sleep = {
    ...P.lie,
    hip: [0, 0.73, -1.2],
    sh: 0.25,
    sp: [0.04, 0.06, 0.1],
    cu: 2.05,
    ro: 0.1,
    kn: 0,
    f: [0.05, 0.12, 0.45, PI - 0.19, 0, -0.2],
    fd: [0, 0],
    h: [0.27, 0.12, 0.54, PI - 0.05, 0, 0.1],
    hd: [0, 0.3],
    tail: [1.3, 2.7, -0.35, 0.3],
    hp: 0.14,
    hy: 0.95,
    hr: -0.25,
    np: 1.45,
    la: 0,
    ey: 0,
    bz: 1.9,
  };
  P.knead = {
    ...P.lie,
    hip: [0, 0.77, -1.2],
    sh: 0.48,
    sp: [0.12, 0.26, 0.18],
    f: [0.2, 0.13, 0.53, 2.45, 0, 0],
    fd: [0, 0],
    hp: 0.12,
    np: 0.42,
    ey: 0.4,
    la: 0.4,
    tail: [0.3, 1.2, -0.3, 0.3],
  };
  P.leap = {
    ...P.stand,
    hip: [0, 1.75, -1.35],
    sh: 1,
    sp: [-0.1, -0.1, -0.1],
    f: [0.28, 0.75, 0.95, -0.5, 0.4, 0],
    h: [0.32, 0.45, -1.15, -0.2, 0.6, 0],
    tail: [0, 0.1, 0.3, 0.2],
    hp: 0,
    np: 0.5,
  };
  // reared up at the scratching post: weight on the hind feet, back long, front paws on the rope (den.js puts them there)
  P.scratch = {
    ...P.stand,
    hip: [0, 2.12, -1.42],
    sh: 2.02,
    sp: [-0.08, -0.1, -0.06],
    sc: -0.3,
    f: [0.22, 0.13, 0.9, PI + 0.75, -1.45, 0],
    h: [0.38, 0.13, -0.02, HH + 0.25, 0, 0.1],
    kn: 0.2,
    tail: [0, 0.3, 0.9, 0.5],
    hp: -0.32,
    np: 0.3,
    la: 0.15,
  };
  P.land = { ...P.crouch, sh: 0.42, f: [0.3, 0.12, 0.5, HF - 0.35, 0, 0], np: 0.9 };
  for (const k in P) P[k] = { ...PD, ...P[k] };
  return P;
}
// a cat gets up front end first, and folds down through a sit
// which position can follow which; she always takes the shortest natural way round
const NEXT = {
  stand: ['sit', 'walk', 'stretch', 'crouch', 'scratch', 'lie'],
  scratch: ['stand'],
  walk: ['stand', 'sit', 'crouch'],
  stretch: ['stand'],
  sit: ['stand', 'lie', 'crouch', 'loaf', 'knead'],
  crouch: ['sit', 'stand', 'walk', 'lie', 'loaf'],
  land: ['crouch', 'sit', 'stand'],
  leap: ['land'],
  lie: ['sit', 'loaf', 'knead', 'sleep', 'crouch'],
  loaf: ['lie', 'sit', 'crouch'],
  knead: ['lie', 'sit', 'crouch'],
  sleep: ['lie'],
};
// seconds, where no STAGE below says otherwise
const TIME = {
  sit: 0.7,
  stand: 0.6,
  walk: 0.4,
  stretch: 1,
  scratch: 0.8,
  lie: 0.8,
  crouch: 0.46,
  loaf: 0.9,
  knead: 0.8,
  sleep: 2.4,
};
export function route(from, to) {
  if (from === to) return [[to, 0.4]];
  const seen = { [from]: null },
    q = [from];
  while (q.length) {
    const a = q.shift();
    if (a === to) break;
    for (const b of NEXT[a] || ['sit'])
      if (!(b in seen)) {
        seen[b] = a;
        q.push(b);
      }
  }
  if (!(to in seen)) return [[to, 0.8]];
  const p = [];
  for (let n = to; n !== from; n = seen[n]) p.unshift([n, TIME[n] || 0.8]);
  return p;
}
// Sitting and rising happen in stages, not all at once. [start,end] of each part as a share of the whole; g adds the weight shifts in between.
const bump = (k, a, b) => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI) ** 2);
export const STAGE = {
  sit: {
    d: 0.88,
    fall: 1.25,
    t: {
      hipy: [0.1, 0.62],
      hip: [0.05, 0.6],
      sp: [0.02, 0.66],
      sh: [0.26, 0.74],
      h: [0.16, 0.56],
      kn: [0.1, 0.6],
      f: [0.3, 0.75],
      sc: [0.2, 0.7],
      np: [0.1, 0.94],
      hp: [0.1, 0.8],
      drop: [0.12, 0.62],
      wrap: [0.5, 1],
    },
    g: (P, k) => {
      P.np += 0.2 * bump(k, 0.04, 0.52);
      P.sh -= 0.035 * bump(k, 0.02, 0.4);
      P.hip[1] -= 0.035 * bump(k, 0.54, 0.82);
      P.sp[1] += 0.05 * bump(k, 0.5, 0.86);
    },
  },
  lie: {
    d: 1.15,
    fall: 1.25,
    t: {
      hipy: [0.45, 0.9],
      hip: [0.06, 0.7],
      sp: [0.06, 0.72],
      sh: [0.03, 0.74],
      h: [0.1, 0.6],
      kn: [0.1, 0.6],
      f: [0.34, 0.74],
      fd: [0.3, 0.7],
      sc: [0.2, 0.7],
      np: [0.45, 0.92],
      hp: [0.2, 0.8],
      drop: [0.3, 0.9],
      wrap: [0.55, 1],
    },
    g: (P, k) => {
      P.np += 0.24 * bump(k, 0.03, 0.62);
      P.sh -= 0.05 * bump(k, 0.12, 0.4);
      P.sh -= 0.03 * bump(k, 0.66, 0.9);
      P.hip[1] -= 0.02 * bump(k, 0.72, 0.95);
      P.ro += 0.045 * (bump(k, 0.04, 0.3) - bump(k, 0.22, 0.48)) + 0.07 * bump(k, 0.66, 0.98);
    },
  },
  rise: {
    d: 0.85,
    fall: 0.85,
    t: {
      hipy: [0.08, 0.55],
      hip: [0.08, 0.74],
      sp: [0.16, 0.84],
      sh: [0.1, 0.8],
      h: [0.1, 0.6],
      kn: [0.1, 0.6],
      f: [0.08, 0.46],
      fd: [0.1, 0.5],
      sc: [0.2, 0.8],
      np: [0.3, 0.92],
      hp: [0.1, 0.7],
      drop: [0.2, 0.8],
      wrap: [0.4, 1],
    },
    g: (P, k) => {
      P.np -= 0.1 * bump(k, 0, 0.24);
      P.np += 0.14 * bump(k, 0.18, 0.7);
      P.ro += 0.05 * (bump(k, 0.06, 0.34) - bump(k, 0.26, 0.56));
      P.sh -= 0.03 * bump(k, 0.34, 0.62);
      P.hip[1] -= 0.02 * bump(k, 0.6, 0.92);
    },
  },
  // turns her head to her flank, curls round after it, chin down, eyes last
  sleep: {
    d: 2.7,
    t: {
      hy: [0, 0.46],
      cu: [0.08, 0.74],
      ro: [0.25, 0.8],
      hr: [0.35, 0.9],
      hipy: [0.2, 0.7],
      hip: [0.1, 0.7],
      sp: [0.1, 0.7],
      sh: [0.24, 0.84],
      np: [0.5, 0.94],
      hp: [0.46, 0.92],
      f: [0.12, 0.7],
      fd: [0.1, 0.5],
      h: [0.15, 0.7],
      hd: [0.15, 0.7],
      kn: [0.2, 0.7],
      drop: [0.2, 0.8],
      wrap: [0.28, 0.92],
      ey: [0.48, 1],
      la: [0, 0.4],
      bz: [0.6, 1],
    },
    g: (P, k) => {
      P.sh += 0.03 * bump(k, 0.1, 0.45);
      P.sh -= 0.018 * bump(k, 0.84, 1);
      P.hip[1] -= 0.015 * bump(k, 0.55, 0.85);
    },
  },
  wake: {
    d: 1.9,
    t: {
      ey: [0, 0.34],
      np: [0.1, 0.5],
      hp: [0.06, 0.46],
      hr: [0.05, 0.42],
      hy: [0.2, 0.66],
      la: [0.55, 1],
      cu: [0.26, 0.9],
      ro: [0.3, 0.85],
      sh: [0.18, 0.8],
      hipy: [0.3, 0.85],
      hip: [0.25, 0.9],
      sp: [0.3, 0.9],
      f: [0.35, 0.92],
      fd: [0.4, 0.92],
      h: [0.3, 0.85],
      hd: [0.3, 0.85],
      kn: [0.3, 0.85],
      drop: [0.45, 1],
      wrap: [0.45, 1],
      bz: [0, 0.4],
    },
    g: (P, k) => {
      P.np -= 0.12 * bump(k, 0.3, 0.75);
      P.sh += 0.02 * bump(k, 0.25, 0.6);
    },
  },
  // paws walk out first, then the chest sinks between them while the rump stays up and pulls back
  stretch: {
    d: 1.1,
    t: {
      hipy: [0.1, 0.62],
      hip: [0.3, 1],
      sp: [0.3, 0.95],
      sh: [0.16, 0.86],
      sc: [0.1, 0.8],
      f: [0.28, 0.72],
      h: [0.3, 0.9],
      np: [0.1, 0.6],
      hp: [0.4, 0.9],
      drop: [0.2, 0.9],
      wrap: [0.2, 0.9],
    },
    g: (P, k) => {
      P.np += 0.16 * bump(k, 0.0, 0.6);
      P.ro += 0.04 * (bump(k, 0.03, 0.3) - bump(k, 0.2, 0.5));
    },
  },
  loaf: {
    d: 1.15,
    t: {
      f: [0.1, 0.66],
      fd: [0.3, 0.8],
      sh: [0.18, 0.74],
      sp: [0.28, 0.92],
      hipy: [0.35, 0.95],
      hip: [0.2, 0.9],
      h: [0.3, 0.9],
      np: [0.45, 1],
      hp: [0.2, 0.8],
      ey: [0.6, 1],
      drop: [0.2, 0.8],
      wrap: [0.35, 1],
    },
    g: (P, k) => {
      P.sh += 0.045 * bump(k, 0.0, 0.55);
      P.np += 0.14 * bump(k, 0.02, 0.6);
      P.ro += 0.055 * (bump(k, 0.05, 0.38) - bump(k, 0.28, 0.62)) + 0.03 * bump(k, 0.7, 1);
    },
  },
  // up the post: a dip, then the chest swings up over the hind legs
  rear: {
    d: 0.8,
    t: {
      hipy: [0.1, 0.8],
      hip: [0.05, 0.8],
      sp: [0.2, 0.95],
      sh: [0.08, 0.86],
      sc: [0.2, 0.9],
      f: [0.2, 0.62],
      h: [0.1, 0.7],
      kn: [0.1, 0.7],
      np: [0.1, 0.8],
      hp: [0, 0.45],
      drop: [0, 0.8],
      wrap: [0, 0.8],
    },
    g: (P, k) => {
      P.hip[1] -= 0.26 * bump(k, 0, 0.5);
      P.sh -= 0.05 * bump(k, 0, 0.24);
    },
  },
  // and down again, front paws first
  drop: {
    d: 0.85,
    t: {
      hipy: [0.3, 1],
      hip: [0.1, 0.9],
      sp: [0.05, 0.6],
      sh: [0, 0.42],
      sc: [0, 0.5],
      f: [0.02, 0.3],
      h: [0.2, 0.9],
      kn: [0.2, 0.9],
      np: [0, 0.6],
      hp: [0, 0.5],
      drop: [0.1, 0.9],
      wrap: [0.1, 0.9],
    },
    g: (P, k) => {
      P.sh -= 0.2 * bump(k, 0.3, 0.95);
      P.hip[1] -= 0.16 * bump(k, 0.2, 0.9);
      P.hp += 0.3 * bump(k, 0, 0.6);
      P.np += 0.35 * bump(k, 0.05, 0.9);
    },
  },
  up: {
    d: 0.55,
    fall: 0.85,
    t: {
      hipy: [0.14, 0.8],
      hip: [0.08, 0.85],
      sp: [0.1, 0.8],
      sh: [0, 0.62],
      h: [0.2, 0.7],
      kn: [0.15, 0.7],
      f: [0.05, 0.55],
      sc: [0, 0.5],
      np: [0.1, 0.95],
      hp: [0.1, 0.9],
      drop: [0.25, 1],
      wrap: [0, 0.5],
    },
    g: (P, k) => {
      P.np += 0.1 * bump(k, 0, 0.5);
      P.ro += 0.045 * (bump(k, 0.05, 0.4) - bump(k, 0.35, 0.75));
      P.hip[1] += 0.03 * bump(k, 0.6, 0.95);
    },
  },
  down: {
    d: 0.58,
    fall: 1.25,
    t: {
      hipy: [0.22, 0.92],
      hip: [0.1, 0.9],
      sp: [0.1, 0.9],
      sh: [0.02, 0.68],
      h: [0.3, 0.8],
      kn: [0.2, 0.8],
      f: [0.1, 0.6],
      sc: [0.1, 0.7],
      np: [0, 0.6],
      hp: [0, 0.7],
      drop: [0.2, 1],
      wrap: [0.2, 0.9],
    },
    g: (P, k) => {
      P.ro += 0.05 * (bump(k, 0.05, 0.45) - bump(k, 0.35, 0.8));
      P.sh -= 0.02 * bump(k, 0.55, 0.95);
    },
  },
  stand: {
    d: 0.84,
    t: {
      hipy: [0.08, 0.72],
      hip: [0.05, 0.78],
      sp: [0.04, 0.84],
      sh: [0.02, 0.72],
      h: [0.2, 0.66],
      kn: [0.15, 0.6],
      f: [0.1, 0.6],
      sc: [0, 0.5],
      np: [0.1, 1],
      hp: [0.2, 0.95],
      drop: [0.3, 1],
      wrap: [0, 0.5],
    },
    g: (P, k) => {
      P.np += 0.2 * bump(k, 0, 0.8);
      P.sh -= 0.07 * bump(k, 0, 0.66);
      P.hip[1] += 0.045 * bump(k, 0.48, 0.9);
    },
  },
};
export const stageOf = (a, b) =>
  b === 'scratch' ? STAGE.rear : a === 'scratch' ? STAGE.drop :
  b === 'sit' && (a === 'stand' || a === 'walk')
    ? STAGE.sit
    : b === 'stand' && a === 'sit'
      ? STAGE.stand
      : b === 'stand' && a === 'crouch'
        ? STAGE.up
        : b === 'crouch' && a === 'stand'
          ? STAGE.down
          : (b === 'lie' || b === 'loaf' || b === 'knead') && (a === 'sit' || a === 'stand')
            ? STAGE.lie
            : b === 'sit' && (a === 'lie' || a === 'loaf' || a === 'knead')
              ? STAGE.rise
              : b === 'stretch' && a === 'stand'
                ? STAGE.stretch
                : b === 'loaf' && a === 'lie'
                  ? STAGE.loaf
                  : b === 'sleep' && a === 'lie'
                    ? STAGE.sleep
                    : a === 'sleep' && b === 'lie'
                      ? STAGE.wake
                      : null;
export const staged = (a, b, k, S) => {
  const o = {},
    T = S.t,
    e = (q) => {
      const w = T[q] || [0, 1];
      return ss(0, 1, clamp((k - w[0]) / (w[1] - w[0])) ** (S.fall && (q === 'hipy' || q === 'sh') ? S.fall : 1));
    };
  for (const q in a) {
    const c = e(q);
    o[q] = Array.isArray(a[q])
      ? a[q].map((v, i) => {
          const u = q === 'tail' ? (i < 2 ? e('wrap') : e('drop')) : q === 'hip' && i === 1 ? e('hipy') : c;
          return v + (b[q][i] - v) * u;
        })
      : a[q] + (b[q] - a[q]) * c;
  }
  S.g(o, k);
  return o;
};
export const HOLD = { groom: 10.4, yawn: 3.75, wiggle: 1, pounce: 1.26, stretch: 3 };
Object.assign(HOLD, { gaze: 0.65, hop: 2, turn: 6, claw: 4.6, pleased: 1.5 }); // on her furniture, see den.js
HOLD.sniff = 5.4; // nose down to something on the floor (errand), and eating it
/** one round of washing: lick, lick, two wipes over the ear */
const WASH = 4.9;
/** how fast the clock of an act runs; toys.ts reads the time of the sniff, so that one is sped up here */
const RATE = { sniff: 1.35 };
const BASE = { groom: ['sit', 'lie', 'loaf'], yawn: ['sit', 'lie', 'loaf', 'stand'] };
const pulse = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));
// The yawn, moment by moment (seconds): a breath in and heavy lids, the mouth opens slowly and then wide, a held peak, a quick close, a lick, two slow blinks
const YAWN = {
  jw: [
    [0.35, 0],
    [0.7, 0.07],
    [1.2, 0.34],
    [1.8, 0.96],
    [2.05, 1],
    [2.55, 0.98],
    [2.95, 0.16],
    [3.15, 0],
  ],
  hp: [
    [0, 0],
    [0.45, 0.07],
    [0.9, -0.05],
    [1.8, -0.62],
    [2.2, -0.7],
    [2.6, -0.66],
    [3.2, -0.06],
    [3.5, 0.05],
    [4.3, 0],
  ],
  np: [
    [0.2, 0],
    [0.6, 0.05],
    [1.9, -0.2],
    [2.6, -0.18],
    [3.4, 0.02],
    [4.2, 0],
  ],
  hr: [
    [0.7, 0],
    [1.9, 1],
    [2.6, 0.9],
    [3.6, 0],
  ],
  ey: [
    [0, 1],
    [0.5, 0.5],
    [0.9, 0.42],
    [1.35, 0],
    [2.95, 0],
    [3.3, 0.45],
    [3.5, 0.4],
    [3.65, 0],
    [3.8, 0],
    [4.05, 0.7],
    [4.2, 0.6],
    [4.5, 1],
  ],
  sq: [
    [0.9, 0],
    [1.75, 0.95],
    [2.1, 1],
    [2.6, 0.95],
    [3.15, 0],
  ],
  ef: [
    [0.5, 0],
    [0.95, 0.2],
    [1.75, 0.97],
    [2.05, 1],
    [2.7, 0.96],
    [3.3, 0.4],
    [4.0, 0],
  ],
  wf: [
    [0.4, 0],
    [0.8, 0.12],
    [1.8, 1],
    [2.6, 0.95],
    [3.2, 0.1],
    [3.6, 0],
  ],
  tg: [
    [3.2, 0],
    [3.38, 1],
    [3.5, 0.9],
    [3.68, 0],
  ],
};
// one wipe of the paw, in her head's own space: up past the cheek, over the ear, down across the eye to the lips
const WIPE = {
  x: [
    [0, -0.12],
    [0.28, -0.52],
    [0.46, -0.5],
    [0.7, -0.36],
    [1, -0.12],
  ],
  y: [
    [0, 2.12],
    [0.28, 2.8],
    [0.46, 3.16],
    [0.7, 2.82],
    [1, 2.12],
  ],
  z: [
    [0, 1.05],
    [0.28, 0.76],
    [0.46, 0.5],
    [0.7, 0.8],
    [1, 1.05],
  ],
  m: [
    [0, -0.7],
    [0.46, -0.4],
    [1, -0.7],
  ],
  u: [
    [0, 0],
    [0.46, 1],
    [1, 0],
  ],
  e: [
    [0.3, 0],
    [0.5, 0.9],
    [0.62, 1],
    [0.8, 0],
  ],
};
const yawnFace = (P, t, h, a) => {
  const g = (n) => keyed(YAWN[n], t),
    k = g('jw'),
    tr = Math.sin(t * 41) * ss(1.7, 2.0, t) * (1 - ss(2.45, 2.65, t));
  a.s ??= Math.sin(P.hy * 31 + P.np * 17) > 0 ? 1 : -1;
  P.jw = clamp(k + tr * 0.02);
  P.hp += (g('hp') + tr * 0.006) * h;
  P.np += g('np') * h;
  P.hr += 0.19 * a.s * g('hr') * h;
  P.hy -= 0.08 * a.s * g('hr') * h;
  P.ey = Math.min(P.ey, g('ey'));
  P.sq = [g('sq') + tr * 0.06, g('ef'), g('wf') + tr * 0.03];
  P.tg = g('tg');
  P.la *= 1 - 0.85 * g('hr');
};
export class Life {
  constructor(x) {
    Object.assign(this, x);
    this.act = null;
    this.queue = [];
    this.way = null;
    this.auto = true;
    this.idle = 0;
    this.dwell = 9;
    this.love = 0;
    this.lean = 0;
    this.zone = '';
    this.bat = null;
    this.gone = 0;
    this.trap = -9;
    this.lash = 0;
    this.toyT = 0;
    this.arch = 0;
    this.v = 0; // how fast she goes, see gait.js
    this.acc = 0;
    this.legs = 1;
    this.low = 0;
    this.mood = 'walk';
    this.wake = 0;
    this.den = new Den(this);
    this.feet.touch = this.touch;
    this.feet.clear = (x, z) => this.den.clear(x, z);
    this.feet.square = (a, b) => this.den.square(a, b);
    this.feet.perched = () => !!this.den.perch;
    this.feet.fence = (w) => this.den.fence(w);
    this.feet.tame = (r, to) => this.den.tame(r, to);
  }
  busy() {
    return !!(this.act || this.queue.length);
  }
  /** someone wants something of her: it shows at once, whatever she then does about it */
  hear() {
    if (!(this.heed < 0.6)) this.dip = 0;
    this.heed = 0;
  }
  // a plan is a list: pose names and act names, played in order
  plan(list, user) {
    if (user && !this.toy) this.hear();
    if (this.den.hold(() => this.plan(list, user), list)) return;
    this.halt = null;
    this.brisk = !!user;
    // asked again for what she is doing: she carries on, the wash a little longer
    if (user && list.length === 1 && this.act?.n === list[0] && list[0] !== 'stretch') {
      if (list[0] === 'groom' && this.act.d < 16) this.act.d += WASH;
      this.queue = [];
      return;
    }
    // at a run she has to brake first
    if (this.st.name === 'walk' && this.v > 5) return void (this.halt = () => this.plan(list, user));
    this.mood = 'walk';
    this.queue = [...list];
    this.act = null;
    this.way = null;
    this.idle = user ? -10 : 0;
    this.root.y = 0;
    this.next();
  }
  next() {
    const n = this.queue.shift();
    if (!n) return this.done && this.done();
    if (typeof n === 'object') return this.start(n.act, n);
    if (n in HOLD && n !== 'stretch') {
      const ok = BASE[n];
      if (ok && !ok.includes(this.st.name)) {
        this.queue.unshift(n);
        return this.go('sit');
      }
      return this.start(n);
    }
    this.go(n);
    if (n === 'stretch') this.start('stretch');
  }
  start(n, o = {}) {
    this.act = { n, t: 0, d: o.d || HOLD[n] || 6, ...o };
    if (!this.den.start(this.act)) return this.plan(['sit']);
    if (n === 'pounce') {
      const r = this.root,
        a = r.yaw;
      let L = o.far ?? 2.7;
      const from = Math.hypot(r.x, r.z - 0.6),
        off = (l) => {
          const x = r.x + Math.sin(a) * l,
            z = r.z + Math.cos(a) * l - 0.6,
            d = Math.hypot(x, z);
          return (Math.abs(x) > 5 || Math.abs(z) > 4 || d > 4.4) && d > from - l * 0.8; // stay on the rug, or head for it
        };
      while (L > 0 && off(L)) L -= 0.1;
      L = Math.max(0, L);
      this.feet.leap(Math.sin(a) * L, Math.cos(a) * L);
    }
  }
  go(n) {
    this.pose(n);
  }
  walkTo(x, z, then = [], mood = 'walk') {
    if (this.den.hold(() => this.walkTo(x, z, then, mood))) return;
    this.halt = null;
    this.setOff(mood);
    this.via = null;
    this.queue = then;
    this.act = null;
    this.way = [x, z];
    if (this.st.name !== 'walk') this.pose('walk');
  }
  /** the gait and the speed for this trip; no two are quite the same */
  setOff(mood) {
    this.mood = mood;
    this.pace = PACE[mood] * (0.9 + 0.2 * this.R());
    if (this.st.name !== 'walk') [this.gt, this.gr] = [mood === 'trot' ? 1 : 0, mood === 'run' ? 1 : 0];
  }
  spot() {
    const a = this.R() * 6.283,
      k = 0.6 + 0.4 * this.R();
    return [Math.cos(a) * 4.2 * k, Math.sin(a) * 2.9 * k + 0.6];
  }
  think() {
    const n = this.st.name,
      r = this.R(),
      pick = (...o) => {
        let s = o.reduce((a, v) => a + v[0], 0) * this.R();
        for (const [w, f] of o) {
          s -= w;
          if (s <= 0) return f();
        }
        o[0][1]();
      };
    const P =
      (...l) =>
      () =>
        this.plan(l);
    this.brisk = false;
    this.dwell = 4.5 + this.R() * 7;
    const own = this.den.think(n);
    if (own) return typeof own === 'string' ? this.plan([own]) : own();
    const stroll = () => {
      const m = this.R(),
        pause = this.R() < 0.45;
      // a look round, and off again
      if (pause) this.dwell = 3 + this.R() * 2.5;
      this.walkTo(...this.spot(), [pause ? 'stand' : this.R() < 0.75 ? 'sit' : 'loaf'], m < 0.4 ? 'stroll' : m < 0.85 ? 'walk' : 'trot');
    };
    if (n === 'sleep') {
      this.dwell = 5;
      return pick(
        [
          1.5,
          () => {
            this.dwell = 14 + this.R() * 20;
          },
        ],
        [1, P('yawn', 'stretch', 'sit')],
      );
    }
    if (n === 'sit')
      return pick(
        [2, P('groom')],
        [7, stroll],
        [2, P('loaf')],
        [1.5, P('yawn', 'lie')],
        [1, P('crouch', 'wiggle', 'pounce', 'sit')],
      );
    if (n === 'stand' || n === 'walk' || n === 'stretch')
      return pick([3, P('sit')], [4, stroll], [1, P('stretch', 'sit')]);
    if (n === 'crouch' || n === 'land') return pick([2, P('wiggle', 'pounce', 'sit')], [2, P('sit')]);
    if (n === 'knead') return pick([1, P('loaf')], [1, P('sleep')]);
    return pick(
      [1.7, P('sleep')],
      [1.7, P('groom')],
      [1.5, P('knead', 'loaf')],
      [1.5, P('yawn', 'stretch', 'stand')],
      [2, P('sit')],
    );
  }
  // ---- every frame, before the skeleton is solved
  update(dt, o) {
    this.den.update(dt);
    const st = this.st,
      r = this.root,
      settled = st.k === 1 && !st.q.length,
      // near enough done to begin the next thing: she does not wait for the last hair to lie down
      ready = settled || (st.k > 0.82 && !st.q.length && st.name !== 'walk' && this.feet.down());
    this.heed = (this.heed ?? 9) + dt;
    this.dip = (this.dip ?? 9) + dt;
    this.idle += dt;
    this.love += ((o.pet ? 1 : 0) - this.love) * (1 - Math.exp(-dt * (o.pet ? 1.6 : 0.55)));
    this.lash = Math.max(0, this.lash - dt * 0.5);
    this.wake = Math.max(0, this.wake - dt);
    if (this.act) {
      const a = this.act;
      if (a.t > 0 || a.n === 'pounce' || (a.n === 'hop' || a.n === 'claw' ? settled : ready))
        a.t += dt * (a.n === 'pounce' ? leapRate(a.t) : a.C ? a.C.rate : RATE[a.n] || 1);
      if (a.n === 'pounce') {
        if (a.t > 0.17 && !a.u) {
          a.u = 1;
          this.setPose('leap', 0.38, 1);
        }
        if (a.t > 0.62 && !a.l) {
          a.l = 1;
          this.setPose('land', 0.42, 1);
        }
      }
      if (a.t >= a.d || (a.n === 'pounce' && a.t > 0.95 && this.den.after)) {
        this.act = null;
        this.idle = Math.min(this.idle, 0);
        if (!this.den.end(a)) this.next();
      }
    } else if (this.queue.length && ready && !this.way && st.name !== 'walk') {
      a: {
        this.hold = (this.hold || 0) + dt;
        if (this.hold < (st.name === 'knead' ? this.kh || (this.kh = 8 + this.R() * 6) : this.brisk ? 0.04 : 0.45)) break a;
        this.kh = 0;
        this.hold = 0;
        this.next();
      }
    }
    // walking somewhere: the feet and the ground agree on speed
    if (st.name !== 'walk') {
      // the last of a turn runs out as her weight settles
      r.yr *= Math.exp(-dt * (this.feet.mv?.walked ? 9 : 3.5));
      r.yaw += r.yr * dt;
      this.feet.vx = this.feet.vz = 0;
      this.v = this.acc = 0;
      this.low *= Math.exp(-dt * 5);
    } else if (this.tread(dt, o.calm)) return;
    this.keep(dt);
    if (o.calm) return;
    if (this.toy && this.den.perch) {
      if (!this.busy()) this.den.leave(() => {});
      return;
    }
    if (this.toy && this.hunting) return this.hunt(dt, ready);
    if (this.toy) return this.play(dt, ready);
    if (
      this.auto &&
      settled &&
      !this.act &&
      !this.queue.length &&
      this.love < 0.25 &&
      this.idle > this.dwell &&
      (st.name !== 'walk' || this.idle > 18)
    ) {
      this.idle = 0;
      this.think();
    }
  }
  /** One moment of going somewhere: how fast, which way, in which gait. True if she is only rounding a corner. */
  tread(dt, calm) {
    const r = this.root,
      G = this.legs,
      sent = this.way && this.way === this.errandWay,
      hunting = !!(this.toy && this.hunting && !calm && !this.queue.length),
      prowl = hunting && this.prowl > 0;
    if (!this.way) {
      // out for a walk with no aim: on to somewhere ahead of her rather than about turn
      let best = -9;
      for (let i = 0; i < 6; i++) {
        const q = this.spot(),
          l = Math.hypot(q[0] - r.x, q[1] - r.z),
          s = Math.min(l, 4) - 1.6 * Math.abs(wrap(Math.atan2(q[0] - r.x, q[1] - r.z) - r.yaw));
        if (s > best) [best, this.way] = [s, q];
      }
      this.setOff(this.mood);
    }
    const [tx, tz] = this.touch.steer(r, this.way, this.hunting),
      dx = tx - r.x,
      dz = tz - r.z,
      d = Math.hypot(dx, dz),
      w = d < 0.3 ? 0 : wrap(Math.atan2(dx, dz) - r.yaw),
      a = Math.abs(w),
      mood = calm ? 'calm' : prowl ? 'stalk' : this.mood,
      gear = mood === 'run' ? 2 : mood === 'trot' ? 1 : 0,
      brake = PUSH.down[Math.max(gear, this.v > 13 ? 2 : this.v > 8 ? 1 : 0)] * 0.72,
      reach = (s, v = HALT) => Math.sqrt(v * v + 2 * brake * Math.max(0, s - this.v * 0.05));
    // how far there is to go: she stops short of what she came for, and not at all if she is only out for a walk
    const near = sent ? this.near : hunting ? this.stop : 0.4,
      on = !sent && !hunting && !this.queue.length && !(this.auto && this.idle > 0),
      there = d < near + 0.12 && !this.via;
    let v = (calm ? PACE.calm : prowl ? PACE.stalk : this.pace || PACE[mood]);
    if (this.via) {
      // she slows for the corner as much as it is one
      const c = this.via[0],
        bend = Math.abs(wrap(Math.atan2(c[0] - tx, c[1] - tz) - Math.atan2(dx, dz)));
      v = Math.min(v, reach(d - 1.5, mix(12, 5, ss(0.2, 1.3, bend))));
    }
    else if (!on) v = Math.min(v, reach(d - near));
    // no tighter a bend than she can hold; what lies behind her she turns to first
    const most = Math.min(PUSH.turn, PUSH.grip / Math.max(this.v, 1)) * (calm ? 0.5 : prowl ? 0.6 : 1);
    if (a > 0.1) v = Math.min(v, Math.max(0.8, (0.85 * most * d) / (2 * Math.sin(Math.min(a, 1.57)))));
    if (a > 1.1) v = Math.min(v, mix(3, 0.6, ss(1.1, 1.9, a)));
    // the rug is where she plays: she does not shoot off the edge of it
    if (hunting) {
      const x = r.x,
        z = r.z - 0.6,
        s = Math.sin(r.yaw),
        c = Math.cos(r.yaw),
        b = x * s + z * c,
        q = b * b + 4.1 * 4.1 - x * x - z * z;
      v = Math.min(v, q <= 0 ? (b > 0 ? 0 : 6) : reach(Math.sqrt(q) - b, 0));
    }
    if (this.halt || there) v = 0;
    const was = this.v;
    // the push builds up over a step, it is not there at once
    const force = Math.max(12, Math.abs(this.acc)) + 520 * dt;
    this.v += clamp(v - was, -Math.min(brake / 0.72, force) * dt, Math.min(PUSH.up[gear], force) * dt);
    this.acc += ((this.v - was) / Math.max(dt, 0.001) - this.acc) * (1 - Math.exp(-dt * 14));
    // turning or creeping along she walks, whatever she is up to
    const kind = this.v < 4 && v < 5 ? 0 : gear,
      ease = 1 - Math.exp(-dt * 11);
    this.gt = (this.gt || 0) + ((kind === 1 ? 1 : 0) - (this.gt || 0)) * ease;
    this.gr = (this.gr || 0) + ((kind === 2 ? 1 : 0) - (this.gr || 0)) * ease;
    this.low += ((prowl ? 1 : 0) - this.low) * (1 - Math.exp(-dt * 6));
    if (prowl) this.prowl -= dt;
    const aim = clamp(w * 4.2, -most, most),
      yr = aim * mix(0.35, 1, this.feet.give(Math.sign(w)));
    r.yr += clamp((yr - r.yr) * (1 - Math.exp(-dt * 14)), -19 * dt, 19 * dt);
    r.yaw += r.yr * dt;
    // turning on the spot her haunches stay where they are and her chest swings round them
    const sp = this.v * G,
      side = 0.55 * G * r.yr * ss(4, 0.5, this.v),
      vx = Math.sin(r.yaw) * sp + Math.cos(r.yaw) * side,
      vz = Math.cos(r.yaw) * sp - Math.sin(r.yaw) * side;
    this.feet.vx = vx;
    this.feet.vz = vz;
    this.feet.gait = gaitOf(this.v, aim, this.gt, this.gr, v);
    this.feet.push = [Math.sin(r.yaw) * this.acc * G, Math.cos(r.yaw) * this.acc * G];
    r.x += vx * dt;
    r.z += vz * dt;
    this.wt = (this.wt || 0) + dt;
    if (this.halt) {
      if (this.v < 3) {
        const f = this.halt;
        this.halt = null;
        f();
      }
      return;
    }
    if (this.via && d < 1.5) {
      // round the corner first, then on to what she came for
      this.way = this.via.shift() || this.way;
      if (!this.via.length) this.via = null;
      this.errandWay = this.way;
      return true;
    }
    // she arrives facing it
    if (sent && there && a < 0.25 && this.v < 3) this.wt = 99;
    if ((!sent && !hunting && d < (on ? 1 : near + 0.12)) || this.wt > 16) {
      this.wt = 0;
      this.way = null;
      if (this.queue.length || (this.auto && this.idle > 0)) {
        const q = this.queue.length ? this.queue : ['sit'];
        this.queue = q;
        this.idle = Math.min(this.idle, 0);
        this.next();
      }
    }
  }
  /** turning, or left standing where something interrupted her: she shuffles clear of the furniture */
  keep(dt) {
    const r = this.root,
      n = this.act?.n;
    if (this.den.perch || this.feet.mv || n === 'hop' || n === 'claw' || this.st.name === 'scratch') return;
    const o = this.touch.room(r, r.yaw),
      k = 1 - Math.exp(-dt * 4);
    r.x += o.x * k;
    r.z += o.z * k;
  }
  play(dt, settled) {
    const st = this.st,
      r = this.root,
      t = this.toy,
      dx = t.x - r.x,
      dz = t.z - r.z,
      d = Math.hypot(dx, dz),
      w = wrap(Math.atan2(dx, dz) - r.yaw);
    this.brisk = true;
    this.toyT += dt;
    this.gone = Math.max(0, this.gone - dt);
    if (this.act || this.queue.length) return;
    if (st.name === 'walk' && st.k === 1) {
      if (this.toyT > 0.25) {
        this.way = null;
        this.pose('sit');
        this.toyT = 0;
      }
      return;
    }
    if (settled && ['lie', 'loaf', 'knead', 'sleep', 'stretch'].includes(st.name) && this.toyT > (st.name === 'sleep' ? 0.6 : 0.2)) {
      this.pose(st.name === 'sleep' ? 'lie' : 'crouch');
      this.toyT = 0;
      return;
    }
    const high = t.y > 1.1;
    // it hangs above her head: up she sits, to get at it
    if (settled && high && st.name === 'crouch' && this.toyT > 0.3 && d < 2.6) {
      this.pose('sit');
      this.toyT = 0;
      return;
    }
    if (Math.abs(w) > 0.25 && d > 0.8) {
      r.yr += (clamp(w * 3, -2.4, 2.4) - r.yr) * (1 - Math.exp(-dt * 10));
    }
    if (settled && d > 2.1 && t.y < 2 && Math.abs(w) < 0.35 && this.gone <= 0 && this.toyT > 0.5) {
      this.toyT = 0;
      this.gone = 1.2 + 2 * this.R();
      this.plan(
        [
          ...(st.name === 'crouch' ? [] : ['crouch']),
          { act: 'wiggle', d: 0.55 + 0.7 * this.R() },
          { act: 'pounce', far: clamp(d - (high ? 2.1 : 1.7), 0.5, 2.6) },
          high ? 'sit' : 'crouch',
        ],
        1,
      );
      return;
    }
    if (!this.bat && d < 2.35 && d > 0.9 && t.y < (['sit', 'stand'].includes(st.name) && st.k > 0.7 ? 3.4 : 1.5) && Math.abs(w) < 0.8 && this.toyT > 0.14) {
      // two or three quick swats, one paw and then the other, and a moment to see what it does
      const more = this.toyT < 0.6 && this.swats > 0;
      this.swats = more ? this.swats - 1 : Math.floor(this.R() * 3);
      this.toyT = this.swats ? 0 : -0.35 - 0.9 * this.R();
      this.bat = { t: 0, s: more && Math.abs(w) < 0.5 ? (this.paw === 'L' ? 'R' : 'L') : w > 0 ? 'L' : 'R' };
      this.paw = this.bat.s;
    }
  }
  // ---- the playground: things the room asks of her (used through picha.goTo / picha.setPrey)
  /** Walk to a spot, stop `near` short of it, then do `then`. */
  errand(x, z, near, then) {
    this.hear();
    if (this.den.hold(() => this.errand(x, z, near, then))) return;
    this.brisk = true;
    // called, or off to her things, she trots; for a treat she may well run
    this.walkTo(x, z, then, then.includes('sniff') && this.R() < 0.45 ? 'run' : 'trot');
    this.errandWay = this.way;
    this.errandAt = [x, z];
    this.near = near;
    this.wt = 0;
    this.hold = 0;
    this.idle = -25;
    this.root.y = 0;
  }
  /** at the edge of the rug and facing off it */
  atEdge() {
    const r = this.root;
    return Math.hypot(r.x, r.z - 0.6) > 3.8 && r.x * Math.sin(r.yaw) + (r.z - 0.6) * Math.cos(r.yaw) > 0;
  }
  /** Like play(), for something that runs along the floor: she walks after it first. */
  hunt(dt, settled) {
    const st = this.st,
      r = this.root,
      dx = this.toy.x - r.x,
      dz = this.toy.z - r.z,
      d = Math.hypot(dx, dz),
      w = Math.abs(wrap(Math.atan2(dx, dz) - r.yaw));
    if (this.act || this.queue.length) return this.play(dt, settled);
    if (st.name === 'walk' || st.q.some((q) => q[0] === 'walk')) {
      this.way = [this.toy.x, this.toy.z];
      this.wt = 0;
      this.toyT += dt;
      // near enough to stalk, or nowhere left to go
      if (st.name === 'walk' && st.k === 1 && (w < 0.5 || d < 1.2) && this.v < 4 && (d < this.stop + 0.3 || (this.atEdge() && this.v < 1))) {
        this.way = null;
        this.brisk = true;
        this.pose('crouch');
        this.toyT = 0.3;
      }
      return;
    }
    // off again as soon as it moves, even half-way down into a crouch
    const ready = settled || (st.name === 'crouch' && st.k > 0.4 && !this.feet.mv?.list.some((q) => !q.on) && !Object.values(this.feet.s).some((f) => f.sw));
    if (
      ready &&
      this.toyT > 0.25 &&
      (d > 4.3 || (w > 1.3 && d > 1.6)) &&
      Math.hypot(this.toy.x, this.toy.z - 0.6) < 4.6
    ) {
      this.toyT = 0;
      this.way = [this.toy.x, this.toy.z];
      this.wt = 0;
      this.setOff('run');
      // now and then she creeps up on it first; and either pounces or gets close enough to hit it
      this.prowl = d > 4 && w < 1 && this.R() < 0.45 ? 0.6 + 0.8 * this.R() : 0;
      this.low = this.prowl ? 1 : 0;
      this.stop = this.R() < 0.6 ? 2.9 : 2.05;
      this.pose('walk');
      return;
    }
    this.play(dt, settled);
  }
  nibble(P, a) {
    const r = this.root,
      [x, z] = this.errandAt || [r.x, r.z],
      w = clamp(wrap(Math.atan2(x - r.x, z - r.z) - r.yaw), -0.5, 0.5),
      k = pulse(a.t, 0, 0.6, a.d - 0.9, a.d - 0.1),
      eat = pulse(a.t, 1.5, 1.8, a.d - 1.6, a.d - 1.2),
      b = Math.sin(a.t * 13);
    P.la *= 1 - k;
    P.cu += w * 0.5 * k;
    P.hy += w * 0.5 * k;
    P.np += 0.42 * k;
    P.hp += (0.22 + 0.025 * b * (1 - eat) + 0.05 * Math.sin(a.t * 7) * eat) * k;
    P.sh -= 0.03 * k;
    P.jw = Math.max(P.jw, 0.12 * eat * (0.5 + 0.5 * Math.sin(a.t * 14)));
    P.tg = pulse(a.t, a.d - 1.1, a.d - 0.95, a.d - 0.7, a.d - 0.5);
    P.ey = Math.min(P.ey, 1 - 0.35 * k);
  }
  // ---- turns the current act into numbers on top of the pose. Returns paws that must reach a point.
  overlay(P, t, o) {
    const st = this.st,
      reach = {},
      a = this.act;
    const L = this.love,
      z = this.zone;
    this.bend = soft((this.weight ??= {}), 'bend', st.name === 'walk' ? this.root.yr * st.walk : 0, 11, o.dt);
    // spoken to: ears up, head up, a small shift of the weight, whatever she then decides
    if (!o.calm) {
      // (a spring, so that asking twice does not make her start twice)
      const on = this.heed < 0.42 && st.name !== 'leap' ? 1 : 0,
        q = on ? 34 : 9,
        w = st.name === 'sleep' ? 0.4 : 1;
      this.pv = ((this.pv || 0) + (on - (this.pk || 0)) * q * q * o.dt) / (1 + 2 * q * o.dt + q * q * o.dt * o.dt);
      this.pk = (this.pk || 0) + this.pv * o.dt;
      const k = this.pk;
      P.np -= 0.15 * k * w;
      P.hp -= 0.07 * k * w;
      P.er -= 0.42 * k;
      P.ey = Math.max(P.ey, 0.55 * k);
      P.dil = 0.55 * k;
      P.ta += 0.22 * pulse(this.dip, 0.12, 0.35, 0.6, 1.1);
      if (['sit', 'stand', 'crouch'].includes(st.name)) {
        const d = pulse(this.dip, 0, 0.12, 0.14, 0.36);
        P.sh -= 0.014 * d;
        P.hip = [P.hip[0], P.hip[1] - 0.045 * d, P.hip[2] + 0.03 * d];
      }
    }
    P.cu += 0.45 * Math.tanh(this.bend * 0.6);
    P.hy += 0.48 * Math.tanh(this.bend * 0.46);
    this.kw = clamp((this.kw || 0) + (st.name === 'knead' && st.k > 0.6 ? 1.6 : -2.2) * o.dt);
    if (this.kw > 0) {
      const k = ss(0, 1, this.kw);
      const w0 = t * 5.8 + 0.45 * Math.sin(t * 0.83) + 0.25 * Math.sin(t * 2.1 + 1),
        w = w0 - 0.32 * Math.cos(w0);
      for (const [n, f] of [
        ['fl', 0],
        ['fr', Math.PI],
      ]) {
        const u = ss(0.05, 0.95, 0.5 + 0.5 * Math.sin(w + f)),
          v = Math.max(0, Math.cos(w + f));
        P[n] = [...P[n]];
        P[n][1] += 0.185 * u * k;
        P[n][2] += (0.19 * u - 0.12) * k + 0.07 * v * u * k;
        P[n][3] += -0.4 * u * k;
        P[n][4] += (0.8 * u * u - 0.16 * (1 - u)) * k;
      }
      // the pressing side sinks, the lifting side rises, and the head sways after it
      const r = Math.sin(w - 0.25);
      P.ro += r * 0.07 * k;
      P.cu += r * 0.045 * k;
      P.hr -= Math.sin(w - 0.8) * 0.05 * k;
      P.hip = [P.hip[0] + r * 0.03 * k, P.hip[1], P.hip[2]];
      P.sh += Math.cos(2 * w) * 0.01 * k;
      P.hp += Math.cos(2 * w - 0.7) * 0.018 * k;
    }
    if (st.name === 'sleep' && st.k === 1) {
      const d = (t * 0.071) % 1;
      if (d < 0.05) {
        P.fr = [...P.fr];
        P.fr[1] += Math.abs(Math.sin(d * 120)) * 0.035;
        P.er += Math.sin(d * 160) * 0.3;
      }
      if (L > 0.3) P.hp -= 0.1 * L;
    }
    {
      const on = st.k === 1 && !a && st.name !== 'walk' && !this.queue.length ? 1 : 0;
      this.still = (this.still || 0) + (on - (this.still || 0)) * (1 - Math.exp(-o.dt * 1.6));
      const k = this.still,
        up = ['sit', 'stand', 'crouch'].includes(st.name) ? 1 : 0;
      this.sN = (this.sN ?? 6) - o.dt;
      if (this.sN < 0) {
        this.sN = 4 + this.R() * 7;
        this.sT = (this.sT > 0 ? -1 : 1) * (0.4 + 0.6 * this.R());
      }
      const w = 3.6,
        h = o.dt;
      this.sV =
        ((this.sV || 0) + ((this.sT || 0) - (this.sX || 0)) * w * w * h) / (1 + 2 * w * h + w * w * h * h);
      this.sX = (this.sX || 0) + this.sV * h;
      const n = Math.sin(t * 1.07) + 0.6 * Math.sin(t * 0.61 + 2) + 0.4 * Math.sin(t * 1.83 + 1),
        X = (this.sX * (st.name === 'stand' ? 0.085 : 0.05) + n * 0.011) * k * up;
      P.hip = [P.hip[0] + X, P.hip[1], P.hip[2] + Math.sin(t * 0.73) * 0.012 * k * up];
      P.ro -= X * 0.55;
      P.cu -= X * 0.35;
      P.hr += X * 0.3;
      const b = Math.sin(o.br || 0),
        b2 = Math.sin((o.br || 0) - 0.5);
      P.sh += b * (up ? 0.004 : 0.008) * k;
      P.hp -= b2 * 0.01 * k;
      if (!up) P.hr += this.sX * 0.03 * k * (st.name === 'sleep' ? 0.4 : 1);
    }
    this.den.overlay(P, a, t);
    if (a)
      switch (a.n) {
        case 'yawn':
          yawnFace(P, a.t * 1.2, 1, a);
          break;
        case 'stretch': {
          const k = pulse(a.t, 0.05, 0.65, 2.1, 2.9);
          P.hip = [P.hip[0], P.hip[1] + 0.05 * k, P.hip[2] - 0.16 * k];
          P.sh -= 0.05 * k;
          P.sp = [P.sp[0] - 0.05 * k, P.sp[1] - 0.07 * k, P.sp[2] - 0.04 * k];
          yawnFace(P, a.t * 1.4 + 0.1, 0.6, a);
          P.la *= 1 - k;
          break;
        }
        case 'wiggle': {
          const k = pulse(a.t / a.d, 0, 0.3, 0.84, 1),
            s = Math.sin(a.t * 19 + 1.1 * Math.sin(a.t * 4.3));
          for (const [f, g] of [
            ['hL', 1],
            ['hR', -1],
          ]) {
            const o = this.feet.s[f];
            if (!o.sw) o.y = Math.max(o.y, Math.max(0, s * g - 0.25) * 0.075 * k);
          }
          P.hip = [P.hip[0] + s * 0.15 * k, P.hip[1] + 0.1 * k, P.hip[2]];
          P.ro += s * 0.11 * k;
          P.cu -= s * 0.085 * k;
          P.ta += k;
          P.dil = k;
          P.fl = [...P.fl];
          P.fr = [...P.fr];
          P.np += 0.1 * k;
          break;
        }
        case 'pounce': {
          const q = ss(-0.02, 0.17, a.t) * (1 - ss(0.98, 1.22, a.t)),
            g = (n) => eased(LEAP[n], a.t),
            m = (v, n) => mix(v, g(n), q);
          P.dil = 1;
          P.er += 0.3 * (1 - ss(0.9, 1.2, a.t));
          P.hip = [P.hip[0] * (1 - q), m(P.hip[1], 'hy'), m(P.hip[2], 'hz')];
          P.sh = m(P.sh, 'sh');
          P.sp = [m(P.sp[0], 's0'), m(P.sp[1], 's1'), m(P.sp[2], 's2')];
          P.sc = m(P.sc, 'sc');
          P.np = m(P.np, 'np');
          P.hp = m(P.hp, 'hp');
          P.kn = m(P.kn, 'kn');
          P.cu *= 1 - q;
          P.f = [...P.f];
          P.h = [...P.h];
          P.f[1] = mix(P.f[1], 0.12, ss(0.46, 0.655, a.t));
          P.h[1] = mix(P.h[1], 0.13, ss(0.62, 0.83, a.t));
          P.f[3] = m(P.f[3], 'fa');
          P.f[4] = m(P.f[4], 'ft');
          P.h[3] = m(P.h[3], 'ha');
          P.h[4] = m(P.h[4], 'ht');
          P.tail = [P.tail[0] * (1 - q), P.tail[1] * (1 - q * 0.7), m(P.tail[2], 't0'), m(P.tail[3], 't1')];
          break;
        }
        case 'sniff':
          this.nibble(P, a);
          break;
        case 'groom': {
          // licks a paw in small nods, then draws it down over the ear and eye, twice
          const e = pulse(a.t, 0, 0.55, a.d - 0.7, a.d),
            c = Math.max(0, a.t - 0.4) % WASH,
            W = pulse(c, 2.3, 2.65, 4.4, 4.75),
            h = this.headPt,
            // three or four strokes a second, in bursts
            w = a.t * 21 + 0.9 * Math.sin(a.t * 1.7),
            b = Math.sin(w),
            lk = pulse(c, 0, 0.25, 2.05, 2.3) * (0.55 + 0.45 * ss(-0.75, -0.35, Math.sin(a.t * 4.1))),
            f = (Math.max(0, c - 2.5) / 0.95) % 1,
            g = (n) => keyed(WIPE[n], f),
            u = g('u');
          P.hp += mix(0.5 + b * 0.042 * lk, 0.42 + 0.1 * u, W) * e;
          P.hy -= mix(0.2, 0.26, W) * e;
          P.hr += mix(0.1 + 0.02 * Math.sin(a.t * 1.3), 0.3 + 0.16 * u, W) * e;
          P.np += 0.12 * e;
          P.la *= 1 - e;
          P.ey = Math.min(P.ey, 1 - mix(0.68 + 0.08 * Math.sin(a.t * 0.9), 0.95, W) * e);
          P.ep = g('e') * W * e;
          P.ro += 0.03 * e;
          P.tj = 0.035;
          P.tg = Math.max(0, Math.sin(w - 1.1)) * lk * e;
          const A = h(-0.06, 2.1 + b * 0.035 * lk, 1.02),
            B = h(g('x'), g('y'), g('z'));
          reach.R = {
            p: A.map((v, i) => mix(v, B[i], W)),
            k: e,
            m: mix(-0.75, g('m'), W),
            t: mix(0.45, 0.85, W),
            y: mix(0.6, 0.9, W),
          };
          break;
        }
      }
    // hands
    if (L > 0.02) {
      const s = this.lean;
      P.ey = Math.min(P.ey, mix(1, 0.34, ss(0.15, 0.8, L)));
      if (z === 'head') {
        P.hr -= s * 0.24 * L;
        P.hy += s * 0.2 * L;
        P.hp -= 0.1 * L;
        P.er += 0.25 * L;
      } else if (z === 'hips') {
        if (['stand', 'walk'].includes(st.name)) {
          P.hip = [P.hip[0], P.hip[1] + 0.12 * L, P.hip[2]];
          P.ta += 0.0;
          P.tup = L;
        } else P.tup = L * 0.5;
        P.hy += s * 0.3 * L;
      } else {
        P.hy += s * 0.12 * L;
        P.sp = [P.sp[0] - 0.05 * L, P.sp[1] - 0.05 * L, P.sp[2]];
      }
      P.la *= 1 - 0.6 * L;
    }
    // under the chin: she stretches into it (picha.chin)
    this.chinK =
      (this.chinK || 0) +
      ((this.chin && z === 'head' ? L : 0) - (this.chinK || 0)) * (1 - Math.exp(-o.dt * 4));
    if (this.chinK > 0.01) {
      P.hp -= 0.34 * this.chinK;
      P.np -= 0.1 * this.chinK;
      P.ey = Math.min(P.ey, mix(1, 0.12, this.chinK));
    }
    const q = t - this.trap;
    if (q < 2.2) {
      const k = pulse(q, 0, 0.18, 1.5, 2.1);
      P.er += 1.1 * k;
      P.dil = k;
      P.hp += 0.25 * k;
      for (const s of ['L', 'R'])
        reach[s] = {
          p: [
            o.hit[0] + (s === 'L' ? 0.12 : -0.12),
            o.hit[1] + Math.sin(q * 22 + (s === 'L' ? 0 : 3)) * 0.1 * k,
            o.hit[2],
          ],
          k,
          m: -0.4,
          t: 0.2,
        };
    }
    P.ta += this.lash;
    P.sh += this.root.tilt || 0;
    if (this.bat) {
      const b = this.bat;
      b.t += o.dt;
      const k = b.pull ? pulse(b.t, 0, 0.1, 0.22, 0.5) : pulse(b.t, 0, 0.08, 0.14, 0.32);
      if (b.pull) {
        // a paw that is touched is taken away
        const f = 'f' + b.s.toLowerCase();
        P[f] = P[f].map((v, i) => v + [0, 0.3, -0.16, -0.5, 0.5, 0][i] * k);
      } else if (o.toyL) {
        reach[b.s] = { p: o.toyL, k, m: -0.35, t: 0.5, w: 34 };
        P.ro += (b.s === 'L' ? -0.05 : 0.05) * k;
        P.er -= 0.2 * k;
      }
      if (b.t > 0.11 && !b.hit) {
        b.hit = 1;
        this.onBat && this.onBat(b.s);
      }
      if (b.t > (b.pull ? 0.5 : 0.32)) this.bat = null;
    }
    if (this.toy) P.dil = Math.max(P.dil || 0, 0.75);
    return reach;
  }
}
export const wrap = (a) => {
  a %= 6.28319;
  return a > 3.14159 ? a - 6.28319 : a < -3.14159 ? a + 6.28319 : a;
};
// a purr is breath chopped about 26 times a second
export class Purr {
  constructor() {
    this.on = true;
    this.v = 0;
  }
  wakeUp() {
    if (this.c || !this.on) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try {
      const c = (this.c = new C()),
        n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
        d = n.getChannelData(0);
      let b = 0;
      for (let i = 0; i < d.length; i++) {
        b = b * 0.94 + (Math.random() * 2 - 1) * 0.06;
        const ph = ((i / c.sampleRate) * 26) % 1;
        d[i] = (b * 3.2 + 0.35 * Math.sin(ph * 6.283 * 2) * Math.exp(-ph * 5)) * (Math.exp(-ph * 4.2) + 0.12);
      }
      const s = c.createBufferSource();
      s.buffer = n;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 320;
      this.f = f;
      this.g = c.createGain();
      this.g.gain.value = 0;
      s.connect(f).connect(this.g).connect(c.destination);
      this.s = s;
      s.start();
    } catch {
      this.c = null;
    }
  }
  set(v, t) {
    if (!this.c) return;
    const br = Math.sin(t * 2.3),
      k = this.on ? v * (br > 0 ? 0.55 + 0.45 * br : 0.42 - 0.25 * br) : 0;
    this.g.gain.setTargetAtTime(k * 0.9, this.c.currentTime, 0.12);
    this.f.frequency.setTargetAtTime(br > 0 ? 360 : 250, this.c.currentTime, 0.15);
    this.s.playbackRate.setTargetAtTime(br > 0 ? 1.05 : 0.93, this.c.currentTime, 0.2);
  }
  close() {
    try {
      this.s && this.s.stop();
      this.c && this.c.close();
    } catch {}
    this.c = null;
  }
}

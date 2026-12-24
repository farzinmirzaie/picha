// @ts-nocheck
// How she gets about: speeds, cadence and footfall of the walk, the trot and the run, and what her trunk does in each.
// Speeds are in units (10 cm) a second for a cat of her size today; they grow with her legs.
import { ss, mix, clamp } from './sculpt.js';
import { keyed } from './feet.js';

/** what she has in mind when she sets off. stroll is for when nobody is watching, calm for reduced motion */
export const PACE = { calm: 3.4, stalk: 2.2, stroll: 4, walk: 6.3, trot: 11.5, run: 18 };
/** how hard she speeds up and brakes, and how fast she can turn (radians a second) */
export const PUSH = { up: [17, 30, 48], down: [24, 36, 46], turn: 3.2, grip: 30 };
/** the speed at which she stops walking and lets her weight settle into the next position */
export const HALT = 2.2;

// strides a second against speed: she lengthens her stride more than she hurries it
const BEAT = [
  [0, 1.05],
  [2, 1.15],
  [4, 1.42],
  [6.3, 1.8],
  [8, 2.1],
  [11.5, 2.55],
  [18, 3],
];
// how far ahead of the left hind each paw is in its own stride (a stride begins when the paw leaves the floor):
// walk: hind, then the front paw on the same side. trot: diagonal pairs. run: hind paws together, then the front ones.
const OFF = {
  hL: [0, 0, 0],
  hR: [0.5, 0.5, 0.91],
  fL: [0.75, 0.52, 0.56],
  fR: [0.25, 0.02, 0.45],
};
/** where in the stride she starts from a standstill; out of a crouch both hind legs push first */
export const FIRST = { walk: 0.88, trot: 0.95, run: 0.52, spring: 0.3 };

/** the gait right now: v speed (want: where it is going, she sets off with quick steps), yr how fast she means to turn, t and r how much of a trot and of a run it is */
export function gaitOf(v, yr, t, r, want = 0) {
  const w = 1 - t - r,
    off = {};
  for (const f in OFF) off[f] = OFF[f][0] * w + OFF[f][1] * t + OFF[f][2] * r;
  return {
    rate: keyed(BEAT, Math.max(v, Math.abs(yr) * 3, want * 0.7)),
    // the share of a stride a paw is in the air. Slowly, or while she gets going, the paws stay down for longer
    sw: mix(0.36, 0.39, ss(3, 7, v)) * w + mix(0.4, 0.55, ss(3, 10, v)) * t + mix(0.42, 0.7, ss(4, 15, v)) * r,
    off,
    w,
    t,
    r,
  };
}

/** follows without a jolt: her weight takes a moment to shift */
export const soft = (o, k, to, w, h) => {
  const s = (o[k] ??= [0, 0]);
  s[1] = (s[1] + (to - s[0]) * w * w * h) / (1 + 2 * w * h + w * w * h * h);
  return (s[0] += s[1] * h);
};
/** what her body does: numbers on top of the walking pose. k is how much she is walking at all */
export function carry(P, L, st, dt) {
  const G = L.feet.gait,
    k = st.walk,
    TAU = Math.PI * 2,
    S = (L.weight ??= {}),
    v = soft(S, 'v', L.v, 16, dt);
  if (!G) return;
  // she sinks into her haunches to brake and to push off, and leans into a bend
  // creeping up on something, belly to the floor (out of a crouch she is low enough already)
  const hunch = soft(S, 'low', L.low * (st.name === 'walk' ? ss(0, 1, st.k) : 1), 11, dt);
  const sink = soft(S, 'sink', clamp(L.acc / 40, -1, 1), 15, dt),
    tip = soft(S, 'tip', clamp(Math.atan((L.v * L.root.yr) / 98), -0.42, 0.42), 15, dt);
  if (k < 0.01) return;
  const c = (o, n = 1) => Math.cos((st.ph - o) * TAU * n),
    t = G.t * k * ss(3, 9, v),
    r = G.r * k * ss(4, 13, v),
    fast = ss(4, 9, v) * k,
    low = hunch * k,
    brake = Math.max(0, -sink) * k,
    push = Math.max(0, sink) * k;
  st.sway = G.w + G.t * 0.55 + G.r * 0.15;
  P.hip = [
    P.hip[0] + tip * 1.25 * k,
    P.hip[1] -
      0.07 * fast -
      0.06 * t +
      0.055 * t * -c(G.sw / 2 + 0.5, 2) -
      0.12 * r -
      0.15 * r * c(0.88) -
      0.3 * brake -
      0.12 * push -
      0.72 * low,
    P.hip[2] + 0.2 * r * c(0.68) + 0.1 * brake,
  ];
  P.sh += (-0.02 * fast - 0.02 * t + 0.028 * t * -c(G.sw / 2 + 0.5, 2) - 0.05 * r - 0.07 * r * c(0.36) + 0.02 * brake - 0.04 * push) - 0.32 * low;
  // the back bends like a bow: rounded when the hind legs swing through, long when they have pushed off
  const bow = r * (0.05 + 0.21 * c(0.67)) + 0.07 * brake;
  P.sp = [P.sp[0] + bow, P.sp[1] + bow * 1.1, P.sp[2] + bow * 0.4];
  P.ro -= tip * k;
  P.hr += tip * 0.6 * k;
  P.np += 0.08 * t + 0.42 * r + 0.75 * low - 0.16 * brake;
  P.hp += 0.03 * r - 0.05 * brake + 0.05 * low;
  P.la *= 1 - 0.6 * r;
  P.er += 0.18 * r;
  P.dil = Math.max(P.dil || 0, 0.7 * r, 0.8 * low);
  // up with a hook at the end when she strolls, over in an arch behind her at speed, low when she stalks
  const T = P.tail;
  P.tail = [T[0], T[1], mix(mix(T[2], 0.85, Math.max(t * 0.4, r)), -0.35, low), mix(mix(T[3], -1.1, Math.max(t * 0.4, r)), 0.4, low)];
}

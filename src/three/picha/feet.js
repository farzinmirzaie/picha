// @ts-nocheck
// Footfall: which paw is where, and how it gets to the next place.
// Paws belong to the floor, not to the body. Each one stays exactly where it was put down until it takes a step.
import { ss, mix, clamp } from './sculpt.js';
import { hopPlan, hopAt } from './den.js';
export const FT = ['hL', 'hR', 'fL', 'fR'];
const wrap = (a) => a - 6.28319 * Math.round(a / 6.28319);
const SW = 0.36;
// c runs 0..SW while a paw is in the air and on to 1 while it is down, whatever share of the stride that takes (gait.js)
const warp = (c, sw) => (c < sw ? (c / sw) * SW : SW + ((c - sw) / (1 - sw)) * (1 - SW));
// one stride per paw, from lift-off (0) through landing (.36) to lift-off again. Read off Muybridge's cat, plate 716.
const K = {
  f: {
    mt: [
      [0, -0.8],
      [0.09, -1.32],
      [0.2, -1.0],
      [0.3, 0.02],
      [0.36, 0.3],
      [0.48, 0.16],
      [0.66, -0.04],
      [0.84, -0.3],
    ],
    tp: [
      [0, 0.75],
      [0.09, 1.15],
      [0.2, 0.75],
      [0.31, -0.12],
      [0.38, 0],
      [0.8, 0],
      [0.9, 0.28],
    ],
    y: [
      [0, 0.09],
      [0.08, 0.26],
      [0.19, 0.34],
      [0.3, 0.12],
      [0.36, 0],
      [0.8, 0],
      [0.9, 0.02],
    ],
  },
  h: {
    mt: [
      [0, -0.72],
      [0.09, -0.78],
      [0.2, -0.34],
      [0.3, 0.16],
      [0.36, 0.3],
      [0.48, 0.26],
      [0.66, 0.08],
      [0.84, -0.22],
    ],
    tp: [
      [0, 0.72],
      [0.09, 0.95],
      [0.2, 0.45],
      [0.31, -0.1],
      [0.38, 0],
      [0.8, 0],
      [0.9, 0.26],
    ],
    y: [
      [0, 0.08],
      [0.08, 0.17],
      [0.19, 0.19],
      [0.3, 0.07],
      [0.36, 0],
      [0.8, 0],
      [0.9, 0.02],
    ],
  },
};
const cyc = (k, c) => {
  const n = k.length;
  let i = n - 1;
  while (i > 0 && k[i][0] > c) i--;
  const P = (j) => {
      const q = ((j % n) + n) % n;
      return [k[q][0] + Math.floor(j / n), k[q][1]];
    },
    [a0, b0] = P(i - 1),
    [a1, b1] = P(i),
    [a2, b2] = P(i + 1),
    [a3, b3] = P(i + 2),
    h = a2 - a1,
    u = (c - a1) / h,
    fl = (x, y) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y)),
    d0 = (b1 - b0) / (a1 - a0),
    d1 = (b2 - b1) / h,
    d2 = (b3 - b2) / (a3 - a2),
    m1 = fl(d0, d1) * h,
    m2 = fl(d1, d2) * h,
    v = u * u,
    w = v * u;
  return (2 * w - 3 * v + 1) * b1 + (w - 2 * v + u) * m1 + (3 * v - 2 * w) * b2 + (w - v) * m2;
};
// value of a keyed curve at t; the slopes never overshoot, so nothing bounces that should not
export const keyed = (k, t) => {
  const n = k.length;
  if (t <= k[0][0]) return k[0][1];
  if (t >= k[n - 1][0]) return k[n - 1][1];
  let i = 0;
  while (k[i + 1][0] < t) i++;
  const h = k[i + 1][0] - k[i][0],
    u = (t - k[i][0]) / h,
    s = (j) => (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]),
    sl = (j) => {
      if (j <= 0 || j >= n - 1) return 0;
      const a = s(j - 1),
        b = s(j);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    },
    v = u * u,
    w = v * u;
  return (
    (2 * w - 3 * v + 1) * k[i][1] +
    (w - 2 * v + u) * h * sl(i) +
    (3 * v - 2 * w) * k[i + 1][1] +
    (w - v) * h * sl(i + 1)
  );
};
// the same, with every corner rounded off over a tenth of a second: for bodies in flight, which cannot change speed at once
export const eased = (k, t, w = 0.06) => (keyed(k, t - w) + 2 * keyed(k, t) + keyed(k, t + w)) / 4;
const GO = [
  [0.1, 0],
  [0.22, 0.06],
  [0.32, 0.26],
  [0.42, 0.51],
  [0.55, 0.77],
  [0.66, 0.91],
  [0.78, 0.98],
  [0.92, 0.995],
  [1.05, 1],
];
// offsets from where the paw rests in the landing pose: sideways factor, height, fore and aft
const AIR = {
  f: {
    x: [
      [0, 1],
      [0.3, 0.7],
      [0.7, 0.8],
      [1, 1],
    ],
    y: [
      [0, 0],
      [0.22, 0.5],
      [0.45, 1.2],
      [0.65, 1.15],
      [0.82, 0.62],
      [1, 0],
    ],
    z: [
      [0, -0.15],
      [0.25, 0.1],
      [0.45, 0.6],
      [0.68, 0.7],
      [0.85, 0.38],
      [1, 0],
    ],
  },
  h: {
    x: [
      [0, 0.9],
      [0.4, 0.62],
      [1, 1],
    ],
    y: [
      [0, 0],
      [0.14, 0.42],
      [0.32, 0.92],
      [0.55, 1.0],
      [0.78, 0.55],
      [1, 0],
    ],
    z: [
      [0, -1.1],
      [0.14, -1.45],
      [0.32, -1.35],
      [0.58, -0.45],
      [0.8, 0.12],
      [1, 0],
    ],
  },
};
// she loads for longer than she flies
export const leapRate = (t) => mix(0.55, 1, ss(0.08, 0.32, t));
const RY = [
  [0.37, 0],
  [0.43, 0.08],
  [0.49, 0.29],
  [0.56, 0.47],
  [0.62, 0.5],
  [0.7, 0.37],
  [0.76, 0.18],
  [0.83, 0],
];
const PAIR = { front: ['fL', 'fR'], hind: ['hL', 'hR'] };
const walkd_ = (a, b) => (a === 'lie' || a === 'loaf' || a === 'knead') && b === 'sit';
const HIGH = ['stand', 'walk', 'leap'];
const anchorOf = (a, b) => {
  if (a === 'sit' && b === 'stand') return 'hind';
  if (b === 'stretch' || a === 'stretch') return 'hind';
  if (HIGH.includes(a) !== HIGH.includes(b)) return 'front';
  return 'hind';
};
export class Feet {
  constructor(lay, root) {
    this.lay = lay;
    this.root = root;
    this.s = {};
    for (const f of FT) this.s[f] = { x: 0, z: 0, y: 0, g: 0, r: 0, mt: 0, tp: 0, sw: null };
    // y is height above the ground, g the height of the ground itself (rug, floorboards, cushion); the scene sets the function
    this.ground = () => 0;
    this.fence = (w) => w;
    this.perched = () => false;
    root.g = root.tilt = 0;
    this.mv = null;
    this.vx = this.vz = 0;
    this.ph = 0;
    this.gait = null; // gait.js: cadence and footfall
    this.push = [0, 0]; // how she speeds up or brakes
    this.tuck = 0;
    this.curl = 0;
    this.pull = {};
    this.rv = [0, 0];
    this.real = {};
  }
  at(l, r) {
    const c = Math.cos(r.yaw),
      s = Math.sin(r.yaw);
    return [r.x + l[0] * c + l[2] * s, r.z - l[0] * s + l[2] * c];
  }
  // how much further she can turn before a front paw on the floor would be dragged: 1 freely, 0 not until it lifts
  give(d) {
    const L = this.lay('walk'),
      r = this.root,
      c = Math.cos(r.yaw),
      s = Math.sin(r.yaw);
    let g = 1;
    for (const f of ['fL', 'fR']) {
      const o = this.s[f];
      if (o.sw) continue;
      const x = o.x - r.x,
        z = o.z - r.z,
        lx = x * c - z * s;
      g = Math.min(g, 1 - ss(0.4, 1, (L[f][0] * 0.55 - lx) * d));
    }
    return g;
  }
  /** every paw is where it should be, and none is about to leave */
  down() {
    return FT.every((f) => !this.s[f].sw) && !(this.mv && this.mv.list.some((q) => !q.on));
  }
  plant(name) {
    const L = this.lay(name);
    for (const f of FT) {
      const [x, z] = this.at(L[f], this.root);
      Object.assign(this.s[f], { x, z, y: 0, r: this.root.yaw, mt: 0, tp: 0, sw: null });
    }
    this.mv = null;
  }
  step(f, to, t0, T, lift, r) {
    const o = this.s[f];
    o.sw = {
      up: to[2] === undefined ? 0 : to[2] - this.ground(to[0], to[1]), x: o.x, z: o.z, y: o.y, r0: (r ?? this.root.yaw) + wrap(o.r - (r ?? this.root.yaw)), to, t: -t0, T, lift, r: r ?? this.root.yaw };
  }
  // change of position: decide where the body ends up so one pair of paws can stay put, then queue the steps the others need
  move(from, to, d, hurry) {
    this.square?.(from, to);
    const r = this.root,
      L = this.lay(to),
      fly = {};
    for (const f of FT) {
      const o = this.s[f];
      if (o.tk) {
        o.y = Math.max(o.y, o.tl || 0);
        o.tl = 0;
        o.tk = null;
      }
      // a paw that is in the air goes on from there to its new place
      if (o.sw && o.v && (from === 'walk' ? o.sw.gait : from !== 'scratch' && to !== 'scratch' && o.y > 0.04)) fly[f] = [...o.v];
    }
    const sp = Math.hypot(this.vx, this.vz),
      r1 = { x: r.x, z: r.z, yaw: r.yaw + (r.yr || 0) / (from === 'walk' ? 9 : 3.5) };
    let glide = 0;
    if (sp > 0.3) {
      // she comes to rest over her front paws
      glide = clamp(sp / 24, 0.15, 0.42);
      r1.x += (this.vx * glide) / 2;
      r1.z += (this.vz * glide) / 2;
    } else {
      const fit = (P) => {
        let dx = 0,
          dz = 0;
        for (const f of P) {
          const w = this.at(L[f], r1),
            o = this.s[f];
          dx += (o.x - w[0]) / 2;
          dz += (o.z - w[1]) / 2;
        }
        return [r1.x + dx, r1.z + dz];
      };
      let q = fit(PAIR[anchorOf(from, to)]);
      if (from === 'sit' && to === 'stand' && (Math.abs(q[0]) > 5 || Math.abs(q[1] - 0.6) > 4))
        q = fit(PAIR.front);
      [r1.x, r1.z] = q;
    }
    const rears = to === 'scratch',
      goal = this.goal;
    this.goal = null;
    if (goal) Object.assign(r1, goal);
    this.tame?.(r1, to);
    if (this.touch && !goal && !this.perched()) {
      const o = this.touch.room(r1, r1.yaw);
      r1.x += o.x;
      r1.z += o.z;
    }
    const list = [],
      walkd = from === 'sit' && to === 'lie' ? 1 : walkd_(from, to) ? 2 : 0,
      one = (from === 'sit' && to === 'stand') || (to === 'sit' && HIGH.includes(from));
    let most = 0;
    const order =
      !walkd_(from, to) && (to === 'sit' || HIGH.includes(to))
        ? ['hL', 'hR', 'fL', 'fR']
        : ['fL', 'fR', 'hL', 'hR'];
    const need = order.map((f) => {
      const w = rears && f[0] === 'f' ? this.rope(f) : this.fence(this.at(L[f], r1)),
        o = this.s[f],
        D = Math.hypot(w[0] - o.x, w[1] - o.z, rears && f[0] === 'f' ? 1 : from === 'scratch' ? o.y : 0);
      if (fly[f]) {
        const V = Math.hypot(fly[f][0], fly[f][2]),
          T = clamp((2.2 * D) / Math.max(V, 0.5), 0.13, 0.25);
        fly[f] = { x: o.x, y: o.y, z: o.z, r0: o.r, to: w, t: 0, T, lift: 0, r: r1.yaw, v: fly[f], sp: 1 };
      }
      const n =
        fly[f] || (D < 0.05 && o.y < 0.02) || (f[0] === 'f' && (to === 'sleep' || from === 'sleep'))
          ? 0
          : one
            ? 1
            : walkd
              ? f[0] === 'f'
                ? 2
                : 1
              : rears || from === 'scratch'
                ? 1
                : Math.min(2, Math.ceil(D / 0.62) || 1);
      most = Math.max(most, n);
      return { f, w, D, n, x: o.x, z: o.z };
    });
    if (sp > 0.3) need.sort((a, b) => b.D - a.D);
    for (let i = 0; i < most; i++)
      for (const q of need)
        if (i < q.n) {
          const e = walkd === 1 && q.n === 2 && i === 0 ? 0.34 : (i + 1) / q.n;
          list.push({ f: q.f, to: [mix(q.x, q.w[0], e), mix(q.z, q.w[1], e), q.w[2]], face: q.w[3], D: q.D / q.n });
        }
    const flat = ['sleep', 'lie', 'loaf', 'knead'],
      low = flat.includes(from) && flat.includes(to);
    const m = list.length;
    d = Math.max(d, 0.2 + m * 0.085);
    const span = 0.86 * d,
      sl = span / Math.max(m, 1),
      T = clamp(sl * 1.6, 0.15, 0.36);
    for (const f of FT) {
      this.s[f].sw = fly[f] || null;
      this.s[f].cy = 0;
    }
    this.mv = {
      t: 0,
      d,
      x0: r.x,
      z0: r.z,
      x1: r1.x,
      z1: r1.z,
      vx: this.vx,
      vz: this.vz,
      glide,
      walked: from === 'walk',
      // caught in the middle of another move: her weight does not stop dead
      cx: sp > 0.3 ? 0 : this.rv[0],
      cz: sp > 0.3 ? 0 : this.rv[1],
      low,
      down: to === 'lie' && from === 'sit',
      list: list.map((q, i) => ({
        ...q,
        t: 0.02 + ((i * (span - T)) / Math.max(m - 1, 1)) * (m > 1 ? 1 : 0),
        T,
        yaw: q.face ?? r1.yaw,
      })),
    };
    if (rears || from === 'scratch') {
      const c = { f: 0, h: 0 },
        mv = this.mv;
      // she leans in once her paws are up there, and steps back as soon as they let go
      mv.k0 = rears ? 0.35 : 0;
      mv.k1 = rears ? 1 : 0.6;
      if (goal) mv.w = [r.yaw, Math.atan2(Math.sin(goal.yaw - r.yaw), Math.cos(goal.yaw - r.yaw))];
      for (const q of mv.list) {
        const j = c[q.f[0]]++;
        q.t = d * (q.f[0] === 'h' ? 0.02 + 0.2 * j : rears ? 0.16 + 0.12 * j : 0.03 + 0.07 * j) + (rears || q.f[0] === 'f' ? 0 : 0.35 * d);
        q.T = q.f[0] === 'h' ? 0.2 : 0.42;
        q.lift = q.f[0] === 'h' ? 0.08 : 0;
      }
    }
    if (one) {
      const up = to === 'stand',
        mv = this.mv,
        // no room to step forward (the throne): the hind feet step back first
        back = up && this.perched() && need.some((q) => q.f[0] === 'h' && q.D > 0.6);
      const c = { f: 0, h: 0 };
      mv.list.forEach((q, i) => {
        const p = q.f[0],
          j = c[p]++;
        q.t =
          d *
          (sp > 0.3
            ? 0.02 + 0.17 * i
            : back
              ? p === 'h'
                ? 0.08 + 0.2 * j
                : 0.5 + 0.16 * j
              : up
              ? hurry
                ? p === 'f'
                  ? 0.12 + 0.15 * j
                  : 0.34 + 0.15 * j
                : p === 'f'
                  ? 0.08 + 0.14 * j
                  : 0.32 + 0.18 * j
              : p === 'h'
                ? 0.1 + 0.19 * j
                : 0.6 + 0.17 * j);
        q.T = clamp(d * 0.3, 0.17, 0.34);
        q.lift = p === 'f' && !up && sp < 0.3 ? 0.1 : 0.1 + 0.12 * Math.min(1, q.D);
      });
      mv.k0 = up ? 0.06 : 0;
      mv.k1 = up ? 0.82 : 0.7;
    }
    if (walkd) {
      const c = { f: 0, h: 0 },
        mv = this.mv,
        F = walkd === 1 ? [0.05, 0.2, 0.37, 0.52] : [0.08, 0.24, 0.42, 0.58];
      mv.list.forEach((q) => {
        const p = q.f[0],
          j = c[p]++;
        q.t = d * (p === 'f' ? (F[j] ?? 0.6) : 0.7 + 0.14 * j);
        q.T = Math.min(0.46, d * 0.185);
        q.lift = 0.09 + 0.14 * Math.min(1, q.D);
      });
      mv.k0 = 0.04;
      mv.k1 = 0.74;
    }
    {
      // its neighbour waits for a paw that is still in the air; the other end does not, or the haunches come down behind her
      for (const q of this.mv.list) q.t += 0.65 * Math.max(0, ...['L', 'R'].map((s) => fly[q.f[0] + s]?.T || 0));
    }
    if (sp > 0.3) this.mv.wait = 1;
    this.vx = this.vz = 0;
    return d;
  }
  /** onto something, or off it (den.js) */
  hop(to, C) {
    this.mv = hopPlan(this, to, C);
    this.vx = this.vz = 0;
  }
  // The pounce: paws stay down until the legs have finished pushing, ride with the body through the air, and are given back to the floor one after another.
  leap(dx, dz) {
    const r = this.root,
      L = this.lay('land'),
      r1 = { x: r.x + dx, z: r.z + dz, yaw: r.yaw },
      A = {};
    for (const [f, a, b] of [
      ['fL', 0.17, 0.655],
      ['fR', 0.195, 0.685],
      ['hL', 0.44, 0.83],
      ['hR', 0.455, 0.86],
    ]) {
      const o = this.s[f],
        w = this.at(L[f], r1);
      A[f] = { a, b, x: o.x, z: o.z, r: o.r, w, L: L[f] };
    }
    for (const f of FT) this.s[f].sw = null;
    this.mv = {
      leap: 1,
      t: 0,
      d: 1.2,
      x0: r.x,
      z0: r.z,
      x1: r1.x,
      z1: r1.z,
      k: Math.min(1, Math.hypot(dx, dz) / 2.7),
      A,
      list: [],
    };
    this.vx = this.vz = 0;
  }
  flight(m) {
    const r = this.root,
      e = eased(GO, m.t);
    r.x = mix(m.x0, m.x1, e);
    r.z = mix(m.z0, m.z1, e);
    r.y = eased(RY, m.t) * mix(0.6, 1, m.k);
    for (const f of FT) {
      const q = m.A[f],
        o = this.s[f],
        u = clamp((m.t - q.a) / (q.b - q.a)),
        K = AIR[f[0]];
      o.mt = o.tp = 0;
      if (u <= 0) continue;
      if (u >= 1) {
        o.x = q.w[0];
        o.z = q.w[1];
        o.y = 0;
        o.r = r.yaw;
        continue;
      }
      const p = this.at([q.L[0] * keyed(K.x, u), 0, q.L[2] + keyed(K.z, u) * mix(0.55, 1, m.k)], r),
        i = ss(0, 0.3, u),
        w = ss(0.62, 1, u);
      o.x = mix(mix(q.x, p[0], i), q.w[0], w);
      o.z = mix(mix(q.z, p[1], i), q.w[1], w);
      o.y = keyed(K.y, u) * mix(0.75, 1, m.k);
    }
  }
  update(dt, name, ph, rate, walking, fromSleep) {
    const { x, z } = this.root;
    this.tread(dt, name, ph, rate, walking, fromSleep);
    this.rv = this.mv && !this.mv.leap && dt > 0.004 ? [(this.root.x - x) / dt, (this.root.z - z) / dt] : [0, 0];
    this.touch?.part(this, name, dt);
    // what is underfoot: every paw rests at its own height, and her body follows the hind ones
    const r = this.root,
      m = { f: 0, h: 0 };
    for (const f of FT) {
      const o = this.s[f],
        high = !this.mv?.hop && this.perched();
      if (high) [o.x, o.z] = this.fence([o.x, o.z]);
      const g = this.ground(o.x, o.z, high ? 9 : o.y + o.g);
      if (!this.mv?.hop) {
        o.g += (g - o.g) * (1 - Math.exp(-dt * (o.sw ? 14 : 34)));
        if (o.sw) o.g = Math.max(o.g, g - o.y);
      }
      m[f[0]] += o.g / 2;
    }
    if (this.mv?.hop) r.tilt *= Math.exp(-dt * 8);
    else {
      const k = 1 - Math.exp(-dt * 7),
        lean = name === 'scratch' ? 0 : (m.f - m.h) / 1.92;
      r.g += (m.h - r.g) * k;
      r.tilt += (lean - r.tilt) * k;
    }
  }
  tread(dt, name, ph, rate, walking, fromSleep) {
    const T = name === 'sleep' || fromSleep ? 1 : 0;
    this.tuck = T ? Math.min(1, this.tuck + dt * 0.6) : 0;
    const r = this.root,
      m = this.mv;
    if (m) {
      if (m.wait) m.wait = 0;
      else m.t += dt * (m.hop ? m.hop.rate : m.leap ? leapRate(m.t) : 1);
      const k = m.k1 ? clamp((m.t / m.d - m.k0) / (m.k1 - m.k0)) : clamp(m.t / m.d);
      if (m.hop) hopAt(this, m);
      else if (m.leap) this.flight(m);
      else {
        const e = k * k * (3 - 2 * k),
          h = k * (1 - k) * (1 - k) * m.d * (m.k1 ? m.k1 - m.k0 : 1);
        r.x = mix(m.x0, m.x1, e) + m.vx * h;
        r.z = mix(m.z0, m.z1, e) + m.vz * h;
        if (m.glide) {
          const u = Math.min(m.t / m.glide, 1),
            g = m.glide * (u - (u * u) / 2);
          r.x = mix(m.x0 + m.vx * g, m.x1, u);
          r.z = mix(m.z0 + m.vz * g, m.z1, u);
        }
        const u = Math.min(1, m.t / 0.35),
          c = u * (1 - u) ** 2 * 0.35;
        r.x += m.cx * c;
        r.z += m.cz * c;
        if (m.w) {
          r.yaw = m.w[0] + m.w[1] * e;
          r.yr = 0;
        }
      }
      for (const q of m.list)
        if (
          !q.on &&
          (m.t >= q.t ||
            (!m.leap &&
              m.k1 &&
              q.f[0] === 'f' &&
              this.pull[q.f] > 1.001 &&
              !this.s[q.f === 'fL' ? 'fR' : 'fL'].sw))
        ) {
          q.on = 1;
          this.step(
            q.f,
            q.to,
            0,
            q.T,
            m.low
              ? q.f[0] === 'h'
                ? 0.03
                : 0.07
              : (q.lift ?? 0.1 + 0.16 * Math.min(1, q.D)) * (m.down && q.f[0] === 'f' ? 0.6 : 1),
            q.yaw,
          );
          this.s[q.f].sw.lo = m.low ? 0.15 : 1;
        }
      if (m.t >= m.d && FT.every((f) => !this.s[f].sw)) {
        r.y = 0;
        this.mv = null;
      }
    } else if (walking) {
      const L = this.lay('walk'),
        G = this.gait,
        stance = (1 - G.sw) / rate,
        quick = Math.max(1, rate / 1.17),
        sl = 1 - Math.exp(-dt * 26 * quick);
      for (const f of FT) {
        const o = this.s[f],
          q = K[f[0]],
          want = warp((((ph + G.off[f]) % 1) + 1) % 1, G.sw),
          front = f[0] === 'f';
        // every paw keeps its own time: when the gait changes it hurries or lingers until it is in step, never back
        if (o.c === undefined) o.c = want < 0.15 ? 0 : Math.max(want, SW);
        else {
          const go = dt * rate * (o.c < SW ? SW / G.sw : (1 - SW) / (1 - G.sw)),
            off = want - o.c - go;
          o.c = (o.c + go + clamp((off - Math.round(off)) * Math.min(1, dt * 16), -0.7 * go, 0.9 * go)) % 1;
        }
        // a leg at full stretch lets go of the floor before it is dragged along
        if (!o.sw && o.c > 0.6 && this.pull[f] > (o.c > 0.88 ? 1.04 : 1.015)) o.c = 0;
        const c = o.c;
        if (!(o.sw && o.sw.gait) && c < 0.1) {
          o.cy = 1;
          o.fx = o.x;
          o.fz = o.z;
          o.sw = { x: o.x, z: o.z, y: o.y, r0: o.r, gait: 1 };
        }
        if (o.cy) {
          const big = 1 + 0.12 * G.t + (front ? 0.55 : 0.3) * G.r;
          o.mt += (cyc(q.mt, c) * (1 + 0.15 * G.t + 0.2 * G.r) - o.mt) * sl;
          o.tp += (cyc(q.tp, c) - o.tp) * sl;
          o.y += (cyc(q.y, c) * big - o.y) * sl;
        } else {
          o.y *= Math.exp(-dt * 18);
          o.mt *= Math.exp(-dt * 14);
          o.tp *= Math.exp(-dt * 14);
        }
        if (o.sw && o.sw.gait) {
          if (c >= SW) {
            o.sw = null;
            continue;
          }
          const k = c / SW,
            rem = ((SW - c) / SW) * (G.sw / rate),
            yw = r.yaw + r.yr * rem,
            ax = this.push[0] * rem,
            az = this.push[1] * rem,
            p = { x: r.x + (this.vx + ax / 2) * rem, z: r.z + (this.vz + az / 2) * rem, yaw: yw + r.yr * stance * 0.5 },
            // the faster, the nearer to one line; bounding, the hind paws come down outside the front ones
            w = this.at([L[f][0] * mix(0.55, front ? 0.5 : 0.95, G.r), 0, L[f][2]], p);
          w[0] += (this.vx + ax) * stance * 0.5;
          w[1] += (this.vz + az) * stance * 0.5;
          if (f[0] === 'h') {
            const F = this.s['f' + f[1]];
            if (F.cy) {
              const X = F.fx - w[0],
                Z = F.fz - w[1],
                d = Math.hypot(X, Z);
              if (F.c < 0.48) {
                const z = 0.8 * G.w * ss(0.5, 0.2, d);
                w[0] += X * z;
                w[1] += Z * z;
              }
            }
          }
          {
            const q = 1 - Math.exp(-dt * 13 * quick),
              u = o.sw;
            if (u.wx === undefined) {
              u.wx = w[0];
              u.wz = w[1];
            } else {
              w[0] = u.wx += (w[0] - u.wx) * q;
              w[1] = u.wz += (w[1] - u.wz) * q;
            }
          }
          const e = mix(k, ss(0, 1, k), 0.75);
          const px = o.x,
            pz = o.z;
          o.x = mix(o.sw.x, w[0], e);
          o.z = mix(o.sw.z, w[1], e);
          o.r = mix(o.sw.r0, yw, e);
          o.v = [
            (o.x - px) / Math.max(dt, 0.001),
            (o.y - (o.py ?? o.y)) / Math.max(dt, 0.001),
            (o.z - pz) / Math.max(dt, 0.001),
          ];
          o.py = o.y;
        } else o.py = o.y;
      }
      return;
    } else if (['stand', 'sit', 'crouch', 'land'].includes(name)) {
      const L = this.lay(name);
      let busy = 0,
        worst = null,
        wd = 0.13;
      for (const f of FT) {
        const o = this.s[f];
        if (o.sw) {
          busy++;
          continue;
        }
        const w = this.fence(this.at(L[f], { x: r.x, z: r.z, yaw: r.yaw + r.yr * 0.16 })),
          D = Math.hypot(w[0] - o.x, w[1] - o.z);
        if (D > wd) {
          wd = D;
          worst = [f, w];
        }
      }
      if (worst && busy < 2) this.step(worst[0], worst[1], 0, mix(0.21, 0.16, ss(0.8, 1.7, Math.abs(r.yr))), 0.1 + 0.1 * wd, r.yaw + r.yr * 0.16);
    }
    for (const f of FT) {
      const o = this.s[f],
        s = o.sw;
      if (!s || (s.gait && walking)) {
        if (!s && !walking && !m?.hop && !(f[0] === 'f' && (name === 'scratch' || (o.y > 0.5 && m)))) {
          o.mt *= Math.exp(-dt * 14);
          o.tp *= Math.exp(-dt * 14);
          o.y *= Math.exp(-dt * 18);
        }
        continue;
      }
      if (s.gait) {
        o.sw = null;
        continue;
      }
      const was = [o.x, o.y, o.z];
      s.t += dt;
      const k = clamp(s.t / s.T),
        e = ss(0.05, 0.95, k),
        u = Math.sin(k * Math.PI);
      if (s.v) {
        const a = k * k * (3 - 2 * k),
          b = k * (1 - k) * (1 - k) * s.T;
        o.x = mix(s.x, s.to[0], a) + s.v[0] * b;
        o.z = mix(s.z, s.to[1], a) + s.v[2] * b;
        o.y = Math.max(0, s.y * (1 - a) + clamp(s.v[1], -3, 2) * b);
      } else {
        // up and down the post the paw keeps close to the rope, out of the way of her own shoulder
        const go = s.y > 2 ? ss(0.4, 1, k) : s.up > 2 ? ss(0, 0.45, k) : e;
        o.x = mix(s.x, s.to[0], go);
        o.z = mix(s.z, s.to[1], go);
        o.y = mix(s.y, s.up, e) + u * s.lift;
      }
      o.r = mix(s.r0, s.r, e);
      o.v = [(o.x - was[0]) / Math.max(dt, 0.001), (o.y - was[1]) / Math.max(dt, 0.001), (o.z - was[2]) / Math.max(dt, 0.001)];
      {
        const g = 1 - Math.exp(-dt * 24);
        o.mt += (-u * 0.55 * (s.lo ?? 1) - o.mt) * g;
        o.tp += (u * 0.6 * (s.lo ?? 1) - o.tp) * g;
      }
      if (k === 1) {
        o.sw = null;
        o.y = s.up || 0;
        const R = this.real[f];
        if (f[0] === 'f' && m && R && !s.up && this.pull[f] > 1.001 && Math.hypot(R[0] - o.x, R[1] - o.z) < 0.4) {
          o.x = R[0];
          o.z = R[1];
        }
      }
    }
  }
}

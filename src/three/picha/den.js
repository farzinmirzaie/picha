// @ts-nocheck
// Her furniture: up onto the throne and down again, and the scratching post.
// The places come from the scene (picha.settle), the heights from picha.ground; this file knows how a cat uses them.
import { ss, mix, clamp } from './sculpt.js';
import { keyed, eased } from './feet.js';

const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const pulse = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));

// The two jumps, moment by moment (seconds), told like the pounce in life.js. `rise` is the share of the climb (or drop)
// her body has done, `go` the share of the way; f1/f2 when each front paw leaves and lands, h1/h2 the hind ones.
// Up: coil, push off both hind legs, front paws land on the cushion, hind paws are drawn up under her and follow.
export const UP = {
  d: 1.3,
  rate: 1,
  f1: 0.23,
  f2: 0.66,
  h1: 0.41,
  h2: 0.86,
  go: [[0.1, 0], [0.22, 0.05], [0.32, 0.17], [0.42, 0.36], [0.55, 0.62], [0.66, 0.8], [0.78, 0.92], [0.92, 0.985], [1.05, 1]],
  rise: [[0.33, 0], [0.4, 0.13], [0.48, 0.5], [0.56, 0.86], [0.63, 1.03], [0.7, 1.07], [0.78, 1.03], [0.87, 1]],
  hy: [[0, 0.92], [0.12, 0.8], [0.18, 0.88], [0.24, 1.12], [0.34, 1.72], [0.42, 2.06], [0.5, 2.0], [0.58, 1.78], [0.68, 1.6], [0.78, 1.42], [0.9, 1.4], [1.05, 1.75], [1.22, 2.2], [1.4, 2.4], [1.5, 2.45]],
  hz: [[0, -1.5], [0.13, -1.62], [0.3, -1.42], [0.42, -1.3], [0.66, -1.36], [0.84, -1.32], [1.2, -1.45], [1.5, -1.47]],
  sh: [[0, 0.31], [0.11, 0.28], [0.17, 0.37], [0.23, 0.62], [0.29, 0.95], [0.35, 1.28], [0.4, 1.46], [0.48, 1.5], [0.57, 1.28], [0.66, 1.0], [0.76, 0.8], [0.88, 0.76], [1.02, 0.88], [1.25, 1.03], [1.5, 1.06]],
  s0: [[0, -0.02], [0.12, 0.1], [0.29, -0.08], [0.38, -0.13], [0.47, -0.02], [0.57, 0.14], [0.69, 0.32], [0.82, 0.34], [1, 0.16], [1.3, 0]],
  s1: [[0, -0.04], [0.12, 0.12], [0.29, -0.1], [0.38, -0.15], [0.47, -0.02], [0.57, 0.17], [0.69, 0.36], [0.82, 0.36], [1, 0.16], [1.3, 0]],
  s2: [[0, 0.02], [0.13, 0.06], [0.32, -0.08], [0.44, -0.12], [0.6, 0.08], [0.74, 0.16], [0.9, 0.08], [1.3, 0]],
  sc: [[0, 0.2], [0.13, 0.3], [0.34, -0.25], [0.56, -0.5], [0.68, -0.3], [0.8, 0.15], [1.3, 0]],
  np: [[0, 0.75], [0.12, 0.85], [0.22, 0.75], [0.34, 0.5], [0.44, 0.36], [0.6, 0.5], [0.72, 0.7], [0.9, 0.62], [1.3, 0.36]],
  hp: [[0, -0.42], [0.2, -0.4], [0.42, -0.2], [0.6, 0.12], [0.78, 0.16], [1.1, 0.02], [1.4, 0.05]],
  kn: [[0, 0.32], [0.42, 0.08], [0.6, 0.16], [0.84, 0.34], [1.2, 0.1]],
  fa: [[0, 3.02], [0.16, 2.7], [0.26, 1.35], [0.38, 1.2], [0.52, 1.75], [0.64, 1.95], [0.74, 1.95], [0.9, 1.93]],
  ft: [[0, 0], [0.18, 0.2], [0.28, 0.95], [0.42, 0.7], [0.56, 0.05], [0.66, 0]],
  ha: [[0, 3.09], [0.14, 3.05], [0.24, 2.55], [0.34, 1.7], [0.41, 1.02], [0.48, 0.7], [0.58, 1.3], [0.7, 2.1], [0.84, 2.4], [1.0, 2.35], [1.3, 1.98], [1.5, 1.96]],
  ht: [[0, 0], [0.26, 0], [0.36, 0.35], [0.43, 0.95], [0.52, 0.9], [0.64, 0.4], [0.76, 0], [0.84, 0]],
  t0: [[0, -0.3], [0.14, -0.2], [0.34, 0], [0.48, 0.1], [0.64, 0.3], [0.8, 0.6], [1.0, 0.8], [1.3, 0.8]],
  t1: [[0, 0.2], [0.2, 0.1], [0.42, -0.3], [0.6, -0.2], [0.78, 0.3], [0.95, 0.4], [1.3, 0.1]],
  // the paws through the air, relative to where they rest under her in the landing stance
  Fy: [[0, 0], [0.12, 0.35], [0.25, 1.05], [0.36, 1.5], [0.48, 1.7], [0.6, 1.5], [0.72, 1.08], [0.86, 0.42], [1, 0]],
  Fz: [[0, 0], [1, 0]],
  Hy: [[0, 0], [0.14, 0.3], [0.3, 0.62], [0.5, 0.78], [0.72, 0.62], [0.88, 0.25], [1, 0]],
  Hz: [[0, -1.1], [0.14, -1.35], [0.32, -1.15], [0.55, -0.55], [0.78, -0.05], [1, 0]],
};
// Down: she leans over the edge, lets the shoulders go first, reaches for the floor with the front paws, and the rest follows.
export const DOWN = {
  d: 1.55,
  rate: 1.05,
  f1: 0.5,
  f2: 0.96,
  h1: 0.53,
  h2: 1.16,
  go: [[0.05, 0], [0.3, 0.05], [0.48, 0.14], [0.6, 0.32], [0.7, 0.55], [0.8, 0.76], [0.92, 0.91], [1.05, 0.98], [1.2, 1]],
  rise: [[0.6, 0], [0.68, 0.04], [0.76, 0.18], [0.84, 0.46], [0.92, 0.82], [0.98, 0.98], [1.02, 1]],
  hy: [[0, 2.45], [0.2, 2.2], [0.38, 1.7], [0.48, 1.65], [0.58, 2.0], [0.68, 2.35], [0.8, 2.6], [0.9, 2.5], [1.02, 1.8], [1.14, 1.45], [1.3, 1.85], [1.5, 2.3], [1.75, 2.45]],
  hz: [[0, -1.47], [0.3, -1.42], [0.5, -1.5], [0.68, -1.3], [0.88, -1.35], [1.08, -1.32], [1.5, -1.47]],
  sh: [[0, 1.06], [0.18, 0.95], [0.36, 0.62], [0.48, 0.58], [0.56, 0.62], [0.66, 0.7], [0.78, 0.76], [0.88, 0.78], [0.98, 0.62], [1.1, 0.58], [1.26, 0.78], [1.5, 1.0], [1.75, 1.06]],
  s0: [[0, 0], [0.4, 0.14], [0.62, -0.06], [0.78, 0.02], [0.92, 0.24], [1.06, 0.32], [1.3, 0.1], [1.6, 0]],
  s1: [[0, 0], [0.4, 0.14], [0.62, -0.08], [0.78, 0.04], [0.92, 0.26], [1.06, 0.34], [1.3, 0.1], [1.6, 0]],
  s2: [[0, 0], [0.4, 0.08], [0.62, -0.08], [0.9, 0.12], [1.1, 0.14], [1.6, 0]],
  sc: [[0, 0], [0.4, 0.2], [0.66, -0.35], [0.86, -0.4], [1.0, 0.2], [1.5, 0]],
  np: [[0, 0.34], [0.25, 0.75], [0.45, 0.95], [0.62, 0.7], [0.85, 0.6], [1.05, 0.8], [1.4, 0.4], [1.7, 0.34]],
  hp: [[0, 0.05], [0.25, 0.5], [0.5, 0.55], [0.75, 0.3], [0.95, 0.1], [1.2, 0.08], [1.7, 0.05]],
  kn: [[0, 0.1], [0.45, 0.25], [0.68, 0.08], [1.08, 0.3], [1.6, 0.1]],
  fa: [[0, 1.93], [0.4, 2.3], [0.52, 1.9], [0.62, 1.4], [0.76, 1.75], [0.88, 1.95], [1.1, 1.93]],
  ft: [[0, 0], [0.48, 0.1], [0.6, 0.7], [0.74, 0.35], [0.86, 0]],
  ha: [[0, 1.96], [0.3, 2.3], [0.5, 2.45], [0.62, 1.6], [0.72, 0.95], [0.84, 1.3], [0.98, 2.0], [1.1, 2.35], [1.3, 2.2], [1.6, 1.96]],
  ht: [[0, 0], [0.56, 0.1], [0.68, 0.8], [0.8, 0.7], [0.96, 0.1], [1.08, 0]],
  t0: [[0, 0.75], [0.3, 0.7], [0.55, 0.6], [0.75, 0.5], [0.95, 0.9], [1.15, 0.7], [1.6, 0.8]],
  t1: [[0, 0.1], [0.5, 0.2], [0.8, 0.5], [1.0, 0.5], [1.6, 0.1]],
  Fy: [[0, 0], [0.22, 0.32], [0.5, 0.4], [0.8, 0.14], [1, 0]],
  Fz: [[0, 0], [0.3, 0.3], [0.6, 0.5], [0.85, 0.28], [1, 0]],
  Hy: [[0, 0], [0.16, 0.34], [0.36, 0.7], [0.6, 0.8], [0.82, 0.4], [1, 0]],
  Hz: [[0, -0.8], [0.12, -0.75], [0.28, -0.1], [0.5, 0.3], [0.8, 0.15], [1, 0]],
};
const BRIM = [[0, 0], [0.3, 2.4], [0.85, 2.4], [1, 0]];
const RISE = [[0, 0], [0.15, 0.4], [0.42, 2.4], [0.85, 2.4], [1, 0]];
/** where the paws come down, fore and aft of her middle: tighter than her standing square */
const TOUCH = { f: 0.86, h: -1.16 };

// ---- the scratching post
/** run, from: how far off she stops, from the throne's cushion and from the post */
const REAR = { run: 2.6, from: 3.1, near: 2.08, reach: 5.6, pull: 1.35, beat: 0.52, gap: 0.12, splay: 0.36 };

/** what she will do without getting off her throne */
const STAY = ['sit', 'lie', 'loaf', 'sleep', 'knead', 'groom', 'yawn', 'stand'];
/** where her middle goes for each position up there, so that all of her fits: least and most, forward of the cushion's middle */
const ROOM = { stand: [0.3, 0.45], sit: [0, 0.15], lie: [0.42, 0.52], loaf: [0.35, 0.5], knead: [0.4, 0.5], sleep: [0.62, 0.78] };

export class Den {
  constructor(life) {
    this.life = life;
    this.places = null;
    this.perch = null;
    this.lean = { x: 0, z: 0 };
    this.after = null;
    this.up = 0; // 0..1: settled in up there (tail kept on the cushion)
    this.cool = 40;
    /** seconds until she next thinks of one of her other spots, and how long she stays at this one */
    this.rest = 14;
    this.stay = 0;
    /** what she is walking to, on, or using; the camera reads it */
    this.goal = null;
  }
  /** a point in a place's own frame: x to its left as it faces her, z towards her */
  at(p, x, z) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    return [p.x + x * c + z * s, p.z - x * s + z * c];
  }
  local(p, x, z) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw),
      a = x - p.x,
      b = z - p.z;
    return [a * c - b * s, a * s + b * c];
  }
  /** Go and use it. */
  go(name) {
    const p = this.places?.[name],
      L = this.life;
    if (!p) return false;
    if (name === 'throne' && this.perch) return true;
    if (this.hold(() => this.go(name))) return true;
    const throne = name === 'throne',
      near = throne ? p.front + REAR.run : REAR.from;
    L.errand(
      p.x,
      p.z,
      near,
      throne
        ? ['crouch', { act: 'gaze' }, { act: 'hop', dir: 1 }, { act: 'turn', to: p.yaw, on: 'throned' }, 'sit']
        : ['stand', { act: 'gaze', d: 0.4 }, 'scratch', { act: 'claw' }, 'stand', { act: 'pleased' }, { act: 'turn', to: p.yaw - 0.35 }, 'sit'],
    );
    const [x, z] = this.local(p, L.root.x, L.root.z);
    if (Math.abs(Math.atan2(x, z)) > 0.14 && Math.hypot(x, z) > near) {
      L.via = [L.way];
      L.way = this.at(p, 0, near + 2.2);
    }
    this.goal = name;
    this.cool = 70 + 60 * L.R();
    return true;
  }
  /**
   * Someone asks for something. Returns true if it has to wait: mid-air she finishes the jump (or the pounce) first, and from the
   * throne she gets down first, unless it is something she can do up there.
   */
  hold(ask, list) {
    if (this.free) return false;
    const L = this.life,
      a = L.act,
      turning = (o) => o && o.n === 'turn';
    if (
      (a && a.n === 'hop' && a.t > 0) ||
      (a && a.n === 'pounce' && a.t > 0.1 && a.t < 0.92) ||
      (this.perch && (turning(a) || L.queue.some((q) => q && q.act === 'turn')))
    ) {
      this.after = ask;
      return true;
    }
    this.after = null;
    if (!this.perch) {
      this.goal = null;
      return false;
    }
    if (list && list.every((n) => STAY.includes(n))) return false;
    this.leave(ask);
    return true;
  }
  leave(ask) {
    this.free = true;
    this.life.plan(['stand', { act: 'hop', dir: -1 }], 1);
    this.free = false;
    this.after = ask;
  }
  /** an act of hers begins; false if it makes no sense here */
  start(a) {
    const L = this.life,
      r = L.root,
      t = this.places?.throne;
    if (a.n === 'hop') {
      const C = a.dir > 0 ? UP : DOWN,
        [, z] = this.local(t, r.x, r.z);
      // something kept her from getting there
      if (a.dir > 0 && Math.abs(z - t.front - REAR.run + 0.2) > 1.2) return false;
      const [x1, z1] = a.dir > 0 ? this.at(t, 0, 0.42) : this.at(t, 0, t.front + 2.5);
      a.d = C.d;
      a.C = C;
      this.C = C;
      a.to = { x: x1, z: z1, yaw: a.dir > 0 ? t.yaw + Math.PI : t.yaw };
    } else if (a.n === 'turn') {
      a.d = 9;
      const w = wrap(a.to - r.yaw);
      a.s = Math.abs(w) > 2.4 ? (L.R() < 0.5 ? 1 : -1) : Math.sign(w);
    } else if (a.n === 'claw' && L.st.name !== 'scratch') return false;
    return true;
  }
  /** an act of hers is over */
  end(a) {
    if (a.n === 'claw') this.life.say?.('scratched');
    if (a.on && !this.after) this.life.say?.(a.on);
    if (this.after && !(this.perch && a.n === 'hop')) {
      const f = this.after;
      this.after = null;
      this.life.queue = [];
      f();
      return true;
    }
    return false;
  }
  /** square to the post when she rears up, a step back from it when she comes down */
  square(from, to) {
    const p = this.places?.post;
    if (!p || (from !== 'scratch' && to !== 'scratch')) return;
    const [x, z] = this.at(p, 0, to === 'scratch' ? REAR.near : REAR.from - 0.2);
    this.life.feet.goal = { x, z, yaw: p.yaw + Math.PI };
    this.life.feet.rope = (f) => this.rope(f, REAR.reach, 0);
  }
  /** a front paw flat on the rope at height y, `off` away from it: x, z, y, and which way the paw faces */
  rope(f, y, off) {
    const p = this.places.post,
      d = p.yaw + (f === 'fL' ? -1 : 1) * REAR.splay,
      R = p.r + REAR.gap + off;
    return [p.x + Math.sin(d) * R + this.lean.x * y * y, p.z + Math.cos(d) * R + this.lean.z * y * y, y, d + Math.PI];
  }
  /** keep all of her on the cushion: where a new position would put her, corrected */
  tame(r, to) {
    const t = this.places?.throne,
      k = ROOM[to];
    if (!this.perch || !k) return;
    const [x, z] = this.local(t, r.x, r.z);
    const side = to === 'sleep' ? -0.5 : 0;
    [r.x, r.z] = this.at(t, clamp(x, side - 0.12, side + 0.12), clamp(z, k[0], k[1]));
  }
  /** no paw goes over the edge of the cushion while she is up there */
  fence(w) {
    const t = this.places?.throne;
    if (!this.perch) return w;
    const [x, z] = this.local(t, w[0], w[1]);
    return this.at(t, clamp(x, -1.68, 1.68), clamp(z, -1.64, 1.64));
  }
  /** how high a paw has to be at (x, z) to miss the edge of the cushion */
  clear(x, z) {
    const t = this.places?.throne;
    if (!t) return -9;
    const h = this.life.feet.ground(t.x, t.z, 9),
      out = this.C === DOWN ? 0.22 : 0;
    return mix(-0.1, h + 0.06, ss(t.front + (out ? 1 : 0.5), t.front + out, this.local(t, x, z)[1]));
  }
  update(dt) {
    const L = this.life,
      a = L.act,
      r = L.root;
    this.cool -= dt;
    this.rest -= dt;
    this.up = clamp(this.up + dt * ((this.perch && !(a && a.n === 'hop')) || (a && a.dir < 0 && a.t < 0.6) ? 1.1 : -2.2));
    let pull = 0;
    if (a && a.n === 'claw') pull = pulse(a.t, 0.1, 0.5, a.d - 0.4, a.d) * (0.7 + 0.3 * Math.sin((a.t / REAR.beat) * TAU * 2));
    const p = this.places?.post;
    if (p)
      for (const [k, d] of [
        ['x', Math.sin(p.yaw)],
        ['z', Math.cos(p.yaw)],
      ])
        this.lean[k] += (d * pull * 0.0024 - this.lean[k]) * (1 - Math.exp(-dt * 14));
    if (!a) return;
    if (a.n === 'hop') {
      if (a.t > 0 && !a.go) {
        a.go = 1;
        L.feet.hop(a.to, a.C);
      }
      if (a.t > 0.17 && !a.u) {
        a.u = 1;
        L.setPose('leap', 0.38, 1);
        if (a.dir < 0) this.perch = null;
      }
      if (a.t > a.C.f2 && !a.l) {
        a.l = 1;
        L.setPose('stand', 0.6, 1);
        if (a.dir > 0) this.perch = 'throne';
        else this.goal = null;
      }
    } else if (a.n === 'turn' && a.t > 0) {
      let w = wrap(a.to - r.yaw);
      if (Math.abs(w) > 1.6) w = Math.abs(w) * a.s;
      a.w = w;
      r.yr += (clamp(w * 1.7, -1, 1) * 2.5 * ss(0, 0.25, a.t) - r.yr) * (1 - Math.exp(-dt * 10));
      if (this.perch) {
        // round on the spot, all four paws on the cushion
        const t = this.places.throne,
          h = r.yaw - t.yaw,
          [x, z] = this.at(t, 0.3 * Math.sin(h), 0.27 + 0.13 * Math.cos(h)),
          k = 1 - Math.exp(-dt * 4.5);
        r.x += (x - r.x) * k;
        r.z += (z - r.z) * k;
      }
      // the rest of the turn runs out by itself
      if (Math.abs(w - r.yr / 3.5) < 0.07 && a.t > 0.1) a.t = a.d;
    }
  }
  /** things she thinks of by herself; null: nothing in particular */
  think(name) {
    const L = this.life,
      R = L.R();
    if (this.perch) {
      if (name === 'sit' && R < 0.7) return ['groom', 'loaf', 'lie', 'yawn'][Math.floor(L.R() * 4)];
      return null;
    }
    // she has only just got here
    if (this.stay && name !== 'stand' && !L.queue.length) {
      L.dwell = this.stay * (0.8 + 0.6 * L.R());
      this.stay = 0;
      return () => {};
    }
    if (this.places?.haunts && this.rest < 0 && (name === 'sit' || name === 'stand') && R > 0.45)
      return () => this.haunt();
    if (this.places && this.cool < 0 && (name === 'sit' || name === 'stand') && R < 0.3)
      return () => this.go(L.R() < 0.5 ? 'throne' : 'post');
    return null;
  }
  /** off to one of her own spots: a window, the water, the box, the sun */
  haunt(name) {
    const L = this.life,
      r = L.root,
      list = this.places.haunts.filter((h) => (name ? h.name === name : h.when() && h !== this.last));
    if (!list.length) return false;
    // whichever is near, more or less
    const far = (h) => Math.hypot(h.x - r.x, h.z - r.z) * (0.5 + L.R()),
      best = list.map((h) => [far(h), h]).sort((a, b) => a[0] - b[0])[0][1];
    this.last = best;
    this.rest = 25 + 40 * L.R();
    const p = best.at ? best.at(r) : best;
    L.errand(p.x, p.z, best.near, [...best.then], true);
    this.stay = best.stay;
    return true;
  }
  // ---- numbers on top of the pose
  overlay(P, a, t) {
    const L = this.life,
      n = L.st.name;
    if (this.up > 0) {
      const k = ss(0, 1, this.up),
        rest = [1.25, 2.45, -0.35, 0.3],
        // curling up, the tail stays round her until she is down: there is a chair behind her
        nap = ss(0.5, 1, L.st.k),
        to = n === 'stand' || n === 'leap' ? [0.7, 1.7, 0.75, -0.2] : n === 'sleep' ? P.tail.map((v, i) => mix(rest[i], v, nap)) : rest;
      P.tail = P.tail.map((v, i) => mix(v, to[i], k));
    }
    // beside the post she carries her tail straight up, or it sweeps through it as she turns away
    const p = this.places?.post;
    if (p && n === 'walk') P.tup = Math.max(P.tup || 0, ss(5, 3.6, Math.hypot(L.root.x - p.x, L.root.z - p.z)));
    if (!a) return;
    if (a.n === 'hop') {
      const C = a.C,
        q = ss(-0.02, 0.17, a.t) * (1 - ss(a.d - 0.3, a.d, a.t)),
        m = (v, k) => mix(v, eased(C[k], a.t), q);
      P.dil = 0.8;
      P.la *= 1 - q;
      P.er += 0.2 * q;
      P.hip = [P.hip[0] * (1 - q), m(P.hip[1], 'hy'), m(P.hip[2], 'hz')];
      P.sh = m(P.sh, 'sh');
      P.sp = [m(P.sp[0], 's0'), m(P.sp[1], 's1'), m(P.sp[2], 's2')];
      for (const k of ['sc', 'np', 'hp', 'kn']) P[k] = m(P[k], k);
      P.cu *= 1 - q;
      P.f = [...P.f];
      P.h = [...P.h];
      P.f[1] = mix(P.f[1], 0.13, q);
      P.h[1] = mix(P.h[1], 0.13, q);
      P.f[3] = m(P.f[3], 'fa');
      P.f[4] = m(P.f[4], 'ft');
      P.h[3] = m(P.h[3], 'ha');
      P.h[4] = m(P.h[4], 'ht');
      const s = q * (a.dir > 0 ? 1 : ss(0.55, 0.95, a.t));
      P.tail = [P.tail[0] * (1 - s), P.tail[1] * (1 - s * 0.7), m(P.tail[2], 't0'), m(P.tail[3], 't1')];
    } else if (a.n === 'gaze') {
      // measuring the height: head up, a shift of the weight, a look, a lower crouch
      const k = pulse(a.t, 0, 0.22, 9, 10),
        b = pulse(a.t, 0.2, 0.33, 0.45, 0.62);
      P.la *= 1 - k;
      P.np -= (0.5 - 0.1 * b) * k;
      P.hp -= (0.47 - 0.14 * b) * k;
      P.dil = k;
      P.hip = [P.hip[0] + 0.07 * Math.sin(a.t * 14) * b, P.hip[1] + 0.04 * b, P.hip[2] - 0.05 * b];
      P.ro += 0.05 * Math.sin(a.t * 14) * b;
    } else if (a.n === 'turn') {
      // the head goes first, the spine follows it round
      const w = clamp(a.w || 0, -1, 1) * pulse(a.t, 0, 0.2, 20, 21);
      P.la *= 1 - 0.8 * Math.abs(w);
      P.hy += 0.5 * w;
      P.cu += 0.18 * w;
      P.hp += 0.1 * Math.abs(w);
    } else if (a.n === 'pleased') {
      const k = pulse(a.t, 0, 0.3, a.d - 0.4, a.d);
      P.ey = Math.min(P.ey, 1 - 0.85 * pulse(a.t, 0.15, 0.5, 0.95, a.d));
      P.hp -= 0.12 * k;
      P.tup = k;
    } else if (a.n === 'claw') this.claw(P, a);
  }
  /** Alternating pulls: a paw rakes down with her weight behind it, lets go, reaches up again while the other one rakes. */
  claw(P, a) {
    const e = pulse(a.t, 0, 0.5, a.d - 0.7, a.d - 0.1),
      T = a.t / REAR.beat,
      F = this.life.feet;
    [
      ['fL', 0],
      ['fR', 0.5],
    ].forEach(([f, o]) => {
      const c = (T + o) % 1,
        down = clamp(c / 0.56),
        back = clamp((c - 0.56) / 0.44),
        u = back > 0 ? 1 - ss(0, 1, back) : Math.sin(((down * down * (3 - 2 * down)) * Math.PI) / 2) ** 1.2,
        air = Math.sin(Math.PI * back),
        [x, z, y, r] = this.rope(f, REAR.reach - REAR.pull * u * e, 0.14 * air * e),
        s = F.s[f];
      Object.assign(s, { x, z, r, sw: null });
      s.r = this.life.root.yaw + wrap(r - this.life.root.yaw);
      s.y = y - s.g;
      s.mt = -0.5 * u * e - 0.2 * air * e;
      s.tp = 0.5 * air * e;
    });
    const w = Math.sin(T * TAU - 0.5);
    P.ro += 0.07 * w * e;
    P.cu += 0.05 * w * e;
    P.sh -= (0.05 + 0.03 * Math.sin(T * TAU * 2)) * e;
    P.hip = [P.hip[0] + 0.05 * w * e, P.hip[1] - (0.08 - 0.025 * Math.cos(T * TAU * 2)) * e, P.hip[2] - 0.07 * e];
    P.hp += 0.03 * Math.sin(T * TAU * 2 + 1) * e;
    P.hr += 0.05 * w * e;
    P.ey = Math.min(P.ey, 1 - 0.45 * e);
    P.er += 0.35 * e;
    P.ta += 0.12 * e;
  }
}

// ---- footwork, used by Feet (feet.js)
/** a jump between two heights: remember where every paw starts and where it comes down */
export function hopPlan(feet, to, C) {
  const r = feet.root,
    L = feet.lay('stand'),
    A = {};
  for (const f of ['fL', 'fR', 'hL', 'hR']) {
    const o = feet.s[f],
      k = f[0],
      l = [L[f][0], 0, TOUCH[k]],
      late = f[1] === 'R' ? 0.025 : 0,
      w = feet.at(l, to);
    o.sw = null;
    A[f] = { a: C[k + '1'] + late, b: C[k + '2'] + late, x: o.x, z: o.z, y0: o.g + o.y, r: o.r, l, w, g: feet.ground(w[0], w[1], 9) };
  }
  const g1 = (A.hL.g + A.hR.g) / 2;
  return { leap: 1, hop: C, t: 0, d: C.d, x0: r.x, z0: r.z, x1: to.x, z1: to.z, w: wrap(to.yaw - r.yaw), yaw: r.yaw, g0: r.g, g1, A, list: [] };
}
export function hopAt(feet, m) {
  const r = feet.root,
    C = m.hop,
    e = eased(C.go, m.t);
  r.x = mix(m.x0, m.x1, e);
  r.z = mix(m.z0, m.z1, e);
  r.yaw = m.yaw + m.w * ss(C.f1, C.f2, m.t);
  r.yr = 0;
  r.g = mix(m.g0, m.g1, eased(C.rise, m.t, 0.03));
  for (const f in m.A) {
    const q = m.A[f],
      o = feet.s[f],
      u = clamp((m.t - q.a) / (q.b - q.a));
    o.mt = o.tp = 0;
    if (u <= 0) continue;
    if (u >= 1) {
      if (!q.done) Object.assign(o, { x: q.w[0], z: q.w[1], y: 0, r: r.yaw, g: q.g });
      q.done = 1;
      continue;
    }
    const K = f[0] === 'f' ? 'F' : 'H',
      p = feet.at([q.l[0] * mix(0.8, 1, Math.abs(2 * u - 1)), 0, q.l[2] + keyed(C[K + 'z'], u)], r),
      i = K === 'F' && C === UP ? 0 : ss(0, C === DOWN && K === 'H' ? 0.55 : 0.4, u),
      // going up, the front paws rise in front of the cushion until her shoulders are well above them, then reach in
      over = K === 'F' && C === UP,
      w = ss(over ? 0.27 : 0.6, 1, u);
    o.x = mix(mix(q.x, p[0], i), q.w[0], w);
    o.z = mix(mix(q.z, p[1], i), q.w[1], w);
    // held up under her body, which is itself on the way up or down
    o.y = 0.62 * keyed(C[K + 'y'], u);
    o.g = mix(mix(q.y0, r.g, ss(0, 0.35, u)), q.g, ss(0.75, 1, u));
    o.y = Math.max(o.y, Math.min(feet.clear(o.x, o.z) - o.g, keyed(over ? RISE : BRIM, u)));
    o.r = mix(q.r, r.yaw, i);
  }
}

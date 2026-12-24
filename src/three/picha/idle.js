// @ts-nocheck
// What she does while she does nothing: breath, lids, ears, and the small habits in between.
// Nothing here runs on a fixed beat. Every event picks its own moment, size and length.
import { ss, mix, clamp } from './sculpt.js';
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
  /** up from a to b, down again from c to d */
  bump = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));
/** poses in which she can doze off, and how readily */
const DOZE = { loaf: 1, lie: 0.8, sit: 0.35, knead: 0 };
/** length of each habit in seconds */
const HABIT = { lick: 0.62, licks: 1.2, sniff: 1.9, shake: 0.85, swallow: 0.7 };

export class Idle {
  constructor(R) {
    this.R = R;
    // breath: where in the cycle, how deep and how long this one is
    this.b = { p: 0, amp: 1, len: 1, v: 0, lag: 0 };
    this.blinks = [];
    this.nextBlink = 1.6;
    this.shut = 0;
    this.rest = 0; // seconds of peace and quiet
    this.droop = 0;
    this.nod = 0;
    this.heard = null;
    this.nextNoise = 7;
    this.nextCheck = 0;
    this.eyeAt = 0;
    this.ears = [1, -1].map((s) => ({ s, y: 0, x: 0, vy: 0, vx: 0, ty: 0, tx: 0, t: 1 + R() * 2, j: 0, jt: 0, w: 15 }));
    this.flick = null;
    this.nextFlick = 4;
    this.habit = null;
    this.nextHabit = 9;
    this.dream = null;
    this.nextDream = 5;
    this.tip = 0;
    this.gaze = { x: 0, y: 0, t: 0 };
    this.pupil = 0.42;
    this.loved = 0;
    /** a look over the shoulder that step() in picha.js still has to take: -1..1, or 0 */
    this.turn = 0;
    this.t = 0;
  }
  between(a, b) {
    return a + (b - a) * this.R();
  }
  /** something fast is going on, so this is no time to save on pictures */
  get active() {
    return !!(this.blinks.length || this.flick || this.habit || this.dream || this.ears.some((e) => Math.abs(e.vy) > 0.4));
  }
  /** a sound at a point in the room. loud 0..1: how much of her attention it is worth */
  listen(p, loud = 0.5) {
    const h = this.heard;
    if (h && h.loud > loud + 0.2 && this.t < h.until - 0.3) return;
    if (h && Math.hypot(h.x - p.x, h.z - p.z) < 1 && this.t < h.until) {
      h.x = p.x;
      h.z = p.z;
      h.until = Math.max(h.until, this.t + 0.5 + loud);
      return;
    }
    this.heard = { x: p.x, z: p.z, loud, from: this.t, until: this.t + this.between(0.9, 1.6) + loud * 1.4, looked: false };
    if (loud > 0.4) this.rouse();
  }
  rouse() {
    this.rest = 0;
  }
  blink(kind = 'quick') {
    if (this.blinks.length) return;
    const t = this.t;
    if (kind === 'slow') this.blinks.push({ t, d: this.between(2.1, 3), slow: 1 });
    else {
      this.blinks.push({ t, d: this.between(0.19, 0.27), deep: this.R() < 0.14 ? 0.6 : 1 });
      if (this.R() < 0.13) this.blinks.push({ t: t + this.between(0.3, 0.42), d: 0.2, deep: 1 });
    }
  }
  twitch(s, n = 0) {
    this.flick = { t: this.t, s, n: n || (this.R() < 0.3 ? 2 : 1), d: this.between(0.16, 0.24), k: this.between(0.7, 1.2) };
  }
  start(n) {
    if (!this.habit) this.habit = { n, t: 0 };
  }
  // ---- the breath: in, out faster at first than at last, and a moment of nothing
  breathe(dt, rate, effort, asleep) {
    const b = this.b;
    b.p += (dt * rate) / (Math.PI * 2) / b.len;
    if (b.p >= 1) {
      b.p %= 1;
      // now and then a sigh, when all is well
      const sigh = effort < 0.1 && this.rest > 8 && this.R() < (asleep ? 0.05 : 0.07);
      b.amp = sigh ? 1.9 : this.between(0.82, 1.14);
      b.len = sigh ? 1.7 : this.between(0.9, 1.14);
      if (sigh) b.sigh = 1;
    }
    const top = 0.41,
      end = mix(0.86, 1, clamp(effort * 2)),
      u = clamp((b.p - top) / (end - top)) ** 0.75,
      v = b.p < top ? ss(0, top, b.p) : (1 - u) ** 2 * (1 + 2 * u);
    // -1 empty .. 1 full; asleep it is deeper and from further down
    b.v += ((v * 2 - 1) * b.amp * (asleep ? 1.25 : 1) - b.v) * (1 - Math.exp(-dt * 22));
    b.lag += (b.v - b.lag) * (1 - Math.exp(-dt * 3.4));
  }
  /**
   * One moment. c: { pose, still (0..1), awake (lids), er (ears laid back), love, busy, walk, calm (reduced motion),
   * head: {x, z, yaw}, eye: the viewer, near: how close they are, bright, keen }
   */
  step(dt, c) {
    this.t += dt;
    const t = this.t,
      R = this.R,
      asleep = c.pose === 'sleep',
      idle = !c.busy && c.walk < 0.1;
    this.rest = idle && c.keen < 0.2 ? this.rest + dt : 0;
    // ---- lids
    if (t > this.nextBlink && !this.blinks.length) {
      const fond = c.love > 0.4 || (c.near && this.rest > 3);
      this.blink(idle && R() < (fond ? 0.45 : 0.2) ? 'slow' : 'quick');
      // watching something she hardly blinks at all
      this.nextBlink = t + (c.keen > 0.5 ? this.between(8, 18) : this.between(3.5, 8) + 9 * R() ** 1.8);
    }
    this.blinks = this.blinks.filter((b) => t < b.t + b.d);
    let shut = 0;
    for (const b of this.blinks) {
      const u = (t - b.t) / b.d;
      if (u < 0) continue;
      // a cat's kiss: half shut, a pause, all the way, and slowly back
      shut = Math.max(
        shut,
        b.slow
          ? 0.5 * ss(0, 0.22, u) * (1 - ss(0.62, 1, u)) + 0.46 * bump(u, 0.27, 0.45, 0.6, 0.92)
          : b.deep * bump(u, 0, 0.36, 0.44, 1),
      );
    }
    this.shut = shut;
    // left in peace her eyes grow heavy, sink, and come up again when they have sunk too far
    {
      const k = c.calm || asleep ? 0 : (DOZE[c.pose] || 0) * ss(9, 24, this.rest) * (1 - clamp(c.love * 2));
      const wave = 0.5 + 0.5 * Math.sin(t * 0.33 + 1.3 * Math.sin(t * 0.11));
      this.droop += (k * mix(0.3, 0.92, wave) - this.droop) * (1 - Math.exp(-dt * (k ? 0.9 : 9)));
      this.nod += (k * ss(0.72, 1, wave) - this.nod) * (1 - Math.exp(-dt * (wave > 0.72 ? 0.8 : 7)));
    }
    // ---- eyes are never quite still
    if (t > this.gaze.t) {
      this.gaze.x = this.between(-0.022, 0.022);
      this.gaze.y = this.between(-0.014, 0.014);
      this.gaze.t = t + this.between(0.35, 2.2);
    }
    this.pupil += (mix(0.6, 0.38, c.bright) + 0.16 * c.keen + 0.03 * Math.sin(t * 0.7) - this.pupil) * (1 - Math.exp(-dt * 3));
    if (c.calm) return;

    // ---- ears
    const look = (x, z) => wrap(Math.atan2(x - c.head.x, z - c.head.z) - c.head.yaw);
    // someone moving about behind her is worth an ear
    {
      const e = look(c.eye.x, c.eye.z);
      if (Math.abs(e) > 1.5 && (Math.abs(wrap(e - this.eyeAt)) > 0.3 || t > this.nextCheck)) {
        this.listen(c.eye, 0.35);
        this.eyeAt = e;
        this.nextCheck = t + this.between(4, 9);
      }
    }
    // the house has noises only she can hear
    if (t > this.nextNoise) {
      this.nextNoise = t + this.between(13, 34);
      if (idle && !this.heard) {
        const a = c.head.yaw + (R() < 0.5 ? -1 : 1) * this.between(1.3, 3);
        this.listen({ x: c.head.x + Math.sin(a) * 9, z: c.head.z + Math.cos(a) * 9 }, this.between(0.25, asleep ? 0.4 : 0.9));
      }
    }
    if (this.heard && t > this.heard.until) {
      this.heard = null;
      for (const e of this.ears) e.t = t + this.between(0, 0.5);
    }
    const h = this.heard,
      b = h ? look(h.x, h.z) : 0;
    // loud, and out of sight: the head follows the ears
    if (h && !h.looked && t > h.from + 0.35) {
      h.looked = true;
      if (h.loud > 0.62 && idle && !asleep && Math.abs(b) > 0.7) this.turn = Math.sign(b) * clamp(Math.abs(b) / 1.6, 0.4, 1);
    }
    for (const e of this.ears) {
      const side = b * e.s, // positive: the sound is on this ear's side
        on = h && t > h.from + (side > 0 ? 0 : 0.13);
      if (on) {
        e.w = 24;
        e.ty = side >= 0 ? clamp(side - 0.4, -0.15, 1.25) : side < -2.1 ? clamp((-side - 2) * 1.25, 0, 1.15) * (h.loud > 0.45 ? 1 : 0.35) : -0.14;
        e.tx = 0.03;
        // a source is found by small corrections
        if (t > e.jt) {
          e.j = this.between(-0.09, 0.09);
          e.jt = t + this.between(0.22, 0.7);
        }
      } else if (!h && t > e.t) {
        const r = R();
        e.j = 0;
        e.w = this.between(9, 20);
        e.ty = r < 0.34 ? 0 : r < 0.72 ? this.between(-0.16, 0.3) : r < 0.92 ? this.between(0.4, 0.85) : this.between(0.95, 1.22);
        e.tx = r < 0.34 ? 0 : this.between(-0.07, 0.07);
        e.t = t + (r < 0.72 ? this.between(0.9, 5) : this.between(0.5, 1.7));
      }
      // laid back or in the middle of a yawn they have other work; asleep they still keep half a watch
      const free = mix(0.4, 1, clamp(c.awake * 2)) * (1 - clamp(Math.abs(c.er) * 1.7)) * (1 - c.fold),
        w = e.w,
        m = 1 + 2 * w * dt + w * w * dt * dt;
      e.vy = (e.vy + ((e.ty + e.j) * free - e.y) * w * w * dt) / m;
      e.vx = (e.vx + (e.tx * free - e.x) * w * w * dt) / m;
      e.y += e.vy * dt;
      e.x += e.vx * dt;
    }
    if (t > this.nextFlick && !this.flick) {
      this.twitch(R() < 0.5 ? 1 : -1);
      this.nextFlick = t + (R() < 0.22 ? this.between(0.4, 0.9) : this.between(3.5, 13));
    }
    if (this.flick && t > this.flick.t + this.flick.d * this.flick.n) this.flick = null;

    // ---- habits
    if (this.habit) {
      this.habit.t += dt;
      if (this.habit.t > HABIT[this.habit.n] || !idle) this.habit = null;
    } else if (t > this.nextHabit) {
      this.nextHabit = t + this.between(8, 22);
      if (idle && !asleep && c.still > 0.8 && c.love < 0.3) {
        const r = R();
        this.start(r < 0.4 ? 'lick' : r < 0.55 ? 'licks' : r < 0.85 ? 'sniff' : r < 0.94 ? 'swallow' : 'shake');
      }
    }
    // hands gone: sometimes she shakes her fur straight
    if (c.love > 0.5) this.loved = 1;
    else if (this.loved && c.love < 0.12) {
      this.loved = 0;
      if (idle && !asleep && R() < 0.5) this.start(R() < 0.7 ? 'shake' : 'lick');
    }
    // ---- dreams: a few seconds of small runs, then peace
    if (!asleep || c.still < 0.5) {
      this.dream = null;
      this.nextDream = t + this.between(4, 9);
    } else if (this.dream) {
      if (t > this.dream.end) {
        this.dream = null;
        this.nextDream = t + this.between(9, 24);
      }
    } else if (t > this.nextDream) this.dream = { t, end: t + this.between(1.6, 4), q: this.between(0, 9) };
    this.tip = Math.max(0, this.tip - dt * 0.6);
    if (h && h.loud > 0.5 && t - h.from < dt * 1.5) this.tip = 1;
  }
  /** lays all of it over the pose she is in */
  pose(P, c) {
    const t = this.t;
    P.ey *= 1 - 0.8 * this.droop;
    if (c.calm) return;
    P.hp += 0.13 * this.nod;
    P.np += 0.07 * this.nod;
    const face = (w) => (P.sq = [P.sq[0], P.sq[1], Math.max(P.sq[2], w)]);
    const a = this.habit;
    if (a) {
      const T = a.t;
      if (a.n === 'lick' || a.n === 'licks') {
        for (const s of a.n === 'licks' ? [0, 0.52] : [0]) {
          const k = bump(T - s, 0.05, 0.2, 0.32, 0.55);
          P.tg = Math.max(P.tg || 0, k);
          P.hp -= 0.03 * k;
          P.tj = Math.max(P.tj || 0, 0.03 * k);
        }
        P.ey *= 1 - 0.25 * bump(T, 0.05, 0.2, 0.35, 0.6);
      } else if (a.n === 'sniff') {
        // nose up, five sniffs a second
        const k = bump(T, 0, 0.35, 1.4, 1.9),
          s = Math.sin(T * 31);
        P.hp -= (0.15 + 0.014 * s) * k;
        P.np -= 0.05 * k;
        face((0.16 + 0.1 * s) * k);
      } else if (a.n === 'shake') {
        const k = bump(T, 0, 0.12, 0.5, 0.85),
          s = Math.sin(T * 40);
        P.hr += 0.27 * s * k;
        P.hy += 0.1 * Math.sin(T * 40 + 1.2) * k;
        P.hp += 0.07 * k;
        P.er += 0.25 * k;
        P.ey *= 1 - 0.92 * bump(T, 0, 0.1, 0.55, 0.8);
      } else if (a.n === 'swallow') {
        const k = bump(T, 0, 0.2, 0.3, 0.7);
        P.hp += 0.045 * k;
        P.tj = Math.max(P.tj || 0, 0.02 * k);
      }
    }
    if (this.dream) {
      const D = this.dream,
        u = t - D.t,
        env = ss(0, 0.3, u) * (1 - ss(D.end - D.t - 0.4, D.end - D.t, u)),
        // running in her sleep: quick beats that come and go
        run = (f) => Math.max(0, Math.sin(t * 23 + f)) ** 3 * Math.max(0, Math.sin(t * 2.9 + D.q + f)) * env;
      for (const [n, f] of [['fr', 0], ['fl', 2.2]]) {
        P[n] = [...P[n]];
        const k = run(f);
        P[n][1] += 0.03 * k;
        P[n][4] += 0.3 * k;
      }
      P.ey = Math.max(P.ey, 0.05 * Math.max(0, Math.sin(t * 17)) * env);
      face(0.22 * run(1));
      P.hp += 0.012 * run(3);
    }
  }
  /** the flick of one ear, -1..1 */
  snap(s) {
    const f = this.flick;
    if (!f || f.s !== s) return 0;
    const u = ((this.t - f.t) / f.d) % 1;
    return f.k * (ss(0, 0.22, u) * (1 - ss(0.3, 1, u)) - 0.35 * bump(u, 0.55, 0.72, 0.75, 1));
  }
}

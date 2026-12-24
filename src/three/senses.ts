/**
 * What you feel and hear of her: vibration in the hand (Android; iPhones do not
 * let web pages do this) and small sounds, all made here, nothing downloaded.
 * The purr itself is hers (life.js); this is everything that touches something.
 */
import type { PerspectiveCamera } from 'three';
import type { Picha, PichaTouch } from './picha/picha';

export type Contact = PichaTouch | 'bounce' | 'bump' | 'bat' | 'roll' | 'grab' | 'treat' | 'tap' | 'fur' | 'trap' | 'huff';
/** what happens under your own finger feels the same from any distance */
const HANDS = { grab: 1, tap: 1, fur: 1, trap: 1, roll: 1 };

/** can this device be felt at all? */
export const canBuzz = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;

/** what is under a paw or a ball */
export type Surface = 'rug' | 'wood' | 'cushion';

// ---- textures. A phone can only switch its motor on and off, so what a thing feels like is told by rhythm: a claw is a
// ragged rasp, a paw on the rug one dull touch, on the boards a touch and the tick of a nail, a purr a flutter that swells
// and fades with her breath. Lengths are kept short throughout: a cat weighs very little.
const rnd = (a: number, b: number) => a + (b - a) * Math.random();
/** a pulse of `ms`, never twice quite the same */
const p = (ms: number) => ms * rnd(0.88, 1.12);
/** `long` ms of flutter whose strength follows `how` (0..1 along it): short pulses in a quick beat feel like a softer motor */
const swell = (long: number, how: (u: number) => number, beat = 13) => {
  const out: number[] = [];
  for (let t = 0; t < long; t += beat) {
    const on = Math.max(1, beat * 0.62 * how(t / long) * rnd(0.85, 1.15));
    out.push(on, beat - on);
  }
  return out.slice(0, -1);
};
/** a rasp: grains of uneven size and spacing, thinning out */
const rasp = (n: number, f: number) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(rnd(1.5, 3 + 3 * f) * (1 - (0.5 * i) / n), rnd(4, 8) + (i / n) * 9);
  return out.slice(0, -1);
};

/** on, off, on... for a contact of a given force on a given surface, and its rank: a stronger thing cuts in */
const FEEL: Record<Contact, (f: number, on: Surface) => [number[], number]> = {
  step: (f, on) => [on === 'wood' ? [p(3 + 7 * f), 8, 2] : on === 'cushion' ? swell(40, (u) => 0.3 - 0.2 * u) : [p(4 + 8 * f)], 1],
  // gathering, then gone
  leap: (f) => [[2, 15, 3, 12, 5, 9, p(6 + 5 * f)], 2],
  // the paws, then the rest of her arriving on top of them
  land: (f, on) => [
    on === 'cushion' ? swell(150, (u) => (0.35 + 0.4 * f) * (1 - u) ** 1.5) : [p(5 + 9 * f), 13, 2 + 4 * f, 19, 2 + f, ...(on === 'wood' ? [9, 2] : [])],
    3,
  ],
  claw: (f) => [rasp(9, f), 2],
  knead: (f) => [swell(190, (u) => f * 0.7 * Math.sin(Math.PI * u)), 1],
  bite: () => [[p(5), rnd(9, 26), rnd(2, 4), rnd(14, 34), rnd(2, 5)], 2],
  lap: () => [[p(4)], 1],
  // hard and short; the next ones come quicker and lighter by themselves
  bounce: (f, on) => [on === 'wood' ? [p(4 + 9 * f), 7, 2] : [p(4 + 7 * f)], 2],
  bump: (f) => [[p(3 + 4 * f), 10, 2], 2],
  bat: (f) => [f < 0.5 ? [2, 9, 2] : [3, 6, p(8)], 2],
  roll: (f) => [[p(3 + 2.5 * f)], 0],
  grab: () => [[p(4), 15, 3, 13, 2], 2],
  treat: () => [[5, rnd(36, 48), 3, 27, 3, 15, 2], 2],
  // fingertips on the floor; a hand in deep fur
  tap: () => [[4, 75, 4], 2],
  fur: () => [[p(5), 12, 2], 1],
  // caught: a grip, then the hind feet
  trap: () => [[p(11), 34, 6, 26, 5, 26, 6, 26, 5, 28, 3], 4],
  huff: (f) => [swell(230, (u) => (0.35 + 0.3 * f) * (1 - u) ** 0.7, 9), 4],
};

export function createSenses(picha: Picha, cam: PerspectiveCamera, under: (x: number, z: number, y: number) => Surface) {
  let buzzing = false;
  let sounding = true;
  let until = 0;
  let rank = 0;
  let breath = 0;
  let beat = 0;
  const buzz = (pattern: number[], how: number) => {
    if (!buzzing || document.hidden || navigator.userActivation?.hasBeenActive === false) return;
    const now = performance.now();
    if (now < until && how <= rank) return;
    const ms = pattern.map((v) => Math.max(1, Math.round(v)));
    navigator.vibrate(ms);
    until = now + ms.reduce((a, b) => a + b, 0) + 6;
    rank = how;
  };
  /** 0.35..1.25: how close you are to her */
  const nearness = () => Math.min(1.25, Math.max(0.35, 11 / cam.position.distanceTo(picha.headPoint())));

  // ---- sounds: short puffs of filtered noise, and for weight a low note that falls
  let noise: AudioBuffer | null = null;
  let last = 0;
  const puff = (c: AudioContext, o: { at?: number; f: number; q?: number; type?: BiquadFilterType; long: number; gain: number; rise?: number }) => {
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = c.currentTime + (o.at ?? 0);
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'lowpass';
    f.frequency.value = o.f * (0.88 + 0.24 * Math.random());
    f.Q.value = o.q ?? 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.rise ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.long);
    s.connect(f).connect(g).connect(c.destination);
    s.start(t, Math.random() * 0.8);
    s.stop(t + o.long + 0.02);
  };
  const thump = (c: AudioContext, from: number, to: number, long: number, gain: number) => {
    const t = c.currentTime;
    const s = c.createOscillator();
    const g = c.createGain();
    s.frequency.setValueAtTime(from, t);
    s.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    s.connect(g).connect(c.destination);
    s.start(t);
    s.stop(t + long + 0.02);
  };
  const sound = (what: Contact, f: number, on: Surface) => {
    const c = picha.purr.ctx;
    if (!c || !sounding || document.hidden || c.state !== 'running') return;
    // never two in the same instant
    if (c.currentTime - last < 0.02) return;
    last = c.currentTime;
    const near = nearness();
    const k = near * near;
    if (what === 'step') {
      puff(c, { f: on === 'wood' ? 380 : 240, long: 0.07, gain: 0.16 * f * k });
      if (on === 'wood') puff(c, { at: 0.008, f: 3400, q: 3, type: 'bandpass', long: 0.018, gain: 0.05 * f * k });
    }
    else if (what === 'land' || what === 'leap') {
      if (what === 'land') thump(c, 95, 48, 0.16, 0.2 * f * k);
      puff(c, { f: what === 'land' ? 300 : 520, long: 0.11, gain: 0.13 * f * k });
    } else if (what === 'claw')
      for (let i = 0; i < 4; i++) puff(c, { at: i * 0.045, f: 1700, q: 1.1, type: 'bandpass', long: 0.06, gain: 0.075 * k });
    else if (what === 'knead') puff(c, { f: 420, long: 0.16, rise: 0.05, gain: 0.05 * k });
    else if (what === 'lap') puff(c, { f: 1150, q: 5, type: 'bandpass', long: 0.05, rise: 0.012, gain: 0.16 * k });
    else if (what === 'bite')
      for (let i = 0; i < 3; i++) puff(c, { at: i * 0.024 + 0.01 * Math.random(), f: 2300, q: 1.6, type: 'bandpass', long: 0.03, gain: 0.09 * k });
    else if (what === 'bounce' || what === 'bump') {
      thump(c, 170, 105, 0.08, 0.13 * f * k);
      puff(c, { f: on === 'wood' ? 900 : 500, long: 0.07, gain: 0.08 * f * k });
    } else if (what === 'bat') puff(c, { f: 700, long: 0.08, gain: 0.1 * k });
    else if (what === 'treat') {
      puff(c, { f: 1500, q: 4, type: 'bandpass', long: 0.03, gain: 0.3 * k });
      puff(c, { at: 0.13, f: 1900, q: 4, type: 'bandpass', long: 0.025, gain: 0.16 * k });
    }
  };

  /** at: where it happens, if not under her */
  const feel = (what: Contact, force = 0.5, at?: { x: number; y?: number; z: number }) => {
    const { x, z, y } = at ? { y: 0, ...at } : picha.root;
    const on = picha.perch ? 'cushion' : under(x, z, y);
    const f = Math.min(1, force * (what in HANDS ? 1 : 0.35 + 0.65 * nearness()));
    const [pattern, how] = FEEL[what](f, on);
    // on the rug a paw set down gently is seen, not felt; nails on the boards you do notice
    if (what !== 'step' || f > (on === 'wood' ? 0.24 : 0.3)) buzz(pattern, how);
    sound(what, force, on);
  };
  picha.onFeel = feel;

  return {
    feel,
    get buzzing() {
      return buzzing;
    },
    buzz(on: boolean) {
      buzzing = on && canBuzz();
      if (!buzzing && canBuzz()) navigator.vibrate(0);
      // a taste of it: one breath of purr
      if (buzzing) buzz(swell(420, (u) => 0.45 * Math.sin(Math.PI * u), 38), 4);
    },
    sound(on: boolean) {
      sounding = on;
    },
    /**
     * hand: a finger is on her right now; what is inside her is felt only through it.
     * Purring, about 25 beats a second, a little slower and softer on the way out, swelling with each breath.
     * Asleep and not purring: her heart.
     */
    update(dt: number, hand: boolean) {
      breath = (breath + dt / 2.6) % 1;
      beat += dt;
      if (!buzzing || !hand) return;
      const love = picha.life.love;
      const now = performance.now();
      if (picha.pose === 'sleep' && love < 0.4) {
        if (beat < 0.46) return;
        beat = 0;
        return buzz([5, 95, 3], 0);
      }
      if (love < 0.15 || now < until - 12) return;
      const into = breath < 0.46;
      const u = into ? breath / 0.46 : (breath - 0.52) / 0.44;
      // the catch between in and out
      if (u < 0 || u > 1) return;
      const full = Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 0.7 * Math.min(1, love * 1.2) * (picha.chin ? 1.2 : 1);
      const long = into ? 38 : 43;
      const out: number[] = [];
      for (let i = 0; i < 5; i++) {
        const on = (into ? 2.5 + 7 * full : 2 + 4.5 * full) * rnd(0.85, 1.15);
        out.push(on, long * rnd(0.95, 1.05) - on);
      }
      buzz(out, 0);
    },
    dispose() {
      picha.onFeel = null;
      if (buzzing) navigator.vibrate(0);
      buzzing = false;
    },
  };
}
export type Senses = ReturnType<typeof createSenses>;

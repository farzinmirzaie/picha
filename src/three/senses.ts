/**
 * What you feel and hear of her: vibration in the hand (Android; iPhones do not
 * let web pages do this) and small sounds, all made here, nothing downloaded.
 * The purr itself is hers (life.js); this is everything that touches something.
 */
import type { PerspectiveCamera } from 'three';
import type { Picha, PichaTouch } from './picha/picha';

export type Contact = PichaTouch | 'bounce' | 'bump' | 'bat' | 'grab' | 'treat' | 'tap' | 'trap' | 'huff';

/** can this device be felt at all? */
export const canBuzz = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;

/** milliseconds on, off, on... for a contact of a given force; the second number is its rank: a stronger thing cuts in */
const FEEL: Record<Contact, (f: number) => [number[], number]> = {
  step: (f) => [[4 + 14 * f], 1],
  leap: (f) => [[8 + 8 * f], 2],
  land: (f) => [[12 + 24 * f], 3],
  claw: () => [[7, 16, 6, 16, 9], 2],
  knead: () => [[11], 1],
  bite: () => [[8, 22, 5], 2],
  bounce: (f) => [[5 + 18 * f], 2],
  bump: (f) => [[5 + 10 * f], 2],
  bat: () => [[14], 2],
  grab: () => [[8], 2],
  treat: () => [[9, 60, 5], 2],
  tap: () => [[9], 2],
  trap: () => [[16, 26, 16, 26, 22], 4],
  huff: () => [[24, 45, 24], 4],
};
/** the purr: about 25 pulses a second, as in the real thing */
const BEAT = 40;

export function createSenses(picha: Picha, cam: PerspectiveCamera) {
  let buzzing = false;
  let sounding = true;
  let until = 0;
  let rank = 0;
  let breath = 0;
  const buzz = (pattern: number[], how: number) => {
    if (!buzzing || document.hidden || navigator.userActivation?.hasBeenActive === false) return;
    const now = performance.now();
    if (now < until && how < rank) return;
    navigator.vibrate(pattern.map(Math.round));
    until = now + pattern.reduce((a, b) => a + b, 0);
    rank = how;
  };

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
  const sound = (what: Contact, f: number) => {
    const c = picha.purr.ctx;
    if (!c || !sounding || document.hidden || c.state !== 'running') return;
    // never two in the same instant
    if (c.currentTime - last < 0.02) return;
    last = c.currentTime;
    const near = Math.min(1.25, Math.max(0.35, 11 / cam.position.distanceTo(picha.headPoint())));
    const k = near * near;
    if (what === 'step') puff(c, { f: 240, long: 0.07, gain: 0.16 * f * k });
    else if (what === 'land' || what === 'leap') {
      if (what === 'land') thump(c, 95, 48, 0.16, 0.2 * f * k);
      puff(c, { f: what === 'land' ? 300 : 520, long: 0.11, gain: 0.13 * f * k });
    } else if (what === 'claw')
      for (let i = 0; i < 4; i++) puff(c, { at: i * 0.045, f: 1700, q: 1.1, type: 'bandpass', long: 0.06, gain: 0.075 * k });
    else if (what === 'knead') puff(c, { f: 420, long: 0.16, rise: 0.05, gain: 0.05 * k });
    else if (what === 'bite')
      for (let i = 0; i < 3; i++) puff(c, { at: i * 0.024 + 0.01 * Math.random(), f: 2300, q: 1.6, type: 'bandpass', long: 0.03, gain: 0.09 * k });
    else if (what === 'bounce' || what === 'bump') {
      thump(c, 170, 105, 0.08, 0.13 * f * k);
      puff(c, { f: 500, long: 0.07, gain: 0.08 * f * k });
    } else if (what === 'bat') puff(c, { f: 700, long: 0.08, gain: 0.1 * k });
    else if (what === 'treat') {
      puff(c, { f: 1500, q: 4, type: 'bandpass', long: 0.03, gain: 0.3 * k });
      puff(c, { at: 0.13, f: 1900, q: 4, type: 'bandpass', long: 0.025, gain: 0.16 * k });
    }
  };

  const feel = (what: Contact, force = 0.5) => {
    const [pattern, how] = FEEL[what](force);
    // a paw set down gently is seen, not felt
    if (what !== 'step' || force > 0.3) buzz(pattern, how);
    sound(what, force);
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
      if (buzzing) buzz([18, 40, 12], 4);
    },
    sound(on: boolean) {
      sounding = on;
    },
    /** hand: a finger is on her right now. The purr is felt only through it. */
    update(dt: number, hand: boolean) {
      breath = (breath + dt / 2.3) % 1;
      const love = picha.life.love;
      if (!buzzing || !hand || love < 0.2 || performance.now() < until - 8) return;
      // stronger breathing in than out, with the smallest of gaps between the two
      const into = breath < 0.48;
      if (!into && breath < 0.54) return;
      const on = (into ? 7 : 5) + (into ? 9 : 5) * Math.min(1, love);
      buzz(Array.from({ length: 11 }, (_, i) => (i % 2 ? BEAT - on : on)), 0);
    },
    dispose() {
      picha.onFeel = null;
      if (buzzing) navigator.vibrate(0);
      buzzing = false;
    },
  };
}
export type Senses = ReturnType<typeof createSenses>;

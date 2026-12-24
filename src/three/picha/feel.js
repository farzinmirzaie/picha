// @ts-nocheck
// Where she meets the world: notices the moment a paw comes down, a claw catches, a tooth closes, and says so once.
// It only watches what feet.js, den.js and life.js have already done.
import { FT } from './feet.js';
import { clamp } from './sculpt.js';

export class Feel {
  constructor() {
    this.air = {};
    this.flown = null;
    this.beat = {};
  }
  /** true once each time `n` moves on to the next whole number */
  tick(key, n) {
    const k = Math.floor(n),
      was = this.beat[key];
    this.beat[key] = k;
    return was !== undefined && k === was + 1;
  }
  update(feet, life, st, tell) {
    const m = feet.mv;
    if (m?.leap) {
      if (m !== this.flown?.m) this.flown = { m };
      const F = this.flown,
        at = (f, k) => m.t >= m.A[f][k],
        // up onto the throne and down again is further than a pounce
        far = m.hop ? 1 : 0.35 + 0.65 * (m.k ?? 1);
      if (!F.up && at('hL', 'a')) {
        F.up = 1;
        tell('leap', far);
      }
      if (!F.front && at('fL', 'b')) {
        F.front = 1;
        tell('land', 0.7 * far);
      }
      if (!F.hind && at('hL', 'b')) {
        F.hind = 1;
        tell('land', far);
      }
      for (const f of FT) this.air[f] = false;
      return;
    }
    const v = st.name === 'walk' ? life.v : 0;
    for (const f of FT) {
      const s = feet.s[f],
        air = !!s.sw;
      // the hind paws are quieter: they step where the front ones have been
      if (this.air[f] && !air && s.y < 0.4) tell('step', clamp((0.18 + v * 0.045) * (f[0] === 'f' ? 1 : 0.7)));
      this.air[f] = air;
    }
    const a = life.act;
    if (a?.n === 'claw' && a.t > 0.3 && a.t < a.d - 0.5) {
      if (this.tick('claw', a.t / 0.26)) tell('claw', 0.8);
    } else delete this.beat.claw;
    if (life.kw > 0.6) {
      if (this.tick('knead', life.press / Math.PI)) tell('knead', 0.6);
    } else delete this.beat.knead;
    if (a?.n === 'sniff' && a.t > 1.8 && a.t < a.d - 1.5) {
      // at the water she laps, at anything else she chews
      if (this.tick('bite', (a.t * 14) / (Math.PI * 2))) tell(life.drinks ? 'lap' : 'bite', 0.6);
    } else delete this.beat.bite;
  }
}

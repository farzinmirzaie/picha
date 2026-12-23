// @ts-nocheck
// Fits the bind pose to a tape measure and a scale.
// Growth: tape + scale readings -> a smooth reshaping of the whole cat. 1 unit = 10 cm.
import * as S from './sculpt.js';
const { ss, mix, clamp, BONES, ID } = S;
export const K = 10,
  C = { fur: 1.5 }; // snug tape still sits on ~1.5 cm of flattened coat in total
const zT = -1.55 - S.XT,
  zN = 0.9,
  jh = BONES[ID.head].b;
export const G = { B: 1, L: 1, T: 1, H: 1, chest: 1, belly: 1, neck: 1, f: 1 };
export function warp(x, y, z, fo, o, hw, out) {
  const X = Math.abs(x),
    q = S.zi(z),
    sg = x < 0 ? -1 : 1,
    lo = ss(0.5, 1, y), // down at the paws all of it is leg, right to the inner side
    lw =
      ss(1.75, 1.15, y) *
      ss(0.06 * lo, 0.08 + 0.12 * lo, X) *
      Math.max(ss(0.42, 0.62, q), ss(-0.42, -0.62, q)),
    fr = z > 0.1;
  const lx = fr ? 0.33 : 0.38,
    lz = fr ? 0.9 : -1.1 - S.XT;
  let s =
    q > 0.3
      ? G.chest
      : q > -0.35
        ? mix(G.belly, G.chest, ss(-0.35, 0.3, q))
        : mix(G.f, G.belly, ss(-1.2, -0.35, q));
  const fade = ss(1.75, 0.65, z + (y - 2.2) * 0.6) * ss(-1.8, -1.4, q);
  s = (s - 1) * fade;
  let a = x + s * mix(x, lx * sg, lw),
    b = y + s * (y - 2.35) * (1 - lw),
    c = z;
  if (fo) {
    const f = G.f - 1,
      n = G.neck - 1;
    a += fo[o] * f + fo[o + 3] * n;
    b += fo[o + 1] * f + fo[o + 4] * n;
    c += fo[o + 2] * f + fo[o + 5] * n;
  }
  b += (G.L - 1) * mix(1.56, clamp(y, 0.2, 1.76) - 0.2, lw);
  c += (G.B - 1) * (clamp(mix(z, lz, lw), zT, zN) - zN) + (z < zT ? (G.T - 1) * (z - zT) : 0);
  if (hw > 0) {
    const q = jhOut;
    a = mix(a, q[0] + (x - jh[0]) * G.H, hw);
    b = mix(b, q[1] + (y - jh[1]) * G.H, hw);
    c = mix(c, q[2] + (z - jh[2]) * G.H, hw);
  }
  out[0] = a;
  out[1] = b;
  out[2] = c;
}
let jhOut = [0, 0, 0];
const tmp = [0, 0, 0];
export const prep = () => {
  const o = [0, 0, 0];
  warp(jh[0], jh[1], jh[2], null, 0, 0, o);
  jhOut = o;
};
export const apply = (src, fo, hw, dst) => {
  prep();
  for (let i = 0, n = src.length / 3; i < n; i++) {
    warp(src[i * 3], src[i * 3 + 1], src[i * 3 + 2], fo, i * 6, hw ? hw[i] : 0, tmp);
    dst[i * 3] = tmp[0];
    dst[i * 3 + 1] = tmp[1];
    dst[i * 3 + 2] = tmp[2];
  }
};
const hull = (p) => {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    h = (q) => {
      const r = [];
      for (const v of q) {
        while (r.length > 1 && c(r[r.length - 2], r[r.length - 1], v) <= 0) r.pop();
        r.push(v);
      }
      r.pop();
      return r;
    };
  return [...h(p), ...h(p.slice().reverse())];
};
export const NC = [0, 2.66, 1.28],
  NN = [0, 0.8, 0.6];
export class Tape {
  constructor(P, I) {
    this.P = P;
    this.I = I;
    this.set = { chest: [], belly: [], neck: [] };
    for (let i = 0; i < P.length; i += 3) {
      const [x, y, z] = [P[i], P[i + 1], P[i + 2]];
      if (Math.abs(z - 0.24) < 0.03 && y > 1.2) this.set.chest.push(i);
      if (Math.abs(S.zi(z) + 0.33) < 0.03 && y > 1.2) this.set.belly.push(i);
      if (Math.abs((y - NC[1]) * NN[1] + (z - NC[2]) * NN[2]) < 0.03 && z > 0.7 && y > 2)
        this.set.neck.push(i);
    }
  }
  loop(n, D) {
    const v =
      n === 'neck' ? (i) => [D[i], D[i + 1] * NN[2] - D[i + 2] * NN[1], i] : (i) => [D[i], D[i + 1], i];
    return hull(this.set[n].map(v));
  }
  girth(n, D) {
    const h = this.loop(n, D);
    let s = 0;
    h.forEach((p, i) => {
      const q = h[(i + 1) % h.length];
      s += Math.hypot(p[0] - q[0], p[1] - q[1]);
    });
    return s * K + C.fur * (n === 'neck' ? 0.7 : 1);
  }
  kg(D) {
    let v = 0;
    const I = this.I;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3;
      v +=
        D[a] * (D[b + 1] * D[c + 2] - D[b + 2] * D[c + 1]) -
        D[a + 1] * (D[b] * D[c + 2] - D[b + 2] * D[c]) +
        D[a + 2] * (D[b] * D[c + 1] - D[b + 1] * D[c]);
    }
    return Math.abs(v) / 6;
  }
} // 1 unit^3 = 1 litre, and a cat is close to 1 kg per litre
export const BASE = { back: 34, leg: 19, tail: 24, head: 10 };
const HEAD0 = 8.3,
  LEG0 = 22;
// m: only the readings that exist. Everything missing is estimated from what is known.
export function solve(m, tape, fo, hw, dst) {
  const back = m.back || BASE.back * Math.cbrt((m.weight || 3.35) / 3.35),
    r = back / BASE.back;
  G.B = r;
  G.L = ((m.leg || LEG0 * r) / K - 0.34) / 1.56;
  G.T = (m.tail || 34 * r) / BASE.tail;
  G.H = (m.head || HEAD0 * Math.sqrt(r)) / BASE.head;
  G.f = 1;
  G.chest = G.belly = G.neck = 1;
  let kg = 0;
  const run = () => apply(tape.P, fo, hw, dst),
    raw = (k) => tape.girth(k, dst) - C.fur * (k === 'neck' ? 0.7 : 1);
  // A fluffy cat measures bigger than she is. With both a scale and a tape reading, the coat under the tape is the unknown that makes them agree.
  const both = m.weight && (m.chest || m.belly);
  if (both) C.fur = 3;
  for (let it = 0; it < (both ? 22 : 14); it++) {
    for (const k of ['chest', 'belly']) if (!m[k]) G[k] = G.f;
    if (!m.neck) G.neck = Math.sqrt(G.f);
    run();
    for (const k of ['chest', 'belly', 'neck'])
      if (m[k]) G[k] = clamp((G[k] * Math.max(5, m[k] - C.fur * (k === 'neck' ? 0.7 : 1))) / raw(k), 0.5, 2);
    kg = tape.kg(dst);
    if (both) {
      const d = kg - m.weight,
        F = C.fur + d * 2.4;
      C.fur = clamp(F, 0.5, 8.5);
      const known = ['chest', 'belly'].filter((k) => m[k]).map((k) => G[k]);
      const t = known.reduce((a, b) => a + b, 0) / known.length;
      G.f = clamp(F === C.fur ? mix(G.f, t, 0.7) : G.f * Math.pow(m.weight / kg, 0.4), 0.62, 1.7);
    } else if (m.weight) G.f = clamp(G.f * Math.pow(m.weight / kg, 0.55), 0.62, 1.7);
  }
  for (const k of ['chest', 'belly']) if (!m[k]) G[k] = G.f;
  if (!m.neck) G.neck = Math.sqrt(G.f);
  run();
  return {
    weight: tape.kg(dst),
    back,
    leg: K * (0.34 + 1.56 * G.L),
    tail: G.T * BASE.tail,
    head: G.H * BASE.head,
    chest: tape.girth('chest', dst),
    belly: tape.girth('belly', dst),
    neck: tape.girth('neck', dst),
  };
}

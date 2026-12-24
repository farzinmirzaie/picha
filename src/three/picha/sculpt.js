// @ts-nocheck
// Her proportions: bones, muscle anchors and the head as a distance field.
// Signed-distance sculpt of Picha, sitting, facing +z. Pure math, no three.js.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx,
    b = (y - cy) / ry,
    c = (z - cz) / rz;
  const k0 = Math.hypot(a, b, c),
    k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
export const cone = (x, y, z, ax, ay, az, ra, bx, by, bz, rb) => {
  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az,
    px = x - ax,
    py = y - ay,
    pz = z - az;
  const t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - mix(ra, rb, t);
};

export const EYE = { x: 0.215, y: 2.645, z: 0.755, r: 0.135 };
export const NOSE = [0, 2.39, 0.98];

export function dHead(x, y, z) {
  const X = Math.abs(x);
  let d = ell(x, y, z, 0, 2.665, 0.4, 0.51, 0.375, 0.47);
  d = smin(d, ell(X, y, z, 0.31, 2.46, 0.46, 0.28, 0.25, 0.28), 0.2);
  d = smin(d, cone(x, y, z, 0, 2.73, 0.72, 0.12, 0, 2.46, 0.885, 0.078), 0.16);
  d = smin(d, ell(X, y, z, 0.108, 2.35, 0.85, 0.135, 0.1, 0.112), 0.08);
  d = smin(d, ell(x, y, z, 0, 2.262, 0.79, 0.11, 0.08, 0.12), 0.06);
  d = smax(d, -(Math.hypot(X - EYE.x, y - EYE.y, z - EYE.z - 0.06) - 0.1), 0.045);
  return d;
}

// The trunk is a tube, so extra back length goes between the ribs and the thighs. "o" coords are the anatomist's sketch, base coords the real cat.
export const XT = 0.25,
  Z0 = 0.35,
  Z1 = -0.45;
export const zb = (z) => (z >= Z0 ? z : z <= Z1 ? z - XT : Z0 + ((z - Z0) * (Z0 - Z1 + XT)) / (Z0 - Z1));
export const zi = (z) => (z >= Z0 ? z : z <= Z1 - XT ? z + XT : Z0 + ((z - Z0) * (Z0 - Z1)) / (Z0 - Z1 + XT));
export const O2B = (p) => [p[0], p[1], zb(p[2])];
// Bind pose: standing square. [parent, joint position]. Limb joints are listed for +x; mirrored below.
export const HO = [0, 0.62, 1.55]; // head-sculpt frame -> body frame
const Jo = {
  hips: [null, [0, 2.15, -1.1]],
  sp1: ['hips', [0, 2.24, -0.62]],
  lb: ['sp1', [0, 2.27, -0.31]],
  sp2: ['lb', [0, 2.26, -0.1]],
  dr: ['sp2', [0, 2.23, 0.14]],
  chest: ['dr', [0, 2.2, 0.42]],
  nk1: ['chest', [0, 2.36, 0.98]],
  nk2: ['nk1', [0, 2.7, 1.32]],
  head: ['nk2', [0, 2.98, 1.6]],
};
const LIMBo = {
  scap: ['chest', [0.27, 2.42, 0.8]],
  hum: ['scap', [0.35, 1.76, 1.14]],
  rad: ['hum', [0.36, 1.2, 0.72]],
  carp: ['rad', [0.33, 0.42, 0.84]],
  fpaw: ['carp', [0.33, 0.13, 0.95]],
  fem: ['hips', [0.3, 1.95, -1.12]],
  tib: ['fem', [0.41, 1.27, -0.74]],
  hock: ['tib', [0.36, 0.62, -1.4]],
  hpaw: ['hock', [0.36, 0.13, -1.2]],
};
const mz = (o) => Object.fromEntries(Object.entries(o).map(([k, [p, b]]) => [k, [p, O2B(b)]]));
const J = mz(Jo),
  LIMB = mz(LIMBo);
export const TN = 8,
  TL = 0.3;
export const BONES = [];
const add = (n, p, q) => BONES.push({ n, p, b: q });
for (const k in J) add(k, J[k][0], J[k][1]);
for (const sd of [1, -1])
  for (const k in LIMB) {
    const p = LIMB[k][0];
    add(k + (sd > 0 ? 'L' : 'R'), p in J ? p : p + (sd > 0 ? 'L' : 'R'), [
      LIMB[k][1][0] * sd,
      LIMB[k][1][1],
      LIMB[k][1][2],
    ]);
  }
for (let i = 0; i < TN; i++)
  add('t' + i, i ? 't' + (i - 1) : 'hips', [0, 2.18 - 0.05 * i, -1.55 - XT - TL * i]);
export const ID = {};
BONES.forEach((b, i) => (ID[b.n] = i));
export const TE = [0, 2.18 - 0.05 * TN, -1.55 - XT - TL * TN];

const toes = (X, y, z, cx, cz) => {
  let d = 9;
  for (const [ox, oz] of [
    [-0.118, 0.083],
    [-0.042, 0.155],
    [0.046, 0.155],
    [0.122, 0.078],
  ])
    d = smin(d, ell(X, y, z, cx + ox, 0.085, cz + oz, 0.056, 0.092, 0.105), 0.018);
  return d;
};
const PART = {
  hips: (x, y, z) => ell(x, y, z, 0, 2.03, -1.15, 0.45, 0.48, 0.52),
  sp1: (x, y, z) => ell(x, y, z, 0, 2.16, -0.6, 0.44, 0.36, 0.46),
  lb: (x, y, z) => ell(x, y, z, 0, 2.13, -0.33, 0.46, 0.385, 0.4),
  sp2: (x, y, z) => ell(x, y, z, 0, 2.03, -0.05, 0.49, 0.485, 0.42),
  dr: (x, y, z) => ell(x, y, z, 0, 1.92, 0.18, 0.49, 0.61, 0.4),
  chest: (x, y, z) =>
    smin(
      ell(x, y, z, 0, 1.885, 0.5, 0.46, 0.655, 0.56),
      cone(x, y, z, 0, 2.1, 1.12, 0.39, 0, 1.72, 0.98, 0.38),
      0.3,
    ),
  // the throat runs down into the breast in one full line, so no hollow opens under the jaw
  nk1: (x, y, z) =>
    smin(
      cone(x, y, z, 0, 2.31, 0.92, 0.42, 0, 2.66, 1.22, 0.32),
      cone(x, y, z, 0, 2.48, 1.4, 0.24, 0, 2.05, 1.2, 0.38),
      0.25,
    ),
  nk2: (x, y, z) =>
    smin(
      cone(x, y, z, 0, 2.66, 1.22, 0.32, 0, 2.98, 1.52, 0.33),
      cone(x, y, z, 0, 2.78, 1.56, 0.22, 0, 2.5, 1.4, 0.24),
      0.15,
    ),
  head: (x, y, z) => dHead(x - HO[0], y - HO[1], z - HO[2]),
  scap: (X, y, z) =>
    smin(
      cone(X, y, z, 0.225, 2.455, 0.7, 0.105, 0.325, 1.86, 1.0, 0.175),
      cone(X, y, z, 0.3, 2.12, 0.66, 0.17, 0.37, 1.52, 0.66, 0.15),
      0.12,
    ),
  hum: (X, y, z) =>
    smin(
      cone(X, y, z, 0.315, 1.78, 0.98, 0.17, 0.35, 1.26, 0.79, 0.132),
      ell(X, y, z, 0.37, 1.29, 0.63, 0.075, 0.09, 0.075),
      0.12,
    ),
  rad: (X, y, z) =>
    smin(
      cone(X, y, z, 0.36, 1.2, 0.78, 0.142, 0.34, 0.8, 0.81, 0.114),
      cone(X, y, z, 0.34, 0.8, 0.81, 0.116, 0.33, 0.45, 0.84, 0.108),
      0.1,
    ),
  carp: (X, y, z) => cone(X, y, z, 0.33, 0.42, 0.84, 0.12, 0.33, 0.18, 0.92, 0.132),
  fpaw: (X, y, z) =>
    // a broad mitten that stands flat: the sole is cut level, heel and all
    smax(
      smin(
        smin(
          ell(X, y, z, 0.33, 0.115, 0.985, 0.172, 0.13, 0.195),
          ell(X, y, z, 0.33, 0.12, 0.88, 0.138, 0.125, 0.128),
          0.08,
        ),
        toes(X, y, z, 0.33, 1.02),
        0.05,
      ),
      0.014 - y,
      0.04,
    ),
  fem: (X, y, z) =>
    smin(
      cone(X, y, z, 0.27, 1.86, -1.08, 0.38, 0.345, 1.36, -0.88, 0.21),
      cone(X, y, z, 0.3, 1.68, -1.3, 0.22, 0.35, 1.2, -1.12, 0.14),
      0.2,
    ),
  tib: (X, y, z) => cone(X, y, z, 0.35, 1.26, -0.89, 0.185, 0.355, 0.66, -1.35, 0.138),
  hock: (X, y, z) => cone(X, y, z, 0.36, 0.62, -1.37, 0.128, 0.36, 0.18, -1.22, 0.128),
  hpaw: (X, y, z) =>
    smax(
      smin(
        smin(
          ell(X, y, z, 0.36, 0.115, -1.135, 0.166, 0.13, 0.21),
          ell(X, y, z, 0.36, 0.12, -1.25, 0.134, 0.125, 0.12),
          0.08,
        ),
        toes(X, y, z, 0.36, -1.09),
        0.05,
      ),
      0.014 - y,
      0.04,
    ),
};
export function dPart(i, x, y, z) {
  const n = BONES[i].n;
  if (n[0] === 't' && n !== 'tibL' && n !== 'tibR') {
    const k = +n[1],
      a = BONES[i].b,
      b = k < TN - 1 ? BONES[i + 1].b : TE;
    return cone(x, y, z, ...a, 0.135 - 0.007 * k, ...b, 0.128 - 0.007 * k);
  }
  z = zi(z);
  const e = n[n.length - 1];
  if (e === 'L' || e === 'R') return PART[n.slice(0, -1)](e === 'L' ? x : -x, y, z);
  return PART[n](x, y, z);
}
export function sdf(x, y, z) {
  const zr = z;
  z = zi(z);
  const X = Math.abs(x);
  let d = 99;
  if (z < 1.25)
    d = smin(
      smin(
        smin(smin(PART.hips(x, y, z), PART.sp1(x, y, z), 0.28), PART.lb(x, y, z), 0.2),
        PART.sp2(x, y, z),
        0.22,
      ),
      PART.dr(x, y, z),
      0.2,
    );
  if (z < 0.4) d = smin(d, cone(X, y, z, 0.2, 1.84, -0.3, 0.2, 0.32, 1.6, -0.72, 0.18), 0.25); // the loose fold of the flank
  if (z > -0.75) d = smin(d, PART.chest(x, y, z), 0.35);
  if (z > -0.1) d = smin(d, smin(PART.nk1(x, y, z), PART.nk2(x, y, z), 0.1), 0.3);
  if (z > 0.05 && y > 1.3) {
    d = smin(d, cone(x, y, z, 0, 2.5, 0.9, 0.31, 0, 3.0, 1.4, 0.32), 0.3);
  }
  if (z > 0.7 && y > 2.1) d = smin(d, PART.head(x, y, z), 0.18);
  if (z > -0.1 && y < 3.05) {
    let l = smin(PART.scap(X, y, z), PART.hum(X, y, z), 0.15);
    l = smin(l, PART.rad(X, y, z), 0.1);
    l = smin(l, PART.carp(X, y, z), 0.05);
    l = smax(smin(l, PART.fpaw(X, y, z), 0.08), 0.014 - y, 0.03);
    d = smin(d, l, mix(0.16, 0.45, clamp((y - 1.05) / 0.6)));
  }
  if (z < 0.15) {
    let l = smin(PART.fem(X, y, z), PART.tib(X, y, z), 0.34);
    l = smin(l, PART.hock(X, y, z), 0.2);
    l = smax(smin(l, PART.hpaw(X, y, z), 0.08), 0.014 - y, 0.03);
    d = smin(d, l, y > 1.4 ? mix(0.18, 0.32, Math.min(1, (y - 1.4) / 0.4)) : 0.18);
  }
  if (z < -1) {
    const e = BONES[ID.t0].b;
    d = smin(d, cone(x, y, zr, ...e, 0.135, ...TE, 0.075), 0.12);
  }
  return d;
}
export function grad(x, y, z, f = sdf, e = 0.006) {
  const a = f(x + e, y, z) - f(x - e, y, z),
    b = f(x, y + e, z) - f(x, y - e, z),
    c = f(x, y, z + e) - f(x, y, z - e),
    l = Math.hypot(a, b, c) || 1;
  return [a / l, b / l, c / l];
}
// Muscles: [name, origin bone, point, insertion bone, point, belly radius, how strongly it lifts the skin]
const ML = [
  ['trapezius', 'nk1', [0.1, 2.62, 1.0], 'scap', [0.27, 2.4, 0.82], 0.12, 0.5],
  ['deltoid', 'scap', [0.3, 2.38, 0.8], 'hum', [0.4, 1.58, 1.0], 0.12, 0.5],
  ['triceps', 'scap', [0.32, 2.2, 0.7], 'rad', [0.38, 1.22, 0.63], 0.13, 0.5],
  ['biceps', 'scap', [0.38, 1.8, 1.2], 'rad', [0.36, 1.02, 0.8], 0.1, 0.45],
  ['forearm flexor', 'hum', [0.38, 1.28, 0.72], 'carp', [0.35, 0.42, 0.78], 0.085, 0.7],
  ['forearm extensor', 'hum', [0.37, 1.35, 0.86], 'carp', [0.34, 0.38, 0.92], 0.075, 0.7],
  ['pectoral', 'chest', [0.05, 1.6, 1.05], 'hum', [0.33, 1.5, 0.95], 0.14, 0.6],
  ['latissimus', 'sp2', [0.2, 2.32, -0.1], 'hum', [0.38, 1.62, 1.0], 0.15, 0.6],
  ['gluteus', 'hips', [0.2, 2.3, -1.0], 'fem', [0.4, 1.78, -1.12], 0.17, 0.7],
  ['quadriceps', 'hips', [0.32, 2.05, -0.85], 'tib', [0.42, 1.2, -0.68], 0.19, 0.8],
  ['hamstrings', 'hips', [0.24, 1.9, -1.5], 'tib', [0.42, 1.02, -0.95], 0.19, 1.1],
  ['gastrocnemius', 'fem', [0.42, 1.36, -0.88], 'hock', [0.36, 0.64, -1.47], 0.12, 1],
  ['tibialis', 'tib', [0.42, 1.18, -0.72], 'hock', [0.36, 0.5, -1.33], 0.06, 0.7],
  ['longissimus', 'hips', [0.13, 2.42, -1.15], 'chest', [0.13, 2.5, 0.6], 0.13, 0.7],
  ['oblique', 'hips', [0.3, 1.8, -0.9], 'chest', [0.38, 1.7, 0.4], 0.17, 0.5],
  ['neck brachial', 'head', [0.2, 3.0, 1.6], 'chest', [0.24, 2.05, 1.1], 0.12, 0.4],
];
// Along the back every stretch of trunk rides the joint behind it, easing into the next: a spine bends a little everywhere.
export const TRK = ['hips', 'sp1', 'lb', 'sp2', 'dr', 'chest'];
const TZ = TRK.map((n) => BONES[ID[n]].b[2]);
export const trunkW = (z) => {
  const r = [0, 0, 0, 0, 0, 0];
  let k = 0;
  while (k < 5 && z > TZ[k + 1]) k++;
  const lo = TZ[k],
    hi = k < 5 ? TZ[k + 1] : lo + 0.5,
    f = (z - lo) / (hi - lo);
  if (f < 0.5 && k > 0) {
    const w = ss(-0.5, 0.5, f);
    r[k] = w;
    r[k - 1] = 1 - w;
  } else if (f > 0.5 && k < 5) {
    const w = ss(0.5, 1.5, f);
    r[k] = 1 - w;
    r[k + 1] = w;
  } else r[k] = 1;
  return r;
};
export const respread = (w, z) => {
  let s = 0;
  for (const n of TRK) s += w[ID[n]];
  if (s > 0) {
    const r = trunkW(z);
    TRK.forEach((n, i) => (w[ID[n]] = s * r[i]));
  }
  return w;
};
export const MUSCLES = [];
for (const sd of [1, -1])
  for (const [n, a, pa, b, pb, r, g] of ML) {
    const f = (k) => (LIMB[k] ? k + (sd > 0 ? 'L' : 'R') : k),
      m = (p) => [p[0] * sd, p[1], p[2]];
    MUSCLES.push({ n, a: ID[f(a)], pa: O2B(m(pa)), b: ID[f(b)], pb: O2B(m(pb)), r, g });
  }
export const muscleW = (M, x, y, z) => {
  const a = M.pa,
    b = M.pb,
    u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l2 = dotv(u, u),
    t = ((x - a[0]) * u[0] + (y - a[1]) * u[1] + (z - a[2]) * u[2]) / l2;
  if (t <= 0 || t >= 1) return 0;
  const d = Math.hypot(x - a[0] - u[0] * t, y - a[1] - u[1] * t, z - a[2] - u[2] * t);
  return Math.pow(Math.sin(Math.PI * t), 1.5) * (1 - ss(M.r * 0.7, M.r * 2.1, d));
};
const dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

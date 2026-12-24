// @ts-nocheck
/**
 * The smoothing loops of the head. They are here, and small, because the
 * function that shapes the head is too long for a browser to optimise: inside
 * it the same loops took ten times as long.
 */

/** S = sum of the neighbours of every point in Q, over the edges a[i]-b[i] */
export function gather(a, b, Q, S) {
  S.fill(0);
  for (let e = 0; e < a.length; e++) {
    const i = a[e] * 3,
      j = b[e] * 3;
    S[i] += Q[j];
    S[j] += Q[i];
    S[i + 1] += Q[j + 1];
    S[j + 1] += Q[i + 1];
    S[i + 2] += Q[j + 2];
    S[j + 2] += Q[i + 2];
  }
}

/** how many neighbours each of n points has */
export function degree(a, b, n) {
  const C = new Float32Array(n);
  for (let e = 0; e < a.length; e++) {
    C[a[e]]++;
    C[b[e]]++;
  }
  return C;
}

/** Q moves toward the mean of its neighbours (sum S, count C), as far as W says; `share` 0..1 may differ by point */
export function toward(Q, S, C, W, share, by) {
  for (let q = 0; q < C.length; q++) {
    if (!C[q] || !(W[q] > 0)) continue;
    const f = by ? share + (0.5 - share) * by[q] : share;
    for (let k = 0; k < 3; k++) Q[q * 3 + k] += (S[q * 3 + k] / C[q] - Q[q * 3 + k]) * W[q] * f;
  }
}

/** `times` rounds of moving each point of L (point -> set of neighbours) toward their mean, in place */
export function settle(L, Q, w, times) {
  const at = [...L.keys()],
    to = at.map((q) => Int32Array.from(L.get(q)));
  for (let it = 0; it < times; it++)
    for (let i = 0; i < at.length; i++) {
      const q = at[i],
        l = to[i];
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let j = 0; j < l.length; j++) s += Q[l[j] * 3 + k];
        const v = Q[q * 3 + k];
        Q[q * 3 + k] = v + (s / l.length - v) * w[q];
      }
    }
}

// Small helpers for square arrays of numbers: distances, blurring, sampling.

const INF = 1e12;
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
    v[++k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
}
/** Distance (in array steps) from every entry to the nearest one where test(i) is true. */
export function distanceTo(test, w, h) {
  const out = new Float32Array(w * h), n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2);
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = test(i) ? 0 : 1e9;
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]); }
  return out;
}

/** Box blur with running sums: the cost doesn't depend on the radius. Outside the array counts as 0 (open sea). */
export function blur(src, w, h, r, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(a.length);
  const k = 1 / (2 * r + 1), col = new Float64Array(w);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const o = y * w; let s = 0;
      for (let x = 0; x < r; x++) s += a[o + x];
      for (let x = 0; x < w; x++) { if (x + r < w) s += a[o + x + r]; b[o + x] = s * k; if (x >= r) s -= a[o + x - r]; }
    }
    col.fill(0);
    for (let y = 0; y < r; y++) for (let x = 0; x < w; x++) col[x] += b[y * w + x];
    for (let y = 0; y < h; y++) { // whole rows at a time: much faster than walking down columns
      const o = y * w, add = (y + r) * w, sub = (y - r) * w;
      if (y + r < h) for (let x = 0; x < w; x++) col[x] += b[add + x];
      for (let x = 0; x < w; x++) a[o + x] = col[x] * k;
      if (y >= r) for (let x = 0; x < w; x++) col[x] -= b[sub + x];
    }
  }
  return a;
}

/** Cell layer (w × w values at cell centres) -> smooth layer with `sub` points per cell side, (w * sub + 1)². */
export function refine(a, w, sub) {
  const n = w * sub + 1, at = new Int32Array(n), W = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { // quadratic B-spline: no corners, no overshoot
    const p = i / sub - 0.5, c = Math.min(w - 2, Math.max(1, Math.round(p))), t = p - c;
    at[i] = c; W[0][i] = 0.5 * (0.5 - t) ** 2; W[1][i] = 0.75 - t * t; W[2][i] = 0.5 * (0.5 + t) ** 2;
  }
  const mid = new Float32Array(w * n), out = new Float32Array(n * n), [p, q, r] = W;
  for (let y = 0; y < w; y++) for (let i = 0, o = y * w; i < n; i++) mid[y * n + i] = a[o + at[i] - 1] * p[i] + a[o + at[i]] * q[i] + a[o + at[i] + 1] * r[i];
  for (let j = 0; j < n; j++) {
    const o = at[j] * n, u = p[j], v = q[j], t = r[j];
    for (let i = 0, k = j * n; i < n; i++) out[k + i] = mid[o - n + i] * u + mid[o + i] * v + mid[o + n + i] * t;
  }
  return out;
}

/** Bilinear sample at fractional position (x, y), clamped to the array. */
export function sample(a, w, h, x, y) {
  x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y));
  const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i;
  return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + w] * (1 - u) + a[k + w + 1] * u) * v;
}

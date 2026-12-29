// Textures and settings used by land, sea and plants.
import * as THREE from 'three';
import { mulberry32, createNoise2D } from '../core/noise.js';

/** A small tile of noise that repeats seamlessly. r: soft patches, g: fine grain, b/a: slope of the relief of both. */
let noiseTex = null;
export function noiseTexture() {
  if (noiseTex) return noiseTex;
  const S = 256, n = createNoise2D(mulberry32(99)), h = new Float32Array(S * S), g = new Float32Array(S * S), px = new Uint8Array(S * S * 4);
  // noise repeats every 256 steps, so frequencies that divide it tile by themselves after folding
  const tile = (x, y, f) => { // blend four copies: seamless
    const u = x / S, v = y / S, a = n(x / S * f, y / S * f), b = n((x / S - 1) * f + 256, y / S * f), c = n(x / S * f, (y / S - 1) * f + 256), d = n((x / S - 1) * f + 256, (y / S - 1) * f + 256);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) {
    h[k] = tile(x, y, 5) * 0.55 + tile(x, y, 11) * 0.3 + tile(x, y, 23) * 0.2;
    g[k] = tile(x, y, 37) * 0.5 + tile(x, y, 71) * 0.5;
  }
  const at = (a, x, y) => a[((y + S) % S) * S + (x + S) % S], b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) {
    const e = (xx, yy) => at(h, xx, yy) + at(g, xx, yy) * 0.35;
    px[k * 4] = b8(h[k] * 0.9 + 0.5); px[k * 4 + 1] = b8(g[k] * 0.9 + 0.5);
    px[k * 4 + 2] = b8((e(x + 1, y) - e(x - 1, y)) * 1.6 + 0.5); px[k * 4 + 3] = b8((e(x, y + 1) - e(x, y - 1)) * 1.6 + 0.5);
  }
  noiseTex = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

/** n × n bytes -> texture over the whole map */
export function mapTexture(data, n, { srgb = false } = {}) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

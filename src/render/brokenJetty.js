// What the waves leave of a jetty: a stump at the shore, snapped piles, and a piece of the deck that hangs into the water. The loose pieces float around it: wrecks.js.

/** K: a kit (houseModels.js). The jetty ran from z0 to z1 at x, `half` = half of its width. */
export function brokenJetty(K, x, z0, z1, half, { step = 0.6, planks = 0.17, thick = 0.042 } = {}) {
  const r = (a) => (K.rand() - 0.5) * 2 * a, DECK = '#a8814f', RAW = '#d9bd8a', BEAM = '#6a4a2e', PILE = '#5a4129', stump = z0 + (z1 - z0) * 0.2;
  let k = 0; for (let z = z0 + planks / 2; z < stump; z += planks, k++) { // the last planks have slipped or are broken off
    const loose = z + planks * 2 > stump, w = half * 2 * (loose ? 0.62 + K.rand() * 0.25 : 1);
    K.box(w, 0.035, planks * 0.88, DECK, x + (loose ? (k % 2 ? 1 : -1) * (half - w / 2) : r(0.02)), loose ? -0.02 : 0.01, z, { jitter: 0.3, ...(loose && { ry: r(0.25), rz: r(0.16), rx: 0.12 }) });
    if (loose) K.box(0.05, 0.03, planks * 0.6, RAW, x + (k % 2 ? 1 : -1) * (half - w), -0.02, z, { ry: r(0.5) }); // fresh wood where it broke
  }
  K.box(0.05, 0.06, stump - z0, BEAM, x - half * 0.8, -0.035, (z0 + stump) / 2); K.box(0.05, 0.06, stump - z0 + 0.3, BEAM, x + half * 0.8, -0.07, (z0 + stump) / 2 + 0.13, { rx: 0.14 });
  for (let z = z1 - 0.06, n = 0; z > z0 + 0.2; z -= step, n++) for (const s of [-1, 1]) {
    const e = (n * 2 + (s + 1) / 2) % 5; if (e === 1 && z > stump) continue; // gone
    const whole = z < stump, top = whole ? 0.175 : [0.1, 0, -0.1, 0.16, -0.02][e], long = 1.2, lean = whole ? 0 : 0.08 + K.rand() * 0.2;
    K.at(x + s * (half + 0.02), top, z, K.rand() * 6.28, () => { K.cyl(thick, thick * 1.15, long, PILE, 0, -long / 2 * Math.cos(lean), -long / 2 * Math.sin(lean), { seg: 6, rx: lean }); if (whole) K.cyl(thick * 1.08, thick * 1.08, 0.02, '#cbb48a', 0, 0.01, 0, { seg: 6 }); else { K.cyl(0.004, thick * 0.8, 0.14, RAW, thick * 0.3, 0.05, 0, { seg: 4, rx: lean }); K.cyl(0.003, thick * 0.6, 0.09, RAW, -thick * 0.4, 0.03, thick * 0.2, { seg: 4, rx: lean }); } });
  }
  K.at(x + half * 0.35, -0.2, z0 + (z1 - z0) * 0.47, 0.32, () => { // a piece of the deck, one edge under water
    for (let i = 0; i < 4; i++) { const t = (i - 1.5) * planks; K.box(half * 2 * (i === 3 ? 0.6 : 1), 0.035, planks * 0.88, DECK, i === 3 ? -half * 0.4 : 0, 0.02 - t * Math.sin(0.4), t * Math.cos(0.4), { rx: 0.4, jitter: 0.3 }); }
    for (const s of [-1, 1]) K.box(0.05, 0.06, planks * 4.4, BEAM, s * half * 0.8, -0.03, 0, { rx: 0.4 });
  });
}

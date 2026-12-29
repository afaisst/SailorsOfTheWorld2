// A circle on the ground that shows how far something reaches, such as the woods of a woodcutter. It lies on the land, shines through trees and glides after the mouse.
import * as THREE from 'three';
import { MARKS, RIM } from './marks.js';

const SEG = 72, WIDE = 0.011, EDGE = 0.004, RINGS = 4, LINES = 3; // the line and a thin dark edge on both sides
export function createCircle(map, R) {
  const { grid } = map, group = new THREE.Group(), n = SEG + 1, points = n * (RINGS + 1 + 2 * LINES), pos = new Float32Array(points * 3), tint = new Float32Array(points * 4), index = [], c = new THREE.Color();
  const strip = (a, b) => { for (let i = 0; i < SEG; i++) index.push(a * n + i, b * n + i, a * n + i + 1, a * n + i + 1, b * n + i, b * n + i + 1); };
  for (let k = 0; k < RINGS; k++) strip(k, k + 1); for (let k = 0; k < LINES; k++) strip(RINGS + 1 + 2 * k, RINGS + 2 + 2 * k);
  const geo = new THREE.BufferGeometry(); geo.setIndex(index); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
  let now = null, x = 0, z = 0, r = 0;
  function lay() {
    const line = Math.min(WIDE, r * 0.1), edges = [r - line - EDGE, r - line, r - line, r, r, r + EDGE]; let v = 0;
    for (let k = 0; k < RINGS + 1 + 2 * LINES; k++) {
      const e = k - RINGS - 1, dark = e >= 0 && e >> 1 !== 1 ? RIM : 1, d = e < 0 ? (r - line) * k / RINGS : edges[e], a = e < 0 ? 0.06 + 0.12 * (k / RINGS) ** 2 : dark < 1 ? 0.6 : 0.95;
      for (let i = 0; i < n; i++, v++) { const t = i / SEG * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; pos[v * 3] = px; pos[v * 3 + 1] = Math.max(R.heightAt(px, pz), 0) + 0.012; pos[v * 3 + 2] = pz; tint[v * 4] = c.r * dark; tint[v * 4 + 1] = c.g * dark; tint[v * 4 + 2] = c.b * dark; tint[v * 4 + 3] = a; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }
  return {
    group,
    /** p: { cell (or x and z), r: radius in map units, ok } or null */
    set(p) {
      const had = now; now = p && p.x != null ? { x: p.x, z: p.z, r: p.r } : p && p.cell >= 0 ? { x: grid.centerX(p.cell), z: grid.centerZ(p.cell), r: p.r } : null; mesh.visible = !!now; if (!now) return;
      c.set(p.ok === false ? MARKS.bad : MARKS.unit); if (!had) { x = now.x; z = now.z; r = now.r; } lay();
    },
    update(dt) { if (!now || (x === now.x && z === now.z && r === now.r)) return; const f = 1 - Math.exp(-dt * 16), go = (a, b) => (Math.abs(b - a) < 0.0005 ? b : a + (b - a) * f); x = go(x, now.x); z = go(z, now.z); r = go(r, now.r); lay(); },
    dispose() { geo.dispose(); mesh.material.dispose(); },
  };
}

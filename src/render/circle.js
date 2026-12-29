// A circle on the ground that shows how far something reaches, such as the woods of a woodcutter. It lies on the land, shines through trees and glides after the mouse.
import * as THREE from 'three';

const SEG = 72, WIDE = 0.011, RINGS = 4;
export function createCircle(map, R) {
  const { grid } = map, group = new THREE.Group(), n = SEG + 1, points = n * (RINGS + 3), pos = new Float32Array(points * 3), tint = new Float32Array(points * 4), index = [], c = new THREE.Color();
  const strip = (a, b) => { for (let i = 0; i < SEG; i++) index.push(a * n + i, b * n + i, a * n + i + 1, a * n + i + 1, b * n + i, b * n + i + 1); };
  for (let k = 0; k < RINGS; k++) strip(k, k + 1); strip(RINGS + 1, RINGS + 2);
  const geo = new THREE.BufferGeometry(); geo.setIndex(index); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
  let now = null, x = 0, z = 0, r = 0;
  function lay() {
    const line = Math.min(WIDE, r * 0.1); let v = 0;
    for (let k = 0; k < RINGS + 3; k++) {
      const d = k <= RINGS ? (r - line) * k / RINGS : k === RINGS + 1 ? r - line : r, a = k <= RINGS ? 0.06 + 0.12 * (k / RINGS) ** 2 : 0.95;
      for (let i = 0; i < n; i++, v++) { const t = i / SEG * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; pos[v * 3] = px; pos[v * 3 + 1] = Math.max(R.heightAt(px, pz), 0) + 0.012; pos[v * 3 + 2] = pz; tint[v * 4] = c.r; tint[v * 4 + 1] = c.g; tint[v * 4 + 2] = c.b; tint[v * 4 + 3] = a; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }
  return {
    group,
    /** p: { cell, r: radius in map units, ok } or null */
    set(p, color = '#ffffff') {
      const had = now; now = p && p.cell >= 0 ? { x: grid.centerX(p.cell), z: grid.centerZ(p.cell), r: p.r } : null; mesh.visible = !!now; if (!now) return;
      c.set(p.ok === false ? '#e2574c' : color); if (!had) { x = now.x; z = now.z; r = now.r; } lay();
    },
    update(dt) { if (!now || (x === now.x && z === now.z && r === now.r)) return; const f = 1 - Math.exp(-dt * 16), go = (a, b) => (Math.abs(b - a) < 0.0005 ? b : a + (b - a) * f); x = go(x, now.x); z = go(z, now.z); r = go(r, now.r); lay(); },
    dispose() { geo.dispose(); mesh.material.dispose(); },
  };
}

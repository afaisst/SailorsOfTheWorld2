// The colors of everything that marks a place on the map. They are the same for every player, so that red always means "not possible" and never "the red kingdom".
import * as THREE from 'three';

/** unit: around and ahead of workers, riders and ships, and around what is selected. build: where something can be built. bad: not possible */
export const MARKS = { unit: '#ffffff', build: '#a4ff70', bad: '#ff2a1c' };
export const RIM = 0.16; // every mark has a thin edge, this much as bright, so that it can be seen on snow and on grass

/** A flat disc or ring from bands [[from radius, to radius, brightness]], for materials with vertexColors. */
export function bands(list, segments = 36) {
  const pos = [], col = [], index = [];
  for (const [a, b, shade] of list) for (let i = 0, at = pos.length / 3; i <= segments; i++) {
    const t = i / segments * Math.PI * 2; for (const r of [a, b]) { pos.push(Math.sin(t) * r, 0, Math.cos(t) * r); col.push(shade, shade, shade); }
    if (i) { const k = at + 2 * i; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index);
}

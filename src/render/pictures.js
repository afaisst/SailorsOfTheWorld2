// Small pictures of the buildings for menus, taken of the very models that stand on the map.
import * as THREE from 'three';
import { refineryModel, UNIT, TALL } from './townModels.js';
import { houseModel, kit, merge, person } from './houseModels.js';
import { harborModel } from './harborModels.js';
import { lighthouseModel } from './lighthouses.js';

/** Buildings outside the towns: the workshops by what they gather, harbors and lighthouses. */
const OUTSIDE = { wood: () => houseModel('forest~'), brick: () => houseModel('hills~'), wool: () => houseModel('pasture~#'), grain: () => houseModel('field~#'), ore: () => houseModel('mountains~'), fish: () => houseModel('fish~'), harbor: () => harborModel('full'), lighthouse: lighthouseModel };

const taken = new Map(); let studio = null;
function build() {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff3dc', 3), solid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), cloth = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  sun.position.set(-3, 6, 4); scene.add(sun, new THREE.HemisphereLight('#dfeeff', '#8d8468', 2.1));
  return { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60), solid, cloth, light: new THREE.MeshBasicMaterial({ color: '#ffc05a' }) };
}
/** kind: a building of a town ('park', 'statue', …), a refinery by its good ('timber', …) or 'silo1' to 'silo5', a workshop by its good ('wood', …), 'harbor' or 'lighthouse' → address of a square picture with a clear background, for <img src>. Each is made once. */
export function buildingPicture(renderer, kind, color = '#d8382f', size = 128) {
  const key = `${kind}|${color}|${size}`; if (taken.has(key)) return taken.get(key);
  const { scene, camera, solid, cloth, light } = (studio ??= build()), M = OUTSIDE[kind]?.() ?? refineryModel(kind), group = new THREE.Group(); group.scale.set(UNIT, UNIT * TALL, UNIT); cloth.color.set(color);
  for (const [k, mat] of [['solid', solid], ['cloth', cloth], ['lights', light], ['gems', solid], ['simple', solid]]) if (M[k]) group.add(new THREE.Mesh(M[k], mat));
  if (M.folk?.length) { const K = kit(3), own = []; for (const p of M.folk) K.at(p.x, p.y, p.z, p.ry, () => person(K, own, 0, 0, 0, { sit: p.act === 3 })); for (const g of own) g.deleteAttribute('color'); group.add(new THREE.Mesh(merge(K.solid), solid), new THREE.Mesh(merge(own), cloth)); } // those who move on the map stand still here
  if (M.spinGeo) { const o = new THREE.Mesh(M.spinGeo, solid); o.position.set(...M.spin.at); o.rotation.set(M.spin.rx ?? 0, 0, 0.4, 'XYZ'); group.add(o); }
  scene.add(group); group.updateMatrixWorld(true);
  // the camera looks down from the front right and just takes in everything
  camera.position.set(3, 3.1, 5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true); const v = new THREE.Vector3(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  group.traverse((o) => { const P = o.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i += 2) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
  const r = Math.max(x1 - x0, y1 - y0) * 0.52, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; Object.assign(camera, { left: cx - r, right: cx + r, bottom: cy - r, top: cy + r }); camera.updateProjectionMatrix();
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 }), was = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate, tone = renderer.toneMapping, clear = renderer.getClearAlpha(), hue = renderer.getClearColor(new THREE.Color()), px = new Uint8Array(size * size * 4);
  renderer.shadowMap.needsUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
  renderer.setRenderTarget(was); renderer.setClearColor(hue, clear); renderer.toneMapping = tone; renderer.shadowMap.needsUpdate = shadows; target.dispose(); scene.remove(group);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const c = canvas.getContext('2d'), image = c.createImageData(size, size), srgb = (u) => 255 * (u <= 0.0031308 ? u * 12.92 : 1.055 * u ** (1 / 2.4) - 0.055);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, j = ((size - 1 - y) * size + x) * 4, a = px[j + 3] / 255; for (let k = 0; k < 3; k++) image.data[i + k] = a ? srgb(Math.min(1, px[j + k] / 255 / a)) : 0; image.data[i + 3] = px[j + 3]; }
  c.putImageData(image, 0, 0); const url = canvas.toDataURL('image/png'); taken.set(key, url); return url;
}

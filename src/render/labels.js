// Names written on the map: always upright, always the same size on the screen, never behind a mountain. Where two would touch, the more important one stays.
import * as THREE from 'three';

const INK = 64, EDGE = 13, PAD = 12, TALL = 88; // pixels of the picture: size of the letters, width of the white border, room around, height
const v = new THREE.Vector3();

function write(text, color) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), font = `600 ${INK}px Fredoka, sans-serif`; c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 2 * (EDGE + PAD); canvas.height = TALL + 2 * PAD; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const x = canvas.width / 2, y = canvas.height / 2 + 3; c.strokeStyle = '#ffffff'; c.lineWidth = EDGE * 2; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false, opacity: 0 }));
  sprite.renderOrder = 1000; sprite.userData = { w: canvas.width / INK, h: canvas.height / INK }; return sprite;
}

export function createLabels() {
  const group = new THREE.Group(), made = new Map(); let list = [], key = '';
  return {
    group,
    /** labels: [{ text, color, x, y, z, size: height of the letters in pixels on the screen }], the most important ones first; null = none */
    show(labels) {
      const now = JSON.stringify(labels ?? []); if (now === key) return; key = now; const used = new Set();
      list = (labels ?? []).map((l) => { const id = `${l.text}|${l.color}`; used.add(id); if (!made.has(id)) { const s = write(l.text, l.color); made.set(id, s); group.add(s); } const s = made.get(id); s.position.set(l.x, l.y, l.z); s.userData.size = l.size; return s; });
      for (const [id, s] of made) if (!used.has(id)) { group.remove(s); s.material.map.dispose(); s.material.dispose(); made.delete(id); }
    },
    update(dt, camera, canvas) {
      if (!list.length) return; const W = canvas.clientWidth, H = canvas.clientHeight, unit = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / H, boxes = [];
      for (const s of list) {
        const { w, h, size } = s.userData; s.scale.set(w * size * unit, h * size * unit, 1); v.copy(s.position).project(camera);
        const x = (v.x + 1) * W / 2, y = (1 - v.y) * H / 2, a = w * size / 2, b = size * 0.62, free = v.z < 1 && !boxes.some((o) => Math.abs(o.x - x) < o.a + a && Math.abs(o.y - y) < o.b + b); if (free) boxes.push({ x, y, a, b });
        const m = s.material; m.opacity = Math.max(0, Math.min(1, m.opacity + (free ? dt : -dt) / 0.2)); s.visible = m.opacity > 0;
      }
    },
  };
}

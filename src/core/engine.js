// Renderer, light, camera and the drawing loop.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CameraRig } from './cameraRig.js';
import { windUniforms } from '../render/wind.js';

export const QUALITY = {
  high: { pixelRatio: 2, shadowMap: 4096, near: 9, fine: 14 },
  balanced: { pixelRatio: 1.5, shadowMap: 2048, near: 6, fine: 9 },
  fast: { pixelRatio: 1, shadowMap: 1024, near: 3, fine: 0 },
};
const SKY = '#a9c4d4';

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // redrawn only when the view has moved
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 40, 90);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
  const air = new THREE.HemisphereLight('#dfeaff', '#8a7a58', 1.35); scene.add(air);
  const sun = new THREE.DirectionalLight('#fff0d6', 3.1), dir = new THREE.Vector3(7, 7.5, 3).normalize();
  sun.castShadow = true; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.012; sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
  const rig = new CameraRig(camera, canvas, { target: new THREE.Vector3(0, 0.1, 0), minDist: 1.2, maxDist: 24, azimuth: 0.4, zoom: 0.78, minElevDeg: 28, maxElevDeg: 72, bounds: 6, focusShift: 0 });

  let quality = 'balanced';
  const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[quality].pixelRatio)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  function setQuality(q) {
    quality = q; resize(); const s = QUALITY[q].shadowMap;
    sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; seen.set(1e9, 0, 0, 0);
  }
  const seen = new THREE.Vector4(1e9, 0, 0, 0), focus = new THREE.Vector3(), basis = new THREE.Matrix4(), inv = new THREE.Matrix4();
  function followSun() { // shadows cover what is in view, sharper the closer you are
    const f = rig._focus; if (!f) return;
    const ext = Math.min(20, Math.max(2.5, rig._dist() * 0.75));
    if (Math.hypot(f.x - seen.x, f.z - seen.z) < ext * 0.04 && Math.abs(ext / seen.w - 1) < 0.04) return;
    seen.set(f.x, 0, f.z, ext);
    // move in whole shadow pixels, otherwise edges shimmer while panning
    const px = 2 * ext / QUALITY[quality].shadowMap; basis.lookAt(dir, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP); inv.copy(basis).invert();
    focus.set(f.x, 0, f.z).applyMatrix4(inv); focus.x = Math.round(focus.x / px) * px; focus.y = Math.round(focus.y / px) * px; focus.applyMatrix4(basis);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(dir, 30);
    const c = sun.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  const updaters = new Set(), clock = new THREE.Clock(); let last = 0;
  renderer.setAnimationLoop((now) => {
    if (quality !== 'high' && now - last < 1000 / 60 - 3) return; // at most 60 pictures a second
    last = now; const dt = Math.min(clock.getDelta(), 0.1); windUniforms.uTime.value += dt;
    rig.update(dt); followSun();
    for (const f of updaters) f(dt);
    renderer.render(scene, camera);
  });
  addEventListener('resize', resize); setQuality(quality);
  return { THREE, sun, air, canvas, renderer, scene, camera, rig, setQuality, get quality() { return quality; }, onUpdate: (f) => updaters.add(f), redrawShadows: () => seen.set(1e9, 0, 0, 0) };
}

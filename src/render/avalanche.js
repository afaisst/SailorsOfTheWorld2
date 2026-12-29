// Avalanches: in winter snow breaks loose high up on a mountain, slides down as a cloud of powder with lumps of snow in it, and leaves a track that new snow soon covers.
// Only for looking at: nothing happens to anybody. All ways are worked out once, when the snow breaks loose; after that shaders move the cloud. One avalanche at a time, and nothing is drawn or computed in between.
import * as THREE from 'three';
import { MOUNTAINS } from '../map/mapData.js';
import { noiseTexture } from './shared.js';
import { seasonUniforms, seasonNow } from './season.js';

const TURN = { twice: 0.5, first: [3, 8], second: [24, 40], again: 1.5 }; // how often there are two in a turn; seconds until the first and between both; seconds between two looks for a place, while no mountain is in view
const PULL = 1.15, RUB = 0.4, FLAT = 1.7, AIR = 1.7; // pull down the slope, friction on snow and off the mountains, drag of the air
const STREAMS = 72, STEP = 1 / 15, LONG = 9, WIDE = 0.15; // ways of the snow, seconds between two points of them, seconds they last, half the width where it breaks loose
const PUFFS = 700, LUMPS = 260, MASK = 160, HILL = 112; // points across the picture of the track and the copy of the ground
const STAY = 26, HEAL = 14; // seconds until new snow covers the track, and how long that takes
const clock = () => performance.now() / 1000; // (seconds)
const rnd = (a, b) => a + (b - a) * Math.random();

/** open(x, z): is this place known? taken(): [{ x, z, r }] where things stand that no snow should run over. */
export function createAvalanches(map, R, { open, taken }) {
  const { grid } = map, group = new THREE.Group(), high = []; for (let i = 0; i < grid.count; i++) if (map.terrain[i] === MOUNTAINS) { const x = grid.centerX(i), z = grid.centerZ(i), y = R.heightAt(x, z); if (y > 0.3) high.push([x, y, z]); }
  // ---------- the cloud ----------
  const card = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position);
  const A = Object.fromEntries([['p0', 3], ['v0', 3], ['life', 4]].map(([k, n]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * n), n); g.setAttribute(k, a); return [k, a]; })); // life: begin, length, size at the end, dice
  const U = { uT: { value: 0 }, uNoise: { value: noiseTexture() }, uDark: seasonUniforms.uSdark, uSun: { value: new THREE.Vector3(0.65, 0.7, 0.28) } };
  const cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 p0, v0; attribute vec4 life; uniform float uT; uniform vec3 uSun; varying vec2 vP, vAt; varying vec3 vSun; varying float vK, vDice;
      void main() { float t = uT - life.x, k = t / life.y; vP = position.xy * 2.0; vK = k; vDice = life.w; if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float size = life.z * mix(0.28, 1.0, 1.0 - exp(-k * 3.2)); vec3 p = p0 + v0 * (1.0 - exp(-t * 1.3)) / 1.3; p.y += size * 0.2 + 0.014 * t; vSun = (viewMatrix * vec4(uSun, 0.0)).xyz;
        vec4 mv = viewMatrix * vec4(p, 1.0); vAt = vec2(p.x + p.z * 0.6, p.y * 1.3 - p.z * 0.4) + position.xy * size * 0.8; mv.xy += position.xy * size; mv.z += size * 0.45; /* in front of the slope it rolls down */ gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uDark; varying vec2 vP, vAt; varying vec3 vSun; varying float vK, vDice;
      void main() { float r = length(vP); if (r > 1.0) discard; float a = vDice * 6.283; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vP;
        vec4 n = texture2D(uNoise, q * 0.09 + vDice * 7.3 + vK * 0.03), m = texture2D(uNoise, q * 0.26 + vDice * 3.1 - vK * 0.05); float puffy = n.r * 0.65 + m.r * 0.35;
        float thick = smoothstep(0.0, 0.5, (1.0 - r) * 1.25 + (puffy - 0.5) * 2.6 - 0.25 - vK * 0.35), alpha = thick * smoothstep(0.0, 0.05, vK) * (1.0 - smoothstep(0.3, 1.0, vK)) * 0.7; if (alpha < 0.01) discard;
        vec3 round = normalize(vec3(vP + (vec2(n.b, n.a) - 0.5) * 2.4, sqrt(max(0.05, 1.0 - r * r)))); float lit = 0.5 + 0.5 * dot(round, normalize(vSun)), billow = texture2D(uNoise, vAt * 0.8).r * 0.6 + texture2D(uNoise, vAt * 2.1).r * 0.4; /* light and shadow of the cloud as a whole */
        gl_FragColor = vec4(mix(vec3(0.33, 0.43, 0.60), vec3(0.86, 0.93, 1.0), smoothstep(0.2, 0.95, lit + (puffy - 0.5) * 0.6 + (billow - 0.5) * 1.9)) * (0.84 + 0.16 * fract(vDice * 17.0)) * mix(vec3(1.0), vec3(0.34, 0.38, 0.45), uDark), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); cloud.frustumCulled = false; cloud.renderOrder = 5;
  // ---------- lumps of snow ----------
  const ball = new THREE.IcosahedronGeometry(1, 0), stuff = new THREE.MeshLambertMaterial({ color: new THREE.Color(0.8, 0.85, 0.92), flatShading: true }), lumps = new THREE.InstancedMesh(ball, stuff, LUMPS); lumps.frustumCulled = false; lumps.castShadow = false; lumps.receiveShadow = true;
  // ---------- the track, painted on the land by its own shader ----------
  const mask = new THREE.DataTexture(new Uint8Array(MASK * MASK * 4), MASK, MASK, THREE.RGBAFormat); mask.magFilter = mask.minFilter = THREE.LinearFilter; seasonUniforms.uTrack.value = mask; seasonUniforms.uTrackNow.value.set(0, 0);
  group.add(cloud, lumps); group.visible = false;
  let run = null, due = [], pause = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

  const steep = (h, x, z) => { const e = 0.02; return [(h(x + e, z) - h(x - e, z)) / (2 * e), (h(x, z + e) - h(x, z - e)) / (2 * e)]; }, onRock = (x, z) => map.terrain[grid.cellAt(x, z)] === MOUNTAINS;
  /** The way straight down from here, or null if there is no good slope. */
  function fall(x, z) {
    const line = [[x, z]], y0 = R.heightAt(x, z); let [gx, gz] = steep(R.heightAt, x, z); if (Math.hypot(gx, gz) < 0.55) return null;
    let ux = 0, uz = 0; for (let k = 0; k < 44; k++) { [gx, gz] = steep(R.heightAt, x, z); const s = Math.hypot(gx, gz); if (s < 0.22 || !onRock(x, z)) break; ux = ux * 0.6 - gx / s * 0.4; uz = uz * 0.6 - gz / s * 0.4; const l = Math.hypot(ux, uz) || 1; x += ux / l * 0.04; z += uz / l * 0.04; line.push([x, z]); }
    const drop = y0 - R.heightAt(x, z); return line.length > 8 && drop > 0.2 ? { line, drop } : null;
  }
  /** The best of some places for this camera: in the picture, on the side that can be seen, known, and with nobody in the way. */
  function find(camera, anywhere) {
    let best = null, top = 0; const things = taken(), v = new THREE.Vector3(), inside = ([x, y, z]) => { v.set(x, y, z).project(camera); return v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.85; }, some = anywhere ? high : high.filter(inside);
    for (let n = 0; n < 160 && some.length; n++) {
      const p = some[Math.random() * some.length | 0], [x, y, z] = p, seen = inside(p); if (!open(x, z)) continue;
      const mid = 1 - 0.5 * Math.hypot(v.x - 0.1, v.y - 0.1), way = fall(x, z); if (!way) continue; const [ex, ez] = way.line.at(-1); if (!open(ex, ez) || things.some((t) => Math.hypot(t.x - ex, t.z - ez) < (t.r ?? 0) + 0.22)) continue;
      const c = camera.position, dx = c.x - x, dz = c.z - z, l = Math.hypot(dx, dz) || 1, toward = ((ex - x) * dx + (ez - z) * dz) / (Math.hypot(ex - x, ez - z) * l || 1); let score = way.drop * (0.25 + Math.max(0, toward + 0.3)) * (seen ? mid : 0.1);
      const [mx, mz] = way.line[way.line.length >> 1], my = R.heightAt(mx, mz) + 0.05, ax = c.x - mx, ay = c.y - my, az = c.z - mz, far = Math.hypot(ax, ay, az); for (let s = 0.1; s < Math.min(2, far); s += 0.1) if (R.heightAt(mx + ax / far * s, mz + az / far * s) > my + ay / far * s) { score *= 0.08; break; } // behind another ridge
      if (score > top) { top = score; best = way; }
    }
    return anywhere || top > 0.02 ? best : null;
  }

  /** big: wider and with more powder, so that it can also be seen from far away. */
  function start({ line }, big = 1) {
    // a copy of the ground around it: asking the copy is much faster
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of line) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const size = Math.max(x1 - x0, z1 - z0) + 1.3, bx = (x0 + x1 - size) / 2, bz = (z0 + z1 - size) / 2, H = new Float32Array(HILL * HILL), cell = size / (HILL - 1); for (let j = 0, k = 0; j < HILL; j++) for (let i = 0; i < HILL; i++, k++) H[k] = R.heightAt(bx + i * cell, bz + j * cell);
    const h = (x, z) => { const u = Math.max(0, Math.min(HILL - 1.001, (x - bx) / cell)), v = Math.max(0, Math.min(HILL - 1.001, (z - bz) / cell)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * HILL + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + HILL] * (1 - a) + H[k + HILL + 1] * a) * b; };
    const T = Math.round(LONG / STEP), ways = [], [sx, sz] = line[0], [nx, nz] = line[Math.min(6, line.length - 1)], l = Math.hypot(nx - sx, nz - sz) || 1, dx = (nx - sx) / l, dz = (nz - sz) / l;
    for (let n = 0; n < STREAMS; n++) { // every stream slides on its own: faster where it is steep, around ridges, slower at the foot
      const side = (n / (STREAMS - 1) * 2 - 1) * WIDE * big, down = rnd(0, 0.16) + side * side * 1.6 / big, wait = Math.abs(side) * 1.6 / big + rnd(0, 0.5), p = new Float32Array(T * 3), speed = new Float32Array(T); let x = sx - dz * side + dx * down, z = sz + dx * side + dz * down, vx = 0, vz = 0;
      for (let k = 0; k < T; k++) {
        if (k * STEP > wait) for (let s = 0; s < 2; s++) { const dt = STEP / 2, [gx, gz] = steep(h, x, z), q = 1 + gx * gx + gz * gz, v = Math.hypot(vx, vz), rub = (onRock(x, z) ? RUB : FLAT) * PULL / Math.sqrt(q); vx += -gx / q * PULL * dt; vz += -gz / q * PULL * dt; const now = Math.hypot(vx, vz), keep = now > 1e-6 ? Math.max(0, now - (rub + AIR * v) * dt) / now : 0; vx *= keep; vz *= keep; x += vx * dt; z += vz * dt; }
        p.set([x, h(x, z), z], k * 3); speed[k] = Math.hypot(vx, vz);
      }
      ways.push({ p, speed, wait });
    }
    // the cloud: puffs begin along the ways, more and larger ones where the snow is fast
    const births = []; for (const w of ways) for (let k = 1; k < T; k++) if (w.speed[k] > 0.05) births.push([w, k]);
    for (let n = 0; n < PUFFS; n++) { const b = births[Math.random() * births.length | 0]; if (!b) { A.life.array.set([1e6, 1, 0, 0], n * 4); continue; } const [w, k] = b, s = w.speed[k], late = Math.min(1, k / T * 2.5), dirx = (w.p[k * 3] - w.p[k * 3 - 3]) / STEP, dirz = (w.p[k * 3 + 2] - w.p[k * 3 - 1]) / STEP;
      A.p0.array.set([w.p[k * 3] + rnd(-0.015, 0.015), w.p[k * 3 + 1], w.p[k * 3 + 2] + rnd(-0.015, 0.015)], n * 3); A.v0.array.set([dirx * 0.55 + rnd(-0.04, 0.04), rnd(0.0, 0.05) + s * 0.12, dirz * 0.55 + rnd(-0.04, 0.04)], n * 3); A.life.array.set([k * STEP, rnd(2.2, 4.6) + late * 1.6, (0.09 + s * 0.34) * (0.4 + 0.6 * big) * rnd(0.7, 1.35) * (0.7 + 0.5 * late), Math.random()], n * 4); }
    for (const a of Object.values(A)) a.needsUpdate = true;
    // the track. r: when the front comes by, g: how much snow stays there, b: how much slid over it
    const N = MASK * MASK, when = new Float32Array(N).fill(1), over = new Float32Array(N), left = new Float32Array(N), m = size / MASK, dab = (a, x, z, r, add, t) => { const c = (x - bx) / m - 0.5, d = (z - bz) / m - 0.5, q = r / m; for (let j = Math.max(0, Math.ceil(d - q)); j <= Math.min(MASK - 1, d + q); j++) for (let i = Math.max(0, Math.ceil(c - q)); i <= Math.min(MASK - 1, c + q); i++) { const e = 1 - Math.hypot(i - c, j - d) / q; if (e <= 0) continue; const k = j * MASK + i; a[k] += add * e; if (t != null && t < when[k]) when[k] = t; } };
    for (const w of ways) { for (let k = 1; k < T; k++) if (w.speed[k] > 0.03) dab(over, w.p[k * 3], w.p[k * 3 + 2], 0.055, 0.2, k / T); dab(left, w.p[T * 3 - 3], w.p[T * 3 - 1], 0.075, 0.4); dab(over, w.p[T * 3 - 3], w.p[T * 3 - 1], 0.075, 0.2, w.speed.findLastIndex((s) => s > 0.03) / T); }
    for (const a of [over, left]) { const b = a.slice(); for (let j = 1; j < MASK - 1; j++) for (let i = 1; i < MASK - 1; i++) { const k = j * MASK + i; a[k] = (b[k] * 2 + b[k - 1] + b[k + 1] + b[k - MASK] + b[k + MASK]) / 6; } }
    const D = mask.image.data; for (let k = 0; k < N; k++) D.set([when[k] * 255, Math.min(1, left[k]) * 255, Math.min(1, over[k]) * 255, 255], k * 4); mask.needsUpdate = true; seasonUniforms.uTrackAt.value.set(bx, bz, size);
    const pieces = Array.from({ length: LUMPS }, () => { const w = ways[Math.random() * STREAMS | 0]; return { w, late: rnd(0, 0.7), dx: rnd(-0.03, 0.03), dz: rnd(-0.03, 0.03), r: (0.003 + 0.011 * Math.random() ** 2.5) * (0.6 + 0.4 * big), hop: rnd(0.2, 1), a: rnd(0, 6), b: rnd(0, 6), roll: 0 }; });
    run = { t: 0, T, h, pieces }; group.visible = true; seasonUniforms.uTrackNow.value.set(0, 1);
  }
  function stop() { run = null; group.visible = false; seasonUniforms.uTrackNow.value.set(0, 0); }

  return {
    group,
    /** A turn begins: if it is winter, one or two avalanches come down during it. on = false: none for now, the map is covered. */
    newTurn(on = true) { due = []; if (!on) { if (run) stop(); return; } due = [clock() + rnd(...TURN.first)]; if (Math.random() < TURN.twice) due.push(due[0] + rnd(...TURN.second)); pause = 0; },
    /** One right now, if there is a place for it. anywhere: also outside of the picture. */
    start(camera, anywhere = false) { const way = find(camera, anywhere); if (!way) return false; const [x, z] = way.line[0], c = camera.position; start(way, Math.max(1, Math.min(2, Math.hypot(c.x - x, c.y, c.z - z) / 4))); return true; },
    get running() { return !!run; },
    update(dt, camera) {
      if (seasonNow('roof') < 0.5) { if (run) stop(); return; }
      if (run) {
        run.t += dt; if (due[0] - clock() < 4 && run.t > LONG + 7) run.t = Math.max(run.t, STAY) + dt * 4; // the next one is due: the old track goes sooner
        U.uT.value = run.t; const { t, T } = run, end = STAY + HEAL; if (t > end) return stop();
        const gone = Math.max(0, (t - STAY) / HEAL); seasonUniforms.uTrackNow.value.set(Math.min(1, t / (T * STEP)), 1 - gone); cloud.visible = t < LONG + 7;
        if (t < LONG + 1 || gone > 0) { run.pieces.forEach((c, n) => {
          const k = Math.max(0, Math.min(T - 1.001, (t - c.late) / STEP)), i = k | 0, f = k - i, p = c.w.p, at = (o) => p[i * 3 + o] + (p[i * 3 + 3 + o] - p[i * 3 + o]) * f, s = c.w.speed[i]; c.roll += s * dt * 26; const x = at(0) + c.dx, z = at(2) + c.dz, moved = t - c.late > c.w.wait ? Math.min(1, (t - c.late - c.w.wait) * 3) : 0, r = c.r * moved * (1 - gone);
          P.set(x, run.h(x, z) + r * 0.35 + Math.abs(Math.sin(t * 7 * c.hop + c.a)) * s * 0.05 * c.hop, z); lumps.setMatrixAt(n, M.compose(P, Q.setFromEuler(E.set(c.a + c.roll, c.b, c.roll * 0.6)), S.set(r, r * 0.8, r * 1.1)));
        }); lumps.instanceMatrix.needsUpdate = true; }
      } else if (due.length) {
        if (due[0] > clock() || (pause -= dt) > 0) return; pause = TURN.again; if (this.start(camera)) due.shift();
      }
    },
    dispose() { stop(); card.dispose(); g.dispose(); cloud.material.dispose(); ball.dispose(); stuff.dispose(); lumps.dispose(); mask.dispose(); },
  };
}

// The surface of bare rock at the sea: beds, cracks, grain and lichen, dark and wet at the waterline. Used by the rocks in the sea and by the cliffs, so that they match.
// STONE needs: uniform sampler2D uNoise, vec3 sp (place in the world), vec3 rn (which way the surface faces), float open (how open to the light). It sets vec3 stone.
export const STONE_VARS = 'vec4 rA = vec4(0.5), rB = vec4(0.5), rC = vec4(0.5), rD = vec4(0.5); float side = 0.0; vec3 stone = vec3(0.3);';
export const STONE = /* glsl */ `
      vec3 rw = pow(abs(rn), vec3(3.0)); rw /= rw.x + rw.y + rw.z;
      #define ROCK(a, b) (texture2D(uNoise, vec2(sp.z * a, sp.y * b)) * rw.x + texture2D(uNoise, vec2(sp.x * a + 0.37, sp.y * b)) * rw.z + texture2D(uNoise, sp.xz * a) * rw.y)
      rA = ROCK(1.9, 2.6); rB = ROCK(5.0, 9.0); rC = ROCK(3.0, 0.7); rD = ROCK(15.0, 22.0); side = 1.0 - rw.y;
      float bed = sin(sp.y * 105.0 + (rA.g - 0.5) * 7.0 + (rA.r - 0.5) * 6.0), thin = sin(sp.y * 390.0 + (rA.r - 0.5) * 16.0 + (rB.r - 0.5) * 5.0);
      float seam = smoothstep(0.72, 0.98, thin) * side * smoothstep(0.42, 0.6, rB.r), crack = (1.0 - smoothstep(0.0, 0.022, abs(rC.r - 0.5))) * side * smoothstep(0.4, 0.55, rA.r);
      stone = mix(vec3(0.2, 0.165, 0.13), vec3(0.42, 0.37, 0.3), smoothstep(-0.5, 0.7, bed) * 0.5 * side + rB.r * 0.6 + 0.1 * rw.y) * (0.4 + rA.b * 0.35 + rD.g * 0.75) * 0.95;
      stone *= open * (1.0 - 0.62 * seam) * (1.0 - 0.55 * crack); stone = mix(stone, vec3(0.36, 0.36, 0.3), smoothstep(0.6, 0.72, rB.g * 0.5 + rA.r * 0.5) * 0.5); // lichen`;
/** reach: height above the sea → float wet; darkens stone. */
export const STONE_WET = (reach) => `float reach = ${reach} + (rB.r - 0.5) * 0.014, wet = 1.0 - smoothstep(0.014, 0.032, reach); stone = mix(stone, stone * vec3(0.5, 0.5, 0.48), wet); stone = mix(stone, vec3(0.05, 0.055, 0.042), (1.0 - smoothstep(0.004, 0.015, reach)) * 0.65);`;
/** The relief of the surface, as something to take away from the normal (world directions). */
export const STONE_RELIEF = `(normalize(vec3(rn.z, 0.0, -rn.x) + vec3(0.001, 0.0, 0.0)) * ((rB.b - 0.5) * 1.3 + (rD.b - 0.5) * 1.1) + vec3(0.0, 1.0, 0.0) * ((rB.a - 0.5) * 1.3 + (rD.a - 0.5) * 1.1 + cos(sp.y * 390.0 + (rA.r - 0.5) * 16.0 + (rB.r - 0.5) * 5.0) * 0.3) * side)`;

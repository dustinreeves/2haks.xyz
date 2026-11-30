// Custom GLSL shaders for Ember: the screen effects pass, ember-skin for the creatures,
// the reactor column, glowing terminal screens and fireballs. All written here, nothing downloaded.

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}`;

// Full-screen pass: bloom-lite, chromatic aberration, heat wobble when hurt, vignette, film grain, crosshair.
export const post = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragment: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float time, hurt, health, aspect, fade, flash;
    uniform vec2 res;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 c = vUv - 0.5;
      float d2 = dot(c, c);
      vec2 uv = vUv;
      float low = 1.0 - health;
      uv += vec2(sin(uv.y * 40.0 + time * 3.0), cos(uv.x * 36.0 + time * 2.4)) * 0.0016 * (low * low + hurt * 2.0);
      vec2 off = c * (0.006 + d2 * 0.03 + hurt * 0.03);
      vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      vec3 glow = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7854;
        vec2 dir = vec2(cos(a), sin(a));
        glow += max(texture2D(tDiffuse, uv + dir * 0.006).rgb - 0.55, 0.0);
        glow += max(texture2D(tDiffuse, uv + dir * 0.016).rgb - 0.55, 0.0) * 0.7;
      }
      col += glow * 0.16;
      col = col / (1.0 + col * 0.25);                       // soft highlights
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 1.08);                      // gentle colour grade
      col *= vec3(1.04, 1.0, 0.95);
      col *= smoothstep(1.05, 0.3, length(c * vec2(aspect, 1.0)) * 1.1);  // vignette
      col += (hash(vUv * res + fract(time) * 91.0) - 0.5) * 0.028;          // film grain
      col = mix(col, vec3(lum) * vec3(1.6, 0.25, 0.2), clamp(hurt * 0.7 + low * 0.18, 0.0, 0.85));
      col += vec3(flash, flash * 0.55, flash * 0.2);        // muzzle / pickup flash
      col *= fade;
      // crosshair
      vec2 p = c * vec2(aspect, 1.0) * res.y;
      float cross = step(abs(p.x), 1.0) * step(abs(p.y), 9.0) * step(4.0, abs(p.y)) + step(abs(p.y), 1.0) * step(abs(p.x), 9.0) * step(4.0, abs(p.x));
      col = mix(col, vec3(1.0, 0.9, 0.7), cross * 0.8);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};

// Ember skin: dark ash with glowing orange cracks that pulse. Used for every creature.
export const skin = {
  vertex: /* glsl */ `
    varying vec3 vN; varying vec3 vP; varying vec2 vUv;
    void main() {
      vUv = uv; vN = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vP = position;
      gl_Position = projectionMatrix * mv;
    }`,
  fragment: /* glsl */ `
    precision highp float;
    uniform float time, heat, hit; uniform vec3 tint;
    varying vec3 vN; varying vec3 vP; varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 q = vP.xy * 3.0 + vP.z * 2.0;
      float n = fbm(q * 1.6);
      float crack = smoothstep(0.46, 0.5, abs(fbm(q * 2.4 + 3.0) - 0.5) * -1.0 + 0.5);
      float lines = pow(1.0 - abs(fbm(q * 2.2) - 0.5) * 2.0, 8.0);
      float pulse = 0.65 + 0.35 * sin(time * 2.5 + vP.y * 5.0);
      vec3 ash = tint * (0.18 + 0.5 * n);
      float diff = 0.35 + 0.65 * max(dot(vN, normalize(vec3(0.3, 0.8, 0.5))), 0.0);
      vec3 col = ash * diff + vec3(1.0, 0.38, 0.05) * lines * (1.2 + heat) * pulse + vec3(0.9, 0.2, 0.0) * 0.06 * heat;
      col += vec3(1.0, 0.9, 0.7) * hit;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};

// The reactor column: scrolling fire noise, additive. "power" falls to 0 when you shut it down.
export const reactor = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    precision highp float;
    uniform float time, power;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 p = vec2(vUv.x * 6.0, vUv.y * 3.0 - time * 0.9);
      float n = fbm(p + fbm(p * 1.7 + time * 0.2));
      float band = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
      float glow = pow(n, 1.6) * 2.4 * band;
      vec3 hot = mix(vec3(1.0, 0.25, 0.02), vec3(1.0, 0.85, 0.4), n);
      vec3 cold = mix(vec3(0.02, 0.08, 0.2), vec3(0.2, 0.5, 0.9), n);
      vec3 col = mix(cold * 0.2, hot, power) * glow;
      gl_FragColor = vec4(col, glow * (0.35 + 0.65 * power));
      #include <colorspace_fragment>
    }`,
};

// Terminal / console screens: scrolling green text-like bars with flicker.
export const screen = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    precision highp float;
    uniform float time, read; uniform vec3 colour;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 g = vec2(vUv.x * 22.0, vUv.y * 14.0 + time * 0.8);
      float row = hash(vec2(floor(g.y), 3.0));
      float word = step(0.35, hash(vec2(floor(g.x * 0.5), floor(g.y))));
      float bar = step(fract(g.y), 0.62) * word * step(row, 0.85) * step(vUv.x, 0.4 + row * 0.55);
      float scan = 0.85 + 0.15 * sin(vUv.y * 160.0 + time * 12.0);
      float flick = 0.9 + 0.1 * sin(time * 31.0);
      vec3 col = colour * (0.16 + bar * 0.9) * scan * flick * (read > 0.5 ? 0.5 : 1.0);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};

// Fireballs: a soft hot core with a flickering halo.
export const fireball = {
  vertex: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    precision highp float;
    uniform float time;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 p = vUv - 0.5;
      float r = length(p) * 2.0;
      float n = fbm(p * 7.0 + time * 3.0);
      float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.5);
      vec3 col = mix(vec3(1.0, 0.25, 0.0), vec3(1.0, 0.95, 0.6), smoothstep(0.7, 0.0, r));
      gl_FragColor = vec4(col * a * 1.8, a);
      #include <colorspace_fragment>
    }`,
};

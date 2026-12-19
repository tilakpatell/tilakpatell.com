// Portal fluid, as the Citadel keeps it in its core and the Council's
// tank: the portals' greens, abyssal in its pockets, lime where it churns
// and chartreuse along the crests where it folds, turned over by its own
// curl; plasma arcing through it, thinner and forked when it is stirred;
// bubbles of it rising, each a rim, a caustic and a glint; and the glass
// that holds it, bending the fluid at its edge and catching a highlight.
// Its own light (it isn't lit, and isn't tone mapped), so it glows through
// the bloom.
//
// fluidMaterial({ dark, scale }) → ShaderMaterial; set uniforms.uTime each
// frame, and uAgitate (0…1) to stir it up (red alert).
// FLUID_PALETTE: its four greens, as the show paints them.

import * as THREE from 'three';
import { SWIRL_NOISE_GLSL } from '../../../lib/three/swirl';

export const FLUID_PALETTE = { abyss: '#08240c', pocket: '#133d12', lime: '#97ce4c', ridge: '#ccff00' };
export const BUBBLES = 7;

// a palette colour as the shader's linear vec3
const vec3 = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

export const FLUID_FRAG = /* glsl */ `
  uniform float uTime, uDark, uAgitate;
  uniform vec2 uScale;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  ${SWIRL_NOISE_GLSL}
  // the flow's curl: the noise's slope turned a quarter, so the fluid turns over and never just slides
  vec2 fl_curl(vec2 p) {
    float e = 0.12;
    float dy = sw_fbm(p + vec2(0.0, e)) - sw_fbm(p - vec2(0.0, e));
    float dx = sw_fbm(p + vec2(e, 0.0)) - sw_fbm(p - vec2(e, 0.0));
    return vec2(dy, -dx) / (2.0 * e);
  }
  // a plasma arc where the noise crosses a level: a thin vein with a hotter core
  float fl_arc(float n, float level, float w) {
    float d = abs(n - level);
    return (1.0 - smoothstep(0.0, w, d)) + 0.6 * (1.0 - smoothstep(0.0, w * 0.3, d));
  }
  void main() {
    float t = uTime * (1.0 + uAgitate * 1.5);
    vec3 N = normalize(vN);
    vec3 V = normalize(vV);
    float ndv = abs(dot(N, V));
    float edge = 1.0 - ndv;
    // the glass bends what is behind it, more toward its edge
    vec2 st = vUv + vec2(N.x * edge * edge * 0.035, 0.0);
    vec2 p = st * uScale;
    vec2 rise = vec2(0.0, -t * 0.22);
    // the fluid carried along its own curl, then folded once more
    vec2 curl = fl_curl(p * 0.55 + rise * 0.6);
    vec2 q = p + curl * 0.55;
    vec2 fold = vec2(sw_fbm(q + vec2(0.0, -t * 0.3)), sw_fbm(q * 1.3 + vec2(t * 0.12, 4.0)));
    vec2 w = q + fold * 1.4;
    float flow = sw_fbm(w + rise);
    float fine = sw_fbm(w * 2.6 - rise * 1.7 + 9.0);
    float body = flow * 0.8 + fine * 0.2;
    vec3 abyss = ${vec3(FLUID_PALETTE.abyss)};
    vec3 pocket = ${vec3(FLUID_PALETTE.pocket)};
    vec3 mid = vec3(0.012, 0.21, 0.03);
    vec3 lime = ${vec3(FLUID_PALETTE.lime)} * 1.35;
    vec3 ridge = ${vec3(FLUID_PALETTE.ridge)} * 1.5;
    float lift = 1.0 - uDark * 0.5;
    vec3 c = mix(abyss, pocket, smoothstep(0.2, 0.4, body));
    c = mix(c, mid, smoothstep(0.4, 0.62, body));
    c = mix(c, lime, smoothstep(0.62, 0.8, body) * lift);
    // the crests, where one fold of it rides over another
    float crest = (1.0 - smoothstep(0.0, 0.035, abs(body - 0.7))) * smoothstep(0.35, 0.6, fine);
    c = mix(c, ridge, crest * lift);
    c *= mix(1.5, 1.0, uDark);
    // plasma: veins where the noise crosses a level, thinner, forked and strobing when it is stirred
    float aw = mix(0.03, 0.013, uAgitate);
    float n1 = sw_fbm(p * 1.2 + fold + vec2(t * 0.25, t * 0.1));
    float n2 = sw_fbm(p * 2.2 - vec2(t * 0.45, 0.0));
    float arcs = fl_arc(n1, 0.5, aw) + fl_arc(n2, 0.52, aw * 0.8) * 0.6;
    arcs += uAgitate * fl_arc(n1 + (n2 - 0.5) * 0.35, 0.44, aw * 0.7) * 0.8;
    float flash = 0.6 + 0.4 * sin(t * 9.0 + p.y * 2.0) * (0.5 + uAgitate);
    flash *= 1.0 + uAgitate * step(0.8, sw_hash(vec2(floor(t * 14.0), 3.0))) * 1.2;
    c += mix(vec3(0.5, 1.0, 0.4), vec3(0.85, 1.0, 0.6), uAgitate) * arcs * mix(1.4, 0.9, uDark) * flash * mix(0.75, 1.0, uAgitate);
    // bubbles of it, drifting up: a clear body, a bright rim, the caustic low inside it, a glint
    for (int i = 0; i < ${BUBBLES}; i++) {
      float fi = float(i);
      float size = 0.2 + 0.16 * fract(fi * 0.61 + 0.3);
      float life = fract(t * (0.035 + 0.025 * fract(fi * 0.47)) + fi * 0.29);
      vec2 o = vec2(fract(fi * 0.37 + 0.11) + 0.012 * sin(t * 1.3 + fi * 2.1), life);
      vec2 d = (st - o) * uScale;
      d.x -= uScale.x * floor(d.x / uScale.x + 0.5);
      d /= size;
      float r = length(d);
      float fade = smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.9, 1.0, life));
      float inside = 1.0 - smoothstep(0.92, 1.0, r);
      float rim = 1.0 - smoothstep(0.0, 0.07, abs(r - 0.93));
      float caustic = (1.0 - smoothstep(0.0, 0.1, abs(r - 0.62))) * smoothstep(-0.2, 0.9, -d.y);
      float glint = 1.0 - smoothstep(0.0, 0.16, length(d - vec2(-0.38, 0.42)));
      c = mix(c, c * 0.55 + pocket, inside * 0.35 * fade);
      c += (vec3(0.6, 1.0, 0.25) * rim * 0.9 + lime * caustic * 0.45 + vec3(0.9, 1.0, 0.7) * glint * 0.9) * fade;
    }
    // the glass: the fluid darker where you look along it, a rim of its light, a line at the very edge
    c *= mix(1.0, 0.6, smoothstep(0.55, 0.95, edge));
    c += vec3(0.16, 0.7, 0.2) * pow(edge, 3.0) * 0.9 + vec3(0.6, 1.0, 0.5) * pow(edge, 8.0) * 0.6;
    // and what it reflects: a long highlight down it and a fainter one beside
    float key = pow(max(dot(N, normalize(vec3(-0.45, 0.14, 0.88))), 0.0), 60.0);
    float fill = pow(max(dot(N, normalize(vec3(0.6, 0.2, 0.77))), 0.0), 24.0);
    c += vec3(0.75, 1.0, 0.8) * key * 0.35 + vec3(0.3, 0.75, 0.6) * fill * 0.08;
    gl_FragColor = vec4(c, 1.0);
  }`;

export function fluidMaterial({ dark = 0.6, scale = [7, 3] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDark: { value: dark }, uAgitate: { value: 0 }, uScale: { value: new THREE.Vector2(...scale) } },
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: FLUID_FRAG,
  });
}

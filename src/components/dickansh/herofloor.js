// The party's dance floor's shaders: LED tiles that pulse on the music's
// clock, moved out of ./heroset.js as they were (it had grown past the 800
// lines a file keeps to). ./heroset.js makes the floor's material from them.
//
// FLOOR_VS, FLOOR_FS: its vertex and fragment shaders (GLSL)

// (each tile a panel of LEDs behind a frosted top: seen close, its lights are
// dots in the dark and the floor is dimmer, so it doesn't glare at you as you
// stand on it; seen from across the lawn the dots are less than a pixel, and
// the panel is its dots' average, a little under the sheet of light it was)
export const FLOOR_VS = /* glsl */ `
varying vec2 vUv;
varying float vDist;
void main() {
  vUv = uv;
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  vDist = -v.z;
  gl_Position = projectionMatrix * v;
}`;

// the floor on the music's clock (./beatclock.js): `mode` 0 the groove (its
// colours a new set each bar, every tile kicked on the beat), 1 a build (one
// saffron, a muggulu's dots and lotus lines drawn out from his throne as it
// goes), 2 the drop (rings out from the throne on every beat, the tiles
// flipping, a new colour each beat), 3 a break (deep, breathing slow)
export const FLOOR_FS = /* glsl */ `
varying vec2 vUv;
varying float vDist;
uniform float time;
uniform float hit;
uniform float phase;
uniform float beatN;
uniform float bar;
uniform float mode;
uniform float u;
uniform vec2 tiles;
uniform vec2 centre;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hue(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
void main() {
  vec2 g = vUv * tiles;
  vec2 cell = floor(g);
  vec2 f = fract(g);
  float r = h(cell);
  vec2 c = cell + 0.5 - centre;
  float dist = length(c);
  float ang = atan(c.y, c.x);
  float border = smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  vec3 col;
  float k;
  if (mode < 0.5) {
    float wave = sin(dist * 0.9 - time * 4.0);
    float on = step(0.45, 0.5 + 0.5 * sin(time * (1.0 + r * 2.0) + r * 30.0));
    col = hue(fract(bar * 0.137) + r * 0.18 + wave * 0.06);
    k = 0.25 + 1.6 * max(on, 0.5 + 0.5 * wave) + hit * 0.9;
  } else if (mode < 1.5) {
    // the muggulu: rice-flour dots on every tile, the lotus's lines drawn out from the throne
    vec2 m = g - centre;
    float md = length(m);
    float petal = abs(fract(md * 0.42 + 0.22 * cos(atan(m.y, m.x) * 8.0)) - 0.5);
    float line = smoothstep(0.06, 0.0, petal - 0.02) * step(md, u * 13.0);
    float pip = smoothstep(0.16, 0.06, length(f - 0.5));
    col = mix(vec3(1.0, 0.45, 0.06), vec3(1.0, 0.95, 0.8), line);
    k = 0.18 + pip * 0.5 + line * 2.4 + hit * 0.35 * u;
  } else if (mode < 2.5) {
    float ring = smoothstep(1.1, 0.0, abs(dist - phase * 15.0));
    float check = mod(cell.x + cell.y + beatN, 2.0);
    col = hue(fract(bar * 0.137 + beatN * 0.31) + ring * 0.25);
    k = 0.75 + 2.0 * max(ring, check * hit) + hit * 0.9;
  } else {
    col = mix(vec3(0.16, 0.08, 0.7), vec3(0.6, 0.15, 0.9), 0.5 + 0.5 * sin(dist * 0.6 - time));
    k = 0.15 + 0.45 * (0.5 + 0.5 * sin(time * 1.5 + dist * 0.5));
  }
  col *= k * border;
  // the disco ball’s specks, going round
  vec2 p = (vUv - 0.5) * tiles;
  float a = atan(p.y, p.x) + time * 0.6;
  vec2 q = vec2(a * 5.0, length(p) * 1.4);
  col += vec3(1.0, 0.95, 0.85) * smoothstep(0.14, 0.0, length(fract(q) - 0.5)) * 1.6;
  // the panel's LEDs, six by six, faded to their average once smaller than a pixel
  float px = length(fwidth(g));
  float dots = smoothstep(0.36, 0.18, length(fract(f * 6.0) - 0.5));
  col *= mix(0.12 + dots * 1.15, 0.4, smoothstep(0.05, 0.14, px));
  // and nearer the eye, less of it: no sheet of light underfoot
  col *= mix(0.8, 2.0, smoothstep(3.0, 16.0, vDist));
  gl_FragColor = vec4(col, 1.0);
}`;

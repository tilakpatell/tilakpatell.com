// A beacon, drawn: another system’s star as the Star Wars galaxy draws it
// (galaxy/sky.js’s beacons), a hot point in a glare with a cross of spikes,
// and the one picked throbbing: bigger and smaller six radians a second, its
// spikes and its core turned up past the bloom. GLSL every sky composes, so
// a highlighted light twinkles the same over the galaxy and over the universe
// map (universe/sky/twinkle.js).
//
// BEACON → the picked one’s numbers: pulse { least, swing, rate } (its size, times 1 + least + swing × sin(rate t)),
//   spikes [as drawn, more picked], core [as drawn, more picked]
// BEACON_GLSL → two GLSL functions:
//   float beaconPulse(float focus, float t, float live): what the point’s size is times (focus 0 … 1; live 0 holds
//     the throb at its middle: reduced motion)
//   vec3 beaconLight(vec2 q, vec3 color, float focus): the light at q (−1 … 1 over the point), faded to nothing at
//     its edge; colour the glow’s and the spikes’ (a little past white for the bloom), the core white whatever it is

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const BEACON = Object.freeze({
  pulse: Object.freeze({ least: 0.45, swing: 0.2, rate: 6 }),
  spikes: Object.freeze([0.5, 0.8]),
  core: Object.freeze([1.6, 1.4]),
});

const { pulse, spikes, core } = BEACON;

export const BEACON_GLSL = /* glsl */ `
float beaconPulse(float focus, float t, float live) {
  return 1.0 + focus * (${f(pulse.least)} + ${f(pulse.swing)} * sin(t * ${f(pulse.rate)}) * live);
}
vec3 beaconLight(vec2 q, vec3 color, float focus) {
  float r = length(q);
  float core = smoothstep(0.2, 0.05, r);
  float glow = exp(-r * 5.5) * 0.9;
  float spikes = (exp(-abs(q.x) * 30.0) + exp(-abs(q.y) * 30.0)) * (1.0 - r) * (${f(spikes[0])} + focus * ${f(spikes[1])});
  vec3 c = color * (glow + spikes) + vec3(${f(core[0])} + focus * ${f(core[1])}) * core;
  return c * smoothstep(1.0, 0.75, r);
}`;

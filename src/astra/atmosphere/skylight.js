// The sky's light on a face, as nine spherical-harmonic numbers a channel
// (Ramamoorthi and Hanrahan, "An Efficient Representation for Irradiance
// Environment Maps", 2001): what lights the shade, so it is blue and never
// black. Built from ./sky.js's march over the whole sphere about the eye,
// with the lit ground's bounce below the horizon, so it is the same on every
// level and every machine. Pure and tested (./skylight.test.js).
//
//   skyLightSH(air, { eye, sun, lut, ms, samples = 256, steps = 24 }) → Float32Array(27):
//     the irradiance's nine coefficients, rgb each (the cosine lobe already applied)
//   skyLightJob(air, same) → { step(n) → done, sh }: the same, n directions a call
//   irradianceSH(sh, n) → rgb on a face with normal n (world, unit), per unit of the sun's light
//   SKY_LIGHT_GLSL: `uniform vec3 uAtmSH[9]; vec3 atmSkyLight(vec3 n)`, the same on the GPU

import { march, sunTransmittance } from './sky.js';

const { sqrt, PI, max } = Math;
const A = [PI, (2 * PI) / 3, (2 * PI) / 3, (2 * PI) / 3, PI / 4, PI / 4, PI / 4, PI / 4, PI / 4];

function basis([x, y, z]) {
  return [
    0.282095,
    0.488603 * y, 0.488603 * z, 0.488603 * x,
    1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
  ];
}

// directions spread evenly over the sphere (a Fibonacci lattice)
function sphere(n) {
  const out = [], g = PI * (3 - sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = sqrt(max(0, 1 - y * y)), a = g * i;
    out.push([r * Math.cos(a), y, r * Math.sin(a)]);
  }
  return out;
}

// The same, a share at a time: step(n) marches n more directions and says whether all are done, then
// sh holds the nine numbers (a frame need not pay for all 256 rays at once)
export function skyLightJob(air, { eye, sun, lut, ms, samples = 256, steps = 24 }) {
  const r = sqrt(eye[0] * eye[0] + eye[1] * eye[1] + eye[2] * eye[2]);
  const up = eye.map((v) => v / r);
  const dirs = sphere(samples);
  const rays = [];
  const job = { sh: null, done: false };
  job.step = (n = samples) => {
    for (let i = 0; i < n && rays.length < samples; i++) rays.push(march(air, { eye, view: dirs[rays.length], sun, lut, ms, steps }));
    if (!job.done && rays.length >= samples) {
      job.sh = finish();
      job.done = true;
    }
    return job.done;
  };
  function finish() {
    // the light on the open ground below: the sun through the air on it, and the sky's half above it
    const muS = sun[0] * up[0] + sun[1] * up[1] + sun[2] * up[2];
    const sunOn = sunTransmittance(air, lut, air.bottom, muS).map((t) => t * max(0, muS));
    const skyOn = [0, 0, 0];
    dirs.forEach((d, i) => {
      const c = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
      if (c > 0 && !rays[i].hit) for (let k = 0; k < 3; k++) skyOn[k] += rays[i].glow[k] * c * ((4 * PI) / samples);
    });
    const groundL = [0, 1, 2].map((k) => (air.groundAlbedo / PI) * (sunOn[k] + skyOn[k]));
    const sh = new Float32Array(27);
    const w = (4 * PI) / samples;
    dirs.forEach((d, i) => {
      const { glow, through, hit } = rays[i];
      const Y = basis(d);
      for (let k = 0; k < 3; k++) {
        const L = glow[k] + (hit ? groundL[k] * through[k] : 0);
        for (let j = 0; j < 9; j++) sh[j * 3 + k] += L * Y[j] * w;
      }
    });
    for (let j = 0; j < 9; j++) for (let k = 0; k < 3; k++) sh[j * 3 + k] *= A[j];
    return sh;
  }
  return job;
}

export function skyLightSH(air, opts) {
  const job = skyLightJob(air, opts);
  job.step();
  return job.sh;
}

export function irradianceSH(sh, n) {
  const Y = basis(n);
  return [0, 1, 2].map((k) => {
    let e = 0;
    for (let j = 0; j < 9; j++) e += sh[j * 3 + k] * Y[j];
    return max(0, e);
  });
}

export const SKY_LIGHT_GLSL = /* glsl */ `
uniform vec3 uAtmSH[9];
vec3 atmSkyLight(vec3 n) {
  float x = n.x, y = n.y, z = n.z;
  vec3 e = uAtmSH[0] * .282095
    + uAtmSH[1] * (.488603 * y) + uAtmSH[2] * (.488603 * z) + uAtmSH[3] * (.488603 * x)
    + uAtmSH[4] * (1.092548 * x * y) + uAtmSH[5] * (1.092548 * y * z) + uAtmSH[6] * (.315392 * (3. * z * z - 1.))
    + uAtmSH[7] * (1.092548 * x * z) + uAtmSH[8] * (.546274 * (x * x - y * y));
  return max(e, vec3(0.));
}
`;

// The sea's currents: which way the water itself is going, and how fast, at a place on the globe.
// A few great gyres a hemisphere, turning opposite ways across the equator, each with a fast narrow
// return on its western side and a slower gyre poleward; then the wind's own drift (trades and
// westerlies, turned a little by the planet's spin) and the equatorial streams. Each gyre is a stream
// function ψ = A max(0, 1 − q)³, so the flow has no source or sink and dies smoothly at the rim. From
// Astra's circulation (astra-universe, src/currents.js), without its eddy field and its baked map:
// the flight draws one sea at a time, so it asks for the one place.
//
//   circulation(body) → the planet's gyres (made once a planet): body { seed, spin (days), pressure, id }
//   currentAt(model, n) → { east, north (m/s), speed }: at the unit vector n (+y north)
//   CURRENT_MAX: the fastest a current runs, m/s

const { PI, cos, sin, abs, sqrt, min, max, exp } = Math;
const TAU = 2 * PI;
export const CURRENT_MAX = 3;

function stream(key) {
  let state = 2166136261;
  for (const c of key) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let i = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    i = Math.imul(i ^ (i >>> 15), 0x735a2d97);
    return ((i ^ (i >>> 15)) >>> 0) / 4294967296;
  };
}

export function circulation(body) {
  const r = stream(`${body.id ?? ''}/ocean/${body.seed ?? 0}`);
  const spin = body.spin || 1, sign = spin < 0 ? -1 : 1, rotation = sign * min(1.25, abs(spin) ** -0.31);
  const forcing = min(1.38, sqrt(max(0, body.pressure ?? 1))) * rotation;
  const phase = TAU * r();
  const gyres = [];
  const vortex = (lon, lat, radius, speed, stretch = 1) => {
    const h = cos(lat);
    gyres.push({ x: h * cos(lon), y: sin(lat), z: h * sin(lon), ex: -sin(lon), ez: cos(lon), inv: 1 / (1 - cos(radius)),
      a: 0.5 * (stretch * stretch - 1), gain: (3.5 * speed) / (radius * stretch) });
  };
  for (const hemi of [-1, 1]) {
    const count = 3 + Math.floor(2 * r());
    for (let i = 0; i < count; i++) {
      const lon = phase + (i * TAU) / count + (r() - 0.5) * 0.36;
      const lat = hemi * (0.41 + 0.12 * r());
      const speed = (0.43 + 0.37 * r()) * forcing * hemi;
      vortex(lon, lat, 0.62 + 0.18 * r(), -speed);
      vortex(lon - sign * 0.47, lat + hemi * 0.053, 0.48, -speed * 1.54, 4.1);
      vortex(lon + 0.11, hemi * (0.93 + 0.14 * r()), 0.39 + 0.15 * r(), speed * 0.73);
    }
  }
  return { gyres, forcing, rotation, phase };
}

export function currentAt(model, n) {
  const hRaw = Math.hypot(n[0], n[2]), len = Math.hypot(hRaw, n[1]) || 1;
  const y = n[1] / len, h = hRaw / len, c = hRaw ? n[0] / hRaw : 1, s = hRaw ? n[2] / hRaw : 0;
  const x = h * c, z = h * s;
  let gx = 0, gy = 0, gz = 0;
  for (const v of model.gyres) {
    const d = 1 - (x * v.x + y * v.y + z * v.z);
    if (d * v.inv >= 1) continue;
    const cross = x * v.ex + z * v.ez;
    const u = 1 - (d + v.a * cross * cross) * v.inv;
    if (u <= 0) continue;
    const w = u * u * v.gain, tilt = 2 * v.a * cross;
    gx += w * (v.x - tilt * v.ex);
    gy += w * v.y;
    gz += w * (v.z - tilt * v.ez);
  }
  const { phase, forcing, rotation } = model;
  const a = sin(7 * x + 11 * z + phase + 2 * sin(13 * y - 3 * z + phase));
  const b = cos(16 * y + 7 * z - 11 * x + phase + 1.58 * a);
  const front = sin(29 * z + 23 * x + 37 * y + 3 * b + phase);
  const lat = abs(y), mid = exp(-32 * (lat - 0.67) ** 2);
  // (the wind's stress, trades and westerlies; its drift turns right in the north, left in the south)
  const windE = forcing * h * (-7 + 17 * mid + 3.8 * a + 2 * b);
  const windN = abs(forcing) * h * (3.4 * b + 1.4 * front - 3.1 * y);
  const turn = (rotation * y) / sqrt(0.044 + y * y);
  const trades = exp(-24 * y * y), counter = exp(-350 * (y - 0.079) ** 2), westerlies = exp(-105 * (lat - 0.793) ** 2);
  const zonal = forcing * h * (-0.54 * trades + 1.19 * counter + (0.47 - 0.29 * y) * westerlies);
  let east = gy * h - y * (gx * c + gz * s) + 0.022 * (windE + 0.54 * turn * windN) + zonal;
  let north = gx * s - gz * c + 0.022 * (windN - 0.54 * turn * windE);
  const speed = Math.hypot(east, north);
  if (speed > CURRENT_MAX) {
    east *= CURRENT_MAX / speed;
    north *= CURRENT_MAX / speed;
  }
  return { east, north, speed: min(speed, CURRENT_MAX) };
}

// The cabin rig: one light, from the light you see (the design's A1,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md).
// An interior is lit by four things, most important first: the key, the star
// outside, coming in through what glass faces it; the fill, the map's fill
// light the same way and fainter, with a sky-and-floor hemisphere; the
// practicals, the lamps really there (a tier lights only so many); and the
// states, the shields' alarm pulsing the lamps red, a hit flickering them,
// the boost warming the floor and a jump flooding the cabin blue. Over all of
// it an exposure of the cabin's own eases toward what the key wants, so the
// console doesn't burn white with the star in the glass and the dark side
// isn't black. Pure: rigLights.js makes the lights and sets them from this.
//
//   LOOKS[kind]: a ship's numbers (its glass, the key's floor through the
//     hull, the fill's and the hemisphere's shares, the lamps' colour
//     temperature and strength, the alarm's colour, the exposure's room)
//   lookOf(kind, over) → LOOKS[kind] (or the plain one) with `over` laid on
//     (a gun station's own glass)
//   PRACTICALS[tier]: how many lamps a tier lights (the rest are emissive)
//   practicalsFor(tier, have) → how many of `have` to light
//   toShip(dir, ship) → a world way [x, y, z] in the ship's frame (the
//     inverse of its heading, pitch and bank, YXZ as scene.js's orientOf)
//   glassShare(dir, look) → 0…1: how much of the cabin's glass faces the
//     light along `dir` (in the ship's frame), never under the look's floor
//   kelvin(k) → [r, g, b] in 0…1: a lamp's colour at its temperature
//   alarmPulse(t, shield, look) → 0…1: the red alert's pulse under 35 shields
//   adapt(least, most, rate, want, was, dt) → the exposure a frame on: a step
//     toward `want` of at most `rate × dt`, held to [least, most]
//     (proved: proofs/Proofs/Crew.lean's adapt_bounds, adapt_step_le)
//   exposureWant(seen, look) → the exposure the light seen asks for
//   stepRig(was, input, look) → this frame's lights: { key, fill, hemi,
//     practical, exposure, alarm }; was: the last frame's (or null)
//
// input: { key: { dir, colour, intensity }, fill: { dir, colour, intensity }
// (dir toward the light, in the ship's frame; colour linear [r, g, b]),
// shield (0…100), boost (0…1), hit (seconds since the last hit, or null),
// jump (0…1: into the tunnel), t, dt }

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const norm = ([x, y, z]) => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export const PRACTICALS = Object.freeze({ low: 1, mid: 2, high: 4, ultra: 4 });
export const practicalsFor = (tier, have) => Math.max(0, Math.min(have, PRACTICALS[tier] ?? PRACTICALS.mid));

const PLAIN = Object.freeze({
  glass: [{ dir: [0, 0.3, -1], spread: 0.45 }],
  floor: 0.12, // (the key round the frame, through a cabin with no glass its way)
  key: 1.6, // (the key's strength in the cabin, against the map's)
  fill: 0.35,
  hemi: { sky: [0.16, 0.18, 0.24], ground: [0.05, 0.045, 0.04], intensity: 0.6 },
  lamp: { kelvin: 3200, intensity: 0.9 },
  accent: null, // (the instruments' own colour, where it differs: the X-wing's amber)
  alarm: { colour: [1, 0.1, 0.06], under: 35, hz: 1.2 },
  boost: [1, 0.55, 0.25],
  jump: [0.35, 0.55, 1],
  exposure: { least: 0.65, most: 1.4, rate: 0.8, aim: 1.1 },
});

export const LOOKS = Object.freeze({
  // the Falcon: worn tungsten over grey plating, the wide curved canopy
  falcon: { ...PLAIN, glass: [{ dir: [0, 0.25, -1], spread: 0.42 }, { dir: [0, 1, 0], spread: 0.7 }], lamp: { kelvin: 2700, intensity: 1.05 } },
  // the X-wing: a cold bubble canopy all round, amber instruments
  xwing: { ...PLAIN, glass: [{ dir: [0, 0.55, -0.8], spread: 0.1 }], floor: 0.2, lamp: { kelvin: 6500, intensity: 0.75 }, accent: [1, 0.62, 0.2] },
  // Rick's cruiser: open above, green-white alien light
  // (its cockpit's hemisphere, 1.9 from every side, floods it flat: `cabHemi` takes it down to where a surface turns from the light)
  cruiser: { ...PLAIN, glass: [{ dir: [0, 0.6, -0.8], spread: 0.05 }], floor: 0.25, lamp: { kelvin: 5200, intensity: 0.85 }, accent: [0.55, 1, 0.6], cabHemi: 0.45 },
  // the RV: a windscreen and side windows, a warm incandescent dash
  rv: { ...PLAIN, glass: [{ dir: [0, 0.1, -1], spread: 0.55 }, { dir: [1, 0.1, 0], spread: 0.72 }, { dir: [-1, 0.1, 0], spread: 0.72 }], lamp: { kelvin: 2900, intensity: 1 } },
});

export const lookOf = (kind, over = null) => (over ? { ...(LOOKS[kind] ?? PLAIN), ...over } : (LOOKS[kind] ?? PLAIN));

// the ship's orientation is R = Ry(heading)·Rx(pitch)·Rz(−bank); its inverse,
// Rz(bank)·Rx(−pitch)·Ry(−heading), takes a world way into the ship's frame
export function toShip([x, y, z], { heading = 0, pitch = 0, bank = 0 } = {}) {
  const ch = Math.cos(heading);
  const sh = Math.sin(heading);
  const x1 = ch * x - sh * z;
  const z1 = sh * x + ch * z;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = cp * y + sp * z1;
  const z2 = -sp * y + cp * z1;
  const cb = Math.cos(bank);
  const sb = Math.sin(bank);
  return [cb * x1 - sb * y2, sb * x1 + cb * y2, z2];
}

export function glassShare(dir, look = PLAIN) {
  const d = norm(dir);
  let share = 0;
  for (const pane of look.glass ?? []) share = Math.max(share, smooth(pane.spread - 0.15, pane.spread + 0.1, dot(d, norm(pane.dir))));
  return clamp(Math.max(share, look.floor ?? 0), 0, 1);
}

// a lamp's colour at its temperature (Tanner Helland's fit, scaled so its
// brightest channel is 1)
export function kelvin(k) {
  const t = clamp(k, 1000, 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
  const top = Math.max(...c) || 1;
  // The temperature fit is sRGB. The rig and its baked reflections expect
  // linear light, just like the map's star and fill colours.
  return c.map((v) => {
    const srgb = v / top;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
}

export function alarmPulse(t, shield, look = PLAIN) {
  const a = look.alarm ?? PLAIN.alarm;
  if (!(shield < a.under)) return 0;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * a.hz * t);
}

export function adapt(least, most, rate, want, was, dt) {
  const step = Math.max(0, rate * dt);
  return clamp(was + clamp(want - was, -step, step), least, most);
}

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function exposureWant(seen, look = PLAIN) {
  const e = look.exposure ?? PLAIN.exposure;
  // (half the way to what would hold the light seen at the aim: a star in the
  // glass still reads bright, as an eye's would)
  return clamp(Math.sqrt(e.aim / Math.max(1e-3, seen)), e.least, e.most);
}

export function stepRig(was, input, look = PLAIN) {
  const { key, fill, shield = 100, boost = 0, hit = null, jump = 0, t = 0, dt = 0 } = input;
  const share = glassShare(key.dir, look);
  const jumpK = clamp(jump, 0, 1);
  const keyColour = mix(key.colour, look.jump ?? PLAIN.jump, jumpK * 0.85);
  const keyIntensity = key.intensity * look.key * share * (1 + jumpK * 0.8);
  // Secondary light enters through the same openings. A quarter survives as
  // indirect light bounced off the bulkheads when the hull screens its source.
  const transmission = 0.25 + 0.75 * glassShare(fill.dir, look);
  const fillIntensity = fill.intensity * look.fill * transmission;
  const alarm = alarmPulse(t, shield, look);
  // a hit: the lamps flicker out and back for 0.18 s
  const flicker = hit !== null && hit >= 0 && hit < 0.18 ? 0.35 + 0.65 * Math.abs(Math.sin(hit * 90)) : 1;
  const lampColour = mix(kelvin(look.lamp.kelvin), (look.alarm ?? PLAIN.alarm).colour, alarm * 0.85);
  const lampIntensity = look.lamp.intensity * flicker * (1 + alarm * 0.6);
  const hemi = look.hemi ?? PLAIN.hemi;
  const warmth = clamp(boost, 0, 1) * 0.3;
  const ground = mix(hemi.ground, look.boost ?? PLAIN.boost, warmth);
  const seen = luma(keyColour) * keyIntensity + luma(fill.colour) * fillIntensity + hemi.intensity * 0.3 + lampIntensity * 0.25;
  const e = look.exposure ?? PLAIN.exposure;
  const want = exposureWant(seen, look);
  const exposure = was ? adapt(e.least, e.most, e.rate, want, was.exposure, dt) : want;
  return {
    key: { dir: norm(key.dir), colour: keyColour, intensity: keyIntensity * exposure },
    fill: { dir: norm(fill.dir), colour: fill.colour, intensity: fillIntensity * exposure },
    hemi: { sky: hemi.sky, ground, warmth, intensity: hemi.intensity * exposure },
    practical: { colour: lampColour, intensity: lampIntensity * exposure, accent: look.accent },
    exposure,
    alarm,
    share,
  };
}

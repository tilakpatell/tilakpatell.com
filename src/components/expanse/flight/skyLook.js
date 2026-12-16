// A generated planet's sky as numbers: what hangs in it, where its sun
// stands over the spot you came down on, and from that hour the colours of
// its air, its light, its clouds and how many stars show. The dome (./sky.js)
// and the flight's lights and fog (./scene.js) draw what this says; nothing
// here knows three.js.
//
// The hour is the spot's own: a planet's noon is one place on it, and the
// sun's height where you fly is the angle between the two. It starts where
// the visit found it and then turns with the planet (dayOf, noonAt: the spot
// under the sun goes round the planet's pole once a day, a day here some
// tens of minutes; a world locked to its star keeps its hour for good). A
// dive from the universe names it (where its star stood as the ship came down:
// the spot's `round.noon`, ../../../lib/land/flight/arrival.js), so the ground's
// hour is the one seen from orbit; a plain link has the planet's seeded one. Come down on the far side and it is
// night, with the planet's moons and rings lit from where its sun is. A rogue
// world has no star and no day. A cloud deck (no round ground) keeps the
// light the flight always had.
//
// Pure: runs in Node.
//
//   skyOf(spec, seen) → null (authored sky) | { clouds: { cover, colour, drift },
//     rings: { tilt (the latitude they're seen from), yaw (the way north), colour } | null,
//     moons: [{ dir, size, colour }] }
//   noonOf(spec) → [x, y, z]: the spot under the planet's sun, on its own sphere: the dive's
//     (`spec.round.noon`), or else seeded from the planet
//   dayOf(spec) → { period (seconds a turn; Infinity: it never turns) }: a day as it is flown,
//     DAY.base for a planet that spins once in an earth's day, longer for a slower one
//   noonAt(spec, t) → [x, y, z]: the spot under the sun t seconds after the visit began
//   noonUnder(spec, dir) → [x, y, z]: the spot under a sun standing at `dir` (sunOver's inverse)
//   sunOver(spec, noon?) → { dir: [x, y, z] (the flight's frame: x east, y up, z south), h (the
//     sine of its height) }: where the sun stands at the landing (with the spot under it `noon`)
//   sunWays(spec, steps?) → [[x, z], [x, z]]: the two ways along the ground the sun is low in, its
//     rising and its setting (unit; a sun that never crosses the horizon: its lowest way, twice)
//   wayShare(dir, ways) → 0…1: how much of the second way a sun standing at `dir` is in
//   hourOf(h) → { day, low, night, dusk }: 0…1 each: how much daylight, how low a risen sun
//     is, how much night, and how much of the low sun's colour is in the air
//   skyLookOf(spec, { star, moons, noon? }) → null (no sky) | the look (below); `star` is its system's
//     { color, size, companions? } (./star.js), null for a rogue; `moons` what ./moonsSeen.js
//     sees (null: its sky's seeded count, in its rock's colour)
//   LIGHT → the flight's daylight, as it always was (the sun's and the sky's strength)
//
// The look: { sun: { dir, h, colour, size, glow } | null, companions: [{ dir, colour, size, glow }]
// (its system's other stars, two at most, each where it stands off the sun), hour, low, high, below, halo
// (colours as '#rrggbb', the fog's and the dome's alike), stars (0…1), murk (0…1: dust or ash
// in the air), clouds: { cover, lit, shade, drift, veil }, moons: [{ dir, size, colour }],
// rings: { tilt, yaw, colour } | null, band: [x, y, z] (the pole of the galaxy's band across
// the night), light: { dir, colour, strength, sky, ground, skyStrength, second: { dir, colour,
// strength } | null (the brightest companion over the horizon's) }, reach (the share
// of the day's fog distance the hour leaves), seed }

import { seeded } from '../../../lib/seeded';
import { frameAt, unit } from '../../../lib/land/flight/sphere';
import { toSrgb } from '../../../lib/colour';
import { starSpectrum } from '../../../lib/space/starSpectrum';

const SKY_SALT = 0x5ca1ab1e; // the sky's own stream of the planet's seed
const NOON_SALT = 0x2b7e1516; // and its noon's
const DEG = Math.PI / 180;

export const LIGHT = { sun: 2.2, sky: 1.7 };
// the light the flight always had: low and to one side, long across the ridges
const OLD_SUN = unit([0.55, 0.45, -0.7]);
// the night's light: the moons' and the stars', enough to walk by, and close to neutral (a
// blue one turns yellow sand green)
// (`back`: the light a night ground gives back, as a share of full; `least`: under snow)
const NIGHT = { sky: '#b3b8c6', light: '#d3d8e4', back: 0.05, least: 0.2, floor: [0.012, 0.015, 0.026] };
const WARM = [1, 0.46, 0.2]; // a low sun through a long path of air
// the weathers that close the sky over, and the ones that fill the air
const WET = new Set(['rain', 'snow']);
const DUSTY = new Set(['dust', 'ash']);

const COMPANIONS = 2; // (a trinary's two: gen/companions.js)
const COMPANION_LIGHT = 0.6; // (a companion's light, of the sun's, for one its own size: ./scene.js's second light)
const COMPANION_LEAST = 0.0035; // (a companion's disc at the least, so a far small one is a point, not lost)

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hexOf = (c) => `#${c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const times = (a, b) => a.map((v, i) => v * (typeof b === 'number' ? b : b[i]));
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const grey = (c, k) => mix(c, Array(3).fill(lumOf(c)), k);

export function skyOf(spec, seen = null) {
  const sky = spec?.sky;
  if (!sky) return null;
  const rnd = seeded((spec.seed ?? 0) ^ SKY_SALT);
  const between = (a, b) => a + (b - a) * rnd();
  // (drawn in this order whatever the sky has, so a moon's place never moves with its rings)
  const ring = { tilt: between(0.25, 0.6), yaw: between(0, Math.PI * 2) };
  // the world's own moons where they are known (./moonsSeen.js: each its look's colour and its
  // true size; over a moon its planet first, higher), else as many as its sky was given, its rock's
  const own = Array.isArray(seen) ? seen.slice(0, 3) : null;
  const moons = Array.from({ length: own ? own.length : Math.max(0, Math.min(3, sky.moons ?? 0)) }, (_, i) => {
    const up = (own?.[i].planet ? between(55, 80) : between(15, 60)) * DEG;
    const round = between(0, Math.PI * 2);
    const size = between(0.03, 0.07);
    return { dir: [Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round)], size: own ? own[i].size : size, colour: own ? own[i].colour : spec.palette.rock };
  });
  return {
    clouds: { cover: sky.clouds, colour: sky.cloudColour, drift: 0.004 },
    rings: sky.rings ? { ...ring, colour: spec.palette.high } : null,
    moons,
  };
}

// the sun's way turned by `a` along the sky, east or west (about the way north as it stands
// square to the sun; straight up, about the way east): where a companion `a` off it stands
function offSun(dir, a) {
  // (north is −z: the part of it square to the sun, and the sun turned about that)
  const k = Math.abs(dir[2]) < 0.999 ? unit([dir[0] * dir[2], dir[1] * dir[2], dir[2] * dir[2] - 1]) : [1, 0, 0];
  const x = [k[1] * dir[2] - k[2] * dir[1], k[2] * dir[0] - k[0] * dir[2], k[0] * dir[1] - k[1] * dir[0]];
  return unit(dir.map((v, i) => v * Math.cos(a) + x[i] * Math.sin(a)));
}

export function noonOf(spec) {
  const given = spec?.round?.noon;
  if (Array.isArray(given) && given.length === 3 && given.every(Number.isFinite)) return [...unit(given)];
  const rnd = seeded((spec?.seed ?? 0) ^ NOON_SALT);
  // (even over the sphere: its height first, then the way round)
  const y = 2 * rnd() - 1;
  const a = 2 * Math.PI * rnd();
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return [r * Math.cos(a), y, r * Math.sin(a)];
}

// A day as it is flown: the modern open-world games' own, 48 minutes, for a planet that turns once
// in an earth's day; a slow turner's is longer, to a bound each way. A world locked to its star, a
// rogue with none and a deck with no round ground keep their hour.
export const DAY = { base: 2880, least: 0.5, most: 2.5 };
export function dayOf(spec) {
  const p = spec?.astra;
  if (!spec?.round?.at || !p || p.locked || !(p.spin > 0)) return { period: Infinity };
  return { period: DAY.base * Math.min(DAY.most, Math.max(DAY.least, p.spin)) };
}

// the spot under the sun, t seconds on: turned about the planet's pole (its sphere's +y), the
// sun going west (the planet turning east under it)
export function noonAt(spec, t = 0) {
  const noon = noonOf(spec);
  const { period } = dayOf(spec);
  if (!Number.isFinite(period) || !t) return noon;
  const a = (-2 * Math.PI * t) / period;
  const c = Math.cos(a), s = Math.sin(a);
  return [noon[0] * c + noon[2] * s, noon[1], noon[2] * c - noon[0] * s];
}

export function sunOver(spec, noon = noonOf(spec)) {
  if (!spec?.round?.at) return { dir: [...OLD_SUN], h: OLD_SUN[1] };
  const { up, east, north } = frameAt(spec.round.at);
  // (the chart's +x is east and −z north: lib/land/flight/sphere.js's chartOf)
  const dir = unit([dot(noon, east), dot(noon, up), -dot(noon, north)]);
  // Buildable worlds keep one chart for every landing. Transport its axes
  // along the great circle to this arrival, as nightChart does for the stars.
  const [x, z] = spec.round.arrival ?? [0, 0];
  const r = Math.hypot(x, z);
  if (r > 0) {
    const a = r / spec.round.radius;
    const forward = (dir[0] * x + dir[2] * z) / r;
    const delta = forward * (Math.cos(a) - 1) - dir[1] * Math.sin(a);
    dir[0] += delta * x / r;
    dir[2] += delta * z / r;
    dir[1] = dir[1] * Math.cos(a) + forward * Math.sin(a);
  }
  return { dir, h: dir[1] };
}

// The spot under the sun for a sun standing at `dir` in the flight's frame: sunOver's inverse. Its turn
// is a rotation, so the inverse is its transpose, read off from the three axes. A hosted planet's sun is
// Astra's star (./hosted/astra.js's light), and the site's look takes its hour from it
export function noonUnder(spec, dir) {
  const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => sunOver(spec, e).dir);
  return unit(cols.map((c) => dot(c, dir)));
}

// The two ways the sun is low in, over a day: where it rises and where it sets, as ways along the
// ground (./horizon.js reads the land's horizon toward each, once, and the shade follows the sun
// between them: high in the sky the land seldom stands in its way). Found by walking the day.
export function sunWays(spec, steps = 96) {
  const flat = (d) => {
    const n = Math.hypot(d[0], d[2]);
    return n > 1e-6 ? [d[0] / n, d[2] / n] : [1, 0];
  };
  const { period } = dayOf(spec);
  if (!Number.isFinite(period)) {
    const w = flat(sunOver(spec).dir);
    return [w, w];
  }
  let rise = null, set = null, lowest = null;
  let last = sunOver(spec, noonAt(spec, 0));
  for (let i = 1; i <= steps; i++) {
    const now = sunOver(spec, noonAt(spec, (i * period) / steps));
    if (!lowest || Math.abs(now.h) < Math.abs(lowest.h)) lowest = now;
    if (last.h < 0 && now.h >= 0) rise = now;
    if (last.h >= 0 && now.h < 0) set = last;
    last = now;
  }
  const a = flat((rise ?? set ?? lowest).dir), b = flat((set ?? rise ?? lowest).dir);
  return [a, b];
}

// how much of the second way the sun's own way along the ground is in: by which it is nearer
export function wayShare(dir, ways) {
  const n = Math.hypot(dir[0], dir[2]);
  if (!(n > 1e-6)) return 0.5;
  const toA = (dir[0] * ways[0][0] + dir[2] * ways[0][1]) / n;
  const toB = (dir[0] * ways[1][0] + dir[2] * ways[1][1]) / n;
  return clamp01(0.5 + 0.5 * (toB - toA));
}

export function hourOf(h) {
  // (the sky stays lit a while after the sun is under: twilight)
  const day = smooth(-0.14, 0.1, h);
  const low = 1 - smooth(0.03, 0.4, h);
  return { day, low, night: 1 - day, dusk: low * day };
}

// Astra photometry.js uses the host temperature and irradiance. A generated
// system has a spectral class and an estimated flux in solar constants.
// Use representative main-sequence temperatures. Compact stars and older
// rows without a class keep the palette chosen by the map.
function daylight(profile, star, mu) {
  const bands = starSpectrum(star?.class);
  if (!bands || !(profile?.flux > 0) || mu <= 0) return null;
  const stops = Math.log2(Math.max(1e-12, profile.flux));
  const gain = 2 ** (.77 * Math.tanh(.11 * stops));
  // The visible palette already assumes overhead light. Absorb only the
  // extra molecular and aerosol columns toward the horizon (astraAir.js).
  const H = Math.max(.00001, profile.air * .1);
  const extra = q => Math.max(0, 1 / (.53 * mu + Math.sqrt(.2209 * mu * mu + .63662 * H / q)) - 1);
  const ray = profile.air ? extra(1) : 0;
  // (src/astra/aerosol.js's measured column: 0.12 on an Earth-like world)
  const dust = profile.air ? extra(6.25) * (.03 + .6 * profile.haze) * Math.sqrt(profile.ray[1] / .122) : 0;
  const rgb = bands.map((b, i) => b * Math.exp(-ray * (profile.ray?.[i] ?? 0) - dust));
  // A three.js directional light separates peak intensity and sRGB tint.
  const peak = Math.max(...rgb, 1e-6);
  return { colour: rgb.map(c => toSrgb(c / peak)), strength: peak * gain };
}

export function skyLookOf(spec, { star = null, moons = null, noon = undefined } = {}) {
  const hangs = skyOf(spec, moons);
  if (!hangs) return null;
  const sky = spec.sky;
  const at = star ? sunOver(spec, noon) : null;
  const vacuum = spec.astra?.air === 0;
  const hour = at ? hourOf(at.h) : { day: 0, low: 0, night: 1, dusk: 0 };
  const { day, night, dusk } = hour;
  const direct = daylight(spec.astra, star, at?.h);
  const starC = star ? rgbOf(star.color) : [1, 1, 1];
  const warm = mix(starC, WARM, 0.62);

  // the weather in the sky: rain and snow close it over and grey it, dust and ash fill the air
  const amount = clamp01(Number(spec.weather?.amount) || 0);
  const wet = WET.has(spec.weather?.kind) ? amount : 0;
  const murk = vacuum ? 0 : clamp01((DUSTY.has(spec.weather?.kind) ? 0.35 + 0.5 * amount : 0) + 0.25 * clamp01(sky.haze ?? 0));
  const cover = vacuum ? 0 : clamp01(Math.max(sky.clouds ?? 0, wet * (0.5 + 0.38 * amount)));
  const closed = smooth(0.55, 0.95, cover); // how much of the sun the clouds keep

  // the air: the planet's own colours by day, the low sun's through them at dusk, their
  // ghost at night
  const airLow = grey(rgbOf(sky.low), 0.45 * wet);
  const airHigh = grey(rgbOf(sky.high), 0.5 * wet);
  const duskLow = mix(airLow, times(warm, 0.5 + 0.5 * lumOf(airLow)), 0.5);
  const duskHigh = mix(times(airHigh, [0.5, 0.48, 0.66]), times(warm, 0.3), 0.12);
  const nightLow = times(grey(mix(airHigh, airLow, 0.5), 0.35), 0.14).map((v, i) => v + NIGHT.floor[i] * 2.2);
  const nightHigh = times(grey(airHigh, 0.3), 0.035).map((v, i) => v + NIGHT.floor[i]);
  // (a lava world's night is lit from below: its glow along the horizon and in the sky's light)
  const glow = spec.type === 'lava' ? rgbOf(spec.palette.accent) : null;
  if (glow) nightLow.forEach((v, i) => (nightLow[i] = v + glow[i] * 0.09));
  const lit = (d, k, n) => mix(n, mix(d, k, dusk), day);
  const low = lit(airLow, duskLow, nightLow);
  const high = lit(airHigh, duskHigh, nightHigh);

  // the sun: its star's colour, redder as it sinks, behind what the air and the clouds hold
  const sunUp = at ? smooth(0.0, 0.16, at.h) : 0;
  const sunC = mix(starC, warm, 0.75 * hour.low);
  const size = star ? 0.013 + 0.013 * clamp01(((star.size ?? 160) - 60) / 360) : 0;
  const through = (1 - 0.6 * closed) * (1 - 0.45 * murk);
  const halo = times(sunC, (0.1 + 0.2 * dusk) * day * through);

  // the clouds: lit from the sun's side in its colour, shaded in the sky's; at night what
  // the moons give them
  const cloudC = rgbOf(sky.cloudColour);
  const cloudLight = direct ? mix(sunC, direct.colour, sunUp) : sunC;
  const dayLit = mix(times(cloudC, mix([1, 1, 1], cloudLight, 0.35)), times(cloudC, 0.7), 0.6 * closed);
  const dayShade = mix(times(cloudC, 0.56 - 0.14 * closed), airHigh, 0.22);
  const duskShade = mix(times(cloudC, [0.3, 0.26, 0.36]), duskHigh, 0.3);
  const nightLit = times(grey(cloudC, 0.5), [0.1, 0.115, 0.16]);
  const nightShade = times(grey(cloudC, 0.5), [0.035, 0.04, 0.06]);
  const clouds = {
    cover,
    lit: hexOf(lit(dayLit, times(mix(cloudC, warm, 0.55), 0.95), nightLit)),
    shade: hexOf(lit(dayShade, duskShade, nightShade)),
    drift: hangs.clouds.drift * (spec.astra?.jet ?? 1),
    // (a thin high veil where the sky is mostly open)
    veil: vacuum ? 0 : 0.5 * (1 - closed),
  };

  // the light on the ground: the sun's while it is up, the moons' and the stars' after
  const moon = hangs.moons[0]?.dir ?? [0.42, 0.62, -0.66];
  const from = sunUp > 0 ? [at.dir[0], Math.max(at.dir[1], 0.07), at.dir[2]] : moon;
  // the night's strength is the ground's: the eye opens to basalt and narrows on snow, so
  // what comes back off either is about the same, dim and readable; never more than the day's
  const ground = lumOf(mix(rgbOf(spec.palette.low), rgbOf(spec.palette.high), 0.5)) ** 2.2;
  const open = Math.max(NIGHT.least, Math.min(LIGHT.sky, NIGHT.back / Math.max(ground, 1e-3)));
  const moonlight = open * 1.15 + 0.03 * Math.min(3, hangs.moons.length);
  // the night's light keeps some of the air's own colour (the moons give back the planet's
  // sun, and its air glows a little), so the ground stays in the hue it has by day
  const tinted = (hex, air) => {
    const top = Math.max(...air, 1e-3);
    return mix(rgbOf(hex), times(air, 0.86 / top), 0.42);
  };
  const nightLight = tinted(NIGHT.light, airLow);
  const nightSky = tinted(NIGHT.sky, mix(airLow, airHigh, 0.5));
  const sunlight = direct?.colour ?? mix(sunC, [1, 1, 1], 0.6 - 0.35 * hour.low);
  const light = {
    dir: unit(from),
    colour: hexOf(sunUp > 0 ? mix(sunlight, nightLight, 1 - sunUp) : nightLight),
    strength: Math.max(moonlight, LIGHT.sun * sunUp * (direct?.strength ?? 1) * (1 - 0.55 * closed) * (1 - 0.3 * murk)),
    sky: hexOf(mix(glow ? mix(nightSky, glow, 0.3) : nightSky, mix(mix(airHigh, [1, 1, 1], 0.4), mix(duskLow, [1, 1, 1], 0.3), dusk), day)),
    ground: spec.palette.rock,
    skyStrength: open + (LIGHT.sky - open) * day,
  };

  const rnd = seeded((spec.seed ?? 0) ^ (SKY_SALT + 1));
  const bandY = 0.2 + 0.6 * rnd();
  const bandA = 2 * Math.PI * rnd();
  const bandR = Math.sqrt(1 - bandY * bandY);
  // its system's other stars, each its own colour and size where it stands off the sun, and
  // behind the same air (the light on the ground stays the sun's)
  const companions = at ? (star.companions ?? []).slice(0, COMPANIONS).map((c) => ({ dir: offSun(at.dir, c.angle * c.side), size: Math.max(COMPANION_LEAST, size * c.k), colour: hexOf(rgbOf(c.color)), glow: through })) : [];
  // and the brightest of them over the horizon lights the ground a little, from where it stands
  // in its own colour: by its disc's size against the sun's (a companion is a smaller, nearer
  // star, so its light goes with its size, not its area), through the same clouds and air
  let second = null;
  companions.forEach((c, i) => {
    const strength = LIGHT.sun * COMPANION_LIGHT * Math.min(1, star.companions[i].k) * smooth(0.0, 0.16, c.dir[1]) * (1 - 0.55 * closed) * (1 - 0.3 * murk);
    if (strength > 0 && (!second || strength > second.strength)) second = { dir: c.dir, colour: c.colour, strength };
  });
  light.second = second;

  return {
    astra: spec.astra,
    sun: at ? { dir: at.dir, h: at.h, colour: hexOf(sunC), size, glow: through } : null,
    companions,
    hour,
    low: hexOf(vacuum ? times(low, .048) : low),
    high: hexOf(vacuum ? times(high, .014) : high),
    // (the haze under the horizon is the horizon's own colour: no step where the far ground ends)
    below: 1,
    halo: hexOf(halo),
    stars: vacuum ? .31+.67*night : night * night * (1 - 0.6 * murk) * (1 - 0.5 * closed),
    murk,
    clouds,
    moons: hangs.moons,
    rings: hangs.rings,
    band: [bandR * Math.cos(bandA), bandY, bandR * Math.sin(bandA)],
    light,
    // (the night closes the distance in: the far ground is gone into the dark well before it ends,
    // where by day it pales into the haze; the scene scales its fog by this)
    reach: vacuum ? 1 : 1 - 0.55 * night,
    seed: ((spec.seed ?? 0) >>> 0) % 1000,
  };
}

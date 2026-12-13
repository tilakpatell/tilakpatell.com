// Samay: the hour a raga belongs to, and the sky the courtyard wears for it.
// A raga is sung at its own time of day or in its own season (../ragas.js's
// `time`, as the Bhatkhande tradition gives it), so the courtyard keeps the
// hour of whichever raga the room is tuned to: Bhairav brings the dawn up,
// Yaman the first dark after sunset, Malkauns the dead of night, Megh the
// rain. Nothing here draws (./sky.js does); tested in samay.test.js.

import { RAGAS, TIMES } from '../ragas';

// ── By the clock ───────────────────────────────────────────────────────────
// The day and the night are each four prahars of about three hours, counted
// from sunrise and from sunset; the two twilights (sandhiprakash) have ragas
// of their own. The site's nine times of day laid on a clock with sunrise
// near six: [time, from, to), in hours, the night's running past midnight.
export const HOURS = [
  ['dawn', 4, 7],
  ['morning', 7, 10],
  ['lateMorning', 10, 12],
  ['noon', 12, 14],
  ['afternoon', 14, 17],
  ['sunset', 17, 19],
  ['evening', 19, 22],
  ['night', 22, 25],
  ['lateNight', 1, 4],
];

// The time of day at an hour of the clock (0 to 24, fractions allowed).
export function timeAt(hour) {
  const h = (((Number(hour) || 0) % 24) + 24) % 24;
  for (const [id, from, to] of HOURS) if ((h >= from && h < to) || (h + 24 >= from && h + 24 < to)) return id;
  return 'night';
}

// The ragas sung at a time (or in a season), in the database's order.
export const ragasAt = (time) => Object.keys(RAGAS).filter((id) => RAGAS[id].time === time);

// A raga for an hour of the clock: the `n`th of that hour's, going round.
export function ragaForHour(hour, n = 0) {
  const list = ragasAt(timeAt(hour));
  return list.length ? list[((n % list.length) + list.length) % list.length] : null;
}

// The time a raga keeps the courtyard at. A raga of the player's own has no
// hour, so the courtyard stays as it was first built: at sunset.
export const timeOf = (raga) => (raga?.time && TIMES[raga.time] ? raga.time : 'sunset');

// "A courtyard at dawn", "… in the monsoon".
export const courtyardTitle = (time) => `A courtyard ${TIMES[time]?.when ?? TIMES.sunset.when}`;

// ── The skies ──────────────────────────────────────────────────────────────
// One for each time. Compass bearings in degrees (0 north, 90 east: the sun
// comes up on your right as you arrive, crosses behind you to the south and
// goes down on your left, where the old dusk had it), elevation above the
// horizon.
//
//   body     what is in the sky ('sun' or 'moon') and where: { az, el }
//   key      where the scene's one hard light comes from, when that isn't
//            the body (after sunset, the afterglow)
//   zenith, mid, horizon   the sky, top to bottom
//   glow     the body's colour in the sky, its halo (0 to 1) and its disc
//   light    the hard light: [colour, intensity]
//   hemi     the sky's own light: [from above, from the ground, intensity]
//   fog      [colour, near, far] in metres
//   stars, rings   how bright (the rings are sunlit, so brightest in the dark)
//   lamps    how lit the lamps and diyas are (0 to 1; nobody burns oil at noon)
//   cloud    [cover 0 to 1, lit colour, shaded colour]
//   bloom    the glow of what is brighter than white, against the look's own
//            (./look.js): [its strength, times; its threshold, added]. A
//            little wider after dark, when the lamps and the notes are the
//            light, but never with the line lowered (a lamp glows because
//            it is hot, and a lowered line blooms the stone round it too);
//            nearly off under a noon sun, where white stone would burn
//   env      how much of the sky the lacquer, brass and water reflect
//   wet      rain on the paving (0 to 1)
//   weather  what is in the air: 'rain', 'petals', 'fireflies', 'birds'
const sky = (o) => ({ key: null, stars: 0, rings: 0.12, lamps: 0, bloom: [1, 0], env: 1, wet: 0, weather: [], exposure: 1, ...o });

export const SKIES = {
  dawn: sky({
    body: { kind: 'sun', az: 82, el: 2.5 },
    zenith: '#34497e',
    mid: '#b287a4',
    horizon: '#ffc09a',
    glow: ['#ffd2a0', 0.9, 2.6],
    light: ['#ffb48a', 1.6],
    hemi: ['#9aa4d8', '#80604e', 0.8],
    env: 1.3,
    fog: ['#e3b4a2', 26, 620],
    stars: 0.3,
    rings: 0.55,
    lamps: 0.7,
    bloom: [0.9, 0.02],
    cloud: [0.3, '#ffc4a8', '#6a5a86'],
    weather: ['birds'],
  }),
  morning: sky({
    body: { kind: 'sun', az: 100, el: 24 },
    zenith: '#3f78c8',
    mid: '#8fc0ea',
    horizon: '#f6e2bd',
    glow: ['#fff1cf', 0.55, 3],
    light: ['#ffe2b4', 2.9],
    hemi: ['#a9c8f0', '#a07a52', 0.75],
    fog: ['#ecd9b8', 90, 1500],
    rings: 0.16,
    bloom: [0.45, 0.08],
    cloud: [0.16, '#ffffff', '#b4c0d6'],
    exposure: 0.95,
    weather: ['birds'],
  }),
  lateMorning: sky({
    body: { kind: 'sun', az: 128, el: 46 },
    zenith: '#2f6fca',
    mid: '#7fb4ea',
    horizon: '#eedfc2',
    glow: ['#fff4dc', 0.45, 3],
    light: ['#fff0d2', 3.2],
    hemi: ['#b4d0f4', '#a9835a', 0.8],
    fog: ['#e9dcc0', 110, 1700],
    bloom: [0.4, 0.1],
    cloud: [0.12, '#ffffff', '#b8c4da'],
    exposure: 0.9,
  }),
  noon: sky({
    body: { kind: 'sun', az: 180, el: 74 },
    zenith: '#2a66c4',
    mid: '#74aee8',
    horizon: '#f1e6cf',
    glow: ['#fffaf0', 0.4, 3],
    light: ['#fff6e4', 3.5],
    hemi: ['#bcd6f6', '#b08a60', 0.85],
    fog: ['#efe4cc', 120, 1800],
    rings: 0.1,
    bloom: [0.35, 0.1],
    cloud: [0.08, '#ffffff', '#c0cade'],
    exposure: 0.86,
  }),
  afternoon: sky({
    body: { kind: 'sun', az: 238, el: 40 },
    zenith: '#3270c0',
    mid: '#8cb8e0',
    horizon: '#f7dcae',
    glow: ['#ffe9c0', 0.5, 3],
    light: ['#ffdca4', 3.1],
    hemi: ['#b0c8ec', '#a87c50', 0.75],
    fog: ['#f0d4a4', 100, 1500],
    rings: 0.14,
    bloom: [0.45, 0.08],
    cloud: [0.2, '#fff4dc', '#a8b0c8'],
    exposure: 0.92,
  }),
  // (the courtyard as it was first built, before it kept the hour)
  sunset: sky({
    body: { kind: 'sun', az: 300.2, el: 6.9 },
    zenith: '#16173a',
    mid: '#4b2f5c',
    horizon: '#f2894a',
    glow: ['#ffc27a', 1, 4],
    light: ['#ffa060', 2.4],
    hemi: ['#7c78b8', '#7a4524', 0.55],
    fog: ['#c8734a', 70, 1100],
    stars: 0.8,
    rings: 1,
    lamps: 1,
    env: 1.5,
    cloud: [0.28, '#ff9a5a', '#4a2f55'],
    weather: ['birds'],
  }),
  evening: sky({
    body: { kind: 'sun', az: 296, el: -5 },
    key: { az: 296, el: 13 },
    zenith: '#0b0e2a',
    mid: '#28244f',
    horizon: '#b55a3e',
    glow: ['#ff9a5c', 0.8, 0],
    light: ['#c97a5c', 1.0],
    hemi: ['#6466ae', '#4a2c24', 0.75],
    fog: ['#5a3a4e', 60, 1000],
    stars: 1,
    rings: 1.3,
    lamps: 1,
    env: 1.6,
    bloom: [1.2, 0],
    cloud: [0.18, '#c4604a', '#231b3a'],
    weather: ['fireflies'],
  }),
  night: sky({
    body: { kind: 'moon', az: 40, el: 33 },
    zenith: '#05071a',
    mid: '#0e1232',
    horizon: '#232044',
    glow: ['#dfe6ff', 0.1, 1.1],
    light: ['#a8baff', 1.5],
    hemi: ['#5562b0', '#2a2024', 0.85],
    fog: ['#1a1a36', 60, 1100],
    stars: 1.3,
    rings: 1.5,
    lamps: 1,
    env: 2,
    bloom: [1.27, 0],
    cloud: [0.1, '#3a4270', '#0a0c1c'],
    weather: ['fireflies'],
  }),
  lateNight: sky({
    body: { kind: 'moon', az: 322, el: 15 },
    zenith: '#03040f',
    mid: '#090b22',
    horizon: '#171531',
    glow: ['#c8d2f6', 0.1, 1.0],
    light: ['#98acf4', 1.15],
    hemi: ['#46529c', '#221a1e', 0.7],
    fog: ['#101024', 50, 900],
    stars: 1.5,
    rings: 1.7,
    lamps: 0.9,
    env: 2,
    bloom: [1.33, 0],
    cloud: [0.06, '#2c3258', '#07080f'],
    weather: ['fireflies'],
  }),
  // the seasons: the rains under a full sky of cloud, and a spring morning
  monsoon: sky({
    body: { kind: 'sun', az: 205, el: 52 },
    zenith: '#39424f',
    mid: '#56616e',
    horizon: '#88909a',
    glow: ['#b4bcc8', 0.12, 0],
    light: ['#c4d0dc', 1.0],
    hemi: ['#9aa8b8', '#5c5448', 1.0],
    env: 1.2,
    fog: ['#7a848e', 24, 420],
    rings: 0,
    lamps: 0.75,
    bloom: [0.9, 0],
    cloud: [1, '#8d97a4', '#333b48'],
    wet: 1,
    weather: ['rain'],
  }),
  spring: sky({
    body: { kind: 'sun', az: 110, el: 34 },
    zenith: '#3a80d0',
    mid: '#9ccaf0',
    horizon: '#fbe9c8',
    glow: ['#fff3d6', 0.5, 3],
    light: ['#ffe8c0', 3.0],
    hemi: ['#b0d0f4', '#9c8a58', 0.8],
    fog: ['#f2e2c4', 100, 1600],
    rings: 0.14,
    bloom: [0.5, 0.07],
    cloud: [0.22, '#ffffff', '#b6c2d8'],
    exposure: 0.93,
    weather: ['petals', 'birds'],
  }),
};

export const WEATHER = ['rain', 'petals', 'fireflies', 'birds'];

// A compass bearing and an elevation, as a direction in the courtyard
// (metres, y up, north along -z, east along +x), length 1.
export function direction({ az, el }) {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

// Where a sky's hard light comes from: its sun or moon, or the afterglow.
export const keyOf = (s) => direction(s.key ?? s.body);

// How far along a change of hour is, eased: slow to leave, slow to arrive.
export const ease = (k) => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};

// A star blowing up, in real time and real kilometres: a red supergiant's core collapse (Type II-P,
// the commonest supernova). Pure: no three, no map. The drawing reads it; the design and its
// sources are docs/superpowers/specs/2026-12-17-a-star-blowing-up-design.md.
//
// realAt(shown) / shownAt(real)  the log clock: seconds on screen to seconds since the collapse
// stageAt(real)                  { name, f }: the stage, and how far through it (0 to 1, on its clock)
// lightAt(real)                  { lsun, kelvin, photosphereKm }: the light, and the sphere it leaves
//                                (kelvin and photosphereKm null once the ejecta are see-through)
// frontKm(real)                  the blast wave's radius from the star's centre
// lightKm(real)                  the breakout flash's front (0 before it leaves the surface)
// reaches(au)                    { light, gas }: when each first reaches a world at that orbit
// frontOnMap(km, knots, beyond, neighbourLy)  a real radius on the map: the join, from the system's own
//                                drawn orbits to the law between systems at its nearest neighbour

const DAY = 86_400;
const YEAR = 365.25 * DAY;
const KM_RSUN = 695_700;
const KM_AU = 1.495978707e8;
const KM_LY = 9.4607e12;
const C_KM = 299_792.458;
const LSUN_ERG = 3.828e33;
const SIGMA = 5.670374e-5; // erg / (cm² s K⁴)
const SUN_K = 5772;
const MSUN_G = 1.989e33;
const M_H_G = 1.6735e-24;

const rsun = 800; // a red supergiant (Betelgeuse about 760: Joyce et al. 2020)
const kelvin = 3500;

export const BLAST = Object.freeze({
  star: Object.freeze({ rsun, kelvin, lsun: rsun ** 2 * (kelvin / SUN_K) ** 4 }),
  // The shock crosses the envelope unseen: its radius at about 5,000 km/s.
  breakout: (rsun * KM_RSUN) / 5000,
  ejectaKms: 10_000, // the photosphere's early speed (Faran et al. 2014; Dessart & Hillier 2011)
  energyErg: 1e51,
  ejectaMsun: 10,
  nickelMsun: 0.07,
  ambientPerCm3: 1, // hydrogen atoms a cm³, at a mean mass of 1.4 of hydrogen's
});

const breakoutAt = BLAST.breakout;

// The stages, in seconds since the collapse, and the screen seconds each gets. The first two run on
// a straight clock, the rest on a log clock: each tenfold of real time about the same screen time.
export const STAGES = Object.freeze(
  [
    ['before', 0, breakoutAt, 6, false],
    ['breakout', breakoutAt, breakoutAt + 6 * 3600, 3, false],
    ['fireball', breakoutAt + 6 * 3600, 7 * DAY, 8, true],
    ['plateau', 7 * DAY, 110 * DAY, 10, true],
    ['tail', 110 * DAY, 2 * YEAR, 10, true],
    ['young', 2 * YEAR, 300 * YEAR, 20, true],
    ['old', 300 * YEAR, 15_000 * YEAR, 25, true],
  ].map(([name, from, to, shown, log]) => Object.freeze({ name, from, to, shown, log })),
);

export const SHOWN_SECONDS = STAGES.reduce((sum, s) => sum + s.shown, 0);

const along = (stage, f) =>
  stage.log ? stage.from * (stage.to / stage.from) ** f : stage.from + (stage.to - stage.from) * f;
const through = (stage, t) =>
  stage.log ? Math.log(t / stage.from) / Math.log(stage.to / stage.from) : (t - stage.from) / (stage.to - stage.from);

export function realAt(shown) {
  let start = 0;
  for (const stage of STAGES) {
    if (shown <= start + stage.shown) return along(stage, Math.max(0, shown - start) / stage.shown);
    start += stage.shown;
  }
  return STAGES.at(-1).to;
}

export function shownAt(real) {
  let start = 0;
  for (const stage of STAGES) {
    if (real <= stage.to) return start + stage.shown * Math.max(0, through(stage, Math.max(real, stage.from)));
    start += stage.shown;
  }
  return SHOWN_SECONDS;
}

export function stageAt(real) {
  const stage = STAGES.find((s) => real < s.to) ?? STAGES.at(-1);
  return { name: stage.name, f: Math.min(1, Math.max(0, through(stage, Math.max(real, stage.from)))) };
}

// Cobalt-56's tail, from nickel-56's decay (Nadyozhin 1994, ApJS 92, 527): erg/s, days since the blast.
const radioactive = (days) =>
  BLAST.nickelMsun * (6.45e43 * Math.exp(-days / 8.8) + 1.45e43 * Math.exp(-days / 111.3));

// The light from breakout on: [days after breakout, log10 erg/s, kelvin]. Breakout from the star's
// own radius at about 10^5 K (Goldberg, Jiang & Bildsten 2022; its peak is the hottest and brightest
// moment), cooling to the plateau within a week, the plateau near 6,000 K (Faran et al. 2014), the
// drop onto the cobalt tail (Szalai et al. 2019's SN 2017eaw). Each row's radius by Stefan–Boltzmann
// lies inside the ejecta at 10,000 km/s; the tests hold the plateau's to about 100 AU.
const SEE_THROUGH = 124;
const KNOTS = [
  [0, Math.log10(BLAST.star.lsun * LSUN_ERG), kelvin],
  [0.04, 44.5, 1.1e5],
  [0.25, 43.5, 5.2e4],
  [1, 43.0, 2.9e4],
  [3, 42.6, 1.6e4],
  [6, 42.4, 1.0e4],
  [19, 42.3, 6500],
  [49, 42.25, 5800],
  [99, 42.15, 5500],
  [109, 42.05, 5200],
  [SEE_THROUGH, Math.log10(radioactive(SEE_THROUGH)), 4500],
];
const lx = (days) => Math.log10(days + 0.01);

const sphere = (ergs, k) => Math.sqrt(ergs / (4 * Math.PI * SIGMA * k ** 4)) / 1e5; // km

export function lightAt(real) {
  if (real < breakoutAt) {
    return { lsun: BLAST.star.lsun, kelvin, photosphereKm: rsun * KM_RSUN };
  }
  const days = (real - breakoutAt) / DAY;
  if (days >= SEE_THROUGH) return { lsun: radioactive(days) / LSUN_ERG, kelvin: null, photosphereKm: null };
  let i = 0;
  while (KNOTS[i + 1][0] <= days) i++;
  const [d0, l0, k0] = KNOTS[i];
  const [d1, l1, k1] = KNOTS[i + 1];
  const f = (lx(days) - lx(d0)) / (lx(d1) - lx(d0));
  const ergs = 10 ** (l0 + (l1 - l0) * f);
  const k = 10 ** (Math.log10(k0) + (Math.log10(k1) - Math.log10(k0)) * f);
  return { lsun: ergs / LSUN_ERG, kelvin: k, photosphereKm: sphere(ergs, k) };
}

// The blast wave: free expansion at the ejecta's speed, joined smoothly onto Sedov–Taylor's
// R = 1.15 (E t² / ρ)^(1/5) once it has swept up about its own mass (a few hundred years:
// Reynolds's lecture notes; Truelove & McKee 1999). The radiative stage (past about 20,000 years)
// is past the clock's end.
const RHO = BLAST.ambientPerCm3 * 1.4 * M_H_G;
const sedovKm = (seconds) => (1.15 * ((BLAST.energyErg * seconds ** 2) / RHO) ** 0.2) / 1e5;
const JOIN = 3;

export function frontKm(real) {
  const surface = rsun * KM_RSUN;
  if (real <= breakoutAt) return surface;
  const free = surface + BLAST.ejectaKms * (real - breakoutAt);
  const sedov = sedovKm(real);
  return (free ** -JOIN + sedov ** -JOIN) ** (-1 / JOIN);
}

export const lightKm = (real) => (real < breakoutAt ? 0 : rsun * KM_RSUN + C_KM * (real - breakoutAt));

export function reaches(au) {
  const km = au * KM_AU;
  const surface = rsun * KM_RSUN;
  const light = breakoutAt + Math.max(0, km - surface) / C_KM;
  if (km <= surface) return { light, gas: 0 };
  let lo = breakoutAt;
  let hi = STAGES.at(-1).to;
  if (frontKm(hi) < km) return { light, gas: Infinity };
  for (let n = 0; n < 200 && hi - lo > 1; n++) {
    const mid = (lo + hi) / 2;
    if (frontKm(mid) < km) lo = mid;
    else hi = mid;
  }
  return { light, gas: hi };
}

// The join (agreed 17 December): a real radius on the map. Inside the system it follows the system's own
// drawn orbits (knots: [[au, u], ...] ascending, the star's surface then each world's real orbit and drawn
// orbit), so the gas meets each world when it truly does; at the nearest neighbour star (neighbourLy away)
// it is at the neighbour's drawn distance on the law between systems (beyond(lightYears): sizes.js's
// betweenSystems), and past it keeps to that law. Between the star and the neighbour it is one curve in
// log radius against log drawn radius, monotone cubic (Fritsch and Carlson 1980) through every knot, its
// slope 1 at the star's surface (it is straight from the centre below it) and the law's own at the
// neighbour: it always grows, with no step and no kink, so the log clock never shows it pause.
const hermite = (xs, ys, ms, x) => {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const h = xs[i + 1] - xs[i];
  const t = (x - xs[i]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * ms[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * ms[i + 1];
};

export function frontOnMap(km, knots, beyond, neighbourLy) {
  const au = km / KM_AU;
  const [au0, u0] = knots[0];
  if (au <= au0) return (u0 * au) / au0;
  const auN = (neighbourLy * KM_LY) / KM_AU;
  const uN = beyond(neighbourLy);
  if (!(uN > knots.at(-1)[1]) || !(auN > knots.at(-1)[0])) {
    throw new Error(`the neighbour (${neighbourLy} ly, drawn ${uN}) lies inside its system's own drawn edge`);
  }
  if (au >= auN) return beyond((au * KM_AU) / KM_LY);
  const xs = [...knots.map(([a]) => Math.log(a)), Math.log(auN)];
  const ys = [...knots.map(([, u]) => Math.log(u)), Math.log(uN)];
  const n = xs.length;
  const d = xs.slice(0, -1).map((x, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - x));
  const lawSlope = (Math.log(beyond(neighbourLy * 1.001)) - Math.log(uN)) / Math.log(1.001);
  const ms = xs.map((_, i) => {
    if (i === 0) return Math.min(1, 3 * d[0]);
    if (i === n - 1) return Math.min(lawSlope, 3 * d[n - 2]);
    const h0 = xs[i] - xs[i - 1];
    const h1 = xs[i + 1] - xs[i];
    const w1 = 2 * h1 + h0;
    const w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return Math.exp(hermite(xs, ys, ms, Math.log(au)));
}

export const UNITS = Object.freeze({ DAY, YEAR, KM_RSUN, KM_AU, KM_LY, C_KM, MSUN_G });

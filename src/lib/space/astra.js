// Astra's climate and bulk properties for the same saved row on the map,
// in the orbit worker and on the ground. No scene, sector or sibling lookup.
// The Expanse already picked a family by the star's warmth (starlight.js).
// Condition formation on that family. The flight also accepts old rows
// without orbit, parent mass or even a moon radius. The physical size and
// absorbed flux here are estimates, separate from game distances and the
// collision sphere. A far disc can therefore ask for a look by id alone.
//
// astraOf(row) → a plain profile. The numeric seed is Astra's terrain seed,
// massEarth in Earth masses, radiusKm and scaleHeight in km, gravity in m/s²,
// temperature in K, pressure in bar, air as a fraction of radius, ray as RGB
// optical depths, spin in days, tilt in degrees and tidalHeating in W/m².
// temperatureAt(profile, mu) → surface K by the cosine of the sun's angle
// from the zenith. The sign of mu is kept across the terminator.

const MU = 398600.4418;
const EARTH = 6371;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Astra's two integer hashes. Hash the seed's full decimal spelling so a
// visit carried by JSON and the BigInt in a sector give the same numbers.
// Each aspect has a separate stream, including the shared system age.
function stream(key) {
  let a = 2166136261,
    b = 0x9747b28c;
  for (let i = 0; i < key.length; i++) {
    const n = key.charCodeAt(i);
    a = Math.imul(a ^ n, 16777619);
    b = Math.imul(b + n, 0x5bd1e995) ^ (b >>> 14);
  }
  const delta = (b << 1) | 1;
  return () => {
    a = (a + delta) | 0;
    let x = Math.imul(a ^ (a >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  };
}

// The mass and radius laws of Astra's disc. The families have already
// formed, so draw within their mass bands rather than rolling the type
// again. The lightest moons lose their volatiles readily.
function formation(type, moon, rnd) {
  const giant = type === 'gas' || type === 'ringed';
  const wet = type === 'forest' || type === 'ocean';
  const ice = type === 'ice' || type === 'icy';
  const dry = type === 'desert' || type === 'lava';
  const m = moon ? 0.00012 * 820 ** rnd() : giant ? 7 * 95 ** rnd() : wet ? 0.45 * 12 ** rnd() : 0.065 * 103 ** rnd();
  const er = m < 7 ? m ** 0.275 * (0.92 + rnd() * 0.14) : m < 60 ? 2.32 * (m / 7) ** 0.49 : 8.7 + 3.16 * rnd();
  const k = giant ? (m > 60 ? 3 : 4) : wet ? 1 : ice ? 6 : dry ? 2 : 0;
  return { giant, wet, ice, m, er, k };
}

// Approximate incident energy in Earth fluxes, conditioned on the
// reservoir which survived formation. Giants usually form beyond the
// frost line, with a small population that has migrated inwards.
function stellarFlux(type, giant, wet, ice, rnd) {
  let t;
  if (giant) t = rnd() < 0.13 ? 480 + 1950 * rnd() ** 2 : 42 + 242 * rnd() ** 1.65;
  else if (wet) t = 263 + 36 * rnd();
  else if (ice) t = 34 + 193 * rnd();
  else if (type === 'lava') t = 1200 + 1050 * rnd() ** 1.4;
  else if (type === 'desert') t = 239 + 256 * rnd();
  else t = 80 + 845 * rnd() ** 1.55;
  return (t / 278.33) ** 4;
}

export function astraOf(row) {
  const type = row.type;
  const id = String(row.id).toLowerCase();
  const key = id + '/' + String(row.seed);
  const moon = Boolean(row.parent) || type === 'rocky' || type === 'icy';
  const host = String(row.parent ?? id).toLowerCase();
  const system = row.rogue ? id : host.slice(0, host.lastIndexOf(':'));
  const age = 0.42 + 11.5 * stream(system + '/age')();
  const seed = Math.floor(stream(key + '/elements')() * 524288) / 512;
  const { giant, wet, ice, m, er, k } = formation(type, moon, stream(key + '/formation'));
  const rng = stream(key + '/climate');
  const flux = row.rogue ? 0 : stellarFlux(type, giant, wet, ice, rng);
  const te = 278.33 * flux ** 0.25;
  const r = er * EARTH;
  const g = (MU * m * 1000) / (r * r);
  const escape = Math.sqrt((2 * MU * m) / r);
  const locked = moon || te > 860;
  const spin = moon ? 1.35 + 28 * rng() ** 2 : locked ? 365.25 * flux ** -0.75 : giant ? 0.38 + 0.44 * rng() : 0.54 + 2.8 * rng() ** 2;
  const tilt = locked ? 1.8 * rng() : rng() < 0.035 ? 65 + 25 * rng() : 44 * rng();
  const retains = escape > 3.8 * Math.sqrt(te / 245) && er > 0.31;
  const volatilePressure = te > 215 ? 25 : Math.max(0.000001, 0.069 * (te / 95) ** 7);
  const pressure = giant ? 1 : k === 0 || !retains ? 0 : wet ? 0.63 + 1.23 * rng() : Math.min(volatilePressure, 10 ** (-2.6 + 4 * rng()));
  const albedo = ice ? 0.46 + 0.3 * rng() : wet ? 0.23 + 0.12 * rng() : giant ? 0.24 + 0.29 * rng() : 0.08 + 0.19 * rng();
  const eq = te * (1 - albedo) ** 0.25;
  const greenhouse = giant ? 0 : Math.min(ice ? 37 : 390, 32 * pressure ** 0.45);
  // Kepler substitutes n² for GM/a³ in the synchronous tide equation.
  const n = (2 * Math.PI) / (spin * 86400);
  const e = 0.004 + (moon ? 0.032 : 0.103) * rng() ** 2;
  const tidalHeating = locked ? Math.min(5000, (10.5 * (ice ? 0.001 : 0.003) * n ** 5 * (r * 1000) ** 3 * e ** 2) / (4 * Math.PI * 6.6743e-11)) : 0;
  const radiogenic = giant ? (45 * m ** 0.18) / (1 + age * 0.05) : Math.max(10, (32 * er ** 0.34) / (1 + age * 0.036));
  const internalHeat = (radiogenic ** 4 + tidalHeating / 5.67e-8) ** 0.25;
  const temp = (eq ** 4 + internalHeat ** 4) ** 0.25 + greenhouse;
  const composition = !pressure ? 'Airless' : wet ? 'Nitrogen, oxygen, water vapour' : ice ? 'Nitrogen, methane' : 'Carbon dioxide, nitrogen';
  const geology = giant
    ? 'Cloud deck'
    : tidalHeating > 0.4
      ? ice
        ? 'Cryovolcanism'
        : 'Tidal volcanism'
      : radiogenic > 30
        ? 'Active mantle'
        : radiogenic > 22
          ? 'Cooling crust'
          : 'Ancient crust';
  const ocean = wet ? (type === 'ocean' ? 0.64 + 0.27 * rng() : 0.34 + 0.25 * rng()) : 0;
  const chemistry = wet ? 'Silicates, liquid water' : 'Basalt, silicates';
  const profile = {
    seed,
    k,
    radiusKm: r,
    gravity: g,
    massEarth: m,
    density: (5.513 * m) / er ** 3,
    escape,
    age,
    locked,
    spin,
    tilt,
    flux,
    eq,
    internalHeat,
    tidalHeating,
    greenhouse,
    temp,
    pressure,
    albedo,
    geology,
    composition,
    chemistry,
    ocean,
    ice: ice ? 0.8 + 0.19 * rng() : wet ? clamp((315 - temp) * 0.004, 0.02, 0.29) : 0,
    air: 0,
    ray: [0, 0, 0],
    cloud: wet ? 0.39 + 0.27 * rng() : 0,
    tint: 0x60ade0,
  };
  characterizeWorld(profile, moon, stream(key + '/atmosphere'));
  return profile;
}

export function temperatureAt(a, mu) {
  const moved = a.redistribution + (1 - a.redistribution) * a.storage;
  const flux = moved + 4 * (1 - moved) * clamp(mu, 0, 1);
  return (a.eq ** 4 * flux + a.internalHeat ** 4) ** 0.25 + a.greenhouse;
}

// Astra’s grey atmosphere, with cloud chemistry by condensate band.
const { min, max, sqrt, cbrt } = Math;
const sat = (x) => clamp(x, 0, 1);
function ramp(a, b, x) {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function blend(a, b, t) {
  const channel = (i) => Math.round(((a >> i) & 255) * (1 - t) + ((b >> i) & 255) * t) << i;
  return channel(16) | channel(8) | channel(0);
}

// Approximate clear-column to uniform-temperature transition. The pressure
// and temperature exponents are those of Koll (2022), equation 9, with an
// illustrative grey IR optical depth and order-one heat-engine constant.
// https://arxiv.org/abs/1907.13145
function transport(pressure, eq, opticalDepth) {
  const x = cbrt(opticalDepth * pressure ** 2 * (600 / eq) ** 4);
  return x / (1 + x);
}

// Cloud regimes follow broad condensation ranges. The palette endpoints
// are artistic, not the output of a chemical equilibrium solver.
// https://arxiv.org/abs/astro-ph/9910504
// https://science.nasa.gov/solar-system/why-uranus-and-neptune-are-different-colors/
function giantDeck(o, dust) {
  const T = o.temp;
  if (T < 165) {
    if (o.k === 4 && T < 130) {
      // Methane snow removes haze particles. Use the share of the outgoing
      // flux supplied by internal heat as a proxy for vertical mixing.
      const mixing = ramp(0.16, 0.58, (o.internalHeat / T) ** 4);
      return ['Methane absorption', 'Methane ice', 0x2f74b1, 0xb2ded7, 0.16 + 0.73 * dust * (1 - 0.8 * mixing), 0.11 + 0.11 * mixing];
    }
    return ['Cold ammonia belts', 'Ammonia ice', 0xb88965, 0xe9d4b6, 0.19 + 0.34 * dust, 0.22];
  }
  if (T < 350) return ['Water cloud deck', 'Water ice and droplets', 0x80a5c2, 0xdee7e9, 0.26 + 0.25 * dust, 0.46];
  if (T < 850) return ['Clear upper gas', 'Deep clouds only', 0x24488b, 0x558aab, 0.025 + 0.1 * dust, 0];
  if (T < 1350) return ['Alkali absorption', 'Deep silicates', 0x413c56, 0x9f7865, 0.065 + 0.15 * dust, 0.05];
  if (T < 2050) return ['Mineral cloud deck', 'Silicates and iron', 0x9f756c, 0xe3b49d, 0.21 + 0.34 * dust, 0.32];
  return ['Thermal dissociation', 'Hot clear gas', 0x5c3549, 0xad6246, 0.022 + 0.045 * dust, 0];
}

function characterizeWorld(o, moon, rng) {
  const { pressure: p, temp: T, eq, k, gravity: g } = o;
  const visible = p >= 0.001;
  const giant = k === 3 || k === 4;
  const stellarLock = o.locked && !moon;
  const column = (p * 9.80665) / (g * 1.01325); // hydrostatic gas mass / reference Earth column
  const dust = rng(),
    redox = rng(),
    minerals = rng();
  const dark = 1 - ramp(0.095, 0.26, o.albedo);
  const capture = ramp(0.001, 0.23, column);
  const active = ramp(0.006, 0.7, o.tidalHeating);
  let regime,
    condensate = 'None',
    haze = 0,
    cloud = 0,
    mass = 42;
  let scattering = [0.052, 0.122, 0.296],
    aerosol = [0.088, 0.087, 0.08];
  if (giant) {
    const deck = giantDeck(o, dust);
    regime = deck[0];
    condensate = deck[1];
    haze = deck[4];
    cloud = deck[5];
    const pigment = k === 4 && T < 130 ? haze : dust;
    o.tint = blend(deck[2], deck[3], 0.77 * pigment + 0.23 * ramp(0.24, 0.53, o.albedo));
    o.composition = T > 2050 ? 'Hydrogen, helium, atomic hydrogen' : T > 1000 ? 'Hydrogen, helium, carbon monoxide' : 'Hydrogen, helium, methane';
    o.chemistry = condensate;
    mass = T > 2050 ? 1.65 : o.k === 4 ? 2.55 + 0.75 * redox : 2.3;
    scattering = [0.036, 0.081, 0.182];
    if (k === 4 && T < 130) aerosol = [0.044, 0.103, 0.152];
  } else if (k === 1) {
    // Oxygenation is an assumed history. It is not inferred from the
    // presence of an ocean, and some generated seas have no oxygen.
    const oxygen = o.age > 1.7 && redox > 0.33;
    if (!oxygen) o.composition = 'Nitrogen, carbon dioxide, water vapour';
    regime = stellarLock ? 'Substellar convection' : T < 270 ? 'Glacial ocean' : T > 306 ? 'Warm ocean' : 'Maritime';
    condensate = 'Water and ice';
    mass = oxygen ? 29 : 30 + 7 * dust;
    haze = 0.056 + 0.18 * dust + 0.14 * ramp(297, 345, T);
    cloud = min(0.78, max(0.24, o.cloud + 0.15 * (o.ocean - 0.65) + 0.1 * ramp(288, 327, T) - 0.14 * ramp(281, 249, T)));
  } else if (k === 6) {
    const methane = T >= 65 && T < 127 && visible && redox > 0.27;
    const salts = active > 0.19 || minerals > 0.63;
    const frost = T < 57;
    regime = frost ? 'Volatile frost' : methane ? 'Hydrocarbon haze' : salts ? 'Fractured salty ice' : 'Water ice shell';
    o.chemistry = frost ? 'Nitrogen and methane frost' : salts ? 'Water ice, hydrated salts' : 'Water ice, silicates';
    o.tint = frost ? blend(0xbf9481, 0xe7edf1, minerals) : salts ? blend(0xb88568, 0xf1e3ce, minerals) : blend(0x78b4ce, 0xd9eef5, minerals);
    if (p) {
      o.composition = methane || frost ? 'Nitrogen, methane' : T > 183 ? 'Nitrogen, carbon dioxide' : 'Nitrogen';
      mass = methane ? 27 : T > 183 ? 31 : 28;
      if (methane) {
        condensate = 'Methane';
        haze = (0.58 + 0.4 * dust) * ramp(0.003, 0.049, column);
        cloud = 0.16 + 0.22 * capture;
        aerosol = [0.4, 0.17, 0.032];
        scattering = [0.047, 0.075, 0.117];
      } else if (visible) {
        if (T > 193) {
          condensate = 'Water ice';
          cloud = 0.16 + 0.34 * capture;
        } else if (T < 62) {
          condensate = 'Nitrogen frost';
          cloud = 0.12 + 0.12 * capture;
        }
        haze = (0.06 + 0.24 * dust) * capture;
      }
    }
  } else if (k === 2) {
    const lava = eq > 1100;
    const volcanic = !lava && o.tidalHeating > 0.4;
    const oxide = redox > 0.41;
    regime = lava ? 'Molten crust' : volcanic ? 'Tidal volcanism' : !visible ? 'Exposed silicates' : oxide ? 'Iron oxide dust' : 'Basaltic plains';
    o.tint = lava
      ? blend(0x715040, 0x946655, redox)
      : volcanic
        ? blend(0xc69352, 0xffe48a, minerals)
        : oxide
          ? blend(0xa65535, 0xe0a36d, minerals)
          : blend(0x6d6770, 0xc6b39a, minerals);
    o.chemistry = lava ? 'Silicate melt' : volcanic ? 'Sulfur, basalt' : oxide ? 'Iron oxides, silicates' : 'Basalt, silicates';
    if (visible) {
      if (lava || volcanic) {
        o.composition = 'Carbon dioxide, sulfur dioxide';
        mass = 46;
        haze = (0.12 + 0.26 * dust) * capture;
        aerosol = [0.23, 0.128, 0.073];
      } else {
        mass = 37 + 6 * minerals;
        haze = (0.33 + 0.48 * dust) * ramp(0.0005, 0.018, column);
        aerosol = oxide ? [0.22, 0.097, 0.041] : [0.152, 0.124, 0.103];
      }
      scattering = [0.043, 0.086, 0.175];
    }
  } else {
    const iron = o.density > 6.4;
    regime = iron ? 'Metal-rich regolith' : dark > 0.5 ? 'Basaltic regolith' : 'Silicate highlands';
    o.chemistry = iron ? 'Iron, silicates' : dark > 0.5 ? 'Basalt, silicates' : 'Feldspar, silicates';
    o.tint = blend(iron ? 0xc0a490 : 0xe3d4c0, iron ? 0x786258 : 0x635f62, 0.81 * dark + 0.19 * minerals);
  }
  if (!visible) {
    cloud = 0;
    haze = 0;
    condensate = 'None';
  }
  // Pressure in bar and molar mass in g/mol. Drag uses density in kg/m³
  // and scale height in km. Thin, invisible gases retain physical metadata.
  o.scaleHeight = p ? (8.314 * T) / (mass * g) : 0;
  o.atmosphericDensity = (p * 100 * mass) / (8.314 * T);
  if (visible) {
    o.air = min(giant ? 0.022 : 0.045, max(0.003, (10 * o.scaleHeight) / o.radiusKm));
    // Effective RGB optical depths. Blend a molecular column and a
    // pigment-dependent aerosol component. Saturate very opaque columns
    // for the single scattering renderer, which omits multiple scattering.
    const tau = (1.65 * column) / (0.65 + column);
    o.ray = scattering.map((c, i) => c * tau * (1 - 0.78 * haze) + aerosol[i] * haze);
  }
  o.cloud = cloud;
  const opacity = (k === 1 ? 1.22 : k === 6 ? 0.23 : 0.82) * column;
  const redistribution = giant ? 0.85 : eq === 0 ? 0 : transport(p, o.eq, opacity);
  const jet = 0.5 + 0.95 * sat(0.37 * sqrt(T / 320) + 0.16 * sqrt(1 / o.spin) + 0.17 * stellarLock + 0.29 * dust - 0.15 * haze);
  // A small fraction of the flux is stored in shallow regolith through
  // the night. Synchronous moons still move around their star each day.
  const storage = stellarLock ? 0 : min(0.38, (k === 6 ? 0.195 : 0.087) / sqrt(o.spin));
  Object.assign(o, { regime, condensate, haze, column, jet, stellarLock, redistribution, storage, molarMass: mass });
}

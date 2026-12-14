// Astra's terrainHeight and mountainRange, scaled to flight metres. A fold runs along
// one bent axis. Spurs crossing it obliquely separate the tributaries, so
// their heads notch the same divide that feeds the beds below.
//
// astraGroundOf(spec, shore) → (dir, weights, marks?, island?) → elevation in metres
// reliefOf(spec, shore) → (dir, height, weights, marks?) → change
// in metres. The chart, the orbit map and collision all ask the same field.
import { seeded } from '../../seeded.js';
import { cells3For, noise3For } from './fnl.js';
import { drainageOf } from './drainage.js';
import { FIB_512 } from './characters.js';
import { volcanicHeight } from './astraVolcano.js';
import { plateGeology } from './astraTectonics.js';

const { abs, min, max } = Math;
const smooth = (lo, hi, x) => {
  const t = min(1, max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// A range can cross a biome boundary. Its height and the depth of its
// channels follow the blended weights, without moving the climate patches.
const UPLIFT = {
  range: 1.65, peaks: 1.6, highlands: 1.45, volcano: 1.4, volcanoes: 1.4, seracs: 1.25,
  badlands: 1.1, scarred: 1.1, rivers: 0.25, swamp: 0.15, lakes: 0.15, flats: 0.18,
  dunesea: 0.2, drifts: 0.22, chott: 0.1, valley: 0.35, shoals: 0.1,
};

// The warped continental shelf is measured over the sphere once. Its sea
// quantile follows the saved world's water fraction. Dry basins stay open.
export function astraGroundOf(spec, shore, climateAt) {
  const { astra, character, biomes, round, water } = spec;
  const seed = Math.round(astra.seed * 512);
  const n = noise3For(seed ^ 0x71ab3, { type: 'value', frequency: 1, fractal: 'none' });
  const s = ((astra.seed * 35 / 2048) % 1) * 13;
  const scale = character.scale ?? 1;
  const size = (character.kind === 'archipelago' ? 1.45 : 1) / scale;
  const shelf = ([x, y, z]) => {
    x *= size;
    y *= size;
    z *= size;
    const a = x + 0.05 * n(8.7 * x + s, 8.7 * y - s, 8.7 * z + 2 * s);
    const b = y + 0.051 * n(5.2 * x + s, 5.2 * y - s, 5.2 * z + 2 * s);
    const c = z + 0.039 * n(11.9 * x + s, 11.9 * y - s, 11.9 * z + 2 * s);
    return n(3.1 * x + s, 3.1 * y - s, 3.1 * z + 2 * s)
      + 0.46 * n(7.4 * a + s, 7.4 * b - s, 7.4 * c + 2 * s)
      + 0.23 * n(16.2 * c + s, 16.2 * a - s, 16.2 * b + 2 * s)
      + 0.121 * n(41.9 * b + s, 41.9 * c - s, 41.9 * a + 2 * s)
      + 0.065 * n(116 * a + s, 116 * b - s, 116 * c + 2 * s);
  };
  const survey = water && FIB_512.map(shelf);
  const levels = water && survey.slice().sort((a, b) => a - b);
  const datum = water ? levels[min(511, Math.floor(character.sea * 512))] : -0.34;
  const rivers = water && astra.k === 1 && astra.air > 0 && water.kind !== 'lava'
    ? drainageOf(survey.map(h => h - datum), round.radius, astra.seed, climateAt) : null;
  const unit = round.radius / (720 * scale);
  const relief = reliefOf(spec, shore);
  const peaks = character.peaks;
  const vertical = 385 + 0.62 * peaks;
  const crater = character.kind === 'craters' && cells3For(seed + 83, { frequency: unit * 0.32 });
  const terraces = character.kind === 'mesas' || character.kind === 'plateaus';
  // The outcrop width and the amount of loose material belong to the
  // world. Reuse its actual terrain samples so the markings follow relief
  // without another noise field or a displacement of the contact surface.
  const minerals = seeded(spec.seed ^ 0x53a7ce91);
  const width = .07 + .13 * minerals();
  const deposit = .45 + .5 * minerals();
  const mesas = character.kind === 'mesas';
  const dunes = character.kind === 'dunes';
  const ventScale = Math.min(.024, 1200 / round.radius);
  const ventMetres = ventScale * round.radius;
  const faults = plateGeology(spec);
  function withPlates(dir, h, marks) {
    if (!faults) return h;
    let uplift = faults.offset(dir);
    if (water) {
      const above = h - water.level;
      // Let seafloor ridges approach the surface on the shelf without
      // erasing a coast. On dry land the faults lift and cut the ranges.
      if (above < 0) return h + smooth(6, 160, -above) * Math.min(-above * .74, .62 * uplift);
      uplift *= smooth(shore, shore + 138, above);
      uplift = max(-.6 * above, uplift);
    }
    if (marks && uplift > 0) marks.rock = max(marks.rock, smooth(24, 130, uplift));
    return h + uplift;
  }
  function withVents(dir, h, marks) {
    if (water?.kind !== 'lava') return h;
    const delta = volcanicHeight(dir, astra.seed, n, ventScale, (h - water.level) / ventMetres);
    if (marks && delta > 0) marks.rock = max(marks.rock, min(1, delta * 5));
    return h + ventMetres * delta;
  }

  return (dir, weights, marks, island = 0) => {
    const q = shelf(dir) - datum + 0.52 * island;
    if (water && q <= 0) {
      const bed = withVents(dir, withPlates(dir, water.level + q * 250, marks), marks);
      return rivers ? water.level + rivers(dir, bed - water.level, marks) : bed;
    }
    const [x, y, z] = dir;
    const belt = max(0, 1 - 3 * abs(n(6.3 * x + s, 6.3 * y - s, 6.3 * z + 2 * s)));
    const high = min(0.78, q * (0.25 + 0.73 * belt));
    const u = x * unit, v = y * unit, w = z * unit;
    const ridge = 0.45 - abs(n(0.24 * u + s, 0.24 * v - s, 0.24 * w + 2 * s)
      + 0.33 * n(0.61 * u + s, 0.61 * v - s, 0.61 * w + 2 * s));
    const folded = 0.36 - abs(n(0.85 * u + s, 0.85 * v - s, 0.85 * w + 2 * s)
      + 0.36 * n(2.7 * u + s, 2.7 * v - s, 2.7 * w + 2 * s));
    let base = 0, rough = 0;
    for (let i = 0; i < weights.length; i++) {
      base += biomes[i].base * weights[i];
      rough += biomes[i].rough * weights[i];
    }
    const rugged = smooth(0, 0.22, high);
    const ranges = smooth(0.105, 0.47, high) * (0.242 * ridge + 0.162 * folded);
    let metres = base + vertical * (ranges + (0.062 + 0.06 * rough) * ridge + 0.041 * folded);
    // Smaller worlds keep the geography of their family. A raised impact
    // rim, a cap of hard strata or a dune train sits on the same shelf.
    if (crater) {
      const r = crater(x, y, z) / 0.49;
      const rim = (r - 1) / 0.16;
      metres += peaks * (smooth(0.16, 1.03, r) - 1 + 0.32 * Math.exp(-rim * rim) + 0.24 * Math.exp(-29 * r * r));
      if (marks) {
        // Impact debris inside the bowl, a broken apron beyond the rim.
        marks.rock = (1 - smooth(0, 0.28, abs(r - 1))) * rugged;
        marks.sed = deposit * (1 - smooth(.52, .84, r)
          + smooth(1, 1.2, r) * (1 - smooth(1.2, 1.5 + width + .3 * max(-.6, folded), r)));
      }
    } else if (terraces) {
      const layer = high * 9 + 0.13 * folded;
      const f = layer - Math.floor(layer);
      metres += peaks * 0.28 * (smooth(0.4, 0.54, f) - f);
      if (marks) {
        // Mesas expose a hard cap above the step. Plateaus show a band
        // through the scarp itself. Fines settle at the foot of both.
        marks.rock = rugged * (1 - smooth(.02, width, abs(f - (mesas ? .64 : .47))));
        marks.sed = deposit * rugged * (1 - smooth(0, .23, abs(f - .28)));
      }
    } else if (dunes) {
      const t = 2.4 * u + 1.1 * w + folded;
      const f = t - Math.floor(t);
      metres += peaks * min(f / 0.8, (1 - f) / 0.2);
      if (marks) {
        // Fines on the steep lee face, scoured rock in the trough.
        marks.sed = deposit * (1 - smooth(.04, .16, abs(f - .84)));
        marks.rock = .52 * (1 - smooth(0, width, min(f, 1 - f)));
      }
    } else if (marks) {
      // Broken mineral seams across the range. Ice buries all but the
      // highest ribs. On wetter shelves, fines trace the low country.
      const crest = smooth(.45 - width * 2, .45, ridge);
      const exposure = astra.k === 6 ? smooth(.18, .52, high) : rugged;
      marks.rock = exposure * crest * smooth(-.34, .27, folded);
      marks.sed = deposit * (1 - rugged) * smooth(.025, .08, high);
    }
    // Keep the shelf's coastline fixed. Shore shaping and altitude limits
    // are applied once by the caller, after the full displacement.
    const h = water ? water.level + max(high * 85, high * vertical + rugged * metres)
      : high * vertical + metres;
    const bed = withVents(dir, withPlates(dir, h + relief(dir, h, weights, marks), marks), marks);
    return rivers ? water.level + rivers(dir, bed - water.level, marks) : bed;
  };
}

export function reliefOf({ astra, character, biomes, round, water }, shore = 36) {
  const seed = Math.round(astra.seed * 512);
  const noise = noise3For(seed, { type: 'value', frequency: 1, fractal: 'none' });
  const s = ((astra.seed * 35 / 2048) % 1) * 13;
  const scale = round.radius / (670 * (character.scale ?? 1));
  const gravity = min(1.18, max(0.76, (9.81 / (astra.gravity ?? 9.81)) ** 0.22));
  const active = astra.tidalHeating > 0.4 ? 1.18 : astra.geology === 'Ancient crust' ? 0.82 : 1;
  const amplitude = (195 + 0.53 * character.peaks) * gravity * active;
  const cold = astra.k === 6;
  const wet = astra.k === 1;
  // Geologic wear follows the mean climate. Flight weather changes surface
  // deposits only, keeping collision and the orbital bake deterministic.
  const season = 7 + 16 * Math.sin((astra.tilt ?? 0) * Math.PI / 180);
  const vapour = wet && astra.air > 0 ? min(1, .5 + (astra.cloud ?? 0)) : 0;
  const soil = biomes.map(b => b.at?.[1] ?? .5);
  const canyon = character.kind === 'canyons';
  const uplift = biomes.map((b) => UPLIFT[b.id] ?? min(1.2, 0.28 + 0.42 * b.rough));
  const drainage = biomes.map((b) => b.id === 'rivers' ? 1 : b.id === 'valley' || b.id === 'glacier' ? 0.65 : 0);

  return (dir, h, weights, marks = null) => {
    const height = h - (water?.level ?? 0);
    if (water && height <= shore) return 0;
    const land = water ? smooth(shore, shore + 135, height) : smooth(-135, 105, height);
    if (!land) return 0;
    let lift = 0, flow = 0, moisture = 0;
    for (let i = 0; i < weights.length; i++) {
      lift += weights[i] * uplift[i];
      flow += weights[i] * drainage[i];
      moisture += weights[i] * soil[i];
    }

    // Rotate in body space, then warp by a broad bend and a shorter fault.
    // The narrow face detail stays tied to the crest at every map scale.
    const x = dir[0] * scale, y = dir[1] * scale, z = dir[2] * scale;
    const a = 0.8 * x - 0.6 * z, b = 0.36 * x + 0.8 * y + 0.48 * z, c = 0.48 * x - 0.6 * y + 0.64 * z;
    const bend = noise(0.049 * a + s, 0.049 * b - s, 0.049 * c + 2 * s);
    const fault = noise(0.126 * a + 2 * s, 0.126 * b + s, 0.126 * c - s);
    const u = a + 0.92 * bend + 0.24 * fault, v = b - 0.73 * bend + 0.37 * fault, w = c + 0.72 * fault + 0.23 * bend;
    const axis = noise(0.22 * u + s, 0.068 * v - s, 0.159 * w + 2 * s);
    const cross = noise(0.24 * v + 2 * s, 0.36 * w + s, 0.206 * u - s);
    const corr = noise(0.88 * u + s, 0.62 * v - s, 0.76 * w + 2 * s);
    const seam = axis + 0.211 * fault + 0.082 * corr;
    const flank = abs(seam) * 2.28;
    const spine = max(0, 1 - flank);
    const spur = abs(cross + 0.41 * seam + 0.18 * corr);
    const saddle = smooth(0.03, 0.43, spur);
    const head = spine * spine * (0.32 + 0.19 * saddle + 0.048 * fault);
    const buttress = max(0, 1 - 3.4 * abs(spur - 0.39)) * (0.055 + 0.13 * spine);
    const chip = noise(2.9 * w + s, 3.8 * u - s, 2.23 * v + 2 * s);
    const rib = max(0, 1 - abs(corr + 0.24 * chip + 0.32 * seam));
    const cleft = abs(noise(8.2 * u + s, 6.7 * v - s, 9.1 * w + 2 * s) + 0.31 * chip);
    const face = (0.026 + 0.09 * spine) * (rib * rib - 0.43) + (0.39 - cleft) * 0.017;

    // Broad ice troughs, narrow incised beds on wet ground and shallower
    // dry gullies. The channel follows the spur all the way to the saddle.
    const ice = cold ? 1 : wet ? smooth(0.48, 0.92, height / 1150 + 0.36 * abs(dir[1])) : 0;
    const foot = smooth(0.09, 0.61, flank);
    const valley = foot * (1 - smooth(0.062 + 0.086 * ice, 0.45, spur));
    const channel = valley * (1 - smooth(0.014, 0.105 + 0.06 * ice, spur));
    const gorge = canyon ? foot * (1 - smooth(0.07, 0.15, spur)) : 0;
    // Repeated freezing of trapped water widens joints at the snow line.
    // Warm rain undercuts exposed shelves and washes fines into the valley.
    const annual = (astra.temp ?? 273) - 273.15 + 14.8 - 44.4 * dir[1] ** 2 - .0063 * height;
    const available = vapour * min(1, moisture + .4 * flow);
    const frost = available * (1 - smooth(0, season, abs(annual)));
    const wash = available * smooth(-8, 8, annual);
    const debris = frost * smooth(.17, .65, abs(chip)) * (1 - spine);
    const cut = .086 * wash * channel + .057 * frost * spine * cleft + valley * (0.082 + 0.055 * ice) + channel * (wet ? 0.074 : 0.027) + 0.28 * gorge;
    if (marks) {
      const bed = land * min(1, valley * 0.42 + channel * 0.71 + flow * valley + debris * .38 + wash * channel);
      const exposed = land * min(1, lift * (spine * 1.35 + buttress * 3.6));
      marks.rock = max(marks.rock, exposed) * (1 - bed);
      marks.sed = max(marks.sed * (1 - exposed), bed);
    }
    // Bedrock fractures follow the range. The steep uphill side breaks
    // across the grain in short facets, with looser talus on the lee side.
    // Use body coordinates even in fine leaves so the chart and the ship
    // agree after a rebase. Ice, dune fields and silty beds bury the ledges.
    const bedrock = min(1, lift * (.42 + .82 * spine + .44 * rib)) * (1 - .87 * valley) * (1 - .58 * ice);
    const faultLine = noise(12.6 * u + s, 7.3 * v - s, 14.7 * w + .36 * chip);
    const joint = noise(25.1 * w - s, 18.3 * u + s, 33.7 * v + .47 * faultLine);
    const ledge = smooth(-.14, .08, faultLine + .17 * joint + .29 * chip) - .5;
    const crag = bedrock * gravity * (1 + .42 * frost - .28 * wash) * (4.7 * ledge + 4.2 * faultLine + 1.55 * joint + 1.4 * (abs(joint) - .36));
    const delta = crag + amplitude * (lift * (head + buttress + face - 0.022 - cut) - flow * (0.15 * valley + 0.14 * channel));
    return land * (water ? max(-0.78 * (height - shore), delta) : delta);
  };
}

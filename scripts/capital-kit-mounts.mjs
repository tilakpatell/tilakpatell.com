// Where the site's gun kit (public/models/gen3d/gun-kit-*.glb) stands on each capital ship whose own model
// names no gun: for each spot of the kind's plan, a ray straight down onto the model's own hull finds the
// plating, so a gun sits on the ship and never in the air. Read from the files alone, no render, and
// carried into the fight's frame (bow −z, one long, its box's middle at the origin, as
// src/components/galaxy/capitalFoes.js's loadFoe fits a model). Writes
// src/components/galaxy/capitalKitMounts.js.
//
//   node scripts/capital-kit-mounts.mjs [--kinds moncal,…] [--print]
//
// The plan (how many of each gun, how big): the gun brief on issue #2900, as `PLAN` below. Heavy guns stand
// in pairs on the flanks of the middle of the hull, point defence spread from bow to stern on alternate
// sides, ion guns on the spine aft. A spot whose ray meets nothing is tried halfway in, then on the spine.
import { writeFile } from 'node:fs/promises';
import { trianglesOf } from './capital/hullMesh.mjs';
import { fieldOf, findPlace, KIT_KIND, passes, TALL, topAt as plating } from './capital/places.mjs';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];

// kind: [metres, heavy, heavy width m, pd, pd width m, ion, ion width m, heavy file, nose] (nose: models.js's MODELS)
const PLAN = {
  moncal: [1200, 6, 20, 8, 5, 2, 14, 'heavy-twin', 0],
  providence: [1088, 6, 18, 8, 5, 2, 13, 'heavy-twin-sep', 0],
  munificent: [825, 4, 15, 6, 4, 2, 11, 'heavy-twin-sep', 0],
  acclamator: [752, 4, 14, 6, 4, 0, 0, 'heavy-twin', 0],
  interdictor: [600, 4, 11, 6, 3.5, 0, 0, 'heavy-twin', 0],
  lightcruiser: [325, 2, 7, 4, 3, 0, 0, 'heavy-twin', -Math.PI / 2],
  hammerhead: [315, 2, 7, 4, 3, 0, 0, 'heavy-twin', Math.PI / 2],
  nebulon: [300, 2, 6, 4, 3, 0, 0, 'heavy-twin', Math.PI], // (its file's bow to -z: models.js; the mounts written before 2026-12-19 were turned with it)
  corvette: [150, 1, 4, 2, 2.5, 0, 0, 'heavy-twin', 0],
  gozanti: [63.8, 0, 0, 2, 2, 0, 0, 'heavy-twin', 0],
};
const KINDS = String(args.kinds ?? Object.keys(PLAN).join(',')).split(',');
const r4 = (v) => Math.round(v * 1e4) / 1e4;

// the highest plating straight under (x, z), or null
function topAt({ V, T }, x, z) {
  let best = null;
  for (const [i, j, k] of T) {
    const a = V[i], b = V[j], c = V[k];
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-14) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    const w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    const y = u * a[1] + v * b[1] + w * c[1];
    if (best === null || y > best) best = y;
  }
  return best;
}

// the hull's half-width at z (its vertices within a slab of the length)
function halfWidth({ V }, z, slab = 0.02) {
  let w = 0;
  for (const p of V) if (Math.abs(p[2] - z) < slab) w = Math.max(w, Math.abs(p[0]));
  return w;
}

function stand(mesh, x, z) {
  for (const k of [1, 0.5, 0]) {
    const y = topAt(mesh, x * k, z);
    if (y !== null) return [r4(x * k), r4(y), r4(z)];
  }
  return null;
}

const spread = (n, a, b) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));

// Every place moved, where it fails, to the nearest place within REACH that has a level footprint and a clear arc
// (./capital/places.mjs, the capital ships manager's two tests, #3001 7799913474), keeping the plan's intent and each
// gun's number (the fight keys a gun's health on it): a heavy pair on a hull the same on both sides stays a mirrored
// pair, at whichever of the two passing places is nearer its own; a place none is found for is left where the plan put
// it, and listed (UNPLACED), not forced.
const REACH = 0.08; // a share of the ship's length
const UNPLACED = {};
const mirror = (mesh, [x, , z]) => {
  const y = plating(mesh, -x, z);
  return y === null ? null : [r4(-x), r4(y), r4(z)];
};
// A gun with no good place within REACH is moved before it is removed (the capital ships manager's ruling 3, #3001
// 7801614720): the whole section of hull its battery stands on is searched, on the same side, nearest its own place
// first, in steps of half its width. The section: the length the plan spreads its battery over, REACH beyond each end,
// and across, its own side of the centreline (a spine gun: the middle half of the hull's width).
function inSection(mesh, m, ok) {
  const [lo, hi] = m.band;
  const step = m.size / 2;
  const tries = [];
  for (let z = lo - REACH; z <= hi + REACH; z += step) {
    const w = halfWidth(mesh, z);
    const [x0, x1] = m.at[0] === 0 || Math.abs(m.at[0]) < 1e-6 ? [-0.25 * w, 0.25 * w] : m.at[0] < 0 ? [-w, -step] : [step, w];
    for (let x = x0; x <= x1; x += step) tries.push([x, z, Math.hypot(x - m.at[0], z - m.at[2])]);
  }
  tries.sort((a, b) => a[2] - b[2]);
  for (const [x, z] of tries) {
    const y = plating(mesh, x, z);
    if (y === null) continue;
    const at = [r4(x), r4(y), r4(z)];
    if (ok(m, at)) return at;
  }
  return null;
}

// No two guns share plating: a place keeps a gun's round base off every gun already placed, by its number (a gun's base is
// its width across, so two stand at least the sum of their half widths apart, across the deck).
const apart = (a, b, at, bt) => Math.hypot(at[0] - bt[0], at[2] - bt[2]) >= (a.size + b.size) / 2;

function settle(mesh, mounts, kind) {
  const placed = [];
  const free = (m, at) => mounts.every((o, j) => o === m || !placed[j] || apart(m, o, at, placed[j]));
  const ok = (m, at) => at && free(m, at) && passes(mesh, at, m.size, KIT_KIND[m.gun], TALL[m.gun] * m.size);
  const find = (m) => {
    if (ok(m, m.at)) return m.at;
    const at = findPlace(mesh, m.at, m.size, (p) => fieldOf(KIT_KIND[m.gun], p), REACH, TALL[m.gun] * m.size, (p) => free(m, p)) ?? inSection(mesh, m, ok);
    if (!at) return null;
    // (the place as the file will hold it, checked again: a footprint on an edge can turn on its last digit)
    const held = at.map(r4);
    return ok(m, held) ? held : at.map((v) => Math.round(v * 1e6) / 1e6);
  };
  mounts.forEach((m, i) => (placed[i] = find(m)));
  for (const [a, b] of mounts.map((m, i) => i).filter((i) => mounts[i].pair !== null && mounts[i + 1]?.pair === mounts[i].pair).map((i) => [i, i + 1])) {
    const near = (i) => (placed[i] ? Math.hypot(placed[i][0] - mounts[i].at[0], placed[i][2] - mounts[i].at[2]) : Infinity);
    const lead = near(a) <= near(b) ? a : b, other = lead === a ? b : a;
    const twin = placed[lead] && mirror(mesh, placed[lead]);
    const was = placed[other];
    placed[other] = null; // (its own place does not stand in its twin's way)
    placed[other] = twin && ok(mounts[other], twin) ? twin : was;
  }
  return mounts.map((m, i) => {
    if (!placed[i]) (UNPLACED[kind] ??= []).push(i);
    return { at: placed[i] ?? m.at, gun: m.gun, size: m.size };
  });
}

const out = {};
for (const kind of KINDS) {
  const [metres, heavy, hw, pd, pw, ion, iw, file, nose] = PLAN[kind];
  const mesh = await trianglesOf(kind, nose, { instances: true });
  const mounts = [];
  const add = (at, gun, width, band, pair = null) => at && mounts.push({ at, gun, size: r4(width / metres), band, pair });
  // heavy guns in pairs on the flanks of the hull's middle (a lone one on the spine)
  const pairs = Math.ceil(heavy / 2);
  spread(pairs, -0.2, 0.25).forEach((z, i) => {
    const w = halfWidth(mesh, z);
    if (heavy === 1) return add(stand(mesh, 0, z), file, hw, [-0.2, 0.25]);
    add(stand(mesh, -0.5 * w, z), file, hw, [-0.2, 0.25], i);
    if (i * 2 + 1 < heavy) add(stand(mesh, 0.5 * w, z), file, hw, [-0.2, 0.25], i);
  });
  // point defence from bow to stern, on alternate sides
  spread(pd, -0.38, 0.38).forEach((z, i) => add(stand(mesh, (i % 2 ? 1 : -1) * 0.75 * halfWidth(mesh, z), z), 'point-defence', pw, [-0.38, 0.38]));
  // ion guns on the spine aft
  spread(ion, 0.15, 0.3).forEach((z) => add(stand(mesh, 0, z), 'ion-cannon', iw, [0.15, 0.3]));
  out[kind] = settle(mesh, mounts, kind);
  if (args.print) console.log(kind, mounts.length, 'mounts');
}

const body = `// Where the site's gun kit stands on each capital ship whose own model names no gun, in the fight's frame
// (bow −z, one long, the box's middle at the origin): written by scripts/capital-kit-mounts.mjs from the
// models' own files. Do not edit by hand.
//
//   KIT_MOUNTS: { [kind]: [{ at: [x, y, z], gun: 'heavy-twin' | 'heavy-twin-sep' | 'point-defence' | 'ion-cannon', size }] }
//     size: the gun's width as a share of the ship's length
//   UNPLACED: { [kind]: [index] } the places no level, clear place was found for within reach: left where the plan
//     put them

export const KIT_MOUNTS = Object.freeze({
${Object.entries(out).map(([k, m]) => `  ${k}: [\n${m.map((g) => `    { at: [${g.at.join(', ')}], gun: '${g.gun}', size: ${g.size} },`).join('\n')}\n  ],`).join('\n')}
});

export const UNPLACED = Object.freeze(${JSON.stringify(UNPLACED)});
`;
await writeFile(new URL('../src/components/galaxy/capitalKitMounts.js', import.meta.url), body);
console.log('wrote src/components/galaxy/capitalKitMounts.js:', Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '));

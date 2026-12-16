// Bakes a hero rock (the design:
// docs/superpowers/specs/2026-12-14-asteroids-design.md, part 1): a measured
// shape model becomes one rock on a ladder of GLBs, 150,000 triangles down to
// 250, each with its own normal, occlusion and height maps baked from the
// full measured surface. On the processor only: no GPU, no Blender.
//
//   node scripts/asteroid-bake.mjs <id> [--setup] [--fetch] [--small]
//        [--dir <folder>] [--assemble-only] [--ao-samples 128] [--quality 90]
//
// Two halves. scripts/asteroid-bake/bake.py (a private venv: spiceypy,
// fast-simplification, xatlas, embreex) reads the SPICE kernel, cuts and
// unwraps the two levels that own a UV layout and casts every ray. This file
// checks the venv and the source, cuts the cheaper levels from the
// 30,000-triangle one with meshoptimizer (so they keep its UVs), packs each
// level into a GLB (WebP pictures, meshopt compression) and writes the
// rock's record, public/models/universe/rocks/<id>.json.
//
// A rock can also be generated (ROCKS, kind: 'generated'): rockPlan() draws
// every seeded choice here, `bake.py generate` makes the mesh from the plan,
// and the rest runs as for a measured one.
//
// Nothing is fetched unless --fetch is given, and nothing is installed unless
// --setup is: without them a missing piece prints the command that makes it.
// --small bakes the 12.6 m model instead, in two minutes, and leaves its GLBs in
// the work folder: it is for trying a change, never for the site.
// scripts/asteroid-bake/README.md has the tools, the licences and the credit.

import { Document, Logger, NodeIO, TextureInfo } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(HERE, 'asteroid-bake', 'bake.py');
export const OUT = 'public/models/universe/rocks';

// the worker's tools, pinned: another version of the cut or the unwrap is
// another mesh, and the same inputs must give the same files
export const REQUIREMENTS = ['spiceypy==8.4.0', 'numpy==2.5.5', 'scipy==1.18.1', 'fast-simplification==0.2.0', 'xatlas==0.0.11', 'embreex==4.4.0.post1', 'pillow==13.0.0'];
const MODULES = 'spiceypy, numpy, scipy, fast_simplification, xatlas, embreex, PIL';

// --- a generated rock: every seeded choice, drawn here ----------------------------

// bake.py's generator changes shape: a new number here, and every generated
// rock is a new rock
export const GENERATOR_VERSION = 2;

// What a generated rock is made with. Sizes are in mean radii. Where a
// number is measured, the README says by whom.
export const GENERATED = {
  // 20 f^2 triangles: 2,949,120, about what Bennu's measured model has
  frequency: 384,
  // a fragment's proportions, a : b : c near 2 : 1.4 : 1
  middleToLong: [0.6, 0.85],
  shortToMiddle: [0.6, 0.9],
  // the planes where pieces broke off: how many, how deep each cuts (the
  // plane's distance from the centre, of the ball's radius), how worn the
  // edge between two is (higher is sharper)
  facets: [3, 6],
  facetDistance: [0.5, 0.8],
  facetSharpness: 24,
  hollows: [1, 2],
  hollowRadius: [0.5, 0.8],
  hollowDepth: [0.08, 0.16],
  // plain noise on the body (ridged noise this large draws contour lines on
  // a facet): its first frequency (cycles a mean radius), its first swing
  // either side, each octave half the last
  noise: { kind: 'fbm', frequency: 1, amplitude: 0.085, octaves: 5 },
  craters: 220,
  craterIndex: 2.5,
  craterDiameter: [0.02, 0.45],
  craterDepth: [0.12, 0.15],
  craterRim: 0.04,
  // a crater smaller than `below` is at least `age` worn at the smallest,
  // less as it nears `below`: fresh small bowls read as the holes of pumice
  craterWear: { below: 0.12, age: 0.9 },
  // 32,000 blocks of 1 % to 8 % of the radius: a rubble skin over the body,
  // as Itokawa's and Bennu's are, and not clay
  boulders: 32000,
  boulderIndex: 2.7,
  boulderDiameter: [0.01, 0.08],
  // one block a tenth of the body across, as Itokawa and Bennu each have
  largestBoulder: 0.2,
  boulderAspect: [0.55, 0.85],
  boulderHeight: [0.5, 0.95],
  boulderPatches: [3, 5],
  // how likely a block is kept between the patches: the smooth seas between
  // them, as Itokawa's Muses Sea is
  boulderSparse: 0.12,
  // the grain, down to the mesh's own triangles
  fine: { frequency: 12, amplitude: 0.004, octaves: 4 },
};

/** A seeded stream of numbers from 0 to 1 (mulberry32). `label` gives each
 * part of a plan its own stream, so one more crater does not move a boulder. */
export function stream(seed, label = '') {
  let state = seed >>> 0;
  for (const letter of label) state = Math.imul(state ^ letter.charCodeAt(0), 0x9e3779b1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` sizes from the cumulative law N(>D) ∝ D^-index between `low` and
 * `high`, largest first. One size is drawn from each equal share of the law
 * rather than all from the whole of it, so a rock always has its few large
 * craters and never, by a bad draw, none. */
export function powerLawSizes(count, low, high, index, random) {
  const floor = (low / high) ** index;
  const sizes = Array.from({ length: count }, (_, i) => low * (1 - ((i + random()) / count) * (1 - floor)) ** (-1 / index));
  return sizes.sort((a, b) => b - a);
}

const between = ([low, high], random) => low + (high - low) * random();
const whole = ([low, high], random) => low + Math.floor(random() * (high - low + 1));
// a ratio near the middle of its range more often than at an end (two draws, averaged)
const typical = ([low, high], random) => low + (high - low) * (random() + random()) / 2;
const direction = (random) => {
  const z = 2 * random() - 1;
  const around = 2 * Math.PI * random();
  const flat = Math.sqrt(1 - z * z);
  return [flat * Math.cos(around), flat * Math.sin(around), z];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tidy = (value) => (Array.isArray(value) ? value.map(tidy) : Number(value.toFixed(6)));

/** The plan of a generated rock: every choice the seed makes, as plain
 * numbers for `bake.py generate` to carry out. The same seed and parameters
 * are the same plan. */
export function rockPlan(seed, parameters = GENERATED, meanRadiusM = 1) {
  const p = parameters;
  let random = stream(seed, 'body');
  const middle = typical(p.middleToLong, random);
  const short = middle * typical(p.shortToMiddle, random);
  // the facets face well apart, or two of them are one facet
  const facets = [];
  const wanted = whole(p.facets, random);
  for (let tries = 0; facets.length < wanted && tries < 200; tries++) {
    const normal = direction(random);
    if (facets.every((facet) => dot(facet.normal, normal) < 0.4)) facets.push({ normal: tidy(normal), distance: tidy(between(p.facetDistance, random)) });
  }
  const hollows = Array.from({ length: whole(p.hollows, random) }, () => ({ centre: tidy(direction(random)), radius: tidy(between(p.hollowRadius, random)), depth: tidy(between(p.hollowDepth, random)) }));
  const octaves = ({ frequency, amplitude, octaves: count }) => Array.from({ length: count }, (_, i) => [frequency * 2 ** i, tidy(amplitude / 2 ** i)]);

  random = stream(seed, 'craters');
  const craters = powerLawSizes(p.craters, p.craterDiameter[0], p.craterDiameter[1], p.craterIndex, random).map((diameter) => ({
    centre: tidy(direction(random)),
    diameter: tidy(diameter),
    // depth and rim height, of the diameter
    depth: tidy(between(p.craterDepth, random)),
    rim: p.craterRim,
    // 0 fresh, 1 worn almost away; a small crater is never fresh, since the
    // regolith shaken across a small body fills a small bowl first
    age: tidy(Math.max(random(), p.craterWear ? p.craterWear.age * Math.max(0, 1 - diameter / p.craterWear.below) : 0)),
  }));

  random = stream(seed, 'boulders');
  const patches = Array.from({ length: whole(p.boulderPatches, random) }, () => ({ centre: direction(random), radius: between([0.35, 0.6], random) }));
  const sizes = [p.largestBoulder, ...powerLawSizes(p.boulders, p.boulderDiameter[0], p.boulderDiameter[1], p.boulderIndex, random)];
  const boulders = [];
  for (const diameter of sizes) {
    let centre;
    for (let tries = 0; tries < 50; tries++) {
      centre = direction(random);
      // crowded in a few patches, thin between them, and nearly none on the
      // floor of a crater young enough to have cleared it
      const crowded = patches.some((patch) => Math.acos(Math.min(1, dot(patch.centre, centre))) < patch.radius);
      const cleared = craters.some((crater) => crater.age < 0.35 && crater.diameter > 4 * diameter && Math.acos(Math.min(1, dot(crater.centre, centre))) < 0.3 * crater.diameter);
      if (random() < (crowded ? 1 : p.boulderSparse ?? 0.25) * (cleared ? 0.15 : 1)) break;
    }
    boulders.push({
      centre: tidy(centre),
      diameter: tidy(diameter),
      aspect: tidy(between(p.boulderAspect, random)),
      angle: tidy(Math.PI * random()),
      // of half its diameter: a block sits part buried
      height: tidy(between(p.boulderHeight, random)),
      // the flat that cuts its dome: how high, and which way it leans
      top: tidy(between([0.5, 0.85], random)),
      tilt: tidy([between([-0.5, 0.5], random), between([-0.5, 0.5], random)]),
    });
  }

  return {
    version: GENERATOR_VERSION,
    seed,
    meanRadiusM,
    frequency: p.frequency,
    axes: tidy([1, middle, short]),
    facets,
    facetSharpness: p.facetSharpness,
    hollows,
    noise: { seed: Math.floor(stream(seed, 'noise')() * 2 ** 31), ...(p.noise.kind ? { kind: p.noise.kind } : {}), octaves: octaves(p.noise) },
    craters,
    boulders,
    fine: { seed: Math.floor(stream(seed, 'fine')() * 2 ** 31), octaves: octaves(p.fine) },
  };
}

const NAIF_ASTEROIDS = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/dsk/asteroids/';
const NAIF_DAWN = 'https://naif.jpl.nasa.gov/pub/naif/DAWN/kernels/dsk/';
const NAIF_OREX = 'https://naif.jpl.nasa.gov/pub/naif/pds/pds4/orex/orex_spice/spice_kernels/dsk/';

// A rock's source: the kernel the site's rock is baked from, and a small one
// of the same body for trying a change. sha256 pins the bytes a fetch must
// bring back.
export const ROCKS = {
  bennu: {
    name: '101955 Bennu',
    source: { file: 'bennu_g_00880mm_alt_obj_0000n00000_v021a.bds', url: NAIF_OREX, sha256: 'da7f6dab511eafaee096b593a56b5aa5d10ee18011fa2a20e985e2d364e65d30' },
    small: { file: 'bennu_g_12600mm_alt_obj_0000n00000_v021a.bds', url: NAIF_OREX, sha256: '8a4f3f9ce07766dafd0fce7b1eb22ddcf4d050af88971d0b7bf214dd0c41fbdf' },
    licence: 'CC0-1.0 (NASA science data)',
    licenceUrl: 'https://science.data.nasa.gov/about/license',
    credit: 'Shape model: NASA/Goddard/University of Arizona (OSIRIS-REx), via NAIF',
    credits: {
      source: 'https://naif.jpl.nasa.gov/pub/naif/pds/pds4/orex/orex_spice/spice_kernels/dsk/bennu_g_00880mm_alt_obj_0000n00000_v021a.bds',
      name: '101955 Bennu, the OSIRIS-REx global shape model at 0.88 m (3,145,728 plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['NASA/Goddard/University of Arizona (OSIRIS-REx), via NAIF'],
      license: 'CC0-1.0 (NASA science data: https://science.data.nasa.gov/about/license)',
    },
  },
  // Eros, NEAR Shoemaker's asteroid: Gaskell's shape model from its camera, 3,145,728 plates (a plate edge of
  // about 30 m on a body 34 km long). On the belt it is drawn at the belt's own sizes, a name for its shape.
  eros: {
    name: '433 Eros',
    source: { file: 'near-a-msi-5-erosshape-v1_0_512q.bds', url: NAIF_ASTEROIDS + 'eros/', sha256: '43aea1117e115ff2fa987bd4ca72daab6faaa94b6978a2a81c9321e6e22d7865' },
    small: { file: 'near-a-msi-5-erosshape-v1_0_64q.bds', url: NAIF_ASTEROIDS + 'eros/', sha256: '011364b06fde5dce2c8f5e750e542ee531e648bff16b74274e25ac4a2af64ab7' },
    licence: 'CC0-1.0 (NASA science data)',
    licenceUrl: 'https://science.data.nasa.gov/about/license',
    credit: 'Shape model: R. Gaskell, NASA/JHUAPL (NEAR Shoemaker MSI), via PDS and NAIF',
    credits: {
      source: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/dsk/asteroids/eros/near-a-msi-5-erosshape-v1_0_512q.bds',
      name: '433 Eros, Gaskell’s NEAR MSI shape model (3,145,728 plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['R. W. Gaskell, NASA/JHUAPL (NEAR Shoemaker), via PDS and NAIF'],
      license: 'CC0-1.0 (NASA science data: https://science.data.nasa.gov/about/license)',
    },
  },
  // Itokawa, Hayabusa's: a rubble pile of two lobes, 535 m long, Gaskell's shape model from its camera
  itokawa: {
    name: '25143 Itokawa',
    source: { file: 'hay_a_amica_5_itokawashape_v1_0_512q.bds', url: NAIF_ASTEROIDS + 'itokawa/', sha256: 'f73b9d518dadb8b117a3e5285319e8254f90835dfe80f21b390d718fcf1800c4' },
    small: { file: 'hay_a_amica_5_itokawashape_v1_0_64q.bds', url: NAIF_ASTEROIDS + 'itokawa/', sha256: 'e7ca326b0da7e6af556dfe63c0940331e973e1019f0ab8fa0b2e94077bf180a3' },
    licence: 'free to use with the credit ISAS/JAXA (Hayabusa data, archived at NASA’s PDS)',
    licenceUrl: 'https://global.jaxa.jp/policy.html',
    credit: 'Shape model: R. Gaskell et al., ISAS/JAXA (Hayabusa AMICA), via PDS and NAIF',
    credits: {
      source: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/dsk/asteroids/itokawa/hay_a_amica_5_itokawashape_v1_0_512q.bds',
      name: '25143 Itokawa, Gaskell’s Hayabusa AMICA shape model (3,145,728 plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['R. Gaskell, J. Saito, M. Ishiguro, T. Kubota, D. Scheeres; ISAS/JAXA (Hayabusa), via PDS and NAIF'],
      license: 'ISAS/JAXA: free to use with the credit (https://global.jaxa.jp/policy.html)',
    },
  },
  // The belt's two largest bodies from Dawn: its global shape models of Ceres and of Vesta, implicitly connected
  // quadrilateral models at q = 512 (3,145,728 plates each, as fine as Eros's), from the mission's camera and radio
  // science, via NAIF. Their sizes are their kernels' own, in kilometres.
  ceres: {
    name: '1 Ceres',
    source: { file: 'dawn_ceres_grv_icq0512_v2.bds', url: NAIF_DAWN, sha256: '7503298f8f0e469fe5c6af1aef5adabe6ac0ed79a6212d5852fe0097ca419e54' },
    small: { file: 'dawn_ceres_grv_icq0128_v2.bds', url: NAIF_DAWN },
    licence: 'CC0-1.0 (NASA science data)',
    licenceUrl: 'https://science.data.nasa.gov/about/license',
    credit: 'Shape model: NASA/JPL-Caltech/UCLA/MPS/DLR/IDA (Dawn), global ICQ model, via NAIF',
    credits: {
      source: `${NAIF_DAWN}dawn_ceres_grv_icq0512_v2.bds`,
      name: '1 Ceres, Dawn’s global shape model (ICQ q = 512, 3,145,728 plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['NASA/JPL-Caltech/UCLA/MPS/DLR/IDA (Dawn), via NAIF'],
      license: 'CC0-1.0 (NASA science data: https://science.data.nasa.gov/about/license)',
    },
  },
  vesta: {
    name: '4 Vesta',
    source: { file: 'dawn_vesta_grv_icq0512_v1.bds', url: NAIF_DAWN, sha256: 'cc48d28208a4b405687b8ee921749d9392d8c93da8d2eb6c19aa2226666c17d6' },
    small: { file: 'dawn_vesta_grv_icq0128_v1.bds', url: NAIF_DAWN },
    licence: 'CC0-1.0 (NASA science data)',
    licenceUrl: 'https://science.data.nasa.gov/about/license',
    credit: 'Shape model: NASA/JPL-Caltech/UCLA/MPS/DLR/IDA (Dawn), global ICQ model, via NAIF',
    credits: {
      source: `${NAIF_DAWN}dawn_vesta_grv_icq0512_v1.bds`,
      name: '4 Vesta, Dawn’s global shape model (ICQ q = 512, 3,145,728 plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['NASA/JPL-Caltech/UCLA/MPS/DLR/IDA (Dawn), via NAIF'],
      license: 'CC0-1.0 (NASA science data: https://science.data.nasa.gov/about/license)',
    },
  },
  // A big body from a shape model published as a mesh (kind: 'mesh', meshSource): Pallas, from the VLT's adaptive
  // optics. It is sized by its measured mean radius, as a mesh's own units are its maker's.
  pallas: {
    name: '2 Pallas',
    kind: 'mesh',
    source: { uid: '59c1ec418b2f4f13bc182633a2cddc66', file: 'pallas-mpcd.glb', page: 'https://sketchfab.com/3d-models/2-pallas-mpcd-model-59c1ec418b2f4f13bc182633a2cddc66', sha256: '5fe023e61e167afd1c8a298052808569beb8015746c29c263e8d1d9b88465e15' },
    // (Marsset et al. 2020, Nature Astronomy, from VLT/SPHERE imaging: a diameter of 511 km)
    meanRadiusM: 255500,
    licence: 'CC-BY-4.0',
    licenceUrl: 'http://creativecommons.org/licenses/by/4.0/',
    credit: 'Shape model: 2 Pallas from VLT/SPHERE imaging (Marsset et al. 2020) via the MPCD; mesh “(2) Pallas - MPCD model” by marin14 on Sketchfab (CC BY 4.0)',
    credits: {
      source: 'https://sketchfab.com/3d-models/2-pallas-mpcd-model-59c1ec418b2f4f13bc182633a2cddc66',
      name: '2 Pallas, the shape model from VLT/SPHERE imaging (Marsset et al. 2020) via the MPCD (45,056 triangles), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['marin (https://sketchfab.com/marin14), from Marsset et al. 2020 (VLT/SPHERE) via the MPCD'],
      license: 'CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/)',
    },
  },
  // Lutetia, Rosetta's: Farnham's shape model from the OSIRIS cameras' images of the 2010 flyby, about 1.6 million
  // plates. On the belt it is drawn at the belt's own sizes, a name for its shape, as Eros is.
  lutetia: {
    name: '21 Lutetia',
    source: { file: 'ro-a-osinac_osiwac-5-lutetia-shape-v1_0_002m.bds', url: NAIF_ASTEROIDS + 'lutetia/a_old_versions/', sha256: 'e0a1a5b747088e5cf4e474cb322ccef0928c6bbc9d963061db84ff1eaec54346' },
    small: { file: 'ro-a-osinac_osiwac-5-lutetia-shape-v1_0_006k.bds', url: NAIF_ASTEROIDS + 'lutetia/a_old_versions/' },
    licence: 'PDS archive data, free to use with the credit',
    licenceUrl: 'https://pds-smallbodies.astro.umd.edu/',
    credit: 'Shape model: T. L. Farnham, from ESA/Rosetta OSIRIS images (MPS for the OSIRIS team), via the PDS Small Bodies Node and NAIF',
    credits: {
      source: `${NAIF_ASTEROIDS}lutetia/a_old_versions/ro-a-osinac_osiwac-5-lutetia-shape-v1_0_002m.bds`,
      name: '21 Lutetia, Farnham’s shape model from Rosetta’s OSIRIS images (about 1.6 million plates), cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['T. L. Farnham; ESA/Rosetta, MPS for the OSIRIS team; via the PDS Small Bodies Node and NAIF'],
      license: 'PDS archive data, free to use with the credit',
    },
  },
  // A rock nobody measured: a collisional fragment, an S-type a few hundred
  // metres across, made by `bake.py generate` from the plan rockPlan() draws
  // from this seed. Its size is a name for it, not a measurement.
  'frag-a': {
    name: 'Fragment A',
    kind: 'generated',
    seed: 20261214,
    parameters: GENERATED,
    meanRadiusM: 180,
    licence: 'made for this site',
    credit: 'Made for tilakpatell.com by scripts/asteroid-bake.mjs',
    credits: {
      source: 'scripts/asteroid-bake/bake.py generate',
      name: 'Fragment A, a generated collisional fragment (an S-type rock about 560 m long): a broken body with craters and boulders stamped at measured size laws, built at 2.9 million triangles, cut to five levels and its relief baked to maps by scripts/asteroid-bake.mjs',
      authors: ['Made for tilakpatell.com by scripts/asteroid-bake.mjs'],
      license: 'the site’s own',
    },
  },
};

// The ladder. A level with `own` is cut from the source and unwrapped for
// itself; one with `from` is cut from that level and keeps its UVs, so the
// same layout serves 30,000 triangles down to 250. Each level's maps are
// still baked for it: a tangent-space normal is the difference between the
// source and the mesh that carries it, and the 250-triangle mesh is not the
// 30,000-triangle one.
//
// `fine` is the samples a texel takes a side. Bennu's plates are 0.88 m; a
// 4K texel is about 0.3 m and needs one sample, a 512 texel is about 2.4 m
// and one sample would pick one plate of the seven under it.
export const LADDER = [
  { triangles: 150000, size: 4096, fine: 1, own: true },
  { triangles: 30000, size: 2048, fine: 2, own: true },
  { triangles: 6000, size: 1024, fine: 4, from: 30000 },
  { triangles: 1200, size: 512, fine: 4, from: 30000 },
  { triangles: 250, size: 512, fine: 4, from: 30000 },
];

// how far past its target a cut may stop before the level gets its own
// unwrap instead: seams cannot be collapsed away, so a layout of many charts
// has a floor
const CUT_SLACK = 1.2;

/** The ladder a source of so many plates can fill: a level the source is too
 * coarse to be cut down to is left out, and the first level left owns the
 * layout the rest share. */
export function ladderFor(plates, ladder = LADDER) {
  const kept = ladder.filter((level) => level.triangles <= plates * 0.8);
  const owners = new Set(kept.filter((level) => level.own).map((level) => level.triangles));
  return kept.map((level, i) => {
    if (level.own) return { ...level };
    if (owners.has(level.from)) return { ...level };
    const base = kept.slice(0, i).reverse().find((above) => owners.has(above.triangles));
    if (base) return { triangles: level.triangles, size: level.size, fine: level.fine, from: base.triangles };
    owners.add(level.triangles);
    return { triangles: level.triangles, size: level.size, fine: level.fine, own: true };
  });
}

export function parseArgs(argv) {
  const options = { id: null, setup: false, fetch: false, small: false, assembleOnly: false, dir: process.env.ASTEROID_BAKE_DIR || 'scripts/.cache/asteroid-bake', aoSamples: 128, quality: 90 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--setup') options.setup = true;
    else if (arg === '--fetch') options.fetch = true;
    else if (arg === '--small') options.small = true;
    else if (arg === '--assemble-only') options.assembleOnly = true;
    else if (arg === '--dir') options.dir = argv[++i];
    else if (arg === '--ao-samples') options.aoSamples = Number(argv[++i]);
    else if (arg === '--quality') options.quality = Number(argv[++i]);
    else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else if (options.id) throw new Error(`one rock at a time: ${options.id}, then ${arg}`);
    else options.id = arg;
  }
  if (!options.id || !ROCKS[options.id]) throw new Error(`name a rock: ${Object.keys(ROCKS).join(', ')}`);
  if (!Number.isInteger(options.aoSamples) || options.aoSamples < 16) throw new Error('--ao-samples is a whole number, 16 or more');
  if (!(options.quality >= 1 && options.quality <= 100)) throw new Error('--quality is 1 to 100');
  return options;
}

// --- a level on disk: raw little-endian buffers beside mesh.json -------------

const readBuffer = (file, Type) => {
  const bytes = fs.readFileSync(file);
  return new Type(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};

export function readLevel(folder) {
  const level = {
    positions: readBuffer(path.join(folder, 'positions.f32'), Float32Array),
    uvs: readBuffer(path.join(folder, 'uvs.f32'), Float32Array),
    indices: readBuffer(path.join(folder, 'indices.u32'), Uint32Array),
    meta: JSON.parse(fs.readFileSync(path.join(folder, 'mesh.json'), 'utf8')),
  };
  for (const [key, name] of [['normals', 'normals.f32'], ['tangents', 'tangents.f32']]) {
    const file = path.join(folder, name);
    if (fs.existsSync(file)) level[key] = readBuffer(file, Float32Array);
  }
  return level;
}

export function writeLevel(folder, { positions, uvs, indices }, meta) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'positions.f32'), new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength));
  fs.writeFileSync(path.join(folder, 'uvs.f32'), new Uint8Array(uvs.buffer, uvs.byteOffset, uvs.byteLength));
  fs.writeFileSync(path.join(folder, 'indices.u32'), new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength));
  // (a level cut anew has no frame yet: the bake writes it)
  for (const stale of ['normals.f32', 'tangents.f32']) fs.rmSync(path.join(folder, stale), { force: true });
  fs.writeFileSync(path.join(folder, 'mesh.json'), `${JSON.stringify(meta, null, 2)}\n`);
}

/** A cut can leave two triangles on the same three places, back to back: a
 * fin with no inside, which gives its corners no normal. Both go. `place`
 * names each vertex by where it is, so a fin across a seam is found too. */
export function withoutFlaps(indices, place) {
  const key = (t) => [place[indices[t]], place[indices[t + 1]], place[indices[t + 2]]].sort((a, b) => a - b).join(' ');
  const uses = new Map();
  for (let t = 0; t < indices.length; t += 3) uses.set(key(t), (uses.get(key(t)) ?? 0) + 1);
  const kept = [];
  for (let t = 0; t < indices.length; t += 3) {
    const flat = place[indices[t]] === place[indices[t + 1]] || place[indices[t + 1]] === place[indices[t + 2]] || place[indices[t]] === place[indices[t + 2]];
    if (uses.get(key(t)) === 1 && !flat) kept.push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return Uint32Array.from(kept);
}

/** A cheaper level of the same mesh: meshoptimizer's cut, which only ever
 * drops vertices, so every vertex left keeps its position and its UV exactly
 * and the level reads the layout it was cut from. The UVs weigh in the error
 * so a collapse does not drag a picture across a face; a seam (one place,
 * two UVs) is kept a seam on both sides. */
export async function cutLevel({ positions, uvs, indices }, triangles) {
  await MeshoptSimplifier.ready;
  // no limit on the error: the count is the target, and the bake measures
  // whatever distance the cut leaves and puts it in the height map
  const [raw] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, uvs, 2, [1, 1], null, triangles * 3, 1e9, []);
  const cut = withoutFlaps(raw, MeshoptSimplifier.generatePositionRemap(positions, 3));
  const [remap, count] = MeshoptSimplifier.compactMesh(cut);
  const out = { positions: new Float32Array(count * 3), uvs: new Float32Array(count * 2), indices: cut };
  for (let old = 0; old < remap.length; old++) {
    const now = remap[old];
    if (now === 0xffffffff) continue;
    out.positions.set(positions.subarray(old * 3, old * 3 + 3), now * 3);
    out.uvs.set(uvs.subarray(old * 2, old * 2 + 2), now * 2);
  }
  return out;
}

// --- a level's GLB -------------------------------------------------------------

const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// the flat base colour: mid grey, four texels. Nothing is baked into colour
// (no light, no cavity, no occlusion): the site colours a rock by its type as
// it draws it.
export const baseColour = (quality = 90) => sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 128, g: 128, b: 128 } } }).webp({ quality }).toBuffer();

/** A baked PNG as WebP. `smartSubsample` keeps a normal map's red and green
 * from smearing where WebP halves its colour planes. */
export const toWebp = (png, quality) => sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();

/** One level as GLB bytes. `images` are WebP: baseColour, normal, orm, height.
 *
 * The material is plain glTF metal and rough: base colour; a tangent-space
 * normal map, with the TANGENT attribute it was baked against; one picture
 * for occlusion (red), roughness (green, all of it) and metal (blue, none).
 * glTF has no slot for height, so that picture is a fourth texture no slot
 * names, and the material's extras say where it is and how to read it:
 *   extras.height = { index, texCoord, scale, offset }
 * `index` is into the file's `textures`; a texel t (0 to 1) stands
 * offset + scale * t off the surface along the normal, in the mesh's own
 * units (the rock's mean radius is 1). */
export async function buildGlb({ id, positions, normals, tangents, uvs, indices, images, height, credit }) {
  await MeshoptEncoder.ready;
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  doc.getRoot().getAsset().copyright = credit;
  const buffer = doc.createBuffer();
  const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
  const count = positions.length / 3;
  const primitive = doc.createPrimitive()
    .setIndices(accessor(count > 65535 ? indices : new Uint16Array(indices), 'SCALAR'))
    .setAttribute('POSITION', accessor(positions, 'VEC3'))
    .setAttribute('NORMAL', accessor(normals, 'VEC3'))
    .setAttribute('TANGENT', accessor(tangents, 'VEC4'))
    .setAttribute('TEXCOORD_0', accessor(uvs, 'VEC2'));
  const texture = (name) => doc.createTexture(name).setImage(images[name]).setMimeType('image/webp');
  const orm = texture('orm');
  const material = doc.createMaterial(id)
    .setBaseColorTexture(texture('baseColour'))
    .setNormalTexture(texture('normal'))
    .setOcclusionTexture(orm)
    .setMetallicRoughnessTexture(orm)
    .setRoughnessFactor(1)
    // none even if a tier drops the picture: its blue is 0 either way
    .setMetallicFactor(0)
    .setExtras({ height: { index: -1, texCoord: 0, scale: height.scale, offset: height.offset } });
  texture('height');
  // an atlas, not a tile: clamped, so the far edge never bleeds in at a
  // small mip; trilinear, the renderer's anisotropy on top
  for (const info of [material.getBaseColorTextureInfo(), material.getNormalTextureInfo(), material.getOcclusionTextureInfo(), material.getMetallicRoughnessTextureInfo()]) {
    info.setWrapS(TextureInfo.WrapMode.CLAMP_TO_EDGE).setWrapT(TextureInfo.WrapMode.CLAMP_TO_EDGE).setMinFilter(TextureInfo.MinFilter.LINEAR_MIPMAP_LINEAR).setMagFilter(TextureInfo.MagFilter.LINEAR);
  }
  primitive.setMaterial(material);
  doc.createScene(id).addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(primitive)));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  // meshopt's vertex order and 16-bit attributes, by hand rather than by
  // meshopt(): its defaults keep a UV to 12 bits, a whole texel of a 4K map.
  // Positions become 16-bit integers and the node carries the scale and
  // offset that undo them (KHR_mesh_quantization).
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, quantizeGeneric: 12 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const { json, resources } = await io().writeJSON(doc, { format: 'GLB' });
  // the height picture is in the file but in no slot, so the writer gave it
  // no entry in `textures`: add one like the others (same sampler), and name it
  const entry = structuredClone(json.textures[0]);
  entry.name = 'height';
  entry.extensions.EXT_texture_webp.source = json.images.findIndex((image) => image.name === 'height');
  json.textures.push(entry);
  json.materials[0].extras.height.index = json.textures.length - 1;
  return packGlb(json, Object.values(resources)[0]);
}

/** A GLB container: the header, the JSON chunk padded with spaces, the binary chunk padded with zeros. */
export function packGlb(json, binary) {
  const pad = (bytes, fill) => {
    const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill);
    out.set(bytes);
    return out;
  };
  const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const data = pad(binary, 0);
  const out = new Uint8Array(12 + 8 + text.length + 8 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, text.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  view.setUint32(20 + text.length, data.length, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  out.set(data, 28 + text.length);
  return out;
}

/** What a written GLB holds, read back as a loader would: its counts, its
 * pictures' sizes, the length of its normals and tangents once the
 * quantisation is undone, and whether the height's index lands on the height
 * picture. */
export async function inspectGlb(bytes) {
  await MeshoptDecoder.ready;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
  const doc = await io().readBinary(bytes);
  const root = doc.getRoot();
  const primitive = root.listMeshes()[0].listPrimitives()[0];
  const lengths = (attribute) => {
    const accessor = primitive.getAttribute(attribute);
    let min = Infinity;
    let max = 0;
    const element = [];
    for (let i = 0; i < accessor.getCount(); i++) {
      accessor.getElement(i, element);
      const length = Math.hypot(element[0], element[1], element[2]);
      min = Math.min(min, length);
      max = Math.max(max, length);
    }
    return [min, max];
  };
  const material = json.materials[0];
  const heightTexture = json.textures[material.extras.height.index];
  const heightImage = json.images[heightTexture?.extensions?.EXT_texture_webp?.source];
  return {
    triangles: primitive.getIndices().getCount() / 3,
    vertices: primitive.getAttribute('POSITION').getCount(),
    attributes: primitive.listSemantics(),
    normalLength: lengths('NORMAL'),
    tangentLength: lengths('TANGENT'),
    textures: Object.fromEntries(root.listTextures().map((texture) => [texture.getName(), { size: texture.getSize(), mimeType: texture.getMimeType(), bytes: texture.getImage().byteLength }])),
    extensionsRequired: json.extensionsRequired,
    height: { ...material.extras.height, image: heightImage?.name ?? null },
    slots: {
      baseColour: json.images[json.textures[material.pbrMetallicRoughness.baseColorTexture.index].extensions.EXT_texture_webp.source].name,
      normal: json.images[json.textures[material.normalTexture.index].extensions.EXT_texture_webp.source].name,
      occlusion: json.images[json.textures[material.occlusionTexture.index].extensions.EXT_texture_webp.source].name,
      metallicRoughness: json.images[json.textures[material.pbrMetallicRoughness.metallicRoughnessTexture.index].extensions.EXT_texture_webp.source].name,
    },
  };
}

// six figures: enough for a size, and no tail of a float to differ by machine
const round = (value) => (Array.isArray(value) ? value.map(round) : Number(value.toPrecision(6)));

/** The rock's record, public/models/universe/rocks/<id>.json. */
export function manifest({ id, rock, source, levels }) {
  return {
    id,
    name: rock.name,
    source: rock.kind === 'generated'
      ? {
        kind: 'generated',
        seed: rock.seed,
        parameters: rock.parameters,
        generator: source.generator,
        // of the generated mesh, as the rest of the bake read it
        sha256: source.sha256,
        plates: source.plates,
        vertices: source.vertices,
        licence: rock.licence,
      }
      : rock.kind === 'mesh'
        ? {
          kind: 'mesh',
          file: source.file,
          url: rock.source.page,
          bytes: source.bytes,
          sha256: source.sha256,
          plates: source.plates,
          vertices: source.vertices,
          licence: rock.licence,
          licenceUrl: rock.licenceUrl,
          credit: rock.credit,
        }
        : {
        file: source.file,
        url: `${rock.source.url}${source.file}`,
        bytes: source.bytes,
        sha256: source.sha256,
        plates: source.plates,
        vertices: source.vertices,
        units: source.units,
        licence: rock.licence,
        licenceUrl: rock.licenceUrl,
        credit: rock.credit,
      },
    // the mesh is centred on the centroid of its volume and scaled so the
    // sphere of equal volume has radius 1; a size in metres is this times
    // meanRadiusM (measured, or for a generated rock the size it is given).
    // The body's spin pole (its +z, a fragment's short axis) is the GLB's +y.
    meanRadiusM: round(source.meanRadiusM),
    boundingRadius: round(source.boundingRadius),
    extent: round(source.extent),
    principalAxes: round(source.principalAxes),
    principalAxesM: round(source.principalAxesM),
    normalMap: 'tangent',
    levels: levels.map((level) => ({
      file: level.file,
      target: level.target,
      triangles: level.triangles,
      vertices: level.vertices,
      bytes: level.bytes,
      uv: level.uv,
      charts: level.charts,
      textures: level.textures,
      height: { scale: round(level.height.scale), offset: round(level.height.offset) },
      occlusionMean: round(level.occlusionMean),
    })),
  };
}

// --- the run ---------------------------------------------------------------------

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, { stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8', maxBuffer: 1 << 26 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(command)} ${args[0] ?? ''} failed (${result.status ?? result.signal})`);
  return result.stdout;
}

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** A shape model published as a GLB, every triangle of every mesh in it laid in one list in the body's own frame:
 * each node's world matrix taken, then glTF's +y (its up, the pole as such models are laid) made the body's +z, as a
 * kernel has it, so bake.py's write_source turns it back. `only`: which triangle primitives, by their order in the
 * file (all where null). → { positions: Float32Array, faces: Uint32Array, meshes } */
export async function meshSource(file, { only = null } = {}) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  await MeshoptDecoder.ready;
  const document = await io.read(file);
  const positions = [];
  const faces = [];
  let meshes = 0;
  let seen = 0;
  const at = [0, 0, 0];
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const primitive of mesh.listPrimitives()) {
      // (triangles only: points and lines are no surface)
      if (primitive.getMode() !== 4) continue;
      const position = primitive.getAttribute('POSITION');
      if (!position) continue;
      // (`only`: the primitives taken, in the file's order; a file that holds the body as several overlapping shells,
      // not pieces of one, gives the bake a surface met from inside another, black slits in its maps)
      const k = seen++;
      if (only && !only.includes(k)) continue;
      meshes++;
      const base = positions.length / 3;
      for (let i = 0; i < position.getCount(); i++) {
        position.getElement(i, at);
        const [x, y, z] = at;
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        // (glTF's (x, y, z) to the body's (x, −z, y): a turn, so the winding holds)
        positions.push(wx, -wz, wy);
      }
      const index = primitive.getIndices();
      const count = index ? index.getCount() : position.getCount();
      for (let i = 0; i < count; i++) faces.push(base + (index ? index.getScalar(i) : i));
    }
  }
  return { positions: Float32Array.from(positions), faces: Uint32Array.from(faces), meshes };
}

function ready({ id, dir, setup, fetch, small }) {
  const rock = ROCKS[id];
  const venv = path.resolve(dir, 'venv');
  const python = path.join(venv, 'bin', 'python');
  // a generated rock has no kernel to find: the venv is all it needs
  const generated = rock.kind === 'generated';
  const source = generated ? { file: '', url: '' } : small ? (rock.small ?? rock.source) : rock.source;
  // each rock's downloads in a folder of their own, with no code beside them
  const file = path.resolve(dir, 'src', id, source.file);
  const commands = {
    setup: [`python3 -m venv ${venv}`, `${path.join(venv, 'bin', 'pip')} install ${REQUIREMENTS.join(' ')}`],
    fetch: rock.kind === 'mesh'
      ? [`node scripts/asteroid-bake.mjs ${id} --fetch (its GLB through Sketchfab's download API, model ${rock.source.uid}, to ${file})`]
      : [`mkdir -p ${path.dirname(file)}`, `curl --fail --location --retry 5 --output ${file} ${source.url}${source.file}`],
  };
  // -I: the worker's Python takes nothing from the folder it is started in
  const works = () => fs.existsSync(python) && spawnSync(python, ['-I', '-c', `import ${MODULES}`], { stdio: 'ignore' }).status === 0;
  if (!works() && setup) {
    if (!fs.existsSync(python)) run('python3', ['-m', 'venv', venv]);
    run(path.join(venv, 'bin', 'pip'), ['install', '--quiet', ...REQUIREMENTS]);
  }
  if (!generated && !fs.existsSync(file) && fetch && rock.kind === 'mesh') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // (a Sketchfab model: its download API names a short-lived address for the GLB; the environment's proxy signs the
    // request. curl, as for a kernel: the file is data, written to disk and read, never run)
    const answer = spawnSync('curl', ['--fail', '--silent', '--show-error', '--location', '--retry', '5', `https://api.sketchfab.com/v3/models/${rock.source.uid}/download`], { encoding: 'utf8' });
    if (answer.status !== 0) throw new Error(`Sketchfab's download API refused ${rock.source.uid}: ${answer.stderr}`);
    const glb = JSON.parse(answer.stdout).glb?.url;
    if (!glb) throw new Error(`Sketchfab offers no GLB for ${rock.source.uid}`);
    run('curl', ['--fail', '--silent', '--show-error', '--location', '--retry', '5', '--output', `${file}.part`, glb]);
    fs.renameSync(`${file}.part`, file);
  }
  if (!generated && !fs.existsSync(file) && fetch) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // curl, not fetch(): it reads the proxy and the CA bundle from the
    // environment, and a kernel is data to be written to disk, never run
    run('curl', ['--fail', '--silent', '--show-error', '--location', '--retry', '5', '--output', `${file}.part`, `${source.url}${source.file}`]);
    fs.renameSync(`${file}.part`, file);
  }
  const missing = [];
  if (!works()) missing.push(`the worker's venv is missing or incomplete. Run with --setup, or:\n  ${commands.setup.join('\n  ')}`);
  if (!generated && !fs.existsSync(file)) missing.push(`the source ${rock.kind === 'mesh' ? 'mesh' : 'kernel'} is not at ${file}. Run with --fetch, or:\n  ${commands.fetch.join('\n  ')}`);
  if (missing.length) throw new Error(missing.join('\n'));
  if (!generated && source.sha256 && sha256(file) !== source.sha256) throw new Error(`${file} is not the kernel this rock was baked from (sha256 differs): delete it and --fetch again`);
  return { rock, python, file };
}

async function main(argv) {
  const options = parseArgs(argv);
  const { id, small } = options;
  const { rock, python, file } = ready(options);
  const work = path.resolve(options.dir, 'work', small ? `${id}-small` : id);
  // a trial's GLBs stay out of the site
  const out = small ? path.join(work, 'out') : OUT;
  const worker = (...args) => run(python, ['-I', WORKER, ...args]);
  const clock = (label, started) => console.log(`  ${label}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(out, { recursive: true });

  let started = Date.now();
  if (!options.assembleOnly && rock.kind === 'generated') {
    // a trial is the same plan on a mesh a thirty-sixth the size
    const plan = rockPlan(rock.seed, small ? { ...rock.parameters, frequency: 64 } : rock.parameters, rock.meanRadiusM);
    fs.writeFileSync(path.join(work, 'plan.json'), `${JSON.stringify(plan)}\n`);
    worker('generate', '--plan', path.join(work, 'plan.json'), '--work', work);
  } else if (!options.assembleOnly && rock.kind === 'mesh') {
    const laid = await meshSource(file, { only: rock.source.only ?? null });
    fs.writeFileSync(path.join(work, 'mesh-positions.f32'), Buffer.from(laid.positions.buffer));
    fs.writeFileSync(path.join(work, 'mesh-faces.u32'), Buffer.from(laid.faces.buffer));
    fs.writeFileSync(path.join(work, 'mesh-record.json'), `${JSON.stringify({ file: path.basename(file), bytes: fs.statSync(file).size, sha256: sha256(file), units: 'the maker’s (sized by the measured mean radius)', meshes: laid.meshes })}\n`);
    worker('mesh', '--positions', path.join(work, 'mesh-positions.f32'), '--faces', path.join(work, 'mesh-faces.u32'), '--record', path.join(work, 'mesh-record.json'), '--mean-radius-m', String(rock.meanRadiusM), '--work', work);
  } else if (!options.assembleOnly) worker('source', '--dsk', file, '--work', work);
  const source = JSON.parse(fs.readFileSync(path.join(work, 'source.json'), 'utf8'));
  clock(`source, ${source.plates} plates`, started);

  const ladder = ladderFor(source.plates);
  const folder = (level) => path.join(work, `L${level.triangles}`);
  if (!options.assembleOnly) {
    for (const level of ladder) {
      started = Date.now();
      const unwrap = () => worker('unwrap', '--work', work, '--triangles', String(level.triangles), '--size', String(level.size));
      if (level.own) unwrap();
      else {
        const cut = await cutLevel(readLevel(path.join(work, `L${level.from}`)), level.triangles);
        if (cut.indices.length / 3 > level.triangles * CUT_SLACK) {
          console.log(`  ${level.triangles}: the cut from ${level.from} stopped at ${cut.indices.length / 3} triangles, so this level gets its own unwrap`);
          level.own = true;
          delete level.from;
          unwrap();
        } else writeLevel(folder(level), cut, { vertices: cut.positions.length / 3, triangles: cut.indices.length / 3, unwrap: `from ${level.from}`, size: level.size });
      }
      clock(`level ${level.triangles} cut${level.own ? ' and unwrapped' : ` from ${level.from}`}`, started);
      started = Date.now();
      worker('bake', '--work', work, '--level', folder(level), '--size', String(level.size), '--supersample', String(level.fine), '--ao-samples', String(options.aoSamples));
      clock(`level ${level.triangles} baked at ${level.size}`, started);
    }
  }

  const base = await baseColour();
  const levels = [];
  for (const level of ladder) {
    started = Date.now();
    const mesh = readLevel(folder(level));
    const baked = JSON.parse(fs.readFileSync(path.join(folder(level), 'bake.json'), 'utf8'));
    const picture = (name) => toWebp(fs.readFileSync(path.join(folder(level), `${name}.png`)), options.quality);
    const images = { baseColour: base, normal: await picture('normal'), orm: await picture('orm'), height: await picture('height') };
    const bytes = await buildGlb({ id, ...mesh, images, height: baked.height, credit: rock.credit });
    const name = `${id}-${level.triangles}.glb`;
    fs.writeFileSync(path.join(out, name), bytes);
    const read = await inspectGlb(bytes);
    const unit = (range) => range[0] > 0.995 && range[1] < 1.005;
    if (!unit(read.normalLength) || !unit(read.tangentLength)) throw new Error(`${name}: a normal or tangent is not unit length (${read.normalLength}, ${read.tangentLength})`);
    if (read.height.image !== 'height') throw new Error(`${name}: the height's index does not land on the height picture`);
    levels.push({
      file: name,
      target: level.triangles,
      triangles: read.triangles,
      vertices: read.vertices,
      bytes: bytes.length,
      uv: mesh.meta.unwrap === 'own' ? 'own' : `shared with ${level.from}`,
      charts: mesh.meta.charts ?? null,
      textures: { baseColour: read.textures.baseColour.size[0], normal: read.textures.normal.size[0], orm: read.textures.orm.size[0], height: read.textures.height.size[0] },
      height: baked.height,
      occlusionMean: baked.occlusionMean,
    });
    console.log(`  ${name}: ${read.triangles} triangles, ${read.vertices} vertices, ${bytes.length} bytes; normal ${read.textures.normal.size.join('x')} ${read.textures.normal.bytes} B, orm ${read.textures.orm.bytes} B, height ${read.textures.height.bytes} B; |normal| ${read.normalLength.map((v) => v.toFixed(4)).join(' to ')}; ${baked.missed} samples of ${baked.samples} found no source`);
    clock(`level ${level.triangles} packed`, started);
  }
  // a charted level's count is its owner's
  for (const level of levels) if (level.charts === null) level.charts = levels.find((other) => `shared with ${other.target}` === level.uv)?.charts ?? null;

  const record = manifest({ id, rock, source, levels });
  fs.writeFileSync(path.join(out, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`);
  if (!small) {
    // the folder's credits, one entry a rock, this rock's written anew
    const file = path.join(out, 'credits.json');
    const credits = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    credits[id] = rock.credits;
    fs.writeFileSync(file, `${JSON.stringify(credits, null, 2)}\n`);
  }

  // something to look at without a renderer: the first owned layout below
  // the top, its normal map and its occlusion, at 512
  const shown = ladder.find((level) => level.own && level.size <= 2048) ?? ladder[0];
  const preview = path.join(work, 'preview');
  fs.mkdirSync(preview, { recursive: true });
  await sharp(path.join(folder(shown), 'normal.png')).resize(512, 512).png().toFile(path.join(preview, `${id}-${shown.triangles}-normal-512.png`));
  await sharp(path.join(folder(shown), 'orm.png')).extractChannel(0).resize(512, 512).png().toFile(path.join(preview, `${id}-${shown.triangles}-ao-512.png`));
  await sharp(path.join(folder(shown), 'height.png')).resize(512, 512).png().toFile(path.join(preview, `${id}-${shown.triangles}-height-512.png`));
  console.log(`${id}: ${levels.length} levels, ${levels.reduce((sum, level) => sum + level.bytes, 0)} bytes in ${out}; previews in ${preview}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

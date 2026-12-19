/* global window, document */
// A proof run for Astra's ground and its cover: one subject (a switch or a
// set of them), drawn old (the switches off) and new (on) from the same
// cameras, Ultra at the size asked and Low once, with what each frame costs.
// Made for the owner's desktop (scripts/desktop/proof.mjs script
// --script astra-cover-proof --serve none --args "<subject>"), where the
// browser is on the graphics chip; it runs anywhere, and in software GL a
// frame's time says nothing of a real chip (its draw calls and triangles do).
//
//   node scripts/astra-cover-proof.mjs <subject> [SIZE=3840x2160] [ONLY=forest-foot,forest-60m] [FRAMES=40]
//   subjects: plants (trees at their kind's height, the sward, light in shade),
//             cover (the near ground's scanned layers), relief (the ground's detail),
//             drainage (relief and rivers), streams (drainage and the streams below it), dunes (sand seas on a dry world, over relief),
//             world-cover (a world's own layers and rules), flight-ice and flight-temperate (a planet from orbit
//             to standing, as a hosted flight draws it and with relief and cover), together (cover, plants and relief: the set
//             proposed as every level's default), every-switch-<dry|ice|rock|lava|wet> (the visitors' list before
//             2026-12-16 against every switch, Ultra and Low from orbit, 10 km and 100 m)
//             to standing, as a hosted flight draws it and with relief and cover), true-ground (the near ground as the
//             world's own ground, not the eye's tangent plane, low over an ice world's hills), together (cover, plants and relief: the set
//             proposed as every level's default), layers-temperate, layers-dry, layers-ice and layers-airless (one world
//             of each kind, the visitors' list before 2026-12-16 against the site's, from 2 km, 200 m, 20 m and 2 m, Ultra and Low)
//
// Writes to OUT (the proof job's folder; lab/astra-cover-proof/<subject> by
// hand): <subject>.<angle>.<level>.<old|new>.png, named for what each shows,
// no HUD over any, and result.json: the switches, and for every picture its
// spot, whether its ground had settled, its frame time (median of FRAMES
// frames, the chip made to finish each), draw calls and triangles; on foot
// the share of near-black pixels in lit surroundings (leaves crushed black
// against the sky: scripts/lib/photoreal.mjs's holes); and from 2 km the
// shimmer a small turn makes (shimmerExcess: the frame, the same camera eight
// frames on, and the camera turned by the judge's 0.23 degrees at 512 px,
// scaled to this width so the picture moves the same 2.7 pixels).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { findChromium } from './lib/chromium.mjs';
import { ELEVATE } from '../src/lib/space/astraSwitches.js';
import { aerial, holes, repetition, shimmerExcess, straightness } from './lib/photoreal.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PELARA = 'u1:mw:0:2';
// Astra's own surveyed biome sites on Pelara (src/astra/biomes.js), in degrees
// where Ossa's dunes stand tallest along a parallel (found on the CPU with terrainHeight, dunes on less off)
const ERG = [90, 50];
const COAST = [-54.099336, -15.125088], FOREST = [-160.2, -28.2], GRASS = [-151.2, -27.91], SWAMP = [-146.47621, 23.98206], TAIGA = [-140.64, -47.8], ALPINE = [-34.56, -11.14], JUNGLE = [-56.045, 6.18];
const foot = (site, heading = 0) => ({ site, km: 0.0017, look: 0.03, heading });
// the switches the site drew on a generated planet before the ground's own went on (2026-12-16)
const HOSTED = ['plants', 'sea-optics', 'air', 'clouds'];
// the visitors' list before every switch went on (2026-12-16)
const VISITORS_BEFORE = ['plants', 'sea-optics', 'air', 'clouds', 'relief', 'dunes', 'cover', 'weather'];
// one site from orbit to standing: the heights a planet is held to a photograph at
const descent = (site, second) => ({
  'from-orbit': { site, orbit: 1.6 },
  'from-60km': { site, km: 60, look: -0.45 },
  'from-10km': { site, km: 10, look: -0.35 },
  'from-2km': { site, km: 2, look: -0.28, shimmer: true },
  'from-100m': { site, km: 0.1, look: -0.2 },
  'from-8m': { site, km: 0.008, look: -0.12 },
  'standing': foot(site),
  'second-place-from-100m': { site: second, km: 0.1, look: -0.2 },
});
// one world of a kind as visitors saw it before 2026-12-16 against the site's list today, at the four
// heights the ground's layers are judged at (2 km, 200 m, 20 m, 2 m), each on Ultra and on Low: the ground
// in layers lane's measure before it changes anything (2026-12-16)
const layers = (at, site, second) => ({
  at, old: VISITORS_BEFORE, new: [...ELEVATE], lows: ['from-2km', 'from-200m', 'from-20m', 'from-2m'],
  shots: {
    'from-orbit': { site, orbit: 1.6 },
    'from-2km': { site, km: 2, look: -0.28 },
    'from-200m': { site, km: 0.2, look: -0.22 },
    'from-20m': { site, km: 0.02, look: -0.3 },
    'from-2m': { site, km: 0.002, look: -0.35 },
    'on-foot': foot(site),
    'second-place-from-20m': { site: second, km: 0.02, look: -0.3 },
  },
});
// a world kind's ground, old against new, from orbit to close, at noon and under a sun about 25 degrees up
const SITE_LIST = ['plants', 'sea-optics', 'air', 'clouds', 'relief', 'dunes', 'weather'];
const kind = (at, site, second, name) => ({
  at, old: SITE_LIST, new: (process.env.NEW ?? [...SITE_LIST, 'cover'].join()).split(','), low: `${name}-from-8m`,
  shots: {
    [`${name}-from-orbit`]: { site, orbit: 1.6 },
    [`${name}-from-2km`]: { site, km: 2, look: -0.28 },
    [`${name}-from-8m`]: { site, km: 0.008, look: -0.25 },
    [`${name}-from-8m-across-low-sun`]: { site, km: 0.008, look: -0.25, heading: 1.57, time: 'low' },
    [`${name}-on-foot-low-sun`]: { ...foot(site, 1.57), time: 'low' },
    [`${name}-close-ground`]: { site, km: 0.0017, look: -0.9 },
    [`${name}-close-ground-low-sun`]: { site, km: 0.0017, look: -0.9, heading: 1.57, time: 'low' },
    'second-place-from-8m-across-low-sun': { site: second, km: 0.008, look: -0.25, heading: 1.57, time: 'low' },
  },
});
export const SUBJECTS = {
  plants: {
    at: PELARA, old: [], new: ['plants'], low: 'forest-on-foot',
    shots: {
      'forest-from-orbit': { site: FOREST, orbit: 1.6 },
      'forest-from-2km': { site: FOREST, km: 2, look: -0.28, shimmer: true },
      'forest-from-60m-trees-meet-cards': { site: FOREST, km: 0.06, look: -0.3 },
      'forest-on-foot': foot(FOREST),
      'forest-looking-up-into-crowns': { site: FOREST, km: 0.0017, look: 0.75, heading: 1.3 },
      'cypress-swamp-on-foot': foot(SWAMP),
      'taiga-on-foot': foot(TAIGA, 2.1),
      'grassland-on-foot': foot(GRASS),
      'grassland-from-20m': { site: GRASS, km: 0.02, look: -0.35 },
    },
  },
  cover: {
    at: PELARA, old: [], new: ['cover'], low: 'coast-on-foot',
    shots: {
      'grassland-from-orbit': { site: GRASS, orbit: 1.6 },
      'grassland-from-2km': { site: GRASS, km: 2, look: -0.28, shimmer: true },
      'coast-on-foot': foot(COAST),
      'coast-on-foot-at-dusk': { ...foot(COAST), time: 'dusk' },
      'coast-close-ground': { site: COAST, km: 0.0017, look: -0.9 },
      'grassland-on-foot': foot(GRASS),
      'alpine-on-foot': foot(ALPINE),
      'taiga-on-foot': foot(TAIGA, 2.1),
    },
  },
  // the set proposed as every level's default: the near ground's layers, the plants on them, the relief under both
  together: {
    at: PELARA, old: [], new: ['cover', 'plants', 'relief'], low: 'forest-on-foot',
    shots: {
      'forest-from-orbit': { site: FOREST, orbit: 1.6 },
      'forest-from-60km': { site: FOREST, km: 60, look: -0.45 },
      'forest-from-2km': { site: FOREST, km: 2, look: -0.28, shimmer: true },
      'jungle-from-2km': { site: JUNGLE, km: 2, look: -0.28, shimmer: true },
      'forest-on-foot': foot(FOREST),
      'grassland-on-foot': foot(GRASS),
      'coast-on-foot': foot(COAST),
      'alpine-on-foot': foot(ALPINE),
      'grassland-close-ground': { site: GRASS, km: 0.0017, look: -0.9 },
    },
  },
  // a world's own ground materials (cover.js's coverMaterials): Astra's own scans moved between roles stand in
  // for a sourced set, rock where sand lies and sand where grass grows, each as its own colour
  'world-cover': {
    at: PELARA, old: ['cover'], new: ['cover'], low: 'grassland-on-foot',
    materials: { layers: [{ as: 'grass', maps: '/astra/cover/cover_sand', size: 3.94, depth: 0.03 }, { as: 'sand', maps: '/astra/cover/cover_rock', size: 2.7, depth: 0.19 }], rules: [{ layer: 'rock', slope: [0.8, 1e9] }, { layer: 'sand', shore: [-1e9, 3] }, { layer: 'grass' }] },
    shots: {
      'grassland-from-orbit': { site: GRASS, orbit: 1.6 },
      'grassland-from-2km': { site: GRASS, km: 2, look: -0.28 },
      'grassland-on-foot': foot(GRASS),
      'grassland-close-ground': { site: GRASS, km: 0.0017, look: -0.9 },
      'alpine-on-foot': foot(ALPINE),
    },
  },
  // wind-laid sand on a dry world's flat ground (relief.js's duneAt): Ossa, a desert world whose share is all sand
  dunes: {
    at: 'u1:mw:0:1', old: ['relief'], new: ['relief', 'dunes'], low: 'dunes-from-300m',
    shots: {
      'dune-sea-from-orbit': { site: ERG, orbit: 1.6 },
      'dune-sea-from-60km': { site: ERG, km: 60, look: -0.45 },
      'dune-sea-from-2km': { site: ERG, km: 2, look: -0.28, shimmer: true },
      'dunes-from-300m': { site: ERG, km: 0.3, look: -0.3 },
      'dunes-from-300m-across-the-wind': { site: ERG, km: 0.3, look: -0.3, heading: 1.57 },
      'dunes-on-foot': foot(ERG),
      'dunes-on-foot-at-dusk': { ...foot(ERG, 1.57), time: 'dusk' },
      'sand-close-ground': { site: ERG, km: 0.0017, look: -0.9 },
      'second-place-from-2km': { site: [150, -30], km: 2, look: -0.28 },
    },
  },
  // an ice world as the site draws it today (its level table's switches), against the same with the near
  // ground's layers and the relief: the owner's low flight of 2026-12-16 (8 m over the ice)
  ice: {
    at: 'u1:mw:1:5', old: ['plants', 'sea-optics', 'air', 'clouds'], new: (process.env.NEW ?? 'plants,sea-optics,air,clouds,cover,relief').split(','), low: 'ice-from-8m',
    shots: {
      'ice-from-2km': { site: [20, 30], km: 2, look: -0.28, shimmer: true },
      'ice-from-100m': { site: [20, 30], km: 0.1, look: -0.3 },
      'ice-from-8m': { site: [20, 30], km: 0.008, look: -0.25 },
      'ice-on-foot': foot([20, 30]),
      'ice-close-ground': { site: [20, 30], km: 0.0017, look: -0.9 },
      'ice-from-8m-low-sun': { site: [20, 30], km: 0.008, look: -0.25, time: 'low' },
      'ice-from-8m-across-low-sun': { site: [20, 30], km: 0.008, look: -0.25, heading: 1.57, time: 'low' },
      'ice-on-foot-low-sun': { ...foot([20, 30], 1.57), time: 'low' },
      'ice-close-ground-low-sun': { site: [20, 30], km: 0.0017, look: -0.9, heading: 1.57, time: 'low' },
      'ice-from-orbit': { site: [20, 30], orbit: 1.6 },
      'second-place-from-8m': { site: [150, -30], km: 0.008, look: -0.25 },
    },
  },
  // a dry world and an airless one as the site draws them, without and with their kind's own near ground
  // (cover.js's COVER_KINDS): Ossa away from its sand seas, and Talyra
  dry: kind('u1:mw:0:1', [150, -30], [60, 10], 'dry'),
  airless: kind('u1:mw:8:0', [20, 30], [150, -30], 'rock'),
  relief: {
    at: PELARA, old: [], new: ['relief'], low: 'grassland-from-2km',
    shots: {
      'alpine-from-orbit': { site: ALPINE, orbit: 1.6 },
      'alpine-from-60km': { site: ALPINE, km: 60, look: -0.45 },
      'grassland-from-2km': { site: GRASS, km: 2, look: -0.28, shimmer: true },
      'jungle-from-2km': { site: JUNGLE, km: 2, look: -0.28, shimmer: true },
      'grassland-on-foot': foot(GRASS),
      'grassland-close-ground': { site: GRASS, km: 0.0017, look: -0.9 },
      'alpine-on-foot': foot(ALPINE),
    },
  },
  drainage: {
    at: PELARA, old: ['relief'], new: ['relief', 'drainage'], low: 'jungle-from-2km',
    shots: {
      'jungle-from-orbit': { site: JUNGLE, orbit: 1.6 },
      'jungle-from-120km': { site: JUNGLE, km: 120, look: -0.6 },
      'jungle-from-60km': { site: JUNGLE, km: 60, look: -0.45 },
      'jungle-from-2km': { site: JUNGLE, km: 2, look: -0.28, shimmer: true },
      'grassland-from-2km': { site: GRASS, km: 2, look: -0.28, shimmer: true },
      'jungle-on-foot': foot(JUNGLE),
    },
  },
  // streams (the drainage below the network, streams.js) over the network alone: a forest's valleys
  // from 2 km and 100 m, where the coordinator asked frame time old against new, and from orbit to standing
  streams: {
    at: PELARA, old: ['drainage'], new: ['drainage', 'streams'], low: 'forest-from-2km',
    shots: {
      'forest-from-orbit': { site: FOREST, orbit: 1.6 },
      'forest-from-2km': { site: FOREST, km: 2, look: -0.28, shimmer: true },
      'forest-from-100m': { site: FOREST, km: 0.1, look: -0.2 },
      'forest-from-8m': { site: FOREST, km: 0.008, look: -0.12 },
      'forest-standing': foot(FOREST),
      'alpine-from-2km': { site: ALPINE, km: 2, look: -0.28 },
      },
    },
  // the scanned stones (src/astra/stones.js) against rocks.js's fragments: on a rocky alpine slope and on a dry world
  stones: {
    at: PELARA, old: [], new: ['plants'], low: 'alpine-on-foot',
    shots: {
      'alpine-from-orbit': { site: ALPINE, orbit: 1.6 },
      'alpine-from-2km': { site: ALPINE, km: 2, look: -0.28 },
      'alpine-from-30m': { site: ALPINE, km: 0.03, look: -0.35 },
      'alpine-on-foot': foot(ALPINE),
      'alpine-looking-down-at-stones': { site: ALPINE, km: 0.0017, look: -0.5 },
      'grassland-on-foot': foot(GRASS),
    },
  },
  // the stones through a descent, the same ground from 300 m to standing: with the scans they are drawn by
  // distance and size on screen, so none appears or goes as the eye comes down (rocks.js, FAR_REACH)
  'stones-descent': {
    at: PELARA, old: [], new: ['plants'], low: 'alpine-from-150m',
    shots: {
      'alpine-from-orbit': { site: ALPINE, orbit: 1.6 },
      'alpine-from-2km': { site: ALPINE, km: 2, look: -0.28 },
      'alpine-from-300m': { site: ALPINE, km: 0.3, look: -0.35 },
      'alpine-from-150m': { site: ALPINE, km: 0.15, look: -0.35 },
      'alpine-from-80m': { site: ALPINE, km: 0.08, look: -0.35 },
      'alpine-from-30m': { site: ALPINE, km: 0.03, look: -0.35 },
      'alpine-on-foot': foot(ALPINE),
      'grassland-on-foot': foot(GRASS),
    },
  },
  'stones-dry': {
    at: 'u1:mw:0:1', old: ['relief'], new: ['relief', 'plants'], low: 'dry-on-foot',
    shots: {
      'dry-from-orbit': { site: [150, -30], orbit: 1.6 },
      'dry-from-2km': { site: [150, -30], km: 2, look: -0.28 },
      'dry-on-foot': foot([150, -30]),
      'dry-looking-down-at-stones': { site: [150, -30], km: 0.0017, look: -0.5 },
      'dunes-on-foot': foot(ERG),
    },
  },
  // a planet as it is flown, height by height: what the site drew before the ground's own switches went on
  // against the same with relief, dunes and cover. An ice world (Kora) and a temperate one.
  // every switch on (the owner, 2026-12-16: "nothing should be switched off"): the visitors' list before it against
  // the site's list (src/lib/space/astraSwitches.js), a world of each kind, from orbit, from 10 km and near the ground, Ultra and Low each
  ...Object.fromEntries([['dry', 'u1:mw:0:1', [150, -30], ERG], ['ice', 'u1:mw:0:6', [40, 20], [-120, -35]], ['rock', 'u1:mw:8:0', [20, 30], [-120, -35]], ['lava', 'u1:mw:0:0', [150, -30], [-60, 10]], ['wet', PELARA, ALPINE, FOREST]].map(([kind, at, site, second]) => [`every-switch-${kind}`, {
    at, old: VISITORS_BEFORE, new: [...ELEVATE], low: 'from-100m', lows: ['from-orbit', 'from-10km', 'from-100m'],
    shots: { 'from-orbit': { site, orbit: 1.6 }, 'from-10km': { site, km: 10, look: -0.35 }, 'from-100m': { site, km: 0.1, look: -0.2 }, standing: foot(site), 'second-place-from-10km': { site: second, km: 10, look: -0.35 } },
  }])),
  'flight-ice': { at: 'u1:mw:0:6', old: HOSTED, new: [...HOSTED, 'relief', 'dunes', 'cover'], low: 'from-8m', shots: descent([40, 20], [-120, -35]) },
  'flight-temperate': { at: PELARA, old: HOSTED, new: [...HOSTED, 'relief', 'dunes', 'cover'], low: 'from-8m', shots: descent(GRASS, ALPINE) },
  // the near ground as the world's own ground (Astra's 'true-ground') against the eye's tangent plane, on the
  // ground the flight draws with relief, dunes and cover on: Kora, an ice world, low over its hills
  'true-ground': {
    at: 'u1:mw:0:6', old: [...HOSTED, 'relief', 'dunes', 'cover'], new: [...HOSTED, 'relief', 'dunes', 'cover', 'true-ground'], low: 'from-100m',
    shots: {
      'from-orbit': { site: [40, 20], orbit: 1.6 },
      'from-2km': { site: [40, 20], km: 2, look: -0.28 },
      'from-300m': { site: [40, 20], km: 0.3, look: -0.12 },
      'from-100m': { site: [40, 20], km: 0.1, look: -0.1 },
      'from-30m': { site: [40, 20], km: 0.03, look: -0.08 },
      'from-30m-across': { site: [40, 20], km: 0.03, look: -0.08, heading: 1.57 },
      'standing': foot([40, 20]),
      'second-place-from-30m': { site: [-120, -35], km: 0.03, look: -0.08 },
    },
  },
  // one world of each kind (scripts/astra-judge/worlds.json): its rocky alpine slope beside a grassland, a dry world,
  // an ice world, an airless one
  'layers-temperate': layers(PELARA, ALPINE, GRASS),
  'layers-dry': layers('u1:mw:0:1', [150, -30], ERG),
  'layers-ice': layers('u1:mw:1:5', [20, 30], [-60, 10]),
  'layers-airless': layers('u1:mw:8:0', [30, 10], [-100, -20]),
};

/** The pictures a subject gets: every angle on Ultra, one on Low (or those its `lows` name), each old then new. */
export function plan(subject, only = []) {
  const s = SUBJECTS[subject];
  if (!s) throw new Error(`no such subject: ${subject} (one of ${Object.keys(SUBJECTS).join(', ')})`);
  const names = Object.keys(s.shots).filter((n) => !only.length || only.includes(n));
  const rows = names.map((name) => ({ name, level: 'ultra', quality: 1, ...s.shots[name] }));
  // (Low once, at the subject's `low`, or at each of its `lows`)
  for (const low of s.lows ?? [s.low]) if (names.includes(low)) rows.push({ name: low, level: 'low', quality: 0.5, ...s.shots[low] });
  return rows;
}

const raw = async (png) => {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};
// eight more frames (after a camera is placed, when one is given), then the canvas as raw pixels
async function grab(page, shot, ground) {
  if (shot) await page.evaluate((s) => window.proof.place(s), shot);
  // a sourced species (src/astra/sourced.js) loads after the first frame: its files in before the count starts
  await page.waitForFunction(() => !window.__ASTRA_SOURCED__?.pending && !window.__ASTRA_STONES__?.pending, null, { timeout: 600000, polling: 500 }).catch(() => {});
  const start = await page.evaluate(() => window.proof.frames);
  const settled = await page.waitForFunction(([from, g]) => window.proof.frames >= from + 8 && (!g || window.proof.terrain !== false), [start, ground], { timeout: 1800000, polling: 500 }).then(() => true).catch(() => false);
  const url = settled ? await page.evaluate(() => document.getElementById('host').toDataURL('image/png')).catch(() => null) : null;
  return url ? raw(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')) : null;
}

async function main() {
  const subject = process.argv[2];
  const S = SUBJECTS[subject];
  const rows = plan(subject, (process.env.ONLY ?? '').split(',').filter(Boolean));
  const [W, H] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
  const FRAMES = Number(process.env.FRAMES ?? 40);
  const TURN = (0.004 * 512) / W;
  const OUT = process.env.OUT ?? join(ROOT, 'lab/astra-cover-proof', subject);
  mkdirSync(OUT, { recursive: true });
  const HOST_AT = `lab/astra-cover-proof/host-${process.pid}`;
  const HOST = join(ROOT, HOST_AT);
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const exe = process.env.CHROME ?? findChromium() ?? ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const warned = [], broken = [];
  const result = { subject, at: S.at, size: [W, H], old: S.old, new: S.new, materials: S.materials ?? null, warned, broken, pictures: [] };
  for (const side of (process.env.SIDES ?? 'old,new').split(',')) {
    // the page and its copy of Astra, with this side's switches written in before its modules load
    rmSync(HOST, { recursive: true, force: true });
    mkdirSync(HOST, { recursive: true });
    cpSync(join(ROOT, 'src/astra'), join(HOST, 'src'), { recursive: true, filter: (f) => !f.includes(`${sep}tests`) });
    cpSync(join(ROOT, 'scripts/astra-cover-proof/host.js'), join(HOST, 'host.js'));
    writeFileSync(join(HOST, 'index.html'), readFileSync(join(ROOT, 'scripts/astra-cover-proof/index.html'), 'utf8').replace('globalThis.__ASTRA_ELEVATE__ = [];', `globalThis.__ASTRA_ELEVATE__ = ${JSON.stringify(S[side])};`));
    const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    const errors = [];
    // said as it happens too, so a run that never settles still shows why
    page.on('pageerror', (e) => { errors.push(String(e.message ?? e)); console.error(side, 'page error:', String(e.message ?? e).slice(0, 400)); });
    // a program that did not compile draws nothing true: the run fails and says which
    page.on('console', (m) => { if (m.type() === 'error' && /Shader Error|not compiled/.test(m.text())) { broken.push(`${side}: ${m.text().slice(0, 600)}`); console.error(side, m.text().slice(0, 1500)); } });
    // what the page warned of (a world's materials refused, a map that did not load), kept with the result
    page.on('console', (m) => { if (m.type() === 'warning' && /^Astra: /.test(m.text())) { warned.push(`${side}: ${m.text()}`); console.log(side, m.text()); } });
    await page.goto(`${base}/${HOST_AT}/index.html?at=${encodeURIComponent(S.at)}&side=${side}${side === 'new' && S.materials ? `&materials=${encodeURIComponent(JSON.stringify(S.materials))}` : ''}`);
    const up = await page.waitForFunction(() => window.proof?.ready || window.proof?.errors?.length, null, { timeout: 2400000, polling: 1000 }).then(() => true).catch(() => false);
    const failed = await page.evaluate(() => window.proof?.errors ?? ['the page never made window.proof']).catch((e) => [String(e)]);
    if (!up || failed.length) { result.pictures.push({ side, error: failed.join('; ') || 'not up', pageErrors: errors.slice(0, 6) }); await page.context().close(); continue; }
    for (const shot of rows) {
      const file = `${subject}.${shot.name}.${shot.level}.${side}.png`;
      const spot = await page.evaluate((s) => window.proof.place(s), shot);
      // a sourced species (src/astra/sourced.js) loads after the first frame: its files in before the count starts
    await page.waitForFunction(() => !window.__ASTRA_SOURCED__?.pending && !window.__ASTRA_STONES__?.pending, null, { timeout: 600000, polling: 500 }).catch(() => {});
      const start = await page.evaluate(() => window.proof.frames);
      // settled: frames drawn since the camera was placed, and over the ground its tiles ready
      const settled = await page.waitForFunction(([from, ground]) => window.proof.frames >= from + 8 && (!ground || window.proof.terrain !== false), [start, !shot.orbit], { timeout: 1800000, polling: 500 }).then(() => true).catch(() => false);
      // a world's own scans are built beside Astra's and swapped in when decoded: wait for them once
      // (a kind's own ground, cover.js's COVER_KINDS, is swapped in the same way: SWAP_MS asks for the wait)
      if (side === 'new' && (S.materials || process.env.SWAP_MS) && !result.swapped) { await page.waitForTimeout(Number(process.env.SWAP_MS ?? 20000)); result.swapped = true; }
      const cost = await page.evaluate((n) => window.proof.time(n), FRAMES).catch((e) => ({ error: String(e) }));
      const url = await page.evaluate(() => document.getElementById('host').toDataURL('image/png')).catch(() => null);
      const ok = !!url && url.length > 1000;
      const measures = {};
      if (ok) {
        const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
        writeFileSync(join(OUT, file), png);
        const a = await raw(png);
        if (!shot.orbit && shot.km < 0.002) {
          measures.nearBlack = holes(a);
          // the judge's tiling and straight-line measures, at the judge's size (their limits are tuned to 512 px)
          const small = await raw(await sharp(png).resize(512).png().toBuffer());
          const top = aerial(small)?.horizonRow ?? Math.floor(small.height * 0.2);
          const n = Math.min(256, 2 ** Math.floor(Math.log2(Math.min(small.width, small.height - top))));
          measures.repetition = repetition(small, { x: Math.floor((small.width - n) / 2), y: Math.max(top, small.height - n), n });
          const line = straightness(small, { top: top + 12 });
          measures.straight = { line: line.line, axial: line.axial };
        }
        if (shot.shimmer) {
          const still = await grab(page, null, false);
          const moved = await grab(page, { ...shot, heading: (shot.heading ?? 0) + TURN }, true);
          if (still && moved) {
            const x = shimmerExcess(a, still, moved);
            measures.shimmer = { turn: TURN, moved: x.moved.ratio, still: x.still.ratio, excess: x.excess, visible: x.moved.visible, measurable: x.measurable };
          }
        }
      }
      result.pictures.push({ file, side, angle: shot.name, level: shot.level, switches: S[side], spot, settled, ok, ...cost, ...measures });
      console.log(file, ok ? 'ok' : 'NOT CAPTURED', settled ? 'settled' : 'NOT SETTLED', JSON.stringify({ ...cost, ...measures }));
    }
    await page.context().close();
  }
  writeFileSync(join(OUT, 'result.json'), `${JSON.stringify(result, null, 1)}\n`);
  await browser.close();
  await server.close();
  rmSync(HOST, { recursive: true, force: true });
  if (broken.length) console.error(`a program did not compile:\n${broken[0]}`);
  if (broken.length || result.pictures.some((p) => !p.ok || !p.settled)) process.exit(1);
}

// run as a script (a test imports the plan alone; a path compared with argv would differ on the desktop's Windows)
if (!process.env.VITEST) await main();

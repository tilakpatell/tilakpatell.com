// The city in Astra's renderer (render.js), under elevated('city'): the names
// of the uniforms the city's chunk reads, and each frame's values for the
// world in view. A world has a city when its row carries a `city` profile
// (districts.js's gridOf reads it). The near districts' tables are made round
// the eye and kept while the eye stays within REPACK metres of where they were
// made; the eye's place in their frame, the sun and the windows' share are set
// every frame. The tables are made on the page's thread for now: a worker
// makes them before the switch is on for visitors.
import { CITY_COUNT, cityForAstra } from './astra.js';
import { gridOf } from './districts.js';
import { litShare } from './lights.js';

export { CITY_COUNT };
// How far the eye may move from where the tables were made before they are made again.
export const REPACK = 1500;

export const CITY_UNIFORMS = Object.freeze('uCtDir uCtLots uCtGrid uCtRange uCtCut uCtDirSize uCtTurn uCtAt uCtStack uCtShaft uCtSeed uCtLook uCtHub uCtHubB uCtTrench uCtTrenchW uCtLanes uCtTime uCsSun uCsLit uCsGlow uCsMirror uCsPixel uCsRise uCsEyeDir uCsE1 uCsE2 uCfSeed uCfNs uCfRadius uCfFloor uCfCapital uCaE1 uCaE2 uCaUp uCaEye uCaMetres uCaOn'.split(' '));

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The local hour the sun's height above a place stands for, on the evening
// side: 12 with the sun overhead, 18 at the horizon, midnight under the feet.
export const hourOf = (sunSine) => 12 + 12 * Math.acos(Math.min(1, Math.max(-1, sunSine))) / Math.PI;

// `makeTexture(data, width, height)` gives the renderer's float texture (THREE.DataTexture in render.js).
// A proof may give the world in view a scratch city without changing any row:
// the page sets globalThis.__ASTRA_CITY__ to a profile before Astra loads (as it
// asks for switches with __ASTRA_ELEVATE__), and only with the switch on.
const scratch = () => { try { return globalThis.__ASTRA_CITY__ ?? null; } catch { return null; } };

export function cityHost(makeTexture) {
  let world = null, grid = null, made = null;
  return function cityVars(o, eye, light, { clearance = 0, time = 0, pixel = 0.0012 } = {}) {
    const profile = o?.city ?? (o && typeof o.k === 'number' ? scratch() : null);
    if (!profile) return { uCaOn: 0 };
    if (world !== o) { world = o; grid = gridOf(profile, o.r); made = null; }
    const R = grid.radius, len = Math.hypot(eye[0], eye[1], eye[2]), dir = eye.map((x) => x / len);
    // The city's ground is the ground under the eye when the tables were made.
    const ground = (len - 1 - Math.max(0, clearance)) * R;
    if (!made || Math.acos(Math.min(1, dot(dir, made.dir))) * R > REPACK) {
      const built = cityForAstra(grid, dir, { altitude: 0, count: CITY_COUNT, sun: light });
      made = { dir, ground, built, tex: { uCtDir: makeTexture(built.packed.dir, ...built.packed.dirSize), uCtLots: makeTexture(built.packed.lots, ...built.packed.lotsSize) } };
    }
    const u = made.built.uniforms, e1 = u.uCaE1, e2 = u.uCaE2, up = u.uCaUp;
    // The eye in the tables' frame: metres along their axes from the ground point they were made round.
    const E = eye.map((x) => x * R), O = up.map((x) => x * (R + made.ground));
    const rel = [E[0] - O[0], E[1] - O[1], E[2] - O[2]];
    const sunSine = dot(light, dir), share = [litShare(hourOf(sunSine), true), litShare(hourOf(sunSine), false)];
    return {
      ...u, ...made.tex,
      uCaEye: [dot(rel, e1), dot(rel, e2), dot(rel, up)],
      uCsSun: [dot(light, e1), dot(light, e2), dot(light, up)],
      uCsLit: [share[0], share[1], 0, time], uCtTime: [time], uCsPixel: [pixel], uCaOn: [1],
    };
  };
}

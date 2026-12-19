// The live stars, drawn: ./stars.js's book of the Expanse's own systems as
// one set of points, each star's way and light worked out in the vertex
// shader from where the ship is (its sector, and its place in it: whole
// numbers and small ones, so a star keeps still however far out the ship
// is), so a cruise slides the near stars past the far ones with no buffer
// written. A buffer is written only when a sector's stars arrive: as the
// ship crosses into a sector the ones left behind are asked for again
// (`ask`, the Expanse's worker pool), a few hundred sectors an ask, and
// each answer goes into its own blocks alone.
//
// Each system keeps the same light, focus beat and point on all tiers:
// Astra’s (lib/three/starLook.js). Every tier adds its faint travelling
// neighbours beyond the local HYG survey (./starNeighbours.js).
//
// starCount({ small, level }) → how many stars the book holds a tier
// createStarField({ small, level, universe, ask }) → { points, count, book,
//   setVantage(vantage, catalogGain), setRatio(r), setPlace([x, y, z], centre = the same) (where the ship is; `centre`, where its stars are asked
//   for: a jump's far end, while its tunnel plays), setTime(t, live = true), focus(id | null),
//   targets(point, opts) (the book's), tintOf(id) → its tint ([r, g, b], linear) | null, settled(),
//   setOut(test), stepOut(dt) (a star `test({ id, at })` calls gone has its light put out, looked at each second),
//   version() (a number that changes when stars arrive), dispose() }
//   ask(msg) → Promise<answer | null> | null (null: no pool yet, asked again next frame); ask.chunk, how many
//   sectors an ask (fewer where there is no worker and the asking is done here)

import * as THREE from 'three';
import { STAR_FRAG, STAR_OUT, STAR_UNIFORMS, starDefines, starUniforms } from '../../../lib/three/starLook';
import { SECTOR, sectorAt } from '../../../lib/space/address';
import { LEAD, UNIVERSE } from '../../expanse/shared/gen';
import { SEEN_GLSL, seenUniforms } from './seen';
import { skyMaterial } from './shaders';
import { createNeighbours } from './starNeighbours';
import { STAR_SKY, createStarBook, starReach } from './stars';

const SKY_R = 5200 * 0.98; // (just inside the band's sphere: galaxy/sky.js's stars' own)
const CHUNK = 512;
const OUT_EVERY = 1; // (seconds between looks for a gone star)
export const SWEEP_SLICE = 1500; // (stars inspected per sweepOut call)

export const starCount = ({ small = false, level = null } = {}) => (2 * starReach({ small, level }) + 1) ** 3 * LEAD;

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const STAR_VERT = /* glsl */ `
attribute vec3 aCell; // its sector
attribute vec4 aLook; // its tint, and its light
uniform vec3 uCamCell; // the ship's sector
uniform vec3 uCamOff;  // and its place in it, in sectors
${STAR_UNIFORMS}
${SEEN_GLSL}
${STAR_OUT}
void main() {
  // (whole sectors taken from whole sectors first: what is left is small, wherever in the universe this is)
  vec3 rel = (aCell - uCamCell) + (position - uCamOff);
  float d = max(length(rel), 1e-5);
  float stops = log2(max(aLook.w * STAR_LIGHT / (d * d), 1e-4));
  float fade = (1.0 - smoothstep(STAR_FAR0, STAR_FAR1, d)) * smoothstep(STAR_NEAR0, STAR_NEAR1, d) * step(1e-6, aLook.w);
  float seed = fract(sin(dot(mod(aCell, 64.0) + position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  // (kept only if it would still be drawn seenStops() fainter: sky/seen.js)
  fade *= step(0.0, STAR_B0 + STAR_B1 * (stops - seenStops()));
  starOut(rel / d, stops, aLook.rgb, seed, fade);
}`;

export function createStarField({ small = false, level = null, universe = UNIVERSE, ask = null } = {}) {
  // (Astra's travelling neighbours on every level, a small screen too)
  const detailed = Boolean(level);
  const book = createStarBook({ reach: starReach({ small, level }), most: LEAD });
  const geometry = new THREE.BufferGeometry();
  const attrs = { position: new THREE.BufferAttribute(book.at, 3), aCell: new THREE.BufferAttribute(book.cell, 3), aLook: new THREE.BufferAttribute(book.look, 4) };
  for (const [name, a] of Object.entries(attrs)) {
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
  }
  const material = skyMaterial({
    name: 'sky.stars',
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    defines: { ...starDefines(SKY_R), STAR_LIGHT: glsl(STAR_SKY.light), STAR_NEAR0: glsl(STAR_SKY.near[0]), STAR_NEAR1: glsl(STAR_SKY.near[1]), STAR_FAR0: glsl(book.far * STAR_SKY.edge), STAR_FAR1: glsl(book.far) },
    uniforms: { ...starUniforms(), ...seenUniforms(), uCamCell: { value: new THREE.Vector3() }, uCamOff: { value: new THREE.Vector3() } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -19;
  const u = material.uniforms;
  const neighbours = detailed ? createNeighbours(universe, u.uDpr) : null;
  if (neighbours) points.add(neighbours.points);
  let gone = false;
  let flying = false; // an ask out
  let serial = 0;
  let focused = null;
  let version = 0; // (each answer written in is another)

  const refocus = () => {
    u.uFocus.value = focused ? book.vertexOf(focused) : -1;
  };
  const flushRange = (attr, lo, hi) => {
    if (hi > lo) attr.addUpdateRange(lo * attr.itemSize, (hi - lo) * attr.itemSize);
  };
  const wrote = (ranges) => {
    if (!ranges.length) return;
    let lo = Infinity;
    let hi = -Infinity;
    for (const [first, n] of ranges) {
      if (!(n > 0)) continue;
      if (first < lo) lo = first;
      if (first + n > hi) hi = first + n;
    }
    if (!(hi > lo)) return;
    flushRange(attrs.position, lo, hi);
    flushRange(attrs.aCell, lo, hi);
    flushRange(attrs.aLook, lo, hi);
    for (const a of Object.values(attrs)) a.needsUpdate = true;
    version++;
    refocus();
  };
  // A star gone (blown by the planet powers, torn up by the Maw) shines no more here either: `out(system)` (the
  // scene's: the expanse's own disturb) is asked every OUT_EVERY seconds in SWEEP_SLICE slices, with { id, at }
  // (at in the map's units), and its light is kept to give back when it is there again. A sector written again
  // lights its stars afresh, and a later slice puts a gone one out again.
  let outTest = null;
  let outIn = 0;
  let sweepAt = 0;
  const outs = new Map(); // v → [id, its light]
  const sys = { id: null, at: [0, 0, 0] };
  const look = book.look;
  const placed = (v) => {
    for (let j = 0; j < 3; j++) sys.at[j] = (book.cell[v * 3 + j] + book.at[v * 3 + j]) * SECTOR;
    return sys;
  };
  // (every star put out lit again: the test changed, and the next look puts out what it calls gone)
  const giveBack = () => {
    if (!outs.size) return;
    let lo = Infinity;
    let hi = -Infinity;
    for (const [v, [id, w]] of outs) {
      if (look[v * 4 + 3] !== 0 || !book.holds(v, id)) continue;
      look[v * 4 + 3] = w;
      if (v < lo) lo = v;
      if (v + 1 > hi) hi = v + 1;
    }
    outs.clear();
    if (!(hi > lo)) return;
    flushRange(attrs.aLook, lo, hi);
    attrs.aLook.needsUpdate = true;
    version++;
  };
  const sweepOut = () => {
    let changed = false;
    let lo = Infinity;
    let hi = -Infinity;
    const mark = (v) => {
      if (v < lo) lo = v;
      if (v + 1 > hi) hi = v + 1;
    };
    for (const [v, [id, w]] of outs) {
      // (another star there now, or its sector written again: let go)
      if (look[v * 4 + 3] !== 0 || !book.holds(v, id)) {
        outs.delete(v);
        continue;
      }
      sys.id = id;
      if (outTest(placed(v))) continue;
      look[v * 4 + 3] = w;
      outs.delete(v);
      mark(v);
      changed = true;
    }
    const end = Math.min(book.verts, sweepAt + SWEEP_SLICE);
    for (let v = sweepAt; v < end; v++) {
      const w = look[v * 4 + 3];
      if (!(w > 0)) continue;
      sys.id = book.idOf(v);
      if (!outTest(placed(v))) continue;
      outs.set(v, [sys.id, w]);
      look[v * 4 + 3] = 0;
      mark(v);
      changed = true;
    }
    sweepAt = end >= book.verts ? 0 : end;
    if (!changed) return;
    flushRange(attrs.aLook, lo, hi);
    attrs.aLook.needsUpdate = true;
    version++;
  };
  // one ask at a time: the next goes when this one is in, for wherever the ship is by then
  const pump = () => {
    if (gone || flying || !ask) return;
    const sectors = book.next(ask.chunk ?? CHUNK);
    if (!sectors) return;
    const answer = ask({ key: `lead:${++serial}`, universe, sectors, most: book.most });
    if (!answer) {
      book.lost(sectors);
      return;
    }
    flying = true;
    Promise.resolve(answer)
      .catch(() => null)
      .then((a) => {
        flying = false;
        if (gone) return;
        if (a) wrote(book.take(a));
        else book.lost(sectors);
      });
  };

  return {
    points,
    count: book.verts,
    book,
    setVantage(vantage, catalogGain) {
      if (!gone) neighbours?.update(vantage, catalogGain);
    },
    setRatio(r) {
      u.uDpr.value = r;
    },
    setPlace(point, centre = point) {
      if (gone || ![0, 1, 2].every((i) => Number.isFinite(point?.[i]))) return;
      const c = sectorAt(point[0], point[1], point[2]);
      u.uCamCell.value.set(c[0], c[1], c[2]);
      u.uCamOff.value.set(point[0] / SECTOR - c[0], point[1] / SECTOR - c[1], point[2] / SECTOR - c[2]);
      book.centre(centre);
      pump();
    },
    setTime(t, live = true) {
      u.uTime.value = t;
      u.uLive.value = live ? 1 : 0;
    },
    // (a gone star's light out: `test` the scene's, null none; then looked at every OUT_EVERY seconds of `dt`)
    setOut(test) {
      outTest = typeof test === 'function' ? test : null;
      outIn = 0;
      sweepAt = 0;
      giveBack();
    },
    stepOut(dt = 0) {
      if (gone || !outTest) return;
      outIn -= dt;
      if (outIn > 0) return;
      outIn = OUT_EVERY;
      sweepOut();
    },
    focus(id) {
      if (id === focused) return;
      focused = id ?? null;
      refocus();
    },
    targets: (point, opts) => (gone ? [] : book.targets(point, opts)),
    tintOf(id) {
      const v = gone || !id ? -1 : book.vertexOf(id);
      return v < 0 ? null : [book.look[v * 4], book.look[v * 4 + 1], book.look[v * 4 + 2]];
    },
    settled: () => gone || (!flying && book.settled()),
    version: () => version,
    dispose() {
      if (gone) return;
      gone = true;
      neighbours?.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

// The nearest generated systems, built whole: the star, a ball of its own
// light that boils (lib/three/starSurface.js) and lights what's near it; its planets on their orbits on the
// shared clock (orbits.js), each lit from it; their moons; a ring for each
// ring band. Built when the camera comes inside a system's build reach (its
// reach and AHEAD of its biggest body's radius more, so no planet of a system
// not built is a disc past 512 px, where a chip's point size can cap it), the
// budget's `systemsBuilt` nearest at most, and let go past 1.3 × its
// reach; between, its bodies are the far layer's discs (discs.js), the
// same size in the same place. Every new mesh is readied (`prepare`: its
// shaders made, its pictures sent) before it's shown.
//
// Each planet and moon wears its own look (lib/space/planetLook.js), its
// ring its giant's bands, lit by its star (ringLook.js); a star is drawn
// with its corona, one draw (lib/three/starSurface.js); a mined-out moon
// has its workings on and round it (workings.js).
// Each turns on an axis of its own (lib/space/spin.js:
// its day and its lean from its id, on the orbits' clock, so every pilot sees
// the same face; a ringed world's axis is its ring's), and takes its star's
// light by the square of how far out it goes round (lib/space/starlight.js):
// the inner worlds bright, the outer ones dim, a moon as its planet.
// TYPE_LOOK: a planet type → the galaxy look it wore before (galaxy/bodies.js's LOOKS)
// STAR_STRENGTH: how strongly a star of a class lights what's near it
// createNear(group, { budget, tier, build = buildBody, prepare = null, dress = null, perFrame = 1, disturb = null }) → {
//   disturb: where a world something has disturbed is (universe/cataclysm/cosmos.js's place: 0 on its
//   orbit, 1 moved, its place written into the one given, 2 gone: not drawn, no solid, and back from it it swells to its size over FORM seconds); null, every one on its orbit.
//   Its optional star(system) → { heat, gone } | null: a star heated swells and blazes (STAR_SWELL) and lights
//   its worlds the brighter; a gone one is hidden, lights nothing, is no solid (nor are its companions, gone with it), and leaves its worlds REMNANT_LIGHT;
//   back from it, it swells to its size over FORM seconds, as a world does (the Maw's wake gone by: universe/mawEats.js)
//   dress(look, opts, build) → body: each planet and moon built through it, if given, with its
//   build and its context in opts.of ({ id, row, system }, a moon's `planet` too), so the scene
//   can dress a body (its map from orbit) without importing the build itself
//   update(systems, cam, t, camera, dt, surfaceTime): systems are addBodies'd rows in the map's space; t the
//   orbit clock, which may stand still (reduced motion, a held pose), dt the frame's own step, surfaceTime the scene clock for the planet textures,
//   built() → Set of system ids drawn whole (every body made and readied; till then its discs show),
//   stars() → [{ id, at, r, colour, strength, reach, system }] (one array, reused; a gone star left out),
//   solids() → [{ id, at, r, reach, sunset? }] (one array, its rows' `at` moved in place; a planet's or moon's
//     `sunset`, its air's, '#rrggbb', or null with none: the light bent into its shadow, universe/keyShade.js),
//   setStep(step): the pace's quality step, 0 to 3: fewer octaves on the ground,
//   make(look, opts) → a body, built and dressed as a planet's is (rogues.js builds its worlds with it),
//   bodies() → the built planets and moons, each { row, body, kind, planet?, system, family, swatch, solid, spin, normal, gone } (one array, reused;
//     swatch: its look's colour, '#rrggbb', for what it throws when it's struck: cataclysm/bursts.js),
//   rings() → the shown rings a ship can fly through, [{ id, at, normal, inner, outer, colours }] in the map's frame
//     (one array, reused: universe/ringScene.js),
//   dispose() }

import * as THREE from 'three';
import { FAMILIES as SHADER_FAMILIES, buildBody } from '../../galaxy/bodies';

// (the body shader's families, its slots and params: what a planet's own look fills)
export { SHADER_FAMILIES };
import { LET_GO, buildReach } from './levels';
import { companionAt, companionsOf } from '../gen/companions';
import { moonAt, orbitAt } from '../gen/orbits';
import { moonRowOf, planetLook, planetRowOf } from '../../../lib/space/planetLook';
import { STAR_CALM, createStarMaterial, starSeed, starShell, starTime } from '../../../lib/three/starSurface';
import { createRingMaterial } from './ringLook';
import { createRingPhoto, ringMode, ringTilt } from './ringPhoto';
import { WORKINGS_SHOW, createWorkings } from './workings';
import { createBelt } from './belt';
import { beltOf } from '../gen/belts';
import { sectorAt } from '../../../lib/space/address.js';
import { generatedRegion } from '../../../lib/space/regions';
import { spinAngle, spinAxis, spinOf, spinQuat } from '../../../lib/space/spin';
import { starHex, starSpectrum } from '../../../lib/space/starSpectrum';
import { fullOf, lightShare } from '../../../lib/space/starlight';

// (the fixed looks generated planets wore before each had its own, planetLook.js: still the
// galaxy looks a type is nearest, for anything that names one)
export { AHEAD, buildReach } from './levels';
export const TYPE_LOOK = {
  rock: 'moon-dust',
  ice: 'hoth',
  gas: 'yavin',
  ringed: 'bespin',
  lava: 'mustafar',
  ocean: 'kamino',
  forest: 'endor',
  desert: 'tatooine',
};
export const STAR_STRENGTH = { O: 0.9, B: 0.9, A: 0.9, F: 0.9, G: 0.9, K: 0.7, M: 0.7, 'white dwarf': 0.4, neutron: 0.4 };
const STAR_GLOW = 3; // (over the bloom's threshold: a star is the brightest thing near it; its surface is lib/three/starSurface.js's)
const COMPANION_LIGHT = 0.6; // (as in flight/skyLook.js, for the same apparent radius as the primary)
// a star heated by something (the vaporiser): its size, its glow and its light on its worlds, each 1 + k · heat²
export const STAR_SWELL = Object.freeze({ size: 0.28, glow: 2.5, light: 1.2 });
export const REMNANT_LIGHT = 0.05; // (what lights a gone star's worlds: the glow of what it left)
// a world back from gone re-forms: it, its ring and its solid swell from nothing to its size over so many
// seconds of the frame's own step, eased (the Maw's wake leaving it, universe/mawEats.js)
export const FORM = 6;
const formed = (k) => Math.max(0.01, k * k * (3 - 2 * k));

// the way round a planet's orbit (orbits.js's turning axis), for its ring's plane
export const axisOf = (p) => {
  const r0 = [p.at[0] - p.centre[0], p.at[1] - p.centre[1], p.at[2] - p.centre[2]];
  const yx = [r0[2], 0, -r0[0]];
  const m = [r0[1] * yx[2] - r0[2] * yx[1], r0[2] * yx[0] - r0[0] * yx[2], r0[0] * yx[1] - r0[1] * yx[0]];
  const l = Math.hypot(m[0], m[1], m[2]);
  return l > 0 ? new THREE.Vector3(m[0] / l, m[1] / l, m[2] / l) : new THREE.Vector3(0, 1, 0);
};
const Z = new THREE.Vector3(0, 0, 1);
// how far out a planet goes round its star (its orbit keeps that distance: orbits.js)
const outOf = (p, s) => Math.hypot(p.at[0] - (p.centre ?? s.at)[0], p.at[1] - (p.centre ?? s.at)[1], p.at[2] - (p.centre ?? s.at)[2]);
const UP = [0, 1, 0];
// a ring's two colours, its bands mixed between them: a giant's palest and darkest bands (any
// other look its swatch and its rock)
const ringColours = (look) => (look.family === 'gas' ? [look.pal.band2, look.pal.band4] : [look.swatch, look.pal.rock ?? look.swatch]);

export function createNear(group, { budget, tier = 'mid', build = buildBody, prepare = null, dress = null, perFrame = 1, disturb = null } = {}) {
  const make = dress ? (look, o) => dress(look, o, build) : build;
  const sharp = tier === 'high' || tier === 'ultra';
  // (`?rings=photo`: the photoreal ring, its world leaned so its star lights one face: ringPhoto.js)
  const photoRings = ringMode() === 'photo';
  const most = Math.max(1, budget?.systemsBuilt ?? 1);
  const built = new Map(); // system id → { system, star, bodies: [{ row, body, kind, planet? }], rings, solids, queue, pending }
  const ids = new Set(); // (the systems whole and shown: their discs give way)
  const starList = [];
  const solidList = [];
  const bodyList = [];
  const ringList = [];
  let step = 0;

  // a mesh shown once it's readied; the system counts it till then
  const show = (o, sys, then = null) => {
    o.visible = false;
    sys.pending++;
    const done = () => {
      o.visible = true;
      sys.pending--;
      then?.();
    };
    const p = prepare?.(o);
    if (p?.then) p.then(done, done);
    else done();
  };

  // A system's star at once (it lights what's near it from the first); its
  // planets, moons and rings a few a frame (perFrame), so a system of fifteen
  // bodies isn't made in one frame. Till every one is made and shown, the
  // system isn't in built() and its bodies are the far layer's discs.
  const buildSystem = (s) => {
    const g = new THREE.Group();
    g.name = `system:${s.id}`;
    g.visible = false;
    group.add(g);
    // (the star and its corona are one draw: lib/three/starSurface.js's shell, fewer triangles than the ball was)
    const starMat = createStarMaterial({ colour: starHex(s.star), seed: starSeed(s.id), glow: STAR_GLOW, corona: true, streamers: tier !== 'low', calm: STAR_CALM[s.star.class] ?? 0 });
    const star = new THREE.Mesh(starShell(), starMat);
    star.name = `star:${s.id}`;
    star.position.set(...s.at);
    star.scale.setScalar(s.star.size);
    // The map already draws and lights the named sun, including both
    // components of the Twins. Build only its new planets here.
    if (!s.host) g.add(star);
    const sys = { system: s, group: g, star, starMat, bodies: [], rings: [], entry: null, solids: [], queue: [], pending: 0, full: fullOf(s.star) };
    if (!s.host) show(star, sys, () => (sys.starReady = true));
    sys.entry = { id: s.id, at: s.at, r: s.star.size, colour: starHex(s.star), strength: STAR_STRENGTH[s.star.class] ?? 0.7, reach: s.reach * 3, full: sys.full, system: s };
    sys.solid = { id: s.id, at: s.at, r: s.star.size, reach: s.star.size * 1.2 };
    if (!s.host) sys.solids.push(sys.solid);
    sys.heat = 0;
    sys.gone = false;
    // (a binary's or trinary's companions, lane 4a's: a star each, the disc's size and colour, so
    // the disc gives way to one like it; made with the star and readied via show() before the group appears)
    sys.companions = companionsOf(s).map((c) => {
      const mat = createStarMaterial({ colour: starHex(c), seed: starSeed(`${s.id}:c${c.k}`), glow: STAR_GLOW, corona: true, streamers: tier !== 'low', calm: STAR_CALM[c.class] ?? 0 });
      const ball = new THREE.Mesh(starShell(), mat);
      ball.name = `companion:${s.id}:${c.k}`;
      ball.scale.setScalar(c.size);
      g.add(ball);
      const solid = { id: `${s.id}:c${c.k}`, at: [0, 0, 0], r: c.size, reach: c.size * 1.2, hot: true }; // (a star: its heat, universe/starHeat.js)
      sys.solids.push(solid);
      const rec = { c, ball, mat, solid, ready: false };
      show(ball, sys, () => (rec.ready = true));
      return rec;
    });
    for (const p of s.planets) {
      sys.queue.push(() => {
        const look = planetLook(planetRowOf(p));
        const body = make(look, { r: p.radius, tier, of: { id: p.id, row: p, system: s } });
        body.group.name = `planet:${p.id}`;
        body.setDetail?.(1 - step * 0.25);
        g.add(body.group);
        const solid = { id: p.id, at: [0, 0, 0], r: p.radius, reach: (body.reach ?? p.radius) * 1.02, sunset: look.atmo?.sunset ?? null }; // (its air's sunset: the light it bends round into its shadow, universe/keyShade.js)
        // (its turn about the way round its orbit, leaned; a ringed world upright in its ring)
        const ringSeed = Number(BigInt.asUintN(32, BigInt(p.seed ?? 0)));
        const spin = spinOf(p.id, { kind: look.family === 'gas' ? 'gas' : 'planet', ...(p.ringBand ? { tilt: photoRings ? ringTilt(ringSeed) : 0 } : {}) });
        const rec = { row: p, body, kind: 'planet', system: s, family: look.family, swatch: look.swatch, solid, spin, normal: axisOf(p).toArray(), share: lightShare(outOf(p, s), sys.full), ready: false, gone: false, form: 1, r0: solid.r, reach0: solid.reach };
        show(body.group, sys, () => (rec.ready = true));
        sys.bodies.push(rec);
        sys.solids.push(solid);
        if (p.ringBand) {
          const { inner, outer } = p.ringBand;
          const photo = photoRings ? createRingPhoto({ inner, outer, radius: p.radius, seed: ringSeed, swatch: look.swatch }) : null;
          const geo = photo ? photo.geometry : new THREE.RingGeometry(inner, outer, 96, 1);
          // (lit by its star, its planet's shadow across it: ringLook.js)
          const mat = photo ? photo.material : createRingMaterial({
            colours: ringColours(look), inner, outer, radius: p.radius,
            seed: Number(BigInt.asUintN(20, BigInt(p.seed ?? 0))) / 1048576,
            survey: sharp,
          });
          const ring = photo ? photo.mesh : new THREE.Mesh(geo, mat);
          ring.name = `ring:${p.id}`;
          // (round its world's equator: its orbit's axis leaned by its world's tilt, 0 unless photo)
          const ringAxis = new THREE.Vector3().fromArray(spinAxis(spin, axisOf(p).toArray()));
          ring.quaternion.setFromUnitVectors(Z, ringAxis);
          g.add(ring);
          // (its plane, radii and colours kept for a ship to fly through: rings(), below)
          const on = { planet: p, ring, geo, mat, photo, rec, ready: false, normal: ringAxis.toArray(), colours: ringColours(look), inner, outer };
          show(ring, sys, () => (on.ready = true));
          sys.rings.push(on);
        }
      });
      for (const m of p.moonList ?? []) {
        sys.queue.push(() => {
          const moonLook = planetLook(moonRowOf(m, p));
          const mb = make(moonLook, { r: m.radius, small: true, tier, of: { id: m.id, row: m, system: s, planet: p } });
          mb.group.name = `moon:${m.id}`;
          mb.setDetail?.(1 - step * 0.25);
          // (a mined-out moon's rigs and tailings ride in its group, so they are readied and shown with it: workings.js)
          const works = createWorkings(m, { tier });
          if (works) mb.group.add(works.mesh);
          g.add(mb.group);
          const ms = { id: m.id, at: [0, 0, 0], r: m.radius, reach: m.radius * 1.05, sunset: moonLook.atmo?.sunset ?? null };
          const rec = { row: m, body: mb, kind: 'moon', planet: p, system: s, family: 'moon', swatch: moonLook.swatch, solid: ms, works, ready: false, gone: false, form: 1, r0: ms.r, reach0: ms.reach, spin: spinOf(m.id, { kind: 'moon' }), normal: UP, share: lightShare(outOf(p, s), sys.full) };
          show(mb.group, sys, () => (rec.ready = true));
          sys.bodies.push(rec);
          sys.solids.push(ms);
        });
      }
    }
    // its belt, if it has one: last, so its planets are in before its rubble (belt.js; a region
    // leans what its belts are, gen/belts.js, and the Core's sector has no region)
    const sec = sectorAt(s.at[0], s.at[1], s.at[2]);
    const row = s.host ? null : beltOf(s, sec.some(Boolean) ? generatedRegion(sec) : null);
    if (row) {
      sys.queue.push(() => {
        const belt = createBelt(row, { tier });
        belt.group.name = `belt:${s.id}`;
        belt.group.position.set(...s.at);
        g.add(belt.group);
        show(belt.group, sys, belt.readied);
        sys.belt = belt;
      });
    }
    built.set(s.id, sys);
  };

  const letGo = (id) => {
    const sys = built.get(id);
    if (!sys) return;
    for (const b of sys.bodies) {
      b.works?.dispose();
      b.body.dispose();
    }
    for (const r of sys.rings) {
      r.geo.dispose();
      r.mat.dispose();
    }
    sys.belt?.dispose();
    sys.starMat.dispose();
    for (const k of sys.companions ?? []) k.mat.dispose();
    sys.group.removeFromParent();
    built.delete(id);
    ids.delete(id);
  };

  const sunDir = new THREE.Vector3();
  const sunColour = new THREE.Color();
  const sun = [{ dir: sunDir, color: sunColour, disc: 0 }];
  const second = { dir: new THREE.Vector3(), color: new THREE.Color(), disc: 0 };
  const pair = [sun[0], second];
  const turn = [0, 0, 0, 1];
  const ringAt = [0, 0, 0];
  const ringLight = new THREE.Color();
  const d2 = (a, c) => (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2;
  const want = [];

  return {
    update(systems, cam, t, camera, dt, surfaceTime = t) {
      // let go what's left behind; then the nearest whose reach holds the camera, up to the budget
      for (const [id, sys] of built) if (d2(sys.system.at, cam) > (buildReach(sys.system) * LET_GO) ** 2) letGo(id);
      want.length = 0;
      for (const s of systems) {
        if (built.has(s.id)) continue;
        const d = d2(s.at, cam);
        const r = buildReach(s);
        if (d <= r * r) want.push(s);
      }
      if (want.length && built.size < most) {
        want.sort((a, b) => d2(a.at, cam) - d2(b.at, cam));
        for (const s of want) {
          if (built.size >= most) break;
          buildSystem(s);
        }
      }
      // a few more bodies made, then whole systems marked so (their discs give way)
      let made = 0;
      for (const sys of built.values()) {
        while (sys.queue.length && made < perFrame) {
          sys.queue.shift()();
          made++;
        }
        const readyNow = !sys.queue.length && sys.pending === 0;
        sys.group.visible = readyNow;
        if (readyNow) ids.add(sys.system.id);
      }
      // everything on its orbit, now
      group.updateWorldMatrix(true, false);
      starList.length = 0;
      solidList.length = 0;
      bodyList.length = 0;
      for (const sys of built.values()) {
        const s = sys.system;
        // (its star as something has left it: heated, or gone)
        const look = disturb?.star?.(s) ?? null;
        const gone = Boolean(look?.gone);
        const heat = gone ? 0 : Math.max(0, Math.min(1, look?.heat ?? 0));
        if (gone !== sys.gone) {
          sys.gone = gone;
          sys.solid.gone = gone;
          if (!gone && sys.starReady) sys.star.visible = true;
          if (!gone) sys.form = 0;
          // (its companions go with it: inside its vapour line, so the front boils them away within a second, cataclysm/stars.js)
          for (const k of sys.companions) k.solid.gone = gone;
        }
        if (gone) sys.star.visible = false; // (every frame: a star readied after it was gone stays hidden)
        // Move both companions before choosing the brighter one at each body.
        const boil = starTime(t);
        sys.starMat.uniforms.uTime.value = boil;
        for (const k of sys.companions) {
          k.ball.visible = !gone && Boolean(k.ready);
          k.mat.uniforms.uTime.value = boil;
          k.ball.position.fromArray(companionAt(k.c, s, t)).toArray(k.solid.at);
        }
        if (heat !== sys.heat) {
          sys.heat = heat;
          const h2 = heat * heat;
          sys.star.scale.setScalar(s.star.size * (1 + STAR_SWELL.size * h2));
          sys.starMat.uniforms.uGlow.value = STAR_GLOW * (1 + STAR_SWELL.glow * h2);
        }
        // (back from gone: its disc swells to its size over FORM seconds, as a world's body does)
        if (!gone && sys.form < 1) {
          sys.form = Math.min(1, sys.form + (dt > 0 ? dt : 0) / FORM);
          sys.star.scale.setScalar(s.star.size * (1 + STAR_SWELL.size * heat * heat) * formed(sys.form));
        }
        const light = gone ? REMNANT_LIGHT : 1 + STAR_SWELL.light * heat * heat;
        for (const b of sys.bodies) {
          bodyList.push(b);
          const at = b.kind === 'planet' ? orbitAt(b.row, t) : moonAt(b.row, b.planet, t);
          // (a world something has disturbed is where the physics has it: hit, held, knocked loose,
          // or gone, and then it's neither drawn nor solid, and no landing finds it)
          const gone = disturb ? disturb.place(b.row, b.kind === 'moon' ? b.planet : null, s, at, t) === 2 : false;
          if (gone !== b.gone) {
            b.gone = gone;
            b.solid.gone = gone;
            if (!gone && b.ready) b.body.group.visible = true;
            if (!gone) b.form = 0;
          }
          if (gone) {
            b.body.group.visible = false;
            continue;
          }
          if (b.form < 1) {
            b.form = Math.min(1, b.form + (dt > 0 ? dt : 0) / FORM);
            const k = formed(b.form);
            b.body.group.scale.setScalar(k);
            b.solid.r = b.r0 * k;
            b.solid.reach = b.reach0 * k;
          }
          b.body.group.position.set(at[0], at[1], at[2]);
          b.solid.at[0] = at[0];
          b.solid.at[1] = at[1];
          b.solid.at[2] = at[2];
          spinQuat(b.spin, spinAngle(b.spin, t), b.normal, turn);
          b.body.group.quaternion.set(turn[0], turn[1], turn[2], turn[3]);
          // (the way to its star, in the world's axes: the body's shader reads it there, and the map
          // this group is in turns with the ship, so left in the map's a world's day side swung
          // round with your heading and seldom faced its star)
          sunDir.set(s.at[0] - at[0], s.at[1] - at[1], s.at[2] - at[2]);
          // Astra's apparent stellar radius before rotating into the map's axes.
          // Use the current separation, including a moon's motion round its planet.
          let sources = sun;
          if (sharp) {
            const distance = Math.max(1e-6, sunDir.length());
            sun[0].disc = sys.gone ? 0 : Math.min(.3, sys.star.scale.x / distance);
            if (!sys.gone && sys.companions.length) {
              // Flight's second light goes by apparent radius relative to the primary.
              // A trinary can change which star fills this slot as the orbits turn.
              let best = null, disc = 0;
              for (const k of sys.companions) {
                const radius = k.c.size / Math.max(1e-6, k.ball.position.distanceTo(b.body.group.position));
                if (radius > disc) {
                  disc = radius;
                  best = k;
                }
              }
              second.dir.subVectors(best.ball.position, b.body.group.position).transformDirection(group.matrixWorld);
              second.color.set(starHex(best.c)).multiplyScalar(b.share * COMPANION_LIGHT * Math.min(1, disc * distance / s.star.size));
              second.disc = Math.min(.3, disc);
              sources = pair;
            }
          }
          sunDir.transformDirection(group.matrixWorld);
          const spectrum = sharp && starSpectrum(s.star.class);
          if (spectrum) sunColour.fromArray(spectrum);
          else sunColour.set(s.star.color);
          sunColour.multiplyScalar(b.share * light);
          b.body.setSuns(sources);
          b.body.update(surfaceTime, camera, dt);
          // (drawn only from near enough to be more than a pixel. Till its moon is readied it is left
          // as it was made, shown, so its program is made with the moon's: the moon's group is hidden
          // till then, so nothing of it is drawn)
          if (b.works && b.ready) b.works.show(d2(at, cam) <= (WORKINGS_SHOW * b.row.radius) ** 2);
        }
        for (const r of sys.rings) {
          // (round its planet, wherever that is now; gone with it)
          if (r.rec.gone) {
            r.ring.visible = false;
            continue;
          }
          if (r.ready) r.ring.visible = true;
          r.ring.scale.setScalar(r.rec.body.group.scale.x);
          const at = r.rec.body.group.position;
          r.ring.position.copy(at);
          at.toArray(ringAt);
          r.mat.uniforms.uSun.value.set(s.at[0] - ringAt[0], s.at[1] - ringAt[1], s.at[2] - ringAt[2]).normalize().transformDirection(group.matrixWorld);
          if (r.photo) {
            // (its star's light on it, as on its planet; the star's disc for the planet's shadow's edge)
            const spectrum = sharp && starSpectrum(s.star.class);
            if (spectrum) ringLight.fromArray(spectrum);
            else ringLight.set(s.star.color);
            const far = Math.hypot(s.at[0] - ringAt[0], s.at[1] - ringAt[1], s.at[2] - ringAt[2]);
            r.photo.update({ sun: r.mat.uniforms.uSun.value, colour: ringLight.multiplyScalar(r.rec.share * light), disc: sys.gone ? 0 : sys.star.scale.x / Math.max(1e-6, far) });
          }
        }
        sys.belt?.update(t, cam);
        if (!gone && !s.host) starList.push(sys.entry);
        for (const so of sys.solids) if (!so.gone) solidList.push(so);
      }
    },
    built: () => ids,
    make,
    stars: () => starList,
    solids: () => solidList,
    bodies: () => bodyList,
    // the built systems' rings a ship can fly through, in the group's frame, where update last put
    // them: [{ id, at, normal, inner, outer, colours }] (universe/ringScene.js)
    rings() {
      ringList.length = 0;
      for (const sys of built.values()) {
        for (const r of sys.rings) {
          if (!r.ring.visible || r.rec.form < 1) continue; // (one re-forming is no ring to fly through yet)
          const at = r.ring.position;
          ringList.push({ id: `ring:${r.planet.id}`, at: [at.x, at.y, at.z], normal: r.normal, inner: r.inner, outer: r.outer, colours: r.colours });
        }
      }
      return ringList;
    },
    setStep(k) {
      step = Math.max(0, Math.min(3, k | 0));
      for (const sys of built.values()) for (const b of sys.bodies) b.body.setDetail?.(1 - step * 0.25);
    },
    dispose() {
      for (const id of [...built.keys()]) letGo(id);
      starList.length = 0;
      solidList.length = 0;
      bodyList.length = 0;
    },
  };
}

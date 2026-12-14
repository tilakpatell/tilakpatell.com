// The universe map's sky: the Star Wars galaxy's, seen from where the ship
// is. Its band, its heart, the regions' gas and its live stars are ./sky/'s,
// drawn from the ship's place: home is where Kashyyyk is in the galaxy, the
// heart is a place you can fly at (./sky/place.js), every region's gas is
// on the sky where it really lies (./sky/gas.js), the stars are the
// Expanse's own systems (./sky/stars.js: each one a place the nose can be
// put on and jumped to) and the far galaxies are places too
// (./sky/galaxies.js, ./sky/galaxyField.js): the biggest on the sky with their arms and dust, and every other one
// out to the deep field's reach as the small smudge it is from here (./sky/deep.js, ./sky/deepField.js), each
// dimmed behind the band's own plane. galaxy/sky.js lends its noise and its seed
// (createSky with nothing of its own drawn), so the band is that galaxy's.
// Turning with the map and riding with the camera, as ever. The light the
// nose is on twinkles over it, drawn on the page by the scene, not in here
// (./sky/twinkle.js: the post would soften it).
//
// It follows the ship (update, every frame: the vantage eased, the stars
// from where it is, the gas made again a strip of a face a frame as the
// place changes), and a jump loads it: the band's shapes are made again for where
// the ship comes out, a face a frame behind the jump's flash and tunnel,
// and the page holds the tunnel until `done` (pages/Universe.jsx). Any
// other leap across the map (a portal, a rift) is taken for a jump too.
//
// A cruise makes the band again as well, in the open: every CRUISE the ship
// flies, its shapes are drawn again in place for where it now is, a strip
// of a face a frame (and never in a frame the gas drew a face in). The
// step is small enough that the old shapes and the new differ by a step or
// two of their 8 bits, so a face part made, or a face beside one not yet
// made, shows no edge; a long flight on the pulse drive ends under another
// band with no frame having paid for it.
//
// createMapSky(parent, { renderer, small, level, post, prepFrame, at, lead, out }) → {
//   sky, followDrawn() → the post's ratio,
//   update(camLocal, dt, { reduced }), jumpTo([x, y, z], { done }),
//   targets() → the stars and galaxies bright enough from here to put the nose on ([{ id, at, gen, sky, seen }],
//   looked up again every LOOK the ship flies), focus(id | null) (the one aimed at or gone to: it beats),
//   settled() → whether the sky is whole as it lies from here (made, and no jump's making it again),
//   nameOf(id) → the galaxy's name, where a target's id is the way into one, galaxy() → the id of the one you are in,
//   tintOf(id) → a star of the sky's tint ([r, g, b], linear) | null,
//   lead(msg): the Expanse's asker for the far stars (expanse/shared/space.js's leadAsk; null until there is one),
//   out({ id, at }) → whether a star of the sky is gone (blown, or torn up by the Maw: the scene's, the expanse's own
//   disturb; null, none): its light is put out (./sky/starField.js's stepOut),
//   setStep(step) (the pace's quality step, 0 full: each step down, the makings in the open
//   take a strip more a face, so a chip that is behind pays less of them a frame), dispose() }

import { SECTOR } from '../../lib/space/address';
import { createSky } from '../galaxy/sky';
import { SYSTEMS } from '../galaxy/systems';
import { createBand } from './sky';
import { gasFor } from './sky/gas';
import { createGasPass } from './sky/gasPass';
import { createDeepField } from './sky/deepField';
import { createCatalogSky } from './sky/catalogSky';
import { canSurvey } from './sky/survey';
import { createGalaxyField } from './sky/galaxyField';
import { createStarField } from './sky/starField';
import { vantageAt } from './sky/place';

// a leap: further in a frame than any flying goes, so a jump, a portal or a rift
const LEAP = SECTOR / 2;
// how far the ship flies before its gas is looked up again (the key is coarser still)
const LOOK = 500;
const FACES = 12; // the band's two cubes
// how far the ship flies before the band's shapes are made again for where it
// is: 1,500 over ./sky/place.js's BAND_DRIFT moves the noise by 0.0016, which
// its seven octaves turn into about one step of a field's 255, under what an
// edge between the old and the new would need to show
export const CRUISE = 1500;
const EASE = 3; // the vantage's, a second
const WAIT = 12; // frames a jump waits on the gas before it is finished at once
const STAR_WAIT = 90; // and on the stars of where it comes out (the page lets the tunnel go after two and a half seconds whatever)

// how deep the band's dark is (./sky/index.js's setDeep): 0, the galaxy's own
export const SKY_DEEP = 0;

const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createMapSky(parent, { renderer = null, small = false, level = null, post, prepFrame = () => Promise.resolve(), at = [0, 0, 0], lead = null, out = null }) {
  const sky = createSky({ small, level, renderer, beacons: false, clouds: false, band: false, stars: false });
  sky.setSystem({ ...SYSTEMS.find((s) => s.id === 'kashyyyk'), suns: [] });
  const band = createBand({ renderer, small, level, seed: sky.seed, noise: sky.noise });
  const gas = createGasPass({ renderer, small, level });
  const stars = createStarField({ small, level, ask: lead });
  stars.setOut(out);
  const galaxies = createGalaxyField({ small, level });
  const deep = createDeepField({ small, level });
  const catalog = canSurvey(renderer, small, level) ? createCatalogSky(level) : null;
  // (as the galaxy draws it: its faint glow between and its warmth kept, not
  // taken toward black and dimmed, so the band looks as the Star Wars
  // galaxy's own sky does; the owner's ask, 2026-12-06, over PR #1311's deep)
  band.setDeep(SKY_DEEP);
  sky.group.add(band.mesh);
  sky.group.add(deep.mesh);
  sky.group.add(galaxies.mesh);
  sky.group.add(stars.points);
  if (catalog) sky.group.add(catalog.group);
  // (its stars sized in the pixels the post draws at, which the quality
  // softens over a canvas that keeps its size; told again when that moves:
  // the galaxy's drawnAt.js does the same, kept here rather than reached
  // into, a world's insides being its own)
  let drawnWas = null;
  const followDrawn = () => {
    const r = post.ratio;
    if (r !== drawnWas) {
      drawnWas = r;
      sky.setRatio(r);
      stars.setRatio(r);
    }
    return r;
  };
  followDrawn();
  parent.add(sky.group);

  let gone = false;
  let ready = false; // the shapes made once
  let place = [at[0], at[1], at[2]]; // where the ship was last told to be
  let bakedAt = place; // where the band's shapes were last made for
  let lookedAt = null; // where the gas was last looked up from
  let vantage = vantageAt(place);
  let jump = null; // { point, done, face, gas, waited }
  let cruise = null; // { at, drift, n, parts }: the band being made again in the open, n strips in
  let slow = 1; // (how many times the strips a face, by the pace's step)
  let clock = 0; // (the stars' waver's: this sky's own seconds)
  let aimed = null; // (the targets last made, and where from)
  let aimedAt = null;
  let aimedOf = -1; // (and of which stars: more arrive as the ship flies)
  band.setVantage(vantage);
  stars.setPlace(place);
  galaxies.setPlace(place);
  // (the deep field's first rows made at once, under the map's loading; after that a slab of cells a frame)
  deep.setPlace(place, place, { quick: true });
  let nearRows = null; // (the near field's rows the deep field was last told to leave out)
  const leaveNear = () => {
    if (galaxies.rows() === nearRows) return;
    nearRows = galaxies.rows();
    deep.hide(nearRows.map((g) => g.id));
  };
  leaveNear();
  // (both fields dimmed behind the band's plane, as it lies from here)
  const showBand = (v) => {
    galaxies.setBand(v);
    deep.setBand(v);
  };
  showBand(vantage);

  const showGas = () => {
    const t = gas.textures();
    band.setGas(t.a, t.b, t.mix);
  };
  // (the shapes are twelve faces of deep noise, one long job on the chip:
  // under the intro, in an idle moment and never in the cockpit's launch,
  // as the map's other making is; ./prepFrame.js. For wherever the ship
  // is by then: a pilot who comes back far from home sees that sky first)
  Promise.all([band.prepare(), gas.prepare()])
    .then(() => prepFrame())
    .then(() => {
      if (gone) return;
      vantage = vantageAt(place);
      band.setVantage(vantage);
      band.bake(vantage.drift);
      bakedAt = place;
      gas.want(gasFor(place));
      gas.finish();
      lookedAt = place;
      showGas();
      ready = true;
    });

  const jumpTo = (point, { done = null } = {}) => {
    if (gone) return;
    // (a jump on top of a jump: the first is let go, its page not left holding)
    const before = jump?.done;
    jump = null;
    // (and a making in the open is dropped where it is: its strips are too like the old to show)
    cruise = null;
    before?.();
    const to = [point[0], point[1], point[2]];
    if (!ready || !to.every(Number.isFinite)) {
      // (before the first sky is made, that making is for wherever the ship is by then)
      if (to.every(Number.isFinite)) place = to;
      done?.();
      return;
    }
    jump = { point: to, done, face: away(to, bakedAt) >= LEAP ? 0 : FACES, gas: gasFor(to), waited: 0, stars: 0 };
  };

  return {
    sky,
    followDrawn,
    update(camLocal, dt = 0, { reduced = false } = {}) {
      if (gone) return;
      const cam = [camLocal.x, camLocal.y, camLocal.z];
      if (!cam.every(Number.isFinite)) return;
      if (ready && away(cam, place) >= LEAP && !(jump && away(jump.point, cam) < LEAP)) jumpTo(cam);
      place = cam;
      // (the stars need no making: they are where they are from here; a jump's far end asked for while its tunnel plays)
      clock += Math.max(0, dt);
      stars.setTime(clock, !reduced);
      stars.stepOut(dt);
      stars.setPlace(cam, jump ? jump.point : cam);
      galaxies.setTime(clock, !reduced);
      galaxies.setPlace(cam);
      // (a jump's far end made at once behind its tunnel; on a cruise, a slab of cells a frame once one is crossed)
      deep.setPlace(cam, jump ? jump.point : cam, { quick: Boolean(jump) });
      leaveNear();
      if (!ready) return;
      const at = jump ? jump.point : cam;
      const want = vantageAt(at);
      if (jump || reduced) vantage = want;
      else {
        const k = 1 - Math.exp(-Math.max(0, dt) * EASE);
        const core = vantage.core.map((v, i) => v + (want.core[i] - v) * k);
        const l = Math.hypot(...core) || 1;
        const to = (key) => vantage[key] + (want[key] - vantage[key]) * k;
        const hue = (key) => vantage[key].map((v, i) => v + (want[key][i] - v) * k);
        vantage = { core: core.map((v) => v / l), near: to('near'), side: to('side'), inside: to('inside'), drift: want.drift, band: to('band'), old: hue('old'), young: hue('young'), galaxy: want.galaxy, axis: want.axis };
      }
      band.setVantage(vantage);
      showBand(vantage);
      catalog?.update(vantage, post.ratio);
      if (jump) {
        // a face of the shapes a frame, the gas beside it; all in, the jump is let go
        if (jump.face < FACES) {
          band.bakeFace(jump.face, want.drift);
          jump.face += 1;
          if (jump.face >= FACES) bakedAt = jump.point;
        }
        gas.want(jump.gas);
        gas.step(dt, undefined, true); // (a whole face a frame: nobody sees this one)
        if (jump.face >= FACES && (gas.shown() === jump.gas.key || ++jump.waited > WAIT) && (stars.settled() || ++jump.stars > STAR_WAIT)) {
          gas.finish();
          lookedAt = jump.point;
          const { done } = jump;
          jump = null;
          done?.();
        }
      } else {
        if (!lookedAt || away(cam, lookedAt) >= LOOK) {
          gas.want(gasFor(cam));
          lookedAt = cam;
        }
        gas.step(dt);
        // the band, made again for here once the ship has flown far enough: a
        // strip a frame, all of one making read at one place
        if (!cruise && away(cam, bakedAt) >= CRUISE) cruise = { at: cam, drift: want.drift, n: 0, parts: band.parts * slow };
        if (cruise && !gas.drew()) {
          band.bakeFace(Math.floor(cruise.n / cruise.parts), cruise.drift, undefined, [cruise.n % cruise.parts, cruise.parts]);
          cruise.n += 1;
          if (cruise.n >= FACES * cruise.parts) {
            bakedAt = cruise.at;
            cruise = null;
          }
        }
      }
      showGas();
    },
    jumpTo,
    targets() {
      if (gone) return [];
      if (!aimed || !aimedAt || away(place, aimedAt) >= LOOK || aimedOf !== stars.version()) {
        aimedAt = place;
        aimedOf = stars.version();
        aimed = [...galaxies.targets(), ...stars.targets(place)];
      }
      return aimed;
    },
    focus(id) {
      if (gone) return;
      stars.focus(id);
      galaxies.focus(id);
    },
    nameOf: (id) => (gone ? null : galaxies.nameOf(id)),
    tintOf: (id) => (gone ? null : stars.tintOf(id)),
    galaxy: () => vantage.galaxy,
    settled: () => ready && !jump && !gone,
    setStep(step) {
      slow = 1 + Math.max(0, Math.min(3, Math.floor(step) || 0));
      gas.setSlow(slow);
    },
    dispose() {
      if (gone) return;
      gone = true;
      const done = jump?.done;
      jump = null;
      done?.();
      band.dispose();
      gas.dispose();
      stars.dispose();
      galaxies.dispose();
      deep.dispose();
      catalog?.dispose();
      sky.dispose();
    },
  };
}

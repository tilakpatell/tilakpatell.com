// The universe map's sky: the Star Wars galaxy's, seen from where the ship
// is. Its band, its heart, the regions' gas and its live stars are ./sky/'s,
// drawn from the ship's place: home is where Kashyyyk is in the galaxy, the
// heart is a place you can fly at (./sky/place.js), every region's gas is
// on the sky where it really lies (./sky/gas.js) and the stars are the
// place's own (./sky/stars.js). galaxy/sky.js lends its noise and its seed
// (createSky with nothing of its own drawn), so the band is that galaxy's.
// Turning with the map and riding with the camera, as ever.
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
// createMapSky(parent, { renderer, small, level, post, prepFrame, at }) → {
//   sky, followDrawn() → the post's ratio,
//   update(camLocal, dt, { reduced }), jumpTo([x, y, z], { done }),
//   setStep(step) (the pace's quality step, 0 full: each step down, the makings in the open
//   take a strip more a face, so a chip that is behind pays less of them a frame), dispose() }

import { SECTOR } from '../../lib/space/address';
import { createSky } from '../galaxy/sky';
import { SYSTEMS } from '../galaxy/systems';
import { createBand } from './sky';
import { gasFor } from './sky/gas';
import { createGasPass } from './sky/gasPass';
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

const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createMapSky(parent, { renderer = null, small = false, level = null, post, prepFrame = () => Promise.resolve(), at = [0, 0, 0] }) {
  const sky = createSky({ small, level, renderer, beacons: false, clouds: false, band: false, stars: false });
  sky.setSystem({ ...SYSTEMS.find((s) => s.id === 'kashyyyk'), suns: [] });
  const band = createBand({ renderer, small, level, seed: sky.seed, noise: sky.noise });
  const gas = createGasPass({ renderer, small, level });
  const stars = createStarField({ small, level });
  // (and deep: the galaxy's faint glow between taken toward black, its star
  // clouds kept, so it reads as space, not a lit grey; measured at the far
  // rim, the sky's middle grey 67 of 255 before: the map's lens, PR #1311)
  // (and past that, the whole sky dimmed to under half: the
  // universe is a dark place, its nebulae and its suns the light in it,
  // the owner's ask)
  band.setDeep(2);
  sky.group.add(band.mesh);
  sky.group.add(stars.points);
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
  band.setVantage(vantage);
  stars.setVantage(vantage);
  stars.setPlace(place);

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
    jump = { point: to, done, face: away(to, bakedAt) >= LEAP ? 0 : FACES, gas: gasFor(to), waited: 0 };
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
      // (the stars need no making: they are where they are from here)
      stars.setPlace(cam);
      if (!ready) return;
      const at = jump ? jump.point : cam;
      const want = vantageAt(at);
      if (jump || reduced) vantage = want;
      else {
        const k = 1 - Math.exp(-Math.max(0, dt) * EASE);
        const core = vantage.core.map((v, i) => v + (want.core[i] - v) * k);
        const l = Math.hypot(...core) || 1;
        vantage = { core: core.map((v) => v / l), near: vantage.near + (want.near - vantage.near) * k, side: vantage.side + (want.side - vantage.side) * k, inside: vantage.inside + (want.inside - vantage.inside) * k, drift: want.drift };
      }
      band.setVantage(vantage);
      stars.setVantage(vantage);
      if (jump) {
        // a face of the shapes a frame, the gas beside it; all in, the jump is let go
        if (jump.face < FACES) {
          band.bakeFace(jump.face, want.drift);
          jump.face += 1;
          if (jump.face >= FACES) bakedAt = jump.point;
        }
        gas.want(jump.gas);
        gas.step(dt, undefined, true); // (a whole face a frame: nobody sees this one)
        if (jump.face >= FACES && (gas.shown() === jump.gas.key || ++jump.waited > WAIT)) {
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
      sky.dispose();
    },
  };
}

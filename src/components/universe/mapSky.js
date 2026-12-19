// The observer's sky follows the ship. Astra integrates the stellar disc
// along each view ray on every level and a small screen. The fallback, for a caller with no level,
// bakes two shape cubes behind a jump, or a strip at a time on a cruise.
// Both paths share the regions' gas, navigable stars, other galaxies and
// deep field. Their positions come from the same vantage as the band.
// Survey stars fade in over generated neighbours only when actually loaded.
// A jump holds the tunnel while the gas and navigable stars catch up.
//
// createMapSky(parent, { renderer, small, compact, level, universe, post, prepFrame, at, lead, out }) → {
//   sky, ahead() → Promise for the survey and galaxy textures, followDrawn() → the post's ratio,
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
import { canCatalog, createCatalogSky } from './sky/catalogSky';
import { createGalaxyField } from './sky/galaxyField';
import { createStarField } from './sky/starField';
import { seenTime } from './sky/seen';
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

export function createMapSky(parent, { renderer = null, small = false, compact = small, level = null, universe, post, prepFrame = () => Promise.resolve(), at = [0, 0, 0], lead = null, out = null }) {
  const sky = createSky({ small, level, renderer, beacons: false, clouds: false, band: false, stars: false });
  sky.setSystem({ ...SYSTEMS.find((s) => s.id === 'kashyyyk'), suns: [] });
  // Mid uses fewer disc samples even though its other layers have small budgets.
  const band = createBand({ renderer, small: compact, level, universe, seed: sky.seed, noise: sky.noise });
  const gas = createGasPass({ renderer, small, level });
  const stars = createStarField({ small, level, ask: lead, universe });
  stars.setOut(out);
  const galaxies = createGalaxyField({ small, level });
  const deep = createDeepField({ small, level });
  // (every level, a small screen too: the same sky made to run. `small` is every tier under High, scene.js's)
  const catalog = canCatalog(level) ? createCatalogSky() : null;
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
  const copyVec = (dst, src) => {
    dst[0] = src[0];
    dst[1] = src[1];
    dst[2] = src[2];
    return dst;
  };
  const place = [at[0], at[1], at[2]]; // where the ship was last told to be
  const bakedAt = [at[0], at[1], at[2]]; // where the band's shapes were last made for
  const lookedAt = [0, 0, 0]; // where the gas was last looked up from
  let hasLooked = false;
  const camScratch = [0, 0, 0];
  const coreScratch = [0, 0, 0];
  const oldScratch = [0, 0, 0];
  const youngScratch = [0, 0, 0];
  const vantageScratch = { core: coreScratch, near: 0, side: 0, inside: 0, drift: null, band: 0, old: oldScratch, young: youngScratch, galaxy: null, axis: null, disc: 0 };
  let vantage = vantageAt(place);
  let jump = null; // { point, done, face, gas, waited }
  let cruise = null; // { at, drift, n, parts }: the band being made again in the open, n strips in
  let slow = 1; // (how many times the strips a face, by the pace's step)
  let clock = 0; // (the stars' waver's: this sky's own seconds)
  let aimed = null; // (the targets last made, and where from)
  const aimedAt = [0, 0, 0];
  let hasAimed = false;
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
    stars.setVantage(v, catalog?.update(v, post.ratio) ?? 0);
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
      copyVec(bakedAt, place);
      gas.want(gasFor(place));
      copyVec(lookedAt, place);
      hasLooked = true;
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
      if (to.every(Number.isFinite)) copyVec(place, to);
      done?.();
      return;
    }
    jump = { point: to, done, face: !band.live && away(to, bakedAt) >= LEAP ? 0 : FACES, gas: gasFor(to), waited: 0, stars: 0 };
  };

  return {
    sky,
    followDrawn,
    // The plates and the galaxies' dust are in place for prepareScene's texture uploads.
    ahead: () => Promise.all([band.ahead?.(), galaxies.ahead()]),
    update(camLocal, dt = 0, { reduced = false } = {}) {
      if (gone) return;
      camScratch[0] = camLocal.x;
      camScratch[1] = camLocal.y;
      camScratch[2] = camLocal.z;
      if (!Number.isFinite(camScratch[0]) || !Number.isFinite(camScratch[1]) || !Number.isFinite(camScratch[2])) return;
      if (ready && away(camScratch, place) >= LEAP && !(jump && away(jump.point, camScratch) < LEAP)) jumpTo(camScratch);
      copyVec(place, camScratch);
      // (the stars need no making: they are where they are from here; a jump's far end asked for while its tunnel plays)
      clock += Math.max(0, dt);
      stars.setTime(clock, !reduced);
      seenTime(clock, !reduced); // (the stars' twinkle: sky/seen.js)
      stars.stepOut(dt);
      stars.setPlace(camScratch, jump ? jump.point : camScratch);
      galaxies.setTime(clock, !reduced);
      galaxies.setPlace(camScratch);
      // (a jump's far end made at once behind its tunnel; on a cruise, a slab of cells a frame once one is crossed)
      deep.setPlace(camScratch, jump ? jump.point : camScratch, { quick: Boolean(jump) });
      leaveNear();
      if (!ready) return;
      const targetAt = jump ? jump.point : camScratch;
      const want = vantageAt(targetAt);
      if (jump || reduced) vantage = want;
      else {
        const k = 1 - Math.exp(-Math.max(0, dt) * EASE);
        const cx = vantage.core[0] + (want.core[0] - vantage.core[0]) * k;
        const cy = vantage.core[1] + (want.core[1] - vantage.core[1]) * k;
        const cz = vantage.core[2] + (want.core[2] - vantage.core[2]) * k;
        const l = Math.hypot(cx, cy, cz) || 1;
        coreScratch[0] = cx / l;
        coreScratch[1] = cy / l;
        coreScratch[2] = cz / l;
        for (let i = 0; i < 3; i++) {
          oldScratch[i] = vantage.old[i] + (want.old[i] - vantage.old[i]) * k;
          youngScratch[i] = vantage.young[i] + (want.young[i] - vantage.young[i]) * k;
        }
        vantageScratch.near = vantage.near + (want.near - vantage.near) * k;
        vantageScratch.side = vantage.side + (want.side - vantage.side) * k;
        vantageScratch.inside = vantage.inside + (want.inside - vantage.inside) * k;
        vantageScratch.drift = want.drift;
        vantageScratch.band = vantage.band + (want.band - vantage.band) * k;
        vantageScratch.galaxy = want.galaxy;
        vantageScratch.axis = want.axis;
        vantageScratch.disc = want.disc;
        vantage = vantageScratch;
      }
      band.setVantage(vantage);
      showBand(vantage);
      if (jump) {
        // a face of the shapes a frame, the gas beside it; all in, the jump is let go
        if (jump.face < FACES) {
          band.bakeFace(jump.face, want.drift);
          jump.face += 1;
          if (jump.face >= FACES) copyVec(bakedAt, jump.point);
        }
        gas.want(jump.gas);
        gas.step(dt, undefined, true); // (a whole face a frame: nobody sees this one)
        if (jump.face >= FACES && (gas.shown() === jump.gas.key || ++jump.waited > WAIT) && (stars.settled() || ++jump.stars > STAR_WAIT)) {
          gas.finish();
          copyVec(lookedAt, jump.point);
          hasLooked = true;
          const { done } = jump;
          jump = null;
          done?.();
        }
      } else {
        if (!hasLooked || away(camScratch, lookedAt) >= LOOK) {
          gas.want(gasFor(camScratch));
          copyVec(lookedAt, camScratch);
          hasLooked = true;
        }
        gas.step(dt);
        // the band, made again for here once the ship has flown far enough: a
        // strip a frame, all of one making read at one place
        if (!band.live && !cruise && away(camScratch, bakedAt) >= CRUISE) cruise = { at: [camScratch[0], camScratch[1], camScratch[2]], drift: want.drift, n: 0, parts: band.parts * slow };
        if (cruise && !gas.drew()) {
          band.bakeFace(Math.floor(cruise.n / cruise.parts), cruise.drift, undefined, [cruise.n % cruise.parts, cruise.parts]);
          cruise.n += 1;
          if (cruise.n >= FACES * cruise.parts) {
            copyVec(bakedAt, cruise.at);
            cruise = null;
          }
        }
      }
      showGas();
    },
    jumpTo,
    setSun(light, star, at) {
      if (!gone) band.setSun?.(light, star, at);
    },
    targets() {
      if (gone) return [];
      if (!aimed || !hasAimed || away(place, aimedAt) >= LOOK || aimedOf !== stars.version()) {
        copyVec(aimedAt, place);
        hasAimed = true;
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

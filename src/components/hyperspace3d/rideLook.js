// The light a crossing’s ship rides in (rideShip.js): the page’s own, as it
// lit the ship the moment it was handed over. Each of the page’s lights is
// copied, its colour and strength as they were and its way taken from the
// ship’s own frame (so the side of the hull that was lit is lit, whichever
// way the ride shows it), and what its metal reflects is made again on this
// renderer as the page made it (universe/spaceEnvironment.js: the sky’s glow
// brought up, its key star’s light where the key is, a second sun’s where the
// page has one (`sunsOf`), a cool fill opposite).
// With its materials drawn by the page’s own shaders on the page’s own
// numbers (shipCopy.js’s `same`), and no tone mapping as no page maps any
// (each world’s look.js, `tone: 'none'`), it is the ship you were flying.
//
// A page says what lights its ship with its hand-over (lib/jumpShip.js’s
// `look`: { lights, sky }); one that says nothing is lit by the lights at
// the top of the scene its ship is in.
//
// rideLook(ship, { frame }) → { lights, adjust(name, uniform), intensity,
//   environment(renderer) → Promise<texture | null>, dispose() }
//   `frame` the ride’s own turn of the ship before the camera (its nose
//   away and a little up, as a chase camera looking down sees it)

import * as THREE from 'three';
import { createSpaceEnvironment } from '../universe/shared/ride';

// (directions a patch keeps in the page’s world: the livery’s rim and the house’s sun)
const DIRECTIONS = new Set(['uRimDir', 'uLookSunDir']);

function sceneOf(object) {
  let o = object;
  while (o?.parent) o = o.parent;
  return o?.isScene ? o : null;
}

const lit = (l) => l?.isLight && l.visible !== false && (l.isDirectionalLight || l.isAmbientLight || l.isHemisphereLight);

// A page's suns among its directional lights. Where the page says which are
// suns (`userData.sun`, set where each is made: the galaxy's keys), those are
// they: the strongest lit one the key, the next lit one the second, however
// dim. Where it says nothing, by strength: the strongest is the key, and the
// next a second sun when it's at least SECOND_SUN of the key (the galaxy's
// twin suns, 1.1 against 2.2), not a fill (the map's cool fill, 0.36 against
// 2.35). `lights`: [{ intensity, userData }, …] → { key, second } (either null).
export const SECOND_SUN = 0.3;
export function sunsOf(lights) {
  const by = [...lights].filter((l) => l && l.intensity > 0).sort((a, b) => b.intensity - a.intensity);
  const told = by.filter((l) => l.userData?.sun);
  if (told.length) return { key: told[0], second: told[1] ?? null };
  const key = by[0] ?? null;
  const next = by[1] ?? null;
  return { key, second: key && next && next.intensity >= SECOND_SUN * key.intensity ? next : null };
}

export function rideLook(ship, { frame = new THREE.Quaternion() } = {}) {
  const object = ship?.object;
  const page = sceneOf(object);
  const given = Array.isArray(ship?.look?.lights) ? ship.look.lights : (page?.children ?? []);
  object?.updateWorldMatrix?.(true, false);
  // the page’s world into the ride’s: out of the ship’s turn, into the ride’s
  const into = new THREE.Quaternion();
  if (object) into.copy(object.getWorldQuaternion(new THREE.Quaternion())).invert();
  into.premultiply(frame);
  const turn = (v) => v.applyQuaternion(into).normalize();

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const lights = [];
  const directional = [];
  for (const l of given.filter(lit)) {
    if (l.isDirectionalLight) {
      l.updateWorldMatrix(true, false);
      l.target.updateWorldMatrix(true, false);
      const way = turn(l.getWorldPosition(a).sub(l.target.getWorldPosition(b)));
      const own = new THREE.DirectionalLight(l.color.clone(), l.intensity);
      if (l.userData?.sun) own.userData.sun = true;
      own.position.copy(way);
      lights.push(own);
      directional.push(own);
    } else if (l.isHemisphereLight) {
      const own = new THREE.HemisphereLight(l.color.clone(), l.groundColor.clone(), l.intensity);
      own.position.copy(turn(a.set(0, 1, 0)));
      lights.push(own);
    } else lights.push(new THREE.AmbientLight(l.color.clone(), l.intensity));
  }

  const { key, second } = sunsOf(directional);

  const made = [];
  let gone = false; // (disposed: nothing more is made, here or in a step still waiting)
  let priming = null; // (the maker’s links, while they’re in flight)
  return {
    lights,
    // how strongly the page’s scene lights with what it reflects
    intensity: page?.environmentIntensity ?? 1,
    // (shipCopy.js’s, as each patch’s uniform is kept: a way in the page’s world turned into the ride’s)
    adjust(name, u) {
      if (DIRECTIONS.has(name) && u.value?.isVector3) turn(u.value);
    },
    // what its metal reflects, made on `renderer`, if the page gave it any;
    // linked a slice at a time first (its prime), so making it holds nothing up
    async environment(renderer) {
      if (gone || !page?.environment) return null;
      const sky = ship.look?.sky?.isTexture ? ship.look.sky.clone() : null;
      if (sky) made.push(sky);
      const maker = createSpaceEnvironment(renderer, sky);
      made.push(maker);
      priming = maker.prime();
      await priming.catch(() => {});
      priming = null;
      // (the jump stopped while it linked: a sky made now would stay on the
      // overlay’s renderer, which is kept between jumps)
      if (gone) return null;
      // (and a second sun's star where the page has one, as bright beside the first as its light is)
      const twin = second ? { light: second.position.clone(), colour: second.color.toArray(), strength: second.intensity / key.intensity } : null;
      // (both stars tinted by their lights' colours, as the map and the galaxy's systems tint every sun)
      const target = maker.make({ light: key ? key.position.clone() : undefined, colour: key ? key.color.toArray() : null, second: twin });
      made.push(target);
      return target.texture;
    },
    dispose() {
      gone = true;
      for (const l of lights) {
        l.removeFromParent();
        l.dispose();
      }
      // (a maker still linking is freed once it has: freed under it, what it
      // went on to link and set up stayed on the renderer)
      const free = () => {
        for (const m of made.splice(0)) m.dispose();
      };
      if (priming) priming.then(free, free);
      else free();
    },
  };
}

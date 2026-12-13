// Dot Matrix’s landing drawn (./landing.js says where everything is at every moment; the drawing is the
// site’s, lib/three/landing.js, in three’s own look (landingClassic.js’s CLASSIC), its puffs solid as the island’s clouds are, which the
// dither turns to four greens and outlines with the rest):
// the ship you flew in on, coming down on the beach, its smoke, the sand it throws up, the furrow, and
// the camera, which scene.js holds where this says until the orbit has you. What is the island’s own:
// the camera stood back on a tall screen as the orbit is, as it comes round onto you.
//
//   createArrival({ scene, renderer, outcome, tier }) → null (no such way down), or {
//     ready: Promise (the ship in), info: { T, glide, walker, solids } (the component’s),
//     shows(t) → whether the hero is drawn t s in (from the glide round onto him),
//     view(camera, t) → the camera put where the landing has it t s in,
//     after(dt) the wreck’s smoke on once you have the walk, dispose() }

import { drawLandingWith } from '../../lib/three/landing';
import { CLASSIC } from '../../lib/three/landingClassic';
import { ground, landing } from './landing';

// the puffs as the island’s own clouds are: solid shapes the dither outlines, smoke a dark one, the
// sand thrown up a pale one, each thinning by shrinking, not by fading (a four-shade screen shows a
// fade as nothing)
const SPRITES = {
  ...CLASSIC,
  puffs(tile) {
    const m = CLASSIC.puffs(tile);
    m.uniforms.edge.value = 0.3;
    m.transparent = false;
    m.depthWrite = true;
    return m;
  },
};

const smooth01 = (k) => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};

export function createArrival({ scene, renderer, outcome, tier }) {
  const drawn = drawLandingWith(SPRITES, { scene, renderer, landing, outcome, ground, tier });
  if (!drawn) return null;
  const { plan } = drawn;
  const solids = landing.solidsOf(plan);
  const from = plan.T - landing.GLIDE;
  return {
    ready: drawn.ready,
    info: { T: plan.T, glide: landing.GLIDE, walker: plan.walker, solids },
    shows: (t) => t >= from,
    view(camera, t) {
      drawn.seek(t);
      const v = drawn.step(0);
      // (the orbit stands further back on a tall screen, scene.js’s camera: so does the end of the glide,
      // nothing before it and only more over it; proofs/Proofs/IslandLanding.lean’s tall)
      const tall = camera.aspect < 1 ? (1 - camera.aspect) * 0.65 * smooth01((t - from) / landing.GLIDE) : 0;
      camera.position.set(v.at[0] + (v.at[0] - v.look[0]) * tall, v.at[1] + (v.at[1] - v.look[1]) * tall, v.at[2] + (v.at[2] - v.look[2]) * tall);
      camera.lookAt(v.look[0], v.look[1], v.look[2]);
      if (Math.abs(camera.fov - v.fov) > 1e-3) {
        camera.fov = v.fov;
        camera.updateProjectionMatrix();
      }
    },
    after(dt) {
      if (!drawn.done) {
        drawn.seek(plan.T);
        drawn.step(0);
      }
      drawn.after(dt);
    },
    dispose: () => drawn.dispose(),
  };
}

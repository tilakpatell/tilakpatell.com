// Hogwarts’ landing drawn (rules/landing.js says where everything is at every moment; the drawing is
// the site’s, lib/three/landing.js): the ship you flew in on, in the grounds, lit by their sun and
// their sky, on its gear or ploughing its furrow, its smoke and earth, and the camera, which module.js
// holds where this says until the landing hands you the walk. What is Hogwarts’ own is the hand-over
// (drive): the page told it is on, you put down by the ship, the figure drawn.
//
//   createLanding({ scene, renderer, outcome, tier }) → lib/three/landingNodes.js’s drawLanding, and
//     drive(dt, { camera, walker, ground, held, tell }) → the figure module.js draws (a frame of it)

import { drawLanding } from '../../../lib/three/landingNodes';
import { landing } from '../rules/landing';
import { heightAt } from './terrain';

export function createLanding({ scene, renderer, outcome, tier = 'high' }) {
  const drawn = drawLanding({ scene, renderer, landing, outcome, ground: heightAt, tier });
  if (!drawn) return null;
  const { plan } = drawn;
  let told = false; // (the page told it is on)
  let stood = false; // (you put down by the ship)
  return Object.assign(drawn, {
    // a frame of it in the world’s step: held on its first frame while the entry’s cover is over the
    // page (`held`), the camera posed, you shown stood by the ship as it comes round onto you and put
    // there for the walk once it is over; the page told it is on and off (`tell`: it keeps its HUD
    // off it). What the figure is drawn as (module.js’s eyeNow): none till you are stood there
    drive(dt, { camera, walker, ground, held, tell }) {
      if (!told) tell('landing', { on: (told = true) });
      if (!held && !drawn.started) drawn.start();
      const v = drawn.step(dt);
      // (put down before the camera is posed: placing the walker sets the camera at its eye)
      if ((drawn.standing || drawn.done) && !stood) walker.place(plan.walker.at, plan.walker.yaw);
      stood ||= drawn.standing || drawn.done;
      if (v) {
        camera.position.set(...v.at);
        camera.lookAt(...v.look);
        if (camera.fov !== v.fov) {
          camera.fov = v.fov;
          camera.updateProjectionMatrix();
        }
      }
      if (drawn.done) tell('landing', { on: false });
      if (!drawn.standing) return false;
      const w = walker.state;
      return { feet: [w.x, ground.floorAt(w.x, w.z), w.z], yaw: w.yaw, vx: 0, vz: 0, world: ground };
    },
  });
}

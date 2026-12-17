// The duel in a room: Vader (you) against the Seven Forms game's duelist,
// on the rules (lib/combat/sevenFormsFight.js through ./duelRun.js), each
// figure posed by the fight (./duelFighter.js), the camera over your
// shoulder (./duelCamera.js), your hands read from keys, mouse, pad or touch
// (./duelInput.js). A room hands it its scene and camera and steps it a
// frame at a time while the fight is on; the room draws the picture. The
// training room aboard the Star Destroyer is the first (runtime/imperial/
// training.js, lent this module by the page, as the galaxy's fleet is).
//
// `watch` lets the game's brain fence for you too: a fight seeded and
// scripted, the same every time, for the checks and the pictures.
//
//   START: { you, foe } where each stands as the fight begins ([x, z], the room's metres)
//   STEP: the rules' longest step (s): a slow frame is fought in steps no longer
//   createRoomDuel({ scene, camera, canvas, reduced, seed, brain, watch, base, onStop })
//     → Promise<duel | null>   null: a figure would not load
//     duel: { step(dt, { key, stick }) → { events, over }, note(), stop(), dispose(), run, fighters, view() }
//     view() → { shot, frames, events (each with the frame it came in), sources, offsets }: for the checks

import { rootAt } from '../../../lib/three/sevenFormsAnim';
import { FORMS } from '../../../lib/combat/sevenForms';
import { seeded } from '../../../lib/seeded';
import { createDuelRun } from './duelRun';
import { loadFighter } from './duelFighter';
import { createDuelCamera } from './duelCamera';
import { createDuelInput } from './duelInput';

export const START = Object.freeze({ you: Object.freeze([0, 2.6]), foe: Object.freeze([0, -0.4]) });
export const STEP = 1 / 60;
const AFTER = 3.5; // s the fight stays on after its last blow, for the fall

export async function createRoomDuel({ scene, camera, canvas = null, reduced = false, seed = 7, brain = 1, watch = false, base, onStop = () => {} }) {
  const [you, foe] = await Promise.all([loadFighter('vader', { base }), loadFighter('duelist', { base })]);
  if (!you || !foe) {
    you?.dispose();
    foe?.dispose();
    return null;
  }
  const fighters = [you, foe];
  const run = createDuelRun({
    a: { who: 'vader', pos: [...START.you] },
    b: { who: 'default', pos: [...START.foe] },
    level: brain,
    rng: seeded(seed),
    watch,
    rootOf: (i, clip, t) => {
      const c = fighters[i].anim.clips[clip];
      return c ? rootAt(fighters[i].anim, c, t) : [0, 0];
    },
  });
  scene.add(you.root, foe.root);
  const view = createDuelCamera({ reduced, wall: 8.1 });
  let stopped = false;
  const input = watch ? null : createDuelInput({ canvas, onStop: () => { stopped = true; onStop(); } });
  let yaw = 0;
  let ended = 0;
  let frames = 0;
  let shot = null;
  const history = []; // the fight's events by the frame they came in (the last 400), for the checks' strips
  const pose = (dt) => {
    run.duel.f.forEach((f, i) => {
      const [fighter, since, motion, look] = run.poseArgs(i);
      fighters[i].pose(fighter, since, motion, dt, look);
    });
  };
  pose(0);
  return {
    run,
    fighters,
    step(dt, { key, stick } = {}) {
      const events = [];
      const ctl = input?.read({ key, stick, yaw, formIndex: run.duel.f[0].formIndex });
      // (a slow frame is fought in steps no longer than STEP; a press counts once)
      // (a still frame, dt 0, steps nothing: the brain draws on its dice only as time passes, so a held fight stays the same fight)
      const n = dt > 0 ? Math.max(1, Math.ceil(dt / STEP - 1e-6)) : 0;
      for (let k = 0; k < n; k++) {
        const c = k === 0 || !ctl ? ctl : { ...ctl, light: false, heavy: false, special: false, push: false, dodge: false, form: -1 };
        events.push(...run.step(dt / n, c));
      }
      pose(dt);
      const [a, b] = run.duel.f;
      shot = view.step(a.pos, b.pos, dt, { turn: input?.turn(dt) ?? 0 });
      yaw = shot.yaw;
      camera.position.fromArray(shot.pos);
      camera.lookAt(shot.look[0], shot.look[1], shot.look[2]);
      if (camera.fov !== shot.fov) {
        camera.fov = shot.fov;
        camera.updateProjectionMatrix();
      }
      if (run.winner() != null || run.duel.over) ended += dt;
      for (const e of events) history.push({ frame: frames, ...e });
      if (history.length > 400) history.splice(0, history.length - 400);
      if (n) frames++;
      return { events, over: stopped || ended > AFTER };
    },
    note() {
      const [a, b] = run.duel.f;
      return `Vader ${Math.ceil(a.hp)} · ${FORMS[a.formIndex].name} · Duelist ${Math.ceil(b.hp)}`;
    },
    stop() { stopped = true; },
    view: () => ({ shot, frames, events: history, sources: fighters.map((f) => f.source()), offsets: fighters.map((f) => f.offset()) }),
    dispose() {
      input?.dispose();
      fighters.forEach((f) => f.dispose());
    },
  };
}

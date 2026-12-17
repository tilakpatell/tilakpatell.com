// The duel in a room: Vader (you) against the Seven Forms game's duelist,
// on the rules (lib/combat/sevenFormsFight.js through ./duelRun.js), each
// figure posed by the fight (./duelFighter.js), the camera over your
// shoulder (./duelCamera.js), your hands read from keys, mouse, pad or touch
// (./duelInput.js). A room hands it its scene and camera and steps it a
// frame at a time while the fight is on; the room draws the picture. The
// training room aboard the Star Destroyer is the first (runtime/imperial/
// training.js, lent this module by the page, as the galaxy's fleet is).
//
// Each holds a lightsaber (lib/three/saberBlade.js: the owner's game's hilt,
// blade, glow, trail and light), gripped in its right hand; Vader's crimson,
// the duelist's azure. Where the fight says blades met (a parry, a block, a
// guard broken or crushed), sparks fly from where the two blades come
// nearest, a flash lights the two of them, and both blades flare; where it
// says a blow landed, they fly from the blade's nearest point to the one hit,
// hotter, with a bigger flash; a blade's tip through the floor scorches it
// (lib/three/saberSparks.js). The blades and the flashes are the moving light
// on the fighters and the floor.
//
// `watch` lets the game's brain fence for you too: a fight seeded and
// scripted, the same every time, for the checks and the pictures.
//
//   START: { you, foe } where each stands as the fight begins ([x, z], the room's metres)
//   STEP: the rules' longest step (s): a slow frame is fought in steps no longer
//   BLADES: [Vader's, the duelist's] blade colours
//   contact(a, b, near) → { at: [x, y, z], s, t, dist } where two blades ([base, tip] each) come nearest, pure
//   createRoomDuel({ scene, camera, canvas, level, reduced, seed, brain, watch, base, onStop })
//     → Promise<duel | null>   null: a figure would not load
//     duel: { step(dt, { key, stick }) → { events, over }, note(), stop(), dispose(), run, fighters, view() }
//     view() → { shot, frames, events (each with the frame it came in), sources, offsets, blades, sparks }: for the checks

import * as T from 'three';
import { rootAt } from '../../../lib/three/sevenFormsAnim';
import { createSaberBlade } from '../../../lib/three/saberBlade';
import { createSaberSparks } from '../../../lib/three/saberSparks';
import { segSeg } from '../../../lib/combat/bolt';
import { FORMS } from '../../../lib/combat/sevenForms';
import { seeded } from '../../../lib/seeded';
import { createDuelRun } from './duelRun';
import { loadFighter } from './duelFighter';
import { createGuard } from './duelGuard';
import { view as rulesView } from '../../../lib/combat/sevenFormsFight';
import { createDuelCamera } from './duelCamera';
import { createDuelInput } from './duelInput';

export const START = Object.freeze({ you: Object.freeze([0, 2.6]), foe: Object.freeze([0, -0.4]) });
export const STEP = 1 / 60;
const AFTER = 3.5; // s the fight stays on after its last blow, for the fall
export const BLADES = Object.freeze(['crimson', 'azure']);
const MEET = new Set(['parry', 'block', 'guardBroken', 'crushed']);
const WHITE_HOT = new T.Color(1, 0.95, 0.85);

export function contact([a0, a1], [b0, b1]) {
  const c = segSeg(a0, a1, b0, b1);
  const p = [0, 1, 2].map((i) => a0[i] + (a1[i] - a0[i]) * c.s);
  const q = [0, 1, 2].map((i) => b0[i] + (b1[i] - b0[i]) * c.t);
  return { at: [0, 1, 2].map((i) => (p[i] + q[i]) / 2), s: c.s, t: c.t, dist: c.dist };
}

export async function createRoomDuel({ scene, camera, canvas = null, level = 'high', reduced = false, seed = 7, brain = 1, watch = false, base, onStop = () => {} }) {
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
  const blades = BLADES.map((color, i) => createSaberBlade(scene, { color, level, seed: seed + i * 17 }));
  const fx = createSaberSparks(scene, { level, seed: seed + 3 });
  const grips = fighters.map(() => ({ at: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }));
  const guards = fighters.map((f) => createGuard(f.rig));
  const stateOf = (f) => (f.hp <= 0 ? 'dead' : f.dodgeT > 0 ? 'dodging' : f.state);
  const seg = (i) => [blades[i].seg.a.toArray(), blades[i].seg.b.toArray()];
  const v3 = new T.Vector3();
  const way = new T.Vector3();
  const color = new T.Color();
  const scorched = [new T.Vector3(99, 0, 99), new T.Vector3(99, 0, 99)];
  let clock = 0;
  // the blades in the hands, and what the fight's blows leave
  const draw = (dt, events) => {
    clock += dt;
    // the guards first (each meets the other's blade as it was last drawn), then the blades in the hands
    const rules = run.duel.f;
    fighters.forEach((f, i) => {
      guards[i].step(dt, clock, {
        index: i,
        frame: { pos: rules[i].pos, yaw: f.root.rotation.y, height: f.height },
        state: stateOf(rules[i]),
        form: FORMS[rules[i].formIndex].name,
        foe: rulesView(rules[1 - i]),
        foeBlade: blades[1 - i],
        grip: () => f.grip(grips[i]),
      });
    });
    fighters.forEach((f, i) => {
      const g = f.grip(grips[i]);
      if (g) blades[i].pose(g.at, g.dir);
      blades[i].update(dt, clock);
    });
    for (const e of events) {
      if (MEET.has(e.type)) {
        // blades met: from where they come nearest, thrown back against the striker's swing
        const c = contact(seg(0), seg(1));
        const by = blades[e.by ?? 0];
        const hard = e.type === 'parry' ? 1 : e.type === 'block' ? 0.6 : 1.4;
        v3.fromArray(c.at);
        way.subVectors(by.seg.b, by.prev.b);
        way.lengthSq() > 1e-8 ? way.normalize().multiplyScalar(-0.6) : way.set(0, 0, 0);
        way.y += 0.6;
        fx.emit(v3, way, Math.round(46 * hard), 4.5 + hard, 0.9, 0.9);
        fx.fire(v3, WHITE_HOT, 3.5 + 2.2 * hard, 0.14 + 0.03 * hard);
        blades.forEach((b) => b.clash(Math.min(1, 0.6 + 0.3 * hard)));
      } else if (e.type === 'hit' && e.by != null) {
        // a blow landed: from the blade's nearest point to the one hit, the blade's colour in the flash
        const to = fighters[e.to].root.position;
        const body = [[to.x, 0.5, to.z], [to.x, 1.5, to.z]];
        const c = contact(seg(e.by), body);
        v3.fromArray(c.at);
        way.set(v3.x - to.x, 0, v3.z - to.z);
        way.lengthSq() > 1e-8 ? way.normalize().multiplyScalar(0.8) : way.set(0, 0, 0);
        way.y += 0.6;
        const big = (e.dmg ?? 0) >= 20;
        fx.emit(v3, way, big ? 90 : 55, 3.2, 0.8, 1.3);
        color.copy(blades[e.by].lights[0].color).lerp(WHITE_HOT, 0.35);
        fx.fire(v3, color, big ? 8 : 5.5, 0.22);
      }
    }
    // a tip through the floor scorches it, a mark every 5 cm, with a few sparks
    blades.forEach((b, i) => {
      if (!b.on) return;
      const { a, b: tip } = b.seg;
      const lo = 0.012;
      if (Math.min(a.y, tip.y) < lo && Math.max(a.y, tip.y) > lo) {
        v3.lerpVectors(a, tip, (a.y - lo) / (a.y - tip.y));
        if (v3.distanceTo(scorched[i]) > 0.05) {
          fx.burn(v3.x, v3.z, 0.085 + 0.05 * ((clock * 7.3) % 1), 1);
          scorched[i].copy(v3);
          fx.emit(v3.setY(0.02), way.set(0, 1.6, 0), 5, 2.4, 1, 0.6);
        }
      }
    });
    fx.update(dt, camera);
  };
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
  draw(0, []);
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
      draw(dt, events);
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
    view: () => ({ shot, frames, events: history, sources: fighters.map((f) => f.source()), offsets: fighters.map((f) => f.offset()),
      blades: blades.map((b, i) => ({ a: b.seg.a.toArray(), b: b.seg.b.toArray(), on: b.on, tipSpeed: b.tipSpeed, hand: grips[i].at.toArray() })),
      sparks: fx.live(),
    }),
    dispose() {
      input?.dispose();
      fighters.forEach((f) => f.dispose());
      blades.forEach((b) => b.dispose());
      fx.dispose();
    },
  };
}

// You at the Citadel: Spider-Man, as the universe map says (the design,
// §4.4, "Who you are"), on the site's figure with a full set of moves: his
// credited model posed by lib/three/rig and his motion-captured idle, walk,
// run and jump (public/models/sketchfab/avengers/manifest.json), each paced
// to how fast he goes, as the compound walks him (../../world/scene.js).
//
//   createHero(scene) → { ready: Promise<bool>, place(state, dt), turn(yaw), holder, dispose }
//     state: rules/walk.js's { x, y, z, yaw, speed, air, vy }

import { POSES, figure, loadFigure } from '../../../../lib/three/rig';
import { clipsFor, loadClips } from '../../world/people';
import { GAIT, gaitFor } from '../../world/rules/tuning';
import { WALK } from '../rules/walk';

const BASE = () => import.meta.env?.BASE_URL ?? '/';
const at = (path) => `${BASE()}${path.replace(/^\//, '')}`;
const SPIDEY = { url: '/models/marvel/spiderman.glb', h: 1.75 };

export function createHero(scene) {
  let body = null;
  let moves = null;
  let jump = null;
  let speeds = { walk: GAIT.walk, run: GAIT.run };
  const ready = (async () => {
    const template = await loadFigure(at(SPIDEY.url)).catch(() => null);
    if (!template) return false;
    body = figure(template, { h: SPIDEY.h });
    body.snap(POSES.stride(0, 0, 0));
    body.holder.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    scene.add(body.holder);
    try {
      const man = await fetch(at('/models/sketchfab/avengers/manifest.json')).then((r) => (r.ok ? r.json() : null));
      const spec = man?.spiderman;
      const clips = spec?.moves ? await loadClips(spec.moves) : null;
      if (clips?.idle && clips?.walk && clips?.run) {
        moves = clipsFor(body.model, Object.values(clips));
        speeds = { ...speeds, ...spec.speeds };
        jump = clips.jump ? { takeoff: 0, land: clips.jump.duration, ...spec.jump } : null;
        moves.play('idle');
      }
    } catch {
      moves = null;
    }
    return true;
  })();

  const AIR = (2 * WALK.jump) / WALK.gravity; // seconds off the ground in a jump
  const drive = (s) => {
    if (s.air && jump) {
      if (moves.playing !== 'jump') moves.play('jump', { loop: false, from: Math.max(0, jump.takeoff - 0.06), speed: Math.max(0.5, Math.min(3, (jump.land - jump.takeoff) / AIR)) });
      return;
    }
    const gait = gaitFor(moves.playing, s.speed);
    const { walk, run } = GAIT.rates;
    if (gait === 'idle') moves.play('idle');
    else if (gait === 'walk') moves.play('walk', { speed: Math.max(walk[0], Math.min(walk[1], s.speed / speeds.walk)) });
    else moves.play('run', { speed: Math.max(run[0], Math.min(run[1], s.speed / speeds.run)) });
  };

  let face = 0;
  return {
    ready,
    get holder() {
      return body?.holder ?? null;
    },
    // set down somewhere new (a teleport, a fall back to the shelf): facing that way
    turn(yaw) {
      face = yaw;
    },
    place(s, dt) {
      if (!body) return;
      // he turns to the way he moves, and keeps the last way when he stands
      if (s.speed > 0.3) face = Math.atan2(-s.vx, -s.vz);
      body.holder.position.set(s.x, s.y + body.hipHeight, s.z);
      // (the rig faces +z; yaw 0 is −z)
      body.holder.rotation.y = face + Math.PI;
      if (moves) {
        drive(s);
        moves.update(dt);
      } else body.snap(POSES.stride(s.speed > 0.3 ? performance.now() / 300 : 0, Math.min(1, s.speed / WALK.run), 0));
    },
    dispose() {
      moves?.dispose();
      if (body) scene.remove(body.holder);
    },
  };
}

// The living cast's peoples as the planet flight draws them (lane C, the
// models lane D made: scripts/meshy-peoples.mjs), pure. Which body a cast
// actor wears is its people's (src/lib/npc/peoples.js's `body`: the Wardens
// and the Ashkin are bipeds, the Rime raiders the four-legged hunter, the
// Lumen floaters, the Chorus a swarm); how big it stands is the body's true
// size, not the flight's half-again figures; what it plays is its own clips
// by how fast it goes. Each body has a far cut beside it (`<plan>.far.glb`,
// colours in its vertices) for the instanced draw past `near` metres.
//
//   PEOPLE_BODY[plan] → { url, far, height | length, near, clips }
//   bodyPlanOf(people) → its body plan, or null for a people with none
//   clipFor(plan, speed) → the clip's name at `speed` m/s, or null (a body with no clips)
//   fitOf(plan, size) → the scale that stands a model of box `size` ([x, y, z]) at its true size

import { PEOPLES } from '../../../lib/npc/peoples';

// `height`: a figure stood on its feet, metres (the biped as Meshy rigged it, the hunter a large
// wolf's shoulder); `length`: one that floats or swims, its longest side. The floater, the swarm
// and the serpent have no measured size in the design: these are the plans' words made metres
// (a balloon creature taller than a man, a drone the size of a large bird, a serpent a bus long).
// `near`: within this, the whole model with its maps and clips; past it, the far cut.
// (each file named whole, so the flight's pack check finds it: ./pack.js)
export const PEOPLE_BODY = Object.freeze({
  biped: { url: '/models/universe/peoples/biped.glb', far: '/models/universe/peoples/biped.far.glb', height: 1.95, near: 70, clips: { idle: null, walk: '/models/universe/peoples/biped-walk.glb', run: '/models/universe/peoples/biped-run.glb' } },
  quadruped: { url: '/models/universe/peoples/quadruped.glb', far: '/models/universe/peoples/quadruped.far.glb', height: 1.2, near: 70, clips: { idle: '/models/universe/peoples/quadruped-idle.glb', walk: '/models/universe/peoples/quadruped-walk.glb', run: '/models/universe/peoples/quadruped-run.glb' } },
  floater: { url: '/models/universe/peoples/floater.glb', far: '/models/universe/peoples/floater.far.glb', length: 2.6, near: 90, clips: null },
  swarm: { url: '/models/universe/peoples/swarm.glb', far: '/models/universe/peoples/swarm.far.glb', length: 0.45, near: 30, clips: null },
  serpent: { url: '/models/universe/peoples/serpent.glb', far: '/models/universe/peoples/serpent.far.glb', length: 7, near: 90, clips: null },
});

export function bodyPlanOf(people) {
  const body = PEOPLES.find((p) => p.id === people)?.body;
  return Object.hasOwn(PEOPLE_BODY, body ?? '') ? body : null;
}

// (a walk's pace and a run's, m/s: under WALK it stands, under RUN it walks)
export const PACE = Object.freeze({ walk: 0.4, run: 3.2 });

export function clipFor(plan, speed) {
  const clips = PEOPLE_BODY[plan]?.clips;
  if (!clips) return null;
  const want = speed < PACE.walk ? 'idle' : speed < PACE.run ? 'walk' : 'run';
  // (a biped has no idle of its own: it stands in its walk's first frame, so `walk` at rest)
  return clips[want] ? want : clips.walk ? 'walk' : null;
}

export function fitOf(plan, size) {
  const b = PEOPLE_BODY[plan];
  if (!b) return 1;
  const along = b.height ? size[1] : Math.max(...size);
  return (b.height ?? b.length) / Math.max(along, 1e-6);
}

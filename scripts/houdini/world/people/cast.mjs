// Tatooine's cast as bodies: who is made, at what true size, from which
// picture, and in which cuts. The numbers are the recipe's
// (scripts/houdini/world/recipes/tatooine/people.json); this file holds only
// the rules (docs/worldmaking/people-and-creatures.md).
//
//   CAST                         name → { kind, metres, along, source, ref|prompt|keep, lift }
//   KINDS                        humanoid, creature, droid
//   metresOf(name)               its true size along its `along`
//   liftPrompt(m), conceptPrompt(m)  the words a reference picture is lifted with, or a picture drawn from (pure)
//   cutsOf(faces, tex)           the five cuts of a body: ultra, hq, mid, lo, crowd (pure)
//
// A body is made for rigging: one figure, alone, in its rest pose (a person
// in an A-pose with empty hands, an animal standing square), on a plain
// background, so the model has no ground, no rider and no prop fused to it.
// Prompts never name the films, and ask for no lettering (docs/health/RULES.md).

import { readFileSync } from 'node:fs';

const RECIPE = JSON.parse(readFileSync(new URL('../recipes/tatooine/people.json', import.meta.url), 'utf8'));
export const CAST = RECIPE.cast;
export const KINDS = ['humanoid', 'creature', 'droid'];

export const metresOf = (name) => CAST[name].metres;

const LOOK = 'Photorealistic, like a photograph of a real practical film costume or animal, weathered and sand-scoured, real physically based materials, even soft daylight with no harsh shadows.';
const ALONE = 'The whole body in frame from head to feet, alone, isolated on a plain light grey background, no ground, no sand, no shadow on the floor, no other figures, no lettering, no writing, no logos.';
const REST = {
  humanoid: 'Standing straight in a relaxed A-pose for rigging: arms held out about 45 degrees from the body, palms down, empty hands with nothing in their hands, legs slightly apart, facing the viewer in a three-quarter front view.',
  creature: 'Standing square on all its legs for rigging, head level, mouth closed, tail relaxed, no rider, no saddle, no packs or gear, seen from the side in a three-quarter view.',
  droid: 'In its neutral resting stance, every part visible, nothing held, seen in a three-quarter front view.',
};
const KEEP = 'Keep its exact design, shape, proportions, materials, wear and colours as in the picture; invent nothing new.';

export function liftPrompt(m) {
  return `Lift ${m.lift} out of this picture. ${KEEP} ${REST[m.kind]} ${LOOK} ${ALONE}`;
}
export function conceptPrompt(m) {
  return `${m.prompt} ${REST[m.kind]} ${LOOK} ${ALONE}`;
}

// The cuts: the tatooine set's four (scripts/tatooine/pack.mjs, scripts/gen3d/budget.mjs ULTRA)
// and a crowd cut for the far third of a herd or a camp. A source made with fewer faces or a
// smaller map scales the faces down with it and never has a map enlarged past its own.
const TIERS = [
  { cut: 'ultra', faces: 300000, tex: 8192 },
  { cut: 'hq', faces: 120000, tex: 4096 },
  { cut: 'mid', faces: 60000, tex: 2048 },
  { cut: 'lo', faces: 20000, tex: 1024 },
  { cut: 'crowd', faces: 5000, tex: 512 },
];
// A rigged body's Ultra cut is capped by the characters and models lane's rule
// (#3001, 7801826634): a person 120,000 triangles, a large animal 200,000. A
// large animal stands 1.75 m or more; anything smaller is held to a person's cap.
export const PERSON_FACES = 120000;
export const LARGE_FACES = 200000;
export function ultraFacesOf(name) {
  const m = CAST[name];
  return m.kind === 'creature' && m.along === 'h' && m.metres >= 1.75 ? LARGE_FACES : PERSON_FACES;
}

export function cutsOf(faces = TIERS[0].faces, tex = TIERS[0].tex) {
  const k = Math.min(1, faces / TIERS[0].faces);
  return TIERS.map((t) => ({ cut: t.cut, faces: Math.round(t.faces * k), tex: Math.min(t.tex, tex) }));
}

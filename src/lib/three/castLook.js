// A person's look, the living cast's (docs/superpowers/specs/2026-12-13-
// the-living-cast-design.md, "What they look like"): one model a people,
// and a description that makes each of them someone. A persona carries
// `look: { palette, build, marks, kit }`; this says what that look is drawn
// as on its people's model (castLookNodes.js draws it), and makes one from a
// seed for a persona that has none yet. The same seed is the same look on
// every device and for every pilot (the decision: identity is seeded for
// all). Pure: no three.js, so it runs in Node and in the cast's own tests.
//
//   seedOf(x) → a 32-bit integer: a number as it is, a string hashed (FNV-1a)
//   lookOf(seed, people, { role }) → { palette, build, marks, kit }
//     the role first, as the design picks it: a heavy is heavy and armoured,
//     fodder wears one piece at most, an ace bears a mark
//   lookFor(persona, people) → persona.look, read warily (a save or a
//     message may carry anything: unknown parts dropped, numbers in range),
//     or lookOf(persona.seed ?? persona.id, people, { role })
//   drawOf(look, people) → { tint, scale, bones, show, scars }
//     tint: the palette's three colours (the model's three main colours,
//     castMask, become these); scale: the whole figure's; bones: { name:
//     [x, y, z] } for the build, and a missing limb's bones collapsed;
//     show: the kit pieces (kit:<name> nodes) shown; scars: at most four
//     { kind, at, dir, len, width } in the model's rest space
//   shipDrawOf(look, family) → { tint, scorch, show }
//     the pilot's ship: the same palette, a scorch for each mark at the
//     family's scorch places, a part shown for every two pieces of kit
//
// A people (lib/three/castKits.js, one a body plan) is { palettes:
// [[c0, c1, c2] …] (0xrrggbb), builds: { lean, standard, heavy: { scale,
// bones } }, kits: [[piece …] …] (the sets one person may wear), marks:
// { 'scar.face' | 'burn.chest' …: { at, dir, len, width } }, limbs:
// { 'missing.left' …: [bone …] } }. A ship family is { palettes, parts,
// scorch: [[x, y, z] …] }.

import { seeded } from '../seeded';

export const BUILDS = ['lean', 'standard', 'heavy'];
export const MARK_KINDS = ['scar', 'burn', 'missing'];
const MAX_SCARS = 4;
const GONE = [0.001, 0.001, 0.001]; // (a bone collapsed to nothing, three's scale never quite zero)

export function seedOf(x) {
  if (typeof x === 'number' && Number.isFinite(x)) return x | 0;
  const s = String(x ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];
const markNames = (people) => Object.keys(people.marks ?? {});
const limbNames = (people) => Object.keys(people.limbs ?? {});
const pieces = (people) => [...new Set((people.kits ?? []).flat())];

export function lookOf(seed, people, { role } = {}) {
  // (a salt of its own, so a look's dice aren't another rule's with the same seed)
  const rand = seeded(seedOf(seed) ^ 0x2c1b3c6d);
  const palette = Math.floor(rand() * people.palettes.length) % people.palettes.length;
  const build = role === 'heavy' ? 'heavy' : pick(rand, BUILDS);
  const kits = people.kits?.length ? people.kits : [[]];
  const allowed = role === 'heavy' ? kits.filter((k) => k.length >= 2) : role === 'fodder' ? kits.filter((k) => k.length <= 1) : kits;
  const kit = [...pick(rand, allowed.length ? allowed : kits)];
  const names = markNames(people);
  const roll = rand();
  let count = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
  if (role === 'ace') count = Math.max(count, 1);
  const marks = [];
  const pool = [...names];
  while (marks.length < Math.min(count, names.length)) marks.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  // (one in twenty has lost a limb, where the people's body can show it)
  const limbs = limbNames(people);
  if (limbs.length && rand() < 0.05) marks.push(pick(rand, limbs));
  return { palette, build, marks, kit };
}

export function lookFor(persona, people) {
  const own = persona?.look;
  if (!own || typeof own !== 'object') return lookOf(persona?.seed ?? persona?.id, people, { role: persona?.role });
  const n = people.palettes.length;
  const p = Number.isFinite(own.palette) ? Math.abs(Math.trunc(own.palette)) % n : 0;
  const known = new Set([...markNames(people), ...limbNames(people)]);
  const worn = new Set(pieces(people));
  return {
    palette: p,
    build: BUILDS.includes(own.build) ? own.build : 'standard',
    marks: (Array.isArray(own.marks) ? own.marks : []).filter((m) => typeof m === 'string' && known.has(m)),
    kit: (Array.isArray(own.kit) ? own.kit : []).filter((k) => typeof k === 'string' && worn.has(k)),
  };
}

export function drawOf(look, people) {
  const build = people.builds?.[look.build] ?? people.builds?.standard ?? { scale: 1, bones: {} };
  const bones = Object.fromEntries(Object.entries(build.bones ?? {}).map(([k, v]) => [k, [...v]]));
  const scars = [];
  for (const m of look.marks) {
    const limb = people.limbs?.[m];
    if (limb) for (const b of limb) bones[b] = [...GONE];
    const at = people.marks?.[m];
    if (at && scars.length < MAX_SCARS) scars.push({ kind: m.split('.')[0], at: at.at, dir: at.dir, len: at.len, width: at.width });
  }
  return { tint: [...people.palettes[look.palette]], scale: build.scale ?? 1, bones, show: [...look.kit], scars };
}

export function shipDrawOf(look, family) {
  const places = family.scorch ?? [];
  const scorch = look.marks
    .filter((m) => !m.startsWith('missing'))
    .slice(0, Math.min(MAX_SCARS, places.length))
    .map((m, i) => ({ at: places[i], size: m.startsWith('burn') ? 0.12 : 0.07 }));
  const parts = family.parts ?? [];
  return { tint: [...family.palettes[look.palette % family.palettes.length]], scorch, show: parts.slice(0, Math.ceil(look.kit.length / 2)) };
}

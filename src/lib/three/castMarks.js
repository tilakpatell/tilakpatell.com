// The one adapter between a persona's look (lib/npc: persona.js's `kit`, a
// people's own pieces, and story.js's marks, `scar`, `burn`, `plate`,
// `scorch`, `patch`) and the names a body plan's model wears
// (castKits.js: `scar.face`, `burn.side`, `pauldron.left`…). Without it
// castLook.js's lookFor drops both, since it keeps only the names a plan
// knows. Pure, so it's tested in Node; every world that draws a persona
// reads it here rather than keeping a table of its own.
//
//   MARK_NAMES[mark] → castKits' names for it, the likeliest first
//   KIT_NAMES[piece] → castKits' pieces it is worn as
//   marksFor(marks, plan) → castKits' mark names the plan has, one a mark,
//     none twice, at most four (castLook's scars)
//   kitFor(kit, plan) → castKits' pieces the plan wears, none twice
//   lookOfPersona(persona, record?, plan) → { palette, build, marks, kit }
//     in castKits' names: the persona's own look and the record's marks (what
//     happened to it), for castLook's drawOf
//   shipScorchOf(marks, family?) → castLook's shipDrawOf scorch for a
//     record's marks, on a ship family (castKits' biped's by default): a
//     burn for a blast or ion, a smaller one for a scar, a plate or a patch
//   scorchScars(scorch) → the scorch as castLookNodes' scars (a burn as wide
//     as it is long), for castMaterial on a ship that keeps its own colours

import { shipDrawOf } from './castLook';
import { SHIP_KITS } from './castKits';

const MAX = 4;
export const MARK_NAMES = Object.freeze({
  scar: ['scar.face', 'scar.head', 'scar.back', 'scar.flank'],
  burn: ['burn.chest', 'burn.side', 'burn.back', 'burn.sac', 'burn.tail'],
  scorch: ['burn.side', 'burn.back', 'burn.chest', 'burn.sac', 'burn.tail'],
  plate: ['scar.chest', 'scar.flank', 'scar.back'],
  patch: ['scar.arm', 'scar.flank', 'scar.back'],
});
export const KIT_NAMES = Object.freeze({
  pauldron: ['pauldron.left', 'pauldron.right'],
  visor: ['helm'],
  'rivet-crown': ['helm'],
  'lamp-hood': ['helm'],
  goggles: ['helm'],
  'shield-plate': ['plate'],
  'scrap-plate': ['plate'],
});

const pieces = (plan) => new Set((plan?.kits ?? []).flat());

export function marksFor(marks, plan) {
  const has = plan?.marks ?? {};
  const out = [];
  for (const m of Array.isArray(marks) ? marks : []) {
    if (out.length >= MAX) break;
    // (a name the plan already knows stays; the story's word takes the first the plan has that isn't worn yet)
    if (typeof m === 'string' && Object.hasOwn(has, m)) {
      if (!out.includes(m)) out.push(m);
      continue;
    }
    const name = (MARK_NAMES[m] ?? []).find((n) => Object.hasOwn(has, n) && !out.includes(n));
    if (name) out.push(name);
  }
  return out;
}

export function kitFor(kit, plan) {
  const worn = pieces(plan);
  const out = [];
  for (const k of Array.isArray(kit) ? kit : []) {
    for (const n of worn.has(k) ? [k] : KIT_NAMES[k] ?? []) if (worn.has(n) && !out.includes(n)) out.push(n);
  }
  return out;
}

export function lookOfPersona(persona, record, plan) {
  const look = persona?.look ?? {};
  const n = plan?.palettes?.length || 1;
  return {
    palette: Number.isInteger(look.palette) ? Math.abs(look.palette) % n : 0,
    build: typeof look.build === 'string' ? look.build : 'standard',
    marks: marksFor([...(look.marks ?? []), ...(record?.marks ?? [])], plan),
    kit: kitFor(look.kit, plan),
  };
}

// (a ship's scorch is a burn whatever the mark, a blast's or an ion's the bigger:
// shipDrawOf reads `burn…` as big, anything else as small)
const SHIP_WORD = Object.freeze({ burn: 'burn', scorch: 'burn', scar: 'scar', plate: 'scar', patch: 'scar' });
export function shipScorchOf(marks, family = SHIP_KITS.biped) {
  const words = (Array.isArray(marks) ? marks : []).map((m) => SHIP_WORD[m]).filter(Boolean);
  if (!words.length) return [];
  return shipDrawOf({ palette: 0, build: 'standard', marks: words, kit: [] }, family).scorch;
}

export const scorchScars = (scorch) => (scorch ?? []).map((s) => ({ kind: 'burn', at: s.at, dir: [1, 0, 0], len: 0, width: s.size }));

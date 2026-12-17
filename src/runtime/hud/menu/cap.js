// The cap (the game UI's design, §4.4, §3.8, A14): what a cap draws for a hand. A key by its legend; a controller by
// its family: letters by their letter, shapes by the shape itself, places by a dot on a diamond of four; by touch
// none (the control is its own prompt). A bumper, a trigger or Start is its legend in every family. One SVG draws it
// (Cap.jsx), cut as the skin's key cap is. Pure; the legend comes in already read from the hands' table.
//
//   CAP_FAMILIES;  SHAPES: the four a shapes pad wears;  PLACES: n e s w
//   capOf(legend, hand) → { kind: 'text', text } | { kind: 'shape', shape } | { kind: 'place', place } | null
//   capWidth(cap) → its width in u (its height is 20)

export const CAP_FAMILIES = Object.freeze(['keys', 'letters', 'shapes', 'diamond']);
export const SHAPES = Object.freeze(['cross', 'circle', 'triangle', 'square']);
export const PLACES = Object.freeze(['n', 'e', 's', 'w']);
export const CAP_H = 20;

export function capOf(legend, hand = 'keys') {
  if (hand === 'touch' || legend == null || legend === '') return null;
  if (hand === 'shapes' && SHAPES.includes(legend)) return { kind: 'shape', shape: legend };
  if (hand === 'diamond' && PLACES.includes(legend)) return { kind: 'place', place: legend };
  return { kind: 'text', text: String(legend) };
}

export const capWidth = (cap) => (cap?.kind === 'text' ? Math.max(CAP_H, 10 + [...cap.text].length * 7) : CAP_H);

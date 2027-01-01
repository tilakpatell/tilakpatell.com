// The cap (the game UI's design, §4.4, §3.8, A14): what a cap draws for a hand. A key by its legend; a controller by
// its family: letters by their letter, shapes by the shape itself, places by a dot on a diamond of four; by touch
// none (the control is its own prompt). A bumper, a trigger or Start is its legend in every family. One SVG draws it
// (Cap.jsx), cut as the skin's key cap is. Pure; the legend comes in already read from the hands' table.
//
//   CAP_FAMILIES;  SHAPES: the four a shapes pad wears;  PLACES: n e s w
//   capOf(legend, hand) → { kind: 'text', text } | { kind: 'shape', shape } | { kind: 'place', place } | null
//   capWidth(cap) → its width in u (its height is 20)
//   outlineOf(w, cut) → the cap's outline path clockwise from top centre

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

// the cap's outline as one path from the top's middle, clockwise, so a share of its length is the hold's share
export const outlineOf = (w, cut) => {
  const m = w / 2;
  const [x0, y0, x1, y1] = [0.5, 0.5, w - 0.5, CAP_H - 0.5];
  if (cut === 'round') {
    const r = CAP_H / 2 - 0.5;
    return `M${m} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
  }
  if (cut === 'chamfer') return `M${m} ${y0}H${w - 5}L${x1} 5V${CAP_H - 5}L${w - 5} ${y1}H5L${x0} ${CAP_H - 5}V5L5 ${y0}Z`;
  if (cut === 'wedge') return `M${m} ${y0}H${w - 6}L${x1} 6V${y1}H6L${x0} ${CAP_H - 6}V${y0}Z`;
  const r = 3;
  return `M${m} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
};

// What a skin or a world gives a sheet, and no more (the game UI's design, §3.8): its accent, its text face, its title
// face, the cut of its key cap and its one edge. The accent and the text face are the fight's (fight/look.js's
// SKIN_LOOK, read here and never copied); the title face and the cap's cut are the kit's --hud-key-* as each skin
// wears them; the edge is edge.js's. With the scale a hand starts at (scale.js), sheetLook() is what a sheet sets on its
// root, once, when a skin, a hand or a setting changes. Pure.
//
//   SHEET_SKIN: { [skin]: { title, cut } };  CUTS: the closed list of a cap's cut
//   sheetLook({ skin, hand, kept, accent }) → { vars, edge, cut, scale }: vars as CSS custom properties

import { SKIN_LOOK } from '../fight/look.js';
import { edgeOf } from './edge.js';
import { scaleFor } from './scale.js';

export const CUTS = Object.freeze(['square', 'round', 'wedge', 'chamfer']);
const CONDENSED = "'BF Univers Condensed', 'BF Univers', 'Archivo Variable', var(--font-sans)";
export const SHEET_SKIN = Object.freeze({
  xwing: Object.freeze({ title: CONDENSED, cut: 'square' }),
  falcon: Object.freeze({ title: CONDENSED, cut: 'chamfer' }),
  destroyer: Object.freeze({ title: CONDENSED, cut: 'wedge' }),
  cruiser: Object.freeze({ title: null, cut: 'round' }),
  rv: Object.freeze({ title: null, cut: 'square' }),
});

export function sheetLook({ skin = null, hand = 'keys', kept = null, accent = null } = {}) {
  const s = SKIN_LOOK[skin] ?? null;
  const k = SHEET_SKIN[skin] ?? null;
  const scale = scaleFor({ hand, kept });
  const vars = { '--hm-scale': String(scale) };
  const a = accent ?? s?.accent;
  if (a) vars['--hm-accent'] = a;
  if (s?.face) vars['--hm-face'] = s.face;
  if (k?.title) vars['--hm-title-face'] = k.title;
  return { vars, edge: edgeOf(skin), cut: k?.cut ?? 'square', scale };
}

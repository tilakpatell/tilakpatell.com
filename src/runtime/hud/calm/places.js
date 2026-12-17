// Where each part of the calm screen stands (the game UI's design, §3.2 with A1, §7.5 with A6, §10.2, §10.3), and when
// it stands at all (§3.3): one small table, so no part places itself. Lengths are in u (the HUD's unit, a pixel times
// its scale); a share is of the screen's width or height. Pure.
//
//   PARTS: the closed list of the calm screen's parts
//   placeOf(part, { touch }) → { x?, y?, left?, right?, top?, bottom?, anchor }   anchor: how the part hangs on its point
//   shows(part, reading) → whether it stands under that reading of where.js (`play`, `sheet`, `cover`, `between`)
//   styleOf(place) → the inline style that stands a part there: a share as a per cent, a length in u, hung by its anchor

export const PARTS = Object.freeze(['prompt', 'second', 'teach', 'mark', 'news', 'voice', 'talk', 'wheel', 'out']);

const PLACE = {
  // the foot's middle, 86% down: the one prompt, and teaching in its shape (§3.2, 1)
  prompt: { x: 0.5, y: 0.86, anchor: 'middle' },
  teach: { x: 0.5, y: 0.86, anchor: 'middle' },
  // top centre: the one line of news, the tracker's line among it (§3.2, 2; A1: the law's stars are not here)
  news: { x: 0.5, top: 40, anchor: 'top' },
  // top left: the voice (§3.2, 3)
  voice: { left: 40, top: 36, anchor: 'top-left' },
  // top right: the way out, the site's switch and the law's stars left of it (§3.2, 4; A1)
  out: { right: 24, top: 22, anchor: 'top-right' },
  // a talk: the caption at the foot above the prompt's place, its answers above it (§10.2)
  talk: { x: 0.5, bottom: 96, anchor: 'bottom' },
  // the wheel: round the middle (§10.3)
  wheel: { x: 0.5, y: 0.5, anchor: 'middle' },
  // a mark stands on its thing: the box it is given
  mark: { anchor: 'box' },
};
// by touch the prompt is its own button, 76 u, at the right thumb; a second act 56 u beside it, towards the middle
// (§7.5; the touch frames' arc)
const TOUCH = {
  prompt: { right: 110, bottom: 150, anchor: 'middle', size: 76 },
  teach: { right: 110, bottom: 150, anchor: 'middle', size: 76 },
  second: { right: 206, bottom: 120, anchor: 'middle', size: 56 },
};
const KEYS_SECOND = { x: 0.5, y: 0.86, anchor: 'middle', beside: 'prompt' };

const known = (part) => {
  if (!PARTS.includes(part)) throw new Error(`no calm part ${part}`);
  return part;
};

export function placeOf(part, { touch = false } = {}) {
  known(part);
  if (touch && TOUCH[part]) return Object.freeze({ ...TOUCH[part] });
  if (part === 'second') return Object.freeze({ ...KEYS_SECOND });
  return Object.freeze({ ...PLACE[part] });
}

// §3.3: under a sheet the prompt and teaching give way and the news stays; under a cover every part on the picture is
// away; `between` shows its own line and nothing else. A talk reads as play: its answers have the hand, so the prompt
// and teaching give way to them, and the wheel is not held in a talk.
const UNDER = {
  play: PARTS,
  sheet: ['news', 'voice', 'out', 'mark'],
  cover: [],
  between: [],
};
export function shows(part, reading) {
  known(part);
  const list = UNDER[reading];
  if (!list) throw new Error(`no reading ${reading}`);
  return list.includes(part);
}

const u = (n) => `calc(var(--hm-u) * ${n})`;
export function styleOf(place) {
  const st = { position: 'absolute' };
  if (place.x != null) st.left = `${place.x * 100}%`;
  if (place.y != null) st.top = `${place.y * 100}%`;
  for (const k of ['left', 'right', 'top', 'bottom']) if (place[k] != null && !(k === 'left' && place.x != null) && !(k === 'top' && place.y != null)) st[k] = u(place[k]);
  // hung by its anchor: a share's point is the part's middle on that axis (its top or bottom when anchored so); a point
  // set from the right or the foot is the part's middle when anchored there, else its corner
  const mid = place.anchor === 'middle';
  const hx = place.x != null ? '-50%' : place.right != null && mid ? '50%' : '0';
  const vy = place.y != null ? (mid ? '-50%' : '0') : place.bottom != null && mid ? '50%' : '0';
  st.translate = `${hx} ${vy}`;
  if (place.size != null) st.width = st.height = u(place.size);
  return st;
}

// How big the ship is drawn on a page, and where on it she comes down: beside the
// page’s title, on its last line, or on the nearest clear ground when something is
// there. A picture, a control and a line of words are each ground she keeps off; with
// none clear she covers decoration first, then words, then a control, a picture last.
// (proofs/Proofs/LandingSpot.lean holds the bounds and the ordering.)
//
//   hullSize(viewW) → the scene’s box in CSS px: a share of the screen, HULL.least to HULL.most
//   footAt(spot, size) → the screen rectangle the ship, her ramp and her scar take about a spot
//   landingSpot({ view, title, blocked, size }) → { x, y }, the point the scene is drawn from
//   readPage(doc, view, anchor, skip) → { title, blocked } as the browser has laid the page out

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// (0.17 of a 1440 px screen is 245: a hull about 210 px long, where it was 380)
export const HULL = Object.freeze({ share: 0.17, least: 160, most: 270 });

export function hullSize(viewW) {
  return Number.isFinite(viewW) ? clamp(viewW * HULL.share, HULL.least, HULL.most) : HULL.least;
}

// What the landing takes of the page about its drawn-from point, in sizes: she strikes
// to its left, slides to rest right of it, and lets her ramp down towards the reader.
export const FOOT = Object.freeze({ left: 0.5, right: 0.66, up: 0.4, down: 0.46 });
// (px kept clear between her and what she lands beside, and between her and the screen’s edge)
export const GAP = 16;
// (decor: a drawing kept from a screen reader. All of it covered costs 1.2, so clear
// ground anywhere is still taken first, but it is covered before a line of words is)
export const WEIGHT = Object.freeze({ decor: 0.1, text: 1, control: 2, media: 4 });
// A share of the footprint covered costs COVER times its weight; the way from the place
// beside the title costs its share of the screen’s diagonal, 1 at most. So clear ground
// anywhere on the screen is taken over ground more than 1 / COVER covered.
export const COVER = 12;

export function footAt(spot, size) {
  return { left: spot.x - FOOT.left * size, right: spot.x + FOOT.right * size, top: spot.y - FOOT.up * size, bottom: spot.y + FOOT.down * size };
}

function covered(foot, blocked) {
  let sum = 0;
  for (const b of blocked) {
    const w = Math.min(foot.right, b.right + GAP) - Math.max(foot.left, b.left - GAP);
    const h = Math.min(foot.bottom, b.bottom + GAP) - Math.max(foot.top, b.top - GAP);
    if (w > 0 && h > 0) sum += w * h * (b.weight ?? WEIGHT.text);
  }
  return sum / ((foot.right - foot.left) * (foot.bottom - foot.top));
}

export function landingSpot({ view, title, blocked = [], size }) {
  const wide = (FOOT.left + FOOT.right) * size,
    tall = (FOOT.up + FOOT.down) * size;
  // (the drawn-from point’s room: the footprint whole on the screen, or centred on one too small for it)
  const edge = (most, need) => Math.min(GAP, Math.max(0, (most - need) / 2));
  const ex = edge(view.w, wide),
    ey = edge(view.h, tall);
  const fit = (lo, hi) => (lo <= hi ? [lo, hi] : [(lo + hi) / 2, (lo + hi) / 2]);
  const [x0, x1] = fit(ex + FOOT.left * size, view.w - ex - FOOT.right * size);
  const [y0, y1] = fit(ey + FOOT.up * size, view.h - ey - FOOT.down * size);
  const near = {
    x: clamp(title.right + 2 * GAP + FOOT.left * size, x0, x1),
    y: clamp(title.bottom - FOOT.down * size, y0, y1),
  };
  const reach = Math.hypot(view.w, view.h) || 1;
  const cost = (p) => COVER * covered(footAt(p, size), blocked) + Math.hypot(p.x - near.x, p.y - near.y) / reach;
  let best = near,
    least = cost(near);
  const step = Math.max(8, size / 10);
  for (let y = y0; y <= y1; y += step)
    for (let x = x0; x <= x1; x += step) {
      const c = cost({ x, y });
      if (c < least) {
        least = c;
        best = { x, y };
      }
    }
  return best;
}

const MEDIA = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED']);
const CONTROL = new Set(['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);
const MOST = 6000; // elements read: a feed of every page is far under it on the screen

// The page as laid out: the title’s words (not its block, which runs the column’s
// width), and everything on the screen she should keep off. A picture kept from a
// screen reader (aria-hidden: Projects’ cartridges, Contact’s paper plane) is soft
// ground; the words and line drawings of such decoration, what is hidden, and a
// backdrop over most of the screen are not ground at all.
export function readPage(doc, view, anchor, skip) {
  const blocked = [];
  const range = doc.createRange();
  const shown = (r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < view.w && r.top < view.h;
  const add = (r, weight) => blocked.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, weight });
  let read = 0;
  const walk = (el, decor) => {
    if (el === skip || ++read > MOST) return;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) return;
    const r = el.getBoundingClientRect();
    const on = shown(r);
    // (a box of no size may still hold what is placed outside it; one with a size, off the screen, is left)
    if (!on && r.width > 0 && r.height > 0) return;
    const tag = el.tagName.toUpperCase();
    const big = r.width * r.height > 0.6 * view.w * view.h;
    const sized = on && !big && Math.min(r.width, r.height) >= 24;
    if (MEDIA.has(tag)) {
      if (sized) add(r, decor ? WEIGHT.decor : WEIGHT.media);
      return;
    }
    if (tag === 'SVG') {
      if (sized && !decor) add(r, WEIGHT.text);
      return;
    }
    const quiet = decor || el.getAttribute('aria-hidden') === 'true';
    if (CONTROL.has(tag)) {
      if (on && !big && !quiet) add(r, WEIGHT.control);
      return;
    }
    for (const node of el.childNodes) {
      if (node.nodeType === 1) walk(node, quiet);
      else if (!quiet && node.nodeType === 3 && /\S/.test(node.data)) {
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) if (shown(line)) add(line, WEIGHT.text);
      }
    }
  };
  if (doc.body) walk(doc.body, false);
  range.selectNodeContents(anchor);
  let title = null;
  for (const r of range.getClientRects()) {
    if (!(r.width > 0 && r.height > 0)) continue;
    title = title
      ? { left: Math.min(title.left, r.left), top: Math.min(title.top, r.top), right: Math.max(title.right, r.right), bottom: Math.max(title.bottom, r.bottom) }
      : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }
  if (!title) {
    const r = anchor.getBoundingClientRect();
    title = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }
  return { title, blocked };
}

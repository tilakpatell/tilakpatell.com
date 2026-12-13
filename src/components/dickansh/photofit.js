// His photos, fitted to the world's frames: the rules, apart from the
// drawing (./photowall.js paints them; scripts/dickansh-seal.mjs reads a
// photo's settings with photoEntry). Pure, tested; coverCrop's bounds are
// proved in proofs/Proofs/PhotoFit.lean.
//
// USES: the kinds of place a photo may show in. `wall` is any frame; the
//   rest narrow it: `portrait` (head and shoulders), `standing` (full
//   length), `kitchen` (cooking), `sticker` (a cut-out face)
// photoEntry(given) → { caption, use, focus, crop, leave } from a
//   captions.json value (a caption string, or an object of those keys); throws
//   on a malformed one, naming the setting, never the caption
// coverCrop({ w, h, focus }, aspect) → { sx, sy, sw, sh }: the largest
//   rectangle of that aspect inside the photo, as near centred on the focus
//   as the edges allow, so the focus is always inside it (a face never cut)
// grid(slots) → { cols, rows }: the slots' grid, as square as it goes
// slotRect(i, cols, cell) → { x, y, s }: slot i's square in the atlas, px
// fitIn(w, h, s, pad) → { x, y, w, h }: a frame of w × h laid in a square
//   slot of s px, as big as it goes inside the padding, centred
// assign(frames, photos, use) → for each frame ({ w, h, use? }) the index of
//   the photo it shows, or -1 for its stand-in: only photos whose `use` meets
//   the frame's (else the place's), a tall frame a tall photo first, each in
//   turn before any again

export const USES = ['wall', 'portrait', 'standing', 'kitchen', 'sticker'];

const unit = (x) => Math.min(1, Math.max(0, x));
const isUnit = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1;

export function photoEntry(given) {
  if (given == null) return { caption: '', use: ['wall'], focus: [0.5, 0.4], crop: null, leave: false };
  if (typeof given === 'string') return { ...photoEntry(null), caption: given };
  if (typeof given !== 'object' || Array.isArray(given)) throw new Error('a photo’s entry is a caption or an object { caption, use, focus, crop, leave }');
  const out = photoEntry(null);
  if (given.caption != null) {
    if (typeof given.caption !== 'string') throw new Error('`caption` is a string');
    out.caption = given.caption;
  }
  if (given.use != null) {
    const use = Array.isArray(given.use) ? given.use : [given.use];
    const bad = use.filter((u) => !USES.includes(u));
    if (!use.length || bad.length) throw new Error(`\`use\` is a list of ${USES.join(', ')}; not ${bad.join(', ') || 'empty'}`);
    out.use = [...new Set(use)];
  }
  if (given.focus != null) {
    if (!Array.isArray(given.focus) || given.focus.length !== 2 || !given.focus.every(isUnit)) throw new Error('`focus` is [x, y], each 0 to 1 across and down the photo');
    out.focus = [...given.focus];
  }
  if (given.crop != null) {
    const c = given.crop;
    if (!Array.isArray(c) || c.length !== 4 || !c.every(isUnit) || c[2] <= 0 || c[3] <= 0 || c[0] + c[2] > 1 + 1e-9 || c[1] + c[3] > 1 + 1e-9) throw new Error('`crop` is [x, y, width, height], each 0 to 1 of the photo, inside it');
    out.crop = [...c];
  }
  if (given.leave != null) out.leave = Boolean(given.leave);
  return out;
}

// the focus moves with a crop: given in the whole photo, it's re-read in the
// part kept (and held inside it)
export function focusIn(focus, crop) {
  if (!crop) return focus;
  return [unit((focus[0] - crop[0]) / crop[2]), unit((focus[1] - crop[1]) / crop[3])];
}

export function coverCrop({ w, h, focus = [0.5, 0.5] }, aspect) {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  // as wide as the photo, unless that's taller than it: then as tall
  let sw = w;
  let sh = w / a;
  if (sh > h) {
    sh = h;
    sw = h * a;
  }
  const sx = Math.min(w - sw, Math.max(0, unit(focus[0]) * w - sw / 2));
  const sy = Math.min(h - sh, Math.max(0, unit(focus[1]) * h - sh / 2));
  return { sx, sy, sw, sh };
}

export function grid(slots) {
  const n = Math.max(1, Math.floor(slots));
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

export const slotRect = (i, cols, cell) => ({ x: (i % cols) * cell, y: Math.floor(i / cols) * cell, s: cell });

export function fitIn(w, h, s, pad = 0) {
  const room = Math.max(1, s - 2 * pad);
  const k = room / Math.max(w, h);
  const fw = w * k;
  const fh = h * k;
  return { x: (s - fw) / 2, y: (s - fh) / 2, w: fw, h: fh };
}

export function assign(frames, photos, use = ['wall']) {
  const all = photos.map((p, i) => ({ i, tall: p.h > p.w, use: p.use ?? ['wall'] }));
  const seen = new Map(all.map((p) => [p.i, 0]));
  let turn = 0;
  return frames.map((f) => {
    // (a frame may name its own kinds, `f.use`; else the place's)
    const want = new Set(f.use ?? use);
    const fit = all.filter((p) => p.use.some((u) => want.has(u)));
    if (!fit.length) return -1;
    const tall = f.h > f.w;
    // the least shown so far, of the same shape as the frame where one is,
    // ties to the next in turn
    const pool = fit.some((p) => p.tall === tall) ? fit.filter((p) => p.tall === tall) : fit;
    const least = Math.min(...pool.map((p) => seen.get(p.i)));
    const cands = pool.filter((p) => seen.get(p.i) === least);
    const pick = cands.find((p) => p.i >= turn) ?? cands[0];
    seen.set(pick.i, least + 1);
    turn = pick.i + 1;
    return pick.i;
  });
}

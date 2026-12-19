// The two ways a world shows the one you play: from behind them (third
// person, where every world opens) or out of their own eyes (first). One
// key, V, wherever a world has it free; a world's Menu carries the same
// switch for a phone (runtime/hud's ViewItem). A world keeps a blend, 0
// behind and 1 at the eyes, eased by `easeView`, and hands its two poses to
// `mixPose`; the one you play isn't drawn once the blend is past `HIDE`
// (`hidden`), so the camera never looks out from inside them.
//
//   VIEWS, otherView(v), isFirst(v)
//   VIEW_CODE ('KeyV'), VIEW_ROW (the guide's row), SEAT_ROW (a ship's or a car's)
//   VIEW_WORDS, SEAT_WORDS: what a toast or a Menu says the view is
//   forwardOf(yaw, pitch) → [x, y, z]: yaw 0 looks along +z, a positive pitch up
//   eyesPose(head, yaw, pitch, { ahead, reach }) → { pos, look }
//   easeView(k, first, dt, rate) → the blend, a frame on
//   mixPose(third, first, k) → { pos, look } between the two
//   hidden(k) → whether the one you play is out of sight
//   VIEW_KEPT, VIEW_KEY: the sessionStorage key a walk keeps its view under for the visit
//   keptView(storage, fallback = 'third') → the view kept, read warily (the fallback where none is)
//   keepView(storage, view) → the view kept (one of the two), for every room walked after
//   pressWords(v) → what P does from a view, on the line on foot (FootHint.jsx)

export const VIEWS = ['third', 'first'];
export const VIEW_CODE = 'KeyV';
export const VIEW_ROW = ['V', 'Third or first person'];
export const SEAT_ROW = ['V', 'Cockpit or chase camera'];
export const VIEW_WORDS = { third: 'Over the shoulder', first: 'Through the eyes' };
export const SEAT_WORDS = { third: 'Chase camera', first: 'From the seat' };

// (hand: the blend a second, about a third of a second from one view to the other)
export const VIEW_RATE = 9;
// (hand: the blend past which the body is hidden: the camera is still well clear of it)
export const HIDE = 0.45;

export const isFirst = (v) => v === 'first';
export const otherView = (v) => (isFirst(v) ? 'third' : 'first');
// a kept or passed value, made one of the two (anything else: behind them)
export const viewOf = (v) => (isFirst(v) ? 'first' : 'third');

export function forwardOf(yaw, pitch = 0) {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
}

// the camera at the eyes: `ahead` metres in front of the head along the
// level heading (past a face that can't be hidden), looking `reach` on
export function eyesPose(head, yaw, pitch = 0, { ahead = 0, reach = 10 } = {}) {
  const f = forwardOf(yaw, pitch);
  const pos = [head[0] + Math.sin(yaw) * ahead, head[1], head[2] + Math.cos(yaw) * ahead];
  return { pos, look: [pos[0] + f[0] * reach, pos[1] + f[1] * reach, pos[2] + f[2] * reach] };
}

export function easeView(k, first, dt, rate = VIEW_RATE) {
  const to = first ? 1 : 0;
  const now = Number.isFinite(k) ? k : to;
  if (!(dt > 0)) return now;
  const next = now + (to - now) * (1 - Math.exp(-rate * dt));
  return Math.abs(to - next) < 0.002 ? to : next;
}

const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// (smoothstep on the blend: it leaves and arrives gently)
export function mixPose(third, first, k) {
  if (k <= 0) return third;
  if (k >= 1) return first;
  const s = k * k * (3 - 2 * k);
  return { pos: lerp3(third.pos, first.pos, s), look: lerp3(third.look, first.look, s) };
}

export const hidden = (k) => k > HIDE;

// One choice for the visit: a walk that leaves a room for the next (a doorway, a lift's ride, a
// ladder, a seat, or a switch of the one walked) reads the view the walker last chose.
export const VIEW_KEPT = 'tp-walk-view';
export const VIEW_KEY = VIEW_KEPT;

export function keptView(storage = null, fallback = 'third') {
  try {
    const v = storage?.getItem(VIEW_KEPT);
    return v === 'first' || v === 'third' ? v : viewOf(fallback);
  } catch {
    return viewOf(fallback); // (storage unavailable: the fallback)
  }
}

export function keepView(storage, view) {
  const kept = viewOf(view);
  try {
    storage?.setItem(VIEW_KEPT, kept);
  } catch {
    /* storage unavailable: kept for this page only */
  }
  return kept;
}

export const pressWords = (v) => (isFirst(v) ? 'third person' : 'first person');

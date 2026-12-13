// A station's view fitted to the part of the screen the HUD leaves free
// (./TiffinHud.jsx measures it: under the line of tickets, left of the main
// ticket, over the work strip), so the work, its bins and its tools sit in
// the middle of what you can see, on a 4:3 tablet as on an ultrawide, and
// none of it under a card. The camera's eye never moves (the bins' pictures
// are drawn from it, ./binshot.js): only its field of view and the view's
// offset (three's setViewOffset) change, so a pan's anamorphic picture
// still lines up.
//
// A station's work is a box in the view's tan space (./plan.js
// STATIONS[kind].frame): u across, right positive; v down, down positive;
// a point at (u, v) is drawn at (w/2 + u·k, h/2 + v·k), k = (h/2)/tan(fov/2).
//
// frameStation(work, { w, h, free }) → { fov, x, y }
//   `work`: { u: [u0, u1], v: [v0, v1] }; `free`: { l, t, r, b } in pixels,
//   or null. `fov` in degrees; `x`, `y` the view offset's shift in pixels
//   (setViewOffset(w, h, x, y, w, h)). With nothing measured, the plain view.
// place(framing, { w, h }, u, v) → [x, y], where a point lands (for the tests).
// The fit and the centring are proved: proofs/Proofs/TiffinFrame.lean.

export const REF_FOV = 48; // (a station's view as it was laid out, at 16:9 with the whole screen)
const ZOOM_CAP = 1.6; // (a small station is never drawn more than this much bigger than at REF_FOV)
const MAX_FOV = 78; // (wider than this and the worktop's ends bend away)
const PAD = 0.04; // (a little air round the work, a share of its size)
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function frameStation(work, { w, h, free }) {
  const plain = { fov: REF_FOV, x: 0, y: 0 };
  if (!free || !work || free.r - free.l < 40 || free.b - free.t < 40 || !(w > 0) || !(h > 0)) return plain;
  const cw = (work.u[1] - work.u[0]) * (1 + 2 * PAD);
  const ch = (work.v[1] - work.v[0]) * (1 + 2 * PAD);
  const kRef = h / 2 / Math.tan(rad(REF_FOV / 2));
  const kMin = h / 2 / Math.tan(rad(MAX_FOV / 2));
  // pixels per unit of tan: as big as the free part allows, no bigger than the cap
  const k = Math.max(kMin, Math.min((free.r - free.l) / cw, (free.b - free.t) / ch, kRef * ZOOM_CAP));
  const fov = deg(2 * Math.atan(h / 2 / k));
  const uc = (work.u[0] + work.u[1]) / 2;
  const vc = (work.v[0] + work.v[1]) / 2;
  return { fov, x: w / 2 + uc * k - (free.l + free.r) / 2, y: h / 2 + vc * k - (free.t + free.b) / 2 };
}

export function place(f, { w, h }, u, v) {
  const k = h / 2 / Math.tan(rad(f.fov / 2));
  return [w / 2 + u * k - f.x, h / 2 + v * k - f.y];
}

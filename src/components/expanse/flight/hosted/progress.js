// How far Astra's load has come, told so it never goes back and never sits
// still while the page can still run: the descent holds on it, and a hold
// that hears nothing for 20 s is ended (the planet-flight lane's readiness
// contract: progress at least every 2 s, never going back). Astra's ground
// program is one large shader; where the browser compiles in parallel
// (KHR_parallel_shader_compile, which three's compileAsync uses) the page
// keeps running while it compiles, and a beat every half second eases the
// share on toward the end of that step. Where it cannot (a software
// renderer), the page itself is stopped while the shader compiles, and so
// is the beat: nothing is told that did not happen.
//
// Pure.
//
//   BEAT → ms between the beats
//   ahead(share, to) → the share moved on to `to`, never back
//   nudge(share, ceiling) → one beat's step toward the step's ceiling: an eightieth of what is left, so it
//     still moves after ten minutes of beats and never reaches it

export const BEAT = 500;
export const ahead = (share, to) => Math.max(share, to);
export function nudge(share, ceiling) {
  if (share >= ceiling) return share;
  return share + (ceiling - share) / 80;
}

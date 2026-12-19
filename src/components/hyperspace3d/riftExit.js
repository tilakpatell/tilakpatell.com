// The way out at the far end of the Rick and Morty crossings' flume
// (crossingRift.js), as numbers: how far down the flume the exit portal is,
// and so how big its lip is on the screen, in the flume's own perspective.
// Pure, so it's tested in Node; EXIT_GLSL is the same sums for the shader.
//
// The flume is a tube one unit round, looked down: a wall `depth` units
// ahead is FLUME_LENS / depth half-heights from the vanishing point
// (crossingRift.js's flume). The exit is a ring EXIT.ring of the tube's
// radius seated across it, so its lip is FLUME_LENS · ring / depth. The
// lip is gas alight: EXIT.lip its half width (of its radius), EXIT.halo how
// fast its light falls off on the walls round it (a lip radius out, 1/e^halo).
//
// Inside (s seconds in) it comes on from EXIT.start toward EXIT.hold, by
// EXIT.tau, never nearer, however long the ride is held for the next page.
// On the way out (out 0 … 1) the ship flies at it and through it: its depth
// goes to nothing as (1 − out)^EXIT.rush, so its lip rushes up and out past
// the screen's corners; on a screen narrower than a wide one (`corner`, half-
// heights from its middle to its corner: crossing.js's cornerOf) it is held
// back as far as that is nearer, so it goes past them as late.

export const FLUME_LENS = 0.42;
export const EXIT = Object.freeze({ ring: 0.82, start: 2.9, hold: 1.15, tau: 2, rush: 2.2, lip: 0.17, halo: 4 });
// a wide screen's corner (16:9), half-heights
export const WIDE = Math.hypot(16 / 9, 1);

export function exitDepth(s, out, corner = WIDE) {
  const d = EXIT.hold + (EXIT.start - EXIT.hold) * Math.exp(-Math.max(s, 0) / EXIT.tau);
  const o = Math.min(Math.max(out, 0), 1);
  const narrow = 1 + (WIDE / Math.max(corner, 0.5) - 1) * o;
  return Math.max(d * (1 - o) ** EXIT.rush * narrow, 1e-3);
}

// the lip's radius on the screen, half-heights (to the middle of its goo)
export const exitRadius = (s, out, corner = WIDE) => (FLUME_LENS * EXIT.ring) / exitDepth(s, out, corner);

const f = (n) => n.toFixed(4);
export const EXIT_GLSL = /* glsl */ `
const float FLUME_LENS = ${f(FLUME_LENS)};
const float EXIT_RING = ${f(EXIT.ring)};
const float EXIT_LIP = ${f(EXIT.lip)};
const float EXIT_HALO = ${f(EXIT.halo)};
float exitDepth(float s, float o, float corner) {
  float d = ${f(EXIT.hold)} + ${f(EXIT.start - EXIT.hold)} * exp(-max(s, 0.0) / ${f(EXIT.tau)});
  o = clamp(o, 0.0, 1.0);
  float narrow = 1.0 + (${f(WIDE)} / max(corner, 0.5) - 1.0) * o;
  return max(d * pow(1.0 - o, ${f(EXIT.rush)}) * narrow, 1e-3);
}
`;

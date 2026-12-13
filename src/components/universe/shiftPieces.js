// The pieces of each ship's shift (HudShift.jsx draws them, shift.css moves
// them): what each motion is made of and where each piece stands. Pure and
// fixed, tested in Node: the same pieces in the same places every shift, so
// nothing is worked out as it plays. Each piece is one small element that
// shift.css only moves and fades; what makes a piece differ from its
// neighbours (its angle, its length, its place, its start) is set here, once,
// as plain properties (`rotate`, `left`, `width` …) and a start (`--d` on the
// way down, `--di` on the way back), never inside a keyframe, so every
// keyframe is the same for its kind and the compositor can run it alone.
// decisions/2026-12-13-the-shift-is-the-ships.md
//
// shiftPieces(style) → [{ key, part, mod?, style, text?, n? }]
//   part, mod: shift.css's .hs-<part> and .hs-<mod>; style: a React style;
//   text, n: an element tile's symbol and its atomic number

// the golden angle, so pieces round a centre never line up in spokes
const GOLDEN = 137.508;
const deg = (a) => `${Math.round(((a % 360) + 360) % 360)}deg`;
const ms = (x) => `${Math.round(x)}ms`;

// the cruiser: a portal springs open, its two swirls turning against each other
// and its rim lit, and goo splashes off it, near, mid and far
function portal() {
  const drops = Array.from({ length: 10 }, (_, i) => ({
    key: `drop${i}`,
    part: 'drop',
    mod: ['near', 'mid', 'far'][i % 3],
    style: { rotate: deg(i * 36 + (i % 2 ? 11 : -7)), '--d': ms(140 + (i % 4) * 30), '--di': ms((i % 3) * 40) },
  }));
  return [{ key: 'glow', part: 'glow', style: {} }, { key: 'disc', part: 'disc', style: {} }, { key: 'swirl', part: 'swirl', style: {} }, { key: 'swirl2', part: 'swirl2', style: {} }, { key: 'rim', part: 'rim', style: {} }, ...drops];
}

// the X-wing: the targeting computer comes up over the screen, its line
// sweeps, its reticle spins in, four crosshairs close on it and it locks
function scan() {
  const ticks = [0, 90, 180, 270].map((a, i) => ({ key: `tick${i}`, part: 'tick', style: { rotate: deg(a), '--d': ms(60 + i * 25) } }));
  // (one bracket's drawing and move, the top-left's, mirrored into each corner)
  const brackets = ['1 1', '-1 1', '1 -1', '-1 -1'].map((flip, i) => ({ key: `b${i}`, part: 'bracket', style: { scale: flip, '--d': ms(i * 20) } }));
  return [{ key: 'lines', part: 'lines', style: {} }, { key: 'sweep', part: 'sweep', style: {} }, ...brackets, { key: 'reticle', part: 'reticle', style: {} }, { key: 'ring', part: 'ring', style: {} }, ...ticks, { key: 'lock', part: 'lock', style: { '--d': ms(260) } }];
}

// the Falcon: the stars stretch into lightspeed's streaks round the middle,
// in a blue tunnel, and a flash as it jumps
export const STREAKS = 28;
function jump() {
  const streaks = Array.from({ length: STREAKS }, (_, i) => {
    const long = 16 + ((i * 7) % 5) * 6; // (16 to 40 of the screen's longer side)
    return {
      key: `s${i}`,
      part: 'streak',
      ...(i % 6 === 0 ? { mod: 'bright' } : {}),
      style: { rotate: deg(i * GOLDEN + ((i * 13) % 7)), width: `${long}vmax`, '--d': ms(((i * 37) % 9) * 15), '--di': ms(((i * 23) % 5) * 20) },
    };
  });
  return [{ key: 'tunnel', part: 'tunnel', style: {} }, ...streaks, { key: 'flash', part: 'flash', style: {} }];
}

// the RV: the lab's element tiles come up green through the desert's haze,
// blue crystals glint, and the cook's smoke rises past them
export const TILES = Object.freeze([
  { text: 'Br', n: 35, at: [12, 20] },
  { text: 'Ba', n: 56, at: [22, 66] },
  { text: 'C', n: 6, at: [40, 14] },
  { text: 'H', n: 1, at: [62, 72] },
  { text: 'N', n: 7, at: [76, 22] },
  { text: 'Hg', n: 80, at: [86, 60] },
]);
const CRYSTALS = [[18, 42, 20], [33, 30, -35], [50, 60, 55], [68, 42, -15], [80, 76, 40], [46, 84, -50], [92, 34, 25]];
function haze() {
  const tiles = TILES.map((t, i) => ({ key: `t${i}`, part: 'tile', text: t.text, n: t.n, style: { left: `${t.at[0]}%`, top: `${t.at[1]}%`, '--d': ms(i * 55), '--di': ms(((i * 3) % 4) * 45) } }));
  const crystals = CRYSTALS.map(([x, y, a], i) => ({ key: `c${i}`, part: 'crystal', style: { left: `${x}%`, top: `${y}%`, rotate: deg(a), '--d': ms(120 + (i % 4) * 50), '--di': ms((i % 3) * 50) } }));
  const smoke = [8, 34, 60, 84].map((x, i) => ({ key: `m${i}`, part: 'smoke', style: { left: `${x}%`, '--d': ms(i * 40), '--di': ms(((i + 1) % 3) * 40) } }));
  return [{ key: 'haze', part: 'haze', style: {} }, ...smoke, ...tiles, ...crystals];
}

// no ship: the house glass catches a sheen of light, its edge bright, a
// fainter one behind it
function sheen() {
  return [{ key: 'band2', part: 'band2', style: {} }, { key: 'band', part: 'band', style: {} }, { key: 'edge', part: 'edge', style: {} }];
}

const MAKERS = { portal, scan, jump, haze, sheen };
const MADE = Object.fromEntries(Object.entries(MAKERS).map(([style, make]) => [style, Object.freeze(make())]));

export function shiftPieces(style) {
  return MADE[style] ?? MADE.sheen;
}

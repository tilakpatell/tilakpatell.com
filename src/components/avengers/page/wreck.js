// The wreck on the Doomsday page: a ship flown into the Marvel planet too fast
// comes down on /avengers (universe/playAs.js's CRASH_PAGES), cracks the
// masthead's glass where it strikes, ploughs a furrow to where it stops, and
// lies there for the visit. This is the part with no drawing in it: what is
// kept, how far she slides, the shape of the furrow and of the cracks, and
// what the card offers. Pure, held by wreck.test.js; Wreck.jsx draws it, and
// the ship herself is the site's arrival (components/arrival/).
//
//   WRECK_KEY: the tab's record, { id, speed, dress, colour, crew }
//   readWreck(raw) → that record made good, or null
//   slideFor(speed) → SLIDE_LEAST … SLIDE_MOST: how many of the arrival's usual slides she runs (faster, further)
//   downCard({ citadel }) → { kicker, title, acts: [{ id, label, to? }] }: launch always, the walk once the Citadel is open
//   furrow({ hit, rest, size, seed }) → the furrow from where she struck to where she stopped, in page px
//   cracks({ size, seed }) → the glass's cracks about the point she struck, as SVG paths about 0,0
//   cardCorner({ rest, view, card }) → 'top' (the right-hand corner under the top row) or 'bottom' (the house's, bottom left)

export const WRECK_KEY = 'tp-mv-wreck';

// The Citadel at the End of Time (the design's §4.4): its door opened with lane M4.
export const CITADEL_TO = '/avengers/citadel';
export const CITADEL_OPEN = true;

const KINDS = ['falcon', 'cruiser', 'rv', 'xwing', 'destroyer'];

export function readWreck(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { id, speed, dress, colour, crew } = raw;
  if (typeof id !== 'string' || !id || !Number.isFinite(speed) || speed < 0) return null;
  if (!dress || typeof dress !== 'object' || !KINDS.includes(dress.kind) || !dress.loadout || typeof dress.loadout !== 'object') return null;
  return {
    id,
    speed,
    dress,
    colour: typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#d9a93a',
    crew: Array.isArray(crew) ? crew.filter((c) => typeof c === 'string').slice(0, 4) : [],
  };
}

// The map's speeds (universe/ship.js): a crash is anything over 2.4 a second, the
// boost 12, the boost out in the open 300. She slides 3.5 of the
// arrival's usual runs at the slowest crash, so the furrow shows from under her hull,
// and six at the open boost's, on a log scale (her hull covers the first two).
export const SLIDE_LEAST = 3.5;
export const SLIDE_MOST = 6;
const SLOW = 2.4;
const FAST = 300;

export function slideFor(speed) {
  if (!Number.isFinite(speed) || speed <= SLOW) return SLIDE_LEAST;
  const k = Math.min(1, Math.log(speed / SLOW) / Math.log(FAST / SLOW));
  return SLIDE_LEAST + (SLIDE_MOST - SLIDE_LEAST) * k * k * (3 - 2 * k);
}

export function downCard({ citadel = CITADEL_OPEN } = {}) {
  return {
    kicker: 'Crashed · Marvel',
    title: 'Your ship is down.',
    acts: [{ id: 'launch', label: 'Patch it and launch' }, ...(citadel ? [{ id: 'walk', label: 'Walk to the Citadel', to: CITADEL_TO }] : [])],
  };
}

// A little seeded generator, so a wreck is drawn the same each time it is drawn.
function random(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;

// The furrow, drawn along +x from 0 (where she struck) to `length` (where she
// stopped) and turned and moved into place by `x`, `y` and `angle` (degrees).
// It opens narrow and widens to the end, where the hull ploughed the page into
// a heap; its edges are torn, a lip of the page's top layer along each, and
// embers lie in it.
export function furrow({ hit, rest, size, seed = 1 }) {
  const rand = random(seed);
  const dx = rest.x - hit.x,
    dy = rest.y - hit.y;
  const length = Math.hypot(dx, dy);
  const half = (u) => size * (0.045 + 0.09 * u * u * (3 - 2 * u));
  const n = Math.max(6, Math.ceil(length / 10));
  const top = [],
    bottom = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = u * length,
      w = half(u);
    const tear = (0.72 + 0.5 * rand()) * w;
    const tear2 = (0.72 + 0.5 * rand()) * w;
    top.push([r1(x), r1(-tear)]);
    bottom.push([r1(x), r1(tear2)]);
  }
  // (the far end rounds off under the hull)
  const end = [r1(length + half(1) * 0.6), 0];
  const pts = (list) => list.map(([x, y]) => `${x} ${y}`).join(' L ');
  const d = `M 0 0 L ${pts(top)} L ${end[0]} ${end[1]} L ${pts([...bottom].reverse())} Z`;
  const embers = Array.from({ length: Math.max(3, Math.round(length / 24)) }, (_, i) => {
    const u = 0.1 + 0.85 * rand();
    return { x: r1(u * length), y: r1((rand() - 0.5) * half(u)), r: r1(0.8 + rand() * 1.8), delay: r1(rand() * 2.4), i };
  });
  return {
    x: hit.x,
    y: hit.y,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    length,
    d,
    lips: [`M ${pts(top)}`, `M ${pts(bottom)}`],
    embers,
    reach: length + half(1),
    wide: half(1),
  };
}

// The glass's cracks: rays from the strike, each broken at random, and rings
// of short chords between neighbouring rays, as a struck pane breaks.
export function cracks({ size, seed = 7 }) {
  const rand = random(seed);
  const rays = 13;
  const most = size * 0.72;
  const ends = [];
  const lines = [];
  for (let i = 0; i < rays; i++) {
    let a = (i / rays) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const reach = most * (0.45 + 0.55 * rand());
    let x = 0,
      y = 0;
    const pts = [[0, 0]];
    const at = [];
    for (let r = 0; r < reach; ) {
      const step = size * (0.06 + 0.1 * rand());
      r = Math.min(reach, r + step);
      a += (rand() - 0.5) * 0.35;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
      pts.push([r1(x), r1(y)]);
      at.push({ r, x, y });
    }
    ends.push(at);
    lines.push(`M ${pts.map(([px, py]) => `${px} ${py}`).join(' L ')}`);
    // (a spur off the ray, now and then)
    if (rand() < 0.55 && pts.length > 3) {
      const [sx, sy] = pts[2 + Math.floor(rand() * (pts.length - 3))];
      const b = a + (rand() < 0.5 ? 0.9 : -0.9);
      const l = size * (0.08 + 0.12 * rand());
      lines.push(`M ${sx} ${sy} L ${r1(sx + Math.cos(b) * l)} ${r1(sy + Math.sin(b) * l)}`);
    }
  }
  const rings = [];
  for (const ring of [0.1, 0.2, 0.32, 0.46, 0.62]) {
    const r = size * ring;
    for (let i = 0; i < rays; i++) {
      if (rand() < 0.2) continue;
      const p = ends[i].find((q) => q.r >= r);
      const q = ends[(i + 1) % rays].find((s) => s.r >= r);
      if (p && q) rings.push(`M ${r1(p.x)} ${r1(p.y)} L ${r1(q.x)} ${r1(q.y)}`);
    }
  }
  return { lines, rings, reach: most };
}

// The card keeps off the wreck: under the top row on the right unless she lies there.
export function cardCorner({ rest, view, card = { w: 380, h: 150 } }) {
  if (!rest || !view) return 'top';
  const left = view.w - 16 - card.w,
    bottom = 64 + card.h;
  return rest.x > left - 40 && rest.y < bottom + 40 ? 'bottom' : 'top';
}

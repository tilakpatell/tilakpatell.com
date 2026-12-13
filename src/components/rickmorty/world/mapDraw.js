// C-137's map, drawn as Rick's scanner shows it: a dark field under a
// lime grid that moves with the ground, the town in the show's colours with
// a lime line round what's built, the doors as rings, the portals turning,
// every game in the place marked by what it is (./mapLook.js's MAP_GAMES),
// the Mega Seed rush's seeds while one runs, whoever's about, the next
// thing to do as a gold ring, and Morty, with the scanner's sweep going
// round him. Two of it: the HUD's corner map (drawMap: a window on the
// street round Morty, or the room he's in) and the town map (drawTownMap,
// ./TownMap.jsx: the whole town, named, the games on it). A 2D canvas.
//
//   drawMap(canvas, s, goal, t, done)           the corner map, every third frame
//   drawTownMap(canvas, s, goal, t, done, opts) the town map, every frame it's open
//     s: the sim ({ area, m, c, flying, npcs, seeds, used, motorcade }), goal { x, z } | null,
//     opts: { focus: a game's id to ring, scale: canvas pixels to a CSS pixel }

import { ARCADE, AREAS, CRUISER, DINER, DRIVEWAY, FRONT_WALK, FURNITURE, GARAGE, HATCH, HOUSE_PARTS, INNER_WALLS, LIMO, LINKS, NEIGHBOURS, PLAN, RINGS, ROAD, SCHOOL_PARTS, TREES, YARDS, hotspotsIn } from './rules';
import { PICKS } from './dimensions/destinations';
import { BANDSTAND, LOT, PARK, POND, ROADS, SHOPS, TOWN_HOUSES, TOWN_TREES, WATER_TOWER } from './town/plan';
import { MAP_GAMES, SCAN, fitWindow, gameMarks, streetWindow } from './mapLook';

export const MAP_W = 184;
export const MAP_H = 124;
export const MAP_PX = 2; // canvas pixels to a CSS pixel
const TAU = Math.PI * 2;
const GRID = 20; // metres between the scanner's lines
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const FLOORS = { garage: 0xa9b3a4, school: 0xa9c6e0, arcade: 0x3d2a5c };
const centre = (parts) => {
  const x0 = Math.min(...parts.map((p) => p.x - p.w / 2));
  const x1 = Math.max(...parts.map((p) => p.x + p.w / 2));
  const z0 = Math.min(...parts.map((p) => p.z - p.d / 2));
  return { x: (x0 + x1) / 2, z: z0 };
};
const title = (name) => name.toLowerCase().replace(/(^|\s|&\s)([a-z])/g, (m) => m.toUpperCase());
// what the town map names, and where (a label sits just above its point)
const LANDMARKS = [
  { text: 'The Smiths’', ...centre(HOUSE_PARTS), big: true },
  { text: 'Harry Herpson High', ...centre(SCHOOL_PARTS), big: true },
  { text: 'Shoney’s', x: DINER.x, z: DINER.z - DINER.d / 2 },
  { text: 'The park', x: (PARK.x0 + PARK.x1) / 2, z: PARK.z0 + 8, big: true },
  { text: 'The pond', x: POND.x, z: POND.z + 2 },
  { text: 'Bandstand', x: BANDSTAND.x, z: BANDSTAND.z - BANDSTAND.r },
  // (a shop's name on its own front, made to fit it: the row stands shoulder to shoulder)
  ...SHOPS.map((s) => ({ text: title(s.name), x: s.x, z: s.z, fit: s.w })),
  { text: 'Parking lot', x: (LOT.x0 + LOT.x1) / 2, z: LOT.z0 + 4 },
  { text: 'Water tower', x: WATER_TOWER.x, z: WATER_TOWER.z - WATER_TOWER.r },
];

// a view: metres to canvas pixels for an area, and the painters' helpers on it
function viewOf(g, area, W, H, pad, u) {
  const { k, ox, oz } = fitWindow(area, W, H, pad);
  return viewAt(g, area, W, H, u, k, ox, oz);
}
// (a view at a given scale and offset: the still layer's, drawn off the page)
function viewAt(g, area, W, H, u, k, ox, oz) {
  const X = (x) => ox + x * k;
  const Z = (z) => oz + z * k;
  const rect = (x0, x1, z0, z1) => g.fillRect(X(x0), Z(z0), (x1 - x0) * k, (z1 - z0) * k);
  const edge = (x0, x1, z0, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * k, (z1 - z0) * k);
  const foot = (b, fill) => {
    g.fillStyle = fill;
    rect(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
    edge(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  };
  const disc = (x, z, r, fill, stroke) => {
    g.beginPath();
    g.arc(X(x), Z(z), r, 0, TAU);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.stroke();
    }
  };
  return { g, A: area, W, H, u, k, ox, oz, X, Z, rect, edge, foot, disc };
}

// the field and the grid over it, its lines on the ground's own metres
function field(v) {
  const { g, A, W, H, u, X, Z } = v;
  g.fillStyle = SCAN.field;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = SCAN.grid;
  g.lineWidth = 1 * u * 0.5;
  g.beginPath();
  for (let x = Math.ceil(A.x0 / GRID) * GRID; x <= A.x1; x += GRID) {
    g.moveTo(X(x), 0);
    g.lineTo(X(x), H);
  }
  for (let z = Math.ceil(A.z0 / GRID) * GRID; z <= A.z1; z += GRID) {
    g.moveTo(0, Z(z));
    g.lineTo(W, Z(z));
  }
  g.stroke();
}

function paintStreet(v, s) {
  const { g, A, u, k, X, Z, rect, foot, disc } = v;
  g.fillStyle = SCAN.lawn;
  rect(A.x0 - 40, A.x1 + 40, A.z0 - 40, A.z1 + 40);
  field({ ...v, A: { x0: A.x0 - 40, x1: A.x1 + 40, z0: A.z0 - 40, z1: A.z1 + 40 } });
  g.fillStyle = 'rgba(23, 63, 38, 0.82)';
  rect(A.x0, A.x1, A.z0, A.z1);
  g.fillStyle = SCAN.yard;
  for (const y of YARDS) rect(y.x0, y.x1, y.z0, y.z1);
  g.fillStyle = SCAN.park;
  rect(PARK.x0, PARK.x1, PARK.z0, PARK.z1);
  g.fillStyle = SCAN.water;
  g.beginPath();
  g.ellipse(X(POND.x), Z(POND.z), POND.rx * k, POND.rz * k, 0, 0, TAU);
  g.fill();
  g.fillStyle = SCAN.road;
  rect(LOT.x0, LOT.x1, LOT.z0, LOT.z1);
  for (const r of ROADS) {
    g.fillStyle = r.kind === 'road' ? SCAN.road : SCAN.walk;
    rect(r.x0, r.x1, r.z0, r.z1);
  }
  for (const tr of TOWN_TREES) disc(tr.x, tr.z, Math.max(1.6 * u, 1.7 * tr.s * k), '#2a6b34');
  g.strokeStyle = 'rgba(157, 255, 90, 0.55)';
  g.lineWidth = 0.8 * u;
  for (const h of TOWN_HOUSES) foot(h, css(h.tint));
  for (const sh of SHOPS) foot(sh, css(sh.tint));
  disc(BANDSTAND.x, BANDSTAND.z, BANDSTAND.r * k, '#f4f0e6', SCAN.line);
  disc(WATER_TOWER.x, WATER_TOWER.z, WATER_TOWER.r * k, '#c8d0d8', SCAN.line);
  // the main road, its sidewalks and its dashed line
  g.fillStyle = SCAN.walk;
  rect(A.x0 - 40, A.x1 + 40, ROAD.z - ROAD.w / 2 - ROAD.sidewalk, ROAD.z + ROAD.w / 2 + ROAD.sidewalk);
  g.fillStyle = SCAN.road;
  rect(A.x0 - 40, A.x1 + 40, ROAD.z - ROAD.w / 2, ROAD.z + ROAD.w / 2);
  g.strokeStyle = SCAN.gold;
  g.lineWidth = 0.8 * u;
  g.setLineDash([3 * u, 3 * u]);
  g.beginPath();
  g.moveTo(X(A.x0 - 40), Z(ROAD.z));
  g.lineTo(X(A.x1 + 40), Z(ROAD.z));
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = SCAN.walk;
  rect(DRIVEWAY.x0, DRIVEWAY.x1, DRIVEWAY.z0, DRIVEWAY.z1);
  g.fillStyle = '#b4533e';
  rect(FRONT_WALK.x0, FRONT_WALK.x1, FRONT_WALK.z0, FRONT_WALK.z1);
  for (const tr of TREES) disc(tr.x, tr.z, Math.max(1.6 * u, 1.7 * tr.s * k), '#2a6b34');
  g.strokeStyle = 'rgba(157, 255, 90, 0.55)';
  g.lineWidth = 0.8 * u;
  // Shoney's, yellow, and its lot; the limo at the kerb while the President's there
  g.fillStyle = SCAN.road;
  rect(DINER.x - DINER.w / 2 - 1.5, DINER.x + DINER.w / 2 + 1.5, DINER.z + DINER.d / 2, -ROAD.w / 2 - ROAD.sidewalk);
  for (const n of NEIGHBOURS) foot(n, n === DINER ? '#f0dc86' : css(n.tint));
  if (s.motorcade) foot({ x: LIMO.x, z: LIMO.z, w: LIMO.d, d: LIMO.w }, '#16171b');
  for (const p of SCHOOL_PARTS) foot(p, '#c0603f');
  // the Smiths', where it all starts: lit up
  g.save();
  g.shadowColor = SCAN.line;
  g.shadowBlur = 6 * u;
  g.strokeStyle = SCAN.line;
  g.lineWidth = 1.2 * u;
  foot(GARAGE, '#f4e3b5');
  for (const p of HOUSE_PARTS) foot(p, '#f4e3b5');
  g.restore();
}

function paintRooms(v, s, done) {
  const { g, A, u, k, X, Z, rect, edge, disc } = v;
  field(v);
  const rooms = PLAN.filter((r) => r.area === s.area);
  const ring = RINGS[s.area];
  g.strokeStyle = SCAN.line;
  g.lineWidth = 0.75 * u;
  g.globalAlpha = 0.85;
  if (ring) {
    g.fillStyle = css(rooms[0]?.floor ?? 0xc4a77a);
    g.beginPath();
    g.ellipse(X(ring.x), Z(ring.z), ring.a * k, ring.b * k, 0, 0, TAU);
    g.fill();
    g.stroke();
  } else if (rooms.length)
    for (const r of rooms) {
      g.fillStyle = css(r.floor);
      rect(r.x0, r.x1, r.z0, r.z1);
      edge(r.x0, r.x1, r.z0, r.z1);
    }
  else {
    g.fillStyle = css(FLOORS[s.area] ?? 0xc4a77a);
    rect(A.x0, A.x1, A.z0, A.z1);
  }
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(3, 11, 8, 0.45)';
  for (const f of FURNITURE) {
    if (f.area !== s.area) continue;
    const side = Math.abs(Math.sin(f.turn)) > 0.5;
    const w = side ? f.d : f.w;
    const d = side ? f.w : f.d;
    rect(f.x - w / 2, f.x + w / 2, f.z - d / 2, f.z + d / 2);
  }
  g.strokeStyle = SCAN.line;
  g.lineWidth = 1.5 * u;
  g.lineCap = 'round';
  for (const [x0, z0, x1, z1] of INNER_WALLS[s.area] ?? []) {
    g.beginPath();
    g.moveTo(X(x0), Z(z0));
    g.lineTo(X(x1), Z(z1));
    g.stroke();
  }
  // (as there are to reach: not a crystal picked up, nor one gone with its task)
  for (const h of hotspotsIn(s.area, done, (id) => PICKS.has(id) && s.used?.has(id))) disc(h.x, h.z, 1.9 * u, 'rgba(201, 255, 90, 0.85)');
  // the hatch in the garage floor
  if (s.area === 'garage') {
    g.fillStyle = '#3a4046';
    g.strokeStyle = SCAN.gold;
    g.lineWidth = 1 * u;
    rect(HATCH.x - HATCH.w / 2, HATCH.x + HATCH.w / 2, HATCH.z - HATCH.d / 2, HATCH.z + HATCH.d / 2);
    edge(HATCH.x - HATCH.w / 2, HATCH.x + HATCH.w / 2, HATCH.z - HATCH.d / 2, HATCH.z + HATCH.d / 2);
  }
}

// a portal: a green swirl turning; a door: a pale ring
function doors(v, area, t) {
  const { g, u, X, Z, disc } = v;
  for (const l of LINKS) {
    if (l.area !== area) continue;
    if (l.kind !== 'portal') {
      g.lineWidth = 1.3 * u;
      disc(l.x, l.z, 2.8 * u, null, SCAN.door);
      continue;
    }
    g.save();
    g.translate(X(l.x), Z(l.z));
    g.shadowColor = SCAN.line;
    g.shadowBlur = 5 * u;
    g.fillStyle = 'rgba(46, 139, 46, 0.85)';
    g.beginPath();
    g.arc(0, 0, 3.6 * u, 0, TAU);
    g.fill();
    g.strokeStyle = SCAN.line;
    g.lineWidth = 1.2 * u;
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.arc(0, 0, (1.4 + i * 1.6) * u, t * 3 + i * 2, t * 3 + i * 2 + Math.PI * 1.3);
      g.stroke();
    }
    g.restore();
  }
}

// a game's mark, by what it is; ticked and greyed once it's done
function mark(v, m, t, size = 1) {
  const { g, u, X, Z } = v;
  const x = X(m.x);
  const z = Z(m.z);
  const r = 3.2 * u * size;
  g.save();
  g.translate(x, z);
  const ink = m.done ? SCAN.done : SCAN.ink;
  g.lineWidth = 1 * u * size;
  g.strokeStyle = ink;
  // a disc to stand it on
  g.fillStyle = m.done ? 'rgba(95, 122, 106, 0.9)' : 'rgba(232, 255, 240, 0.95)';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = m.done ? '#b8c8bc' : { seed: SCAN.seed, stone: '#8a929a', poster: '#ff8fd0', egg: '#f4f0e6', cabinet: '#b47cff', quiz: '#52d6ff', ship: '#c4cad2', sauce: '#e8402e' }[m.icon] ?? SCAN.gold;
  g.beginPath();
  if (m.icon === 'seed') g.ellipse(0, 0, r * 0.38, r * 0.62, 0.4, 0, TAU);
  else if (m.icon === 'poster') g.rect(-r * 0.45, -r * 0.55, r * 0.9, r * 1.1);
  // (a sauce packet: a short, wide one)
  else if (m.icon === 'sauce') g.rect(-r * 0.5, -r * 0.36, r, r * 0.72);
  else if (m.icon === 'egg') g.ellipse(0, r * 0.05, r * 0.42, r * 0.58, 0, 0, TAU);
  else if (m.icon === 'cabinet') {
    // a joystick: its base and its ball
    g.rect(-r * 0.55, r * 0.05, r * 1.1, r * 0.4);
    g.moveTo(r * 0.28, -r * 0.3);
    g.arc(0, -r * 0.3, r * 0.28, 0, TAU);
  } else if (m.icon === 'quiz') g.arc(0, 0, r * 0.55, 0, TAU);
  else g.arc(0, 0, r * 0.5, 0, TAU);
  g.fill();
  g.stroke();
  if (m.icon === 'cabinet') {
    g.beginPath();
    g.moveTo(0, -r * 0.05);
    g.lineTo(0, r * 0.05);
    g.stroke();
  }
  if (m.done) {
    g.strokeStyle = SCAN.line;
    g.lineWidth = 1.4 * u * size;
    g.beginPath();
    g.moveTo(r * 0.35, r * 0.2);
    g.lineTo(r * 0.7, r * 0.6);
    g.lineTo(r * 1.3, -r * 0.4);
    g.stroke();
  }
  g.restore();
  // (a game not yet done breathes, so the eye finds it)
  if (!m.done) {
    g.strokeStyle = 'rgba(255, 210, 58, 0.55)';
    g.lineWidth = 0.8 * u;
    g.beginPath();
    g.arc(x, z, r + (1.5 + Math.sin(t * 3 + m.x) * 0.8) * u, 0, TAU);
    g.stroke();
  }
}

// the Mega Seed rush's seeds still lying round: gold, glowing, pulsing
function seeds(v, list, t) {
  const { g, u, X, Z } = v;
  if (!list?.length) return;
  g.save();
  g.shadowColor = SCAN.seed;
  g.shadowBlur = 6 * u;
  for (const sd of list) {
    g.fillStyle = SCAN.seed;
    g.beginPath();
    g.ellipse(X(sd.x), Z(sd.z), (1.6 + Math.sin(t * 6 + sd.x) * 0.4) * u, (2.4 + Math.sin(t * 6 + sd.x) * 0.5) * u, 0.4, 0, TAU);
    g.fill();
  }
  g.restore();
}

function people(v, npcs, t) {
  const { u, disc } = v;
  if (!Array.isArray(npcs)) return;
  for (const n of npcs) {
    if (!n.visible) continue;
    if (n.hunting) disc(n.x, n.z, (2.6 + Math.sin(t * 8) * 0.8) * u, SCAN.hunter, '#ffffff');
    else disc(n.x, n.z, 1.7 * u, n.dead ? '#4a4a4a' : SCAN.door, null);
  }
}

function goalRing(v, goal, t) {
  const { g, W, H, u, X, Z } = v;
  if (!goal) return;
  g.lineWidth = 2 * u;
  // (off the window: at its edge, the way to go)
  const pad = 7 * u;
  const gx = Math.min(W - pad, Math.max(pad, X(goal.x)));
  const gz = Math.min(H - pad, Math.max(pad, Z(goal.z)));
  g.save();
  g.shadowColor = SCAN.gold;
  g.shadowBlur = 6 * u;
  g.beginPath();
  g.arc(gx, gz, (6 + Math.sin(t * 4.5) * 1.6) * u, 0, TAU);
  g.strokeStyle = SCAN.gold;
  g.stroke();
  g.restore();
}

function arrow(v, x, z, turn, fill, size = 1) {
  const { g, u, X, Z } = v;
  g.save();
  g.translate(X(x), Z(z));
  g.rotate(turn);
  g.scale(size, size);
  g.fillStyle = fill;
  g.strokeStyle = SCAN.ink;
  g.lineWidth = 1.5 * u;
  g.beginPath();
  g.moveTo(0, -6.5 * u);
  g.lineTo(4.8 * u, 5 * u);
  g.lineTo(0, 2.4 * u);
  g.lineTo(-4.8 * u, 5 * u);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// the cruiser, parked, or flying (the arrow); Morty, on foot
function players(v, s, size = 1) {
  const { g, u, k, disc } = v;
  if (s.area === 'street') {
    if (s.flying) arrow(v, s.c.x, s.c.z, Math.PI - s.c.yaw, SCAN.line, size);
    else {
      g.lineWidth = 1.2 * u;
      disc(s.c.x, s.c.z, Math.max(3.4 * u * size, CRUISER.radius * k), '#c4cad2', SCAN.ink);
    }
  }
  if (!s.flying) arrow(v, s.m.x, s.m.z, Math.PI / 2 - s.m.face, SCAN.morty, size);
}

// the scanner's sweep: a wedge of lime going round whoever it's on
function sweep(v, at, t) {
  const { g, W, H, X, Z } = v;
  const r = Math.hypot(W, H);
  const a = (t * 1.4) % TAU;
  const x = X(at.x);
  const z = Z(at.z);
  const grad = g.createRadialGradient(x, z, 0, x, z, r * 0.6);
  grad.addColorStop(0, 'rgba(157, 255, 90, 0.16)');
  grad.addColorStop(1, 'rgba(157, 255, 90, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x, z);
  g.arc(x, z, r, a - 0.7, a);
  g.closePath();
  g.fill();
}

// the frame: the scanner's corner ticks, and north
function frame(v) {
  const { g, W, H, u } = v;
  g.strokeStyle = 'rgba(157, 255, 90, 0.7)';
  g.lineWidth = 1.2 * u;
  const c = 8 * u;
  const p = 3 * u;
  g.beginPath();
  for (const [x, y, sx, sy] of [[p, p, 1, 1], [W - p, p, -1, 1], [p, H - p, 1, -1], [W - p, H - p, -1, -1]]) {
    g.moveTo(x, y + sy * c);
    g.lineTo(x, y);
    g.lineTo(x + sx * c, y);
  }
  g.stroke();
  g.fillStyle = 'rgba(216, 255, 228, 0.85)';
  g.font = `700 ${7 * u}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.fillText('N', W - 9 * u, 5 * u);
}

export function drawMap(c, s, goal, t, done) {
  const g = c?.getContext('2d');
  if (!g) return;
  const W = c.width;
  const H = c.height;
  const u = MAP_PX;
  const A = s.area === 'street' ? streetWindow(AREAS.street, s.flying ? { x: s.c.x, z: s.c.z } : s.m, W / H, s.flying ? 220 : 130) : AREAS[s.area];
  const v = viewOf(g, A, W, H, 8 * u, u);
  g.setLineDash([]);
  g.lineJoin = 'round';
  still(v, s, done, c);
  doors(v, s.area, t);
  for (const m of gameMarks(s.area, done)) mark(v, m, t);
  if (s.area === 'street') seeds(v, s.seeds, t);
  people(v, s.npcs, t);
  if (!s.flying) sweep(v, s.m, t);
  goalRing(v, goal, t);
  players(v, s);
  frame(v);
}

// What doesn't move on the map, drawn once to a canvas off the page and copied
// in each frame: the rooms indoors, and outside the whole street at the
// window's scale (it follows Morty at a fixed width), copied at its offset.
// Drawn again only when stillKey changes; where no canvas can be made off
// the page, drawn straight on as before.
export const stillKey = (s, W, H, k, done) => `${s.area}|${W}x${H}|${k.toFixed(4)}|${s.area === 'street' ? Boolean(s.motorcade) : done.join(',')}`;
const STILL = { key: null, c: null, ox: 0, oz: 0 };
function paintStill(v, s, done) {
  const { g, A, u } = v;
  g.setLineDash([]);
  g.lineJoin = 'round';
  if (s.area === 'street') paintStreet(v, s);
  else if (s.area === 'annex') {
    field(v);
    g.fillStyle = '#3a2560';
    v.rect(A.x0, A.x1, A.z0, A.z1);
    g.strokeStyle = SCAN.line;
    g.lineWidth = 1 * u;
    v.foot(ARCADE, '#ff7ac8');
  } else paintRooms(v, s, done);
}
function still(v, s, done, page) {
  const key = stillKey(s, v.W, v.H, v.k, done);
  if (STILL.key !== key) {
    const street = s.area === 'street';
    // (the street with the 40 m its lawn and road run past its ends)
    const A = street ? { x0: AREAS.street.x0 - 40, x1: AREAS.street.x1 + 40, z0: AREAS.street.z0 - 40, z1: AREAS.street.z1 + 40 } : v.A;
    const w = street ? Math.ceil((A.x1 - A.x0) * v.k) : v.W;
    const h = street ? Math.ceil((A.z1 - A.z0) * v.k) : v.H;
    const c = page?.ownerDocument?.createElement?.('canvas') ?? null;
    const g = c && ((c.width = w), (c.height = h), c.getContext('2d'));
    if (!g) return paintStill(v, s, done);
    const ox = street ? -A.x0 * v.k : v.ox;
    const oz = street ? -A.z0 * v.k : v.oz;
    paintStill(viewAt(g, street ? AREAS.street : v.A, w, h, v.u, v.k, ox, oz), s, done);
    Object.assign(STILL, { key, c, ox, oz });
  }
  v.g.drawImage(STILL.c, v.ox - STILL.ox, v.oz - STILL.oz);
}

// the town map: the whole town, named, every game on it, Morty where he is
// a landmark's name, just above its point; one with `fit` (metres) is made to
// fit that width, smaller or on two lines, and sits on its point
function label(v, l, u) {
  const { g } = v;
  const font = (px) => `${l.big ? 800 : 700} ${px}px system-ui, sans-serif`;
  let px = (l.big ? 8 : 6.5) * u;
  let lines = [l.text];
  if (l.fit) {
    const room = l.fit * v.k * 0.9;
    g.font = font(px);
    const words = l.text.split(' ');
    if (g.measureText(l.text).width > room && words.length > 1) {
      const half = Math.ceil(words.length / 2);
      lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')];
    }
    const widest = Math.max(...lines.map((t) => g.measureText(t).width));
    if (widest > room) px = Math.max(4.5 * u, (px * room) / widest);
  }
  g.font = font(px);
  g.lineWidth = 3 * u;
  g.strokeStyle = 'rgba(3, 11, 8, 0.85)';
  g.fillStyle = l.big ? SCAN.line : SCAN.label;
  const lead = px * 1.1;
  // (the text's foot on its line: a fitted name centred on its point)
  const y0 = l.fit ? v.Z(l.z) - (lines.length * lead) / 2 + px : v.Z(l.z) - 2 * u;
  lines.forEach((t, i) => {
    g.strokeText(t, v.X(l.x), y0 + i * lead);
    g.fillText(t, v.X(l.x), y0 + i * lead);
  });
}

export function drawTownMap(c, s, goal, t, done, { focus = null, scale = 1 } = {}) {
  const g = c?.getContext('2d');
  if (!g) return;
  const W = c.width;
  const H = c.height;
  const u = scale * 1.6;
  const v = viewOf(g, AREAS.street, W, H, 14 * u, u);
  g.setLineDash([]);
  g.lineJoin = 'round';
  paintStreet(v, s);
  doors(v, 'street', t);
  // the names, on a dark halo so they read over anything
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  g.lineJoin = 'round';
  for (const l of LANDMARKS) label(v, l, u);
  const marks = gameMarks('street', done);
  // (the cruiser's chase starts where the cruiser is)
  const chase = MAP_GAMES.find((m) => m.id === 'chase');
  marks.push({ id: chase.id, name: chase.name, icon: chase.icon, x: s.c.x, z: s.c.z, done: done.includes(chase.task) });
  seeds(v, s.area === 'street' ? s.seeds : null, t);
  for (const m of marks) {
    mark(v, m, t, 1.25);
    if (m.id === focus) {
      g.strokeStyle = SCAN.gold;
      g.lineWidth = 2 * u;
      g.beginPath();
      g.arc(v.X(m.x), v.Z(m.z), (10 + Math.sin(t * 5) * 2) * u, 0, TAU);
      g.stroke();
    }
  }
  if (s.area === 'street') {
    goalRing(v, goal, t);
    if (!s.flying) sweep(v, s.m, t);
    players(v, s, 1.3);
  }
  frame(v);
}

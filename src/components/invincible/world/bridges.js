// The river's four bridges, as rules (./bridgeKit.js draws them): each is a
// run of the Street Pack's `Street_Bridge_Water` tiles laid end to end
// across the river, the road along x. Pure: where each tile goes, and how
// the tile's own heights (the pack's units, its road on top of a deck slab
// on stone pillars) map onto the city's: the road at the streets' height
// (./paving.js lays the streets' asphalt at 0.02), the deck a slab under it
// that clears the river's boats (./waterLife.js's RIVER_KINDS), the pillars
// stretched down to the river's bed (./map.js's groundAt).
//
//   BRIDGE                 the run: how far past each bank, the tiles, their length
//   ROAD                   the tile's heights, in the pack's units
//   bridgeTiles() → [{ x, z, yaw }]   deckY(y) → the city's height for a tile's height
//   piers(lanes) → [x]: the joins where a pier stands
//   parapets() → [{ bridge, x0, x1, z, y }]   bridgeLamps() → [{ x, y, z, yaw }]

import { BRIDGES, RIVER } from './map';

// how far the deck runs on past each bank (the embankment and the promenade under it),
// in how many tiles (each one tile of the pack, stretched along the road to this length)
const OVER = 16;
const SPAN = RIVER.x1 - RIVER.x0 + 2 * OVER;
// (the tile's asphalt is 0.6 of a unit wide, its deck slab 1.0: at the road's 14 m, the deck is 23.3 m,
// a shoulder 4.7 m each side, where the parapets and the lamps stand)
export const BRIDGE = { over: OVER, tiles: 16, len: SPAN / 16, road: 14, edge: (14 / 0.6) * 0.5 - 0.35 };

// the tile's own heights (measured from Street_Bridge_Water: its pillars stand on its water
// plate at 0.02 with their capitals from 0.39, the deck slab runs 0.48 to 0.56, the asphalt on it
// to 0.65, the lane marks to 0.67), and what each band is in the city, in metres
export const ROAD = { foot: 0.02, cap: 0.39, under: 0.48, shoulder: 0.56, surface: 0.65 };
const STREET = 0.02; // (./paving.js's asphalt)
const BED = -8; // (./map.js's river bed)
const BANDS = [
  [ROAD.foot, BED],
  [ROAD.cap, STREET - 0.18 - 0.8 - 0.6], // the shafts, down to the bed; a capital of 0.6 m
  [ROAD.under, STREET - 0.18 - 0.8], // the deck slab, 0.8 m
  [ROAD.shoulder, STREET - 0.18], // the asphalt and its kerbs, a hand high over the shoulders
  [ROAD.surface, STREET],
];
// a tile's height in the city: piecewise through the bands, the lane marks over the road at that rate
export function deckY(y) {
  if (y >= ROAD.surface) return STREET + (y - ROAD.surface) * 2;
  if (y <= BANDS[0][0]) return BED;
  for (let i = 1; i < BANDS.length; i++)
    if (y <= BANDS[i][0]) {
      const [a, A] = BANDS[i - 1];
      const [b, B] = BANDS[i];
      return A + ((y - a) / (b - a)) * (B - A);
    }
  return STREET;
}

// The piers: the tile's pillars stand only at the joins between its tiles (the pack has a row a
// half tile apart; the river's boats would sail through those), and only at a join clear of every
// boat's lane (./waterLife.js's RIVER_KINDS) and of the river's middle
export function piers(lanes) {
  const out = [];
  const x0 = RIVER.x0 - OVER;
  const mid = (RIVER.x0 + RIVER.x1) / 2;
  const ways = lanes.flatMap(([lane, beam]) => [[mid - lane, beam], [mid + lane, beam]]);
  for (let i = 0; i <= BRIDGE.tiles; i++) {
    const x = x0 + i * BRIDGE.len;
    if (ways.every(([w, beam]) => Math.abs(x - w) > beam / 2 + PIER)) out.push(x);
  }
  return out;
}
export const PIER = 1.5; // metres: a pier's half width, as drawn, and room to spare

// every tile of every bridge: centred along the street's line, the road (the tile's z) along x
export function bridgeTiles() {
  const out = [];
  const x0 = RIVER.x0 - OVER;
  for (const z of BRIDGES) for (let i = 0; i < BRIDGE.tiles; i++) out.push({ x: x0 + (i + 0.5) * BRIDGE.len, z, yaw: Math.PI / 2 });
  return out;
}

// the stone parapet down both edges of each deck (the City MegaKit's wall guard, end to end)
export function parapets() {
  const out = [];
  for (const z of BRIDGES) for (const side of [-1, 1]) out.push({ bridge: z, x0: RIVER.x0 - OVER, x1: RIVER.x1 + OVER, z: z + side * BRIDGE.edge, y: deckY(ROAD.shoulder) });
  return out;
}
// a lamp every 40 m along the shoulders, the sides taking turns, each facing the road
export function bridgeLamps() {
  const out = [];
  const x0 = RIVER.x0 - OVER + 12;
  const n = Math.floor((SPAN - 24) / 40) + 1;
  for (const z of BRIDGES)
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      out.push({ x: x0 + i * 40, y: deckY(ROAD.shoulder), z: z + side * (BRIDGE.road / 2 + 2), yaw: side > 0 ? Math.PI : 0 });
    }
  return out;
}

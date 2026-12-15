// The cameras Astra is shot from (scripts/astra-parity.mjs): an address in
// Astra's own universe (its `lookup`), where the camera stands and the
// graphics mode it is drawn at. Pure: the script turns each into the page's
// own preset.
//
//   CAMERAS → [{ name, address, alt, lon, lat, heading?, look?, free?, ground?, what }]
//     alt: the height over the surface, in the body's radii (the page's `h` is alt × r)
//     lon, lat: where over the body, radians (the page's `a` and `b`); null: the page's own
//       arrival view for that body (its `Jw`), which faces its day side
//     ground: true where the frame needs Astra's ground program (compiled in the background
//       after the page opens; a camera that needs it waits for it)
//   MODES → the graphics modes shot: 'Ultra' and 'Eco' are fixed numbers for a window's size;
//     'Auto' follows the frame rate, so it is no reference and is left out
//   presetOf(camera, radius, arrival) → the page's preset { a, b, h, heading, look, free }

export const MODES = ['Ultra', 'Eco'];

// (Pelara, u1:mw:0:2, is Astra's own home world: an ocean world with weather, the page's first view)
export const CAMERAS = [
  { name: 'home-arrival', address: 'u1:mw:0:2', alt: null, lon: null, lat: null, what: 'the home world as the page opens on it: the whole disc, its day side, cloud and a cyclone' },
  { name: 'home-low', address: 'u1:mw:0:2', alt: 0.12, lon: null, lat: 0.1, what: 'low orbit looking straight down on the day side: cloud decks over sea, their texture and shadows' },
  { name: 'home-night', address: 'u1:mw:0:2', alt: 1.2, lon: Math.PI, lat: 0.1, what: 'the night side from a radius out: the dark disc, the lit crescent at its edge and the stars behind', turn: true },
  { name: 'giant-arrival', address: 'u1:mw:0:4', alt: null, lon: null, lat: null, what: 'Cyrene, the system’s ice giant, as the page arrives at it: bands and storms, no ground' },
  { name: 'lava-arrival', address: 'u1:mw:0:0', alt: null, lon: null, lat: null, what: 'Vey, the innermost world, a lava world: crust and glowing seams across the terminator' },
  { name: 'other-system', address: 'u1:mw:7:1', alt: null, lon: null, lat: null, what: 'Zelunos, a desert planet of another generated system, reached by its address alone' },
  { name: 'home-ground', address: 'u1:mw:0:2', alt: 0.0000003, lon: null, lat: 0.3, ground: true, what: 'standing height on the home world, which here is open sea under rain: the ground program (sea, air, cloud, weather), no land in the frame' },
];

export function presetOf(camera, radius, arrival) {
  const lon = camera.lon == null ? arrival.a : camera.turn ? arrival.a + camera.lon : camera.lon;
  return { a: lon, b: camera.lat ?? arrival.b, h: camera.alt == null ? arrival.h : camera.alt * radius, heading: camera.heading ?? 0, look: camera.look ?? 0, free: Boolean(camera.free) };
}

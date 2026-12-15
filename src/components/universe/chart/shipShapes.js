// The ship you fly, as the nav map draws it: seen from above, lying on the
// chart's plane with its nose the way it's heading. One a crew's ship (the
// Falcon, the X-wing, Rick's cruiser, the RV, the Star Destroyer: crews.js's ids), and a plain
// fighter for a ship the chart doesn't know. Each is drawn nose to +x, about
// 46 units long, about its own middle: `hull` its outline (several closed
// parts, filled as one), `trim` what's drawn on it a shade darker (the
// cockpit, the dome, the windscreen), `engines` where its drive glows, at
// its tail. Pure: paths as text, no imports.
//
// SHIP_SHAPES[kind] → { hull, trim, engines: [[x, y], …] }
// HULL_REACH: the furthest any of them reaches from its middle, its engines'
//   glow included (the cruiser's, 26.1), so a box that wide each way holds it
//   turned any way
// shipShape(kind) → that, or the plain fighter's
// planeAngle(heading, yaw) → degrees, the way the nose points on the chart's
//   plane as the chart is turned (ship.js: heading 0 is −z), before the
//   plane is tipped

export const SHIP_SHAPES = Object.freeze({
  // the dagger, as broad at its stern as its model is (884 across to 1,571 long), the stepped deck and the bridge across it, its three great bells
  destroyer: {
    hull: 'M24 0 L-21 -12.6 L-22 -11 L-22 11 L-21 12.6 Z',
    trim: 'M-2 -2.2 L-13 -4.4 L-13 4.4 L-2 2.2 Z M-13.6 -6.4 L-16.2 -6.4 L-16.2 6.4 L-13.6 6.4 Z',
    engines: [[-22.4, -5.8], [-22.4, 0], [-22.4, 5.8]],
  },
  // the saucer, the two mandibles ahead of it, the cockpit out on the starboard side
  falcon: {
    hull: 'M11 0 A13 13 0 1 1 -15 0 A13 13 0 1 1 11 0 Z M5 -11.5 L23 -6.2 L23 -2 L9 -2 Z M5 11.5 L23 6.2 L23 2 L9 2 Z M-1 11 L6 16.5 L13 16.5 L13 12.6 L7 9 Z',
    trim: 'M-2 -4 A4 4 0 1 1 -2 4 A4 4 0 1 1 -2 -4 Z M9.5 13.3 L12.2 13.3 L12.2 15.6 L9.5 15.6 Z',
    engines: [[-14.2, -5], [-15, 0], [-14.2, 5]],
  },
  // the long nose, the four wings seen as two, a cannon out along each tip, the engines at their roots
  xwing: {
    hull: 'M25 0 L8 -2.4 L-12 -3.4 L-17 -2.4 L-17 2.4 L-12 3.4 L8 2.4 Z M-3 -3 L-9 -19 L-14 -19 L-13 -3 Z M-3 3 L-9 19 L-14 19 L-13 3 Z M-15 -20.4 L6 -20.4 L6 -19.2 L-15 -19.2 Z M-15 20.4 L6 20.4 L6 19.2 L-15 19.2 Z M-16 -8 L-7 -8 L-7 -4.6 L-16 -4.6 Z M-16 8 L-7 8 L-7 4.6 L-16 4.6 Z',
    trim: 'M2 -1.6 L-5 -2 L-5 2 L2 1.6 Z',
    engines: [[-16.5, -6.3], [-16.5, 6.3]],
  },
  // Rick's cruiser: a saucer with a glass dome, two lamps at its nose, a thruster each side of its tail
  cruiser: {
    hull: 'M18 0 A18 12.5 0 1 1 -18 0 A18 12.5 0 1 1 18 0 Z M-15 -10 L-21 -12 L-21 -6.5 L-17 -6 Z M-15 10 L-21 12 L-21 6.5 L-17 6 Z',
    trim: 'M8 0 A7.5 6.5 0 1 1 -7 0 A7.5 6.5 0 1 1 8 0 Z M14.4 -5.2 L16.6 -4.2 L16 -2.6 L13.8 -3.6 Z M14.4 5.2 L16.6 4.2 L16 2.6 L13.8 3.6 Z',
    engines: [[-21, -9.2], [-21, 9.2]],
  },
  // the RV: a long box, the cab a little narrower at its nose, a vent and a hatch on the roof
  rv: {
    hull: 'M22 -6.5 L16 -9 L-21 -9 L-22 -8 L-22 8 L-21 9 L16 9 L22 6.5 Z M-8 -11 L-2 -11 L-2 -9 L-8 -9 Z M-8 11 L-2 11 L-2 9 L-8 9 Z',
    trim: 'M20 -5.6 L16.4 -7.2 L16.4 7.2 L20 5.6 Z M-14 -3 L-8 -3 L-8 3 L-14 3 Z M2 -2 L6 -2 L6 2 L2 2 Z',
    engines: [[-22, -5], [-22, 5]],
  },
  // a ship the chart doesn't know: a plain fighter, a dart with swept wings
  plain: {
    hull: 'M23 0 L4 -3.2 L-9 -15 L-14 -15 L-9 -3.6 L-17 -3 L-17 3 L-9 3.6 L-14 15 L-9 15 L4 3.2 Z',
    trim: 'M9 0 L1 -1.8 L-3 0 L1 1.8 Z',
    engines: [[-17, 0]],
  },
});

export const HULL_REACH = 27;

export const shipShape = (kind) => (Object.hasOwn(SHIP_SHAPES, kind) ? SHIP_SHAPES[kind] : SHIP_SHAPES.plain);

export function planeAngle(heading, yaw = 0) {
  const h = Number.isFinite(heading) ? heading : 0;
  const nx = -Math.sin(h);
  const nz = -Math.cos(h);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (Math.atan2(nx * s + nz * c, nx * c - nz * s) * 180) / Math.PI + 0;
}

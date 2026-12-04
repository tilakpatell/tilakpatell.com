// The hulls and the passenger camera follow the same formation through launch and turns.
export const LAUNCH = 15; // m down the route, clear of the shelving strand
export const BOW_THWART_Z = -0.95;

// where the boats sail, by the lead’s metres: [side (m, + right), back (m)]
const FILE = [
  [0, 0],
  [-3.1, 9],
  [3.3, 12.5],
  [-2.6, 20],
  [3.0, 24],
  [-3.4, 31.5],
  [2.7, 35],
];
export const BOAT_COUNT = FILE.length;

// Cast off abreast in navigable water, then fall into double file as the lead gains distance.
export function boatPosition(route, lead, index) {
  const [side, back] = FILE[index];
  const formed = Math.min(1, Math.max(0, (lead - LAUNCH) / 50));
  const berth = Math.sign(side) * Math.ceil(index / 2) * 3;
  const lateral = berth + (side - berth) * formed;
  const p = route.at(lead - back * formed);
  return { x: p.x - p.tz * lateral, z: p.z + p.tx * lateral, yaw: Math.atan2(-p.tx, -p.tz) };
}

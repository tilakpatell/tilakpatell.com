// A fitting faces +Z, the door. Put it down in metres about the middle of the
// room. Its footprint goes to the walker and to the builder, so a seat cannot
// turn and leave its solid behind. A quarter turn is about +Y.
const fit = (kind, x, z, w, d, h, turn = 0) => ({ kind, x, z, w, d, h, turn });
const sides = [-1, 1];

export function fittings(room) {
  const rear = -room.depth / 2 + 0.045;
  const bank = (kind, w, d, h, x = 0) => fit(kind, x, rear + d / 2, w, d, h);
  const lockers = bank('lockers', 3.5, 0.52, 2.28);
  const bunks = (kind, s) => fit(kind, s * 1.47, -0.69, 2.38, 1.11, 2.31, -s);
  switch (room.id) {
    case 'briefing':
      return [
        bank('projector', 2.84, 0.22, 2.14),
        fit('holotable', 0, -1.15, 1.5, 1.5, 1.01),
        ...sides.map((s) => fit('bench', s * 1.78, 0.43, 2.3, 0.54, 1.01, -s)),
      ];
    case 'quarters':
      return [lockers, bunks('berth', -1), fit('desk', 1.63, -0.47, 1.92, 0.78, 1.9, -1), fit('chair', 0.86, -0.47, 0.64, 0.64, 1.15, 1)];
    case 'barracks':
      return [lockers, ...sides.map((s) => bunks('bunks', s))];
    case 'mess':
      return [
        bank('galley', 3.42, 0.68, 2.24),
        ...sides.flatMap((s) => [
          fit('bench', s * 1.78, -0.06, 2.84, 0.54, 1.01, -s),
          fit('table', s * 1.06, -0.06, 2.24, 0.72, 0.76, -s),
        ]),
      ];
    case 'medbay':
      return [
        bank('diagnostics', 1.82, 0.32, 1.98, -0.77),
        fit('scanner', -1.06, -0.89, 1.27, 2.48, 1.62),
        fit('tank', 1.24, -1.74, 1.24, 1.24, 2.48),
        fit('medic', 1.69, 0.55, 1.62, 0.68, 1.92, -1),
      ];
    case 'navigation':
      return [
        bank('plot', 2.3, 0.86, 2.16),
        fit('chair', 0, -1.32, 0.64, 0.64, 1.15, 2),
        ...sides.map((s) => fit('rack', s * 1.46, -2.19, 0.54, 0.78, 2.34)),
        ...sides.map((s) => fit('console', s * 1.73, 0, 1.88, 0.64, 1.95, -s)),
      ];
    case 'comms':
      return [bank('console', 2.14, 0.64, 1.95), ...sides.map((s) => bank('rack', 0.77, 0.67, 2.34, s * 1.6))];
    case 'engineering':
      return [bank('meters', 1.28, 0.58, 2.16), ...sides.map((s) => bank('coolant', 1.12, 0.71, 2.50, s * 1.33))];
    default:
      return [];
  }
}

export function compartmentObstacles(room) {
  const a = (room.turn * Math.PI) / 2;
  return fittings(room).map((f) => {
    const x = room.x + f.x * Math.cos(a) + f.z * Math.sin(a);
    const z = room.z - f.x * Math.sin(a) + f.z * Math.cos(a);
    const sideways = (room.turn + f.turn) % 2;
    const w = (sideways ? f.d : f.w) / 2;
    const d = (sideways ? f.w : f.d) / 2;
    return { room: room.id, box: { x0: x - w, x1: x + w, z0: z - d, z1: z + d, y0: 0, y1: f.h } };
  });
}

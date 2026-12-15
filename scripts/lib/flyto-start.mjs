/* global window */
// Serialized by Playwright into Alpha's page. Accept the parked pilot's
// pose and move Alpha in the same turn. Between two page.evaluate calls
// a frame can expire that pose, leaving Alpha at the previous world.
export function placeForFlyTo([debug, id, parked]) {
  const g = window[debug];
  const p = g.pilots.pose(id);
  if (!p || !parked || !Number.isFinite(p.heading)) return null;
  const off = Math.hypot(p.x - parked.x, p.y - parked.y, p.z - parked.z);
  if (!(off < 20)) return null;
  g.state.auto = null;
  g.state.ship = {
    ...g.state.ship,
    x: p.x + Math.sin(p.heading) * 40, y: p.y, z: p.z + Math.cos(p.heading) * 40,
    heading: p.heading + Math.PI / 2, speed: 0, vy: 0,
  };
  return { off };
}

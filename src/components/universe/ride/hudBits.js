// The gunner's HUD's two helpers (GunnerHud.jsx), apart from it so the
// component file holds only the component.
//
//   say(what, on): a button's wish, as a `tp:gunner` window event ride.js hears
//   blockedWedge(arc, r) → an SVG path, or null for a turret that turns all
//     the way round

export const say = (what, on = true) => window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what, on } }));

// the part of the circle round the ship a turret can't reach (the RV's,
// behind it), as an SVG path on a dial of radius `r`, 0 at the top and
// growing to the left as a yaw does
export function blockedWedge(arc, r = 26) {
  if (!arc?.yaw) return null;
  const [lo, hi] = arc.yaw;
  const pt = (a) => [(-Math.sin(a) * r).toFixed(2), (-Math.cos(a) * r).toFixed(2)];
  const [x0, y0] = pt(hi);
  const [x1, y1] = pt(lo + Math.PI * 2);
  const large = Math.PI * 2 - (hi - lo) > Math.PI ? 1 : 0;
  // (a growing yaw turns the dial anticlockwise on screen: the sweep flag 0)
  return `M0 0 L${x0} ${y0} A${r} ${r} 0 ${large} 0 ${x1} ${y1} Z`;
}

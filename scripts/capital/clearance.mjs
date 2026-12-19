// Whether a turning gun house comes within a margin of its own hull, and the arc it may turn through: the capital ships
// manager's ruling 2 (#3001, 7801614720: each arc stops where shell or barrels would come within 0.5 m of her hull).
// Pure. scripts/capital-house-arcs.mjs reads the Star Destroyer's hull and the house from their files.
//
// A gun, in its yaw group's frame about its turning axis (metres, +y up, −z ahead):
//   { shell: { outline: [[x, z]] its convex outline from above, lo, hi: its foot and top }, barrels: [{ min, max }] boxes }
// Points: the hull's surface as [x, y, z] about the same axis, the gun's own stack left out.
//
//   outlineDistance(outline, [x, z]) → 0 within a convex outline, else the distance to it
//   boxDistance({ min, max }, [x, y, z]) → 0 within a box, else the distance to it
//   meetsAt(points, gun, yaw, margin) → whether any point comes within margin of the gun turned to yaw (0 to the bow,
//     + to port: three.js's turn about +y, as lib/three/destroyerTurrets.js's aimTurret)
//   arcOf(points, gun, rest, margin, { half, step }) → [from, to]: the turns either side of rest, up to half a side, in
//     steps, each end the last turn clear of the hull; null when rest itself is not clear
//   sampleTriangles({ V, T }, step, keep = () => true) → points over each triangle's surface no further apart than step,
//     those keep(point) wants (a hull's long triangles make millions: keep only what can matter)

export function outlineDistance(outline, [x, z]) {
  let inside = true, best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    // (counter-clockwise or clockwise: inside is the side every edge agrees on)
    const cross = ex * (z - a[1]) - ez * (x - a[0]);
    if (i === 0) inside = cross;
    else if (Math.sign(cross) !== Math.sign(inside) && Math.abs(cross) > 1e-12) inside = false;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - t * ex, z - a[1] - t * ez));
  }
  return inside !== false ? 0 : best;
}

export function boxDistance({ min, max }, p) {
  let s = 0;
  for (let k = 0; k < 3; k++) {
    const d = Math.max(min[k] - p[k], 0, p[k] - max[k]);
    s += d * d;
  }
  return Math.sqrt(s);
}

export function meetsAt(points, { shell, barrels = [] }, yaw, margin) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const [x, y, z] of points) {
    // (the point in the gun's frame: turned back by its yaw)
    const lx = x * c - z * s, lz = x * s + z * c;
    if (y >= shell.lo - margin && y <= shell.hi + margin) {
      const d = outlineDistance(shell.outline, [lx, lz]);
      const dy = Math.max(shell.lo - y, 0, y - shell.hi);
      if (Math.hypot(d, dy) < margin) return true;
    }
    for (const b of barrels) if (boxDistance(b, [lx, y, lz]) < margin) return true;
  }
  return false;
}

export function arcOf(points, gun, rest, margin, { half = Math.PI / 2, step = Math.PI / 360 } = {}) {
  if (meetsAt(points, gun, rest, margin)) return null;
  const reach = (dir) => {
    let last = 0;
    for (let a = step; a <= half + 1e-9; a += step) {
      if (meetsAt(points, gun, rest + dir * a, margin)) break;
      last = a;
    }
    return last;
  };
  return [rest - reach(-1), rest + reach(1)];
}

export function sampleTriangles({ V, T }, step, keep = () => true) {
  const out = [];
  for (const [i, j, k] of T) {
    const a = V[i], b = V[j], c = V[k];
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...a.map((v, q) => v - b[q])), Math.hypot(...b.map((v, q) => v - c[q])), Math.hypot(...c.map((v, q) => v - a[q]))) / step));
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
      const w = n - u - v;
      const p = [0, 1, 2].map((q) => (u * a[q] + v * b[q] + w * c[q]) / n);
      if (keep(p)) out.push(p);
    }
  }
  return out;
}

// The edge of Astra's 840 light-year survey is 0.48 drift units from home.
export const PC_PER_DRIFT = 840 / (3.26156 * 0.48);

// HYG and OpenNGC were stored in the scan's frame. Project both the view
// and the eye onto the same basis so flight and the map agree on parallax.
export function catalogFrame({ core, drift }) {
  const bearing = Math.atan2(core[2], core[0]);
  const [x, y, z] = drift;
  const c = Math.cos(bearing), s = Math.sin(bearing);
  return {
    bearing,
    eye: [(c * x + s * z) * PC_PER_DRIFT, y * PC_PER_DRIFT, (-s * x + c * z) * PC_PER_DRIFT],
  };
}

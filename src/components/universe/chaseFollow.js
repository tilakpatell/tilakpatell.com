// The camera eases behind a ship that already turned during this frame. Integrate
// the follow over the arc from the previous attitude to this one. For a steady
// turn this gives the same lag at every refresh rate, including a long frame.
export function createChaseFollow(camera) {
  const previous = camera.clone();
  return (ship, rate, dt, snap = false) => {
    if (snap) {
      camera.copy(ship);
    } else if (dt > 0 && rate > 0) {
      const elapsed = rate * dt;
      const weight = -Math.expm1(-elapsed);
      if (!previous.equals(ship)) {
        // Exponential averaging weights the later part of the turn more highly.
        // Its weighted position along the arc tends to the midpoint as dt → 0.
        const along = elapsed < 0.001 ? 0.5 + elapsed / 12 : 1 / weight - 1 / elapsed;
        previous.slerp(ship, along);
      }
      camera.slerp(previous, weight);
    }
    previous.copy(ship);
  };
}

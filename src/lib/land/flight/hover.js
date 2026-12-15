// How high a ship too big to land hovers over a world: a Star Destroyer, at
// its true 1,600 m, comes down into the air and holds over the ground as the
// films' do over Jedha and Scarif, never touching it. The owner, 2026-12-15:
// “Star destroyer can land on planet is just huge. Or stay in air and fly in
// tie fighter and land.” Its keel is kept HOVER.clear over the highest ground
// anywhere under its footprint (its length along its heading, its beam across
// it), sampled every HOVER.step, so a mountain under its stern holds it up as
// one under its middle does. Pure, tested; in metres.
//
// hoverKeel(heightAt(x, z) → m, [x, z] its middle, yaw (radians, its nose
// toward −z at 0, as the flights have it), { length, beam, clear, step }) →
// the keel's height (m), and footprintTop(...) → the highest ground under it.

export const HOVER = Object.freeze({ clear: 300, step: 50 });

export function footprintTop(heightAt, [x, z], yaw, { length, beam, step = HOVER.step }) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = -fz;
  const rz = fx;
  const nl = Math.max(1, Math.ceil(length / step));
  const nb = Math.max(1, Math.ceil(beam / step));
  let top = -Infinity;
  for (let i = 0; i <= nl; i++) {
    const a = (i / nl - 0.5) * length;
    for (let j = 0; j <= nb; j++) {
      const b = (j / nb - 0.5) * beam;
      const h = heightAt(x + fx * a + rx * b, z + fz * a + rz * b);
      if (Number.isFinite(h) && h > top) top = h;
    }
  }
  return Number.isFinite(top) ? top : 0;
}

export const hoverKeel = (heightAt, at, yaw, { length, beam, clear = HOVER.clear, step = HOVER.step }) => footprintTop(heightAt, at, yaw, { length, beam, step }) + clear;

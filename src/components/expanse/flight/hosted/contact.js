// The ground a thing touches. On a planet the site draws itself, that is the
// ground drawn: the finest leaf in under a point, and the planet's field
// where no leaf is in yet. On a hosted planet the ground drawn is Astra's,
// marched from its own height at every pixel, and the flight's leaves are a
// coarser copy of it kept for hiding and for the clutter (4 m a triangle on
// High and Ultra, 8 m on Low and Mid). With Astra's relief on, the middle of
// a leaf's edge stands off the true ground by 3 to 17 cm at the median and
// up to 1.2 m at 4 m, 2.3 m at 8 m (measured 2026-12-16 on Pelara, Ossa and
// Kora), so a ship or a walker standing on the leaf would float or sink by
// that much in Astra's picture. There the height is asked of the field
// itself, which is Astra's own function (lib/land/flight/hosted.js).
//
//   groundOf(spec, ground, field) → groundAt(x, z): metres, chart coordinates

export function groundOf(spec, ground, field) {
  if (spec.hosted) return (x, z) => field.heightAt(x, z);
  return (x, z) => {
    const h = ground.heightUnder(x, z);
    return Number.isFinite(h) ? h : field.heightAt(x, z);
  };
}

// A lamp's light sent back up off the floor it falls on: the one bounce a small room lives on, where a real camera
// sees a bunk's underside, a ladder well's walls or an RV's corners lit warm by the carpet or the deck plate under the
// lamp, and three's lights stop at the first surface. Each is a source the scene has (GRAPHICS.md: "everything else
// from what is there ... bounced light"), never an ambient or a fill: a soft point light standing under the floor,
// at the lamp's image in it (floor - lift), the lamp's colour times the floor's albedo, as strong as the share of the
// lamp's light that floor sends back, reaching about as far as the pool it lights. Under the floor, the floor's upper
// face turns away from it, so it lights what is above (a berth's underside, the walls, a well) and never the patch it
// is said to come from (stood over the floor at decay 2 it drew a hot disc there, four times the lamp's own light).
// It casts no shadow (a bounce comes from a whole patch of floor), so it never doubles the lamp's; and so, inside its
// reach, it also lights the far side of a bulkhead it stands near: keep a bounce's room wider than its reach, or take
// that bleed in a picture. Pure.
//
//   BOUNCE: { share, lift, spread, decay }: the share of a lamp's power a floor of albedo 1 sends back as one light
//     (the rest goes out of the room or into what is under the lamp), how far under the floor it stands (m), how far
//     it reaches against the lamp's own reach, and its fall-off
//   bounceOf({ at, colour, power, reach }, { floor, albedo }) → { at, colour, power, reach, decay }
//     at: the lamp's [x, y, z]; colour: [r, g, b] linear (0 to 1); floor: the floor's height under it;
//     albedo: the floor's [r, g, b] linear albedo; colour back is the lamp's times the floor's, normalised to its
//     brightest channel (the tint), the power carrying the rest
export const BOUNCE = Object.freeze({ share: 0.32, lift: 0.3, spread: 0.85, decay: 2 });

export function bounceOf({ at, colour, power, reach }, { floor = 0, albedo = [0.3, 0.3, 0.3] } = {}) {
  const back = colour.map((c, i) => c * albedo[i]);
  const peak = Math.max(...back, 1e-6);
  const luma = 0.2126 * albedo[0] + 0.7152 * albedo[1] + 0.0722 * albedo[2];
  // (the lamp's image under the floor, no deeper than the lamp hangs over it)
  const height = Math.max(0.05, at[1] - floor);
  return {
    at: [at[0], floor - Math.min(BOUNCE.lift, height * 0.5), at[2]],
    colour: back.map((c) => c / peak),
    power: power * BOUNCE.share * luma,
    reach: reach * BOUNCE.spread,
    decay: BOUNCE.decay,
  };
}

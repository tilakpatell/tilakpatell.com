// Frame the globe in a 34° chase lens, with room beside it on a portrait screen.
// The chase camera looks down 12° and the cockpit looks level. Arriving above
// the equator puts the planet in both views without turning the player's camera.
export const planetDistance = (r, aspect = 1) => (5.6 * r) / Math.max(0.48, Math.min(1, aspect));
export const planetHeight = (distance) => distance * 0.16;

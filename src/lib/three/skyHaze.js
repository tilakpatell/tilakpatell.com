// Aerial perspective for a thing far off in a world's air that the scene's
// fog would swallow whole: a capital ship held kilometres over the ground
// (galaxy/surface/keel.js). The scene's FogExp2 is tuned for the ground's few
// hundred metres and blanks a 1.6 km hull; this is the clear air's own
// extinction instead, per fragment, so the near bow is crisp and the far
// stern goes soft into the sky's own colour that way: the haze that tells the
// eye a thing is kilometres long. Beer–Lambert: the share of the air's colour
// is 1 − e^(−k·d), k per metre. Drawn on the node renderer by the fog hook
// (lib/three/hookNodes.js's onFog reads `userData.air`; the galaxy's worlds
// colour it by their sky, galaxy/surface/nodes/skyfog.js). Pure: no shaders.
//
// AIR_K: clear air, a visual range of about 25 km (3 / 25,000 m)
// airShare(metres, k = AIR_K) → 0…1, the haze in front of a point that far off
// hazeMaterial(material, { k }) → the material, marked to be drawn through
//   that air (`userData.air = { k }`, its fog on: the hook needs it)

export const AIR_K = 3 / 25000;
export const airShare = (metres, k = AIR_K) => (Number.isFinite(metres) && metres > 0 && Number.isFinite(k) && k > 0 ? 1 - Math.exp(-k * metres) : 0);

export function hazeMaterial(material, { k = AIR_K } = {}) {
  if (!material) return material;
  material.userData.air = { k };
  material.fog = true;
  return material;
}

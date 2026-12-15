// A star outside its system. Flight compresses the space between systems.
// At home the Sun subtends 0.533° (nominal solar radius and AU in km).
// Keep the full flight radius until its surface is beyond the far plane.
import { APPARENT, apparentOf, skyRadius } from '../../lib/space/apparent';
import { SUN } from './layout';

const SOLAR_SCALE = (695700 / 149597870.7) * Math.hypot(...SUN.at) / SUN.r;
export const solarRadius = (d) => skyRadius(SUN.r, d, 45000, SOLAR_SCALE);

// Use the catalogue’s peak limit for a point. The surface carries its own
// light once resolved. The same three values travel with both kinds of sun.
export function starImage(r, d, perRadian) {
  return apparentOf({ r, d, perRadian, brightness: APPARENT.sun, most: 2.1 });
}

// image = (disc diameter, point sprite diameter, point amplitude), in page
// pixels. Extend the quad only to fit the camera’s point spread.
export const SUN_SIZE = /* glsl */ `
float sunAcross(vec3 image) {
  return max(image.x, image.z > 0.0 ? image.y : 0.0);
}`;

export const SUN_IMAGE = /* glsl */ `
vec4 sunImage(vec2 uv, vec3 image, vec3 tint) {
  float width = sunAcross(image);
  float d = length(uv) * width;
  float r = d / max(image.x, 1e-5);
  float mu = sqrt(max(0.0, 1.0 - r * r));
  float cover = clamp(0.5 + (image.x - d) * 0.5, 0.0, 1.0) * apparentDisc(image.x);
  vec3 hue = mix(vec3(1.0), tint, 0.55);
  vec3 surface = hue * (0.4 + 0.6 * mu) * 2.2 * cover;
  vec3 point = astraSkyLight(hue * image.z * starProfile(uv * width * 0.5, image.y));
  return vec4(surface + point, cover);
}`;

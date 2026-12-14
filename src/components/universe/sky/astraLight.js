// Astra’s shader.js decodes the galaxy and nebula buffers before filmic
// exposure. These layers enter the map’s linear lighting at that same step.
export const ASTRA_SKY_LIGHT = /* glsl */ `
vec3 astraSkyLight(vec3 image) {
  return .48 * pow(max(image, vec3(0.)), vec3(2.2)) + .009 * image;
}`;

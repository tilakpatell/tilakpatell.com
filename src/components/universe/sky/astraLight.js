// Astra’s shader.js decodes the galaxy and nebula buffers before filmic
// exposure. These layers enter the map’s linear lighting at that same step.
// The sums are lib/three/starLook.js’s, where every sky’s stars read them.
export { ASTRA_SKY_LIGHT } from '../../../lib/three/starLook';

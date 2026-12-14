// Keep the repeating field centred on the camera. At ten sectors a float can
// skip an eighth of a unit. Only the offset within one box goes to the GPU.
export const DUST_BOX = 14;
const phase = (x) => x - DUST_BOX * Math.floor(x / DUST_BOX);

// update(cameraInParent, amount, dpr, sun): sun is the way from the camera to
// the key star in the same frame ({ x, y, z }), its length (to 1) how strong
// its light is here, or null for none: the specks brighten looking towards it
// (lib/three/phase.js), and with none are as even as they were.

export function flightDust(points) {
  const uniforms = points.material.uniforms;
  points.frustumCulled = false;
  points.visible = false;
  return {
    points,
    update(cameraInParent, amount, dpr = 1, sun = null) {
      points.visible = amount > 0.01;
      uniforms.uAmount.value = amount;
      if (!points.visible) return;
      const { x, y, z } = cameraInParent;
      points.position.copy(cameraInParent);
      uniforms.uCam.value.set(phase(x), phase(y), phase(z));
      uniforms.uDpr.value = dpr;
      const way = uniforms.uSun.value;
      if (sun) way.set(sun.x, sun.y, sun.z).clampLength(0, 1);
      else way.set(0, 0, 0);
    },
  };
}

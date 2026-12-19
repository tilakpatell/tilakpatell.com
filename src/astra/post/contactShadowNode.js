// Contact shadows on the screen: a short march from a pixel toward the light through the depth buffer,
// for the last hand's width a shadow map's texel is too coarse to hold (a boot on the ground, a stone's
// foot). In view space: the pixel's point is rebuilt from the depth, stepped toward the light, each
// step projected back and held against the depth there; a surface in front of the step by less than
// `thickness` stands in the way. The first step is jittered by interleaved gradient noise (blue enough
// for a resolve to average), and the whole fades where the light grazes the face.
//
//   createContactShadowNode({ depthNode, normalNode, lightDir, camera, steps, maxDistance, thickness,
//     reversedZ }) → a float node, 1 lit and 0 shadowed: multiply the light's direct term by it.
//     `depthNode` the scene pass's depth texture node, `normalNode` the view-space normal (a node),
//     `lightDir` toward the light in the world (a Vector3, read each render), `camera` the pass's own,
//     `maxDistance` and `thickness` in world units (metres). `reversedZ` says which end of the depth
//     buffer is the sky (the point itself is rebuilt with the camera's own matrices either way).
//   the CPU twins: stepDistance(i, steps, jitter, maxDistance), isSky(depth, reversedZ),
//     viewZOf(depth, near, far, reversedZ), occludes(gap, thickness), grazingFade(nDotL)

import { Vector3 } from 'three';
import { Fn, If, Loop, dot, float, getScreenPosition, getViewPosition, interleavedGradientNoise, max, normalize, screenCoordinate, screenUV, smoothstep, uniform, vec3 } from 'three/tsl';

export const CONTACT = Object.freeze({ steps: 6, maxDistance: 0.65, thickness: 0.08 });
export const STEP_LIMIT = 16;
const BIAS = 0.004; // world units: what a flat face's own depth may differ by
const GRAZE = 0.2; // the cosine under which the march fades out

export const stepDistance = (i, steps, jitter, maxDistance) => ((i + Math.max(0, Math.min(1, jitter))) / steps) * maxDistance;
export const isSky = (depth, reversedZ = true) => (reversedZ ? depth <= 0 : depth >= 1);
// a perspective depth in [0, 1] → the view-space z (negative, ahead of the eye)
export const viewZOf = (depth, near, far, reversedZ = true) => {
  const d = reversedZ ? 1 - depth : depth;
  return (near * far) / ((far - near) * d - far);
};
export const occludes = (gap, thickness) => gap > BIAS && gap < thickness;
export const grazingFade = (nDotL) => {
  const t = Math.max(0, Math.min(1, nDotL / GRAZE));
  return t * t * (3 - 2 * t);
};

export function createContactShadowNode({ depthNode, normalNode, lightDir, camera, steps = CONTACT.steps, maxDistance = CONTACT.maxDistance, thickness = CONTACT.thickness, reversedZ = true }) {
  const count = Math.max(1, Math.min(STEP_LIMIT, Math.round(steps)));
  const projection = uniform(camera.projectionMatrix), inverse = uniform(camera.projectionMatrixInverse);
  const world = new Vector3();
  const toLight = uniform(new Vector3(0, 1, 0)).onRenderUpdate((frame, self) => self.value.copy(world.copy(lightDir).transformDirection(camera.matrixWorldInverse)));
  const sky = (d) => (reversedZ ? d.lessThanEqual(0) : d.greaterThanEqual(1));

  return Fn(() => {
    const lit = float(1).toVar();
    const depth = depthNode.sample(screenUV).r;
    If(sky(depth).not(), () => {
      const n = normalize(normalNode.xyz);
      const fade = smoothstep(0, GRAZE, dot(n, toLight));
      If(fade.greaterThan(0), () => {
        const from = getViewPosition(screenUV, depth, inverse).add(n.mul(BIAS)).toVar();
        const jitter = interleavedGradientNoise(screenCoordinate.xy);
        const hit = float(0).toVar();
        Loop(count, ({ i }) => {
          const along = float(i).add(jitter).div(count);
          const p = vec3(from.add(toLight.mul(along.mul(maxDistance))));
          const uv = getScreenPosition(p, projection);
          const there = depthNode.sample(uv).level(0).r;
          const gap = getViewPosition(uv, there, inverse).z.sub(p.z);
          const onScreen = uv.x.greaterThanEqual(0).and(uv.x.lessThanEqual(1)).and(uv.y.greaterThanEqual(0)).and(uv.y.lessThanEqual(1));
          If(onScreen.and(sky(there).not()).and(gap.greaterThan(BIAS)).and(gap.lessThan(thickness)), () => {
            // (a hit far along the ray fades: the march ends without a line)
            hit.assign(max(hit, smoothstep(0.7, 1, along).oneMinus()));
          });
        });
        lit.assign(float(1).sub(hit.mul(fade)));
      });
    });
    return lit;
  })();
}

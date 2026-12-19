// The house bloom on the node renderer (./bloom.js says what it draws and
// why), as ./bloomPass.js is on the classic one: three's BloomNode, its
// sizes, blurs and composite kept, given the house's bright pass (its
// `highPassFn`: the light over the threshold, eased in over the knee, held
// down under the peak, read through finite()) and its five mips tinted to
// fall away from the sharpest by its radius, or by a look's own `falloff`,
// before each frame, so a panel's slider on the radius moves the shape too.
// (One tap where the classic reads four: the node's bright pass is always
// half its input, where a bilinear tap is already the four texels under it.)
//
//   houseGlow(tsl, glow, { knee, peak, falloff }) → the same node, the
//     house's; glow.knee and glow.peak its uniforms beside three's threshold,
//     radius and strength
//   houseHighPass(tsl, { knee, peak }) → a highPassFn for a BloomNode
// (tsl: three/tsl, handed in: the runtime loads it only for a node world,
// so this file doesn't pull it into anyone else's download)

import { BLOOM, kneeOf, mipTints, peakOf } from './bloom';

/** Lazily constructs the pure-TSL Jimenez/Karis ChainBloomNode without eagerly bundling three/webgpu. */
export async function createChainBloomNode(inputNode, opts = {}) {
  const { chainBloom } = await import('../../astra/post/bloomChainNode');
  return chainBloom(inputNode, {
    threshold: opts.threshold ?? BLOOM.threshold,
    knee: opts.knee ?? kneeOf({ threshold: opts.threshold ?? BLOOM.threshold, knee: opts.knee }),
    strength: opts.strength ?? BLOOM.strength,
    veil: opts.veil ?? 0.02,
    sharpness: opts.sharpness ?? (1 - (opts.radius ?? BLOOM.radius)),
    levels: opts.levels ?? 6,
  });
}

// (a peak of none, as a number a shader can hold)
const NONE = 1e9;

// NaN to black, nothing hotter than 64 (a NaN fails every comparison, so
// it's caught by asking whether it equals itself)
const finite = ({ clamp, select, vec3 }, c) => clamp(select(c.x.equal(c.x).and(c.y.equal(c.y)).and(c.z.equal(c.z)), c, vec3(0, 0, 0)), 0, 64);

export const houseHighPass = (tsl, { knee, peak }) => {
  const { Fn, clamp, dot, max, vec3, vec4 } = tsl;
  return Fn(({ input, threshold }) => {
    const c = finite(tsl, input.rgb);
    const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    const k = max(knee, 1e-4);
    const soft = clamp(l.sub(threshold).add(k), 0, k.mul(2)).toVar();
    soft.assign(soft.mul(soft).div(k.mul(4)));
    const share = max(soft, l.sub(threshold)).div(max(l, 1e-4));
    return vec4(c.mul(share).div(l.mul(share).div(peak).add(1)), 1);
  });
};

export function houseGlow(tsl, glow, look = {}) {
  if (!glow || typeof glow.updateBefore !== 'function') return glow;
  const threshold = glow.threshold?.value ?? BLOOM.threshold;
  glow.knee = tsl.uniform(kneeOf({ threshold, knee: look.knee }));
  glow.peak = tsl.uniform(Math.min(NONE, peakOf(look)));
  glow.falloff = look.falloff ?? null;
  glow.highPassFn = houseHighPass(tsl, { knee: glow.knee, peak: glow.peak });
  const retint = () => {
    const tints = mipTints(glow.radius?.value ?? BLOOM.radius, glow.falloff ?? undefined);
    glow.bloomTintColors?.forEach((t, i) => t.setScalar(tints[i]));
  };
  retint();
  const draw = glow.updateBefore.bind(glow);
  glow.updateBefore = (frame) => {
    retint();
    return draw(frame);
  };
  return glow;
}

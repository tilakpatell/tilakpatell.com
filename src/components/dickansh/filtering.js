// The world's one texture-filtering rule. Anisotropic filtering is what keeps a
// texture seen at a slant (a floor, a wall, a board read from the side) sharp
// instead of smeared along the slant, and it costs next to nothing on any real
// graphics chip; lib/device's budget gives `low` none (1) and `mid` 4, and a
// map loaded with a model got none at all, so the gate's paving, the island's
// floor and every model's maps went soft a few metres off. Here every texture
// in the world gets at least ANISO.any, the ground, floors and walls and the
// painted words at least ANISO.ground or ANISO.text, and the tier's own where
// that's more (16 at high). Only trilinear maps take it (three applies
// anisotropy only to a mipmapped, linearly filtered texture): a texture the
// world means to be crisp pixels (a palette, nearest-filtered) is left alone,
// as are render targets, data textures (the crowd's bones), cubes and video.
//
//   anisoFor(kind, tier, max) → the anisotropy for a texture of that kind
//     ('ground', 'text' or 'any'): pure, tested
//   filterable(texture) → whether the rule touches it: pure, tested
//   createFiltering(renderer) → { sweep(root) }: every texture under root
//     raised to the rule, once each; one already on the chip is set there
//     directly, not uploaded again

import * as THREE from 'three';
import { budget } from '../../lib/device';

export const ANISO = Object.freeze({ ground: 8, text: 8, any: 4 });

export function anisoFor(kind = 'any', tier = budget().aniso, max = 16) {
  const floor = ANISO[kind] ?? ANISO.any;
  const t = Number.isFinite(tier) && tier >= 1 ? tier : 1;
  const cap = Number.isFinite(max) && max >= 1 ? max : 16;
  return Math.max(1, Math.min(cap, Math.max(floor, t)));
}

const TRILINEAR = new Set([THREE.LinearMipmapLinearFilter, THREE.NearestMipmapLinearFilter]);

export function filterable(t) {
  if (!t?.isTexture) return false;
  if (t.isRenderTargetTexture || t.isDataTexture || t.isData3DTexture || t.isDataArrayTexture || t.isCubeTexture || t.isVideoTexture || t.isCompressedTexture || t.isDepthTexture) return false;
  if (t.magFilter === THREE.NearestFilter || !TRILINEAR.has(t.minFilter)) return false;
  return t.generateMipmaps !== false || (t.mipmaps?.length ?? 0) > 1;
}

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'specularMap', 'clearcoatMap', 'clearcoatNormalMap', 'sheenColorMap', 'transmissionMap', 'specularColorMap'];

export function createFiltering(renderer) {
  const gl = renderer.getContext();
  const ext = renderer.extensions?.get?.('EXT_texture_filter_anisotropic') ?? null;
  const max = renderer.capabilities?.getMaxAnisotropy?.() ?? 16;
  const want = anisoFor('any', budget().aniso, max);
  const seenTex = new WeakSet();
  const raise = (t) => {
    if (seenTex.has(t)) return;
    seenTex.add(t);
    if (!filterable(t) || t.anisotropy >= want) return;
    t.anisotropy = want;
    // (already on the chip: set there, as three would on its next upload, rather than upload it again)
    const p = renderer.properties.get(t);
    if (!p.__webglTexture || !ext) return;
    renderer.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
    gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(want, max));
    p.__currentAnisotropy = want;
  };
  return {
    want,
    sweep(root) {
      root?.traverse?.((o) => {
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          for (const slot of SLOTS) if (m[slot]) raise(m[slot]);
          // (a shader's own textures: the world's painted skies and decals)
          if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture) raise(u.value);
        }
      });
    },
  };
}

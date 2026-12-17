// The baked galaxy family's maps and numbers, loaded for ./bakedGalaxyShader.js (behind `?galaxies=baked`;
// ./bakedGalaxies.js says what and how much). Two lossless WebP atlases, two 4096-pixel member tiles a side
// (8192 on Ultra and High, the same atlas at half its size elsewhere), and the bake's meta.json.
//
// createBakedGalaxyMaps({ small, level, base }) → { uniforms, load() → Promise (once), dispose() }
// Until both atlases are in, uBakedReady is 0 and the shader draws the spheroids alone; a failed request
// leaves it so (and says so once in the console).
import * as THREE from 'three';
import { gpu } from '../../../lib/gpu';
import { BAKED_BASE, MEMBERS, atlasSize, bakedUniformValues, pickAtlas } from './bakedGalaxies';

const vec4s = () => Array.from({ length: MEMBERS }, () => new THREE.Vector4());

export function createBakedGalaxyMaps({ small = false, level = null, base = BAKED_BASE } = {}) {
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = {
    bakedA: { value: blank },
    bakedB: { value: blank },
    uBakedReady: { value: 0 },
    uBakedGamma: { value: 2.6 },
    uBakedExtent: { value: 1.1 },
    uBakedTile: { value: 4096 },
    uBakedGlobularTile: { value: 3 },
    uBakedExposure: { value: 1.6 },
    uBakedGlobularScale: { value: new THREE.Vector3() },
    uBakedKinds: { value: vec4s() },
    uBakedScaleA: { value: vec4s() },
    uBakedScaleB: { value: vec4s() },
    uBakedHeights: { value: vec4s() },
    uBakedBulge: { value: vec4s() },
    uBakedAxes: { value: vec4s() },
    uBakedGlobular: { value: vec4s() },
  };
  let requested = null;
  let gone = false;
  const textures = [];

  const apply = (meta, size) => {
    const v = bakedUniformValues(meta);
    uniforms.uBakedGamma.value = v.gamma;
    uniforms.uBakedExtent.value = v.extent;
    uniforms.uBakedTile.value = size / 2;
    uniforms.uBakedGlobularTile.value = v.globularTile;
    uniforms.uBakedGlobularScale.value.set(...v.globularScale);
    const arrays = { uBakedKinds: v.kinds, uBakedScaleA: v.scaleA, uBakedScaleB: v.scaleB, uBakedHeights: v.heights, uBakedBulge: v.bulge, uBakedAxes: v.axes, uBakedGlobular: v.globular };
    for (const [name, rows] of Object.entries(arrays)) rows.forEach((r, i) => uniforms[name].value[i].set(...r));
  };

  const fetchAll = async () => {
    const meta = await fetch(`${base}meta.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!meta || gone) return;
    const maxTexture = gpu().maxTextureSize ?? 4096;
    const size = pickAtlas(meta.sizes, atlasSize({ small, level, maxTexture }));
    apply(meta, size);
    const loader = new THREE.TextureLoader();
    const [a, b] = await Promise.all(['a', 'b'].map((w) => loader.loadAsync(`${base}atlas-${w}-${size}.webp`).catch(() => null)));
    if (gone || !a || !b) {
      a?.dispose();
      b?.dispose();
      if (!gone) console.warn('[galaxies] the baked atlases did not load: the far galaxies are drawn as spheroids alone');
      return;
    }
    for (const t of [a, b]) {
      // data, not colour: no sRGB decode; the first row is the bake's y = -extent
      t.colorSpace = THREE.NoColorSpace;
      t.flipY = false;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      textures.push(t);
    }
    uniforms.bakedA.value = a;
    uniforms.bakedB.value = b;
    uniforms.uBakedReady.value = 1;
  };

  return {
    uniforms,
    load: () => (gone ? Promise.resolve() : (requested ??= fetchAll())),
    dispose() {
      gone = true;
      blank.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

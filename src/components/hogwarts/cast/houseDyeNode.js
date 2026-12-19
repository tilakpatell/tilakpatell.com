import { DataTexture, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, RedFormat, Vector3 } from 'three/webgpu';
import { Fn, clamp, colorSpaceToWorking, materialReference, max, min, mix, texture, uniform, uv, vec4, workingToColorSpace } from 'three/tsl';
import { GOLD_SHADE, HOUSES, houseOf } from './house';

const materials = new WeakMap();
const protection = new WeakMap();
const SKIN_GAP = 3;

// Use the pixels the cloth lift already read. A single R8 mask per atlas keeps
// hair and the three-texel border around skin safe for every house.
export function prepareHouseDyeMask(map, pixels, width, height, hair) {
  const blocked = hair ? hair.map((value) => (value ? 255 : 0)) : new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      // Skin's hue is between 5 and 25 degrees, where red is highest.
      if (r < 0.55 * 255 || r < g || g < b) continue;
      const d = r - b;
      const sat = d / r;
      if (sat < 0.25 || sat >= 0.6) continue;
      const hue = 60 * (g - b) / d;
      if (hue < 5 || hue > 25) continue;
      const left = Math.max(0, x - SKIN_GAP);
      const right = Math.min(width, x + SKIN_GAP + 1);
      for (let yy = Math.max(0, y - SKIN_GAP); yy < Math.min(height, y + SKIN_GAP + 1); yy++) {
        const row = yy * width;
        blocked.fill(255, row + left, row + right);
      }
    }
  }
  const mask = new DataTexture(blocked, width, height, RedFormat);
  mask.flipY = map.flipY;
  mask.channel = map.channel;
  mask.wrapS = map.wrapS;
  mask.wrapT = map.wrapT;
  mask.matrix = map.matrix;
  mask.matrixAutoUpdate = false;
  mask.needsUpdate = true;
  protection.set(map, mask);
  return mask;
}

const palette = (bytes) => new Vector3(...bytes).divideScalar(255);
const between = (value, lo, hi) => value.greaterThanEqual(lo).and(value.lessThanEqual(hi));

const dyeColor = (map, mask, { gold = true, goldFrom = 16, goldV = 0.35, goldS = 0.62, yMin = 0, yMax = 1 }, dye) => Fn(() => {
  const painted = texture(map);
  // Recolour's thresholds and shade are measured in the atlas's encoded RGB.
  const rgb = (map.colorSpace ? workingToColorSpace(painted, map.colorSpace) : painted).rgb.toVar();
  const v = max(rgb.r, rgb.g, rgb.b);
  const d = v.sub(min(rgb.r, rgb.g, rgb.b));
  const sat = d.div(max(v, 1e-6));
  // The crimson, gold and crest ranges all have red as their highest channel.
  const hue = rgb.g.sub(rgb.b).mul(60).div(max(d, 1e-6));
  let eligible = rgb.r.equal(v);
  if (mask) eligible = eligible.and(texture(mask).r.lessThan(0.5));
  if (yMin !== 0 || yMax !== 1) eligible = eligible.and(between(uv(map.channel).y, yMin, yMax));

  const crimson = between(hue, -16, 9).and(sat.greaterThanEqual(0.6)).and(between(v, 0.08, 0.62));
  let tint = dye.uPrimary.mul(min(v.div(0.36), 2.2));
  let trim = crimson;
  if (gold) {
    let gilded = between(hue, goldFrom, 52).and(sat.greaterThanEqual(goldS)).and(between(v, goldV, 0.92));
    if (mask) {
      const crest = between(hue, Math.max(16, goldFrom), 50)
        .and(sat.greaterThanEqual(Math.max(0.45, goldS))).and(v.greaterThanEqual(Math.max(0.3, goldV)));
      gilded = gilded.or(crest);
    }
    tint = crimson.not().and(gilded).select(dye.uSecondary.mul(min(v.div(GOLD_SHADE), 2.2)), tint);
    trim = crimson.or(gilded);
  }
  const encoded = vec4(clamp(tint, 0, 1), painted.a);
  const dyed = map.colorSpace ? colorSpaceToWorking(encoded, map.colorSpace) : encoded;
  const color = materialReference('color', 'color');
  const weight = eligible.and(trim).select(clamp(dye.uStrength, 0, 1), 0);
  return vec4(mix(painted.rgb, dyed.rgb, weight).mul(color), painted.a);
})();

export function createHouseDyeMaterial(baseMat, house, trim) {
  const h = houseOf(house);
  if (!h || h === 'gryffindor' || !trim || !baseMat?.map?.isTexture) return null;
  const physical = baseMat.isMeshPhysicalMaterial || baseMat.isMeshPhysicalNodeMaterial;
  if (!physical && !baseMat.isMeshStandardMaterial && !baseMat.isMeshStandardNodeMaterial) return null;

  // Skinned scene clones keep their template material reference. Body trim
  // objects also keep their identity, so houses and body settings never alias.
  if (!materials.has(baseMat)) materials.set(baseMat, new WeakMap());
  const byTrim = materials.get(baseMat);
  if (!byTrim.has(trim)) byTrim.set(trim, new Map());
  const byHouse = byTrim.get(trim);
  if (byHouse.has(h)) return byHouse.get(h);

  const material = (physical ? new MeshPhysicalNodeMaterial() : new MeshStandardNodeMaterial()).copy(baseMat);
  const { first, second } = HOUSES[h];
  const dye = {
    uPrimary: uniform(palette(first)).setName('uPrimary'),
    uSecondary: uniform(palette(second)).setName('uSecondary'),
    uStrength: uniform(1).setName('uStrength'),
  };
  material.userData.houseDye = dye;
  material.colorNode = dyeColor(baseMat.map, protection.get(baseMat.map), trim, dye);
  byHouse.set(h, material);
  return material;
}

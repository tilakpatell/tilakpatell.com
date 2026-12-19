// Multi-lobe PBR upgrader: any lit or basic mesh material becomes a physical
// one, classified by its name, with authored values kept. Three's own materials
// and TSL only.
import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import {
  dot, float, materialColor, materialEmissive, max, normalize, normalWorld, uniform, vec3,
} from 'three/tsl';

const freeze = (presets) => Object.freeze(Object.fromEntries(
  Object.entries(presets).map(([key, value]) => [key, Object.freeze(value)]),
));

export const PBR_PRESETS = freeze({
  'mirror-metal': { metalness: 1.0, roughness: 0.06, envMapIntensity: 1.8 },
  'clearcoat-armor': { metalness: 0.0, roughness: 0.38, clearcoat: 0.85, clearcoatRoughness: 0.14 },
  'cloth-sheen': { metalness: 0.0, roughness: 0.86, sheen: 0.75, sheenRoughness: 0.65 },
  'cornea-glass': { metalness: 0.0, roughness: 0.06, ior: 1.376, clearcoat: 1.0, clearcoatRoughness: 0.04 },
  'skin-sss': { metalness: 0.0, roughness: 0.52, subsurfaceColor: Object.freeze([0.85, 0.28, 0.18]), subsurfaceStrength: 0.25, wrap: 0.45 },
  'emissive-glow': { metalness: 0.0, roughness: 0.5, emissiveIntensity: 2.5 },
  'hull-painted': { metalness: 0.35, roughness: 0.46 },
  'matte-regolith': { metalness: 0.0, roughness: 0.95 },
  'default-pbr': { metalness: 0.0, roughness: 0.62 },
});

// First rule that matches wins, so the order is the precedence.
const RULES = [
  ['emissive-glow', /glow|emiss|emit|\b(led|light|lights|blade)\b/],
  ['cornea-glass', /cornea|glass|canopy|viewport|windscreen|\b(eye|eyes|lens|lenses|visor)\b/],
  ['cloth-sheen', /cloth|robe|linen|wool|fabric|tunic|tabard|cloak|skirt|pants|shirt|jacket|poncho|blanket|pillow|curtain|leather|\b(cape|hood|sheets)\b/],
  ['mirror-metal', /chrome|mirror|beskar|phasma|c3po|c3 po|polished|gold/],
  ['skin-sss', /skin|flesh|\bface\b|^(m|mat)? ?heads?\b|^heads\b/],
  ['skin-sss', /\bhands?m?\b/],
  ['clearcoat-armor', /armou?r|plastoid|helmet|lacquer|clearcoat|vader|royal ?guard|trooper|n1 .*(yellow|paint)/],
  ['matte-regolith', /\b(sand|rock|rocks|rockwall\w*|regolith|dirt|ground|stone|dune|asteroid|boulder|terrain)\b/],
  ['hull-painted', /hull|fuselage|paint|plating|durasteel|metal|steel|panel|wings?\b|hilt|cruiser/],
];
const NOT_SKIN = /glove|golve|droid|trooper|armou?r/;

function words(name) {
  return String(name ?? '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function classifyMaterial(name) {
  const text = words(name);
  for (const [cls, pattern] of RULES) {
    if (cls === 'skin-sss' && NOT_SKIN.test(text)) continue;
    if (pattern.test(text)) return cls;
  }
  return 'default-pbr';
}

/**
 * Dermal wrap scattering: albedo, tinted by the scatter color, lit by
 * max(0, (N.L + wrap) / (1 + wrap)). All inputs are TSL nodes or plain values.
 */
export function wrapScatterNode({ normal, lightDir, albedo, scatterColor, wrap = 0.45, strength = 0.25 }) {
  const w = float(wrap);
  const wrapped = max(float(0), dot(normalize(normal), normalize(lightDir)).add(w).div(float(1).add(w)));
  return vec3(albedo).mul(vec3(scatterColor)).mul(wrapped).mul(float(strength));
}

const COPY_KEYS = [
  'name', 'color', 'map', 'lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity',
  'emissive', 'emissiveIntensity', 'emissiveMap', 'bumpMap', 'bumpScale', 'normalMap', 'normalMapType',
  'normalScale', 'displacementMap', 'displacementScale', 'displacementBias', 'roughness', 'roughnessMap',
  'metalness', 'metalnessMap', 'alphaMap', 'envMap', 'envMapRotation', 'envMapIntensity', 'wireframe',
  'fog', 'flatShading', 'vertexColors', 'opacity', 'transparent', 'blending', 'side', 'shadowSide',
  'alphaTest', 'alphaHash', 'alphaToCoverage', 'depthTest', 'depthWrite', 'depthFunc', 'colorWrite',
  'premultipliedAlpha', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'dithering',
  'toneMapped', 'visible', 'forceSinglePass', 'clearcoat', 'clearcoatMap', 'clearcoatRoughness',
  'clearcoatRoughnessMap', 'clearcoatNormalMap', 'clearcoatNormalScale', 'sheen', 'sheenColor',
  'sheenColorMap', 'sheenRoughness', 'sheenRoughnessMap', 'ior', 'transmission', 'transmissionMap',
  'thickness', 'thicknessMap', 'attenuationDistance', 'attenuationColor', 'specularIntensity',
  'specularIntensityMap', 'specularColor', 'specularColorMap', 'iridescence', 'iridescenceMap',
  'iridescenceIOR', 'iridescenceThicknessRange', 'iridescenceThicknessMap', 'anisotropy',
  'anisotropyRotation', 'anisotropyMap', 'dispersion',
];

function copyProperties(source, target) {
  for (const key of COPY_KEYS) {
    const value = source[key];
    if (value === undefined || !(key in target)) continue;
    if (value?.isColor || value?.isEuler) target[key].copy(value);
    else if (value?.isVector2) target[key] = value.clone();
    else if (Array.isArray(value)) target[key] = value.slice();
    else target[key] = value;
  }
  target.userData = { ...source.userData };
}

const SRGB_SLOTS = ['map', 'emissiveMap', 'sheenColorMap', 'specularColorMap'];
const DATA_SLOTS = [
  'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'clearcoatMap',
  'clearcoatRoughnessMap', 'clearcoatNormalMap', 'sheenRoughnessMap',
];

function wrongColorSpaces(material) {
  const wrong = [];
  for (const [slots, space] of [[SRGB_SLOTS, THREE.SRGBColorSpace], [DATA_SLOTS, THREE.NoColorSpace]]) {
    for (const slot of slots) {
      const texture = material[slot];
      if (texture && texture.colorSpace !== space) wrong.push({ texture, space });
    }
  }
  return wrong;
}

function fixColorSpaces(material) {
  let fixes = 0;
  for (const { texture, space } of wrongColorSpaces(material)) {
    if (texture.colorSpace === space) continue;
    texture.colorSpace = space;
    texture.needsUpdate = true;
    fixes += 1;
  }
  return fixes;
}

const isPhysical = (m) => Boolean(m.isMeshPhysicalMaterial || m.isMeshPhysicalNodeMaterial);
const isStandard = (m) => Boolean(m.isMeshStandardMaterial || m.isMeshStandardNodeMaterial || isPhysical(m));
const isUpgradable = (m) => Boolean(isStandard(m) || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial);

function skipReason(material, overrideClass) {
  if (overrideClass === 'unlit-fx' || material.userData?.unlitFx) return 'unlit-fx';
  if (material.blending === THREE.AdditiveBlending) return 'additive-fx';
  if (!isUpgradable(material)) return 'unsupported-type';
  return null;
}

function applyPreset(target, source, cls) {
  const preset = PBR_PRESETS[cls];
  const extensions = source.userData?.gltfExtensions ?? {};
  const authored = (name, value) => Boolean(extensions[name]) || value;
  const standard = isStandard(source);
  const hasSurfaceMaps = Boolean(source.roughnessMap || source.metalnessMap);
  const chromeBug = standard && !hasSurfaceMaps && source.metalness === 1 && source.roughness === 0;
  // glTF's absent factors load as 1/1, Three's own default is 0/1
  const unauthored = !standard || (source.roughness === 1 && (source.metalness === 0 || source.metalness === 1));

  if (!hasSurfaceMaps) {
    if (cls === 'mirror-metal') {
      target.metalness = 1;
      if (unauthored || source.roughness < 0.035 || source.roughness > 0.12) target.roughness = preset.roughness;
    } else if (unauthored || chromeBug) {
      target.metalness = preset.metalness;
      target.roughness = preset.roughness;
      if (cls === 'default-pbr' && source.isMeshPhongMaterial) {
        target.roughness = Math.sqrt(2 / (source.shininess + 2));
      }
    }
  }
  if (preset.envMapIntensity !== undefined && source.envMapIntensity === 1) {
    target.envMapIntensity = preset.envMapIntensity;
  }
  if (preset.clearcoat !== undefined
    && !authored('KHR_materials_clearcoat', source.clearcoat > 0 || Boolean(source.clearcoatMap))) {
    target.clearcoat = preset.clearcoat;
    target.clearcoatRoughness = preset.clearcoatRoughness;
  }
  if (preset.sheen !== undefined && !authored('KHR_materials_sheen', source.sheen > 0)) {
    target.sheen = preset.sheen;
    target.sheenRoughness = preset.sheenRoughness;
    // a black sheen color draws nothing
    if (target.sheenColor.getHex() === 0) target.sheenColor.copy(target.color).lerp(new THREE.Color(1, 1, 1), 0.35);
  }
  if (preset.ior !== undefined && !authored('KHR_materials_ior', source.ior !== undefined && source.ior !== 1.5)) {
    target.ior = preset.ior;
  }
}

function applyGlow(target, source) {
  if (source.isMeshBasicMaterial) {
    target.emissive.copy(source.color);
    target.emissiveMap = source.map;
    target.color.setRGB(0, 0, 0);
  } else if (target.emissive.getHex() === 0) {
    if (target.emissiveMap) target.emissive.setRGB(1, 1, 1);
    else target.emissive.copy(target.color);
  }
  const strength = source.userData?.gltfExtensions?.KHR_materials_emissive_strength;
  if (!strength && target.emissiveIntensity <= 1) {
    target.emissiveIntensity = PBR_PRESETS['emissive-glow'].emissiveIntensity;
  }
}

// The wrap term is added as emissive light, so it knows nothing of shadows:
// it is only wired up when the caller names a sun direction.
function hookSkin(target, { mode, lightDir }) {
  const preset = PBR_PRESETS['skin-sss'];
  target.userData.dermalSss = {
    subsurfaceColor: [...preset.subsurfaceColor],
    strength: preset.subsurfaceStrength,
    wrap: preset.wrap,
    hook: 'wrapScatterNode',
    wired: false,
  };
  if (mode !== 'node' || !lightDir) return;
  const direction = lightDir.isVector3 ? uniform(lightDir) : lightDir;
  target.emissiveNode = materialEmissive.add(wrapScatterNode({
    normal: normalWorld,
    lightDir: direction,
    albedo: materialColor,
    scatterColor: vec3(...preset.subsurfaceColor),
    wrap: preset.wrap,
    strength: preset.subsurfaceStrength,
  }));
  target.userData.dermalSss.wired = true;
}

function upgradeOne(material, { mode = 'classic', overrideClass, lightDir } = {}) {
  const skipped = skipReason(material, overrideClass);
  if (skipped) return { material, skipped, colorSpaceFixes: 0, cls: null };

  const cls = overrideClass ?? classifyMaterial(material.name);
  if (!PBR_PRESETS[cls]) throw new Error(`unknown PBR class "${cls}"`);

  const wantNode = mode === 'node';
  const keep = wantNode ? material.isMeshPhysicalNodeMaterial : material.isMeshPhysicalMaterial;
  let target = material;
  let source = material;
  if (keep) {
    // presets read the values as they came in
    source = { ...Object.fromEntries(COPY_KEYS.map((k) => [k, material[k]])), userData: material.userData, isMeshPhysicalMaterial: true };
  } else {
    target = wantNode ? new MeshPhysicalNodeMaterial() : new THREE.MeshPhysicalMaterial();
    copyProperties(material, target);
  }

  applyPreset(target, source, cls);
  if (cls === 'emissive-glow') applyGlow(target, material);
  if (cls === 'skin-sss') hookSkin(target, { mode, lightDir });
  const colorSpaceFixes = fixColorSpaces(target);
  target.userData.pbrClass = cls;
  target.needsUpdate = true;
  return { material: target, skipped: null, colorSpaceFixes, cls };
}

/**
 * Returns a physical material (the same object when it already is one, or when
 * it is left alone). The source material is not disposed: loaders share it.
 */
export function upgradeToPhysicalPbr(material, opts) {
  return upgradeOne(material, opts).material;
}

export function upgradeTreeToPhysicalPbr(root, opts) {
  const done = new Map();
  const report = { classes: {}, skippedReasons: {}, colorSpaceFixes: 0 };
  let upgraded = 0;
  let skipped = 0;
  const swap = (material) => {
    if (!material) return material;
    if (done.has(material)) return done.get(material);
    const result = upgradeOne(material, opts);
    done.set(material, result.material);
    done.set(result.material, result.material);
    if (result.skipped) {
      skipped += 1;
      report.skippedReasons[result.skipped] = (report.skippedReasons[result.skipped] ?? 0) + 1;
    } else {
      upgraded += 1;
      report.classes[result.cls] = (report.classes[result.cls] ?? 0) + 1;
      report.colorSpaceFixes += result.colorSpaceFixes;
    }
    return result.material;
  };
  root.traverse((object) => {
    if (!object.isMesh || !object.material) return;
    object.material = Array.isArray(object.material) ? object.material.map(swap) : swap(object.material);
  });
  return { upgraded, skipped, report };
}

function emptyAudit() {
  return {
    total: 0, hasBaseColor: 0, hasNormal: 0, hasMetalRough: 0, hasAo: 0, hasEmissive: 0,
    physicalCount: 0, lambertOrBasicCount: 0, chromeBugCount: 0, colorSpaceFixes: 0, coveragePct: 0,
  };
}

function countInto(audit, mat) {
  audit.total += 1;
  if (mat.map) audit.hasBaseColor += 1;
  if (mat.normalMap) audit.hasNormal += 1;
  if (mat.roughnessMap && mat.metalnessMap) audit.hasMetalRough += 1;
  if (mat.aoMap) audit.hasAo += 1;
  if (mat.emissiveMap) audit.hasEmissive += 1;
  if (isPhysical(mat)) audit.physicalCount += 1;
  if (mat.isMeshLambertMaterial || mat.isMeshBasicMaterial) audit.lambertOrBasicCount += 1;
  if (mat.metalness >= 0.99 && mat.roughness <= 0.01 && !mat.metalnessMap && !mat.roughnessMap
    && classifyMaterial(mat.name) !== 'mirror-metal') audit.chromeBugCount += 1;
  audit.colorSpaceFixes += wrongColorSpaces(mat).length;
}

// coverage counts the four channels every surface should have; emissive is not one
function finish(audit) {
  const found = audit.hasBaseColor + audit.hasNormal + audit.hasMetalRough + audit.hasAo;
  audit.coveragePct = audit.total ? Math.round((found / (audit.total * 4)) * 1000) / 10 : 0;
  return audit;
}

/** colorSpaceFixes here is the number of textures that still need one. */
export function auditPbrMaterial(mat) {
  const audit = emptyAudit();
  countInto(audit, mat);
  return finish(audit);
}

export function auditPbrTree(root) {
  const materials = new Set();
  root.traverse((object) => {
    if (!object.isMesh || !object.material) return;
    for (const material of [object.material].flat()) materials.add(material);
  });
  const audit = emptyAudit();
  for (const material of materials) countInto(audit, material);
  return finish(audit);
}

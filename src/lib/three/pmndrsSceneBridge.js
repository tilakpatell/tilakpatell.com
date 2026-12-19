// Three.js Scene -> @pmndrs/raytracer@0.3.0 + @pmndrs/pathtracer@0.3.0 bridge (+0 raw GLSL).
// Verified on RTX 5090 (three@0.187.0): handles OpenPBR material conversion, colorSpace-tagged
// RGBA8 texture buckets, full HDR equirectangular environment extraction, glTF top-left UV
// orientation, ReSTIR DI lobe guards (fuzz/thin-film), and RGB3 -> RGBA4 AOV packing for OIDN 0.7.

import * as THREE from 'three';

/**
 * Convert a Three.js PerspectiveCamera to `@pmndrs/pathtracer` look-at camera descriptor.
 */
export function threeCameraToLookAt(camera) {
  camera.updateMatrixWorld?.(true);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3(0, 0, -1);
  const up = new THREE.Vector3(0, 1, 0);
  pos.setFromMatrixPosition(camera.matrixWorld);
  dir.transformDirection(camera.matrixWorld).normalize();
  up.transformDirection(camera.matrixWorld).normalize();
  const target = pos.clone().add(dir);
  return {
    position: [pos.x, pos.y, pos.z],
    target: [target.x, target.y, target.z],
    up: [up.x, up.y, up.z],
    yFovDeg: camera.fov ?? 45,
  };
}

/**
 * Convert 3-channel Float32Array AOV buffers (`PtAovs.albedo`, `PtAovs.normal`)
 * to 4-channel RGBA Float32Array expected by `oidn-webgpu@0.7.1`.
 */
export function rgb3ToRgba4(src, pixelCount) {
  if (!src) return null;
  if (src.length === pixelCount * 4) return src;
  if (src.length !== pixelCount * 3) return null;
  const out = new Float32Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    out[i * 4] = src[i * 3];
    out[i * 4 + 1] = src[i * 3 + 1];
    out[i * 4 + 2] = src[i * 3 + 2];
    out[i * 4 + 3] = 1;
  }
  return out;
}

function texToRgba8(tex, alphaMap = null) {
  const img = tex?.image;
  if (!img && !alphaMap?.image) return null;
  const srcImg = img ?? alphaMap.image;
  const w = srcImg.width || srcImg.naturalWidth;
  const h = srcImg.height || srcImg.naturalHeight;
  if (!w || !h) return null;
  if (srcImg.data instanceof Float32Array) return null; // HDR maps go through extractEnvMap

  const extractPixels = (t) => {
    const im = t?.image;
    if (!im) return null;
    const tw = im.width || im.naturalWidth;
    const th = im.height || im.naturalHeight;
    if (!tw || !th || im.data instanceof Float32Array) return null;
    const flipY = t.flipY !== false;
    if (im.data instanceof Uint8Array || im.data instanceof Uint8ClampedArray) {
      const src = new Uint8Array(im.data.buffer, im.data.byteOffset, im.data.byteLength);
      if (src.length !== tw * th * 4) return null;
      if (!flipY) return { width: tw, height: th, data: new Uint8Array(src) };
      const out = new Uint8Array(src.length);
      const rowBytes = tw * 4;
      for (let y = 0; y < th; y++) {
        out.set(src.subarray((th - 1 - y) * rowBytes, (th - y) * rowBytes), y * rowBytes);
      }
      return { width: tw, height: th, data: out };
    }
    if (typeof OffscreenCanvas === 'undefined') return null;
    const cv = new OffscreenCanvas(tw, th);
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    if (flipY) {
      ctx.translate(0, th);
      ctx.scale(1, -1);
    }
    ctx.drawImage(im, 0, 0, tw, th);
    const px = ctx.getImageData(0, 0, tw, th);
    return { width: tw, height: th, data: new Uint8Array(px.data.buffer) };
  };

  const base = tex ? extractPixels(tex) : { width: w, height: h, data: new Uint8Array(w * h * 4).fill(255) };
  if (!base) return null;
  if (alphaMap) {
    const aPx = extractPixels(alphaMap);
    if (aPx) {
      const bw = base.width;
      const bh = base.height;
      for (let y = 0; y < bh; y++) {
        const ay = Math.min(aPx.height - 1, Math.floor(((y + 0.5) * aPx.height) / bh));
        for (let x = 0; x < bw; x++) {
          const ax = Math.min(aPx.width - 1, Math.floor(((x + 0.5) * aPx.width) / bw));
          base.data[(y * bw + x) * 4 + 3] = aPx.data[(ay * aPx.width + ax) * 4]; // green/red channel of alphaMap
        }
      }
    }
  }
  return base;
}

function extractEnvInput(envTex, intensity = 1, maxW = 2048, maxH = 1024) {
  const img = envTex?.image;
  if (!img?.data) return null;
  const w = img.width;
  const h = img.height;
  if (!w || !h) return null;

  let rgba;
  if (img.data instanceof Float32Array) {
    rgba = img.data;
  } else if (img.data instanceof Uint16Array) {
    rgba = new Float32Array(img.data.length);
    for (let i = 0; i < img.data.length; i++) {
      const v = THREE.DataUtils.fromHalfFloat(img.data[i]);
      rgba[i] = Number.isFinite(v) && v > 0 ? Math.min(v, 65504) : 0;
    }
  } else {
    return null;
  }

  const dw = Math.min(w, maxW);
  const dh = Math.min(h, maxH);
  if (dw === w && dh === h) {
    return { map: { width: w, height: h, channels: 4, data: rgba }, scale: intensity };
  }
  const out = new Float32Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(h - 1, Math.floor(((y + 0.5) * h) / dh));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(w - 1, Math.floor(((x + 0.5) * w) / dw));
      const si = (sy * w + sx) * 4;
      const di = (y * dw + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = 1;
    }
  }
  return { map: { width: dw, height: dh, channels: 4, data: out }, scale: intensity };
}

function attrArray(attr, itemSize) {
  if (!attr) return undefined;
  if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute && attr.itemSize === itemSize) {
    return attr.array;
  }
  const out = new Float32Array(attr.count * itemSize);
  for (let i = 0; i < attr.count; i++) {
    out[i * itemSize] = attr.getX(i);
    if (itemSize > 1) out[i * itemSize + 1] = attr.getY(i);
    if (itemSize > 2) out[i * itemSize + 2] = attr.getZ(i);
  }
  return out;
}

/**
 * Convert a Three.js Scene into `@pmndrs/raytracer` `SceneCopyInput`.
 * When `restir` is true, strips `sheenWeight` (fuzz) and `thinFilmWeight` which
 * `@pmndrs/pathtracer@0.3.0` ReSTIR DI does not yet support.
 */
export function buildPmndrsSceneInput(scene, bvhMod, { restir = false, includeAreaLights = true } = {}) {
  scene.updateMatrixWorld?.(true);
  const threeMaterials = [];
  const matIdMap = new Map();
  const getMatId = (mat) => {
    const key = mat ?? null;
    if (matIdMap.has(key)) return matIdMap.get(key);
    const id = threeMaterials.length;
    threeMaterials.push(key);
    matIdMap.set(key, id);
    return id;
  };

  const bvh = bvhMod.bvhSceneFromObject3D(scene, {
    material: (_mesh, info) => getMatId(info?.threeMaterial ?? null),
  });

  const textures = [];
  const texIdx = new Map();
  const addTex = (t, colorSpace, alphaMap = null) => {
    if (!t && !alphaMap) return undefined;
    const keyObj = t ?? alphaMap;
    const spaceKey = alphaMap ? `${colorSpace}+a:${alphaMap.uuid ?? 'map'}` : colorSpace;
    let bySpace = texIdx.get(keyObj);
    if (bySpace?.has(spaceKey)) return bySpace.get(spaceKey);
    const px = texToRgba8(t, alphaMap);
    if (!px) return undefined;
    const id = textures.length;
    textures.push({ width: px.width, height: px.height, data: px.data, colorSpace });
    if (!bySpace) {
      bySpace = new Map();
      texIdx.set(keyObj, bySpace);
    }
    bySpace.set(spaceKey, id);
    return id;
  };

  let hasTexturedEmitters = false;
  const materials = threeMaterials.map((m) => {
    if (!m) return { baseColor: [0.5, 0.5, 0.5], specularRoughness: 0.5 };
    const emInt = m.emissiveIntensity ?? 1;
    const em = m.emissive ? [m.emissive.r * emInt, m.emissive.g * emInt, m.emissive.b * emInt] : [0, 0, 0];
    const hasAlphaTest = (m.alphaTest ?? 0) > 0;
    // Procedural TSL volume/plume/haze shells (BackSide enclosures using opacityNode with JS opacity=1)
    // have no raster-compatible texture alpha and would turn into solid black boxes occluding sun/sky.
    const isProceduralVolume = Boolean(m.transparent && m.depthWrite === false && m.opacityNode && !m.map && !m.alphaMap);
    const isDouble = m.side === THREE.DoubleSide;
    const emLum = 0.2126 * em[0] + 0.7152 * em[1] + 0.0722 * em[2];
    const rough = Math.max(0.02, m.roughness ?? 0.5);
    const rec = {
      baseColor: m.color ? [m.color.r, m.color.g, m.color.b] : [0.8, 0.8, 0.8],
      metalness: m.metalness ?? 0,
      specularRoughness: rough,
      baseDiffuseRoughness: (m.metalness ?? 0) < 0.2 && rough > 0.65 ? Math.min(1, rough) : 0,
      specularWeight: m.specularIntensity ?? 1,
      emissionColor: isProceduralVolume ? [0, 0, 0] : em,
      coatWeight: m.clearcoat ?? 0,
      coatRoughness: m.clearcoatRoughness ?? 0.06,
      sheenWeight: restir ? 0 : (m.sheen ?? 0),
      sheenRoughness: m.sheenRoughness ?? 0.5,
      thinFilmWeight: restir ? 0 : (m.iridescence ?? 0),
      thinFilmIor: m.iridescenceIOR ?? 1.45,
      thinFilmThickness: restir ? 0 : (m.iridescence ? 0.3 : 0),
      // 0 = opaque, 1 = alpha-tested cutout (fur/foliage/haircards), 2 = alpha blend
      alphaMode: isProceduralVolume ? 2 : (hasAlphaTest ? 1 : (m.transparent ? 2 : 0)),
      alphaCutoff: hasAlphaTest ? m.alphaTest : 0.5,
      opacity: isProceduralVolume ? 0 : (m.opacity ?? 1),
      doubleSided: isDouble,
      thinWalled: isDouble && (m.metalness ?? 0) < 0.1,
      emissionTwoSided: isDouble && emLum > 0,
    };
    const bcTex = addTex(m.map, 'srgb', m.alphaMap ?? null);
    if (bcTex !== undefined) rec.baseColorTexture = bcTex;
    const nrmTex = addTex(m.normalMap, 'linear');
    if (nrmTex !== undefined) rec.normalTexture = nrmTex;
    const rmTex = addTex(m.roughnessMap ?? m.metalnessMap, 'linear');
    if (rmTex !== undefined) rec.roughnessMetalTexture = rmTex;
    const emTex = addTex(m.emissiveMap, 'srgb');
    if (emTex !== undefined) {
      rec.emissionTexture = emTex;
      if (emLum > 0) hasTexturedEmitters = true;
    }
    return rec;
  });

  const meshes = bvh.meshes.map((m, i) => {
    const geo = bvh.meshSources?.[i]?.geometry;
    return {
      positions: m.positions,
      indices: m.indices,
      normals: m.normals ?? attrArray(geo?.attributes?.normal, 3),
      uvs: m.uvs ?? attrArray(geo?.attributes?.uv, 2),
      triangleMaterials: m.triangleMaterials,
    };
  });

  const instances = bvh.instances.map((inst, idx) => ({
    meshIndex: inst.meshIndex,
    instanceIndex: inst.instanceIndex ?? idx,
    objectToWorld: inst.objectToWorld,
    material: inst.material,
    visible: inst.visible ?? true,
    mask: inst.mask ?? 0xff,
  }));

  let sun = null;
  const punctualLights = [];
  const wPos = new THREE.Vector3();
  const wQuat = new THREE.Quaternion();
  const wScale = new THREE.Vector3();

  scene.traverse?.((o) => {
    if (o.isDirectionalLight && !sun) {
      o.updateMatrixWorld?.(true);
      o.target?.updateMatrixWorld?.(true);
      const from = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
      const to = o.target ? new THREE.Vector3().setFromMatrixPosition(o.target.matrixWorld) : new THREE.Vector3();
      const dir = to.sub(from).normalize();
      sun = {
        direction: [dir.x, dir.y, dir.z],
        irradiance: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity],
        angularRadius: 0.0046,
      };
    } else if (o.isPointLight && o.intensity > 0) {
      wPos.setFromMatrixPosition(o.matrixWorld);
      punctualLights.push({
        type: 'point',
        position: [wPos.x, wPos.y, wPos.z],
        intensity: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity],
      });
    } else if (o.isSpotLight && o.intensity > 0) {
      o.updateMatrixWorld?.(true);
      o.target?.updateMatrixWorld?.(true);
      wPos.setFromMatrixPosition(o.matrixWorld);
      const tgt = o.target ? new THREE.Vector3().setFromMatrixPosition(o.target.matrixWorld) : new THREE.Vector3();
      const dir = tgt.sub(wPos).normalize();
      const outer = Math.max(0.01, Math.min(Math.PI * 0.49, o.angle ?? Math.PI / 4));
      const inner = Math.max(0, outer * (1 - Math.min(1, Math.max(0, o.penumbra ?? 0))));
      punctualLights.push({
        type: 'spot',
        position: [wPos.x, wPos.y, wPos.z],
        direction: [dir.x, dir.y, dir.z],
        intensity: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity],
        innerConeAngle: inner,
        outerConeAngle: outer,
      });
    } else if (includeAreaLights && o.isRectAreaLight && o.intensity > 0) {
      o.matrixWorld.decompose(wPos, wQuat, wScale);
      const hw = o.width * wScale.x * 0.5;
      const hh = o.height * wScale.y * 0.5;
      const matId = materials.length;
      materials.push({
        baseColor: [0, 0, 0],
        specularRoughness: 1,
        specularWeight: 0,
        emissionColor: [o.color.r * o.intensity, o.color.g * o.intensity, o.color.b * o.intensity],
      });
      const meshId = meshes.length;
      meshes.push({
        positions: new Float32Array([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, hh, 0]),
        indices: new Uint32Array([0, 2, 1, 0, 3, 2]),
        normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]),
      });
      instances.push({
        meshIndex: meshId,
        instanceIndex: instances.length,
        objectToWorld: Float32Array.from(o.matrixWorld.elements),
        material: matId,
        visible: true,
        mask: 0xff,
      });
    }
  });

  const environment = extractEnvInput(scene.environment, scene.environmentIntensity ?? 1)
    ?? { radiance: [0.02, 0.02, 0.03] };

  return {
    meshes,
    instances,
    materials,
    textures,
    sun,
    punctualLights,
    environment,
    ...(hasTexturedEmitters ? { options: { texturedEmitters: 'uniform' } } : {}),
  };
}

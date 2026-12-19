// Seated interior illumination fixtures and launch-bay architecture for the
// Imperial II Star Destroyer:
//   - Primary ventral capture bay (x=[-80,80], z=[-202,-17], ceiling ledge y=-14):
//     2K PBR durasteel ceiling & enclosed inner bulkhead walls, 7 louvered
//     cool-white ceiling light banks with recessed bezels, 7 cross-beam girders,
//     paired overhead TIE dorsal launch rack tracks & hydraulic clamps flanking
//     x=±10.5 m along z=[-194,-150], recessed belly lip coaming & perimeter
//     gantry catwalks, cool-blue side control galleries, an aft docking blast
//     door, and a translucent atmospheric mag-con containment field membrane.
//   - Secondary ventral hangar bay (x=[-28,28], z=[-393,-356], ceiling ledge y=-14):
//     2K PBR structural ceiling plate, 3 louvered ceiling light banks and 2
//     cool-blue control-gallery rim strips.
//   - Twin tractor-beam emitter eyes flanking forward of the primary bay,
//     aligned to the raycast belly surface normals of star-destroyer.glb with
//     crease-smoothed curvature normals.
//
// Pure Three.js (zero GLSL, zero extra PointLights, zero change to Hull
// vertex/index buffers so destroyerAO.bin's signature stays valid).

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  CylinderGeometry,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  NormalBlending,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import { detailLevel } from '../detail';
import { applyAnisotropy, smoothCreaseNormals } from './webgpuParity';

const UP = new Vector3(0, 1, 0);
const BAY_TEX_BASE = '/textures/imperial/bay/';
const textureCache = new Map();

// Coordinates verified by raycasting public/models/imperial/star-destroyer.glb.
export const FIXTURES = Object.freeze({
  name: 'Hangar fixtures',
  primary: Object.freeze({
    xHalf: 80,
    zFwd: -201.9,
    zAft: -17.0,
    ceilingY: -13.5,
    ribY: -15.4,
    lightZs: Object.freeze([-182, -158, -134, -110, -86, -62, -38]),
    galleryX: 78.2,
    galleryY: -31.5,
    aftDoorZ: -18.8,
  }),
  secondary: Object.freeze({
    xHalf: 28,
    zFwd: -393.0,
    zAft: -356.0,
    ceilingY: -13.5,
    ribY: -15.4,
    lightZs: Object.freeze([-384, -374, -364]),
    galleryX: 26.8,
    galleryY: -27.5,
  }),
  launchRack: Object.freeze({
    railX: 10.5,
    zFwd: -194.0,
    zAft: -150.0,
    yTop: -15.2,
    yBot: -46.0,
    bridgeZs: Object.freeze([-186, -172, -158]),
    clampZs: Object.freeze([-184, -176, -168, -160]),
  }),
  catwalk: Object.freeze({
    x: 74.4,
    y: -34.6,
    width: 3.4,
    bracketZs: Object.freeze([-186, -162, -138, -114, -90, -66, -42]),
  }),
  magField: Object.freeze({
    name: 'Primary hangar mag-con field',
    xHalf: 78.4,
    zFwd: -200.8,
    zAft: -17.8,
    keelForeY: -58.5,
    opacity: 0.24,
    emissiveIntensity: 1.35,
  }),
  tractors: Object.freeze([
    Object.freeze({ id: 'port', at: Object.freeze([-65, -45.14, -230]), normal: Object.freeze([-0.19, -0.98, -0.066]) }),
    Object.freeze({ id: 'starboard', at: Object.freeze([65, -45.19, -230]), normal: Object.freeze([0.19, -0.979, -0.067]) }),
  ]),
});

// Recessed hull-belly lip elevation inside the primary ventral opening.
// Verified against star-destroyer.glb underside probes so coaming & mag-con
// field sit strictly 0.4–1.5 m inside the real outer hull slope everywhere.
export function bayLipY(x, z) {
  return FIXTURES.magField.keelForeY - 0.064 * (z - FIXTURES.magField.zFwd) + 0.198 * Math.abs(x);
}

// Select native 2K maps on mid/high/ultra and lighter 1K/512 .lo.webp cuts on low.
export function bayTextureTier(level = detailLevel()) {
  return level === 'low' ? 'lo' : 'hi';
}

export function bayTextureUrls(level = detailLevel()) {
  const sfx = bayTextureTier(level) === 'lo' ? '.lo.webp' : '.webp';
  return Object.freeze({
    bulkheadColor: `${BAY_TEX_BASE}bulkhead.color${sfx}`,
    bulkheadNormal: `${BAY_TEX_BASE}bulkhead.normal${sfx}`,
    bulkheadArm: `${BAY_TEX_BASE}bulkhead.arm${sfx}`,
    ribColor: `${BAY_TEX_BASE}rib.color${sfx}`,
    ribNormal: `${BAY_TEX_BASE}rib.normal${sfx}`,
    ribArm: `${BAY_TEX_BASE}rib.arm${sfx}`,
    lightColor: `${BAY_TEX_BASE}light.color${sfx}`,
    lightEmissive: `${BAY_TEX_BASE}light.emissive${sfx}`,
    magField: `${BAY_TEX_BASE}magfield${sfx}`,
  });
}

function configureTex(tex, { color = false, repeatX = false, repeatY = false, anisotropy = 16 } = {}) {
  if (!tex) return tex;
  tex.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  tex.wrapS = repeatX ? RepeatWrapping : ClampToEdgeWrapping;
  tex.wrapT = repeatY ? RepeatWrapping : ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = Math.min(16, Math.max(1, anisotropy));
  tex.userData = { ...tex.userData, shared: true };
  tex.needsUpdate = true;
  return tex;
}

// Lazy, cached loader for the Imperial bay PBR WebP textures.
// Safely returns null under Node headless tests (no Image constructor).
export function loadBayTextures({ level = detailLevel(), loader = null, anisotropy = 16 } = {}) {
  if (!loader && typeof Image === 'undefined') return Promise.resolve(null);
  const tier = bayTextureTier(level);
  if (!loader && textureCache.has(tier)) return textureCache.get(tier);

  const urls = bayTextureUrls(level);
  const texLoader = loader ?? new TextureLoader();
  const load = (url, opts) => texLoader.loadAsync(url).then((t) => configureTex(t, { ...opts, anisotropy }));

  const promise = Promise.all([
    load(urls.bulkheadColor, { color: true, repeatX: true, repeatY: true }),
    load(urls.bulkheadNormal, { color: false, repeatX: true, repeatY: true }),
    load(urls.bulkheadArm, { color: false, repeatX: true, repeatY: true }),
    load(urls.ribColor, { color: true, repeatX: true, repeatY: true }),
    load(urls.ribNormal, { color: false, repeatX: true, repeatY: true }),
    load(urls.ribArm, { color: false, repeatX: true, repeatY: true }),
    load(urls.lightColor, { color: true, repeatX: true, repeatY: false }),
    load(urls.lightEmissive, { color: true, repeatX: true, repeatY: false }),
    load(urls.magField, { color: true, repeatX: false, repeatY: false }),
  ]).then(
    ([bulkheadColor, bulkheadNormal, bulkheadArm, ribColor, ribNormal, ribArm, lightColor, lightEmissive, magField]) => ({
      tier,
      bulkheadColor,
      bulkheadNormal,
      bulkheadArm,
      ribColor,
      ribNormal,
      ribArm,
      lightColor,
      lightEmissive,
      magField,
    }),
    () => null,
  );

  if (!loader) textureCache.set(tier, promise);
  return promise;
}

// World-space metric planar UV projection for BoxGeometry so every plate,
// bulkhead, girder, rail and door displays crisp 1:1 undistorted PBR detail.
// Duplicates uv -> uv1 so aoMap works identically on WebGL, WebGPU and path tracing.
export function boxWorldUV(geo, w, h, d, tileMetres = 12) {
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !nrm || !uv) return geo;
  const inv = 1 / Math.max(1e-4, tileMetres);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    let u;
    let v;
    if (Math.abs(nx) > 0.5) {
      u = (nx > 0 ? -z + hd : z + hd) * inv;
      v = (y + hh) * inv;
    } else if (Math.abs(ny) > 0.5) {
      u = (x + hw) * inv;
      v = (ny > 0 ? -z + hd : z + hd) * inv;
    } else {
      u = (nz > 0 ? x + hw : -x + hw) * inv;
      v = (y + hh) * inv;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.setAttribute('uv1', uv.clone());
  return geo;
}

function tileBox(w, h, d, tileMetres = 12) {
  return boxWorldUV(new BoxGeometry(w, h, d), w, h, d, tileMetres);
}

// Repeat diffuser UV cleanly along the fixture length without stretching louvers.
function lightPanelBox(w, h, d, repeatsU = 1, repeatsV = 1) {
  const geo = new BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(nrm.getY(i)) > 0.5) {
      uv.setXY(i, uv.getX(i) * repeatsU, uv.getY(i) * repeatsV);
    } else {
      uv.setXY(i, uv.getX(i) * repeatsU * 0.5, uv.getY(i));
    }
  }
  uv.needsUpdate = true;
  geo.setAttribute('uv1', uv.clone());
  return geo;
}

// Build an indexed bilateral recessed trapezoidal armor wall inside the primary bay.
function buildBulkheadWallQuad(verts, tileMetres = 12) {
  const geo = new BufferGeometry();
  const [p0, p1, p2, p3] = verts;
  const positions = new Float32Array([
    p0[0], p0[1], p0[2],
    p1[0], p1[1], p1[2],
    p2[0], p2[1], p2[2],
    p3[0], p3[1], p3[2],
  ]);
  const e1 = new Vector3().fromArray(p1).sub(new Vector3().fromArray(p0));
  const e2 = new Vector3().fromArray(p3).sub(new Vector3().fromArray(p0));
  const n = new Vector3().crossVectors(e1, e2).normalize();
  const inv = 1 / tileMetres;
  const uvs = new Float32Array(8);
  const useX = Math.abs(n.z) > 0.5;
  for (let i = 0; i < 4; i++) {
    const p = verts[i];
    uvs[i * 2] = (useX ? p[0] : p[2]) * inv;
    uvs[i * 2 + 1] = p[1] * inv;
  }
  const normals = new Float32Array(12);
  for (let i = 0; i < 4; i++) {
    normals[i * 3] = n.x;
    normals[i * 3 + 1] = n.y;
    normals[i * 3 + 2] = n.z;
  }
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new BufferAttribute(uvs.slice(), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

// Bilateral V-pitched translucent mag-con containment field recessed just inside the hull lip.
function buildMagFieldGeometry() {
  const mf = FIXTURES.magField;
  const segX = 16;
  const segZ = 20;
  const cols = segX + 1;
  const rows = segZ + 1;
  const positions = new Float32Array(cols * rows * 3);
  const normals = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  for (let rz = 0; rz < rows; rz++) {
    const tz = rz / segZ;
    const z = mf.zFwd + (mf.zAft - mf.zFwd) * tz;
    for (let cx = 0; cx < cols; cx++) {
      const tx = cx / segX;
      const x = -mf.xHalf + mf.xHalf * 2 * tx;
      const y = bayLipY(x, z);
      const vi = rz * cols + cx;
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = z;
      const nx = x < 0 ? 0.194 : x > 0 ? -0.194 : 0;
      const ny = -0.979;
      const nz = -0.063;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      normals[vi * 3] = nx * invLen;
      normals[vi * 3 + 1] = ny * invLen;
      normals[vi * 3 + 2] = nz * invLen;
      uvs[vi * 2] = tx;
      uvs[vi * 2 + 1] = tz;
    }
  }
  for (let rz = 0; rz < segZ; rz++) {
    for (let cx = 0; cx < segX; cx++) {
      const a = rz * cols + cx;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function mat(name, opts) {
  return new MeshStandardMaterial({ name, envMapIntensity: 1, ...opts });
}

function addMesh(group, name, geo, material, pos = [0, 0, 0], rot = null) {
  const m = new Mesh(geo, material);
  m.name = name;
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function applyPbrMaps(material, { map, normalMap, armMap, normalScale = 1.15, emissiveMap = null }) {
  if (map) {
    material.map = map;
    material.color.setHex(0xffffff);
  }
  if (normalMap) {
    material.normalMap = normalMap;
    material.normalScale = new Vector2(normalScale, normalScale);
  }
  if (armMap) {
    material.aoMap = armMap;
    material.aoMapIntensity = 1.0;
    material.roughnessMap = armMap;
    material.metalnessMap = armMap;
    material.roughness = 1.0;
    material.metalness = 1.0;
  }
  if (emissiveMap) {
    material.emissiveMap = emissiveMap;
  }
  material.needsUpdate = true;
}

export function mountDestroyerFixtures(root, { loadTextures = true, level = detailLevel() } = {}) {
  if (!root?.isObject3D || root.getObjectByName(FIXTURES.name)) return null;
  const group = new Group();
  group.name = FIXTURES.name;

  // Calibrated Imperial durasteel PBR materials (rich fallback values until WebP maps bind).
  const bulkheadMat = mat('Hangar bulkhead', { color: 0x424a56, roughness: 0.62, metalness: 0.32 });
  const ribMat = mat('Hangar ribs', { color: 0x566170, roughness: 0.48, metalness: 0.56 });
  const bezelMat = mat('Tractor bezel', { color: 0x3b4452, roughness: 0.42, metalness: 0.62 });
  const housingMat = mat('Hangar fixture housing', { color: 0x1b212a, roughness: 0.58, metalness: 0.42 });

  // Clinical Imperial 6800 K louvered overhead light banks + ice-blue control galleries & beacons
  const warmBankMat = mat('Hangar warm bank', { color: 0xc8d4e2, emissive: 0xf2f7ff, emissiveIntensity: 3.15, roughness: 0.28, metalness: 0.24 });
  const blueGalleryMat = mat('Hangar gallery blue', { color: 0x182b3f, emissive: 0x74c6ff, emissiveIntensity: 2.35, roughness: 0.22, metalness: 0.15 });
  const aftDoorMat = mat('Hangar aft door', { color: 0x2a394b, emissive: 0x62b4f2, emissiveIntensity: 1.45, roughness: 0.42, metalness: 0.42 });
  const tractorMat = mat('Tractor emitter', { color: 0x162b3e, emissive: 0x76dcff, emissiveIntensity: 2.75, roughness: 0.14, metalness: 0.08 });
  const beaconAmberMat = mat('Launch rack amber beacon', { color: 0x3a2610, emissive: 0xffa838, emissiveIntensity: 2.2, roughness: 0.22, metalness: 0.1 });
  const beaconCyanMat = mat('Launch rack cyan beacon', { color: 0x102a3d, emissive: 0x5ad4ff, emissiveIntensity: 2.0, roughness: 0.22, metalness: 0.1 });

  // Translucent atmospheric mag-con field (pure alpha map, zero transmission, path-tracer safe).
  const magFieldMat = mat('Hangar mag-con field', {
    color: 0x74d4ff,
    emissive: 0x4cc4ff,
    emissiveIntensity: FIXTURES.magField.emissiveIntensity,
    transparent: true,
    opacity: FIXTURES.magField.opacity,
    blending: NormalBlending,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.22,
    metalness: 0,
  });

  // --- Primary Ventral Capture Bay ---
  const p = FIXTURES.primary;
  const pLen = p.zAft - p.zFwd;
  const pMidZ = (p.zFwd + p.zAft) * 0.5;
  addMesh(group, 'Primary hangar ceiling', tileBox(p.xHalf * 2, 1.4, pLen, 12), bulkheadMat, [0, p.ceilingY, pMidZ]);

  // Enclosed inner bulkhead armor walls (port, starboard, fore and aft blast surround).
  const lipFwdSide = bayLipY(79.0, p.zFwd + 0.8);
  const lipAftSide = bayLipY(79.0, p.zAft - 0.8);
  const lipFwdKeel = bayLipY(0, p.zFwd + 0.8);
  const lipAftKeel = bayLipY(0, p.zAft - 0.8);
  addMesh(group, 'Primary hangar wall port', buildBulkheadWallQuad([
    [-79.0, p.ceilingY, p.zFwd + 0.6],
    [-79.0, p.ceilingY, p.zAft - 0.6],
    [-79.0, lipAftSide, p.zAft - 0.6],
    [-79.0, lipFwdSide, p.zFwd + 0.6],
  ], 12), bulkheadMat);
  addMesh(group, 'Primary hangar wall stbd', buildBulkheadWallQuad([
    [79.0, p.ceilingY, p.zAft - 0.6],
    [79.0, p.ceilingY, p.zFwd + 0.6],
    [79.0, lipFwdSide, p.zFwd + 0.6],
    [79.0, lipAftSide, p.zAft - 0.6],
  ], 12), bulkheadMat);
  // Fore inner armor bulkhead (two sloped halves matching the belly V-keel, facing +Z into the bay).
  addMesh(group, 'Primary hangar wall fore port', buildBulkheadWallQuad([
    [-79.0, p.ceilingY, p.zFwd + 0.7],
    [-79.0, lipFwdSide, p.zFwd + 0.7],
    [0, lipFwdKeel, p.zFwd + 0.7],
    [0, p.ceilingY, p.zFwd + 0.7],
  ], 12), bulkheadMat);
  addMesh(group, 'Primary hangar wall fore stbd', buildBulkheadWallQuad([
    [0, p.ceilingY, p.zFwd + 0.7],
    [0, lipFwdKeel, p.zFwd + 0.7],
    [79.0, lipFwdSide, p.zFwd + 0.7],
    [79.0, p.ceilingY, p.zFwd + 0.7],
  ], 12), bulkheadMat);
  // Aft inner armor bulkhead surround (facing -Z into the bay).
  addMesh(group, 'Primary hangar wall aft port', buildBulkheadWallQuad([
    [0, p.ceilingY, p.zAft - 0.9],
    [0, lipAftKeel, p.zAft - 0.9],
    [-79.0, lipAftSide, p.zAft - 0.9],
    [-79.0, p.ceilingY, p.zAft - 0.9],
  ], 12), bulkheadMat);
  addMesh(group, 'Primary hangar wall aft stbd', buildBulkheadWallQuad([
    [79.0, p.ceilingY, p.zAft - 0.9],
    [79.0, lipAftSide, p.zAft - 0.9],
    [0, lipAftKeel, p.zAft - 0.9],
    [0, p.ceilingY, p.zAft - 0.9],
  ], 12), bulkheadMat);

  const warmStripGeo = lightPanelBox(130, 1.0, 4.4, 6, 1);
  const bezelCollarGeo = tileBox(132.4, 0.75, 5.8, 8);
  const ribBeamGeo = tileBox(154, 1.8, 3.2, 8);
  const ribFlangeGeo = tileBox(154, 0.55, 4.4, 8);
  for (const [i, zc] of p.lightZs.entries()) {
    addMesh(group, `Primary hangar light collar ${i}`, bezelCollarGeo, housingMat, [0, p.ceilingY - 0.75, zc]);
    addMesh(group, `Primary hangar warm rib ${i}`, warmStripGeo, warmBankMat, [0, p.ribY, zc]);
    addMesh(group, `Primary hangar beam ${i}`, ribBeamGeo, ribMat, [0, p.ceilingY - 1.1, zc + 12]);
    addMesh(group, `Primary hangar beam flange ${i}`, ribFlangeGeo, ribMat, [0, p.ceilingY - 2.1, zc + 12]);
  }
  const sideGalleryGeo = tileBox(2.4, 3.6, pLen - 24, 8);
  addMesh(group, 'Primary hangar gallery port', sideGalleryGeo, blueGalleryMat, [-p.galleryX, p.galleryY, pMidZ]);
  addMesh(group, 'Primary hangar gallery stbd', sideGalleryGeo, blueGalleryMat, [p.galleryX, p.galleryY, pMidZ]);
  addMesh(group, 'Primary hangar aft door', tileBox(58, 14, 1.8, 12), aftDoorMat, [0, -25.5, p.aftDoorZ]);
  const aftMullionGeo = tileBox(59, 0.85, 2.2, 8);
  addMesh(group, 'Primary hangar aft rib 0', aftMullionGeo, ribMat, [0, -22.2, p.aftDoorZ - 0.3]);
  addMesh(group, 'Primary hangar aft rib 1', aftMullionGeo, ribMat, [0, -28.8, p.aftDoorZ - 0.3]);
  const aftFrameSideGeo = tileBox(2.6, 16.5, 2.6, 8);
  addMesh(group, 'Primary hangar aft frame port', aftFrameSideGeo, ribMat, [-30.2, -25.5, p.aftDoorZ - 0.3]);
  addMesh(group, 'Primary hangar aft frame stbd', aftFrameSideGeo, ribMat, [30.2, -25.5, p.aftDoorZ - 0.3]);

  // --- Paired Overhead TIE Dorsal Launch Rack Tracks & Hydraulic Clamps ---
  const lr = FIXTURES.launchRack;
  const rackLen = lr.zAft - lr.zFwd;
  const rackMidZ = (lr.zFwd + lr.zAft) * 0.5;
  const rackH = lr.yTop - lr.yBot;
  const rackMidY = (lr.yTop + lr.yBot) * 0.5;
  const spineRailGeo = tileBox(1.4, 2.2, rackLen, 8);
  const trackFlangeGeo = tileBox(2.1, 0.75, rackLen, 8);
  const columnGeo = tileBox(1.5, rackH, 2.2, 8);
  const clampArmGeo = tileBox(2.2, 1.25, 1.6, 6);
  const clampShoeGeo = tileBox(0.95, 2.0, 2.2, 6);
  const beaconStripGeo = new BoxGeometry(0.28, 0.38, rackLen - 4);
  const clampMarkerGeo = new BoxGeometry(0.32, 0.42, 1.8);
  const bridgeGirderGeo = tileBox(lr.railX * 2 + 1.8, 2.0, 2.4, 8);

  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'port' : 'stbd';
    const rx = side * lr.railX;
    // Longitudinal triple-tier launch track rails (rib 2K PBR).
    addMesh(group, `Launch rack rail upper ${tag}`, spineRailGeo, ribMat, [rx, -25.5, rackMidZ]);
    addMesh(group, `Launch rack rail mid ${tag}`, spineRailGeo, ribMat, [rx, -35.8, rackMidZ]);
    addMesh(group, `Launch rack rail lower ${tag}`, spineRailGeo, ribMat, [rx, lr.yBot + 1.1, rackMidZ]);
    addMesh(group, `Launch rack flange ${tag}`, trackFlangeGeo, ribMat, [rx, lr.yBot, rackMidZ]);
    // Alignment guide beacon strip facing inboard along the lower launch shaft rail.
    addMesh(group, `Launch rack guide strip ${tag}`, beaconStripGeo, beaconCyanMat, [rx - side * 0.92, lr.yBot + 0.9, rackMidZ]);

    // Vertical structural columns anchoring the rack up into the ceiling ribs.
    for (const [ci, cz] of lr.clampZs.entries()) {
      addMesh(group, `Launch rack column ${tag} ${ci}`, columnGeo, ribMat, [rx + side * 0.35, rackMidY, cz]);
      // Retractable hydraulic docking clamp arms & amber lock marker.
      addMesh(group, `Launch rack clamp arm ${tag} ${ci}`, clampArmGeo, ribMat, [rx - side * 1.1, lr.yBot + 1.6, cz]);
      addMesh(group, `Launch rack clamp shoe ${tag} ${ci}`, clampShoeGeo, bezelMat, [rx - side * 2.05, lr.yBot + 1.1, cz]);
      addMesh(group, `Launch rack beacon ${tag} ${ci}`, clampMarkerGeo, beaconAmberMat, [rx - side * 2.45, lr.yBot + 1.1, cz]);
    }
  }
  // Overhead gantry cross-bridges spanning between port and starboard launch tracks.
  for (const [bi, bz] of lr.bridgeZs.entries()) {
    addMesh(group, `Launch rack cross bridge ${bi}`, bridgeGirderGeo, ribMat, [0, -21.2, bz]);
  }
  // Central dorsal release yoke housing centred directly above MOUTH (0, -24.8, -172).
  addMesh(group, 'Launch rack dorsal yoke', tileBox(6.8, 3.8, 5.2, 6), ribMat, [0, -23.8, -172]);
  addMesh(group, 'Launch rack yoke collar', tileBox(3.4, 2.8, 3.8, 6), bezelMat, [0, -26.4, -172]);

  // --- Recessed Ventral Bay Lip Coaming & Perimeter Gantry Catwalks ---
  const lipSlopeLen = pLen - 1.6;
  const lipPitch = Math.atan2(lipAftSide - lipFwdSide, lipSlopeLen);
  const lipCoamGeo = tileBox(2.8, 2.2, Math.hypot(lipSlopeLen, lipAftSide - lipFwdSide), 8);
  const lipMidY = (lipFwdSide + lipAftSide) * 0.5 + 1.1;
  addMesh(group, 'Bay lip coaming port', lipCoamGeo, ribMat, [-77.8, lipMidY, pMidZ], [-lipPitch, 0, 0]);
  addMesh(group, 'Bay lip coaming stbd', lipCoamGeo, ribMat, [77.8, lipMidY, pMidZ], [-lipPitch, 0, 0]);

  const halfSpan = 78.6;
  const halfRise = lipFwdSide - lipFwdKeel;
  const lipRoll = Math.atan2(halfRise, halfSpan);
  const crossLipGeo = tileBox(Math.hypot(halfSpan, halfRise), 2.4, 2.6, 8);
  addMesh(group, 'Bay lip coaming fore port', crossLipGeo, ribMat, [-halfSpan * 0.5, (lipFwdKeel + lipFwdSide) * 0.5 + 1.2, p.zFwd + 1.8], [0, 0, -lipRoll]);
  addMesh(group, 'Bay lip coaming fore stbd', crossLipGeo, ribMat, [halfSpan * 0.5, (lipFwdKeel + lipFwdSide) * 0.5 + 1.2, p.zFwd + 1.8], [0, 0, lipRoll]);
  addMesh(group, 'Bay lip coaming aft port', crossLipGeo, ribMat, [-halfSpan * 0.5, (lipAftKeel + lipAftSide) * 0.5 + 1.2, p.zAft - 2.0], [0, 0, -lipRoll]);
  addMesh(group, 'Bay lip coaming aft stbd', crossLipGeo, ribMat, [halfSpan * 0.5, (lipAftKeel + lipAftSide) * 0.5 + 1.2, p.zAft - 2.0], [0, 0, lipRoll]);

  const cw = FIXTURES.catwalk;
  const cwDeckGeo = tileBox(cw.width, 0.85, pLen - 16, 8);
  const cwRailGeo = tileBox(0.32, 0.28, pLen - 16, 8);
  const cwKickGeo = tileBox(0.36, 0.6, pLen - 16, 8);
  const cwBracketGeo = tileBox(3.6, 1.4, 1.2, 6);
  const cwPostGeo = tileBox(0.28, 1.3, 0.28, 4);
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'port' : 'stbd';
    const cx = side * cw.x;
    addMesh(group, `Bay gantry catwalk ${tag}`, cwDeckGeo, bulkheadMat, [cx, cw.y, pMidZ]);
    addMesh(group, `Bay gantry rail ${tag}`, cwRailGeo, ribMat, [cx - side * (cw.width * 0.45), cw.y + 1.45, pMidZ]);
    addMesh(group, `Bay gantry kickplate ${tag}`, cwKickGeo, ribMat, [cx - side * (cw.width * 0.45), cw.y + 0.65, pMidZ]);
    for (const [ki, kz] of cw.bracketZs.entries()) {
      addMesh(group, `Bay gantry bracket ${tag} ${ki}`, cwBracketGeo, ribMat, [cx + side * 0.9, cw.y - 1.05, kz]);
      addMesh(group, `Bay gantry post ${tag} ${ki}`, cwPostGeo, ribMat, [cx - side * (cw.width * 0.45), cw.y + 0.95, kz]);
    }
  }

  // --- Translucent Atmospheric Mag-Con Containment Field ---
  const magField = new Mesh(buildMagFieldGeometry(), magFieldMat);
  magField.name = FIXTURES.magField.name;
  // Keep dressed destroyer shadow defaults; scene renderers apply shadowRoles(o.material),
  // which disables shadow casting on transparent materials so the field never blacks out the bay.
  magField.castShadow = true;
  magField.receiveShadow = true;
  magField.renderOrder = 4;
  magField.userData = {
    magField: true,
    baseOpacity: FIXTURES.magField.opacity,
    baseEmissive: FIXTURES.magField.emissiveIntensity,
  };
  group.add(magField);
  group.userData.magFieldMesh = magField;

  // --- Secondary Ventral Hangar Bay ---
  const s = FIXTURES.secondary;
  const sLen = s.zAft - s.zFwd;
  const sMidZ = (s.zFwd + s.zAft) * 0.5;
  addMesh(group, 'Secondary hangar ceiling', tileBox(s.xHalf * 2, 1.2, sLen, 12), bulkheadMat, [0, s.ceilingY, sMidZ]);
  const sStripGeo = lightPanelBox(44, 1.0, 2.8, 2, 1);
  const sCollarGeo = tileBox(46, 0.7, 3.8, 8);
  for (const [i, zc] of s.lightZs.entries()) {
    addMesh(group, `Secondary hangar light collar ${i}`, sCollarGeo, housingMat, [0, s.ceilingY - 0.7, zc]);
    addMesh(group, `Secondary hangar warm rib ${i}`, sStripGeo, warmBankMat, [0, s.ribY, zc]);
  }
  const sSideGeo = tileBox(1.6, 2.6, sLen - 8, 8);
  addMesh(group, 'Secondary hangar gallery port', sSideGeo, blueGalleryMat, [-s.galleryX, s.galleryY, sMidZ]);
  addMesh(group, 'Secondary hangar gallery stbd', sSideGeo, blueGalleryMat, [s.galleryX, s.galleryY, sMidZ]);

  // --- Twin Tractor-Beam Emitter Eyes (flush on belly slope, Cycles-smooth curvature) ---
  const bezelGeo = smoothCreaseNormals(new CylinderGeometry(5.6, 6.2, 1.4, 32), 48);
  const lensGeo = smoothCreaseNormals(new CylinderGeometry(3.8, 3.8, 0.9, 32), 48);
  const nrm = new Vector3();
  for (const t of FIXTURES.tractors) {
    nrm.fromArray(t.normal).normalize();
    const housing = new Group();
    housing.name = `Tractor housing ${t.id}`;
    housing.position.fromArray(t.at);
    housing.quaternion.setFromUnitVectors(UP, nrm);
    const bezel = new Mesh(bezelGeo, bezelMat);
    bezel.name = `Tractor bezel ${t.id}`;
    bezel.position.y = 0.25;
    bezel.castShadow = true;
    bezel.receiveShadow = true;
    const lens = new Mesh(lensGeo, tractorMat);
    lens.name = `Tractor eye ${t.id}`;
    lens.position.y = 0.65;
    lens.castShadow = true;
    lens.receiveShadow = true;
    housing.add(bezel, lens);
    group.add(housing);
  }

  root.add(group);

  // Asynchronously attach native 2K/1K PBR WebP textures when running in a browser.
  if (loadTextures) {
    const texPromise = loadBayTextures({ level }).then((maps) => {
      if (!maps) return null;
      applyPbrMaps(bulkheadMat, {
        map: maps.bulkheadColor,
        normalMap: maps.bulkheadNormal,
        armMap: maps.bulkheadArm,
        normalScale: 1.18,
      });
      applyPbrMaps(ribMat, {
        map: maps.ribColor,
        normalMap: maps.ribNormal,
        armMap: maps.ribArm,
        normalScale: 1.24,
      });
      applyPbrMaps(bezelMat, {
        map: maps.ribColor,
        normalMap: maps.ribNormal,
        armMap: maps.ribArm,
        normalScale: 0.95,
      });
      applyPbrMaps(aftDoorMat, {
        map: maps.bulkheadColor,
        normalMap: maps.bulkheadNormal,
        armMap: maps.bulkheadArm,
        normalScale: 1.1,
      });
      // Louvered overhead fluorescent grilles (no flat white glowing rectangles).
      warmBankMat.map = maps.lightColor;
      warmBankMat.emissiveMap = maps.lightEmissive;
      warmBankMat.color.setHex(0xffffff);
      warmBankMat.needsUpdate = true;

      // Translucent atmospheric containment mag-con field map (zero transmission).
      magFieldMat.map = maps.magField;
      magFieldMat.emissiveMap = maps.magField;
      magFieldMat.color.setHex(0xffffff);
      magFieldMat.needsUpdate = true;

      applyAnisotropy(group, 16);
      group.userData.bayTextureTier = maps.tier;
      return maps;
    });
    group.userData.texturesReady = texPromise;
  }

  return group;
}

// Seated interior illumination fixtures for the Imperial II Star Destroyer:
//   - Primary ventral capture bay (x=[-80,80], z=[-202,-17], ceiling ledge y=-14):
//     matte structural ceiling plate, 7 warm-white ribbed ceiling light banks,
//     7 cross-beam structural ribs, 2 cool-blue side control-gallery strips,
//     and an aft docking bulkhead aperture glow.
//   - Secondary ventral hangar bay (x=[-28,28], z=[-393,-356], ceiling ledge y=-14):
//     matte structural ceiling plate, 3 warm-white recessed ceiling rib light banks,
//     and 2 cool-blue rim strips.
//   - Twin tractor-beam emitter eyes flanking forward of the primary bay,
//     aligned to the raycast belly surface normals of star-destroyer.glb.
//
// Pure Three.js (no GLSL, no extra PointLights, no change to Hull vertex/index
// buffers so destroyerAO.bin's signature stays valid).
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);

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
  tractors: Object.freeze([
    Object.freeze({ id: 'port', at: Object.freeze([-65, -45.14, -230]), normal: Object.freeze([-0.19, -0.98, -0.066]) }),
    Object.freeze({ id: 'starboard', at: Object.freeze([65, -45.19, -230]), normal: Object.freeze([0.19, -0.979, -0.067]) }),
  ]),
});

function mat(name, opts) {
  return new MeshStandardMaterial({ name, envMapIntensity: 1, ...opts });
}

function addMesh(group, name, geo, material, pos) {
  const m = new Mesh(geo, material);
  m.name = name;
  m.position.set(pos[0], pos[1], pos[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

export function mountDestroyerFixtures(root) {
  if (!root?.isObject3D || root.getObjectByName(FIXTURES.name)) return null;
  const group = new Group();
  group.name = FIXTURES.name;

  // Matte recessed steel framing + ceiling bulkheads (crisp 47b filmic contrast, dielectric paint)
  const bulkheadMat = mat('Hangar bulkhead', { color: 0x242b36, roughness: 0.66, metalness: 0.05 });
  const ribMat = mat('Hangar ribs', { color: 0x525d6c, roughness: 0.54, metalness: 0.05 });
  const bezelMat = mat('Tractor bezel', { color: 0x303845, roughness: 0.48, metalness: 0.22 });

  // Clinical Imperial 6800 K cool-white overhead light banks + crisp ice-blue control galleries & tractor eyes
  const warmBankMat = mat('Hangar warm bank', { color: 0x363d48, emissive: 0xf2f7ff, emissiveIntensity: 2.65, roughness: 0.22, metalness: 0 });
  const blueGalleryMat = mat('Hangar gallery blue', { color: 0x162638, emissive: 0x7cc8ff, emissiveIntensity: 2.25, roughness: 0.22, metalness: 0 });
  const aftDoorMat = mat('Hangar aft door', { color: 0x1d2f44, emissive: 0xa8dcff, emissiveIntensity: 2.4, roughness: 0.24, metalness: 0 });
  const tractorMat = mat('Tractor emitter', { color: 0x122638, emissive: 0x74d8ff, emissiveIntensity: 2.65, roughness: 0.16, metalness: 0 });

  // --- Primary Ventral Capture Bay ---
  const p = FIXTURES.primary;
  const pLen = p.zAft - p.zFwd;
  const pMidZ = (p.zFwd + p.zAft) * 0.5;
  addMesh(group, 'Primary hangar ceiling', new BoxGeometry(p.xHalf * 2, 1.4, pLen), bulkheadMat, [0, p.ceilingY, pMidZ]);

  const warmStripGeo = new BoxGeometry(130, 1.0, 4.4);
  const ribBeamGeo = new BoxGeometry(154, 1.8, 3.2);
  for (const [i, zc] of p.lightZs.entries()) {
    addMesh(group, `Primary hangar warm rib ${i}`, warmStripGeo, warmBankMat, [0, p.ribY, zc]);
    addMesh(group, `Primary hangar beam ${i}`, ribBeamGeo, ribMat, [0, p.ceilingY - 1.1, zc + 12]);
  }
  const sideGalleryGeo = new BoxGeometry(2.4, 3.6, pLen - 24);
  addMesh(group, 'Primary hangar gallery port', sideGalleryGeo, blueGalleryMat, [-p.galleryX, p.galleryY, pMidZ]);
  addMesh(group, 'Primary hangar gallery stbd', sideGalleryGeo, blueGalleryMat, [p.galleryX, p.galleryY, pMidZ]);
  addMesh(group, 'Primary hangar aft door', new BoxGeometry(58, 14, 1.8), aftDoorMat, [0, -25.5, p.aftDoorZ]);
  const aftMullionGeo = new BoxGeometry(59, 0.85, 2.2);
  addMesh(group, 'Primary hangar aft rib 0', aftMullionGeo, ribMat, [0, -22.2, p.aftDoorZ - 0.3]);
  addMesh(group, 'Primary hangar aft rib 1', aftMullionGeo, ribMat, [0, -28.8, p.aftDoorZ - 0.3]);

  // --- Secondary Ventral Hangar Bay ---
  const s = FIXTURES.secondary;
  const sLen = s.zAft - s.zFwd;
  const sMidZ = (s.zFwd + s.zAft) * 0.5;
  addMesh(group, 'Secondary hangar ceiling', new BoxGeometry(s.xHalf * 2, 1.2, sLen), bulkheadMat, [0, s.ceilingY, sMidZ]);
  const sStripGeo = new BoxGeometry(44, 1.0, 2.8);
  for (const [i, zc] of s.lightZs.entries()) {
    addMesh(group, `Secondary hangar warm rib ${i}`, sStripGeo, warmBankMat, [0, s.ribY, zc]);
  }
  const sSideGeo = new BoxGeometry(1.6, 2.6, sLen - 8);
  addMesh(group, 'Secondary hangar gallery port', sSideGeo, blueGalleryMat, [-s.galleryX, s.galleryY, sMidZ]);
  addMesh(group, 'Secondary hangar gallery stbd', sSideGeo, blueGalleryMat, [s.galleryX, s.galleryY, sMidZ]);

  // --- Twin Tractor-Beam Emitter Eyes (flush on belly slope) ---
  const bezelGeo = new CylinderGeometry(5.6, 6.2, 1.4, 24);
  const lensGeo = new CylinderGeometry(3.8, 3.8, 0.9, 24);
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
  return group;
}

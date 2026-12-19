// The two capital kits' material names are those of scripts/lib/bf2017-space.mjs.
// The Venator’s ‘red’ part already traces the hangar doors and the port and
// starboard stripes. The file lost their pigment. Tint that part alone and
// let hullPlates supply the missing relief, metal and paint texture.
import * as THREE from 'three';
import { banksLoaded, findBank, makeBank } from './bankHook';

const ARMOUR = /^M_VenatorStarDestroyer_(Hull|ControlTower)_01(_lods)?$/;
const MC80 = /^MC_80_Met(_lods)?$/;
const DRIVE = /^M_(VenatorStarDestroyer|MC80)_Engine_(?:Module_)?(\d+)(?:_lods)?$/;
const CRIMSON = 0xb33d38;

// Centre of each bell's mouth, measured radius of the light and depth to the
// end of its recess. Metres in the kit's frame after its ‘nose’ node turns it.
// The Venator's outer pair are further forward than the inner two.
const BELLS = {
  venator: {
    '01': [[-57.3, -22.9, -559, 20, 40], [57.8, -22.9, -559, 20, 40], [-118.3, -8.2, -460, 20, 40], [120.1, -8.2, -460, 20, 40]],
    '02': [[-44.2, 28.9, -466, 8.1, 19], [45.1, 28.9, -466, 8.1, 19], [-20.2, -16.6, -426, 6, 18], [22.4, -16.8, -427, 6, 18], [-97.1, 32, -376, 4.1, 11], [100.4, 32, -371, 4.1, 11]],
  },
  moncal: {
    '01': [[4.2, -6.8, -445, 13, 53]],
    '02': [[-25.3, -30, -378, 15, 50], [34.8, -30, -378, 15, 50]],
    '03': [[-64.7, -48.7, -352, 7.6, 27], [65.5, -49, -352, 7.6, 27]],
    '04': [[-60.3, -24.2, -326, 8.7, 31], [60.8, -24.2, -326, 8.7, 31], [-86.7, -18.1, -314, 8.7, 31], [85.9, -17.9, -314, 8.7, 31]],
  },
};

// A kit's bells as the engines' bank takes them (./engineBank.js): each mouth's middle, its exhaust leaving
// aft (−z here), its radius, and its recess's depth in radii.
export const capitalNozzles = (kind) => Object.values(BELLS[kind] ?? {}).flatMap((bells) => bells.map(([x, y, z, r, depth]) => ({ at: [x, y, z], aft: [0, 0, -1], r, depth: depth / r })));

// A hot centre falling to blue at the rim. Black at the border, so even
// the faces outside the aperture use the same physical material and draw.
function ionLight() {
  const side = 128;
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const r = Math.hypot(x - 63.5, y - 63.5) / 63;
      const core = Math.max(0, 1 - r * r);
      data.set([170 * core ** 4, 225 * core ** 2, 255 * core, 255], 4 * (y * side + x));
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array(data.buffer), side, side);
  tex.channel = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// A vertex on the rim or hangar edge belongs to faces either side. Give
// each triangle its own vertices, leaving the cache and its UVs intact.
function faces(mesh, visit) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = g.attributes.position;
  const face = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const centre = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    centre.setScalar(0);
    for (let j = 0; j < 3; j++) centre.add(face[j].fromBufferAttribute(pos, i + j).applyMatrix4(mesh.matrixWorld));
    visit(i, centre.divideScalar(3), face, g);
  }
  mesh.geometry = g;
}

// Project from aft into the nozzle recess. Choose a single aperture per
// face so the light never smears across the metal between two rims.
function project(mesh, bells) {
  const geometry = mesh.geometry;
  const count = geometry.index?.count ?? geometry.attributes.position.count;
  const uv = new THREE.BufferAttribute(new Float32Array(2 * count), 2);
  faces(mesh, (i, p, face) => {
    for (const [x, y, z, r, depth] of bells) {
      if (p.z < z - 2 || p.z > z + depth || Math.hypot(p.x - x, p.y - y) > 1.25 * r) continue;
      for (let j = 0; j < 3; j++) uv.setXY(i + j, 0.5 + (face[j].x - x) / (2 * r), 0.5 + (face[j].y - y) / (2 * r));
      break;
    }
  });
  mesh.geometry.setAttribute('uv2', uv);
}

// The one-piece, distant mesh has lost the material split. Follow the
// taper of the hangar doors through the remaining dorsal triangles.
function farStripe(mesh) {
  if (!mesh.geometry.attributes.color) return;
  const red = new THREE.Color(CRIMSON);
  faces(mesh, (i, p, face, g) => {
    if (p.z <= 24 || p.y <= 14 || Math.abs(p.x) > 44 - 0.043 * p.z) return;
    const colour = g.attributes.color;
    for (let j = i; j < i + 3; j++) colour.setXYZ(j, colour.getX(j) * red.r, colour.getY(j) * red.g, colour.getZ(j) * red.b);
  });
}

export function paintCapital(root, kind) {
  if (kind !== 'moncal' && kind !== 'venator') return root;
  root.updateMatrixWorld(true);
  const banked = banksLoaded();
  let ion;
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material?.isMeshStandardMaterial) return;
    const m = mesh.material;
    const name = m.name;
    // (a material the capital restore baked, its maps and its glow the truth: only the drives keep their flag, so the bank still mounts)
    if (m.userData.capitalRestore) { if (DRIVE.test(name) || /^M_MC80_Engine_Skirt_/.test(name)) m.userData.hull = true; return; }
    if (kind === 'venator' && name === 'venator-lod') return farStripe(mesh);
    if (kind === 'venator' && (name === 'red' || ARMOUR.test(name))) {
      m.userData.plate = true;
      m.color.setHex(name === 'red' ? CRIMSON : 0xe6e2dc);
      m.metalness = name === 'red' ? 0.4 : 0.68;
      m.roughness = 0.73;
    }
    if (kind === 'moncal' && MC80.test(name)) {
      // Keep the cruiser’s panel breakup, cool its amber cast towards steel.
      m.userData.plate = true;
      if (m.map) m.color.setHex(0xabc6ff);
      m.metalness = 0.52;
      m.roughness = 0.75;
    }
    if (kind === 'moncal' && /^MC_80_light_Met(_lods)?$/.test(name)) m.emissive.setHex(0xa8d4ed);

    // “Engine” names entire casings here. A generic glow would light up
    // the hull plating and flatten the shadow of every pipe across it.
    const drive = DRIVE.exec(name);
    if (!drive && !/^M_MC80_Engine_Skirt_/.test(name)) return;
    m.userData.hull = true;
    if (banked) return;
    // (where no bank is loaded, a scene on the node renderer: the round picture projected into each bell, as before)
    if (m.emissiveMap && m.emissiveMap !== ion) return;
    const bells = drive && BELLS[kind][drive[2]];
    if (!bells || mesh.geometry.attributes.uv2) return;
    project(mesh, bells);
    m.emissive.setHex(0xffffff);
    m.emissiveMap = ion ??= ionLight();
    m.emissiveIntensity = 4.5;
  });
  // The bells' light is the engines' bank's, on the casings' own faces down each recess: a glow from throat to
  // lip and a light a nozzle (till 2026-12-15 the round picture above, at 4.5 times white, everywhere).
  if (banked && !findBank(root)) makeBank(root, { kind, nozzles: capitalNozzles(kind) });
  return root;
}

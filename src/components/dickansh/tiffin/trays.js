// A wooden tray for the worktop: rounded corners, a raised lip all round,
// what's set on it standing `lift` up. Under each row of a station's tools
// (./worktop.js) and as your tray, where what's finished goes (./worksets.js).
//
// woodTray({ w, d, lift = 0.008, wood, lip = 0.014 }) → { group, dispose() }:
//   w across (x), d deep (z), on y = 0, its middle at the group's origin.

import * as THREE from 'three';

const LIP = 0x7a4a26;

// a rounded rectangle, as a path, (x, z) its middle
function round(x, z, hw, hd, r) {
  const p = new THREE.Path();
  p.moveTo(x - hw + r, z - hd);
  p.lineTo(x + hw - r, z - hd);
  p.quadraticCurveTo(x + hw, z - hd, x + hw, z - hd + r);
  p.lineTo(x + hw, z + hd - r);
  p.quadraticCurveTo(x + hw, z + hd, x + hw - r, z + hd);
  p.lineTo(x - hw + r, z + hd);
  p.quadraticCurveTo(x - hw, z + hd, x - hw, z + hd - r);
  p.lineTo(x - hw, z - hd + r);
  p.quadraticCurveTo(x - hw, z - hd, x - hw + r, z - hd);
  return p;
}

export function woodTray({ w, d, lift = 0.008, wood = 0xa06a3a, lip = 0.014 }) {
  const outline = () => new THREE.Shape(round(0, 0, w / 2, d / 2, 0.025).getPoints(6));
  // (a shape drawn in x, y, laid flat: its y along z, extruded up from y = 0)
  const flatUp = (geo, depth) => geo.rotateX(Math.PI / 2).translate(0, depth, 0);
  const baseGeo = flatUp(new THREE.ExtrudeGeometry(outline(), { depth: lift, bevelEnabled: false }), lift);
  const ring = outline();
  ring.holes.push(new THREE.Path(round(0, 0, w / 2 - 0.01, d / 2 - 0.01, 0.017).getPoints(6).reverse()));
  const rimGeo = flatUp(new THREE.ExtrudeGeometry(ring, { depth: lip, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), lift + lip);
  const baseMat = new THREE.MeshStandardMaterial({ color: wood, roughness: 0.75 });
  const rimMat = new THREE.MeshStandardMaterial({ color: LIP, roughness: 0.6 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  base.receiveShadow = rim.castShadow = rim.receiveShadow = true;
  const group = new THREE.Group();
  group.add(base, rim);
  return {
    group,
    dispose() {
      for (const x of [baseGeo, rimGeo, baseMat, rimMat]) x.dispose();
    },
  };
}

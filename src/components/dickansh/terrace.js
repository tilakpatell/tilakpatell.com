// A terrace: a small island of the same black stone and gold as the big one,
// hung in the void below its rim, for a place that isn't an exhibit (the
// towel area, the picture hall). And the few shapes those places share.
//
// buildTerrace({ radius, kit, keep }) → a Group, its floor at y = 0
// tint(geometry, colour) → the geometry, every corner that colour (for one
//   merged mesh of many colours)
// bulbFrame({ w, h, y, z, count, keep }) → { mesh, chase(t, rate, lit) }: the
//   bulbs round a signboard, and the run of light going round them
// place(group, { angle, out, y, flip, face }) → the group set on the circle
//   round the island, its front (+z) along the circle (or turned to `face`)
// worldPose(group, target, camera) → a camera stop, from the group's own space

import * as THREE from 'three';

export function tint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

export function buildTerrace({ radius, kit, keep }) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(keep(new THREE.CylinderGeometry(radius, radius, 0.5, 72)), [kit.stone, kit.floor, kit.gold]);
  top.position.y = -0.25;
  g.add(top);
  const lip = new THREE.Mesh(keep(new THREE.TorusGeometry(radius, 0.16, 10, 96)), kit.gold);
  lip.rotation.x = Math.PI / 2;
  g.add(lip);
  // the rock under it, rough, down to a point
  const depth = radius * 1.3;
  const rockGeo = keep(new THREE.ConeGeometry(radius, depth, 40, 8, true));
  const pos = rockGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.y + depth / 2) / depth;
    const n = Math.sin(v.x * 1.3 + v.y * 0.6) * Math.cos(v.z * 1.1 - v.y * 0.8) + Math.sin(v.y * 2.3 + v.x) * 0.4;
    const s = 1 + n * 0.1 * (1 - t * 0.6);
    pos.setXYZ(i, v.x * s, v.y, v.z * s);
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, kit.rock);
  rock.rotation.x = Math.PI;
  rock.position.y = -0.5 - depth / 2;
  g.add(rock);
  return g;
}

// bulbs round a board w by h, its middle at (0, y, z): `lit(n)` says which
// are on as the count n goes round
export function bulbFrame({ w, h, y, z, count, radius = 0.09, keep }) {
  const mesh = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(radius, 10, 8)), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), count);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    let d = (i / count) * 2 * (w + h);
    let px;
    let py;
    if (d < w) [px, py] = [-w / 2 + d, h / 2];
    else if ((d -= w) < h) [px, py] = [w / 2, h / 2 - d];
    else if ((d -= h) < w) [px, py] = [w / 2 - d, -h / 2];
    else [px, py] = [-w / 2, -h / 2 + (d - w)];
    mesh.setMatrixAt(i, m4.makeTranslation(px, y + py, z));
    mesh.setColorAt(i, col.set(0xffc060));
  }
  return {
    mesh,
    chase(t, rate, lit) {
      const n = Math.floor(t * rate);
      for (let i = 0; i < count; i++) {
        const on = lit(i + n);
        mesh.setColorAt(i, col.setRGB(on ? 2.6 : 0.48, on ? 1.7 : 0.21, on ? 0.6 : 0.05));
      }
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

export function place(group, { angle, out, y, flip = false, face = null }) {
  group.position.set(Math.cos(angle) * out, y, Math.sin(angle) * out);
  group.rotation.y = face ?? (flip ? Math.PI - angle : -angle);
  group.updateMatrixWorld(true);
  return group;
}

export function worldPose(group, target, camera) {
  group.updateMatrixWorld(true);
  return { target: group.localToWorld(new THREE.Vector3(...target)), camera: group.localToWorld(new THREE.Vector3(...camera)) };
}

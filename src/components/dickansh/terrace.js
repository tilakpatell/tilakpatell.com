// A terrace: a small island of the same black stone and gold as the big one,
// hung in the void below its rim, for a place that isn't an exhibit (the
// towel area, the picture hall). And the few shapes those places share.
//
// buildTerrace({ radius, kit, keep, floor? }) → a Group, its floor at y = 0
//   (`floor`: { material, metres, shade?(x, z) }, a floor of the place's own
//   in place of the island's stone: its picture a tile `metres` a side, and
//   each corner lightened or darkened where feet have worn it)
// floorDisc({ radius, metres, shade, step, around }) → that floor's geometry
// tint(geometry, colour) → the geometry, every corner that colour (for one
//   merged mesh of many colours)
// bulbFrame({ w, h, y, z, count, keep }) → { mesh, chase(t, rate, lit) }: the
//   bulbs round a signboard, and the run of light going round them
// edgeRail({ radius, doors, posts, clear }) → geometries (for a merged brass
//   mesh): posts and a rope round a floor's edge, where a walker is turned
//   back, open at each door ({ angle, half }, radians about the middle)
// place(group, { angle, out, y, flip, face }) → the group set on the circle
//   round the island, its front (+z) along the circle (or turned to `face`)
// worldPose(group, target, camera) → a camera stop, from the group's own space
// contactShade(spots, keep, y?) → an InstancedMesh, one draw: the floor
//   darkened softly under and round what stands on it (`spots`: [x, z,
//   across, along, turn, how dark], in the place's own space)
// solidShade(solids, k) → those spots for a walk's solids (./walk.js's box
//   and round): what a walker goes round is what stands on the floor
// standModel(url, { height, at, turn, tint, keep, renderer }) → a promise of
//   a Group holding a CC0 model (its base's middle at its origin, as
//   scripts/dickansh-terrace-models.mjs leaves them) scaled to `height`, stood
//   at `at` and turned `turn`, its materials its own and multiplied by
//   `tint`; null if it couldn't be had
// nearOnly(far) → a Group for a place's small things: drawn while the camera
//   is within `far` metres of the place's middle, left out beyond

import * as THREE from 'three';
import { loadGltf } from '../../lib/three/gltf';
import { discTexture } from './textures';

export function tint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// a floor as rings of corners, so wear can be coloured into it corner by
// corner; its UVs are its own metres over the tile's
export function floorDisc({ radius, metres = 1, shade = null, step = 0.55, around = 96 }) {
  const rings = Math.max(2, Math.round(radius / step));
  const pos = [0, 0, 0];
  const uv = [0, 0];
  const first = shade ? shade(0, 0) : [1, 1, 1];
  const col = [...first];
  const idx = [];
  for (let j = 1; j <= rings; j++)
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * radius * (j / rings), Math.sin(a) * radius * (j / rings)];
      pos.push(x, 0, z);
      uv.push(x / metres, z / metres);
      col.push(...(shade ? shade(x, z) : [1, 1, 1]));
    }
  const at = (j, i) => 1 + (j - 1) * around + (i % around);
  for (let i = 0; i < around; i++) idx.push(0, at(1, i + 1), at(1, i));
  for (let j = 1; j < rings; j++) for (let i = 0; i < around; i++) idx.push(at(j, i), at(j, i + 1), at(j + 1, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildTerrace({ radius, kit, keep, floor = null }) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(keep(new THREE.CylinderGeometry(radius, radius, 0.5, 72, 1, Boolean(floor))), floor ? kit.stone : [kit.stone, kit.floor, kit.gold]);
  top.position.y = -0.25;
  g.add(top);
  if (floor) {
    const laid = new THREE.Mesh(keep(floorDisc({ radius, ...floor })), floor.material);
    g.add(laid);
  }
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
  let last = null;
  return {
    mesh,
    // (run every frame on the island: the bulbs only change as the count
    // steps, a few times a second, and then go straight into the colours'
    // array, so a frame between makes nothing for the collector)
    chase(t, rate, lit) {
      const n = Math.floor(t * rate);
      if (n === last) return;
      last = n;
      const a = mesh.instanceColor.array;
      for (let i = 0; i < count; i++) {
        const on = lit(i + n);
        a[i * 3] = on ? 2.6 : 0.48;
        a[i * 3 + 1] = on ? 1.7 : 0.21;
        a[i * 3 + 2] = on ? 0.6 : 0.05;
      }
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

// a walker is stopped at a floor's edge (./walk.js): this is the edge, seen.
// `clear(x, z)` says where a post would stand in something (left out there)
export function edgeRail({ radius, doors = [], posts = 28, clear = null }) {
  const out = [];
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const open = (a) => doors.some((d) => Math.abs(wrap(a - d.angle)) < d.half);
  for (let i = 0; i < posts; i++) {
    const a = ((i + 0.5) / posts) * Math.PI * 2;
    const [px, pz] = [Math.cos(a) * radius, Math.sin(a) * radius];
    if (open(a) || clear?.(px, pz)) continue;
    out.push(new THREE.CylinderGeometry(0.035, 0.05, 0.95, 8).translate(px, 0.475, pz), new THREE.SphereGeometry(0.07, 10, 8).translate(px, 0.98, pz));
  }
  // the rope: one run from each door round to the next, a post at each end of it
  const gaps = doors.length ? [...doors].sort((a, b) => wrap(a.angle) - wrap(b.angle)) : [{ angle: 0, half: 0 }];
  gaps.forEach((d, i) => {
    const next = gaps[(i + 1) % gaps.length];
    const from = d.angle + d.half;
    let arc = wrap(next.angle - next.half - from);
    if (arc <= 0) arc += Math.PI * 2;
    out.push(new THREE.TorusGeometry(radius, 0.022, 6, Math.max(8, Math.round(arc * 16)), arc).rotateX(Math.PI / 2).rotateY(-from).translate(0, 0.86, 0));
    if (!doors.length) return;
    for (const a of [from, from + arc]) out.push(new THREE.CylinderGeometry(0.05, 0.065, 1.1, 10).translate(Math.cos(a) * radius, 0.55, Math.sin(a) * radius), new THREE.SphereGeometry(0.09, 12, 8).translate(Math.cos(a) * radius, 1.14, Math.sin(a) * radius));
  });
  return out;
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

// keys on a keyboard and pegs on a line are nothing but corners from the
// island or the next station: what's added to this is drawn only from near
export function nearOnly(far = 42) {
  const lod = new THREE.LOD();
  const near = new THREE.Group();
  lod.addLevel(near, 0);
  lod.addLevel(new THREE.Object3D(), far);
  near.holder = lod; // (add `holder` to the place, things to the group)
  return near;
}

// the light the sky and the lamps can't get in under a desk, a stool or a
// stall (the low tier draws no shadow map, and the others' maps are too
// coarse for a chair's foot): without it all of it stands on the floor as
// if pasted there. A soft disc each, black, its darkness the instance's grey
// read as alpha (./gateway.js's courtyard was the first to have it)
export function contactShade(spots, keep, y = 0.012) {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const blob = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ color: 0xffffff, map: keep(discTexture()), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })),
    spots.length,
  );
  const shade = new THREE.Color();
  spots.forEach(([x, z, w, d, turn, k], i) => {
    blob.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn), new THREE.Vector3(w, 1, d)));
    blob.setColorAt(i, shade.setScalar(k));
  });
  blob.material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n#ifdef USE_INSTANCING_COLOR\ndiffuseColor.a = diffuseColor.a * diffuseColor.a * vColor.r;\n#endif\ndiffuseColor.rgb = vec3(0.0);');
  };
  blob.material.customProgramCacheKey = () => 'dk-contact';
  blob.computeBoundingSphere();
  blob.renderOrder = 1;
  return blob;
}

// (a disc fades to nothing at its rim, so it's drawn a little wider than the
// foot it stands under: the darkest of it under the thing, a soft edge round)
export function solidShade(solids, k = 0.5) {
  return solids.map((s) => (s.r !== undefined ? [s.x, s.z, s.r * 2.7 + 0.3, s.r * 2.7 + 0.3, 0, k] : [s.x, s.z, s.hw * 2.7 + 0.3, s.hd * 2.7 + 0.3, Math.atan2(s.s, s.c), k]));
}

// (a model where a thing a visitor stops at was built in code: the code's
// shape stays the low tier's, which never asks for the model)
export async function standModel(url, { height, at = [0, 0, 0], turn = 0, tint = null, keep = (x) => x, renderer = null } = {}) {
  const got = await loadGltf(url, { renderer, fresh: true });
  if (!got) return null;
  const o = got.scene;
  const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  o.scale.setScalar(height / size.y);
  const colour = tint === null ? null : new THREE.Color(tint);
  // (the material is cloned, to be tinted, and kept for the place's dispose;
  // the geometry and the textures are the loader's: lib/three/gltf keeps the
  // parsed model for the page's life and every `fresh` copy shares them, so
  // the place leaves them to its cache, as the gate's models do)
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.material = keep(m.material.clone());
    if (colour) m.material.color.multiply(colour);
  });
  const holder = new THREE.Group();
  holder.add(o);
  holder.position.set(...at);
  holder.rotation.y = turn;
  return holder;
}

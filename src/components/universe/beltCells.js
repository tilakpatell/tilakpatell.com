// Each shape still draws once. Its instance matrices and colours are stored in angular order,
// so when the camera turns we can submit just the visible arcs in a handful of contiguous copies.
import * as THREE from 'three';
import { detailSelection } from './beltDetail';

const CELLS = 12;
const ALL = (1 << CELLS) - 1;

export function drawBelt(rocks, shapes, fineShapes, material, tones, spin, limit) {
  const group = new THREE.Group();
  const cells = Array.from({ length: CELLS }, () => ({ bounds: new THREE.Box3(), rocks: [] }));
  const shapeReach = (geometry) => {
    geometry.computeBoundingSphere();
    return geometry.boundingSphere.radius + geometry.boundingSphere.center.length();
  };
  const reach = shapes.map((geometry, i) => Math.max(shapeReach(geometry), shapeReach(fineShapes[i])));
  const radii = rocks.map((r) => reach[r.shape] * Math.max(r.sx, r.sy, r.sz));
  const point = new THREE.Vector3();
  rocks.forEach((r, i) => {
    const angle = Math.atan2(r.z, r.x) / (2 * Math.PI) + 0.5;
    const cell = cells[Math.min(CELLS - 1, Math.floor(angle * CELLS))];
    const radius = radii[i];
    cell.bounds.expandByPoint(point.set(r.x - radius, r.y - radius, r.z - radius));
    cell.bounds.expandByPoint(point.set(r.x + radius, r.y + radius, r.z + radius));
    cell.rocks.push(i);
  });

  const slot = [];
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const transform = (r, gone) => matrix.compose(
    point.set(r.x, r.y, r.z),
    rotation.setFromEuler(euler.set(r.rx, r.ry, r.rz)),
    gone ? scale.setScalar(0) : scale.set(r.sx, r.sy, r.sz),
  );

  const batches = shapes.map((geometry, shape) => {
    const mesh = new THREE.InstancedMesh(geometry, material, rocks.filter((r) => r.shape === shape).length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const matrices = new Float32Array(mesh.count * 16);
    const colors = new Float32Array(mesh.count * 3);
    let next = 0;
    const ranges = cells.map((cell) => {
      const start = next;
      const range = { drawAt: start };
      for (const i of cell.rocks) {
        const r = rocks[i];
        if (r.shape !== shape) continue;
        slot[i] = { mesh, range, local: next - start };
        transform(r, false).toArray(matrices, next * 16);
        color.set(tones[r.tone]).multiplyScalar(r.tint).toArray(colors, next * 3);
        next++;
      }
      range.matrices = matrices.subarray(start * 16, next * 16);
      range.colors = colors.subarray(start * 3, next * 3);
      range.count = next - start;
      return range;
    });
    mesh.instanceMatrix.array.set(matrices);
    mesh.instanceColor.array.set(colors);
    mesh.computeBoundingSphere();
    const close = new THREE.InstancedMesh(fineShapes[shape], material, limit);
    close.name = `close belt rock ${shape}`;
    close.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    close.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(limit * 3), 3).setUsage(THREE.DynamicDrawUsage);
    close.count = 0;
    close.visible = false;
    close.frustumCulled = false; // the selected instances have already passed a sphere test
    mesh.add(close);
    group.add(mesh);
    return { mesh, ranges, close };
  });

  const writeCoarse = (i, gone) => {
    if (!slot[i]) return;
    const { mesh, range, local } = slot[i];
    transform(rocks[i], gone).toArray(range.matrices, local * 16);
    if (range.drawAt < 0) return;
    const target = range.drawAt + local;
    mesh.setMatrixAt(target, matrix);
    mesh.instanceMatrix.addUpdateRange(target * 16, 16);
    mesh.instanceMatrix.needsUpdate = true;
  };

  const select = detailSelection(rocks, radii, limit);
  const mined = new Set();
  const detailed = new Set();
  function writeClose() {
    for (const { close } of batches) close.count = 0;
    for (const i of detailed) {
      if (mined.has(i)) continue;
      const r = rocks[i];
      const close = batches[r.shape].close;
      close.setMatrixAt(close.count, transform(r, false));
      close.setColorAt(close.count, color.set(tones[r.tone]).multiplyScalar(r.tint));
      close.count++;
    }
    for (const { close } of batches) {
      close.visible = close.count > 0;
      if (close.visible) {
        close.instanceMatrix.needsUpdate = true;
        close.instanceColor.needsUpdate = true;
      }
    }
  }
  function setHidden(i, gone) {
    if (!slot[i] || gone === mined.has(i)) return;
    if (gone) mined.add(i);
    else mined.delete(i);
    writeCoarse(i, gone || detailed.has(i));
    if (detailed.has(i)) writeClose();
  }
  function updateDetail(focal) {
    const next = select(projection, frustum, focal, detailed, mined);
    if (next.length === detailed.size && next.every((i) => detailed.has(i))) return;
    for (const i of detailed) if (!next.includes(i)) writeCoarse(i, mined.has(i));
    for (const i of next) if (!detailed.has(i)) writeCoarse(i, true);
    detailed.clear();
    for (const i of next) detailed.add(i);
    writeClose();
  }

  const bounds = cells.map((cell) => cell.bounds);
  let current = ALL;
  let worn = null;
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  return {
    group, rocks,
    dispose() {
      group.removeFromParent();
      for (const { mesh, close } of batches) {
        for (const batch of [mesh, close]) {
          batch.dispose();
          if (batch.geometry !== worn?.geometry && batch.geometry !== worn?.far) batch.geometry.dispose();
        }
      }
      material.dispose();
      worn?.geometry.dispose();
      worn?.far?.dispose();
      worn?.material.dispose();
    },
    // the close rocks as a hero rock (heroRocks.js): its mesh for every shape and a material of its own, with its
    // baked maps; the pushed shapes they were are let go. The far batches keep theirs.
    // `far`: the same rock's last rung for the far batches, with its maps on the belt's own material (which then
    // reads no vertex colours: the pushed shapes' bands are not the rock's)
    wear(geometry, closeMaterial, far = null) {
      for (const { mesh, close } of batches) {
        if (close.geometry !== geometry) close.geometry.dispose();
        close.geometry = geometry;
        close.material = closeMaterial;
        if (far) {
          if (mesh.geometry !== far.geometry) mesh.geometry.dispose();
          mesh.geometry = far.geometry;
        }
      }
      if (far) {
        material.vertexColors = false;
        material.normalMap = far.normalMap;
        material.aoMap = far.aoMap;
        material.needsUpdate = true;
      }
      worn = { geometry, material: closeMaterial, far: far?.geometry ?? null };
    },
    hide: (i) => setHidden(i, true),
    show: (i) => setHidden(i, false),
    update(t, viewProjection, focal = 0) {
      group.rotation.y = t * spin;
      if (!group.visible) return;
      let visible = ALL;
      if (viewProjection) {
        group.updateWorldMatrix(true, false);
        frustum.setFromProjectionMatrix(projection.multiplyMatrices(viewProjection, group.matrixWorld));
        visible = 0;
        for (let i = 0; i < bounds.length; i++) {
          if (!bounds[i].isEmpty() && frustum.intersectsBox(bounds[i])) visible |= 1 << i;
        }
      }
      updateDetail(viewProjection ? focal : 0);
      if (visible === current) return;
      current = visible;
      for (const { mesh, ranges } of batches) {
        let count = 0;
        for (let i = 0; i < ranges.length; i++) {
          const range = ranges[i];
          if (!(visible & (1 << i))) {
            range.drawAt = -1;
            continue;
          }
          if (range.drawAt !== count) {
            mesh.instanceMatrix.array.set(range.matrices, count * 16);
            mesh.instanceColor.array.set(range.colors, count * 3);
          }
          range.drawAt = count;
          count += range.count;
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (!count) continue;
        for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, count * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      }
    },
  };
}

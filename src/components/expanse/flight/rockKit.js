// Only the near pool gets a private copy. A kit's atlas can also be
// worn by other props and the far model keeps its original material.
import { Float32BufferAttribute, Vector3 } from 'three';
import { stoneDetail } from './stoneDetail';

// The GLBs split vertices at UV islands and hard corners. Blend normals
// across matching positions up to a 60 degree turn. Using the original
// index and positions keeps the silhouette, triangle count and contact.
function rockNormals(source) {
  const g = source.clone();
  const { position, normal } = source.attributes;
  if (!normal) {
    g.computeVertexNormals();
    return g;
  }
  const seams = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i)},${position.getY(i)},${position.getZ(i)}`;
    const group = seams.get(key);
    if (group) group.push(i);
    else seams.set(key, [i]);
  }
  const smooth = new Float32BufferAttribute(new Float32Array(normal.count * 3), 3);
  const base = new Vector3(), sum = new Vector3(), next = new Vector3();
  for (const group of seams.values()) {
    for (const i of group) {
      base.fromBufferAttribute(normal, i).normalize();
      sum.copy(base);
      for (const j of group) {
        if (i === j) continue;
        next.fromBufferAttribute(normal, j).normalize();
        if (base.dot(next) > 0.5) sum.add(next);
      }
      sum.normalize();
      smooth.setXYZ(i, sum.x, sum.y, sum.z);
    }
  }
  return g.setAttribute('normal', smooth);
}

export function rockKit(kit, options) {
  const copies = [];
  let gone = false;
  function closeUp(part) {
    const geometry = rockNormals(part.geometry);
    const material = part.material.clone();
    // Material.clone omits the kit's planetary recolour shader and key.
    material.onBeforeCompile = part.material.onBeforeCompile;
    material.customProgramCacheKey = part.material.customProgramCacheKey;
    const detail = stoneDetail(material, options);
    copies.push({ geometry, material, detail });
    return { ...part, geometry, material };
  }
  return {
    ...kit,
    async model(name) {
      const full = await kit.model(name);
      return gone ? full : { ...full, parts: full.parts.map(closeUp) };
    },
    dispose() {
      gone = true;
      for (const { geometry, material, detail } of copies) {
        detail?.dispose();
        material.dispose();
        geometry.dispose();
      }
      copies.length = 0;
    },
  };
}

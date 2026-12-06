// The stamped roof and four raked panes share the same surface. Insets leave
// painted A, B and C pillars. Only the windshields and roof need curved strips.
import * as THREE from 'three';

export function carCabin(k) {
  const paint = [];
  const glass = [];
  const [rearBase, rearRoof, frontRoof, frontBase] = k.glass;
  const half = k.wide / 2;
  const lerp = THREE.MathUtils.lerp;
  const point = ([z, y], t, roof, end) => {
    const arch = 1 - t * t;
    return new THREE.Vector3(t * (half - (roof ? 0.19 : 0.02)), y + (roof ? arch * 0.065 : 0), z + end * arch * 0.06);
  };
  const endPane = (front, t, up) => {
    const end = front ? 1 : -1;
    return point(front ? frontBase : rearBase, t, false, end).lerp(point(front ? frontRoof : rearRoof, t, true, end), up);
  };
  const sidePane = (sign, along, up) => endPane(false, sign, up).lerp(endPane(true, sign, up), along);

  // The patches use consistent outward winding (including both sides of the
  // cabin). Segments carry the shallow crown continuously across roof and glass.
  const patch = (list, surface, columns = 1) => {
    const vertices = [];
    const indices = [];
    for (let i = 0; i <= columns; i++) {
      for (const v of [0, 1]) vertices.push(...surface(i / columns, v).toArray());
      if (i < columns) {
        const n = i * 2;
        indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    list.push(geo);
  };
  for (const side of [-1, 1]) {
    const at = (u, v) => sidePane(side, side > 0 ? 1 - u : u, v);
    patch(paint, at);
    for (const [start, finish] of [[0.045, 0.48], [0.52, 0.955]]) {
      patch(glass, (u, v) => {
        const p = at(lerp(start, finish, u), lerp(0.10, 0.91, v));
        p.x += side * 0.006;
        return p;
      });
    }
  }
  for (const front of [false, true]) {
    const sign = front ? 1 : -1;
    const at = (u, v, inset) => {
      const t = sign * (u * 2 - 1) * (inset ? 0.89 : 1);
      const p = endPane(front, t, inset ? lerp(0.075, 0.93, v) : v);
      if (inset) {
        p.y += 0.006;
        p.z += sign * 0.006;
      }
      return p;
    };
    patch(paint, (u, v) => at(u, v, false), 8);
    patch(glass, (u, v) => at(u, v, true), 8);
  }
  patch(paint, (u, v) => endPane(true, 2 * u - 1, 1).lerp(endPane(false, 2 * u - 1, 1), v), 8);
  return { paint, glass };
}

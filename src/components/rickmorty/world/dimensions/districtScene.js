// The northern settlement opens onto two districts and a southern loop. Trails
// have continuous shoulders, and terrain follows the walking collision shelves.
import * as THREE from 'three';
import { fitText } from '../interiors/shell';

function mesh(R, positions, colors, indices) {
  const geo = R.own(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, R.kit.mats.toon(0xffffff, { vertexColors: true }));
  surface.receiveShadow = true;
  R.add(surface, { ink: false });
}

function drawOverlook(d, R) {
  const hill = d.lookout;
  const { x, z } = d.centre;
  const positions = [], colors = [], indices = [];
  const tint = new THREE.Color(hill.color);
  // The rendered slope rises through the centre of each physical walking step.
  const rings = [{ r: hill.radius + 1.4, top: 0.01 }, ...hill.rings, { r: 0, top: hill.rings.at(-1).top }];
  const segments = 44;
  for (let i = 0; i < rings.length; i++) {
    const { r, top } = rings[i];
    for (let j = 0; j < segments; j++) {
      const angle = j * Math.PI * 2 / segments;
      positions.push(x + hill.dx + r * Math.cos(angle), top, z + hill.dz + r * Math.sin(angle));
      const light = 0.78 + 0.17 * i / rings.length + 0.08 * Math.sin(angle * 3 + i * 0.27);
      colors.push(tint.r * light, tint.g * light, tint.b * light);
      if (i === 0) continue;
      const a = (i - 1) * segments + j, b = (i - 1) * segments + (j + 1) % segments;
      indices.push(a, a + segments, b, b, a + segments, b + segments);
    }
  }
  mesh(R, positions, colors, indices);
}

function drawTrails(d, R) {
  const { west, east, south, road } = d.districts;
  const [wx, wz] = west.at, [ex, ez] = east.at;
  const paths = [
    { points: [[-28, 19], [-56, 19], [wx, 19], [wx, wz]], width: 3.5 },
    { points: [[27, 19], [58, 19], [ex, 19], [ex, ez]], width: 3.5 },
    { points: south.trail, width: d.id === 'gearworld' || d.id === 'cronenberg' ? 4.8 : 2.5 },
  ];
  const positions = [], colors = [], indices = [];
  const tint = new THREE.Color(road);
  for (const { points, width } of paths) {
    // A centripetal curve follows each bend without doubling back on itself.
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const n = Math.ceil(curve.getLength() / 2);
    let previous = -1;
    for (let j = 0; j <= n; j++) {
      const p = curve.getPointAt(j / n), dir = curve.getTangentAt(j / n);
      const start = positions.length / 3;
      for (const [k, shade] of [[-0.58, 0.72], [-0.48, 0.95], [0.48, 1], [0.58, 0.72]]) {
        const offset = k * width * (1 + 0.04 * Math.sin(j * 0.63));
        positions.push(d.centre.x + p.x + dir.z * offset, 0.055, d.centre.z + p.z - dir.x * offset);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      }
      if (previous >= 0) for (let k = 0; k < 3; k++) {
        const a = previous + k, b = start + k;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
      previous = start;
    }
  }
  mesh(R, positions, colors, indices);
}

export function dressDistricts(d, R, plant) {
  const { x: cx, z: cz } = d.centre;
  const tier = R.kit.fit?.tier ?? R.kit.tier;
  const stride = tier === 'low' ? 3 : tier === 'mid' ? 2 : 1;
  for (const [i, p] of d.plants.entries()) if (!p.cover || i % stride === 0) plant(p.node, p.dx, p.dz, p.h, p.turn);
  drawOverlook(d, R);
  drawTrails(d, R);
  for (const [side, dir] of [['west', -1], ['east', 1], ['south', 1]]) {
    const district = d.districts[side];
    const [dx, dz] = district.at;
    const key = `district-${side}`;
    R.cell(key, 320, 64, (g, w, h) => {
      g.fillStyle = '#243031';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d3ba79';
      g.fillRect(0, h - 5, w, 5);
      fitText(g, district.name, w / 2, h * 0.48, w - 16, 29, { color: '#fbf4d9' });
    });
    const positions = [[dx + dir * 2.6, dz - 1.5]];
    if (side !== 'south') positions.push([dir * 37, 15.7]);
    for (const [x, z] of positions) {
      const post = R.frame(cx + x, cz + z, 0);
      post.box(0x473e36, 0, 0, 0, 0.12, 2.1, 0.12);
      post.box(0x242e30, 0, 1.45, 0, 3.5, 0.70, 0.11);
      post.decal(key, 0, 1.8, 0.06, 3.44, 0.68);
      post.decal(key, 0, 1.8, -0.06, 3.44, 0.68, { ry: Math.PI });
    }
  }
}

export function districtPieces(d) {
  const { x, z } = d.centre;
  return [d.districts.west, d.districts.east, d.districts.south].flatMap((district) => district.landmarks.map((l) => ({
    model: l.model, x: x + l.dx, z: z + l.dz, h: l.h, y: 0, turn: l.turn ?? 0, piece: true, district: true,
  })));
}

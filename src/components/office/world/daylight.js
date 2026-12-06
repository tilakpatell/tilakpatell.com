// A plan-space irradiance map for the carpet, walls and ceiling. The broad
// cool fill comes from all the windows. Direct light from the north-west
// reaches the floor only where it could have passed through a pane.
import * as THREE from 'three';
import { ROOMS, rect, roomAt } from './layout';

const rooms = Object.entries(ROOMS).map(([id, room]) => ({ id, ...rect(room) }));
const left = Math.min(...rooms.map((r) => r.x));
const north = Math.min(...rooms.map((r) => r.z));
const width = Math.max(...rooms.map((r) => r.x + r.w)) - left;
const depth = Math.max(...rooms.map((r) => r.z + r.d)) - north;

export const SILL = 0.83;
export const HEAD = 2.21;

export function daylightUV(geometry, x = 0, z = 0) {
  const p = geometry.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[2 * i] = (p.getX(i) + x - left) / width;
    uv[2 * i + 1] = (p.getZ(i) + z - north) / depth;
  }
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
}

const feather = (distance, softness) => THREE.MathUtils.smoothstep(distance, -softness, softness);

export function bakeDaylight(windows, { low = false, bounce = false } = {}) {
  // Vertical surfaces and the ceiling receive diffuse fill; only the floor
  // carries the sharper projected shape of a window and its mullions.
  const cols = (low ? 256 : 512) / (bounce ? 4 : 1);
  const rows = Math.ceil(cols * depth / width);
  const data = new Uint8Array(cols * rows * 4);
  const cell = width / cols;
  for (const { a, b, room, blind } of windows) {
    const vertical = a.x === b.x;
    const x = (a.x + b.x) / 2;
    const z = (a.z + b.z) / 2;
    const half = Math.hypot(a.x - b.x, a.z - b.z) / 2;
    const nx = vertical ? room : 0;
    const nz = vertical ? 0 : room;
    const owner = roomAt(x + nx * 0.15, z + nz * 0.15);
    const receiving = rooms.find((r) => r.id === owner);
    if (!receiving) continue;
    const partitions = rooms.filter((r) =>
      r.w * r.d < receiving.w * receiving.d &&
      r.x < receiving.x + receiving.w && r.x + r.w > receiving.x &&
      r.z < receiving.z + receiving.d && r.z + r.d > receiving.z);
    const transmission = blind === 'shut' ? 0.16 : blind === 'half' ? 0.86 : 0.7;
    // The daylight direction is (6, -5, 10); metres inward and along
    // the window per metre of height above the floor.
    const inward = (6 * nx + 10 * nz) / 5;
    const sideways = (vertical ? 10 : 6) / 5;
    const divisions = Math.max(1, Math.round(half * 2 / 1.5));
    const bay = half * 2 / divisions;
    const firstCol = Math.max(0, Math.floor((receiving.x - left) / cell));
    const lastCol = Math.min(cols, Math.ceil((receiving.x + receiving.w - left) / cell));
    const firstRow = Math.max(0, Math.floor((receiving.z - north) * rows / depth));
    const lastRow = Math.min(rows, Math.ceil((receiving.z + receiving.d - north) * rows / depth));
    for (let j = firstRow; j < lastRow; j++) {
      const dz = north + (j + 0.5) * depth / rows - z;
      for (let i = firstCol; i < lastCol; i++) {
        const dx = left + (i + 0.5) * cell - x;
        const distance = nx * dx + nz * dz;
        if (distance < 0 || distance > 6) continue;
        const px = x + dx;
        const pz = z + dz;
        if (partitions.some((r) => px >= r.x && px <= r.x + r.w && pz >= r.z && pz <= r.z + r.d)) continue;
        const across = vertical ? dz : dx;
        const edge = Math.max(0, Math.abs(across) - half);
        const sky = Math.exp(-0.21 * distance * distance - 0.85 * edge * edge) * transmission;
        let sun = 0;
        if (!bounce && inward > 0) {
          const height = distance / inward;
          const intercept = across - height * sideways;
          const softness = 0.065 + distance * 0.035;
          const opening = feather(height - SILL, softness) * feather(HEAD - height, softness) * feather(half - Math.abs(intercept), softness);
          const offset = (intercept + half) / bay;
          const mullion = Math.abs(offset - Math.round(offset)) * bay;
          sun = opening * (0.65 + 0.35 * feather(mullion - 0.04, softness)) * transmission;
        }
        if (sky + sun < 0.003) continue;
        const k = 4 * (i + j * cols);
        data[k] = Math.min(255, data[k] + sky * 75 + sun * 222);
        data[k + 1] = Math.min(255, data[k + 1] + sky * 98 + sun * 167);
        data[k + 2] = Math.min(255, data[k + 2] + sky * 137 + sun * 101);
        data[k + 3] = 255;
      }
    }
  }
  const map = new THREE.DataTexture(data, cols, rows);
  map.name = bounce ? 'Scranton window bounce' : 'Scranton floor daylight';
  map.channel = 1;
  map.colorSpace = THREE.LinearSRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

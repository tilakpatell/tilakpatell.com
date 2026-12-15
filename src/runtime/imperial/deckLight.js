// The floor reflectors sample the room in a mirror camera. Their diffuse
// light comes from the same point lamps that light the walls and fittings.
// Bake it once in deck coordinates, independent of the camera and the
// reflection target. RGB holds linear irradiance divided by π, alpha the
// light reaching the deck under the parked fighters.
import * as T from 'three';

function linearMap(data, w, h) {
  const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  map.colorSpace = T.LinearSRGBColorSpace;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Each craft's actual orientation and position (fighters.js). The solar
// panels sit either side of the ball, with a much narrower penumbra.
function visibility(berths, x, z) {
  let v = 1;
  for (const { position, forward } of berths) {
    const dx = x - position[0], dz = z - position[2];
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
    const across = dx * forward[2] - dz * forward[0];
    const along = dx * forward[0] + dz * forward[2];
    const wing = Math.abs(across) - 2.88;
    const podShade = 0.48 * Math.exp(-0.29 * (along * along + across * across));
    const wingShade = 0.61 * Math.exp(-2.3 * wing * wing - 0.16 * along * along);
    v *= 1 - Math.max(podShade, wingShade);
  }
  return v;
}

export function deckLight(scene, { width, depth, centreZ = 0, berths = [], level }) {
  // Only the broad pools and shadows need storing. The original scans
  // supply grain and scratches independently at their native resolution.
  const samples = level === 'ultra' ? 8 : 4;
  const w = width * samples, h = depth * samples;
  const data = new Uint16Array(w * h * 4);
  const lamps = scene.children.filter((o) => o.isPointLight && o.position.y > 0);
  const half = T.DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / samples - width / 2;
    const z = (j + 0.5) / samples - depth / 2 + centreZ;
    let r = 0, g = 0, b = 0;
    for (const { position: p, intensity, color, distance } of lamps) {
      const d2 = (x - p.x) ** 2 + p.y ** 2 + (z - p.z) ** 2;
      // Three's inverse-square point light and smooth finite range,
      // multiplied by the cosine of incidence on a horizontal surface.
      const range = distance > 0 ? Math.max(0, 1 - (d2 / (distance * distance)) ** 2) : 1;
      const k = intensity * p.y * range * range / (Math.PI * d2 * Math.sqrt(d2));
      r += k * color.r;
      g += k * color.g;
      b += k * color.b;
    }
    const a = (j * w + i) * 4;
    data[a] = half(r);
    data[a + 1] = half(g);
    data[a + 2] = half(b);
    data[a + 3] = half(visibility(berths, x, z));
  }
  return linearMap(data, w, h);
}

// The bridge's nine windows wrap around the bow at 16° intervals. Cast a
// direction from eye height through the window band or up into the banks
// of ceiling lights. Three prefilters the result for each metal's finish.
export function bridgeRadiance() {
  const w = 256, h = 128;
  const data = new Uint16Array(w * h * 4);
  const bay = T.MathUtils.degToRad(16);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Equirectangular UVs put -Z at u=0.25 and up at v=1.
    const angle = ((x + 0.5) / w - 0.25) * 2 * Math.PI;
    const slope = Math.tan(((y + 0.5) / h - 0.5) * Math.PI);
    const pane = Math.round(angle / bay);
    const glazing = Math.abs(pane) <= 4 && Math.abs(angle / bay - pane) < 0.42 && slope * 9 > -0.76 && slope * 9 < 2.08;
    const length = (3.825 - 1.6) / slope;
    const ceilingX = Math.abs(length * Math.sin(angle));
    const ceilingZ = -length * Math.cos(angle);
    const strip = length > 0 && Math.abs(ceilingZ) < 9 && [2.69, 6.21].some((centre) => Math.abs(ceilingX - centre) < 0.36);
    const l = strip ? 3.3 : glazing ? 1.15 : slope > 0 ? 0.075 : 0.025;
    const i = (y * w + x) * 4;
    data[i] = T.DataUtils.toHalfFloat(l * (glazing ? 0.55 : 0.8));
    data[i + 1] = T.DataUtils.toHalfFloat(l * (glazing ? 0.8 : 0.95));
    data[i + 2] = T.DataUtils.toHalfFloat(l * 1.25);
    data[i + 3] = T.DataUtils.toHalfFloat(1);
  }
  const map = linearMap(data, w, h);
  map.mapping = T.EquirectangularReflectionMapping;
  return map;
}

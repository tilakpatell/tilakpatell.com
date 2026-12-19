// From a distance d, the rays grazing a sphere of radius r touch a circle on
// the plane r²/d towards the eye. Fit the corona to that circle so its light
// starts at the photosphere even when the pilot skims past at an angle.
import { Mesh, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { faceUpright } from '../../lib/three/upright';
import { SUN } from './layout';
import { solarRadius } from './stellarImage';

// Put the photosphere and corona inside the visible depth range together.
// A scale about the eye leaves every ray unchanged. Only the drawing moves,
// never the light, the solid, the eclipse test or the navigation target.
export function placeSun(group, cameraAt, camera, sector, height) {
  const delta = group.position.fromArray(SUN.at).sub(cameraAt);
  const distance = delta.length();
  // Use the same apparent radius as the stellar lens and sky image.
  // At Earth this gives the nominal solar diameter of 0.533 degrees.
  const radius = solarRadius(distance);
  group.visible = sector === 'main' && radius * camera.projectionMatrix.elements[5] * height >= distance;
  const scale = Math.min(1, camera.far * 0.9 / (distance + radius));
  delta.multiplyScalar(scale).add(cameraAt);
  group.scale.setScalar(scale * radius / SUN.r);
}

// The sun's limb darkening, a colour at a time (the quadratic law of Pierce and Slaughter):
// I(mu) = 1 − u (1 − mu) − v (1 − mu)², mu the cosine of the face to the eye. Blue falls about twice
// as far as red, so the disc runs from a white middle to an amber edge. A cooler star darkens more:
// what is left at the limb (1 − u − v) is raised to (5772 / kelvin)^0.8, the shape kept.
export const LIMB = Object.freeze({ u: Object.freeze([0.45, 0.62, 0.78]), v: Object.freeze([0.22, 0.18, 0.12]) });
export const LIMB_KELVIN = 5772;

export function limbCoefficients(kelvin = LIMB_KELVIN) {
  const k = (LIMB_KELVIN / kelvin) ** 0.8;
  const scale = LIMB.u.map((u, i) => (1 - (1 - u - LIMB.v[i]) ** k) / (u + LIMB.v[i]));
  return { u: LIMB.u.map((u, i) => u * scale[i]), v: LIMB.v.map((v, i) => v * scale[i]) };
}

export function limbDarkening(mu, { u, v } = LIMB) {
  const d = 1 - Math.max(0, Math.min(1, mu));
  return u.map((a, i) => 1 - a * d - v[i] * d * d);
}

// The aureole about the limb: light scattered forward (Henyey–Greenstein, g = 0.82), 1 at the limb
// and falling off with the angle from it, AUREOLE.turn radians to a radius of the sun
export const AUREOLE = Object.freeze({ g: 0.82, turn: 0.3, light: 0.03 });
export function aureole(radii) {
  const { g, turn } = AUREOLE;
  const at = Math.max(0, radii - 1) * turn;
  return ((1 - g) ** 2 / (1 + g * g - 2 * g * Math.cos(at))) ** 1.5;
}

const eye = new Vector3();
const localEye = new Vector3();
const turn = new Quaternion();

export function fitCorona(mesh, camera, radius) {
  camera.getWorldPosition(eye);
  mesh.parent.worldToLocal(localEye.copy(eye));
  const distance = localEye.length();
  mesh.visible = distance > radius;
  if (!mesh.visible) return;
  const ratio = radius / distance;
  mesh.position.copy(localEye).multiplyScalar(ratio * ratio);
  mesh.scale.setScalar(Math.sqrt(1 - ratio * ratio));
  faceUpright(mesh, eye, turn);
}

// All three levels index the same grid. Coarser levels skip rows and columns;
// only the draw range changes in flight, with no uploads or new draws.
export function solarSurface(radius, small, material) {
  const cols = small ? 64 : 96;
  const rows = small ? 40 : 64;
  const geo = new SphereGeometry(radius, cols, rows);
  const indices = Array.from(geo.index.array);
  const levels = [{ start: 0, count: indices.length }];
  for (const step of [2, 4]) {
    const start = indices.length;
    for (let y = 0; y < rows; y += step) {
      for (let x = 0; x < cols; x += step) {
        const left = y * (cols + 1) + x;
        const below = left + step * (cols + 1);
        if (y > 0) indices.push(left + step, left, below + step);
        if (y + step < rows) indices.push(left, below, below + step);
      }
    }
    // Maximum inward sag along the diagonal of a longitude/latitude cell.
    const sag = 1 - Math.cos(Math.PI * step / cols) * Math.cos(Math.PI * step / (2 * rows));
    levels.push({ start, count: indices.length - start, sag });
  }
  geo.setIndex(indices);
  geo.setDrawRange(0, levels[0].count);
  const surface = new Mesh(geo, material);
  const centre = new Vector3();
  const viewport = new Vector2();
  surface.onBeforeRender = (renderer, scene, camera) => {
    centre.setFromMatrixPosition(surface.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const r = radius * surface.matrixWorld.getMaxScaleOnAxis();
    const focal = renderer.getDrawingBufferSize(viewport).y * camera.projectionMatrix.elements[5] / 2;
    const near = Math.max(-centre.z - r, camera.near);
    // Allow for perspective stretch off-axis and across the near side of the sphere.
    const pixels = camera.isPerspectiveCamera ? focal * r / near * (1 + (Math.hypot(centre.x, centre.y) + r) / near) : focal * r;
    let level = levels[0];
    if (levels[2].sag * pixels < 0.25) level = levels[2];
    else if (levels[1].sag * pixels < 0.25) level = levels[1];
    geo.setDrawRange(level.start, level.count);
  };
  return surface;
}
